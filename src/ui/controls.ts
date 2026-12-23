/**
 * What the mouse means: the tool in hand, what is being carried, which otter is selected. Every change to the
 * battle goes out as a command; the checks here only colour the preview and word the refusal early.
 */
import type { Board } from '../sim/battle/battle';
import { commandable, maySend } from '../sim/battle/commands';
import { footprint, objectDef, roomAt, roomLack } from '../sim/battle/derive';
import { needsRepair } from '../sim/battle/jobs';
import { moduleProblem } from '../sim/battle/modules';
import { buildProblem, cropProblem, demolishTarget, jobTiles, moduleTiles, mountMoveProblem, objectMoveProblem } from '../sim/battle/placement';
import { powerGauge, type PowerGauge } from '../sim/battle/power';
import type { Job, Otter } from '../sim/battle/types';
import type { GameCommand } from '../sim/types';
import type { Session } from './session';

export type Tool =
  | { kind: 'hand' }
  | { kind: 'build'; def: string; turned: boolean }
  | { kind: 'demolish' }
  | { kind: 'repair' }
  /** Marking floor for a crop, tile by tile. */
  | { kind: 'crop'; def: string }
  /** Choosing where the next module goes. */
  | { kind: 'module' }
  /** Carrying a turret (`from` = its tile) or furniture (`from` = its id) to a new place. */
  | { kind: 'carry'; what: 'mount' | 'object'; from: number; def: string; turned: boolean };

const HAND: Tool = { kind: 'hand' };

export interface Preview {
  def: string;
  tile: number;
  tiles: number[];
  turned: boolean;
  /** Rejection reason, or null when it may go here. */
  problem: string | null;
}

export class Controls {
  tool: Tool = HAND;
  /** Tile under the mouse, or -1. */
  hover = -1;
  /** Id of the selected otter, or -1. */
  selected = -1;
  /** Tile of the thing whose panel is open, or -1. A turret or a firing step also shows its field of fire. */
  inspected = -1;
  /** Has something been placed since the button went down? */
  private stroke = false;
  /** Where the stroke under way has put something last, or -1. */
  private placed = -1;
  /** Where the stroke has got to, in tiles. */
  private drawn = { x: 0, y: 0 };
  /** Was the panel opened on bare floor? */
  private floor = false;
  /** The product whose number at the top was clicked, or ''. */
  product = '';
  /** Is the panel of the raid open? */
  raid = false;

  constructor(
    private readonly refuse: (reason: string) => void,
    private readonly clicked: () => void,
  ) {}

  /** Closes every panel. */
  private close(): void {
    this.selected = -1;
    this.closePanel();
  }

  reset(): void {
    this.tool = HAND;
    this.close();
  }

  /** Opens the panel of a product, or closes it. */
  look(product: string): void {
    const same = this.product === product;
    this.reset();
    if (!same) this.product = product;
  }

  take(tool: Tool): void {
    const same = this.tool.kind === tool.kind && (tool.kind !== 'build' || (this.tool.kind === 'build' && this.tool.def === tool.def));
    this.tool = same ? HAND : tool;
    this.close();
  }

  /** Puts away the tool in hand, or what is being carried. False when there was nothing. */
  putAway(): boolean {
    if (this.tool.kind === 'hand') return false;
    this.tool = HAND;
    return true;
  }

  /** Is the panel of a thing, a product or the raid open? */
  get panel(): boolean {
    return this.inspected >= 0 || this.product !== '' || this.raid;
  }

  closePanel(): void {
    this.inspected = -1;
    this.product = '';
    this.raid = false;
  }

  /** Lets go of the selected otter. False when there was none. */
  leave(): boolean {
    if (this.selected < 0) return false;
    this.selected = -1;
    return true;
  }

  turnCarried(): void {
    if (this.tool.kind === 'build' || (this.tool.kind === 'carry' && this.tool.what === 'object')) this.tool = { ...this.tool, turned: !this.tool.turned };
  }

  /** What is gone cannot stay selected or open. The tool in hand stays, whatever happens. */
  follow(board: Board): void {
    if (!board.b.raid) this.raid = false;
    const otter = board.b.otters.find((o) => o.id === this.selected);
    if (!otter) this.selected = -1;
    // The panel of a thing closes with the thing; bare floor has the panel of its room.
    if (this.inspected >= 0 && !occupied(board, this.inspected) && !(this.floor && tellsOfRoom(board, this.inspected))) this.inspected = -1;
  }

