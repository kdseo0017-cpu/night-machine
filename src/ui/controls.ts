/**
 * What the mouse means: the tool in hand, what is being carried, which otter is selected. Every change to the
 * battle goes out as a command; the checks here only colour the preview and word the refusal early.
 */
import { mountAt } from '../sim/battle/mounts';
import { spanOf } from '../sim/map/tiles';
import type { Board } from '../sim/battle/battle';
import type { Building } from '../sim/map/types';
import { handWeapon, sameKind } from '../sim/battle/byHand';
import { commandable, maySend } from '../sim/battle/commands';
import { FOUR, footprint, objectDef, roomAt, roomLack } from '../sim/battle/derive';
import { digAt, hasSpot, inDigReach, isMarked, patchOf } from '../sim/battle/outside';
import { hungBefore, outward } from '../sim/battle/rig';
import { readAmmo } from '../sim/battle/rounds';
import { errandProblem, takesErrand } from '../sim/battle/errands';
import { needsRepair } from '../sim/battle/jobs';
import { moduleProblem } from '../sim/battle/modules';
import { buildProblem, cancelProblem, cropProblem, demolishTarget, jobTiles, moduleTiles, mountMoveProblem, objectMoveProblem, otterFloor, staysDoor, yields } from '../sim/battle/placement';
import { isSwap, planOnTile } from '../sim/battle/waiting';
import { firingBefore, plannedMounts, standing, type Outlook } from '../sim/battle/outlook';
import { outputOf } from '../sim/battle/tier';
import { goalBefore, goalProblem } from '../sim/battle/travel';
import type { Job } from '../sim/battle/types';
import type { GameCommand } from '../sim/types';
import { gunAim, letThemAim, turretAim, type Aim } from './aim';
import { ottersAt } from './panels';
import { carriesTurret, hasTurret, hasWallUnder, planHere, planOfPart, turretHome } from './parts';
import { bunkerAt, callOf } from './rescueCall';
import type { Layer } from './layers';
import type { Session, Spot } from './session';
import { together, type Span } from './together';

/** Milliseconds within which a second click belongs to the first one. */
const TWICE = 350;

export type Tool =
  | { kind: 'hand' }
  | { kind: 'build'; def: string; turned: boolean; flipped?: boolean }
  | { kind: 'demolish' }
  | { kind: 'repair' }
  /** Marking what is to be dug outside. */
  | { kind: 'dig' }
  /** Pointing at where the machine is to go. */
  | { kind: 'drive' }
  /** Racks for a crop, tile by tile. */
  | { kind: 'crop'; def: string }
  /** Choosing where the next module goes. */
  | { kind: 'module' }
  /** Carrying a turret (`from` = its tile) or furniture (`from` = its id) to a new place. */
  | { kind: 'carry'; what: 'mount' | 'object'; from: number; def: string; turned: boolean; flipped?: boolean };

const HAND: Tool = { kind: 'hand' };

/** The power with the turret in hand on `tile`. */
export interface Gauge extends Outlook {
  tile: number;
  /** All turrets as they would stand then. */
  mounts: Readonly<Record<string, Building>>;
  /** Does it push a turret out, itself or another? */
  breaks: boolean;
  /** How many can fire at once, before it stands there and after. */
  atOnce: [before: Span, after: Span];
}

export interface Preview {
  def: string;
  tile: number;
  tiles: number[];
  turned: boolean;
  flipped: boolean;
  /** Rejection reason, or null when it may go here. */
  problem: string | null;
  /** It is there or planned there already, just so: a click changes nothing. */
  same: boolean;
  /** The rack for another crop that is taken down for it. */
  down?: string;
}

/** What a wiping drag takes along: plans, or things that stand, all like the one it began on. */
interface Wipe {
  /** The kind of the plans; '' = the things themselves, which are ordered to be taken down. */
  kind: Job['kind'] | '';
  layer: Job['layer'];
  def: string;
  wrecked: boolean;
}

/** One of the things that lie over each other at a place. */
type Pile = { kind: 'otter'; id: number } | { kind: 'thing' | 'wall' | 'floor' | 'call' };

export class Controls {
  tool: Tool = HAND;
  /** Tile under the mouse, or -1. */
  hover = -1;
  /** The same for what belongs to the ground, where the mouse has pointed (`point`); null = as `hover`. */
  private land: number | null = null;
  /** Id of the monster under the mouse or right beside it, or -1; `body` = only when the mouse is on its body. */
  monster = -1;
  body = -1;
  /** Id of the selected otter, or -1. */
  selected = -1;
  /** Tile of the thing whose panel is open, or -1. A turret also shows its field of fire. */
  inspected = -1;
  /** Which of the two the open panel tells of where a turret stands on a wall; '' = nothing was on the other when it was opened. */
  private part: 'turret' | 'wall' | '' = '';
  /** With the panel of a turret open that can be aimed by hand: all of its kind are picked with it. */
  every = false;
  /** The last left click, and the last order for a turret, for the second one of a double click. */
  private last = { tile: -1, at: -Infinity };
  private aimedLast = { target: -1, by: '', at: -Infinity };
  /** Has something been placed since the button went down? */
  private stroke = false;
  /** Where the stroke under way has put something last, or -1. */
  private placed = -1;
  /** Tiles this stroke has taken already: the orders for them may still be on their way. */
  private readonly laid = new Set<number>();
  /** The kind of rack that the first thing of this stroke takes the place of; '' = of none. The rest of the stroke takes down no other. */
  private instead = '';
  /** Where the stroke has got to, in tiles. */
  private drawn = { x: 0, y: 0 };
  /** The wiping under way, and what it has taken along already; null = there is none. */
  private wiping: Wipe | null = null;
  private readonly wiped = new Set<string>();
  /** Digging is being marked from this tile on; null = it is not. */
  marking: { from: number; box: boolean } | null = null;
  /** Does the open panel tell of the floor, whatever stands on it? */
  floor = false;
  /** The product whose number at the top was clicked, or ''. */
  product = '';
  /** Is the window about the call for help open? */
  call = false;
  /** Where an otter was sent last, and when (milliseconds of the page): a ring shows it for a moment. */
  ring = { tile: -1, since: 0 };

