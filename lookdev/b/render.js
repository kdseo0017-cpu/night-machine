// Approach B: smooth 2D art + extreme color contrast + screen effects (grain, vignette, bloom).
// Same scene data and the same 2D light calculation as approach A; only the artwork differs.
import { resolveScene, rocks, rng, frontRadius } from '../shared/scene.js';
import { sceneLights, renderLight, polyPath, mk, dirVec } from '../shared/light2d.js';
import { drawFog } from '../shared/fog.js';

export const PALETTES = {
  cold: { search: [190, 222, 255] },
  warm: { search: [255, 214, 130] },
};

const BASE_PAL = {
  lamp: [255, 168, 88], gen: [255, 130, 50], genBoost: [255, 104, 36], red: [255, 34, 24], flash: [255, 226, 160], search: [190, 222, 255],
};

const C = {
  ground: '#5e5d5a', groundDark: '#45443f', rock: '#5c5852', rockDark: '#2e2c29',
  hull: '#55595c', hullEdge: '#26282a', seam: '#222426', hazard: '#c99a2a',
  track: '#232323', tread: '#3a3936', floor: '#8a8b88', floor2: '#7e8180', floorSeam: '#4a4c4c',
  wallTop: '#666a6c', wallHi: '#c3c6c4', wallLo: '#3c3e40', rivet: '#d0d2cf',
  door: '#8a8d8e', doorStripe: '#b98a26',
  fur: '#9a6a42', furDark: '#5e3c26', muzzle: '#ead0a8', work: '#c47a28', workDark: '#8a5216', combat: '#5f8590', combatDark: '#2e4851', helmet: '#3f5a64',
  mon: '#5e4a42', monDark: '#2a2220', monPlate: '#a89482', blood: '#2a1512',
};

export async function render(canvas, sceneName, patch = {}) {
  const sc = resolveScene(sceneName, patch.layout ?? 'block', patch);
  const pal = { ...BASE_PAL, ...(PALETTES[patch.searchColor ?? 'cold']) };
  const dpr = canvas.width / 1280;
  const W = canvas.width, H = canvas.height;
  const S = (sc.layout.name === 'block' ? 32 : 36) * dpr;
  const view = { W, H, S, ox: Math.round((W - sc.layout.w * S) / 2), oy: Math.round((H - sc.layout.h * S) / 2) + (sc.layout.name === 'block' ? 0 : 8 * dpr) };
  const P = (x, y) => [view.ox + x * S, view.oy + y * S];

  // 1) Albedo (unlit artwork)
  const alb = mk(W, H), a = alb.getContext('2d');
  drawGround(a, sc, view, P);
  drawHull(a, sc, view, P);
  drawFloors(a, sc, view, P);
  drawConduits(a, sc, view, P, false);
  drawFurniture(a, sc, view, P);
  drawWalls(a, sc, view, P);
  for (const t of sc.turrets) drawTurret(a, t, sc, view, P);
  for (const m of sc.monsters) drawMonster(a, m, sc, view, P);
  for (const o of sc.otters) drawOtter(a, o, sc, view, P);

  // 2) Light
  const day = sc.time === 'day';
  const lights = sceneLights(sc, pal);
  const chars = [...sc.otters.filter((o) => o.act !== 'sleep').map((o) => ({ x: o.x, y: o.y, r: 0.17 })), ...sc.monsters.filter((m) => m.state !== 'dead').map((m) => ({ x: m.x, y: m.y, r: 0.32 }))];
  const deck = { x0: 0, y0: 0, x1: sc.layout.w, y1: sc.layout.h };
  const { canvas: lightBuf, polys } = renderLight(view, sc, lights, {
    ambient: day ? [132, 140, 152] : sc.time === 'dark' ? [0, 0, 0] : sc.dusk ? [28, 31, 40] : [5, 6, 9],
    ambientIn: day ? [0, 0, 0] : sc.time === 'dark' ? [28, 31, 40] : [26, 28, 36],
    deck: !day ? { x0: -1.2, y0: -0.9, x1: sc.layout.w + 1.2, y1: sc.layout.h + 0.55 } : deck, chars, softness: 1.6 * dpr, eatNoise: eatNoise(dpr),
  });

  // 3) Compose
  const out = canvas.getContext('2d');
  out.setTransform(1, 0, 0, 1, 0, 0);
  out.globalCompositeOperation = 'source-over';
  out.filter = 'none';
  const lit = mk(W, H), lc = lit.getContext('2d');
  lc.drawImage(alb, 0, 0);
  lc.globalCompositeOperation = 'multiply';
  lc.drawImage(lightBuf, 0, 0);
  out.drawImage(lit, 0, 0);
  // Over-bright: strong light pushes past the artwork's own color.
  out.globalCompositeOperation = 'lighter';
  out.globalAlpha = day ? 0.08 : 0.35;
  out.drawImage(lit, 0, 0);
  out.globalAlpha = 1;
  out.globalCompositeOperation = 'source-over';

  // Haze: light hanging in the air (searchlight shafts, light spilling out of a breach).
  const emi = mk(W, H), e = emi.getContext('2d');
  drawHaze(out, sc, lights, polys, view, P);

  // 4) Emissive parts and effects
  drawConduits(e, sc, view, P, true);
  drawEmissive(e, sc, view, P, pal);
  drawRims(out, sc, view, P);
  if (sc.breach) drawBreachDraft(out, sc, view, P);
  out.globalCompositeOperation = 'lighter';
  out.drawImage(emi, 0, 0);
  out.globalCompositeOperation = 'source-over';

  // 5) Darkness of the dark era / the dark front
  if (sc.time === 'dark' || sc.darkFront) drawDark(out, sc, view, P);

  // 6) Bloom from emissive + bright light
  const small = mk(W / 4, H / 4), s = small.getContext('2d');
  s.filter = `blur(${3}px)`;
  s.drawImage(emi, 0, 0, W / 4, H / 4);
  s.globalCompositeOperation = 'lighter';
  s.globalAlpha = 0.25;
  s.drawImage(lightBuf, 0, 0, W / 4, H / 4);
  out.globalCompositeOperation = 'lighter';
  out.globalAlpha = 0.65;
  out.imageSmoothingEnabled = true;
  out.drawImage(small, 0, 0, W, H);
  out.globalAlpha = 1;
  if (sc.time === 'dark' || sc.darkFront) {
    out.globalCompositeOperation = 'source-over';
    drawDark(out, sc, view, P, true);
  }
  if (sc.beamEaten) {
    // The short, bitten searchlight beams survive the dark for a few tiles.
    lights.forEach((Lt, i) => {
      if (Lt.kind !== 'search') return;
      out.save(); polyPath(out, polys[i], view); out.clip();
      out.globalCompositeOperation = 'source-over'; out.drawImage(lit, 0, 0);
      out.globalCompositeOperation = 'lighter'; out.globalAlpha = 0.5; out.drawImage(lit, 0, 0); out.globalAlpha = 1;
      out.restore();
    });
    out.globalCompositeOperation = 'source-over';
    drawHaze(out, sc, lights, polys, view, P);
  }

  // Vision-off test: black over everything no otter or turret can see.
  if (sc.fog) { out.globalCompositeOperation = 'source-over'; drawFog(out, sc, view, { feather: 0.12 * view.S }); }

  // 7) Grade, vignette, grain
  out.globalCompositeOperation = 'soft-light';
  out.fillStyle = day ? 'rgba(90,110,120,0.35)' : 'rgba(30,60,80,0.35)';
  out.fillRect(0, 0, W, H);
  out.globalCompositeOperation = 'multiply';
  const vg = out.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, H * 0.95);
  vg.addColorStop(0, 'rgba(255,255,255,1)');
  vg.addColorStop(1, day ? 'rgba(70,70,75,1)' : 'rgba(10,10,14,1)');
  out.fillStyle = vg;
  out.fillRect(0, 0, W, H);
  out.globalCompositeOperation = 'overlay';
  out.drawImage(grain(W, H, 0.09), 0, 0);
  out.globalCompositeOperation = 'source-over';
}

// ---------- ground and hull ----------
let _noise = null;
function noiseTex(dpr) {
  if (_noise) return _noise;
  const n = 256 * dpr, c = mk(n, n), g = c.getContext('2d');
  const r = rng(99);
  g.fillStyle = C.ground; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 900; i++) {
    const x = r() * n, y = r() * n, rad = (2 + r() * 14) * dpr;
    g.fillStyle = r() < 0.5 ? `rgba(30,28,25,${0.08 + r() * 0.12})` : `rgba(110,104,95,${0.05 + r() * 0.08})`;
    g.beginPath(); g.ellipse(x, y, rad, rad * (0.5 + r()), r() * 3, 0, 7); g.fill();
  }
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = r() < 0.5 ? 'rgba(20,18,16,0.35)' : 'rgba(140,132,120,0.25)';
    g.fillRect(r() * n, r() * n, dpr, dpr);
  }
  _noise = c;
  return c;
}

