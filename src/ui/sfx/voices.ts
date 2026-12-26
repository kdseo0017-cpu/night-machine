/**
 * How every effect is made, by id [Claude, for testing: a first full set, to be tuned by the director's ear]. `take` = 0,
 * 1, 2 …: several recordings of one thing, so that none is heard twice in a row. Times in seconds, pitches in hertz.
 */
import { METAL, type Bench } from './bench';

export type Recipe = (b: Bench, take: number) => void;

/** A deep horn as on ships and factories: two reeds under great pressure, a fifth apart, on the root of the music. */
function horn(b: Bench, at: number, long: number, k: number, to: AudioNode): void {
  const throat = b.filter('lowpass', 760, 0.9, b.filter('peaking', 330, 0.8, to));
  const mouth = b.press(1.6, throat);
  const g = b.gain(0, mouth);
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(k * 0.7, at + 0.16);
  g.gain.linearRampToValueAtTime(k, at + 0.45);
  g.gain.setValueAtTime(k, at + long - 0.28);
  g.gain.linearRampToValueAtTime(0, at + long);
  for (const [f, part] of [[70.5, 0.26], [71.1, 0.2], [94, 0.2], [141, 0.4], [141.9, 0.32], [188, 0.3], [189.1, 0.2]] as const) {
    const o = b.audio.createOscillator();
    o.type = 'sawtooth';
    // The air has to get going, and lets go again.
    o.frequency.setValueAtTime(f * 0.93, at);
    o.frequency.setTargetAtTime(f, at, 0.07);
    o.frequency.setTargetAtTime(f * 0.95, at + long - 0.28, 0.12);
    o.connect(b.gain(part, g));
    o.start(at);
    o.stop(at + long + 0.05);
  }
  b.wash(at, long, 'bandpass', 480, 0.8, k * 0.1, 0.05, 0.3, to);
  b.puff(at, 'lowpass', 300, 0.7, { k: k * 0.5, long: 0.25, soft: 0.02 }, to);
}

/** One shot of a gun: the crack, the push of the gas, the works of the gun, and what the plain gives back. */
export interface Shot {
  crack: number;
  bright: number;
  from: number;
  to: number;
  push: number;
  long: number;
  works: number;
  steel: number;
  echo: number;
  drive: number;
}
export function shot(b: Bench, at: number, s: Shot, out: AudioNode = b.out): void {
  const muzzle = b.press(s.drive * 1.3, out);
  if (s.echo > 0) muzzle.connect(b.gain(s.echo, b.room('plain')));
  b.puff(at, 'bandpass', b.about(s.bright), 0.6, { k: s.crack, long: 0.035, soft: 0.0006 }, muzzle);
  b.puff(at, 'lowpass', b.about(s.bright * 0.55), 0.7, { k: s.push * 1.3, long: s.long * 0.6 }, muzzle, s.to * 4);
  b.body(at, b.about(s.from), s.to, { k: s.push * 1.1, long: s.long }, muzzle);
  b.steel(at + 0.004, b.about(s.steel), METAL.plate, { k: s.works * 0.5, long: 0.12 }, 0.8, out);
  // The bolt goes back and home.
  b.steel(at + b.about(0.055, 0.1), b.about(s.steel * 1.7), METAL.box, { k: s.works * 0.3, long: 0.05 }, 0.9, out);
  b.puff(at + b.about(0.057, 0.1), 'bandpass', 2300, 1.2, { k: s.works * 0.22, long: 0.018 }, out);
}

export const TURRET: Shot = { crack: 1.2, bright: 1300, from: 230, to: 84, push: 0.75, long: 0.14, works: 0.5, steel: 330, echo: 0.35, drive: 2.2 };
export const RIFLE: Shot = { crack: 0.7, bright: 2500, from: 320, to: 135, push: 0.5, long: 0.09, works: 0.42, steel: 620, echo: 0.22, drive: 1.8 };

/** The running guns: a beat every twelfth of a second, scraping, over a turning mass. */
export function gunBeat(b: Bench, at: number, k: number, low: number, scrape: number, out: AudioNode): void {
  b.body(at, b.about(low * 2.3), low, { k: 0.85 * k, long: 0.085 }, out);
  b.puff(at, 'lowpass', b.about(780, 0.12), 0.8, { k: 0.75 * k, long: 0.06, soft: 0.0008 }, out, 240);
  b.puff(at, 'bandpass', b.about(1450, 0.15), 0.8, { k: 0.32 * k, long: 0.025, soft: 0.0006 }, out);
  b.puff(at + 0.024, 'bandpass', b.about(980, 0.2), 1.8, { k: scrape * k, long: 0.05, soft: 0.008 }, out, 620);
  b.steel(at + b.about(0.041, 0.1), b.about(410, 0.08), METAL.box, { k: 0.16 * k, long: 0.035 }, 0.8, out);
}

