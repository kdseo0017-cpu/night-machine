/**
 * Command handlers. Commands come from the UI, bots and replayed logs as JSON, so a payload can have any
 * shape. Every handler checks its payload's shape and JSON types first (booleans, numbers, arrays of
 * numbers, known strings) and rejects a malformed one with `badPayload` before changing anything; only then
 * does it call the edit, which does its own all-or-nothing value checks (a number that is not an integer in
 * range is `badSize` or `outOfBounds`, as before). Extra fields are ignored.
 */
import type { CommandHandlers, CommandResult, StepContext } from '../core/types';
import { openBattle } from './battle/battle';
import { battleHandlers } from './battle/commands';
import { wreck } from './battle/wreck';
import {
  placeBuilding,
  removeBuilding,
  repairTile,
  resetMap,
  setBuildable,
  setDoorLocked,
  setDoorOpen,
  wreckTile,
} from './map/edit';

const BAD_PAYLOAD: CommandResult = { ok: false, reason: 'badPayload' };

function isBool(v: unknown): v is boolean {
  return typeof v === 'boolean';
}

/** A JSON number. Whether it is a usable size or tile (an integer in range) is the edit's check. */
function isNum(v: unknown): v is number {
  return typeof v === 'number';
}

function isNumArray(v: unknown): v is number[] {
  return Array.isArray(v) && v.every(isNum);
}

/** True iff `v` is a string naming an own key of `table` (never an inherited one like 'toString'). */
function isKeyOf(table: object, v: unknown): v is string {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(table, v);
}

/** Editing the map directly would leave the battle's own books (jobs, crowds, damage) behind. */
const IN_BATTLE: CommandResult = { ok: false, reason: 'inBattle' };

function outsideBattle(ctx: StepContext, edit: () => CommandResult): CommandResult {
  return ctx.state.battle ? IN_BATTLE : edit();
}

export const handlers: CommandHandlers = {
  ...battleHandlers,
  drive(ctx, cmd) {
    if (typeof cmd.mode !== 'string') return BAD_PAYLOAD;
    if (ctx.state.battle) return IN_BATTLE;
    if (!isKeyOf(ctx.config.journey.speeds, cmd.mode)) return { ok: false, reason: `unknown drive mode '${cmd.mode}'` };
    ctx.state.journey.drive = cmd.mode;
    return { ok: true };
  },
  'door.lock'(ctx, cmd) {
    if (!isNum(cmd.tile) || !isBool(cmd.locked)) return BAD_PAYLOAD;
    return setDoorLocked(ctx.state.map, ctx.derived.map, cmd.tile, cmd.locked);
  },
  'debug.combat'(ctx, cmd) {
    if (!isBool(cmd.on)) return BAD_PAYLOAD;
    if (ctx.state.battle) return IN_BATTLE;
    if (ctx.state.combat !== cmd.on) {
      ctx.state.combat = cmd.on;
      ctx.emit({ type: 'combat.changed', on: cmd.on });
    }
    return { ok: true };
  },
  'debug.map'(ctx, cmd) {
    if (!isNum(cmd.width) || !isNum(cmd.height) || !isNumArray(cmd.buildable)) return BAD_PAYLOAD;
    const max = ctx.config.map.maxSide;
    if (cmd.width > max || cmd.height > max) return { ok: false, reason: 'badSize' };
    return outsideBattle(ctx, () => resetMap(ctx.state.map, cmd.width, cmd.height, cmd.buildable));
  },
  'debug.buildable'(ctx, cmd) {
    if (!isNumArray(cmd.tiles) || !isBool(cmd.on)) return BAD_PAYLOAD;
    return outsideBattle(ctx, () => setBuildable(ctx.state.map, ctx.derived.map, cmd.tiles, cmd.on));
  },
  'debug.build'(ctx, cmd) {
    if (!isNum(cmd.tile) || typeof cmd.def !== 'string') return BAD_PAYLOAD;
    return outsideBattle(ctx, () => placeBuilding(ctx.state.map, ctx.config, ctx.derived.map, cmd.tile, cmd.def));
  },
  'debug.remove'(ctx, cmd) {
    if (!isNum(cmd.tile) || (cmd.layer !== 'base' && cmd.layer !== 'mount')) return BAD_PAYLOAD;
    return outsideBattle(ctx, () => removeBuilding(ctx.state.map, ctx.derived.map, cmd.tile, cmd.layer));
  },
  'debug.wreck'(ctx, cmd) {
    if (!isNum(cmd.tile)) return BAD_PAYLOAD;
    const g = openBattle(ctx);
    return g ? wreck(g, cmd.tile) : wreckTile(ctx.state.map, ctx.derived.map, cmd.tile);
  },
  'debug.repair'(ctx, cmd) {
    if (!isNum(cmd.tile)) return BAD_PAYLOAD;
    return outsideBattle(ctx, () => repairTile(ctx.state.map, ctx.derived.map, cmd.tile));
  },
  'debug.door'(ctx, cmd) {
    if (!isNum(cmd.tile) || !isBool(cmd.open)) return BAD_PAYLOAD;
    return outsideBattle(ctx, () => setDoorOpen(ctx.state.map, ctx.derived.map, cmd.tile, cmd.open));
  },
};