  /** `remark` = says why not right beside the mouse, instead of at the top of the screen. */
  constructor(
    private readonly refuse: (reason: string) => void,
    private readonly clicked: (what?: 'place' | 'cancel') => void,
    private readonly remark: (reason: string) => void = refuse,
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
    const what = (x: Tool): string => (x.kind === 'build' || x.kind === 'crop' ? x.def : '');
    const same = this.tool.kind === tool.kind && what(this.tool) === what(tool);
    this.tool = same ? HAND : tool;
    this.close();
  }

  /** The turrets that are picked and can be aimed by hand, by tile. */
  guns(board: Board): readonly number[] {
    const { inspected } = this;
    if (this.tool.kind !== 'hand' || inspected < 0 || this.floor || this.under(board)) return [];
    return this.every ? sameKind(board, inspected) : handWeapon(board, inspected) ? [inspected] : [];
  }

  /** How the picked turrets or the chosen otter are aimed, or null. */
  aimed(board: Board): Aim | null {
    const turrets = turretAim(board, this.guns(board), this.monster, this.hover);
    return turrets ?? (this.tool.kind === 'hand' ? gunAim(board, [this.sent(board)], this.meant(board)) : null);
  }

  /**
   * The monster that a right click means for the chosen otter, or -1. Where it could be sent the mouse has to be on
   * the monster itself; everywhere else one beside the mouse is meant as well, as with turrets.
   */
  private meant(board: Board): number {
    if (this.sent(board) < 0) return -1;
    return this.sendProblem(board) === null ? this.body : this.monster;
  }

  /** Puts away the tool in hand, or what is being carried. False when there was nothing. */
  putAway(): boolean {
    // Escape in the middle of a drag: letting go sets no marks.
    if (this.marking) {
      this.marking = null;
      return true;
    }
    if (this.tool.kind === 'hand') return false;
    this.tool = HAND;
    return true;
  }

  /** Is the panel of a thing or a product open? */
  get panel(): boolean {
    return this.inspected >= 0 || this.product !== '' || this.call;
  }

  closePanel(): void {
    this.inspected = -1;
    this.every = false;
    this.part = '';
    this.floor = false;
    this.product = '';
    this.call = false;
  }

  /** Does the open panel tell of the wall under a turret? */
  under(board: Board): boolean {
    return this.part === 'wall' && this.inspected >= 0 && hasTurret(board, this.inspected);
  }

  /** Lets go of the selected otter. False when there was none. */
  leave(): boolean {
    if (this.selected < 0) return false;
    this.selected = -1;
    return true;
  }

  /** A quarter clockwise. Without a front half a turn makes no difference. */
  turnCarried({ cfg }: Board): void {
    const { tool } = this;
    if (tool.kind !== 'build' && (tool.kind !== 'carry' || tool.what !== 'object')) return;
    this.tool = { ...tool, turned: !tool.turned, flipped: cfg.objects[tool.def]?.front ? tool.turned !== (tool.flipped === true) : false };
  }

