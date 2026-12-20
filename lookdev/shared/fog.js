// "Vision off" variant (an undecided rule, shown only as a test): hide what no otter and no turret can see.
// Eyes: otters (all around) and turrets (from anywhere in their own tile, so a straight-wall turret sees both
// sides and a corner turret sees 270 degrees outward). Walls and closed doors block sight; light plays no part.
import { tileSegments, characterSegments, visibility } from './light2d.js';

export function visionPolys(sc, range = 14) {
  const polys = [];
  for (const o of sc.otters) {
    polys.push(visibility(o.x, o.y, range, tileSegments(sc.layout, null), null));
  }
  for (const t of sc.turrets) {
    const segs = tileSegments(sc.layout, [t.x, t.y]);
    for (const [u, v] of [[0.06, 0.06], [0.94, 0.06], [0.06, 0.94], [0.94, 0.94], [0.5, 0.5]]) {
      polys.push(visibility(t.x + u, t.y + v, range, segs, null));
    }
  }
  void characterSegments;
  return polys;
}

/** Fill black over everything not inside any vision polygon (2D canvas). Wall faces bordering seen space stay visible. */
export function drawFog(ctx, sc, view, { feather = 0, alpha = 1 } = {}) {
  const { W, H, S, ox, oy } = view;
  const polys = visionPolys(sc);
  const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(W, H) : Object.assign(document.createElement('canvas'), { width: W, height: H });
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'destination-out';
  if (feather) g.filter = `blur(${feather}px)`;
  g.fillStyle = '#000';
  g.strokeStyle = '#000';
  g.lineWidth = S * 0.9; // dilate by ~half a tile so the wall faces you look at stay visible
  g.lineJoin = 'round';
  for (const p of polys) {
    g.beginPath();
    p.forEach(([x, y], i) => (i ? g.lineTo(ox + x * S, oy + y * S) : g.moveTo(ox + x * S, oy + y * S)));
    g.closePath();
    g.fill();
    g.stroke();
  }
  g.filter = 'none';
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(c, 0, 0);
  ctx.restore();
  return c;
}
