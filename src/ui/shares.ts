/**
 * How the generator's power is shared out, for its card: at home, and among the turrets. Nothing is worked out here a
 * second time: who gets what comes from `homePower` and from the turrets that are aiming (src/sim/battle).
 */
import type { Board } from '../sim/battle/battle';
import { cropDraw } from '../sim/battle/crops';
import { footprint, objectDef } from '../sim/battle/derive';
import { homePower, unpowered } from '../sim/battle/devices';
import { readPower, turretDraw } from '../sim/battle/power';
import { hangsAt } from '../sim/battle/rig';
import { outputOf } from '../sim/battle/tier';
import type { DeckObject } from '../sim/battle/types';
import type { GameState } from '../sim/types';

export type Tone = 'engine' | 'cooling' | 'growing' | 'machine' | 'standby' | 'fires' | 'off';

/** A piece of the bar. `off` = it is asked for and not given. */
export interface Piece {
  /** The row it belongs to. */
  kind: string;
  size: number;
  tone: Tone;
}

/** One row: all things of a kind that draw power or would like to. */
export interface Kind {
  /** The thing's id, or 'engine', 'standby', 'others'. */
  id: string;
  tone: Tone;
  count: number;
  draw: number;
  /** What it means for them when they do not get all they ask for. */
  means: '' | 'slow' | 'stands' | 'warm' | 'dark' | 'off';
  tiles: number[];
  /** The tiles of those without power. */
  without: number[];
  /** Turrets in a fight: how many fire, lack the power, have no target. */
  fight?: { fires: number; off: number; idle: number };
}

export interface Shares {
  output: number;
  /** In the order in which the rules give; what is not given comes last. */
  pieces: Piece[];
  kinds: Kind[];
  /** What is asked for in all, and which part of theirs the machines get, 0-1. */
  asked: number;
  share: number;
}

const sum = (all: readonly { size: number }[]): number => all.reduce((n, x) => n + x.size, 0);
/** What the pieces of a bar add up to: given, and asked for in vain. */
export const given = ({ pieces }: Shares): number => sum(pieces.filter((p) => p.tone !== 'off'));
export const missing = ({ pieces }: Shares): number => sum(pieces.filter((p) => p.tone === 'off'));

/** The power at home; with the lever down, as it will be when it is up again. */
export function homeShares(board: Board): Shares {
  const g: Board = board.b.leverDown ? { ...board, b: { ...board.b, leverDown: false } } : board;
  const { cfg, b, d } = g;
  const output = outputOf(g);
  const { engine, cooled, lit, share, powered } = homePower(g);
  const kinds = new Map<string, Kind & { got: number }>();
  const add = (id: string, tone: Tone, draw: number, got: number, means: Kind['means'], tiles: readonly number[]): void => {
    const kind = kinds.get(id) ?? { id, tone, count: 0, draw: 0, got: 0, means: '' as const, tiles: [], without: [] };
    kinds.set(id, kind);
    kind.count++;
    kind.draw += draw;
    kind.got += got;
    kind.tiles.push(...tiles);
    if (got >= draw) return;
    // Standing still is worse than being slow.
    if (kind.means === '' || kind.means === 'slow') kind.means = means;
    if (got === 0) kind.without.push(...tiles);
  };
  // What hangs on the hull is seen there.
  const tilesOf = (o: DeckObject): number[] => (objectDef(cfg, o).onHull ? [hangsAt(g, o)] : footprint(objectDef(cfg, o), o.tile, o.turned, d.width));
  if (engine > 0) add('engine', 'engine', engine, Math.min(engine, output), 'slow', []);
  for (const o of b.objects) {
    const { coolDraw } = objectDef(cfg, o);
    if (coolDraw > 0) add(o.def, 'cooling', coolDraw, cooled.has(o.id) ? coolDraw : 0, 'warm', tilesOf(o));
  }
  if (cropDraw(g) > 0) {
    for (const [key, crop] of Object.entries(b.crops)) {
      const draw = cfg.day.crops[crop.def]?.draw ?? 0;
      if (crop.on && draw > 0) add(crop.def, 'growing', draw, lit.has(Number(key)) ? draw : 0, 'dark', [Number(key)]);
    }
  }
  const without = new Set(unpowered(g).map((o) => o.id));
  for (const o of b.objects) {
    const draw = objectDef(cfg, o).device?.draw ?? 0;
    if (powered.has(o.id)) add(o.def, 'machine', draw, draw * share, 'slow', tilesOf(o));
    else if (without.has(o.id)) add(o.def, 'machine', draw, 0, 'stands', tilesOf(o));
  }
  const all = [...kinds.values()];
  const pieces = [...all.map(({ id, tone, got }): Piece => ({ kind: id, tone, size: got })), ...all.map(({ id, draw, got }): Piece => ({ kind: id, tone: 'off', size: draw - got }))];
  return { output, pieces: pieces.filter((p) => p.size > 0), kinds: all.map(({ got: _, ...kind }) => kind), asked: all.reduce((n, k) => n + k.draw, 0), share };
}

