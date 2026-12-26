/** For how long machines have been waiting for an otter: at first that is nothing to worry about, after a while it is. */
import type { Board } from '../sim/battle/battle';
import { objectDef } from '../sim/battle/derive';
import { deviceStatus } from '../sim/battle/devices';
import type { DeckObject } from '../sim/battle/types';
import type { Session } from './session';

/** Hours of the working day after which a machine that waits for an otter is told apart [ops 2026-12-26, for testing]. */
export const LONG_WAIT = 2;

/** Looked at with the notices. At night they sleep, and the evening is free: that does not count. */
export function countWaits(session: Session, board: Board): void {
  const { waits, sky } = session;
  const now = session.world.clock.tick;
  const { workFrom, workTo } = board.cfg.time;
  const works = sky.hour >= workFrom && sky.hour < workTo;
  const waiting = new Set(board.b.objects.filter((o) => objectDef(board.cfg, o).device && deviceStatus(board, o) === 'noOtter').map((o) => o.id));
  for (const id of waits.keys()) if (!waiting.has(id)) waits.delete(id);
  for (const id of waiting) {
    const { waited, seen } = waits.get(id) ?? { waited: 0, seen: now };
    waits.set(id, { waited: waited + (works ? now - seen : 0), seen: now });
  }
}

export function waitsLong(session: Session, o: DeckObject): boolean {
  return (session.waits.get(o.id)?.waited ?? 0) >= LONG_WAIT * session.hourTicks;
}
