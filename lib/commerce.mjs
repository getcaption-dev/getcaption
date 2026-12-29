import { createHmac } from "node:crypto";
import { createPolar, webhooks } from "@polar-sh/sdk/2026-10";
import { isPack, products, canonical, environment, tiers } from "./plans.mjs";
export const actorFor = (id, e) =>
  createHmac("sha256", e.ACCOUNT_SECRET)
    .update("google:" + id)
    .digest("hex");
const original = (sku, e) => e["POLAR_" + sku.toUpperCase() + "_ID"];
const oldPrices = {
  pro_month: 999,
  pro_year: 9590,
  business_month: 2999,
  business_year: 28790,
  credits: 499,
};
const staged = (e) =>
  Boolean(e.POLAR_CREDITS_ID) ||
  skus.some((k) => e["POLAR_V2_" + k.toUpperCase() + "_ID"]);
export const productField = (sku, e) =>
  (staged(e) ? "POLAR_V2_" : "POLAR_") + sku.toUpperCase() + "_ID";
const product = (sku, e) => e[productField(sku, e)];
function catalog(e) {
  const entries = skus.map((sku) => ({
    sku,
    id: product(sku, e),
    price: products[sku],
  }));
  if (staged(e))
    for (const [sku, price] of Object.entries(oldPrices))
      entries.push({ sku, price, id: original(sku, e) });
  return entries;
}
const skus = Object.keys(products);
const uuid = (v) =>
  typeof v === "string" &&
  /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(v);