  /** Picks an otter by its card: its panel opens. */
  choose(session: Session, id: number): void {
    const otter = session.board().b.otters.find((o) => o.id === id);
    if (!otter) return;
    const same = this.selected === id;
    this.reset();
    if (!same) this.selected = id;
    this.clicked();
  }

  /** Does a click on a tile send the selected otter there? Only one that is called to fight [director]. */
  sends(board: Board): boolean {
    const otter = board.b.otters.find((o) => o.id === this.selected);
    return otter !== undefined && commandable(board, otter);
  }

  /** Takes the thing of the open panel in hand; the next click puts it down. */
  lift(board: Board, tile: number): void {
    const thing = this.liftable(board, tile);
    if (!thing) return this.refuse('jobHere');
    this.reset();
    this.tool = thing;
  }

  /** Why the selected otter cannot be sent to the tile under the mouse, or null. */
  sendProblem(board: Board): string | null {
    const may = maySend(board, this.selected, this.hover);
    return may.ok ? null : may.reason;
  }

  otterAt(session: Session, x: number, y: number): Otter | undefined {
    const { b } = session.board();
    let best: Otter | undefined;
    let near = 0.62;
    for (const o of b.otters) {
      const at = session.spot('otter', o.id);
      if (!at) continue;
      const far = Math.hypot(at.x + 0.5 - x, at.y + 0.5 - y);
      if (far < near) {
        near = far;
        best = o;
      }
    }
    return best;
  }

  /** What could be picked up on a tile: the turret first, then the furniture. */
  liftable(board: Board, tile: number): Tool | null {
    if (tile < 0) return null;
    const mount = board.map.mount[String(tile)];
    if (mount && !mount.wrecked && !this.planAt(board, tile)) return { kind: 'carry', what: 'mount', from: tile, def: mount.def, turned: false };
    const object = board.b.objects.find((o) => o.id === board.d.objectOn[tile]);
    if (object && objectDef(board.cfg, object).movable && !board.b.jobs.some((j) => j.layer === 'object' && j.from === object.id)) {
      return { kind: 'carry', what: 'object', from: object.id, def: object.def, turned: object.turned };
    }
    return null;
  }

  planAt(board: Board, tile: number): Job | undefined {
    return planOn(board, tile);
  }

  /** The thing about to be placed at the mouse, or null. */
  preview(board: Board): Preview | null {
    const { tool, hover } = this;
    if (hover < 0) return null;
    if (tool.kind === 'build') {
      const object = board.cfg.objects[tool.def];
      const tiles = object ? footprint(object, hover, tool.turned, board.d.width) : [hover];
      return { def: tool.def, tile: hover, tiles, turned: tool.turned, problem: buildProblem(board, tool.def, hover, tool.turned) };
    }
    if (tool.kind === 'crop') return { def: tool.def, tile: hover, tiles: [hover], turned: false, problem: cropProblem(board, hover) };
    if (tool.kind === 'module') {
      const tile = this.beside(board);
      return { def: 'module', tile, tiles: moduleTiles(board, tile), turned: false, problem: moduleProblem(board, tile) };
    }
    if (tool.kind !== 'carry') return null;
    const def = tool.what === 'object' ? board.cfg.objects[tool.def] : undefined;
    const tiles = def ? footprint(def, hover, tool.turned, board.d.width) : [hover];
    const problem = tool.what === 'mount' ? mountMoveProblem(board, tool.from, hover) : objectMoveProblem(board, tool.from, hover, tool.turned);
    const home = tool.what === 'mount' ? tool.from === hover : board.b.objects.some((o) => o.id === tool.from && o.tile === hover && o.turned === tool.turned);
    return { def: tool.def, tile: hover, tiles, turned: tool.turned, problem: home ? null : problem };
  }

  /**
   * The power bar for the turret in hand, while it is held over a place that can take it. As long as the button that
   * placed one is down the bar speaks of that one; then it is gone until the next place, so that no turret seems to
   * cost what the next one would.
   */
  gauge(session: Session): PowerGauge | null {
    const { tool, placed } = this;
    const { config } = session.sim;
    if (tool.kind !== 'build' || !config.battle.weapons[tool.def]) return null;
    const board = session.board();
    if (placed >= 0) return powerGauge(session.world.state, config, tool.def, planOn(board, placed) !== undefined);
    const preview = this.preview(board);
    return preview && !preview.problem ? powerGauge(session.world.state, config, tool.def) : null;
  }

