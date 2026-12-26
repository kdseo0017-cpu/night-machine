/**
 * The lever scene: which room lamp burns warm or cold, how far the current has run along each power line, and
 * how awake each turret is. Looks only: the simulation gives turrets their power the instant the lever moves.
 */
import { turretSpot } from './parts';
import type { Board } from '../sim/battle/battle';
import { eachDeckTile, FOUR, footprint, objectDef } from '../sim/battle/derive';
import { lightRound, type Grid } from './rays';

export interface Lamp {
  x: number;
  y: number;
  /** Tiles from the generator. */
  far: number;
  /** Seconds after the lever at which it changes. */
  down: number;
  up: number;
  warm: Float32Array;
  cold: Float32Array;
}

export interface PowerLine {
  /** Tile of the turret it feeds. */
  tile: number;
  /** x, y pairs, a quarter tile apart, from the generator to the turret. */
  points: number[];
  /** 1 = the piece runs under furniture or under the turret. */
  hidden: number[];
  /** Seconds after the lever at which the current arrives. */
  arrive: number;
}

/** The change of the rooms takes about this long (docs/DECISIONS.md, 2026-12-20). */
export const CHANGE_SECONDS = 2;
const RAISE_SECONDS = 1.1;
/** What is left of the room lights when home power is all but gone. The director chose 35-40%. */
export const DIMMEST = 0.4;
export const WARM_REACH = 4.4;
export const COLD_REACH = 2.3;
/** How far a room lamp's light runs along the walls. */
const WALL_DEPTH = 2;
/** Tiles per second the current runs. */
const CURRENT = 6;

export class LeverScene {
  lamps: Lamp[] = [];
  lines: PowerLine[] = [];
  /** Middle of the generator. */
  heart = { x: 0, y: 0, reach: 1.5 };
  down = false;
  /** Seconds since the lever last moved. */
  since = 1000;
  private mapRev = -1;
  private objectsRev = -1;

  /** Shows the lever's position at once, without the scene. */
  settle(down: boolean): void {
    this.down = down;
    this.since = 1000;
  }

  pull(down: boolean): void {
    this.down = down;
    this.since = 0;
  }

  refresh(board: Board, grid: Grid): void {
    const { d, b, map, cfg, config } = board;
    if (this.mapRev === d.mapRev && this.objectsRev === d.objectsRev) return;
    this.mapRev = d.mapRev;
    this.objectsRev = d.objectsRev;
    const { width } = d;
    const heart = b.objects.find((o) => !objectDef(cfg, o).movable);
    if (heart) {
      const def = objectDef(cfg, heart);
      this.heart = { x: (heart.tile % width) + def.w / 2, y: Math.floor(heart.tile / width) + def.h / 2, reach: def.w / 2 };
    }
    const spots: { x: number; y: number }[] = [];
    eachDeckTile(d, (t) => {
      const x = t % width;
      const y = Math.floor(t / width);
      if (map.base[String(t)] || d.sight[t] === 1) return;
      // The strip runs along the top inner edge of a room's walls; every other tile stands for it.
      const side = FOUR.find(([dx, dy]) => map.base[String(t + dy * width + dx)] !== undefined);
      if (side && (x + y - b.deck.x - b.deck.y) % 2 === 0) spots.push({ x: x + 0.5 + side[0] * 0.38, y: y + 0.5 + side[1] * 0.38 });
    });
    if (heart) {
      const { x, y, reach } = this.heart;
      for (const [sx, sy] of FOUR) spots.push({ x: x + sx * (reach + 0.12), y: y + sy * (reach + 0.12) });
    }
    const lamps = spots.map((s) => ({ ...s, far: Math.hypot(s.x - this.heart.x, s.y - this.heart.y), turn: Math.atan2(s.y - this.heart.y, s.x - this.heart.x) }));
    // The farthest first; lamps as far as each other go around the generator.
    lamps.sort((p, q) => (Math.abs(p.far - q.far) > 0.4 ? q.far - p.far : p.turn - q.turn));
    const last = Math.max(1, lamps.length - 1);
    this.lamps = lamps.map((l, i) => ({
      x: l.x,
      y: l.y,
      far: l.far,
      down: (i / last) * (CHANGE_SECONDS - 0.25),
      up: ((last - i) / last) * (RAISE_SECONDS - 0.2),
      warm: lightRound(grid, l.x, l.y, WARM_REACH, 60, -1, WALL_DEPTH),
      cold: lightRound(grid, l.x, l.y, COLD_REACH, 44, -1, WALL_DEPTH),
    }));

    const covered = new Set<number>();
    for (const o of b.objects) {
      const def = objectDef(cfg, o);
      if (!def.firingStep) for (const t of footprint(def, o.tile, o.turned, width)) covered.add(t);
    }
    this.lines = Object.keys(map.mount)
      .filter((key) => map.mount[key]?.wrecked === false && config.buildings[map.mount[key]?.def ?? '']?.layer === 'mount')
      .map(Number)
      .map((tile) => this.lay(tile, turretSpot(board, tile), width, covered));
    this.lines.sort((p, q) => p.points.length - q.points.length || p.tile - q.tile);
    this.lines.forEach((l, i) => (l.arrive += i * 0.13));
  }

