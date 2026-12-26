/**
 * Two other ways for each weapon to sound, only for the listening board: they differ in character, not in a detail, so
 * that the director can choose. What the game plays is the first one, in src/ui/sfx/voices.ts.
 */
import { METAL, type Bench } from '../../src/ui/sfx/bench';
import type { StoreId } from '../../src/ui/sfx/store';
import { gunBeat, shot, type Recipe } from '../../src/ui/sfx/voices';

export interface Other {
  recipe: Recipe;
  takes: number;
  seconds: number;
}
export type Version = Partial<Record<StoreId, Other>>;

const of = (seconds: number, takes: number, recipe: Recipe): Other => ({ recipe, takes, seconds });

/** A short dry stroke of the works, without the plain. */
const stroke = (b: Bench, at: number, k: number, f: number): void => {
  b.puff(at, 'bandpass', b.about(f * 3.4), 1, { k: 0.8 * k, long: 0.022, soft: 0.0006 });
  b.steel(at, b.about(f), METAL.box, { k: 0.5 * k, long: 0.06 }, 0.9);
  b.body(at, b.about(190), 82, { k: 0.8 * k, long: 0.07 });
};

export const VERSIONS: Record<'turret' | 'otter' | 'mortar' | 'flame' | 'guns', { b: Version; c: Version }> = {
  turret: {
    b: {
      turret: of(1.5, 4, (b) => {
        // A cannon: weight and echo, hardly any crack; the breech falls shut afterwards.
        shot(b, 0, { crack: 0.35, bright: 800, from: 105, to: 34, push: 1.1, long: 0.42, works: 0.2, steel: 210, echo: 0.8, drive: 2.6 });
        b.steel(0.17, b.about(185), METAL.plate, { k: 0.3, long: 0.2 }, 0.6);
        b.body(0.17, 130, 66, { k: 0.4, long: 0.09 });
      }),
    },
    c: {
      turret: of(0.25, 4, (b) => {
        // A machine that drives nails: all works, no echo.
        stroke(b, 0, 1, 380);
        stroke(b, 0.062, 0.45, 520);
      }),
    },
  },
  otter: {
    b: {
      otterGun: of(0.35, 4, (b) => {
        // Muffled: air through cloth, and the bolt is louder than the shot.
        b.puff(0, 'lowpass', b.about(720), 0.9, { k: 0.8, long: 0.06, soft: 0.002 }, b.out, 260);
        b.body(0, b.about(165), 78, { k: 0.6, long: 0.07 });
        b.steel(0.045, b.about(640), METAL.box, { k: 0.34, long: 0.045 }, 0.9);
        b.puff(0.045, 'bandpass', 1900, 1.2, { k: 0.3, long: 0.016 });
      }),
    },
    c: {
      otterGun: of(1.6, 4, (b) => {
        // A hunting rifle on the open plain: a sharp crack, and its echo comes back late.
        shot(b, 0, { crack: 1, bright: 3000, from: 260, to: 90, push: 0.5, long: 0.12, works: 0.15, steel: 700, echo: 1.3, drive: 2.6 });
        b.puff(0.34, 'lowpass', 620, 0.6, { k: 0.12, long: 0.6, soft: 0.05 }, b.out, 200);
      }),
    },
  },
  mortar: {
    b: {
      mortar: of(1.6, 2, (b) => {
        // The tube itself: hollow steel that goes on ringing.
        const out = b.both('plain', 0.35);
        b.body(0, 120, 48, { k: 0.8, long: 0.25 }, out);
        b.puff(0, 'bandpass', b.about(165), 5, { k: 1.6, long: 0.7, soft: 0.008 }, out);
        b.steel(0, b.about(168), METAL.bar, { k: 0.8, long: 0.9 }, 0.3, out);
        b.puff(0, 'lowpass', 700, 0.8, { k: 0.5, long: 0.08 }, out);
      }),
      blast: of(2, 3, (b) => {
        // More earth than fire: stone that is thrown up and rains down.
        const out = b.both('plain', 0.4);
        const heart = b.press(1.8, out);
        b.body(0, b.about(84), 32, { k: 1.1, long: 0.45 }, heart);
        b.puff(0, 'bandpass', 420, 0.7, { k: 1.2, long: 0.3, soft: 0.002 }, heart, 170);
        b.crumbs(0.04, 1.5, 60, [260, 2100], 0.6, out);
      }),
    },
    c: {
      mortar: of(1.2, 2, (b) => {
        // Pressed air: a valve slams open, no powder at all.
        const out = b.both('hull', 0.25);
        b.steel(0, b.about(260), METAL.box, { k: 0.4, long: 0.08 }, 0.8, out);
        b.wash(0.004, 0.6, 'bandpass', 1300, 0.6, 0.6, 0.008, 0.5, out, 420);
        b.body(0.004, 150, 52, { k: 0.8, long: 0.18 }, out);
      }),
      blast: of(1.4, 3, (b) => {
        // Short and hard, right in front of you.
        const out = b.both('plain', 0.25);
        const heart = b.press(3.2, out);
        b.puff(0, 'bandpass', b.about(1200), 0.5, { k: 1.4, long: 0.09, soft: 0.0005 }, heart);
        b.body(0, b.about(125), 40, { k: 1.3, long: 0.28 }, heart);
        b.puff(0.01, 'lowpass', 900, 0.7, { k: 0.8, long: 0.22 }, heart, 200);
      }),
    },
  },
  flame: {
    b: {
      ignite: of(0.7, 2, (b) => {
        b.wash(0, 0.16, 'bandpass', 1500, 1, 0.3, 0.05, 0.05);
        for (const [t, k] of [[0.08, 0.6], [0.17, 1], [0.27, 0.7]] as const) b.puff(t, 'lowpass', 420, 0.9, { k, long: 0.18, soft: 0.02 }, b.out, 170);
      }),
      flame: of(3.2, 1, (b) => {
        // Burning liquid: thick gulps that splash and spit, hardly a roar.
        const out = b.press(1.6);
        b.wash(0, 3.4, 'lowpass', 220, 0.8, 0.45, 0.01, 0.01, out);
        for (let t = 0; t < 3.4; t += b.between(0.06, 0.2)) b.puff(t, 'bandpass', b.between(150, 420), 1.6, { k: b.between(0.5, 1.6), long: b.between(0.08, 0.2), soft: 0.02 }, out, b.between(120, 260));
        for (let t = 0; t < 3.4; t += b.between(0.012, 0.07)) b.puff(t, 'bandpass', b.between(700, 2600), 1.5, { k: b.between(0.05, 0.4), long: b.between(0.008, 0.03) }, out);
      }),
      dies: of(3, 2, (b) => {
        for (let i = 0, t = 0; t < 2.6; i++, t += 0.05 * 1.12 ** i) b.puff(t, 'bandpass', b.between(400, 1900), 1.4, { k: 0.5 * (1 - t / 2.8), long: b.between(0.012, 0.05) });
        b.wash(0, 1, 'lowpass', 320, 0.9, 0.7, 0.01, 0.9, b.out, 100);
      }),
    },
    c: {
      ignite: of(0.5, 2, (b) => {
        b.puff(0, 'bandpass', 1700, 1, { k: 0.5, long: 0.03 });
        b.wash(0.01, 0.4, 'bandpass', 700, 0.8, 0.9, 0.06, 0.25, b.out, 1500);
        b.body(0.02, 170, 80, { k: 0.8, long: 0.12 });
      }),
      flame: of(3.2, 1, (b) => {
        // A cutting torch: gas under great pressure, narrow and even, with a hard edge.
        const out = b.press(2.4);
        b.wash(0, 3.4, 'bandpass', 880, 1.1, 1.3, 0.01, 0.01, out);
        b.wash(0, 3.4, 'bandpass', 2100, 0.9, 0.6, 0.01, 0.01, out);
        b.wash(0, 3.4, 'lowpass', 150, 0.8, 0.8, 0.01, 0.01, out);
      }),
      dies: of(3.1, 2, (b) => {
        b.steel(0, 340, METAL.box, { k: 0.4, long: 0.07 }, 0.8);
        b.body(0.01, 130, 70, { k: 0.6, long: 0.08 });
        b.wash(0.02, 2.9, 'bandpass', 2300, 0.9, 0.3, 0.02, 2.8, b.out, 900);
      }),
    },
  },
  guns: {
    b: {
      gunsUp: of(0.4, 1, (b) => {
        for (const [t, k] of [[0, 0.6], [0.16, 0.8], [0.27, 1]] as const) stroke(b, t, k, 260);
        b.wash(0, 0.4, 'lowpass', 160, 0.9, 0.8, 0.3, 0.08);
      }),
      guns: of(2, 1, (b) => {
        // Two hammers in turn: every blow can be told, the one deep, the other bright.
        const muzzle = b.press(2.4);
        for (let i = 0; i < 25; i++) {
          const deep = i % 2 === 0;
          b.body(i / 12, deep ? 130 : 175, deep ? 38 : 66, { k: deep ? 1.1 : 0.6, long: deep ? 0.12 : 0.06 }, muzzle);
          b.puff(i / 12, 'lowpass', b.about(deep ? 700 : 1500), 0.8, { k: deep ? 1 : 0.6, long: 0.04, soft: 0.0007 }, muzzle, 260);
          b.steel(i / 12 + 0.02, b.about(deep ? 230 : 340, 0.04), METAL.plate, { k: 0.3, long: 0.05 }, 0.8, b.out);
        }
      }),
      gunsDown: of(2.2, 2, (b) => {
        for (const [t, k] of [[0.1, 0.8], [0.24, 0.6], [0.44, 0.4]] as const) stroke(b, t, k, 260);
        b.wash(0, 0.8, 'lowpass', 200, 0.9, 0.8, 0.02, 0.7, b.out, 60);
        for (let i = 0, t = 0.7; t < 2.1; i++, t += 0.12 * 1.2 ** i) b.steel(t, b.between(700, 1400), METAL.box, { k: 0.12, long: 0.03 }, 1);
      }),
    },
    c: {
      gunsUp: of(0.5, 1, (b) => b.wash(0, 0.5, 'bandpass', 180, 2.2, 1.4, 0.4, 0.05, b.out, 760)),
      guns: of(2, 1, (b) => {
        // Cloth that tears: the shots melt into one saw over a turbine.
        const muzzle = b.press(2.6);
        for (let i = 0; i < 75; i++) gunBeat(b, i / 36, b.between(0.35, 0.6), 62, 0.5, muzzle);
        b.wash(0, 2.12, 'bandpass', 980, 1.3, 1.5, 0.01, 0.01, muzzle);
        b.wash(0, 2.12, 'lowpass', 140, 0.9, 0.35, 0.01, 0.01, muzzle);
      }),
      gunsDown: of(2.4, 2, (b) => {
        b.wash(0, 2.2, 'bandpass', 760, 2.2, 1, 0.01, 2.1, b.out, 90);
        b.wash(0, 1.4, 'lowpass', 160, 0.9, 0.9, 0.01, 1.3, b.out, 50);
      }),
    },
  },
};
