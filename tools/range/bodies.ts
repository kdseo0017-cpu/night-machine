/**
 * The bodies of the great guns side by side, at rest, in the game's own light: to compare them, never to play. The thermite gun
 * stands there twice: as it is, and the body before it. `node tools/range/bodies.mjs`
 */
import * as THREE from 'three';
import type { Guest } from '../../src/ui/look/fx';
import * as autocannon from '../../src/ui/look/models/kit/autocannon.js';
import { flame } from '../../src/ui/look/models/index.js';
import * as thermite from '../../src/ui/look/models/kit/thermite.js';
import { LookPainter } from '../../src/ui/look/painter';
import { buildModel, litRig } from '../../src/ui/look/stamp';
import { WALL_H } from '../../src/ui/look/dims';
import { Show } from '../../src/ui/show';
import { NO_SIGNS } from '../../src/ui/signs';
import { Arena } from './arena';
import { buildGun, poseGun } from './rail-4';
import * as rockets from './rockets-4';
import * as before from './thermite-4';

type At = { x: number; y: number; z: number; yaw: number };
/** What the thermite gun does just now: the state of its pose, for the new one. */
type State = { load: number; since: number; cools: number; fuel: number; slag: number; now: number; power: number };
let state: State = { load: 0.5, since: -1, cools: 99, fuel: 1, slag: 0, now: 0, power: 1 };
/** Flame turrets between the great guns, with and without a window in the bottle: only when asked for; 'plain' = one, as it is in the game. */
let flames: boolean | 'plain' = false;
const FLAMES = { glass: [6.5, 0.5], blind: [9.5, 0.5] } as const;
let turned = 0;
let hour = 12;
const dark = (): number => (hour > 6 && hour < 19 ? 0 : 1);
const N = -Math.PI / 2;
const WARM = new THREE.Color(1, 0.8, 0.5);
const GUNS = ['autocannon', 'thermite', 'before', 'rockets', 'rail'] as const;
const PLACES: Record<(typeof GUNS)[number], readonly [number, number]> = { autocannon: [2, 1], thermite: [5, 1], before: [8, 1], rockets: [12, 1], rail: [16, 1] };

const view = document.getElementById('view') as HTMLElement;
const show = new Show(() => {}, () => {});
const quality = /light/.test(location.hash) ? 'light' : 'high';
const paint = new LookPainter(view, show, quality, () => location.reload());
show.cues = paint.cues;
const block: [number, number][] = [];
for (const [x, y] of Object.values(PLACES)) for (const dx of [-1, 0]) for (const dy of [-1, 0]) block.push([x + dx, y + dy]);
for (const id of ['rockets', 'rail'] as const) for (const dx of [-1, 0]) block.push([PLACES[id][0] + dx, 2]);
const arena = new Arena({
  modules: [{ x: 9, y: 0, closed: true }], blocks: block, quiet: true, turrets: [], lamps: [], mortars: [], flames: [], shells: 0, steps: [], waves: [], crowd: 0, from: ['n'],
  room: [{ def: 'heart', x: 3, y: 4, turned: false }, { def: 'smelter', x: 6, y: 3, turned: false }, { def: 'refinery', x: 8, y: 3, turned: false }, { def: 'materialRack', x: 7, y: 7, turned: false }, { def: 'materialRack', x: 11, y: 6, turned: false }, { def: 'materialRack', x: 11, y: 4, turned: false }], otters: [[5, 8]],
}, () => hour);
arena.launching = false;
const { deck } = arena.session.board().b;

