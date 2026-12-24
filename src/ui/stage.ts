/**
 * Draws the battle: the lit world first, then the light map multiplied over it, then what shines by itself.
 * It reads the world and never changes it. Light changes no rule: what turrets see is decided in src/sim.
 */
import type { Board } from '../sim/battle/battle';
import type { Goods } from '../config';
import { eachDeckTile, modulesOf, objectDef } from '../sim/battle/derive';
import { deviceStatus, homeLine, paceHere, tankLevel, trayVolume } from '../sim/battle/devices';
import { rackAt } from '../sim/battle/goods';
import { tileOfGround } from '../sim/battle/terrain';
import { leftIn, markedTiles } from '../sim/battle/outside';
import { isThere } from '../sim/battle/pastime';
import { hangsAt, outward } from '../sim/battle/rig';
import type { Otter } from '../sim/battle/types';
import { fuelPlan } from '../sim/battle/era';
import { isBound } from '../sim/battle/travel';
import type { StrikePlace } from '../sim/battle/types';
import type { GameEvent } from '../sim/types';
import { Baked, crackStage, disc, drawCrop, drawDerrick, drawDoor, drawField, drawFloor, drawGear, drawGoods, drawMonster, drawMount, drawObject, drawOtter, drawPick, drawRock, drawRockShadow, drawRubble, drawVein, drawWall, eyesOf, Ground, polygon, SHELF_PLACES, sidesIn, type Ctx } from './art';
import { Camera } from './camera';
import { Effects, lampPoint } from './fx';
import { COLD_REACH, DIMMEST, LeverScene, WARM_REACH } from './lamps';
import { bedUnder, faceOf } from './panels';
import { gestureOf, itemLook, lookOf, OTTER_SCARVES } from './looks';
import { drawFlame, drawHeat, drawShell, glowColor, glowOf } from './heat';
import { lightFan, lightRound, type Grid } from './rays';
import type { Session, Spot } from './session';
import type { SoundName } from './sound';

const TAU = 2 * Math.PI;
/** Widest light map in pixels: light is soft, so it needs no more. */
const LIGHT_WIDTH = 480;
const BEAM_REACH = 14;
const FLAME_SECONDS = 0.4;
/** A beam is drawn as fans of these widths on top of each other, so that its edge is soft. */
const BEAM_LAYERS = [1, 0.92, 0.84, 0.76, 0.68, 0.6, 0.52, 0.44, 0.36, 0.28].map((share) => [share, 0.115] as const);

interface MonsterView {
  def: string;
  x: number;
  y: number;
  angle: number;
  /** Seconds until it snaps to a new angle. */
  snap: number;
  flash: number;
  /** Knock from the last hit, in tiles. */
  kx: number;
  ky: number;
  blink: number;
}

interface MountView {
  angle: number;
  kick: number;
  /** Monster it fired at last. */
  target: number;
  /** Where the target was last seen. */
  aim: Spot | null;
  held: number;
  /** Seconds its flame still burns: a little longer than from one burst to the next. */
  burns: number;
}

interface OtterView {
  angle: number;
  kick: number;
  hurt: number;
  aim: number | null;
  aimed: number;
  walked: number;
}

interface FlyingShell {
  x0: number;
  y0: number;
  x: number;
  y: number;
  start: number;
  land: number;
}

/** A monster the dark has taken: it fades within three seconds. */
interface Ghost {
  x: number;
  y: number;
  id: number;
  angle: number;
  age: number;
}
const GHOST_SECONDS = 3;
/** How far light reaches from the machine in the dark era, in tiles. */
const DARK_REACH = 4;

export type Say = (key: string, values?: Record<string, string | number>, urgent?: boolean) => void;
export type Play = (sound: SoundName, at?: Spot, power?: number) => void;

/** Pixels that the panels take at the left and, with one open, at the right. */
const LEFT_PANELS = 220;
const RIGHT_PANELS = 328;

export class Stage {
  readonly camera = new Camera();
  readonly fx = new Effects();
  readonly scene = new LeverScene();
  /** Seconds of the picture's own time. */
  now = 0;

  private readonly ctx: Ctx;
  private readonly light: HTMLCanvasElement;
  private readonly lit: Ctx;
  private readonly soil = new Ground();
  /** Floor, lines and walls: they rarely change. */
  private readonly baked = new Baked();
  private monsters = new Map<number, MonsterView>();
  private mounts = new Map<number, MountView>();
  private otters = new Map<number, OtterView>();
  private wallHits = new Map<number, { age: number; dx: number; dy: number; power: number }>();
  private shells: FlyingShell[] = [];
  private grid: Grid = { width: 0, height: 0, blocks: new Uint8Array() };
  private wokenBefore = new Set<number>();
  private lampsChanged = 0;
  /** Tiles of the turrets that have a target but no power. */
  private off = new Set<number>();
  /** 0-1: how far the dark era has closed in. */
  private gloom = 0;
  /** 0-1: daylight. */
  private daylight = 0;
  private ghosts: Ghost[] = [];
  /** Where the machine had driven to, at the last frame. */
  private ground = { x: 0, y: 0, gone: 0 };
  /** Do the tracks run up and down? They keep to the longer side of the way. */
  private upright = false;
  /** Ids of the devices that work right now. */
  private working = new Set<number>();
  /** The share of their power the machines get, for the room lights; it follows slowly. */
  private homeShare = 1;
  /** Seconds this frame lasts in the picture, and how far the beam of the rig has gone, in strokes. */
  private passing = 0;
  private strokes = 0;
  private readonly fog: HTMLCanvasElement;
  private readonly foggy: Ctx;

  constructor(
    readonly canvas: HTMLCanvasElement,
    private readonly play: Play,
    private readonly say: Say,
  ) {
    const ctx = canvas.getContext('2d', { alpha: false });
    this.light = document.createElement('canvas');
    const lit = this.light.getContext('2d', { alpha: false });
    this.fog = document.createElement('canvas');
    const foggy = this.fog.getContext('2d');
    if (!ctx || !lit || !foggy) throw new Error('This browser cannot draw a 2D canvas');
    this.ctx = ctx;
    this.lit = lit;
    this.foggy = foggy;
  }

  /** Starts showing another battle, or another moment of it. */
  settle(session: Session): void {
    const board = session.board();
    const { b } = board;
    this.fx.clear();
    this.monsters.clear();
    this.mounts.clear();
    this.otters.clear();
    this.wallHits.clear();
    this.shells = [];
    this.ghosts = [];
    this.ground = session.ground;
    this.gloom = b.era.dark ? 1 : 0;
    this.scene.settle(b.leverDown);
    this.wokenBefore = new Set(b.leverDown ? Object.keys(board.map.mount).map(Number) : []);
    this.lampsChanged = b.leverDown ? 1000 : 0;
  }

  /** Shows the whole machine between the panels: a tall or a long one from further away. */
  centre(session: Session): void {
    const { b, d } = session.board();
    const { camera, canvas } = this;
    camera.width = canvas.width;
    camera.height = canvas.height;
    // The picture may have more or fewer pixels than the page.
    const k = canvas.width / (canvas.clientWidth || canvas.width);
    const free = Math.max(d.box.w, canvas.width - (LEFT_PANELS + RIGHT_PANELS) * k);
    camera.view = Math.max(camera.view, 20 + d.box.h - b.deck.size, (camera.height * d.box.w) / free);
    camera.x = d.box.x + d.box.w / 2 + ((RIGHT_PANELS - LEFT_PANELS) * k) / 2 / camera.scale;
    // A little above the middle, clear of the panel below.
    camera.y = d.box.y + d.box.h / 2 + 0.25;
  }

  // ---- what happened

