/** Puts everything that stands on the map into the picture: which shape, where, and in what pose. */
import * as THREE from 'three';
import type { Goods } from '../../config';
import type { Board } from '../../sim/battle/battle';
import { objectDef } from '../../sim/battle/derive';
import { readFuel, trayVolume } from '../../sim/battle/devices';
import { rackAt } from '../../sim/battle/goods';
import { crackStage } from '../art';
import { OTTER_SCARVES } from '../looks';
import type { Session } from '../session';
import { GHOST_SECONDS, otterPicture, shelfPlaces, type Show } from '../show';
import { GROUND_Y, RUBBLE_H, STEP_H, WALL_H } from './dims';
import { CREW, goodsOf, kitOf } from './kit';
import { BED_TOP } from './kit/furniture';
import { HEAP } from './kit/goods';
import { part } from './kit/parts';
import { rest, restState, type KitOptions } from './kit/types';
import { hash2 } from './noise';
import type { OtterBox } from './pick';
import { Stamper } from './stamp';

const TAU = 2 * Math.PI;
const SCARVES = OTTER_SCARVES.map((c) => new THREE.Color(c));
const ONE: KitOptions = { w: 1, h: 1, stage: 0, variant: 0 };
const _c = new THREE.Color();
const _m = new THREE.Matrix4();

export interface WorldLight {
  /** How much the eyes of monsters glow. */
  eyes: number;
  /** 0-1: how hard the heart burns for the turrets. */
  combat: number;
  /** Share of the power the home gets. */
  home: number;
  calm: boolean;
}

export class World {
  readonly stamper: Stamper;
  /** Where the otters were drawn: the mouse asks. */
  otters: OtterBox[] = [];
  private readonly state = restState();
  private readonly option: KitOptions = { ...ONE };

  constructor(scene: THREE.Scene) {
    this.stamper = new Stamper(scene);
  }

  private shape(w: number, h: number, stage: number, variant: number): KitOptions {
    const o = this.option;
    o.w = w;
    o.h = h;
    o.stage = stage;
    o.variant = variant;
    return o;
  }

  /** Height of what something stands on at a place. `sunk` = how far the ground lies below its usual level. */
  floorAt(board: Board, x: number, y: number, sunk: number): number {
    const { d, map, b } = board;
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    if (tx < 0 || ty < 0 || tx >= d.width || ty >= d.height) return GROUND_Y - sunk;
    const tile = ty * d.width + tx;
    if (d.deck[tile] !== 1) return GROUND_Y - sunk;
    if (map.base[String(tile)]?.wrecked) return RUBBLE_H;
    const id = d.objectOn[tile] ?? -1;
    const o = id >= 0 ? b.objects.find((q) => q.id === id) : undefined;
    return o && objectDef(board.cfg, o).firingStep ? STEP_H : 0;
  }

  /** The same, without a jump at the edges. */
  private softFloor(board: Board, x: number, y: number, sunk: number): number {
    const r = 0.24;
    return (this.floorAt(board, x - r, y - r, sunk) + this.floorAt(board, x + r, y - r, sunk) + this.floorAt(board, x - r, y + r, sunk) + this.floorAt(board, x + r, y + r, sunk)) / 4;
  }

  draw(session: Session, board: Board, show: Show, view: { x0: number; x1: number; y0: number; y1: number }, sunk: number, light: WorldLight): void {
    const { stamper } = this;
    stamper.begin();
    this.structures(board, show, light);
    this.furniture(board, show, light);
    this.rocks(board, show, view, sunk);
    this.crew(session, board, show, sunk);
    this.monsters(board, show, view, sunk, light);
    stamper.end();
  }

