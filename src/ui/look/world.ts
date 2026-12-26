/** Puts everything that stands on the map into the picture: which shape, where, and in what pose. */
import * as THREE from 'three';
import type { Goods } from '../../config';
import type { Board } from '../../sim/battle/battle';
import { objectDef } from '../../sim/battle/derive';
import { runsUp } from '../doorway';
import { calendarTick, dutyOf } from '../../sim/battle/calendar';
import { deviceStatus, homePower, pieceTicks, heldFuel, trayVolume } from '../../sim/battle/devices';
import { rackAt } from '../../sim/battle/goods';
import { bunkersOf } from '../../sim/battle/bunker';
import { isMarked, isOutside, leftIn, markedTiles } from '../../sim/battle/outside';
import { isThere } from '../../sim/battle/pastime';
import { jobTiles, swapSpots } from '../../sim/battle/placement';
import { hungOn } from '../../sim/battle/rig';
import { fieldShare, tileOfGround } from '../../sim/battle/terrain';
import type { DeckObject, Job, Otter } from '../../sim/battle/types';
import { crackStage } from '../art';
import { FUR_COLORS } from '../coats';
import { OTTER_SCARVES } from '../looks';
import { turretSpot, turretTiles } from '../parts';
import type { Lids } from '../racks';
import type { Session } from '../session';
import { isFitted } from '../signs';
import { bedUnder } from '../panels';
import { anchorShare, awayFrom, GHOST_SECONDS, otterPicture, quarter, shelfPlaces, type OtterPicture, type Show } from '../show';
import { GROUND_Y, RUBBLE_H, STEP_H, WALL_H } from './dims';
import { flung, type Dying } from './fx';
import { Spent } from './spent';
import { BUNKER, CREW, goodsOf, ITEMS, KIT, kitOf, PEBBLE, SPENT_CASES, stackOf } from './kit';
import { facing } from './facing';
import { heartOf, HEARTS, ochre } from './kit/things';
import { rest, restState, type KitModule, type KitOptions, type KitState, type Motion } from './kit/types';
import { goods, LIE, monster, otter, stack as stacked, walkway, type Rig, type Words } from './models';
import { hash2 } from './noise';
import { digsFrom, flushAt, joinsOf, Outside, steady } from './outside';
import { heightOf, seenAs, speaks, throwAt } from './pastimes';
import { dye, heartShare } from './scheme';
import type { OtterBox } from './pick';
import { buildModel, Stamper } from './stamp';
import { jolt, Walls } from './walls';

const TAU = 2 * Math.PI;
/** On a part of the deck that has no walls yet. */
const underTheSky = ({ d }: Board, x: number, y: number): boolean => {
  const tile = Math.floor(y) * d.width + Math.floor(x);
  return d.deck[tile] === 1 && d.inside[tile] !== 1;
};

const SCARVES = OTTER_SCARVES.map((c) => new THREE.Color(c).toArray());
/** The colours of the furs for the models. */
const FURS = Object.fromEntries(Object.entries(FUR_COLORS).map(([id, c]) => [id, new THREE.Color(c).toArray()]));
const ONE: KitOptions = { w: 1, h: 1, stage: 0, variant: 0 };
/** An otter takes this long to go over from one motion into the next. */
const CHANGE = 0.22;
/** Tiles of walking for each second on the way, for the pace of the feet. */
const STRIDE = 2.4;
/** Of goods in an otter's paws, and how high one bundle lies on the other. */
const LOAD = { size: 0.95, high: 0.19 };
/** A gun among other goods or in a rack, against one that lies alone. [Claude, for testing] */
const IN_WELL = 0.66;
/** How high over its wall a gun hangs when the otter begins to fix it. [Claude, for testing] */
const FITTED = { above: 0.14 };
/** The pebble: where it lies in the paw, ahead of the otter, to its right and over the floor; how high it flies, how much larger it is drawn there, and how far ahead. [Claude, for testing] */
const PEBBLES = { ahead: 0.4, side: 0.13, up: 0.42, high: 0.85, grows: 0.55, out: 0.14 };
/** Bundles on a tile of floor that holds all it can, when several kinds lie on it, or one that is not stacked: four and one on top. [Claude, for testing] */
const HEAP = 5;
const TOP: readonly [number, number, number, number] = [0, 0.2, 0, 0.5];
/** How deep a monster digs into what it climbs over, in tiles. */
const CLAWS = 0.12;
const _c = new THREE.Color();

export interface WorldLight {
  /** How much the eyes of monsters glow. */
  eyes: number;
  /** 0-1: how hard the heart burns for the turrets. */
  combat: number;
  /** Share of the power the home gets, and the ids of the freezers that are cooled. */
  home: number;
  cooled: ReadonlySet<number>;
  calm: boolean;
  /** Those that fall apart. */
  dying: readonly Dying[];
  /** Which way the searchlight on this tile looks. */
  lamps: ReadonlyMap<number, { angle: number }>;
}

/** A door begins to swing when a walking otter is so many tiles from it. [Claude, for testing] */
const AHEAD = 1.1;
/** The bar of the combat lever takes so many seconds from one side to the other; its number among the slides is no tile's and no object's. [Claude, for testing] */
const LEVER = { slide: 0.5, seconds: 0.4 };
/** From here on a lid lets one see what lies under it. */
const AJAR = 0.02;
/** Seconds in which two thirds of the heat of a dead monster's pieces are gone. [Claude, for testing] */
const COOLS = 0.9;

/** Where a firing step looks for its wall, and how it is turned then. */
const BACKS = [[0, -1, 0], [0, 1, Math.PI], [-1, 0, Math.PI / 2], [1, 0, -Math.PI / 2]] as const;