  /** What is gone cannot stay selected or open. The tool in hand stays, whatever happens. */
  follow(board: Board): void {
    const otter = board.b.otters.find((o) => o.id === this.selected);
    if (!otter) this.selected = -1;
    if (this.call && !callOf(board)) this.call = false;
    // The panel of a thing closes with the thing; bare floor has the panel of its room.
    if (this.inspected >= 0 && !(this.floor ? tellsOfRoom(board, this.inspected) : occupied(board, this.inspected))) this.closePanel();
    // A turret that is gone does not turn into its wall.
    if (this.part === 'turret' && !hasTurret(board, this.inspected)) this.closePanel();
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

  /** The otter that the right button sends to a tile, or -1: the chosen one, if it is called to fight [director]. */
  sent(board: Board): number {
    const otter = board.b.otters.find((o) => o.id === this.selected);
    return otter !== undefined && commandable(board, otter) ? otter.id : -1;
  }

  sends(board: Board): boolean {
    return this.sent(board) >= 0;
  }

  /** Takes the thing of the open panel in hand; the next click puts it down. */
  lift(board: Board, tile: number): void {
    const thing = this.liftable(board, tile);
    if (!thing) return this.refuse('jobHere');
    this.reset();
    this.tool = thing;
  }

  /** Why the chosen otter cannot be sent to the tile under the mouse, or null. */
  sendProblem(board: Board): string | null {
    const may = maySend(board, this.selected, this.hover);
    return may.ok ? null : may.reason;
  }

  /**
   * The mouse is at this place of the map. The machine keeps its tiles, but the ground is on its way from one to the next
   * while it drives, and the rules count it in whole ones: `ahead` = how far they are ahead of what is seen.
   */
  point(at: Spot, ahead: Spot, { width, height }: { width: number; height: number }): void {
    const tile = (x: number, y: number): number => (x >= 0 && y >= 0 && x < width && y < height ? y * width + x : -1);
    this.land = tile(Math.floor(at.x - ahead.x), Math.floor(at.y - ahead.y));
    // Where the machine is to go is a place on the ground.
    this.hover = this.tool.kind === 'drive' ? this.land : tile(Math.floor(at.x), Math.floor(at.y));
  }

  /** The mouse is nowhere on the map. */
  away(): void {
    this.hover = this.monster = this.body = -1;
    this.land = null;
  }

  /** The tile of the ground under the mouse, for a rock, a vein or a bunker. */
  get ground(): number {
    return this.land ?? this.hover;
  }

  /** What lies one over the other at a place, from the top: otters, the thing on the tile under the mouse, the floor of its room. */
  private pile(session: Session, otters: readonly number[]): Pile[] {
    const board = session.board();
    const { hover } = this;
    const out: Pile[] = otters.map((id) => ({ kind: 'otter', id }));
    if (bunkerAt(board, this.ground) === 'calls') out.push({ kind: 'call' });
    if (occupied(board, hover)) out.push({ kind: 'thing' });
    if (hasWallUnder(board, hover)) out.push({ kind: 'wall' });
    if (tellsOfRoom(board, hover)) out.push({ kind: 'floor' });
    return out;
  }

  /** Is this what is picked now? */
  private picked(board: Board, p: Pile): boolean {
    const { hover } = this;
    if (p.kind === 'otter') return this.selected === p.id;
    if (p.kind === 'call') return this.call;
    // Of several turrets that are picked together none is it alone.
    if (this.selected >= 0 || this.inspected < 0 || this.every || this.floor !== (p.kind === 'floor')) return false;
    if (p.kind === 'floor') return roomAt(board.d, this.inspected) === roomAt(board.d, hover);
    // A turret is one thing on all its tiles; each wall under it is one by itself.
    if (hasTurret(board, hover) || hasTurret(board, this.inspected)) return this.under(board) ? p.kind === 'wall' && this.inspected === hover : p.kind !== 'wall' && this.inspected === turretHome(board, hover);
    return samePanel(board, this.inspected, hover);
  }

  /**
   * What the next click on the place under the mouse takes, where a turret stands on a wall; null = there is only one thing.
   * Otters are left out: one that is seen there says so itself.
   */
  nextPart(session: Session): 'turret' | 'wall' | null {
    const board = session.board();
    if (this.tool.kind !== 'hand' || this.hover < 0 || !hasWallUnder(board, this.hover)) return null;
    const next = this.below(board, this.pile(session, []));
    return next?.kind === 'wall' ? 'wall' : 'turret';
  }

  /** Another click on the same place goes one further down, and from the last back to the top. */
  private below(board: Board, pile: readonly Pile[]): Pile | undefined {
    const on = pile.findIndex((p) => this.picked(board, p));
    return on === 0 && pile.length === 1 ? undefined : pile[(on + 1) % pile.length];
  }

  /** What could be picked up on a tile: the turret first, then the furniture. */
  liftable(board: Board, tile: number): Tool | null {
    if (tile < 0) return null;
    const mount = mountAt(board, tile);
    if (mount && !mount.wrecked && !planOfPart(board, tile, false)) return { kind: 'carry', what: 'mount', from: mount.tile, def: mount.def, turned: false };
    const object = board.b.objects.find((o) => o.id === board.d.objectOn[tile]);
    if (object && objectDef(board.cfg, object).movable && !board.b.jobs.some((j) => j.layer === 'object' && j.from === object.id)) {
      return { kind: 'carry', what: 'object', from: object.id, def: object.def, turned: object.turned, flipped: object.flipped };
    }
    return null;
  }

  /** The plan at a tile that the panel shows and the other mouse button calls off. */
  planAt(board: Board, tile: number): Job | undefined {
    return planHere(board, tile, tile === this.inspected && this.under(board));
  }

  /** The plan that the tool for taking down would call off: where a turret stands it means that one, not its wall. */
  planToGo(board: Board, tile: number): Job | undefined {
    const plan = mountAt(board, tile) ? planOfPart(board, tile, false) : planHere(board, tile);
    return plan && jobTiles(board, plan).includes(tile) ? plan : undefined;
  }

  /** The thing about to be placed at the mouse, or null. */
  preview(board: Board): Preview | null {
    const { tool, hover } = this;
    if (hover < 0) return null;
    if (tool.kind === 'build') {
      const object = board.cfg.objects[tool.def];
      if (object?.onHull) {
        const tile = this.onHull(board, tool.def);
        const side = outward(board, tile);
        return { def: tool.def, tile, tiles: [side ? tile + side[1] * board.d.width + side[0] : tile], turned: false, flipped: false, ...verdict(buildProblem(board, tool.def, tile, false)) };
      }
      const tile = object?.firingStep ? this.behindWall(board, tool.def) : object ? hover : this.onBlock(board, tool.def, (t) => buildProblem(board, tool.def, t, false));
      const tiles = object ? footprint(object, tile, tool.turned, board.d.width) : spanOf(board.map, board.config, tool.def, tile);
      return { def: tool.def, tile, tiles, turned: tool.turned, flipped: tool.flipped === true, ...verdict(buildProblem(board, tool.def, tile, tool.turned, tool.flipped)) };
    }
    if (tool.kind === 'crop') {
      const seen = verdict(cropProblem(board, tool.def, hover));
      const stands = isSwap(board, { kind: 'build', layer: 'crop', tile: hover }) ? board.b.crops[String(hover)]?.def : undefined;
      return { def: tool.def, tile: hover, tiles: [hover], turned: false, flipped: false, ...seen, ...(stands && stands !== tool.def && !seen.problem && !seen.same ? { down: stands } : {}) };
    }
    if (tool.kind === 'module') {
      const tile = this.beside(board);
      return { def: 'module', tile, tiles: moduleTiles(board, tile), turned: false, flipped: false, ...verdict(moduleProblem(board, tile)) };
    }
    if (tool.kind !== 'carry') return null;
    const def = tool.what === 'object' ? board.cfg.objects[tool.def] : undefined;
    if (tool.what === 'mount') {
      const problemAt = (t: number): string | null => (t === tool.from ? 'unchanged' : mountMoveProblem(board, tool.from, t));
      const tile = this.onBlock(board, tool.def, problemAt);
      return { def: tool.def, tile, tiles: spanOf(board.map, board.config, tool.def, tile), turned: false, flipped: false, ...verdict(problemAt(tile)) };
    }
    const tiles = def ? footprint(def, hover, tool.turned, board.d.width) : [hover];
    const problem = objectMoveProblem(board, tool.from, hover, tool.turned, tool.flipped);
    const home = board.b.objects.some((o) => o.id === tool.from && o.tile === hover && o.turned === tool.turned && o.flipped === (tool.flipped === true));
    return { def: tool.def, tile: hover, tiles, turned: tool.turned, flipped: tool.flipped === true, problem: home ? null : problem, same: home };
  }

  /** Where something hangs while the mouse is on the ground before the hull: on the wall behind it, where it can if there are two. */
  private onHull(board: Board, def: string): number {
    const { hover } = this;
    const { deck, width } = board.d;
    if (deck[hover] === 1) return hover;
    const walls = FOUR.map(([dx, dy]) => hover - dy * width - dx).filter((t) => deck[t] === 1 && outward(board, t) !== null);
    return walls.find((t) => buildProblem(board, def, t, false) === null) ?? walls[0] ?? hover;
  }

  /**
   * Where a building of several tiles goes with the mouse on one of them: its top-left tile where it can stand, so that any
   * tile of a block of walls will do. Over its own place it stays there. Where it can stand nowhere it shows the place that
   * lacks the fewest walls, and none that reaches out over the hull while another does not.
   */
  private onBlock(board: Board, def: string, problemAt: (tile: number) => string | null): number {
    const { hover } = this;
    const { w = 1, h = 1 } = board.config.buildings[def] ?? {};
    if (w * h === 1) return hover;
    const all = Array.from({ length: w * h }, (_, i) => [i % w, Math.floor(i / w)] as const)
      .filter(([dx, dy]) => (hover % board.d.width) >= dx && Math.floor(hover / board.d.width) >= dy)
      .map(([dx, dy]) => hover - dy * board.d.width - dx);
    const problems = all.map(problemAt);
    const fits = all[problems.indexOf('unchanged')] ?? all[problems.indexOf(null)];
    if (fits !== undefined) return fits;
    const walls = (tile: number): number => {
      const span = spanOf(board.map, board.config, def, tile);
      return span.length > 0 && span.every((t) => board.d.deck[t] === 1) ? span.filter((t) => carriesTurret(board, t)).length : -1;
    };
    return all.reduce((best, tile) => (walls(tile) > walls(best) ? tile : best), hover);
  }

  /** Where a firing step goes while the mouse is on the outer wall itself: the floor right behind it. */
  private behindWall(board: Board, def: string): number {
    const { hover } = this;
    if (board.d.outer[hover] !== 1) return hover;
    const floor = FOUR.map(([dx, dy]) => hover + dy * board.d.width + dx).filter((t) => board.d.deck[t] === 1 && board.d.outer[t] !== 1);
    return floor.find((t) => buildProblem(board, def, t, false) === null) ?? floor[0] ?? hover;
  }

  /**
   * Who would fire at monsters before the wall the turret in hand is held over, with this turret there. Null where it
   * cannot stand. As long as the button that placed one is down it speaks of that one; then it is gone until the next
   * place, so that no turret seems to cost what the next one would.
   */
  gauge(session: Session): Gauge | null {
    const { tool, placed } = this;
    const carried = tool.kind === 'carry' && tool.what === 'mount';
    if (!(tool.kind === 'build' || carried) || !session.sim.config.battle.weapons[tool.def]) return null;
    const board = session.board();
    let tile = placed;
    if (placed < 0) {
      const preview = this.preview(board);
      if (!preview || preview.problem || preview.same) return null;
      tile = preview.tile;
    }
    const { state } = session.world;
    // Without it: a plan that makes room for it is gone too, and one that is carried stands nowhere.
    const taken = spanOf(board.map, board.config, tool.def, tile);
    const without = plannedMounts(board, (j) => jobTiles(board, j).some((t) => taken.includes(t)) || (carried && j.from === tool.from));
    const before = together(board.config, outputOf(board), without);
    if (carried) delete without[String(tool.from)];
    const off = (o: Outlook): number => o.claims.filter((c) => !c.on).length;
    const mounts = { ...without, [tile]: standing(tool.def) };
    const outlook = firingBefore(board, state, mounts, tile);
    return { ...outlook, tile, mounts, breaks: off(outlook) > off(firingBefore(board, state, without, tile)), atOnce: [before, together(board.config, outlook.spare, mounts)] };
  }

  /** Who would fire before the outer wall under the mouse, and for which wall, which turrets and which tick that is so. */
  private before: { of: readonly unknown[]; outlook: Outlook } | null = null;

  /**
   * Who would fire if a raid stood before the outer wall under the mouse (director, 2026-12-26), with nothing in hand and
   * the generator's card open, or the `layer` of the power on. The turrets' own rule answers it, as for a turret in hand.
   */
  facing(session: Session, layer: Layer | null): Outlook | null {
    const { hover, inspected } = this;
    const board = session.board();
    const { b, cfg, d, map } = board;
    if (this.tool.kind !== 'hand' || d.outer[hover] !== 1) return null;
    const open = inspected >= 0 && !this.floor ? d.objects.get(d.objectOn[inspected] ?? -1) : undefined;
    if (layer !== 'power' && !(open && objectDef(cfg, open).fuelStore)) return null;
    const of = [hover, session.world.clock.tick, b, d.mapRev, d.objectsRev, b.tier];
    if (this.before?.of.every((x, i) => x === of[i]) !== true) this.before = { of, outlook: firingBefore(board, session.world.state, map.mount, hover) };
    return this.before.outlook;
  }

  /** Where the machine would go with a click at the mouse: how many tiles from where it is, and why it cannot. Null without the tool for it. */
  course(session: Session): { dx: number; dy: number; problem: string | null } | null {
    if (this.tool.kind !== 'drive' || this.hover < 0) return null;
    const board = session.board();
    const { box, width } = board.d;
    const dx = (this.hover % width) - box.x - Math.floor(box.w / 2);
    const dy = Math.floor(this.hover / width) - box.y - Math.floor(box.h / 2);
    const { x, y } = board.b.travel;
    // It stops by itself before the monsters around a bunker: there it is drawn.
    const stop = goalBefore(board, session.sky, x + dx, y + dy);
    return { dx: stop.x - x, dy: stop.y - y, problem: goalProblem(board, session.sky, x + dx, y + dy) };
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
    if (object?.onHull) return false;
    const { w, h } = object ?? board.config.buildings[tool.def] ?? { w: 1, h: 1 };
    return w === 1 && h === 1;
  }

  /** With the tool for digging in hand the button goes down: dragging takes in an area, a click all that hangs together. False = no tool, or no time for it. */
  startMarking(board: Board): boolean {
    if (this.tool.kind !== 'dig' || this.hover < 0 || !standsStill(board)) return false;
    this.marking = { from: this.hover, box: false };
    return true;
  }

  /**
   * What the marking under way does: with none under way, what a click here would. From something marked it takes marks
   * off, and also where all that is in the area is marked already.
   */
  toMark(board: Board): { tiles: number[]; on: boolean } {
    const { marking, hover } = this;
    const { d } = board;
    const from = marking?.from ?? hover;
    if (from < 0 || hover < 0) return { tiles: [], on: true };
    let tiles: number[] = [];
    if (marking?.box) {
      const [x0, x1] = [from % d.width, hover % d.width].sort((p, q) => p - q) as [number, number];
      const [y0, y1] = [Math.floor(from / d.width), Math.floor(hover / d.width)].sort((p, q) => p - q) as [number, number];
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) tiles.push(y * d.width + x);
    } else tiles = patchOf(board, from);
    const { dig, off } = digOrders(board, tiles);
    const on = !isMarked(board, from) && (dig.length > 0 || off.length === 0);
    return { tiles: on ? dig : off, on };
  }

