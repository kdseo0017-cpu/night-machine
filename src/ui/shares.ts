/**
 * How the generator's power is shared out, thing by thing: at home, and among the turrets (docs/DECISIONS.md,
 * 2026-12-25, addendum 40). Both are the same kind of list, so that one component draws them. Nothing is worked out here
 * a second time: who gets what comes from `homePower` and from the turrets that are aiming (src/sim/battle).
 */
import type { GameConfig } from '../config';
import type { Board } from '../sim/battle/battle';
import { footprint, objectDef } from '../sim/battle/derive';
import { deviceStatus, homePower, unpowered, type DeviceStatus } from '../sim/battle/devices';
import { firingNow, type Outlook } from '../sim/battle/outlook';
import { turretDraw } from '../sim/battle/power';
import { hangsAt } from '../sim/battle/rig';
import { outputOf } from '../sim/battle/tier';
import { anchorMoves } from '../sim/battle/travel';
import type { DeckObject } from '../sim/battle/types';
import type { Building } from '../sim/map/types';

/** What is to be said of a thing, '' = nothing: it runs. The first ones are bad, and come before all others in a row. */
export type State = '' | 'noPower' | 'dark' | 'warm' | 'slow' | 'fires' | 'idle' | Exclude<DeviceStatus, 'working' | 'leverDown'>;
const BAD: readonly State[] = ['noPower', 'dark', 'warm', 'slow'];
const ORDER: readonly State[] = [...BAD, 'fires', 'idle'];
export const isBad = (state: State): boolean => BAD.includes(state);

/** One thing that draws power, or would. */
export interface One {
  /** What it asks for now; 0 = it stands still. */
  draw: number;
  /** Does it get anything? */
  fed: boolean;
  state: State;
  tiles: number[];
}

/** One row: all things of a kind. */
export interface Kind {
  /** The thing's id. */
  id: string;
  /** What one of them draws at full work. */
  each: number;
  ones: One[];
}

export interface Shares {
  output: number;
  /** In the order in which the rules give. */
  kinds: Kind[];
  /** What is asked for in all, and which part of theirs the machines get, 0-1. */
  asked: number;
  share: number;
}

/** A piece of the bar: one thing, or several that would be too narrow alone. */
export interface Block {
  kind: string;
  draw: number;
  /** How much of it lies in the red: all of it for one that gets nothing, else what goes beyond the output. */
  past: number;
  /** The first of its kind in the bar. */
  first: boolean;
  ones: One[];
}

export const drawOf = (kind: Kind): number => kind.ones.reduce((n, x) => n + x.draw, 0);

/** The states in a row with how many are in each, the most pressing first. */
export function statesOf(kind: Kind): [State, number][] {
  const counts = new Map<State, number>();
  for (const { state } of kind.ones) if (state !== '') counts.set(state, (counts.get(state) ?? 0) + 1);
  const place = (s: State): number => (ORDER.includes(s) ? ORDER.indexOf(s) : ORDER.length);
  return [...counts].sort(([p, m], [q, n]) => place(p) - place(q) || n - m);
}

/**
 * The bar, for home and fight alike: kind by kind, and last those that get nothing. Those of a kind that would be
 * narrower than `least` (in kW) stand together as one.
 */
export function blocksOf({ kinds, output }: Shares, least = 0): Block[] {
  const out: Block[] = [];
  let at = 0;
  for (const fed of [true, false]) {
    for (const { id, ones } of kinds) {
      const mine = ones.filter((x) => x.draw > 0 && x.fed === fed);
      const small = mine.filter((x) => x.draw < least);
      const groups = [...mine.filter((x) => x.draw >= least).map((x) => [x]), ...(small.length > 0 ? [small] : [])];
      groups.forEach((group, i) => {
        const draw = group.reduce((n, x) => n + x.draw, 0);
        at += draw;
        out.push({ kind: id, draw, past: fed ? Math.min(draw, Math.max(0, at - output)) : draw, first: i === 0, ones: group });
      });
    }
  }
  return out;
}

function sharesOf(output: number, kinds: Map<string, Kind>, share: number): Shares {
  const all = [...kinds.values()];
  return { output, kinds: all, asked: all.reduce((n, k) => n + drawOf(k), 0), share };
}

function adder(kinds: Map<string, Kind>): (id: string, each: number, one: One) => void {
  return (id, each, one) => {
    const kind = kinds.get(id) ?? { id, each, ones: [] };
    kinds.set(id, kind);
    kind.ones.push(one);
  };
}

