import { getServerSession } from "next-auth/next";
import { authReady, authOptions } from "../../../lib/auth";
import {
  configured,
  actorFor,
  membership,
  portal,
  checkout,
} from "../../../lib/commerce.mjs";
import {
  canonical,
  isPack,
  products,
  tiers,
  checkoutAvailable,
} from "../../../lib/plans.mjs";
import { ready } from "../../../lib/gate.mjs";
import { draft } from "../../../lib/studio.mjs";
import { channelCsv } from "../../../lib/csv.mjs";
import { validProduct } from "../../../lib/options.mjs";
export const config = { api: { bodyParser: { sizeLimit: "3mb" } } };
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private,no-store");
  const action = req.query.action;
  if (!["access", "checkout", "batch", "portal"].includes(action))
    return res.status(404).end();
  if (req.method !== (action === "access" ? "GET" : "POST"))
    return res.status(405).end();
  const e = process.env;
  if (!authReady() || !configured(e)) return res.status(503).end();
  if (
    action !== "access" &&
    (req.headers.origin !== canonical(e) ||
      !/^application\/json(?:;|$)/i.test(req.headers["content-type"] || ""))
  )
    return res.status(403).end();
  try {
    const session = await getServerSession(req, res, authOptions);
    if (!session?.user?.id) return res.status(401).end();
    const actor = actorFor(session.user.id, e);
    const account = await membership(session.user.id, e);
    const { subscription, ...publicData } = account;
    if (action === "access")
      return res.json({ ...publicData, manage: !!subscription });
    if (action === "portal")
      return subscription
        ? res.json({ url: await portal(actor, e) })
        : res.status(403).end();
    if (action === "checkout") {
      if (
        !checkoutAvailable(
          e.STORE_MODE,
          ready(e),
          e.CHECKOUT_ENABLED === "true",
        )
      )
        return res.status(503).end();
      const sku = req.body?.sku;
      if (typeof sku !== "string" || !Object.hasOwn(products, sku))
        return res.status(400).end();
      if (subscription && !isPack(sku)) return res.status(409).end();
      return res.json({ url: await checkout(actor, e, sku) });
    }
    if (account.plan === "free") return res.status(403).end();
    if (req.body?.channel !== undefined) {
      let csv;
      try {
        csv = channelCsv(req.body.rows, req.body.channel, account.plan);
      } catch {
        return res.status(400).end();
      }
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="catalog.csv"',
      );
      return res.status(200).send(csv);
    }
    const rows = req.body;
    if (
      !Array.isArray(rows) ||
      !rows.length ||
      rows.length > tiers[account.plan].rows ||
      !rows.every(
        (p) =>
          validProduct(p) &&
          ["English", "한국어"].includes(p.language) &&
          !p.voice,
      )
    )
      return res.status(400).end();
    return res.json({ data: rows.map(draft) });
  } catch {
    return res.status(503).end();
  }
}
