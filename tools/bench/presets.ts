/**
 * Typical bases, by the day of a raid: what differs from the plain one (./layout.ts, `PLAIN`). Set by hand between two
 * sources, and to be looked at again when the rules move (docs/BENCH.md): the bases of 25 bot games at their alarms
 * (`npm run arena -- trust bases`), and the director's own of a recorded game. Two modules inside the walls are the
 * director's; most bots leave the second one open. The monsters are the ones that came to such bases on these days.
 */
export const PRESETS: Record<string, Record<string, unknown>> = {
  // Bots 7 to 12 basic turrets, the director 8.
  day5: { modules: 2, turrets: { turret: 8 }, monsters: { shelled: 3, shard: 18 }, 'otters.mood': 57 },
  // Bots 7 to 13 and mostly a mortar, the director 8 and a mortar.
  day10: { modules: 2, turrets: { turret: 8, mortar: 1 }, monsters: { shelled: 4, shard: 26 }, 'otters.mood': 56 },
  // Bots 9 to 13 and a mortar, the director 8, two mortars and a flame.
  day15: { modules: 2, turrets: { turret: 10, mortar: 1, flame: 1 }, monsters: { shelled: 4, shard: 28 }, 'otters.mood': 55 },
  // Only the bots that grow come this far with more than one module closed; nobody has played it by hand yet.
  day25: { modules: 4, tier: 2, turrets: { turret: 12, mortar: 1 }, monsters: { shelled: 6, shard: 40 }, 'otters.mood': 57, 'otters.shooting': 2 },
};