  /** From the generator straight out, then on the diagonal into the turret's tile. */
  private lay(tile: number, { x: tx, y: ty, size }: { x: number; y: number; size: number }, width: number, covered: Set<number>): PowerLine {
    const { x: hx, y: hy } = this.heart;
    const dx = tx - hx;
    const dy = ty - hy;
    const straight = Math.abs(Math.abs(dx) - Math.abs(dy));
    const mx = Math.abs(dx) > Math.abs(dy) ? hx + Math.sign(dx) * straight : hx;
    const my = Math.abs(dx) > Math.abs(dy) ? hy : hy + Math.sign(dy) * straight;
    const points: number[] = [hx, hy];
    const hidden: number[] = [1];
    let length = 0;
    for (const [ax, ay, bx, by] of [
      [hx, hy, mx, my],
      [mx, my, tx, ty],
    ] as const) {
      const long = Math.hypot(bx - ax, by - ay);
      const pieces = Math.ceil(long / 0.25);
      for (let i = 1; i <= pieces; i++) {
        const x = ax + ((bx - ax) * i) / pieces;
        const y = ay + ((by - ay) * i) / pieces;
        points.push(x, y);
        // It ends at the foot of the turret, not on top of it.
        hidden.push(covered.has(Math.floor(y) * width + Math.floor(x)) || Math.hypot(tx - x, ty - y) < 0.4 * size ? 1 : 0);
      }
      length += long;
    }
    return { tile, points, hidden, arrive: 0.25 + length / CURRENT };
  }

  update(seconds: number): void {
    this.since += seconds;
  }

  /** How much of a lamp's warm and cold light is on, 0-1 each. */
  glow(l: Lamp, calm: boolean): { warm: number; cold: number } {
    if (this.down) {
      const at = this.since - l.down;
      if (at < 0) return { warm: 1, cold: 0 };
      // The warm light dies, a breath of darkness, then the cold light strikes.
      const warm = Math.max(0, 1 - at / 0.12);
      const cold = Math.max(0, Math.min(1, (at - 0.2) / 0.16));
      const strike = calm || at > 0.7 ? 1 : 1 + 0.9 * Math.exp(-(at - 0.36) * 9) * (at > 0.2 ? 1 : 0);
      return { warm, cold: cold * strike };
    }
    const at = this.since - l.up;
    if (at < 0) return { warm: 0, cold: 1 };
    return { warm: Math.min(1, at / 0.45), cold: Math.max(0, 1 - at / 0.2) };
  }

  /** 0 = all rooms warm, 1 = all on emergency light. */
  get combat(): number {
    const k = Math.min(1, this.since / (this.down ? CHANGE_SECONDS : RAISE_SECONDS));
    return this.down ? k : 1 - k;
  }

  /** 0-1: how hard the generator burns. Once it has stopped no current runs. */
  source = 1;
  /** Share of a power line the current has filled. */
  current(line: PowerLine): number {
    if (!this.down) return Math.max(0, 1 - this.since / 0.35) * this.source;
    return Math.max(0, Math.min(1, (this.since - 0.25) / Math.max(0.1, line.arrive - 0.25))) * this.source;
  }

  /** 0 = folded down, 1 = awake. */
  awake(tile: number): number {
    const line = this.lines.find((l) => l.tile === tile);
    if (!line) return this.down ? 1 : 0;
    if (!this.down) return Math.max(0, 1 - this.since / 0.6);
    return Math.max(0, Math.min(1, (this.since - line.arrive) / 0.4));
  }

  /** Brightness of a turret's searchlight: it strikes, stutters once and holds. */
  beam(tile: number, calm: boolean): number {
    const line = this.lines.find((l) => l.tile === tile);
    if (!this.down) return 0;
    const at = this.since - (line?.arrive ?? 0) - 0.12;
    if (at < 0) return 0;
    if (calm) return Math.min(1, at / 0.5);
    if (at < 0.07) return 0.9;
    if (at < 0.17) return 0.15;
    return Math.min(1, 0.6 + at);
  }
}
