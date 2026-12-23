/** The list of first steps: short things to do, in the order in which they are needed [director 2026-12-23]. */
import type { Board } from '../sim/battle/battle';
import { readFuel } from '../sim/battle/devices';
import { fuelGoal } from '../sim/battle/era';

export interface GuideLine {
  text: string;
  done: boolean;
}

/** The lines as they are now. `built` = a base that starts with only the last of them left to do. `more` = others come later. */
export function guideLines(board: Board, built: boolean): { lines: GuideLine[]; more: boolean } {
  const { b, cfg, d, map } = board;
  const { objects } = cfg;
  const { store, elsewhere } = readFuel(board);
  // Shale is no worry before the first raid is over.
  const raided = b.records.length > (b.raid ? 1 : 0);
  const line = (text: string, test: boolean): GuideLine => ({ text, done: test || b.era.survived > 0 });
  const count = (test: (def: NonNullable<(typeof objects)[string]>) => boolean): number => b.objects.filter((o) => objects[o.def] && test(objects[o.def]!)).length;
  const first = [
    line('guide.walls', raided || d.rooms.length > 0),
    line('guide.beds', count((x) => x.bed) >= b.otters.length),
    line('guide.gear', count((x) => x.gearRack) > 0),
    line('guide.turret', Object.keys(map.mount).length >= 2 && count((x) => x.firingStep) > 0),
    line('guide.food', count((x) => x.device?.column === 'cooking') > 0 && Object.keys(b.crops).length > 0),
    line('guide.rack', count((x) => x.rackVolume > 0) > 0),
    line('guide.ore', (b.dug.ore ?? 0) > 0 || Object.keys(b.land.marked).length > 0),
    line('guide.smelter', count((x) => x.device?.makes.includes('steel') === true) > 0),
  ];
  const last = [line('guide.shale', b.era.dark || store + elsewhere >= fuelGoal(cfg)), line('guide.leave', b.era.dark && b.travel.phase === 'moving')];
  return { lines: built ? last : raided ? [...first, ...last] : first, more: !built && !raided };
}
