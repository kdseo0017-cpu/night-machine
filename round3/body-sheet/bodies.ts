/**
 * The bodies of the great guns side by side, at rest, in the game's own light: to compare them, never to play. The thermite gun
 * stands there three times: as it is, its first launcher, and the mortar it was. `node tools/range/bodies.mjs`
 */
import { Color } from 'three';
import type { Guest } from '../../src/ui/look/fx';
import * as autocannon from '../../src/ui/look/models/kit/autocannon.js';
import * as rockets from '../../src/ui/look/models/kit/rockets.js';
import * as thermite from '../../src/ui/look/models/kit/thermite.js';
import { LookPainter } from '../../src/ui/look/painter';
import { buildModel, litRig } from '../../src/ui/look/stamp';
import type { Strokes } from '../../src/ui/look/strokes';
import { WALL_H } from '../../src/ui/look/dims';
import { Show } from '../../src/ui/show';
import { NO_SIGNS } from '../../src/ui/signs';
import { Arena } from './arena';
import { buildGun, poseGun } from './rail/guns';
import { burnSlot } from './rail/slot';
// @ts-ignore
import { buildGun as buildOld, poseGun as poseOld } from './rail/guns-2.js';

type At = { x: number; y: number; z: number; yaw: number };
/** What the thermite gun does just now: the state of its pose, for the new one. */
type State = { load: number; since: number; cools: number; fuel: number; slag: number; now: number };
let state: State = { load: 0, since: -1, cools: 99, fuel: 1, slag: 0, now: 0 };
let turned = 0;
let hour = 12;
const N = -Math.PI / 2;
const BLUE = new Color('#2a8cff');
const GUNS = ['old', 'rail', 'autocannon', 'rockets', 'thermite', 'six'] as const;
let power = { charge: 0, since: -1, left: 6 };
const PLACES: Record<(typeof GUNS)[number], readonly [number, number]> = { old: [2, 1], rail: [5, 1], autocannon: [8, 1], rockets: [11, 1], thermite: [14, 1], six: [17, 1] };

const view = document.getElementById('view') as HTMLElement;
const show = new Show(() => {}, () => {});
const quality = /light/.test(location.hash) ? 'light' : 'high';
const paint = new LookPainter(view, show, quality, () => location.reload());
show.cues = paint.cues;
const block: [number, number][] = [];
for (const [x, y] of Object.values(PLACES)) for (const dx of [-1, 0]) for (const dy of [-1, 0]) block.push([x + dx, y + dy]);
for (const id of ['old', 'rail', 'rockets', 'six'] as const) for (const dx of [-1, 0]) block.push([PLACES[id][0] + dx, 2]);
for (const dx of [-1, 0]) block.push([PLACES.old[0] + dx, 3]);
const arena = new Arena({
  modules: [{ x: 9, y: 0, closed: true }], blocks: block, quiet: true, turrets: [], lamps: [], mortars: [], flames: [], shells: 0, steps: [], waves: 0, crowd: 0, from: ['n'],
  room: [{ def: 'heart', x: 3, y: 4, turned: false }, { def: 'materialRack', x: 7, y: 6, turned: false }, { def: 'materialRack', x: 11, y: 6, turned: false }, { def: 'materialRack', x: 11, y: 4, turned: false }], otters: [[4, 7]],
}, () => hour);
arena.launching = false;
const { deck } = arena.session.board().b;

