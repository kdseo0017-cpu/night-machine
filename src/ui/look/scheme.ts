/**
 * How strong the colours and the light of the base are. The game's look is `pale` (director, 2026-12-23). The schemes it
 * was chosen from are a table each and stay for comparison: the address of the page picks one, #look=now, tones or areas.
 *
 * There is one way for all of them: every colour a thing was built with goes through `dye`, which keeps how light or dark
 * it is and draws its hue toward the tone the scheme's table gives that thing. The models themselves stay as they are.
 * Models whose shape the director chose take their paints through `dyed` while they are built (models/kit/kit.js).
 * Otters, monsters, the status lights and everything that glows are never touched. [Claude, for testing]
 */
import * as THREE from 'three';
import { DARK, DAY, KEEP, LAMPS, NIGHT, ROOM, type LampDef, type Tier } from './tiers';

export type SchemeId = 'now' | 'tones' | 'areas' | 'pale';

/** What a part of the base is for. */
export type Area = 'hall' | 'sleep' | 'store' | 'work' | 'guard' | 'grow' | 'cook' | 'heal' | 'study';

/** How a paint changes: drawn to `tone` by the share `pull` (1 = its own hue is gone), its lightness times `light`. */
interface Rule {
  tone: string;
  pull: number;
  light?: number;
}

export interface SchemeLight {
  /** The heart on a base `from` tiles wide or smaller: shares of the light it throws and of its own glow; `full` = the width at which it has all of both. */
  heart: { light: number; glow: number; from: number; full: number };
  /** The light outside. */
  tiers: { night: Tier; day: Tier; dark: Tier };
  /** The dark era: how many tiles from the hull the dark begins to eat the ground, and where nothing is left of it. */
  eat: readonly [number, number];
  /** The rooms' warm light, at full power and starved of it, and how bright the strip itself glows with it. */
  warm: THREE.Color;
  deep: THREE.Color;
  strip: number;
  /** How bright the power lines glow under current. */
  line: number;
  /** The status light of a gun that is awake and well (colour, how strongly it glows), or as its model has it. */
  gun: { color: THREE.Color; glow: number } | null;
  /** Lenses and screens that glow less than their models have them: a share of their light, and of their own hue. */
  shine: Record<string, { light: number; hue: number }>;
  /** The rooms while the lever is down: colour, pools along the walls, light everywhere, how narrow the pools are, the strip. */
  emergency: { color: THREE.Color; lamp: number; fill: number; narrow: number; strip: number };
  /** The low light on the hull while the lever is down. */
  keep: { color: THREE.Color; light: number; floor: number };
  /** The headlights: by night, in the dark era, how high they sit, where they meet the ground, and whether the dark era lets their light through. */
  head: { night: LampDef; dark: LampDef; aim: { up: number; ahead: number; out: number }; through: number };
}

interface Scheme {
  /** What each kind of thing is drawn to; `rest` is for all others, null leaves them alone. */
  rest: Rule | null;
  areas: Partial<Record<Area, Rule>>;
  /** Things that need a rule of their own, by the name of the model. */
  things: Record<string, Rule>;
  /** Small parts that keep a colour: the paint they were built with, and what it becomes. `x@0.7` = that paint, toned to 0.7. */
  marks: Record<string, string>;
  /** Things whose small parts get no colour, either. */
  unmarked: readonly string[];
  /** Two plates of the floor for each area; an area without its own takes the hall's. */
  floors: Partial<Record<Area, readonly [string, string]>> & { hall: readonly [string, string] };
  /** The ochre of the firing steps, or the steel they were built with. */
  ochreSteps: boolean;
  light: SchemeLight;
}

const NOW_LIGHT: SchemeLight = {
  heart: { light: 1, glow: 1, from: 9, full: 9 },
  tiers: { night: NIGHT, day: DAY, dark: DARK },
  eat: [0.8, 4.6],
  warm: ROOM.warm,
  deep: ROOM.deep,
  strip: ROOM.stripWarm,
  line: 1,
  gun: null,
  shine: {},
  emergency: { color: ROOM.emergency, lamp: ROOM.emergencyLamp, fill: ROOM.emergencyFill, narrow: ROOM.emergencyNarrow, strip: ROOM.stripEmergency },
  keep: { color: KEEP.color, light: KEEP.light, floor: KEEP.floor },
  head: { night: LAMPS.headNight, dark: LAMPS.headDark, aim: { up: 0.62, ahead: 5.2, out: 0.9 }, through: 0 },
};

