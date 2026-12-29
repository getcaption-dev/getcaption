// Project the actual alpha mask onto the tabletop. The near layers stay
// registered to the base. More distant parts spread under a large softbox.
export function contactShadow(c, obj, left, base, w, h, level, side = 1) {
  if (!level || w <= 0 || h <= 0) return;
  const k = Math.min(1, 720 / Math.max(w, h)),
    W = w * k,
    H = h * k;
  const reach = Math.min(0.6 * H, 1.36 * W),
    height = Math.min(0.14 * H, 0.29 * W);
  const unit = Math.min(W, H),
    pad = Math.ceil(unit * 0.22 + 6);
  const mask = document.createElement("canvas");
  mask.width = Math.ceil(W + reach + 2 * pad);
  mask.height = Math.ceil(height + 2 * pad);
  const m = mask.getContext("2d");
  const x = pad + (side < 0 ? reach : 0),
    y = pad + height;
  c.save();
  c.translate(left, base);
  c.scale(1 / k, 1 / k);
  // Blur on the small intermediate canvas so preview and export agree.
  for (const [fraction, dx, dy, blur, strength] of [
    [1, reach, height, 0.066, 0.61],
    [0.46, reach * 0.46, height * 0.46, 0.033, 0.43],
    [0.16, reach * 0.16, height * 0.16, 0.014, 0.45],
    [0.065, 0, H * 0.065, 0.005, 0.98],
  ]) {
    m.clearRect(0, 0, mask.width, mask.height);
    m.save();
    const contact = dx === 0;
    const lift = contact
      ? Math.min(3, unit * 0.007)
      : -Math.min(unit * 0.003, height * 0.1);
    m.translate(x, y + lift);
    m.filter = "blur(" + Math.max(0.65, unit * blur) + "px)";
    m.transform(1, 0, (-side * dx) / (H * fraction), dy / (H * fraction), 0, 0);
    m.drawImage(
      obj.image,
      obj.sx,
      obj.sy + obj.sh * (1 - fraction),
      obj.sw,
      obj.sh * fraction,
      0,
      -H * fraction,
      W,
      H * fraction,
    );
    m.restore();
    m.save();
    m.globalCompositeOperation = "source-in";
    const tint = m.createLinearGradient(0, y, 0, y - dy - pad * 0.5);
    tint.addColorStop(0, "#12091e");
    tint.addColorStop(1, contact ? "#12091e00" : "#180e263d");
    m.fillStyle = tint;
    m.fillRect(0, 0, mask.width, mask.height);
    m.restore();
    c.globalAlpha = (level / 100) * strength;
    c.drawImage(mask, -x, -y);
  }
  c.restore();
}
