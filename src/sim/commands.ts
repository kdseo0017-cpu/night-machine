import type { CommandHandlers } from '../core/types';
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

export const handlers: CommandHandlers = {
  drive(ctx, cmd) {
    if (!(cmd.mode in ctx.config.journey.speeds)) return { ok: false, reason: `unknown drive mode ${String(cmd.mode)}` };
    ctx.state.journey.drive = cmd.mode;
    return { ok: true };
  },
  'door.lock'(ctx, cmd) {
    return setDoorLocked(ctx.state.map, ctx.derived.map, cmd.tile, cmd.locked);
  },
  'debug.combat'(ctx, cmd) {
    if (ctx.state.combat !== cmd.on) {
      ctx.state.combat = cmd.on;
      ctx.emit({ type: 'combat.changed', on: cmd.on });
    }
    return { ok: true };
  },
  'debug.map'(ctx, cmd) {
    return resetMap(ctx.state.map, cmd.width, cmd.height, cmd.buildable);
  },
  'debug.buildable'(ctx, cmd) {
    return setBuildable(ctx.state.map, ctx.derived.map, cmd.tiles, cmd.on);
  },
  'debug.build'(ctx, cmd) {
    return placeBuilding(ctx.state.map, ctx.config, ctx.derived.map, cmd.tile, cmd.def);
  },
  'debug.remove'(ctx, cmd) {
    return removeBuilding(ctx.state.map, ctx.derived.map, cmd.tile, cmd.layer);
  },
  'debug.wreck'(ctx, cmd) {
    return wreckTile(ctx.state.map, ctx.derived.map, cmd.tile);
  },
  'debug.repair'(ctx, cmd) {
    return repairTile(ctx.state.map, ctx.derived.map, cmd.tile);
  },
  'debug.door'(ctx, cmd) {
    return setDoorOpen(ctx.state.map, ctx.derived.map, cmd.tile, cmd.open);
  },
};
