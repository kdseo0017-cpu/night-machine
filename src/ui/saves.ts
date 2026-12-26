/**
 * The save slots of this browser: three that the game fills in turn at dawn, one it writes before each dark era, one it
 * writes on the way to the title, and one for the player, which nothing but the player's own button touches
 * (docs/design/raids-screen.md, 5.1). Which one is the oldest is told by a number that grows with
 * every save, not by the computer's clock.
 */
import type { Sky } from '../sim/battle/calendar';
import { faults } from './faults';
import { readSlot, type Session, type SlotFile, type SlotState } from './session';

/** The slot of build 1 is the player's own. */
const OWN = 'night-machine-save';
const DAWN = ['night-machine-dawn-1', 'night-machine-dawn-2', 'night-machine-dawn-3'];
const WARNING = 'night-machine-save-warning';
const LEFT = 'night-machine-save-left';

export type SaveKind = 'own' | 'dawn' | 'warning' | 'left';

export interface Kept {
  key: string;
  kind: SaveKind;
  /** `closed` = the browser gives no access to its storage; the others: ./session.ts. */
  state: SlotState | 'empty' | 'closed';
  file: SlotFile | null;
  sky: Sky | null;
  /** The higher the newer; -1 where no save can be told. */
  number: number;
}

const PLACES: readonly { key: string; kind: SaveKind }[] = [{ key: OWN, kind: 'own' }, { key: WARNING, kind: 'warning' }, { key: LEFT, kind: 'left' }, ...DAWN.map((key) => ({ key, kind: 'dawn' as const }))];

export class Saves {
  private readonly known = new Map<string, Kept>();

  constructor(private readonly store: () => Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = () => localStorage) {}

  /** Every slot, the newest save first. */
  list(): Kept[] {
    return PLACES.map((p) => this.read(p.key, p.kind)).sort((p, q) => q.number - p.number);
  }

  newest(fits: (file: SlotFile) => boolean = () => true): Kept | null {
    return this.list().find((k) => k.file !== null && fits(k.file)) ?? null;
  }

  /** Keeps the run. False when it is over or broken, or when the browser refuses. */
  write(session: Session, kind: SaveKind): boolean {
    if (session.playback || session.ended || session.broken) return false;
    const all = this.list();
    const key = kind === 'own' ? OWN : kind === 'warning' ? WARNING : kind === 'left' ? LEFT : this.nextDawn(all);
    // A world that cannot be written down leaves the slot as it is.
    const made = faults.during('saving', () => {
      const file = session.slot(Math.max(0, ...all.map((k) => k.number)) + 1);
      return { file, sky: session.sky, text: JSON.stringify(file) };
    });
    if (!made) return false;
    const { file, sky, text } = made;
    try {
      this.store().setItem(key, text);
    } catch {
      this.known.delete(key);
      return false;
    }
    this.known.set(key, { key, kind, state: 'good', file, sky, number: file.number });
    return true;
  }

  /** The first that holds nothing of use, else the oldest. A whole save that we fail to open is of use. */
  private nextDawn(all: readonly Kept[]): string {
    const dawn = DAWN.map((key) => all.find((k) => k.key === key) as Kept);
    const free = dawn.find((k) => k.file === null && k.state !== 'fault');
    return (free ?? dawn.reduce((p, q) => (q.number < p.number ? q : p))).key;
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
    let kept: Kept = { key, kind, state: 'empty', file: null, sky: null, number: -1 };
    try {
      const text = this.store().getItem(key);
      if (text !== null) kept = { key, kind, ...readSlot(text) };
    } catch {
      kept.state = 'closed';
    }
    this.known.set(key, kept);
    return kept;
  }
}