function drawGround(a, sc, v, P) {
  const dpr = v.W / 1280;
  a.fillStyle = a.createPattern(noiseTex(dpr), 'repeat');
  a.fillRect(0, 0, v.W, v.H);
  const r = rng(5);
  if (sc.moving) {
    // Motion streaks: the ground slides south under the machine.
    for (let i = 0; i < 260; i++) {
      const x = r() * v.W, y = r() * v.H, len = (20 + r() * 80) * dpr;
      a.strokeStyle = r() < 0.5 ? 'rgba(25,23,20,0.28)' : 'rgba(120,112,100,0.16)';
      a.lineWidth = (0.6 + r() * 1.6) * dpr;
      a.beginPath(); a.moveTo(x, y); a.lineTo(x, y + len); a.stroke();
    }
  }
  // Track ruts behind the machine.
  const L = sc.layout;
  for (const tx of [-0.78, L.w + 0.78]) {
    const [x] = P(tx, 0), [, y0] = P(0, L.h);
    const g = a.createLinearGradient(0, y0, 0, v.H);
    g.addColorStop(0, 'rgba(20,18,16,0.55)'); g.addColorStop(1, 'rgba(20,18,16,0.15)');
    a.fillStyle = g;
    a.fillRect(x - 0.42 * v.S, y0, 0.84 * v.S, v.H - y0);
    for (let y = y0; y < v.H; y += 0.25 * v.S) { a.fillStyle = 'rgba(10,10,10,0.25)'; a.fillRect(x - 0.4 * v.S, y, 0.8 * v.S, 0.07 * v.S); }
  }
  for (const k of rocks(sc.layout.name === 'block' ? 7 : 11, 30)) {
    const y = sc.moving ? k.y + 0 : k.y;
    const [x0, y0] = P(k.x * (sc.layout.w / 9), y * (sc.layout.h / 9));
    if (x0 < -60 || x0 > v.W + 60 || y0 < -60 || y0 > v.H + 60) continue;
    drawRock(a, x0, y0, k.size * v.S, k.seed, sc.moving, dpr);
  }
}

function drawRock(a, x, y, s, seed, moving, dpr) {
  const r = rng(seed), n = 7, pts = [];
  for (let i = 0; i < n; i++) { const ang = (i / n) * Math.PI * 2, rr = s * (0.35 + r() * 0.25); pts.push([x + Math.cos(ang) * rr, y + Math.sin(ang) * rr * 0.8]); }
  if (moving) {
    const g = a.createLinearGradient(0, y - s * 1.8, 0, y);
    g.addColorStop(0, 'rgba(60,56,50,0)'); g.addColorStop(1, 'rgba(60,56,50,0.5)');
    a.fillStyle = g; a.fillRect(x - s * 0.3, y - s * 1.8, s * 0.6, s * 1.8);
  }
  a.fillStyle = 'rgba(15,14,12,0.55)';
  a.beginPath(); pts.forEach(([px, py], i) => (i ? a.lineTo(px + s * 0.12, py + s * 0.14) : a.moveTo(px + s * 0.12, py + s * 0.14))); a.fill();
  const g = a.createLinearGradient(x - s / 2, y - s / 2, x + s / 2, y + s / 2);
  g.addColorStop(0, '#77726a'); g.addColorStop(1, C.rockDark);
  a.fillStyle = g;
  a.beginPath(); pts.forEach(([px, py], i) => (i ? a.lineTo(px, py) : a.moveTo(px, py))); a.closePath(); a.fill();
  a.strokeStyle = 'rgba(0,0,0,0.35)'; a.lineWidth = dpr; a.stroke();
}

function hullRect(sc) { return { x0: -0.38, y0: -0.38, x1: sc.layout.w + 0.38, y1: sc.layout.h + 0.38 }; }

function drawHull(a, sc, v, P) {
  const L = sc.layout, S = v.S, dpr = v.W / 1280;
  // Tracks
  for (const side of [-1, 1]) {
    const x0 = side < 0 ? -1.22 : L.w + 0.38, x1 = side < 0 ? -0.38 : L.w + 1.22;
    const [sx0, sy0] = P(x0, -0.6), [sx1, sy1] = P(x1, L.h + 0.6);
    a.fillStyle = C.track; roundRect(a, sx0, sy0, sx1 - sx0, sy1 - sy0, 0.3 * S); a.fill();
    const phase = sc.moving ? 0.12 : 0;
    for (let y = sy0 + 0.1 * S + phase * S; y < sy1 - 0.1 * S; y += 0.26 * S) {
      a.fillStyle = C.tread; a.fillRect(sx0 + 0.06 * S, y, sx1 - sx0 - 0.12 * S, 0.12 * S);
      a.fillStyle = 'rgba(160,150,135,0.25)'; a.fillRect(sx0 + 0.06 * S, y, sx1 - sx0 - 0.12 * S, 0.025 * S);
    }
    a.strokeStyle = '#111'; a.lineWidth = 1.5 * dpr; roundRect(a, sx0, sy0, sx1 - sx0, sy1 - sy0, 0.3 * S); a.stroke();
    if (sc.moving) {
      // Dust kicked up behind the tracks.
      const [dx, dy] = P((x0 + x1) / 2, L.h + 0.6);
      const g = a.createRadialGradient(dx, dy + 0.6 * S, 0, dx, dy + 0.6 * S, 1.6 * S);
      g.addColorStop(0, 'rgba(120,112,98,0.45)'); g.addColorStop(1, 'rgba(120,112,98,0)');
      a.fillStyle = g; a.fillRect(dx - 2 * S, dy - S, 4 * S, 4 * S);
    }
  }
  // Plow at the front
  const [px0, py0] = P(-0.2, -0.95), [px1, py1] = P(L.w + 0.2, -0.38);
  a.fillStyle = '#2b2d2f';
  a.beginPath(); a.moveTo(px0 + 0.5 * S, py0); a.lineTo(px1 - 0.5 * S, py0); a.lineTo(px1, py1); a.lineTo(px0, py1); a.closePath(); a.fill();
  a.save(); a.clip();
  for (let x = px0 - S; x < px1 + S; x += 0.4 * S) { a.fillStyle = C.hazard; a.beginPath(); a.moveTo(x, py1); a.lineTo(x + 0.2 * S, py1); a.lineTo(x + 0.45 * S, py0); a.lineTo(x + 0.25 * S, py0); a.fill(); }
  a.restore();
  // Deck plate
  const h = hullRect(sc);
  const [hx0, hy0] = P(h.x0, h.y0), [hx1, hy1] = P(h.x1, h.y1);
  a.fillStyle = C.hull; a.fillRect(hx0, hy0, hx1 - hx0, hy1 - hy0);
  a.strokeStyle = C.hullEdge; a.lineWidth = 2 * dpr; a.strokeRect(hx0, hy0, hx1 - hx0, hy1 - hy0);
  a.fillStyle = C.rivet;
  for (let x = hx0 + 0.18 * S; x < hx1; x += 0.5 * S) { a.fillRect(x, hy0 + 0.12 * S, 1.6 * dpr, 1.6 * dpr); a.fillRect(x, hy1 - 0.16 * S, 1.6 * dpr, 1.6 * dpr); }
}

function drawFloors(a, sc, v, P) {
  const S = v.S, dpr = v.W / 1280, r = rng(3);
  for (const t of sc.layout.tiles) {
    if (t.kind === 'outside') continue;
    const [x, y] = P(t.x, t.y);
    a.fillStyle = (t.x + t.y) % 2 ? C.floor : C.floor2;
    a.fillRect(x, y, S, S);
    // diamond tread
    a.fillStyle = 'rgba(255,255,255,0.05)';
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) a.fillRect(x + (i + 0.3 + (j % 2) * 0.5) * S / 4, y + (j + 0.4) * S / 4, 2.2 * dpr, 1 * dpr);
    a.strokeStyle = C.floorSeam; a.lineWidth = dpr; a.strokeRect(x + 0.5, y + 0.5, S - 1, S - 1);
    // grime
    a.fillStyle = `rgba(40,30,20,${0.08 + r() * 0.18})`;
    a.beginPath(); a.ellipse(x + r() * S, y + r() * S, S * (0.15 + r() * 0.3), S * (0.1 + r() * 0.2), r() * 3, 0, 7); a.fill();
  }
}

// Floor conduits from the generator to the turrets (power to defense) and to the room lamps (home power).
function conduitPaths(sc) {
  const gen = sc.layout.furniture.find((f) => f.kind === 'generator');
  if (!gen || sc.layout.name !== 'block') return { def: [], home: [] };
  const g = [gen.x + 0.5, gen.y + 0.5];
  return {
    def: [
      [g, [4.5, 3.5], [4.5, 0.9], [0.9, 0.9]], [g, [4.5, 0.9], [8.1, 0.9]].map((p) => p),
      [g, [3.3, 4.5], [3.3, 7.9], [0.9, 8.1]], [g, [7.5, 4.5], [7.5, 8.1], [8.1, 8.1]],
    ],
    home: [[g, [4.5, 2.4]], [g, [6.6, 4.5], [6.6, 5.6]], [g, [2.6, 4.5], [2.6, 6.4]]],
  };
}

function drawConduits(a, sc, v, P, emissive) {
  const { def, home } = conduitPaths(sc);
  const S = v.S;
  const stroke = (path, w, style) => { a.strokeStyle = style; a.lineWidth = w; a.beginPath(); path.forEach(([x, y], i) => { const [sx, sy] = P(x, y); i ? a.lineTo(sx, sy) : a.moveTo(sx, sy); }); a.stroke(); };
  a.lineCap = 'round'; a.lineJoin = 'round';
  if (!emissive) {
    for (const p of [...def, ...home]) { stroke(p, 0.16 * S, '#1c1d1e'); stroke(p, 0.07 * S, '#3d3f40'); }
    return;
  }
  if (sc.genBoost) for (const p of def) { stroke(p, 0.12 * S, 'rgba(255,90,30,0.35)'); stroke(p, 0.04 * S, 'rgba(255,170,90,0.9)'); }
  else if (sc.roomLights && sc.time !== 'day') for (const p of home) stroke(p, 0.035 * S, 'rgba(255,150,70,0.35)');
}

