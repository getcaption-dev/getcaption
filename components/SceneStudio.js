import { tumblerTilt } from "../lib/product-shot.mjs";
import { useState, useRef, useEffect, useMemo } from "react";
import { scenes, isReshoot } from "../lib/scenes.mjs";
import { encode, saveFile } from "../lib/channel-art.mjs";
import { orient, paper, renderSurface } from "../lib/surface.mjs";
import { readPhotoFile } from "../lib/read-photo.mjs";
import { relitSubject } from "../lib/scene-light.mjs";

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
  subject,
  settings,
  setEdgeBlend,
  onApply,
  ready,
  demoTilt,
  demoGlass,
}) {
  const [scene, choose] = useState(photography?.reshoot ? "studio" : "cafe"),
    [consent, confirm] = useState(false),
    [busy, setBusy] = useState(false),
    [error, warn] = useState(""),
    [result, setResult] = useState(null);
  const [angle, setAngle] = useState(demoTilt ? -tumblerTilt : 0),
    [gloss, setGloss] = useState(0);
  const [opened, setOpened] = useState(Boolean(photography?.landing));
  const [side, setSide] = useState(1);
  const [relight, setRelight] = useState(65);
  const [reduction, setReduction] = useState(100);
  const [finish, setFinish] = useState("balanced");
  const reference = useRef(null);
  const [prepared, setPrepared] = useState(null);
  const glass = Boolean(
    demoGlass && result?.marbleSample && settings.mode === "Auto",
  );
  const subjectAngle = glass ? 0 : angle;
  const obj = useMemo(() => {
    if (!opened || !ready || !subject || result?.fixed) return null;
    try {
      return orient(subject, subjectAngle);
    } catch {
      return null;
    }
  }, [subject, subjectAngle, opened, ready, result?.fixed]);
  useEffect(() => {
    if (opened && ready && !result)
      setResult({ image: paper(), name: "Matte paper" });
  }, [opened, ready, result]);
  const out = useRef(null),
    lock = useRef(false);
  const edit = isReshoot(scene);
  const canEdit = Boolean(
    edit && photography?.run && opened && ready && subject,
  );
  // Keep the approved reference independent of local backgrounds, reflections
  // and cast shadows. Never send a second image or the original file.
  useEffect(() => {
    setPrepared(null);
    if (!canEdit || !reference.current) return;
    const ctx = reference.current.getContext("2d");
    ctx.fillStyle = "#ededed";
    ctx.fillRect(0, 0, 768, 768);
    try {
      const source =
        settings.mode === "Original"
          ? subject
          : relitSubject(orient(subject, 0), null, 1, 0, reduction);
      const k = (706 * settings.scale) / 100 / Math.max(source.sw, source.sh);
      const w = source.sw * k,
        h = source.sh * k;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(
        source.image,
        source.sx,
        source.sy,
        source.sw,
        source.sh,
        (768 - w) / 2,
        (768 - h) / 2,
        w,
        h,
      );
      setPrepared(subject);
    } catch {
      warn("Could not prepare the reference. Check your cutout.");
    }
  }, [canEdit, subject, settings.mode, settings.scale, reduction]);
  const validReference = !edit || (canEdit && prepared === subject);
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
        reduction,
        finish,
        glass,
        glass ? angle : 0,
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
    glass,
    angle,
    side,
    relight,
    reduction,
    finish,
  ]);
  useEffect(() => {
    confirm(false);
  }, [
    subject,
    reduction,
    canEdit,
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
      (!file && (!photography?.run || !consent || !validReference))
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
          edit ? { scene, pixels: pixels(reference.current) } : { scene },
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
        marbleSample: file === "sample",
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
            setSide(-1);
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
        {settings.mode !== "Original" && (
          <>
            <label className="shotRange">
              Reduce original lighting <span>{reduction}%</span>
              <input
                type="range"
                aria-label="Reduce original lighting"
                min="0"
                max="100"
                value={reduction}
                onChange={(e) => {
                  setReduction(Number(e.target.value));
                  confirm(false);
                }}
              />
            </label>
            <small>
              Lifts shaded areas toward the bright side before adding new light.
              Lower this for printed patterns. Use Refine edges for shadows
              outside the product.
            </small>
          </>
        )}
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
        {canEdit && (
          <>
            <strong>Reshoot reference</strong>
            <canvas
              width="768"
              height="768"
              aria-label="Reshoot reference"
              ref={reference}
              style={{ maxWidth: 220, margin: "0 auto" }}
            />
          </>
        )}
        <small>
          {edit
            ? "Reshoot sends the 768 × 768 reference to OpenAI after confirmation. Original mode includes the original background. Avoid faces and private information. AI can change labels, colors or shape."
            : "Only the scene choice is sent. OpenAI creates an empty backdrop. Your product is added on this device."}
        </small>
        {photography?.run ? (
          <>
            <label className="sceneConsent">
              <input
                type="checkbox"
                disabled={!validReference}
                checked={consent}
                onChange={(e) => confirm(e.target.checked)}
              />
              I agree to this request and the 5-credit charge.
            </label>
            <button
              type="button"
              disabled={!ready || !consent || !validReference}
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
                step="0.1"
                min="-35"
                max="35"
                value={angle}
                onChange={(e) => setAngle(Number(e.target.value))}
              />
            </label>
            {settings.mode !== "Original" && (
              <label>
                Light direction
                <select
                  aria-label="Light direction"
                  value={side}
                  onChange={(e) => setSide(Number(e.target.value))}
                >
                  <option value={1}>Light from left · shadow right</option>
                  <option value={-1}>Light from right · shadow left</option>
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
                <label>
                  Product finish
                  <select
                    aria-label="Product finish"
                    value={finish}
                    onChange={(e) => setFinish(e.target.value)}
                  >
                    <option value="balanced">Balanced</option>
                    <option value="matte">Matte</option>
                    <option value="gloss">Glossy</option>
                    <option value="metal">Metal</option>
                  </select>
                </label>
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
                  Finish and lighting affect this local scene only. Set both
                  lighting sliders to 0 to keep the source lighting.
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
              {glass
                ? "Angle tilts the camera. The glass, its shadow and its reflection stay together on the marble."
                : result?.violet
                  ? "The camera is tilted. Align the product base with the ledge. Reflections are off."
                  : "Align the base with the surface and point the shadow away from the light."}{" "}
              AI reshoots use a separate reference.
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