  handle(events: readonly GameEvent[], session: Session): void {
    if (events.length === 0) return;
    if (events.some((e) => e.type === 'module.joined')) this.centre(session);
    const board = session.board();
    const { b, cfg, d } = board;
    const middle = (tile: number): Spot => ({ x: (tile % d.width) + 0.5, y: Math.floor(tile / d.width) + 0.5 });
    for (const e of events) {
      switch (e.type) {
        case 'raid.alarm':
          this.play('alarm');
          this.say('say.alarm', { n: e.raid + 1 }, true);
          break;
        case 'lever.changed':
          this.scene.pull(e.down);
          this.lampsChanged = 0;
          this.wokenBefore.clear();
          this.play(e.down ? 'leverDown' : 'leverUp');
          if (e.down) {
            this.fx.shake(0.42);
            this.fx.bigFlash(this.scene.heart.x, this.scene.heart.y, 6, 0.9, 0.7, [255, 140, 50]);
            this.say('say.lever');
          }
          break;
        case 'shot': {
          const from = { x: e.fromX + 0.5, y: e.fromY + 0.5 };
          const seen = this.monsters.get(e.target);
          const to = seen ? { x: seen.x, y: seen.y } : { x: e.x + 0.5, y: e.y + 0.5 };
          const byHand = e.weapon === cfg.otter.weapon;
          const angle = Math.atan2(to.y - from.y, to.x - from.x);
          if (byHand) {
            const o = this.otterView(e.shooter);
            o.kick = 1;
            o.aim = angle;
            o.aimed = 1.4;
          } else {
            const m = this.mountView(e.shooter);
            m.angle = angle;
            m.kick = 1;
            m.target = e.target;
            m.aim = to;
            m.held = 0.8;
          }
          this.fx.gunfire(from.x, from.y, to.x, to.y, byHand ? 0.55 : 0.68, !byHand, e.hit);
          this.play(byHand ? 'otterGun' : 'turret', from);
          if (e.hit && seen) {
            seen.flash = 1;
            seen.kx += Math.cos(angle) * (byHand ? 0.13 : 0.2);
            seen.ky += Math.sin(angle) * (byHand ? 0.13 : 0.2);
            this.play('hit', to);
          }
          break;
        }
        case 'shell.fired': {
          const from = middle(e.tile);
          const to = { x: e.x + 0.5, y: e.y + 0.5 };
          const m = this.mountView(e.tile);
          m.angle = Math.atan2(to.y - from.y, to.x - from.x);
          m.kick = 1;
          this.shells.push({ x0: from.x, y0: from.y, x: to.x, y: to.y, start: e.tick, land: e.land });
          this.fx.bigFlash(from.x, from.y, 3, 0.7, 0.16);
          this.fx.dust(from.x, from.y, 7, 0.4, 1.8, 0.5, '#a9a49b');
          this.fx.shake(0.12);
          this.play('mortar', from);
          break;
        }
        case 'flame': {
          const from = middle(e.shooter);
          const m = this.mountView(e.shooter);
          if (m.burns <= 0) m.angle = Math.atan2(e.y - e.fromY, e.x - e.fromX);
          m.aim = { x: e.x + 0.5, y: e.y + 0.5 };
          m.target = b.monsters.find((x) => x.x === e.x && x.y === e.y)?.id ?? -1;
          m.held = 0.8;
          m.burns = FLAME_SECONDS;
          this.play('flame', from);
          break;
        }
        case 'shell.landed': {
          const at = { x: e.x + 0.5, y: e.y + 0.5 };
          this.shells = this.shells.filter((s) => s.land > e.tick);
          this.fx.explosion(at.x, at.y, 1.5);
          this.play('blast', at);
          for (const m of this.monsters.values()) {
            const dx = m.x - at.x;
            const dy = m.y - at.y;
            const far = Math.hypot(dx, dy);
            if (far > 2.4) continue;
            const push = (0.5 * (2.4 - far)) / 2.4 / (far + 0.2);
            m.kx += dx * push;
            m.ky += dy * push;
            m.flash = 1;
          }
          break;
        }
        case 'monster.died': {
          const m = this.monsters.get(e.id);
          const at = m ? { x: m.x, y: m.y } : { x: e.x + 0.5, y: e.y + 0.5 };
          const look = lookOf(m?.def ?? cfg.raids.monster);
          this.fx.death(at.x, at.y, m ? Math.atan2(m.ky, m.kx) : 0, [look.face, look.dark, '#5f564e', look.light]);
          this.monsters.delete(e.id);
          this.play('death', at);
          break;
        }
        case 'wall.struck': {
          const wall = middle(e.tile);
          const from = middle(e.from);
          const dx = wall.x - from.x;
          const dy = wall.y - from.y;
          const at = { x: wall.x - dx * 0.5, y: wall.y - dy * 0.5 };
          this.wallHits.set(e.tile, { age: 0, dx, dy, power: e.crowd });
          this.fx.spray(at.x, at.y, Math.atan2(-dy, -dx), 2.4, Math.round(2 + e.crowd * 2), 4 + e.crowd);
          this.fx.dust(at.x, at.y, Math.round(e.crowd), 0.2 + e.crowd * 0.06, 0.8, 0.35);
          if (Math.random() < 0.5) this.fx.break(at.x, at.y, Math.round(e.crowd), 0.05, 2, ['#aeb9c1', '#59646d'], 0, Math.atan2(-dy, -dx), 2);
          this.play('wallHit', wall, e.crowd / cfg.push.cap);
          break;
        }
        case 'structure.wrecked': {
          const at = middle(e.tile);
          this.wallHits.delete(e.tile);
          this.mounts.delete(e.tile);
          this.fx.collapse(at.x, at.y);
          this.play('collapse', at);
          break;
        }
        case 'breach':
          this.say('say.breach', {}, true);
          break;
        case 'otter.struck': {
          this.otterView(e.otter).hurt = 1;
          const o = session.spot('otter', e.otter);
          if (o) this.play('otterHit', { x: o.x + 0.5, y: o.y + 0.5 });
          break;
        }
        case 'otter.down': {
          const o = b.otters.find((x) => x.id === e.otter);
          if (o) {
            this.fx.dust(o.x + 0.5, o.y + 0.5, 5, 0.4, 1, 0.5);
            this.play('otterDown', { x: o.x + 0.5, y: o.y + 0.5 });
            this.say(`say.down.${e.cause}`, { name: o.name }, true);
          }
          break;
        }
        case 'otter.geared':
          this.play('gear');
          break;
        case 'land.dug': {
          const at = middle(e.tile);
          this.fx.dust(at.x, at.y, 8, 0.5, 1.1, 0.5, '#8c8272');
          this.fx.break(at.x, at.y, 6, 0.1, 2.2, ['#7f786d', itemLook(e.item).face]);
          this.play('collapse', at);
          break;
        }
        case 'land.crushed': {
          const at = middle(e.tile);
          this.fx.dust(at.x, at.y, 10, 0.6, 1.4, 0.6, '#8c8272');
          this.fx.break(at.x, at.y, 8, 0.12, 2.6, ['#7f786d', '#5f594f']);
          this.play('collapse', at);
          break;
        }
        case 'job.done':
          this.fx.dust((e.tile % d.width) + 0.5, Math.floor(e.tile / d.width) + 0.5, 4, 0.35, 0.9, 0.4);
          this.play('built', middle(e.tile));
          break;
        case 'raid.cleared':
          // The dark takes the monsters of a raid that is still on; its own message says so.
          if (b.era.dark) break;
          this.play('cleared');
          this.say('say.cleared', { n: e.raid + 1 });
          break;
        case 'device.made': {
          const o = b.objects.find((x) => x.id === e.object);
          if (!o || !objectDef(cfg, o).device?.crewed || session.speed > 3) break;
          const at = middle(o.tile);
          this.fx.dust(at.x, at.y, 3, 0.3, 0.9, 0.4, '#8b8398');
          this.fx.break(at.x, at.y, 2, 0.06, 1.6, ['#4a4f6b', '#8c8272']);
          this.play('work', at);
          break;
        }
        case 'travel.changed':
          this.say(`say.${e.phase}`);
          if (e.phase === 'moving') this.fx.shake(0.35);
          if (e.phase === 'moving' || e.phase === 'folding') this.play(e.phase === 'moving' ? 'power' : 'leverUp');
          else this.play(e.phase === 'anchored' ? 'leverDown' : 'leverUp');
          if (e.phase === 'anchored') {
            this.fx.shake(0.4);
            for (const x of [d.box.x - 0.8, d.box.x + d.box.w + 0.8]) for (const y of [d.box.y - 0.8, d.box.y + d.box.h + 0.8]) this.fx.dust(x, y, 9, 0.6, 1.6, 0.6);
          }
          break;
        case 'fuel.empty':
          this.play('refuse');
          this.say('say.fuelEmpty', {}, true);
          break;
        case 'era.notice':
          this.play('gear');
          this.say('say.notice');
          break;
        case 'era.warning':
          this.play('alarm');
          // A standing machine has the banner, which is more urgent and says what to do.
          if (isBound(b.travel, true) && fuelPlan(session.board(), session.sky).advice === null) this.say('say.warning', { hours: cfg.era.warningHours }, true);
          break;
        case 'era.dark':
          this.ghosts = e.swallowed.map((at, i) => ({ x: at.x + 0.5, y: at.y + 0.5, id: i, angle: i * 2.4, age: 0 }));
          this.say(e.swallowed.length > 0 ? 'say.darkTakes' : 'say.dark', {}, true);
          this.play('collapse');
          break;
        case 'food.short':
          // Quiet the day before, when only the chip comes up; in the dark the game slows down for it.
          if (e.dark) this.say('say.foodShort', {}, true);
          break;
        case 'era.short':
          this.play('refuse');
          this.say('say.short', {}, true);
          break;
        case 'era.lightSoon':
          this.play('gear');
          this.say('say.lightSoon', { hours: cfg.era.warningHours });
          break;
        case 'era.light':
          this.play('win');
          this.say('say.light');
          break;
        case 'run.over':
          this.play(e.result);
          break;
        default:
          break;
      }
    }
  }