// ---------- walls, doors, furniture ----------
function drawWalls(a, sc, v, P) {
  const L = sc.layout, S = v.S, dpr = v.W / 1280;
  const isW = (x, y) => { const t = L.tileAt(x, y); return !!t && (t.kind === 'wall' || t.kind === 'door'); };
  for (const t of L.tiles) {
    const [x, y] = P(t.x, t.y);
    if (t.kind === 'wreck') { drawWreck(a, t, x, y, S, dpr, sc); continue; }
    if (t.kind === 'door') { drawDoor(a, t, x, y, S, dpr, L); continue; }
    if (t.kind !== 'wall') continue;
    // drop shadow inward/outward
    a.fillStyle = 'rgba(0,0,0,0.35)'; a.fillRect(x + 0.08 * S, y + 0.12 * S, S, S);
  }
  for (const t of L.tiles) {
    if (t.kind !== 'wall') continue;
    const [x, y] = P(t.x, t.y);
    const g = a.createLinearGradient(x, y, x + S, y + S);
    g.addColorStop(0, '#9da1a2'); g.addColorStop(1, '#7c8082');
    a.fillStyle = g; a.fillRect(x, y, S, S);
    const n = !isW(t.x, t.y - 1), s = !isW(t.x, t.y + 1), w = !isW(t.x - 1, t.y), e = !isW(t.x + 1, t.y);
    const b = 0.13 * S;
    a.fillStyle = C.wallHi; if (n) a.fillRect(x, y, S, b * 0.6); if (w) a.fillRect(x, y, b * 0.6, S);
    a.fillStyle = C.wallLo; if (s) a.fillRect(x, y + S - b, S, b); if (e) a.fillRect(x + S - b, y, b, S);
    // plate seam + rivets
    a.strokeStyle = 'rgba(0,0,0,0.35)'; a.lineWidth = dpr;
    a.strokeRect(x + 0.18 * S, y + 0.18 * S, S * 0.64, S * 0.64);
    a.fillStyle = C.rivet;
    for (const [rx, ry] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) { a.beginPath(); a.arc(x + rx * S, y + ry * S, 1.3 * dpr, 0, 7); a.fill(); }
    // rust streak
    const r = rng(t.x * 31 + t.y * 7);
    if (r() < 0.4) { a.fillStyle = 'rgba(120,60,25,0.25)'; a.fillRect(x + r() * S * 0.8, y + S * 0.3, S * 0.08, S * 0.6); }
  }
}

function drawDoor(a, t, x, y, S, dpr, L) {
  a.fillStyle = '#26282a'; a.fillRect(x, y, S, S);
  const h = t.open ? false : true;
  const horiz = L.doors.find((d) => d.x === t.x && d.y === t.y)?.axis === 'h';
  a.save();
  if (!horiz) { a.translate(x + S / 2, y + S / 2); a.rotate(Math.PI / 2); a.translate(-(x + S / 2), -(y + S / 2)); }
  // frame posts
  a.fillStyle = '#5b5f61'; a.fillRect(x, y + 0.2 * S, 0.12 * S, 0.6 * S); a.fillRect(x + S - 0.12 * S, y + 0.2 * S, 0.12 * S, 0.6 * S);
  const leaf = (lx, lw) => {
    a.fillStyle = C.door; a.fillRect(lx, y + 0.28 * S, lw, 0.44 * S);
    a.save(); a.beginPath(); a.rect(lx, y + 0.28 * S, lw, 0.44 * S); a.clip();
    for (let k = lx - S; k < lx + lw + S; k += 0.22 * S) { a.fillStyle = C.doorStripe; a.beginPath(); a.moveTo(k, y + 0.72 * S); a.lineTo(k + 0.11 * S, y + 0.72 * S); a.lineTo(k + 0.33 * S, y + 0.28 * S); a.lineTo(k + 0.22 * S, y + 0.28 * S); a.fill(); }
    a.restore();
    a.strokeStyle = '#1a1a1a'; a.lineWidth = dpr; a.strokeRect(lx, y + 0.28 * S, lw, 0.44 * S);
  };
  if (h) { leaf(x + 0.12 * S, 0.38 * S); leaf(x + 0.5 * S, 0.38 * S); }
  else { leaf(x + 0.12 * S, 0.1 * S); leaf(x + 0.78 * S, 0.1 * S); }
  a.restore();
}

function drawWreck(a, t, x, y, S, dpr, sc) {
  a.fillStyle = '#121214'; a.fillRect(x, y, S, S);
  // stumps of the wall above and below, with jagged torn ends
  a.fillStyle = '#7c8082'; a.beginPath(); a.moveTo(x, y); a.lineTo(x + S, y); a.lineTo(x + S, y + 0.22 * S); a.lineTo(x + 0.7 * S, y + 0.3 * S); a.lineTo(x + 0.45 * S, y + 0.18 * S); a.lineTo(x + 0.2 * S, y + 0.32 * S); a.lineTo(x, y + 0.2 * S); a.fill();
  a.beginPath(); a.moveTo(x, y + S); a.lineTo(x + S, y + S); a.lineTo(x + S, y + 0.8 * S); a.lineTo(x + 0.75 * S, y + 0.7 * S); a.lineTo(x + 0.5 * S, y + 0.84 * S); a.lineTo(x + 0.2 * S, y + 0.72 * S); a.lineTo(x, y + 0.8 * S); a.fill();
  // torn plates bent outward (east)
  a.fillStyle = '#6a6e70'; a.beginPath(); a.moveTo(x + S, y + 0.25 * S); a.lineTo(x + 1.35 * S, y + 0.15 * S); a.lineTo(x + 1.3 * S, y + 0.3 * S); a.fill(); a.beginPath(); a.moveTo(x + S, y + 0.75 * S); a.lineTo(x + 1.4 * S, y + 0.88 * S); a.lineTo(x + 1.25 * S, y + 0.7 * S); a.fill();
  const r = rng(t.x * 13 + t.y);
  for (let i = 0; i < 9; i++) {
    const cx = x + r() * S, cy = y + r() * S, s = S * (0.1 + r() * 0.22);
    a.fillStyle = r() < 0.5 ? '#5d6163' : '#43474a';
    a.beginPath(); a.moveTo(cx, cy - s); a.lineTo(cx + s, cy + s * 0.3 * r()); a.lineTo(cx - s * 0.6, cy + s); a.closePath(); a.fill();
  }
  a.strokeStyle = '#8a5a3a'; a.lineWidth = 1.4 * dpr;
  for (let i = 0; i < 3; i++) { a.beginPath(); a.moveTo(x + r() * S, y + r() * S); a.quadraticCurveTo(x + r() * S, y + r() * S, x + r() * S * 1.3, y + r() * S); a.stroke(); }
  // scorch around the hole on the floor
  const g = a.createRadialGradient(x + S / 2, y + S / 2, 0, x + S / 2, y + S / 2, S * 1.1);
  g.addColorStop(0, 'rgba(10,8,6,0.5)'); g.addColorStop(1, 'rgba(10,8,6,0)');
  a.fillStyle = g; a.fillRect(x - S, y - S, 3 * S, 3 * S);
}

