import Papa from "papaparse";
import { labels, validProduct } from "./options.mjs";
import { examples } from "./studio.mjs";
import { compose, channels, markets, lang } from "./markets.mjs";
import { tiers, freeChannels, freeMarkets } from "./plans.mjs";
const csvOptions = { escapeFormulae: /^[\s\u0000-\u001f]*[=+@\-\t\r]/ };
const byLanguage = new Map(
  Object.entries(markets).map(([region, [, code]]) => [lang[code], region]),
);

export function channelRow(product, channel, plan) {
  const market = byLanguage.get(product?.language);
  if (
    !Object.hasOwn(tiers, plan) ||
    !validProduct(product) ||
    Object.hasOwn(product, "voice") ||
    !market ||
    !channels.includes(channel) ||
    (plan === "free" &&
      (!freeChannels.includes(channel) || !freeMarkets.includes(market)))
  )
    throw Error("Check channel, product fields and plan.");
  const block = compose(product.name, { ...product, keyword: "" }, market)[
    channel
  ];
  return [
    ["Product", product.name],
    ["Market", market],
    ["Channel", block.name],
    ...block.fields,
  ];
}

export function channelCsv(products, channel, plan) {
  if (
    !Object.hasOwn(tiers, plan) ||
    !Array.isArray(products) ||
    !products.length ||
    products.length > tiers[plan].rows
  )
    throw Error("Check catalog size.");
  const rows = products.map((p) => channelRow(p, channel, plan));
  return (
    "\ufeff" +
    Papa.unparse(
      [
        rows[0].map(([key]) => key),
        ...rows.map((row) => row.map(([, value]) => value)),
      ],
      csvOptions,
    )
  );
}
export const columns = [
  "name",
  "category",
  "features",
  "target",
  "tone",
  "language",
];
export function parseCatalog(text, max = 1000, multilingual = false) {
  const r = Papa.parse(text, {
    header: true,
    skipEmptyLines: "greedy",
    delimiter: ",",
    transform: (v) => v.trim(),
  });
  if (
    r.errors.length ||
    r.meta.fields?.join(",") !== columns.join(",") ||
    !r.data.length ||
    r.data.length > max
  )
    throw Error("Use the sample headers and up to " + max + " rows.");
  const i = r.data.findIndex(
    (p) =>
      !validProduct(p) ||
      !(multilingual
        ? byLanguage.has(p.language)
        : ["English", "한국어"].includes(p.language)),
  );
  if (i !== -1)
    throw Error(
      "Check row " +
        (i + 2) +
        " for missing fields, length, category, tone or language.",
    );
  return r.data;
}
export function toCsv(products = examples, fields) {
  const rows = products.map((p, i) => [
    ...columns.map((k) => p[k]),
    ...(fields ? fields[i] : []),
  ]);
  return (
    "\ufeff" +
    Papa.unparse([[...columns, ...(fields ? labels : [])], ...rows], csvOptions)
  );
}

export function saveCsv(csv, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([csv], { type: "text/csv;charset=utf-8" }),
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