  /** The place for a module nearest to the mouse that touches the machine: its top-left tile. */
  private beside(board: Board): number {
    const { width } = board.d;
    const { x, y, size } = board.b.deck;
    const half = Math.floor(size / 2);
    const dx = (this.hover % width) - half - x;
    const dy = Math.floor(this.hover / width) - half - y;
    const slide = (by: number): number => Math.max(1 - size, Math.min(size - 1, Math.abs(by) <= 2 ? 0 : by));
    const across = Math.abs(dx) >= Math.abs(dy);
    return (y + (across ? slide(dy) : dy < 0 ? -size : size)) * width + x + (across ? (dx < 0 ? -size : size) : slide(dx));
  }

  /** Does the tool in hand draw a stroke: crops, and everything that takes a single tile (docs/design/work-goods-building.md, 8.1)? */
  draws(board: Board): boolean {
    const { tool } = this;
    if (tool.kind === 'crop') return true;
    if (tool.kind !== 'build') return false;
    const object = board.cfg.objects[tool.def];
    return !object || (object.w === 1 && object.h === 1);
  }

  /** The button goes down: whatever is placed until it is let go is one stroke, and undone as one. */
  startStroke(x: number, y: number): void {
    this.stroke = false;
    this.placed = -1;
    this.drawn = { x, y };
  }

  /** The button is let go. */
  endStroke(): void {
    this.placed = -1;
  }

  /**
   * The mouse has moved to a place (in tiles) with the button held down: the tool goes on every tile it crossed on the
   * way, however quick it was. What cannot take it is passed over.
   */
  paint(session: Session, x: number, y: number): void {
    const board = session.board();
    const from = this.drawn;
    this.drawn = { x, y };
    if (!this.draws(board)) return;
    const { hover, tool } = this;
    const { width, height } = session.world.state.map;
    for (const [tx, ty] of crossed(from.x, from.y, x, y)) {
      if (tx < 0 || ty < 0 || tx >= width || ty >= height) continue;
      this.hover = ty * width + tx;
      const p = this.preview(board);
      if (!p || p.problem) continue;
      if (tool.kind === 'crop') session.send({ type: 'crop.mark', tiles: [this.hover], def: tool.def, more: this.stroke });
      else if (tool.kind === 'build') session.send({ type: 'build.place', def: tool.def, tile: this.hover, turned: tool.turned, more: this.stroke });
      this.stroke = true;
      this.placed = this.hover;
    }
    this.hover = hover;
  }

