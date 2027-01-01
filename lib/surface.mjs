import { contactShadow } from "./contact-shadow.mjs";
import { drawProduct } from "./edge-blend.mjs";
import { relitSubject } from "./scene-light.mjs";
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
  // A curved foot widens symmetrically from the lowest point. Measure
  // the silhouette before camera roll so the same footprint survives edits.
  const width = right - l + 1,
    row = Math.max(t, bottom - Math.round(width * 0.12));
  let a0 = right,
    b0 = l,
    count = 0;
  for (let x = l; x <= right; x++)
    if (data[(row * w + x) * 4 + 3] >= 64) {
      a0 = Math.min(a0, x);
      b0 = x;
      count++;
    }
  const span = b0 - a0 + 1;
  const roundBase =
    width >= 24 &&
    bottom - t > width * 0.65 &&
    span > width * 0.56 &&
    count > span * 0.94 &&
    end - start > span * 0.2 &&
    end - start < span * 0.72 &&
    Math.abs(start + end - a0 - b0) < span * 0.16;
  return {
    roundBase,
    baseWidth: span / width,
    baseCenter: ((a0 + b0 + 1) / 2 - l) / width,
    image: el,
    sx: l,
    sy: t,
    sw: right - l + 1,
    sh: bottom - t + 1,
    anchor: ((start + end) / 2 - l) / (right - l + 1),
    foot: Math.max(0.1, (end - start + 1) / (right - l + 1)),
  };
}
let texture;
function plaster() {
  if (texture) return texture;
  texture = layer(256, 256);
  const ctx = texture.getContext("2d"),
    pixels = ctx.createImageData(256, 256);
  // Repeatable fine grain. Redrawing while dragging never changes the surface.
  let seed = 423;
  for (let i = 0; i < pixels.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const value = seed >>> 24;
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = value;
    pixels.data[i + 3] = 255;
  }
  ctx.putImageData(pixels, 0, 0);
  return texture;
}
function violetSet(c, base, side) {
  c.save();
  if (side < 0) {
    c.translate(N, 0);
    c.scale(-1, 1);
  }
  const wall = c.createRadialGradient(105, 230, 15, 175, 250, 835);
  wall.addColorStop(0, "#a27cb0");
  wall.addColorStop(0.49, "#502f5c");
  wall.addColorStop(1, "#23132f");
  c.fillStyle = wall;
  c.fillRect(-300, -300, 1624, 1624);
  const beam = c.createLinearGradient(100, 540, 395, -80);
  for (const [t, col] of [
    [0, "#d9acf300"],
    [0.42, "#e8bcf637"],
    [0.55, "#f8deff55"],
    [0.68, "#e8bcf609"],
    [1, "#e8bcf600"],
  ])
    beam.addColorStop(t, col);
  c.fillStyle = beam;
  c.fillRect(-300, -300, 1624, 1624);
  const back = base - 143,
    edge = base + 53;
  const floor = c.createLinearGradient(135, back, 915, edge);
  floor.addColorStop(0, "#d2b5dd");
  floor.addColorStop(0.5, "#9576a4");
  floor.addColorStop(1, "#503d62");
  c.fillStyle = floor;
  c.fillRect(-300, back, 1624, edge - back + 1);
  c.fillStyle = "#bea5cb";
  c.fillRect(-300, edge, 1624, 2);
  const front = c.createLinearGradient(0, edge, N, edge + 155);
  front.addColorStop(0, "#856995");
  front.addColorStop(1, "#2d1b39");
  c.fillStyle = front;
  c.fillRect(-300, edge + 2, 1624, 530);
  c.globalAlpha = 0.085;
  c.globalCompositeOperation = "overlay";
  c.fillStyle = c.createPattern(plaster(), "repeat");
  c.fillRect(-300, back, 1624, 750);
  c.restore();
}
function reflection(c, obj, left, base, w, h, strength, glass) {
  const depth = Math.min(N - base, Math.ceil(h * 0.64)),
    pad = 24;
  if (!strength || depth <= 0) return;
  const el = layer(N, depth + pad * 2),
    ctx = el.getContext("2d");
  // Flip the product about the contact plane. Blend narrow and diffuse lobes with distance.
  for (const [blur, near, far] of glass
    ? [
        [2.6, 0.86, 0],
        [8, 0, 0.76],
      ]
    : [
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
    c.drawImage(
      el,
      0,
      base -
        pad -
        (glass
          ? w * obj.baseWidth * 0.118
          : Math.min(12, w * obj.foot * 0.055)),
    );
    c.restore();
  }
}
// A round base has a circular footprint seen at a shallow angle.
// Sweep its projected ellipse away from the sun on the marble tabletop.
function sunlitGlassShadow(c, x, base, w, h, level, side, pad) {
  if (!level) return;
  const rx = w * 0.487,
    ry = w * 0.103,
    y = base - ry;
  const mask = layer(N + 2 * pad, N),
    m = mask.getContext("2d");
  x += pad;
  c.save();
  c.globalCompositeOperation = "multiply";
  function draw(blur, opacity) {
    c.filter = "blur(" + Math.max(1, blur * w) + "px)";
    c.globalAlpha = (level / 100) * opacity;
    c.drawImage(mask, -pad, 0);
    m.clearRect(0, 0, mask.width, N);
  }
  function oval(cx, cy, a, b) {
    m.beginPath();
    m.ellipse(cx, cy, a, b, 0, 0, Math.PI * 2);
    m.fill();
  }
  const dx = side * 0.46 * h,
    dy = -0.076 * h;
  const shade = m.createLinearGradient(x, y, x + dx, y + dy);
  shade.addColorStop(0, "#574438");
  shade.addColorStop(1, "#918478");
  m.fillStyle = shade;
  for (let i = 0; i <= 32; i++) {
    const t = i / 32;
    oval(x + dx * t, y + dy * t, rx * (1 + 0.12 * t), ry * (1 + 0.12 * t));
  }
  draw(0.024, 0.86);
  // Light passing through the base leaves a thin, warmer edge.
  m.fillStyle = "#66563f";
  oval(x, y + ry * 0.03, rx, ry * 1.04);
  draw(0.014, 0.62);
  m.fillStyle = "#3b3122";
  oval(x, y + ry * 0.045, rx * 0.99, ry);
  draw(0.004, 0.94);
  c.restore();
}
export function renderSurface(
  canvas,
  obj,
  bg,
  { scale, shadowLevel, light, mode, edgeBlend },
  gloss,
  violet = false,
  side = 1,
  relight = 0,
  reduction = 0,
  finish = "balanced",
  cameraAngle = 0,
) {
  const c = canvas.getContext("2d");
  c.save();
  const glass = obj.roundBase && !violet;
  const roll = (violet ? Math.PI / 13 : 0) + (cameraAngle * Math.PI) / 180;
  const cos = Math.abs(Math.cos(roll)),
    sin = Math.abs(Math.sin(roll));
  // Cover all four corners after rolling the camera. Only round the mask
  // allocation, so the backdrop doesn't step between slider increments.
  const pad = ((cos + sin - 1) * N) / 2;
  const k = (Math.min(875 / obj.sw, 774 / obj.sh) * scale) / 100;
  // Fit the rolled bounds continuously, including at zero degrees.
  const boundsW = obj.sw * cos + obj.sh * sin,
    boundsH = obj.sh * cos + obj.sw * sin;
  const fit = Math.min(
    1,
    (violet ? 945 : N - 24) / (k * boundsW),
    (violet ? 940 : N - 24) / (k * boundsH),
  );
  const w = obj.sw * k * fit,
    h = obj.sh * k * fit,
    left = (N - w) / 2,
    preferred = violet ? Math.min(890, 525 + h / 2) : 815,
    slack = Math.max(
      0,
      Math.min(
        (N - 24 - boundsW * k * fit) / 2 / (sin || 1e-9),
        (N - 24 - boundsH * k * fit) / 2 / (cos || 1e-9),
      ),
    ),
    centered = (N + h) / 2,
    base = Math.max(centered - slack, Math.min(centered + slack, preferred));
  if (roll) {
    c.translate(512, 512);
    c.rotate(roll);
    c.translate(-512, -512);
  }
  if (violet) {
    violetSet(c, base, side);
  } else {
    const d = Math.min(bg.width, bg.height);
    c.fillStyle = "#fff";
    c.fillRect(-pad, -pad, N + 2 * pad, N + 2 * pad);
    c.drawImage(
      bg,
      (bg.width - d) / 2,
      (bg.height - d) / 2,
      d,
      d,
      -pad,
      -pad,
      N + 2 * pad,
      N + 2 * pad,
    );
  }
  if (mode !== "Original") {
    obj = relitSubject(obj, canvas, side, relight, reduction, finish);
    if (!violet) reflection(c, obj, left, base, w, h, gloss, glass);
    if (glass)
      sunlitGlassShadow(
        c,
        left + w * obj.baseCenter,
        base,
        w * obj.baseWidth,
        h,
        shadowLevel,
        side,
        Math.ceil(pad),
      );
    else contactShadow(c, obj, left, base, w, h, shadowLevel, side);
  }
  c.imageSmoothingQuality = "high";
  c.filter = "brightness(" + (100 + light) + "%) contrast(103%)";
  drawProduct(
    c,
    obj,
    left,
    base - h,
    w,
    h,
    mode === "Original" ? 0 : edgeBlend,
  );
  c.restore();
}
