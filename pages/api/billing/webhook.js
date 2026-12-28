import { verifyOrder, rpc, configured } from "../../../lib/commerce.mjs";
export const config = { api: { bodyParser: false } };
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).end();
  if (!configured(process.env)) return res.status(503).end();
  let order;
  try {
    const chunks = [];
    let n = 0;
    for await (const chunk of req) {
      n += chunk.length;
      if (n > 128 * 1024) return res.status(413).end();
      chunks.push(chunk);
    }
    order = verifyOrder(
      Buffer.concat(chunks),
      req.headers["x-signature"],
      process.env,
    );
  } catch {
    return res.status(400).end();
  }
  if (!order) return res.status(204).end();
  try {
    if (await rpc("gc_record_order", order, process.env))
      return res.status(200).json({ ok: true });
  } catch {}
  return res.status(503).end();
}