function drawFurniture(a, sc, v, P) {
  const S = v.S, dpr = v.W / 1280;
  const combatCount = sc.otters.filter((o) => o.outfit === 'combat').length;
  for (const f of sc.furniture ?? sc.layout.furniture) {
    const [x, y] = P(f.x, f.y);
    const w = f.w * S, h = f.h * S;
    a.save();
    a.fillStyle = 'rgba(0,0,0,0.35)'; a.fillRect(x + 0.1 * S, y + 0.12 * S, w - 0.06 * S, h - 0.06 * S);
    if (f.kind === 'bed') {
      a.fillStyle = '#3c3a37'; roundRect(a, x + 0.08 * S, y + 0.06 * S, w - 0.16 * S, h - 0.12 * S, 0.08 * S); a.fill();
      a.fillStyle = '#b9b2a2'; roundRect(a, x + 0.16 * S, y + 0.12 * S, w - 0.32 * S, 0.32 * S, 0.08 * S); a.fill();
      a.fillStyle = f.x % 2 ? '#6d3b33' : '#3f5a5a'; roundRect(a, x + 0.12 * S, y + 0.55 * S, w - 0.24 * S, h - 0.7 * S, 0.06 * S); a.fill();
      a.strokeStyle = 'rgba(0,0,0,0.3)'; a.lineWidth = dpr; for (let k = 1; k < 4; k++) { a.beginPath(); a.moveTo(x + 0.12 * S, y + (0.55 + k * 0.3) * S); a.lineTo(x + w - 0.12 * S, y + (0.55 + k * 0.3) * S); a.stroke(); }
    } else if (f.kind === 'workbench') {
      a.fillStyle = '#5b4a36'; a.fillRect(x + 0.05 * S, y + 0.1 * S, w - 0.1 * S, h - 0.3 * S);
      a.fillStyle = '#7a6448'; a.fillRect(x + 0.05 * S, y + 0.1 * S, w - 0.1 * S, 0.08 * S);
      a.fillStyle = '#8c9396'; a.fillRect(x + 0.2 * S, y + 0.3 * S, 0.3 * S, 0.08 * S); a.fillRect(x + 0.7 * S, y + 0.25 * S, 0.08 * S, 0.35 * S);
      a.fillStyle = '#4a4e50'; a.fillRect(x + w - 0.5 * S, y + 0.22 * S, 0.3 * S, 0.3 * S);
      a.fillStyle = '#b33'; a.fillRect(x + 1.15 * S, y + 0.45 * S, 0.2 * S, 0.06 * S);
    } else if (f.kind === 'generator') {
      const cx = x + S / 2, cy = y + S / 2;
      a.fillStyle = '#202224'; a.beginPath(); a.arc(cx, cy, 0.68 * S, 0, 7); a.fill();
      for (let k = 0; k < 12; k++) { const an = (k / 12) * Math.PI * 2; a.fillStyle = '#4e5355'; a.save(); a.translate(cx, cy); a.rotate(an); a.fillRect(0.4 * S, -0.05 * S, 0.26 * S, 0.1 * S); a.restore(); }
      a.fillStyle = '#5f6466'; a.beginPath(); a.arc(cx, cy, 0.42 * S, 0, 7); a.fill();
      a.fillStyle = '#2a2c2e'; a.beginPath(); a.arc(cx, cy, 0.3 * S, 0, 7); a.fill();
      a.fillStyle = '#9a5a30'; a.beginPath(); a.arc(cx, cy, 0.2 * S, 0, 7); a.fill();
    } else if (f.kind === 'lever') {
      a.fillStyle = '#3a3d3f'; a.fillRect(x + 0.22 * S, y + 0.2 * S, 0.56 * S, 0.6 * S);
      a.fillStyle = '#25272a'; a.fillRect(x + 0.44 * S, y + 0.26 * S, 0.12 * S, 0.48 * S);
      const down = !!sc.lever;
      a.fillStyle = C.hazard; a.fillRect(x + 0.36 * S, y + (down ? 0.62 : 0.24) * S, 0.28 * S, 0.12 * S);
      a.fillStyle = '#111'; a.fillRect(x + 0.36 * S, y + (down ? 0.62 : 0.24) * S + 0.05 * S, 0.28 * S, 0.02 * S);
    } else if (f.kind === 'rack') {
      a.fillStyle = '#2b2f31'; a.fillRect(x + 0.08 * S, y + 0.04 * S, w - 0.16 * S, h - 0.08 * S);
      const hanging = Math.max(0, f.h - 1 - combatCount);
      for (let k = 0; k < f.h; k++) {
        const sy = y + k * S;
        a.strokeStyle = '#4b5154'; a.lineWidth = 1.5 * dpr; a.strokeRect(x + 0.14 * S, sy + 0.1 * S, w - 0.28 * S, S - 0.2 * S);
        if (k < hanging + 0) {
          a.fillStyle = C.combat; roundRect(a, x + 0.26 * S, sy + 0.32 * S, 0.48 * S, 0.5 * S, 0.12 * S); a.fill();
          a.fillStyle = C.helmet; a.beginPath(); a.arc(x + 0.5 * S, sy + 0.28 * S, 0.15 * S, 0, 7); a.fill();
          a.fillStyle = '#6f8a94'; a.fillRect(x + 0.32 * S, sy + 0.45 * S, 0.36 * S, 0.05 * S);
        } else { a.fillStyle = '#6b6f70'; a.fillRect(x + 0.46 * S, sy + 0.16 * S, 0.08 * S, 0.12 * S); }
      }
    } else if (f.kind === 'crate') {
      a.fillStyle = '#6a5838'; a.fillRect(x + 0.12 * S, y + 0.12 * S, 0.76 * S, 0.76 * S);
      a.strokeStyle = '#3d321f'; a.lineWidth = 2 * dpr; a.strokeRect(x + 0.12 * S, y + 0.12 * S, 0.76 * S, 0.76 * S);
      a.beginPath(); a.moveTo(x + 0.12 * S, y + 0.12 * S); a.lineTo(x + 0.88 * S, y + 0.88 * S); a.moveTo(x + 0.88 * S, y + 0.12 * S); a.lineTo(x + 0.12 * S, y + 0.88 * S); a.stroke();
    } else if (f.kind === 'shelf') {
      a.fillStyle = '#44484a'; a.fillRect(x + 0.1 * S, y + 0.1 * S, 0.8 * S, 0.8 * S);
      for (let k = 0; k < 3; k++) { a.fillStyle = ['#7a6a4a', '#5a6a6a', '#8a5a3a'][k]; a.fillRect(x + 0.18 * S + k * 0.22 * S, y + 0.2 * S, 0.16 * S, 0.22 * S); a.fillRect(x + 0.2 * S + k * 0.2 * S, y + 0.55 * S, 0.14 * S, 0.22 * S); }
    } else if (f.kind === 'planter') {
      a.fillStyle = '#3a2e22'; a.fillRect(x + 0.08 * S, y + 0.08 * S, 0.84 * S, 0.84 * S);
      a.fillStyle = '#4e6a3a'; for (let k = 0; k < 5; k++) { a.beginPath(); a.arc(x + (0.25 + (k % 3) * 0.25) * S, y + (0.3 + Math.floor(k / 3) * 0.35) * S, 0.12 * S, 0, 7); a.fill(); }
    }
    a.restore();
  }
}

function drawTurret(a, t, sc, v, P) {
  const S = v.S * 1.35, dpr = v.W / 1280;
  const [x, y] = P(t.cx, t.cy);
  a.fillStyle = 'rgba(0,0,0,0.45)'; a.beginPath(); a.arc(x + 0.08 * S, y + 0.12 * S, 0.44 * S, 0, 7); a.fill();
  a.fillStyle = '#3f4345'; poly(a, x, y, 0.44 * S, 8, Math.PI / 8); a.fill();
  a.strokeStyle = '#202224'; a.lineWidth = 1.5 * dpr; a.stroke();
  a.save(); a.translate(x, y); a.rotate(t.aim);
  a.fillStyle = '#25282a'; a.fillRect(0.1 * S, -0.16 * S, 0.62 * S, 0.1 * S); a.fillRect(0.1 * S, 0.06 * S, 0.62 * S, 0.1 * S);
  a.fillStyle = '#5a5f61'; roundRect(a, -0.24 * S, -0.22 * S, 0.5 * S, 0.44 * S, 0.1 * S); a.fill();
  a.fillStyle = '#787d7f'; a.fillRect(-0.2 * S, -0.2 * S, 0.42 * S, 0.06 * S);
  a.fillStyle = sc.turretsOn ? '#cfe8ff' : '#2d3133'; a.beginPath(); a.arc(0.22 * S, 0, 0.07 * S, 0, 7); a.fill();
  a.fillStyle = C.hazard; a.fillRect(-0.24 * S, 0.12 * S, 0.12 * S, 0.06 * S);
  a.restore();
}

// ---------- characters ----------
// Comparison variant (sc.serious): a lean, grim otter read by silhouette - long body, long tail, small head, muted fur.
function drawOtterSerious(a, o, sc, v, P) {
  const S = v.S * 1.8, dpr = v.W / 1280;
  const [x, y] = P(o.x, o.y);
  const [fx, fy] = dirVec(o.facing);
  const combat = o.outfit === 'combat';
  const fur = '#3b2f26', furD = '#231b15', muz = '#77695a';
  const ink = 'rgba(8,8,10,0.9)';
  a.save(); a.lineJoin = 'round'; a.lineCap = 'round';
  a.fillStyle = 'rgba(0,0,0,0.45)'; a.beginPath(); a.ellipse(x + 0.05 * S, y + 0.2 * S, 0.17 * S, 0.08 * S, 0, 0, 7); a.fill();
  // long tapering tail
  const tx = x - fx * 0.12 * S, ty = y + 0.12 * S - fy * 0.12 * S;
  const ex = x - fx * 0.5 * S + 0.1 * S * (fx === 0 ? 1 : 0), ey = y + 0.34 * S - fy * 0.45 * S;
  a.strokeStyle = ink; a.lineWidth = 0.13 * S; a.beginPath(); a.moveTo(tx, ty); a.quadraticCurveTo((tx + ex) / 2 + 0.06 * S, (ty + ey) / 2, ex, ey); a.stroke();
  a.strokeStyle = furD; a.lineWidth = 0.1 * S; a.stroke();
  a.lineWidth = 0.035 * S; a.beginPath(); a.moveTo((tx + ex) / 2 + 0.03 * S, (ty + ey) / 2); a.lineTo(ex, ey); a.stroke();
  // long body
  a.fillStyle = combat ? '#2b3437' : '#4a443a'; a.strokeStyle = ink; a.lineWidth = 0.025 * S;
  a.beginPath(); a.ellipse(x, y + 0.03 * S, 0.14 * S, 0.23 * S, 0, 0, 7); a.fill(); a.stroke();
  if (combat) {
    a.fillStyle = '#1b2224'; a.fillRect(x - 0.13 * S, y - 0.08 * S, 0.26 * S, 0.14 * S);
    a.strokeStyle = '#0d0f10'; a.lineWidth = 0.05 * S; a.lineCap = 'butt';
    a.beginPath(); a.moveTo(x - fx * 0.05 * S + fy * 0.06 * S, y + 0.02 * S); a.lineTo(x + fx * 0.5 * S + fy * 0.06 * S, y + 0.02 * S + fy * 0.5 * S); a.stroke();
    a.strokeStyle = '#3c4245'; a.lineWidth = 0.018 * S; a.stroke();
  } else {
    a.strokeStyle = '#2a251f'; a.lineWidth = 0.03 * S; a.beginPath(); a.moveTo(x - 0.09 * S, y - 0.14 * S); a.lineTo(x + 0.08 * S, y + 0.16 * S); a.stroke();
  }
  // small head, narrow muzzle, no cheeks
  const hx = x + fx * 0.05 * S, hy = y - 0.24 * S + fy * 0.05 * S;
  a.fillStyle = fur; a.strokeStyle = ink; a.lineWidth = 0.022 * S;
  a.beginPath(); a.ellipse(hx, hy, 0.105 * S, 0.11 * S, 0, 0, 7); a.fill(); a.stroke();
  if (combat) { a.fillStyle = '#20292b'; a.beginPath(); a.arc(hx, hy - 0.015 * S, 0.108 * S, Math.PI, Math.PI * 2); a.fill(); }
  a.fillStyle = furD; a.beginPath(); a.arc(hx - 0.095 * S, hy - 0.045 * S, 0.02 * S, 0, 7); a.arc(hx + 0.095 * S, hy - 0.045 * S, 0.02 * S, 0, 7); a.fill();
  if (o.facing !== 'n') {
    a.fillStyle = muz; a.beginPath(); a.ellipse(hx + fx * 0.02 * S, hy + 0.045 * S, 0.042 * S, 0.03 * S, 0, 0, 7); a.fill();
    a.fillStyle = '#0a0a0a'; a.fillRect(hx - 0.05 * S, hy - 0.012 * S, 0.03 * S, 0.008 * S); a.fillRect(hx + 0.02 * S, hy - 0.012 * S, 0.03 * S, 0.008 * S);
    a.fillStyle = 'rgba(255,220,170,0.8)'; a.fillRect(hx - 0.042 * S, hy - 0.012 * S, 0.008 * S, 0.006 * S); a.fillRect(hx + 0.028 * S, hy - 0.012 * S, 0.008 * S, 0.006 * S);
  }
  a.restore();
  void dpr;
}

