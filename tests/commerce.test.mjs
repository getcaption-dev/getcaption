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
  LEMON_PRO_MONTH_ID: "123",
  LEMON_PRO_YEAR_ID: "124",
  LEMON_BUSINESS_MONTH_ID: "125",
  LEMON_BUSINESS_YEAR_ID: "126",
  LEMON_CREDITS_ID: "127",
  LEMON_API_KEY: "fixture",
  LEMON_WEBHOOK_SECRET: "k".repeat(32),
  ACCOUNT_SECRET: "a".repeat(32),
  STORE_MODE: "test",
  SUPABASE_SECRET_KEY: "fixture",
  SUPABASE_URL: "https://test.supabase.co",
  NEXTAUTH_URL: "https://shop.example",
};
const actor = actorFor("abc", e);
const custom = checkoutPayload(actor, e, "pro_month").data.attributes
  .checkout_data.custom;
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
      total: 999,
      subtotal: 999,
      discount_total: 0,
      test_mode: true,
      first_order_item: { variant_id: 123, price: 999, quantity: 1 },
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
  assert.equal(
    checkoutPayload(actor, e, "pro_month").data.attributes.custom_price,
    999,
  );
  await assert.rejects(
    checkout(actor, e, "pro_month", async () =>
      Response.json({
        data: { attributes: { url: "https://example.org/checkout/test" } },
      }),
    ),
  );
  assert.equal(verify(event).actor, actor);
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
    { discount_total: 999 },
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
test("subscription callbacks map variants and expiry", () => {
  const data = {
    id: "1",
    type: "subscriptions",
    attributes: {
      store_id: 9,
      test_mode: true,
      order_id: 10,
      updated_at: new Date().toISOString(),
      status: "cancelled",
      ends_at: new Date().toISOString(),
      variant_id: 125,
    },
  };
  const p = verify({ data, meta: { event_name: "subscription_cancelled" } });
  assert.equal(p.sku, "business_month");
  assert.equal(p.until, data.attributes.ends_at);
  assert.throws(() =>
    verify({
      data: { ...data, attributes: { ...data.attributes, variant_id: 999 } },
      meta: { event_name: "subscription_updated" },
    }),
  );
});
test("all prices and annual savings", () => {
  for (const [sku, price] of Object.entries({
    pro_month: 999,
    pro_year: 9590,
    business_month: 2999,
    business_year: 28790,
    credits: 499,
  })) {
    assert.equal(
      checkoutPayload(actor, e, sku).data.attributes.custom_price,
      price,
    );
  }
  assert.throws(() => checkoutPayload(actor, e, "other"));
});
test("CSV templates round trip, reject over 500 products and escape formulas", () => {
  const rows = parseCatalog(toCsv());
  assert.deepEqual(rows, examples);
  assert.throws(() => parseCatalog(toCsv(Array(501).fill(rows[0]))));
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
          return Response.json({
            status: "ok",
            plan: "free",
            remaining: 2,
            credits: 0,
          });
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
