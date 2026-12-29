// Approximate diffuse relighting from a single view. Keep the original
// alpha and high-frequency texture. Work in product coordinates before roll.
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const luma = (a, i) => 0.2126 * a[i] + 0.7152 * a[i + 1] + 0.0722 * a[i + 2];
const bell = (x) => Math.exp(-x * x);

// Detect a slim shaft above a wide cylindrical body. Keep the fitted radius
// through elliptical end caps: shrinking each row to the last opaque pixel
// would pinch the highlights together at the foot.
function geometry(data, w, h, left, right) {
  let top = 0,
    bottom = h - 1;
  while (top < h && right[top] - left[top] < w * 0.78) top++;
  while (bottom > 0 && right[bottom] - left[bottom] < w * 0.58) bottom--;
  const reach = Math.max(1, Math.round(w * 0.035));
  const width = (y) => right[y] - left[y];
  const neck = Math.max(0, top - reach * 2);
  const shaft =
    neck > h * 0.08 &&
    width(neck) > 3 &&
    width(neck) < w * 0.29 &&
    Math.abs(width(neck) - width(neck >> 1)) < w * 0.07 &&
    bottom - top > w * 0.75;
  const starts = new Float32Array(h),
    spans = new Float32Array(h);
  const round =
    bottom - top > w * 0.74 &&
    top < h * 0.48 &&
    width(bottom - Math.floor(w * 0.12)) > w * 0.61 &&
    (shaft ||
      (width(top + reach) > width(bottom - Math.floor(w * 0.12)) + w * 0.07 &&
        width(h - 1) < w * 0.65));
  const shoulder = round ? Math.min(bottom, top + reach) : 0;
  const heel = round
    ? Math.max(shoulder, bottom - Math.round(w * 0.076))
    : h - 1;
  for (let y = 0; y < h; y++) {
    if (width(y) < 0) continue;
    const center = clamp(y, shoulder, heel);
    let sum = 0,
      l = 0,
      r = 0;
    for (
      let j = Math.max(0, center - reach);
      j <= Math.min(h - 1, center + reach);
      j++
    ) {
      if (width(j) < 0 || Math.abs(width(j) - width(center)) > w * 0.14)
        continue;
      const wt = reach + 1 - Math.abs(center - j);
      l += left[j] * wt;
      r += right[j] * wt;
      sum += wt;
    }
    starts[y] = sum ? l / sum : left[y];
    spans[y] = Math.max(1, sum ? (r - l) / sum : width(y));
  }
  const floor = new Int32Array(w).fill(-1);
  for (let x = 0; x < w; x++)
    for (let y = h - 1; y >= 0; y--)
      if (data[4 * (y * w + x) + 3] > 126) {
        floor[x] = y;
        break;
      }
  const stem = [];
  if (shaft) {
    for (let x = left[neck]; x <= right[neck]; x++) {
      const rgb = [[], [], []];
      for (let y = Math.floor(neck * 0.15); y < neck; y++) {
        const i =
          4 *
          (w * y +
            left[y] +
            Math.round(((x - left[neck]) * width(y)) / width(neck)));
        if (data[i + 3] > 180)
          for (let q = 0; q < 3; q++) rgb[q].push(data[i + q]);
      }
      stem.push(rgb.map((v) => v.sort((a, b) => a - b)[v.length >> 1] || 0));
    }
  }
  // Fit the shaft axis over many rows. Rounding each row independently
  // makes thin highlights jump a pixel whenever an edge crosses the grid.
  const centers = [];
  if (shaft)
    for (let y = 1; y < neck; y++) centers.push((right[y] + left[y]) / 2);
  const mean = centers.reduce((a, b) => a + b, 0) / Math.max(1, centers.length);
  const slope =
    centers.reduce((a, x, i) => a + (x - mean) * (i + 1 - neck / 2), 0) /
    Math.max(
      1,
      centers.reduce((a, _, i) => a + (i + 1 - neck / 2) ** 2, 0),
    );
  const axis = (y) => mean + (y - neck / 2) * slope;
  const bright = stem.slice().sort((a, b) => luma(b, 0) - luma(a, 0))[1];
  return { axis, starts, spans, round, floor, top, neck, stem, bright };
}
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
  const { axis, starts, spans, round, floor, top, neck, stem, bright } =
    geometry(data, w, h, left, right);
  const shaftAt = (x, y) =>
    stem.length &&
    y < top + w * 0.055 &&
    Math.abs(x - axis(y)) <= stem.length * 0.55;
  // First pass is independent of the new lighting direction, backdrop and finish.
  if (remove > 0 || (bright && reduction))
    for (let y = 0; y < h; y++) {
      const span = spans[y];
      if (span < 2) continue;
      const gain =
        remove *
        (round ? clamp((y - top) / Math.max(1, w * 0.071), 0, 1) : 1) *
        clamp((span / w - 0.14) / 0.52, 0, 1);
      for (let x = left[y]; x <= right[y]; x++) {
        const i = 4 * (y * w + x);
        if (data[i + 3] < 32) continue;
        if (shaftAt(x, y)) {
          const ix = clamp(
            Math.round(x - axis(y) + (stem.length - 1) * 0.5),
            0,
            stem.length - 1,
          );
          const opacity = clamp(
            (90 - Math.abs(luma(data, i) - luma(stem[ix], 0))) / 45,
            0,
            1,
          );
          if (luma(data, i) > 35)
            for (let q = 0; q < 3; q++) {
              const v = data[i + q];
              const corrected = bright[q] + 0.14 * (v - stem[ix][q]);
              data[i + q] += ((corrected - v) * opacity * reduction) / 100;
            }
          continue;
        }
        if (!remove) continue;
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
        if (!protect) continue;
        // Near a rounded foot the source darkens vertically as well. Recover
        // only the extra low-frequency loss, with headroom for the seam and ink.
        const foot = round ? clamp((y - h + w * 0.17) / (w * 0.09), 0, 1) : 0;
        const loss = clamp(expected - Y - 4, 0, 32);
        const recovery =
          foot *
          loss *
          clamp((Y - 30) / 48, 0, 1) *
          clamp((64 - Math.abs(expected - Y)) / 24, 0, 1);
        if (!recovery && expected >= luma(target, 0)) continue;
        for (let q = 0; q < 3; q++) {
          const v = data[i + q];
          const lift =
            (clamp(target[q] - first[q] * (1 - mix) - second[q] * mix, 0, 132) *
              protect +
              recovery * 0.78) *
            gain;
          data[i + q] = v + Math.min(lift, Math.max(0, 252 - v));
        }
      }
    }
  if (!strength) return;
  const [keyScale, specular, spreadWidth, rim] = {
    balanced: [1, 27, 0.226, 36],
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
    const taper = clamp(
      (spans[Math.min(h - 1, y + 2)] - spans[Math.max(0, y - 2)]) / 8,
      -0.3,
      0.3,
    );
    const z = y / (h - 1);
    const vertical = 10 * (0.5 - z) - 15 * z ** 9 - 13 * (0.65 - brightness);
    for (let x = left[y]; x <= right[y]; x++) {
      const i = 4 * (y * w + x);
      if (data[i + 3] < 8) continue;
      const stalk = shaftAt(x, y);
      const u = stalk
        ? clamp((2 * (x - axis(y))) / stem.length, -1, 1)
        : clamp((2 * (x - l)) / span - 1, -1, 1);
      const front = Math.sqrt(Math.max(0, 1 - u * u));
      // Approximate normals from an upright circular section and its taper.
      // A broad softbox wraps over the terminator. The lid faces upward.
      const cap =
        round && !stalk
          ? clamp(
              0.5 +
                (top + w * (0.019 + 0.054 * front) - y) /
                  Math.max(2, w * 0.021),
              0,
              1,
            )
          : 0;
      const p = u * side;
      const Y = luma(data, i);
      const ndl = -0.848 * p + 0.43 * front - 0.31 * taper;
      const wrap = clamp((ndl + 0.22) / 1.17, 0, 1);
      const strip = bell((p + 0.5) / spreadWidth);
      const grazing = bell((p - 0.92) / 0.155);
      const diffuse = round
        ? (wrap - 1) * 149 * keyScale +
          specular * strip +
          rim * grazing -
          8 * bell((p - 0.48) / 0.31)
        : (-key * keyScale * p +
            specular * bell((p + 0.46) / spreadWidth) +
            rim * grazing -
            10 * bell((p - 0.56) / 0.35) -
            key * 0.54) *
          coverage;
      const edgeDistance = floor[x] - y;
      // Bounce from the lit tabletop reaches the rounded lip. Keep the
      // narrow contact line, without baking a second shadow onto the wall.
      const fill = round
        ? clamp(-p * 1.55, 0, 1) * clamp((z - 0.81) / 0.16, 0, 1)
        : 0;
      const occlusion =
        round && y > h - w * 0.15
          ? (34 - 16 * fill) * bell(edgeDistance / Math.max(1, w * 0.018))
          : 0;
      const raw =
        diffuse * (1 - cap) +
        cap * (6 - 13 * p) +
        vertical +
        fill * 26 -
        occlusion;
      const change = raw / (1 + (Math.abs(raw) / 217) ** 4) ** 0.25;
      const protect =
        clamp(Y / 55, 0, 1) *
        clamp(Y / Math.max(1, -change * power * 1.42), 0, 1) *
        clamp((255 - Y) / (change < 0 ? 22 : 46), 0, 1) *
        power;
      const bounce = 0.035 + 0.06 * z ** 4 + 0.055 * Math.max(0, p);
      const shift = change * protect;
      const low = Math.min(data[i], data[i + 1], data[i + 2]);
      const darkMix = clamp((low + shift - 5) / 46, 0, 1);
      const lift =
        shift > 0 ? Math.min(0.79, shift / Math.max(50, 255 - Y)) : 0;
      for (let channel = 0; channel < 3; channel++) {
        const v = data[i + channel];
        const chroma = round ? clamp((v - Y) / 65, -0.44, 0.44) : 0;
        const adjusted =
          shift > 0
            ? v + lift * (255 - v)
            : v +
              shift *
                (darkMix * (1 - chroma * 0.36) +
                  ((1 - darkMix) * v) / Math.max(50, Y));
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
