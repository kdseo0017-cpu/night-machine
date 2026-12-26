/** How the game's things read in the words of the models: one entry per thing. */
import * as THREE from 'three';
import {
  autocannon as autocannonModel, bed as bedModel, combatRack, door as doorModel, ladder, stepDoors, fiberwood as fiberwoodModel, freezer, fuelTank as tankModel, goods, handdrill as handdrillModel, heart as heartModel, heart2 as heart2Model, hospital as hospitalModel, lever as leverModel,
  flame as flameModel, monster as monsterModel, shelled as shelledModel, spent as spentModel, mortar as mortarModel, mushroom as mushroomModel, otter as otterModel, piece, pebbleBoard as boardModel, potato as potatoModel, rack, refinery as refineryModel, research as researchModel, rig as rigModel, smelter as smelterModel, stack, step, stove as stoveModel, turret as turretModel, vein as veinModel, lode as lodeModel, bunker as bunkerModel,
  wall as wallModel, workbench as workbenchModel, type Rig, type Words,
} from '../models';
import { STEP_H, WALL_H } from '../dims';
import { scheme } from '../scheme';
import type { KitState, KitThing, Lamp } from './types';

const nothing = (): void => {};
const _v = new THREE.Vector3();
const _n = new THREE.Vector3();

// ---- the wall and what stands on it

/** Share of the hull's cold night light that broken stone and iron take. [Claude, for testing] */
export const RUINS = 2.4;

/** Four stages of cracks in the game, three in the models. */
export const HURT = [0, 1, 2, 2, 3, 'wreck'] as const;

/** One block by itself, for plans; the wall that stands is laid in ../walls.ts. */
export const wall: KitThing = { height: WALL_H, model: wallModel, painted: true, rock: 'rock', say: nothing };

export const door: KitThing = {
  height: 0.95,
  model: doorModel,
  painted: true,
  rock: 'rock',
  keep: 2.6,
  ruins: RUINS,
  say(s, w, { stage }) {
    w.hurt = HURT[stage] ?? 0;
    w.open = s.open;
    w.lock = s.locked;
  },
};

/** The higher steps of the wall and their doors. The wall itself is laid by walls.ts; these single blocks are for the buttons. */
export const [boundWall, concreteWall] = ladder.blocks.map((model): KitThing => ({ ...wall, model })) as [KitThing, KitThing];
export const [boundDoor, concreteDoor] = stepDoors.slice(1).map((model): KitThing => ({ ...door, model })) as [KitThing, KitThing];

const gun = (s: KitState, w: Words, { stage }: { stage: number }): void => {
  w.mode = s.off ? 'nopower' : 'on';
  w.wake = s.awake;
  w.since = s.fired;
  w.shot = s.shots;
  w.heat = s.heat;
  w.slack = s.slack;
  w.lit = s.busy;
  w.full = s.full;
  w.hurt = stage === 5 ? 'wreck' : 0;
  if (Number.isNaN(s.lamp)) delete w.beam;
  else w.beam = s.lamp;
};
export const turret: KitThing = { height: 0.55, model: turretModel, painted: true, ruins: RUINS, edge: true, say: gun };
const lampOf = ({ lamp }: { lamp: { ahead: number; side: number; up: number } }): Lamp => ({ ahead: lamp.ahead, left: -lamp.side, up: lamp.up });
/** Where the turret's searchlight sits, from its middle. */
export const LAMP_AT = lampOf(turretModel.PLAN);
/** The regular turret of the demo: a rotary gun on four walls. Its steel is matt, so its edges take no cold light [director 2026-12-26]. */
export const autocannon: KitThing = {
  height: 1.3,
  model: autocannonModel,
  painted: true,
  ruins: RUINS,
  lamp: lampOf(autocannonModel.PLAN),
  stream: autocannonModel.PLAN,
  say(s, w, o) {
    gun(s, w, o);
    w.out = s.out;
    w.spin = s.spin;
    w.fallen = s.fallen;
    w.rise = s.rise;
    w.dark = s.dark;
  },
};
/** It leans to where it aims and never turns. */
export const mortar: KitThing = {
  height: 0.62,
  model: mortarModel,
  painted: true,
  ruins: RUINS,
  edge: true,
  say(s, w, o) {
    gun(s, w, o);
    w.yaw = 0;
  },
};

/** The flame projector: it aims with its whole housing. */
export const flame: KitThing = { height: 0.5, model: flameModel, painted: true, ruins: RUINS, edge: true, pilot: flameModel.PLAN.pilot, say: gun };

// ---- on the deck