  /** The button is let go. What is selected or open stays so. */
  endMarking(session: Session): void {
    const { marking } = this;
    if (!marking) return;
    const { tiles, on } = this.toMark(session.board());
    this.marking = null;
    // With nothing to mark, the tile itself says why.
    session.send({ type: 'dig.mark', tiles: tiles.length > 0 ? tiles : [marking.from], on });
    this.clicked();
  }

  /** The key for digging: it orders the group whose window is open, or calls that off; with none open it takes the tool in hand. */
  dig(session: Session): void {
    const board = session.board();
    if (this.inspected < 0 || !hasSpot(board, this.inspected)) return this.take({ kind: 'dig' });
    const { dig, off } = digOrders(board, patchOf(board, this.inspected));
    session.send({ type: 'dig.mark', tiles: dig.length > 0 ? dig : off.length > 0 ? off : [this.inspected], on: dig.length > 0 || off.length === 0 });
    this.clicked();
  }

  /** The button goes down: whatever is placed until it is let go is one stroke, and undone as one. */
  startStroke(x: number, y: number): void {
    this.stroke = false;
    this.instead = '';
    this.laid.clear();
    this.placed = -1;
    this.drawn = { x, y };
  }

  /** The view has gone along with the ground while the mouse stood still: a stroke goes on from there and has crossed nothing. */
  slide(x: number, y: number): void {
    this.drawn = { x: this.drawn.x + x, y: this.drawn.y + y };
  }