function drawOtter(a, o, sc, v, P) {
  if (sc.serious && o.act !== 'sleep') return drawOtterSerious(a, o, sc, v, P);
  const S = v.S * 1.8, dpr = v.W / 1280;
  let [x, y] = P(o.x, o.y);
  const [fx, fy] = dirVec(o.facing);
  const combat = o.outfit === 'combat';
  if (o.act === 'sleep') {
    a.fillStyle = C.fur; a.beginPath(); a.arc(x, y - 0.18 * S, 0.17 * S, 0, 7); a.fill();
    a.fillStyle = C.muzzle; a.beginPath(); a.ellipse(x, y - 0.1 * S, 0.08 * S, 0.06 * S, 0, 0, 7); a.fill();
    a.fillStyle = C.furDark; a.beginPath(); a.arc(x - 0.13 * S, y - 0.3 * S, 0.05 * S, 0, 7); a.arc(x + 0.13 * S, y - 0.3 * S, 0.05 * S, 0, 7); a.fill();
    return;
  }
  // shadow
  a.fillStyle = 'rgba(0,0,0,0.4)'; a.beginPath(); a.ellipse(x + 0.04 * S, y + 0.16 * S, 0.22 * S, 0.1 * S, 0, 0, 7); a.fill();
  // tail
  a.strokeStyle = C.furDark; a.lineWidth = 0.1 * S; a.lineCap = 'round';
  a.beginPath(); a.moveTo(x - fx * 0.1 * S, y + 0.05 * S); a.quadraticCurveTo(x - fx * 0.35 * S - fy * 0.1 * S, y + 0.12 * S - fy * 0.2 * S, x - fx * 0.4 * S + 0.05 * S, y + 0.2 * S - fy * 0.3 * S); a.stroke();
  if (o.act === 'run' || o.act === 'flee') {
    a.strokeStyle = 'rgba(220,220,220,0.35)'; a.lineWidth = dpr;
    for (let k = -1; k <= 1; k++) { a.beginPath(); a.moveTo(x - fx * 0.3 * S + fy * k * 0.1 * S, y - fy * 0.3 * S + fx * k * 0.1 * S); a.lineTo(x - fx * 0.55 * S + fy * k * 0.1 * S, y - fy * 0.55 * S + fx * k * 0.1 * S); a.stroke(); }
  }
  // body
  a.fillStyle = combat ? C.combat : C.work;
  a.beginPath(); a.ellipse(x, y + 0.05 * S, 0.15 * S, 0.17 * S, 0, 0, 7); a.fill();
  a.fillStyle = 'rgba(0,0,0,0.25)'; a.beginPath(); a.ellipse(x, y + 0.13 * S, 0.14 * S, 0.07 * S, 0, 0, 7); a.fill();
  a.fillStyle = combat ? C.combatDark : C.workDark;
  if (combat) { a.fillRect(x - 0.17 * S, y - 0.03 * S, 0.34 * S, 0.06 * S); a.beginPath(); a.arc(x - 0.15 * S, y - 0.02 * S, 0.06 * S, 0, 7); a.arc(x + 0.15 * S, y - 0.02 * S, 0.06 * S, 0, 7); a.fill(); a.fillStyle = '#c8d8dc'; a.fillRect(x - 0.19 * S, y - 0.05 * S, 0.07 * S, 0.025 * S); a.fillRect(x + 0.12 * S, y - 0.05 * S, 0.07 * S, 0.025 * S); }
  else { a.fillRect(x - 0.09 * S, y - 0.06 * S, 0.035 * S, 0.18 * S); a.fillRect(x + 0.055 * S, y - 0.06 * S, 0.035 * S, 0.18 * S); }
  // arms / held item
  a.fillStyle = C.fur;
  const hx = x + fx * 0.17 * S, hy = y + 0.02 * S + fy * 0.12 * S;
  if (o.act === 'carry') { a.fillStyle = '#6a5838'; a.fillRect(hx - 0.1 * S, hy - 0.1 * S, 0.2 * S, 0.17 * S); a.strokeStyle = '#3d321f'; a.lineWidth = dpr; a.strokeRect(hx - 0.1 * S, hy - 0.1 * S, 0.2 * S, 0.17 * S); }
  if (combat) {
    a.strokeStyle = '#151718'; a.lineWidth = 0.06 * S; a.lineCap = 'butt';
    a.beginPath(); a.moveTo(x - fx * 0.05 * S + fy * 0.08 * S, y + 0.04 * S); a.lineTo(x + fx * 0.42 * S + fy * 0.08 * S, y + 0.04 * S + fy * 0.42 * S); a.stroke();
    a.strokeStyle = '#4a4f52'; a.lineWidth = 0.025 * S; a.stroke();
  }
  // head
  const hdx = x + fx * 0.05 * S, hdy = y - 0.15 * S + fy * 0.04 * S;
  a.fillStyle = C.fur; a.beginPath(); a.arc(hdx, hdy, 0.155 * S, 0, 7); a.fill();
  a.fillStyle = C.furDark; a.beginPath(); a.arc(hdx - 0.15 * S, hdy - 0.03 * S, 0.03 * S, 0, 7); a.arc(hdx + 0.15 * S, hdy - 0.03 * S, 0.03 * S, 0, 7); a.fill();
  if (combat) {
    a.fillStyle = C.helmet; a.beginPath(); a.arc(hdx, hdy - 0.02 * S, 0.16 * S, Math.PI * 1.0, Math.PI * 2.0); a.fill();
    a.fillRect(hdx - 0.16 * S, hdy - 0.03 * S, 0.32 * S, 0.04 * S);
    a.fillStyle = '#e6eef0'; a.fillRect(hdx - 0.02 * S, hdy - 0.17 * S, 0.04 * S, 0.12 * S);
    a.fillStyle = C.furDark; a.beginPath(); a.arc(hdx - 0.17 * S, hdy - 0.05 * S, 0.032 * S, 0, 7); a.arc(hdx + 0.17 * S, hdy - 0.05 * S, 0.032 * S, 0, 7); a.fill();
  }
  // face toward the camera-ish (slightly toward facing)
  const mx = hdx + fx * 0.06 * S, my = hdy + 0.05 * S + fy * 0.03 * S;
  a.fillStyle = C.muzzle; a.beginPath(); a.ellipse(mx - 0.05 * S, my + 0.01 * S, 0.07 * S, 0.055 * S, 0, 0, 7); a.ellipse(mx + 0.05 * S, my + 0.01 * S, 0.07 * S, 0.055 * S, 0, 0, 7); a.fill();
  a.strokeStyle = 'rgba(240,230,210,0.7)'; a.lineWidth = 0.008 * S; for (const sd of [-1, 1]) for (const k of [-0.015, 0.015]) { a.beginPath(); a.moveTo(mx + sd * 0.07 * S, my + k * S); a.lineTo(mx + sd * 0.16 * S, my + k * 2 * S); a.stroke(); }
  a.fillStyle = '#111';
  if (o.facing !== 'n') { a.beginPath(); a.arc(mx - 0.06 * S, my - 0.05 * S, 0.022 * S, 0, 7); a.arc(mx + 0.06 * S, my - 0.05 * S, 0.022 * S, 0, 7); a.fill(); a.beginPath(); a.arc(mx, my - 0.01 * S, 0.02 * S, 0, 7); a.fill(); }
}

