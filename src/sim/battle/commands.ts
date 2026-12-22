/** Handlers of the battle's commands. Payload shapes first (`badPayload`), then the rules. */
import type { CommandHandlers, CommandResult, StepContext } from '../../core/types';
import type { CommandType } from '../types';
import { at, edited, openBattle, type Battle, type Board } from './battle';
import { cancelJob, leaveJob, orderBuild, orderDemolish, orderMountMove, orderObjectMove, orderRepair, orderRepairAll } from './jobs';
import { outfitFor, route } from './otters';
import { otterFloor } from './placement';
import { upgradeCost } from './power';
import { callRaid, setLever } from './raid';
import { inBounds } from '../map/tiles';

type BattleCommand = Extract<
  CommandType,
  | 'raid.call'
  | 'lever.set'
  | 'otter.move'
  | 'crew.stance'
  | 'build.place'
  | 'mount.move'
  | 'object.move'
  | 'demolish.order'
  | 'repair.order'
  | 'repair.all'
  | 'job.cancel'
  | 'generator.upgrade'
>;

const OK: CommandResult = { ok: true };
const no = (reason: string): CommandResult => ({ ok: false, reason });
const BAD = no('badPayload');

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);

/** Runs a rule on the open battle. `calm` = refused while a raid is on. */
function inBattle(ctx: StepContext, calm: boolean, rule: (g: Battle) => CommandResult): CommandResult {
  const g = openBattle(ctx);
  if (!g) return no('noBattle');
  return calm && g.b.raid ? no('raidActive') : rule(g);
}

/** Can the player send this otter to the tile? The screen asks the same before it offers it. */
export function maySend(g: Board, id: number, tile: number): CommandResult {
  const o = g.b.otters.find((x) => x.id === id);
  if (!o) return no('noOtter');
  if (o.down) return no('otterDown');
  if (!inBounds(g.map, tile) || !otterFloor(g, tile, 'ordered')) return no('notFloor');
  return route(g, o, [tile], 'ordered') === null ? no('unreachable') : OK;
}

function moveOtter(g: Battle, id: number, tile: number): CommandResult {
  const may = maySend(g, id, tile);
  const o = g.b.otters.find((x) => x.id === id);
  if (!may.ok || !o) return may;
  leaveJob(g, o);
  if (o.outfit === outfitFor(g.b.leverDown)) o.post = -1;
  // Whoever was sent there before makes room.
  for (const x of g.b.otters) if (x.order === tile) x.order = -1;
  o.order = tile;
  if (at(g, o) === tile && !g.b.raid) o.order = -1;
  return OK;
}

export const battleHandlers: Pick<CommandHandlers, BattleCommand> = {
  'raid.call': (ctx) => inBattle(ctx, false, callRaid),
  'lever.set': (ctx, cmd) => (typeof cmd.down !== 'boolean' ? BAD : inBattle(ctx, false, (g) => setLever(g, cmd.down))),
  'otter.move': (ctx, cmd) => (!isInt(cmd.otter) || !isInt(cmd.tile) ? BAD : inBattle(ctx, false, (g) => moveOtter(g, cmd.otter, cmd.tile))),
  'crew.stance'(ctx, cmd) {
    if (cmd.stance !== 'post' && cmd.stance !== 'inside') return BAD;
    return inBattle(ctx, false, (g) => {
      g.b.stance = cmd.stance;
      for (const o of g.b.otters) {
        o.order = -1;
        // Whoever is changing clothes finishes that first.
        if (o.outfit === 'gear' && g.b.leverDown) o.post = -1;
      }
      return OK;
    });
  },
  'build.place': (ctx, cmd) =>
    typeof cmd.def !== 'string' || !isInt(cmd.tile) ? BAD : inBattle(ctx, true, (g) => orderBuild(g, cmd.def, cmd.tile)),
  'mount.move': (ctx, cmd) => (!isInt(cmd.from) || !isInt(cmd.to) ? BAD : inBattle(ctx, true, (g) => orderMountMove(g, cmd.from, cmd.to))),
  'object.move': (ctx, cmd) =>
    !isInt(cmd.object) || !isInt(cmd.tile) || typeof cmd.turned !== 'boolean'
      ? BAD
      : inBattle(ctx, true, (g) => orderObjectMove(g, cmd.object, cmd.tile, cmd.turned)),
  'demolish.order': (ctx, cmd) => (!isInt(cmd.tile) ? BAD : inBattle(ctx, true, (g) => orderDemolish(g, cmd.tile))),
  'repair.order': (ctx, cmd) => (!isInt(cmd.tile) ? BAD : inBattle(ctx, false, (g) => orderRepair(g, cmd.tile))),
  'repair.all': (ctx) => inBattle(ctx, false, orderRepairAll),
  'job.cancel': (ctx, cmd) => (!isInt(cmd.job) ? BAD : inBattle(ctx, false, (g) => cancelJob(g, cmd.job))),
  'generator.upgrade': (ctx) =>
    inBattle(ctx, true, (g) => {
      if (g.b.leverDown) return no('leverDown');
      const cost = upgradeCost(g.config, g.b.powerLevel);
      if (cost === null) return no('maxLevel');
      if (g.b.materials < cost) return no('noMaterials');
      g.b.materials -= cost;
      g.b.powerLevel++;
      ctx.emit({ type: 'power.level', level: g.b.powerLevel });
      edited(g);
      return OK;
    }),
};
