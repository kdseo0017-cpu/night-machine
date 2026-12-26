/**
 * The six weapons on trial, each behind the same small door (together.ts). A weapon's own files stay as its session wrote
 * them; what they ask for in words of their own is translated here. Pictures only: no rule of the game is in it.
 */
import type { Guest, Stage } from '../../src/ui/look/fx';
import type { Field, Place, Trial } from './pack';
import { pack as autocannon } from './packs/autocannon';
import { pack as fire } from './packs/fire';
import { LightGuest } from './packs/light';
import { pack as pulse } from './packs/pulse';
import { pack as thermite } from './packs/thermite';
import { RailTrial, type Field as RailField } from './rail/shot';

export type Id = 'rockets' | 'autocannon' | 'thermite' | 'rail' | 'pulse' | 'light';
export interface Deck {
  x: number;
  y: number;
}
/** What a weapon does to the crowd, in the words of all of them. */
export type Ground = Field & RailField;
export interface Mounted {
  guest: Guest;
  /** Where they stand, in tiles from the corner of the base. */
  set(places: readonly Place[], deck: Deck): void;
  /** The first one fires after so many seconds. */
  wind(seconds: number): void;
  /** Its next shot is meant for that place, in tiles from the corner of the base, if it can be told. */
  aimFor?(x: number, y: number, deck: Deck): void;
  ready(): boolean;
}
export interface Mount {
  id: Id;
  name: string;
  /** Tiles it takes, across and deep. */
  tiles: readonly [number, number];
  make(stage: Stage, field: Ground): Mounted;
}

const ofPack = (id: Id, name: string, tiles: readonly [number, number], made: (stage: Stage, field: Field) => Trial, form: string): Mount => ({
  id, name, tiles,
  make(stage, field) {
    const trial = made(stage, field);
    return {
      guest: trial,
      set: (places, deck) => trial.set(id, form, places.map((p) => ({ ...p, x: deck.x + p.x, y: deck.y + p.y }))),
      wind: (seconds) => trial.wind?.(seconds),
      aimFor: (x, y, deck) => trial.aimFor?.(deck.x + x, deck.y + y),
      ready: () => trial.ready(),
    };
  },
});

/** `thrown` of somebody of whom nothing is left. */
export const ASH = -1;
/** The beam charges for so long before it strikes. */
const CHARGE = 6;
/** Its strike alone fills the budget of great flashes: around it nobody else has one. Seconds, as its session has asked for. */
const QUIET = { before: 0.2, after: 0.8 };

export const MOUNTS: readonly Mount[] = [
  ofPack('rockets', '로켓', [2, 2], fire.make, 'tubes'),
  ofPack('autocannon', '기관포', [2, 2], autocannon.make, 'rotary'),
  ofPack('thermite', '테르밋포', [2, 2], thermite.make, 'rain'),
  ofPack('pulse', '펄스', [1, 1], pulse.make, 'three'),
  {
    id: 'rail', name: '레일건', tiles: [2, 3],
    make(stage, field) {
      const trial = new RailTrial(stage, field);
      trial.first = true; // the giant stands in its lane, and one shot is all one sees of it here
      return {
        guest: trial,
        // It knows one module, at whose eastern wall it stands.
        set(places, deck) {
          const wide = 9, off = Math.floor(((places[0]?.x ?? 0) - 0.5) / wide) * wide;
          trial.set(places.map((p) => ({ x: p.x - off, y: p.y, angle: p.angle })), { x: deck.x + off, y: deck.y, size: wide });
        },
        wind: (seconds) => trial.wind(Math.max(0.01, seconds - 0.5)),
        ready: () => trial.ready(),
      };
    },
  },
  {
    id: 'light', name: '빛줄기', tiles: [3, 3],
    make(stage, field) {
      const guest = new LightGuest({
        ...stage,
        kill: (id, how) => field.strike([{ id, angle: how.angle, thrown: how.ash ? ASH : how.thrown, heat: how.heat }]),
        sound: () => {},
      });
      let late = 0, age = 0;
      return {
        guest: {
          update(dt, board, show) {
            late -= dt;
            const was = age % guest.course;
            if (late <= 0) age += dt;
            const now = age % guest.course;
            if (was < CHARGE - QUIET.before && now >= CHARGE - QUIET.before) stage.hold(QUIET.before + QUIET.after);
            guest.update(late > 0 ? 0 : dt, board, show);
          },
          light: (rig, calm) => guest.light(rig, calm),
          draw: (s, at) => guest.draw(s, at),
          over: () => guest.over(),
          adapt: (tier) => guest.adapt(tier),
          hotAir: () => guest.heat,
          get ready() {
            return guest.ready;
          },
          get dim() {
            return guest.dim;
          },
          dispose: () => guest.dispose(),
        },
        aimFor: (x, y) => guest.aimFor(x, y),
        // One tower on the northern wall, the gun inside.
        set: () => guest.set(1, 1, 3),
        wind(seconds) {
          guest.set(1, 1, 3);
          late = Math.max(0, seconds - CHARGE);
          age = 0;
        },
        ready: () => guest.ready,
      };
    },
  },
];
export const mountOf = (id: Id): Mount => MOUNTS.find((m) => m.id === id) as Mount;
