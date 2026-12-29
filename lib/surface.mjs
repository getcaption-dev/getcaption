// Scene-only rendering. All measurements are in pixels on the 1024px export.
const N = 1024;
function layer(w = N, h = N) {
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  return el;
}
export function paper() {
  const el = layer(),
    c = el.getContext("2d");
  const wash = c.createRadialGradient(290, 290, 20, 460, 470, 820);
  wash.addColorStop(0, "#fffaf2");
  wash.addColorStop(0.58, "#e9e4dc");
  wash.addColorStop(1, "#b8b2aa");
  c.fillStyle = wash;
  c.fillRect(0, 0, N, N);
  const floor = c.createLinearGradient(0, 495, 0, N);
  floor.addColorStop(0, "#f9f5ee00");
  floor.addColorStop(0.6, "#fffbf4ad");
  floor.addColorStop(1, "#ede6dc99");
  c.fillStyle = floor;
  c.fillRect(0, 495, N, N - 495);
  return el;
}
export function orient(subject, degrees) {
  const { image, sx, sy, sw, sh } = subject;
  const r = (degrees * Math.PI) / 180,
    a = Math.abs(Math.cos(r)),
    b = Math.abs(Math.sin(r));
  const factor = Math.min(1, 1350 / Math.max(sw, sh));
  const w = Math.ceil((sw * a + sh * b) * factor) + 4,
    h = Math.ceil((sw * b + sh * a) * factor) + 4;
  const el = layer(w, h),
    c = el.getContext("2d", { willReadFrequently: true });
  c.translate(w / 2, h / 2);
  c.rotate(r);
  c.scale(factor, factor);
  c.drawImage(image, sx, sy, sw, sh, -sw / 2, -sh / 2, sw, sh);
  const data = c.getImageData(0, 0, w, h).data;
  let l = w,
    t = h,
    right = -1,
    bottom = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (data[(y * w + x) * 4 + 3] >= 15) {
        l = Math.min(l, x);
        right = Math.max(right, x);
        t = Math.min(t, y);
        bottom = y;
      }
  if (right < l) throw Error("No visible subject.");
  // Estimate the actual contact patch from the last 1.5% of the alpha mask.
  let start = right,
    end = l;
  for (
    let y = bottom;
    y >= Math.max(t, bottom - Math.ceil((bottom - t) * 0.015));
    y--
  )
    for (let x = l; x <= right; x++)
      if (data[(y * w + x) * 4 + 3] >= 64) {
        start = Math.min(start, x);
        end = Math.max(end, x);
      }
  return {
    image: el,
    sx: l,
    sy: t,
    sw: right - l + 1,
    sh: bottom - t + 1,
    anchor: ((start + end) / 2 - l) / (right - l + 1),
    foot: Math.max(0.1, (end - start + 1) / (right - l + 1)),
  };
}
function shade(c, x, y, w, h, opacity) {
  c.save();
  c.translate(x, y);
  c.scale(w, h);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, "rgba(38,24,32," + opacity + ")");
  g.addColorStop(1, "rgba(38,24,32,0)");
  c.fillStyle = g;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}
function reflection(c, obj, left, base, w, h, strength) {
  const depth = Math.min(N - base, Math.ceil(h * 0.64)),
    pad = 24;
  if (!strength || depth <= 0) return;
  const el = layer(N, depth + pad * 2),
    ctx = el.getContext("2d");
  // Flip the product about the contact plane. Blend narrow and diffuse lobes with distance.
  for (const [blur, near, far] of [
    [1.3, 1, 0],
    [6, 0, 0.8],
  ]) {
    ctx.clearRect(0, 0, N, el.height);
    ctx.save();
    ctx.translate(0, pad);
    ctx.scale(1, -0.86);
    ctx.filter = "blur(" + blur + "px)";
    ctx.drawImage(obj.image, obj.sx, obj.sy, obj.sw, obj.sh, left, -h, w, h);
    ctx.restore();
    const fade = ctx.createLinearGradient(0, pad, 0, pad + depth);
    fade.addColorStop(0, "rgba(0,0,0," + near + ")");
    fade.addColorStop(0.34, "rgba(0,0,0," + (near * 0.35 + far * 0.35) + ")");
    fade.addColorStop(0.72, "rgba(0,0,0," + far * 0.19 + ")");
    fade.addColorStop(1, "transparent");
    ctx.save();
    ctx.globalCompositeOperation = "destination-in";
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, N, el.height);
    ctx.restore();
    c.save();
    c.globalAlpha = strength / 100;
    // The near rim hides the first part of the reflected base.
    c.drawImage(el, 0, base - pad - Math.min(12, w * obj.foot * 0.055));
    c.restore();
  }
}
export function renderSurface(
  canvas,
  obj,
  bg,
  { scale, shadowLevel, light, mode },
  gloss,
) {
  const c = canvas.getContext("2d");
  const d = Math.min(bg.width, bg.height);
  c.fillStyle = "#fff";
  c.fillRect(0, 0, N, N);
  c.drawImage(bg, (bg.width - d) / 2, (bg.height - d) / 2, d, d, 0, 0, N, N);
  const k = (Math.min(875 / obj.sw, 774 / obj.sh) * scale) / 100,
    w = obj.sw * k,
    h = obj.sh * k;
  const left = (N - w) / 2,
    base = 815,
    x = left + w * obj.anchor;
  if (mode !== "Original") {
    reflection(c, obj, left, base, w, h, gloss);
    const s = shadowLevel / 100;
    shade(
      c,
      x + w * 0.23,
      base - 6,
      w * 0.98,
      Math.min(58, w * 0.135),
      s * 0.34,
    );
    shade(
      c,
      x,
      base - 2,
      w * (0.22 + obj.foot * 0.49),
      Math.min(24, w * 0.06),
      s * 0.57,
    );
    shade(c, x, base - 4, w * obj.foot * 0.78, 13, s * 0.92);
    shade(c, x, base - 1, w * obj.foot * 0.55, 5, s * 0.93);
  }
  c.save();
  c.imageSmoothingQuality = "high";
  c.filter = "brightness(" + (100 + light) + "%) contrast(103%)";
  c.drawImage(obj.image, obj.sx, obj.sy, obj.sw, obj.sh, left, base - h, w, h);
  c.restore();
}