  /** The button is let go. */
  endStroke(): void {
    this.placed = -1;
    this.marking = null;
    this.wiping = null;
  }

  /**
   * What a drag that begins here would wipe away, or null. With the other mouse button plans, with nothing in hand and
   * no otter selected; with the tool for taking down what a click with it would mean: a plan, or the thing itself.
   */
  wipes(board: Board, other: boolean): Wipe | null {
    const { tool, hover } = this;
    if (hover < 0 || (other ? tool.kind !== 'hand' || this.selected >= 0 : tool.kind !== 'demolish')) return null;
    const plan = other ? this.planAt(board, hover) : this.planToGo(board, hover);
    const target = other ? '' : demolishTarget(board, hover);
    if (plan && (other || !clearable(plan, target))) return { kind: plan.kind, layer: plan.layer, def: plan.def, wrecked: false };
    return typeof target === 'string' ? null : { kind: '', layer: target.layer, def: target.def, wrecked: target.wrecked };
  }

  startWiping(wipe: Wipe): void {
    this.wiping = wipe;
    this.wiped.clear();
  }

  /** The plans that go when the wiping under way gets to them. */
  going(board: Board): readonly number[] {
    return board.b.jobs.filter((j) => this.takes(j)).map((j) => j.id);
  }

  private takes(j: Job): boolean {
    const { wiping } = this;
    return wiping !== null && j.kind === wiping.kind && j.layer === wiping.layer && j.def === wiping.def;
  }

