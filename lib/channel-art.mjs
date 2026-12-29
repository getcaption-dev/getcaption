import { formats, backdrops } from "./product-shot.mjs";
import { wrap, balance } from "./detail-page.mjs";
import { displayFont } from "./typefaces.mjs";
import { zipSync } from "fflate";
import { poster } from "./poster.mjs";
function shadow(c, x, y, w, h, alpha) {
  c.save();
  c.translate(x, y);
  c.scale(w, h);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, "rgba(28,15,22," + alpha + ")");
  g.addColorStop(1, "rgba(26,18,24,0)");
  c.fillStyle = g;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}
function write(c, str, x, y, width, height, size, weight, align, typeface) {
  const text = str.trim().replace(/\s+/g, " ");
  if (!text) return;
  let lines;
  for (; size >= 18; size -= 2) {
    c.font = typeface
      ? displayFont(typeface, size)
      : weight + " " + size + "px P,Arial,sans-serif";
    lines = wrap(text, width, (s) => c.measureText(s).width);
    if (lines.length * size * 1.16 <= height) break;
  }
  if (size < 18) throw Error("Shorten the social copy to fit every size.");
  if (typeface && lines.length > 1)
    lines = balance(text, width, (s) => c.measureText(s).width, lines);
  c.textAlign = align;
  c.textBaseline = "middle";
  lines.forEach((l, i) =>
    c.fillText(l, x, y + (i - (lines.length - 1) / 2) * size * 1.16, width),
  );
}
export function compose(canvas, id, subject, settings, zoom = 1) {
  const [, w, h, type] = formats[id],
    market = type === "market",
    social = type === "social",
    wide = w > h && social;
  const { backdrop, shadowLevel, light, headline, tag, scale, mode } = settings;
  const [a, b, ink] = backdrops[backdrop];
  const story = id === "story";
  canvas.width = w * zoom;
  canvas.height = h * zoom;
  const c = canvas.getContext("2d");
  c.scale(zoom, zoom);
  c.imageSmoothingQuality = "high";
  c.fillStyle = "#fff";
  c.fillRect(0, 0, w, h);
  if (type === "studio" && settings.background) {
    const bg = settings.background,
      side = Math.min(bg.width, bg.height);
    c.drawImage(
      bg,
      (bg.width - side) / 2,
      (bg.height - side) / 2,
      side,
      side,
      0,
      0,
      w,
      h,
    );
  } else if (!market) {
    const g = c.createRadialGradient(
      w * 0.27,
      h * 0.25,
      0,
      w * 0.27,
      h * 0.25,
      Math.max(w, h) * 0.85,
    );
    g.addColorStop(0, a);
    g.addColorStop(1, b);
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    const floor = c.createLinearGradient(0, h * 0.64, 0, h);
    floor.addColorStop(0, "#ffffff00");
    floor.addColorStop(0.6, "#ffffff32");
    floor.addColorStop(1, "#ffffff08");
    c.fillStyle = floor;
    c.fillRect(0, h * 0.64, w, h * 0.36);
  }
  const design =
    social && settings.template && settings.template !== "Studio"
      ? poster(c, settings.template, w, h, story, ink)
      : null;
  const region = design
    ? design.region
    : market
      ? [0, 0, w, h]
      : wide
        ? [w * 0.52, h * 0.05, w * 0.45, h * 0.9]
        : social
          ? [
              w * 0.06,
              h * (story ? 0.34 : 0.29),
              w * 0.88,
              h * (story ? 0.47 : 0.64),
            ]
          : [w * 0.04, h * 0.04, w * 0.92, h * 0.92];
  const [x, y, rw, rh] = region;
  const ratio = (Math.min(rw / subject.sw, rh / subject.sh) * scale) / 100;
  const dw = ratio * subject.sw,
    dh = ratio * subject.sh;
  const center = x + rw / 2,
    top = y + (rh - dh) / 2;
  if (!market && mode !== "Original" && shadowLevel > 0) {
    const s = shadowLevel / 100;
    shadow(
      c,
      center + dw * 0.12,
      top + dh * 0.994,
      dw * 0.75,
      dh * 0.088,
      s * 0.36,
    );
    shadow(c, center, top + dh * 0.99, dw * 0.46, dh * 0.035, s * 0.6);
  }
  c.save();
  if (!market && light !== 0)
    c.filter = "brightness(" + (100 + light) + "%) contrast(103%)";
  c.drawImage(
    subject.image,
    subject.sx,
    subject.sy,
    subject.sw,
    subject.sh,
    center - dw / 2,
    top,
    dw,
    dh,
  );
  c.restore();
  if (design) {
    c.fillStyle = ink;
    const { x, tag: ty, cy, width, height, align, size, tagHeight } = design;
    write(c, tag, x, ty, width, tagHeight, wide ? 25 : 30, 700, align);
    write(
      c,
      headline,
      x,
      cy,
      width * 0.97,
      height,
      size,
      700,
      align,
      settings.typeface,
    );
  } else if (social) {
    c.fillStyle = ink;
    const tx = wide ? w * 0.055 : w * 0.5,
      align = wide ? "left" : "center";
    const ty = wide ? h * 0.23 : story ? h * 0.165 : h * 0.064;
    const max = wide ? w * 0.42 : w * 0.88;
    write(c, tag, tx, ty, max, wide ? 52 : 56, wide ? 24 : 29, 700, align);
    if (tag.trim()) {
      c.fillRect(wide ? tx : tx - 26, ty + (wide ? 45 : 40), wide ? 65 : 52, 3);
    }
    write(
      c,
      headline,
      tx,
      wide ? h * 0.542 : story ? h * 0.267 : h * 0.196,
      max,
      h * (wide ? 0.38 : story ? 0.133 : 0.154),
      wide ? 62 : 82,
      700,
      align,
      settings.typeface || {},
    );
  }
  return { upscaled: ratio > 1.01 };
}
export function encode(canvas, ext) {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(Error("Image export failed."))),
      ext === "png" ? "image/png" : "image/jpeg",
      0.93,
    ),
  );
}
export function saveFile(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export async function pack(ids, subject, settings) {
  const files = {},
    canvas = document.createElement("canvas");
  for (const id of ids) {
    compose(canvas, id, subject, settings);
    const blob = await encode(canvas, "jpg");
    files[id + "-" + canvas.width + "x" + canvas.height + ".jpg"] =
      new Uint8Array(await blob.arrayBuffer());
  }
  canvas.width = canvas.height = 1;
  return new Blob([zipSync(files, { level: 0 })], { type: "application/zip" });
}