/**
 * The box of a combat rack that stands before a spot to change at. The spots begin behind the rack, or on the left of a
 * turned one; the boxes begin in front, and on a turned rack at its lower end.
 */
export function boxBefore(spot: number, spots: number, turned: boolean): number {
  const n = spots / 2;
  const along = spot % n;
  return (turned ? n - 1 - along : along) + (spot < n ? n : 0);
}

export class World {
  readonly stamper: Stamper;
  /** Where the otters were drawn: the mouse asks. */
  otters: OtterBox[] = [];
  /** What rises from things in this picture: from freezers that were opened, from hand drills. */
  readonly airs: { of: KitModule; words: Words }[] = [];
  readonly outside: Outside;
  readonly walls: Walls;
  readonly spent = new Spent();
  /** Firing steps side by side are one layer instead of a piece each. */
  joinSteps = false;
  private readonly state = restState();
  private readonly option: KitOptions = { ...ONE };
  private lids: Lids | null = null;

  constructor(private readonly scene: THREE.Scene) {
    this.stamper = new Stamper(scene);
    this.stamper.prepare([CREW, PEBBLE, SPENT_CASES, BUNKER, ...Object.values(KIT), ...HEARTS.flatMap((x) => (x.parts ? [x.kit, x.parts] : [x.kit])), ...ITEMS]);
    this.walls = new Walls(scene);
    this.outside = new Outside(scene, this.stamper, this.airs);
  }

  private shape(w: number, h: number, stage: number, variant: number): KitOptions {
    const o = this.option;
    o.w = w;
    o.h = h;
    o.stage = stage;
    o.variant = variant;
    return o;
  }

  /**
   * Height of what something stands on at a place. `sunk` = how far the ground lies below its usual level; `climbs` =
   * it goes over what stands on the deck, as monsters do: between the goods of a full rack nobody would find them.
   */
  floorAt(board: Board, x: number, y: number, sunk: number, climbs = false): number {
    const { d, map, b } = board;
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    if (tx < 0 || ty < 0 || tx >= d.width || ty >= d.height) return GROUND_Y - sunk;
    const tile = ty * d.width + tx;
    if (d.deck[tile] !== 1) return GROUND_Y - sunk;
    if (map.base[String(tile)]?.wrecked) return RUBBLE_H;
    const id = d.objectOn[tile] ?? -1;
    const o = id >= 0 ? b.objects.find((q) => q.id === id) : undefined;
    if (!o) return Math.max(0, (this.stacks.get(tile) ?? 0) - (climbs ? CLAWS : 0));
    if (climbs) return kitOf(o.def).height - CLAWS;
    if (objectDef(board.cfg, o).firingStep) return STEP_H;
    const { top = 0, lidded } = kitOf(o.def);
    return lidded ? top * (1 - (this.lids?.of(o.id).open ?? 0)) : top;
  }

  /** The same, without a jump at the edges. */
  private softFloor(board: Board, x: number, y: number, sunk: number, climbs = false): number {
    const r = 0.24;
    return (this.floorAt(board, x - r, y - r, sunk, climbs) + this.floorAt(board, x + r, y - r, sunk, climbs) + this.floorAt(board, x - r, y + r, sunk, climbs) + this.floorAt(board, x + r, y + r, sunk, climbs)) / 4;
  }

  draw(session: Session, board: Board, show: Show, view: { x0: number; x1: number; y0: number; y1: number }, sunk: number, light: WorldLight): void {
    const { stamper } = this;
    this.lids = show.lids;
    this.airs.length = 0;
    stamper.begin();
    this.play(board, show.now);
    this.outside.begin(show.daylight);
    this.structures(session, board, show, light);
    this.furniture(board, show, light);
    this.crops(board, show.now);
    this.ground(board, show, view, sunk);
    this.eyes = light.eyes;
    this.bunkers(board, show, view, sunk);
    this.heaps(board, show);
    this.cases(session, board, show);
    this.rigs(board, show);
    this.crew(session, board, show, sunk);
    this.outside.end();
    this.monsters(board, show, view, sunk, light);
    stamper.end();
  }

  /** Tiles that somebody is about to walk onto. */
  private ahead(session: Session, { b, d }: Board, show: Show): Set<number> {
    const tiles = new Set<number>();
    for (const o of b.otters) {
      const at = o.cost > 0 && !o.down ? session.spot('otter', o.id) : undefined;
      if (!at) continue;
      const { angle } = show.otterView(o.id);
      tiles.add(Math.floor(at.y + 0.5 + Math.sin(angle) * AHEAD) * d.width + Math.floor(at.x + 0.5 + Math.cos(angle) * AHEAD));
    }
    return tiles;
  }

  /** The empty cases that have piled up by the guns. Turned, shifted and sized by their place: no two tiles look alike. */
  private cases(session: Session, board: Board, show: Show): void {
    const { tick } = session.world.clock;
    this.spent.update(board, show, tick);
    for (const { tile, amount, wall } of this.spent.lying(board, tick, session.hourTicks)) {
      const h = (k: number): number => hash2(tile, k, 57);
      const [x, y] = [(tile % board.d.width) + 0.5, Math.floor(tile / board.d.width) + 0.5];
      const state = rest(this.state);
      state.amount = amount;
      this.stamper.put(SPENT_CASES, ONE, x + (h(1) - 0.5) * 0.2, wall ? WALL_H + 0.012 : 0.006, y + (h(2) - 0.5) * 0.2, h(3) * Math.PI * 2, state, show.now, undefined, 0.9 + 0.2 * h(4));
    }
  }