  /** The mouse has moved to a place (in tiles) while it wipes: whatever is like the first, on every tile it crossed on the way. */
  wipe(session: Session, x: number, y: number): void {
    const board = session.board();
    const { wiping, drawn, wiped } = this;
    this.drawn = { x, y };
    if (!wiping) return;
    const { width, height } = session.world.state.map;
    let taken = false;
    /** Takes a thing of several tiles only once: the order for it may still be on its way. */
    const once = (key: string, command: GameCommand): void => {
      if (wiped.has(key)) return;
      wiped.add(key);
      session.send(command);
      this.stroke = true;
      taken = true;
    };
    for (const [tx, ty] of [[Math.floor(drawn.x), Math.floor(drawn.y)] as const, ...crossed(drawn.x, drawn.y, x, y)]) {
      if (tx < 0 || ty < 0 || tx >= width || ty >= height) continue;
      const tile = ty * width + tx;
      if (wiping.kind !== '') {
        const plan = board.b.jobs.find((j) => this.takes(j) && jobTiles(board, j).includes(tile));
        const problem = plan ? cancelProblem(board, plan) : null;
        if (plan && !problem) once(`plan ${plan.id}`, { type: 'job.cancel', job: plan.id, more: this.stroke });
        else if (problem && !wiped.has(problem)) {
          // Why one stays is said once.
          wiped.add(problem);
          this.refuse(problem);
        }
        continue;
      }
      const target = demolishTarget(board, tile);
      if (typeof target === 'string' || target.layer !== wiping.layer || target.def !== wiping.def || target.wrecked !== wiping.wrecked) continue;
      once(`thing ${target.tile}`, { type: 'demolish.order', tile: target.tile, more: this.stroke });
    }
    if (taken) this.clicked('cancel');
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
      // It takes down only what its first tile did.
      if (p?.down && p.down !== this.instead) continue;
      if (!p || p.problem || p.same || this.laid.has(p.tile) || (tool.kind === 'build' && staysDoor(board, tool.def, p.tile))) continue;
      if (tool.kind === 'crop') session.send({ type: 'crop.mark', tiles: [this.hover], def: tool.def, more: this.stroke });
      else if (tool.kind === 'build') session.send({ type: 'build.place', def: tool.def, tile: p.tile, turned: tool.turned, flipped: p.flipped, more: this.stroke });
      this.stroke = true;
      this.placed = p.tile;
      this.laid.add(p.tile);
    }
    this.hover = hover;
  }

  /**
   * The player puts down what they carry, or clicks with a tool in hand. `otters` = those that are seen at this place, the
   * topmost first: the painter knows, from the plain map it follows from where they stand. `when` = the moment of the click
   * itself: on a slow computer the page hears of it later, and two clicks in a row would not seem to belong together.
   */
  use(session: Session, x: number, y: number, otters: readonly number[] = ottersAt(session, x, y), when = performance.now()): void {
    const board = session.board();
    const { tool, hover } = this;
    const send = (command: GameCommand): void => {
      session.send(command);
      this.clicked(command.type === 'build.place' ? 'place' : undefined);
    };
    if (hover < 0) {
      if (tool.kind === 'hand' && this.sends(board)) this.close();
      return;
    }
    switch (tool.kind) {
      case 'build': {
        const p = this.preview(board);
        if (!p || p.same) return;
        if (p.problem) return this.refuse(p.problem);
        // It stays in hand for the next one; plans may wait for their goods.
        this.stroke = true;
        this.placed = p.tile;
        this.laid.add(p.tile);
        send({ type: 'build.place', def: tool.def, tile: p.tile, turned: tool.turned, flipped: p.flipped });
        return;
      }
      case 'carry': {
        const p = this.preview(board);
        if (!p) return;
        if (p.problem) return this.refuse(p.problem);
        if (!p.same) {
          if (tool.what === 'mount') send({ type: 'mount.move', from: tool.from, to: p.tile });
          else send({ type: 'object.move', object: tool.from, tile: hover, turned: tool.turned, flipped: p.flipped });
        }
        this.tool = HAND;
        return;
      }
      case 'crop': {
        const p = this.preview(board);
        if (p?.same) return;
        if (p?.problem) return this.refuse(p.problem);
        this.stroke = true;
        this.instead = p?.down ?? '';
        return send({ type: 'crop.mark', tiles: [hover], def: tool.def });
      }
      case 'module': {
        const p = this.preview(board);
        if (!p) return;
        if (p.problem) return this.refuse(p.problem);
        if (!p.same) send({ type: 'module.place', tile: p.tile });
        this.tool = HAND;
        return;
      }
      case 'demolish': {
        const plan = this.planToGo(board, hover);
        const target = demolishTarget(board, hover);
        if (plan && !clearable(plan, target)) return send({ type: 'job.cancel', job: plan.id });
        if (typeof target === 'string') return this.refuse(target);
        return send({ type: 'demolish.order', tile: hover });
      }
      case 'repair':
        if (!needsRepair(board, hover)) return this.refuse('notDamaged');
        return send({ type: 'repair.order', tile: hover });
      case 'dig':
        // It drives.
        return this.refuse('notAnchored');
      case 'drive': {
        const to = this.course(session);
        if (!to) return;
        if (to.problem) return this.refuse(to.problem);
        send({ type: 'travel.go', x: board.b.travel.x + to.dx, y: board.b.travel.y + to.dy });
        this.tool = HAND;
        return;
      }
      case 'hand':
        break;
    }
    const twice = hover === this.last.tile && when - this.last.at < TWICE;
    this.last = { tile: hover, at: when };
    const gun = turretHome(board, hover);
    if (twice && otters.length === 0 && gun >= 0 && handWeapon(board, gun)) {
      // The first click has picked this turret, or let go of it.
      this.close();
      Object.assign(this, { inspected: gun, part: 'turret', every: true });
      return this.clicked();
    }
    // A click on a thing means that thing, whoever was chosen before [director 2026-12-26]. Only bare floor means nothing
    // while an otter is chosen that is called to fight: that one stays chosen.
    const sent = this.sent(board);
    const pile = this.pile(session, otters).filter((p) => sent < 0 || p.kind !== 'floor');
    if (pile.length === 0 && sent >= 0 && board.d.deck[hover] === 1) return;
    const next = this.below(board, pile);
    const [top] = pile;
    const on = top !== undefined && this.picked(board, top);
    this.close();
    if (!next) {
      // A click on the chosen one itself, with nothing under it.
      if (on && top.kind === 'otter') this.selected = sent;
      return;
    }
    if (next.kind === 'otter') this.selected = next.id;
    else if (next.kind === 'call') this.call = true;
    else {
      this.inspected = hover;
      this.floor = next.kind === 'floor';
      if (next.kind !== 'floor') this.part = next.kind === 'wall' ? 'wall' : gun >= 0 ? 'turret' : board.map.base[String(hover)] ? 'wall' : '';
      if (this.part === 'turret') this.inspected = gun;
    }
    this.clicked();
  }

  /** Would the other mouse button send the selected otter to do what is under the mouse? */
  orders(board: Board): boolean {
    const otter = board.b.otters.find((o) => o.id === this.selected);
    return otter !== undefined && this.hover >= 0 && takesErrand(board, otter, this.hover);
  }

  /** The otter that the other mouse button sends to load the turret under the mouse, also one that is called to fight, and why it cannot; null = it is not about that. */
  loads(board: Board): { otter: number; problem: string | null } | null {
    if (this.selected < 0 || this.hover < 0 || !readAmmo(board, this.hover)) return null;
    return { otter: this.selected, problem: errandProblem(board, this.selected, this.hover) };
  }

  /**
   * The right button goes down with nothing in hand: the chosen otter that is called to fight goes to that tile, at the
   * press, so that a slip of the hand cannot lose the order. Picked turrets are sent to a monster just so, which will not
   * wait for the button to come up. False = there is none.
   */
  send(session: Session, when = performance.now()): boolean {
    const board = session.board();
    if (this.sendGuns(session, board, when)) return true;
    const otter = this.sent(board);
    if (otter < 0 || this.tool.kind !== 'hand') return false;
    if (this.shoots(session, board, when)) return true;
    // No otter stands on a turret: there it is told to load it.
    if (readAmmo(board, this.hover)) {
      this.errand(session, board);
      return true;
    }
    const problem = this.sendProblem(board);
    if (problem) this.refuse(problem);
    else {
      session.send({ type: 'otter.move', otter, tile: this.hover });
      this.ring = { tile: this.hover, since: performance.now() };
      this.clicked();
    }
    return true;
  }

  /** The picked turrets are sent to the monster under the mouse. */
  private sendGuns(session: Session, board: Board, when: number): boolean {
    const guns = this.guns(board);
    if (guns.length === 0) return false;
    if (this.monster < 0) return false;
    const aim = turretAim(board, guns, this.monster);
    if (!aim) return false;
    if (!aim.order) {
      this.refuse(aim.why ?? 'noMonster');
      return true;
    }
    this.sendOnce(session, aim.order, this.monster, when);
    return true;
  }

  /** The picked flame turrets are pointed at the ground under the mouse, or left to themselves if they are already. Where their fire reaches nothing they keep what they have, and it is said. False = that is no such ground. */
  private holdGuns(session: Session, board: Board, when = performance.now()): boolean {
    const aim = this.monster < 0 ? turretAim(board, this.guns(board), -1, this.hover) : null;
    if (!aim?.order) {
      if (aim?.why) this.refuse(aim.why);
      return Boolean(aim?.why);
    }
    this.sendOnce(session, aim.order, this.hover, when);
    return true;
  }

  /** Whoever hammers on a monster or a place means it, and does not take the order back with every other click. */
  private sendOnce(session: Session, order: GameCommand, target: number, when: number): void {
    // A second click would take the order back, which is an order of another type: what counts is who is ordered about.
    const by = 'otters' in order ? 'otters' : 'turrets';
    const again = this.aimedLast.target === target && this.aimedLast.by === by && when - this.aimedLast.at < TWICE;
    this.aimedLast = { target, by, at: when };
    if (again) return;
    session.send(order);
    this.clicked();
  }

  /** The chosen otter shoots at the monster that is meant, from where it stands. False = none is meant, or it has no gun in its paws yet. */
  private shoots(session: Session, board: Board, when: number): boolean {
    const monster = this.meant(board);
    const aim = monster < 0 ? null : gunAim(board, [this.sent(board)], monster);
    if (!aim) return false;
    if (aim.order) this.sendOnce(session, aim.order, monster, when);
    else this.refuse(aim.why ?? 'noMonster');
    return true;
  }

  /** The picked turrets aim by themselves again. False = none of them was sent anywhere. */
  private letGuns(session: Session, board: Board): boolean {
    const order = letThemAim(board, this.guns(board));
    if (!order) return false;
    session.send(order);
    this.clicked();
    return true;
  }

  /**
   * A right click with an otter chosen is always an order: it does this one thing first. Where there is nothing to do it
   * says why it does not go there. False = no otter is chosen.
   */
  order(session: Session): boolean {
    if (this.send(session)) return true;
    const board = session.board();
    if (this.holdGuns(session, board) || this.letGuns(session, board)) return true;
    if (this.selected < 0) return false;
    if (!this.orders(board)) {
      const why = this.sendProblem(board);
      // Being armed would not help it onto a wall or off the machine.
      this.remark(why === 'notArmed' && !otterFloor(board, this.hover, 'ordered') ? 'notFloor' : (why ?? 'empty'));
      return true;
    }
    this.errand(session, board);
    return true;
  }

  /** The chosen otter does what is under the mouse first, or it is said why it cannot. */
  private errand(session: Session, board: Board): void {
    const problem = errandProblem(board, this.selected, this.hover);
    if (problem) return this.refuse(problem);
    session.send({ type: 'otter.do', otter: this.selected, tile: this.hover });
    this.clicked();
  }

  /** The other mouse button on a plan calls it off, unless an otter is sent about. False when there was none. */
  callOff(session: Session): boolean {
    const board = session.board();
    const plan = this.sends(board) ? undefined : this.planAt(board, this.hover);
    if (!plan) return false;
    session.send({ type: 'job.cancel', job: plan.id });
    this.clicked('cancel');
    return true;
  }
}

