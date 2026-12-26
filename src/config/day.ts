/**
 * Numbers and content records of build 2, "the otters' day" (docs/design/otters-day.md, body-rooms-care.md and
 * work-goods-building.md, which name the source of every number). Tags as in ./battle.ts; without a tag a number is a
 * starting value of those documents [for testing].
 */

/** Columns of the work table, in the order in which they are looked at [director]. */
export const COLUMNS = ['care', 'cooking', 'construction', 'growing', 'mining', 'crafting', 'hauling', 'research'] as const;
export type Column = (typeof COLUMNS)[number];

/** first = ★, normal = ○, helping = ▽, never = ✕; in this order a click runs through them. */
export const MARKS = ['first', 'normal', 'helping', 'never'] as const;
export type Mark = (typeof MARKS)[number];

/** How hard an otter works: what multiplies its hunger. */
export type Effort = 'sleep' | 'rest' | 'light' | 'heavy';

export type Diet = 'normal' | 'sparing' | 'luxury';
export type Activity = 'normal' | 'overwork' | 'cure';
export type Shift = 'day' | 'night';

export interface FoodDef {
  nutrition: number;
  /** Hours until it is spoilt; null = it keeps for ever. */
  keeps: number | null;
  /** Memory an otter gets when it has finished a piece, or null. */
  memory: string | null;
  /** Eaten as it comes out of the ground, and only after everything that is cooked. */
  raw?: boolean;
  /** The project that has to be finished before it can be made; none if left out. */
  needs?: string;
}

export interface DietDef {
  /** A meal may start at this hunger or below, */
  startAt: number;
  /** and at least this many hours after the start of the last one. */
  gapHours: number;
  /** What it eats, the best first. */
  eats: string[];
  /** Eaten only when nothing of that is there, and never while somebody cooks. */
  fallback: string[];
  /** Already at this hunger it eats this dish, as long as it has no memory of the last one. */
  early?: { at: number; item: string };
  /** The project that has to be finished before an otter can be told to eat like this; none if left out. */
  needs?: string;
}

export interface CropDef {
  item: string;
  hours: number;
  yield: number;
  /** What the rack it grows in costs, and the time it takes to build. */
  cost: Record<string, number>;
  buildSeconds: number;
  sowSeconds: number;
  harvestSeconds: number;
  /** Home power, in kW, that a rack for it takes all the time. 0 = it grows without. */
  draw: number;
  /** Without that power it withers, at this share of the speed at which it grows. */
  wither: number;
  /** Pieces that are wanted aboard for each otter; the player can set a number of his own up to `cropMost`. */
  perOtter: number;
  /** The project that has to be finished before a rack for it can be planned; '' = none. */
  needs: string;
}

/** A use a room can have: only things with this tag count in it, and nothing else that counts may stand there. */
export interface RoomDef {
  tag: string;
  least: number;
  /** 0 = any number. */
  most: number;
  /** Work of `tag` devices in it is this much faster. */
  workFactor: number;
  /** Memory of a good sleep in it, or '' for the ordinary one. */
  sleepMemory: string;
  /** What it does for a patient in one of its beds: health an hour (instead of the bed's), its mood, and how fast that rises. */
  patients?: { healPerHour: number; mood: number; upPerHour: number };
}

export interface MoodStep {
  from: number;
  /** String key ending. */
  name: string;
  work: number;
  fireRate: number;
  /** Added to the hit chance. */
  hit: number;
}

export interface MemoryDef {
  mood: number;
  hours: number;
  /** Memories it takes the place of. */
  replaces: string[];
  /** While one of these lasts it is not remembered at all. */
  under?: string[];
}

/** How a product is ordered, beside what plans wait for: so many more and then none, until there are so many aboard, or without end [director 2026-12-25]. */
export type MakeWay = 'count' | 'stock' | 'endless';

export interface TargetDef {
  /** What a run starts with: the way, and the number for a stock. An order for so many starts at none. */
  way: MakeWay;
  amount: number;
  most: number;
  /** The small and the large step by which the player changes it. */
  steps: [number, number];
}

/** Something to do with nothing to do. */
export interface PastimeDef {
  /** At an outer wall, with another idle otter, beside the generator, playing at a board, watching a game, or anywhere. */
  at: 'wall' | 'mate' | 'generator' | 'board' | 'game' | 'floor';
  /** Sitting down: not in working hours, in a raid or on watch. */
  sits: boolean;
  /** Two of these near each other turn face to face. */
  meets: boolean;
  /** How often it is chosen, beside the others. */
  weight: number;
}