/** The ochre that the plain picture and the build bar give a firing step: grey steel is lost on the grey floor. [Claude, for testing] */
const STEP_COLOR = new THREE.Color('#c4902f');
export const ochre = (rig: Rig): void => {
  if (!scheme.ochreSteps) return;
  const paint = rig.geometry.getAttribute('color');
  for (let i = 0; i < paint.count; i++) {
    // As light as it was, but no lighter than the ochre itself.
    const k = Math.min(1, (0.2126 * paint.getX(i) + 0.7152 * paint.getY(i) + 0.0722 * paint.getZ(i)) / 0.2);
    paint.setXYZ(i, STEP_COLOR.r * k, STEP_COLOR.g * k, STEP_COLOR.b * k);
  }
};
export const firingStep: KitThing = { height: STEP_H, model: step, say: nothing, made: ochre };

/** Stage 5 is a wreck, as with everything that can break. */
const broken = (w: Words, stage: number): void => {
  w.hurt = stage === 5 ? 1 : 0;
};

const LID_TOP = 0.51;
const lid = (s: KitState, w: Words, { stage }: { stage: number }): void => {
  w.open = s.open;
  w.opened = s.opened;
  w.joins = s.joins ?? undefined;
  broken(w, stage);
};
export const materialRack: KitThing = { height: 0.52, top: LID_TOP, lidded: true, model: rack, painted: true, shelves: rack.shelves, say: lid };
export const freezerRack: KitThing = {
  height: 0.52,
  top: LID_TOP,
  lidded: true,
  model: freezer,
  painted: true,
  shelves: freezer.shelves,
  say(s, w, o) {
    lid(s, w, o);
    w.mode = s.off ? 'nopower' : 'work';
    w.warm = s.warm;
  },
  air: freezer.air,
};

export const gearRack: KitThing = {
  height: 0.6,
  top: 0.56,
  model: combatRack,
  painted: true,
  say(s, w) {
    w.uses = s.boxes;
  },
};

export const bed: KitThing = {
  height: 0.42,
  model: bedModel,
  painted: true,
  say(s, w, { stage }) {
    w.used = s.used;
    broken(w, stage);
  },
};
export const hospital: KitThing = {
  height: 0.53,
  model: hospitalModel,
  painted: true,
  say(s, w, { stage }) {
    w.used = s.used;
    w.mode = s.off ? 'nopower' : 'idle';
    broken(w, stage);
  },
};

/** `off` = which of its parts have come off when so much of its next tier has been fitted. */
const generator = (model: KitThing['model'], height: number, off?: (fitted: number) => readonly string[]): KitThing => ({
  height,
  model,
  painted: true,
  say(s, w) {
    w.fuel = s.fuel;
    // At home its lids leave a slit, in battle they stand wide open.
    w.burn = 0.7 + 0.3 * s.drive;
    // The model is as bright as it was drawn on a base where the heart gives three quarters of its light.
    w.light = 1.3 * s.share;
    w.without = off?.(s.fitted);
  },
});
/** The generator at one of its tiers: the four posts, for the shadows of its light, and its eye, so far from its middle, over which the air is warm. */
export interface HeartLook {
  kit: KitThing;
  pillars: { at: number; half: number };
  eye: number;
  /** What of it lies on the tier before while otters fit it. */
  parts?: KitThing;
}
/** By tier, the first one first. This is the only place that knows which tier looks like what; the drawings are named in models/chosen.js. */
export const HEARTS: readonly HeartLook[] = [
  { kit: generator(heartModel, 1.05, heart2Model.off), pillars: { at: 1.2, half: 0.25 }, eye: heartModel.EYE_AT },
  {
    kit: generator(heart2Model, 1.2),
    pillars: { at: 1.2, half: 0.25 },
    eye: heart2Model.EYE_AT,
    parts: { height: 1.4, model: heart2Model.parts, painted: true, say: (s, w) => void (w.fitted = s.fitted) },
  },
];
export const heartOf = (tier: number): HeartLook => HEARTS[Math.min(tier, HEARTS.length) - 1] as HeartLook;
export const heart: KitThing = heartOf(1).kit;

const device = (s: KitState, w: Words): void => {
  w.mode = s.works ? 'work' : s.off ? 'nopower' : 'idle';
  w.fill = s.tray;
};

