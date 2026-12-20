// Shared 2D lighting for approaches A (pixel) and B (smooth 2D).
// Each light is clipped by a visibility polygon cast against blocking tiles (walls, closed doors)
// and against character silhouettes (for long shadows). The result is a light buffer that the
// painter multiplies over its own artwork. Mock-up code: clarity over speed.

/** Build the light list for a resolved scene. `pal` picks colors per style. */
export function sceneLights(sc, pal) {
  const L = [];
  const night = sc.time !== 'day';
  for (const l of sc.lamps) {
    if (l.on) L.push({ x: l.x, y: l.y, color: pal.lamp, intensity: pal.lampI ?? 1.0, radius: sc.breach && l.room === 'workshop' ? 7.5 : 3.8, kind: 'lamp' });
  }
  if (sc.breach && sc.roomLights) {
    // Room light pouring out through the wrecked wall tile: a warm fan on the ground outside.
    const [bx, by] = sc.breach.split(',').map(Number);
    const lay = sc.layout, out = bx === lay.w - 1 ? 0 : bx === 0 ? Math.PI : by === 0 ? -Math.PI / 2 : Math.PI / 2;
    const [ux, uy] = [Math.cos(out), Math.sin(out)];
    L.push({ x: bx + 0.5 - ux * 0.45, y: by + 0.5 - uy * 0.45, color: pal.lamp, intensity: pal.leakI ?? 1.7, radius: 9.0, cone: { dir: out, half: 0.42, soft: 0.24 }, kind: 'lamp', leak: true, ignore: [bx, by] });
  }
  const gen = sc.layout.furniture.find((f) => f.kind === 'generator');
  if (gen) {
    const gx = gen.x + 0.5, gy = gen.y + 0.5;
    if (sc.genBoost) L.push({ x: gx, y: gy, color: pal.genBoost, intensity: 1.5, radius: 4.2, kind: 'gen', falloff: 'steep', ignore: [gen.x, gen.y] });
    else L.push({ x: gx, y: gy, color: pal.gen, intensity: 0.55, radius: 2.4, kind: 'gen', ignore: [gen.x, gen.y] });
  }
  if (night) {
    for (const d of sc.doorLamps) L.push({ x: d.x, y: d.y, color: pal.red, intensity: sc.alarm ? 0.9 : 0.45, radius: sc.alarm ? 2.6 : 1.3, kind: 'red', ignore: [Math.floor(d.x), Math.floor(d.y)] });
  }
  if (sc.searchlights) {
    for (const t of sc.turrets) {
      if (!t.beam) continue;
      const eaten = !!sc.beamEaten;
      L.push({
        x: t.cx + Math.cos(t.aim) * 0.25, y: t.cy + Math.sin(t.aim) * 0.25,
        color: pal.search, intensity: eaten ? 1.0 : 1.15, radius: eaten ? 5.2 : 10.5,
        cone: { dir: t.aim, half: 0.30, soft: 0.07 }, kind: 'search', eaten, ignore: [t.x, t.y],
      });
    }
  }
  if (sc.turretsOn) {
    for (const t of sc.turrets) L.push({ x: t.cx, y: t.cy, color: pal.search, intensity: 0.35, radius: 1.3, kind: 'turretGlow', ignore: [t.x, t.y] });
  }
  for (const t of sc.turrets) {
    if (!t.firing) continue;
    L.push({ x: t.cx + Math.cos(t.aim) * 0.7, y: t.cy + Math.sin(t.aim) * 0.7, color: pal.flash, intensity: 1.6, radius: 3.2, kind: 'flash', ignore: [t.x, t.y] });
  }
  for (const o of sc.otters) {
    if (o.outfit === 'combat' && o.act === 'aim') L.push({ x: o.x + dirVec(o.facing)[0] * 0.55, y: o.y + dirVec(o.facing)[1] * 0.55, color: pal.flash, intensity: 0.9, radius: 1.6, kind: 'flash' });
  }
  return L;
}

