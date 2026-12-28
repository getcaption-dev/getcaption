import { getServerSession } from "next-auth/next";
import { authReady, authOptions } from "../../../lib/auth";
import { configured, actorFor, rpc, checkout } from "../../../lib/commerce.mjs";
import { draft } from "../../../lib/studio.mjs";
import { validProduct } from "../../../lib/options.mjs";
export const config = { api: { bodyParser: { sizeLimit: "256kb" } } };
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private,no-store");
  const action = req.query.action;
  if (!["access", "checkout", "batch"].includes(action))
    return res.status(404).end();
  if (req.method !== (action === "access" ? "GET" : "POST"))
    return res.status(405).end();
  const e = process.env;
  if (!authReady() || !configured(e)) return res.status(503).end();
  if (
    action !== "access" &&
    (req.headers.origin !== new URL(e.NEXTAUTH_URL).origin ||
      !/^application\/json(?:;|$)/i.test(req.headers["content-type"] || ""))
  )
    return res.status(403).end();
  try {
    const session = await getServerSession(req, res, authOptions);
    if (!session?.user?.id) return res.status(401).end();
    const actor = actorFor(session.user.id, e);
    const pro = await rpc(
      "gc_access",
      { p_actor: actor, p_env: e.STORE_MODE },
      e,
    );
    if (action === "access") return res.json({ pro });
    if (action === "checkout")
      return pro
        ? res.status(409).end()
        : res.json({ url: await checkout(actor, e) });
    if (!pro) return res.status(403).end();
    const rows = req.body;
    if (
      !Array.isArray(rows) ||
      !rows.length ||
      rows.length > 100 ||
      !rows.every(validProduct)
    )
      return res.status(400).end();
    return res.json({ data: rows.map(draft) });
  } catch {
    return res.status(503).end();
  }
}
