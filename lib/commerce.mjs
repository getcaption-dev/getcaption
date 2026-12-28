import { createHmac, timingSafeEqual } from "node:crypto";
import { products, canonical, environment, tiers } from "./plans.mjs";
const mac = (key, s) => createHmac("sha256", key).update(s).digest("hex");
export const actorFor = (id, e) => mac(e.ACCOUNT_SECRET, "google:" + id);
const variant = (sku, e) => e["LEMON_" + sku.toUpperCase() + "_ID"];
const skus = Object.keys(products);
export function configured(e) {
  const ids = skus.map((k) => variant(k, e));
  return Boolean(
    ["test", "live"].includes(e.STORE_MODE) &&
    e.LEMON_API_KEY &&
    /^\d+$/.test(e.LEMON_STORE_ID) &&
    ids.every((id) => /^[1-9]\d*$/.test(id)) &&
    new Set(ids).size === ids.length &&
    e.LEMON_WEBHOOK_SECRET?.length >= 24 &&
    e.ACCOUNT_SECRET?.length >= 32 &&
    /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(e.SUPABASE_URL) &&
    e.SUPABASE_SECRET_KEY,
  );
}
function proof(actor, sku, e) {
  return mac(
    e.ACCOUNT_SECRET,
    [
      actor,
      e.STORE_MODE,
      e.LEMON_STORE_ID,
      variant(sku, e),
      products[sku],
    ].join(":"),
  );
}
export function checkoutPayload(actor, e, sku) {
  if (!skus.includes(sku)) throw Error("sku");
  const id = variant(sku, e);
  return {
    data: {
      type: "checkouts",
      attributes: {
        custom_price: products[sku],
        test_mode: e.STORE_MODE === "test",
        product_options: {
          enabled_variants: [Number(id)],
          redirect_url: canonical(e) + "/?checkout=return",
        },
        checkout_options: { discount: false, embed: false },
        checkout_data: { custom: { actor, proof: proof(actor, sku, e) } },
        expires_at: new Date(Date.now() + 1800000).toISOString(),
      },
      relationships: {
        store: { data: { type: "stores", id: e.LEMON_STORE_ID } },
        variant: { data: { type: "variants", id } },
      },
    },
  };
}
export async function checkout(actor, e, sku, send = fetch) {
  const res = await send("https://api.lemonsqueezy.com/v1/checkouts", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
    headers: {
      Accept: "application/vnd.api+json",
      "Content-Type": "application/vnd.api+json",
      Authorization: "Bearer " + e.LEMON_API_KEY,
    },
    body: JSON.stringify(checkoutPayload(actor, e, sku)),
  });
  if (!res.ok) throw Error("checkout");
  const url = new URL((await res.json()).data.attributes.url);
  if (
    url.protocol !== "https:" ||
    !url.hostname.endsWith(".lemonsqueezy.com") ||
    !url.pathname.startsWith("/checkout/")
  )
    throw Error("checkout host");
  return url.href;
}

export async function portal(sub, e) {
  if (!/^\d+$/.test(sub)) throw Error("subscription");
  const r = await fetch(
    "https://api.lemonsqueezy.com/v1/subscriptions/" + sub,
    {
      headers: {
        Authorization: "Bearer " + e.LEMON_API_KEY,
        Accept: "application/vnd.api+json",
      },
      redirect: "error",
      signal: AbortSignal.timeout(6000),
    },
  );
  if (!r.ok) throw Error("portal");
  const a = (await r.json()).data.attributes;
  const url = new URL(a.urls.customer_portal);
  if (
    String(a.store_id) !== e.LEMON_STORE_ID ||
    a.test_mode !== (e.STORE_MODE === "test") ||
    url.protocol !== "https:" ||
    !url.hostname.endsWith(".lemonsqueezy.com")
  )
    throw Error("portal");
  return url.href;
}
export function verifyOrder(raw, signature, e) {
  if (
    typeof signature !== "string" ||
    !/^[0-9a-f]{64}$/.test(signature) ||
    !timingSafeEqual(
      Buffer.from(signature),
      Buffer.from(mac(e.LEMON_WEBHOOK_SECRET, raw)),
    )
  )
    throw Error("signature");
  const { meta, data } = JSON.parse(raw.toString("utf8"));
  const event = meta.event_name,
    a = data.attributes,
    env = e.STORE_MODE;
  if (
    String(a.store_id) !== e.LEMON_STORE_ID ||
    a.test_mode !== (env === "test") ||
    !/^\d+$/.test(data.id)
  )
    throw Error("store");
  const changed = a.updated_at;
  if (event === "subscription_payment_refunded") {
    if (
      data.type !== "subscription-invoices" ||
      !/^\d+$/.test(a.subscription_id) ||
      !Number.isFinite(Date.parse(changed))
    )
      throw Error("invoice");
    return {
      kind: "refund_invoice",
      env,
      sub: String(a.subscription_id),
      changed,
    };
  }
  if (data.type === "subscriptions" && event.startsWith("subscription_")) {
    const sku = skus.find((k) => variant(k, e) === String(a.variant_id));
    const until = a.status === "cancelled" ? a.ends_at : a.renews_at;
    if (
      !sku ||
      sku === "credits" ||
      !/^\d+$/.test(a.order_id) ||
      !Number.isFinite(Date.parse(changed)) ||
      (["active", "cancelled"].includes(a.status) &&
        !Number.isFinite(Date.parse(until)))
    )
      throw Error("subscription");
    return {
      kind: "subscription",
      env,
      order: String(a.order_id),
      sub: String(data.id),
      sku,
      state: a.status,
      until,
      changed,
    };
  }
  if (!["order_created", "order_refunded"].includes(event)) return null;
  const line = a.first_order_item,
    custom = meta.custom_data;
  const sku = skus.find((k) => variant(k, e) === String(line?.variant_id));
  if (
    data.type !== "orders" ||
    !sku ||
    !/^[a-f0-9]{64}$/.test(custom?.actor) ||
    custom.proof !== proof(custom.actor, sku, e)
  )
    throw Error("binding");
  const refund = event === "order_refunded",
    price = products[sku];
  if (
    refund
      ? !["refunded", "partial_refund"].includes(a.status)
      : a.status !== "paid" ||
        a.refunded !== false ||
        a.currency !== "USD" ||
        a.subtotal !== price ||
        a.discount_total !== 0 ||
        a.total < price ||
        !Number.isSafeInteger(a.total) ||
        line.quantity !== 1 ||
        line.price !== price
  )
    throw Error("payment");
  return {
    kind: "order",
    env,
    order: String(data.id),
    actor: custom.actor,
    sku,
    refund,
  };
}
export async function membership(id, e) {
  const result = await rpc(
    "gc_membership",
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
