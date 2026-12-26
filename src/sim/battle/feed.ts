/** How long the raw goods aboard keep the machines busy that work them up, for the window about the dark era. It only reads. */
import type { BattleConfig, DeckObjectDef } from '../../config';
import type { Board } from './battle';
import { dutyOf, hourTicks } from './calendar';
import { objectDef } from './derive';
import { beyond, paceHere, roomFactor } from './devices';
import { total } from './goods';
import { skillSpeed } from './skills';
import type { DeckObject } from './types';

/** Does this machine work up what comes out of the ground, one thing into one other? */
const melts = (cfg: BattleConfig, { device }: DeckObjectDef): boolean => !!device?.takes && !device.recipes && Object.values(cfg.terrain).some(({ item }) => item === device.takes?.item);

/** The goods out of the ground that such machines take. */
export function rawKinds(cfg: BattleConfig): string[] {
  return [...new Set(Object.values(cfg.objects).filter((def) => melts(cfg, def)).map((def) => def.device?.takes?.item ?? ''))];
}

export interface Feed {
  /** Whole pieces aboard that can be reached on the road, those in the machines and in paws too. */
  aboard: number;
  /** Days for which they are enough; null = no machine that is switched on stands for them, or nobody may work there. */
  days: number | null;
}

/**
 * What the machines of the raw goods use up in a day: in every hour as many of them as there are otters on duty who may do
 * the work, the fastest first, one at each. Reckoned at full power, by skill and room; hunger, mood and wounds change from
 * hour to hour and are left out, and so is all other work these otters have.
 */
export function feedOf(g: Board, item: string): Feed {
  const aboard = Math.max(0, total(g.b, item) - beyond(g, item).amount);
  const uses = (o: DeckObject): number => {
    const { device } = objectDef(g.cfg, o);
    return device?.takes ? paceHere(g, device, o.makes, o) * device.takes.per * roomFactor(g, o) : 0;
  };
  const machines = g.b.objects
    .filter((o) => o.on && melts(g.cfg, objectDef(g.cfg, o)) && objectDef(g.cfg, o).device?.takes?.item === item)
    .sort((p, q) => uses(q) - uses(p));
  let aDay = 0;
  for (let h = 0; h < g.cfg.time.hoursPerDay; h++) {
    const crew = g.b.otters.filter((o) => !o.down && o.activity !== 'cure' && dutyOf(g.config, h * hourTicks(g.config), o) === 'work');
    for (const o of machines) {
      const { device } = objectDef(g.cfg, o);
      if (!device) continue;
      const { column } = device;
      const skill = column === '' ? '' : g.cfg.skills.columns[column];
      const may = crew.filter((x) => column !== '' && x.marks[column] !== 'never').sort((p, q) => skillSpeed(g, q, skill) - skillSpeed(g, p, skill))[0];
      if (device.crewed && !may) continue;
      if (device.crewed && may) crew.splice(crew.indexOf(may), 1);
      aDay += uses(o) * (device.crewed && may ? skillSpeed(g, may, skill) : 1);
    }
  }
  return { aboard, days: aDay > 0 ? aboard / aDay : null };
}
