/**
 * Monsters that fall to ash, and what takes fire near a great heat. All of it follows from when and where; nothing is made
 * anew for a picture. All numbers [Claude, for testing].
 */
import { GROUND_Y } from '../dims';
import type { Vec3 } from '../gl/geo';
import { hash2, smoothstep } from '../noise';
import type { Burst, Strokes } from '../strokes';

const SOOT: Vec3 = [0.05, 0.045, 0.042];
const ASH: Vec3 = [0.2, 0.19, 0.185];
const FLAKES: Burst = { out: [0.5, 3], up: [1.2, 4.2], size: [0.05, 0.14], life: 2.4, hot: 0.55, glow: 0.45, color: [0.05, 0.048, 0.046], tone: [0.6, 1.6], from: 0.3 };
/** The same in the great light: the blast takes it with it, low and far; fine and thin, so that no dark cloud beats on the white ground. */
const TORN: Burst = { out: [6, 17], up: [0.6, 3.2], size: [0.04, 0.12], life: 1.1, hot: 0, color: [0.028, 0.027, 0.026], tone: [0.6, 1.5], from: 0.35 };
/** What is left where a monster stood. */
const HEAP: Burst = { out: [0.02, 0.5], up: [0.1, 0.7], size: [0.1, 0.26], life: 400, hot: 0, color: [0.085, 0.078, 0.072], tone: [0.5, 1.3], from: 0.12 };
const ROOM = { ash: 64, fires: 36 };
const LAST = { ash: 2.4, fire: 4.2 };

interface Mark { x: number; y: number; at: number; angle: number; k: number }
const none = (n: number): Mark[] => Array.from({ length: n }, () => ({ x: 0, y: 0, at: -1e9, angle: 0, k: 0 }));

export class Scorch {
  private readonly ashes = none(ROOM.ash);
  private readonly fires = none(ROOM.fires);
  private readonly next = { ash: 0, fires: 0 };

  clear(): void {
    for (const list of [this.ashes, this.fires]) for (const m of list) m.at = -1e9;
  }

  /** The machine drives on: what lies on the ground stays behind. */
  pass(x: number, y: number): void {
    if (x === 0 && y === 0) return;
    for (const list of [this.ashes, this.fires]) for (const m of list) {
      m.x -= x;
      m.y -= y;
    }
  }

  private set(m: Mark, now: number, x: number, y: number, angle = 0, k = 1): void {
    m.x = x;
    m.y = y;
    m.at = now;
    m.angle = angle;
    m.k = k;
  }
  /** Something here takes fire. */
  kindle(now: number, x: number, y: number, k: number): void {
    this.set(this.fires[this.next.fires] as Mark, now, x, y, 0, k);
    this.next.fires = (this.next.fires + 1) % ROOM.fires;
  }
  /** What stood here is ash; `angle` = which way it is blown, `torn` = 1: by the blast itself. */
  ash(now: number, x: number, y: number, angle: number, torn = 0): void {
    this.set(this.ashes[this.next.ash] as Mark, now, x, y, angle, torn);
    this.next.ash = (this.next.ash + 1) % ROOM.ash;
  }

  draw(b: Strokes, now: number): void {
    b.from(true);
    const y0 = GROUND_Y;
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
      for (let j = 0; j < 12; j++) b.fragment(m.x, y0 + 0.45, m.y, y0, i + 7, j, age, m.k > 0 ? TORN : FLAKES, { angle: m.angle, spread: m.k > 0 ? 0.5 : 1.5 });
      for (let j = 0; j < 7; j++) {
        const h = (q: number): number => hash2(j * 9 + q, i, 61);
        const t = age / (m.k > 0 ? 0.45 + 0.4 * h(1) : 1.1 + 1.2 * h(1));
        if (t >= 1) continue;
        const d = m.k > 0 ? (1.5 + 6 * h(2)) * (1 - Math.exp(-3.2 * age)) : (0.25 + 2.4 * h(2)) * (1 - Math.exp(-1.8 * age)), r = m.angle + (h(3) - 0.5) * (m.k > 0 ? 0.4 : 1.1);
        b.smoke(m.x + Math.cos(r) * d + (h(4) - 0.5) * 0.4, y0 + 0.35 + h(5) * 0.4 + t * 0.5, m.y + Math.sin(r) * d + (h(6) - 0.5) * 0.4, 0.3 + 0.75 * t, j < 4 && m.k === 0 ? SOOT : ASH, 1, (m.k > 0 ? 0.3 : 0.85) * (1 - t) ** 1.3, h(7) * 6, h(8) * 80, 0.2);
      }
    }
    b.from(false);
  }
}
