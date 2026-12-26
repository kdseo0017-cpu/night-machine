/** The list of first steps: short things to do, in the order in which they are needed [director 2026-12-23]. */
import type { Board } from '../sim/battle/battle';
import { hourTicks, type Sky } from '../sim/battle/calendar';
import { asksNothing, isDish } from '../sim/battle/food';
import { markedTiles } from '../sim/battle/outside';
import { ammoOf } from '../sim/battle/rounds';

export interface GuideLine {
  text: string;
  done: boolean;
  /** Only a part of it is still to be done: the texts that say it in its place. */
  left?: string[];
}

/** How long a line that is done stays on the list, struck through, in milliseconds. */
export const DONE_MS = 4000;

/** What of the list stands on the screen: a line that is done leaves it after a moment, and the rest move up. */
export class GuideList {
  private since = new Map<string, number>();
  private fresh = true;

  /** `now` = the clock of the screen in milliseconds. */
  standing(lines: readonly GuideLine[], now: number): GuideLine[] {
    // What was done before the list was first seen is not told again.
    const from = this.fresh ? -Infinity : now;
    this.fresh = false;
    for (const { text, done } of lines) {
      if (!done) this.since.delete(text);
      else if (!this.since.has(text)) this.since.set(text, from);
    }
    return lines.filter(({ text, done }) => !done || now - (this.since.get(text) as number) < DONE_MS);
  }

  clear(): void {
    this.since.clear();
    this.fresh = true;
  }
}

/** The lines as they are now. `built` = a base that starts with only the last of them left to do. `more` = others come later. */
export function guideLines(board: Board, built: boolean, sky: Pick<Sky, 'dark' | 'toDark'>): { lines: GuideLine[]; more: boolean } {
  const { b, cfg, d, map } = board;
  const { objects } = cfg;
  // Fuel is no worry before the first raid is over.
  const raided = b.records.length > (b.raid ? 1 : 0);
  const line = (text: string, test: boolean): GuideLine => ({ text, done: test || b.era.survived > 0 });
  const count = (test: (def: NonNullable<(typeof objects)[string]>) => boolean): number => b.objects.filter((o) => objects[o.def] && test(objects[o.def]!)).length;
  const food = {
    'guide.food.stove': count((x) => x.device?.column === 'cooking') > 0,
    'guide.food.meals': Object.keys(b.targets).some((item) => isDish(board, item) && !asksNothing(board, item)),
    'guide.food.crops': Object.keys(b.crops).length > 0,
  };
  const parts = Object.entries(food).flatMap(([text, seen]) => (seen ? [] : [text]));
  const meals = line('guide.food', parts.length === 0);
  if (!meals.done && parts.length < Object.keys(food).length) meals.left = parts;
  const ordered = (item: string | undefined): boolean => item === undefined || !asksNothing(board, item) || b.targets[item]?.paused === true;
  const first = [
    line('guide.walls', raided || d.rooms.length > 0),
    line('guide.beds', count((x) => x.bed && !x.forPatients) >= b.otters.length),
    line('guide.gear', count((x) => x.gearRack) > 0),
    line('guide.turret', Object.keys(map.mount).length >= 2 && count((x) => x.firingStep) > 0 && (raided || Object.values(map.mount).every((x) => ordered(ammoOf(cfg, x.def)?.item)))),
    meals,
    line('guide.rack', count((x) => x.rackVolume > 0) > 0),
    line('guide.ore', (b.dug.ore ?? 0) > 0 || markedTiles(board).some((tile) => (board.d.land[tile] ?? 0) !== 0)),
    line('guide.smelter', count((x) => x.device?.makes.includes('steel') === true) > 0),
  ];
  // Leaving is no step to take in the weeks before: it comes with the notice.
  const soon = built || sky.dark || sky.toDark <= cfg.era.noticeHours * hourTicks(board.config);
  const last = [line('guide.tank', b.era.dark || count((x) => x.tankVolume > 0) > 0), ...(soon ? [line('guide.leave', b.era.dark && b.travel.phase === 'moving')] : [])];
  return { lines: built ? last : raided ? [...first, ...last] : first, more: !built && (!raided || (!soon && b.era.survived === 0)) };
}