const jet = (b: Bench, long: number, k: number): void => {
  const nozzle = b.press(1.7, b.out);
  b.wash(0, long, 'lowpass', 190, 0.8, 1.5 * k, 0.01, 0.01, nozzle);
  b.wash(0, long, 'bandpass', 420, 0.7, 1 * k, 0.01, 0.01, nozzle);
  b.wash(0, long, 'bandpass', 1250, 0.6, 0.36 * k, 0.01, 0.01, nozzle);
  b.wash(0, long, 'highpass', 3600, 0.5, 0.1 * k, 0.01, 0.01, b.out);
  // It billows: gulps of fuel, close together and never even.
  for (let t = 0; t < long; t += b.between(0.05, 0.16)) b.puff(t, 'lowpass', b.between(160, 520), 0.8, { k: 0.75 * k * b.between(0.3, 1), long: b.between(0.1, 0.26), soft: 0.03 }, nozzle);
};

const hammer = (b: Bench, at: number, f: number, k: number, on: readonly number[], long: number): void => {
  const out = b.both('hull', 0.35);
  // Two pieces that do not quite sit together: a clack, never a bell.
  b.steel(at, f, on, { k: k * 0.4, long: long * 0.6 }, 0.85, out);
  b.steel(at + 0.006, f * 1.37, METAL.box, { k: k * 0.35, long: long * 0.5 }, 0.9, out);
  b.puff(at, 'bandpass', 900, 0.7, { k: k * 0.9, long: 0.04 }, out);
  b.body(at, 170, 90, { k: k * 0.45, long: 0.07 }, out);
};

const stones = (b: Bench, k: number, low: number): void => {
  const out = b.both('hull', 0.25);
  b.puff(0, 'bandpass', b.about(low * 5, 0.15), 0.9, { k: 0.8 * k, long: 0.07 }, out, low * 3);
  b.body(0, low * 1.5, low * 0.7, { k: 0.8 * k, long: 0.13 }, out);
  b.crumbs(0.02, 0.35, 14, [500, 2600], 0.4 * k, out);
};