/** A wreck always has its repair on order: the tool for taking down clears it all the same, where it can be cleared. */
function clearable(plan: Job, target: ReturnType<typeof demolishTarget>): boolean {
  return yields(plan) && typeof target !== 'string';
}

/** The tool that builds a thing, or null when the player cannot build it. */
export function toolFor({ cfg }: Board, def: string): Tool | null {
  if (def === 'module') return { kind: 'module' };
  if (cfg.day.crops[def]) return { kind: 'crop', def };
  return cfg.structures[def] || cfg.objects[def]?.buildable ? { kind: 'build', def, turned: false } : null;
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

/** Is the ground outside at rest, so that something on it can be chosen? */
function standsStill({ b: { travel } }: Board): boolean {
  return travel.phase === 'anchored' || travel.phase === 'lowering';
}

/**
 * Of these tiles, those that could be marked for digging, and those that are. Where a rock or a vein is among them, it is
 * what is meant, and not the bare ground around it.
 */
export function digOrders(board: Board, tiles: readonly number[]): { dig: number[]; off: number[] } {
  const all = tiles.filter((t) => digAt(board, t) !== null);
  const rocks = all.filter((t) => (board.d.land[t] ?? 0) !== 0);
  return { dig: (rocks.length > 0 ? rocks : all).filter((t) => !isMarked(board, t) && inDigReach(board, t)), off: all.filter((t) => isMarked(board, t)) };
}

/** Is there something on this tile, or planned there? */
function occupied(board: Board, tile: number): boolean {
  const key = String(tile);
  return hasTurret(board, tile) || board.map.base[key] !== undefined || (board.d.objectOn[tile] ?? -1) >= 0 || board.b.crops[key] !== undefined || planOnTile(board, tile) !== undefined || hungBefore(board, tile) !== undefined || (standsStill(board) && hasSpot(board, tile));
}

/** Why a place will not do; the very plan that is there already is no hindrance, and no order either. */
function verdict(problem: string | null): Pick<Preview, 'problem' | 'same'> {
  return problem === 'unchanged' ? { problem: null, same: true } : { problem, same: false };
}

function samePanel(board: Board, a: number, b: number): boolean {
  if (a < 0) return false;
  const object = board.d.objectOn[a] ?? -1;
  const plan = planOnTile(board, a);
  return a === b || (object >= 0 && object === board.d.objectOn[b]) || (plan !== undefined && plan === planOnTile(board, b)) || patchOf(board, a).includes(b);
}

