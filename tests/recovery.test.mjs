import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { PGlite } from "@electric-sql/pglite";
import { handle } from "../lib/gate.mjs";

test("a lost reservation response returns the charge before any model call", async (t) => {
  const db = await PGlite.create();
  t.after(() => db.close());
  await db.exec(
    "create role anon;create role authenticated;create role service_role;",
  );
  await db.exec(
    execFileSync(process.execPath, ["scripts/new-database.mjs"], {
      encoding: "utf8",
    }),
  );
  await db.exec("set role service_role");
  const env = {
    ACCOUNT_SECRET: "a".repeat(32),
    OPENAI_API_KEY: "mock",
    SUPABASE_SECRET_KEY: "mock",
    SUPABASE_URL: "https://fixture.supabase.co",
    NEXTAUTH_URL: "https://fixture.invalid",
    AI_ENABLED: "true",
    STORE_MODE: "test",
  };
  const calls = [];
  const res = {
    setHeader() {},
    status(code) {
      this.code = code;
      return this;
    },
    json(v) {
      return v;
    },
  };
  const reply = await handle(
    "generate",
    {
      method: "POST",
      headers: { origin: env.NEXTAUTH_URL, "content-type": "application/json" },
      body: {
        text: "Fixture",
        tone: "Warm",
        purpose: "쇼핑몰 광고",
        length: "보통",
      },
    },
    res,
    async () => ({ user: { id: "test" } }),
    env,
    async (url, init) => {
      const body = JSON.parse(init.body);
      calls.push(url.split("/").pop());
      if (!["gc_membership_v3", "gc_restore_ai"].includes(calls.at(-1)))
        throw Error("unexpected call");
      const keys = Object.keys(body);
      const params = keys.map((k, i) => k + "=>$" + (i + 1)).join(",");
      const row = await db.query(
        "select public." + calls.at(-1) + "(" + params + ") as q",
        Object.values(body),
      );
      if (calls.length === 1) throw Error("response lost");
      return Response.json(row.rows[0].q);
    },
  );
  assert.deepEqual(calls, ["gc_membership_v3", "gc_restore_ai"]);
  assert.equal(res.code, 503);
  assert.match(reply.error, /reversed/);
  await db.exec("reset role");
  assert.deepEqual(
    (await db.query("select free_used,free_attempts from gc_private.meters"))
      .rows,
    [{ free_used: 0, free_attempts: 1 }],
  );
});