  private monsterView(id: number, def: string, at: Spot): MonsterView {
    let v = this.monsters.get(id);
    if (!v) {
      v = { def, x: at.x, y: at.y, angle: Math.random() * TAU, snap: 0, flash: 0, kx: 0, ky: 0, blink: Math.random() * 6 };
      this.monsters.set(id, v);
    }
    return v;
  }

  private mountView(tile: number): MountView {
    let v = this.mounts.get(tile);
    if (!v) {
      v = { angle: NaN, kick: 0, target: -1, aim: null, held: 0, burns: 0 };
      this.mounts.set(tile, v);
    }
    return v;
  }

  private otterView(id: number): OtterView {
    let v = this.otters.get(id);
    if (!v) {
      v = { angle: Math.PI / 2, kick: 0, hurt: 0, aim: null, aimed: 0, walked: 0 };
      this.otters.set(id, v);
    }
    return v;
  }

  // ---- time

  /** `real` = seconds since the last frame; the picture stands still while the battle is paused. */
  update(session: Session, real: number): void {
    const board = session.board();
    const { b, d, cfg, config } = board;
    const still = session.paused;
    const dt = still ? 0 : real * session.speed;
    this.passing = still ? 0 : real;
    this.now += this.passing;
    this.grid = { width: d.width, height: d.height, blocks: d.sight };
    this.fx.update(dt, still ? 0 : real);
    const { deck } = b;
    const before = this.ground;
    this.ground = session.ground;
    const passed = this.ground.gone - before.gone;
    const { way, step } = b.travel;
    if (way) this.upright = Math.abs(way.dy) > Math.abs(way.dx);
    if (passed !== 0) this.fx.drift(this.ground.x - before.x, this.ground.y - before.y, (x, y) => modulesOf(b).some((m) => x > m.x && x < m.x + deck.size && y > m.y && y < m.y + deck.size));
    if (passed > 0) {
      // Dust along the sides, where the tracks end behind.
      for (const m of modulesOf(b)) {
        for (const side of [-0.1, deck.size + 0.1]) {
          if (Math.random() >= passed * 2.2) continue;
          const back = Math.random() * 1.2;
          const along = (this.upright ? step.dy : step.dx) >= 0 ? back : deck.size - back;
          this.fx.dust(m.x + (this.upright ? side : along), m.y + (this.upright ? along : side), 1, 0.5, 0.7, 0.4);
        }
      }
    }
    const near = (from: number, to: number): number => (from < to ? Math.min(to, from + real / 2) : Math.max(to, from - real / 2));
    this.gloom = near(this.gloom, b.era.dark ? 1 : 0);
    this.daylight = b.era.dark ? 0 : dayShare(session.sky.hour);
    for (const g of this.ghosts) g.age += still ? 0 : real;
    this.ghosts = this.ghosts.filter((g) => g.age < GHOST_SECONDS);
    this.working = new Set(b.objects.filter((o) => objectDef(cfg, o).device && deviceStatus(board, o) === 'working').map((o) => o.id));
    this.homeShare += (homeLine(board).share - this.homeShare) * Math.min(1, dt * 2);
    this.scene.refresh(board, this.grid);
    this.scene.update(still ? 0 : real);
    this.leverSounds();

    const places = new Map<string, StrikePlace>(b.places.map((p) => [p.id, p]));
    const tick = session.world.clock.tick;
    const alive = new Set<number>();
    for (const m of b.monsters) {
      const at = session.spot('monster', m.id);
      if (!at) continue;
      alive.add(m.id);
      const v = this.monsterView(m.id, m.def, at);
      const def = cfg.monsters[m.def];
      let ox = 0;
      let oy = 0;
      let want = v.angle;
      const place = m.place === '' ? undefined : places.get(m.place);
      const fade = Math.exp(-11 * dt);
      v.kx *= fade;
      v.ky *= fade;
      v.flash = Math.max(0, v.flash - dt * 9);
      if (place && def && (m.role === 'strike' || m.role === 'push')) {
        const wx = (place.wall % d.width) - (place.tile % d.width);
        const wy = Math.floor(place.wall / d.width) - Math.floor(place.tile / d.width);
        const row = m.role === 'strike' ? 0 : m.slot < (cfg.push.rows[0] ?? 0) ? 1 : 2;
        const beat = heave((place.due - tick) / config.tickRate, def.strikeSeconds, row * 0.055);
        // The pushers lean on the ones in front of them and tremble with the strain.
        const lean = row === 0 ? 0.08 : 0.12;
        const strain = row === 0 ? 0 : 0.022 * Math.sin(this.now * 31 + m.id * 2.1);
        const far = lean + beat * (row === 0 ? 0.24 : 0.15);
        ox = wx * far + wy * strain;
        oy = wy * far + wx * strain;
        want = Math.atan2(wy, wx);
      } else if (m.role === 'otter' && def) {
        const o = b.otters.find((x) => x.id === m.target);
        if (o) {
          const a = Math.atan2(o.y - m.y, o.x - m.x);
          const beat = heave((m.due - tick) / config.tickRate, def.strikeSeconds, 0);
          ox = Math.cos(a) * (0.1 + beat * 0.25);
          oy = Math.sin(a) * (0.1 + beat * 0.25);
          want = a;
        }
      } else if (m.cost > 0) {
        want = Math.atan2(m.toY - m.y, m.toX - m.x);
      }
      v.x = at.x + 0.5 + ox + v.kx;
      v.y = at.y + 0.5 + oy + v.ky;
      v.blink -= dt;
      if (v.blink < -0.12) v.blink = 1 + Math.random() * 5;
      // Stop-motion tics: it holds an angle, then snaps to the next.
      v.snap -= dt;
      if (v.snap <= 0) {
        v.snap = 0.07 + Math.random() * 0.24;
        v.angle = want + (Math.random() - 0.5) * (m.role === 'strike' ? 0.4 : 0.75);
      }
    }
    for (const id of this.monsters.keys()) if (!alive.has(id)) this.monsters.delete(id);

    for (const [tile, hit] of this.wallHits) {
      hit.age += dt;
      if (hit.age > 0.25) this.wallHits.delete(tile);
    }
    this.aimMounts(board, dt);

    for (const o of b.otters) {
      const v = this.otterView(o.id);
      v.kick = Math.max(0, v.kick - dt * 8);
      v.hurt = Math.max(0, v.hurt - dt * 4);
      v.aimed -= dt;
      let want: number | null = null;
      if (o.cost > 0) {
        want = Math.atan2(o.toY - o.y, o.toX - o.x);
        v.walked += dt;
      } else if (o.device >= 0) {
        const at = b.objects.find((x) => x.id === o.device);
        if (at) want = Math.atan2(Math.floor(at.tile / d.width) - o.y, (at.tile % d.width) - o.x);
      } else if (o.job >= 0) {
        const j = b.jobs.find((x) => x.id === o.job);
        if (j) want = Math.atan2(Math.floor(j.tile / d.width) - o.y, (j.tile % d.width) - o.x);
        if (j && dt > 0 && !b.leverDown && Math.random() < dt * 5) {
          const jx = (j.tile % d.width) + 0.5;
          const jy = Math.floor(j.tile / d.width) + 0.5;
          this.fx.spray(jx + (o.x + 0.5 - jx) * 0.4, jy + (o.y + 0.5 - jy) * 0.4, Math.random() * TAU, 3, 2, 2.4);
          this.play('work', { x: jx, y: jy });
        }
      } else if (o.dig && o.cost === 0) {
        const jx = (o.dig.tile % d.width) + 0.5;
        const jy = Math.floor(o.dig.tile / d.width) + 0.5;
        want = Math.atan2(jy - o.y - 0.5, jx - o.x - 0.5);
        if (Math.random() < dt * 5) this.fx.dust(jx + (o.x + 0.5 - jx) * 0.5, jy + (o.y + 0.5 - jy) * 0.5, 1, 0.25, 0.7, 0.3, '#8c8272');
      } else if (v.aimed > 0) want = v.aim;
      else if (o.idle && o.idle.face >= 0) want = Math.atan2(Math.floor(o.idle.face / d.width) - o.y, (o.idle.face % d.width) - o.x);
      else if (b.raid && o.outfit === 'gear') want = Math.atan2(b.raid.dirY, b.raid.dirX);
      if (want !== null && !o.down) v.angle = turn(v.angle, want, dt * 12);
    }
  }