export interface DayConfig {
  hunger: {
    /** Points an hour at light work. */
    perHour: number;
    effort: Record<Effort, number>;
    /** Below this an otter is hungry. */
    low: number;
    /** It eats another piece while it is below this. */
    enough: number;
    /** While malnutrition fades, hunger falls this much faster. */
    recoveryFactor: number;
    /** Below this one that is down is fed. */
    feedBelow: number;
    biteSeconds: number;
  };
  malnutrition: {
    /** Hours from 0 to 1 at hunger 0, and back. */
    fillHours: number;
    fadeHours: number;
    /** From this share on: work and walking are slower, mood lower. */
    steps: { from: number; slower: number; mood: number }[];
    /** From here on hunger below `low` cuts everything off. */
    critical: number;
    upBelow: number;
  };
  rest: {
    perHour: number;
    bedPerHour: number;
    floorPerHour: number;
    low: number;
    /** To bed: at any free hour at this or below, in its bedtime below `bedtimeBelow`. */
    tired: number;
    bedtimeBelow: number;
  };
  exhaustion: {
    fillHours: number;
    /** Hours from 1 to 0: on its feet or asleep, and lying on rest cure or down. */
    fadeHours: number;
    cureHours: number;
    wornOutFrom: number;
    /** Slept off, and up again after going down, below this. */
    restedBelow: number;
    /** The word that it is overworking comes here, and is ready again below the second. */
    noticeFrom: number;
    noticeAgain: number;
  };
  overwork: { bed: number; wake: number; /** It gets up with at least this much rest. */ upRest: number };
  /** The night shift is the same day, this many hours later. */
  nightShift: number;
  diets: Record<Diet, DietDef>;
  mood: {
    start: number;
    upPerHour: number;
    downPerHour: number;
    /** Colony ticks between two steps of the drift. */
    stepTicks: number;
    steps: MoodStep[];
    memories: Record<string, MemoryDef>;
    /** Held as long as they are true. */
    tired: number;
    exhausted: number;
    hungry: number;
    starving: number;
    /** For each otter that is down, at most `downMost` of them. */
    down: number;
    downMost: number;
    /** A kill point for every such share of the raid. */
    killShare: number;
    killMost: number;
    /** The word about a very low mood, and when it is ready again. */
    low: number;
    lowAgain: number;
  };
  food: {
    /** Nutrition one otter needs a day. */
    perDay: number;
    /** Below this many days only the first of `plain` is cooked. */
    shortDays: number;
    crisisDays: number;
    crisisOverDays: number;
    greenDays: number;
    /** The dish that is cooked while food is short. */
    plain: string;
  };
  items: Record<string, FoodDef>;
  crops: Record<string, CropDef>;
  /** Harvested before it is ripe, or taken down with its rack, a crop gives this share of what it has grown of its harvest. */
  unripeShare: number;
  /** The most of a raw crop that the player can ask for. */
  cropMost: number;
  /** Raw food this fresh or less is eaten before raw food that is fresher. */
  oldRaw: number;
  rooms: Record<string, RoomDef>;
  sleep: { good: string; floor: string };
  /** Free time: after this many hours of it in one evening an otter gets the memory. */
  leisure: { hours: number; memory: string };
  /** What an otter does with nothing to do. */
  idle: {
    /** Seconds at one place. */
    stay: { from: number; to: number };
    /** Tiles within which two keep each other company. */
    near: number;
    pastimes: Record<string, PastimeDef>;
    /** Posts while the machine drives, the first one first: at the generator, on a firing step on the leading side, or round along the outer walls. */
    posts: { id: string; at: 'generator' | 'lead' | 'round' }[];
  };
  freezer: { warmHours: number; coldHours: number };
  /** Below this share of the power it asks for, a device counts as having none. */
  leastShare: number;
  /** One order per product for the whole base [director]. */
  targets: Record<string, TargetDef>;
  /** Work starts again below this share of the target [director, for testing]. */
  restartShare: number;
  /** To an ordinary meal or to bed an otter strolls at this share of its pace. */
  stroll: number;
  racks: {
    /** From rack to rack only at least this volume, or all of a kind, */
    least: number;
    /** and only this long after the last such move of any kind, and of the same kind. */
    waitSeconds: number;
    sameSeconds: number;
  };
  module: {
    /** Its deck; the walls it comes with are paid for one by one on top. */
    cost: Record<string, number>;
    /** What stands on its outer tiles when it is joined. */
    wall: string;
    /** What stands in the middle of its outer side when the machine would have no way out without it. */
    door: string;
    /** Work for the deck, */
    buildSeconds: number;
    /** and for each wall this share of what the wall takes by itself. */
    wallShare: number;
    /** Outside, monsters this near to an otter on the open part go for it. */
    noticeTiles: number;
  };
  /** The same thing taken up again this soon after it was dropped, more often than `most` in `seconds`, is a fault (tests); so are more than `starts` new things, the same two things begun `turns` times in turn within an hour and neither done, and `switches` changes of a device's power by the game within an hour, or places taken there by the same otter without a piece finished, and an otter that nobody gets up within `upHours`. */
  flutter: { againSeconds: number; seconds: number; most: number; starts: number; turns: number; switches: number; upHours: number };
}

