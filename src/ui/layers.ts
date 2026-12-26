/**
 * The three overlays (docs/DECISIONS.md, 2026-12-25, addendum 39): what every room gives, power with the sight of the
 * turrets, and where nothing can be placed. One at a time. A tool for building in hand turns on the one that fits it, and
 * putting it down turns that off again; what the player has switched on stays.
 */
import type { Board } from '../sim/battle/battle';
import { footprint, objectDef } from '../sim/battle/derive';
import { deviceStatus, homePower } from '../sim/battle/devices';
import { buildProblem, coverage, objectMoveProblem } from '../sim/battle/placement';
import { isOpen } from '../sim/battle/research';
import type { Ctx } from './art';
import type { Tool } from './controls';
import { kw } from './bits';
import { t } from './i18n';
import { borderOf } from './signs';

export const LAYERS = ['rooms', 'power', 'place'] as const;
export type Layer = (typeof LAYERS)[number];
/** The keys that switch them. */
export const LAYER_KEYS: Record<Layer, string> = { rooms: 'Z', power: 'X', place: 'V' };

/** The overlay that fits what is in hand; null = none does. */
export function layerFor(board: Board, tool: Tool): Layer | null {
  if (tool.kind !== 'build' && tool.kind !== 'carry') return null;
  const object = board.cfg.objects[tool.def];
  const building = board.config.buildings[tool.def];
  if (building?.layer === 'mount' || object?.firingStep) return 'power';
  if (building?.layer === 'base') return 'rooms';
  // What hangs on the hull shows its places itself.
  return object && !object.onHull ? 'place' : null;
}

/** Which overlay is on: the player's own, or for as long as a tool is in hand the one that fits it. */
export class LayerSwitch {
  /** What the player has switched on. */
  private own: Layer | null = null;
  /** For which tool the player has switched the fitting one off. */
  private declined = '';

  shown(board: Board, tool: Tool): Layer | null {
    const key = keyOf(tool);
    if (this.declined !== key) this.declined = '';
    return this.declined ? this.own : (layerFor(board, tool) ?? this.own);
  }

  press(layer: Layer, board: Board, tool: Tool): void {
    const on = this.shown(board, tool) === layer;
    this.own = on ? null : layer;
    // With a tool in hand the player's word counts more, until the next tool.
    this.declined = layerFor(board, tool) ? keyOf(tool) : '';
  }
}

function keyOf(tool: Tool): string {
  return tool.kind === 'build' || tool.kind === 'carry' ? `${tool.kind} ${tool.def}` : '';
}

/** How many times as fast as in an ordinary bed wounds heal at so much an hour. */
export function timesBed(cfg: Board['cfg'], perHour: number): number {
  return perHour / Math.max(1, ...Object.values(cfg.objects).filter((x) => x.bed && !x.forPatients).map((x) => x.healPerHour));
}

/** What a room gives, in a few words; '' = it is no room of use. */
export function roomGives(board: Board, use: string): string {
  const { rooms, mood } = board.cfg.day;
  const def = rooms[use];
  if (!def) return '';
  const parts: string[] = [];
  if (def.workFactor !== 1) parts.push(t('layer.work', { n: Math.round(100 * (def.workFactor - 1)) }));
  const feels = def.patients?.mood ?? mood.memories[def.sleepMemory]?.mood ?? 0;
  if (feels > 0) parts.push(t('layer.mood', { n: feels }));
  if (def.patients) parts.push(t('layer.heals', { n: timesBed(board.cfg, def.patients.healPerHour) }));
  return parts.join(' · ');
}

/**
 * The tiles aboard on which the thing in hand cannot come to lie, whichever way it is put there. With nothing in hand that
 * asks for a place: the smallest thing that can be built and stands in the way, and what stands already is closed as
 * well, although something new could take its place.
 */