/** The smelter and the refinery stand in one steel cabinet; what they make lies in the tray in front. */
export const smelter: KitThing = {
  height: 0.77,
  model: smelterModel,
  painted: true,
  serve: 'reach',
  say(s, w, { stage }) {
    device(s, w);
    broken(w, stage);
  },
};
export const refinery: KitThing = {
  height: 0.77,
  model: refineryModel,
  painted: true,
  serve: 'reach',
  say(s, w, { stage }) {
    device(s, w);
    w.product = s.makes;
    broken(w, stage);
  },
};
/** Its level rises from left to right; a turned one has its left end below, so there it rises up the picture. */
export const fuelTank: KitThing = {
  height: 0.86,
  model: tankModel,
  painted: true,
  say(s, w, { stage }) {
    w.fill = s.fuel;
    broken(w, stage);
  },
};
/** What is worked at from its long side: 2 wide and 1 deep. */
const table = (model: KitThing['model'], height: number): KitThing => ({
  height,
  wide: true,
  model,
  painted: true,
  serve: 'reach',
  say(s, w, { stage }) {
    device(s, w);
    broken(w, stage);
  },
});
export const stove: KitThing = { ...table(stoveModel, 0.8), serve: 'cook' };
const bench = table(workbenchModel, 0.95);
export const workbench: KitThing = {
  ...bench,
  serve: 'craft',
  plate: [-0.06, 0.525, 0.06, Math.PI * 0.06],
  say(s, w, o) {
    bench.say(s, w, o);
    w.large = piece.KINDS.includes(s.makes);
  },
};
export const research: KitThing = { ...table(researchModel, 0.95), serve: 'study' };

// ---- to pass the time

/** A dish on the floor, with pebbles in it; the ones in play are in a paw or in the air. */
export const pebbleBoard: KitThing = {
  height: 0.1,
  model: boardModel,
  painted: true,
  say(s, w) {
    w.taken = s.taken;
  },
};
/** Empty cases that have piled up on a tile: `amount` = 0-3. */
export const spent: KitThing = {
  height: 0.1,
  model: spentModel,
  painted: true,
  say(s, w) {
    w.amount = s.amount;
  },
  made(rig) {
    rig.castShadow = false;
  },
};
export const pebble: KitThing = { height: 0.1, model: boardModel.pebble, painted: true, say: nothing };

// ---- the lever

/** The combat lever in its room: its bar lies on the far side at home and on the near one in battle. The player pulls the lever of the panel. */
export const lever: KitThing = {
  height: 0.44,
  model: leverModel,
  painted: true,
  say(s, w, { stage }) {
    w.down = s.pulled;
    broken(w, stage);
  },
};

// ---- crops: the three stand in one family

const crop = (model: KitThing['model'], height: number): KitThing => ({
  height,
  model,
  painted: true,
  say(s, w, { stage }) {
    w.grow = s.grow;
    w.wither = s.wither;
    w.mode = s.off ? 'nopower' : 'work';
    broken(w, stage);
  },
});
export const mushroom: KitThing = { ...crop(mushroomModel, 0.45), rock: 'soil', bare: true };
export const potato: KitThing = { ...crop(potatoModel, 0.45), bare: true };
export const fiberwood = crop(fiberwoodModel, 0.62);

// ---- outside: how each of them is put there is in ../outside.ts

/** It hangs on the hull: the edge of the hull is at its origin, and it looks out. */
export const rig: KitThing = {
  height: 1,
  model: rigModel,
  painted: true,
  reaches: 1.9,
  say(s, w) {
    device(s, w);
    w.down = s.lowered;
    w.run = s.pumped;
  },
};
/** Its origin is the middle between the paws, or the middle of the back. */
export const handdrill: KitThing = {
  height: 0.15,
  model: handdrillModel,
  painted: true,
  say(s, w) {
    w.hold = s.slung ? 'back' : 'paws';
    w.dig = s.digs;
  },
  air: handdrillModel.air,
};
/** One tile of the ground; `seed`, 0 to 1, is its own. */
const lies = (kind: 'rock' | 'ore' | 'shale', height: number): KitThing => ({
  height,
  model: veinModel,
  painted: true,
  say(s, w) {
    w.kind = kind;
    w.n = s.seed;
    w.amount = s.amount;
    w.joins = s.joins ?? undefined;
    // It is never turned: its neighbours are to the left and right on the map.
    w.yaw = 0;
  },
});
export const rock = lies('rock', 0.75);
export const oreVein = lies('ore', 0.06);
export const field = lies('shale', 0.05);
/** One tile of a great lode: also where it is dug out, as a trench. */
export const richVein: KitThing = { ...oreVein, height: 0.2, model: lodeModel };

/** The old bunker on the waste (docs/design/raids-screen.md, 6), 5 wide and 4 deep. Its door stands in front. */
export const bunker: KitThing = {
  height: 1.7,
  model: bunkerModel,
  painted: true,
  rock: 'rock',
  say(s, w) {
    w.open = s.open;
    w.yaw = 0;
  },
};

// ---- goods

export const goodsKit = (kind: string, height = 0.3): KitThing => ({
  height,
  model: goods,
  say(_s, w) {
    w.kind = kind;
  },
});

/** A gun before it stands on its wall; `amount` = how far it is put together. */
export const gunKit = (kind: string, height = 0.4): KitThing => ({
  height,
  model: piece,
  painted: true,
  large: true,
  say(s, w) {
    w.kind = kind;
    w.made = s.amount;
  },
});

