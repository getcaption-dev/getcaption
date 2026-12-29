// All reads come from the composited backdrop and the current product on device.
// Summed alpha gives a constant-time estimate of coverage and the inward normal.
export function blendRim(pixels, backdrop, width, height, radius, amount) {
  if (!amount) return;
  const pitch = width + 1;
  const sum = new Uint32Array(pitch * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += pixels[(y * width + x) * 4 + 3];
      const i = (y + 1) * pitch + x + 1;
      sum[i] = sum[i - pitch] + row;
    }
  }
  function box(x, y, r) {
    const top = (y - r) * pitch,
      bottom = (y + r + 1) * pitch;
    const l = x - r,
      right = x + r + 1;
    return (
      (sum[bottom + right] -
        sum[bottom + l] -
        sum[top + right] +
        sum[top + l]) /
      ((2 * r + 1) ** 2 * 255)
    );
  }
  const source = pixels.slice();
  const gain = amount / 100;
  const small = Math.max(1, Math.round(radius * 0.09)),
    step = Math.max(1, Math.floor(radius * 0.43));
  const sample = Math.max(2, radius * 0.23);
  for (let y = radius; y < height - radius; y++)
    for (let x = radius; x < width - radius; x++) {
      const i = 4 * (y * width + x);
      if (!source[i + 3]) continue;
      const broad = box(x, y, radius);
      if (broad >= 0.998) continue;
      const near = box(x, y, small);
      const dx = box(x + step, y, step) - box(x - step, y, step);
      const dy = box(x, y + step, step) - box(x, y - step, step);
      const length = Math.hypot(dx, dy);
      // Opposing edges cancel on thin features. Don't erode or recolor them.
      if (length < 0.12) continue;
      const ix = x + Math.round((sample * dx) / length),
        iy = y + Math.round((sample * dy) / length);
      const j = (iy * width + ix) * 4;
      if (source[j + 3] < 245) continue;
      const weight =
        gain * Math.min(1, length * 2.2) * Math.min(1, broad * 2.3);
      const fringe = Math.min(1, (1 - near) * 1.9);
      // Reduce bounce on thin stems where the opposite edge is also near.
      const thickness = box(ix, iy, Math.floor(radius * 0.65));
      const wrap =
        weight *
        Math.min(0.46, 0.86 * (1 - broad) ** 1.26) *
        Math.min(1, thickness ** 2 * 2.45);
      const brightness =
        (source[i] - source[j]) * 0.21 +
        (source[i + 1] - source[j + 1]) * 0.72 +
        (source[i + 2] - source[j + 2]) * 0.07;
      // Replace pale spill with local product colour. Protect dark seams and lettering.
      const clean =
        weight * fringe * Math.min(0.92, Math.max(0, brightness / 38));
      for (let q = 0; q < 3; q++) {
        const value = source[i + q] + clean * (source[j + q] - source[i + q]);
        pixels[i + q] = value + (backdrop[i + q] - value) * wrap;
      }
      // No expansion into pixels erased by the user.
      pixels[i + 3] = source[i + 3] * (1 - weight * 0.34 * (1 - near));
    }
}

function buffer(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c.getContext("2d", { willReadFrequently: true });
}

export function drawProduct(c, obj, left, top, w, h, amount) {
  const args = [obj.image, obj.sx, obj.sy, obj.sw, obj.sh];
  if (!amount) {
    c.drawImage(...args, left, top, w, h);
    return;
  }
  // Render directly at final pixel centres, including camera roll. Re-sampling
  // a rotated, already blended layer would soften type and seams twice.
  const matrix = c.getTransform();
  const corners = [
    [left, top],
    [left + w, top],
    [left, top + h],
    [left + w, top + h],
  ].map(([x, y]) => matrix.transformPoint({ x, y }));
  const xs = corners.map((p) => p.x),
    ys = corners.map((p) => p.y);
  const radius = Math.max(
    3,
    Math.round(
      Math.min(32, Math.max(w, h) * 0.03, Math.min(w, h) * 0.085) *
        Math.hypot(matrix.a, matrix.b),
    ),
  );
  const pad = radius + 2,
    x = Math.floor(Math.min(...xs)) - pad,
    y = Math.floor(Math.min(...ys)) - pad;
  const width = Math.ceil(Math.max(...xs)) + pad - x,
    height = Math.ceil(Math.max(...ys)) + pad - y;
  const layer = buffer(width, height);
  layer.setTransform(
    matrix.a,
    matrix.b,
    matrix.c,
    matrix.d,
    matrix.e - x,
    matrix.f - y,
  );
  layer.imageSmoothingQuality = "high";
  layer.filter = c.filter;
  layer.drawImage(...args, left, top, w, h);
  const data = layer.getImageData(0, 0, width, height);
  const bg = buffer(width, height);
  // Gather diffuse colour rather than copying hard lines from the backdrop.
  const tile = buffer(
    Math.ceil(c.canvas.width / radius),
    Math.ceil(c.canvas.height / radius),
  );
  tile.imageSmoothingQuality = "high";
  tile.drawImage(c.canvas, 0, 0, tile.canvas.width, tile.canvas.height);
  bg.drawImage(tile.canvas, -x, -y, c.canvas.width, c.canvas.height);
  blendRim(
    data.data,
    bg.getImageData(0, 0, width, height).data,
    width,
    height,
    radius,
    amount,
  );
  layer.putImageData(data, 0, 0);
  c.save();
  c.resetTransform();
  c.filter = "none";
  c.drawImage(layer.canvas, x, y);
  c.restore();
  layer.canvas.width = bg.canvas.width = 1;
}
