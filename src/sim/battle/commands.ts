/** Handlers of the battle's commands. Payload shapes first (`badPayload`), then the rules. */
import type { CommandHandlers, CommandResult, StepContext } from '../../core/types';
import type { CommandType } from '../types';
import { at, openBattle, type Battle, type Board } from './battle';
import { cancelJob, leaveWork, orderBuild, orderDemolish, orderMountMove, orderObjectMove, orderRepair, orderRepairAll } from './jobs';
import { interrupt, outfitFor, route } from './otters';
import { otterFloor } from './placement';
import { callRaid, orderTravel, setLever } from './raid';
import { full, heartOf } from './devices';
import { change, putDown, rackAt, rackGroup } from './goods';
import { objectDef } from './derive';
import { recheckHauls } from './jobs';
import type { Otter } from './types';
import { inBounds } from '../map/tiles';

type BattleCommand = Extract<
  CommandType,
  | 'lever.set'
  | 'travel.set'
  | 'otter.arm'
  | 'device.make'
  | 'device.limit'
  | 'rack.accept'
  | 'fuel.fill'
  | 'debug.raid'
  | 'debug.goods'
  | 'otter.move'
  | 'crew.stance'
  | 'build.place'
  | 'mount.move'
  | 'object.move'
  | 'demolish.order'
  | 'repair.order'
  | 'repair.all'
  | 'job.cancel'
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

/** Only an otter called to fight goes where the player clicks [director]: armed by hand, or by the lever. */
export function commandable(g: Board, o: Otter): boolean {
  return !o.down && outfitFor(o, g.b.leverDown) === 'gear';
}

/** Can the player send this otter to the tile? The screen asks the same before it offers it. */
export function maySend(g: Board, id: number, tile: number): CommandResult {
  const o = g.b.otters.find((x) => x.id === id);
  if (!o) return no('noOtter');
  if (o.down) return no('otterDown');
  if (!commandable(g, o)) return no('notArmed');
  if (!inBounds(g.map, tile) || !otterFloor(g, tile, 'ordered')) return no('notFloor');
  return route(g, o, [tile], 'ordered') === null ? no('unreachable') : OK;
}

function moveOtter(g: Battle, id: number, tile: number): CommandResult {
  const may = maySend(g, id, tile);
  const o = g.b.otters.find((x) => x.id === id);
  if (!may.ok || !o) return may;
  leaveWork(g, o);
  o.asleep = false;
  if (o.outfit === outfitFor(o, g.b.leverDown)) o.post = -1;
  // Whoever was sent there before makes room.
  for (const x of g.b.otters) if (x.order === tile) x.order = -1;
  o.order = tile;
  if (at(g, o) === tile && !g.b.raid) o.order = -1;
  return OK;
}

function armOtter(g: Battle, id: number, on: boolean): CommandResult {
  const o = g.b.otters.find((x) => x.id === id);
  if (!o) return no('noOtter');
  if (o.down) return no('otterDown');
  if (o.armed === on) return no('unchanged');
  o.armed = on;
  o.order = -1;
  // With the lever down it wears its gear anyway.
  if (!g.b.leverDown) interrupt(g, o);
  return OK;
}

function chooseMake(g: Battle, id: number, item: string): CommandResult {
  const o = g.d.objects.get(id);
  const device = o && objectDef(g.cfg, o).device;
  if (!o || !device) return no('noObject');
  if (!device.makes.includes(item)) return no('unknownItem');
  if (o.makes === item) return no('unchanged');
  o.makes = item;
  o.progress = 0;
  return OK;
}

function setLimit(g: Battle, id: number, amount: number): CommandResult {
  const o = g.d.objects.get(id);
  const device = o && objectDef(g.cfg, o).device;
  if (!o || !device || device.stockLimit === null) return no('noObject');
  if (o.limit === amount) return no('unchanged');
  o.limit = amount;
  return OK;
}

/** Touching racks are set together [approved]. */
function setRacks(g: Battle, tile: number, item: string, on: boolean): CommandResult {
  if (!inBounds(g.map, tile) || !rackAt(g, tile)) return no('noRack');
  const items = Object.keys(g.cfg.items);
  if (!items.includes(item)) return no('unknownItem');
  for (const o of rackGroup(g, tile)) o.accepts = items.filter((i) => (i === item ? on : o.accepts.includes(i)));
  recheckHauls(g);
  return OK;
}

