// Deck tiles and the edge of an open deck.
//   tile state: { x, z, room }: the room's name picks plate or planks and the colour (each room keeps one clean colour)
//   edge state: { x, z, yaw, corner }: a low kerb with hazard blocks for a deck that has no wall yet; it stands on the
//               tile, along its +z side; corner: the post where two edges meet, at the tile's +x +z corner
import { Mesher, lin } from './geo.js';
import { Rig, RigSet } from './rig.js';
import { P } from './common.js';
import { hash2 } from '../core/rng.js';
import { GROUND_Y } from '../view/dims.js';

/** Room -> floor: kind and its two colours. */
export const FLOOR = {
  bedroom: ['plank', '#a97c53', '#9c7049'], control: ['plate', '#5e6c7b', '#566473'], sick: ['plate', '#a3c9ca', '#93bcbe'],
  corridor: ['plate', '#5a6068', '#52585f'], farm: ['plate', '#80704f', '#77684b'], hall: ['plate', '#827d77', '#79746e'],
  workshop: ['plate', '#67778b', '#5f6f83'], kitchen: ['checker', '#dac9a6', '#bb6b4c'], storage: ['plate', '#737869', '#6a6f62'],
  research: ['plate', '#7f8fa6', '#76869d'], show: ['plate', '#a9a8a4', '#a4a39f'], deck: ['plate', '#7b7c80', '#727377'],
};
const COL = Object.fromEntries(Object.entries(FLOOR).map(([k, v]) => [k, [v[0], lin(v[1]), lin(v[2])]]));

export function build({ cap = 160 } = {}) {
  const w = (r, m) => ({ c: [1, 1, 1], r, m, g: 0, t: 0 });
  const plate = new Mesher(), plank = new Mesher(), side = new Mesher(), corner = new Mesher();
  plate.box(0, -0.03, 0, 0.97, 0.06, 0.97, w(0.55, 0.12));
  for (const s of [-0.25, 0.25]) plank.box(s, -0.03, 0, 0.475, 0.06, 0.975, { ...w(0.7, 0), c: s < 0 ? [1, 1, 1] : [0.93, 0.92, 0.9] });
  // the kerb: a steel lip over the side of the hull, chunky blocks in yellow and black on it
  side.box(0, (GROUND_Y - 0.02) / 2 + 0.02, 0.5, 1, 0.28, 0.12, P.steelD, { bevel: 0.03 });
  side.box(0, 0.045, 0.43, 0.995, 0.09, 0.15, P.steel);
  for (let i = 0; i < 4; i++) side.box(-0.375 + i * 0.25, 0.1, 0.43, 0.2, 0.05, 0.12, i % 2 ? P.black : P.yellow, { bevel: 0.02 });
  corner.box(0.43, 0.09, 0.43, 0.2, 0.18, 0.2, P.steel);
  corner.box(0.43, 0.19, 0.43, 0.13, 0.03, 0.13, P.yellow, { bevel: 0.01 });
  return new RigSet('deck', {
    plate: new Rig('tilePlate', plate, { cap, cast: false }), plank: new Rig('tilePlank', plank, { cap: 32, cast: false }),
    edge: new Rig('deckEdge', side, { cap: 16 }), corner: new Rig('deckCorner', corner, { cap: 4 }),
  });
}

export function pose(o, s) {
  if (s.corner) { o.put('corner', s).done(); return; }
  if (s.edge) { o.put('edge', s).done(); return; }
  const c = COL[s.room] || COL.deck, x = Math.floor(s.x), z = Math.floor(s.z), a = c[0] === 'checker' ? (x + z) % 2 === 0 : hash2(x, z, 1) < 0.5, q = a ? c[1] : c[2], k = 0.97 + hash2(x, z, 3) * 0.06;
  o.put(c[0] === 'plank' ? 'plank' : 'plate', s).tint(0, q[0] * k, q[1] * k, q[2] * k).done();
}
export const states = [{ room: 'hall' }, { room: 'bedroom' }, { room: 'kitchen' }, { room: 'farm' }, { room: 'sick' }];
