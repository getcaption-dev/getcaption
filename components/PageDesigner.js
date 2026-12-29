import { useEffect, useRef, useState } from "react";
import { Download, ImagePlus, Check, X } from "lucide-react";
import { palettes, renderDetail } from "../lib/detail-page.mjs";
import { labels, limits } from "../lib/options.mjs";

import { readPhotoFile as read } from "../lib/read-photo.mjs";
import PhotoStudio from "./PhotoStudio";
import TypePicker from "./TypePicker";
import Templates from "./Templates";
import { prepareFonts } from "../lib/typefaces.mjs";

export default function PageDesigner({
  active,
  item,
  source,
  edit,
  busy,
  photography,
}) {
  const [file, choose] = useState(source);
  const [channels, setChannels] = useState(false);
  const [started, setStarted] = useState(false);
  const [origin, setOrigin] = useState(source);
  const [photo, setPhoto] = useState(null);
  const [layout, setLayout] = useState("Gallery");
  const [typeface, setTypeface] = useState({
    en: "playfair-display",
    ko: "auto",
  });
  const [palette, setPalette] = useState(
    ["Linen", "Iris", "Grove"][source] || "Linen",
  );
  const [brand, setBrand] = useState(
    item.fields[3].includes(item.product.name) ? "" : item.product.name,
  );
  const [fit, setFit] = useState("Fit");
  const [size, setSize] = useState(0);
  const [issue, setIssue] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const canvas = useRef(null),
    input = useRef(null);
  useEffect(() => {
    setPhoto(null);
    setIssue("");
    if (!active || channels || file == null) return;
    let stale = false,
      current;
    read(file)
      .then((value) => {
        if (stale) return value.image.close?.();
        current = value;
        setPhoto(value);
      })
      .catch(() => {
        if (!stale) {
          choose(null);
          setError("Choose a readable JPG, PNG or WebP up to 10 MB.");
        }
      });
    return () => {
      stale = true;
      current?.image.close?.();
    };
  }, [file, active, channels]);
  useEffect(() => {
    setSize(0);
    if (!active || channels || !!photo !== (file != null)) return;
    let stale = false;
    prepareFonts(typeface)
      .then(() => {
        if (stale) return;
        try {
          setSize(
            renderDetail(canvas.current, {
              fields: item.fields,
              typeface,
              brand,
              layout,
              palette,
              photo,
              fit,
            }),
          );
          setIssue("");
        } catch (e) {
          setIssue(e.message);
        }
      })
      .catch(() => {
        if (!stale)
          setIssue("Could not load fonts. Reconnect or choose another style.");
      });
    return () => {
      stale = true;
    };
  }, [
    active,
    channels,
    photo,
    file,
    item.fields,
    brand,
    layout,
    palette,
    fit,
    typeface,
  ]);
  if (!active) return null;
  const canExport =
    !!size &&
    !saving &&
    !busy &&
    !!item.fields[3].trim() &&
    (file == null || !!photo);
  function save(ext) {
    if (!canExport) return;
    setSaving(true);
    setError("");
    function fail() {
      setSaving(false);
      setError("Download failed. Try a smaller photo or shorter copy.");
    }
    try {
      canvas.current.toBlob(
        (blob) => {
          if (!blob) return fail();
          const a = document.createElement("a");
          a.href = URL.createObjectURL(blob);
          a.download =
            (item.product.name
              .replace(/[^\p{L}\p{N}_-]+/gu, "-")
              .slice(0, 60) || "product") +
            "-page." +
            ext;
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 30000);
          setSaving(false);
        },
        ext === "png" ? "image/png" : "image/jpeg",
        0.93,
      );
    } catch {
      fail();
    }
  }
  function pick(f) {
    if (!f) return;
    setOrigin(f);
    setStarted(false);
    setError("");
    setSize(0);
    choose(f);
  }
  return (
    <>
      <div className="designLine designMode">
        <button aria-pressed={!channels} onClick={() => setChannels(false)}>
          Detail page
        </button>
        <button
          aria-pressed={channels}
          onClick={() => {
            setStarted(true);
            setChannels(true);
          }}
        >
          Social &amp; market images
        </button>
      </div>
      {started && (
        <div hidden={!channels}>
          <PhotoStudio
            initialType={typeface}
            photography={photography}
            source={origin}
            item={item}
            onApply={(shot) => {
              choose(shot);
              setFit("Fit");
              setChannels(false);
            }}
          />
        </div>
      )}
      {!channels && (
        <section className="designer" aria-label="Page designer">
          <div className="proof">
            <div className="proofBar">
              <strong>Live preview</strong>
              <small>{size ? "1080 × " + size + " px" : "Preparing…"}</small>
            </div>
            <div
              className="proofScroll"
              tabIndex={0}
              aria-label="Scroll through design"
            >
              <canvas
                ref={canvas}
                aria-label="Product page preview"
                hidden={!size}
              />
              {issue && <p role="alert">{issue}</p>}
            </div>
            <div className="proofButtons">
              {["png", "jpg"].map((ext) => (
                <button
                  key={ext}
                  disabled={!canExport}
                  onClick={() => save(ext)}
                >
                  <Download size={17} />
                  Download {ext.toUpperCase()}
                </button>
              ))}
            </div>
            {!item.fields[3].trim() && (
              <small>Add a headline to download.</small>
            )}
            {error && <p role="alert">{error}</p>}
          </div>
          <div className="designControls">
            <h3>Product page</h3>
            <div
              className="designLine"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                pick(e.dataTransfer.files[0]);
              }}
            >
              <input
                ref={input}
                type="file"
                aria-label="Design photo"
                hidden
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => {
                  pick(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
              <button
                className="addAsset"
                onClick={() => input.current.click()}
              >
                <ImagePlus size={17} />
                {file != null ? "Replace photo" : "Add product photo"}
              </button>
              {file != null && (
                <>
                  <button
                    aria-label="Remove design photo"
                    onClick={() => {
                      choose(null);
                      setOrigin(null);
                      setStarted(false);
                    }}
                  >
                    <X size={17} />
                  </button>
                  <select
                    value={fit}
                    aria-label="Photo framing"
                    onChange={(e) => setFit(e.target.value)}
                  >
                    <option>Fit</option>
                    <option>Fill</option>
                  </select>
                </>
              )}
            </div>
            <small>
              Local editing · JPG, PNG or WebP up to 10 MB. Save keeps copy
              only. Download to keep the design.
            </small>
            <Templates
              current={{ layout, palette, typeface }}
              product={item.product}
              detail={{ fields: item.fields, brand, photo, fit }}
              apply={(p) => {
                setLayout(p.layout);
                setPalette(p.palette);
                setTypeface(p.typeface);
              }}
            />
            <TypePicker value={typeface} onChange={setTypeface} />
            <div className="designLine">
              {["Gallery", "Cover", "Split"].map((v) => (
                <button
                  key={v}
                  aria-pressed={layout === v}
                  onClick={() => setLayout(v)}
                >
                  {v}
                </button>
              ))}
              <div className="swatches">
                {Object.entries(palettes).map(([v, [bg, fg, color]]) => (
                  <button
                    key={v}
                    title={v}
                    aria-label={v + " palette"}
                    aria-pressed={palette === v}
                    style={{
                      backgroundColor: bg,
                      color: fg,
                      borderColor: color,
                    }}
                    onClick={() => setPalette(v)}
                  >
                    {v === palette && <Check size={15} />}
                  </button>
                ))}
              </div>
            </div>
            <label>
              Top label
              <input
                maxLength={60}
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
              />
            </label>
            {[3, 4, 5, 6].map((i) => (
              <label key={i}>
                {labels[i]}
                <textarea
                  disabled={busy}
                  rows={i === 4 || i === 5 ? 4 : 2}
                  maxLength={limits[i]}
                  value={item.fields[i]}
                  onChange={(e) => edit(i, e.target.value)}
                />
              </label>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
