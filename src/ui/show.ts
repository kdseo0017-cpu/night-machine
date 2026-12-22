/**
 * What there is to show at this moment, for whichever painter draws it: where every monster, otter and turret points
 * and how it moves, how far the lever scene has run, which devices work, what flies through the air. It also words the
 * messages and plays the sounds, so that both painters look and sound like the same game. It reads the world and never
 * changes it.
 */
import type { Goods } from '../config';
import type { Board } from '../sim/battle/battle';
import { objectDef } from '../sim/battle/derive';
import { deviceStatus } from '../sim/battle/devices';
import { fuelPlan } from '../sim/battle/era';
import { isBound } from '../sim/battle/travel';
import type { Otter, StrikePlace } from '../sim/battle/types';
import type { GameEvent } from '../sim/types';
import { Camera } from './camera';
import { LeverScene } from './lamps';
import type { Cues } from './painter';
import type { Grid } from './rays';
import type { Session, Spot } from './session';
import type { SoundName } from './sound';

const TAU = 2 * Math.PI;

export interface MonsterView {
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
  /** 0-1: how far it has thrown itself into a strike; below 0 it draws back. */
  beat: number;
  /** Seconds it has been on its way: turns its steps. */
  walked: number;
  act: 'stand' | 'walk' | 'strike' | 'push';
  /** Where it wants to go or strike, without the tics of `angle`. */
  want: number;
  /** How far the strike has thrown it, in tiles: part of x and y. */
  thrown: readonly [number, number];
  /** Seconds until its blow lands, and between two blows; 0 between = it does not strike. */
  left: number;
  every: number;
}

export interface MountView {
  angle: number;
  kick: number;
  /** Seconds since it fired. */
  fired: number;
  /** How often it has fired. */
  shots: number;
  /** Monster it fired at last. */
  target: number;
  /** Where the target was last seen. */
  aim: Spot | null;
  held: number;
}

export interface OtterView {
  angle: number;
  kick: number;
  /** Seconds since it fired. */
  fired: number;
  hurt: number;
  aim: number | null;
  aimed: number;
  walked: number;
}

export interface FlyingShell {
  x0: number;
  y0: number;
  x: number;
  y: number;
  start: number;
  land: number;
}

/** A monster the dark has taken: it fades within three seconds. */
export interface Ghost {
  x: number;
  y: number;
  id: number;
  angle: number;
  age: number;
}
export const GHOST_SECONDS = 3;

export type Say = (key: string, values?: Record<string, string | number>, urgent?: boolean) => void;
export type Play = (sound: SoundName, at?: Spot, power?: number) => void;

export class Show {
  readonly camera = new Camera();
  readonly scene = new LeverScene();
  /** Seconds of the picture's own time. */
  now = 0;
  monsters = new Map<number, MonsterView>();
  mounts = new Map<number, MountView>();
  otters = new Map<number, OtterView>();
  /** Walls that were just struck, by tile. */
  wallHits = new Map<number, { age: number; dx: number; dy: number; power: number }>();
  shells: FlyingShell[] = [];
  ghosts: Ghost[] = [];
  grid: Grid = { width: 0, height: 0, blocks: new Uint8Array() };
  /** Tiles of the turrets that have a target but no power. */
  off = new Set<number>();
  /** 0-1: how far the dark era has closed in. */
  gloom = 0;
  /** 0-1: daylight. */
  daylight = 0;
  /** Tiles driven. */
  ground = 0;
  /** Tiles the ground has passed since the last frame, toward smaller x. */
  passed = 0;
  /** Seconds of the battle that passed since the last frame: 0 while it is paused. */
  dt = 0;
  /** Ids of the devices that work right now. */
  working = new Set<number>();
  private wokenBefore = new Set<number>();
  private lampsChanged = 0;

  constructor(
    private readonly play: Play,
    private readonly say: Say,
    /** The painter's, once there is one. */
    public cues: Cues | null = null,
  ) {}

  /** Starts showing another battle, or another moment of it. */
  settle(session: Session): void {
    const board = session.board();
    const { b } = board;
    this.cues?.clear();
    this.monsters.clear();
    this.mounts.clear();
    this.otters.clear();
    this.wallHits.clear();
    this.shells = [];
    this.ghosts = [];
    this.ground = session.ground;
    this.passed = 0;
    this.gloom = b.era.dark ? 1 : 0;
    this.scene.settle(b.leverDown);
    this.wokenBefore = new Set(b.leverDown ? Object.keys(board.map.mount).map(Number) : []);
    this.lampsChanged = b.leverDown ? 1000 : 0;
  }