  private structures(board: Board, show: Show, light: WorldLight): void {
    const { b, d, map, cfg, config } = board;
    const { stamper, state } = this;
    const { now, scene, wallHits } = show;
    for (const key of Object.keys(map.base)) {
      const base = map.base[key];
      if (!base) continue;
      const tile = Number(key);
      const x = (tile % d.width) + 0.5;
      const y = Math.floor(tile / d.width) + 0.5;
      const stage = base.wrecked ? 5 : crackStage(b.damage[key] ?? 0, cfg.structures[base.def]?.hp ?? 0);
      rest(state);
      let jx = 0;
      let jy = 0;
      const hit = base.wrecked ? undefined : wallHits.get(tile);
      if (hit) {
        // Just struck, it shakes.
        const jolt = 0.045 * hit.power * Math.exp(-hit.age * 16) * Math.cos(hit.age * 60);
        jx = hit.dx * jolt;
        jy = hit.dy * jolt;
      }
      const door = config.buildings[base.def]?.door === true;
      let yaw = 0;
      if (door) {
        // Its leaves slide along the wall it stands in.
        const upright = map.base[String(tile - d.width)] !== undefined || map.base[String(tile + d.width)] !== undefined;
        yaw = upright ? Math.PI / 2 : 0;
        state.open = this.swing(tile, base.door?.open === true ? 1 : 0, show.dt);
        state.locked = base.door?.locked === true;
      } else yaw = Math.floor(hash2(tile, 3, 5) * 4) * (Math.PI / 2);
      const k = 0.94 + hash2(tile, 1, 9) * 0.12;
      stamper.put(kitOf(base.def), this.shape(1, 1, stage, Math.floor(hash2(tile, 2, 7) * 3)), x + jx, 0, y + jy, yaw, state, now, _c.setRGB(k, k, k));
    }
    for (const key of Object.keys(map.mount)) {
      const mount = map.mount[key];
      if (!mount) continue;
      const tile = Number(key);
      const x = (tile % d.width) + 0.5;
      const y = Math.floor(tile / d.width) + 0.5;
      const high = map.base[key]?.wrecked ? RUBBLE_H : WALL_H + 0.01;
      const v = show.mountView(tile);
      rest(state);
      state.awake = scene.awake(tile);
      state.kick = v.kick;
      state.fired = v.fired;
      state.off = show.off.has(tile);
      state.lamp = state.off ? 0 : scene.beam(tile, light.calm);
      stamper.put(kitOf(mount.def), this.shape(1, 1, mount.wrecked ? 5 : 0, 0), x, high, y, Number.isNaN(v.angle) ? 0 : v.angle, state, now);
    }
  }

  private readonly doors = new Map<number, number>();
  /** A door slides; it does not jump. */
  private swing(tile: number, to: number, dt: number): number {
    const from = this.doors.get(tile) ?? to;
    const at = to > from ? Math.min(to, from + dt * 5) : Math.max(to, from - dt * 5);
    this.doors.set(tile, at);
    return at;
  }

  private furniture(board: Board, show: Show, light: WorldLight): void {
    const { b, d, cfg } = board;
    const { stamper, state } = this;
    const { now } = show;
    const bare = b.otters.filter((o) => o.outfit !== 'gear').length;
    for (const o of b.objects) {
      const def = objectDef(cfg, o);
      const w = o.turned ? def.h : def.w;
      const h = o.turned ? def.w : def.h;
      const x = (o.tile % d.width) + w / 2;
      const y = Math.floor(o.tile / d.width) + h / 2;
      const kit = kitOf(o.def);
      rest(state);
      state.seed = o.id;
      state.works = show.working.has(o.id) ? (def.device && def.device.draw > 0 ? 0.3 + 0.7 * light.home : 1) : 0;
      if (def.fuelStore) {
        state.fuel = Math.min(1, (readFuel(board).store * cfg.fuel.perHour) / cfg.fuel.capacity);
        state.drive = light.combat;
      }
      state.gear = bare;
      const yaw = o.turned ? -Math.PI / 2 : 0;
      stamper.put(kit, this.shape(def.w, def.h, 0, o.id % 4), x, 0, y, yaw, state, now);
      if (kit.shelves && def.rackVolume > 0) {
        shelfPlaces(board, b.stock[String(o.tile)], def.rackVolume, kit.shelves.length).forEach((item, i) => {
          const at = kit.shelves?.[i];
          if (at) this.piece(item, x + at[0], at[1], y + at[2], o.tile + i, 1.02, now);
        });
      }
      if (kit.tray && def.device) {
        const share = trayVolume(cfg, def.device, o) / def.device.outVolume;
        const [tx, ty, tz] = kit.tray;
        // A turned thing has its front to the left.
        const [ax, az] = o.turned ? [-tz, tx] : [tx, tz];
        if (share > 0) this.heap(o.makes, share, x + ax, ty, y + az, o.id, 0.72, now);
      }
    }
    // Goods that lie on the bare floor, and those brought to a site.
    for (const key of Object.keys(b.stock)) if (!rackAt(board, Number(key))) this.pile(board, Number(key), b.stock[key], now);
    for (const j of b.jobs) this.pile(board, j.tile, j.got, now);
  }

