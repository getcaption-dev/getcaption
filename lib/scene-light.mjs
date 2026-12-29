// Approximate diffuse relighting from a single view. Keep the original
// alpha and high-frequency texture. Work in product coordinates before roll.
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const luma = (a, i) => 0.2126 * a[i] + 0.7152 * a[i + 1] + 0.0722 * a[i + 2];
const bell = (x) => Math.exp(-x * x);

export function lightPixels(data, w, h, ambient, side, strength) {
  if (!strength || w < 4 || h < 4) return;
  const left = new Int32Array(h).fill(w),
    right = new Int32Array(h).fill(-1);
  const gradients = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[4 * (y * w + x) + 3] < 160) continue;
      if (x < left[y]) left[y] = x;
      right[y] = x;
    }
    // Estimate the existing key from paired, opaque samples. Ignore narrow
    // appendages, strong colour boundaries and near-black print.
    const span = right[y] - left[y];
    if (span < w * 0.53) continue;
    let delta = 0,
      count = 0;
    for (let s = 0.13; s <= 0.32; s += 0.04) {
      const inset = Math.round(span * s);
      const i = 4 * (y * w + left[y] + inset),
        j = 4 * (y * w + right[y] - inset);
      if (data[i + 3] < 245 || data[j + 3] < 245) continue;
      const a = luma(data, i),
        b = luma(data, j);
      if (Math.min(a, b) < 32 || Math.abs(a - b) > 140) continue;
      if (Math.abs(data[i] - data[i + 1] - (data[j] - data[j + 1])) > 45)
        continue;
      delta += (b - a) / (2 - 4 * s);
      count++;
    }
    if (count >= 3) gradients.push(delta / count);
  }
  gradients.sort((a, b) => a - b);
  const n = gradients.length;
  const spread = n
    ? gradients[Math.floor(0.75 * n)] - gradients[Math.floor(0.25 * n)]
    : 0;
  const confidence = clamp(n / (h * 0.43), 0, 1) * clamp(1 - spread / 75, 0, 1);
  const original = clamp(gradients[n >> 1] || 0, -72, 72) * confidence;
  const brightness = luma(ambient, 0) / 255;
  const power = strength / 100;
  const reach = Math.max(1, Math.round(h * 0.027));
  const key = 36 + 20 * (1 - brightness);
  for (let y = 0; y < h; y++) {
    if (right[y] < left[y]) continue;
    // Smooth rows to avoid drawing a horizontal seam across labels or lids.
    let l = 0,
      r = 0,
      total = 0;
    for (let j = Math.max(0, y - reach); j <= Math.min(h - 1, y + reach); j++) {
      if (right[j] < left[j]) continue;
      const weight = reach + 1 - Math.abs(j - y);
      l += left[j] * weight;
      r += right[j] * weight;
      total += weight;
    }
    l /= total;
    r /= total;
    const span = Math.max(1, r - l),
      coverage = clamp(span / w, 0.12, 1);
    const z = y / (h - 1);
    const vertical = 10 * (0.5 - z) - 15 * z ** 9 - 13 * (0.65 - brightness);
    for (let x = left[y]; x <= right[y]; x++) {
      const i = 4 * (y * w + x);
      if (data[i + 3] < 8) continue;
      const u = clamp((2 * (x - l)) / span - 1, -1, 1),
        p = u * side;
      const Y = luma(data, i);
      // A broad key, soft shoulder and a restrained return near the far edge.
      const lit =
        -key * p +
        13 * bell((p + 0.46) / 0.28) +
        20 * bell((p - 0.94) / 0.14) -
        10 * bell((p - 0.56) / 0.35);
      const correct = original * u * (original * side > 0 ? 1 : 0.72);
      const raw = (lit - correct) * coverage + vertical;
      const change = raw / (1 + (Math.abs(raw) / 148) ** 4) ** 0.25;
      const protect = clamp(Y / 55, 0, 1) * clamp((255 - Y) / 46, 0, 1) * power;
      const bounce = 0.027 + 0.039 * z ** 4 + 0.026 * Math.max(0, p);
      const shift = change * protect;
      // Keep chroma when darkening pale finishes. Roll off highlights so small
      // differences in the original print survive a reversal of the key.
      const low = Math.min(data[i], data[i + 1], data[i + 2]);
      const darkMix = clamp((low + shift - 5) / 46, 0, 1);
      const lift =
        shift > 0 ? Math.min(0.79, shift / Math.max(50, 255 - Y)) : 0;
      for (let channel = 0; channel < 3; channel++) {
        const v = data[i + channel];
        const adjusted =
          shift > 0
            ? v + lift * (255 - v)
            : v + shift * (darkMix + ((1 - darkMix) * v) / Math.max(50, Y));
        data[i + channel] =
          adjusted + bounce * (ambient[channel] - brightness * 255) * protect;
      }
    }
  }
}

export function relitSubject(obj, backdrop, side, amount) {
  if (!amount) return obj;
  const { sx, sy, sw, sh } = obj;
  const sample = document.createElement("canvas");
  sample.width = sample.height = 8;
  const s = sample.getContext("2d");
  s.imageSmoothingQuality = "high";
  s.drawImage(backdrop, 0, 0, 8, 8);
  const env = s.getImageData(0, 0, 8, 8).data,
    avg = [0, 0, 0];
  for (let i = 0; i < env.length; i += 4)
    for (let j = 0; j < 3; j++) avg[j] += env[i + j] / 64;
  const image = document.createElement("canvas");
  image.width = sw;
  image.height = sh;
  const ctx = image.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(obj.image, sx, sy, sw, sh, 0, 0, sw, sh);
  const frame = ctx.getImageData(0, 0, sw, sh);
  lightPixels(frame.data, sw, sh, avg, side, amount);
  ctx.putImageData(frame, 0, 0);
  return { ...obj, image, sx: 0, sy: 0 };
}