  centre(session: Session): void {
    const { deck } = session.board().b;
    this.camera.x = deck.x + deck.size / 2;
    // A little above the middle, clear of the panel below.
    this.camera.y = deck.y + deck.size / 2 + 0.25;
  }

  // ---- what happened

  handle(events: readonly GameEvent[], session: Session): void {
    if (events.length === 0) return;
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
          this.cues?.leverPulled(e.down, this.scene.heart);
          if (e.down) this.say('say.lever');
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
            o.fired = 0;
            o.aim = angle;
            o.aimed = 1.4;
          } else {
            const m = this.mountView(e.shooter);
            m.angle = angle;
            m.kick = 1;
            m.fired = 0;
            m.shots++;
            m.target = e.target;
            m.aim = to;
            m.held = 0.8;
          }
          this.cues?.shot(from, to, byHand, e.hit);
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
          m.fired = 0;
          m.shots++;
          this.shells.push({ x0: from.x, y0: from.y, x: to.x, y: to.y, start: e.tick, land: e.land });
          this.cues?.shellFired(from, to);
          this.play('mortar', from);
          break;
        }
        case 'shell.landed': {
          const at = { x: e.x + 0.5, y: e.y + 0.5 };
          this.shells = this.shells.filter((s) => s.land > e.tick);
          this.cues?.shellLanded(at);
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
          this.cues?.monsterDied(e.id, cfg.raids.monster, at, m ? Math.atan2(m.ky, m.kx) : 0);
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
          this.cues?.wallStruck(at, dx, dy, e.crowd);
          this.play('wallHit', wall, e.crowd / cfg.push.cap);
          break;
        }
        case 'structure.wrecked': {
          const at = middle(e.tile);
          this.wallHits.delete(e.tile);
          this.mounts.delete(e.tile);
          this.cues?.wrecked(at, board.map.mount[String(e.tile)]?.def ?? board.map.base[String(e.tile)]?.def ?? '');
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
            this.cues?.otterFell({ x: o.x + 0.5, y: o.y + 0.5 });
            this.play('otterDown', { x: o.x + 0.5, y: o.y + 0.5 });
            this.say('say.down', { name: o.name }, true);
          }
          break;
        }
        case 'otter.geared':
          this.play('gear');
          break;
        case 'job.done':
          this.cues?.built(middle(e.tile));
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
          this.cues?.made(at);
          this.play('work', at);
          break;
        }
        case 'travel.changed':
          this.say(`say.${e.phase}`);
          if (e.phase === 'moving') this.cues?.drivesOff();
          if (e.phase === 'moving' || e.phase === 'folding') this.play(e.phase === 'moving' ? 'power' : 'leverUp');
          else this.play(e.phase === 'anchored' ? 'leverDown' : 'leverUp');
          if (e.phase === 'anchored') this.cues?.anchored([b.deck.x - 0.8, b.deck.x + b.deck.size + 0.8].flatMap((x) => [b.deck.y - 0.8, b.deck.y + b.deck.size + 0.8].map((y) => ({ x, y }))));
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
          if (isBound(b.travel, true) && fuelPlan(board, session.sky).advice === null) this.say('say.warning', { hours: cfg.era.warningHours }, true);
          break;
        case 'era.dark':
          this.ghosts = e.swallowed.map((at, i) => ({ x: at.x + 0.5, y: at.y + 0.5, id: i, angle: i * 2.4, age: 0 }));
          this.say(e.swallowed.length > 0 ? 'say.darkTakes' : 'say.dark', {}, true);
          this.play('collapse');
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

  private monsterView(id: number, at: Spot): MonsterView {
    let v = this.monsters.get(id);
    if (!v) {
      v = { x: at.x + 0.5, y: at.y + 0.5, angle: Math.random() * TAU, snap: 0, flash: 0, kx: 0, ky: 0, blink: Math.random() * 6, beat: 0, walked: Math.random() * 9, act: 'stand', want: 0, thrown: [0, 0], left: 0, every: 0 };
      this.monsters.set(id, v);
    }
    return v;
  }

  mountView(tile: number): MountView {
    let v = this.mounts.get(tile);
    if (!v) {
      v = { angle: NaN, kick: 0, fired: 1000, shots: 0, target: -1, aim: null, held: 0 };
      this.mounts.set(tile, v);
    }
    return v;
  }

  otterView(id: number): OtterView {
    let v = this.otters.get(id);
    if (!v) {
      v = { angle: Math.PI / 2, kick: 0, fired: 1000, hurt: 0, aim: null, aimed: 0, walked: 0 };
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
    this.now += still ? 0 : real;
    this.grid = { width: d.width, height: d.height, blocks: d.sight };
    this.dt = dt;
    this.passed = session.ground - this.ground;
    this.ground = session.ground;
    const near = (from: number, to: number): number => (from < to ? Math.min(to, from + real / 2) : Math.max(to, from - real / 2));
    this.gloom = near(this.gloom, b.era.dark ? 1 : 0);
    this.daylight = b.era.dark ? 0 : dayShare(session.sky.hour);
    for (const g of this.ghosts) g.age += still ? 0 : real;
    this.ghosts = this.ghosts.filter((g) => g.age < GHOST_SECONDS);
    const { aiming } = b;
    this.off = new Set(Object.keys(aiming).filter((key) => (aiming[key]?.onSince ?? 0) < 0).map(Number));
    const { tick } = session.world.clock;
    this.shells = this.shells.filter((s) => s.land > tick);
    this.working = new Set(b.objects.filter((o) => objectDef(cfg, o).device && deviceStatus(board, o) === 'working').map((o) => o.id));
    this.scene.refresh(board, this.grid);
    this.scene.update(still ? 0 : real);
    this.leverSounds();

    const places = new Map<string, StrikePlace>(b.places.map((p) => [p.id, p]));
    const alive = new Set<number>();
    for (const m of b.monsters) {
      const at = session.spot('monster', m.id);
      if (!at) continue;
      alive.add(m.id);
      const v = this.monsterView(m.id, at);
      const def = cfg.monsters[m.def];
      let ox = 0;
      let oy = 0;
      let want = v.angle;
      const place = m.place === '' ? undefined : places.get(m.place);
      const fade = Math.exp(-11 * dt);
      v.kx *= fade;
      v.ky *= fade;
      v.flash = Math.max(0, v.flash - dt * 9);
      v.beat = 0;
      v.act = m.cost > 0 ? 'walk' : 'stand';
      v.every = 0;
      let throwX = 0;
      let throwY = 0;
      if (m.cost > 0) v.walked += dt;
      if (place && def && (m.role === 'strike' || m.role === 'push')) {
        const wx = (place.wall % d.width) - (place.tile % d.width);
        const wy = Math.floor(place.wall / d.width) - Math.floor(place.tile / d.width);
        const row = m.role === 'strike' ? 0 : m.slot < (cfg.push.rows[0] ?? 0) ? 1 : 2;
        const beat = heave((place.due - tick) / config.tickRate, def.strikeSeconds, row * 0.055);
        v.beat = beat;
        v.act = row === 0 ? 'strike' : 'push';
        // The pushers lean on the ones in front of them and tremble with the strain.
        const lean = row === 0 ? 0.08 : 0.12;
        const strain = row === 0 ? 0 : 0.022 * Math.sin(this.now * 31 + m.id * 2.1);
        const far = lean + beat * (row === 0 ? 0.24 : 0.15);
        v.left = (place.due - tick) / config.tickRate + row * 0.055;
        v.every = def.strikeSeconds;
        ox = wx * far + wy * strain;
        oy = wy * far + wx * strain;
        throwX = ox - wx * lean;
        throwY = oy - wy * lean;
        want = Math.atan2(wy, wx);
      } else if (m.role === 'otter' && def) {
        const o = b.otters.find((x) => x.id === m.target);
        if (o) {
          const a = Math.atan2(o.y - m.y, o.x - m.x);
          const beat = heave((m.due - tick) / config.tickRate, def.strikeSeconds, 0);
          v.beat = beat;
          v.act = 'strike';
          v.left = (m.due - tick) / config.tickRate;
          v.every = def.strikeSeconds;
          ox = Math.cos(a) * (0.1 + beat * 0.25);
          oy = Math.sin(a) * (0.1 + beat * 0.25);
          throwX = Math.cos(a) * beat * 0.25;
          throwY = Math.sin(a) * beat * 0.25;
          want = a;
        }
      } else if (m.cost > 0) {
        want = Math.atan2(m.toY - m.y, m.toX - m.x);
      }
      v.x = at.x + 0.5 + ox + v.kx;
      v.y = at.y + 0.5 + oy + v.ky;
      v.thrown = [throwX, throwY];
      v.want = want;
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
      v.fired += dt;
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
          const site = { x: (j.tile % d.width) + 0.5, y: Math.floor(j.tile / d.width) + 0.5 };
          this.cues?.worked(site, { x: o.x + 0.5, y: o.y + 0.5 });
          this.play('work', site);
        }
      } else if (v.aimed > 0) want = v.aim;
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
      v.fired += dt;
      v.kick = Math.max(0, v.kick - dt * (cfg.weapons[mount.def]?.fire === 'arc' ? 2.5 : 9));
      v.held -= dt;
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
      this.cues?.woke({ x, y });
    }
  }
}

