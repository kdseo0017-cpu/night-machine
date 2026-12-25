/**
 * What happens round the place where a great beam touches the ground: the first ring of dust, slag that spits, monsters
 * that fall to ash, brush and rubble that catch fire before it arrives, and the wall of black smoke that stays behind.
 * All of it follows from when and where; nothing is made anew for a picture. All numbers [Claude, for testing].
 */
import { GROUND_Y } from '../dims';
import type { Vec3 } from '../gl/geo';
import { hash2, smoothstep } from '../noise';
import type { Burst, Strokes } from '../strokes';

const TAU = Math.PI * 2;
const SOOT: Vec3 = [0.05, 0.045, 0.042];
/** The smoke over the line: a little paler, or the glow under it would not show at night. */
const REEK: Vec3 = [0.3, 0.26, 0.235];
const ASH: Vec3 = [0.2, 0.19, 0.185];
const DUST: Vec3 = [0.5, 0.42, 0.33];
const FLAKES: Burst = { out: [0.5, 3], up: [1.2, 4.2], size: [0.05, 0.14], life: 2.4, hot: 0.55, glow: 0.45, color: [0.05, 0.048, 0.046], tone: [0.6, 1.6], from: 0.3 };
const SLAG: Burst = { out: [1.6, 7.5], up: [2.2, 6.8], size: [0.05, 0.19], life: 1.5, hot: 1, glow: 1.25, color: [0.06, 0.05, 0.045], tone: [0.7, 1.4], from: 0.35 };
/** What is left where a monster stood. */
const HEAP: Burst = { out: [0.02, 0.5], up: [0.1, 0.7], size: [0.1, 0.26], life: 400, hot: 0, color: [0.23, 0.22, 0.215], tone: [0.5, 1.3], from: 0.12 };
const STONES: Burst = { out: [1.5, 6.5], up: [2.5, 7], size: [0.07, 0.3], life: 2.6, hot: 0.35, glow: 0.8, color: [0.3, 0.22, 0.15], tone: [0.5, 1.2], from: 0.5 };
const ROOM = { ash: 64, wall: 72, fires: 36 };
const LAST = { ash: 2.4, wall: 8.5, fire: 4.2 };

interface Mark { x: number; y: number; at: number; angle: number; k: number }
const none = (n: number): Mark[] => Array.from({ length: n }, () => ({ x: 0, y: 0, at: -1e9, angle: 0, k: 0 }));

export class Scorch {
  private readonly ashes = none(ROOM.ash);
  private readonly wall = none(ROOM.wall);
  private readonly fires = none(ROOM.fires);
  private readonly next = { ash: 0, wall: 0, fires: 0 };
  private readonly hit: Mark = { x: 0, y: 0, at: -1e9, angle: 0, k: 0 };
  private readonly spot: Mark = { x: 0, y: 0, at: -1e9, angle: 0, k: 0 };

  clear(): void {
    for (const list of [this.ashes, this.wall, this.fires]) for (const m of list) m.at = -1e9;
    this.hit.at = this.spot.at = -1e9;
  }

  private set(m: Mark, now: number, x: number, y: number, angle = 0, k = 1): void {
    m.x = x;
    m.y = y;
    m.at = now;
    m.angle = angle;
    m.k = k;
  }
  /** The first touch. */
  strike(now: number, x: number, y: number): void {
    this.set(this.hit, now, x, y);
  }
  /** Where it touches now, and which way it throws what it melts: back over where it has been. */
  touch(now: number, x: number, y: number, angle: number, k: number): void {
    this.set(this.spot, now, x, y, angle, k);
    const last = this.wall[(this.next.wall + ROOM.wall - 1) % ROOM.wall] as Mark;
    if (now - last.at < 5 && Math.hypot(last.x - x, last.y - y) < 0.42) return;
    this.set(this.wall[this.next.wall] as Mark, now, x, y, angle, k);
    this.next.wall = (this.next.wall + 1) % ROOM.wall;
  }
  /** Something here takes fire. */
  kindle(now: number, x: number, y: number, k: number): void {
    this.set(this.fires[this.next.fires] as Mark, now, x, y, 0, k);
    this.next.fires = (this.next.fires + 1) % ROOM.fires;
  }
  /** What stood here is ash; `angle` = which way it is blown. */
  ash(now: number, x: number, y: number, angle: number): void {
    this.set(this.ashes[this.next.ash] as Mark, now, x, y, angle);
    this.next.ash = (this.next.ash + 1) % ROOM.ash;
  }