/** The power at home; with the lever down, as it will be when it is up again. */
export function homeShares(board: Board): Shares {
  // Another base than the one that is: nothing that was counted for that one holds here.
  const g: Board = board.b.leverDown ? { ...board, b: { ...board.b, leverDown: false }, d: { ...board.d, counts: new Map() } } : board;
  const { cfg, b, d } = g;
  const { cooled, lit, share, powered } = homePower(g);
  const kinds = new Map<string, Kind>();
  const add = adder(kinds);
  // What hangs on the hull is seen there.
  const tilesOf = (o: DeckObject): number[] => (objectDef(cfg, o).onHull ? [hangsAt(g, o)] : footprint(objectDef(cfg, o), o.tile, o.turned, d.width));
  for (const o of b.objects) {
    const { coolDraw } = objectDef(cfg, o);
    if (coolDraw > 0) add(o.def, coolDraw, { draw: coolDraw, fed: cooled.has(o.id), state: cooled.has(o.id) ? '' : 'warm', tiles: tilesOf(o) });
  }
  for (const [key, crop] of Object.entries(b.crops)) {
    const draw = cfg.day.crops[crop.def]?.draw ?? 0;
    const tile = Number(key);
    if (draw > 0) add(crop.def, draw, { draw: crop.on ? draw : 0, fed: lit.has(tile), state: !crop.on ? 'off' : lit.has(tile) ? '' : 'dark', tiles: [tile] });
  }
  const without = new Set(unpowered(g).map((o) => o.id));
  for (const o of b.objects) {
    const draw = objectDef(cfg, o).device?.draw ?? 0;
    if (draw <= 0) continue;
    const fed = powered.has(o.id);
    const status = fed || without.has(o.id) ? null : deviceStatus(g, o);
    const state: State = fed ? (share < 1 ? 'slow' : '') : status === null ? 'noPower' : status === 'working' || status === 'leverDown' ? '' : status;
    add(o.def, draw, { draw: status === null ? draw : 0, fed, state, tiles: tilesOf(o) });
  }
  return sharesOf(outputOf(g), kinds, share);
}

/** May turrets fire now: at the anchor and on the road, but not while the anchor folds or is lowered? (`runTurrets`) */
export const canFire = ({ b }: Board): boolean => !anchorMoves(b.travel);

/** Is there anything to shoot at, in a raid or in peace, so that the bar of the turrets shows what happens and not what could? */
export const isFought = (g: Board): boolean => canFire(g) && (g.b.raid !== null || Object.keys(g.b.aiming).length > 0);

type Mounts = Readonly<Record<string, Building>>;

/** All turrets that stand, by kind. `state` = what each is at; '' = taken as firing. One without a target draws nothing. */
function turretShares(config: GameConfig, output: number, mounts: Mounts, stateOf: (key: string) => 'fires' | 'noPower' | 'idle' | ''): Shares {
  const kinds = new Map<string, Kind>();
  const add = adder(kinds);
  // Kind by kind, those that draw the most first.
  const { weapons } = config.battle;
  const order = Object.keys(weapons).sort((p, q) => (weapons[q]?.draw ?? 0) - (weapons[p]?.draw ?? 0));
  const all = Object.entries(mounts).filter(([, m]) => !m.wrecked).sort(([p, a], [q, c]) => order.indexOf(a.def) - order.indexOf(c.def) || Number(p) - Number(q));
  for (const [key, { def }] of all) {
    const draw = turretDraw(config, def);
    const state = stateOf(key);
    add(def, draw, { draw: state === 'idle' ? 0 : draw, fed: state !== 'noPower', state, tiles: [Number(key)] });
  }
  return sharesOf(output, kinds, 1);
}

/** The power of the turrets: with something to shoot at as it is in this tick, with the lever up out of what the home leaves over; else as if all fired at once with the lever down. */
export function fightShares(g: Board): Shares {
  return isFought(g) ? outlookShares(g.config, firingNow(g), g.map.mount) : turretShares(g.config, outputOf(g), g.map.mount, () => '');
}

/** The same for these turrets when some of them have a target. */
export function outlookShares(config: GameConfig, { spare, claims }: Outlook, mounts: Mounts): Shares {
  const on = new Map(claims.map((c) => [String(c.tile), c.on]));
  return turretShares(config, spare, mounts, (key) => (on.has(key) ? (on.get(key) ? 'fires' : 'noPower') : 'idle'));
}
