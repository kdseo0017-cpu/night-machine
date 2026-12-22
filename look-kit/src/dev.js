// Development page: lines up things of the kit for a look. ?ids=wall,door&tier=day&zoom=2&t=3
import { View, TIER, DUSK } from './view/view.js';
import { Base } from './stage/base.js';
import { KIT } from './kit/index.js';

const q = new URLSearchParams(location.search), num = (k, d) => (q.has(k) ? +q.get(k) : d);
const canvas = document.getElementById('c'), view = new View(canvas, { ss: num('ss', 1), quality: q.get('q') || 'high' });
view.resize(innerWidth, innerHeight);
const W = num('w', 34), H = num('h', 19), letter = 'a';
const rows = Array.from({ length: H }, (_, y) => (y === 0 || y === H - 1 ? '#'.repeat(W) : `#${'.'.repeat(W - 2)}#`));
const base = new Base(view, { rows, rooms: rows.map((r) => r.replace(/\./g, letter).replace(/#/g, '.')), names: { a: { floor: q.get('floor') || 'hall' } }, plain: true });
const ids = (q.get('ids') || '').split(',').filter(Boolean), all = [];
const T = num('t', 1.3), tier = { day: TIER.day, dusk: DUSK, night: TIER.night }[q.get('tier') || 'day'];
let z = num('z0', 2.2);
for (const id of ids) {
  const [name, optText] = id.split(':'), M = KIT[name], gap = (M.gap || 1.6) * num('gap', 1);
  const list = M.states || [{}], opts = optText ? JSON.parse(decodeURIComponent(optText)) : {};
  const o = M.build({ cap: list.length, ...opts });
  view.scene.add(o);
  const per = num('per', 99);
  const S = list.map((s, i) => ({ x: 2 + (M.size ? M.size[0] : 1) / 2 + (i % per) * gap, z: z + Math.floor(i / per) * num('row', 1.4) + ((M.size ? M.size[1] : 1) - 1) / 2, yaw: num('yaw', 0), ...s }));
  all.push({ M, o, S });
  z += M.deep || (M.size ? M.size[1] : 1) + 0.6;
}
if (q.has('ring')) {
  // both firing-step variants along the wall: a ring of steps with a gap here and there
  const cells = [], gaps = (q.get('gaps') || '').split(';'), isWall = (x, y) => x <= 0 || y <= 0 || x >= W - 1 || y >= H - 1;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if ((x === 1 || y === 1 || x === W - 2 || y === H - 2) && !gaps.includes(`${x},${y}`)) cells.push([x, y]);
  if (q.get('ring') === 'a') { const o = KIT.walkway.build({ cells, isWall }); KIT.walkway.pose(o); view.scene.add(o); console.log(o.tri); }
  else { const o = KIT.step.build({}); o.begin(); for (const [x, y] of cells) KIT.step.pose(o, { x: x + 0.5, z: y + 0.5, yaw: y === 1 ? 0 : y === H - 2 ? Math.PI : x === 1 ? Math.PI / 2 : -Math.PI / 2 }); o.end(); view.scene.add(o); }
}
function frame(t) {
  const cam = { x: num('x', W / 2), y: num('y', H / 2), zoom: num('zoom', 1.6), tilt: num('tilt', 80) };
  view.look(cam);
  view.begin(false);
  base.sync({ time: t });
  for (const { M, o, S } of all) {
    o.begin(); for (const s of S) M.pose(o, s, t); o.end();
    if (M.air) for (const s of S) M.air(view.fx, s, t);
  }
  view.end({ time: t, tier, camera: cam, home: 1, power: 0, gen: 0, rooms: base.rooms, ground: false });
  base.glow();
}
frame(T); frame(T);
window.__kit = { ready: true, view, frame, info: () => view.info() };