export function dirVec(f) {
  return { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[f] ?? [1, 0];
}

/** Segments (in tiles) of blocking tiles, skipping one tile (the light's own mount). */
export function tileSegments(layout, ignore) {
  const segs = [];
  const blocks = (x, y) => {
    if (ignore && x === ignore[0] && y === ignore[1]) return false;
    const t = layout.tileAt(x, y);
    return !!t && t.blocks;
  };
  for (const t of layout.tiles) {
    if (!blocks(t.x, t.y)) continue;
    const { x, y } = t;
    if (!blocks(x, y - 1)) segs.push([x, y, x + 1, y]);
    if (!blocks(x, y + 1)) segs.push([x, y + 1, x + 1, y + 1]);
    if (!blocks(x - 1, y)) segs.push([x, y, x, y + 1]);
    if (!blocks(x + 1, y)) segs.push([x + 1, y, x + 1, y + 1]);
  }
  return segs;
}

/** Small polygons for characters so lights throw long shadows behind them. */
export function characterSegments(chars) {
  const segs = [];
  for (const c of chars) {
    const r = c.r, n = 6;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2 + 0.3, a1 = ((i + 1) / n) * Math.PI * 2 + 0.3;
      segs.push([c.x + Math.cos(a0) * r, c.y + Math.sin(a0) * r, c.x + Math.cos(a1) * r, c.y + Math.sin(a1) * r]);
    }
  }
  return segs;
}

function raySeg(ox, oy, dx, dy, s) {
  const [x1, y1, x2, y2] = s;
  const sx = x2 - x1, sy = y2 - y1;
  const den = dx * sy - dy * sx;
  if (Math.abs(den) < 1e-12) return Infinity;
  const t = ((x1 - ox) * sy - (y1 - oy) * sx) / den;
  const u = ((x1 - ox) * dy - (y1 - oy) * dx) / den;
  if (t > 1e-6 && u >= -1e-9 && u <= 1 + 1e-9) return t;
  return Infinity;
}

/** Visibility polygon (array of [x, y] in tiles) for a light at (ox, oy). */
export function visibility(ox, oy, radius, segsAll, cone) {
  const R = radius + 0.5;
  const segs = segsAll.filter((s) => Math.min(s[0], s[2]) < ox + R && Math.max(s[0], s[2]) > ox - R && Math.min(s[1], s[3]) < oy + R && Math.max(s[1], s[3]) > oy - R);
  // Bounding box as segments.
  const bx0 = ox - R, by0 = oy - R, bx1 = ox + R, by1 = oy + R;
  segs.push([bx0, by0, bx1, by0], [bx1, by0, bx1, by1], [bx1, by1, bx0, by1], [bx0, by1, bx0, by0]);
  const angles = [];
  for (const s of segs) {
    for (const [px, py] of [[s[0], s[1]], [s[2], s[3]]]) {
      const a = Math.atan2(py - oy, px - ox);
      angles.push(a - 1e-4, a, a + 1e-4);
    }
  }
  let lo = -Math.PI, hi = Math.PI;
  if (cone) {
    const w = cone.half + cone.soft * 2;
    lo = cone.dir - w; hi = cone.dir + w;
    for (let i = 0; i <= 24; i++) angles.push(lo + ((hi - lo) * i) / 24);
  } else {
    for (let i = 0; i < 64; i++) angles.push(-Math.PI + (i / 64) * Math.PI * 2);
  }
  const norm = (a) => { while (a < lo) a += Math.PI * 2; while (a > lo + Math.PI * 2) a -= Math.PI * 2; return a; };
  const list = [];
  for (let a of angles) {
    a = norm(a);
    if (cone && a > hi) continue;
    const dx = Math.cos(a), dy = Math.sin(a);
    let best = Infinity;
    for (const s of segs) { const t = raySeg(ox, oy, dx, dy, s); if (t < best) best = t; }
    if (best === Infinity) best = R;
    list.push([a, ox + dx * best, oy + dy * best]);
  }
  list.sort((p, q) => p[0] - q[0]);
  const poly = list.map((p) => [p[1], p[2]]);
  if (cone) poly.unshift([ox, oy]);
  return poly;
}

