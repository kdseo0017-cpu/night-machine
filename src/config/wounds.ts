/**
 * Health, bleeding, wounds and pain (docs/design/body-rooms-care.md, 11 to 16). Numbers of that document [for testing]
 * unless a tag says otherwise. How fast a bed heals stands with the bed, and with the sick room.
 */

/** What a major injury does to an otter until its health is well up again. A share of 1 and a 0 change nothing. */
export interface InjuryDef {
  weight: number;
  /** Shares of its pace, of its speed at work other than fighting and care, and of its shots. */
  walk: number;
  work: number;
  fireRate: number;
  /** Damage it takes is multiplied by this, from the next hit on. */
  taken: number;
  /** Added to the hit chance, before the running machine takes its share of it. */
  hit: number;
  mood: number;
}

export interface WoundsConfig {
  /** Health never falls below this. */
  least: number;
  /** Health a second that every point of damage taken adds to the bleeding, and the most of it. */
  bleed: { perDamage: number; most: number };
  /** Seconds to stop a bleeding, one's own or another's, by the Medicine of whoever does it. */
  stopSeconds: number[];
  /** One that is down gets up from this health on. */
  upFrom: number;
  /** Health an hour for whoever lies on the floor. */
  floorPerHour: number;
  /** A hit that takes the health from above one of these to it or below injures. */
  injuredAt: number[];
  /** An injury is gone from this health on. */
  injuryOver: number;
  injuries: Record<string, InjuryDef>;
  /** Mood by health: the first that fits holds alone. `below` = less than, otherwise at most so much. */
  pain: { health: number; below: boolean; mood: number }[];
}

const NOTHING: InjuryDef = { weight: 1, walk: 1, work: 1, fireRate: 1, taken: 1, hit: 0, mood: 0 };

export const woundNumbers: WoundsConfig = {
  least: -100,
  bleed: { perDamage: 0.016, most: 1.6 },
  stopSeconds: [4.5, 4.3, 4.1, 3.9, 3.7, 3.5, 3.3, 3, 2.8, 2.6, 2.4, 2.2, 2],
  upFrom: 30,
  floorPerHour: 2,
  injuredAt: [30, 0],
  injuryOver: 80,
  injuries: {
    leg: { ...NOTHING, walk: 0.75 },
    arm: { ...NOTHING, work: 0.85, fireRate: 0.88 },
    ribs: { ...NOTHING, walk: 0.9, taken: 1.2 },
    sight: { ...NOTHING, weight: 0.5, hit: -0.15 },
    concussion: { ...NOTHING, weight: 0.5, mood: -10 },
  },
  pain: [
    { health: 25, below: false, mood: -10 },
    { health: 50, below: false, mood: -6 },
    { health: 75, below: true, mood: -3 },
  ],
};