  private pile(board: Board, tile: number, goods: Goods | undefined, now: number): void {
    if (!goods) return;
    const { d, cfg } = board;
    const items = Object.keys(goods).filter((item) => (goods[item] ?? 0) > 0);
    const x = (tile % d.width) + 0.5;
    const y = Math.floor(tile / d.width) + 0.5;
    items.forEach((item, i) => {
      const share = Math.min(1, ((goods[item] ?? 0) * (cfg.items[item]?.volume ?? 1)) / cfg.goods.floorVolume);
      const off = items.length > 1 ? 0.22 : 0;
      this.heap(item, share, x + off * Math.cos((i / items.length) * TAU), this.floorAt(board, x, y, 0), y + off * Math.sin((i / items.length) * TAU), tile + i, items.length > 1 ? 0.8 : 1.15, now);
    });
  }

  private heap(item: string, share: number, x: number, y: number, z: number, seed: number, size: number, now: number): void {
    const n = Math.max(1, Math.round(share * HEAP.length));
    for (let i = 0; i < n; i++) {
      const at = HEAP[i] as (typeof HEAP)[number];
      this.piece(item, x + at[0] * size, y + at[1] * size, z + at[2] * size, seed * 7 + i, size, now);
    }
  }

  private piece(item: string, x: number, y: number, z: number, seed: number, size: number, now: number): void {
    const a = hash2(seed, 5, 21) * TAU;
    _m.makeRotationY(a).scale(_v.setScalar(size)).setPosition(x, y, z);
    this.stamper.putAt(goodsOf(item), this.shape(1, 1, 0, Math.floor(hash2(seed, 6, 21) * 3)), _m, rest(this.state), now);
  }

  private rocks(board: Board, show: Show, view: { x0: number; x1: number; y0: number; y1: number }, sunk: number): void {
    const { d, b, cfg } = board;
    const kit = kitOf(cfg.rocks.def);
    // The rocks lie where whole tiles put them; between two tiles the ground is already on its way.
    const driven = Math.floor(b.travel.gone / 1000);
    const ahead = driven - show.ground;
    rest(this.state);
    for (let y = Math.max(0, Math.floor(view.y0 - 1)); y < Math.min(d.height, view.y1 + 2); y++) {
      for (let x = Math.max(0, Math.floor(view.x0 - 2)); x < Math.min(d.width, view.x1 + 2); x++) {
        if (d.rock[y * d.width + x] !== 1) continue;
        // The same rock keeps its shape while it passes.
        const id = x + driven;
        const k = 0.88 + hash2(id, y, 75) * 0.24;
        const warm = (hash2(id, y, 76) - 0.5) * 0.08;
        this.stamper.put(kit, this.shape(1, 1, 0, Math.floor(hash2(id, y, 79) * 5)), x + ahead + 0.5, GROUND_Y - sunk - 0.03, y + 0.5, hash2(id, y, 77) * TAU, this.state, 0, _c.setRGB(k * (1 + warm), k, k * (1 - warm)));
      }
    }
  }

