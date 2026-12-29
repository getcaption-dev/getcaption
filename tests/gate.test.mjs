import test from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { handle } from "../lib/gate.mjs";

const env = {
  ACCOUNT_SECRET: "k".repeat(32),
  OPENAI_API_KEY: "test",
  AI_ENABLED: "true",
  SUPABASE_SECRET_KEY: "test",
  SUPABASE_URL: "https://example.supabase.co",
  NEXTAUTH_SECRET: "a".repeat(32),
  NEXTAUTH_URL: "https://example.org",
};
const req = {
  method: "POST",
  headers: { origin: env.NEXTAUTH_URL, "content-type": "application/json" },
  body: {
    text: "퇴근",
    tone: "Friendly",
    purpose: "유튜브 제목",
    length: "보통",
  },
};
async function run(
  mode = "generate",
  change = {},
  answer = { status: "ok", remaining: 2 },
  user = "1",
  e = env,
  fail = false,
) {
  const calls = [];
  const res = {
    setHeader() {},
    status(code) {
      this.code = code;
      return this;
    },
    json(data) {
      return { code: this.code || 200, data, calls };
    },
  };
  return handle(
    mode,
    { ...req, ...change },
    res,
    async () => ({ user: { id: user } }),
    e,
    async (url, options) => {
      calls.push(url);
      if (url.endsWith("/gc_restore_ai")) return Response.json(true);
      if (url.includes("supabase")) {
        assert.equal(JSON.parse(options.body).p_reserve, mode !== "usage");
        return Response.json(
          answer ? { plan: "free", credits: 0, ...answer } : null,
        );
      }
      if (fail === true) throw Error("private");
      assert.equal(
        JSON.parse(options.body).model,
        answer.plan === "pro" ? "gpt-5.4-mini" : "gpt-6-luna",
      );
      return Response.json({
        choices: [
          {
            finish_reason: "stop",
            message: {
              content:
                typeof fail === "string"
                  ? fail
                  : mode === "generate"
                    ? "a\nb\nc"
                    : "a",
            },
          },
        ],
      });
    },
  );
}
test("no calls for disabled, unauthenticated, cross-site or invalid requests", async () => {
  for (const [r, status] of [
    [await run("generate", {}, null, null), 401],
    [await run("generate", {}, null, "1", {}), 503],
    [await run("generate", { headers: { origin: "https://other.com" } }), 403],
    [await run("generate", { method: "GET" }), 405],
    [await run("generate", { headers: { origin: env.NEXTAUTH_URL } }), 415],
    ...[
      { text: " " },
      { text: "a".repeat(501) },
      { tone: "bogus" },
      { model: "other" },
    ]
      .map((x) => [{ ...req.body, ...x }])
      .map(([body]) => [body, 400]),
  ]) {
    const result = r.calls ? r : await run("generate", { body: r });
    assert.equal(result.code, status);
    assert.equal(result.calls.length, 0);
  }
});
for (const mode of ["generate", "rephrase"]) {
  test(
    mode + " rejects exhausted, broken or malformed quota before AI",
    async () => {
      for (const status of [
        "wait",
        "daily",
        "global",
        "attempt_limit",
        "unknown",
        null,
      ]) {
        const result = await run(
          mode,
          {},
          status ? { status, remaining: 0 } : null,
        );
        assert.equal(
          result.calls.length,
          status === "unknown" || !status ? 2 : 1,
        );
        assert.ok(
          result.calls.every((url) => url.startsWith(env.SUPABASE_URL + "/")),
        );
        assert.equal(
          result.code,
          ["wait", "daily", "global", "attempt_limit"].includes(status)
            ? 429
            : 503,
        );
      }
      const ok = await run(mode);
      assert.equal(ok.code, 200);
      assert.equal(ok.calls.length, 2);
      const bad = await run(mode, {}, undefined, "1", env, true);
      assert.equal(bad.code, 502);
      assert.equal(bad.calls.length, 3);
      assert.ok(bad.calls[2].endsWith("/gc_restore_ai"));
      assert.match(bad.data.error, /reversed/);
      assert.equal(bad.data.remaining, undefined);
      assert.ok(!bad.data.error.includes("private"));
    },
  );
}
test("a rewrite the editor cannot use is reversed by the server", async () => {
  const change = { body: { ...req.body, purpose: "구매 유도" } };
  const bad = await run(
    "rephrase",
    change,
    undefined,
    "1",
    env,
    "x".repeat(81),
  );
  assert.equal(bad.code, 502);
  assert.match(bad.data.error, /reversed/);
  assert.equal(
    (await run("rephrase", change, undefined, "1", env, "x".repeat(80))).code,
    200,
  );
});
test("usage read never invokes AI", async () =>
  assert.equal((await run("usage", { method: "GET" })).calls.length, 1));

test("signed-in usage reads work with billing and AI off, without spending credits", async () => {
  const off = {
    ...env,
    STORE_MODE: "off",
    AI_ENABLED: "false",
    OPENAI_API_KEY: "",
  };
  const read = (id) =>
    run("usage", { method: "GET" }, { status: "ok", remaining: 3 }, id, off);
  const result = await read("member");
  assert.equal(result.code, 200);
  assert.equal(result.data.remaining, 3);
  assert.deepEqual(result.calls, [
    off.SUPABASE_URL + "/rest/v1/rpc/gc_membership_v2",
  ]);
  const anon = await read(null);
  assert.equal(anon.code, 401);
  assert.equal(anon.calls.length, 0);
  const write = await run("generate", {}, null, "member", off);
  assert.equal(write.code, 503);
  assert.equal(write.calls.length, 0);
});