function fillUp(g: Battle, on: boolean): CommandResult {
  const { fuel } = g.b;
  if (fuel.ordered === on) return no('unchanged');
  if (on && full(g)) return no('storeFull');
  fuel.ordered = on;
  return OK;
}

function giveGoods(g: Battle, item: string, amount: number): CommandResult {
  if (!Object.prototype.hasOwnProperty.call(g.cfg.items, item)) return no('unknownItem');
  const heart = heartOf(g);
  if (!heart) return no('noObject');
  putDown(g, heart.tile, { [item]: amount });
  change(g.b.made, item, amount);
  return OK;
}

/** The most monsters a debug raid may have: a guard against commands no machine could run. */
const MOST_MONSTERS = 500;

export const battleHandlers: Pick<CommandHandlers, BattleCommand> = {
  'debug.raid': (ctx, cmd) => (!isInt(cmd.count) || cmd.count < 0 || cmd.count > MOST_MONSTERS ? BAD : inBattle(ctx, false, (g) => callRaid(g, cmd.count))),
  'debug.goods': (ctx, cmd) => (typeof cmd.item !== 'string' || !isInt(cmd.amount) || cmd.amount < 1 ? BAD : inBattle(ctx, false, (g) => giveGoods(g, cmd.item, cmd.amount))),
  'travel.set': (ctx, cmd) => (typeof cmd.moving !== 'boolean' ? BAD : inBattle(ctx, false, (g) => orderTravel(g, cmd.moving))),
  'otter.arm': (ctx, cmd) => (!isInt(cmd.otter) || typeof cmd.on !== 'boolean' ? BAD : inBattle(ctx, false, (g) => armOtter(g, cmd.otter, cmd.on))),
  'device.make': (ctx, cmd) => (!isInt(cmd.object) || typeof cmd.item !== 'string' ? BAD : inBattle(ctx, false, (g) => chooseMake(g, cmd.object, cmd.item))),
  'device.limit': (ctx, cmd) => (!isInt(cmd.object) || !isInt(cmd.amount) || cmd.amount < 0 ? BAD : inBattle(ctx, false, (g) => setLimit(g, cmd.object, cmd.amount))),
  'rack.accept': (ctx, cmd) =>
    !isInt(cmd.tile) || typeof cmd.item !== 'string' || typeof cmd.on !== 'boolean' ? BAD : inBattle(ctx, false, (g) => setRacks(g, cmd.tile, cmd.item, cmd.on)),
  'fuel.fill': (ctx, cmd) => (typeof cmd.on !== 'boolean' ? BAD : inBattle(ctx, false, (g) => fillUp(g, cmd.on))),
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
    typeof cmd.def !== 'string' || !isInt(cmd.tile) || typeof cmd.turned !== 'boolean' ? BAD : inBattle(ctx, true, (g) => orderBuild(g, cmd.def, cmd.tile, cmd.turned)),
  'mount.move': (ctx, cmd) => (!isInt(cmd.from) || !isInt(cmd.to) ? BAD : inBattle(ctx, true, (g) => orderMountMove(g, cmd.from, cmd.to))),
  'object.move': (ctx, cmd) =>
    !isInt(cmd.object) || !isInt(cmd.tile) || typeof cmd.turned !== 'boolean'
      ? BAD
      : inBattle(ctx, true, (g) => orderObjectMove(g, cmd.object, cmd.tile, cmd.turned)),
  'demolish.order': (ctx, cmd) => (!isInt(cmd.tile) ? BAD : inBattle(ctx, true, (g) => orderDemolish(g, cmd.tile))),
  'repair.order': (ctx, cmd) => (!isInt(cmd.tile) ? BAD : inBattle(ctx, false, (g) => orderRepair(g, cmd.tile))),
  'repair.all': (ctx) => inBattle(ctx, false, orderRepairAll),
  'job.cancel': (ctx, cmd) => (!isInt(cmd.job) ? BAD : inBattle(ctx, false, (g) => cancelJob(g, cmd.job))),
};