/** Daylight at an hour of the day: up between five and seven, down between eighteen and twenty. */
export function dayShare(hour: number): number {
  const k = Math.max(0, Math.min(1, (hour - 5) / 2, (20 - hour) / 2));
  return k * k * (3 - 2 * k);
}

/** 1 = the anchors hold, 0 = folded away. */
export function anchorShare({ b, cfg, config }: Board): number {
  const { phase, left } = b.travel;
  if (phase === 'folding') return Math.min(1, left / (cfg.travel.foldSeconds * config.tickRate));
  if (phase === 'lowering') return Math.max(0, 1 - left / (cfg.travel.lowerSeconds * config.tickRate));
  return phase === 'anchored' ? 1 : 0;
}

/** The item in each filled one of a rack's `places`: each item gets its share, and the smallest amount still shows. */
export function shelfPlaces(board: Board, goods: Goods | undefined, holds: number, places: number): string[] {
  if (!goods) return [];
  const parts = Object.keys(board.cfg.items)
    .filter((item) => (goods[item] ?? 0) > 0)
    .map((item) => ({ item, count: Math.max(1, Math.round((places * (goods[item] ?? 0) * (board.cfg.items[item]?.volume ?? 1)) / holds)) }));
  while (parts.reduce((sum, p) => sum + p.count, 0) > places) parts.reduce((most, p) => (p.count > most.count ? p : most)).count--;
  return parts.flatMap((p) => Array<string>(p.count).fill(p.item));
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

export function wrap(a: number): number {
  return a - TAU * Math.round(a / TAU);
}

export function turn(from: number, to: number, step: number): number {
  const off = wrap(to - from);
  return Math.abs(off) <= step ? to : from + Math.sign(off) * step;
}

/** How an otter is to be drawn, whoever draws it. */
export interface OtterPicture {
  x: number;
  y: number;
  angle: number;
  gear: boolean;
  down: boolean;
  /** Lies in a bed. */
  lying: boolean;
  asleep: boolean;
  walking: boolean;
  working: boolean;
  swapping: boolean;
  load: { item: string; share: number } | null;
}

export function otterPicture(session: Session, board: Board, show: Show, o: Otter): OtterPicture | null {
  const at = session.spot('otter', o.id);
  if (!at) return null;
  const { b, cfg, d } = board;
  const lying = o.resting > 0 || o.asleep;
  const bed = lying ? b.objects.find((x) => objectDef(cfg, x).bed && d.objectOn[o.y * d.width + o.x] === x.id) : undefined;
  return {
    x: at.x + 0.5,
    y: at.y + 0.5,
    angle: bed ? (bed.turned ? Math.PI : -Math.PI / 2) : show.otterView(o.id).angle,
    gear: o.outfit === 'gear',
    down: o.down,
    lying,
    asleep: o.asleep,
    walking: o.cost > 0,
    working: (o.job >= 0 || o.device >= 0) && o.cost === 0,
    swapping: o.swapping > 0,
    load: o.carry ? { item: o.carry.item, share: (o.carry.amount * (cfg.items[o.carry.item]?.volume ?? 1)) / cfg.goods.carryVolume } : null,
  };
}