  private aimMounts(board: Board, dt: number): void {
    const { b, d, map, cfg } = board;
    const midX = b.deck.x + b.deck.size / 2;
    const midY = b.deck.y + b.deck.size / 2;
    for (const key of Object.keys(map.mount)) {
      const mount = map.mount[key];
      if (!mount || mount.wrecked) continue;
      const tile = Number(key);
      const v = this.mountView(tile);
      const x = (tile % d.width) + 0.5;
      const y = Math.floor(tile / d.width) + 0.5;
      const out = Math.atan2(y - midY, x - midX);
      if (Number.isNaN(v.angle)) v.angle = out;
      v.kick = Math.max(0, v.kick - dt * (cfg.weapons[mount.def]?.fire === 'arc' ? 2.5 : 9));
      v.held -= dt;
      v.burns = Math.max(0, v.burns - dt);
      const target = this.monsters.get(v.target);
      if (target && b.leverDown) {
        v.aim = { x: target.x, y: target.y };
        v.angle = turn(v.angle, Math.atan2(target.y - y, target.x - x), dt * 14);
      } else {
        v.target = -1;
        if (v.held < 0) v.aim = null;
        if (b.leverDown && b.raid && v.held < 0) {
          // No target: it sweeps toward the raid's side, but never back over the base.
          const side = Math.atan2(b.raid.dirY, b.raid.dirX);
          const atX = (tile % d.width) - b.deck.x;
          const atY = Math.floor(tile / d.width) - b.deck.y;
          const last = b.deck.size - 1;
          const corner = (atX === 0 || atX === last) && (atY === 0 || atY === last);
          const reach = corner ? 1.7 : 0.9;
          const off = Math.max(-reach, Math.min(reach, wrap(side - out)));
          v.angle = turn(v.angle, out + off + 0.42 * Math.sin(this.now * 0.55 + tile), dt * 2.4);
        }
      }
    }
  }

  /** The clicks of the lamps and the turrets waking, in step with the picture. */
  private leverSounds(): void {
    const { scene } = this;
    if (scene.since > 6) return;
    const changed = scene.lamps.filter((l) => scene.since >= (scene.down ? l.down : l.up)).length;
    if (changed > this.lampsChanged) {
      const l = scene.lamps[changed - 1];
      this.play(scene.down ? 'relay' : 'lampOn', l);
    }
    this.lampsChanged = changed;
    if (!scene.down) return;
    for (const line of scene.lines) {
      if (this.wokenBefore.has(line.tile) || scene.since < line.arrive) continue;
      this.wokenBefore.add(line.tile);
      const n = line.points.length;
      const x = line.points[n - 2] as number;
      const y = line.points[n - 1] as number;
      this.play('wake', { x, y });
      this.fx.spray(x, y, 0, TAU, 5, 3);
    }
  }

  // ---- the picture