test("advanced model follows server membership only", async () => {
  const r = await run(
    "generate",
    {},
    { plan: "pro", remaining: 299, status: "ok" },
  );
  assert.equal(r.data.plan, "pro");
  assert.equal(
    (await run("generate", { body: { ...req.body, plan: "business" } })).code,
    400,
  );
});
test("SQL limits, paid periods, refunds, credit priority and roles", async () => {
  const db = await PGlite.create();
  const actor = "a".repeat(64);
  try {
    await db.exec(
      "create role anon;create role authenticated;create role service_role;create table public.caption_usage(id int); grant all on public.caption_usage to anon",
    );
    for (const file of ["quota", "orders"]) {
      const sql = await readFile("db/" + file + ".sql", "utf8");
      await db.exec(sql);
      await db.exec(sql);
    }
    const check = async (
      reserve = false,
      premium = false,
      env = "test",
      user = actor,
      action = "basic",
    ) =>
      (
        await db.query("select public.gc_membership_v2($1,$2,$3,$4,$5) as q", [
          user,
          env,
          reserve,
          premium,
          action,
        ])
      ).rows[0].q;
    const event = (p) =>
      db.query("select public.gc_event($1)", [
        JSON.stringify({
          env: "test",
          actor,
          order: "1",
          binding: "1",
          until: new Date(Date.now() + 86400000 * 21).toISOString(),
          kind: "order",
          sku: "pro_month",
          refund: false,
          ...p,
        }),
      ]);
    for (const role of ["anon", "authenticated"]) {
      await db.exec("set role " + role);
      await assert.rejects(check(), /permission denied/);
      await assert.rejects(event({}), /permission denied/);
      await assert.rejects(
        db.query("select * from caption_usage"),
        /permission denied/,
      );
      await db.exec("reset role");
    }
    await db.exec("set role service_role");
    assert.equal((await check(true, true)).status, "upgrade");
    assert.equal((await check(true)).remaining, 2);
    assert.equal((await check(true)).status, "wait");
    await db.exec(
      "reset role;update gc_private.meters set recent=null,free_used=3",
    );
    assert.equal((await check(true)).status, "daily");
    await db.exec("update gc_private.meters set day=day-1");
    assert.equal((await check()).remaining, 3);
    const date = (days) => new Date(Date.now() + 86400000 * days).toISOString();
    const sub = {
      sub: "22",
      kind: "subscription",
      state: "active",
      until: date(20),
      changed: date(-5),
    };
    await event(sub);
    assert.equal((await check()).plan, "free");
    await event({});
    await event({});
    assert.equal((await check(true)).remaining, 499);
    assert.equal((await check(false, false, "live")).plan, "free");
    await db.exec("update gc_private.meters set paid_used=500,recent=null");
    assert.equal((await check(true)).status, "monthly");
    const pack = { order: "2", sku: "credits", binding: null };
    await event(pack);
    await event(pack);
    assert.equal((await check(true)).credits, 99);
    await db.exec("update gc_private.meters set month=month-1,recent=null");
    assert.equal((await check(true)).credits, 99);
    assert.equal((await check()).remaining, 499);
    await db.exec("update gc_private.meters set paid_used=498,recent=null");
    const bundle = await check(true, false, "test", actor, "bundle");
    assert.equal(bundle.credits, 96);
    assert.equal(bundle.remaining, 0);
    await db.exec("update gc_private.meters set paid_used=1,recent=null");
    await event({ ...pack, refund: true });
    await event(pack);
    assert.equal((await check()).credits, 0);
    await event({
      ...sub,
      sku: "business_year",
      state: "cancelled",
      changed: date(-3),
    });
    await event(sub);
    assert.equal((await check()).plan, "free");
    await event({ order: "3", sku: "business_year" });
    assert.equal((await check()).remaining, 1999);
    await db.exec(
      "update gc_private.usage_day set calls=39 where actor='free:test';update gc_private.meters set recent=null",
    );
    const freeRequests = await Promise.all(
      ["d", "e", "f"].map((letter) =>
        check(true, false, "test", letter.repeat(64)),
      ),
    );
    assert.equal(freeRequests.filter((r) => r.status === "ok").length, 1);
    assert.equal(freeRequests.filter((r) => r.status === "global").length, 2);
    assert.equal((await check(true)).remaining, 1998);
    await db.exec(
      "update gc_private.usage_day set calls=0 where actor='free:test'",
    );
    await event({ ...sub, state: "expired", changed: date(-2) });
    assert.equal((await check()).plan, "free");
    await event({ ...sub, state: "active", changed: date(-1) });
    await event({ refund: true });
    await event({});
    assert.equal((await check()).plan, "free");
    const demo = "7".repeat(64);
    const spend = (action) => check(true, false, "test", demo, action);
    assert.equal((await spend("bundle")).status, "upgrade");
    assert.equal((await spend("translate")).remaining, 1);
    await db.exec("update gc_private.meters set recent=null");
    await event({
      actor: demo,
      order: "extra",
      sku: "credits_50",
      binding: null,
    });
    const again = await spend("translate");
    assert.equal(again.status, "translation_limit");
    assert.equal(again.credits, 50);
    await db.exec("update gc_private.meters set day=day-1");
    assert.equal((await spend("translate")).remaining, 1);
    await db.exec(
      "update gc_private.usage_day set calls=98 where actor='global:test'",
    );
    const last = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        check(true, false, "test", String(i).repeat(64)),
      ),
    );
    assert.equal(last.filter((x) => x.status === "ok").length, 2);
    assert.equal(last.filter((x) => x.status === "global").length, 8);
  } finally {
    await db.close();
  }
});