/** Is it fought, so that the bar of the turrets shows what happens and not what could? */
export const isFought = ({ b }: Board): boolean => b.raid !== null && b.leverDown;

/** The power of the turrets: in a fight as it is in this tick, else as if all fired at once. */
export function fightShares(g: Board, state: GameState): Shares {
  const { config, b, map } = g;
  const { output, standby } = readPower(state, config);
  const live = isFought(g);
  const kinds = new Map<string, Kind>();
  const claims: { kind: string; size: number; on: boolean }[] = [];
  const mounts = Object.entries(map.mount).filter(([, m]) => !m.wrecked);
  // Kind by kind, so that the pieces of one lie together.
  const order = Object.keys(config.battle.weapons);
  for (const [key, { def }] of mounts.sort(([p, a], [q, c]) => order.indexOf(a.def) - order.indexOf(c.def) || Number(p) - Number(q))) {
    const tile = Number(key);
    const draw = turretDraw(config, def);
    const kind = kinds.get(def) ?? { id: def, tone: 'fires' as const, count: 0, draw: 0, means: '' as const, tiles: [], without: [], ...(live ? { fight: { fires: 0, off: 0, idle: 0 } } : {}) };
    kinds.set(def, kind);
    kind.count++;
    kind.draw += draw.standby + draw.firing;
    kind.tiles.push(tile);
    // Turrets aim only while the machine is anchored.
    const aim = b.travel.phase === 'anchored' ? b.aiming[key] : undefined;
    const on = aim !== undefined && aim.onSince >= 0;
    if (!live) claims.push({ kind: def, size: draw.firing, on: true });
    else if (aim) claims.push({ kind: def, size: draw.firing, on });
    if (!kind.fight) continue;
    if (!aim) kind.fight.idle++;
    else if (on) kind.fight.fires++;
    else {
      kind.fight.off++;
      kind.means = 'off';
      kind.without.push(tile);
    }
  }
  let past = standby;
  for (const c of claims) {
    past += c.size;
    // Which of them would go without depends on the monsters: here it is simply what lies past the end.
    if (!live) c.on = past <= output;
  }
  const pieces: Piece[] = [{ kind: 'standby', tone: 'standby', size: standby }, ...claims.filter((c) => c.on).map((c): Piece => ({ kind: c.kind, tone: 'fires', size: c.size })), ...claims.filter((c) => !c.on).map((c): Piece => ({ kind: c.kind, tone: 'off', size: c.size }))];
  return { output, pieces: pieces.filter((p) => p.size > 0), kinds: [...kinds.values()], asked: past, share: 1 };
}

/** At most so many rows: those with the smallest draw go together, but never one that lacks power. */
export function inRows(kinds: readonly Kind[], most: number): Kind[] {
  if (kinds.length <= most) return [...kinds];
  const small = kinds.filter((k) => k.means === '').sort((p, q) => p.draw - q.draw).slice(0, kinds.length - most + 1);
  if (small.length < 2) return [...kinds];
  const others: Kind = { id: 'others', tone: 'machine', count: small.reduce((n, k) => n + k.count, 0), draw: small.reduce((n, k) => n + k.draw, 0), means: '', tiles: small.flatMap((k) => k.tiles), without: [] };
  return [...kinds.filter((k) => !small.includes(k)), others];
}
