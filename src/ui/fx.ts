/**
 * Short-lived things that only the picture knows: dust, chips, sparks, flashes, tracers, screen shake. Dust and
 * chips are drawn before the light map, so they take the light that falls on them; sparks and flashes shine.
 */
import { castRay, type Grid } from './rays';
import { polygon, type Ctx } from './art';

const TAU = 2 * Math.PI;

interface Puff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  grow: number;
  strength: number;
  color: string;
}

interface Chip {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Height over the ground and its speed: chips fly in arcs and bounce. */
  z: number;
  vz: number;
  angle: number;
  spin: number;
  age: number;
  life: number;
  size: number;
  color: string;
  /** Seconds it glows before it cools down. */
  hot: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
}

/** A ball of fire: shines, swells and cools from white over orange to a dull red. */
interface Fire {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  age: number;
  life: number;
}

/** The thin ring of pressure that runs away from a blast. */
interface Ring {
  x: number;
  y: number;
  r: number;
  age: number;
  life: number;
}

interface Tracer {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  age: number;
  life: number;
  wide: number;
}

export interface Flash {
  x: number;
  y: number;
  r: number;
  /** r, g, b 0-255 */
  color: readonly [number, number, number];
  strength: number;
  age: number;
  life: number;
  /** Casts shadows: worked out once, when it starts. */
  shadows: boolean;
}

interface Mark {
  x: number;
  y: number;
  r: number;
  strength: number;
  turn: number;
}

/** Big flashes allowed in any second (director 2026-12-22). */
export const BIG_FLASHES_PER_SECOND = 3;
const MAX_MARKS = 160;
const MAX_PUFFS = 420;

const MUZZLE: readonly [number, number, number] = [255, 214, 140];
const BLAST: readonly [number, number, number] = [255, 160, 70];

function between(a: number, b: number): number {
  return a + Math.random() * (b - a);
}

function keep<T extends { age: number; life: number }>(list: T[], dt: number): T[] {
  for (const p of list) p.age += dt;
  return list.filter((p) => p.age < p.life);
}

export class Effects {
  calmFlash = false;
  noShake = false;

  puffs: Puff[] = [];
  chips: Chip[] = [];
  sparks: Spark[] = [];
  fires: Fire[] = [];
  rings: Ring[] = [];
  tracers: Tracer[] = [];
  flashes: Flash[] = [];
  marks: Mark[] = [];
  /** 0-1; the shake grows with its square. */
  private trauma = 0;
  private now = 0;
  private bigFlashes: number[] = [];
  private readonly sprites = new Map<string, HTMLCanvasElement>();

  clear(): void {
    this.puffs = [];
    this.chips = [];
    this.sparks = [];
    this.fires = [];
    this.rings = [];
    this.tracers = [];
    this.flashes = [];
    this.marks = [];
    this.trauma = 0;
  }