function drawMonster(a, m, sc, v, P, maskOnly = false) {
  const S = v.S * 1.9, dpr = v.W / 1280;
  const [x, y] = P(m.x, m.y);
  a.save(); a.translate(x, y); a.rotate(m.angle);
  const r = rng(Math.floor(m.x * 100 + m.y * 7));
  const dead = m.state === 'dead';
  if (dead && !maskOnly) { a.fillStyle = 'rgba(30,14,12,0.8)'; a.beginPath(); a.ellipse(0.05 * S, 0.05 * S, 0.5 * S, 0.32 * S, 0.3, 0, 7); a.fill(); }
  // shadow
  if (!maskOnly) { a.fillStyle = 'rgba(0,0,0,0.5)'; a.beginPath(); a.ellipse(0.06 * S, 0.1 * S, 0.62 * S, 0.3 * S, 0, 0, 7); a.fill(); }
  // legs: tapering, jointed, sharp-tipped; the front pair is a long raptorial hook. Slightly uneven on purpose.
  const reach = m.state === 'cling' ? 1.15 : m.state === 'enter' ? 0.8 : 1;
  const limb = (x0, y0, x1, y1, w0, w1) => { const an = Math.atan2(y1 - y0, x1 - x0), nx = -Math.sin(an), ny = Math.cos(an); a.beginPath(); a.moveTo(x0 + nx * w0, y0 + ny * w0); a.lineTo(x1 + nx * w1, y1 + ny * w1); a.lineTo(x1 - nx * w1, y1 - ny * w1); a.lineTo(x0 - nx * w0, y0 - ny * w0); a.closePath(); a.fill(); };
  a.fillStyle = C.monDark;
  for (let i = 0; i < 3; i++) {
    for (const side of [-1, 1]) {
      const j = (r() - 0.5) * 0.16;
      const bx = (0.26 - i * 0.24) * S, by = side * 0.09 * S;
      const fwd = (m.state === 'cling' ? 0.35 : 0.1) - i * 0.27 + j;
      const kx = bx + fwd * 0.55 * S * reach, ky = side * (0.46 + j) * S * reach;
      const fx2 = bx + fwd * 1.35 * S * reach + (dead ? -0.2 * S : 0), fy2 = side * (dead ? 0.22 : 0.7 + j) * S * reach;
      limb(bx, by, kx, ky, 0.05 * S, 0.035 * S);
      limb(kx, ky, fx2, fy2, 0.032 * S, 0.004 * S);
      a.beginPath(); a.arc(kx, ky, 0.04 * S, 0, 7); a.fill();
    }
  }
  // raptorial front arms with hooked ends
  for (const side of [-1, 1]) {
    const k1x = 0.62 * S, k1y = side * 0.3 * S, tx = 0.98 * S, ty = side * (0.18 + (dead ? 0.1 : 0)) * S;
    limb(0.45 * S, side * 0.08 * S, k1x, k1y, 0.05 * S, 0.04 * S);
    limb(k1x, k1y, tx, ty, 0.04 * S, 0.015 * S);
    a.beginPath(); a.moveTo(tx, ty - side * 0.02 * S); a.quadraticCurveTo(tx + 0.1 * S, ty, tx + 0.04 * S, ty - side * 0.12 * S); a.lineTo(tx - 0.01 * S, ty - side * 0.03 * S); a.closePath(); a.fill();
  }
  // plated, segmented body ending in a barbed tail
  const segs = [[-0.42, 0.13], [-0.2, 0.17], [0.06, 0.2], [0.3, 0.15]];
  a.fillStyle = C.mon;
  a.beginPath(); a.moveTo(-0.5 * S, -0.08 * S); a.lineTo(-0.78 * S, 0); a.lineTo(-0.5 * S, 0.08 * S); a.closePath(); a.fill();
  for (const [sx, sr] of segs) {
    a.fillStyle = C.mon;
    a.beginPath();
    for (let k = 0; k < 10; k++) { const an = (k / 10) * Math.PI * 2, rr = (k % 5 === 2 || k % 5 === 3 ? 1.12 : 1); a.lineTo(sx * S + Math.cos(an) * sr * 1.2 * S * rr, Math.sin(an) * sr * S * rr); }
    a.closePath(); a.fill();
    a.strokeStyle = 'rgba(0,0,0,0.6)'; a.lineWidth = 1.2 * dpr; a.stroke();
    a.fillStyle = C.monPlate; a.beginPath(); a.ellipse(sx * S - 0.02 * S, -0.02 * S, sr * 0.75 * S, sr * 0.38 * S, 0, 0, 7); a.fill();
    // dorsal spines
    a.fillStyle = C.monDark;
    for (const sd of [-1, 1]) { a.beginPath(); a.moveTo(sx * S - 0.04 * S, sd * sr * 0.85 * S); a.lineTo(sx * S, sd * (sr + 0.09) * S); a.lineTo(sx * S + 0.04 * S, sd * sr * 0.85 * S); a.closePath(); a.fill(); }
  }
  // wedge head with a split maw and curved mandibles
  a.fillStyle = C.mon; a.beginPath(); a.moveTo(0.4 * S, -0.12 * S); a.lineTo(0.66 * S, -0.08 * S); a.lineTo(0.72 * S, 0); a.lineTo(0.66 * S, 0.08 * S); a.lineTo(0.4 * S, 0.12 * S); a.closePath(); a.fill();
  a.fillStyle = C.monDark;
  for (const sd of [-1, 1]) { a.beginPath(); a.moveTo(0.64 * S, sd * 0.06 * S); a.quadraticCurveTo(0.9 * S, sd * 0.14 * S, 0.88 * S, sd * 0.01 * S); a.lineTo(0.8 * S, sd * 0.03 * S); a.quadraticCurveTo(0.78 * S, sd * 0.09 * S, 0.62 * S, sd * 0.03 * S); a.closePath(); a.fill(); }
  a.fillStyle = '#1a0f0d'; a.beginPath(); a.moveTo(0.5 * S, 0); a.lineTo(0.72 * S, -0.04 * S); a.lineTo(0.72 * S, 0.04 * S); a.closePath(); a.fill();
  // wet, dark-red sheen along the back
  a.strokeStyle = 'rgba(170,70,55,0.45)'; a.lineWidth = 0.025 * S; a.beginPath(); a.arc(-0.05 * S, -0.02 * S, 0.32 * S, Math.PI * 1.15, Math.PI * 1.62); a.stroke();
  a.strokeStyle = 'rgba(230,200,190,0.3)'; a.lineWidth = 0.012 * S; a.beginPath(); a.arc(0.06 * S, -0.03 * S, 0.16 * S, Math.PI * 1.2, Math.PI * 1.5); a.stroke();
  a.restore();
}

