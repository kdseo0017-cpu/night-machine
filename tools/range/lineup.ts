/**
 * All guns in one row on one wall, in the game's own light and at one scale: to see how they look beside each other and whether
 * they can be told apart. Nobody fires. Each body is the present one of its own files. `node tools/range/lineup.mjs`
 */
import * as THREE from 'three';
import type { Guest } from '../../src/ui/look/fx';
import * as autocannon from '../../src/ui/look/models/kit/autocannon.js';
import * as pulse from '../../src/ui/look/models/kit/pulse.js';
import * as rockets from '../../src/ui/look/models/kit/rockets.js';
import * as thermite from '../../src/ui/look/models/kit/thermite.js';
import { flame, mortar, turret } from '../../src/ui/look/models/index.js';
import { LookPainter } from '../../src/ui/look/painter';
import { buildModel, litRig } from '../../src/ui/look/stamp';
import { WALL_H } from '../../src/ui/look/dims';
import { Show } from '../../src/ui/show';
import { NO_SIGNS } from '../../src/ui/signs';
import { Arena } from './arena';
import { buildGun, poseGun } from './rail/guns';

const N = -Math.PI / 2;
const WARM = new THREE.Color(1, 0.8, 0.5);
/** Tiles from the corner of the base; how wide and deep each stands on it. */
const PLACES = {
  rail: { at: [2, 1.5], w: 2, h: 3 }, rockets: { at: [5, 1.5], w: 2, h: 3 }, thermite: { at: [8, 1], w: 2, h: 2 }, autocannon: { at: [11, 1], w: 2, h: 2 },
  pulse: { at: [13.5, 0.5], w: 1, h: 1 }, turret: { at: [14.5, 0.5], w: 1, h: 1 }, flame: { at: [15.5, 0.5], w: 1, h: 1 }, mortar: { at: [16.5, 0.5], w: 1, h: 1 },
} as const;
type Id = keyof typeof PLACES;
let hour = 12;
/** 0 = at rest, 1 = awake: lifted, loaded and alight, a moment before it fires. */
let lit = 0;

const show = new Show(() => {}, () => {});
const paint = new LookPainter(document.getElementById('view') as HTMLElement, show, 'high', () => location.reload());
show.cues = paint.cues;
const block: [number, number][] = [];
for (const { at: [x, y], w, h } of Object.values(PLACES)) for (let i = 0; i < w; i++) for (let k = 0; k < h; k++) block.push([x - w / 2 + i, y - h / 2 + k]);
const arena = new Arena({
  modules: [{ x: 9, y: 0, closed: true }], blocks: block, quiet: true, turrets: [], lamps: [], mortars: [], flames: [], shells: 0, steps: [], waves: [], crowd: 0, from: ['n'],
  room: [{ def: 'heart', x: 3, y: 4, turned: false }, { def: 'smelter', x: 6, y: 5, turned: false }, { def: 'materialRack', x: 10, y: 5, turned: false }, { def: 'materialRack', x: 13, y: 5, turned: false }],
}, () => hour);
arena.launching = false;
const { deck } = arena.session.board().b;

paint.invite((stage): Guest => {
  const edge = (rig: Parameters<typeof litRig>[0]) => litRig(rig, { edge: true });
  const great = { autocannon: buildModel(() => autocannon.build({ cap: 1 }), edge), rockets: buildModel(() => rockets.build({ cap: 1 }), edge), thermite: buildModel(() => thermite.build({ cap: 1 }), edge) };
  const one = { rail: buildModel(() => buildGun(), edge), pulse: buildModel(() => pulse.build({ cap: 1 }), edge), turret: buildModel(() => turret.build({ cap: 1 })), flame: buildModel(() => flame.build({ cap: 1 })), mortar: buildModel(() => mortar.build({ cap: 1 })) };
  const all = [...Object.values(great), ...Object.values(one)];
  for (const set of all) stage.scene.add(set);
  const x = (id: Id): number => deck.x + PLACES[id].at[0], z = (id: Id): number => deck.y + PLACES[id].at[1];
  const from: [number, number, number] = [0, 0, 0], to: [number, number, number] = [0, 0, 0];
  return {
    update: () => {}, over: () => false, dispose: () => {}, ready: true,
    // As fx/thermite.ts lights it while its charge burns.
    light(rig) {
      if (lit > 0) rig.flash(x('thermite') + thermite.PLAN.lid[2], WALL_H + thermite.PLAN.lid[1] + 0.5, z('thermite') - thermite.PLAN.lid[0], 2.8, WARM, 3 * lit);
    },
    draw(_, { sun }) {
      const dark = 1 - sun, at = (id: Id) => ({ x: x(id), y: WALL_H, z: z(id), yaw: -N });
      for (const set of all) set.begin();
      autocannon.pose(great.autocannon, { ...at('autocannon'), out: N, aim: N, wake: 1, lit: 0.6 + 0.4 * lit, spin: 0, kick: 0, fed: 0, heat: 0.4 * lit, dark }, 0);
      thermite.pose(great.thermite, { ...at('thermite'), aim: 0, dark, load: lit ? 0.92 : 0.2, since: -1, cools: 99, fuel: 1, slag: 2, now: 0, power: 1 });
      const body = rockets.pose(great.rockets, { ...at('rockets'), aim: 0, up: lit, out: 0, ready: 1, dark, kick: [0, 0] });
      for (const { part, at: a, way, size, long } of rockets.SEATS) {
        body.spot(from, part, ...a);
        body.spot(to, part, a[0] + way[0], a[1] + way[1], a[2] + way[2]);
        const [dx, dy, dz] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
        rockets.poseRocket(great.rockets, { x: from[0], y: from[1], z: from[2], yaw: -Math.atan2(dz, dx), roll: Math.atan2(dy, Math.hypot(dx, dz)), scale: size, long });
      }
      poseGun(one.rail, { ...at('rail'), turn: 0, charge: 0.85 * lit, since: -1, left: 6, dark });
      pulse.pose(one.pulse, { x: x('pulse'), y: WALL_H, z: z('pulse'), out: N, aim: N, lit: [lit, lit, lit], hot: 0.18, chip: 1, charge: 1, kick: 0, lamp: dark });
      for (const [id, kit] of [['turret', turret], ['flame', flame], ['mortar', mortar]] as const) kit.pose(one[id], { x: x(id), y: WALL_H, z: z(id), aim: N, wake: 1, lit: 1 } as never, 0);
      for (const set of all) set.end();
    },
  };
});
paint.options({ calmFlash: false, noShake: true, quality: 'high', joinSteps: false });
show.settle(arena.session);
paint.settle(arena.session);

(globalThis as Record<string, unknown>).lineup = {
  /** `tiles` from the top to the bottom of the picture, its middle in tiles of the base. */
  draw(o: { hour: number; lit: number }, tiles: number, x0: number, y0: number, times = 5) {
    ({ hour, lit } = o);
    for (let i = 0; i < times; i++) {
      Object.assign(show.camera, { width: innerWidth * devicePixelRatio, height: innerHeight * devicePixelRatio, view: tiles, x: deck.x + x0, y: deck.y + y0 });
      paint.resize(show.camera.width, show.camera.height);
      show.handle([], arena.session);
      show.update(arena.session, 0.05);
      for (const s of arena.session.board().b.objects) if (s.def === 'smelter') show.working.add(s.id);
      paint.draw(arena.session, NO_SIGNS, 0.05);
    }
  },
  ready: () => paint.counts().bakedMB > 5,
  places: PLACES,
};
