import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { execFileSync } from "node:child_process";
import { PGlite } from "@electric-sql/pglite";
import webhook from "../pages/api/billing/webhook.js";
import { sandboxHook } from "../lib/sandbox-hook.mjs";
import {
  actorFor,
  membership,
  rpc,
  checkoutPayload,
} from "../lib/commerce.mjs";
import { products } from "../lib/plans.mjs";

const id = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const env = {
  STORE_MODE: "test",
  VERCEL_ENV: "preview",
  AI_ENABLED: "false",
  CHECKOUT_ENABLED: "false",
  POLAR_ACCESS_TOKEN: "fixture",
  POLAR_SUBSCRIPTION_TOKEN: "test-only",
  POLAR_WEBHOOK_SECRET: "w".repeat(32),
  ACCOUNT_SECRET: "a".repeat(32),
  POLAR_ORGANIZATION_ID: id(1),
  SUPABASE_URL: "https://fixture.supabase.co",
  SUPABASE_SECRET_KEY: "fixture",
};
const skus = Object.keys(products);
// Optionally replay sandbox catalog IDs without using any external credentials.
const replay = process.env.GC_REPLAY_SANDBOX_IDS === "yes";
if (replay) {
  assert.equal(process.env.STORE_MODE, "test");
  env.POLAR_ORGANIZATION_ID = process.env.POLAR_ORGANIZATION_ID;
}
skus.forEach((sku, i) => {
  const key = "POLAR_" + sku.toUpperCase() + "_ID";
  env[key] = replay ? process.env[key] : id(i + 10);
});
const date = (seconds) => new Date(Date.now() + seconds * 1000).toISOString();

test("daily capacity is opt-in, isolated and enforced before charging", async (t) => {
  const db = await PGlite.create();
  t.after(() => db.close());
  await db.exec(
    "create role anon;create role authenticated;create role service_role;",
  );
  const sql = execFileSync(process.execPath, ["scripts/new-database.mjs"], {
    encoding: "utf8",
  });
  await db.exec(sql);
  await db.exec(`
    insert into gc_private.purchases values
      ('test','o',repeat('a',64),'business_month',false,'b',now()+interval '31 days');
    insert into gc_private.memberships values
      ('test','s','b','business_month','active',now()+interval '30 days',now());
    insert into gc_private.usage_day(day,actor,calls)
    select (now() at time zone 'Asia/Seoul')::date, actor, calls
      from (values ('global:live',100),('global:test',100),('free:test',40)) v(actor,calls);
  `);
  const reserve = async (actor = "a", env = "test") =>
    (
      await db.query("select public.gc_membership_v2($1,$2,true) as q", [
        actor.repeat(64),
        env,
      ])
    ).rows[0].q;
  assert.equal((await reserve()).status, "global");
  await assert.rejects(
    db.exec("insert into gc_private.capacity values ('test',131)"),
    { code: "23514" },
  );
  await db.exec("insert into gc_private.capacity values ('test',130)");
  await db.exec(sql);
  for (const role of ["anon", "authenticated", "service_role"]) {
    await db.exec("set role " + role);
    await assert.rejects(
      db.exec("update gc_private.capacity set daily_calls=0"),
      { code: "42501" },
    );
    await db.exec("reset role");
  }
  await db.exec("set role service_role");
  assert.equal((await reserve("b", "live")).status, "global");
  assert.equal((await reserve("c")).status, "global");
  const accepted = await reserve();
  assert.equal(accepted.plan, "business");
  assert.equal(accepted.remaining, 1999);
  await db.exec(
    "reset role; update gc_private.usage_day set calls=129 where actor='global:test'; update gc_private.meters set recent=null",
  );
  assert.equal((await reserve()).remaining, 1998);
  await db.exec("update gc_private.meters set recent=null");
  const denied = await reserve();
  assert.equal(denied.status, "global");
  assert.equal(denied.remaining, 1998);
  assert.equal(
    (
      await db.query(
        "select calls from gc_private.usage_day where actor='global:test'",
      )
    ).rows[0].calls,
    130,
  );
});