// ---------- after-light layers ----------
function drawHaze(out, sc, lights, polys, v, P) {
  const S = v.S;
  out.save();
  out.globalCompositeOperation = 'lighter';
  lights.forEach((L, i) => {
    const [cx, cy] = P(L.x, L.y);
    if (L.kind === 'search') {
      out.save(); polyPath(out, polys[i], v); out.clip();
      const r = L.radius * S;
      const g = out.createRadialGradient(cx, cy, 0, cx, cy, r);
      const c = L.color;
      g.addColorStop(0, `rgba(${c[0]},${c[1]},${c[2]},${L.eaten ? 0.32 : 0.22})`); g.addColorStop(L.eaten ? 0.5 : 0.7, `rgba(${c[0]},${c[1]},${c[2]},0.05)`); g.addColorStop(1, 'rgba(0,0,0,0)');
      // keep the cone shape (drawn on a scratch layer so the dark can bite it without punching holes in the frame)
      const hz = mk(v.W, v.H), hc = hz.getContext('2d');
      hc.fillStyle = g;
      hc.beginPath(); hc.moveTo(cx, cy); hc.arc(cx, cy, r, L.cone.dir - L.cone.half, L.cone.dir + L.cone.half); hc.closePath(); hc.fill();
      if (L.eaten) { hc.globalCompositeOperation = 'destination-out'; eatNoise(v.W / 1280)(hc, L, (x2, y2) => P(x2, y2), S); }
      out.drawImage(hz, 0, 0);
      // motes
      const rr = rng(i * 77 + 1);
      for (let k = 0; k < 70; k++) {
        const d = rr() * r * (L.eaten ? 0.55 : 0.9), an = L.cone.dir + (rr() - 0.5) * L.cone.half * 1.8;
        out.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${0.25 * (1 - d / r)})`;
        out.fillRect(cx + Math.cos(an) * d, cy + Math.sin(an) * d, 1.4 * v.W / 1280, 1.4 * v.W / 1280);
      }
      out.restore();
    } else if (L.kind === 'lamp' && sc.breach && L.radius > 5) {
      // Light leaving through the breach: a warm fan of glowing air outside the wall.
      const [bx, by] = sc.breach.split(',').map(Number);
      const [hx, hy] = P(bx + 1, by + 0.5);
      out.save(); polyPath(out, polys[i], v); out.clip();
      const [hx0, hy0] = P(0, 0), [hx1, hy1] = P(sc.layout.w, sc.layout.h);
      out.beginPath(); out.rect(0, 0, v.W, v.H); out.rect(hx1, hy0, -(hx1 - hx0), hy1 - hy0); out.clip('evenodd');
      const r = 4.8 * S, c = L.color;
      const g = out.createRadialGradient(hx, hy, 0, hx, hy, r);
      g.addColorStop(0, `rgba(${c[0]},${c[1]},${c[2]},0.7)`); g.addColorStop(0.3, `rgba(${c[0]},${c[1]},${c[2]},0.28)`); g.addColorStop(0.7, `rgba(${c[0]},${c[1]},${c[2]},0.06)`); g.addColorStop(1, 'rgba(0,0,0,0)');
      out.fillStyle = g; out.fillRect(hx - r, hy - r, 2 * r, 2 * r);
      const rr = rng(55);
      for (let k = 0; k < 90; k++) { const d = rr() * r * 0.8, an = (rr() - 0.5) * 1.1; out.fillStyle = `rgba(255,200,140,${0.35 * (1 - d / r)})`; out.fillRect(hx + Math.cos(an) * d, hy + Math.sin(an) * d, 1.6 * v.W / 1280, 1.6 * v.W / 1280); }
      out.restore();
    }
  });
  out.restore();
}

function drawEmissive(e, sc, v, P, pal) {
  const S = v.S, dpr = v.W / 1280;
  const glow = (x, y, r, c, a) => { const g = e.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${c[0]},${c[1]},${c[2]},${a})`); g.addColorStop(1, 'rgba(0,0,0,0)'); e.fillStyle = g; e.fillRect(x - r, y - r, 2 * r, 2 * r); };
  if (sc.time !== 'day') for (const o of sc.otters) {
    // combat gear reads in an unlit room: helmet rim light, amber shoulder tags, a glint on the gun
    if (o.outfit !== 'combat' || o.act === 'sleep') continue;
    const OS = S * 1.8, [ox, oy] = P(o.x, o.y), [fx, fy] = dirVec(o.facing);
    const hdx = ox + fx * 0.05 * OS, hdy = oy - 0.15 * OS + fy * 0.04 * OS;
    e.save(); e.lineCap = 'round';
    e.strokeStyle = 'rgba(150,200,215,0.55)'; e.lineWidth = 0.025 * OS;
    e.beginPath(); e.arc(hdx, hdy - 0.02 * OS, 0.165 * OS, Math.PI * 1.08, Math.PI * 1.92); e.stroke();
    e.fillStyle = 'rgba(255,170,60,0.9)';
    e.fillRect(ox - 0.19 * OS, oy - 0.05 * OS, 0.06 * OS, 0.025 * OS); e.fillRect(ox + 0.13 * OS, oy - 0.05 * OS, 0.06 * OS, 0.025 * OS);
    e.strokeStyle = 'rgba(170,180,186,0.6)'; e.lineWidth = 0.014 * OS;
    e.beginPath(); e.moveTo(ox + fx * 0.1 * OS + fy * 0.08 * OS, oy + 0.03 * OS); e.lineTo(ox + fx * 0.4 * OS + fy * 0.08 * OS, oy + 0.03 * OS + fy * 0.4 * OS); e.stroke();
    e.restore();
  }
  for (const l of sc.lamps) {
    const [x, y] = P(l.x, l.y);
    if (l.on) { glow(x, y, 0.35 * S, pal.lamp, 0.9); e.fillStyle = '#ffe2b0'; e.beginPath(); e.arc(x, y, 0.06 * S, 0, 7); e.fill(); }
  }
  const gen = sc.layout.furniture.find((f) => f.kind === 'generator');
  if (gen) {
    const [x, y] = P(gen.x + 0.5, gen.y + 0.5);
    const boost = sc.genBoost;
    glow(x, y, (boost ? 0.95 : 0.5) * S, boost ? [255, 110, 40] : [255, 140, 60], boost ? 1 : 0.65);
    e.fillStyle = boost ? '#fff0c8' : '#ffb070'; e.beginPath(); e.arc(x, y, (boost ? 0.16 : 0.11) * S, 0, 7); e.fill();
  }
  if (sc.time !== 'day') for (const d of sc.doorLamps) { const [x, y] = P(d.x, d.y); glow(x, y, (sc.alarm ? 0.55 : 0.3) * S, [255, 40, 30], 0.9); e.fillStyle = '#ff6a5a'; e.fillRect(x - 0.05 * S, y - 0.05 * S, 0.1 * S, 0.1 * S); }
  for (const t of sc.turrets) {
    const [x, y] = P(t.cx, t.cy);
    if (sc.turretsOn || sc.searchlights) { const lx = x + Math.cos(t.aim) * 0.22 * S, ly = y + Math.sin(t.aim) * 0.22 * S; glow(lx, ly, 0.3 * S, pal.search, 0.9); }
    if (t.firing) {
      const mx = x + Math.cos(t.aim) * 0.78 * S, my = y + Math.sin(t.aim) * 0.78 * S;
      glow(mx, my, 0.55 * S, pal.flash, 0.9);
      e.save(); e.translate(mx, my); e.rotate(t.aim);
      e.fillStyle = '#fff6dc';
      e.beginPath(); e.moveTo(0, -0.1 * S); e.lineTo(0.55 * S, 0); e.lineTo(0, 0.1 * S); e.lineTo(-0.08 * S, 0); e.closePath(); e.fill();
      e.beginPath(); e.moveTo(0.1 * S, 0); e.lineTo(0.25 * S, -0.3 * S); e.lineTo(0.2 * S, 0); e.lineTo(0.25 * S, 0.3 * S); e.closePath(); e.fill();
      e.restore();
      // tracer toward the nearest monster in the aim direction
      const tgt = sc.monsters.filter((m) => m.state !== 'dead').map((m) => ({ m, d: Math.hypot(m.x - t.cx, m.y - t.cy), da: Math.abs(Math.atan2(Math.sin(Math.atan2(m.y - t.cy, m.x - t.cx) - t.aim), Math.cos(Math.atan2(m.y - t.cy, m.x - t.cx) - t.aim))) })).filter((q) => q.da < 0.5).sort((p, q) => p.d - q.d)[0];
      const len = tgt ? tgt.d - 0.3 : 6;
      e.strokeStyle = 'rgba(255,230,170,0.85)'; e.lineWidth = 1.6 * dpr;
      for (const off of [0.1, -0.1]) {
        const ox2 = -Math.sin(t.aim) * off * S, oy2 = Math.cos(t.aim) * off * S;
        const a0 = 1.4 + (off > 0 ? 0 : 1.1);
        e.beginPath(); e.moveTo(x + Math.cos(t.aim) * a0 * S + ox2, y + Math.sin(t.aim) * a0 * S + oy2); e.lineTo(x + Math.cos(t.aim) * Math.min(len, a0 + 1.4) * S + ox2, y + Math.sin(t.aim) * Math.min(len, a0 + 1.4) * S + oy2); e.stroke();
      }
      if (tgt) { const [hx, hy] = P(tgt.m.x, tgt.m.y); glow(hx, hy, 0.45 * S, [255, 200, 120], 0.7); }
    }
  }
  for (const o of sc.otters) {
    if (o.outfit !== 'combat') continue;
    const [x, y] = P(o.x, o.y);
    const [fx, fy] = dirVec(o.facing);
    e.fillStyle = 'rgba(120,230,255,0.9)'; e.fillRect(x + fx * 0.06 * S - 0.08 * S, y - 0.17 * S + fy * 0.04 * S, 0.16 * S, 0.025 * S);
    if (o.act === 'aim') {
      const mx = x + fx * 0.48 * S + fy * 0.08 * S, my = y + 0.04 * S + fy * 0.48 * S;
      glow(mx, my, 0.35 * S, pal.flash, 0.9);
      e.strokeStyle = 'rgba(255,230,170,0.8)'; e.lineWidth = 1.2 * dpr; e.beginPath(); e.moveTo(mx + fx * 0.8 * S, my + fy * 0.8 * S); e.lineTo(mx + fx * 2.2 * S, my + fy * 2.2 * S); e.stroke();
    }
  }
  if (sc.time !== 'day') for (const f of sc.layout.furniture) if (f.kind === 'rack') for (let k = 0; k < f.h; k++) { const [x, y] = P(f.x + 0.82, f.y + k + 0.15); glow(x, y, 0.12 * S, [90, 240, 140], 0.9); }
  if (sc.alarm) {
    // rotating alarm beacon on the lever panel
    const lev = sc.layout.furniture.find((f) => f.kind === 'lever');
    if (lev) { const [x, y] = P(lev.x + 0.5, lev.y + 0.3); glow(x, y, 0.5 * S, [255, 50, 30], 0.9); }
  }
}

// Monsters in the dark: a solid body that is darker than the ground, with a thin rim only on the side
// that faces the lit machine, so silhouettes read without looking hollow or ghostly.
function drawRims(out, sc, v, P) {
  // Monsters in the dark: a solid silhouette (whole body and legs) that is darker than the ground, and a thin
  // crescent of light only on the side facing the machine. Built from the monster's own mask, so it is never a ring.
  const S = v.S * 1.9;
  if (sc.time === 'day') return;
  const L = sc.layout;
  const [mx0, my0] = P(L.w / 2, L.h / 2);
  for (const m of sc.monsters) {
    if (m.state === 'dead') continue;
    const n = Math.ceil(3.4 * S), [x, y] = P(m.x, m.y);
    const mask = mk(n, n), g = mask.getContext('2d');
    drawMonster(g, m, sc, v, (px, py) => { const [X, Y] = P(px, py); return [X - x + n / 2, Y - y + n / 2]; }, true);
    g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fff'; g.fillRect(0, 0, n, n);
    const an = Math.atan2(my0 - y, mx0 - x), d = 0.022 * S;
    const rim = mk(n, n), rg = rim.getContext('2d');
    rg.drawImage(mask, 0, 0);
    rg.globalCompositeOperation = 'destination-out'; rg.drawImage(mask, -Math.cos(an) * d, -Math.sin(an) * d);
    rg.globalCompositeOperation = 'source-in'; rg.fillStyle = m.dim ? 'rgba(160,140,120,0.3)' : 'rgba(215,180,150,0.55)'; rg.fillRect(0, 0, n, n);
    const core = mk(n, n), cg = core.getContext('2d');
    cg.drawImage(mask, 0, 0); cg.globalCompositeOperation = 'source-in'; cg.fillStyle = 'rgb(70,60,58)'; cg.fillRect(0, 0, n, n);
    cg.globalCompositeOperation = 'destination-over'; cg.fillStyle = '#fff'; cg.fillRect(0, 0, n, n);
    out.save();
    out.globalCompositeOperation = 'multiply'; out.drawImage(core, x - n / 2, y - n / 2);
    out.globalCompositeOperation = 'lighter'; out.drawImage(rim, x - n / 2, y - n / 2);
    out.restore();
  }
}

// Cold outside air pushing into the warm room through the breach.
function drawBreachDraft(out, sc, v, P) {
  const [bx, by] = sc.breach.split(',').map(Number);
  const S = v.S;
  const [x, y] = P(bx + 0.5, by + 0.5);
  out.save();
  out.globalCompositeOperation = 'multiply';
  const g = out.createRadialGradient(x - 0.5 * S, y, 0, x - 0.5 * S, y, 2.9 * S);
  g.addColorStop(0, 'rgba(6,10,22,1)'); g.addColorStop(0.5, 'rgba(50,64,95,1)'); g.addColorStop(1, 'rgba(255,255,255,1)');
  out.fillStyle = g; out.fillRect(x - 3.4 * S, y - 3 * S, 3.4 * S, 6 * S);
  out.globalCompositeOperation = 'source-over';
  const r = rng(4);
  for (let k = 0; k < 40; k++) {
    const d = r() * 1.6 * S, an = Math.PI + (r() - 0.5) * 2.2;
    out.fillStyle = `rgba(20,24,30,${0.25 + r() * 0.35})`;
    out.beginPath(); out.ellipse(x + Math.cos(an) * d, y + Math.sin(an) * d, (0.08 + r() * 0.18) * S, (0.03 + r() * 0.06) * S, an, 0, 7); out.fill();
  }
  // sparks at the torn edge
  out.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 10; k++) { out.fillStyle = 'rgba(255,190,110,0.9)'; out.fillRect(x + (r() - 0.3) * 0.6 * S, y + (r() - 0.5) * S, 1.5 * v.W / 1280, 1.5 * v.W / 1280); }
  out.restore();
}