test("failed drafts restore only the original grant once, without reopening daily capacity", async (t) => {
  const db = await PGlite.create();
  t.after(() => db.close());
  await db.exec(
    "create role anon; create role authenticated; create role service_role;",
  );
  const sql = execFileSync(process.execPath, ["scripts/new-database.mjs"], {
    encoding: "utf8",
  });
  await db.exec(sql);
  const actor = "a".repeat(64);
  const reserve = async (id, action = "basic") =>
    (
      await db.query(
        "select public.gc_membership_v3($1,'test',true,false,$2,$3) as q",
        [actor, action, id],
      )
    ).rows[0].q;
  const restore = async (id, user = actor, env = "test") =>
    (
      await db.query("select public.gc_restore_ai($1,$2,$3) as ok", [
        user,
        env,
        id,
      ])
    ).rows[0].ok;
  const meter = async () =>
    (await db.query("select * from gc_private.meters where env='test'"))
      .rows[0];
  const resetWait = () => db.exec("update gc_private.meters set recent=null");
  const first = randomUUID();
  for (const role of ["anon", "authenticated"]) {
    await db.exec("set role " + role);
    for (const call of [
      () => reserve(first),
      () => restore(first),
      () => db.query("select * from gc_private.ai_reservations"),
    ])
      await assert.rejects(call(), { code: "42501" });
    await db.exec("reset role");
  }
  await db.exec("set role service_role");
  assert.equal((await reserve(first, "translate")).remaining, 1);
  assert.equal(await restore(first, "b".repeat(64)), false);
  assert.equal(await restore(first, actor, "live"), false);
  assert.equal(await restore(first), true);
  assert.equal((await reserve(randomUUID())).status, "wait");
  await db.exec("reset role");
  assert.equal((await meter()).translations, 0);
  for (let i = 1; i < 6; i++) {
    await resetWait();
    const id = randomUUID();
    assert.equal((await reserve(id)).remaining, 2);
    assert.equal(await restore(first), true);
    assert.equal((await meter()).free_used, 1);
    assert.equal(await restore(id), true);
  }
  await resetWait();
  assert.equal((await reserve(randomUUID())).status, "attempt_limit");
  assert.equal((await meter()).free_used, 0);
  assert.deepEqual(
    (await db.query("select calls from gc_private.usage_day")).rows.map(
      (r) => r.calls,
    ),
    [6, 6],
  );
  await db.exec(`
    insert into gc_private.purchases values
    ('test','pro',repeat('a',64),'pro_month',false,'b',now()+interval '31 days'),
    ('test','pack',repeat('a',64),'credits_50',false,null,null);
    insert into gc_private.memberships values
    ('test','s','b','pro_month','active',now()+interval '30 days',now());
    update gc_private.meters set paid_used=498;
  `);
  const mixed = randomUUID();
  assert.equal((await reserve(mixed, "bundle")).credits, 47);
  await db.exec(sql);
  await resetWait();
  assert.equal((await reserve(randomUUID())).credits, 46);
  assert.equal(await restore(mixed), true);
  assert.equal((await meter()).paid_used, 498);
  assert.equal((await meter()).spent, 1);
  await resetWait();
  const old = randomUUID();
  await reserve(old, "bundle");
  await db.query(
    "update gc_private.ai_reservations set day=day-interval '1 month' where request_id=$1",
    [old],
  );
  await db.exec("update gc_private.meters set paid_used=1");
  assert.equal(await restore(old), true);
  assert.equal((await meter()).paid_used, 1);
  assert.equal((await meter()).spent, 1);
});

test("retry only the reversal on lost acknowledgement, report unconfirmed reversals safely", async () => {
  for (const unavailable of [false, true]) {
    const env = {
      ACCOUNT_SECRET: "a".repeat(32),
      OPENAI_API_KEY: "mock",
      SUPABASE_SECRET_KEY: "mock",
      SUPABASE_URL: "https://fixture.supabase.co",
      NEXTAUTH_URL: "https://fixture.invalid",
      AI_ENABLED: "true",
    };
    const events = [];
    const res = {
      setHeader() {},
      status(code) {
        this.code = code;
        return this;
      },
      json(v) {
        return v;
      },
    };
    const reply = await handle(
      "generate",
      {
        method: "POST",
        headers: {
          origin: env.NEXTAUTH_URL,
          "content-type": "application/json",
        },
        body: {
          text: "Fixture",
          tone: "Warm",
          purpose: "쇼핑몰 광고",
          length: "보통",
        },
      },
      res,
      async () => ({ user: { id: "test" } }),
      env,
      async (url, init) => {
        events.push([url.split("/").pop(), JSON.parse(init.body)]);
        if (events.length === 1)
          return Response.json({
            status: "ok",
            plan: "free",
            remaining: 2,
            credits: 0,
          });
        if (events.length === 2) return Response.json({ choices: [] });
        if (events.length === 3 || unavailable) throw Error("private");
        return Response.json(true);
      },
    );
    assert.equal(res.code, 502);
    assert.deepEqual(
      events.map((e) => e[0]),
      ["gc_membership_v3", "completions", "gc_restore_ai", "gc_restore_ai"],
    );
    assert.deepEqual(events[2], events[3]);
    const { p_request, p_env, p_actor } = events[0][1];
    assert.match(p_request, /^[a-f0-9-]{36}$/);
    assert.deepEqual(events[2][1], { p_request, p_env, p_actor });
    assert.match(reply.error, unavailable ? new RegExp(p_request) : /reversed/);
    assert.ok(
      !reply.error.includes("private") && !reply.error.includes(p_actor),
    );
  }
});
