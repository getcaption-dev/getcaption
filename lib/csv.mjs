import Papa from "papaparse";
import { labels, validProduct } from "./options.mjs";
import { examples } from "./studio.mjs";
export const columns = [
  "name",
  "category",
  "features",
  "target",
  "tone",
  "language",
];
export function parseCatalog(text, max = 1000) {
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
    (p) => !validProduct(p) || !["English", "한국어"].includes(p.language),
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
    Papa.unparse([[...columns, ...(fields ? labels : [])], ...rows], {
      escapeFormulae: /^[\s\u0000-\u001f]*[=+@\-\t\r]/,
    })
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
