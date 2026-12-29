// Approximate diffuse relighting from a single view. Keep the original
// alpha and high-frequency texture. Work in product coordinates before roll.
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const luma = (a, i) => 0.2126 * a[i] + 0.7152 * a[i + 1] + 0.0722 * a[i + 2];
const bell = (x) => Math.exp(-x * x);

// Recover broad, repeatable shading across many scanlines rather than
// flattening local contrast. A single photo cannot uniquely separate ink and light.
export function lightPixels(
  data,
  w,
  h,
  ambient,
  side,
  strength,
  reduction = strength ? 100 : 0,
  finish = "balanced",
) {
  if ((!strength && !reduction) || w < 4 || h < 4) return;
  const left = new Int32Array(h).fill(w),
    right = new Int32Array(h).fill(-1);
  const gradients = [];
  const bins = Array.from({ length: 25 }, () => [[], [], []]);
  const median = (arr) => {
    arr.sort((a, b) => a - b);
    return arr[arr.length >> 1] || 0;
  };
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
    if (count < 3) continue;
    gradients.push(delta / count);
    bins.forEach((channels, k) => {
      const x = left[y] + Math.round((span * (k + 1)) / 26);
      const i = 4 * (y * w + x),
        Y = luma(data, i);
      if (data[i + 3] < 245 || Y < 30 || Y > 249) return;
      for (let q = 0; q < 3; q++) channels[q].push(data[i + q]);
    });
  }
  gradients.sort((a, b) => a - b);
  const n = gradients.length;
  const spread = n
    ? gradients[Math.floor(0.75 * n)] - gradients[Math.floor(0.25 * n)]
    : 0;
  // Robust per-channel profile, anchored to the bright diffuse side rather
  // than the average. Exclude isolated specular peaks and inconsistent rows.
  const confidence =
    clamp(n / (h * 0.43), 0, 1) *
    clamp(1 - Math.max(0, spread - 18) / 55, 0, 1);
  const profile = bins.map((channels) =>
    channels[0].length > h * 0.2 ? channels.map(median) : null,
  );
  const smooth = profile.map(
    (v, k) =>
      v &&
      v.map(
        (a, q) =>
          (a * 2 + (profile[k - 1]?.[q] ?? a) + (profile[k + 1]?.[q] ?? a)) / 4,
      ),
  );
  const ranked = smooth.filter(Boolean).sort((a, b) => luma(b, 0) - luma(a, 0));
  const target = ranked[Math.min(2, ranked.length - 1)];
  const remove = ranked.length >= 18 ? (confidence * reduction) / 100 : 0;
  // Share the same softened silhouette for both passes. A sudden change
  // in width (e.g. straw to lid) shouldn't leave a stripe across the join.
  const reach = Math.max(1, Math.round(h * 0.027));
  const starts = new Float32Array(h),
    spans = new Float32Array(h);
  for (let y = 0; y < h; y++) {
    if (right[y] < left[y]) continue;
    let total = 0,
      l = 0,
      r = 0;
    for (let j = Math.max(0, y - reach); j <= Math.min(h - 1, y + reach); j++) {
      if (right[j] < left[j]) continue;
      const weight = reach + 1 - Math.abs(j - y);
      l += left[j] * weight;
      r += right[j] * weight;
      total += weight;
    }
    starts[y] = l / total;
    spans[y] = Math.max(1, (r - l) / total);
  }
  // First pass is independent of the new lighting direction, backdrop and finish.
  if (remove > 0)
    for (let y = 0; y < h; y++) {
      const span = spans[y];
      if (span < 2) continue;
      const gain = remove * clamp((span / w - 0.14) / 0.52, 0, 1);
      for (let x = left[y]; x <= right[y]; x++) {
        const i = 4 * (y * w + x);
        if (data[i + 3] < 32) continue;
        const pos = clamp(((x - starts[y]) * 26) / span - 1, 0, 24);
        const a = Math.min(23, Math.floor(pos)),
          mix = pos - a;
        const first = smooth[a],
          second = smooth[a + 1];
        if (!first || !second) continue;
        const Y = luma(data, i);
        const expected = luma(first, 0) * (1 - mix) + luma(second, 0) * mix;
        // Leave printed details, contrasting materials and transparent edges alone.
        const protect =
          clamp((Y - 12) / 53, 0, 1) *
          clamp((249 - Y) / 26, 0, 1) *
          clamp((77 - Math.abs(Y - expected)) / 52, 0, 1) *
          clamp((data[i + 3] - 32) / 190, 0, 1);
        if (!protect || expected >= luma(target, 0)) continue;
        for (let q = 0; q < 3; q++) {
          const v = data[i + q];
          const lift =
            clamp(target[q] - first[q] * (1 - mix) - second[q] * mix, 0, 132) *
            gain *
            protect;
          data[i + q] = v + Math.min(lift, Math.max(0, 252 - v));
        }
      }
    }
  if (!strength) return;
  const [keyScale, specular, spreadWidth, rim] = {
    balanced: [1, 13, 0.28, 20],
    matte: [0.93, 11, 0.46, 12],
    gloss: [0.88, 33, 0.13, 24],
    metal: [1.06, 41, 0.19, 39],
  }[finish] || [1, 13, 0.28, 20];
  const brightness = luma(ambient, 0) / 255;
  const power = strength / 100;
  const key = 36 + 20 * (1 - brightness);
  for (let y = 0; y < h; y++) {
    if (right[y] < left[y]) continue;
    const l = starts[y],
      span = spans[y],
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
        -key * keyScale * p +
        specular * bell((p + 0.46) / spreadWidth) +
        rim * bell((p - 0.94) / 0.14) -
        10 * bell((p - 0.56) / 0.35);
      // Model a lit face with room for highlights and shade the opposite side.
      const raw = (lit * 1.22 - key * 0.54) * coverage + vertical;
      const change = raw / (1 + (Math.abs(raw) / 148) ** 4) ** 0.25;
      const protect =
        clamp(Y / 55, 0, 1) *
        clamp((255 - Y) / (change < 0 ? 22 : 46), 0, 1) *
        power;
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

export function relitSubject(
  obj,
  backdrop,
  side,
  amount,
  reduction = 0,
  finish = "balanced",
) {
  if (!amount && !reduction) return obj;
  const { sx, sy, sw, sh } = obj;
  const sample = document.createElement("canvas");
  sample.width = sample.height = 8;
  const s = sample.getContext("2d");
  s.imageSmoothingQuality = "high";
  if (amount) s.drawImage(backdrop, 0, 0, 8, 8);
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
  lightPixels(frame.data, sw, sh, avg, side, amount, reduction, finish);
  ctx.putImageData(frame, 0, 0);
  return { ...obj, image, sx: 0, sy: 0 };
}