export const VOICES = {
  // ---- the player's own hand: matt, short, soft
  tap: (b) => {
    b.puff(0, 'bandpass', b.about(1250, 0.08), 0.9, { k: 0.5, long: 0.016, soft: 0.001 });
    b.body(0, b.about(210, 0.05), 130, { k: 0.14, long: 0.03 });
    b.steel(0, b.about(520, 0.05), METAL.box, { k: 0.12, long: 0.03 }, 0.4);
  },
  switch: (b) => {
    // A small relay: over, and home.
    for (const [t, k] of [[0, 0.5], [0.032, 1]] as const) {
      b.puff(t, 'bandpass', b.about(1500, 0.08), 1.2, { k: 0.5 * k, long: 0.014 });
      b.steel(t, b.about(610, 0.05), METAL.box, { k: 0.2 * k, long: 0.045 }, 0.7);
      b.body(t, 180, 110, { k: 0.24 * k, long: 0.04 });
    }
  },
  contactor: (b) => {
    // A large one: the pause of the whole machine.
    const out = b.both('hull', 0.3);
    b.puff(0, 'bandpass', 1100, 1, { k: 0.4, long: 0.02 }, out);
    b.body(0.012, 140, 62, { k: 0.48, long: 0.12 }, out);
    b.steel(0.012, b.about(290, 0.04), METAL.plate, { k: 0.32, long: 0.12 }, 0.55, out);
    b.puff(0.05, 'bandpass', 800, 1.4, { k: 0.2, long: 0.03 }, out);
  },
  place: (b) => {
    // A plate set down on dusty steel.
    const out = b.both('hull', 0.28);
    b.body(0, 135, 60, { k: 0.48, long: 0.12 }, out);
    b.steel(0, b.about(235, 0.06), METAL.plate, { k: 0.34, long: 0.13 }, 0.35, out);
    b.puff(0.004, 'bandpass', 700, 0.7, { k: 0.4, long: 0.05 }, out);
    b.crumbs(0.03, 0.1, 5, [900, 2400], 0.12, out);
  },
  blocked: (b) => {
    // A latch that does not give: twice against the stop.
    for (const [t, k] of [[0, 1], [0.085, 0.65]] as const) {
      b.body(t, 120, 74, { k: 0.45 * k, long: 0.07 });
      b.puff(t, 'lowpass', 620, 0.8, { k: 0.6 * k, long: 0.035 });
      b.steel(t, b.about(270, 0.04), METAL.box, { k: 0.16 * k, long: 0.04 }, 0.4);
    }
  },
  drop: (b) => {
    // Put back: something slides off and clicks in.
    b.wash(0, 0.09, 'bandpass', 900, 0.9, 0.35, 0.02, 0.05, b.out, 560);
    b.body(0.075, 150, 90, { k: 0.24, long: 0.05 });
    b.puff(0.075, 'bandpass', 1000, 1, { k: 0.35, long: 0.018 });
  },
  breaker: (b) => {
    b.puff(0, 'lowpass', 1000, 0.8, { k: 0.6, long: 0.025 });
    b.body(0, 125, 66, { k: 0.3, long: 0.08 });
    b.steel(0.003, b.about(340, 0.05), METAL.box, { k: 0.2, long: 0.06 }, 0.6);
  },

  // ---- signals
  leverDown: (b) => {
    const out = b.both('hall', 0.4);
    // The handle comes out of its rest and is drawn over.
    b.puff(0, 'bandpass', 1500, 1.3, { k: 0.35, long: 0.03 }, out);
    b.wash(0.02, 0.2, 'bandpass', 520, 1.1, 0.4, 0.05, 0.05, out, 900);
    for (let i = 0; i < 4; i++) b.steel(0.05 + i * 0.038, b.about(700, 0.1), METAL.link, { k: 0.12, long: 0.03 }, 0.8, out);
    // The knives go home: the heaviest blow in the game that is not war.
    const home = b.press(1.9, out);
    b.body(0.24, 118, 34, { k: 1.25, long: 0.6 }, home);
    b.puff(0.24, 'lowpass', 900, 0.8, { k: 1, long: 0.16 }, home, 200);
    b.steel(0.242, 96, METAL.plate, { k: 0.8, long: 0.75 }, 0.5, home);
    b.steel(0.246, 263, METAL.box, { k: 0.45, long: 0.32 }, 0.9, out);
    // An arc tears off.
    b.puff(0.25, 'highpass', 2600, 0.6, { k: 0.22, long: 0.06 }, out);
    for (let i = 0; i < 7; i++) b.puff(0.27 + b.chance() * 0.14, 'bandpass', b.between(1600, 3800), 1.4, { k: 0.14, long: 0.012 }, out);
    // The house runs down.
    b.wash(0.35, 1.9, 'lowpass', 340, 1.1, 0.75, 0.12, 1.6, out, 60);
  },
  leverUp: (b) => {
    const out = b.both('hall', 0.3);
    b.puff(0, 'bandpass', 1300, 1.2, { k: 0.4, long: 0.03 }, out);
    b.body(0.01, 100, 50, { k: 0.7, long: 0.22 }, out);
    b.steel(0.01, 130, METAL.plate, { k: 0.45, long: 0.35 }, 0.5, out);
    b.steel(0.2, 300, METAL.box, { k: 0.3, long: 0.16 }, 0.7, out);
    b.body(0.2, 130, 72, { k: 0.5, long: 0.1 }, out);
    // And comes to itself.
    b.wash(0.22, 1.5, 'lowpass', 70, 1, 0.75, 0.7, 0.7, out, 260);
  },
  horn: (b) => {
    horn(b, 0, 1.7, 0.9, b.both('hall', 0.55));
  },
  hornFar: (b) => {
    const away = b.filter('lowpass', 420, 0.5);
    horn(b, 0, 2.3, 0.7, b.gain(0.25, away));
    horn(b, 0.02, 2.3, 0.7, b.gain(1, b.filter('lowpass', 480, 0.5, b.room('hall'))));
  },
  stroke: (b) => {
    // One dry mechanical stroke, as of a time clock.
    const out = b.both('hull', 0.4);
    b.wash(0, 0.07, 'bandpass', 1100, 1.5, 0.18, 0.03, 0.02, out, 1600);
    b.body(0.07, 160, 68, { k: 0.9, long: 0.13 }, out);
    b.steel(0.07, b.about(205, 0.02), METAL.plate, { k: 0.5, long: 0.24 }, 0.6, out);
    b.puff(0.07, 'bandpass', 1200, 0.9, { k: 0.5, long: 0.03 }, out);
    b.steel(0.13, 540, METAL.box, { k: 0.12, long: 0.05 }, 0.7, out);
  },
  relay: (b) => {
    b.puff(0, 'bandpass', b.about(1400, 0.15), 1.4, { k: 0.45, long: 0.016 });
    b.body(0, b.about(165, 0.1), 84, { k: 0.2, long: 0.05 });
    b.steel(0, b.about(480, 0.12), METAL.box, { k: 0.18, long: 0.05 }, 0.7);
  },
  lamp: (b) => {
    // A tube catches: a tick, and gas that flutters for a moment.
    b.puff(0, 'bandpass', b.about(1900, 0.15), 1.6, { k: 0.35, long: 0.012 });
    for (let i = 0; i < 3; i++) b.puff(0.03 + i * b.between(0.02, 0.045), 'bandpass', b.about(700, 0.2), 1.5, { k: 0.12, long: 0.02 });
    b.body(0, 150, 100, { k: 0.25, long: 0.04 });
  },
  wake: (b) => {
    // A turret lifts its lid: oil, then the stop.
    const out = b.both('hull', 0.25);
    b.hydraulic(0, 0.26, 0.35, out);
    b.steel(0.25, b.about(250, 0.07), METAL.plate, { k: 0.4, long: 0.12 }, 0.6, out);
    b.body(0.25, 130, 64, { k: 0.55, long: 0.1 }, out);
  },
  startUp: (b) => {
    // The generator is turned over by hand, coughs, and runs up.
    const out = b.both('hall', 0.3);
    for (const [t, k] of [[0, 0.5], [0.24, 0.7], [0.43, 0.9], [0.58, 1]] as const) {
      b.body(t, 95, 42, { k: 0.8 * k, long: 0.2 }, out);
      b.puff(t, 'lowpass', 520, 0.8, { k: 0.8 * k, long: 0.14, soft: 0.012 }, out, 160);
      b.steel(t, b.about(180, 0.08), METAL.box, { k: 0.2 * k, long: 0.09 }, 0.5, out);
    }
    for (let i = 0, t = 0.7; t < 2; i++, t += Math.max(0.07, 0.13 - i * 0.006)) b.puff(t, 'lowpass', 300 + i * 9, 0.8, { k: 0.6 * Math.min(1, (2.2 - t) / 1.1), long: 0.1, soft: 0.01 }, out);
    b.wash(0.6, 1.7, 'lowpass', 80, 0.9, 1.1, 0.8, 0.8, out, 240);
  },
  runDown: (b) => {
    const out = b.both('hall', 0.35);
    b.wash(0, 1.6, 'lowpass', 300, 1, 1, 0.02, 1.4, out, 48);
    for (let i = 0, t = 0.05; t < 1.5; i++, t += 0.09 + i * 0.024) b.body(t, 88 - i * 2.4, 44, { k: 0.7 * (1 - t / 1.9), long: 0.13 }, out);
    b.body(1.5, 90, 40, { k: 0.7, long: 0.24 }, out);
    b.steel(1.5, 140, METAL.plate, { k: 0.35, long: 0.4 }, 0.4, out);
  },
  upgrade: (b) => {
    // The new stage is let down onto its bed, and the whole hull takes the weight.
    const out = b.both('hall', 0.45);
    b.chain(0, 0.85, 0.07, 0.35, out);
    const down = b.press(1.7, out);
    b.body(0.95, 98, 30, { k: 1.2, long: 0.8 }, down);
    b.steel(0.95, 82, METAL.plate, { k: 0.75, long: 1.1 }, 0.4, down);
    b.puff(0.95, 'lowpass', 700, 0.8, { k: 0.8, long: 0.2 }, down, 150);
    b.wash(1.05, 1.5, 'lowpass', 70, 1, 0.9, 0.5, 0.9, out, 170);
  },
  dark: (b) => {
    // The light goes: the plain breathes in, and a weight comes down over everything.
    const out = b.both('hall', 0.6);
    b.wash(0, 1, 'bandpass', 700, 0.7, 0.5, 0.75, 0.15, out, 180);
    const down = b.press(1.5, out);
    b.body(0.95, 74, 25, { k: 1.3, long: 1.6 }, down);
    b.puff(0.95, 'lowpass', 320, 0.7, { k: 1, long: 0.9, soft: 0.01 }, down, 70);
    b.steel(1.02, 58, METAL.plate, { k: 0.35, long: 1.6 }, 0.2, out);
  },
  lightBack: (b) => {
    // Air again, from far; the cold hull stretches and gives, here and there.
    const out = b.both('hall', 0.5);
    b.wash(0, 4.6, 'bandpass', 260, 0.8, 0.7, 2.2, 2, out, 620);
    b.wash(0.4, 4, 'bandpass', 1300, 0.9, 0.12, 2, 1.6, out, 2100);
    b.wash(0, 4.4, 'lowpass', 90, 0.8, 0.9, 1.6, 2, out, 150);
    for (const [t, f, k] of [[0.7, 118, 0.3], [1.55, 171, 0.2], [2.3, 94, 0.34], [2.42, 143, 0.16], [3.3, 208, 0.12]] as const) {
      b.steel(t, f, METAL.plate, { k, long: 0.9 }, 0.15, out);
      b.puff(t, 'lowpass', 380, 0.8, { k: k * 0.6, long: 0.09, soft: 0.01 }, out);
    }
  },
  lost: (b) => {
    // Everything that ran stops: the drive runs out, one long groan of steel, sand.
    const out = b.both('hall', 0.6);
    b.wash(0, 2.6, 'lowpass', 260, 1, 1, 0.03, 2.3, out, 40);
    for (let i = 0, t = 0; t < 2.1; i++, t += 0.1 + i * 0.03) b.body(t, 86 - i * 3, 40, { k: 0.7 * (1 - t / 2.6), long: 0.16 }, out);
    for (const [f, k] of [[92, 0.8], [131, 0.4], [187, 0.2]] as const) b.wash(1.5, 1.9, 'bandpass', f, 16, k * 1.4, 0.7, 0.8, out, f * 0.78);
    b.body(3.2, 80, 26, { k: 1, long: 0.9 }, out);
    b.steel(3.2, 70, METAL.plate, { k: 0.4, long: 1.1 }, 0.3, out);
    b.wash(3.25, 1.5, 'bandpass', 1700, 0.6, 0.1, 0.1, 1.3, out, 900);
  },

  // ---- weapons
  turret: (b) => shot(b, 0, TURRET),
  rifle: (b) => shot(b, 0, RIFLE),
  mortar: (b) => {
    const out = b.both('plain', 0.3);
    const tube = b.press(1.5, out);
    b.body(0, b.about(108), 37, { k: 1.1, long: 0.42 }, tube);
    b.puff(0, 'lowpass', 460, 1.1, { k: 0.95, long: 0.2, soft: 0.006 }, tube, 130);
    b.puff(0.015, 'bandpass', b.about(215), 3, { k: 0.8, long: 0.26, soft: 0.01 }, tube);
    // The mount takes it.
    b.steel(0.05, b.about(122), METAL.plate, { k: 0.3, long: 0.25 }, 0.3, out);
    b.puff(0.13, 'bandpass', 900, 0.8, { k: 0.1, long: 0.3, soft: 0.05 }, out, 400);
  },
  shell: (b) => {
    // Air that is pushed aside, nearer and nearer. It ends where the burst begins.
    b.wash(0, 1, 'bandpass', 1500, 2.2, 0.5, 0.97, 0.01, b.out, 480);
    b.wash(0, 1, 'lowpass', 260, 0.8, 0.5, 0.97, 0.01);
  },
  burst: (b) => {
    const out = b.both('plain', 0.55);
    const heart = b.press(2.4, out);
    b.body(0, b.about(92), 27, { k: 1.4, long: 0.8 }, heart);
    b.puff(0, 'lowpass', 720, 0.7, { k: 1.3, long: 0.55, soft: 0.001 }, heart, 85);
    b.puff(0, 'bandpass', 1700, 0.6, { k: 0.45, long: 0.06, soft: 0.0006 }, heart);
    // Earth comes down again.
    b.crumbs(0.3, 0.9, 26, [260, 1500], 0.24, out);
    b.wash(0.15, 1.2, 'bandpass', 900, 0.6, 0.12, 0.15, 0.9, out, 420);
  },
  wave: (b) => {
    const out = b.both('plain', 0.4);
    b.body(0, 72, 27, { k: 1.3, long: 0.6 }, out);
    b.puff(0, 'lowpass', 260, 0.8, { k: 1, long: 0.45, soft: 0.01 }, out, 60);
    b.puff(0.05, 'bandpass', 640, 0.6, { k: 0.3, long: 0.5, soft: 0.08 }, out, 240);
  },
  strike: (b) => {
    // A bullet in slate: a dry peck.
    b.puff(0, 'bandpass', b.about(1500, 0.25), 1.1, { k: 0.6, long: 0.022, soft: 0.0006 });
    b.body(0, b.about(260, 0.15), 120, { k: 0.4, long: 0.035 });
    b.crumbs(0.008, 0.07, 3, [1100, 3000], 0.22);
  },
  glance: (b) => {
    // It slides off something harder than itself.
    b.puff(0, 'bandpass', b.about(2100, 0.2), 1, { k: 0.5, long: 0.016, soft: 0.0006 });
    b.puff(0.006, 'bandpass', b.about(2700, 0.2), 5, { k: 0.4, long: 0.11 }, b.out, 1250);
    b.body(0, 240, 130, { k: 0.25, long: 0.03 });
  },
  flameOn: (b) => {
    const out = b.both('hull', 0.25);
    b.puff(0, 'bandpass', 2200, 1, { k: 0.3, long: 0.04 }, out);
    b.wash(0, 0.09, 'highpass', 2600, 0.6, 0.2, 0.03, 0.03, out);
    const lit = b.press(1.7, out);
    b.body(0.075, 105, 38, { k: 1.2, long: 0.36 }, lit);
    b.puff(0.075, 'lowpass', 260, 0.8, { k: 1.2, long: 0.42, soft: 0.02 }, lit, 700);
  },
  flameBody: (b) => jet(b, 3.2, 0.7),
  flameOff: (b) => {
    // The valve shuts, the last fuel flutters out, and for three seconds the nozzle hisses as it cools.
    const out = b.both('hull', 0.25);
    b.steel(0, b.about(300), METAL.box, { k: 0.3, long: 0.08 }, 0.7, out);
    for (let i = 0; i < 5; i++) b.puff(0.03 + i * b.about(0.08, 0.2), 'lowpass', 620 - 80 * i, 0.9, { k: 0.7 * (1 - i / 6), long: 0.11, soft: 0.01 }, out, 170);
    b.wash(0.1, 2.9, 'bandpass', 2900, 0.7, 0.22, 0.1, 2.6, out, 1500);
    b.wash(0.1, 2.2, 'bandpass', 760, 1, 0.16, 0.1, 2, out, 420);
    for (let i = 0, t = 0.5; t < 2.8; i++, t += 0.12 * 1.24 ** i) b.steel(t, b.between(620, 1150), METAL.box, { k: 0.09, long: 0.03 }, 1, out);
  },
  gunsUp: (b) => {
    // The mass begins to turn.
    b.wash(0, 0.42, 'bandpass', 170, 1.6, 1.1, 0.3, 0.08, b.out, 420);
    b.wash(0, 0.42, 'lowpass', 90, 0.9, 0.9, 0.3, 0.1);
    for (let t = 0.02, wait = 0.075; t < 0.38; t += wait, wait *= 0.86) b.steel(t, b.about(330, 0.08), METAL.box, { k: 0.18, long: 0.04 }, 0.7);
  },
  gunsBody: (b) => {
    const muzzle = b.press(3.6, b.out);
    for (let i = 0; i < 24; i++) gunBeat(b, i / 12 + b.between(0, 0.004), b.between(0.8, 1), 50, 0.36, muzzle);
    // Cases on steel, here and there among the shots.
    for (let i = 0; i < 9; i++) b.steel(b.between(0.05, 1.95), b.between(1500, 2300), METAL.brass, { k: 0.05, long: 0.07 }, 0.9);
  },
  gunsDown: (b) => {
    const out = b.both('plain', 0.25);
    b.wash(0, 1.05, 'bandpass', 420, 1.6, 0.8, 0.02, 0.9, out, 110);
    b.wash(0, 0.9, 'lowpass', 120, 0.9, 0.9, 0.02, 0.8, out, 50);
    for (let i = 0, t = 0.03; t < 1; i++, t += 0.05 * 1.16 ** i) b.steel(t, b.about(320 - i * 6, 0.05), METAL.box, { k: 0.2 * (1 - t / 1.3), long: 0.05 }, 0.7, out);
    b.steel(1.05, 150, METAL.plate, { k: 0.3, long: 0.16 }, 0.5, out);
    b.body(1.05, 110, 60, { k: 0.4, long: 0.1 }, out);
    // The last cases, and barrels that tick as they cool.
    for (let i = 0; i < 6; i++) b.steel(b.between(0.05, 0.8), b.between(1400, 2200), METAL.brass, { k: 0.08, long: 0.09 }, 0.9, out);
    for (let i = 0, t = 1.15; t < 3.1; i++, t += 0.13 * 1.2 ** i) {
      b.steel(t, b.between(700, 1500), METAL.box, { k: 0.1, long: 0.028 }, 1, out);
      b.puff(t, 'bandpass', 2100, 2, { k: 0.05, long: 0.008 }, out);
    }
  },

  // ---- the fight
  wallHit: (b) => {
    const out = b.both('hull', 0.45);
    const plate = b.press(1.5, out);
    b.body(0, b.about(130, 0.1), 52, { k: 0.9, long: 0.2 }, plate);
    b.steel(0, b.about(168, 0.09), METAL.plate, { k: 0.8, long: 0.26 }, 0.6, plate);
    b.puff(0, 'bandpass', 620, 0.7, { k: 1.3, long: 0.09, soft: 0.001 }, plate, 330);
    // Claws of stone on it.
    b.puff(0.01, 'bandpass', b.about(1600, 0.2), 1.4, { k: 0.2, long: 0.08, soft: 0.01 }, out, 900);
  },
  wallBreak: (b) => {
    const out = b.both('hall', 0.45);
    const all = b.press(2.2, out);
    // It tears first, then it falls.
    b.wash(0, 0.24, 'bandpass', 560, 2.4, 0.9, 0.03, 0.06, all, 1250);
    b.puff(0, 'bandpass', 1500, 0.8, { k: 0.8, long: 0.09, soft: 0.001 }, all);
    b.steel(0, b.about(152), METAL.box, { k: 0.7, long: 0.3 }, 0.9, all);
    b.body(0.17, 88, 26, { k: 1.4, long: 0.85 }, all);
    b.steel(0.17, b.about(74), METAL.plate, { k: 0.9, long: 1.1 }, 0.5, all);
    b.puff(0.17, 'lowpass', 900, 0.7, { k: 1.1, long: 0.5 }, all, 130);
    for (const t of [0.42, 0.63, 0.94]) {
      const at = b.about(t, 0.1);
      b.steel(at, b.between(150, 340), METAL.plate, { k: 0.34, long: 0.35 }, 0.7, out);
      b.body(at, 110, 56, { k: 0.4, long: 0.12 }, out);
    }
    b.crumbs(0.25, 1.2, 34, [320, 2200], 0.3, out);
  },
  crush: (b) => {
    // Rock under the tracks.
    const out = b.both('plain', 0.3);
    b.body(0, b.about(96), 36, { k: 1, long: 0.3 }, out);
    b.puff(0, 'lowpass', 700, 0.8, { k: 0.9, long: 0.28 }, out, 150);
    b.crumbs(0.02, 0.7, 30, [260, 1700], 0.42, out);
  },
  slate: (b) => {
    // A monster's end: slate that gives way under its own weight.
    const out = b.both('plain', 0.18);
    for (let i = 0; i < 3; i++) b.puff(i * b.about(0.028, 0.3), 'bandpass', b.about(1150 - 210 * i, 0.12), 1.7, { k: 0.75, long: 0.035, soft: 0.0008 }, out);
    b.body(0.03, b.about(165, 0.1), 60, { k: 0.75, long: 0.13 }, out);
    b.crumbs(0.05, 0.3, 13, [480, 2300], 0.34, out);
  },
  struck: (b) => {
    b.puff(0, 'lowpass', 700, 0.8, { k: 0.8, long: 0.06 });
    b.body(0, b.about(190), 84, { k: 0.8, long: 0.09 });
    b.puff(0.02, 'bandpass', 1200, 0.8, { k: 0.2, long: 0.08, soft: 0.01 });
  },
  down: (b) => {
    // A body and its gear on a steel floor, and then the gun. Nothing else in the game falls like that.
    const out = b.both('hull', 0.6);
    const fall = b.press(1.6, out);
    b.body(0, 135, 58, { k: 1, long: 0.22 }, fall);
    b.puff(0, 'bandpass', 420, 0.7, { k: 1.3, long: 0.14, soft: 0.003 }, fall, 240);
    b.body(0.13, 98, 46, { k: 0.8, long: 0.22 }, fall);
    b.steel(0.02, 190, METAL.plate, { k: 0.4, long: 0.35 }, 0.3, out);
    for (const [t, f, k] of [[0.24, 470, 0.55], [0.36, 520, 0.4], [0.44, 455, 0.28], [0.5, 500, 0.18]] as const) {
      b.steel(t, b.about(f), METAL.link, { k, long: 0.2 }, 0.85, out);
      b.puff(t, 'bandpass', 1500, 1, { k: k * 0.5, long: 0.02 }, out);
      b.body(t, 170, 90, { k: k * 0.5, long: 0.06 }, out);
    }
  },
  gear: (b) => {
    // Straps and a magazine that goes home.
    b.wash(0, 0.13, 'bandpass', 850, 0.8, 0.35, 0.04, 0.06, b.out, 1300);
    for (const [t, k] of [[0.13, 0.7], [0.19, 1]] as const) {
      b.puff(t, 'bandpass', b.about(1400), 1.2, { k: 0.45 * k, long: 0.02 });
      b.steel(t, b.about(560), METAL.box, { k: 0.25 * k, long: 0.05 }, 0.7);
      b.body(t, 170, 95, { k: 0.4 * k, long: 0.05 });
    }
  },

  // ---- work
  pick: (b, take) => stones(b, 0.8, 92 + take * 7),
  dug: (b) => {
    // The last blow, and the piece breaks out.
    const out = b.both('hull', 0.25);
    b.puff(0, 'bandpass', b.about(760), 1.2, { k: 0.8, long: 0.06 }, out);
    b.body(0.02, 120, 50, { k: 0.9, long: 0.2 }, out);
    b.puff(0.03, 'lowpass', 620, 0.8, { k: 0.8, long: 0.18 }, out, 190);
    b.crumbs(0.05, 0.55, 22, [330, 2100], 0.42, out);
  },
  rivet: (b) => hammer(b, 0, b.about(300, 0.14), 0.75, METAL.plate, 0.13),
  scrape: (b) => {
    // Mending: a file, a wrench.
    const out = b.both('hull', 0.25);
    b.wash(0, 0.15, 'bandpass', b.about(1050, 0.12), 1.8, 0.45, 0.04, 0.05, out, 760);
    for (let i = 0; i < 3; i++) b.steel(0.17 + i * 0.035, b.about(640, 0.06), METAL.link, { k: 0.16, long: 0.025 }, 0.9, out);
    b.body(0.17, 140, 90, { k: 0.3, long: 0.06 }, out);
  },
  setDown: (b) => {
    // It stands: two bolts and the weight.
    const out = b.both('hull', 0.4);
    b.steel(0, b.about(330), METAL.box, { k: 0.35, long: 0.07 }, 0.8, out);
    b.steel(0.1, b.about(350), METAL.box, { k: 0.4, long: 0.07 }, 0.8, out);
    b.body(0.19, 125, 52, { k: 0.95, long: 0.2 }, out);
    b.steel(0.19, b.about(158), METAL.plate, { k: 0.45, long: 0.25 }, 0.4, out);
    b.puff(0.19, 'lowpass', 700, 0.8, { k: 0.5, long: 0.06 }, out);
  },
  bench: (b) => {
    // A press comes down on a workpiece.
    const out = b.both('hull', 0.3);
    b.hydraulic(0, 0.2, 0.22, out);
    b.body(0.19, 118, 58, { k: 0.75, long: 0.12 }, out);
    b.steel(0.19, b.about(240, 0.08), METAL.plate, { k: 0.35, long: 0.12 }, 0.5, out);
  },
  smelt: (b) => {
    // Slag and steam: a ladle tips and what it holds hisses.
    const out = b.both('hull', 0.35);
    b.steel(0, b.about(175), METAL.box, { k: 0.4, long: 0.25 }, 0.4, out);
    b.body(0, 110, 58, { k: 0.6, long: 0.13 }, out);
    b.wash(0.06, 0.75, 'bandpass', 1900, 0.6, 0.26, 0.08, 0.6, out, 900);
    b.wash(0.03, 0.7, 'lowpass', 280, 0.9, 0.6, 0.1, 0.5, out, 150);
  },
  cook: (b) => {
    // Wood on a board, the lid of a pot.
    const out = b.both('hull', 0.2);
    for (const t of [0, 0.12]) {
      b.steel(b.about(t + 0.001, 0.1), b.about(330), METAL.bar, { k: 0.4, long: 0.03 }, 0.3, out);
      b.puff(t, 'bandpass', 800, 0.8, { k: 0.6, long: 0.03 }, out);
    }
    b.steel(0.27, b.about(430), METAL.box, { k: 0.2, long: 0.09 }, 0.3, out);
  },
  refine: (b) => {
    // A valve, and thick liquid that moves.
    const out = b.both('hull', 0.35);
    b.steel(0, b.about(290), METAL.box, { k: 0.3, long: 0.08 }, 0.6, out);
    b.wash(0.02, 0.5, 'bandpass', 520, 1.1, 0.4, 0.05, 0.35, out, 330);
    for (let i = 0; i < 6; i++) b.body(0.1 + b.chance() * 0.42, b.between(120, 190), b.between(200, 280), { k: 0.22, long: b.between(0.04, 0.08), soft: 0.012 }, out);
  },
  anchorUp: (b) => {
    // Five seconds: the ground lets go, oil and chain, then the arms lie against the hull. The end is the end.
    const out = b.both('hull', 0.4);
    b.crumbs(0, 0.8, 22, [260, 1400], 0.4, out);
    b.puff(0, 'lowpass', 420, 0.8, { k: 0.8, long: 0.35, soft: 0.03 }, out);
    b.hydraulic(0.05, 4.8, 0.13, out);
    b.chain(0.5, 4.1, 0.105, 0.75, out);
    b.body(4.82, 118, 44, { k: 1, long: 0.3 }, out);
    b.steel(4.82, 138, METAL.plate, { k: 0.5, long: 0.35 }, 0.5, out);
    b.steel(4.9, 300, METAL.box, { k: 0.3, long: 0.12 }, 0.8, out);
  },
  anchorDown: (b) => {
    const out = b.both('hull', 0.4);
    b.steel(0, 260, METAL.box, { k: 0.4, long: 0.12 }, 0.8, out);
    b.hydraulic(0.08, 4.9, 0.13, out);
    b.chain(0.2, 4.6, 0.088, 0.75, out);
  },
  anchorHome: (b) => {
    // The feet go into the ground, all of them, and tons come to rest.
    const out = b.both('plain', 0.5);
    const down = b.press(1.9, out);
    b.body(0, 96, 28, { k: 1.4, long: 0.75 }, down);
    b.steel(0, 88, METAL.plate, { k: 0.8, long: 0.8 }, 0.4, down);
    b.puff(0, 'lowpass', 620, 0.7, { k: 1, long: 0.3 }, down, 110);
    b.crumbs(0.05, 0.7, 24, [280, 1700], 0.34, out);
    b.wash(0.25, 0.8, 'bandpass', 1500, 0.7, 0.12, 0.08, 0.65, out, 800);
  },
  driveOff: (b) => {
    // Brakes that let go, and the slack runs through the tracks.
    const out = b.both('hull', 0.35);
    b.wash(0, 0.45, 'bandpass', 1500, 0.7, 0.3, 0.02, 0.4, out, 700);
    b.body(0.28, 104, 40, { k: 1, long: 0.35 }, out);
    for (let i = 0; i < 5; i++) b.steel(0.28 + i * b.about(0.09, 0.15), b.about(210 + i * 14), METAL.link, { k: 0.42 - i * 0.05, long: 0.12 }, 0.6, out);
    b.wash(0.3, 1.1, 'lowpass', 90, 0.9, 1, 0.3, 0.7, out, 190);
  },
} satisfies Record<string, Recipe>;

export type EffectVoice = keyof typeof VOICES;
