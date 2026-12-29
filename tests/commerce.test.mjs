import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHmac } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import {
  configured,
  checkoutEnabled,
  checkoutPayload,
  verifyOrder,
  checkout,
  actorFor,
} from "../lib/commerce.mjs";
import { parseCatalog, toCsv, channelCsv } from "../lib/csv.mjs";
import Papa from "papaparse";
import { channels } from "../lib/markets.mjs";
import { languages } from "../lib/plans.mjs";
import { draft, examples } from "../lib/studio.mjs";
import { limits, labels } from "../lib/options.mjs";
import { handle } from "../lib/gate.mjs";
const id = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const e = {
  POLAR_ORGANIZATION_ID: id(9),
  POLAR_PRO_MONTH_ID: id(1),
  POLAR_PRO_YEAR_ID: id(2),
  POLAR_BUSINESS_MONTH_ID: id(3),
  POLAR_BUSINESS_YEAR_ID: id(4),
  POLAR_CREDITS_50_ID: id(5),
  POLAR_CREDITS_150_ID: id(6),
  POLAR_CREDITS_500_ID: id(7),
  POLAR_ACCESS_TOKEN: "fixture",
  POLAR_WEBHOOK_SECRET: "k".repeat(32),
  ACCOUNT_SECRET: "a".repeat(32),
  STORE_MODE: "test",
  SUPABASE_SECRET_KEY: "fixture",
  SUPABASE_URL: "https://test.supabase.co",
  NEXTAUTH_URL: "https://shop.example",
};
const actor = actorFor("abc", e);