export function shutTiles(board: Board, tool: Tool): number[] {
  const { cfg, d } = board;
  const inHand = (tool.kind === 'build' || tool.kind === 'carry') && cfg.objects[tool.def] ? tool.def : '';
  const plain = Object.keys(cfg.objects).find((id) => {
    const o = cfg.objects[id];
    return o?.buildable && o.blocksMove && o.w === 1 && o.h === 1 && !o.onHull && !o.firingStep && !Object.hasOwn(cfg.day.crops, id) && isOpen(board, id);
  });
  const def = inHand || plain;
  const object = def === undefined ? undefined : cfg.objects[def];
  if (!def || !object) return [];
  // With both, for a machine is worked at from its front: where that is free hangs on the way it looks.
  const [turned, flipped] = tool.kind === 'build' || tool.kind === 'carry' ? [tool.turned, tool.flipped === true] : [false, false];
  // A thing that is carried does not stand in its own way.
  const problem = (tile: number): string | null =>
    tool.kind === 'carry' && inHand ? objectMoveProblem(board, tool.from, tile, turned, flipped) : buildProblem(board, def, tile, turned, flipped);
  const open = new Set<number>();
  const aboard: number[] = [];
  for (let tile = 0; tile < d.deck.length; tile++) {
    if (d.deck[tile] !== 1) continue;
    aboard.push(tile);
    if (problem(tile) === null) for (const x of footprint(object, tile, turned, d.width)) open.add(x);
  }
  return aboard.filter((tile) => !open.has(tile));
}

/** What the closed tiles hang on: while it stays the same they are not worked out again. */
export function shutKey({ b, d }: Board, tool: Tool): string {
  const inHand = tool.kind === 'build' || tool.kind === 'carry' ? `${tool.def} ${tool.turned} ${tool.flipped === true} ${tool.kind === 'carry' ? tool.from : ''}` : 'def' in tool ? tool.def : '';
  return `${inHand} ${d.mapRev} ${d.objectsRev} ${b.jobs.map((j) => j.id).join()} ${b.travel.x} ${b.travel.y}`;
}

/** By tile of the ground outside: how many turrets see it. A turret that shoots in an arc sees what others see, so it would only hide the gaps. */
export function sightOf(board: Board): Map<number, number> {
  const out = new Map<number, number>();
  for (const [key, mount] of Object.entries(board.map.mount)) {
    if (mount.wrecked || board.cfg.weapons[mount.def]?.fire === 'arc') continue;
    for (const tile of coverage(board, mount.def, Number(key))) if (board.d.deck[tile] !== 1) out.set(tile, (out.get(tile) ?? 0) + 1);
  }
  return out;
}

const ROOM_COLOURS = ['#7fd0ff', '#ffb36b', '#9be28a', '#d9a3ff'];

/** Draws them, in tiles, over the lit picture. */
export class LayerPainter {
  private shut = { key: '', at: 0, tiles: [] as number[] };
  private sight = { key: '', steps: [] as Path2D[], edge: new Path2D() };

  draw(ctx: Ctx, board: Board, layer: Layer | null, tool: Tool, px: number): void {
    if (!layer) return;
    ctx.save();
    if (layer === 'rooms') this.rooms(ctx, board, px);
    else if (layer === 'power') this.power(ctx, board, px);
    else this.place(ctx, board, tool, px);
    ctx.restore();
  }

  private rooms(ctx: Ctx, board: Board, px: number): void {
    const { width } = board.d;
    const uses = Object.keys(board.cfg.day.rooms);
    for (const room of board.d.rooms) {
      const color = ROOM_COLOURS[uses.indexOf(room.use) % ROOM_COLOURS.length] ?? '#aab5bd';
      ctx.fillStyle = ctx.strokeStyle = color;
      ctx.globalAlpha = room.use ? 0.26 : 0.12;
      for (const x of room.tiles) ctx.fillRect(x % width, Math.floor(x / width), 1, 1);
      ctx.globalAlpha = 0.9;
      ctx.lineWidth = 2 * px;
      ctx.stroke(borderPath(room.tiles, width));
    }
    // The words last, so that no neighbour lies over them.
    ctx.globalAlpha = 1;
    for (const room of board.d.rooms) {
      const xs = room.tiles.map((x) => x % width);
      const ys = room.tiles.map((x) => Math.floor(x / width));
      const middle = (all: number[]): number => all.reduce((a, b) => a + b, 0) / all.length + 0.5;
      words(ctx, middle(xs), middle(ys), [t(`room.${room.use || 'plain'}`), roomGives(board, room.use) || t('layer.nothing')], px, '#ffffff', roomGives(board, room.use) === '');
    }
  }