  private structures(session: Session, board: Board, show: Show, light: WorldLight): void {
    const { b, d, map, cfg, config } = board;
    const { stamper, state } = this;
    const { now, wallHits } = show;
    this.walls.update(board, wallHits, show.dt / session.speed, show.raisedWalls);
    const ahead = this.ahead(session, board, show);
    for (const key of Object.keys(map.base)) {
      const base = map.base[key];
      const tile = Number(key);
      if (!base || config.buildings[base.def]?.door !== true) continue;
      const x = (tile % d.width) + 0.5;
      const y = Math.floor(tile / d.width) + 0.5;
      const stage = base.wrecked ? 5 : crackStage(b.damage[key] ?? 0, cfg.structures[base.def]?.hp ?? 0);
      rest(state);
      // Its leaf lies along the wall it stands in.
      const yaw = runsUp(board, tile) ? Math.PI / 2 : 0;
      // The leaf swings before whoever comes, not through them: the rules open the door only when they are in it.
      const open = base.door?.open === true || (base.door?.locked === false && ahead.has(tile));
      state.open = this.slide(tile * 2, open ? 1 : 0, show.dt);
      state.locked = this.slide(tile * 2 + 1, base.door?.locked === true ? 1 : 0, show.dt);
      // Just struck, it shakes, as the wall does.
      const hit = base.wrecked ? undefined : wallHits.get(tile);
      const by = hit ? jolt(hit) : 0;
      stamper.put(kitOf(base.def), this.shape(1, 1, stage, 0), x + (hit?.dx ?? 0) * by, 0, y + (hit?.dy ?? 0) * by, yaw, state, now);
    }
    for (const key of Object.keys(map.mount)) {
      const mount = map.mount[key];
      if (!mount) continue;
      const tile = Number(key);
      const { x, y, size } = turretSpot(board, tile);
      const { high, fallen } = this.bed(board, tile, x, y);
      const v = show.mountView(tile);
      rest(state);
      state.out = quarter(awayFrom(board, x, y));
      state.fallen = fallen;
      state.spin = v.spin;
      state.rise = v.rise;
      state.dark = 1 - show.daylight;
      state.awake = v.awake;
      state.fired = v.fired;
      state.shots = v.shots;
      state.heat = v.heat;
      state.slack = v.slack;
      state.busy = v.busy;
      state.full = v.full;
      state.off = !mount.wrecked && show.off.has(tile);
      state.lamp = light.lamps.get(tile)?.angle ?? NaN;
      stamper.put(kitOf(mount.def), this.shape(size, size, mount.wrecked ? 5 : 0, 0), x, high, y, Number.isNaN(v.angle) ? 0 : v.angle, state, now);
    }
  }

  /** On what a turret stands: how high that is, and which way it leans where some of its walls have fallen and others stand. */
  private bed(board: Board, tile: number, x: number, y: number): { high: number; fallen: number } {
    const { map, d } = board;
    const under = turretTiles(board, tile);
    const gone = under.filter((t) => map.base[String(t)]?.wrecked);
    const some = gone.length > 0 && gone.length < under.length;
    const sum = (of: (t: number) => number): number => gone.reduce((n, t) => n + of(t), 0);
    const [dx, dy] = [sum((t) => (t % d.width) + 0.5 - x), sum((t) => Math.floor(t / d.width) + 0.5 - y)];
    return { high: gone.length === under.length ? RUBBLE_H : WALL_H + 0.01, fallen: some && Math.hypot(dx, dy) > 0.1 ? Math.atan2(dy, dx) : NaN };
  }

  private readonly slides = new Map<number, number>();
  /** A door swings, and its bar is laid on; they do not jump. */
  private slide(key: number, to: number, dt: number, pace = 5): number {
    const from = this.slides.get(key) ?? to;
    const at = to > from ? Math.min(to, from + dt * pace) : Math.max(to, from - dt * pace);
    this.slides.set(key, at);
    return at;
  }