const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

/**
 * Render a light buffer.
 *   view: { W, H, S, ox, oy } screen size (px), tile size (px), screen offset of tile (0,0)
 *   opts: { ambient:[r,g,b] 0..255, ambientIn, deck:{x0,y0,x1,y1}, chars:[{x,y,r}], softness(px), wallLift }
 * Returns { canvas, polys } where polys[i] is the visibility polygon (tiles) of lights[i].
 */
export function renderLight(view, sc, lights, opts = {}) {
  const { W, H, S, ox, oy } = view;
  const buf = mk(W, H), tmp = mk(W, H);
  const b = buf.getContext('2d'), t = tmp.getContext('2d');
  const toS = (x, y) => [ox + x * S, oy + y * S];
  b.fillStyle = rgba(opts.ambient ?? [8, 9, 12], 1);
  b.fillRect(0, 0, W, H);
  if (opts.ambientIn && opts.deck) {
    const [x0, y0] = toS(opts.deck.x0, opts.deck.y0), [x1, y1] = toS(opts.deck.x1, opts.deck.y1);
    b.globalCompositeOperation = 'lighter';
    b.fillStyle = rgba(opts.ambientIn, 1);
    b.fillRect(x0, y0, x1 - x0, y1 - y0);
    b.globalCompositeOperation = 'source-over';
  }
  const chars = opts.chars ?? [];
  const polys = [];
  for (const L of lights) {
    const own = chars.filter((c) => Math.hypot(c.x - L.x, c.y - L.y) > c.r + 0.05);
    const segs = tileSegments(sc.layout, L.ignore).concat(L.kind === 'lamp' || L.kind === 'search' || L.kind === 'flash' || L.kind === 'gen' ? characterSegments(own) : []);
    const poly = visibility(L.x, L.y, L.radius, segs, L.cone);
    polys.push(poly);
    t.setTransform(1, 0, 0, 1, 0, 0);
    t.globalCompositeOperation = 'source-over';
    t.clearRect(0, 0, W, H);
    t.save();
    t.beginPath();
    poly.forEach(([x, y], i) => { const [sx, sy] = toS(x, y); i ? t.lineTo(sx, sy) : t.moveTo(sx, sy); });
    t.closePath();
    t.clip();
    const [cx, cy] = toS(L.x, L.y);
    const r = L.radius * S;
    const g = t.createRadialGradient(cx, cy, 0, cx, cy, r);
    const I = L.intensity;
    const c = L.color;
    if (L.eaten) {
      g.addColorStop(0, rgba(c, Math.min(1, I)));
      g.addColorStop(0.3, rgba(c, 0.55 * I));
      g.addColorStop(0.62, rgba(c, 0.12 * I));
      g.addColorStop(1, rgba(c, 0));
    } else if (L.falloff === 'steep') {
      g.addColorStop(0, rgba(c, 1));
      g.addColorStop(0.12, rgba(c, 0.95));
      g.addColorStop(0.35, rgba(c, 0.42));
      g.addColorStop(0.65, rgba(c, 0.1));
      g.addColorStop(1, rgba(c, 0));
    } else {
      g.addColorStop(0, rgba(c, Math.min(1, I)));
      g.addColorStop(0.18, rgba(c, Math.min(1, 0.8 * I)));
      g.addColorStop(0.45, rgba(c, 0.42 * I));
      g.addColorStop(0.75, rgba(c, 0.14 * I));
      g.addColorStop(1, rgba(c, 0));
    }
    t.fillStyle = g;
    t.fillRect(cx - r, cy - r, r * 2, r * 2);
    t.restore();
    if (chars.length && (L.kind === 'search' || L.kind === 'flash' || L.kind === 'lamp' || L.kind === 'gen')) {
      // Characters catch the light on their own body; only the ground behind them is shadowed.
      const poly0 = visibility(L.x, L.y, L.radius, tileSegments(sc.layout, L.ignore), L.cone);
      t.save();
      t.beginPath();
      poly0.forEach(([x, y], i) => { const [sx, sy] = toS(x, y); i ? t.lineTo(sx, sy) : t.moveTo(sx, sy); });
      t.closePath();
      t.clip();
      t.beginPath();
      for (const c2 of chars) { const [sx, sy] = toS(c2.x, c2.y); t.moveTo(sx + c2.r * 1.9 * S, sy); t.arc(sx, sy, c2.r * 1.9 * S, 0, Math.PI * 2); }
      t.clip();
      t.fillStyle = g;
      t.fillRect(cx - r, cy - r, r * 2, r * 2);
      t.restore();
    }
    if (L.cone) {
      // Soft cone edges: keep only the wedge, with a conic alpha ramp.
      const { dir, half, soft } = L.cone;
      const cg = t.createConicGradient(dir - Math.PI, cx, cy);
      const f = (a) => 0.5 + a / (Math.PI * 2);
      cg.addColorStop(0, 'rgba(0,0,0,0)');
      cg.addColorStop(Math.max(0, f(-half - soft)), 'rgba(0,0,0,0)');
      cg.addColorStop(f(-half + soft), 'rgba(0,0,0,1)');
      cg.addColorStop(f(half - soft), 'rgba(0,0,0,1)');
      cg.addColorStop(Math.min(1, f(half + soft)), 'rgba(0,0,0,0)');
      cg.addColorStop(1, 'rgba(0,0,0,0)');
      t.globalCompositeOperation = 'destination-in';
      t.fillStyle = cg;
      t.fillRect(0, 0, W, H);
      t.globalCompositeOperation = 'source-over';
    }
    if (L.eaten && opts.eatNoise) {
      // The dark bites ragged holes into the end of the beam.
      t.globalCompositeOperation = 'destination-out';
      opts.eatNoise(t, L, toS, S);
      t.globalCompositeOperation = 'source-over';
    }
    b.globalCompositeOperation = 'lighter';
    if (opts.softness) b.filter = `blur(${opts.softness}px)`;
    b.drawImage(tmp, 0, 0);
    b.filter = 'none';
    b.globalCompositeOperation = 'source-over';
  }
  // Wall tops: lit by the light that reaches their faces (a blurred copy clipped to wall tiles).
  if (opts.wallLift !== 0) {
    t.setTransform(1, 0, 0, 1, 0, 0);
    t.clearRect(0, 0, W, H);
    t.filter = `blur(${Math.max(1, S * 0.42)}px)`;
    t.drawImage(buf, 0, 0);
    t.filter = 'none';
    b.save();
    b.beginPath();
    for (const tile of sc.layout.tiles) {
      if (tile.kind !== 'wall' && !(tile.kind === 'door' && !tile.open)) continue;
      const [sx, sy] = toS(tile.x, tile.y);
      b.rect(sx, sy, S, S);
    }
    b.clip();
    b.globalCompositeOperation = 'lighten';
    b.globalAlpha = opts.wallLift ?? 1;
    b.drawImage(tmp, 0, 0);
    b.globalCompositeOperation = 'lighter';
    b.globalAlpha = 0.35 * (opts.wallLift ?? 1);
    b.drawImage(tmp, 0, 0);
    b.restore();
  }
  return { canvas: buf, polys };
}

export function mk(W, H) {
  const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(W, H) : Object.assign(document.createElement('canvas'), { width: W, height: H });
  return c;
}

/** Path of the visibility polygon in screen space (for beam haze etc.). */
export function polyPath(ctx, poly, view) {
  ctx.beginPath();
  poly.forEach(([x, y], i) => { const sx = view.ox + x * view.S, sy = view.oy + y * view.S; i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); });
  ctx.closePath();
}