const customer = { id: id(7), external_id: actor, organization_id: id(9) };
const base = {
  customer,
  customer_id: customer.id,
  product_id: id(1),
  currency: "usd",
};
const sub = {
  ...base,
  id: id(8),
  status: "active",
  amount: 2999,
  recurring_interval: "month",
  recurring_interval_count: 1,
  current_period_end: new Date(Date.now() + 86400000).toISOString(),
  created_at: new Date().toISOString(),
};
const order = {
  ...base,
  id: id(10),
  paid: true,
  status: "paid",
  billing_reason: "subscription_create",
  subscription: sub,
  subscription_id: sub.id,
  subtotal_amount: 2999,
  net_amount: 2999,
  tax_amount: 0,
  total_amount: 2999,
  discount_amount: 0,
  refunded_amount: 0,
};
function verify(
  type,
  data,
  time = Math.floor(Date.now() / 1000),
  secret = e.POLAR_WEBHOOK_SECRET,
  store = e,
) {
  const raw = Buffer.from(JSON.stringify({ type, data }));
  const sig = createHmac("sha256", secret)
    .update("msg." + time + "." + raw)
    .digest("base64");
  return verifyOrder(
    raw,
    {
      "webhook-id": "msg",
      "webhook-timestamp": String(time),
      "webhook-signature": "v1," + sig,
    },
    store,
  );
}
test("V1 renewals and refunds keep their product while only V2 is sold", async () => {
  const live = { ...e, POLAR_CREDITS_ID: id(15) };
  assert.equal(configured(live), false);
  for (const [i, key] of [
    "PRO_MONTH",
    "PRO_YEAR",
    "BUSINESS_MONTH",
    "BUSINESS_YEAR",
    "CREDITS_50",
    "CREDITS_150",
    "CREDITS_500",
  ].entries())
    live["POLAR_V2_" + key + "_ID"] = id(20 + i);
  assert.ok(configured(live));
  assert.equal(configured({ ...live, POLAR_V2_PRO_MONTH_ID: id(3) }), false);
  assert.deepEqual(checkoutPayload(actor, live, "pro_month").products, [
    id(20),
  ]);
  assert.throws(() => checkoutPayload(actor, live, "credits"));
  const signed = (type, data) => verify(type, data, undefined, undefined, live);
  for (const [product_id, sku] of [
    [id(3), "business_month"],
    [id(20), "pro_month"],
  ]) {
    const subscription = { ...sub, product_id };
    const renewal = {
      ...order,
      product_id,
      subscription,
      billing_reason: "subscription_cycle",
    };
    assert.equal((await signed("order.paid", renewal)).sku, sku);
    assert.equal(
      (await signed("subscription.active", subscription)).state,
      "active",
    );
    assert.equal(
      (
        await signed("order.refunded", {
          ...renewal,
          status: "refunded",
          refunded_amount: 2999,
        })
      ).productId,
      product_id,
    );
  }
  await assert.rejects(signed("order.paid", order), /payment/);
  const oldPack = {
    ...order,
    product_id: id(15),
    subscription: null,
    subscription_id: null,
    billing_reason: "purchase",
    subtotal_amount: 499,
    net_amount: 499,
    total_amount: 499,
  };
  assert.equal((await signed("order.paid", oldPack)).sku, "credits");
});
test("Polar rejects mode mismatch, wrong totals and untrusted redirects", async () => {
  assert.ok(configured(e));
  assert.equal(configured({ ...e, VERCEL_ENV: "production" }), false);
  assert.equal(configured({ ...e, STORE_MODE: "live" }), false);
  const result = {
    amount: 2999,
    currency: "usd",
    organization_id: id(9),
    product_id: id(1),
    url: "https://sandbox.polar.sh/checkout/mock",
  };
  const go = (patch) =>
    checkout(actor, e, "pro_month", {
      products: {
        get: async () => ({
          id: id(1),
          organization_id: id(9),
          is_recurring: true,
          recurring_interval: "month",
          recurring_interval_count: 1,
          prices: [
            { amount_type: "fixed", price_currency: "usd", price_amount: 2999 },
          ],
        }),
      },
      checkouts: { create: async () => ({ ...result, ...patch }) },
    });
  assert.equal(await go({}), result.url);
  await assert.rejects(go({ amount: 12 }));
  await assert.rejects(go({ url: "https://example.com/checkout/test" }));
});
test("Polar signed payments require a matching organization, customer, price and period", async () => {
  const paid = await verify("order.paid", order);
  assert.equal(paid.actor, actor);
  assert.equal(paid.binding, (await verify("subscription.active", sub)).order);
  assert.equal(
    (
      await verify("subscription.updated", {
        ...sub,
        cancel_at_period_end: true,
      })
    ).state,
    "cancelled",
  );
  assert.equal(
    (await verify("subscription.updated", { ...sub, amount: 1 })).state,
    "inactive",
  );
  assert.equal(
    await verify("order.refunded", {
      ...order,
      status: "partially_refunded",
      refunded_amount: 1,
    }),
    null,
  );
  await assert.rejects(
    verify("order.refunded", { ...order, refunded_amount: 1 }),
  );
  await assert.rejects(verify("order.paid", order, 1));
  await assert.rejects(verify("order.paid", order, undefined, "wrong"));
  for (const patch of [
    { customer: { ...customer, organization_id: id(11) } },
    { customer_id: id(11) },
    { net_amount: 0 },
    { discount_amount: 1 },
    { subscription: null },
    { paid: false },
    { currency: "eur" },
    { refunded_amount: 1 },
  ])
    await assert.rejects(verify("order.paid", { ...order, ...patch }));
});
test("seven distinct checkout products bind the signed-in customer", () => {
  for (const [i, sku] of [
    "pro_month",
    "pro_year",
    "business_month",
    "business_year",
    "credits_50",
    "credits_150",
    "credits_500",
  ].entries()) {
    const payload = checkoutPayload(actor, e, sku);
    assert.deepEqual(payload.products, [id(i + 1)]);
    assert.equal(payload.external_customer_id, actor);
    assert.equal(payload.allow_trial, false);
  }
  assert.throws(() => checkoutPayload(actor, e, "other"));
});
test("channel exports preserve local facts, protect cells and enforce plan limits", () => {
  const rows = languages.map((language) => ({
    ...examples[1],
    language,
    name: "=1+2",
  }));
  assert.throws(() => parseCatalog(toCsv(rows)));
  assert.equal(parseCatalog(toCsv(rows), 200, true).length, 6);
  for (const channel of channels) {
    const file = Papa.parse(channelCsv(rows, channel, "pro"), { header: true });
    assert.deepEqual(file.errors, []);
    assert.deepEqual(
      file.data.map((p) => p.Market),
      ["US", "KR", "ES", "FR", "DE", "JP"],
    );
    assert.ok(file.data.every((p) => p.Product === "'=1+2"));
    if (channel === "Listing") assert.equal(file.data[5].Channel, "Rakuten");
  }
  assert.throws(() => channelCsv(rows.slice(5), "Listing", "free"));
  assert.throws(() => channelCsv(examples, "Shopify", "free"));
  assert.throws(() => channelCsv(examples, "constructor", "business"));
  const catalog = Array(1000).fill(examples[0]);
  assert.throws(() => channelCsv(catalog, "SEO", "pro"));
  assert.equal(
    Papa.parse(channelCsv(catalog, "SEO", "business"), { header: true }).data
      .length,
    1000,
  );
});

