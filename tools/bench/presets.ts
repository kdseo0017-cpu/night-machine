/**
 * Typical bases, by the day of a raid: what differs from the plain one (./layout.ts, `PLAIN`). Set by hand between two
 * sources, and to be looked at again when the rules move (docs/BENCH.md): the bases of 25 bot games at their alarms
 * (`npm run arena -- trust bases`), and the director's own of a recorded game. Two modules inside the walls are the
 * director's; most bots leave the second one open. The monsters are the ones that came to such bases on these days.
 */
export const PRESETS: Record<string, Record<string, unknown>> = {
  // Not typical, but simple, to measure what draws monsters (docs/OPEN_QUESTIONS.md, B3-D16): one door, a turret on each corner.
  door: { doors: [[6, 0]], furniture: 'none', turrets: { turret: [[0, 0], [8, 0], [0, 8], [8, 8]] }, monsters: { shard: 30 }, side: 'north' },
  // A door in the middle of each side with a flame turret on one side of it and a basic one on the other: `doors=0` is the same without the bait.
  bait: {
    doors: [[4, 0], [8, 4], [4, 8], [0, 4]], furniture: 'none', tier: 2, monsters: { shard: 45 },
    turrets: { turret: [[3, 0], [8, 3], [5, 8], [0, 5]], flame: [[5, 0], [8, 5], [3, 8], [0, 3]] },
  },
  // Bots 7 to 12 basic turrets, the director 8.
  day5: { modules: 2, turrets: { turret: 8 }, monsters: { shelled: 3, shard: 18 }, 'otters.mood': 57 },
  // Bots 7 to 13 and mostly a mortar, the director 8 and a mortar.
  day10: { modules: 2, turrets: { turret: 8, mortar: 1 }, monsters: { shelled: 4, shard: 26 }, 'otters.mood': 56 },
  // Bots 9 to 13 and a mortar, the director 8, two mortars and a flame.
  day15: { modules: 2, turrets: { turret: 10, mortar: 1, flame: 1 }, monsters: { shelled: 4, shard: 28 }, 'otters.mood': 55 },
  // Only the bots that grow come this far with more than one module closed; nobody has played it by hand yet.
  day25: { modules: 4, tier: 2, turrets: { turret: 12, mortar: 1 }, monsters: { shelled: 6, shard: 40 }, 'otters.mood': 57, 'otters.shooting': 2 },
};