function drawDark(out, sc, v, P, final = false) {
  const S = v.S, W = v.W, H = v.H;
  const m = mk(W, H), g = m.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'destination-out';
  const L = sc.layout;
  const r = rng(sc.darkFront ? 17 : 21);
  if (sc.darkFront) {
    // The dark closing in from every side, with reaching tendrils.
    const [cx, cy] = P(L.w / 2, L.h / 2);
    const n = 720;
    g.beginPath();
    for (let i = 0; i <= n; i++) {
      const an = (i / n) * Math.PI * 2;
      const rr = frontRadius(sc, an, r() * 0.08) * S;
      const px = cx + Math.cos(an) * rr, py = cy + Math.sin(an) * rr;
      i ? g.lineTo(px, py) : g.moveTo(px, py);
    }
    g.closePath();
    g.filter = `blur(${0.12 * S}px)`;
    g.fill();
    g.filter = 'none';
  } else {
    // Total dark outside the hull; a ragged edge eats into the tracks.
    const [x0, y0] = P(-1.12, -0.85), [x1, y1] = P(L.w + 1.12, L.h + 0.52);
    g.filter = `blur(${0.15 * S}px)`;
    g.beginPath();
    const pts = [];
    const steps = 60;
    const edge = (t) => { // walk the rectangle perimeter
      const pw = x1 - x0, ph = y1 - y0, per = 2 * (pw + ph); let d = t * per;
      if (d < pw) return [x0 + d, y0, 0, 1]; d -= pw;
      if (d < ph) return [x1, y0 + d, -1, 0]; d -= ph;
      if (d < pw) return [x1 - d, y1, 0, -1]; d -= pw;
      return [x0, y1 - d, 1, 0];
    };
    for (let i = 0; i < steps * 4; i++) { const [px, py, nx, ny] = edge(i / (steps * 4)); const bite = Math.pow(r(), 2) * 0.6 * S; pts.push([px + nx * bite, py + ny * bite]); }
    pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
    g.closePath(); g.fill();
    g.filter = 'none';
  }
  out.save();
  out.globalCompositeOperation = 'source-over';
  out.drawImage(m, 0, 0);
  out.restore();
  // Swallowed monsters: black ink climbing over their bodies.
  if (final) {
    for (const mo of sc.monsters) {
      if (!mo.swallow) continue;
      const [x, y] = P(mo.x, mo.y);
      const rr = rng(Math.floor(mo.x * 10 + mo.y * 3));
      out.fillStyle = '#000';
      for (let k = 0; k < 14; k++) {
        const an = rr() * Math.PI * 2, d = rr() * 0.55 * S;
        const s2 = (0.12 + rr() * 0.3) * S * mo.swallow * 1.4;
        out.beginPath(); out.ellipse(x + Math.cos(an) * d, y + Math.sin(an) * d, s2, s2 * 0.7, an, 0, 7); out.fill();
      }
      // ink streams climbing in from the outside, with an oily cold sheen on their edges
      const out0 = Math.atan2(y - H / 2, x - W / 2);
      for (let k = 0; k < 6; k++) {
        const a0 = out0 + (rr() - 0.5) * 1.3, len = (0.5 + rr() * 0.6) * S * (0.6 + mo.swallow), w0 = (0.08 + rr() * 0.06) * S;
        const sx = x + Math.cos(a0) * 1.1 * S, sy = y + Math.sin(a0) * 1.1 * S, ex = sx - Math.cos(a0) * len, ey = sy - Math.sin(a0) * len;
        const nx = -Math.sin(a0), ny = Math.cos(a0);
        out.fillStyle = '#000'; out.beginPath(); out.moveTo(sx + nx * w0, sy + ny * w0); out.quadraticCurveTo((sx + ex) / 2 + nx * w0 * 0.3, (sy + ey) / 2 + ny * w0 * 0.3, ex, ey); out.quadraticCurveTo((sx + ex) / 2 - nx * w0 * 0.3, (sy + ey) / 2 - ny * w0 * 0.3, sx - nx * w0, sy - ny * w0); out.closePath(); out.fill();
        out.strokeStyle = 'rgba(110,140,185,0.55)'; out.lineWidth = 1.1 * W / 1280; out.beginPath(); out.moveTo(sx + nx * w0 * 0.8, sy + ny * w0 * 0.8); out.quadraticCurveTo((sx + ex) / 2 + nx * w0 * 0.3, (sy + ey) / 2 + ny * w0 * 0.3, ex, ey); out.stroke();
      }
      // the side of the body facing the dark is already gone
      const an = Math.atan2(y - H / 2, x - W / 2);
      out.save(); out.beginPath(); out.arc(x, y, 1.3 * S, an - Math.PI / 2, an + Math.PI / 2); out.closePath(); out.clip();
      out.fillStyle = '#000'; out.beginPath(); out.ellipse(x + Math.cos(an) * (0.9 - mo.swallow) * S, y + Math.sin(an) * (0.9 - mo.swallow) * S, 1.2 * S, 1.0 * S, an, 0, 7); out.fill();
      out.restore();
    }
  }
  if (sc.scratches && final) {
    // Claw marks left on the walls where monsters clung.
    out.strokeStyle = 'rgba(200,190,170,0.5)'; out.lineWidth = 1.2 * W / 1280;
    for (const k of sc.scratches) { const [tx, ty] = k.split(',').map(Number); const [x, y] = P(tx, ty); for (let i = 0; i < 4; i++) { out.beginPath(); out.moveTo(x + (0.2 + i * 0.15) * S, y + 0.15 * S); out.lineTo(x + (0.1 + i * 0.15) * S, y + 0.8 * S); out.stroke(); } }
  }
}

function eatNoise(dpr) {
  return (t, L, toS, S) => {
    const r = rng(Math.floor(L.x * 13 + L.y * 7));
    const [cx, cy] = toS(L.x, L.y);
    for (let k = 0; k < 45; k++) {
      const d = (2.6 + Math.sqrt(r()) * 2.8) * S, an = L.cone.dir + (r() - 0.5) * L.cone.half * 2.4;
      const s = (0.2 + r() * 0.5) * S * (d / (3 * S));
      t.fillStyle = 'rgba(0,0,0,0.9)';
      t.beginPath(); t.ellipse(cx + Math.cos(an) * d, cy + Math.sin(an) * d, s, s * 0.6, an, 0, 7); t.fill();
    }
  };
}

// ---------- helpers ----------
let _grain = null;
function grain(W, H, amt) {
  // Film grain, not pixel noise: soft clumps (low-res, smoothly scaled up) under a fine layer. Applied with
  // 'overlay', so pure black and lit highlights stay clean and only the mid-tones get the grit.
  if (_grain && _grain.width === W) return _grain;
  const c = mk(W, H), g = c.getContext('2d');
  const r = rng(42);
  const lo = mk(W >> 2, H >> 2), lg = lo.getContext('2d'), li = lg.createImageData(W >> 2, H >> 2);
  for (let i = 0; i < li.data.length; i += 4) { const v = 128 + (r() - 0.5) * 255 * amt * 2.4; li.data[i] = li.data[i + 1] = li.data[i + 2] = v; li.data[i + 3] = 255; }
  lg.putImageData(li, 0, 0);
  g.imageSmoothingEnabled = true; g.drawImage(lo, 0, 0, W, H);
  const img = g.getImageData(0, 0, W, H), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const v = d[i] + (r() - 0.5) * 255 * amt * 0.9; d[i] = d[i + 1] = d[i + 2] = v; }
  g.putImageData(img, 0, 0);
  _grain = c;
  return c;
}
function roundRect(a, x, y, w, h, r) { a.beginPath(); a.roundRect(x, y, w, h, r); }
function poly(a, x, y, r, n, rot) { a.beginPath(); for (let i = 0; i < n; i++) { const an = rot + (i / n) * Math.PI * 2; i ? a.lineTo(x + Math.cos(an) * r, y + Math.sin(an) * r) : a.moveTo(x + Math.cos(an) * r, y + Math.sin(an) * r); } a.closePath(); }
