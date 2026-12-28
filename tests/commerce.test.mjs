import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHmac } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import {
  configured,
  checkoutPayload,
  verifyOrder,
  checkout,
  actorFor,
} from "../lib/commerce.mjs";
import { parseCatalog, toCsv } from "../lib/csv.mjs";
import { draft, examples } from "../lib/studio.mjs";
import { limits, labels } from "../lib/options.mjs";
import { handle } from "../lib/gate.mjs";
const e = {
  LEMON_STORE_ID: "9",
  LEMON_VARIANT_ID: "123",
  LEMON_API_KEY: "fixture",
  LEMON_WEBHOOK_SECRET: "k".repeat(32),
  ACCOUNT_SECRET: "a".repeat(32),
  STORE_MODE: "test",
  SUPABASE_SECRET_KEY: "fixture",
  SUPABASE_URL: "https://test.supabase.co",
  NEXTAUTH_URL: "https://shop.example",
};
const actor = actorFor("abc", e);
const custom = checkoutPayload(actor, e).data.attributes.checkout_data.custom;
const event = {
  meta: { event_name: "order_created", custom_data: custom },
  data: {
    id: "10",
    type: "orders",
    attributes: {
      status: "paid",
      refunded: false,
      currency: "USD",
      store_id: 9,
      total: 1900,
      subtotal: 1900,
      discount_total: 0,
      test_mode: true,
      first_order_item: { variant_id: 123, price: 1900, quantity: 1 },
    },
  },
};
function verify(data, env = e) {
  const raw = Buffer.from(JSON.stringify(data));
  return verifyOrder(
    raw,
    createHmac("sha256", env.LEMON_WEBHOOK_SECRET).update(raw).digest("hex"),
    env,
  );
}
test("checkout binds user, store, SKU and price and rejects a foreign redirect", async () => {
  assert.equal(configured(e), true);
  assert.equal(configured({ ...e, STORE_MODE: "off" }), false);
  assert.equal(checkoutPayload(actor, e).data.attributes.custom_price, 1900);
  await assert.rejects(
    checkout(actor, e, async () =>
      Response.json({
        data: { attributes: { url: "https://example.org/checkout/test" } },
      }),
    ),
  );
  assert.equal(verify(event).p_actor, actor);
  assert.throws(() => verifyOrder(Buffer.from("{}"), "0".repeat(64), e));
  assert.throws(() => verify(event, { ...e, STORE_MODE: "live" }));
  assert.throws(() =>
    verify({
      ...event,
      meta: {
        ...event.meta,
        custom_data: { ...custom, actor: "b".repeat(64) },
      },
    }),
  );
  for (const patch of [
    { status: "pending" },
    { test_mode: false },
    { refunded: true },
    { store_id: 45 },
    { subtotal: 10 },
    { discount_total: 1900 },
    { currency: "EUR" },
    { first_order_item: { variant_id: 1 } },
  ]) {
    assert.throws(() =>
      verify({
        ...event,
        data: {
          ...event.data,
          attributes: { ...event.data.attributes, ...patch },
        },
      }),
    );
  }
});
test("orders are replay safe and isolated. Refunds dominate late payment events", async () => {
  const db = await PGlite.create();
  try {
    await db.exec(
      "create role anon;create role authenticated;create role service_role;create schema gc_private;",
    );
    const sql = await readFile("db/orders.sql", "utf8");
    await db.exec(sql);
    await db.exec(sql);
    const access = async (mode = "test") =>
      (await db.query("select public.gc_access($1,$2) as ok", [actor, mode]))
        .rows[0].ok;
    const add = async (refund = false, id = "10", user = actor) =>
      db.query("select public.gc_record_order($1,$2,$3)", [
        "test:9:" + id,
        user,
        refund,
      ]);
    await db.exec("set role anon");
    await assert.rejects(add(), /permission denied/);
    await db.exec("set role service_role");
    assert.equal(await access(), false);
    await add();
    await add();
    assert.equal(await access(), true);
    assert.equal(await access("live"), false);
    await assert.rejects(add(false, "10", "a".repeat(64)), /mismatch/);
    const refund = structuredClone(event);
    refund.meta.event_name = "order_refunded";
    refund.data.attributes.status = "refunded";
    assert.equal(verify(refund).p_refund, true);
    await add(true);
    await add();
    await add(true, "11");
    await add(false, "11");
    assert.equal(await access(), false);
  } finally {
    await db.close();
  }
});
test("CSV templates round trip, reject over 100 products and escape formulas", () => {
  const rows = parseCatalog(toCsv());
  assert.deepEqual(rows, examples);
  assert.throws(() => parseCatalog(toCsv(Array(101).fill(rows[0]))));
  assert.throws(() => parseCatalog("a,b\nfoo,bar"));
  assert.match(toCsv([{ ...rows[0], name: "=1+1" }]), /'=1\+1/);
  for (const product of rows) {
    for (const language of ["English", "한국어"]) {
      const fields = draft({ ...product, language });
      assert.equal(fields.length, 9);
      assert.equal(new Set(fields.slice(0, 3)).size, 3);
      assert.ok(fields.every((v, i) => v.length > 0 && v.length <= limits[i]));
    }
  }
});
test("one atomic reservation for a full kit, reject foreign input and bad outputs", async () => {
  const env = {
    ...e,
    AI_ENABLED: "true",
    OPENAI_API_KEY: "test",
    NEXTAUTH_SECRET: "b".repeat(32),
  };
  let calls = 0;
  async function run(body, output) {
    const req = {
      method: "POST",
      headers: { origin: e.NEXTAUTH_URL, "content-type": "application/json" },
      body,
    };
    const res = {
      setHeader() {},
      status(n) {
        this.code = n;
        return this;
      },
      json(data) {
        return { code: this.code || 200, data };
      },
    };
    return handle(
      "kit",
      req,
      res,
      async () => ({ user: { id: "1" } }),
      env,
      async (url, o) => {
        calls++;
        if (url.includes("supabase"))
          return Response.json({ status: "ok", remaining: 3 });
        assert.equal(JSON.parse(o.body).max_completion_tokens, 1200);
        return Response.json({
          choices: [{ message: { content: JSON.stringify(output) } }],
        });
      },
    );
  }
  const product = examples[0];
  assert.equal((await run({ ...product, features: " ".repeat(10) })).code, 400);
  assert.equal(calls, 0);
  const fields = draft(product);
  const result = await run(
    product,
    Object.fromEntries(labels.map((k, i) => [k, fields[i]])),
  );
  assert.deepEqual(result.data.captions, fields);
  assert.equal(calls, 2);
  assert.equal((await run(product, {})).code, 502);
});
