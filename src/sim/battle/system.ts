import type { System } from '../../core/types';
import { openBattle } from './battle';
import { landShells, runTurrets } from './guns';
import { runMonsters } from './monsters';
import { runOtters } from './otters';
import { burnFuel, runDevices, updateFuelMarks } from './devices';
import { runEra } from './era';
import { endRaidIfCleared, endStuckRaid, runRaidClock, runSignal } from './raid';
import { anchorNow, runTravel } from './travel';
import { runDoors } from './wreck';

/** Everything that waits while a fight has the colony clock stopped: fuel, devices, the calendar, the next raid. */
export const colonySystem: System = {
  id: 'colony',
  clock: 'colony',
  update(ctx) {
    const g = openBattle(ctx);
    if (!g) return;
    if (g.b.travel.phase === 'moving' && !burnFuel(g)) {
      ctx.emit({ type: 'fuel.empty' });
      anchorNow(g);
    }
    runDevices(g);
    updateFuelMarks(g);
    runSignal(g);
    runEra(g);
    if (!ctx.world.over) runRaidClock(g);
  },
};

/**
 * The machine and the fight, in one fixed order per tick: driving, doors, monsters, shells landing, turrets, otters,
 * then the end of the raid. On the real clock: a fight never stands still.
 */
export const battleSystem: System = {
  id: 'battle',
  clock: 'real',
  update(ctx) {
    const g = openBattle(ctx);
    if (!g || ctx.world.over) return;
    runTravel(g);
    runDoors(g);
    runMonsters(g);
    if (ctx.world.over) return;
    landShells(g);
    runTurrets(g);
    runOtters(g);
    endStuckRaid(g);
    endRaidIfCleared(g);
  },
};