  private power(ctx: Ctx, board: Board, px: number): void {
    const { b, cfg, d } = board;
    const key = `${d.mapRev} ${d.objectsRev} ${b.travel.x} ${b.travel.y}`;
    if (this.sight.key !== key) {
      const seen = sightOf(board);
      // One layer of colour for each turret, up to three.
      const steps = [1, 2, 3].map((n) => {
        const path = new Path2D();
        for (const [x, count] of seen) if (count >= n) path.rect(x % d.width, Math.floor(x / d.width), 1, 1);
        return path;
      });
      this.sight = { key, steps, edge: borderPath([...seen.keys()], d.width) };
    }
    ctx.fillStyle = '#7fd0ff';
    ctx.globalAlpha = 0.13;
    for (const path of this.sight.steps) ctx.fill(path);
    ctx.globalAlpha = 0.8;
    ctx.strokeStyle = '#bfe6ff';
    ctx.lineWidth = 1.5 * px;
    ctx.stroke(this.sight.edge);
    // What draws power: green = it gets it, red = it goes without, grey = off or not asking for any.
    const { powered, cooled } = homePower(board);
    for (const o of b.objects) {
      const def = objectDef(cfg, o);
      const draw = (def.device?.draw ?? 0) + def.coolDraw;
      if (draw <= 0 || def.onHull) continue;
      const gets = def.coolDraw > 0 ? cooled.has(o.id) : powered.has(o.id);
      const color = gets ? '#5dff9a' : b.leverDown || deviceStatus(board, o) === 'noPower' || def.coolDraw > 0 ? '#ff5a4c' : '#aab5bd';
      const [w, h] = o.turned ? [def.h, def.w] : [def.w, def.h];
      const [x, y] = [o.tile % d.width, Math.floor(o.tile / d.width)];
      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5 * px;
      ctx.strokeRect(x + px, y + px, w - 2 * px, h - 2 * px);
      words(ctx, x + w / 2, y + h / 2, [`⚡${kw(draw)}`], px, color);
    }
  }

  private place(ctx: Ctx, board: Board, tool: Tool, px: number): void {
    const { d } = board;
    const key = shutKey(board, tool);
    const now = performance.now();
    if (this.shut.key !== key || now - this.shut.at > 1000) this.shut = { key, at: now, tiles: shutTiles(board, tool) };
    ctx.fillStyle = '#ff5a4c';
    ctx.globalAlpha = 0.3;
    for (const x of this.shut.tiles) ctx.fillRect(x % d.width, Math.floor(x / d.width), 1, 1);
    ctx.globalAlpha = 0.7;
    ctx.strokeStyle = '#ff8d82';
    ctx.lineWidth = 1.5 * px;
    ctx.stroke(borderPath(this.shut.tiles, d.width));
  }
}

function borderPath(tiles: readonly number[], width: number): Path2D {
  const path = new Path2D();
  for (const [x0, side] of borderOf(tiles, width)) {
    const x = (x0 % width) + (side === 1 ? 1 : 0);
    const y = Math.floor(x0 / width) + (side === 2 ? 1 : 0);
    path.moveTo(x, y);
    path.lineTo(x + (side % 2 === 0 ? 1 : 0), y + (side % 2));
  }
  return path;
}

/** Lines of words around a point, on a dark plate, of the same size at every zoom. */
function words(ctx: Ctx, x: number, y: number, lines: string[], px: number, color = '#ffffff', dim = false): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(px, px);
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const w = Math.max(...lines.map((s) => ctx.measureText(s).width)) + 12;
  const h = 17 * lines.length + 4;
  ctx.globalAlpha = 0.82;
  ctx.fillStyle = '#0f1318';
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 5);
  ctx.fill();
  ctx.globalAlpha = 1;
  lines.forEach((s, i) => {
    ctx.fillStyle = i === 0 ? color : dim ? '#aab5bd' : '#9be28a';
    ctx.fillText(s, 0, (i - (lines.length - 1) / 2) * 17);
  });
  ctx.restore();
}
