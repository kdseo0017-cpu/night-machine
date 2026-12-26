/**
 * The rescue of the fourth otter: a distress signal, the drive there, a fight from the base, and the otter joins
 * (docs/design/raids-screen.md, 6). That there is one, that it is won from the base and that its fight is 1.1 to 1.2 times
 * the raid before it [director 2026-12-25]; every other number [baseline of 2026-12-25, for testing] unless a tag says otherwise.
 */
import type { Skill } from './skills';

export interface RescueConfig {
  /** Off = nobody calls (tests). */
  on: boolean;
  /** Otters there can be at most. A fifth and later ones are to be drawn like any otter (`drawOtter`), filling no gaps, and shown beforehand [director 2026-12-26]; there are none yet. */
  crewMost: number;
  /** The call comes after the end of this ordinary raid, so many hours later: any time between the two. */
  afterRaid: number;
  waitHours: { from: number; to: number };
  /** None comes in the time in which no raid starts, nor with this many hours or fewer to the dark. */
  clearHours: number;
  /** Hours it can be heard. It goes out sooner at the warning before the dark. */
  lastsHours: number;
  /** One that was missed comes again after so many days, from another place. */
  againDays: { from: number; to: number };
  bunker: {
    /** Its tiles on the ground. The door is in the middle of the lower side. */
    w: number;
    h: number;
    /** Tiles of bare ground around it. */
    margin: number;
    /** Tiles from the hull to it, and how often a place is drawn before the nearest that will do is taken. */
    from: number;
    to: number;
    tries: number;
  };
  guards: {
    /** They stand within this many tiles of the bunker. */
    around: number;
    /** Tiles from the hull to the ground where they stand: the machine drives no nearer than `near`; anchored at `far` or nearer, it wakes them. */
    near: number;
    far: number;
    /** How many there are: this many times the last ordinary raid, any size between the two. */
    size: { from: number; to: number };
    /**
     * The kinds among them, besides the ordinary one of the raids: each a share of the monsters, and each monster of it
     * takes the room of so many ordinary ones. A monster that commands the others is added here when there is one.
     */
    kinds: { monster: string; share: number; room: number }[];
  };
  /** After the end of an ordinary raid the monsters at a bunker leave the machine alone for so many hours. */
  restHours: number;
  /** The otter sets out for the machine as long as there are more than this many hours to the dark. */
  boardHours: number;
  otter: {
    /**
     * Three skills, the first of this row: those of `gaps` that nobody of the crew has a talent for, the one whose best is
     * lowest first; then those of `lesser`, in the same way; then `helps`, the one in which the levels of the whole crew
     * together are lowest first. The order of the lists decides between equals.
     */
    gaps: Skill[];
    lesser: Skill[];
    helps: Skill[];
    /** How often it has the better talent in the first and the usual one in the second; else it has the usual one in all three. */
    genius: number;
    /** Their levels. With the better talent the third stays as it was drawn. */
    levels: readonly [first: number, second: number, third: number];
    mood: number;
  };
}

export const rescueNumbers: RescueConfig = {
  on: true,
  crewMost: 4, // the first otter that is found [director 2026-12-25]; more come later
  afterRaid: 3, // [director 2026-12-25]: at a distance from the third raid
  waitHours: { from: 18, to: 24 },
  clearHours: 24,
  lastsHours: 72,
  againDays: { from: 2, to: 3 }, // [ops, for testing]
  bunker: { w: 5, h: 4, margin: 1, from: 40, to: 70, tries: 200 }, // its size and margin [Claude, for testing]
  guards: {
    around: 4, // [Claude, for testing]
    near: 10,
    far: 15,
    size: { from: 1.1, to: 1.2 }, // [director 2026-12-25]
    kinds: [{ monster: 'shelled', share: 0.125, room: 3 }], // as in the raids
  },
  restHours: 2, // [Claude, for testing]
  boardHours: 1, // [Claude, for testing]
  otter: {
    // It fills the gaps of the crew, with three talents or with a better one and one more [director 2026-12-26].
    gaps: ['shooting', 'crafting', 'construction', 'research', 'mining'], // [ops, for testing]
    lesser: ['medicine', 'cooking', 'farming'], // [ops, for testing]
    helps: ['crafting', 'construction', 'mining'], // not research: one bench needs one researcher [ops, for testing]
    genius: 0.5, // [ops, for testing]
    levels: [5, 4, 3], // [ops, for testing]
    mood: 50,
  },
};
