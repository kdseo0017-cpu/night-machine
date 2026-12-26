import type { System } from '../../core/types';
import { openBattle } from './battle';
import { landShells, runTurrets } from './guns';
import { runHeat } from './heat';
import { runMonsters } from './monsters';
import { runOtters } from './otters';
import { runDevices, updateFuelMarks } from './devices';
import { runEra } from './era';
import { runFood, runTargets } from './food';
import { runGenerator } from './generator';
import { orderRepairs } from './jobs';
import { assignHelp } from './mind';
import { shutModules } from './modules';
import { runNeeds } from './needs';
import { endRaidIfCleared, endStuckRaid, runRaidClock, runSignal } from './raid';
import { runBunker, runRescue } from './rescue';
import { runWatch, settleIdle } from './pastime';
import { runShocks } from './shock';
import { runTravel } from './travel';
import { runWounds } from './wounds';
import { runDoors } from './wreck';

/** Life aboard: fuel, devices, food, needs, the calendar, the next raid, a call for help. */
export const colonySystem: System = {
  id: 'colony',
  update(ctx) {
    const g = openBattle(ctx);
    if (!g) return;
    runGenerator(g);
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
 * their wounds, then the end of the raid and an otter that comes aboard.
 */
export const battleSystem: System = {
  id: 'battle',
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
