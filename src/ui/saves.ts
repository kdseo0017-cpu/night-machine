/**
 * The save slots of this browser: three that the game fills in turn at dawn, one it writes before each dark era, one it
 * writes on the way to the title, and one for the player, which nothing but the player's own button touches
 * (docs/design/raids-screen.md, 5.1). Which one is the oldest is told by a number that grows with
 * every save, not by the computer's clock.
 */
import type { Sky } from '../sim/battle/calendar';
import { fromThisVersion, parseSlot, Session, type SlotFile } from './session';

/** The slot of build 1 is the player's own. */
const OWN = 'night-machine-save';
const DAWN = ['night-machine-dawn-1', 'night-machine-dawn-2', 'night-machine-dawn-3'];
const WARNING = 'night-machine-save-warning';
const LEFT = 'night-machine-save-left';

export type SaveKind = 'own' | 'dawn' | 'warning' | 'left';

export interface Kept {
  key: string;
  kind: SaveKind;
  /** `closed` = the browser gives no access to its storage; `old` = made by another version. */
  state: 'empty' | 'damaged' | 'old' | 'closed' | 'good';
  file: SlotFile | null;
  sky: Sky | null;
}

const PLACES: readonly { key: string; kind: SaveKind }[] = [{ key: OWN, kind: 'own' }, { key: WARNING, kind: 'warning' }, { key: LEFT, kind: 'left' }, ...DAWN.map((key) => ({ key, kind: 'dawn' as const }))];

export class Saves {
  private readonly known = new Map<string, Kept>();

  constructor(private readonly store: () => Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = () => localStorage) {}

  /** Every slot, the newest save first. */
  list(): Kept[] {
    return PLACES.map((p) => this.read(p.key, p.kind)).sort((p, q) => (q.file?.number ?? -1) - (p.file?.number ?? -1));
  }

  newest(fits: (file: SlotFile) => boolean = () => true): Kept | null {
    return this.list().find((k) => k.file !== null && fits(k.file)) ?? null;
  }

  /** Keeps the run. False when it is over, or when the browser refuses. */
  write(session: Session, kind: SaveKind): boolean {
    if (session.playback || session.ended) return false;
    const all = this.list();
    const key = kind === 'own' ? OWN : kind === 'warning' ? WARNING : kind === 'left' ? LEFT : this.nextDawn(all);
    const file = session.slot(Math.max(0, ...all.map((k) => k.file?.number ?? 0)) + 1);
    try {
      this.store().setItem(key, JSON.stringify(file));
    } catch {
      this.known.delete(key);
      return false;
    }
    this.known.set(key, { key, kind, state: 'good', file, sky: session.sky });
    return true;
  }

  /** The first that holds nothing of use, else the oldest. */
  private nextDawn(all: readonly Kept[]): string {
    const dawn = DAWN.map((key) => all.find((k) => k.key === key) as Kept);
    const free = dawn.find((k) => k.file === null);
    return (free ?? dawn.reduce((p, q) => ((q.file?.number ?? 0) < (p.file?.number ?? 0) ? q : p))).key;
  }

  remove(key: string): void {
    this.known.delete(key);
    try {
      this.store().removeItem(key);
    } catch {
      // The slot stays as it is, and shows so.
    }
  }

  /** Opening a save to look at it takes a moment, so each is looked at once. */
  private read(key: string, kind: SaveKind): Kept {
    const known = this.known.get(key);
    if (known) return known;
    const kept: Kept = { key, kind, state: 'empty', file: null, sky: null };
    try {
      const text = this.store().getItem(key);
      if (text !== null) {
        kept.file = parseSlot(text);
        kept.state = kept.file ? 'good' : fromElsewhere(text) ? 'old' : 'damaged';
        if (kept.file) kept.sky = new Session(kept.file).sky;
      }
    } catch {
      kept.state = 'closed';
    }
    this.known.set(key, kept);
    return kept;
  }
}

/** Does the text look like a whole save that another version of the game has made? */
function fromElsewhere(text: string): boolean {
  try {
    const data = JSON.parse(text) as { format?: unknown; world?: unknown; log?: unknown } | null;
    return data?.format === 'night-machine-slot' && typeof data.world === 'string' && !fromThisVersion(data.log);
  } catch {
    return false;
  }
}
