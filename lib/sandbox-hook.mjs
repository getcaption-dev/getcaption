import { verifyOrder, applyEvent } from "./commerce.mjs";
import { Buffer } from "node:buffer";

export async function sandboxHook(request, env) {
  const reply = (status) =>
    new Response(null, { status, headers: { "cache-control": "no-store" } });
  if (request.method !== "POST") return reply(405);
  if (
    env.STORE_MODE !== "test" ||
    !env.SUPABASE_SECRET_KEY ||
    !(env.POLAR_WEBHOOK_SECRET?.length >= 24)
  )
    return reply(503);
  const headers = Object.fromEntries(request.headers);
  if (
    !headers["webhook-id"] ||
    !headers["webhook-signature"] ||
    !headers["webhook-timestamp"] ||
    !request.body
  )
    return reply(400);
  let order;
  try {
    const parts = [];
    let size = 0;
    for await (const chunk of request.body) {
      size += chunk.length;
      if (size > 131072) return reply(413);
      parts.push(chunk);
    }
    order = await verifyOrder(Buffer.concat(parts), headers, env);
  } catch {
    return reply(400);
  }
  if (!order) return reply(204);
  try {
    await applyEvent(order, env);
    return reply(200);
  } catch {
    return reply(503);
  }
}