  /** `dt` = seconds of the picture's time (0 while paused), `real` = seconds of real time. */
  update(dt: number, real: number): void {
    this.now += real;
    this.trauma = Math.max(0, this.trauma - real * 1.5);
    if (dt <= 0) return;
    this.puffs = keep(this.puffs, dt);
    this.chips = keep(this.chips, dt);
    this.sparks = keep(this.sparks, dt);
    this.fires = keep(this.fires, dt);
    this.rings = keep(this.rings, dt);
    this.tracers = keep(this.tracers, dt);
    this.flashes = keep(this.flashes, dt);
    const drag = Math.exp(-3.2 * dt);
    for (const p of this.puffs) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= drag;
      p.vy *= drag;
      p.size += p.grow * dt;
    }
    for (const c of this.chips) {
      c.vz -= 9 * dt;
      c.z += c.vz * dt;
      if (c.z < 0) {
        c.z = 0;
        c.vz = Math.abs(c.vz) > 0.8 ? -c.vz * 0.35 : 0;
        c.vx *= 0.5;
        c.vy *= 0.5;
        c.spin *= 0.4;
      }
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.angle += c.spin * dt;
    }
    for (const f of this.fires) {
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.vx *= Math.exp(-7 * dt);
      f.vy *= Math.exp(-7 * dt);
    }
    for (const s of this.sparks) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= Math.exp(-5 * dt);
      s.vy *= Math.exp(-5 * dt);
    }
  }

  /** The machine has driven by `dx, dy`, and the ground takes along what lies on it; `aboard` tells what does not. */
  drift(dx: number, dy: number, aboard: (x: number, y: number) => boolean): void {
    for (const list of [this.marks, this.puffs, this.chips, this.rings, this.fires] as const) {
      for (const p of list) {
        if (aboard(p.x, p.y)) continue;
        p.x -= dx;
        p.y -= dy;
      }
    }
  }

  shake(amount: number): void {
    if (!this.noShake) this.trauma = Math.min(1, this.trauma + amount);
  }

  /** The screen's offset in pixels. */
  shakeOffset(scale: number): [number, number] {
    if (this.noShake || this.trauma <= 0) return [0, 0];
    const far = this.trauma * this.trauma * scale * 0.32;
    return [Math.sin(this.now * 71) * far, Math.cos(this.now * 83 + 1) * far];
  }

  /** A flash that lights a large part of the screen: at most three a second, the rest only glow. */
  bigFlash(x: number, y: number, r: number, strength: number, life: number, color = BLAST): void {
    this.bigFlashes = this.bigFlashes.filter((at) => this.now - at < 1);
    const allowed = this.bigFlashes.length < BIG_FLASHES_PER_SECOND && !this.calmFlash;
    if (allowed) this.bigFlashes.push(this.now);
    this.flashes.push({ x, y, r: allowed ? r : r * 0.6, color, strength: allowed ? strength : strength * 0.3, age: 0, life: allowed ? life : life * 2, shadows: true });
  }

  dust(x: number, y: number, count: number, size: number, speed: number, strength: number, color = '#a3978a'): void {
    for (let i = 0; i < count && this.puffs.length < MAX_PUFFS; i++) {
      const a = Math.random() * TAU;
      const v = speed * between(0.25, 1);
      this.puffs.push({
        x: x + Math.cos(a) * size * 0.4,
        y: y + Math.sin(a) * size * 0.4,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        age: 0,
        life: between(0.6, 1.5) * (0.7 + size * 0.5),
        size: size * between(0.5, 1),
        grow: size * between(0.5, 1.1),
        strength: strength * between(0.6, 1),
        color,
      });
    }
  }

  spray(x: number, y: number, angle: number, spread: number, count: number, speed: number): void {
    const n = this.calmFlash ? Math.ceil(count / 2) : count;
    for (let i = 0; i < n; i++) {
      const a = angle + (Math.random() - 0.5) * spread;
      const v = speed * between(0.35, 1);
      this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, life: between(0.1, 0.32) });
    }
  }

  break(x: number, y: number, count: number, size: number, speed: number, colors: readonly string[], hot = 0, angle = 0, spread = TAU): void {
    for (let i = 0; i < count; i++) {
      const a = angle + (Math.random() - 0.5) * spread;
      const v = speed * between(0.3, 1);
      this.chips.push({
        x: x + between(-0.2, 0.2),
        y: y + between(-0.2, 0.2),
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        z: between(0, 0.3),
        vz: between(1, 3.2),
        angle: Math.random() * TAU,
        spin: between(-12, 12),
        age: 0,
        life: between(1.2, 3.2),
        size: size * between(0.5, 1.2),
        color: colors[Math.floor(Math.random() * colors.length)] ?? '#444444',
        hot: hot * between(0.5, 1),
      });
    }
  }

  /** A gun fires from (x0, y0) at (x1, y1). `reach` = tiles from the shooter's middle to its muzzle. */
  gunfire(x0: number, y0: number, x1: number, y1: number, reach: number, heavy: boolean, hit: boolean): void {
    const a = Math.atan2(y1 - y0, x1 - x0);
    const mx = x0 + Math.cos(a) * reach;
    const my = y0 + Math.sin(a) * reach;
    // A miss flies past its target.
    const past = hit ? 0 : between(0.7, 1.8);
    const side = hit ? 0 : between(-0.35, 0.35);
    const ex = x1 + Math.cos(a) * past - Math.sin(a) * side;
    const ey = y1 + Math.sin(a) * past + Math.cos(a) * side;
    this.tracers.push({ x0: mx, y0: my, x1: ex, y1: ey, age: 0, life: heavy ? 0.1 : 0.08, wide: heavy ? 1 : 0.6 });
    const calm = this.calmFlash ? 0.35 : 1;
    this.flashes.push({ x: mx, y: my, r: heavy ? 2.1 : 1.4, color: MUZZLE, strength: (heavy ? 0.75 : 0.5) * calm, age: 0, life: this.calmFlash ? 0.14 : 0.07, shadows: false });
    this.dust(mx, my, heavy ? 2 : 1, 0.16, 1.1, 0.22, '#b9b3aa');
    if (hit) {
      this.spray(ex, ey, a + Math.PI, 2.2, heavy ? 5 : 3, 6);
      this.dust(ex, ey, 1, 0.2, 0.8, 0.28);
    } else {
      this.dust(ex, ey, 2, 0.2, 0.7, 0.4);
      this.break(ex, ey, 1, 0.045, 1.4, ['#8c8272']);
    }
  }

  death(x: number, y: number, angle: number, colors: readonly string[]): void {
    this.break(x, y, 9, 0.17, 3.4, colors, 0, angle, 3.6);
    this.dust(x, y, 6, 0.42, 1.3, 0.6, '#3b3734');
    this.mark(x, y, 0.42, 0.4);
  }

  explosion(x: number, y: number, r: number): void {
    this.bigFlash(x, y, r * 4.6, 1.25, 0.42);
    this.shake(0.42);
    this.rings.push({ x, y, r: r * 1.7, age: 0, life: 0.3 });
    this.fires.push({ x, y, vx: 0, vy: 0, size: r * 0.95, age: 0, life: 0.34 });
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + between(-0.3, 0.3);
      const v = between(3, 7);
      this.fires.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, size: r * between(0.32, 0.55), age: 0, life: between(0.38, 0.62) });
    }
    this.spray(x, y, 0, TAU, 34, 17);
    this.break(x, y, 14, 0.12, 5.4, ['#5b5248', '#7a6f61', '#3b362f'], 0.8);
    this.dust(x, y, 16, 0.95, 3.6, 0.62, '#8f8578');
    this.dust(x, y, 7, 0.6, 1.2, 0.7, '#4a4440');
    this.mark(x, y, r * 0.95, 0.75);
  }

  collapse(x: number, y: number): void {
    this.shake(0.75);
    this.dust(x, y, 26, 1.05, 3.3, 0.75, '#b0a89c');
    this.break(x, y, 22, 0.17, 4.2, ['#aeb9c1', '#8c98a1', '#59646d', '#dfe8ed']);
    this.spray(x, y, 0, TAU, 14, 8);
  }

  private mark(x: number, y: number, r: number, strength: number): void {
    this.marks.push({ x, y, r, strength, turn: Math.random() * TAU });
    if (this.marks.length > MAX_MARKS) this.marks.shift();
  }

  // ---- drawing (tile units)

  drawMarks(ctx: Ctx): void {
    for (const m of this.marks) {
      const sprite = this.sprite('#15120f');
      ctx.globalAlpha = m.strength;
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(m.turn);
      ctx.drawImage(sprite, -m.r * 1.15, -m.r * 0.9, m.r * 2.3, m.r * 1.8);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  drawLit(ctx: Ctx): void {
    for (const c of this.chips) {
      const fade = Math.min(1, (c.life - c.age) * 2);
      const r = c.size;
      if (c.z > 0.02) {
        ctx.globalAlpha = 0.25 * fade;
        ctx.fillStyle = '#000000';
        ctx.fillRect(c.x - r * 0.5 + c.z * 0.2, c.y - r * 0.4 + c.z * 0.3, r, r * 0.8);
      }
      ctx.globalAlpha = fade;
      ctx.fillStyle = c.color;
      this.chipShape(ctx, c);
    }
    for (const p of this.puffs) {
      const k = p.age / p.life;
      ctx.globalAlpha = p.strength * Math.min(1, p.age * 14) * (1 - k) * (1 - k * 0.4);
      ctx.drawImage(this.sprite(p.color), p.x - p.size, p.y - p.size, p.size * 2, p.size * 2);
    }
    ctx.globalAlpha = 1;
  }

  private chipShape(ctx: Ctx, c: Chip): void {
    const r = c.size * (1 + c.z * 0.25);
    ctx.save();
    ctx.translate(c.x, c.y - c.z * 0.35);
    ctx.rotate(c.angle);
    polygon(ctx, [-r, -r * 0.4, r * 0.3, -r * 0.8, r, r * 0.3, -r * 0.3, r * 0.7]);
    ctx.fill();
    ctx.restore();
  }

  /** Everything that shines by itself; the caller has set additive blending. */
  drawShining(ctx: Ctx): void {
    const calm = this.calmFlash ? 0.4 : 1;
    for (const f of this.fires) {
      const k = f.age / f.life;
      const size = f.size * (0.45 + 0.75 * Math.sqrt(k));
      for (const [color, share] of [['#fff0c0', 1 - k * 2.6], ['#ff8f2e', 1 - Math.abs(k - 0.3) * 1.7], ['#8f2a10', 1 - Math.abs(k - 0.65) * 2.4]] as const) {
        if (share <= 0) continue;
        ctx.globalAlpha = share * calm * (1 - k * 0.5);
        ctx.drawImage(this.sprite(color), f.x - size, f.y - size, size * 2, size * 2);
      }
    }
    for (const w of this.rings) {
      const k = w.age / w.life;
      ctx.globalAlpha = (1 - k) * 0.5 * calm;
      ctx.strokeStyle = '#ffd9a0';
      ctx.lineWidth = 0.16 * (1 - k) + 0.02;
      ctx.beginPath();
      ctx.arc(w.x, w.y, w.r * (0.25 + 0.75 * Math.sqrt(k)), 0, TAU);
      ctx.stroke();
    }
    for (const c of this.chips) {
      if (c.age >= c.hot) continue;
      const k = c.age / c.hot;
      ctx.globalAlpha = 1 - k;
      ctx.fillStyle = k < 0.3 ? '#ffe9b8' : k < 0.65 ? '#ff9a3c' : '#a82f12';
      this.chipShape(ctx, c);
    }
    ctx.lineCap = 'round';
    for (const s of this.sparks) {
      ctx.globalAlpha = 1 - s.age / s.life;
      ctx.strokeStyle = s.age < s.life * 0.4 ? '#fff0c8' : '#ff9a3c';
      ctx.lineWidth = 0.035;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x - s.vx * 0.03, s.y - s.vy * 0.03);
      ctx.stroke();
    }
    for (const t of this.tracers) {
      const k = t.age / t.life;
      // The bright head runs ahead of a fading tail.
      const head = Math.min(1, k * 2.2 + 0.35);
      const tail = Math.max(0, k * 1.5 - 0.3);
      const x = (at: number): number => t.x0 + (t.x1 - t.x0) * at;
      const y = (at: number): number => t.y0 + (t.y1 - t.y0) * at;
      ctx.globalAlpha = (1 - k) * 0.55;
      ctx.strokeStyle = '#ff9a3c';
      ctx.lineWidth = 0.15 * t.wide;
      ctx.beginPath();
      ctx.moveTo(x(tail), y(tail));
      ctx.lineTo(x(head), y(head));
      ctx.stroke();
      ctx.globalAlpha = 1 - k * 0.6;
      ctx.strokeStyle = '#fff2cf';
      ctx.lineWidth = 0.055 * t.wide;
      ctx.stroke();
      if (t.age < 0.05 && !this.calmFlash) {
        const a = Math.atan2(t.y1 - t.y0, t.x1 - t.x0);
        ctx.save();
        ctx.translate(t.x0, t.y0);
        ctx.rotate(a);
        ctx.globalAlpha = 0.95;
        ctx.fillStyle = '#ffdf9a';
        const r = 0.34 * t.wide;
        polygon(ctx, [-0.05, -0.06, r * 0.45, -r * 0.55, r * 0.5, -0.07, r * 1.9, 0, r * 0.5, 0.07, r * 0.45, r * 0.55, -0.05, 0.06]);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }

  private sprite(color: string): HTMLCanvasElement {
    let s = this.sprites.get(color);
    if (s) return s;
    s = document.createElement('canvas');
    s.width = s.height = 64;
    const g = s.getContext('2d');
    if (g) {
      const fill = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      fill.addColorStop(0, color);
      fill.addColorStop(0.45, `${color}b0`);
      fill.addColorStop(1, `${color}00`);
      g.fillStyle = fill;
      g.fillRect(0, 0, 64, 64);
    }
    this.sprites.set(color, s);
    return s;
  }
}

/**
 * The point of a turret's tile that its searchlight shines from: the middle, or the corner with a clear line to
 * the target, a hair outside the tile, as in the sight rule.
 */
export function lampPoint(grid: Grid, tile: number, tx: number, ty: number): [number, number] {
  const x = (tile % grid.width) + 0.5;
  const y = Math.floor(tile / grid.width) + 0.5;
  let best: [number, number] = [x, y];
  let bestShort = Infinity;
  for (const [cx, cy] of [[0, 0], [-0.51, -0.51], [0.51, -0.51], [-0.51, 0.51], [0.51, 0.51]] as const) {
    const px = x + cx;
    const py = y + cy;
    const far = Math.hypot(tx - px, ty - py) || 1;
    const short = far - castRay(grid, px, py, (tx - px) / far, (ty - py) / far, far, tile);
    if (short < bestShort - 1e-3) {
      best = [px, py];
      bestShort = short;
    }
  }
  return best;
}
