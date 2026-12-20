const css = (c, k) =>
  "rgb(" +
  [16, 8, 0]
    .map((s) => Math.min(255, Math.round(((c >> s) & 255) * k)))
    .join(",") +
  ")";
export function render(ctx, f, m) {
  ctx.save();
  ctx.translate(f.ox, f.oy);
  for (let { x, y, w, h, a, c, d, k, z } of m.parts) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    let g = k
      ? ctx.createRadialGradient(
          -w * 0.15,
          -h * 0.27,
          0,
          0,
          0,
          Math.max(w, h) * 0.55,
        )
      : ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    const factor =
      k === 0 && z <= 1
        ? f.night
          ? 0.46
          : f.raid
            ? 0.68
            : 0.84
        : f.night
          ? 0.56
          : f.raid
            ? 0.78
            : 1;
    let l = [0xff9122, 0xffc578, 0xff7420, 0xffec8a].includes(c)
      ? 1.32
      : factor;
    g.addColorStop(0, css(c, l * 1.48));
    g.addColorStop(0.15, css(c, l * 1.08));
    g.addColorStop(0.87, css(c, l * 0.82));
    g.addColorStop(1, css(c, l * 0.49));
    ctx.beginPath();
    if (k) ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2);
    else ctx.roundRect(-w / 2, -h / 2, w, h, Math.min(w, h, 2.5));
    if (z > 0 && w * h > 85) {
      ctx.shadowColor = "#000b";
      ctx.shadowBlur = Math.min(9, d + 2);
      ctx.shadowOffsetY = Math.min(6, d * 0.4 + 1);
    }
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}
