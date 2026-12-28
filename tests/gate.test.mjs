import test from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { handle } from "../lib/gate.mjs";

const env = {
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
  answer = { status: "ok", remaining: 4 },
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
      if (url.includes("supabase")) {
        assert.equal(JSON.parse(options.body).p_reserve, mode !== "usage");
        return Response.json(answer);
      }
      if (fail) throw Error("private");
      return Response.json({
        choices: [
          { message: { content: mode === "generate" ? "a\nb\nc" : "a" } },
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
      for (const status of ["wait", "daily", "global", "unknown", null]) {
        const result = await run(
          mode,
          {},
          status ? { status, remaining: 0 } : null,
        );
        assert.equal(result.calls.length, 1);
        assert.equal(
          result.code,
          ["wait", "daily", "global"].includes(status) ? 429 : 503,
        );
      }
      const ok = await run(mode);
      assert.equal(ok.code, 200);
      assert.equal(ok.calls.length, 2);
      const bad = await run(mode, {}, undefined, "1", env, true);
      assert.equal(bad.code, 502);
      assert.equal(bad.calls.length, 2);
      assert.equal(bad.data.remaining, 4);
      assert.ok(!bad.data.error.includes("private"));
    },
  );
}
test("usage read never invokes AI", async () =>
  assert.equal((await run("usage", { method: "GET" })).calls.length, 1));
test("Postgres migration, privilege isolation, account, cooldown, day rollover and global ceiling", async () => {
  const db = await PGlite.create();
  try {
    await db.exec(
      "create role anon; create role authenticated; create role service_role; create table public.caption_usage(id int); grant all on public.caption_usage to anon",
    );
    const sql = await readFile("db/quota.sql", "utf8");
    await db.exec(sql);
    await db.exec(sql);
    const call = async (i, reserve = true) =>
      (
        await db.query("select public.gc_quota($1,$2) as q", [
          i.toString(16).padStart(64, "0"),
          reserve,
        ])
      ).rows[0].q;
    for (const role of ["anon", "authenticated"]) {
      await db.exec("set role " + role);
      await assert.rejects(call(1), /permission denied/);
      await assert.rejects(
        db.query("select * from caption_usage"),
        /permission denied/,
      );
      await db.exec("reset role");
    }
    await db.exec("set role service_role");
    assert.equal((await call(1, false)).remaining, 5);
    assert.equal((await call(1)).remaining, 4);
    assert.equal((await call(1)).status, "wait");
    await db.exec("reset role; update gc_private.usage_day set calls=5");
    assert.equal((await call(1)).status, "daily");
    await db.exec("update gc_private.usage_day set day=day-1");
    assert.equal((await call(1)).remaining, 4);
    await db.exec(
      "update gc_private.usage_day set calls=98 where actor='global'",
    );
    const last = await Promise.all(
      Array.from({ length: 10 }, (_, i) => call(i + 2)),
    );
    assert.equal(last.filter((x) => x.status === "ok").length, 2);
    assert.equal(last.filter((x) => x.status === "global").length, 8);
  } finally {
    await db.close();
  }
});
