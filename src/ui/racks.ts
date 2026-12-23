/**
 * The lids of the racks. A rack is shut as a rule. The player's click opens it and every rack that touches it, one after
 * the other; an otter that puts goods in or takes them out opens that one rack alone, for a moment [director 2026-12-23].
 * The rules know nothing of it: this belongs to the picture, and to the list of goods that goes with a click.
 */
import type { Board } from '../sim/battle/battle';
import { objectDef } from '../sim/battle/derive';
import type { DeckObject, Otter } from '../sim/battle/types';

/** Seconds that a lid takes to open and to shut, and until the next one of a group follows; and how long it stays open after the last otter [director: about half a second]. The rest is [Claude, for testing]. */
export const LID = { opens: 0.75, shuts: 0.5, next: 0.07, hold: 0.5 };
/** What comes out of an opened freezer hangs in the air for so many seconds. */
const BREATH = 3.2;

const isRack = (board: Board, o: DeckObject): boolean => objectDef(board.cfg, o).rackVolume > 0;

/** Which racks a click on this one opens: it and all that touch it, also through others, the nearest first. `steps` = how many racks away it is. */
export function racksTouching(board: Board, id: number): { rack: DeckObject; steps: number }[] {
  const { d } = board;
  const first = d.objects.get(id);
  if (!first || !isRack(board, first)) return [];
  const out = [{ rack: first, steps: 0 }];
  const found = new Set([id]);
  for (const { rack, steps } of out) {
    // A rack takes up one tile.
    for (const by of [1, -1, d.width, -d.width]) {
      const next = d.objects.get(d.objectOn[rack.tile + by] ?? -1);
      if (!next || found.has(next.id) || !isRack(board, next)) continue;
      found.add(next.id);
      out.push({ rack: next, steps: steps + 1 });
    }
  }
  return out;
}

/** The rack that this otter is about to reach into, or -1: it is a step away at most. */
function reachesInto({ d }: Board, o: Otter): number {
  const { width } = d;
  if (o.meal && o.meal.from >= 0) {
    const { from } = o.meal;
    return Math.abs((from % width) - o.x) <= 1 && Math.abs(Math.floor(from / width) - o.y) <= 1 ? (d.objectOn[from] ?? -1) : -1;
  }
  if (!o.haul || o.post < 0) return -1;
  const { at, id } = o.haul.picks[0]?.from ?? o.haul.to;
  const near = Math.abs((o.post % width) - o.x) <= 1 && Math.abs(Math.floor(o.post / width) - o.y) <= 1;
  return at === 'tile' && near ? (d.objectOn[id] ?? -1) : -1;
}

/** The rack whose panel is open, or -1; `floor` = the panel tells of the room round it instead. */
export function rackShown(board: Board, inspected: number, floor: boolean): number {
  const o = inspected >= 0 && !floor ? board.d.objects.get(board.d.objectOn[inspected] ?? -1) : undefined;
  return o && isRack(board, o) ? o.id : -1;
}

export interface Lid {
  /** 0 = shut, 1 = open. */
  open: number;
  /** Seconds since it began to lift, as long as that matters; -1 = it is long shut. */
  opened: number;
  /** Clicked, or beside one that was; and seconds until that takes effect here, for the wave that runs through a group. */
  asked: boolean;
  wait: number;
  steps: number;
  /** An otter uses it, or did just now; seconds since the last one. */
  busy: boolean;
  since: number;
}
const SHUT: Readonly<Lid> = { open: 0, opened: -1, asked: false, wait: 0, steps: 0, busy: false, since: 0 };

export class Lids {
  /** Id of the rack that the player has clicked, or -1. */
  clicked = -1;
  /** The tiles where goods have changed hands since the last update. */
  readonly moved = new Set<number>();
  private lids = new Map<number, Lid>();

  of(id: number): Readonly<Lid> {
    return this.lids.get(id) ?? SHUT;
  }

  /** `real` = seconds of the player's time, also while the game is paused. */
  update(board: Board, real: number): void {
    const { b } = board;
    const group = new Map(racksTouching(board, this.clicked).map(({ rack, steps }) => [rack.id, steps]));
    const used = new Set(b.otters.map((o) => reachesInto(board, o)));
    const lids = new Map<number, Lid>();
    for (const o of b.objects) {
      if (!isRack(board, o)) continue;
      const lid = this.lids.get(o.id) ?? { ...SHUT };
      lids.set(o.id, lid);
      const asked = group.has(o.id);
      if (asked !== lid.asked) {
        lid.asked = asked;
        lid.steps = group.get(o.id) ?? lid.steps;
        lid.wait = lid.steps * LID.next;
      } else lid.wait = Math.max(0, lid.wait - real);
      if (used.has(o.id) || this.moved.has(o.tile)) {
        lid.busy = true;
        lid.since = 0;
      } else lid.since += real;
      // For an otter it opens all the way before it shuts, and stays open while one follows the other.
      if (lid.busy && lid.open === 1 && lid.since >= LID.hold) lid.busy = false;
      const up = lid.busy || (lid.wait > 0 ? !lid.asked : lid.asked);
      if (lid.opened >= 0) lid.opened = lid.opened > BREATH && lid.open === 0 ? -1 : lid.opened + real;
      if (up && lid.open === 0 && lid.opened < 0) lid.opened = 0;
      lid.open = up ? Math.min(1, lid.open + real / LID.opens) : Math.max(0, lid.open - real / LID.shuts);
    }
    this.lids = lids;
    this.moved.clear();
  }

  /** Another world, or another moment of it. */
  settle(): void {
    this.lids.clear();
    this.clicked = -1;
    this.moved.clear();
  }
}
