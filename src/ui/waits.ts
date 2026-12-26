/** For how long something has been waiting: at first that is nothing to worry about, after a while it is. */
import type { Board } from '../sim/battle/battle';
import { objectDef } from '../sim/battle/derive';
import { deviceStatus } from '../sim/battle/devices';
import type { DeckObject } from '../sim/battle/types';
import type { Session } from './session';

/** Counts the ticks of the working day for which each of some things has waited. At night they sleep, and the evening is free: that does not count. */
export class Waits<K> {
  private readonly all = new Map<K, { waited: number; seen: number }>();

  /** These wait now, and no others: who is not among them begins anew the next time. */
  look(session: Session, waiting: Iterable<K>): void {
    const now = session.world.clock.tick;
    const { hour } = session.sky;
    const { workFrom, workTo } = session.board().cfg.time;
    const works = hour >= workFrom && hour < workTo;
    const keys = new Set(waiting);
    for (const key of this.all.keys()) if (!keys.has(key)) this.all.delete(key);
    for (const key of keys) {
      const { waited, seen } = this.all.get(key) ?? { waited: 0, seen: now };
      this.all.set(key, { waited: waited + (works ? now - seen : 0), seen: now });
    }
  }

  /** Has it waited for so many hours? */
  long(session: Session, key: K, hours: number): boolean {
    return (this.all.get(key)?.waited ?? 0) >= hours * session.hourTicks;
  }

  clear(): void {
    this.all.clear();
  }
}

/** Hours after which a machine that waits for an otter is told apart [ops 2026-12-26, for testing]. */
export const LONG_WAIT = 2;

/** Looked at with the notices. */
export function countWaits(session: Session, board: Board): void {
  session.waits.look(session, board.b.objects.filter((o) => objectDef(board.cfg, o).device && deviceStatus(board, o) === 'noOtter').map((o) => o.id));
}

export function waitsLong(session: Session, o: DeckObject): boolean {
  return session.waits.long(session, o.id, LONG_WAIT);
}
