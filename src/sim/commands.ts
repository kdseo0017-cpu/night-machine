import type { CommandHandlers } from '../core/types';

export const handlers: CommandHandlers = {
  drive(ctx, cmd) {
    if (!(cmd.mode in ctx.config.journey.speeds)) return { ok: false, reason: `unknown drive mode ${String(cmd.mode)}` };
    ctx.state.journey.drive = cmd.mode;
    return { ok: true };
  },
  'debug.combat'(ctx, cmd) {
    if (ctx.state.combat !== cmd.on) {
      ctx.state.combat = cmd.on;
      ctx.emit({ type: 'combat.changed', on: cmd.on });
    }
    return { ok: true };
  },
};