test("signed Polar events through the webhook, SQL and membership reader", async (t) => {
  const db = await PGlite.create();
  const original = { ...process.env };
  Object.assign(process.env, env);
  t.after(async () => {
    for (const key of Object.keys(env)) {
      if (original[key] === undefined) delete process.env[key];
      else process.env[key] = original[key];
    }
    await db.close();
  });
  await db.exec(
    "create role anon;create role authenticated;create role service_role;",
  );
  const sql = execFileSync(process.execPath, ["scripts/new-database.mjs"], {
    encoding: "utf8",
  });
  await db.exec(sql);
  for (const role of ["anon", "authenticated"]) {
    await db.exec("set role " + role);
    for (const call of [
      "public.gc_event('{}'::jsonb)",
      "public.gc_membership_v2(repeat('a',64),'test',false)",
      "* from gc_private.purchases",
    ]) {
      await assert.rejects(db.query("select " + call), { code: "42501" });
    }
    await db.exec("reset role");
  }
  await db.exec("set role service_role");
  // Only the HTTP transport is replaced. No external network or credentials.
  let current,
    cancellations = 0;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.startsWith("https://sandbox-api.polar.sh/")) {
      assert.equal(options.headers.Authorization, "Bearer test-only");
      assert.equal(
        url,
        "https://sandbox-api.polar.sh/v1/subscriptions/" + current.id,
      );
      if (options.method === "DELETE") {
        cancellations++;
        current = { ...current, status: "canceled", ended_at: date(0) };
      } else assert.equal(options.method, "GET");
      return Response.json(current);
    }
    const body = JSON.parse(options.body);
    assert.equal(options.headers.apikey, "fixture");
    if (url === env.SUPABASE_URL + "/rest/v1/rpc/gc_event") {
      assert.equal(body.p.env, "test");
      return Response.json(
        (
          await db.query("select public.gc_event($1) as ok", [
            JSON.stringify(body.p),
          ])
        ).rows[0].ok,
      );
    }
    if (url.endsWith("/gc_refund_period")) {
      return Response.json(
        (
          await db.query(
            "select public.gc_refund_period($1,$2,$3,$4) as period",
            [body.p_env, body.p_order, body.p_actor, body.p_binding],
          )
        ).rows[0].period,
      );
    }
    assert.equal(url, env.SUPABASE_URL + "/rest/v1/rpc/gc_membership_v2");
    return Response.json(
      (
        await db.query("select public.gc_membership_v2($1,$2,$3,$4,$5) as q", [
          body.p_actor,
          body.p_env,
          body.p_reserve,
          body.p_premium,
          body.p_action ?? "basic",
        ])
      ).rows[0].q,
    );
  });
  let seq = 0;
  async function deliver(
    type,
    data,
    expected = 200,
    key = env.POLAR_WEBHOOK_SECRET,
  ) {
    const time = Math.floor(Date.now() / 1000);
    const msg = "fixture-" + ++seq;
    const raw = Buffer.from(JSON.stringify({ type, timestamp: date(0), data }));
    const sig = createHmac("sha256", key)
      .update(msg + "." + time + ".")
      .update(raw)
      .digest("base64");
    const req = Object.assign([raw.subarray(0, 10), raw.subarray(10)], {
      method: "POST",
      headers: {
        "webhook-id": msg,
        "webhook-timestamp": String(time),
        "webhook-signature": "v1," + sig,
      },
    });
    const res = {
      setHeader() {},
      status(n) {
        this.code = n;
        return this;
      },
      end() {},
      json() {},
    };
    if (process.env.GC_TEST_EDGE === "yes") {
      const result = await sandboxHook(
        new Request("https://fixture.invalid", {
          method: "POST",
          headers: req.headers,
          body: raw,
        }),
        env,
      );
      assert.equal(result.status, expected, type);
      return;
    }
    await webhook(req, res);
    assert.equal(res.code, expected, type);
  }
  for (const [i, sku] of skus.entries()) {
    await t.test(sku, async () => {
      const user = "customer-" + i;
      const read = () => membership(user, env);
      const customer = {
        id: id(i + 20),
        external_id: actorFor(user, env),
        organization_id: env.POLAR_ORGANIZATION_ID,
      };
      const base = {
        customer,
        customer_id: customer.id,
        product_id: checkoutPayload(
          customer.external_id,
          { ...env, NEXTAUTH_URL: "https://fixture.invalid" },
          sku,
        ).products[0],
        currency: "usd",
      };
      const amount = products[sku];
      const pack = sku.startsWith("credits_");
      const sub = {
        ...base,
        id: id(i + 30),
        status: "active",
        amount,
        recurring_interval: sku.split("_")[1],
        recurring_interval_count: 1,
        current_period_end: date(86400),
        created_at: date(-90),
      };
      const paid = {
        ...base,
        id: id(i + 40),
        status: "paid",
        paid: true,
        billing_reason: pack ? "purchase" : "subscription_create",
        subscription: pack ? null : sub,
        subscription_id: pack ? null : sub.id,
        subtotal_amount: amount,
        net_amount: amount,
        total_amount: amount,
        tax_amount: 0,
        discount_amount: 0,
        refunded_amount: 0,
      };
      await deliver("order.paid", paid, 400, "wrong-key");
      assert.equal((await read()).remaining, 3);
      if (!pack) {
        if (i % 2) await deliver("order.paid", paid);
        else await deliver("subscription.created", sub);
        assert.equal((await read()).plan, "free");
        if (i % 2) await deliver("subscription.created", sub);
      }
      await deliver("order.paid", paid);
      await deliver("order.paid", paid);
      const tier = pack ? "free" : sku.split("_")[0];
      const active = await read();
      cancellations = 0;
      current = sub;
      await deliver(
        "order.refunded",
        { ...paid, status: "partially_refunded", refunded_amount: 1 },
        204,
      );
      assert.deepEqual(await read(), active);
      assert.equal(cancellations, 0);
      assert.equal(active.plan, tier);
      assert.equal(active.remaining, pack ? 3 : tier === "pro" ? 500 : 2000);
      assert.equal(active.credits, pack ? Number(sku.split("_")[1]) : 0);
      assert.equal(
        (await membership(user, { ...env, STORE_MODE: "live" })).plan,
        "free",
      );
      assert.equal((await membership("unrelated", env)).plan, "free");
      const reserve = (action) =>
        rpc(
          "gc_membership_v2",
          {
            p_actor: customer.external_id,
            p_env: "test",
            p_reserve: true,
            p_premium: action === "bundle",
            p_action: action,
          },
          env,
        );
      const campaign = await reserve("bundle");
      assert.equal(campaign.status, pack ? "upgrade" : "ok");
      if (pack) {
        assert.equal((await reserve("translate")).remaining, 1);
        assert.equal((await reserve("translate")).status, "translation_limit");
        assert.equal((await read()).credits, active.credits);
      } else {
        assert.equal(campaign.remaining, active.remaining - 5);
      }
      if (!pack) {
        const renewal = {
          ...sub,
          modified_at: date(-75),
          current_period_end: date(172800),
        };
        await deliver("subscription.updated", renewal);
        current = renewal;
        assert.equal((await read()).plan, "free");
        const invoice = {
          ...paid,
          id: id(i + 60),
          subscription: renewal,
          billing_reason: "subscription_cycle",
        };
        await deliver("order.paid", invoice);
        await deliver("order.paid", invoice);
        assert.equal((await read()).plan, tier);
        assert.equal((await read()).remaining, active.remaining - 5);
        await deliver("order.refunded", {
          ...paid,
          refunded_amount: amount,
          status: "refunded",
        });
        assert.equal((await read()).plan, tier);
        Object.assign(paid, invoice);
        assert.equal(cancellations, 0);
        await deliver("subscription.updated", {
          ...renewal,
          modified_at: date(-60),
          cancel_at_period_end: true,
        });
        await deliver("subscription.created", sub);
        assert.equal((await read()).state, "cancelled");
        assert.equal((await read()).plan, tier);
        if (i % 2) {
          current = { ...current, status: "canceled", ended_at: date(-30) };
          await deliver("subscription.revoked", {
            ...sub,
            modified_at: date(-30),
            ended_at: date(-30),
            status: "canceled",
          });
          assert.equal((await read()).plan, "free");
        }
      }
      await deliver("order.refunded", {
        ...paid,
        refunded_amount: amount,
        status: "refunded",
      });
      await deliver("order.refunded", {
        ...paid,
        refunded_amount: amount,
        status: "refunded",
      });
      assert.equal(cancellations, pack || i % 2 ? 0 : 1);
      await deliver("order.paid", paid);
      assert.equal((await read()).plan, "free");
      assert.equal((await read()).credits, 0);
      if (!pack && i % 2 === 0) {
        const waiting = await read();
        assert.equal(waiting.subscription, sub.id);
        assert.equal(waiting.state, "cancelled");
        assert.equal((await reserve("bundle")).status, "upgrade");
        await deliver("subscription.revoked", {
          ...sub,
          modified_at: date(-20),
          ended_at: date(-20),
          status: "canceled",
        });
        assert.equal((await read()).subscription, null);
      }
    });
  }
});