let made: Record<string, number> = {};
paint.invite((stage): Guest => {
  const edge = (rig: Parameters<typeof litRig>[0]) => litRig(rig, { edge: true });
  const sets = { autocannon: buildModel(() => autocannon.build({ cap: 1 }), edge), rockets: buildModel(() => rockets.build({ cap: 1 }), edge), thermite: buildModel(() => thermite.build({ cap: 1 }), edge), before: buildModel(() => before.build({ cap: 1 }), (rig) => litRig(rig, {})) };
  const small = { glass: buildModel(() => (flame.build as (o: { cap: number; window?: boolean }) => ReturnType<typeof flame.build>)({ cap: 1, window: true })), blind: buildModel(() => flame.build({ cap: 1 })) };
  for (const set of Object.values(small)) stage.scene.add(set);
  const rail = buildModel(() => buildGun(), edge);
  for (const [name, set] of Object.entries(sets)) {
    set.name = name;
    stage.scene.add(set);
  }
  stage.scene.add(rail);
  const gun = (set: { rigs?: Record<string, { tri: number }> }): number => Object.values(set.rigs ?? {})[0]?.tri ?? 0;
  made = { thermite: gun(sets.thermite as never), before: gun(sets.before as never), autocannon: gun(sets.autocannon as never), rockets: gun(sets.rockets as never), rail: (rail as unknown as { tri: number }).tri };
  return {
    update: () => {},
    // As fx/thermite.ts lights it: the lid while the charge burns, the open throat, the lip.
    light(rig) {
      const { since, cools, load } = state;
      const [spot, k, reach] = since >= 0 && since < 0.4 ? [thermite.PLAN.mouth, 15 * Math.exp(-since / 0.16), 5] : since < 0 && thermite.burning(load) > 0 ? [thermite.PLAN.lid, 3 * thermite.burning(load) ** 1.6, 2.8] : [thermite.PLAN.lip, cools < 7 ? 0.6 * Math.exp(-cools / 4) : 0, 1.6];
      if (k > 0.01) for (const [i, id] of (['thermite', 'before'] as const).entries()) rig.flash(deck.x + PLACES[id][0] + Math.sin(turned) * spot[0], WALL_H + spot[1] + 0.5, deck.y + PLACES[id][1] - Math.cos(turned) * spot[0], reach, WARM, k, 810 + i);
    },
    over: () => false, dispose: () => {}, ready: true,
    draw() {
      const at = (id: keyof typeof PLACES): At => ({ x: deck.x + PLACES[id][0], y: WALL_H, z: deck.y + PLACES[id][1], yaw: -N });
      for (const set of Object.values(sets)) set.begin();
      autocannon.pose(sets.autocannon, { ...at('autocannon'), y: WALL_H + 0.01, out: N, aim: N + turned, wake: 1, lit: 0.6, spin: 0, kick: 0, fed: 0, heat: 0 }, 0);
      rockets.pose(sets.rockets, { ...at('rockets'), aim: -turned, up: 1, kick: 0, dark: dark() });
      thermite.pose(sets.thermite, { ...at('thermite'), aim: -turned, dark: dark(), ...state });
      before.pose(sets.before, { ...at('before'), aim: -turned, ...state });
      for (const set of Object.values(sets)) set.end();
      for (const [id, set] of Object.entries(small) as [keyof typeof FLAMES, typeof small.glass][]) {
        set.begin();
        if (flames === 'plain' ? id === 'blind' : flames) flame.pose(set, { x: deck.x + FLAMES[flames === 'plain' ? 'glass' : id][0], y: WALL_H, z: deck.y + FLAMES[id][1], aim: N + turned, wake: 1, fuel: state.fuel } as never, 0);
        set.end();
      }
      poseGun(rail, { ...at('rail'), turn: -turned, charge: 0, since: -1, dark: dark() });
    },
  };
});
paint.options({ calmFlash: false, noShake: true, quality, joinSteps: false });
show.settle(arena.session);
paint.settle(arena.session);

(globalThis as Record<string, unknown>).bodies = {
  /** `tiles` across the picture, its middle in tiles of the base. */
  draw(o: { hour?: number; turned?: number; flames?: boolean | 'plain' } & Partial<State>, tiles: number, x: number, y: number, times = 2) {
    if (o.hour !== undefined) hour = o.hour;
    if (o.turned !== undefined) turned = o.turned;
    flames = o.flames ?? false;
    for (const k of Object.keys(state) as (keyof State)[]) state[k] = o[k] ?? state[k];
    for (let i = 0; i < times; i++) {
      Object.assign(show.camera, { width: innerWidth * devicePixelRatio, height: innerHeight * devicePixelRatio, view: tiles, x: deck.x + x, y: deck.y + y });
      paint.resize(show.camera.width, show.camera.height);
      show.handle([], arena.session);
      show.update(arena.session, 0.05);
      // The smelter burns: at rest nothing may be taken for it.
      for (const s of arena.session.board().b.objects) if (s.def === 'smelter') show.working.add(s.id);
      paint.draw(arena.session, NO_SIGNS, 0.05);
    }
  },
  ready: () => paint.counts().bakedMB > 5,
  counts: () => paint.counts(),
  triangles: () => made,
  places: PLACES,
};