const C = (hex: string): THREE.Color => new THREE.Color(hex);
/** Like those of a car: two long wedges of white light on the ground, straight from the bumper, no shaft in the air. */
const CAR: LampDef = { color: C('#d0d9f2'), intensity: 5, angle: 0.34, penumbra: 1, range: 8, air: 0, low: true };
/** The same light for all three quieter schemes. */
const CALM_LIGHT: SchemeLight = {
  heart: { light: 0.36, glow: 0.32, from: 9, full: 21 },
  // No even glow round the hull. The little that is left shows only where a breach lets the light out.
  tiers: { night: { ...NIGHT, spill: 0.1 }, day: DAY, dark: { ...DARK, spill: 0.05, hemiSky: C('#a9adb4') } },
  eat: [-0.4, 0.1],
  warm: C('#ffd8b0'),
  deep: C('#ffb27a'),
  strip: 0.7,
  line: 0.2,
  gun: { color: C('#e2d3bb'), glow: 0.55 },
  shine: { turret: { light: 0.22, hue: 1 }, research: { light: 0.3, hue: 0.3 } },
  emergency: { color: C('#d0c7ba'), lamp: 7, fill: 0.36, narrow: 0.5, strip: 0.55 },
  keep: { color: C('#c3bfb9'), light: 0.62, floor: 0.3 },
  head: { night: CAR, dark: CAR, aim: { up: 0.62, ahead: 6, out: 0 }, through: 1 },
};

const HALL = ['#827d77', '#79746e'] as const;

const SCHEMES: Record<SchemeId, Scheme> = {
  now: { rest: null, areas: {}, things: {}, marks: {}, unmarked: [], floors: { hall: HALL }, ochreSteps: true, light: NOW_LIGHT },

  /** (a) One family of warm grey-brown tones. Colour is left to otters, crops, status lights and the core, and to one small mark a thing. */
  tones: {
    rest: { tone: '#8f8578', pull: 0.92 },
    areas: { grow: { tone: '#8f8578', pull: 0.75 } },
    things: {
      // Dark on the pale wall, as they must be found there.
      turret: { tone: '#8f8a82', pull: 0.95, light: 0.7 },
      mortar: { tone: '#8f8a82', pull: 0.95, light: 0.76 },
      flame: { tone: '#8f8a82', pull: 0.95, light: 0.72 },
      goods: { tone: '#8f8a82', pull: 0.5 },
    },
    marks: { '#e6aa1f': '#c99a3e', '#e9ae22@0.7': '#c99a3e' },
    unmarked: ['heart', 'drill'],
    floors: { hall: ['#7d7a76', '#76736f'] },
    ochreSteps: false,
    light: CALM_LIGHT,
  },

  /** (b) One tone for each area, all close to each other: on the floor of a room that serves one end, and on what stands there. */
  areas: {
    rest: { tone: '#8a8681', pull: 0.9 },
    areas: {
      sleep: { tone: '#838d98', pull: 0.95 },
      store: { tone: '#998b6e', pull: 0.95 },
      work: { tone: '#958a7e', pull: 0.95 },
      guard: { tone: '#899079', pull: 0.95 },
      grow: { tone: '#839275', pull: 0.85 },
      cook: { tone: '#988979', pull: 0.95 },
      heal: { tone: '#7e918f', pull: 0.95 },
      study: { tone: '#8e8a96', pull: 0.95 },
    },
    things: {
      turret: { tone: '#868c76', pull: 0.92, light: 0.72 },
      goods: { tone: '#8f8a82', pull: 0.5 },
    },
    marks: {},
    unmarked: [],
    floors: {
      hall: ['#7d7a76', '#76736f'], sleep: ['#727a82', '#6c747c'], store: ['#827861', '#7d725c'], work: ['#80776e', '#7a7168'],
      guard: ['#767b6a', '#717664'], grow: ['#727d67', '#6c7861'], cook: ['#82776a', '#7c7164'], heal: ['#6e7c7b', '#687675'], study: ['#7a7780', '#74717a'],
    },
    ochreSteps: false,
    light: CALM_LIGHT,
  },

  /** (c) The colours the models were built with, half as strong everywhere; the loudest (blankets, the ochre of the steps) a little less still. */
  pale: {
    rest: { tone: '#8a8680', pull: 0.52, light: 1.05 },
    areas: {},
    things: {
      goods: { tone: '#8a8680', pull: 0.42 },
      bed: { tone: '#8a8680', pull: 0.62, light: 1.05 },
      step: { tone: '#8a8680', pull: 0.66, light: 1.05 },
      floor: { tone: '#8a8680', pull: 0.75 },
    },
    marks: {},
    unmarked: [],
    floors: { hall: ['#827f7a', '#7a7773'] },
    ochreSteps: true,
    light: CALM_LIGHT,
  },
};

