import { createHmac, timingSafeEqual } from "node:crypto";
export const price = 1900;
export function configured(e) {
  return (
    ["test", "live"].includes(e.STORE_MODE) &&
    !!e.LEMON_API_KEY &&
    /^\d+$/.test(e.LEMON_STORE_ID) &&
    /^\d+$/.test(e.LEMON_VARIANT_ID) &&
    e.LEMON_WEBHOOK_SECRET?.length >= 24 &&
    e.ACCOUNT_SECRET?.length >= 32 &&
    /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(e.SUPABASE_URL) &&
    !!e.SUPABASE_SECRET_KEY
  );
}
const mac = (key, s) => createHmac("sha256", key).update(s).digest("hex");
export const actorFor = (id, e) => mac(e.ACCOUNT_SECRET, "google:" + id);
const proof = (actor, e) =>
  mac(
    e.ACCOUNT_SECRET,
    [actor, e.STORE_MODE, e.LEMON_STORE_ID, e.LEMON_VARIANT_ID, price].join(
      ":",
    ),
  );
export function checkoutPayload(actor, e) {
  return {
    data: {
      type: "checkouts",
      attributes: {
        custom_price: price,
        test_mode: e.STORE_MODE === "test",
        product_options: {
          enabled_variants: [Number(e.LEMON_VARIANT_ID)],
          redirect_url: e.NEXTAUTH_URL + "/?checkout=return",
        },
        checkout_options: { discount: false, embed: false },
        checkout_data: { custom: { actor, proof: proof(actor, e) } },
        expires_at: new Date(Date.now() + 30 * 60000).toISOString(),
      },
      relationships: {
        store: { data: { type: "stores", id: e.LEMON_STORE_ID } },
        variant: { data: { type: "variants", id: e.LEMON_VARIANT_ID } },
      },
    },
  };
}
export async function checkout(actor, e, send = fetch) {
  const res = await send("https://api.lemonsqueezy.com/v1/checkouts", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
    headers: {
      Accept: "application/vnd.api+json",
      "Content-Type": "application/vnd.api+json",
      Authorization: "Bearer " + e.LEMON_API_KEY,
    },
    body: JSON.stringify(checkoutPayload(actor, e)),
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
  const a = data?.attributes,
    line = a?.first_order_item,
    custom = meta?.custom_data;
  if (!["order_created", "order_refunded"].includes(meta?.event_name))
    return null;
  if (
    data?.type !== "orders" ||
    !/^\d+$/.test(data.id) ||
    String(a?.store_id) !== e.LEMON_STORE_ID ||
    String(line?.variant_id) !== e.LEMON_VARIANT_ID ||
    a.test_mode !== (e.STORE_MODE === "test") ||
    !/^[0-9a-f]{64}$/.test(custom?.actor) ||
    custom.proof !== proof(custom.actor, e)
  )
    throw Error("binding");
  const refund = meta.event_name === "order_refunded";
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
    p_actor: custom.actor,
    p_order: e.STORE_MODE + ":" + e.LEMON_STORE_ID + ":" + data.id,
    p_refund: refund,
  };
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
  if (typeof ok !== "boolean") throw Error("database");
  return ok;
}