  private crew(session: Session, board: Board, show: Show, sunk: number): void {
    const { b, d, cfg } = board;
    const { stamper, state } = this;
    this.otters = [];
    b.otters.forEach((o, i) => {
      const p = otterPicture(session, board, show, o);
      if (!p) return;
      const v = show.otterView(o.id);
      rest(state);
      state.seed = i;
      state.geared = p.gear;
      state.walked = v.walked;
      state.kick = v.kick;
      state.fired = v.fired;
      state.asleep = p.asleep;
      state.loaded = p.load !== null && !p.down;
      state.aiming = p.gear && b.raid !== null && !p.walking && !p.working;
      state.scarf = SCARVES[i % SCARVES.length] as THREE.Color;
      state.act = p.down ? 'down' : p.lying ? 'lie' : p.walking ? 'walk' : p.swapping ? 'swap' : p.working ? 'work' : 'stand';
      let { x, y } = p;
      let floor = this.softFloor(board, x, y, sunk);
      if (p.lying) {
        const bed = b.objects.find((q) => objectDef(cfg, q).bed && d.objectOn[o.y * d.width + o.x] === q.id);
        if (bed) {
          const def = objectDef(cfg, bed);
          x = (bed.tile % d.width) + (bed.turned ? def.h : def.w) / 2;
          y = Math.floor(bed.tile / d.width) + (bed.turned ? def.w : def.h) / 2;
          floor = BED_TOP;
        }
      }
      // Struck, it goes pale for a moment.
      const pale = 1 + 1.1 * v.hurt;
      const object = stamper.put(CREW, this.shape(1, 1, 0, 0), x, floor, y, p.angle, state, show.now, _c.setRGB(pale, pale * (1 - 0.25 * v.hurt), pale * (1 - 0.3 * v.hurt)));
      if (state.loaded && p.load) {
        const n = Math.max(1, Math.round(p.load.share * 4));
        const hold = part(object, 'load').matrixWorld;
        for (let k = 0; k < n; k++) {
          _m.makeTranslation(k % 2 ? 0.05 : -0.03, k * 0.075, k % 2 ? 0.06 : -0.05).premultiply(hold);
          stamper.putAt(goodsOf(p.load.item), this.shape(1, 1, 0, k % 3), _m, state, show.now);
        }
      }
      this.otters.push({ id: o.id, at: { x, y }, floor, lying: p.lying || p.down });
    });
  }

  private monsters(board: Board, show: Show, view: { x0: number; x1: number; y0: number; y1: number }, sunk: number, light: WorldLight): void {
    const { b, cfg } = board;
    const { stamper, state } = this;
    const seen = (x: number, y: number): boolean => x > view.x0 - 1 && x < view.x1 + 1 && y > view.y0 - 1 && y < view.y1 + 1.5;
    for (const m of b.monsters) {
      const v = show.monsters.get(m.id);
      if (!v || !seen(v.x, v.y)) continue;
      rest(state);
      state.seed = m.id;
      state.act = v.act;
      state.walked = v.walked;
      state.beat = v.beat;
      state.eyes = v.blink < 0 ? 0 : light.eyes;
      // A hit shows as a paler body, never as a glow; some are greyer, some browner.
      const k = (0.84 + hash2(m.id, 7, 3) * 0.4) * (1 + v.flash * (light.calm ? 0.5 : 1.5));
      const warm = (hash2(m.id, 9, 3) - 0.4) * 0.22;
      stamper.put(kitOf(m.def), this.shape(1, 1, 0, m.id % 4), v.x, this.softFloor(board, v.x, v.y, sunk), v.y, v.angle, state, show.now, _c.setRGB(k * (1 + warm), k, k * (1 - warm)));
    }
    for (const g of show.ghosts) {
      const left = 1 - g.age / GHOST_SECONDS;
      rest(state);
      state.seed = g.id;
      state.eyes = light.eyes * left * left;
      // The dark takes them: they sink and go out.
      stamper.put(kitOf(cfg.raids.monster), this.shape(1, 1, 0, g.id % 4), g.x, GROUND_Y - sunk - 0.45 * (1 - left), g.y, g.angle, state, 0, _c.setRGB(left, left, left));
    }
  }

  settle(): void {
    this.doors.clear();
  }

  dispose(): void {
    this.stamper.dispose();
  }
}
const _v = new THREE.Vector3();
