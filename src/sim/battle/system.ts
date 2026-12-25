import type { System } from '../../core/types';
import { openBattle } from './battle';
import { landShells, runTurrets } from './guns';
import { runHeat } from './heat';
import { runMonsters } from './monsters';
import { runOtters } from './otters';
import { burnFuel, runDevices, updateFuelMarks } from './devices';
import { runEra } from './era';
import { runFood, runTargets } from './food';
import { clearRoom, orderRepairs } from './jobs';
import { assignHelp } from './mind';
import { shutModules } from './modules';
import { runNeeds } from './needs';
import { endRaidIfCleared, endStuckRaid, runRaidClock, runSignal } from './raid';
import { runBunker, runRescue } from './rescue';
import { runWatch, settleIdle } from './pastime';
import { runShocks } from './shock';
import { runDry, runTravel } from './travel';
import { runWounds } from './wounds';
import { runDoors } from './wreck';

/** Everything that waits while a fight has the colony clock stopped: fuel, devices, the calendar, the next raid, a call for help. */
export const colonySystem: System = {
  id: 'colony',
  clock: 'colony',
  update(ctx) {
    const g = openBattle(ctx);
    if (!g) return;
    // The last step before a stop is driven on fuel too.
    const { phase, step } = g.b.travel;
    if ((phase === 'moving' || step.done > 0) && !burnFuel(g) && phase === 'moving') {
      ctx.emit({ type: 'fuel.empty' });
      runDry(g);
    }
    runDevices(g);
    runTargets(g);
    runFood(g);
    runNeeds(g);
    if (ctx.world.over) return;
    updateFuelMarks(g);
    runSignal(g);
    runEra(g);
    if (ctx.world.over) return;
    runRaidClock(g);
    runRescue(g);
  },
};

/**
 * The machine and the fight, in one fixed order per tick: shockwaves, driving, doors, monsters, shells landing, heat, turrets, otters,
 * their wounds, then the end of the raid and an otter that comes aboard. On the real clock: a fight never stands still.
 */
export const battleSystem: System = {
  id: 'battle',
  clock: 'real',
  update(ctx) {
    const g = openBattle(ctx);
    if (!g || ctx.world.over) return;
    runShocks(g);
    runTravel(g);
    runDoors(g);
    runMonsters(g);
    if (ctx.world.over) return;
    landShells(g);
    runHeat(g);
    runTurrets(g);
    // Repairs need no word, in a raid neither.
    if (!g.b.leverDown) orderRepairs(g);
    clearRoom(g);
    assignHelp(g);
    runWatch(g);
    runOtters(g);
    runWounds(g);
    if (ctx.world.over) return;
    settleIdle(g);
    shutModules(g);
    endStuckRaid(g);
    endRaidIfCleared(g);
    runBunker(g);
  },
};