  private furniture(board: Board, show: Show, light: WorldLight): void {
    const { b, d, cfg } = board;
    const { stamper, state } = this;
    const { now } = show;
    const steps: number[] = [];
    // The new generator stands there when its light has sunk: until then the old one does, with all that was fitted to it.
    const upgrade = b.jobs.find((j) => j.kind === 'upgrade');
    const tier = show.changing ? b.tier - 1 : b.tier;
    const fitted = show.changing ? 1 : upgrade ? upgrade.done / Math.max(1, upgrade.needed) : -1;
    const pulled = this.slide(LEVER.slide, b.leverDown ? 1 : 0, show.dt, 1 / LEVER.seconds);
    for (const o of b.objects) {
      const def = objectDef(cfg, o);
      if (def.onHull) continue;
      if (def.firingStep) {
        if (this.joinSteps) steps.push(o.tile);
        else this.step(board, o, now);
        continue;
      }
      const w = o.turned ? def.h : def.w;
      const h = o.turned ? def.w : def.h;
      const x = (o.tile % d.width) + w / 2;
      const y = Math.floor(o.tile / d.width) + h / 2;
      const kit = def.fuelStore ? heartOf(tier).kit : kitOf(o.def);
      const { device } = def;
      rest(state);
      state.seed = o.id;
      state.pulled = pulled;
      state.works = show.working.has(o.id);
      if (device) {
        state.off = device.draw > 0 && light.home < 0.25;
        // What has no tray drops its work on the floor.
        state.tray = device.outVolume > 0 ? Math.min(1, trayVolume(cfg, device, o) / device.outVolume) : 0;
        state.makes = o.makes;
      }
      if (def.fuelStore) {
        state.fuel = Math.min(1, heldFuel(board) / cfg.fuel.capacity);
        state.drive = light.combat;
        state.share = heartShare(b.deck.size).glow * show.surge;
        state.fitted = fitted;
      }
      if (def.tankVolume > 0) state.fuel = show.level(o.id);
      if (def.coolDraw > 0) {
        state.off = !light.cooled.has(o.id);
        state.warm = 1 - o.cold;
      }
      if (def.gearRack) {
        state.boxes = this.boxes(board, o, show.dt);
      }
      if (kit.lidded) {
        const lid = show.lids.of(o.id);
        state.open = lid.open;
        state.opened = lid.opened;
        state.joins = this.joins(board, o);
        if (kit.air && lid.opened >= 0) this.airs.push({ of: kit, words: { x, y: 0, z: y, opened: lid.opened, warm: state.warm } });
      }
      // One pebble is with whoever throws.
      if (def.players > 0) state.taken = this.games.has(o.tile) ? 1 : 0;
      state.used = def.bed && b.otters.some((q) => bedUnder(board, q)?.id === o.id);
      // What lies in it turns with it.
      const yaw = facing(def, o, kit, d.width);
      const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)];
      const across = (px: number, pz: number): number => x + px * cos - pz * sin;
      const down = (px: number, pz: number): number => y + px * sin + pz * cos;
      stamper.put(kit, this.shape(def.w, def.h, 0, 0), x, 0, y, yaw, state, now);
      const parts = def.fuelStore && fitted >= 0 ? HEARTS[tier]?.parts : undefined;
      if (parts) stamper.put(parts, this.shape(def.w, def.h, 0, 0), x, 0, y, yaw, state, now);
      if (kit.plate && device && goodsOf(o.makes).large && o.progress > 0) {
        const [px, py, pz, turn] = kit.plate;
        rest(this.piece).amount = o.progress / (1000 * pieceTicks(board, device, o.makes));
        stamper.put(goodsOf(o.makes), ONE, across(px, pz), py, down(px, pz), turn + yaw, this.piece, now);
      }
      if (kit.shelves && def.rackVolume > 0 && (!kit.lidded || state.open > AJAR)) {
        let i = 0;
        for (const item of shelfPlaces(board, b.stock[String(o.tile)], def.rackVolume, kit.shelves.length)) {
          // A gun takes a whole well, and there are two places in each, one over the other.
          const { large } = goodsOf(item);
          if (large) i += i % 2;
          const at = kit.shelves[i];
          if (at) this.bundle(item, across(at[0], at[2]), at[1], down(at[0], at[2]), at[3] - yaw, now, large ? IN_WELL : 1);
          i += large ? 2 : 1;
        }
      }
    }
    this.steps(board, steps);
    // Goods that lie on the bare floor, and those brought to a site.
    this.stacks.clear();
    for (const key of Object.keys(b.stock)) if (!rackAt(board, Number(key))) this.pile(board, Number(key), b.stock[key], now);
    for (const j of b.jobs) {
      if (isFitted(j)) this.fitted(board, j, now, 1 - show.daylight);
      // What the generator is made larger with is seen in it as the work goes on.
      else if (j.kind !== 'upgrade') this.pile(board, jobTiles(board, j)[0] ?? j.tile, j.got, now);
    }
  }

  /** The finished gun that an otter is fixing on its wall: it stands there without power and settles as the work goes on. */
  private fitted(board: Board, j: Job, now: number, dark: number): void {
    const { x, y } = turretSpot(board, j.tile, j.def);
    const state = rest(this.state);
    const out = awayFrom(board, x, y);
    state.off = true;
    state.out = quarter(out);
    state.dark = dark;
    this.stamper.put(kitOf(j.def), ONE, x, WALL_H + 0.01 + FITTED.above * (1 - j.done / Math.max(1, j.needed)), y, out, state, now);
  }

  /** On which sides, seen from the thing itself, one of its kind stands. It takes up one tile. */
  private joins({ b, d }: Board, o: DeckObject): KitState['joins'] {
    const { near } = this;
    const at = (by: number): boolean => {
      const id = d.objectOn[o.tile + by] ?? -1;
      return id >= 0 && b.objects.some((q) => q.id === id && q.def === o.def);
    };
    const { width } = d;
    near.left = at(o.turned ? width : -1);
    near.right = at(o.turned ? -width : 1);
    near.front = at(o.turned ? 1 : width);
    near.back = at(o.turned ? -1 : -width);
    return near;
  }
  private readonly near = { left: false, right: false, front: false, back: false };

  /** Every otter that changes has the box before it open, and nobody else has. */
  private boxes(board: Board, o: DeckObject, dt: number): readonly number[] {
    const { b, d } = board;
    const spots = swapSpots(board, o);
    spots.forEach((tile, spot) => {
      const inUse = b.otters.some((q) => q.swapping > 0 && q.y * d.width + q.x === tile);
      const box = boxBefore(spot, spots.length, o.turned);
      this.open[box] = this.slide(-(o.id * spots.length + box + 1), inUse ? 1 : 0, dt, 2.5);
    });
    return this.open;
  }
  private readonly open: number[] = [];

  private walk: Rig | null = null;
  private walkKey = '';
  /** A firing step by itself: its back to the wall it looks over. */
  private step(board: Board, o: DeckObject, now: number): void {
    const { d, map } = board;
    const { state } = this;
    const x = o.tile % d.width;
    const y = Math.floor(o.tile / d.width);
    const back = BACKS.find(([dx, dy]) => map.base[String((y + dy) * d.width + x + dx)] !== undefined);
    rest(state);
    state.seed = o.id;
    this.stamper.put(kitOf(o.def), this.shape(1, 1, 0, 0), x + 0.5, 0, y + 0.5, back?.[2] ?? 0, state, now);
  }

  /** The firing steps are one layer along the inside of the wall; it is laid anew when one comes or goes. */
  private steps(board: Board, tiles: readonly number[]): void {
    const { d, map } = board;
    const isWall = (x: number, y: number): boolean => map.base[String(y * d.width + x)] !== undefined;
    const cells = tiles.map((t) => [t % d.width, Math.floor(t / d.width)] as const);
    const key = cells.map(([x, y]) => `${x},${y},${[isWall(x + 1, y), isWall(x, y + 1), isWall(x - 1, y), isWall(x, y - 1)].map(Number).join('')}`).join(' ');
    if (key === this.walkKey) return;
    this.walkKey = key;
    this.dropWalk();
    if (cells.length === 0) return;
    this.walk = buildModel(() => walkway.build({ cells, isWall }));
    ochre(this.walk);
    dye('walkway', this.walk.geometry);
    walkway.pose(this.walk, { x: 0, z: 0 });
    this.scene.add(this.walk);
  }
  private dropWalk(): void {
    this.walk?.removeFromParent();
    this.walk?.dispose();
    this.walk = null;
  }

  /** How high goods are stacked on the open floor, by tile: whoever comes there climbs over them. */
  private readonly stacks = new Map<number, number>();

  /** `off` = how far the ground they lie on still is from its tile. */
  private pile(board: Board, tile: number, stock: Goods | undefined, now: number, off = { x: 0, y: 0 }): void {
    if (!stock) return;
    const { b, d, cfg } = board;
    const [column, row] = [tile % d.width, Math.floor(tile / d.width)];
    const floor = this.floorAt(board, column + 0.5, row + 0.5, 0);
    const x = column + 0.5 + off.x;
    const y = row + 0.5 + off.y;
    // On the ground a heap keeps its shape while the machine comes and goes.
    const [sx, sy] = d.deck[tile] === 1 ? [column, row] : [column + b.travel.x, row + b.travel.y];
    const [only = '', other] = Object.keys(stock).filter((item) => (stock[item] ?? 0) > 0);
    const stack = other === undefined ? stackOf(only) : null;
    if (stack) {
      const s = rest(this.piece);
      s.amount = Math.min(1, ((stock[only] ?? 0) * (cfg.items[only]?.volume ?? 1)) / cfg.goods.floorVolume);
      s.seed = hash2(sx, sy, 91);
      this.stamper.put(stack, ONE, x, floor, y, 0, s, now);
      this.stacks.set(tile, floor + stacked.topOf(only, s.amount));
      return;
    }
    const bundles = Object.keys(stock).flatMap((item) => Array<string>(Math.min(stock[item] ?? 0, Math.ceil((HEAP * (stock[item] ?? 0) * (cfg.items[item]?.volume ?? 1)) / cfg.goods.floorVolume))).fill(item));
    bundles.slice(0, 8).forEach((item, i) => {
      const at = i === HEAP - 1 && bundles.length === HEAP ? TOP : goods.floorSpot(i, bundles.length === 1);
      this.bundle(item, x + at[0], floor + at[1], y + at[2], at[3], now, goodsOf(item).large && bundles.length > 1 ? IN_WELL : 1);
    });
  }

  private bundle(item: string, x: number, y: number, z: number, yaw: number, now: number, size = 1): void {
    this.stamper.put(goodsOf(item), ONE, x, y, z, -yaw, rest(this.piece), now, undefined, size);
  }
  private readonly piece = restState();
  /** How much the eyes of monsters glow in this picture. */
  private eyes = 1;

  /** What lies outside: rocks, veins and fields of shale. */
  private ground(board: Board, show: Show, view: { x0: number; x1: number; y0: number; y1: number }, sunk: number): void {
    const { d, b, cfg } = board;
    const { width } = d;
    const kinds = Object.keys(cfg.terrain);
    // It lies where whole tiles put it; between two tiles the ground is already on its way.
    const ahead = { x: b.travel.x - show.ground.x, y: b.travel.y - show.ground.y };
    const level = GROUND_Y - sunk;
    // Nothing lies on bare ground that is dug, but the sign over it.
    for (const tile of markedTiles(board)) if (tile >= 0 && d.land[tile] === 0) this.outside.mark((tile % width) + 0.5 + ahead.x, Math.floor(tile / width) + 0.5 + ahead.y, level);
    const fieldLeft = (x: number, y: number): number => fieldShare(cfg, b, x + b.travel.x, y + b.travel.y);
    for (let y = Math.max(0, Math.floor(view.y0 - 1)); y < Math.min(d.height, view.y1 + 2); y++) {
      for (let x = Math.max(0, Math.floor(view.x0 - 2)); x < Math.min(width, view.x1 + 2); x++) {
        const tile = y * width + x;
        // What lies there goes on under the machine; nobody sees it there.
        if (d.deck[tile] === 1) continue;
        const land = d.land[tile] as number;
        // Most of the ground is bare, and nothing is made for it.
        if (land <= 0 && d.field[tile] !== 1 && d.lode[tile] !== 1) continue;
        // The same piece keeps its shape while it passes.
        const at = { x, y, column: x + b.travel.x, row: y + b.travel.y };
        if (d.lode[tile] === 1) {
          // Where it is dug out a trench stays.
          const { def } = cfg.land.lodes;
          this.outside.ground({ ...at, def, left: leftIn(board, tile) / (cfg.terrain[def]?.amount || 1), joins: joinsOf((dx, dy) => d.lode[tile + dy * width + dx] === 1), marked: isMarked(board, tile) }, level, ahead);
        } else if (land > 0) {
          const def = kinds[land - 1] as string;
          const left = leftIn(board, tile) / (cfg.terrain[def]?.amount || 1);
          this.outside.ground({ ...at, def, left, joins: joinsOf((dx, dy) => d.land[tile + dy * width + dx] === land), marked: isMarked(board, tile) }, level, ahead);
        }
        if (d.field[tile] === 1) this.outside.ground({ ...at, def: 'field', left: fieldLeft(x, y), joins: joinsOf((dx, dy) => d.field[tile + dy * width + dx] === 1), marked: false }, level, ahead);
      }
    }
  }

  /** Old bunkers, and the monsters around the one that calls: those stand still until they turn to the machine. */
  private bunkers(board: Board, show: Show, view: { x0: number; x1: number; y0: number; y1: number }, sunk: number): void {
    const { b, cfg } = board;
    const { stamper, state } = this;
    const { w, h } = cfg.rescue.bunker;
    const { signal } = b.rescue;
    const level = GROUND_Y - sunk;
    const seen = (x: number, y: number, room: number): boolean => x > view.x0 - room && x < view.x1 + room && y > view.y0 - room && y < view.y1 + room + 1;
    for (const at of bunkersOf(b)) {
      const [x, y] = [at.x - show.ground.x + w / 2, at.y - show.ground.y + h / 2];
      if (!seen(x, y, w)) continue;
      rest(state);
      state.open = at === signal && signal.phase !== 'open' ? 0 : 1;
      stamper.put(BUNKER, ONE, x, level, y, 0, state, show.now);
    }
    if (signal?.phase !== 'calls') return;
    for (const [i, m] of signal.guards.entries()) {
      const [x, y] = [m.x - show.ground.x + 0.5, m.y - show.ground.y + 0.5];
      if (!seen(x, y, 1)) continue;
      rest(state);
      state.seed = i;
      state.speed = cfg.monsters[m.def]?.speed ?? 0;
      state.eyes = this.eyes;
      stamper.put(kitOf(m.def), ONE, x, level, y, hash2(m.x, m.y, 91) * TAU, state, show.now);
    }
  }

  /** Goods that lie out on the ground; while the machine drives past they go by with it. */
  private heaps(board: Board, show: Show): void {
    const { b, d } = board;
    const { width, height } = d;
    for (const key of Object.keys(b.land.heaps)) {
      const tile = tileOfGround(b, key, width, height);
      if (tile < 0 || d.deck[tile] === 1) continue;
      this.pile(board, tile, b.land.heaps[key]?.goods, show.now, { x: b.travel.x - show.ground.x, y: b.travel.y - show.ground.y });
    }
  }

  /** What hangs on the hull. */
  private rigs(board: Board, show: Show): void {
    const { width } = board.d;
    for (const { o, side: [dx, dy] } of hungOn(board)) {
      const status = deviceStatus(board, o);
      const [x, y] = [(o.tile % width) + 0.5 + dx * 0.5, Math.floor(o.tile / width) + 0.5 + dy * 0.5];
      this.outside.rig({ x, y, out: Math.atan2(dy, dx), down: anchorShare(board), strokes: show.strokes(o.id), works: show.working.has(o.id), off: status === 'off' || status === 'noPower' }, show.now);
    }
  }

  /** Everything that grows in a rack of its own; a tile that is only marked for it is a plan (groundsigns.ts). */
  private crops(board: Board, now: number): void {
    const { b, d, cfg } = board;
    const { state } = this;
    let lit: Set<number> | null = null;
    for (const key of Object.keys(b.crops)) {
      const crop = b.crops[key];
      const { hours = 0, draw = 0 } = cfg.day.crops[crop?.def ?? ''] ?? {};
      if (!crop || !hours) continue;
      const kit = kitOf(crop.def);
      if (!crop.sown && !kit.bare) continue;
      const tile = Number(key);
      rest(state);
      state.seed = tile;
      // What withers keeps the size it had come to, and dries.
      const most = Math.max(crop.peak, crop.grown);
      state.grow = crop.sown ? Math.min(1, most / hours) : -1;
      state.wither = most > 0 ? 1 - crop.grown / most : 0;
      if (draw > 0) state.off = !(lit ??= homePower(board).lit).has(tile);
      this.stamper.put(kit, ONE, (tile % d.width) + 0.5, 0, Math.floor(tile / d.width) + 0.5, 0, state, now);
    }
  }

  /** What each otter does, what it did before, and when it changed. */
  private readonly motions = new Map<number, { now: Motion; before: Motion; at: number }>();
  private readonly hold = { x: 0, y: 0, z: 0, yaw: 0 };

  private motion(board: Board, o: Otter, p: OtterPicture, struck: number, aims: boolean): Motion {
    const { b } = board;
    if (p.held) return 'carried';
    if (p.down) return 'down';
    if (p.lying) return 'sleep';
    if (struck < 0.25) return 'hit';
    if (p.digs) return 'dig';
    if (o.care?.holding) return 'haul';
    // A meal of its own, or one that it feeds to another.
    if (o.meal && o.meal.left > 0) return o.meal.eater === o.id ? 'eat' : 'reach';
    if (o.meal && o.meal.from < 0) return p.walking ? 'carry' : 'reach';
    if (p.load) return p.walking ? 'carry' : 'reach';
    if (p.walking) return seenAs(o.idle?.act ?? '').walks ?? 'walk';
    if (p.swapping) return 'gear';
    if (o.device >= 0) {
      const at = b.objects.find((q) => q.id === o.device);
      return (at && kitOf(at.def).serve) ?? 'reach';
    }
    if (o.plot >= 0) return b.crops[String(o.plot)]?.sown ? 'harvest' : 'plant';
    if (p.working) return 'build';
    if (p.gear && b.raid !== null) return aims ? 'fire' : 'ready';
    return 'idle';
  }

  /** The games under way, by the tile of their board: who throws, and how far that has got. */
  private readonly games = new Map<number, ReturnType<typeof throwAt>>();
  private play(board: Board, now: number): void {
    const { b, cfg } = board;
    this.games.clear();
    for (const o of b.otters) {
      if (!o.idle || cfg.day.idle.pastimes[o.idle.act]?.at !== 'board' || !isThere(board, o)) continue;
      // Until somebody joins it, it plays by itself.
      const { face, mate } = o.idle;
      if (mate < 0 || mate > o.id) this.games.set(face, throwAt(now, face, mate < 0 ? [o.id] : [o.id, mate]));
    }
  }

  /** What an otter does that has nothing else to do. It fills in how far that has got. */
  private pastime(o: Otter, act: string, free: boolean, now: number): Motion {
    const { state } = this;
    const seen = seenAs(act);
    if (seen.tosses) {
      state.done = throwAt(now, o.id, [o.id]).share;
      return seen.stands;
    }
    const game = this.games.get(o.idle?.face ?? -1);
    if (game) {
      state.done = game.share;
      if (game.by === o.id) return 'toss';
    } else if (o.idle && o.idle.mate >= 0) state.done = speaks(now, o.id, o.idle.mate);
    return (free ? seen.sits : undefined) ?? seen.stands;
  }

  /** The pebble of whoever throws: in its paw, or over it. From a board it takes one for each throw. */
  private toss(x: number, floor: number, y: number, angle: number, now: number): void {
    const { ahead, side, up, high, grows, out } = PEBBLES;
    const air = heightOf(this.state.done);
    const far = ahead + out * air;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    this.stamper.put(PEBBLE, ONE, x + c * far - s * side, floor + up + high * air, y + s * far + c * side, angle, rest(this.piece), now, undefined, 1 + grows * air);
  }

  private crew(session: Session, board: Board, show: Show, sunk: number): void {
    const { b, d, cfg, config } = board;
    const { stamper, state } = this;
    const { now } = show;
    const tick = calendarTick(b, session.world.clock);
    this.otters = [];
    b.otters.forEach((o, i) => {
      const p = otterPicture(session, board, show, o);
      if (!p) return;
      const v = show.otterView(o.id);
      rest(state);
      state.seed = i;
      state.geared = p.gear;
      state.bandaged = o.bleeding === 0 && o.hp < cfg.wounds.injuryOver;
      state.walked = v.walked * STRIDE;
      state.fired = v.fired;
      state.struck = v.hurt > 0 ? (1 - v.hurt) / 4 : 1000;
      state.scarf = SCARVES[i % SCARVES.length] ?? null;
      state.coat = o.coat ? { fur: FURS[o.coat.fur] ?? [1, 1, 1], patch: o.coat.patch, mark: o.coat.mark } : null;
      state.motion = this.motion(board, o, p, state.struck, v.aim !== null);
      if (state.motion === 'idle' && p.idle) state.motion = this.pastime(o, p.idle.act, b.raid === null && dutyOf(config, tick, o) === 'free', now);
      state.mood = o.hunger < cfg.day.hunger.low ? 'hungry' : p.face === 'tired' ? 'tired' : '';
      let m = this.motions.get(o.id);
      if (!m || m.at > now) this.motions.set(o.id, (m = { now: state.motion, before: state.motion, at: now - 1 }));
      if (m.now !== state.motion) {
        m.before = m.now;
        m.now = state.motion;
        m.at = now;
      }
      state.before = m.before;
      // Whoever lies down or falls does not slide there.
      state.mix = state.motion === 'sleep' || m.before === 'sleep' ? 1 : Math.min(1, (now - m.at) / CHANGE);
      if (o.swapping > 0) {
        const done = 1 - o.swapping / (cfg.otter.swapSeconds * config.tickRate);
        // Into the gear, or out of it.
        state.done = p.gear ? 1 - done : done;
      }
      let { x, y, angle } = p;
      let floor = this.softFloor(board, x, y, sunk);
      const bed = bedUnder(board, o);
      if (bed) {
        const def = objectDef(cfg, bed);
        x = (bed.tile % d.width) + (bed.turned ? def.h : def.w) / 2;
        y = Math.floor(bed.tile / d.width) + (bed.turned ? def.w : def.h) / 2;
        floor = LIE.y;
        // It faces its feet.
        angle += Math.PI;
      }
      if (p.held) {
        const at = this.shoulder(session, board, show, o, sunk);
        if (at) {
          x = at.x;
          y = at.z;
          floor = at.y;
          angle = at.face;
        }
      }
      if (p.digs && o.dig) {
        // It steps back from the rock a little, or its drill would vanish in the stone.
        const from = digsFrom({ x, y }, { x: (o.dig.tile % d.width) + 0.5, y: Math.floor(o.dig.tile / d.width) + 0.5 }, flushAt(board, o.dig.tile));
        x += (from.x - x) * state.mix;
        y += (from.y - y) * state.mix;
      }
      stamper.put(CREW, ONE, x, floor, y, angle, state, p.digs ? steady(now, i) : now);
      if (state.motion === 'toss') this.toss(x, floor, y, angle, now);
      if (isOutside(board, o) && !p.down && !p.lying) this.outside.tool(angle, p.digs, now);
      else if (!p.lying && underTheSky(board, x, y)) this.outside.lamp(x, y);
      if (o.meal && o.meal.from < 0 && o.meal.left === 0 && !p.down && !p.lying) this.load(o.meal.item, 1, x, floor, y, angle, now);
      else if (p.load && !p.down && !p.lying && !p.digs) this.load(p.load.item, Math.min(goodsOf(p.load.item).large ? 2 : Infinity, p.load.count, goods.shown(p.load.share * cfg.goods.carryVolume)), x, floor, y, angle, now);
      this.otters.push({ id: o.id, at: { x, y }, floor, lying: p.lying || p.down });
    });
  }

  /** Where a hurt otter hangs: over the shoulder of the one that carries it. */
  private shoulder(session: Session, board: Board, show: Show, o: Otter, sunk: number): ReturnType<typeof otter.burden> | null {
    const by = board.b.otters.find((q) => q.care?.holding && q.care.patient === o.id);
    const p = by && otterPicture(session, board, show, by);
    return p ? otter.burden({ x: p.x, y: this.softFloor(board, p.x, p.y, sunk), z: p.y, face: p.angle }, 0) : null;
  }

  /** `n` bundles in the paws of the otter that was drawn last. */
  private load(item: string, n: number, x: number, floor: number, y: number, angle: number, now: number): void {
    const words: Words = { x, y: floor, z: y, face: angle };
    CREW.say(this.state, words, ONE);
    const at = otter.hands(words, now, this.hold);
    for (let k = 0; k < n; k++) {
      // Two side by side, the rest on top of them.
      const side = n > 1 ? (k % 2 ? 0.13 : -0.13) : 0;
      this.bundle(item, at.x + Math.sin(-angle) * side, at.y + Math.floor(k / 2) * LOAD.high * 0.8, at.z + Math.cos(angle) * side, at.yaw + k * 0.2, now, n > 1 ? LOAD.size * 0.8 : LOAD.size);
    }
  }

  /** How high the monsters on the hull stand. */
  readonly aboard = new Map<number, number>();
  /** Where the monsters looked last: a dead one falls apart as it stood. */
  private readonly faces = new Map<number, number>();

  private monsters(board: Board, show: Show, view: { x0: number; x1: number; y0: number; y1: number }, sunk: number, light: WorldLight): void {
    const { b, cfg } = board;
    const { stamper, state } = this;
    const seen = (x: number, y: number): boolean => x > view.x0 - 1 && x < view.x1 + 1 && y > view.y0 - 1 && y < view.y1 + 1.5;
    const drives = b.travel.phase === 'moving';
    this.aboard.clear();
    for (const m of b.monsters) {
      const v = show.monsters.get(m.id);
      if (!v || !seen(v.x, v.y)) continue;
      rest(state);
      state.seed = m.id;
      state.motion = v.stun > 0 ? 'stun' : v.act === 'stand' ? 'idle' : v.act === 'push' && drives ? 'cling' : v.act;
      state.speed = cfg.monsters[m.def]?.speed ?? 0;
      state.left = v.left;
      state.every = v.every || 1;
      // Whom a shell has thrown stands in its light already: a crowd that turns pale on top of it is a second flash.
      state.struck = v.flash > 0 && v.tossed > 0.15 ? ((1 - v.flash) / 9) * (light.calm ? 2 : 1) + (light.calm ? 0.12 : 0) : 1000;
      state.eyes = v.blink < 0 ? 0 : light.eyes;
      state.heat = v.heat;
      state.worn = v.worn;
      this.faces.set(m.id, v.want);
      // The model throws itself into the strike; the show has done so for the plain picture.
      const x = v.x - v.thrown[0];
      const y = v.y - v.thrown[1];
      const floor = this.softFloor(board, x, y, sunk, true);
      if (board.d.deck[Math.floor(y) * board.d.width + Math.floor(x)] === 1) this.aboard.set(m.id, floor);
      stamper.put(kitOf(m.def), ONE, x, floor + v.up * (kitOf(m.def).light?.(m.id) ?? 1), y, v.want, state, show.now);
    }
    for (const g of light.dying) {
      if (!seen(g.x, g.y)) continue;
      rest(state);
      state.seed = g.id;
      state.motion = 'die';
      if (g.age < 0) {
        state.motion = 'idle';
        state.worn = g.worn;
      }
      state.since = Math.max(0, g.age);
      state.eyes = light.eyes;
      // Its pieces cool as they lie there.
      state.heat = g.heat * Math.exp(-Math.max(0, g.age) / COOLS);
      const [x, y, up] = flung(g);
      stamper.put(kitOf(g.def), ONE, x, this.softFloor(board, g.x, g.y, sunk, true) + up, y, this.faces.get(g.id) ?? 0, state, show.now);
    }
    if (this.faces.size > 600) for (const id of this.faces.keys()) if (!show.monsters.has(id) && !light.dying.some((g) => g.id === id)) this.faces.delete(id);
    for (const g of show.ghosts) {
      const left = 1 - g.age / GHOST_SECONDS;
      rest(state);
      state.seed = g.id;
      state.eyes = light.eyes * left * left;
      // The dark takes them: they sink and go out.
      stamper.put(kitOf(cfg.raids.monster), ONE, g.x, GROUND_Y - sunk - 0.6 * (1 - left), g.y, g.angle, state, 0, undefined, 0.6 + 0.4 * left);
    }
  }

  settle(): void {
    this.slides.clear();
    this.motions.clear();
    this.faces.clear();
  }

  dispose(): void {
    this.dropWalk();
    this.walls.dispose();
    this.outside.dispose();
    this.stamper.dispose();
  }
}