export const dayNumbers: DayConfig = {
  hunger: {
    perHour: 6.25, // [director]
    effort: { sleep: 0.45, rest: 0.7, light: 1, heavy: 1.35 }, // [director]
    low: 15,
    enough: 80,
    recoveryFactor: 1.25, // [director]
    feedBelow: 50,
    biteSeconds: 7.5,
  },
  malnutrition: {
    fillHours: 72, // [director]
    fadeHours: 120, // [director]
    steps: [
      { from: 0.15, slower: 0.1, mood: 0 },
      { from: 0.4, slower: 0.25, mood: -8 },
      { from: 0.7, slower: 0.5, mood: -14 },
    ], // [director]
    critical: 0.4,
    upBelow: 0.7,
  },
  rest: { perHour: 5, bedPerHour: 12.5, floorPerHour: 8.75, low: 15, tired: 25, bedtimeBelow: 75 }, // [director]
  exhaustion: { fillHours: 12, fadeHours: 72, cureHours: 12, wornOutFrom: 0.85, restedBelow: 0.5, noticeFrom: 0.5, noticeAgain: 0.4 },
  overwork: { bed: 0, wake: 4, upRest: 25 }, // [director]
  nightShift: 12, // [director]
  diets: {
    normal: { startAt: 25, gapHours: 0, eats: ['fineMeal', 'simpleMeal'], fallback: ['preservedMeal', 'mushroom', 'potato'] },
    sparing: { startAt: 20, gapHours: 23, eats: ['simpleMeal', 'fineMeal', 'preservedMeal', 'mushroom', 'potato'], fallback: [] },
    luxury: { startAt: 25, gapHours: 0, eats: ['luxuryMeal', 'fineMeal', 'simpleMeal'], fallback: ['preservedMeal', 'mushroom', 'potato'], early: { at: 65, item: 'luxuryMeal' }, needs: 'growLights' },
  },
  mood: {
    start: 50,
    upPerHour: 12,
    downPerHour: 8,
    stepTicks: 60,
    steps: [
      { from: 0, name: 'listless', work: 0.7, fireRate: 0.8, hit: -0.08 },
      { from: 20, name: 'gloomy', work: 0.85, fireRate: 0.9, hit: 0 },
      { from: 40, name: 'calm', work: 1, fireRate: 1, hit: 0 },
      { from: 60, name: 'lively', work: 1.08, fireRate: 1.08, hit: 0 },
      { from: 80, name: 'thrilled', work: 1.15, fireRate: 1.15, hit: 0.05 },
    ], // [director]
    memories: {
      goodSleep: { mood: 5, hours: 18, replaces: ['bedroomSleep'] },
      bedroomSleep: { mood: 10, hours: 18, replaces: ['goodSleep'] },
      floorSleep: { mood: -4, hours: 18, replaces: [] },
      fineMeal: { mood: 5, hours: 24, replaces: [], under: ['luxuryMeal'] },
      luxuryMeal: { mood: 20, hours: 24, replaces: ['fineMeal'] },
      restfulEvening: { mood: 3, hours: 24, replaces: [] }, // less than a good sleep or a fine meal, and lasts to the next evening [Claude, for testing]
      rawFood: { mood: -4, hours: 24, replaces: [] },
      kills: { mood: 1, hours: 5, replaces: [] },
      victory: { mood: 12, hours: 24, replaces: ['kills'] },
    },
    tired: -4,
    exhausted: -12,
    hungry: -4,
    starving: -10,
    down: -8,
    downMost: 2,
    killShare: 0.2,
    killMost: 5,
    low: 20,
    lowAgain: 25,
  },
  food: { perDay: 150, shortDays: 2, crisisDays: 1, crisisOverDays: 1.2, greenDays: 3, plain: 'simpleMeal' },
  items: {
    luxuryMeal: { nutrition: 80, keeps: 72, memory: 'luxuryMeal', needs: 'growLights' },
    fineMeal: { nutrition: 80, keeps: 72, memory: 'fineMeal' },
    simpleMeal: { nutrition: 80, keeps: 72, memory: null },
    preservedMeal: { nutrition: 80, keeps: null, memory: null },
    mushroom: { nutrition: 30, keeps: 480, memory: 'rawFood', raw: true },
    potato: { nutrition: 30, keeps: 480, memory: 'rawFood', raw: true },
  }, // nutrition [director]
  crops: {
    // [director]; the rack [director 2026-12-25, for testing]
    mushroom: { item: 'mushroom', hours: 72, yield: 6, cost: { stone: 5 }, buildSeconds: 4, sowSeconds: 10, harvestSeconds: 10, draw: 0, wither: 0, perOtter: 8, needs: '' },
    // Hours, yield, draw, withering and limit of the design [for testing]; the steel of the lamps and the seconds [Claude, for testing].
    potato: { item: 'potato', hours: 96, yield: 5, cost: { stone: 5, steel: 5 }, buildSeconds: 4, sowSeconds: 10, harvestSeconds: 10, draw: 1, wither: 0.5, perOtter: 4, needs: 'growLights' },
  },
  // That it is less than has grown [director 2026-12-26]; how much [ops, for testing]: like what is taken down.
  unripeShare: 0.5,
  cropMost: 200,
  oldRaw: 0.2,
  rooms: {
    bedroom: { tag: 'bed', least: 1, most: 1, workFactor: 1, sleepMemory: 'bedroomSleep' },
    research: { tag: 'researchBench', least: 1, most: 0, workFactor: 1.25 /* [director] */, sleepMemory: '' },
    kitchen: { tag: 'stove', least: 1, most: 0, workFactor: 1.3, sleepMemory: '' },
    // Health [design, for testing]; mood [old game].
    sickRoom: { tag: 'hospital', least: 1, most: 0, workFactor: 1, sleepMemory: '', patients: { healPerHour: 16, mood: 6, upPerHour: 20 } },
  },
  sleep: { good: 'goodSleep', floor: 'floorSleep' },
  leisure: { hours: 2 /* [director] */, memory: 'restfulEvening' },
  idle: {
    // [Claude, for testing], what they do [director 2026-12-24]
    stay: { from: 20, to: 40 },
    near: 2,
    pastimes: {
      lookOut: { at: 'wall', sits: false, meets: false, weight: 3 },
      talk: { at: 'mate', sits: false, meets: true, weight: 4 },
      drink: { at: 'floor', sits: false, meets: true, weight: 2 },
      patGenerator: { at: 'generator', sits: false, meets: false, weight: 1 },
      cleanGun: { at: 'floor', sits: true, meets: true, weight: 2 },
      doze: { at: 'floor', sits: true, meets: false, weight: 2 },
      toss: { at: 'floor', sits: true, meets: false, weight: 1 },
      play: { at: 'board', sits: true, meets: false, weight: 24 },
      watchGame: { at: 'game', sits: false, meets: false, weight: 12 },
    },
    posts: [
      { id: 'stoke', at: 'generator' },
      { id: 'guard', at: 'lead' },
      { id: 'round', at: 'round' },
    ],
  },
  freezer: { warmHours: 5, coldHours: 1 }, // 5 h [director]
  leastShare: 0.25,
  targets: {
    // Starting values [Claude, for testing].
    steel: { way: 'stock', amount: 150, most: 999, steps: [10, 50] },
    // Off: a bench or a stove makes several things, and what of them is wanted is for the player to say [director
    // 2026-12-25]. What a plan waits for is made all the same. Turrets and components are ordered by number [director
    // 2026-12-25], what is used up from store until there is enough of it.
    component: { way: 'count', amount: 0, most: 999, steps: [1, 5] },
    turret: { way: 'count', amount: 0, most: 99, steps: [1, 5] },
    mortar: { way: 'count', amount: 0, most: 99, steps: [1, 5] },
    flame: { way: 'count', amount: 0, most: 99, steps: [1, 5] },
    autocannon: { way: 'count', amount: 0, most: 99, steps: [1, 5] },
    steelRound: { way: 'stock', amount: 0, most: 9900, steps: [100, 500] },
    explosiveShell: { way: 'stock', amount: 0, most: 990, steps: [5, 20] },
    // Enough for one flame turret [ops, for testing]: a first generator burns only the raw fuel that this is made of.
    chemfuel: { way: 'stock', amount: 20, most: 999, steps: [10, 50] },
    luxuryMeal: { way: 'stock', amount: 0, most: 99, steps: [1, 5] },
    fineMeal: { way: 'stock', amount: 0, most: 99, steps: [1, 5] },
    simpleMeal: { way: 'stock', amount: 0, most: 99, steps: [1, 5] },
  },
  restartShare: 0.8, // [director, for testing]
  stroll: 0.8,
  racks: { least: 25, waitSeconds: 1.5, sameSeconds: 6 },
  // Price and number [director]; it comes with its outer walls [trial, director 2026-12-23]; wallShare (so that its walls take 8 s each, as in the trial) and noticeTiles [Claude, for testing].
  module: { cost: { steel: 60 }, wall: 'wall', door: 'door', buildSeconds: 60, wallShare: 0.8, noticeTiles: 2 },
  flutter: { againSeconds: 1, seconds: 10, most: 3, starts: 20, turns: 4, switches: 4, upHours: 80 },
};
