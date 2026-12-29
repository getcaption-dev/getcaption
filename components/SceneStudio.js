import { useState, useRef, useEffect, useMemo } from "react";
import { scenes, isReshoot } from "../lib/scenes.mjs";
import { encode, saveFile } from "../lib/channel-art.mjs";
import { orient, paper, renderSurface } from "../lib/surface.mjs";
import { readPhotoFile } from "../lib/read-photo.mjs";

function pixels(canvas) {
  const el = document.createElement("canvas");
  el.width = el.height = 768;
  const c = el.getContext("2d");
  c.drawImage(canvas, 0, 0, 768, 768);
  const bytes = c.getImageData(0, 0, 768, 768).data;
  const chunks = [];
  for (let i = 0; i < bytes.length; i += 4096) {
    let s = "";
    for (let j = i; j < i + 4096; j += 4)
      s += String.fromCharCode(bytes[j], bytes[j + 1], bytes[j + 2]);
    chunks.push(s);
  }
  return btoa(chunks.join(""));
}
export default function SceneStudio({
  photography,
  canvas,
  subject,
  settings,
  setEdgeBlend,
  onApply,
  ready,
  demoTilt,
}) {
  const [scene, choose] = useState(photography?.reshoot ? "studio" : "cafe"),
    [consent, confirm] = useState(false),
    [busy, setBusy] = useState(false),
    [error, warn] = useState(""),
    [result, setResult] = useState(null);
  const [angle, setAngle] = useState(demoTilt ? -17 : 0),
    [gloss, setGloss] = useState(0);
  const [opened, setOpened] = useState(Boolean(photography?.landing));
  const [side, setSide] = useState(1);
  const [relight, setRelight] = useState(65);
  const obj = useMemo(() => {
    if (!opened || !ready || !subject || result?.fixed) return null;
    try {
      return orient(subject, angle);
    } catch {
      return null;
    }
  }, [subject, angle, opened, ready, result?.fixed]);
  useEffect(() => {
    if (opened && ready && !result)
      setResult({ image: paper(), name: "Matte paper" });
  }, [opened, ready, result]);
  const out = useRef(null),
    lock = useRef(false);
  const edit = isReshoot(scene);
  useEffect(() => {
    if (!result || !opened || !ready) return;
    if (result.fixed)
      out.current.getContext("2d").drawImage(result.image, 0, 0);
    else if (obj)
      renderSurface(
        out.current,
        obj,
        result.image,
        settings,
        gloss,
        result.violet,
        side,
        relight,
      );
  }, [
    result,
    obj,
    opened,
    ready,
    settings.scale,
    settings.shadowLevel,
    settings.edgeBlend,
    settings.light,
    settings.mode,
    gloss,
    side,
    relight,
  ]);
  useEffect(() => {
    confirm(false);
  }, [
    subject,
    settings.light,
    settings.edgeBlend,
    settings.scale,
    settings.shadowLevel,
    settings.backdrop,
    ready,
  ]);
  async function render(file) {
    if (
      lock.current ||
      !ready ||
      !subject ||
      (!file && (!photography?.run || !consent))
    )
      return;
    lock.current = true;
    setBusy(true);
    warn("");
    // Keep the last successful export if the next request fails.
    confirm(false);
    let image;
    try {
      const snapshot = document.createElement("canvas");
      snapshot.width = snapshot.height = 1024;
      if (file === "sample") {
        image = new Image();
        image.src = "/sunlit-marble.jpg";
        await image.decode();
      } else if (file) image = (await readPhotoFile(file)).image;
      else {
        const jpeg = await photography.run(
          "scene",
          edit ? { scene, pixels: pixels(canvas.current) } : { scene },
        );
        image = new Image();
        image.src = "data:image/jpeg;base64," + jpeg;
        await image.decode();
      }
      const d = Math.min(image.width, image.height);
      snapshot
        .getContext("2d")
        .drawImage(
          image,
          (image.width - d) / 2,
          (image.height - d) / 2,
          d,
          d,
          0,
          0,
          1024,
          1024,
        );
      if (!out.current) return;
      setGloss(file === "sample" || (!file && scene === "marble") ? 43 : 0);
      setSide(1);
      setResult({
        image: snapshot,
        fixed: !file && edit,
        name:
          file === "sample"
            ? "Sunlit marble"
            : file
              ? "Custom background"
              : scenes[scene],
      });
    } catch (e) {
      warn(
        file
          ? "Use a readable background photo up to 10 MB."
          : e.message || "Check your balance before trying again.",
      );
    } finally {
      image?.close?.();
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <details
      className="sceneBox"
      open={opened}
      onToggle={(e) => setOpened(e.currentTarget.open)}
    >
      <summary>Scene studio · AI & local</summary>
      <fieldset disabled={busy}>
        <button
          type="button"
          disabled={!ready}
          onClick={() => {
            setGloss(0);
            setResult({ image: paper(), name: "Matte paper" });
            warn("");
          }}
        >
          Matte paper · Free
        </button>
        <button
          type="button"
          disabled={!ready}
          onClick={() => {
            setGloss(0);
            setSide(1);
            setResult({ violet: true, name: "Violet matte" });
            warn("");
          }}
        >
          Violet matte · Free
        </button>
        <button
          type="button"
          disabled={!ready}
          onClick={() => render("sample")}
        >
          Try sunlit marble · Free
        </button>
        <small>
          Use the built-in AI backdrop with your current cutout. No upload or
          credits.
        </small>
        <label>
          Use your own background · Free
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            disabled={!ready}
            onChange={(e) => {
              const f = e.target.files[0];
              e.target.value = "";
              if (f) render(f);
            }}
          />
        </label>
        <small>
          Local composite uses your current cutout and crops the background to a
          square. Refine edges first.
        </small>
        <label>
          AI photography · Pro & Business
          <select
            value={scene}
            onChange={(e) => {
              choose(e.target.value);
              confirm(false);
            }}
          >
            {Object.entries(scenes).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <small>
          {edit
            ? "Reshoot sends the visible studio preview (768 × 768) to OpenAI. Avoid faces and private information. AI can change labels, colors or shape."
            : "Only the scene choice is sent. OpenAI creates an empty backdrop. Your product is added on this device."}
        </small>
        {photography?.run ? (
          <>
            <label className="sceneConsent">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => confirm(e.target.checked)}
              />
              I agree to this request and the 5-credit charge.
            </label>
            <button
              type="button"
              disabled={!ready || !consent}
              onClick={() => render(null)}
            >
              Generate image · 5 credits
            </button>
          </>
        ) : (
          <small>
            {photography?.landing ? (
              <a href="/#photos">Open AI studio for generated scenes →</a>
            ) : photography?.enabled ? (
              "Sign in with Pro or Business to generate images."
            ) : (
              "AI photography is offline. Local backgrounds are available."
            )}
          </small>
        )}
      </fieldset>
      {busy && (
        <small role="status">Preparing image… Keep the studio open.</small>
      )}
      {error && <small role="alert">{error}</small>}
      <div hidden={!result || !ready || (!obj && !result?.fixed)}>
        <strong>{result?.name}</strong>
        <canvas
          ref={out}
          width="1024"
          height="1024"
          aria-label="Scene preview"
        />
        {result?.fixed ? (
          <small>
            Review the AI reshoot against your original before publishing.
          </small>
        ) : (
          <>
            <label className="shotRange">
              Angle <span>{angle}°</span>
              <input
                type="range"
                aria-label="Scene angle"
                min="-35"
                max="35"
                value={angle}
                onChange={(e) => setAngle(Number(e.target.value))}
              />
            </label>
            {settings.mode !== "Original" && (
              <label>
                Shadow direction
                <select
                  aria-label="Shadow direction"
                  value={side}
                  onChange={(e) => setSide(Number(e.target.value))}
                >
                  <option value={1}>Right · light from left</option>
                  <option value={-1}>Left · light from right</option>
                </select>
              </label>
            )}
            {settings.mode !== "Original" && (
              <>
                <label className="shotRange">
                  Edge blend <span>{settings.edgeBlend}%</span>
                  <input
                    type="range"
                    aria-label="Scene edge blend"
                    min="0"
                    max="100"
                    value={settings.edgeBlend}
                    onChange={(e) => setEdgeBlend(Number(e.target.value))}
                  />
                </label>
                <small>
                  Blends the rim with the background in Studio and Social. Set
                  to 0 for the original cutout.
                </small>
                <label className="shotRange">
                  Scene lighting <span>{relight}%</span>
                  <input
                    type="range"
                    aria-label="Scene lighting"
                    min="0"
                    max="100"
                    value={relight}
                    onChange={(e) => setRelight(Number(e.target.value))}
                  />
                </label>
                <small>
                  Adjusts product lighting in this scene only. Match the shadow
                  direction to the background. Set to 0 to keep the original
                  lighting.
                </small>
              </>
            )}
            {settings.mode !== "Original" && !result?.violet && (
              <label className="shotRange">
                Reflection <span>{gloss ? gloss + "%" : "Matte"}</span>
                <input
                  type="range"
                  aria-label="Scene reflection"
                  min="0"
                  max="80"
                  value={gloss}
                  onChange={(e) => setGloss(Number(e.target.value))}
                />
              </label>
            )}
            <small>
              {result?.violet
                ? "The camera is tilted. Align the product base with the ledge. Reflections are off."
                : "Align the base with the surface and point the shadow away from the light."}{" "}
              AI reshoots use the main studio preview.
            </small>
          </>
        )}
        <div className="designLine">
          <button
            type="button"
            onClick={async () => {
              try {
                saveFile(await encode(out.current, "jpg"), "product-scene.jpg");
              } catch {
                warn("Could not save image.");
              }
            }}
          >
            Save scene JPG
          </button>
          {onApply && (
            <button
              type="button"
              onClick={() => {
                const copy = out.current.cloneNode();
                copy.getContext("2d").drawImage(out.current, 0, 0);
                onApply(copy);
              }}
            >
              Use scene on detail page
            </button>
          )}
        </div>
      </div>
    </details>
  );
}
