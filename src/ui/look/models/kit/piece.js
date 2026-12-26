// Guns as goods: what the workbench makes, an otter carries and a wall takes. The guns themselves, without power and in small.
//   state: { kind: 'turret' | 'mortar' | 'flame' | 'autocannon', x, y, z, yaw, scale, made: 0..1 = how far it is put together at the workbench }
import { Mesher, Rig, RigSet } from './kit.js';
import { piece as turret } from './turret.js';
import { piece as mortar } from './mortar.js';
import { piece as flame } from './flame.js';
import { piece as autocannon } from './autocannon.js';

const M = { turret, mortar, flame, autocannon };
export const KINDS = Object.keys(M);
/** Tiles from side to side, at scale 1. */
const SIZE = 0.6;
/** From which share of the work on a part is there. */
const FROM = { ring: 0.04, body: 0.35, arms: 0.7 };

export function build({ cap = 2 } = {}) {
  return new RigSet('piece', Object.fromEntries(KINDS.map((kind) => {
    const m = new Mesher();
    M[kind](m, SIZE);
    // By this name they get the colours of the gun; its lamps stay dark.
    return [kind, new Rig(`${kind}:piece`, m, { cap, glows: 3, tints: 3 })];
  })));
}
export function pose(o, s) {
  const r = o.put(s.kind, s), made = s.made ?? 1;
  for (const [part, from] of Object.entries(FROM)) r.show(part, made >= from);
  r.done();
}
export const states = KINDS.map((kind) => ({ kind }));
export const gap = 1.05;
