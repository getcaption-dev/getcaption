import { displayFont } from "./typefaces.mjs";
export const palettes = {
  Apricot: ["#fff0e6", "#532213", "#a13c1c"],
  Linen: ["#fbf6ed", "#30291f", "#994323"],
  Iris: ["#f3efff", "#261d40", "#62439b"],
  Grove: ["#edf2e6", "#14291f", "#366545"],
  Onyx: ["#1f2024", "#fffaf2", "#f5be86"],
};

// Keep combining characters and emoji intact on narrow lines.
export function wrap(text, width, measure) {
  const lines = [];
  const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  for (const para of text.trim().split(/\n+/)) {
    let line = "";
    for (const word of para.trim().split(/\s+/)) {
      if (!word) continue;
      const next = line ? line + " " + word : word;
      if (measure(next) <= width) {
        line = next;
        continue;
      }
      if (line) lines.push(line);
      line = "";
      for (const { segment } of graphemes.segment(word)) {
        if (line && measure(line + segment) > width) {
          lines.push(line);
          line = "";
        }
        line += segment;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

export function balance(paragraph, width, measure, full) {
  const longest = Math.max(...paragraph.trim().split(/\s+/).map(measure));
  // Balance each headline paragraph without adding lines.
  let balanced = full;
  for (
    let w = width * 0.94;
    w >= Math.max(longest, width * 0.55);
    w -= width * 0.06
  ) {
    const trial = wrap(paragraph, w, measure);
    if (trial.length > full.length) break;
    if (Math.min(...trial.map(measure)) > Math.min(...balanced.map(measure)))
      balanced = trial;
  }
  return balanced;
}
export function renderDetail(
  canvas,
  { fields, brand, layout, palette, photo, fit, typeface },
  zoom = 1,
) {
  const [paper, ink, accent] = palettes[palette];
  const gallery = layout === "Gallery";
  const c = canvas.getContext("2d");
  const jobs = [];
  const font = (size, weight) =>
    size >= 60
      ? displayFont(typeface, size)
      : weight + " " + size + "px P, Arial, sans-serif";
  function rect(x, y, w, h, color) {
    jobs.push(() => {
      c.fillStyle = color;
      c.fillRect(x, y, w, h);
    });
  }
  function text(
    value,
    x,
    y,
    width,
    size,
    step,
    weight = 500,
    color = ink,
    center = false,
  ) {
    const face = font(size, weight);
    c.font = face;
    const measure = (s) => c.measureText(s).width;
    const lines = value.split(/\n+/).flatMap((paragraph) => {
      const full = wrap(paragraph, width, measure);
      if (size < 60 || full.length < 2) return full;
      return balance(paragraph, width, measure, full);
    });
    jobs.push(() => {
      c.font = face;
      c.fillStyle = color;
      c.textAlign = center ? "center" : "left";
      c.textBaseline = "middle";
      lines.forEach((s, i) =>
        c.fillText(
          s,
          x + (center ? width / 2 : 0),
          y + (i + 0.5) * step,
          width,
        ),
      );
    });
    return y + lines.length * step;
  }
  function photograph(x, y, w, h) {
    const { image, sx, sw, sh } = photo;
    const factor = (fit === "Fill" ? Math.max : Math.min)(w / sw, h / sh);
    const dw = sw * factor,
      dh = sh * factor;
    jobs.push(() => {
      c.save();
      c.beginPath();
      c.rect(x, y, w, h);
      c.clip();
      c.imageSmoothingQuality = "high";
      c.drawImage(
        image,
        sx,
        0,
        sw,
        sh,
        x + (w - dw) / 2,
        y + (h - dh) / 2,
        dw,
        dh,
      );
      c.restore();
    });
  }
  let y = 64;
  if (brand.trim()) {
    y = text(brand, 76, y, 928, 31, 43, 700, accent, gallery) + 30;
    rect(76, y, 928, 2, accent);
    y += 45;
  }
  if (layout === "Split") {
    const start = y;
    rect(76, y, photo ? 404 : 928, 6, accent);
    y = text(fields[3], 76, y + 36, photo ? 404 : 928, 64, 84, 700, ink) + 56;
    if (photo) {
      photograph(520, start, 484, 610);
      y = Math.max(y, start + 670);
    }
  } else if (gallery) {
    y =
      text(
        fields[3],
        74,
        y,
        932,
        fields[3].length > 50 ? 64 : 80,
        fields[3].length > 50 ? 82 : 97,
        600,
        ink,
        true,
      ) + 50;
    if (photo) {
      photograph(76, y, 928, 928);
      y += 992;
    }
  } else {
    if (photo) {
      photograph(0, y, 1080, 900);
      y += 964;
    }
    rect(76, y, 100, 9, accent);
    y += 38;
    y =
      text(
        fields[3],
        76,
        y,
        928,
        fields[3].length > 50 ? 62 : 78,
        fields[3].length > 50 ? 80 : 94,
        800,
      ) + 42;
  }
  if (fields[4].trim())
    y = text(fields[4], 76, y, 928, 39, 60, 400, ink, gallery) + 58;
  const points = fields[5]
    .split(/\n+/)
    .map((s) => s.trim().replace(/^(?:[-*•]+|\d+[.)])\s+/, ""))
    .filter(Boolean);
  for (const [i, point] of points.entries()) {
    rect(76, y, 928, 2, accent + "55");
    y += 30;
    text(String(i + 1).padStart(2, "0"), 76, y, 88, 32, 52, 700, accent);
    y = text(point, 178, y, 826, 37, 52, 600) + 30;
  }
  if (fields[6].trim()) {
    y += 44;
    const start = jobs.length;
    const end = text(fields[6], 76, y + 48, 928, 40, 56, 700, paper, true) + 48;
    const paint = jobs.splice(start);
    rect(0, y, 1080, end - y, accent);
    jobs.push(...paint);
    y = end;
  } else y += 54;
  if (y > 12800)
    throw Error(
      "Shorten the copy or combine a few lines to export this design.",
    );
  canvas.width = 1080 * zoom;
  canvas.height = y * zoom;
  c.scale(zoom, zoom);
  c.fillStyle = paper;
  c.fillRect(0, 0, 1080, y);
  jobs.forEach((draw) => draw());
  return y;
}