  draw(b: Strokes, now: number, calm: boolean): void {
    b.from(true);
    const y0 = GROUND_Y;
    // The first touch: the ground bursts, and a ring of dust runs outward.
    const a = now - this.hit.at;
    if (a >= 0 && a < 3) {
      const { x, y } = this.hit;
      for (let i = 0; i < 46; i++) b.fragment(x, y0 + 0.1, y, y0, 71, i, a, STONES);
      const far = 5.2 * (1 - Math.exp(-2.6 * a)), k = a / 3;
      for (let i = 0; i < 40; i++) {
        const r = ((i + hash2(i, 1, 41)) / 40) * TAU, d = far * (0.82 + 0.25 * hash2(i, 2, 41));
        b.smoke(x + Math.cos(r) * d, y0 + 0.25 + k * 0.7 * hash2(i, 5, 41), y + Math.sin(r) * d, 0.5 + 1.5 * k, DUST, 1, 0.5 * smoothstep(0, 0.06, k) * (1 - k) ** 1.6, i, i * 3.1, 0.5);
      }
    }
    // While it burns: slag spits, dust is driven out along the ground.
    const { spot } = this;
    if (now - spot.at < 0.1) {
      const slag = 42, stone = Math.floor(now * slag);
      for (let i = 0; i < slag * SLAG.life; i++) b.fragment(spot.x, y0 + 0.12, spot.y, y0, 5, (stone - i) % 4096, now - (stone - i) / slag, SLAG, { angle: spot.angle, spread: 1.5 });
      const rate = 110, spark = Math.floor(now * rate);
      for (let i = 0; i < 80; i++) {
        const n = spark - i, h = (q: number): number => hash2(n * 7 + q, 2, 83);
        b.spark(spot.x + (h(1) - 0.5) * 0.5, y0 + 0.1, spot.y + (h(2) - 0.5) * 0.5, spot.angle + (h(3) - 0.5) * 1.7, 3 + h(4) * 9, 1.5 + h(5) * 6, now - n / rate, 0.25 + h(6) * 0.45, y0, 0.055, 14, 8.6, 3.8);
      }
      const puffs = 34, first = Math.floor(now * puffs);
      for (let i = 0; i < 26; i++) {
        const n = first - i, age = now - n / puffs, t = age / 0.76;
        if (t >= 1) continue;
        const r = hash2(n, 3, 43) * TAU, d = 0.4 + 3 * (1 - Math.exp(-2.4 * age));
        b.smoke(spot.x + Math.cos(r) * d, y0 + 0.16 + t * 0.4, spot.y + Math.sin(r) * d, 0.3 + t * 0.9, DUST, 1, 0.34 * spot.k * Math.min(1, t * 8) * (1 - t), n % 7, n % 97, 0.4);
      }
    }
    // Black smoke that stands along the line, lit from below by what glows; embers climb in it.
    for (let i = 0; i < ROOM.wall; i++) {
      const w = this.wall[i] as Mark, age = now - w.at;
      if (age > 4 && age < 200 && i % 2 === 0) {
        // Long after, a thin smoke here and there.
        const u = (age * 0.21 + hash2(i, 1, 47)) % 1;
        b.smoke(w.x + u * 0.8, y0 + 0.15 + u * 1.5, w.y - u * 0.5, 0.25 + 0.8 * u, REEK, 1, 0.26 * smoothstep(4, 8, age) * Math.min(1, u * 6) * (1 - u), i, i * 3, 0.8);
      }
      if (age > LAST.wall) continue;
      for (let j = 0; j < 5; j++) {
        const h = (q: number): number => hash2(j * 9 + q, i, 47);
        const t = (age - 0.12 - j * 0.42) / (2.6 + 2.6 * h(1));
        if (t <= 0 || t >= 1) continue;
        const up = 0.2 + 2.1 * t ** 0.8 * (0.7 + 0.6 * h(2));
        b.smoke(w.x + (h(3) - 0.5) * 0.7 + t * 0.9, y0 + up, w.y + (h(4) - 0.5) * 0.7 - t * 0.5, 0.6 + 1.7 * t, REEK, 1 - 0.6 * t, 0.8 * smoothstep(0, 0.12, t) * (1 - t) ** 1.2, h(5) * 6, h(6) * 90, 0.8);
      }
      for (let j = 0; j < 6; j++) {
        const h = (q: number): number => hash2(j * 9 + q, i, 53);
        const life = 1.5 + h(1) * 1.6, t = (age - 0.2 - j * 1.05 * h(2)) / life;
        if (t <= 0 || t >= 1) continue;
        const c = (1 - t) * (calm ? 1.2 : 1.8), s = Math.sin(t * 9 + h(3) * 6) * 0.14;
        b.disc(w.x + (h(4) - 0.5) * 0.8 + s + t * 0.8, y0 + 0.2 + t * 2.4, w.y + (h(5) - 0.5) * 0.8 - t * 0.5, 0.13 + 0.05 * h(6), c * 4, c * 1.3, c * 0.26);
      }
    }
    for (let i = 0; i < ROOM.fires; i++) {
      const f = this.fires[i] as Mark, age = now - f.at;
      if (age < 0 || age > LAST.fire) continue;
      const k = f.k * smoothstep(0, 0.25, age) * (1 - smoothstep(LAST.fire * 0.55, LAST.fire, age));
      for (let j = 0; j < 5; j++) {
        const h = (q: number): number => hash2(j * 9 + q, i, 59);
        const t = (now * (1.5 + h(1)) + h(2)) % 1, s = k * (1 - t);
        b.fire(f.x + (h(3) - 0.5) * 0.34 + t * 0.1, y0 + 0.12 + t * 0.75 * k, f.y + (h(4) - 0.5) * 0.3 - t * 0.12, 0.5 * k * (1 - 0.65 * t), 2.3 * s, 0.62 * s, 0.07 * s, 0.6 * (1 - t), h(5) * 6 + t, h(6) * 50);
      }
      b.smoke(f.x + 0.3, y0 + 1.1, f.y - 0.25, 0.9 * k, SOOT, 1, 0.4 * k, i + age * 0.4, i, 0.3);
    }
    for (let i = 0; i < ROOM.ash; i++) {
      const m = this.ashes[i] as Mark, age = now - m.at;
      if (age < 0 || age > 300) continue;
      for (let j = 0; j < 7; j++) b.fragment(m.x, y0 + 0.12, m.y, y0, i + 131, j, age, HEAP);
      if (age > LAST.ash) continue;
      for (let j = 0; j < 12; j++) b.fragment(m.x, y0 + 0.45, m.y, y0, i + 7, j, age, FLAKES, { angle: m.angle, spread: 1.5 });
      for (let j = 0; j < 7; j++) {
        const h = (q: number): number => hash2(j * 9 + q, i, 61);
        const t = age / (1.1 + 1.2 * h(1));
        if (t >= 1) continue;
        const d = (0.25 + 2.4 * h(2)) * (1 - Math.exp(-1.8 * age)), r = m.angle + (h(3) - 0.5) * 1.1;
        b.smoke(m.x + Math.cos(r) * d + (h(4) - 0.5) * 0.4, y0 + 0.35 + h(5) * 0.4 + t * 0.5, m.y + Math.sin(r) * d + (h(6) - 0.5) * 0.4, 0.3 + 0.75 * t, j < 4 ? SOOT : ASH, 1, 0.85 * (1 - t) ** 1.3, h(7) * 6, h(8) * 80, 0.2);
      }
    }
    b.from(false);
  }
}
