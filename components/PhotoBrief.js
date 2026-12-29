import { useState, useRef } from "react";
import { ImagePlus, ScanLine, Check, X, LoaderCircle } from "lucide-react";

const examples = [
  {
    language: "English",
    name: "Amber dropper bottle",
    features:
      "Amber-colored bottle\nWhite dropper cap\nRounded rectangular shape",
    category: "Beauty",
  },
  {
    language: "한국어",
    name: "보라색 뚜껑과 빨대가 있는 텀블러",
    features:
      "둥근 원통형 몸체\n뚜껑에 꽂힌 긴 빨대\n전체적으로 연보라색\n매끈한 단색 외관",
    category: "Home & living",
  },
];
export function PhotoDemo({ onApply, replace }) {
  const [sample, select] = useState(1);
  const current = examples[sample];
  return (
    <details className="photoDemo">
      <summary>
        <ScanLine size={19} />
        Try a photo example <span>Demo</span>
      </summary>
      <div className="photoBrief">
        <small>
          Saved AI results from two sample photos. Live uploads are off.
        </small>
        <div className="photoSamples">
          {examples.map((ex, i) => (
            <button
              key={ex.name}
              type="button"
              aria-pressed={sample === i}
              onClick={() => select(i)}
            >
              <span style={{ backgroundPosition: i ? "center" : "left" }} />
              {ex.language}
            </button>
          ))}
        </div>
        <div lang={sample ? "ko" : "en"} className="photoFacts">
          <strong>{current.name}</strong>
          <p>{current.features}</p>
        </div>
        <button
          type="button"
          className="photoAction"
          onClick={(e) => {
            e.currentTarget.closest("details").open = false;
            onApply(current, sample);
          }}
        >
          <Check />
          {replace ? "Replace with sample details" : "Use sample details"}
        </button>
      </div>
    </details>
  );
}

async function prepare(file) {
  if (
    !file ||
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 10 * 1024 * 1024
  )
    throw Error();
  const image = await createImageBitmap(file);
  try {
    const side = 384,
      canvas = document.createElement("canvas");
    canvas.width = canvas.height = side;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, side, side);
    const scale = side / Math.max(image.width, image.height);
    const w = image.width * scale,
      h = image.height * scale;
    ctx.drawImage(image, (side - w) / 2, (side - h) / 2, w, h);
    const rgba = ctx.getImageData(0, 0, side, side).data;
    const rgb = new Uint8Array(side * side * 3);
    for (let i = 0, j = 0; i < rgba.length; i += 4) {
      rgb[j++] = rgba[i];
      rgb[j++] = rgba[i + 1];
      rgb[j++] = rgba[i + 2];
    }
    let binary = "";
    for (let i = 0; i < rgb.length; i += 8192)
      binary += String.fromCharCode(...rgb.subarray(i, i + 8192));
    return { preview: canvas.toDataURL(), pixels: btoa(binary), file };
  } finally {
    image.close();
  }
}
export default function PhotoBrief({
  language,
  request,
  onApply,
  setBusy,
  busy,
  hasDetails,
}) {
  const input = useRef(null);
  const [image, setImage] = useState(null),
    [result, setResult] = useState(null),
    [error, setError] = useState(""),
    [phase, setPhase] = useState("");
  async function choose(file) {
    if (!file || busy || phase) return;
    setResult(null);
    setImage(null);
    setError("");
    setPhase("Preparing photo…");
    try {
      setImage(await prepare(file));
    } catch {
      setError("Choose a readable JPG, PNG or WebP up to 10 MB.");
    } finally {
      setPhase("");
    }
  }
  async function analyze() {
    if (busy || !image || phase) return;
    setBusy(true);
    setPhase("Reading photo…");
    setError("");
    try {
      setResult(await request("photo", { language, pixels: image.pixels }));
    } catch (e) {
      setError(e.message);
    } finally {
      setPhase("");
      setBusy(false);
    }
  }
  function reset() {
    setImage(null);
    setResult(null);
    setError("");
  }
  return (
    <section
      aria-label="Product photo"
      className="photoBrief"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (!image) choose(e.dataTransfer.files[0]);
      }}
    >
      <input
        type="file"
        hidden
        ref={input}
        accept="image/jpeg,image/png,image/webp"
        aria-label="Product photo file"
        onChange={(e) => {
          choose(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {!image ? (
        <button
          type="button"
          className="photoPick"
          disabled={!!phase}
          onClick={() => input.current.click()}
        >
          <ImagePlus />
          <span>
            <b>Start with a product photo</b>
            <small>Drop or choose a JPG, PNG or WebP · 10 MB max</small>
          </span>
        </button>
      ) : (
        <>
          <div className="photoReview">
            <img
              src={image.preview}
              width="80"
              height="80"
              alt="Selected product"
            />
            <div>
              <b>{result ? "Review visible details" : "Ready to analyze"}</b>
              <small>
                {result
                  ? "Check the name, color and features before writing copy."
                  : "Analyze sends a resized photo to OpenAI. Use a single product without people or private details."}
              </small>
            </div>
            <button type="button" aria-label="Remove photo" onClick={reset}>
              <X />
            </button>
          </div>
          {result ? (
            <>
              <div className="photoFacts">
                <strong>{result.name}</strong> · {result.category}
                <p>{result.features}</p>
              </div>
              <button
                type="button"
                className="photoAction"
                onClick={() => {
                  onApply(result, image.file);
                  reset();
                }}
              >
                <Check />
                {hasDetails ? "Replace product details" : "Use these details"}
              </button>
            </>
          ) : (
            <button type="button" className="photoAction" onClick={analyze}>
              <ScanLine />
              Analyze photo · 1 credit
            </button>
          )}
        </>
      )}
      {phase && (
        <small role="status">
          <LoaderCircle className="spin" />
          {phase}
        </small>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
