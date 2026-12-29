// Fractions of the safe area. Stories reserve space for the app controls.
export function poster(c, name, w, h, story, ink) {
  const wide = w > h,
    y = story ? h * 0.14 : 0,
    height = story ? h * 0.68 : h;
  const bottom = name === "Atelier" || name === "Sorbet";
  const side = wide || name === "Matcha" || name === "Pulse";
  const flip = name === "Atelier" || name === "Matcha";
  const region = side
    ? [flip ? 0.04 : 0.54, 0.09, 0.42, 0.82]
    : [0.08, bottom ? 0.065 : 0.335, 0.84, 0.6];
  const [left, top, rw, rh] = region;
  const x = side ? (flip ? 0.515 : 0.06) : 0.5;
  const cy = side ? 0.54 : bottom ? 0.855 : 0.215;
  const tag = side ? 0.235 : bottom ? 0.727 : 0.075;
  c.save();
  c.translate(0, y);
  c.strokeStyle = ink;
  c.fillStyle = ink;
  c.lineWidth = 2;
  const cx = (left + rw / 2) * w,
    mid = (top + rh / 2) * height;
  if (name === "Atelier") {
    c.strokeRect(0.034 * w, 0.034 * height, 0.932 * w, 0.932 * height);
    c.globalAlpha = 0.34;
    c.beginPath();
    c.ellipse(cx, mid, rw * w * 0.51, rh * height * 0.51, 0, 0, 2 * Math.PI);
    c.stroke();
  } else if (name === "Pulse") {
    c.globalAlpha = 0.14;
    for (let i = 0; i < 3; i++) {
      const a = (0.46 + i * 0.135) * w;
      c.beginPath();
      c.moveTo(a, y + height);
      c.lineTo(a + w * 0.075, y + height);
      c.lineTo(a + w * 0.44, -y);
      c.lineTo(a + w * 0.365, -y);
      c.fill();
    }
  } else if (name === "Matcha") {
    c.globalAlpha = 0.12;
    c.beginPath();
    c.roundRect(0.025 * w, 0.06 * height, 0.45 * w, 0.88 * height, [
      0.225 * w,
      0.225 * w,
      12,
      12,
    ]);
    c.fill();
  } else if (name === "Sorbet") {
    c.fillStyle = "#ffffff68";
    c.beginPath();
    c.ellipse(
      cx,
      mid,
      rw * w * 0.52,
      rh * height * 0.53,
      -0.16,
      0,
      2 * Math.PI,
    );
    c.fill();
  } else if (name === "Muse") {
    c.globalAlpha = 0.45;
    c.beginPath();
    c.moveTo(0.055 * w, 0.05 * height);
    c.lineTo(0.28 * w, 0.05 * height);
    c.moveTo(0.72 * w, 0.05 * height);
    c.lineTo(0.945 * w, 0.05 * height);
    c.stroke();
  }
  c.restore();
  return {
    region: [left * w, y + top * height, rw * w, rh * height],
    x: x * w,
    tag: y + tag * height,
    cy: y + cy * height,
    width: w * (side ? 0.415 : 0.88),
    height: height * (side ? 0.4 : 0.174),
    align: side ? "left" : "center",
    size: side ? (wide ? 74 : 92) : 96,
    tagHeight: side ? height * 0.13 : height * 0.08,
  };
}
