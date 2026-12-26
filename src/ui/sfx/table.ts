/**
 * Every effect of the game, one entry each: what it is made of (a voice in code, or a file), how loud, how close
 * together, how many at once, and how it goes with distance, zoom and game speed. Everything asks for a sound by its id
 * (`Sound.play`), so one can be changed here alone. All numbers [Claude, for testing], for the director's ear.
 */
import type { EffectVoice } from './voices';

/** What matters most when much sounds at once, first to last [ops 2026-12-26]: what comes later steps back for what comes before. */
export const RANKS = ['down', 'break', 'signal', 'hand', 'weapon', 'work'] as const;
export type Rank = (typeof RANKS)[number];

/** How far those after it step back while something of this rank sounds, and for how many seconds. */
export const STEP_BACK: Partial<Record<Rank, { to: number; seconds: number }>> = {
  down: { to: 0.35, seconds: 0.8 },
  break: { to: 0.45, seconds: 0.7 },
  signal: { to: 0.6, seconds: 0.9 },
  hand: { to: 0.75, seconds: 0.07 },
};

export interface Effect {
  /** Made in code (`voices.ts`), or a file, a `data:` address built into the page; every file is in docs/design/audio-sources.md. */
  from: { voice: EffectVoice; takes: number } | { file: string };
  /** Seconds of the recording. */
  seconds: number;
  /** Loudness of its loudest twentieth of a second (root mean square, the deep counted less, as the ear does). */
  loud: number;
  rank: Rank;
  /** Shortest time between two, in seconds. */
  gap: number;
  /** How many may sound at once; each one more is softer than the one before. */
  most: number;
  /** 'near' = only heard close by, and not from far above; 'far' = always well heard, wherever it is. */
  reach?: 'near' | 'far';
  /** From game speed 6: 'thin' = far fewer and softer, 'none' = not at all. Without it, it stays as it is. */
  fast?: 'thin' | 'none';
  /** By how much each one is higher or lower than the last. */
  wild?: number;
  /** It has to end with what is seen: asked to last less, it begins later. */
  ends?: true;
}

const code = (voice: EffectVoice, takes = 1): Effect['from'] => ({ voice, takes });
const hand = (voice: EffectVoice, seconds: number, loud: number, takes = 1): Effect => ({ from: code(voice, takes), seconds, loud, rank: 'hand', gap: 0.03, most: 3, wild: 0.03 });
const signal = (voice: EffectVoice, seconds: number, loud: number): Effect => ({ from: code(voice), seconds, loud, rank: 'signal', gap: 0.3, most: 1, reach: 'far' });

