// Classic border-connected matte. Never send a photo to a remote service.
export function matte(data, w, h, tolerance) {
  const n = w * h,
    queue = new Int32Array(n),
    seen = new Uint8Array(n);
  let head = 0,
    tail = 0;
  function visit(p, prev) {
    if (seen[p]) return;
    const i = 4 * p,
      j = 4 * prev;
    if (
      data[i + 3] > 8 &&
      (data[j + 3] <= 8 ||
        Math.max(
          Math.abs(data[i] - data[j]),
          Math.abs(data[i + 1] - data[j + 1]),
          Math.abs(data[i + 2] - data[j + 2]),
        ) > tolerance)
    )
      return;
    seen[p] = 1;
    queue[tail++] = p;
  }
  for (let x = 0; x < w; x++) {
    visit(x, x);
    visit(n - 1 - x, n - 1 - x);
  }
  for (let y = 0; y < h; y++) {
    visit(y * w, y * w);
    visit(y * w + w - 1, y * w + w - 1);
  }
  while (head < tail) {
    const p = queue[head++];
    if (p % w > 0) visit(p - 1, p);
    if (p % w < w - 1) visit(p + 1, p);
    if (p >= w) visit(p - w, p);
    if (p < n - w) visit(p + w, p);
  }
  // Keep the largest connected foreground component to discard isolated noise.
  let best = 0,
    count = 0;
  for (let p = 0; p < n; p++) {
    if (seen[p] || data[4 * p + 3] < 8) continue;
    const start = tail;
    const keep = (i) => {
      if (!seen[i] && data[4 * i + 3] >= 8) {
        seen[i] = 2;
        queue[tail++] = i;
      }
    };
    keep(p);
    while (head < tail) {
      const i = queue[head++];
      if (i % w > 0) keep(i - 1);
      if (i % w < w - 1) keep(i + 1);
      if (i >= w) keep(i - w);
      if (i < n - w) keep(i + w);
    }
    if (tail - start > count) {
      best = start;
      count = tail - start;
    }
  }
  const mask = new Uint8Array(n);
  for (let i = best; i < best + count; i++) mask[queue[i]] = 255;
  return mask;
}
function surface(w, h) {
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  return el;
}
// Hand-traced guides for the three built-in demo photos only.
export const tumblerTilt = 15.6;
const examplePaths = [
  "M221 73 Q222 56 239 56 Q258 56 257 76 L258 105 L262 116 L277 117 L277 166 L267 167 L267 180 Q304 186 304 215 L304 351 Q305 383 278 382 L201 382 Q174 382 174 359 L174 210 Q174 185 211 180 L211 167 L201 166 L201 116 L218 115 Z",
  // Trace in level coordinates so both halves of the foot share a tangent.
  "M207.8 159 C207.8 154 246 151 289 151 L291.5 69.5 L306 70 L304 151 C344 151 376.6 154 376.6 159 L376.6 185 L377.2 188 L358.8 476 C358.1 485 355.8 488.5 346.2 491.5 C321.2 499.5 263.2 499.5 238.2 491.5 C228.6 488.5 226.3 485 225.6 476 L207.2 188 L207.8 185 Z",
  "M134 149 C134 122 360 121 362 149 L346 365 Q347 402 240 402 Q142 401 144 367 Z",
];
export function cutout(photo, source, mode, tolerance, points, strokes = []) {
  // Supersample the vector contour before the demo is rotated to level.
  const scale = Math.min(
    mode === "Auto" && source === 1 ? 2 : 1,
    2048 / Math.max(photo.sw, photo.sh),
  );
  const w = Math.max(1, Math.round(photo.sw * scale)),
    h = Math.max(1, Math.round(photo.sh * scale));
  const out = surface(w, h),
    ctx = out.getContext("2d", { willReadFrequently: true });
  ctx.save();
  if (mode === "Auto" && source === 1 && !strokes.length) {
    // The photographed seam rises slightly to the right in level coordinates.
    // Correct the shear in the demo texture only, keeping the mask centred.
    const tilt = (tumblerTilt * Math.PI) / 180;
    ctx.translate(w / 2, h / 2);
    ctx.rotate(tilt);
    ctx.transform(1, 0.018, 0, 1, 0, 0);
    ctx.rotate(-tilt);
    ctx.translate(-w / 2, -h / 2);
  }
  ctx.drawImage(photo.image, photo.sx, 0, photo.sw, photo.sh, 0, 0, w, h);
  ctx.restore();
  let warning = "";
  if (
    (mode === "Outline" && points.length >= 3) ||
    (mode === "Auto" && typeof source === "number")
  ) {
    ctx.globalCompositeOperation = "destination-in";
    if (mode === "Outline") {
      ctx.beginPath();
      points.forEach(([x, y]) => ctx.lineTo(x * w, y * h));
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.save();
      ctx.scale(w / 480, h / 480);
      if (source === 1) {
        ctx.translate(240, 240);
        ctx.rotate((tumblerTilt * Math.PI) / 180);
        ctx.translate(-295.5, -295.5);
      }
      ctx.fill(new Path2D(examplePaths[source]));
      ctx.restore();
    }
  } else if (mode === "Auto") {
    const original = ctx.getImageData(0, 0, w, h);
    if (
      ![3, 4 * w - 1, 4 * w * (h - 1) + 3, 4 * w * h - 1].every(
        (i) => original.data[i] < 10,
      )
    ) {
      const factor = Math.min(1, 960 / Math.max(w, h)),
        mw = Math.max(1, Math.round(w * factor)),
        mh = Math.max(1, Math.round(h * factor));
      const m = surface(mw, mh),
        mc = m.getContext("2d");
      mc.drawImage(out, 0, 0, mw, mh);
      const pixels = mc.getImageData(0, 0, mw, mh);
      let alpha = matte(pixels.data, mw, mh, tolerance);
      if (tolerance === 12) {
        for (const fallback of [6, 3, 2]) {
          if (alpha.reduce((sum, a) => sum + (a > 0), 0) > mw * mh * 0.09)
            break;
          alpha = matte(pixels.data, mw, mh, fallback);
          warning =
            "Low contrast detected. Check the cutout or trace it with Outline.";
        }
      }
      for (let i = 0; i < alpha.length; i++) pixels.data[4 * i + 3] = alpha[i];
      mc.putImageData(pixels, 0, 0);
      ctx.globalCompositeOperation = "destination-in";
      ctx.drawImage(m, 0, 0, w, h);
    }
  }
  if (mode === "Auto" && strokes.length) {
    const raw = surface(w, h);
    raw
      .getContext("2d")
      .drawImage(photo.image, photo.sx, 0, photo.sw, photo.sh, 0, 0, w, h);
    ctx.lineJoin = ctx.lineCap = "round";
    const pattern = ctx.createPattern(raw, "no-repeat");
    for (const stroke of strokes) {
      ctx.globalCompositeOperation = stroke.erase
        ? "destination-out"
        : "source-over";
      ctx.strokeStyle = stroke.erase ? "#000" : pattern;
      ctx.lineWidth = (stroke.size * Math.max(w, h)) / 100;
      ctx.beginPath();
      const [first, ...rest] = stroke.points;
      ctx.moveTo(first[0] * w, first[1] * h);
      ctx.lineTo(first[0] * w + 0.01, first[1] * h);
      for (const [x, y] of rest) ctx.lineTo(x * w, y * h);
      ctx.stroke();
    }
  }
  const rgba = ctx.getImageData(0, 0, w, h).data;
  let left = w,
    right = -1,
    top = h,
    bottom = -1;
  for (let i = 0; i < w * h; i++) {
    if (rgba[i * 4 + 3] < 15) continue;
    const x = i % w,
      y = Math.floor(i / w);
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  if (
    right < left ||
    bottom < top ||
    (mode === "Auto" && (right - left + 1) * (bottom - top + 1) < w * h * 0.015)
  )
    throw Error(
      "Could not isolate the product. Try lower sensitivity, outline it or keep the original.",
    );
  return {
    image: out,
    sx: left,
    sy: top,
    sw: right - left + 1,
    sh: bottom - top + 1,
    warning,
  };
}
export const formats = {
  studio: ["Studio portrait", 1600, 1600, "studio"],
  instagram: ["Instagram feed", 1080, 1350, "social"],
  story: ["Instagram Story", 1080, 1920, "social"],
  square: ["Instagram square", 1080, 1080, "social"],
  pinterest: ["Pinterest Pin", 1000, 1500, "social"],
  facebook: ["Facebook landscape", 1200, 630, "social"],
  amazon: ["Amazon main", 2000, 2000, "market"],
  shopify: ["Shopify product", 2048, 2048, "market"],
  etsy: ["Etsy listing", 2400, 2000, "market"],
  ebay: ["eBay product", 1600, 1600, "market"],
  listing: ["Square listing", 1000, 1000, "market"],
};
export const backdrops = {
  Porcelain: ["#fffefa", "#d7d5d1", "#28251f"],
  Lavender: ["#faf5ff", "#b7a6db", "#31214d"],
  Peach: ["#fff7e6", "#eeb296", "#582712"],
  Mint: ["#f2fff8", "#a1c8bd", "#113c31"],
  Graphite: ["#63646a", "#17181b", "#fffaf1"],
};
