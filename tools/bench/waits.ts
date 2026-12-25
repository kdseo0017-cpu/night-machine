/**
 * Plans that wait although nothing is missing: the goods lie ready, or what they are made of does, and hour after hour
 * nobody does anything for them. The bot goes on playing, so it is told apart from the reasons for INVALID (./watchman.ts),
 * and the numbers of the game stay good. Whose doing it is, the line only hints at: an otter that has crafting marked first
 * and sits at the smelter was sent there by the game; when research is marked higher, whoever set the table wanted that.
 * Only hours count in which one can build: the machine stands, no raid is on, the place is free and an otter is in its
 * shift. A plan whose turn has not come is no news either: an hour in which one placed before it got on is not counted.
 */
import type { Goods } from '../../src/config';
import { MARKS } from '../../src/config/day';
import type { Sim, World } from '../../src/core/types';
import { readBattle } from '../../src/sim/battle/battle';
import { calendarTick, dutyOf, hourTicks, skyAt } from '../../src/sim/battle/calendar';
import { deviceStatus, inputsOf } from '../../src/sim/battle/devices';
import { total } from '../../src/sim/battle/goods';
import { jobShut } from '../../src/sim/battle/jobs';
import type { BattleState, DeckObject, Job } from '../../src/sim/battle/types';

/** Hours in which one can build that a plan may wait with everything there for it. */
export const WAIT_HOURS = 12;

export interface Wait {
  def: string;
  day: number;
  hours: number;
  /** Was it still waiting when the game ended? */
  open: boolean;
  /** What had still to be made for it, and what the bench for it said in the hour it became a stall. */
  why: string;
}

interface Plan {
  mark: string;
  waited: number;
  told: Wait | null;
}

export class Waits {
  readonly list: Wait[] = [];
  private readonly every: number;
  private plans = new Map<number, Plan>();

  constructor(private readonly sim: Sim) {
    this.every = hourTicks(sim.config);
  }

  /** After each step. */
  see(world: World): void {
    const b = world.state.battle;
    if (!b || world.clock.tick % this.every !== 0 || b.raid || b.leverDown || b.travel.phase !== 'anchored') return;
    const { config } = this.sim;
    const now = calendarTick(b, world.clock);
    const g = readBattle(this.sim, world);
    if (!g || !b.otters.some((o) => !o.down && dutyOf(config, now, o) === 'work')) return;
    // `total` counts what lies at the plans as well, and that is spoken for.
    const free = (item: string): number => b.jobs.reduce((n, x) => n - (x.got[item] ?? 0), total(b, item));
    const left: Goods = {};
    const next = new Map<number, Plan>();
    let moved = false;
    for (const j of b.jobs) {
      const makers = new Map<string, DeckObject>();
      const ready = this.covers(g.b.objects, left, free, j, makers);
      const mark = JSON.stringify([j.got, j.done, [...makers].map(([item, o]) => [item, b.made[item] ?? 0, o.makes, o.progress, o.holds])]);
      const plan = this.plans.get(j.id) ?? { mark: '', waited: 0, told: null };
      next.set(j.id, plan);
      const gotOn = plan.mark !== mark || j.otter >= 0;
      plan.mark = mark;
      if (gotOn || !ready) {
        plan.waited = 0;
        plan.told = null;
      } else if (!moved && jobShut(g, j) === null) {
        plan.waited++;
        if (plan.told) plan.told.hours = plan.waited;
        else if (plan.waited > WAIT_HOURS) {
          const why = [...makers].map(([item, o]) => `${item} to be made, ${o.def} ${deviceStatus(g, o)}${this.busy(b, o)}`).join(', ') || 'all goods there';
          plan.told = { def: j.def, day: skyAt(config, now).day, hours: plan.waited, open: true, why };
          this.list.push(plan.told);
        }
      }
      moved ||= gotOn;
    }
    this.plans = next;
    const open = new Set([...next.values()].map((p) => p.told));
    for (const w of this.list) w.open = open.has(w);
  }

  /** Where the otters are that have this work marked highest, and how it is marked. */
  private busy(b: BattleState, o: DeckObject): string {
    const column = this.sim.config.battle.objects[o.def]?.device?.column;
    if (!column) return '';
    const top = MARKS.find((mark) => mark !== 'never' && b.otters.some((x) => !x.down && x.marks[column] === mark));
    const at = b.otters.filter((x) => !x.down && x.marks[column] === top).map((x) => b.objects.find((d) => d.id === x.device)?.def ?? 'no device');
    return top ? `; ${column} is marked '${top}' at most, by otters at: ${[...new Set(at)].join(', ')}` : `; nobody may do ${column}`;
  }

  /** Takes what a plan still needs out of what is left; what is not there must be made from what is. */
  private covers(objects: readonly DeckObject[], left: Goods, stock: (item: string) => number, j: Job, makers: Map<string, DeckObject>): boolean {
    const take = (item: string, n: number, deep: number): boolean => {
      left[item] ??= stock(item);
      const there = Math.min(left[item] as number, n);
      left[item] = (left[item] as number) - there;
      const lack = n - there;
      if (lack <= 0) return true;
      if (deep === 0) return false;
      const maker = objects.find((o) => this.sim.config.battle.objects[o.def]?.device?.makes.includes(item));
      const device = maker && this.sim.config.battle.objects[maker.def]?.device;
      if (!maker || !device) return false;
      makers.set(item, maker);
      const inputs = inputsOf(device, item);
      return inputs.length > 0 && inputs.every((input) => take(input.item, input.per * lack, deep - 1));
    };
    return Object.entries(j.cost).every(([item, n]) => take(item, n - (j.got[item] ?? 0), 3));
  }
}