export const EFFECTS = {
  // The player's own hand: short, soft, nothing that tires after the hundredth time.
  click: hand('tap', 0.08, 0.04, 3),
  speed: hand('switch', 0.12, 0.045, 2),
  pause: hand('contactor', 0.4, 0.06),
  place: hand('place', 0.4, 0.075, 3),
  cancel: hand('drop', 0.2, 0.045),
  refuse: { ...hand('blocked', 0.2, 0.06), gap: 0.12 },
  breaker: hand('breaker', 0.15, 0.06),

  leverDown: signal('leverDown', 3, 0.34),
  leverUp: signal('leverUp', 2.4, 0.2),
  alarm: { ...signal('horn', 3, 0.2), most: 3 },
  warning: { ...signal('hornFar', 4, 0.12), most: 3 },
  notice: signal('stroke', 0.7, 0.09),
  opened: signal('leverUp', 2.4, 0.16),
  relay: { from: code('relay', 3), seconds: 0.1, loud: 0.07, rank: 'signal', gap: 0.05, most: 4, wild: 0.08 },
  lampOn: { from: code('lamp', 3), seconds: 0.2, loud: 0.05, rank: 'signal', gap: 0.05, most: 4, wild: 0.08 },
  wake: { from: code('wake', 2), seconds: 0.6, loud: 0.09, rank: 'signal', gap: 0.05, most: 4, wild: 0.08 },
  powerOn: signal('startUp', 2.6, 0.16),
  powerOff: signal('runDown', 2.2, 0.16),
  raised: signal('upgrade', 3.4, 0.24),
  darkFalls: signal('dark', 3.6, 0.28),
  lightReturns: signal('lightBack', 5.4, 0.12),
  lost: signal('lost', 5, 0.24),

  turret: { from: code('turret', 4), seconds: 0.9, loud: 0.16, rank: 'weapon', gap: 0.05, most: 4, fast: 'thin', wild: 0.07 },
  otterGun: { from: code('rifle', 4), seconds: 0.6, loud: 0.1, rank: 'weapon', gap: 0.06, most: 3, fast: 'thin', wild: 0.09 },
  mortar: { from: code('mortar', 2), seconds: 1.1, loud: 0.17, rank: 'weapon', gap: 0.09, most: 3, fast: 'thin', wild: 0.05 },
  fall: { from: code('shell'), seconds: 1, loud: 0.035, rank: 'weapon', gap: 0.3, most: 2, fast: 'none', wild: 0.05, ends: true },
  blast: { from: code('burst', 3), seconds: 1.8, loud: 0.27, rank: 'weapon', gap: 0.12, most: 3, fast: 'thin', wild: 0.07 },
  wave: { from: code('wave'), seconds: 1, loud: 0.22, rank: 'weapon', gap: 0.2, most: 2, wild: 0.05 },
  hit: { from: code('strike', 4), seconds: 0.12, loud: 0.035, rank: 'work', gap: 0.05, most: 3, fast: 'none', wild: 0.15 },
  glance: { from: code('glance', 3), seconds: 0.2, loud: 0.04, rank: 'work', gap: 0.07, most: 2, fast: 'none', wild: 0.12 },
  ignite: { from: code('flameOn', 2), seconds: 0.8, loud: 0.15, rank: 'weapon', gap: 0.12, most: 2, fast: 'thin', wild: 0.05 },
  dies: { from: code('flameOff', 2), seconds: 3.1, loud: 0.09, rank: 'weapon', gap: 0.15, most: 3, fast: 'thin', wild: 0.05 },
  gunsUp: { from: code('gunsUp'), seconds: 0.5, loud: 0.07, rank: 'weapon', gap: 0.1, most: 2, fast: 'thin', wild: 0.05 },
  gunsDown: { from: code('gunsDown', 2), seconds: 3.2, loud: 0.09, rank: 'weapon', gap: 0.1, most: 2, fast: 'thin', wild: 0.05 },

  wallHit: { from: code('wallHit', 4), seconds: 0.7, loud: 0.2, rank: 'weapon', gap: 0.06, most: 3, fast: 'thin', wild: 0.08 },
  collapse: { from: code('wallBreak', 2), seconds: 2.4, loud: 0.42, rank: 'break', gap: 0.12, most: 2, reach: 'far', wild: 0.05 },
  death: { from: code('slate', 4), seconds: 0.5, loud: 0.09, rank: 'weapon', gap: 0.07, most: 3, fast: 'thin', wild: 0.14 },
  otterHit: { from: code('struck', 2), seconds: 0.2, loud: 0.12, rank: 'signal', gap: 0.12, most: 2, wild: 0.08 },
  otterDown: { from: code('down', 2), seconds: 1.1, loud: 0.46, rank: 'down', gap: 0.12, most: 2, reach: 'far' },
  gear: { from: code('gear'), seconds: 0.35, loud: 0.06, rank: 'signal', gap: 0.2, most: 2, wild: 0.05 },

  dig: { from: code('pick', 4), seconds: 0.55, loud: 0.06, rank: 'work', gap: 0.24, most: 2, reach: 'near', fast: 'none', wild: 0.1 },
  dug: { from: code('dug', 2), seconds: 0.8, loud: 0.08, rank: 'work', gap: 0.2, most: 2, reach: 'near', fast: 'thin', wild: 0.08 },
  crush: { from: code('crush', 3), seconds: 0.9, loud: 0.11, rank: 'work', gap: 0.18, most: 2, fast: 'thin', wild: 0.1 },
  build: { from: code('rivet', 4), seconds: 0.35, loud: 0.05, rank: 'work', gap: 0.16, most: 2, reach: 'near', fast: 'none', wild: 0.1 },
  mend: { from: code('scrape', 3), seconds: 0.4, loud: 0.045, rank: 'work', gap: 0.24, most: 2, reach: 'near', fast: 'none', wild: 0.1 },
  built: { from: code('setDown', 2), seconds: 0.6, loud: 0.1, rank: 'work', gap: 0.1, most: 2, fast: 'thin', wild: 0.06 },
  machine: { from: code('bench', 2), seconds: 0.45, loud: 0.05, rank: 'work', gap: 0.3, most: 2, reach: 'near', fast: 'none', wild: 0.07 },
  smelt: { from: code('smelt', 2), seconds: 1, loud: 0.055, rank: 'work', gap: 0.4, most: 2, reach: 'near', fast: 'none', wild: 0.07 },
  cook: { from: code('cook', 2), seconds: 0.5, loud: 0.04, rank: 'work', gap: 0.4, most: 1, reach: 'near', fast: 'none', wild: 0.07 },
  refine: { from: code('refine', 2), seconds: 0.7, loud: 0.05, rank: 'work', gap: 0.4, most: 1, reach: 'near', fast: 'none', wild: 0.07 },
  anchorUp: { from: code('anchorUp'), seconds: 5.4, loud: 0.13, rank: 'work', gap: 0.5, most: 1, ends: true },
  anchorDown: { from: code('anchorDown'), seconds: 5, loud: 0.12, rank: 'work', gap: 0.5, most: 1, ends: true },
  anchorHome: signal('anchorHome', 1.7, 0.3),
  driveOff: signal('driveOff', 1.6, 0.16),
} satisfies Record<string, Effect>;

