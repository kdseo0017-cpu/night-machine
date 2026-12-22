import type { System } from '../../core/types';
import { openBattle } from './battle';
import { landShells, runTurrets } from './guns';
import { runMonsters } from './monsters';
import { runOtters } from './otters';
import { endRaidIfCleared } from './raid';
import { runDoors } from './wreck';

/**
 * The whole battle, in one fixed order per tick: doors, monsters, shells landing, turrets, otters, then the end
 * of the raid. On the real clock: a fight never stands still.
 */
export const battleSystem: System = {
  id: 'battle',
  clock: 'real',
  update(ctx) {
    const g = openBattle(ctx);
    if (!g) return;
    runDoors(g);
    runMonsters(g);
    if (ctx.world.over) return;
    landShells(g);
    runTurrets(g);
    runOtters(g);
    endRaidIfCleared(g);
  },
};
