import { useState } from "react";
import { Download, Trash2 } from "lucide-react";
import { columns, saveCsv, toCsv } from "../lib/csv.mjs";

export default function Library({ saved, busy, restore, persist }) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(new Set());
  const terms = query.toLowerCase().trim().split(/\s+/);
  const found = saved.filter(({ product, fields }) => {
    const text = [...columns.map((k) => product[k]), ...fields]
      .join(" ")
      .toLowerCase();
    return terms.every((term) => text.includes(term));
  });
  const visibleIds = new Set(found.map((x) => x.id));
  const picked = saved.filter((x) => selected.has(x.id));
  const all = found.length > 0 && found.every((x) => selected.has(x.id));
  function toggle(items, add) {
    setSelected((old) => {
      const next = new Set(old);
      for (const { id } of items) {
        if (add) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }
  function exportCopy() {
    saveCsv(
      toCsv(
        picked.map((x) => x.product),
        picked.map((x) => x.fields),
      ),
      "getcaption-library.csv",
    );
  }
  if (!saved.length) return <p>No saved copy yet.</p>;
  return (
    <div className="library">
      <p>
        Saved in this browser. Choose sets to export all nine copy fields,
        including your edits.
      </p>
      <input
        type="search"
        placeholder="Search products or copy"
        aria-label="Search products"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="libraryTools">
        <button disabled={!found.length} onClick={() => toggle(found, !all)}>
          {all ? "Deselect" : "Select"} {found.length}{" "}
          {query.trim() ? "found" : found.length === 1 ? "set" : "sets"}
        </button>
        {picked.length > 0 && (
          <button onClick={() => setSelected(new Set())}>Clear all</button>
        )}
        <button className="dark" disabled={!picked.length} onClick={exportCopy}>
          <Download /> Export CSV ({picked.length})
        </button>
      </div>
      {picked.some((x) => !visibleIds.has(x.id)) && (
        <small role="status">
          Export includes selections outside this search.
        </small>
      )}
      {!found.length && <p>No matches.</p>}
      {found.map((x) => (
        <div className="entry" key={x.id}>
          <input
            type="checkbox"
            aria-label={"Select " + x.product.name}
            checked={selected.has(x.id)}
            onChange={(e) => toggle([x], e.target.checked)}
          />
          <button
            className="libraryOpen"
            disabled={busy}
            onClick={() => restore(x)}
          >
            {x.product.name}
            <small>
              {x.product.language} · {x.product.tone} ·{" "}
              {new Date(x.id).toLocaleDateString("en-US")}
            </small>
            <span>{x.fields[0]}</span>
          </button>
          <button
            aria-label="Remove saved set"
            onClick={() => {
              if (
                confirm("Remove this set from your library?") &&
                persist(saved.filter((y) => y.id !== x.id))
              )
                toggle([x], false);
            }}
          >
            <Trash2 />
          </button>
        </div>
      ))}
    </div>
  );
}
