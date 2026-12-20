'use strict';
// Virtual pixels. Sprites are painted at double resolution, with their pivot kept in world units.
const W = 1280,
  H = 720,
  CX = 574,
  CY = 342,
  TAU = Math.PI * 2;
const { sin, cos, atan2, hypot, abs, min, max, floor, pow, PI } = Math;
const clamp = (x) => max(0, min(1, x)),
  mix = (a, b, t) => a + (b - a) * t;
function ease(a, b, t) {
  t = clamp((t - a) / (b - a));
  return t * t * (3 - 2 * t);
}
let seed = 100;
function rand(a = 0, b = 1) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return mix(a, b, seed / 4294967296);
}
const pick = (list) => list[floor(rand(0, list.length))];
let c;
function surface(w, h, scale = 1) {
  const s = document.createElement('canvas');
  s.width = w * scale;
  s.height = h * scale;
  const g = s.getContext('2d');
  g.scale(scale, scale);
  return s;
}
function into(s, draw) {
  const saved = c;
  c = s.getContext('2d');
  c.save();
  draw();
  c.restore();
  c = saved;
}
function bake(w, h, draw, scale = 2) {
  const s = surface(w, h, scale);
  into(s, () => {
    c.translate(w / 2, h / 2);
    draw();
  });
  return (x = 0, y = 0) => c.drawImage(s, x - w / 2, y - h / 2, w, h);
}
function place(x, y, a, draw, sx = 1, sy = sx) {
  c.save();
  c.translate(x, y);
  if (a) c.rotate(a);
  c.scale(sx, sy);
  draw();
  c.restore();
}
function fade(f, draw) {
  if (f <= 0) return;
  c.save();
  c.globalAlpha *= clamp(f);
  draw();
  c.restore();
}
function blend(mode, draw) {
  c.save();
  c.globalCompositeOperation = mode;
  draw();
  c.restore();
}
function stops(g, colors) {
  colors.forEach((k, i) => g.addColorStop(i / (colors.length - 1), k));
  return g;
}
const grad = (x, y, x2, y2, ...colors) => stops(c.createLinearGradient(x, y, x2, y2), colors);
const vertical = (y, h, ...colors) => grad(0, y, 0, y + h, ...colors);
const radial = (x, y, r, ...colors) => stops(c.createRadialGradient(x, y, 0, x, y, r), colors);
function ink(fill, edge, weight = 1) {
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (edge) {
    c.lineJoin = 'round';
    c.strokeStyle = edge;
    c.lineWidth = weight;
    c.stroke();
  }
}
function box(x, y, w, h, k) {
  c.fillStyle = k;
  c.fillRect(x, y, w, h);
}
function round(x, y, w, h, r, k, edge, weight) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  ink(k, edge, weight);
}
function oval(x, y, w, h, k, edge, weight, a = 0) {
  c.beginPath();
  c.ellipse(x, y, w, h, a, 0, TAU);
  ink(k, edge, weight);
}
function dot(x, y, r, k, edge, weight) {
  oval(x, y, r, r, k, edge, weight);
}
function path(p) {
  c.beginPath();
  c.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
}
function poly(p, k, e, w) {
  path(p);
  c.closePath();
  ink(k, e, w);
}
function line(p, k, w = 1) {
  path(p);
  ink(null, k, w);
}
function arc(x, y, r, a, b, k, w) {
  c.beginPath();
  c.arc(x, y, r, a, b);
  ink(null, k, w);
}
function label(x, y, s, size, k, align = 'center', font = 'monospace') {
  c.font = 'bold ' + size + 'px ' + font;
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillStyle = k;
  c.fillText(s, x, y);
}
function pool(x, y, w, h, color) {
  place(x, y, 0, () => box(-1, -1, 2, 2, radial(0, 0, 1, color, color.slice(0, 7) + '00')), w, h);
}
function glow(x, y, w, h, color) {
  blend('lighter', () => pool(x, y, w, h, color));
}
function shadow(x, y, w, h, amount = 1) {
  fade(amount, () =>
    place(x, y, 0, () => box(-1, -1, 2, 2, radial(0, 0, 1, '#000309fa', '#00050bc0', '#00030a00')), w, h),
  );
}
function bolt(x, y, r = 1.6) {
  dot(x, y + 0.6, r + 0.6, '#000912');
  dot(x, y, r, vertical(y - r, r * 2, '#c7ced0', '#58646a', '#14212c'));
  if (r > 1.7) line([x - r * 0.6, y + 0.4, x + r * 0.6, y - 0.4], '#18222d', 0.8);
}
function chamfer(x, y, w, h, d) {
  return [
    x + d,
    y,
    x + w - d,
    y,
    x + w,
    y + d,
    x + w,
    y + h - d,
    x + w - d,
    y + h,
    x + d,
    y + h,
    x,
    y + h - d,
    x,
    y + d,
  ];
}
const steel = ['#647784', '#364958', '#253440'],
  pale = ['#bfc6bd', '#879794', '#53636a'],
  dark = ['#354653', '#1b2833', '#101924'],
  ochre = ['#f6bd62', '#bd6827', '#75371c'];
function plate(x, y, w, h, d = 3, colors = steel, z = 3) {
  const p = chamfer(x, y, w, h, d);
  if (z) poly(chamfer(x, y + z, w, h, d), '#101820', '#060d13', 1.7);
  poly(p, vertical(y, h, ...colors), '#06111a', 1.4);
  line([x + 0.6, y + d, x + d, y + 0.6, x + w - d, y + 0.6, x + w - 0.6, y + d], '#e0faff80', 1.15);
  line([x + 0.7, y + d, x + 0.7, y + h - d], '#d2ecf132', 1);
  line([x + d, y + h - 1, x + w - d, y + h - 1, x + w - 1, y + h - d], '#0009109e', 1.6);
}
function grill(x, y, w, h, n = 6) {
  round(x, y, w, h, 1.6, '#070e14', '#65707a', 0.85);
  for (let i = 1; i <= n; i++)
    box(
      x + 1,
      y + (h * i) / (n + 1),
      w - 2,
      (h / (n + 1)) * 0.54,
      vertical(y + (h * i) / (n + 1), (h / (n + 1)) * 0.54, '#79838a', '#25313e'),
    );
}
function pipe(p, w = 5, metal = ['#2b1716', '#995030', '#ea9956']) {
  line(p, '#08121a', w + 2);
  for (let i = 0; i < 3; i++) {
    c.save();
    c.translate(0, -w * i * 0.14);
    line(p, metal[i], w * [1, 0.65, 0.2][i]);
    c.restore();
  }
}
function stripe(x, y, w, h, col = '#dda13d') {
  c.save();
  path(chamfer(x, y, w, h, 1));
  c.clip();
  box(x, y, w, h, '#131a1d');
  for (let i = x - h; i < x + w; i += h * 1.45)
    poly([i, y, i + h * 0.78, y, i + h * 0.08, y + h, i - h * 0.7, y + h], col);
  c.restore();
}