  /** The player lets go of what they carry, or clicks with a tool in hand. */
  use(session: Session, x: number, y: number): void {
    const board = session.board();
    const { tool, hover } = this;
    const send = (command: GameCommand): void => {
      session.send(command);
      this.clicked();
    };
    if (hover < 0) return;
    switch (tool.kind) {
      case 'build': {
        const p = this.preview(board);
        if (!p) return;
        if (p.problem) return this.refuse(p.problem);
        // It stays in hand for the next one; plans may wait for their goods.
        this.stroke = true;
        this.placed = hover;
        send({ type: 'build.place', def: tool.def, tile: hover, turned: tool.turned });
        return;
      }
      case 'carry': {
        const p = this.preview(board);
        if (!p) return;
        if (p.problem) return this.refuse(p.problem);
        const home = tool.what === 'mount' ? tool.from === hover : board.b.objects.some((o) => o.id === tool.from && o.tile === hover && o.turned === tool.turned);
        if (!home) {
          if (tool.what === 'mount') send({ type: 'mount.move', from: tool.from, to: hover });
          else send({ type: 'object.move', object: tool.from, tile: hover, turned: tool.turned });
        }
        this.tool = HAND;
        return;
      }
      case 'crop': {
        const p = this.preview(board);
        if (p?.problem) return this.refuse(p.problem);
        this.stroke = true;
        return send({ type: 'crop.mark', tiles: [hover], def: tool.def });
      }
      case 'module': {
        const p = this.preview(board);
        if (!p) return;
        if (p.problem) return this.refuse(p.problem);
        send({ type: 'module.place', tile: p.tile });
        this.tool = HAND;
        return;
      }
      case 'demolish': {
        const plan = this.planAt(board, hover);
        if (plan) return send({ type: 'job.cancel', job: plan.id });
        if (board.b.crops[String(hover)]) return send({ type: 'crop.clear', tiles: [hover] });
        const target = demolishTarget(board, hover);
        if (typeof target === 'string') return this.refuse(target);
        return send({ type: 'demolish.order', tile: hover });
      }
      case 'repair':
        if (!needsRepair(board, hover)) return this.refuse('notDamaged');
        return send({ type: 'repair.order', tile: hover });
      case 'hand':
        break;
    }
    const otter = this.otterAt(session, x, y);
    if (otter) {
      const same = this.selected === otter.id;
      this.close();
      if (!same) this.selected = otter.id;
      return this.clicked();
    }
    if (this.selected >= 0 && !this.sends(board)) this.selected = -1;
    if (this.selected >= 0) {
      if (board.d.deck[hover] !== 1) this.selected = -1;
      else {
        const problem = this.sendProblem(board);
        if (problem) return this.refuse(problem);
        send({ type: 'otter.move', otter: this.selected, tile: hover });
      }
      return;
    }
    this.floor = !occupied(board, hover);
    const open = (!this.floor || tellsOfRoom(board, hover)) && !samePanel(board, this.inspected, hover);
    this.product = '';
    this.inspected = open ? hover : -1;
    if (open) this.clicked();
  }

  /** The other mouse button on a plan calls it off, unless a click would send an otter there. False when there was none. */
  callOff(session: Session): boolean {
    const board = session.board();
    const plan = this.sends(board) ? undefined : this.planAt(board, this.hover);
    if (!plan) return false;
    session.send({ type: 'job.cancel', job: plan.id });
    this.clicked();
    return true;
  }
}

/** Every tile a straight line runs through after the one it starts on. Each touches the one before with a whole side. */
export function crossed(x0: number, y0: number, x1: number, y1: number): [number, number][] {
  let [tx, ty] = [Math.floor(x0), Math.floor(y0)];
  const [dx, dy] = [x1 - x0, y1 - y0];
  const [sx, sy] = [Math.sign(dx), Math.sign(dy)];
  /** How far along the line, from 0 to 1, the next column and the next row begin. */
  let nextX = dx === 0 ? Infinity : (tx + (sx > 0 ? 1 : 0) - x0) / dx;
  let nextY = dy === 0 ? Infinity : (ty + (sy > 0 ? 1 : 0) - y0) / dy;
  const out: [number, number][] = [];
  const [ex, ey] = [Math.floor(x1), Math.floor(y1)];
  while (tx !== ex || ty !== ey) {
    if (ty === ey || (tx !== ex && nextX < nextY)) {
      tx += sx;
      nextX += Math.abs(1 / dx);
    } else {
      ty += sy;
      nextY += Math.abs(1 / dy);
    }
    out.push([tx, ty]);
  }
  return out;
}

/** Is this floor of a room, or of one that only a wreck keeps from being one? */
function tellsOfRoom(board: Board, tile: number): boolean {
  return roomAt(board.d, tile) !== undefined || roomLack(board.d, board.map, board.config, tile)?.why === 'wreck';
}

/** Is there something on this tile, or planned there? */
function occupied(board: Board, tile: number): boolean {
  const key = String(tile);
  return board.map.mount[key] !== undefined || board.map.base[key] !== undefined || (board.d.objectOn[tile] ?? -1) >= 0 || board.b.crops[key] !== undefined || planOn(board, tile) !== undefined;
}

function samePanel(board: Board, a: number, b: number): boolean {
  if (a < 0) return false;
  const object = board.d.objectOn[a] ?? -1;
  if (!occupied(board, a) && !occupied(board, b) && roomAt(board.d, a) === roomAt(board.d, b)) return true;
  const plan = planOn(board, a);
  return a === b || (object >= 0 && object === board.d.objectOn[b]) || (plan !== undefined && plan === planOn(board, b));
}

/** What is planned on a tile. */
function planOn(board: Board, tile: number): Job | undefined {
  return board.b.jobs.find((j) => jobTiles(board, j).includes(tile));
}