/** A tile of floor full of one kind of goods, by `amount`. */
export const stackKit = (kind: string): KitThing => ({
  height: stack.topOf(kind, 1),
  model: stack,
  say(s, w) {
    w.kind = kind;
    w.n = s.seed;
    w.amount = s.amount;
  },
});

// ---- those who move

/** Which of the ten looks of the models the otters take, one after another. */
const FACES = [1, 2, 7, 3, 5, 8, 4, 0, 6, 9];

/** No two otters are in step: each is this much further on in its motions than the one before it. */
export const APART = 1.37;

export const otter: KitThing = {
  height: 0.95,
  model: otterModel,
  say(s, w) {
    const who = FACES[s.seed % FACES.length] as number;
    w.who = who;
    // The colour that the lists of the game give this otter.
    w.scarf = s.scarf;
    w.coat = s.coat;
    w.seed = s.seed * APART;
    w.act = s.motion;
    w.prev = s.before;
    w.mood = s.mood || undefined;
    w.mix = s.mix;
    w.step = s.walked;
    w.outfit = s.geared ? 'combat' : 'work';
    w.bandaged = s.bandaged;
    w.k = s.done;
    // The kick of the rifle, or how long ago it was struck.
    w.since = s.motion === 'hit' ? s.struck : s.fired;
  },
};

/** Seconds a striker takes from drawing back to the blow. */
export const WINDUP = 0.34;

const stony = (kinds: number) => (s: KitState, w: Words): void => {
  w.kind = s.seed % kinds;
  w.seed = s.seed;
  w.act = s.motion === 'idle' ? 'wait' : s.motion;
  w.speed = s.speed;
  w.since = s.motion === 'strike' ? (((WINDUP - s.left) % s.every) + s.every) % s.every : s.since;
  w.hit = s.struck;
  w.heat = s.heat;
  w.worn = s.worn;
};
export const monster: KitThing = {
  height: 0.55,
  shard: true,
  hot: true,
  model: monsterModel,
  say: stony(monsterModel.KINDS),
  gone: monsterModel.GONE,
  light: (id) => monsterModel.LIGHT[id % monsterModel.KINDS] ?? 1,
  // Red, as in the decision on the eyes; the models' own are amber.
  made: (rig) => {
    paintGlow(rig, 1, [2.4, 0.12, 0.04]);
    // A little larger: at the usual zoom the models' eyes are two pixels wide.
    eachGlow(rig, 1, (v, n) => v.addScaledVector(n, 0.016));
  },
  posed: (rig, s) => dimGlow(rig, 1, s.eyes),
};

const heavy = stony(shelledModel.KINDS);
/** How much larger than one tile's shape it is drawn: by its size it is told from a shard. [Claude, for testing] */
export const SHELLED = 1.22;
/** The one under a roof of thick plates. Its eyes have the red of the others already. */
export const shelled: KitThing = {
  height: 0.62,
  shard: true,
  hot: true,
  model: shelledModel,
  gone: shelledModel.GONE,
  light: (id) => shelledModel.LIGHT[id % shelledModel.KINDS] ?? 1,
  say(s, w) {
    heavy(s, w);
    w.scale = SHELLED * (typeof w.scale === 'number' ? w.scale : 1);
  },
  posed: (rig, s) => dimGlow(rig, 1, s.eyes),
};

/** Gives everything that glows in one channel another colour. */
function paintGlow(rig: Rig, channel: number, color: readonly [number, number, number]): void {
  const mat = rig.geometry.getAttribute('aMat');
  const paint = rig.geometry.getAttribute('color');
  for (let i = 0; i < mat.count; i++) if (Math.round(mat.getZ(i)) === channel) paint.setXYZ(i, ...color);
}

/** Moves the corners of what glows in one channel; `n` is the way each one faces. */
function eachGlow(rig: Rig, channel: number, move: (v: THREE.Vector3, n: THREE.Vector3) => void): void {
  const mat = rig.geometry.getAttribute('aMat');
  const place = rig.geometry.getAttribute('position');
  const face = rig.geometry.getAttribute('normal');
  for (let i = 0; i < mat.count; i++) {
    if (Math.round(mat.getZ(i)) !== channel) continue;
    move(_v.fromBufferAttribute(place, i), _n.fromBufferAttribute(face, i));
    place.setXYZ(i, _v.x, _v.y, _v.z);
  }
}

function dimGlow(rig: Rig, channel: number, k: number): void {
  const at = (rig.at * rig.width + rig.uniforms.uRigAt.value.x) * 4 + channel - 1;
  rig.data[at] = (rig.data[at] ?? 0) * k;
  rig.tex.needsUpdate = true;
}
