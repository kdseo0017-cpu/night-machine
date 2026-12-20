let seed;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
export function terrain(ctx, f) {
  if (f.id === "dark") {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, 1920, 1080);
    return;
  }
  seed = 111;
  const img = ctx.createImageData(1920, 1080);
  const noise = Float32Array.from({ length: 65536 }, random);
  function sample(x, y) {
    let a = Math.floor(x),
      b = Math.floor(y),
      i = (a + b * 193) & 65535;
    x -= a;
    y -= b;
    return (
      ((1 - x) * noise[i] + x * noise[(i + 1) & 65535]) * (1 - y) +
      ((1 - x) * noise[(i + 193) & 65535] + x * noise[(i + 194) & 65535]) * y
    );
  }
  function height(x, y) {
    let h = 0;
    for (let s = 2; s <= 256; s *= 2)
      h += (sample((x + y * 0.45) / s, y / s) - 0.5) * s ** 0.43;
    return h;
  }
  const row = new Float32Array(1920);
  for (let y = 0, i = 0; y < 1080; y++)
    for (let x = 0; x < 1920; x++, i += 4) {
      let h = height(x, y),
        v = 1 + h * 0.045 + (h - row[x]) * 0.19 + (random() - 0.5) * 0.13;
      row[x] = h;
      let k =
        Math.max(0.35, v) *
        Math.min(1, 1.28 - ((x - 960) ** 2 + y * (y - 1080)) * 0.00000068);
      img.data[i] = k * (f.night ? 12 : 72);
      img.data[i + 1] = k * (f.night ? 17 : 63);
      img.data[i + 2] = k * (f.night ? 25 : 56);
      img.data[i + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  for (let n = 0; n < 5200; n++) {
    let x = random() * 1920,
      y = random() * 1080,
      r = 1 + random() ** 6 * 8;
    ctx.fillStyle = "#0006";
    ctx.beginPath();
    ctx.ellipse(x, y + 2, r * 1.4, r, 0, 0, 6.29);
    ctx.fill();
    ctx.fillStyle = f.night ? "#26304077" : "#887b6b90";
    ctx.beginPath();
    ctx.moveTo(x - r, y);
    ctx.lineTo(x + r * 0.3, y - r);
    ctx.lineTo(x + r, y - r * 0.2);
    ctx.fill();
  }
  ctx.save();
  ctx.translate(f.ox, f.oy);
  ctx.fillStyle = "#000c";
  ctx.shadowColor = "#000";
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 15;
  ctx.fillRect(-85, f.mini ? -15 : 20, f.mini ? 458 : 998, f.mini ? 322 : 685);
  ctx.restore();
}
export function effects(c, f, m) {
  const { gx, gy, top, end, right } = m;
  seed = 44;
  c.save();
  c.translate(f.ox, f.oy);
  function glow(x, y, r, col, alpha = 1) {
    c.save();
    c.globalCompositeOperation = "lighter";
    c.globalAlpha = alpha;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, col);
    g.addColorStop(0.45, col + "62");
    g.addColorStop(1, col + "00");
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
    c.restore();
  }
  function stroke(x, y, X, Y, w, color) {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(X, Y);
    c.lineWidth = w;
    c.strokeStyle = color;
    c.stroke();
  }
  // Soft contact shadows inside the wall line
  for (let { x, y, i, j, c: t } of f.cells)
    if (!"#TMD!".includes(t)) {
      for (let [u, v] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        if (!"#TMD".includes(f.grid[j + v]?.[i + u] || " ")) continue;
        c.save();
        c.translate(x, y);
        c.rotate(Math.atan2(v, u));
        const g = c.createLinearGradient(18, 0, -9, 0);
        g.addColorStop(0, "#080506b0");
        g.addColorStop(0.37, "#0805064a");
        g.addColorStop(1, "#08050600");
        c.fillStyle = g;
        c.fillRect(-9, -18, 27, 36);
        c.restore();
      }
    }
  for (let { x, y, r, col, power } of m.lamps) {
    c.save();
    const path = new Path2D();
    for (let a = 0; a < 6.284; a += 0.005) {
      let u = Math.cos(a),
        v = Math.sin(a),
        t = 0;
      while (
        t < r &&
        !["#", "T", "M", "D"].includes(
          f.grid[Math.round((y + v * t) / 36)]?.[Math.round((x + u * t) / 36)],
        )
      )
        t += 2;
      path.lineTo(x + t * u, y + t * v);
    }
    c.clip(path);
    glow(x, y, r, col === 0x95e6ff ? "#69caff" : "#ff851e", power * 0.46);
    if (!f.raid && power < 1) glow(x, y, 32, "#ffb247", 0.87);
    c.restore();
  }
  glow(gx, gy, 49, "#ff5b0a", 0.53);
  function beam(x, y, a, len, w, strength) {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.globalCompositeOperation = "lighter";
    for (let i = 1; i <= 14; i++) {
      const g = c.createLinearGradient(0, 0, len, 0);
      g.addColorStop(0, "#ffdb94");
      g.addColorStop(0.42, "#faba6b72");
      g.addColorStop(1, "#d58c4000");
      c.globalAlpha = strength / 14;
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(0, -3);
      c.lineTo(len, (-w * i) / 14);
      c.lineTo(len, (w * i) / 14);
      c.lineTo(0, 3);
      c.fill();
    }
    c.restore();
  }
  function flash(x, y, a, big) {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    glow(0, 0, big ? 62 : 40, "#ff9229", 0.68);
    const len = big ? 66 : 39;
    for (let i = 0; i < 8; i++) {
      let t = random() * len * 0.64,
        s = (random() - 0.5) * 25;
      stroke(0, 0, t, s, 1.2, "#ffab40");
    }
    stroke(0, 0, len, 0, 3, "#ffbb48");
    stroke(-2, 0, len * 0.7, 0, 2, "white");
    for (let u = len + 12; u < 150; u += 20 + random() * 34)
      stroke(u, 0, u + 11, 0, 1.4, "#ffba62");
    c.restore();
  }
  if (!f.raid) {
    for (let x of [126, 702]) {
      beam(x, 19, -Math.PI / 2, 144, 53, 0.84);
      glow(x, 22, 51, "#ffde94", 0.72);
      for (let t = 0; t < 145; t += 2) {
        let a = x + Math.sin(t / 17) * 7 + random() * t * 0.15,
          b = 710 + t;
        glow(
          a,
          b,
          8 + random() * 14 + 0.15 * t,
          "#988e88",
          0.105 * (1 - t / 145),
        );
      }
    }
    for (let x of [-54, 882])
      for (let u = -28; u <= 28; u += 6) {
        let y = random() * 536 + 22;
        stroke(x + u, y, x + u, y + random() * 124, 2, "#cfbdae2e");
      }
  }
  if (f.raid) {
    for (let [y, a] of [
      [top, 0.34],
      [end, -0.38],
    ]) {
      beam(right + 15, y, a, 280, 72, 0.52);
      flash(right + 16, y, a, true);
    }
    for (let { i, x, y, c: t } of f.cells)
      if (t === "s" && i === (f.mini ? 7 : 22)) flash(x + 30, y + 5, 0, false);
    if (f.id === "breach") {
      for (let i = 0; i < 48; i++) {
        let x = right + (random() - 0.5) * 92,
          y = 324 + (random() - 0.5) * 43;
        glow(x, y, random() * 26, "#c5b49a", 0.14);
      }
    }
    if (!f.mini) {
      let x = 26 * 36,
        y = 13 * 36;
      c.beginPath();
      c.moveTo(404, 459);
      c.quadraticCurveTo(572, 2, x, y);
      const arc = c.createLinearGradient(404, 0, x, 0);
      arc.addColorStop(0, "#fff3c1");
      arc.addColorStop(0.35, "#ffc78065");
      arc.addColorStop(1, "#ffcb6bde");
      c.strokeStyle = arc;
      c.lineWidth = 2;
      c.stroke();
      glow(405, 457, 23, "#ff9631", 0.5);
      glow(x, y, 92, "#ff590c", 0.47);
      for (let i = 0; i < 32; i++) {
        let a = random() * 6.28,
          r = random() ** 2 * 68;
        glow(
          x + Math.cos(a) * r,
          y + Math.sin(a) * r,
          6 + random() * 26,
          "#ff6e0e",
          0.35,
        );
        stroke(
          x + Math.cos(a) * r,
          y + Math.sin(a) * r,
          x + Math.cos(a) * (r + 9),
          y + Math.sin(a) * (r + 9),
          1.6,
          "#ffc059",
        );
      }
    }
  }
  // Subtle wear on the steel, leaving the black surround untouched
  const plate = c.getImageData(f.ox - 90, f.oy - 18, right + 180, end + 36);
  for (let y = 0, i = 0; y < plate.height; y++)
    for (let x = 0; x < plate.width; x++, i += 4) {
      if (!f.mini && y < 36 && (x < 432 || x >= 612)) continue;
      const k = (random() - 0.5) * (f.night ? 7 : 14);
      for (let t = 0; t < 3; t++) plate.data[i + t] += k;
    }
  c.putImageData(plate, f.ox - 90, f.oy - 18);
  c.restore();
}
