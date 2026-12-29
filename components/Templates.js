import { useEffect, useRef, useState } from "react";
import { prepareFonts } from "../lib/typefaces.mjs";
import { recommend } from "../lib/scenes.mjs";
import { categories } from "../lib/options.mjs";
import { compose } from "../lib/channel-art.mjs";
import { renderDetail } from "../lib/detail-page.mjs";

const presets = [
  ["Studio", "montserrat", "Lavender", "Gallery", "Iris"],
  ["Atelier", "cormorant-garamond", "Porcelain", "Gallery", "Linen"],
  ["Pulse", "anton", "Graphite", "Cover", "Onyx"],
  ["Matcha", "dm-sans", "Mint", "Split", "Grove"],
  ["Sorbet", "fredoka", "Peach", "Cover", "Apricot"],
  ["Muse", "playfair-display", "Lavender", "Split", "Iris"],
].map(([name, en, backdrop, layout, palette]) => ({
  name,
  typeface: { en, ko: "auto" },
  backdrop,
  layout,
  palette,
}));

function Tile({ preset, current, apply, detail, subject, settings, id }) {
  const ref = useRef(null);
  const [failed, setFailed] = useState(false);
  const { name, typeface, backdrop, layout, palette } = preset;
  const selected =
    current.typeface.en === typeface.en &&
    current.typeface.ko === "auto" &&
    (detail
      ? current.layout === layout && current.palette === palette
      : current.template === name && current.backdrop === backdrop);
  useEffect(() => {
    let stale = false;
    const timer = setTimeout(() => {
      prepareFonts(typeface)
        .then(() => {
          if (stale) return;
          if (detail)
            renderDetail(
              ref.current,
              { ...detail, typeface, layout, palette },
              0.2,
            );
          else if (subject)
            compose(
              ref.current,
              id,
              subject,
              { ...settings, typeface, backdrop, template: name },
              0.2,
            );
          setFailed(false);
        })
        .catch(() => {
          if (!stale) setFailed(true);
        });
    }, 100);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [detail, subject, settings, id, preset]);
  return (
    <button
      type="button"
      aria-label={name + " template"}
      aria-pressed={selected}
      onClick={() => apply(preset)}
    >
      <span>
        {failed && "Preview unavailable"}
        <canvas hidden={failed} aria-hidden="true" ref={ref} />
      </span>
      {name}
    </button>
  );
}
export default function Templates(props) {
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState("");
  const suggestion =
    presets.find(
      (p) =>
        p.name ===
        (category
          ? recommend(category)
          : recommend(props.product?.category, props.product?.name)),
    ) || presets[0];
  return (
    <div className="templates">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        Design templates <span aria-hidden="true">{open ? "−" : "+ 6"}</span>
      </button>
      <button
        className="pickDesign"
        type="button"
        onClick={() => props.apply(suggestion)}
      >
        Try recommended · {suggestion.name}
      </button>
      {open && (
        <>
          <label>
            Recommend by category
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="">Auto · product name and category</option>
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <small>
            Changes fonts, colors and layout. Keeps your photo and copy.
          </small>
          <div className="templateGrid">
            {presets.map((p) => (
              <Tile key={p.name} preset={p} {...props} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
