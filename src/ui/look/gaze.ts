/**
 * The dark era's shallow gaze (docs/ART_DIRECTION.md, 3.4): the dark lies still for long; then a long, sharp, curved
 * sheen slides over a part of it and is gone. How often and how near follows how the machine moves: at full speed
 * rarely and far off, while it slows down every few seconds, and while it stands more and more often and closing in
 * round the hull, until the time it may stand has run out. The fuel plays no part.
 */
import * as THREE from 'three';
import { shared } from './gl/lit';
import { hash2, lerp, smoothstep } from './noise';
import { GAZE } from './tiers';

interface Sheen {
  age: number;
  life: number;
  seed: number;
  /** Which way from the hull, and how far from its middle. */
  angle: number;
  away: number;
}

export interface Pace {
  /** 0 = stands, 1 = full speed. */
  speed: number;
  /** While it stands in the dark: the share of the time it may stand that is left, 0-1. */
  left: number;
}

/** Seconds from one sheen to the next, `r` = 0-1 by chance. */
export function pause({ speed, left }: Pace, r: number): number {
  const [from, to] = GAZE.every.full;
  const [slowFrom, slowTo] = GAZE.every.slow;
  if (speed <= 0) return lerp(GAZE.every.last, GAZE.every.stands, left) * (0.8 + 0.4 * r);
  return lerp(lerp(slowFrom, from, speed), lerp(slowTo, to, speed), r);
}
/** Tiles from the hull's edge at which it passes. */
export const distance = ({ speed, left }: Pace, r: number): number => (speed <= 0 ? lerp(GAZE.near.last, GAZE.near.stands, left) : lerp(GAZE.near.slow, GAZE.near.full, speed)) + 3 * r * Math.max(speed, left);

export class Gaze {
  private sheens: Sheen[] = [];
  /** How far the wait for the next one has got, 0-1: a change of pace shows at once, not after the old wait. */
  private wait = 0;
  private seeds = 1;

  /** `dt` = seconds of the picture's time; `box` = around the hull. */
  update(dt: number, on: boolean, pace: Pace, box: { x: number; y: number; w: number; h: number }, calm: boolean): void {
    if (!on) {
      this.sheens = [];
      this.wait = 0.5;
    } else {
      this.wait += dt / pause(pace, hash2(this.seeds, 1, 91));
      if (this.wait >= 1) {
        this.wait = 0;
        const seed = this.seeds++;
        // Never twice from the same side.
        const angle = seed * 2.399 + hash2(seed, 2, 91);
        const edge = 1 / Math.hypot((2 * Math.cos(angle)) / box.w, (2 * Math.sin(angle)) / box.h);
        this.sheens.push({ age: 0, life: lerp(1.5, 2.6, Math.max(pace.speed, pace.left)), seed, angle, away: edge + distance(pace, hash2(seed, 3, 91)) });
        if (this.sheens.length > 4) this.sheens.shift();
      }
    }
    for (const s of this.sheens) s.age += dt;
    this.sheens = this.sheens.filter((s) => s.age < s.life);
    shared.uGazeN.value = this.sheens.length;
    this.sheens.forEach((s, i) => {
      const k = s.age / s.life;
      const way = hash2(s.seed, 4, 91) < 0.5 ? 1 : -1;
      // The middle of its circle lies behind the hull: it bends round the machine, but less than a ring would.
      const back = 5 + 9 * hash2(s.seed, 5, 91);
      const cx = box.x + box.w / 2 - Math.cos(s.angle) * back;
      const cy = box.y + box.h / 2 - Math.sin(s.angle) * back;
      (shared.uGazeA.value[i] as THREE.Vector4).set(cx, cy, back + s.away - 2.2 * k, 0.4);
      (shared.uGazeB.value[i] as THREE.Vector4).set(s.angle + way * lerp(-0.42, 0.42, k), 0.62, GAZE.strength * (calm ? 0.5 : 1) * smoothstep(0, 0.25, k) * (1 - smoothstep(0.55, 1, k)), 0.9 * way);
    });
    shared.uGazeCol.value.set(GAZE.color.r, GAZE.color.g, GAZE.color.b);
  }
}