const chosen = (): SchemeId => {
  const found = typeof location === 'undefined' ? null : /[#&]look=(\w+)(?:&|$)/.exec(location.hash);
  return found && found[1] !== undefined && found[1] in SCHEMES ? (found[1] as SchemeId) : 'pale';
};
/** The scheme of this page. */
export const scheme: Scheme = SCHEMES[chosen()];

/** Which area a model belongs to, by its name. What is not here follows the hall. */
const AREA_OF: Record<string, Area> = {
  bed: 'sleep',
  rack: 'store', freezer: 'store',
  drill: 'work', smelter: 'work', refinery: 'work', workbench: 'work',
  combatRack: 'guard', turret: 'guard', mortar: 'guard', flame: 'guard', door: 'guard',
  stove: 'cook',
  hospital: 'heal',
  research: 'study',
};
/** Models that take no part: their colours mean something, or belong to what lives. */
const LEFT_ALONE = /^(otter|monster|shelled|mushroom|potato|fiberwood)/;

// ---- colour, in a space where the same step looks equally large everywhere (OKLab)

type Lab = [number, number, number];
export function toLab(r: number, g: number, b: number): Lab {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
export function fromLab([L, a, b]: Lab): [number, number, number] {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const c = (v: number): number => Math.max(0, v);
  return [c(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), c(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), c(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)];
}

function apply({ tone, pull, light = 1 }: Rule, r: number, g: number, b: number): [number, number, number] {
  const [L, u, v] = toLab(r, g, b);
  const t = _c.set(tone);
  const [tl, tu, tv] = toLab(t.r, t.g, t.b);
  const k = L / tl;
  const to = L * light;
  return fromLab([to, (u + (tu * k - u) * pull) * light, (v + (tv * k - v) * pull) * light]);
}
const _c = new THREE.Color();

const kindOf = (name: string): string => name.replace(/(Wreck|\d|:.*)$/, '');
function ruleOf(name: string): Rule | null {
  const kind = kindOf(name);
  return scheme.things[kind] ?? scheme.areas[AREA_OF[kind] ?? 'hall'] ?? scheme.rest;
}

const marks = Object.entries(scheme.marks).map(([key, to]) => {
  const [hex = '', k] = key.split('@');
  return { from: new THREE.Color(hex), k: k === undefined ? null : Number(k), to: new THREE.Color(to) };
});
/** A small part that keeps a colour: its paint is one of the scheme's marks, or a lighter or darker tone of it. */
function markOf(r: number, g: number, b: number): [number, number, number] | null {
  for (const { from, k, to } of marks) {
    const s = r / from.r;
    if (Math.abs(g / from.g - s) > 0.01 * s || Math.abs(b / from.b - s) > 0.02 * s) continue;
    if (k !== null && Math.abs(s - k) > 0.02) continue;
    const by = k === null ? s : 1;
    return [to.r * by, to.g * by, to.b * by];
  }
  return null;
}

/** One colour of a thing in this scheme; `name` = the model's. */
export function dyed(name: string, r: number, g: number, b: number): [number, number, number] {
  if (LEFT_ALONE.test(name)) return [r, g, b];
  const mark = scheme.unmarked.includes(kindOf(name)) ? null : markOf(r, g, b);
  if (mark) return mark;
  const rule = ruleOf(name);
  return rule ? apply(rule, r, g, b) : [r, g, b];
}

/** Gives a model that has just been built the colours of the scheme. What glows (but for the scheme's `shine`) and what takes a colour per copy is left alone. */
export function dye(name: string, geometry: THREE.BufferGeometry): void {
  if (scheme.rest === null || LEFT_ALONE.test(name)) return;
  const paint = geometry.getAttribute('color');
  const mat = geometry.getAttribute('aMat');
  const shine = scheme.light.shine[kindOf(name)];
  const seen = new Map<string, [number, number, number]>();
  // Neighbours mostly share a colour: it is looked up only where it changes.
  let last: [number, number, number] | null = null;
  let [lastR, lastG, lastB] = [0, 0, 0];
  for (let i = 0; i < paint.count; i++) {
    const glows = mat ? mat.getZ(i) : 0;
    const r = paint.getX(i);
    const g = paint.getY(i);
    const b = paint.getZ(i);
    if (glows > 0.5) {
      // The first channel is the status light.
      if (!shine || glows < 1.5) continue;
      const grey = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      paint.setXYZ(i, ...([r, g, b].map((v) => (grey + (v - grey) * shine.hue) * shine.light) as [number, number, number]));
      continue;
    }
    if (mat && mat.itemSize > 3 && mat.getW(i) > 0.5) continue;
    if (!last || r !== lastR || g !== lastG || b !== lastB) {
      const key = `${r},${g},${b}`;
      last = seen.get(key) ?? null;
      if (!last) seen.set(key, (last = dyed(name, r, g, b)));
      [lastR, lastG, lastB] = [r, g, b];
    }
    paint.setXYZ(i, last[0], last[1], last[2]);
  }
  paint.needsUpdate = true;
}

/** Shares of the light the heart throws and of its own glow, on a base this wide. */
export function heartShare(size: number): { light: number; glow: number } {
  const { light, glow, from, full } = scheme.light.heart;
  const k = size >= full ? 1 : Math.max(0, (size - from) / (full - from));
  return { light: light + (1 - light) * k, glow: glow + (1 - glow) * k };
}

/** The area a thing of the game stands for, by def id. */
const AREA_FLOOR: Record<string, Area> = { bed: 'sleep', materialRack: 'store', drill: 'work', smelter: 'work', fuelTank: 'work', gearRack: 'guard' };
export interface Placed {
  def: string;
  x: number;
  y: number;
  w: number;
  h: number;
}
/**
 * The area of every tile in the box around the deck, by `x + y * w`. A room is what walls and doors close in, and has one floor: if
 * its things stand for one area it is that area's, else (as in a small base that is all one room) the hall's.
 */
export function areasOf(box: { x: number; y: number; w: number; h: number }, open: (x: number, y: number) => boolean, things: readonly Placed[]): Area[] {
  const { x: x0, y: y0, w, h } = box;
  const room = new Array<number>(w * h).fill(-1);
  const found: Set<Area>[] = [];
  const inside = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h && open(x0 + x, y0 + y);
  for (let start = 0; start < room.length; start++) {
    if (room[start] !== -1 || !inside(start % w, Math.floor(start / w))) continue;
    const todo = [start];
    room[start] = found.length;
    for (let at = todo.pop(); at !== undefined; at = todo.pop()) {
      const x = at % w;
      const y = Math.floor(at / w);
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const) {
        if (!inside(nx, ny) || room[nx + ny * w] !== -1) continue;
        room[nx + ny * w] = found.length;
        todo.push(nx + ny * w);
      }
    }
    found.push(new Set());
  }
  for (const t of things) {
    const area = AREA_FLOOR[t.def];
    if (area && inside(t.x - x0, t.y - y0)) found[room[t.x - x0 + (t.y - y0) * w] as number]?.add(area);
  }
  return room.map((n) => (found[n]?.size === 1 ? ([...(found[n] as Set<Area>)][0] as Area) : 'hall'));
}
export const floorOf = (area: Area): readonly [string, string] => scheme.floors[area] ?? scheme.floors.hall;