  draw(session: Session): void {
    const board = session.board();
    const { camera, ctx, canvas } = this;
    const { aiming } = board.b;
    this.off = new Set(Object.keys(aiming).filter((key) => (aiming[key]?.onSince ?? 0) < 0).map(Number));
    camera.width = canvas.width;
    camera.height = canvas.height;
    const [sx, sy] = session.paused ? [0, 0] : this.fx.shakeOffset(camera.scale);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    this.tiles(ctx, 1, sx, sy);
    this.world(session, board);
    this.drawLight(board, sx, sy);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'multiply';
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.light, 0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = 'source-over';
    if (this.gloom > 0) this.drawFog(board, sx, sy);
    ctx.globalCompositeOperation = 'lighter';
    this.tiles(ctx, 1, sx, sy);
    this.shine(session, board);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  /** Makes one unit of the canvas one tile of the world. */
  tiles(ctx: Ctx, factor = 1, sx = 0, sy = 0): void {
    const { camera } = this;
    const s = camera.scale * factor;
    ctx.setTransform(s, 0, 0, s, (camera.width * factor) / 2 - camera.x * s + sx * factor, (camera.height * factor) / 2 - camera.y * s + sy * factor);
  }

  private visible(x: number, y: number, reach: number): boolean {
    const { camera } = this;
    const halfW = camera.width / camera.scale / 2 + reach;
    const halfH = camera.view / 2 + reach;
    return Math.abs(x - camera.x) < halfW && Math.abs(y - camera.y) < halfH;
  }

  private world(session: Session, board: Board): void {
    const { ctx, camera, fx, scene } = this;
    const { b, d, map, cfg, config } = board;
    const halfW = camera.width / camera.scale / 2 + 1;
    const halfH = camera.view / 2 + 1;
    this.soil.draw(ctx, this.ground.x, this.ground.y);
    // Things of the ground lie where whole tiles put them; between two tiles the ground is already on its way.
    const aheadX = b.travel.x - this.ground.x;
    const aheadY = b.travel.y - this.ground.y;
    /** The same piece of ground keeps its shape while it passes. */
    const seed = (x: number, y: number): number => (x + b.travel.x) * 1009 + y + b.travel.y;
    const fromX = Math.max(0, Math.floor(camera.x - halfW - 2));
    const toX = Math.min(d.width, camera.x + halfW + 2);
    const fromY = Math.max(0, Math.floor(camera.y - halfH - 1));
    const toY = Math.min(d.height, camera.y + halfH + 1);
    for (let y = fromY; y < toY; y++) for (let x = fromX; x < toX; x++) if (d.field[y * d.width + x] === 1) drawField(ctx, x + aheadX, y + aheadY, seed(x, y), lookOf('field'));
    const kinds = Object.keys(cfg.terrain);
    /** Every tile in sight on which something stands, or on which something lies flush. */
    const land = (stands: boolean, draw: (x: number, y: number, def: string, tile: number) => void): void => {
      for (let y = fromY; y < toY; y++) {
        for (let x = fromX; x < toX; x++) {
          const def = kinds[(d.land[y * d.width + x] as number) - 1];
          if (def !== undefined && cfg.terrain[def]?.blocksMove === stands) draw(x, y, def, y * d.width + x);
        }
      }
    };
    const leftOf = (tile: number, def: string): number => leftIn(board, tile) / (cfg.terrain[def]?.amount ?? 1);
    land(false, (x, y, def, tile) => drawVein(ctx, x + aheadX, y + aheadY, seed(x, y), lookOf(def), leftOf(tile, def)));
    fx.drawMarks(ctx);

    const { deck } = b;
    const modules = modulesOf(b);
    for (const m of modules) {
      drawGear(ctx, m.x, m.y, deck.size, anchorShare(board), this.ground.gone, this.upright);
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(m.x - 0.12, m.y - 0.05, deck.size + 0.3, deck.size + 0.32);
    }
    const walls = Object.entries(map.base).map(([key, base]) => {
      const tile = Number(key);
      return { tile, base, look: lookOf(base.def), stage: crackStage(b.damage[key] ?? 0, cfg.structures[base.def]?.hp ?? 0), door: config.buildings[base.def]?.door === true };
    });
    const wall = (g: Ctx, { tile, base, look, stage, door }: (typeof walls)[number], dx = 0, dy = 0): void => {
      const x = (tile % d.width) + dx;
      const y = Math.floor(tile / d.width) + dy;
      if (base.wrecked) drawRubble(g, x, y, tile, look);
      else if (door) {
        const upright = map.base[String(tile - d.width)] !== undefined || map.base[String(tile + d.width)] !== undefined;
        drawDoor(g, x, y, look, tile, stage, base.door?.open === true, upright, base.door?.locked === true);
      } else drawWall(g, x, y, look, tile, stage);
    };
    const { box } = d;
    const key = [d.shape, scene.lines.map((l) => l.points.length + ':' + l.tile), walls.map((w) => [w.tile, w.base.def, w.base.wrecked, w.stage, w.base.door?.open, w.base.door?.locked])].join();
    this.baked.draw(ctx, key, box.x, box.y, box.w, box.h, 1, (g) => {
      eachDeckTile(d, (t) => drawFloor(g, t % d.width, Math.floor(t / d.width)));
      g.lineCap = 'round';
      for (const line of scene.lines) {
        for (const [color, wide] of [['#3a3f44', 0.17], ['#6a5a45', 0.07]] as const) {
          g.strokeStyle = color;
          g.lineWidth = wide;
          g.beginPath();
          for (let i = 0; i < line.points.length; i += 2) g.lineTo(line.points[i] as number, line.points[i + 1] as number);
          g.stroke();
        }
      }
      for (const w of walls) wall(g, w);
    });
    for (const key of Object.keys(b.crops)) {
      const crop = b.crops[key];
      const def = cfg.day.crops[crop?.def ?? ''];
      if (crop && def) drawCrop(ctx, Number(key) % d.width, Math.floor(Number(key) / d.width), Number(key), crop.sown ? Math.min(1, crop.grown / def.hours) : -1, itemLook(def.item));
    }
    const steps = new Set(b.objects.filter((o) => objectDef(cfg, o).firingStep).map((o) => o.tile));
    for (const o of b.objects) {
      const def = objectDef(cfg, o);
      const { device } = def;
      if (def.onHull) continue;
      drawObject(ctx, o.tile % d.width, Math.floor(o.tile / d.width), o.turned ? def.h : def.w, o.turned ? def.w : def.h, lookOf(o.def), {
        filled: def.rackVolume > 0 ? shelfPlaces(board, b.stock[String(o.tile)], def.rackVolume) : [],
        works: this.working.has(o.id),
        now: this.now,
        tray: device && device.outVolume > 0 ? trayVolume(cfg, device, o) / device.outVolume : 0,
        item: o.makes,
        level: def.tankVolume > 0 ? tankLevel(board, o) : 0,
        ...(def.firingStep ? { joined: sidesIn(steps, o.tile, d.width) } : {}),
      });
    }
    // Goods that lie on the bare floor, and those brought to a site.
    for (const key of Object.keys(b.stock)) {
      const tile = Number(key);
      if (!rackAt(board, tile)) this.heap(board, tile, b.stock[key]);
    }
    // Those on the ground, while the machine drives past.
    for (const key of Object.keys(b.land.heaps)) {
      const tile = tileOfGround(b, key, d.width, d.height);
      if (tile < 0 || d.deck[tile] === 1) continue;
      ctx.save();
      ctx.translate(aheadX, aheadY);
      this.heap(board, tile, b.land.heaps[key]?.goods);
      ctx.restore();
    }
    for (const j of b.jobs) this.heap(board, j.tile, j.got);
    // Walls that were just struck shake over their picture.
    for (const w of walls) {
      const hit = this.wallHits.get(w.tile);
      if (!hit || w.base.wrecked) continue;
      const jolt = 0.035 * hit.power * Math.exp(-hit.age * 16) * Math.cos(hit.age * 60);
      wall(ctx, w, hit.dx * jolt, hit.dy * jolt);
    }
    land(true, (x, y) => drawRockShadow(ctx, x + aheadX, y + aheadY));
    land(true, (x, y, def, tile) => drawRock(ctx, x + aheadX, y + aheadY, seed(x, y), lookOf(def), leftOf(tile, def)));
    for (const tile of markedTiles(board)) if (tile >= 0) drawPick(ctx, (tile % d.width) + aheadX, Math.floor(tile / d.width) + aheadY);
    // What hangs on the hull goes down with the anchors, and works the faster the more there is under it.
    for (const o of b.objects) {
      const { onHull, device } = objectDef(cfg, o);
      const side = onHull && outward(board, o.tile);
      if (!side || !device) continue;
      const works = this.working.has(o.id);
      this.strokes = (this.strokes + (works ? (this.passing * 0.45 * paceHere(board, device, o.makes) * this.homeShare) / device.perHour : 0)) % 1;
      const at = hangsAt(board, o);
      drawDerrick(ctx, at % d.width, Math.floor(at / d.width), side, anchorShare(board), this.strokes, lookOf(o.def));
    }

    b.otters.forEach((o, i) => {
      const at = session.spot('otter', o.id);
      if (!at) return;
      const v = this.otterView(o.id);
      const working = (o.job >= 0 || o.plot >= 0 || (o.device >= 0 && !o.haul) || o.dig !== null) && o.cost === 0;
      const bob = o.cost > 0 ? 0.035 * Math.sin(v.walked * 19) : working || o.swapping > 0 ? 0.03 * Math.sin(this.now * 17 + i) : 0;
      const idles = isThere(board, o);
      const lying = o.asleep || (o.down && o.bed >= 0);
      const bed = bedUnder(board, o);
      // Whoever is carried lies across the arms of its helper.
      const held = o.down && b.otters.some((x) => x.care?.holding && x.care.patient === o.id);
      const [ox, oy] = bed ? [bed.tile % d.width, Math.floor(bed.tile / d.width)] : [at.x, at.y];
      drawOtter(ctx, ox + 0.5, oy + (held ? 0.12 : 0.5), {
        angle: bed ? (bed.turned ? Math.PI : -Math.PI / 2) : v.angle,
        gear: o.outfit === 'gear',
        down: o.down,
        asleep: lying || (idles && o.idle !== null && gestureOf(o.idle.act) === 'doze'),
        face: faceOf(board, o),
        bob,
        kick: v.kick,
        hurt: v.hurt,
        scarf: OTTER_SCARVES[i % OTTER_SCARVES.length] as string,
        digs: o.dig !== null && o.cost === 0 && !o.down,
        idle: idles && o.idle ? { gesture: gestureOf(o.idle.act), sits: cfg.day.idle.pastimes[o.idle.act]?.sits === true, beat: this.now * 0.45 + i * 0.37 } : null,
        load: o.carry ? { item: o.carry.item, share: (o.carry.amount * (cfg.items[o.carry.item]?.volume ?? 1)) / cfg.goods.carryVolume } : null,
      });
    });
    for (const g of this.ghosts) {
      const left = 1 - g.age / GHOST_SECONDS;
      ctx.globalAlpha = left;
      drawMonster(ctx, g.x, g.y, g.id, g.angle, 0.6 + 0.4 * left, 0, lookOf(cfg.raids.monster));
      ctx.globalAlpha = 1;
    }
    for (const m of b.monsters) {
      const v = this.monsters.get(m.id);
      if (v && this.visible(v.x, v.y, 1)) drawMonster(ctx, v.x, v.y, m.id, v.angle, 1, this.fx.calmFlash ? v.flash * 0.35 : v.flash, lookOf(m.def));
      if (v && lookOf(m.def).shape === 'shelled' && this.visible(v.x, v.y, 1)) drawShell(ctx, v.x, v.y, v.angle, 1, lookOf(m.def));
    }
    for (const key of Object.keys(map.mount)) {
      const mount = map.mount[key];
      if (!mount) continue;
      const tile = Number(key);
      const x = tile % d.width;
      const y = Math.floor(tile / d.width);
      if (mount.wrecked) drawRubble(ctx, x + 0.12, y + 0.1, tile * 3 + 7, lookOf(mount.def));
      else {
        const v = this.mountView(tile);
        drawMount(ctx, x, y, lookOf(mount.def), Number.isNaN(v.angle) ? 0 : v.angle, scene.awake(tile), v.kick);
      }
    }
    fx.drawLit(ctx);
  }

  /** Goods on a tile: a heap for each item. */
  private heap(board: Board, tile: number, goods: Goods | undefined): void {
    if (!goods) return;
    const { d, cfg } = board;
    const items = Object.keys(goods);
    items.forEach((item, i) => {
      const share = Math.min(1, ((goods[item] ?? 0) * (cfg.items[item]?.volume ?? 1)) / cfg.goods.floorVolume);
      const off = items.length > 1 ? 0.2 * Math.cos((i / items.length) * TAU) : 0;
      const up = items.length > 1 ? 0.2 * Math.sin((i / items.length) * TAU) : 0;
      drawGoods(this.ctx, (tile % d.width) + 0.5 + off, Math.floor(tile / d.width) + 0.5 + up, item, share, tile + i);
    });
  }

  /** The dark era: a matte grey that eats the light a few tiles from the machine. */
  private drawFog(board: Board, sx: number, sy: number): void {
    const { fog, foggy, light, canvas, ctx } = this;
    if (fog.width !== light.width || fog.height !== light.height) {
      fog.width = light.width;
      fog.height = light.height;
    }
    foggy.setTransform(1, 0, 0, 1, 0, 0);
    foggy.clearRect(0, 0, fog.width, fog.height);
    this.tiles(foggy, fog.width / canvas.width, sx, sy);
    const { x, y, w, h } = board.d.box;
    const far = 60;
    const steps = 12;
    let before = 0;
    for (let i = 0; i < steps; i++) {
      const at = ((i + 1) / steps) ** 1.4 * this.gloom;
      const out = 0.4 + ((DARK_REACH - 0.4) * i) / (steps - 1);
      foggy.globalAlpha = (at - before) / Math.max(1e-6, 1 - before);
      before = at;
      foggy.fillStyle = mix([22, 25, 30], [13, 15, 19], i / (steps - 1));
      foggy.beginPath();
      foggy.rect(x - far, y - far, w + 2 * far, h + 2 * far);
      foggy.roundRect(x - out, y - out, w + 2 * out, h + 2 * out, out + 0.6);
      foggy.fill('evenodd');
    }
    foggy.globalAlpha = 1;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(fog, 0, 0, canvas.width, canvas.height);
  }

  private drawLight(board: Board, sx: number, sy: number): void {
    const { camera, light, lit, scene, fx, grid } = this;
    const factor = Math.min(1, LIGHT_WIDTH / camera.width);
    const w = Math.max(1, Math.round(camera.width * factor));
    const h = Math.max(1, Math.round(camera.height * factor));
    if (light.width !== w || light.height !== h) {
      light.width = w;
      light.height = h;
    }
    const k = scene.combat;
    lit.setTransform(1, 0, 0, 1, 0, 0);
    lit.globalCompositeOperation = 'source-over';
    lit.globalAlpha = 1;
    // Outside: day, night, or the last light around the machine in the dark era; a fight dims all of it.
    const calm = blend(blend([25, 27, 36], [158, 150, 136], this.daylight), [92, 86, 78], this.gloom);
    lit.fillStyle = mix(calm, blend([5, 6, 10], [44, 42, 42], this.daylight), k);
    lit.fillRect(0, 0, w, h);
    this.tiles(lit, factor, sx, sy);
    const { size } = board.b.deck;
    const modules = modulesOf(board.b);
    lit.fillStyle = mix([112, 92, 70], [23, 28, 37], k);
    for (const m of modules) lit.fillRect(m.x, m.y, size, size);
    lit.globalCompositeOperation = 'lighter';

    lit.save();
    lit.beginPath();
    for (const m of modules) lit.rect(m.x, m.y, size, size);
    lit.clip();
    // Room lights draw nothing, but they show how short home power is (docs/design/power-research-craft-skills.md, 2.10).
    const full = DIMMEST + (1 - DIMMEST) * this.homeShare;
    for (const l of scene.lamps) {
      const { warm, cold } = scene.glow(l, fx.calmFlash);
      if (warm > 0) pool(lit, l.warm, l.x, l.y, WARM_REACH, [255, 190, 124], 0.2 * warm * full);
      if (cold > 0) pool(lit, l.cold, l.x, l.y, COLD_REACH, [98, 124, 156], 0.25 * cold);
    }
    lit.restore();
    for (const g of glows(board, this.working)) pool(lit, lightRound(grid, g.x, g.y, g.reach, 40, -1, 1), g.x, g.y, g.reach, g.color, g.strength);
    const { heart } = scene;
    const pulse = 1 + 0.08 * Math.sin(this.now * 2.3);
    pool(lit, null, heart.x, heart.y, 2.6 + 0.9 * k, [255, 132, 44], (0.4 + 0.45 * k) * pulse);

    // The current throws a faint orange light on the floor beside the lines.
    lit.lineCap = 'round';
    for (const line of scene.lines) {
      const filled = scene.current(line);
      if (filled <= 0) continue;
      const until = Math.max(2, Math.floor((line.points.length / 2) * filled));
      for (const [wide, strength] of [[1.1, 0.07], [0.6, 0.11], [0.28, 0.2]] as const) {
        lit.strokeStyle = `rgba(255,128,40,${strength})`;
        lit.lineWidth = wide;
        lit.beginPath();
        for (let i = 0; i < until; i++) lit.lineTo(line.points[2 * i] as number, line.points[2 * i + 1] as number);
        lit.stroke();
      }
    }

    this.beams = this.searchlights(board);
    for (const s of this.beams) {
      for (const [share, strength] of BEAM_LAYERS) {
        lit.fillStyle = beamFill(lit, s, strength * s.power);
        slice(lit, s.fan, share);
        lit.fill();
      }
      // The light on the turret itself.
      pool(lit, null, s.x, s.y, 0.9, [255, 238, 200], 0.4 * s.power);
    }

    for (const f of fx.flashes) {
      const fade = 1 - f.age / f.life;
      const fan = f.shadows ? lightRound(grid, f.x, f.y, f.r, 48, Math.floor(f.y) * grid.width + Math.floor(f.x)) : null;
      pool(lit, fan, f.x, f.y, f.r, f.color, f.strength * fade * fade);
    }
  }

  private beams: Beam[] = [];

  private searchlights(board: Board): Beam[] {
    const { map, d, cfg, b } = board;
    const out: Beam[] = [];
    if (!b.leverDown) return out;
    for (const key of Object.keys(map.mount)) {
      const mount = map.mount[key];
      // A gun that fires at what others see has no searchlight of its own.
      if (!mount || mount.wrecked || cfg.weapons[mount.def]?.fire === 'arc') continue;
      const tile = Number(key);
      if (this.off.has(tile)) continue;
      const v = this.mountView(tile);
      const strike = v.kick > 0.6 && this.scene.beam(tile, true) < 1 ? 1 : this.scene.beam(tile, this.fx.calmFlash);
      if (strike <= 0 || Number.isNaN(v.angle)) continue;
      const cx = (tile % d.width) + 0.5;
      const cy = Math.floor(tile / d.width) + 0.5;
      const aim = v.aim ?? { x: cx + Math.cos(v.angle) * 8, y: cy + Math.sin(v.angle) * 8 };
      const [x, y] = lampPoint(this.grid, tile, aim.x, aim.y);
      const far = Math.hypot(aim.x - x, aim.y - y);
      const angle = v.aim ? Math.atan2(aim.y - y, aim.x - x) : v.angle;
      const half = v.aim ? Math.max(0.17, Math.min(0.55, 1.15 / Math.max(0.5, far))) : 0.2;
      // Opened wide for a near target, the lamp does not reach as far.
      const reach = BEAM_REACH * Math.min(1, Math.sqrt(0.2 / half));
      out.push({
        x,
        y,
        angle,
        reach,
        fan: lightFan(this.grid, x, y, angle - half, angle + half, reach, 60, tile),
        power: strike * (v.aim ? 1 : 0.42),
      });
    }
    return out;
  }

  private shine(session: Session, board: Board): void {
    const { ctx, scene, fx } = this;
    const { b, map, d } = board;
    // Beams hang in the dusty air.
    for (const s of this.beams) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = beamFill(ctx, s, 0.075 * s.power);
      slice(ctx, s.fan, 1);
      ctx.fill();
      ctx.fillStyle = beamFill(ctx, s, 0.06 * s.power);
      slice(ctx, s.fan, 0.5);
      ctx.fill();
      ctx.fillStyle = '#fff3d6';
      for (let i = 0; i < 9; i++) {
        // Dust motes drifting through the beam.
        const at = 0.8 + ((i * 1.37 + this.now * 0.11) % 1) * s.reach * 0.64;
        const side = Math.sin(this.now * 0.5 + i * 2.4) * 0.13;
        ctx.globalAlpha = 0.28 * s.power * (1 - at / s.reach);
        const mx = s.x + Math.cos(s.angle + side) * at;
        const my = s.y + Math.sin(s.angle + side) * at;
        ctx.fillRect(mx, my, 0.045, 0.045);
      }
    }
    ctx.globalAlpha = 1;

    // Things with a light of their own, in any light around them.
    for (const g of glows(board, this.working)) pool(ctx, null, g.x, g.y, g.reach * 0.6, g.color, g.strength * 0.7);

    // The heart burns.
    const { heart } = scene;
    const k = scene.combat;
    const pulse = 1 + 0.06 * Math.sin(this.now * 2.3) + 0.03 * Math.sin(this.now * 7.1);
    const core = ctx.createRadialGradient(heart.x, heart.y, 0, heart.x, heart.y, 0.78 * pulse);
    core.addColorStop(0, `rgba(255,236,190,${0.75 + 0.25 * k})`);
    core.addColorStop(0.35, `rgba(255,150,50,${0.6 + 0.3 * k})`);
    core.addColorStop(1, 'rgba(255,90,10,0)');
    ctx.fillStyle = core;
    disc(ctx, heart.x, heart.y, 0.8 * pulse);
    ctx.fill();

    this.drawCurrent();

    // Lamps of the turrets.
    for (const key of Object.keys(map.mount)) {
      const mount = map.mount[key];
      if (!mount || mount.wrecked) continue;
      const tile = Number(key);
      const awake = scene.awake(tile);
      if (awake <= 0) continue;
      const dark = this.off.has(tile);
      const v = this.mountView(tile);
      const x = (tile % d.width) + 0.5;
      const y = Math.floor(tile / d.width) + 0.5;
      ctx.globalAlpha = awake * 0.9;
      ctx.fillStyle = dark ? '#ff2a1c' : '#ff9a2e';
      disc(ctx, x - Math.cos(v.angle) * 0.16, y - Math.sin(v.angle) * 0.16, dark ? 0.13 : 0.085);
      ctx.fill();
      if (dark) pool(ctx, null, x - Math.cos(v.angle) * 0.16, y - Math.sin(v.angle) * 0.16, 0.42, [255, 42, 28], 0.6);
    }

    // The fire of the flame turrets, and what is hot.
    for (const key of Object.keys(map.mount)) {
      const mount = map.mount[key];
      const v = this.mounts.get(Number(key));
      const weapon = mount && board.cfg.weapons[mount.def];
      if (!v || !weapon || mount.wrecked || v.burns <= 0 || Number.isNaN(v.angle)) continue;
      const tile = Number(key);
      const x = (tile % d.width) + 0.5 + Math.cos(v.angle) * 0.5;
      const y = Math.floor(tile / d.width) + 0.5 + Math.sin(v.angle) * 0.5;
      const half = Math.acos(Math.sqrt(weapon.coneCosSquared));
      const reach = weapon.range;
      const power = Math.min(1, v.burns / 0.1);
      drawFlame(ctx, lightFan(this.grid, x, y, v.angle - half, v.angle + half, reach, 24, tile), x, y, v.angle, reach, half, this.now, power);
      pool(ctx, null, x + Math.cos(v.angle) * 1.2, y + Math.sin(v.angle) * 1.2, 2.6, [255, 150, 50], 0.18 * power);
    }
    for (const m of b.monsters) {
      const v = this.monsters.get(m.id);
      if (!v || m.heat <= 0 || !this.visible(v.x, v.y, 1)) continue;
      drawHeat(ctx, v.x, v.y, v.angle, m.heat, lookOf(m.def).shape === 'shelled');
      if (glowOf(m.heat) > 0) pool(ctx, null, v.x, v.y, 1.1, glowColor(m.heat), 0.12 * glowOf(m.heat));
    }

    // Outside the light a monster is only the glint of its eyes.
    for (const m of b.monsters) {
      const v = this.monsters.get(m.id);
      if (!v || v.blink < 0 || !this.visible(v.x, v.y, 1)) continue;
      ctx.fillStyle = lookOf(m.def).accent;
      for (const [x, y] of eyesOf(m.id, v.x, v.y, v.angle, 1)) {
        ctx.globalAlpha = 0.9;
        disc(ctx, x, y, 0.036);
        ctx.fill();
        ctx.globalAlpha = 0.16;
        disc(ctx, x, y, 0.1);
        ctx.fill();
      }
    }
    fx.drawShining(ctx);
    this.drawShells(session);
  }