export function configured(e) {
  const production =
    e.VERCEL_ENV === "production" ||
    (!e.VERCEL_ENV &&
      process.env.GC_NETLIFY_PRODUCTION === "yes" &&
      e.URL === "https://www.getcaption.ai" &&
      !!e.SITE_ID);
  const ids = catalog(e).map((item) => item.id);
  return Boolean(
    ["test", "live"].includes(e.STORE_MODE) &&
    (e.STORE_MODE !== "test" || !production) &&
    (e.STORE_MODE !== "live" ||
      (production && e.NEXTAUTH_URL === "https://www.getcaption.ai")) &&
    e.POLAR_ACCESS_TOKEN &&
    uuid(e.POLAR_ORGANIZATION_ID) &&
    ids.every(uuid) &&
    new Set(ids).size === ids.length &&
    e.POLAR_WEBHOOK_SECRET?.length >= 24 &&
    e.ACCOUNT_SECRET?.length >= 32 &&
    /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(e.SUPABASE_URL) &&
    e.SUPABASE_SECRET_KEY,
  );
}
// Missing cancellation credentials must block new live sales, never access or refunds.
export function checkoutEnabled(e) {
  return (
    e.CHECKOUT_ENABLED === "true" &&
    (e.STORE_MODE === "test" ||
      (e.STORE_MODE === "live" && Boolean(e.POLAR_SUBSCRIPTION_TOKEN?.trim())))
  );
}
function client(e) {
  if (!configured(e)) throw Error("configuration");
  return createPolar({
    accessToken: e.POLAR_ACCESS_TOKEN,
    environment: e.STORE_MODE === "test" ? "sandbox" : "production",
    timeout: 8,
  });
}
function redirect(value, e, checkout) {
  const url = new URL(value);
  if (
    url.origin !==
      (e.STORE_MODE === "test"
        ? "https://sandbox.polar.sh"
        : "https://polar.sh") ||
    url.username ||
    url.password ||
    (checkout && !url.pathname.startsWith("/checkout/"))
  )
    throw Error("billing URL");
  return url.href;
}
export function checkoutPayload(actor, e, sku) {
  if (!skus.includes(sku) || !/^[a-f0-9]{64}$/.test(actor))
    throw Error("checkout");
  return {
    products: [product(sku, e)],
    external_customer_id: actor,
    allow_discount_codes: false,
    allow_trial: false,
    currency: "usd",
    success_url: canonical(e) + "/?checkout=return",
    return_url: canonical(e) + "/",
  };
}
export async function checkProduct(e, sku, api = client(e)) {
  if (!skus.includes(sku)) throw Error("sku");
  const item = await api.products.get(product(sku, e));
  const recurring = !isPack(sku);
  const prices = item.prices.filter((p) => !p.is_archived);
  const price = prices[0];
  if (
    item.id !== product(sku, e) ||
    item.organization_id !== e.POLAR_ORGANIZATION_ID ||
    item.is_archived ||
    item.trial_interval ||
    item.is_recurring !== recurring ||
    (recurring &&
      (item.recurring_interval !== sku.split("_")[1] ||
        item.recurring_interval_count !== 1)) ||
    prices.length !== 1 ||
    price.amount_type !== "fixed" ||
    price.price_currency !== "usd" ||
    price.price_amount !== products[sku]
  )
    throw Error("product settings");
}
export async function checkout(actor, e, sku, api = client(e)) {
  await checkProduct(e, sku, api);
  const result = await api.checkouts.create(checkoutPayload(actor, e, sku));
  if (
    result.amount !== products[sku] ||
    result.currency !== "usd" ||
    result.product_id !== product(sku, e) ||
    result.organization_id !== e.POLAR_ORGANIZATION_ID
  )
    throw Error("catalog");
  return redirect(result.url, e, true);
}
export async function portal(actor, e, api = client(e)) {
  const session = await api.customerSessions.create({
    external_customer_id: actor,
    return_url: canonical(e) + "/",
  });
  if (
    session.customer.external_id !== actor ||
    session.customer.organization_id !== e.POLAR_ORGANIZATION_ID
  )
    throw Error("customer");
  return redirect(session.customer_portal_url, e, false);
}
function matchesPaidPrice(a, price) {
  const {
    subtotal_amount: subtotal,
    net_amount: net,
    tax_amount: tax,
    total_amount: total,
  } = a;
  return (
    a.discount_amount === 0 &&
    [subtotal, net, tax, total].every(Number.isSafeInteger) &&
    tax >= 0 &&
    net > 0 &&
    net + tax === total &&
    ((net === price && subtotal === price) ||
      (total === price && (subtotal === price || subtotal === net)))
  );
}
export async function verifyOrder(raw, headers, e) {
  const { type, data: a } = await webhooks.validateEvent(
    raw,
    headers,
    e.POLAR_WEBHOOK_SECRET,
  );
  const order = ["order.paid", "order.refunded"].includes(type);
  if (!order && !type.startsWith("subscription.")) return null;
  const actor = a.customer?.external_id,
    env = e.STORE_MODE;
  const matches = catalog(e).filter((item) => item.id === a.product_id);
  if (matches.length !== 1 || !uuid(a.product_id)) throw Error("binding");
  const [{ sku, price }] = matches;
  if (
    !sku ||
    !uuid(a.id) ||
    !a.product_id ||
    a.customer?.organization_id !== e.POLAR_ORGANIZATION_ID ||
    !/^[a-f0-9]{64}$/.test(actor) ||
    a.customer.id !== a.customer_id ||
    !uuid(a.customer_id)
  )
    throw Error("binding");
  const sub = order ? a.subscription_id : a.id;
  const pack = sku === "credits" || isPack(sku);
  if (pack ? !order || sub != null : !uuid(sub)) throw Error("subscription");
  const binding = pack ? null : [actor, sub, sku].join(":");
  if (order) {
    const refund = type === "order.refunded";
    // A partial refund cannot create or reactivate a grant.
    if (
      refund &&
      a.status === "partially_refunded" &&
      Number.isSafeInteger(a.refunded_amount) &&
      a.refunded_amount > 0
    )
      return null;
    if (
      refund
        ? a.status !== "refunded" ||
          !Number.isSafeInteger(a.refunded_amount) ||
          a.refunded_amount <= 0
        : a.status !== "paid" ||
          a.paid !== true ||
          a.refunded_amount !== 0 ||
          a.currency !== "usd" ||
          !matchesPaidPrice(a, price) ||
          !(pack
            ? a.billing_reason === "purchase"
            : ["subscription_create", "subscription_cycle"].includes(
                a.billing_reason,
              ))
    )
      throw Error("payment");
    const until = pack
      ? null
      : a.items?.[0]?.end_timestamp ||
        (refund ? null : a.subscription?.current_period_end);
    if (
      !pack &&
      !refund &&
      (!Number.isFinite(Date.parse(until)) ||
        a.subscription?.id !== sub ||
        a.subscription?.product_id !== a.product_id)
    )
      throw Error("period");
    return {
      kind: "order",
      env,
      order: a.id,
      actor,
      sku,
      refund,
      ...(refund &&
        !pack && { sub, customerId: a.customer_id, productId: a.product_id }),
      binding,
      until,
    };
  }
  const changed = a.modified_at || a.created_at;
  const until = a.current_period_end;
  if (
    !Number.isFinite(Date.parse(changed)) ||
    !Number.isFinite(Date.parse(until))
  )
    throw Error("date");
  const valid =
    a.status === "active" &&
    a.amount === price &&
    a.currency === "usd" &&
    a.recurring_interval === sku.split("_")[1] &&
    a.recurring_interval_count === 1 &&
    !a.ended_at;
  const state = valid
    ? a.cancel_at_period_end
      ? "cancelled"
      : "active"
    : a.ended_at
      ? "expired"
      : "inactive";
  return {
    kind: "subscription",
    env,
    order: binding,
    sub,
    sku,
    state,
    until,
    changed,
  };
}
// Use the original paid period, not the subscription's latest period in a refund payload.
export async function applyEvent(event, e) {
  await rpc("gc_event", { p: event }, e);
  if (!event.refund || !event.sub) return;
  const period = await rpc(
    "gc_refund_period",
    {
      p_env: event.env,
      p_order: event.order,
      p_actor: event.actor,
      p_binding: event.binding,
    },
    e,
  );
  const end = Date.parse(period);
  if (!Number.isFinite(end)) throw Error("missing original period");
  if (end <= Date.now()) return;
  const token = e.POLAR_SUBSCRIPTION_TOKEN;
  if (
    !token ||
    !["test", "live"].includes(e.STORE_MODE) ||
    event.env !== e.STORE_MODE
  )
    throw Error("subscription configuration");
  const origin =
    event.env === "test"
      ? "https://sandbox-api.polar.sh"
      : "https://api.polar.sh";
  const call = async (method) => {
    const response = await fetch(origin + "/v1/subscriptions/" + event.sub, {
      method,
      redirect: "error",
      signal: AbortSignal.timeout(5000),
      headers: { Authorization: "Bearer " + token, "Polar-Version": "2026-10" },
    });
    if (!response.ok) throw Error("subscription request");
    const data = await response.json();
    if (
      data.id !== event.sub ||
      data.product_id !== (event.productId ?? product(event.sku, e)) ||
      !catalog(e).some(
        (item) => item.sku === event.sku && item.id === data.product_id,
      ) ||
      data.customer_id !== event.customerId ||
      data.customer?.external_id !== event.actor ||
      data.customer?.organization_id !== e.POLAR_ORGANIZATION_ID
    )
      throw Error("subscription mismatch");
    return data;
  };
  const current = await call("GET");
  if (current.ended_at || current.status === "canceled") return;
  const currentEnd = Date.parse(current.current_period_end);
  if (currentEnd > end) return;
  if (currentEnd !== end || current.status !== "active")
    throw Error("unconfirmed period");
  const ended = await call("DELETE");
  if (!ended.ended_at && ended.status !== "canceled")
    throw Error("termination unconfirmed");
}
export async function membership(id, e) {
  const result = await rpc(
    "gc_membership_v2",
    {
      p_actor: actorFor(id, e),
      p_env: environment(e),
      p_reserve: false,
      p_premium: false,
    },
    e,
  );
  if (!Object.hasOwn(tiers, result?.plan) || result.status !== "ok")
    throw Error("membership");
  return result;
}
export async function rpc(name, params, e) {
  const key = e.SUPABASE_SECRET_KEY;
  const r = await fetch(e.SUPABASE_URL + "/rest/v1/rpc/" + name, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(6000),
    headers: {
      "Content-Type": "application/json",
      apikey: key,
      ...(!key.startsWith("sb_secret_") && { Authorization: "Bearer " + key }),
    },
    body: JSON.stringify(params),
  });
  if (!r.ok) throw Error("database");
  const ok = await r.json();
  if (name === "gc_event" && ok !== true) throw Error("database");
  return ok;
}