test("CSV templates round trip, reject over 1000 products and escape formulas", () => {
  const rows = parseCatalog(toCsv());
  assert.deepEqual(rows, examples);
  assert.throws(() => parseCatalog(toCsv(Array(1001).fill(rows[0]))));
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
  async function run(body, output, plan = "free", finish = "stop") {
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
            plan,
            remaining: 2,
            credits: 0,
          });
        const payload = JSON.parse(o.body);
        assert.equal(payload.max_completion_tokens, 1200);
        assert.equal(
          payload.model,
          plan === "free" ? "gpt-6-luna" : "gpt-5.4-mini",
        );
        assert.equal(payload.reasoning_effort, "none");
        assert.equal(payload.store, false);
        assert.equal(payload.response_format.json_schema.strict, true);
        assert.deepEqual(
          payload.response_format.json_schema.schema.required,
          labels,
        );
        return Response.json({
          choices: [
            {
              finish_reason: finish,
              message: { content: JSON.stringify(output) },
            },
          ],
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
  const valid = Object.fromEntries(labels.map((key, i) => [key, fields[i]]));
  for (const plan of ["pro", "business"]) {
    assert.equal((await run(product, valid, plan)).code, 200);
  }
  for (const patch of [
    { "Ad B": valid["Ad A"].toUpperCase() },
    { "Ad A": "Water-based serum that absorbs cleanly." },
    { "Ad B": "Try the 50 ml bottle." },
    { "Social caption": "No tag" },
    { Headline: " ".repeat(3) },
    { "Ad C": "X".repeat(121) },
    { unexpected: "extra" },
  ])
    assert.equal((await run(product, { ...valid, ...patch })).code, 502);
  assert.equal((await run(product, valid, "free", "length")).code, 502);
});

test("live checkout stays off outside a canonical production deployment", () => {
  const live = {
    ...e,
    STORE_MODE: "live",
    NEXTAUTH_URL: "https://www.getcaption.ai",
  };
  assert.equal(configured({ ...live, VERCEL_ENV: "preview" }), false);
  assert.equal(configured({ ...live, VERCEL_ENV: "production" }), true);
  const original = process.env.GC_NETLIFY_PRODUCTION;
  try {
    process.env.GC_NETLIFY_PRODUCTION = "yes";
    assert.equal(
      configured({ ...live, SITE_ID: "test", URL: "https://other.example" }),
      false,
    );
    assert.equal(
      configured({ ...live, SITE_ID: "test", URL: live.NEXTAUTH_URL }),
      true,
    );
  } finally {
    if (original === undefined) delete process.env.GC_NETLIFY_PRODUCTION;
    else process.env.GC_NETLIFY_PRODUCTION = original;
  }
});

test("new live sales need a cancellation token without blocking existing account access", () => {
  const env = {
    ...e,
    STORE_MODE: "live",
    NEXTAUTH_URL: "https://www.getcaption.ai",
    VERCEL_ENV: "production",
    CHECKOUT_ENABLED: "true",
  };
  assert.ok(configured(env));
  assert.equal(checkoutEnabled(env), false);
  assert.equal(
    checkoutEnabled({ ...env, POLAR_SUBSCRIPTION_TOKEN: " " }),
    false,
  );
  assert.equal(
    checkoutEnabled({ ...env, POLAR_SUBSCRIPTION_TOKEN: "fixture" }),
    true,
  );
  assert.equal(
    checkoutEnabled({
      ...env,
      POLAR_SUBSCRIPTION_TOKEN: "fixture",
      CHECKOUT_ENABLED: "false",
    }),
    false,
  );
  for (const count of [50, 150, 500])
    assert.equal(
      configured({
        ...env,
        ["POLAR_CREDITS_" + count + "_ID"]: undefined,
        POLAR_CREDITS_ID: id(10),
      }),
      false,
    );
});
test("only sandbox can open checkout before AI readiness and launch approval", async () => {
  const { checkoutAvailable } = await import("../lib/plans.mjs");
  for (const mode of ["test", "live", "off", null])
    for (const ai of [true, false])
      for (const enabled of [true, false])
        assert.equal(
          checkoutAvailable(mode, ai, enabled),
          mode === "test" || (mode === "live" && ai && enabled),
        );
});

test("paid orders match the catalog for inclusive and exclusive taxes", async () => {
  for (const [subtotal_amount, net_amount, total_amount] of [
    [2908, 2908, 2999],
    [2999, 2908, 2999],
    [2999, 2999, 3090],
  ]) {
    const p = await verify("order.paid", {
      ...order,
      subtotal_amount,
      net_amount,
      tax_amount: 91,
      total_amount,
    });
    assert.equal(p.sku, "pro_month");
  }
  for (const patch of [
    { tax_amount: -1, total_amount: 998 },
    { total_amount: 998 },
    { tax_amount: 91, net_amount: 909 },
    { subtotal_amount: 2908, net_amount: 2908, total_amount: 2908 },
  ])
    await assert.rejects(verify("order.paid", { ...order, ...patch }));
});