let made: Record<string, number> = {};
paint.invite((stage): Guest => {
  const edge = (rig: Parameters<typeof litRig>[0]) => litRig(rig, { edge: true });
  const sets = { autocannon: buildModel(() => autocannon.build({ cap: 1 }), edge), rockets: buildModel(() => rockets.build({ cap: 1 }), edge), thermite: buildModel(() => thermite.build({ cap: 1 }), (rig) => litRig(rig, {})) };
  const rail = buildModel(() => buildGun(1), edge), six = buildModel(() => buildGun(1, { rounds: true }), edge), old = buildModel(() => buildOld(1));
  stage.scene.add(six, old);
  for (const [name, set] of Object.entries(sets)) {
    set.name = name;
    stage.scene.add(set);
  }
  stage.scene.add(rail);
  const gun = (set: { rigs?: Record<string, { tri: number }> }): number => Object.values(set.rigs ?? {})[0]?.tri ?? 0;
  made = { thermite: gun(sets.thermite as never), autocannon: gun(sets.autocannon as never), rockets: gun(sets.rockets as never), rail: (rail as unknown as { tri: number }).tri };
  return {
    update: () => {}, light: (rig) => { if (power.charge > 0) for (const id of ['old', 'rail', 'six'] as const) { const [x, z] = PLACES[id], k = 0.12 + 0.6 * power.charge ** 1.7 + 2 * Math.max(0, power.charge - 0.64) / 0.36; for (const [far, h, size, f] of [[0.62 + 2.4 * power.charge, 1.62, 3.2, 3.6], [-0.35, 1.92, 4.2, 2.5]] as const) rig.flash(deck.x + x + Math.sin(turned) * far, WALL_H + h, deck.y + z - Math.cos(turned) * far, size, BLUE, f * k); } }, over: () => false, dispose: () => {}, ready: true,
    draw(s: Strokes) {
      const at = (id: keyof typeof PLACES): At => ({ x: deck.x + PLACES[id][0], y: WALL_H, z: deck.y + PLACES[id][1], yaw: -N });
      for (const set of Object.values(sets)) set.begin();
      autocannon.pose(sets.autocannon, { ...at('autocannon'), y: WALL_H + 0.01, out: N, aim: N + turned, wake: 1, lit: 0.6, spin: 0, kick: 0, fed: 0, heat: 0 }, 0);
      rockets.pose(sets.rockets, { ...at('rockets'), dark: hour === 12 ? 0 : 1, aim: -turned, up: 1, kick: 0 });
      thermite.pose(sets.thermite, { ...at('thermite'), aim: -turned, ...state });
      for (const set of Object.values(sets)) set.end();
      poseGun(rail, { ...at('rail'), turn: -turned, ...power, dark: hour === 12 ? 0 : 1 });
      poseGun(six, { ...at('six'), turn: -turned, ...power, dark: hour === 12 ? 0 : 1 });
      poseOld(old, { ...at('old'), turn: -turned, ...power });
      if (s) for (const id of ['rail', 'six'] as const) { const p = at(id); burnSlot(s, { x: p.x, z: p.z, y: WALL_H, aim: N + turned, charge: power.charge, since: power.since }, 1); }
    },
  };
});
paint.options({ calmFlash: false, noShake: true, quality, joinSteps: false });
show.settle(arena.session);
paint.settle(arena.session);

(globalThis as Record<string, unknown>).bodies = {
  /** `tiles` across the picture, its middle in tiles of the base. */
  draw(o: { hour?: number; turned?: number; load?: number; since?: number; charge?: number; fired?: number; left?: number; lean?: number }, tiles: number, x: number, y: number, times = 2) {
    if (o.hour !== undefined) hour = o.hour;
    if (o.turned !== undefined) turned = o.turned;
    power = { charge: o.charge ?? 0, since: o.fired ?? -1, left: o.left ?? 6 };
    show.camera.lean(o.lean ?? 80);

    for (let i = 0; i < times; i++) {
      Object.assign(show.camera, { width: innerWidth * devicePixelRatio, height: innerHeight * devicePixelRatio, view: tiles, x: deck.x + x, y: deck.y + y });
      paint.resize(show.camera.width, show.camera.height);
      show.handle([], arena.session);
      show.update(arena.session, 0.05);
      paint.draw(arena.session, NO_SIGNS, 0.05);
    }
  },
  ready: () => paint.counts().bakedMB > 5,
  counts: () => paint.counts(),
  triangles: () => made,
  places: PLACES,
};
