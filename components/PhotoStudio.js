import { useState, useEffect, useRef, useMemo } from "react";
import { Download, ImagePlus, Check, Undo2 } from "lucide-react";
import { backdrops, formats, cutout } from "../lib/product-shot.mjs";
import { compose, encode, saveFile, pack } from "../lib/channel-art.mjs";
import { readPhotoFile } from "../lib/read-photo.mjs";

const tabs = { studio: "Studio", social: "Social", market: "Marketplace" };
const sampleNames = ["Dew Drop Serum", "Cloud Tumbler", "Jeju Matcha Latte"];
const samples = [
  "Light as a dewdrop",
  "Coffee in lavender",
  "A slower kind of morning",
];
const presets = (type) =>
  Object.keys(formats).filter((k) => formats[k][3] === type);
function Range({ label, value, set, min, max }) {
  return (
    <label className="shotRange">
      {label}
      <span>{value}</span>
      <input
        aria-label={label}
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => set(Number(e.target.value))}
      />
    </label>
  );
}
function Brush({ photo, mask, strokes, paint }) {
  const ref = useRef(null),
    path = useRef(null);
  const [erase, setErase] = useState(true),
    [size, setSize] = useState(5);
  useEffect(() => {
    const el = ref.current,
      ratio = Math.min(920 / photo.sw, 920 / photo.sh);
    el.width = Math.max(1, Math.round(photo.sw * ratio));
    el.height = Math.max(1, Math.round(photo.sh * ratio));
    const c = el.getContext("2d");
    c.drawImage(
      photo.image,
      photo.sx,
      0,
      photo.sw,
      photo.sh,
      0,
      0,
      el.width,
      el.height,
    );
    c.fillStyle = "rgba(208,58,30,.55)";
    c.fillRect(0, 0, el.width, el.height);
    if (mask) c.drawImage(mask, 0, 0, el.width, el.height);
  }, [photo, mask, strokes]);
  function mark(e) {
    if (!path.current || path.current.id !== e.pointerId) return;
    const el = ref.current,
      r = el.getBoundingClientRect(),
      c = el.getContext("2d");
    const x = (e.clientX - r.left) / r.width,
      y = (e.clientY - r.top) / r.height;
    const last = path.current.points.at(-1) || [x, y];
    c.strokeStyle = erase ? "#ff492e77" : "#30dcb688";
    c.lineWidth = (size * Math.max(el.width, el.height)) / 100;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(last[0] * el.width, last[1] * el.height);
    c.lineTo(x * el.width + 0.01, y * el.height);
    c.stroke();
    path.current.points.push([x, y]);
  }
  function finish(e) {
    if (!path.current || path.current.id !== e.pointerId) return;
    const stroke = path.current;
    path.current = null;
    paint([...strokes, stroke]);
  }
  return (
    <>
      <small>
        Red marks removed areas. Brush over the original to correct the cutout.
      </small>
      <div className="designLine">
        <button aria-pressed={erase} onClick={() => setErase(true)}>
          Erase
        </button>
        <button aria-pressed={!erase} onClick={() => setErase(false)}>
          Restore
        </button>
        <button
          disabled={!strokes.length}
          onClick={() => paint(strokes.slice(0, -1))}
        >
          Undo stroke
        </button>
      </div>
      <Range label="Brush size" value={size} set={setSize} min={1} max={24} />
      <canvas
        ref={ref}
        className="shotGuide"
        aria-label="Refine product mask"
        onPointerDown={(e) => {
          if (!e.isPrimary || path.current) return;
          ref.current.setPointerCapture(e.pointerId);
          path.current = { id: e.pointerId, points: [], erase, size };
          mark(e);
        }}
        onPointerMove={mark}
        onPointerUp={finish}
        onPointerCancel={finish}
        onLostPointerCapture={finish}
      />
    </>
  );
}
import TypePicker from "./TypePicker";
import Templates from "./Templates";
import { prepareFonts } from "../lib/typefaces.mjs";
import SceneStudio from "./SceneStudio";
export default function PhotoStudio({
  source,
  item,
  onApply,
  initialType,
  photography,
  category,
}) {
  const [typeface, setTypeface] = useState(
    initialType || { en: "montserrat", ko: "auto" },
  );
  const [photoVersion, bump] = useState(0);
  const [strokes, paint] = useState([]);
  const [refine, setRefine] = useState(false);
  const [file, setFile] = useState(source ?? (item ? null : 1)),
    [photo, setPhoto] = useState(null);
  const [id, setId] = useState("studio"),
    [mode, setMode] = useState("Auto"),
    [points, setPoints] = useState([]);
  const [tolerance, setTolerance] = useState(12),
    [scale, setScale] = useState(92);
  const [light, setLight] = useState(3),
    [edgeBlend, setEdgeBlend] = useState(72),
    [shadowLevel, setShadow] = useState(65);
  const [template, setTemplate] = useState("Studio");
  const [backdrop, setBackdrop] = useState(source === 0 ? "Peach" : "Lavender");
  const [socialBackdrop, setSocialBackdrop] = useState(null);
  const [tag, setTag] = useState(item?.product.name ?? sampleNames[1]),
    [headline, setHeadline] = useState(
      item?.fields[3]?.slice(0, 80) ?? samples[1],
    );
  const [error, setError] = useState(""),
    [issue, setIssue] = useState(""),
    [working, setWorking] = useState(false),
    [ready, setReady] = useState(false),
    [up, setUp] = useState(false);
  const canvas = useRef(null),
    input = useRef(null),
    guide = useRef(null);
  const [name, width, height, type] = formats[id];
  const manual = mode === "Outline",
    market = type === "market",
    demo = typeof file === "number";
  const settings = {
    mode,
    template,
    backdrop: type === "social" ? (socialBackdrop ?? backdrop) : backdrop,
    light,
    edgeBlend,
    shadowLevel,
    headline,
    tag,
    scale,
    typeface,
  };
  function pick(next) {
    if (next == null || working) return;
    paint([]);
    setRefine(false);
    setPoints([]);
    setMode("Auto");
    setError("");
    setIssue("");
    if (next !== file) {
      bump((v) => v + 1);
      setReady(false);
      setPhoto(null);
      setFile(next);
    }
    if (!item) {
      setTag(sampleNames[next] || "");
      setHeadline(samples[next] || "");
      if (typeof next === "number")
        setBackdrop(["Peach", "Lavender", "Mint"][next]);
    }
  }
  useEffect(() => {
    if (file == null) return;
    let stale = false,
      loaded;
    readPhotoFile(file)
      .then((p) => {
        if (stale) return p.image.close?.();
        loaded = p;
        setPhoto(p);
      })
      .catch(() => {
        if (!stale) setError("Choose a readable JPG, PNG or WebP up to 10 MB.");
      });
    return () => {
      stale = true;
      loaded?.image.close?.();
    };
  }, [file]);
  const subject = useMemo(() => {
    if (!photo || (manual && points.length < 3)) return {};
    try {
      return { value: cutout(photo, file, mode, tolerance, points, strokes) };
    } catch (e) {
      return { error: e.message };
    }
  }, [photo, file, mode, tolerance, points, strokes]);
  useEffect(() => {
    if (!manual || !photo) return;
    const el = guide.current,
      r = Math.min(900 / photo.sw, 800 / photo.sh);
    el.width = Math.max(1, Math.round(photo.sw * r));
    el.height = Math.max(1, Math.round(photo.sh * r));
    const c = el.getContext("2d");
    c.drawImage(
      photo.image,
      photo.sx,
      0,
      photo.sw,
      photo.sh,
      0,
      0,
      el.width,
      el.height,
    );
    const d = Math.max(el.width, el.height) / 340;
    c.beginPath();
    for (const [x, y] of points) c.lineTo(x * el.width, y * el.height);
    if (points.length > 2) c.closePath();
    c.strokeStyle = "white";
    c.lineWidth = d * 3;
    c.stroke();
    c.strokeStyle = "#df4515";
    c.lineWidth = d * 1.6;
    c.stroke();
    c.fillStyle = "#df4515";
    for (const [x, y] of points) {
      c.beginPath();
      c.arc(x * el.width, y * el.height, d * 2.7, 0, 7);
      c.fill();
    }
  }, [photo, points, manual]);
  useEffect(() => {
    setReady(false);
    setIssue("");
    setError("");
    setUp(false);
    if (!subject.value) return;
    let stop = false;
    (type === "social" ? prepareFonts(typeface) : document.fonts.ready)
      .then(() => {
        if (stop) return;
        try {
          setUp(compose(canvas.current, id, subject.value, settings).upscaled);
          setReady(true);
        } catch (e) {
          setIssue(e.message);
        }
      })
      .catch(() => {
        if (!stop)
          setIssue("Could not load fonts. Reconnect or choose another style.");
      });
    return () => {
      stop = true;
    };
  }, [
    subject,
    id,
    backdrop,
    shadowLevel,
    edgeBlend,
    light,
    headline,
    tag,
    scale,
    typeface,
    template,
    socialBackdrop,
    type,
  ]);
  async function exportImage(ext) {
    if (!ready || working) return;
    setWorking(true);
    setError("");
    const base =
      (tag.replace(/[^\p{L}\p{N}_-]+/gu, "-").slice(0, 48) || "Product") + "-";
    try {
      if (ext === "apply") {
        const shot = document.createElement("canvas");
        shot.width = canvas.current.width;
        shot.height = canvas.current.height;
        shot.getContext("2d").drawImage(canvas.current, 0, 0);
        onApply(shot);
      } else if (ext === "zip")
        saveFile(
          await pack(presets(type), subject.value, settings),
          base + type + ".zip",
        );
      else
        saveFile(
          await encode(canvas.current, ext),
          base + id + "-" + width + "x" + height + "." + ext,
        );
    } catch (e) {
      setError(e.message || "Export failed. Try a shorter headline.");
    } finally {
      setWorking(false);
    }
  }
  return (
    <section className="shot" aria-label="Product photo studio">
      <div className="shotTabs">
        {Object.entries(tabs).map(([k, label]) => (
          <button
            key={k}
            aria-pressed={type === k}
            onClick={() => setId(presets(k)[0])}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="designer">
        <div className="proof">
          <div className="proofBar">
            <strong>{name}</strong>
            <small>
              {width} × {height} px
            </small>
          </div>
          <div className="shotFrame">
            <canvas ref={canvas} hidden={!ready} aria-label="Export preview" />
            {!ready && (
              <p role="status">
                {subject.error ||
                  issue ||
                  error ||
                  (file == null
                    ? "Choose a product photo to begin."
                    : manual
                      ? "Mark at least three points on the original photo."
                      : "Preparing photo…")}
              </p>
            )}
          </div>
          {ready && up && subject.value && (
            <small>
              Enlarged from {subject.value.sw} × {subject.value.sh} px. Use a
              higher-resolution original for sharper detail.
            </small>
          )}
          {ready && subject.value?.warning && (
            <small>{subject.value.warning}</small>
          )}
          <div className="proofButtons">
            {["jpg", "png", ...(type === "studio" ? [] : ["zip"])].map(
              (ext) => (
                <button
                  key={ext}
                  disabled={!ready || working}
                  onClick={() => exportImage(ext)}
                >
                  <Download size={16} />
                  {ext === "zip" ? "All 5 · ZIP" : ext.toUpperCase()}
                </button>
              ),
            )}
          </div>
          {working && <small role="status">Preparing files…</small>}
          {onApply && type === "studio" && (
            <div className="proofButtons">
              <button
                disabled={!ready || working}
                onClick={() => exportImage("apply")}
              >
                Use studio shot on detail page
              </button>
            </div>
          )}
          {ready && error && <p role="alert">{error}</p>}
        </div>
        <fieldset className="designControls" disabled={working}>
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
              aria-label="Studio photo"
              hidden
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => {
                pick(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <button className="addAsset" onClick={() => input.current.click()}>
              <ImagePlus />
              {demo || !file ? "Choose your photo" : "Replace photo"}
            </button>
            {sampleNames.map((v, i) => (
              <button
                className="shotSample"
                key={v}
                aria-label={"Try " + v}
                aria-pressed={file === i}
                title={v}
                style={{ backgroundPosition: i * 50 + "% center" }}
                onClick={() => pick(i)}
              />
            ))}
          </div>
          <small>
            {demo ? "Demo photo · hand-traced outline. " : ""}Local editing ·
            JPG, PNG or WebP up to 10 MB. Only confirmed AI reshoots send photo
            pixels.
          </small>
          <div hidden={type !== "studio"}>
            <SceneStudio
              key={photoVersion}
              demoTilt={file === 1}
              demoGlass={file === 2 && !strokes.length}
              photography={photography}
              settings={settings}
              setEdgeBlend={setEdgeBlend}
              subject={subject.value}
              ready={ready && type === "studio"}
              onApply={onApply}
            />
          </div>
          {type !== "studio" && (
            <label>
              Image format
              <select value={id} onChange={(e) => setId(e.target.value)}>
                {presets(type).map((k) => (
                  <option key={k} value={k}>
                    {formats[k][0]} · {formats[k][1]} × {formats[k][2]}
                  </option>
                ))}
              </select>
            </label>
          )}
          {market && (
            <div className="shotNote">
              Five JPGs on white with no added text or shadows. Check for props
              and leftover background. For Amazon, show the entire item on pure
              white at 85% coverage or more. Check your category rules before
              listing.
              {scale < 85 && (
                <strong> Increase product size for Amazon.</strong>
              )}
            </div>
          )}
          {type === "social" && (
            <>
              <Templates
                current={settings}
                product={item?.product || { category, name: tag }}
                settings={settings}
                subject={subject.value}
                id={id}
                apply={(p) => {
                  setTemplate(p.name);
                  setSocialBackdrop(p.backdrop);
                  setTypeface(p.typeface);
                }}
              />
              <label>
                Social label
                <input
                  value={tag}
                  maxLength={60}
                  onChange={(e) => setTag(e.target.value)}
                />
              </label>
              <TypePicker value={typeface} onChange={setTypeface} />
              <label>
                Social headline
                <textarea
                  rows={2}
                  maxLength={80}
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                />
              </label>
              <small>
                ZIP includes five JPG sizes. Check text and cropping before
                posting.
              </small>
            </>
          )}
          <div className="designLine">
            {["Auto", "Outline", "Original"].map((k) => (
              <button
                key={k}
                aria-pressed={mode === k}
                onClick={() => setMode(k)}
              >
                {k}
              </button>
            ))}
          </div>
          {mode === "Auto" && !demo && (
            <>
              <small>
                Use a plain, contrasting backdrop. Check the edges or trace the
                item with Outline.
              </small>
              <Range
                label="Background sensitivity"
                value={tolerance}
                set={setTolerance}
                min={1}
                max={55}
              />
            </>
          )}
          {mode === "Original" && (
            <small>
              Keeps the original background. Use a transparent PNG for an
              isolated product.
            </small>
          )}
          {mode === "Auto" && photo && (
            <>
              <button
                className="refineToggle"
                aria-expanded={refine}
                onClick={() => setRefine(!refine)}
              >
                {refine ? "Close brush" : "Refine edges"}
              </button>
              {refine && (
                <Brush
                  photo={photo}
                  mask={subject.value?.image}
                  strokes={strokes}
                  paint={paint}
                />
              )}
            </>
          )}
          {manual && photo && (
            <>
              <small>
                Tap around the product in order. The shape closes automatically.
                Scroll outside the photo.
              </small>
              <canvas
                ref={guide}
                className="shotGuide"
                aria-label="Trace product edges"
                onClick={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  setPoints([
                    ...points,
                    [
                      (e.clientX - r.left) / r.width,
                      (e.clientY - r.top) / r.height,
                    ],
                  ]);
                }}
              />
              <div className="designLine">
                <button
                  disabled={!points.length}
                  onClick={() => setPoints(points.slice(0, -1))}
                >
                  <Undo2 />
                  Undo point
                </button>
                <button onClick={() => setPoints([])}>Clear outline</button>
                <small>{points.length} points</small>
              </div>
            </>
          )}
          {!market && (
            <div className="designLine">
              <strong>Backdrop</strong>
              <div className="swatches">
                {Object.entries(backdrops).map(([k, [a, b, ink]]) => (
                  <button
                    key={k}
                    aria-label={k + " backdrop"}
                    title={k}
                    aria-pressed={settings.backdrop === k}
                    onClick={() =>
                      type === "social" ? setSocialBackdrop(k) : setBackdrop(k)
                    }
                    style={{
                      background: "linear-gradient(140deg," + a + "," + b + ")",
                      color: ink,
                    }}
                  >
                    {settings.backdrop === k && <Check />}
                  </button>
                ))}
              </div>
            </div>
          )}
          <Range
            label="Product size %"
            min={60}
            max={100}
            value={scale}
            set={setScale}
          />
          {!market && (
            <>
              <Range
                label="Exposure"
                min={-25}
                max={25}
                value={light}
                set={setLight}
              />
              {mode !== "Original" && (
                <Range
                  label="Edge blend"
                  min={0}
                  max={100}
                  value={edgeBlend}
                  set={setEdgeBlend}
                />
              )}
              {mode !== "Original" && (
                <Range
                  label="Shadow"
                  min={0}
                  max={100}
                  value={shadowLevel}
                  set={setShadow}
                />
              )}
            </>
          )}
        </fieldset>
      </div>
    </section>
  );
}