export type EffectId = keyof typeof EFFECTS;

/** Weapons that sound for as long as they fire, all of a kind as one voice: more of them make it thicker, not much louder [ops 2026-12-26]. */
export interface Running {
  voice: EffectVoice;
  seconds: number;
  loud: number;
  /** What each further one adds: another run of the same recording, a little lower or higher, this loud. */
  layers: readonly { rate: number; k: number }[];
  /** Seconds in which it comes and goes. */
  up: number;
  down: number;
}
export const RUNNING = {
  flame: { voice: 'flameBody', seconds: 3.2, loud: 0.15, layers: [{ rate: 1, k: 1 }, { rate: 0.86, k: 0.6 }, { rate: 1.13, k: 0.45 }], up: 0.14, down: 0.11 },
  guns: { voice: 'gunsBody', seconds: 2, loud: 0.17, layers: [{ rate: 1, k: 1 }, { rate: 0.93, k: 0.6 }, { rate: 1.05, k: 0.45 }], up: 0.05, down: 0.05 },
} as const satisfies Record<string, Running>;
export type RunningId = keyof typeof RUNNING;

/** What a weapon sounds like, by its id in the config: single shots, or one voice for as long as it fires. */
export type GunSound = { shot: EffectId } | { runs: RunningId; begins: EffectId; ends: EffectId };
const GUNS: Readonly<Record<string, GunSound>> = {
  turret: { shot: 'turret' },
  otterGun: { shot: 'otterGun' },
  mortar: { shot: 'mortar' },
  flame: { runs: 'flame', begins: 'ignite', ends: 'dies' },
  autocannon: { runs: 'guns', begins: 'gunsUp', ends: 'gunsDown' },
};
export const gunSound = (weapon: string): GunSound => GUNS[weapon] ?? { shot: 'turret' };

/** What an otter at work on a device sounds like, by the device's id. */
const DEVICES: Readonly<Record<string, EffectId>> = { smelter: 'smelt', stove: 'cook', refinery: 'refine', rig: 'dug' };
export const workSound = (device: string): EffectId => DEVICES[device] ?? 'machine';