  private drawCurrent(): void {
    const { ctx, scene } = this;
    ctx.lineCap = 'butt';
    for (const line of scene.lines) {
      // Only the standby trickle reaches a turret that is off.
      const bright = this.off.has(line.tile) ? 0.4 : 1;
      const filled = scene.current(line);
      if (filled <= 0) continue;
      const count = line.points.length / 2;
      const until = (count - 1) * filled;
      for (let i = 1; i <= until; i++) {
        if (line.hidden[i] === 1) continue;
        const x0 = line.points[2 * i - 2] as number;
        const y0 = line.points[2 * i - 1] as number;
        const x1 = line.points[2 * i] as number;
        const y1 = line.points[2 * i + 1] as number;
        // Bright beads run outward along the line.
        const bead = Math.max(0, Math.cos((i / 9 - this.now * 1.5 * bright) * TAU)) ** 6;
        const front = until - i < 2.5 && filled < 1 ? 1 : 0;
        ctx.strokeStyle = '#ff7a1a';
        ctx.globalAlpha = (0.3 + 0.3 * bead + 0.4 * front) * bright;
        ctx.lineWidth = 0.17;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
        ctx.strokeStyle = '#ffc27a';
        ctx.globalAlpha = (0.45 + 0.55 * Math.max(bead, front)) * bright;
        ctx.lineWidth = 0.055;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  private drawShells(session: Session): void {
    const { ctx } = this;
    const tick = session.world.clock.tick;
    this.shells = this.shells.filter((s) => s.land > tick);
    for (const s of this.shells) {
      const k = Math.min(1, (tick - s.start) / Math.max(1, s.land - s.start));
      // The landing mark closes in on the 3 x 3 tiles the shell will hit.
      const r = 1.5 + (1 - k) * 0.9;
      ctx.strokeStyle = '#ff7a2e';
      ctx.globalAlpha = 0.35 + 0.5 * k;
      ctx.lineWidth = 0.07;
      for (const [cx, cy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
        ctx.beginPath();
        ctx.moveTo(s.x + cx * r, s.y + cy * (r - 0.55));
        ctx.lineTo(s.x + cx * r, s.y + cy * r);
        ctx.lineTo(s.x + cx * (r - 0.55), s.y + cy * r);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.12 + 0.12 * k;
      ctx.fillStyle = '#ff7a2e';
      ctx.fillRect(s.x - 1.5, s.y - 1.5, 3, 3);
      const height = Math.sin(k * Math.PI);
      const x = s.x0 + (s.x - s.x0) * k;
      const y = s.y0 + (s.y - s.y0) * k - height * 1.6;
      const back = Math.max(0, k - 0.09);
      ctx.globalAlpha = 0.8;
      ctx.strokeStyle = '#ffb35c';
      ctx.lineWidth = 0.07 + height * 0.06;
      ctx.beginPath();
      ctx.moveTo(s.x0 + (s.x - s.x0) * back, s.y0 + (s.y - s.y0) * back - Math.sin(back * Math.PI) * 1.6);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#fff0cc';
      disc(ctx, x, y, 0.09 + height * 0.07);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

interface Glow {
  x: number;
  y: number;
  reach: number;
  color: Rgb;
  strength: number;
}

/** Daylight at an hour of the day: up between five and seven, down between eighteen and twenty. */
function dayShare(hour: number): number {
  const k = Math.max(0, Math.min(1, (hour - 5) / 2, (20 - hour) / 2));
  return k * k * (3 - 2 * k);
}

/** 1 = the anchors hold, 0 = folded away. */
function anchorShare({ b, cfg, config }: Board): number {
  const { phase, left } = b.travel;
  if (phase === 'folding') return Math.min(1, left / (cfg.travel.foldSeconds * config.tickRate));
  if (phase === 'lowering') return Math.max(0, 1 - left / (cfg.travel.lowerSeconds * config.tickRate));
  return phase === 'anchored' ? 1 : 0;
}

/** The item in each filled place of a rack: each item gets its share, and the smallest amount still shows. */
function shelfPlaces(board: Board, goods: Goods | undefined, holds: number): string[] {
  if (!goods) return [];
  const places = SHELF_PLACES.length;
  const parts = Object.keys(board.cfg.items)
    .filter((item) => (goods[item] ?? 0) > 0)
    .map((item) => ({ item, count: Math.max(1, Math.round((places * (goods[item] ?? 0) * (board.cfg.items[item]?.volume ?? 1)) / holds)) }));
  while (parts.reduce((sum, p) => sum + p.count, 0) > places) parts.reduce((most, p) => (p.count > most.count ? p : most)).count--;
  return parts.flatMap((p) => Array<string>(p.count).fill(p.item));
}

/** The devices that shine while they work. */
function glows(board: Board, working: ReadonlySet<number>): Glow[] {
  const { b, d, cfg } = board;
  return b.objects.flatMap((o) => {
    const { glow } = lookOf(o.def);
    if (!glow || !working.has(o.id)) return [];
    const def = objectDef(cfg, o);
    const [w, h] = o.turned ? [def.h, def.w] : [def.w, def.h];
    return [{ x: (o.tile % d.width) + w / 2, y: Math.floor(o.tile / d.width) + h / 2, ...glow }];
  });
}

interface Beam {
  x: number;
  y: number;
  angle: number;
  reach: number;
  fan: Float32Array;
  power: number;
}

/**
 * How far a striker has thrown itself forward: it draws back before the strike and springs forward with it.
 * `left` = seconds to the next strike, `every` = seconds between strikes, `late` = seconds behind the front row.
 */
function heave(left: number, every: number, late: number): number {
  const since = every - left - late;
  if (since >= 0 && since < 0.3) return (1 - since / 0.3) ** 2;
  const until = left + late;
  if (until < 0.24) return -0.45 * (1 - until / 0.24);
  return 0;
}

function wrap(a: number): number {
  return a - TAU * Math.round(a / TAU);
}

function turn(from: number, to: number, step: number): number {
  const off = wrap(to - from);
  return Math.abs(off) <= step ? to : from + Math.sign(off) * step;
}

type Rgb = readonly [number, number, number];

function blend(a: Rgb, b: Rgb, k: number): Rgb {
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

function mix(a: Rgb, b: Rgb, k: number): string {
  const at = (i: 0 | 1 | 2): number => Math.round(a[i] + (b[i] - a[i]) * k);
  return `rgb(${at(0)},${at(1)},${at(2)})`;
}

/** A soft round pool of light, cut to the outline its lamp can reach. */
function pool(ctx: Ctx, outline: Float32Array | null, x: number, y: number, r: number, [cr, cg, cb]: Rgb, strength: number): void {
  const fill = ctx.createRadialGradient(x, y, 0, x, y, r);
  const a = Math.min(1, strength);
  fill.addColorStop(0, `rgba(${cr},${cg},${cb},${a})`);
  fill.addColorStop(0.35, `rgba(${cr},${cg},${cb},${a * 0.62})`);
  fill.addColorStop(0.7, `rgba(${cr},${cg},${cb},${a * 0.2})`);
  fill.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
  ctx.fillStyle = fill;
  if (outline) polygon(ctx, outline as unknown as number[]);
  else disc(ctx, x, y, r);
  ctx.fill();
}

function beamFill(ctx: Ctx, s: Beam, strength: number): CanvasGradient {
  const fill = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.reach);
  const a = Math.min(1, strength);
  fill.addColorStop(0, `rgba(255,240,205,${a})`);
  fill.addColorStop(0.45, `rgba(255,236,196,${a * 0.72})`);
  fill.addColorStop(0.8, `rgba(250,226,184,${a * 0.28})`);
  fill.addColorStop(1, 'rgba(250,226,184,0)');
  return fill;
}

/** The middle `share` of a fan. */
function slice(ctx: Ctx, fan: Float32Array, share: number): void {
  const rays = fan.length / 2 - 1;
  const skip = Math.round(((1 - share) / 2) * rays);
  ctx.beginPath();
  ctx.moveTo(fan[0] as number, fan[1] as number);
  for (let i = 1 + skip; i <= rays - skip; i++) ctx.lineTo(fan[2 * i] as number, fan[2 * i + 1] as number);
  ctx.closePath();
}
