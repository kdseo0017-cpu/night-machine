/** Shapes. Everything is drawn in tile units: the caller has scaled the canvas so that 1 is one tile. */
import type { MarkingId } from '../config';
import type { Coat } from '../sim/battle/crew';
import { darker, FUR_COLORS, PALE } from './coats';
import { scatter } from './noise';
import { itemLook, lookOf, type Gesture, type ItemLook, type Look } from './looks';


export type Ctx = CanvasRenderingContext2D;

const TAU = 2 * Math.PI;
/** The one bevel of every settler object, in tiles (docs/ART_DIRECTION.md). */
const BEVEL = 0.07;

export function polygon(ctx: Ctx, points: readonly number[]): void {
  ctx.beginPath();
  for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i] as number, points[i + 1] as number);
  ctx.closePath();
}

export function disc(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
}

function round(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
}

/** A block with thick bevelled edges: light from the top left. */
function block(ctx: Ctx, x: number, y: number, w: number, h: number, face: string, light: string, dark: string, bevel = BEVEL): void {
  const b = Math.min(bevel, 0.3 * Math.min(w, h));
  round(ctx, x, y, w, h, b * 0.8);
  ctx.fillStyle = dark;
  ctx.fill();
  ctx.fillStyle = light;
  polygon(ctx, [x + b * 0.4, y + b * 0.4, x + w - b * 0.4, y + b * 0.4, x + w - b, y + b, x + b, y + b, x + b, y + h - b, x + b * 0.4, y + h - b * 0.4]);
  ctx.fill();
  ctx.fillStyle = face;
  ctx.fillRect(x + b, y + b, w - 2 * b, h - 2 * b);
}

function shadow(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  round(ctx, x + 0.04, y + 0.07, w, h, 0.1);
  ctx.fill();
}

// ---- ground and rocks

/** Pixels per tile and side in tiles of the repeating ground picture. */
const GROUND_PX = 48;
const GROUND_SIDE = 20;

function groundTile(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = GROUND_PX * GROUND_SIDE;
  const g = canvas.getContext('2d') as Ctx;
  g.scale(GROUND_PX, GROUND_PX);
  g.fillStyle = '#756a5c';
  g.fillRect(0, 0, GROUND_SIDE, GROUND_SIDE);
  const rand = scatter(77);
  /** Draws at every wrap of the picture, so that its edges meet. */
  const everywhere = (x: number, y: number, reach: number, draw: () => void): void => {
    for (const dx of [-GROUND_SIDE, 0, GROUND_SIDE]) {
      for (const dy of [-GROUND_SIDE, 0, GROUND_SIDE]) {
        if (x + dx < -reach || y + dy < -reach || x + dx > GROUND_SIDE + reach || y + dy > GROUND_SIDE + reach) continue;
        g.save();
        g.translate(x + dx, y + dy);
        draw();
        g.restore();
      }
    }
  };
  const lump = (sides: number, r: number): number[] => {
    const out: number[] = [];
    const turn = rand() * TAU;
    for (let i = 0; i < sides; i++) {
      const a = turn + (i / sides) * TAU;
      const far = r * (0.6 + 0.55 * rand());
      out.push(Math.cos(a) * far, Math.sin(a) * far);
    }
    return out;
  };
  for (let i = 0; i < 90; i++) {
    const shape = lump(7, 0.8 + rand() * 2.2);
    const shade = ['#7d7263', '#6b6155', '#81776a', '#665d52'][Math.floor(rand() * 4)] as string;
    everywhere(rand() * GROUND_SIDE, rand() * GROUND_SIDE, 4, () => {
      g.globalAlpha = 0.5;
      g.fillStyle = shade;
      polygon(g, shape);
      g.fill();
    });
  }
  for (let i = 0; i < 46; i++) {
    const tufts = Array.from({ length: 4 + Math.floor(rand() * 5) }, () => ({ x: (rand() - 0.5) * 1.3, y: (rand() - 0.5) * 1.1, shape: lump(5, 0.1 + rand() * 0.2), tone: rand() }));
    everywhere(rand() * GROUND_SIDE, rand() * GROUND_SIDE, 2, () => {
      for (const c of tufts) {
        g.save();
        g.translate(c.x, c.y);
        g.fillStyle = c.tone < 0.5 ? '#6c6d4b' : '#797955';
        polygon(g, c.shape);
        g.fill();
        g.restore();
      }
    });
  }
  for (let i = 0; i < 160; i++) {
    const shape = lump(5, 0.05 + rand() * 0.09);
    everywhere(rand() * GROUND_SIDE, rand() * GROUND_SIDE, 1, () => {
      g.fillStyle = 'rgba(30,24,18,0.45)';
      g.save();
      g.translate(0.03, 0.04);
      polygon(g, shape);
      g.fill();
      g.restore();
      g.fillStyle = '#938979';
      polygon(g, shape);
      g.fill();
    });
  }
  return canvas;
}

/** The ground at the size it has on screen, so that a frame only copies pixels. */
export class Ground {
  private readonly source = groundTile();
  private readonly scaled = document.createElement('canvas');
  private pattern: CanvasPattern | null = null;
  private scale = 0;

  /** Fills the canvas; its transform makes one unit a tile. `x, y` = tiles the machine has driven east and south. */
  draw(ctx: Ctx, x: number, y: number): void {
    const { a: scale, e, f } = ctx.getTransform();
    const { width, height } = ctx.canvas;
    const side = Math.max(1, Math.round(GROUND_SIDE * scale));
    if (scale !== this.scale) {
      this.scale = scale;
      this.scaled.width = this.scaled.height = side;
      const g = this.scaled.getContext('2d') as Ctx;
      g.imageSmoothingQuality = 'high';
      g.drawImage(this.source, 0, 0, side, side);
      this.pattern = ctx.createPattern(this.scaled, 'repeat');
    }
    const at = (from: number, driven: number): number => (Math.round(from - (driven % GROUND_SIDE) * scale) % side) - side;
    const left = at(e, x);
    const top = at(f, y);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, left, top);
    ctx.fillStyle = this.pattern ?? '#756a5c';
    ctx.fillRect(-left, -top, width, height);
    ctx.restore();
  }
}

/** A picture that is drawn once and copied until its key or its size on screen changes. */
export class Baked {
  private readonly canvas = document.createElement('canvas');
  private key = '';

  /** `paint` draws in tiles around (x, y), `w` × `h` tiles with `edge` tiles to spare on each side. */
  draw(ctx: Ctx, key: string, x: number, y: number, w: number, h: number, edge: number, paint: (g: Ctx) => void): void {
    const { a: scale, e, f } = ctx.getTransform();
    const full = `${key}|${scale}`;
    const { canvas } = this;
    if (full !== this.key) {
      this.key = full;
      canvas.width = Math.ceil((w + 2 * edge) * scale);
      canvas.height = Math.ceil((h + 2 * edge) * scale);
      const g = canvas.getContext('2d') as Ctx;
      g.setTransform(scale, 0, 0, scale, (edge - x) * scale, (edge - y) * scale);
      paint(g);
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(canvas, Math.round(e + (x - edge) * scale), Math.round(f + (y - edge) * scale));
    ctx.restore();
  }
}

export function drawRockShadow(ctx: Ctx, x: number, y: number): void {
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  polygon(ctx, [x - 0.02, y + 0.1, x + 1.05, y + 0.02, x + 1.24, y + 0.6, x + 1.1, y + 1.25, x + 0.3, y + 1.2]);
  ctx.fill();
}

/** What is left to see of a field of shale that is dry. [Claude, for testing] */
export const DRY = 0.1;

/** One tile of a shale field: flat dark ground in thin plates. `seed` belongs to the tile of ground. */
export function drawField(ctx: Ctx, x: number, y: number, seed: number, look: Look, left = 1): void {
  const rand = scatter(seed);
  ctx.save();
  // The ground shows through more and more; a last trace stays.
  ctx.globalAlpha = DRY + (1 - DRY) * left;
  ctx.fillStyle = look.face;
  ctx.fillRect(x - 0.01 * left, y - 0.01 * left, 1 + 0.02 * left, 1 + 0.02 * left);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = [look.dark, look.light, look.accent][i] as string;
    ctx.fillRect(x + rand() * 0.55, y + 0.1 + 0.3 * i + rand() * 0.15, 0.25 + rand() * 0.35, i === 2 ? 0.03 : 0.07);
  }
  ctx.restore();
}

/** One tile of a vein, flush with the ground: a dark flat patch with the ore in bright streaks, the fewer the less is `left`. */
export function drawVein(ctx: Ctx, x: number, y: number, seed: number, look: Look, left: number): void {
  const rand = scatter(seed);
  const rim: number[] = [];
  for (const [cx, cy] of [[0, 0], [0.5, -0.04], [1, 0], [1.04, 0.5], [1, 1], [0.5, 1.04], [0, 1], [-0.04, 0.5]] as const) rim.push(x + cx + (rand() - 0.5) * 0.18, y + cy + (rand() - 0.5) * 0.18);
  ctx.fillStyle = look.dark;
  polygon(ctx, rim);
  ctx.fill();
  ctx.lineCap = 'round';
  const streaks = Math.max(1, Math.ceil(4 * left));
  for (let i = 0; i < streaks; i++) {
    const sx = x + 0.12 + rand() * 0.3;
    const sy = y + 0.17 + 0.22 * i + (rand() - 0.5) * 0.08;
    const [mx, my, ex, ey] = [sx + 0.22, sy + (rand() - 0.5) * 0.16, sx + 0.46, sy + (rand() - 0.5) * 0.2];
    for (const [color, wide] of [[look.face, 0.17], [look.accent, 0.08]] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = wide;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(mx, my);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }
  }
}

/** Blocks of ore on one tile of a great lode, and crumbs on the floor of the trench. [Claude, for testing] */
const LODE = { blocks: 9, crumbs: 5 };

/** One tile of a great lode: blocks of iron, close together in rust red earth; where they are dug out, a trench with crumbs. */
export function drawLode(ctx: Ctx, x: number, y: number, seed: number, look: Look, left: number): void {
  const rand = scatter(seed);
  const rim: number[] = [];
  for (const [cx, cy] of [[0, 0], [0.5, -0.08], [1, 0], [1.08, 0.5], [1, 1], [0.5, 1.08], [0, 1], [-0.08, 0.5]] as const) rim.push(x + cx + (rand() - 0.5) * 0.24, y + cy + (rand() - 0.5) * 0.24);
  ctx.fillStyle = look.dark;
  polygon(ctx, rim);
  ctx.fill();
  if (left < 1) {
    ctx.fillStyle = `rgba(20,13,9,${(0.55 * (1 - left)).toFixed(2)})`;
    ctx.fillRect(x, y, 1, 1);
  }
  const shown = Math.ceil(LODE.blocks * left);
  for (let i = 0; i < LODE.blocks; i++) {
    const [cx, cy] = [x + 0.17 + 0.33 * (i % 3) + (rand() - 0.5) * 0.16, y + 0.17 + 0.33 * Math.floor(i / 3) + (rand() - 0.5) * 0.16];
    const [r, turn, steel] = [0.15 + 0.08 * rand(), rand() * Math.PI, rand() < 0.5];
    // They go here and there, not row by row.
    if ((i * 5 + 2) % LODE.blocks >= shown) continue;
    const at = (k: number, far: number): [number, number] => [cx + Math.cos(turn + (k * Math.PI) / 2.5) * r * far, cy + Math.sin(turn + (k * Math.PI) / 2.5) * r * far];
    ctx.fillStyle = steel ? look.face : look.accent;
    polygon(ctx, [0, 1, 2, 3, 4].flatMap((k) => at(k, k % 2 ? 1 : 1.2)));
    ctx.fill();
    ctx.fillStyle = steel ? look.light : 'rgba(255,190,150,0.18)';
    polygon(ctx, [...at(2.4, 1), ...at(3.2, 1), ...at(3.1, 0.35)]);
    ctx.fill();
  }
  for (let i = 0; i < LODE.crumbs * (1 - left); i++) {
    ctx.fillStyle = i % 2 ? look.accent : look.face;
    ctx.fillRect(x + 0.1 + rand() * 0.75, y + 0.1 + rand() * 0.75, 0.07, 0.06);
  }
}

/** One tile of tall rock: broken, angular, matte. It fills its tile, since the whole tile blocks. `left` = the share not dug yet. */
export function drawRock(ctx: Ctx, x: number, y: number, seed: number, look: Look, left = 1): void {
  if (left < 1) {
    // What has been dug at lies lower and in its own rubble.
    ctx.save();
    ctx.translate(x + 0.5, y + 0.5);
    ctx.scale(0.62 + 0.38 * left, 0.62 + 0.38 * left);
    drawRock(ctx, -0.5, -0.5, seed, look);
    ctx.restore();
    return;
  }
  const rand = scatter(seed);
  const rim: number[] = [];
  for (const [cx, cy] of [[0, 0], [0.5, -0.03], [1, 0], [1.03, 0.5], [1, 1], [0.5, 1.03], [0, 1], [-0.03, 0.5]] as const) {
    rim.push(x + cx + (rand() - 0.5) * 0.16, y + cy + (rand() - 0.5) * 0.16);
  }
  const px = x + 0.35 + rand() * 0.2;
  const py = y + 0.3 + rand() * 0.2;
  const shades = [look.light, look.light, look.face, look.dark, look.dark, look.accent, look.face, look.light];
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    ctx.fillStyle = shades[i] as string;
    polygon(ctx, [rim[2 * i] as number, rim[2 * i + 1] as number, rim[2 * j] as number, rim[2 * j + 1] as number, px, py]);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(20,18,15,0.5)';
  ctx.lineWidth = 0.025;
  polygon(ctx, rim);
  ctx.stroke();
}

/**
 * The derrick on the hull, seen from above, before its tile of wall. `out` = the way out from the hull, `down` 0-1 = how
 * far it is let down, `turn` = how far its beam has gone, in strokes.
 */
export function drawDerrick(ctx: Ctx, x: number, y: number, out: readonly [number, number], down: number, turn: number, look: Look): void {
  ctx.save();
  ctx.translate(x + 0.5 - out[0] * 0.5, y + 0.5 - out[1] * 0.5);
  ctx.rotate(Math.atan2(out[1], out[0]));
  // From here on the hull lies to the left and the ground to the right. Lifted, it is folded against the wall.
  const far = 0.3 + 0.66 * down;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.fillRect(0.06, -0.42, far + 0.1, 1);
  if (down > 0.05) {
    ctx.fillStyle = '#14141a';
    disc(ctx, far - 0.24, 0, 0.26 * down);
    ctx.fill();
  }
  ctx.strokeStyle = look.dark;
  ctx.lineWidth = 0.13;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const side of [-1, 1]) {
    ctx.moveTo(0, side * 0.46);
    ctx.lineTo(far, side * 0.34);
  }
  ctx.moveTo(far, -0.34);
  ctx.lineTo(far, 0.34);
  ctx.stroke();
  ctx.strokeStyle = look.face;
  ctx.lineWidth = 0.07;
  ctx.stroke();
  // The beam goes out and in over the hole.
  const beat = 0.5 - 0.5 * Math.cos(turn * TAU);
  const head = 0.16 + (far - 0.3) * (0.4 + 0.6 * beat);
  ctx.fillStyle = look.dark;
  ctx.fillRect(0, -0.11, head, 0.22);
  ctx.fillStyle = look.light;
  ctx.fillRect(0, -0.07, head, 0.14);
  ctx.fillStyle = look.accent;
  disc(ctx, head, 0, 0.16 + 0.04 * beat);
  ctx.fill();
  ctx.fillStyle = look.dark;
  disc(ctx, head, 0, 0.07);
  ctx.fill();
  ctx.restore();
}

// ---- the base

export function drawFloor(ctx: Ctx, x: number, y: number): void {
  ctx.fillStyle = (x + y) % 2 === 0 ? '#9b9488' : '#948d81';
  ctx.fillRect(x, y, 1.01, 1.01);
  ctx.fillStyle = 'rgba(255,255,255,0.13)';
  ctx.fillRect(x + 0.03, y + 0.03, 0.94, 0.035);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(x, y + 0.965, 1, 0.035);
  ctx.fillRect(x + 0.965, y, 0.035, 1);
}

/** Crack stage of a wall, 0 (whole) to 4 (about to fall). */
export function crackStage(damage: number, hp: number): number {
  const share = hp > 0 ? damage / hp : 0;
  return share <= 0.02 ? 0 : share < 0.25 ? 1 : share < 0.5 ? 2 : share < 0.75 ? 3 : 4;
}

function drawCracks(ctx: Ctx, x: number, y: number, seed: number, stage: number): void {
  const rand = scatter(seed * 7 + 3);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < stage * 2; i++) {
    let a = rand() * TAU;
    let px = x + 0.5 + Math.cos(a) * 0.46;
    let py = y + 0.5 + Math.sin(a) * 0.46;
    a += Math.PI + (rand() - 0.5) * 0.9;
    const path: number[] = [px, py];
    const joints = 2 + Math.floor(rand() * 3);
    for (let k = 0; k < joints; k++) {
      a += (rand() - 0.5) * 1.5;
      const far = 0.1 + rand() * 0.13;
      px = Math.max(x + 0.04, Math.min(x + 0.96, px + Math.cos(a) * far));
      py = Math.max(y + 0.04, Math.min(y + 0.96, py + Math.sin(a) * far));
      path.push(px, py);
    }
    ctx.beginPath();
    for (let k = 0; k < path.length; k += 2) ctx.lineTo(path[k] as number, path[k + 1] as number);
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 0.05 + stage * 0.012;
    ctx.stroke();
    ctx.strokeStyle = '#15181b';
    ctx.lineWidth = 0.028 + stage * 0.012;
    ctx.stroke();
  }
  // Late stages lose pieces of their edge.
  for (let i = 0; i < (stage - 2) * 3; i++) {
    const a = rand() * TAU;
    const r = 0.07 + rand() * 0.09;
    const cx = x + 0.5 + Math.max(-0.5, Math.min(0.5, Math.cos(a) * 0.7));
    const cy = y + 0.5 + Math.max(-0.5, Math.min(0.5, Math.sin(a) * 0.7));
    ctx.fillStyle = '#20242a';
    polygon(ctx, [cx - r, cy - r * 0.3, cx + r * 0.2, cy - r, cx + r, cy + r * 0.2, cx - r * 0.1, cy + r]);
    ctx.fill();
  }
}

/** The two thin iron bands of a bound wall or door, lengthwise: `at` = how far down each lies. */
function bands(ctx: Ctx, x: number, y: number, at: readonly number[], upright: boolean): void {
  ctx.fillStyle = '#34363a';
  for (const k of at) {
    if (upright) ctx.fillRect(x + k, y, 0.07, 1);
    else ctx.fillRect(x, y + k, 1, 0.07);
  }
}

/** The bars of cast concrete that stick out of its wreck, bent and rusty. */
function bars(ctx: Ctx, x: number, y: number, seed: number): void {
  const rand = scatter(seed * 29 + 3);
  ctx.strokeStyle = '#8f4f2c';
  ctx.lineWidth = 0.045;
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const sx = x + 0.2 + 0.25 * i + rand() * 0.1;
    const sy = y + 0.6 + rand() * 0.2;
    const mx = sx + (rand() - 0.5) * 0.25;
    const my = sy - 0.25 - rand() * 0.15;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(mx, my);
    ctx.lineTo(mx + (rand() < 0.5 ? -0.18 : 0.18), my - 0.06 - rand() * 0.08);
    ctx.stroke();
  }
}

export function drawWall(ctx: Ctx, x: number, y: number, look: Look, seed: number, stage: number, upright = false): void {
  block(ctx, x, y, 1, 1, look.face, look.light, look.dark, look.finish === 'cast' ? 0.04 : 0.11);
  if (look.finish === 'bound') bands(ctx, x, y, [0.25, 0.68], upright);
  else if (look.finish !== 'cast') {
    ctx.strokeStyle = look.accent;
    ctx.lineWidth = 0.035;
    ctx.strokeRect(x + 0.26, y + 0.26, 0.48, 0.48);
  }
  if (stage > 0) drawCracks(ctx, x, y, seed, stage);
}

export function drawDoor(ctx: Ctx, x: number, y: number, look: Look, seed: number, stage: number, open: boolean, upright: boolean, locked: boolean): void {
  ctx.save();
  ctx.translate(x + 0.5, y + 0.5);
  if (upright) ctx.rotate(Math.PI / 2);
  const slide = open ? 0.4 : 0;
  ctx.fillStyle = '#4c5358';
  ctx.fillRect(-0.5, -0.3, 1, 0.6);
  for (const at of [-0.5 - slide, slide]) {
    block(ctx, at, -0.24, 0.5, 0.48, look.face, look.light, look.dark, look.finish === 'cast' ? 0.03 : BEVEL);
    if (look.finish !== 'bound') continue;
    ctx.fillStyle = '#34363a';
    for (const k of [-0.14, 0.08]) ctx.fillRect(at, k, 0.5, 0.06);
  }
  ctx.fillStyle = '#59646d';
  ctx.fillRect(-0.5, -0.34, 0.1, 0.68);
  ctx.fillRect(0.4, -0.34, 0.1, 0.68);
  if (locked) {
    ctx.fillStyle = '#ff5a4c';
    ctx.fillRect(-0.07, -0.07, 0.14, 0.14);
  }
  ctx.restore();
  if (stage > 0) drawCracks(ctx, x, y, seed, stage);
}

/** A door that was torn down: the sill, the stumps of its frame, and its two leaves, bent and out of their rail. */
export function drawFallenDoor(ctx: Ctx, x: number, y: number, look: Look, upright: boolean): void {
  ctx.save();
  ctx.translate(x + 0.5, y + 0.5);
  if (upright) ctx.rotate(Math.PI / 2);
  ctx.fillStyle = '#4c5358';
  ctx.fillRect(-0.5, -0.3, 1, 0.6);
  ctx.fillStyle = '#59646d';
  polygon(ctx, [-0.5, -0.34, -0.4, -0.3, -0.36, 0.1, -0.42, 0.34, -0.5, 0.3]);
  ctx.fill();
  polygon(ctx, [0.5, -0.2, 0.42, -0.16, 0.38, 0.2, 0.5, 0.34]);
  ctx.fill();
  const leaf = (at: number, down: number, turn: number, points: number[]): void => {
    ctx.save();
    ctx.translate(at, down);
    ctx.rotate(turn);
    ctx.fillStyle = 'rgba(20,18,16,0.5)';
    polygon(ctx, points.map((v) => v + 0.04));
    ctx.fill();
    ctx.fillStyle = look.face;
    ctx.strokeStyle = look.dark;
    ctx.lineWidth = 0.035;
    polygon(ctx, points);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = look.light;
    ctx.fillRect(-0.15, -0.03, 0.3, 0.06);
    ctx.restore();
  };
  leaf(0.14, 0.1, 0.5, [-0.2, -0.36, 0.18, -0.4, 0.24, 0.02, 0.16, 0.38, -0.24, 0.32, -0.16, 0]);
  leaf(-0.22, -0.12, -0.35, [-0.2, -0.2, 0.2, -0.26, 0.24, 0.12, 0.02, 0.24, -0.2, 0.16]);
  ctx.restore();
  if (look.finish === 'cast') bars(ctx, x, y, 1);
}

/** What is left of a wall or a turret: rubble anyone can walk over. */
export function drawRubble(ctx: Ctx, x: number, y: number, seed: number, look: Look): void {
  const rand = scatter(seed * 13 + 1);
  ctx.fillStyle = 'rgba(20,18,16,0.55)';
  ctx.beginPath();
  ctx.ellipse(x + 0.5, y + 0.5, 0.56, 0.5, 0, 0, TAU);
  ctx.fill();
  for (let i = 0; i < 13; i++) {
    const r = 0.06 + rand() * 0.13;
    const cx = x + 0.08 + rand() * 0.84;
    const cy = y + 0.08 + rand() * 0.84;
    const a = rand() * TAU;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a);
    ctx.fillStyle = look.dark;
    polygon(ctx, [-r, -r * 0.6, r * 0.5, -r, r, r * 0.4, -r * 0.2, r]);
    ctx.fill();
    ctx.fillStyle = rand() < 0.5 ? look.face : look.accent;
    polygon(ctx, [-r * 0.8, -r * 0.6, r * 0.4, -r * 0.9, r * 0.7, r * 0.2, -r * 0.3, r * 0.6]);
    ctx.fill();
    ctx.restore();
  }
  if (look.finish === 'cast') bars(ctx, x, y, seed);
}

/** A gun or mortar on its wall. `raise` 0-1: folded down to fully awake. `kick` 0-1: recoil. */
/** `x`, `y` = its middle, `size` = how many tiles it is wide. */
export function drawMount(ctx: Ctx, x: number, y: number, size: number, look: Look, angle: number, raise: number, kick: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  disc(ctx, 0.05, 0.08, 0.42);
  ctx.fill();
  ctx.fillStyle = look.dark;
  disc(ctx, 0, 0, 0.4);
  ctx.fill();
  ctx.fillStyle = '#7d878e';
  disc(ctx, 0, 0, 0.33);
  ctx.fill();
  ctx.rotate(angle);
  const out = 0.35 + 0.65 * raise;
  if (look.shape === 'tube') {
    const back = -kick * 0.16;
    ctx.fillStyle = look.dark;
    round(ctx, -0.34 + back, -0.28, 0.72, 0.56, 0.1);
    ctx.fill();
    ctx.fillStyle = look.face;
    round(ctx, -0.3 + back, -0.24, 0.62, 0.48, 0.08);
    ctx.fill();
    ctx.fillStyle = look.light;
    ctx.fillRect(-0.24 + back, -0.21, 0.5, 0.06);
    ctx.fillStyle = look.dark;
    disc(ctx, 0.12 * out + back, 0, 0.2);
    ctx.fill();
    ctx.fillStyle = '#0d0f0c';
    disc(ctx, 0.12 * out + back, 0, 0.13);
    ctx.fill();
  } else if (look.shape === 'jet') {
    // A low broad housing with a sloped front, the fuel bottle across its back, a short thick nozzle.
    ctx.fillStyle = look.dark;
    ctx.fillRect(0.1, -0.1, 0.42 * out, 0.2);
    ctx.fillStyle = '#9aa5ac';
    ctx.fillRect(0.1 + 0.2 * out, -0.115, 0.07, 0.23);
    ctx.fillStyle = look.dark;
    polygon(ctx, [-0.35, -0.33, 0.06, -0.41, 0.3, -0.43, 0.3, 0.43, 0.06, 0.41, -0.35, 0.33]);
    ctx.fill();
    ctx.fillStyle = look.face;
    polygon(ctx, [-0.32, -0.3, 0.06, -0.375, 0.27, -0.395, 0.27, -0.14, 0.06, -0.14, 0.06, 0.14, 0.27, 0.14, 0.27, 0.395, 0.06, 0.375, -0.32, 0.3]);
    ctx.fill();
    ctx.fillStyle = look.light;
    round(ctx, -0.29, -0.27, 0.17, 0.54, 0.07);
    ctx.fill();
  } else {
    const back = -kick * 0.17;
    ctx.fillStyle = look.dark;
    ctx.fillRect(0.05 + back, -0.13, 0.62 * out, 0.1);
    ctx.fillRect(0.05 + back, 0.03, 0.62 * out, 0.1);
    ctx.fillStyle = '#9aa5ac';
    ctx.fillRect(0.05 + back, -0.13, 0.62 * out, 0.035);
    ctx.fillRect(0.05 + back, 0.03, 0.62 * out, 0.035);
    ctx.fillStyle = look.dark;
    round(ctx, -0.3 + back * 0.5, -0.25, 0.54, 0.5, 0.12);
    ctx.fill();
    ctx.fillStyle = look.face;
    round(ctx, -0.27 + back * 0.5, -0.22, 0.47, 0.42, 0.1);
    ctx.fill();
    ctx.fillStyle = look.light;
    ctx.fillRect(-0.2 + back * 0.5, -0.19, 0.32, 0.05);
  }
  ctx.fillStyle = raise > 0.5 ? look.accent : '#5b4a3a';
  ctx.fillRect(-0.22, -0.05, 0.13, 0.1);
  ctx.restore();
}

/** A jet of burning fuel in the plain picture: lumps that run out along it, swell and darken. */
export function drawJet(ctx: Ctx, x: number, y: number, angle: number, now: number, reach: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const lumps = 26;
  for (let i = lumps - 1; i >= 0; i--) {
    const u = (i + ((now * 7) % 1)) / lumps;
    const id = i - Math.floor(now * 7);
    const side = (0.5 * Math.sin(id * 2.4) + 0.5 * Math.sin(id * 5.1)) * 0.55 * u;
    const r = 0.07 + 0.42 * u;
    ctx.globalAlpha = 0.75 * (1 - u) ** 0.7;
    ctx.fillStyle = u < 0.18 ? '#fff2cf' : u < 0.45 ? '#ffc04d' : u < 0.75 ? '#ff8420' : '#a8451a';
    disc(ctx, 0.5 + u * (reach - 0.5), side, r);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

/** What a shelf or a device shows of its state. */
export interface ObjectPose {
  /** Shelves: the item in each of the places that are filled, in order. */
  filled?: readonly string[];
  /** Devices: works right now, and the picture's own time for its movement. */
  works?: boolean;
  now?: number;
  /** Devices: share of the tray that is full, and what is in it. */
  tray?: number;
  item?: string;
  /** Tanks: how full, 0-1. */
  level?: number;
  /** Firing steps: the sides on which the row goes on. */
  joined?: Sides;
}

export type Sides = Record<'left' | 'right' | 'up' | 'down', boolean>;

/** On which sides of a tile the same thing goes on. */
export function sidesIn(tiles: ReadonlySet<number>, tile: number, width: number): Sides {
  return { left: tiles.has(tile - 1), right: tiles.has(tile + 1), up: tiles.has(tile - width), down: tiles.has(tile + width) };
}

/** Furniture, racks, steps, devices and the heart. w and h are its size on the deck after turning. */
export function drawObject(ctx: Ctx, x: number, y: number, w: number, h: number, look: Look, pose: ObjectPose = {}): void {
  const p = 0.06;
  switch (look.shape) {
    case 'step': {
      // A row along the wall is one long step: its treads run on from tile to tile.
      const { left = false, right = false, up = false, down = false } = pose.joined ?? {};
      const gap = (on: boolean): number => (on ? 0 : 0.08);
      const [l, u] = [gap(left), gap(up)];
      const [sw, sh] = [1 - l - gap(right), 1 - u - gap(down)];
      shadow(ctx, x + l, y + u, sw, sh);
      block(ctx, x + l, y + u, sw, sh, look.face, look.light, look.dark);
      ctx.fillStyle = look.face;
      if (left) ctx.fillRect(x, y + u + BEVEL, BEVEL, sh - 2 * BEVEL);
      if (right) ctx.fillRect(x + 1 - BEVEL, y + u + BEVEL, BEVEL, sh - 2 * BEVEL);
      if (up) ctx.fillRect(x + l + BEVEL, y, sw - 2 * BEVEL, BEVEL);
      if (down) ctx.fillRect(x + l + BEVEL, y + 1 - BEVEL, sw - 2 * BEVEL, BEVEL);
      ctx.fillStyle = look.accent;
      const along = (up || down) && !(left || right);
      const [from, to] = along ? [up ? 0 : 0.2, down ? 1 : 0.8] : [left ? 0 : 0.2, right ? 1 : 0.8];
      for (const k of [0.27, 0.46, 0.65]) {
        if (along) ctx.fillRect(x + k, y + from, 0.07, to - from);
        else ctx.fillRect(x + from, y + k, to - from, 0.07);
      }
      return;
    }
    case 'rack': {
      shadow(ctx, x + p, y + 0.14, w - 2 * p, h - 0.28);
      block(ctx, x + p, y + 0.14, w - 2 * p, h - 0.28, look.face, look.light, look.dark);
      const long = Math.max(w, h);
      for (let i = 0; i < long; i++) {
        const cx = x + (w >= h ? i + 0.5 : 0.5);
        const cy = y + (w >= h ? 0.5 : i + 0.5);
        ctx.fillStyle = look.dark;
        round(ctx, cx - 0.27, cy - 0.23, 0.54, 0.46, 0.1);
        ctx.fill();
        ctx.fillStyle = '#4b5a45';
        disc(ctx, cx - 0.08, cy, 0.15);
        ctx.fill();
        ctx.fillStyle = look.accent;
        ctx.fillRect(cx + 0.1, cy - 0.17, 0.07, 0.34);
      }
      return;
    }
    case 'shelf': {
      drawShelf(ctx, x, y, w, h, look, pose.filled ?? []);
      return;
    }
    case 'heart': {
      const cx = x + w / 2;
      const cy = y + h / 2;
      shadow(ctx, x + 0.05, y + 0.05, w - 0.1, h - 0.1);
      block(ctx, x + 0.05, y + 0.05, w - 0.1, h - 0.1, look.face, look.light, look.dark, 0.12);
      ctx.fillStyle = look.dark;
      disc(ctx, cx, cy, w * 0.39);
      ctx.fill();
      ctx.fillStyle = '#a2abb2';
      for (let i = 0; i < 8; i++) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate((i / 8) * TAU + TAU / 16);
        ctx.fillRect(w * 0.25, -0.13, w * 0.16, 0.26);
        ctx.restore();
      }
      ctx.fillStyle = '#5a2c10';
      disc(ctx, cx, cy, w * 0.24);
      ctx.fill();
      return;
    }
    case 'bed': {
      const upright = h >= w;
      shadow(ctx, x + p, y + p, w - 2 * p, h - 2 * p);
      block(ctx, x + p, y + p, w - 2 * p, h - 2 * p, look.dark, '#918f8b', '#3d3d3c');
      ctx.fillStyle = look.light;
      if (upright) round(ctx, x + 0.18, y + 0.16, 0.64, 0.42, 0.12);
      else round(ctx, x + 0.16, y + 0.18, 0.42, 0.64, 0.12);
      ctx.fill();
      ctx.fillStyle = look.face;
      if (upright) round(ctx, x + 0.14, y + 0.66, 0.72, h - 0.82, 0.12);
      else round(ctx, x + 0.66, y + 0.14, w - 0.82, 0.72, 0.12);
      ctx.fill();
      ctx.fillStyle = look.accent;
      if (upright) ctx.fillRect(x + 0.14, y + 0.7, 0.72, 0.14);
      else ctx.fillRect(x + 0.7, y + 0.14, 0.14, 0.72);
      return;
    }
    case 'tank': {
      drawTank(ctx, x, y, w, h, look, pose);
      return;
    }
    case 'furnace':
    case 'bench':
    case 'desk':
    case 'stove': {
      drawDevice(ctx, x, y, w, h, look, pose);
      return;
    }
    case 'board': {
      // A slab with a ring of hollows, and pebbles in some of them.
      shadow(ctx, x + 0.12, y + 0.12, w - 0.24, h - 0.24);
      block(ctx, x + 0.12, y + 0.12, w - 0.24, h - 0.24, look.face, look.light, look.dark);
      for (let i = 0; i < 9; i++) {
        ctx.fillStyle = i % 4 === 1 ? look.accent : i % 4 === 2 ? look.light : look.dark;
        disc(ctx, x + 0.3 + (i % 3) * 0.2, y + 0.3 + Math.floor(i / 3) * 0.2, 0.06);
        ctx.fill();
      }
      return;
    }
    default: {
      shadow(ctx, x + p, y + p, w - 2 * p, h - 2 * p);
      block(ctx, x + p, y + p, w - 2 * p, h - 2 * p, look.face, look.light, look.dark);
      ctx.fillStyle = look.accent;
      round(ctx, x + 0.2, y + 0.2, 0.42, 0.3, 0.05);
      ctx.fill();
    }
  }
}

/** A fuel tank: a drum on its side, with a gauge along it that shows how full it is. */
function drawTank(ctx: Ctx, x: number, y: number, w: number, h: number, look: Look, pose: ObjectPose): void {
  const p = 0.08;
  shadow(ctx, x + p, y + p, w - 2 * p, h - 2 * p);
  round(ctx, x + p, y + p, w - 2 * p, h - 2 * p, 0.34);
  ctx.fillStyle = look.dark;
  ctx.fill();
  round(ctx, x + p + 0.05, y + p + 0.05, w - 2 * p - 0.1, h - 2 * p - 0.1, 0.3);
  ctx.fillStyle = look.face;
  ctx.fill();
  const wide = w >= h;
  const long = Math.max(w, h);
  ctx.fillStyle = look.light;
  if (wide) ctx.fillRect(x + 0.36, y + 0.18, w - 0.72, 0.07);
  else ctx.fillRect(x + 0.18, y + 0.36, 0.07, h - 0.72);
  ctx.fillStyle = look.dark;
  for (const k of [0.3, long - 0.36]) {
    if (wide) ctx.fillRect(x + k, y + p, 0.06, h - 2 * p);
    else ctx.fillRect(x + p, y + k, w - 2 * p, 0.06);
  }
  // The gauge fills from left to right, or from the bottom up.
  const room = long - 1;
  const full = room * Math.max(0, Math.min(1, pose.level ?? 0));
  ctx.fillStyle = '#17140f';
  if (wide) ctx.fillRect(x + 0.47, y + 0.42, room + 0.06, 0.26);
  else ctx.fillRect(x + 0.42, y + 0.47, 0.26, room + 0.06);
  ctx.fillStyle = look.accent;
  if (wide) ctx.fillRect(x + 0.5, y + 0.45, full, 0.2);
  else ctx.fillRect(x + 0.45, y + 0.5 + room - full, 0.2, full);
}

/** A device: its body, the part that moves while it works, and a tray that shows what waits to be fetched. */
function drawDevice(ctx: Ctx, x: number, y: number, w: number, h: number, look: Look, pose: ObjectPose): void {
  const p = 0.05;
  const time = pose.now ?? 0;
  shadow(ctx, x + p, y + p, w - 2 * p, h - 2 * p);
  block(ctx, x + p, y + p, w - 2 * p, h - 2 * p, look.face, look.light, look.dark, 0.09);
  const cx = x + 0.5;
  const cy = y + 0.5;
  if (look.shape === 'furnace') {
    ctx.fillStyle = look.dark;
    round(ctx, x + 0.2, y + 0.18, 0.6, 0.52, 0.16);
    ctx.fill();
    const heat = pose.works ? 0.75 + 0.25 * Math.sin(time * 7.3) : 0.12;
    ctx.globalAlpha = heat;
    ctx.fillStyle = look.accent;
    round(ctx, x + 0.27, y + 0.25, 0.46, 0.38, 0.12);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = look.dark;
    for (const k of [0.38, 0.5, 0.62]) ctx.fillRect(x + k - 0.02, y + 0.24, 0.04, 0.4);
  } else if (look.shape === 'bench') {
    // A vice, a lamp and the part that is being made.
    ctx.fillStyle = look.dark;
    round(ctx, x + 0.18, y + 0.3, 0.26, 0.4, 0.05);
    ctx.fill();
    ctx.fillStyle = look.light;
    ctx.fillRect(x + 0.22, y + 0.46, 0.18, 0.08);
    ctx.fillStyle = look.accent;
    ctx.globalAlpha = pose.works ? 0.7 + 0.3 * Math.sin(time * 11) : 0.45;
    disc(ctx, x + 0.7, y + 0.5, 0.16);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = look.dark;
    disc(ctx, x + 0.7, y + 0.5, 0.07);
    ctx.fill();
  } else if (look.shape === 'desk') {
    // A drawing on one side and a screen on the other, which lights up while somebody works at it.
    ctx.fillStyle = '#e9efe6';
    ctx.fillRect(x + 0.16, y + 0.2, 0.68, 0.6);
    ctx.strokeStyle = look.face;
    ctx.lineWidth = 0.04;
    ctx.strokeRect(x + 0.28, y + 0.34, 0.26, 0.3);
    ctx.beginPath();
    ctx.moveTo(x + 0.54, y + 0.5);
    ctx.lineTo(x + 0.76, y + 0.5);
    ctx.stroke();
    const [sx, sy] = w >= h ? [x + 1.18, y + 0.2] : [x + 0.18, y + 1.18];
    ctx.fillStyle = look.dark;
    round(ctx, sx, sy, 0.64, 0.56, 0.06);
    ctx.fill();
    ctx.globalAlpha = pose.works ? 0.75 + 0.25 * Math.sin(time * 5) : 0.25;
    ctx.fillStyle = look.accent;
    ctx.fillRect(sx + 0.07, sy + 0.07, 0.5, 0.42);
    ctx.globalAlpha = 1;
    return;
  } else if (look.shape === 'stove') {
    // A pot over the fire, and steam while something cooks.
    ctx.fillStyle = pose.works ? look.accent : '#2a2e33';
    ctx.globalAlpha = pose.works ? 0.75 + 0.25 * Math.sin(time * 9) : 1;
    disc(ctx, cx, cy, 0.34);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = look.dark;
    disc(ctx, cx, cy, 0.27);
    ctx.fill();
    ctx.fillRect(cx - 0.38, cy - 0.04, 0.76, 0.08);
    ctx.fillStyle = pose.works && pose.item ? itemLook(pose.item).face : '#5b636b';
    disc(ctx, cx, cy, 0.2);
    ctx.fill();
    for (let i = 0; pose.works && i < 3; i++) {
      const up = (time * 0.5 + i / 3) % 1;
      ctx.globalAlpha = 0.35 * (1 - up);
      ctx.fillStyle = '#ffffff';
      disc(ctx, cx + 0.12 * Math.sin(time * 2 + i * 2.1), cy - 0.5 * up, 0.06 + 0.08 * up);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  // The tray: fills from left to right.
  const wide = w >= h;
  const tx = wide && w > 1 ? x + 1.14 : x + 0.16;
  const ty = wide && w > 1 ? y + 0.22 : h > 1 ? y + 1.2 : y + 0.64;
  const tw = 0.68;
  const th = h > 1 || w > 1 ? 0.5 : 0.2;
  ctx.fillStyle = '#17140f';
  ctx.fillRect(tx, ty, tw, th);
  const tray = Math.max(0, Math.min(1, pose.tray ?? 0));
  if (tray > 0 && pose.item) {
    const item = itemLook(pose.item);
    ctx.fillStyle = item.face;
    ctx.fillRect(tx + 0.03, ty + 0.03, (tw - 0.06) * tray, th - 0.06);
    ctx.fillStyle = item.light;
    ctx.fillRect(tx + 0.03, ty + 0.03, (tw - 0.06) * tray, 0.05);
  }
}

/** A bed of earth. `grown` 0-1 = how far the crop is, -1 = not sown yet. Ripe caps have a bright rim. `lamp` = the light over it is on or off; null = it needs none. */
export function drawCrop(ctx: Ctx, x: number, y: number, seed: number, grown: number, item: ItemLook, lamp: boolean | null = null): void {
  bedOf(ctx, x, y, seed, grown, item);
  if (lamp === null) return;
  if (lamp) {
    ctx.fillStyle = 'rgba(255, 120, 220, 0.16)';
    ctx.fillRect(x + 0.05, y + 0.05, 0.9, 0.9);
  }
  ctx.fillStyle = lamp ? '#ffb3ec' : '#15181c';
  ctx.fillRect(x + 0.1, y + 0.03, 0.8, 0.09);
}

function bedOf(ctx: Ctx, x: number, y: number, seed: number, grown: number, item: ItemLook): void {
  ctx.fillStyle = '#2b2119';
  round(ctx, x + 0.05, y + 0.05, 0.9, 0.9, 0.1);
  ctx.fill();
  ctx.strokeStyle = '#5a4633';
  ctx.lineWidth = 0.05;
  ctx.stroke();
  ctx.fillStyle = '#3f3125';
  for (const k of [0.2, 0.44, 0.68]) ctx.fillRect(x + 0.14, y + k, 0.72, 0.12);
  if (grown < 0) return;
  const rand = scatter(seed * 31 + 7);
  for (let i = 0; i < 6; i++) {
    const cx = x + 0.24 + 0.26 * (i % 3) + (rand() - 0.5) * 0.1;
    const cy = y + 0.32 + 0.36 * Math.floor(i / 3) + (rand() - 0.5) * 0.08;
    const r = 0.035 + 0.095 * grown;
    ctx.fillStyle = item.dark;
    disc(ctx, cx, cy + r * 0.35, r * 1.05);
    ctx.fill();
    ctx.fillStyle = item.face;
    disc(ctx, cx, cy, r);
    ctx.fill();
    ctx.fillStyle = item.light;
    disc(ctx, cx - r * 0.25, cy - r * 0.3, r * (grown >= 1 ? 0.55 : 0.3));
    ctx.fill();
  }
}

/** A short canister with a lighter cap, standing, its middle at x, y; `size` = its height in tiles. */
function drawCanister(ctx: Ctx, x: number, y: number, look: ItemLook, size: number): void {
  const w = size * 0.7;
  block(ctx, x - w / 2, y - size * 0.25, w, size * 0.75, look.face, look.light, look.dark, size * 0.1);
  ctx.fillStyle = look.dark;
  ctx.fillRect(x - w * 0.3, y - size * 0.5, w * 0.6, size * 0.27);
  ctx.fillStyle = look.light;
  ctx.fillRect(x - w * 0.22, y - size * 0.46, w * 0.44, size * 0.2);
}

/** A few lumps or bars of one item. `amount` 0-1 = how large the heap is. */
export function drawGoods(ctx: Ctx, x: number, y: number, item: string, amount: number, seed: number): void {
  const thing = lookOf(item);
  if (thing.shape === 'gun' || thing.shape === 'tube' || thing.shape === 'jet') {
    // A finished part lies there as what it will be, a little smaller.
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(0.62, 0.62);
    drawMount(ctx, 0, 0, 1, thing, -0.6, 0, 0);
    ctx.restore();
    return;
  }
  const look = itemLook(item);
  const rand = scatter(seed * 17 + 5);
  const count = 1 + Math.round(5 * amount);
  if (look.canister) {
    for (let i = 0; i < count; i++) drawCanister(ctx, x - 0.18 + 0.18 * (i % 3) + (rand() - 0.5) * 0.04, y - 0.1 + 0.2 * Math.floor(i / 3), look, 0.24);
    return;
  }
  for (let i = 0; i < count; i++) {
    const r = 0.1 + 0.05 * rand();
    const a = rand() * TAU;
    const far = i === 0 ? 0 : 0.1 + 0.13 * rand();
    const cx = x + Math.cos(a) * far;
    const cy = y + Math.sin(a) * far * 0.8;
    ctx.fillStyle = look.dark;
    polygon(ctx, [cx - r, cy + r * 0.2, cx - r * 0.5, cy - r * 0.8, cx + r * 0.6, cy - r * 0.8, cx + r, cy + r * 0.1, cx + r * 0.4, cy + r * 0.9, cx - r * 0.6, cy + r * 0.8]);
    ctx.fill();
    ctx.fillStyle = look.face;
    polygon(ctx, [cx - r * 0.8, cy, cx - r * 0.4, cy - r * 0.7, cx + r * 0.5, cy - r * 0.7, cx + r * 0.8, cy, cx, cy + r * 0.5]);
    ctx.fill();
    ctx.fillStyle = look.light;
    polygon(ctx, [cx - r * 0.5, cy - r * 0.2, cx - r * 0.3, cy - r * 0.62, cx + r * 0.3, cy - r * 0.62, cx, cy - r * 0.2]);
    ctx.fill();
  }
}

/**
 * The running gear, below the deck: two tracks along its sides, `upright` when it drives up or down, and an anchor at
 * each corner. `anchor` 1 = the anchors are in the ground, 0 = folded away; `gone` = tiles driven, which turns the tracks.
 */
export function drawGear(ctx: Ctx, x: number, y: number, size: number, anchor: number, gone: number, upright: boolean): void {
  for (const side of [-0.42, size - 0.1]) {
    const bar = (along: number, across: number, long: number, wide: number): [number, number, number, number] => (upright ? [x + side + across, y + along, wide, long] : [x + along, y + side + across, long, wide]);
    ctx.fillStyle = '#23272c';
    round(ctx, ...bar(0.3, 0, size - 0.6, 0.52), 0.2);
    ctx.fill();
    ctx.fillStyle = '#4a525a';
    const step = 0.5;
    for (let k = step - ((gone % step) + step) % step; k < size - 0.7; k += step) ctx.fillRect(...bar(0.32 + k, 0.05, 0.2, 0.42));
  }
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    const cx = sx < 0 ? x : x + size;
    const cy = sy < 0 ? y : y + size;
    const out = 0.15 + 0.75 * anchor;
    ctx.strokeStyle = '#15181b';
    ctx.lineWidth = 0.34;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + sx * out, cy + sy * out);
    ctx.stroke();
    ctx.strokeStyle = '#8b6a3a';
    ctx.lineWidth = 0.2;
    ctx.stroke();
    if (anchor <= 0.05) continue;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    disc(ctx, cx + sx * out + 0.05, cy + sy * out + 0.08, 0.3 * anchor);
    ctx.fill();
    ctx.fillStyle = '#3b424a';
    disc(ctx, cx + sx * out, cy + sy * out, 0.28 * anchor);
    ctx.fill();
    ctx.fillStyle = '#c99a4e';
    disc(ctx, cx + sx * out, cy + sy * out, 0.13 * anchor);
    ctx.fill();
  }
}

/** Where the goods of a shelf stand, in tiles from its top-left corner, in the order they are filled. */
export const SHELF_PLACES = [0.18, 0.57].flatMap((py) => [0.11, 0.375, 0.64].map((px) => [px, py] as const));

/** An open frame with two boards of goods, each place in the colour of what lies there. */
function drawShelf(ctx: Ctx, x: number, y: number, w: number, h: number, look: Look, filled: readonly string[]): void {
  shadow(ctx, x + 0.06, y + 0.08, w - 0.12, h - 0.16);
  block(ctx, x + 0.06, y + 0.08, w - 0.12, h - 0.16, look.dark, look.light, look.dark, 0.06);
  ctx.fillStyle = look.face;
  for (const py of [0.08, 0.47, 0.84]) ctx.fillRect(x + 0.06, y + py * h, w - 0.12, 0.08);
  SHELF_PLACES.slice(0, filled.length).forEach(([px, py], i) => {
    const item = itemLook(filled[i] as string);
    block(ctx, x + px * w, y + py * h, 0.26, 0.26, item.face, item.light, item.dark, 0.045);
  });
}

/** A pickaxe one can see through, over whatever is to be dug. */
export function drawPick(ctx: Ctx, x: number, y: number): void {
  ctx.save();
  ctx.translate(x + 0.5, y + 0.5);
  ctx.rotate(-0.75);
  ctx.globalAlpha = 0.6;
  ctx.lineCap = 'round';
  // Once dark and wide for the edge, once light.
  for (const [color, more] of [['#14181c', 0.07], ['#ffe9a8', 0]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 0.08 + more;
    ctx.beginPath();
    ctx.moveTo(0, -0.2);
    ctx.lineTo(0, 0.36);
    ctx.stroke();
    ctx.lineWidth = 0.1 + more;
    ctx.beginPath();
    ctx.arc(0, 0.16, 0.4, -Math.PI / 2 - 0.85, -Math.PI / 2 + 0.85);
    ctx.stroke();
  }
  ctx.restore();
}

// ---- the living

export interface OtterPose {
  angle: number;
  gear: boolean;
  down: boolean;
  asleep: boolean;
  /** How it is (docs/design/raids-screen.md, 2.4.2). */
  face: 'warning' | 'tired' | 'happy' | 'calm';
  /** Walking bob or work motion, in tiles. */
  bob: number;
  kick: number;
  /** 0-1: just hurt. */
  hurt: number;
  scarf: string;
  /** How a drawn otter looks; absent = as the fixed three. */
  coat?: Coat;
  /** Is it digging? Only then is its hand drill seen. */
  digs: boolean;
  /** What it does to pass the time (`DayConfig.idle`), sitting or not, and how far that motion is, in turns. */
  idle: { gesture: Gesture; sits: boolean; beat: number } | null;
  /** What it carries, and how much of a full load that is, 0-1. */
  load: { item: string; share: number } | null;
}

/** Paws and what is in them while an otter passes its time. */
function drawIdle(ctx: Ctx, { gesture, sits, beat }: NonNullable<OtterPose['idle']>, fur: string): void {
  const wave = Math.sin(beat * TAU);
  const paw = (x: number, y: number): void => {
    ctx.fillStyle = fur;
    disc(ctx, x, y, 0.055);
    ctx.fill();
  };
  if (sits) {
    paw(0.3, -0.19);
    paw(0.3, 0.19);
  }
  switch (gesture) {
    case 'cup':
      ctx.fillStyle = '#d9dee1';
      round(ctx, 0.4 - 0.05 * Math.max(0, wave), 0.02, 0.13, 0.13, 0.03);
      ctx.fill();
      ctx.fillStyle = '#6b4a26';
      disc(ctx, 0.465 - 0.05 * Math.max(0, wave), 0.085, 0.04);
      ctx.fill();
      return paw(0.38, 0.13);
    case 'pat':
      return paw(0.44 + 0.07 * wave, 0.12);
    case 'talk':
      // Speaks with its paws, and some of the time only listens.
      return wave > 0 ? paw(0.4, 0.14 + 0.05 * Math.sin(beat * TAU * 5)) : undefined;
    case 'clean':
      ctx.fillStyle = '#23292e';
      ctx.fillRect(0.38, -0.27, 0.075, 0.54);
      ctx.fillStyle = '#f4efe2';
      round(ctx, 0.36, 0.14 * wave - 0.05, 0.12, 0.1, 0.03);
      return ctx.fill();
    case 'pebble': {
      // The pebble flies up, larger, and comes down again.
      const up = Math.abs(wave);
      ctx.fillStyle = '#b7b2a4';
      disc(ctx, 0.47 + 0.08 * up, 0.08, 0.04 + 0.03 * up);
      ctx.fill();
      return paw(0.4, 0.12);
    }
    default:
  }
}

/** Half the length and half the width of the light patch on the face, from above. */
const MUZZLES: Record<string, readonly [number, number]> = { snout: [0.055, 0.075], cheeks: [0.07, 0.135], throat: [0.075, 0.095], mask: [0.1, 0.13] };

/** The mark on the head of an otter that looks along +x. */
function drawMark(ctx: Ctx, mark: MarkingId, y: number): void {
  ctx.fillStyle = PALE;
  ctx.beginPath();
  if (mark === 'brows') {
    ctx.ellipse(0.185, y - 0.08, 0.024, 0.042, 0, 0, TAU);
    ctx.closePath();
    ctx.moveTo(0.209, y + 0.08);
    ctx.ellipse(0.185, y + 0.08, 0.024, 0.042, 0, 0, TAU);
  }
  if (mark === 'stripe') ctx.ellipse(0.2, y, 0.14, 0.032, 0, 0, TAU);
  if (mark === 'crown') ctx.ellipse(0.125, y, 0.05, 0.062, 0, 0, TAU);
  ctx.fill();
}

/** An otter from above: a round body with a tail, a head and a scarf in its own colour. */
export function drawOtter(ctx: Ctx, x: number, y: number, pose: OtterPose): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(0.04, 0.09, 0.34, 0.28, 0, 0, TAU);
  ctx.fill();
  ctx.rotate(pose.angle + (pose.down ? 0.9 : 0));
  // Sitting, it is short and round, with the feet in front.
  if (pose.idle?.sits) ctx.scale(0.86, 1.06);
  const { coat } = pose;
  const own = coat ? FUR_COLORS[coat.fur] : '#9a6a43';
  const fur = pose.hurt > 0.4 ? '#ffd9c4' : own;
  const pale = coat ? PALE : '#ecd3b0';
  ctx.fillStyle = coat ? darker(own, 0.8) : '#7b5233';
  ctx.beginPath();
  ctx.ellipse(-0.36, pose.bob * 1.4, 0.2, 0.085, pose.bob * 3, 0, TAU);
  ctx.fill();
  if (coat?.mark === 'tail') {
    ctx.fillStyle = pale;
    ctx.beginPath();
    ctx.ellipse(-0.5, pose.bob * 1.9, 0.09, 0.075, pose.bob * 3, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = fur;
  ctx.beginPath();
  ctx.ellipse(-0.04, 0, 0.3, pose.down ? 0.19 : 0.235, 0, 0, TAU);
  ctx.fill();
  if (pose.gear) {
    ctx.fillStyle = '#4a5866';
    round(ctx, -0.25, -0.21, 0.36, 0.42, 0.12);
    ctx.fill();
    ctx.fillStyle = '#ff9a2e';
    ctx.fillRect(-0.12, -0.2, 0.06, 0.4);
  } else {
    ctx.fillStyle = '#5f8f8a';
    round(ctx, -0.22, -0.19, 0.3, 0.38, 0.11);
    ctx.fill();
  }
  if (pose.gear && !pose.down) {
    ctx.fillStyle = '#23292e';
    ctx.fillRect(0.02 - pose.kick * 0.1, 0.1, 0.5, 0.075);
    ctx.fillStyle = '#6d7880';
    ctx.fillRect(0.02 - pose.kick * 0.1, 0.1, 0.22, 0.03);
  }
  if (pose.digs) {
    // The hand drill, held out before it.
    ctx.fillStyle = '#e08a2c';
    ctx.fillRect(0.18 + pose.bob, -0.06, 0.24, 0.12);
    ctx.fillStyle = '#cfd8de';
    polygon(ctx, [0.42 + pose.bob, -0.07, 0.7 + pose.bob, 0, 0.42 + pose.bob, 0.07]);
    ctx.fill();
  }
  ctx.fillStyle = pose.scarf;
  ctx.beginPath();
  ctx.ellipse(0.09, 0, 0.1, 0.185, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = fur;
  disc(ctx, 0.2, pose.bob * 0.5, 0.165);
  ctx.fill();
  disc(ctx, 0.13, -0.14 + pose.bob * 0.5, 0.05);
  ctx.fill();
  if (coat?.mark === 'ear') ctx.fillStyle = pale;
  disc(ctx, 0.13, 0.14 + pose.bob * 0.5, 0.05);
  ctx.fill();
  ctx.fillStyle = pale;
  const [reach, wide] = MUZZLES[coat?.patch ?? ''] ?? [0.075, 0.095];
  ctx.beginPath();
  ctx.ellipse(0.375 - reach, pose.bob * 0.5, reach, wide, 0, 0, TAU);
  ctx.fill();
  if (coat) drawMark(ctx, coat.mark, pose.bob * 0.5);
  ctx.fillStyle = '#201510';
  disc(ctx, 0.36, pose.bob * 0.5, 0.03);
  ctx.fill();
  if (pose.down || pose.asleep) {
    ctx.strokeStyle = '#201510';
    ctx.lineWidth = 0.025;
    ctx.beginPath();
    ctx.moveTo(0.23, -0.1);
    ctx.lineTo(0.25, -0.05);
    ctx.moveTo(0.23, 0.1);
    ctx.lineTo(0.25, 0.05);
    ctx.stroke();
  } else {
    const eyes = pose.bob * 0.5;
    ctx.strokeStyle = '#201510';
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      const y = side * 0.075 + eyes;
      if (pose.face === 'happy') {
        // Laughing eyes and warm cheeks.
        ctx.lineWidth = 0.026;
        ctx.beginPath();
        ctx.arc(0.235, y, 0.034, -1.1, 1.1);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,120,110,0.65)';
        disc(ctx, 0.285, side * 0.112 + eyes, 0.026);
        ctx.fill();
      } else if (pose.face === 'tired') {
        // Half closed, with shadows under them.
        ctx.lineWidth = 0.024;
        ctx.beginPath();
        ctx.moveTo(0.255, y - 0.034);
        ctx.lineTo(0.255, y + 0.034);
        ctx.stroke();
        ctx.fillStyle = 'rgba(70,60,120,0.55)';
        disc(ctx, 0.285, y, 0.028);
        ctx.fill();
      } else {
        ctx.fillStyle = '#201510';
        disc(ctx, 0.255, y, 0.025);
        ctx.fill();
        if (pose.face !== 'warning') continue;
        // Brows drawn together, and a drop of sweat.
        ctx.lineWidth = 0.024;
        ctx.beginPath();
        ctx.moveTo(0.225, side * 0.03 + eyes);
        ctx.lineTo(0.2, side * 0.115 + eyes);
        ctx.stroke();
        if (side < 0) continue;
        ctx.fillStyle = '#9fd8ff';
        disc(ctx, 0.17, 0.15 + eyes, 0.032);
        ctx.fill();
      }
    }
  }
  if (pose.idle) drawIdle(ctx, pose.idle, fur);
  if (pose.load && !pose.down) {
    // Held in front with both arms.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    disc(ctx, 0.46, 0.05, 0.2);
    ctx.fill();
    drawGoods(ctx, 0.42, pose.bob * 0.5, pose.load.item, pose.load.share, 3);
  }
  if (pose.gear && !pose.down) {
    ctx.fillStyle = '#5d6d5a';
    ctx.beginPath();
    ctx.arc(0.17, pose.bob * 0.5, 0.15, Math.PI / 2, -Math.PI / 2);
    ctx.fill();
  }
  ctx.restore();
}

interface Shard {
  /** Facets: x, y pairs of a triangle and a shade 0-1. */
  facets: { points: number[]; shade: number }[];
  spikes: number[][];
  ridge: number[];
  eyes: [number, number][];
}

/** Broken slate bodies with three to five bent spikes, no two alike. */
const SHARDS: Shard[] = Array.from({ length: 10 }, (_, v) => {
  const rand = scatter(500 + v * 31);
  const corners = 6 + Math.floor(rand() * 3);
  const rim: [number, number][] = [];
  for (let i = 0; i < corners; i++) {
    const a = ((i + (rand() - 0.5) * 0.6) / corners) * TAU;
    const r = 0.2 + rand() * 0.13;
    rim.push([Math.cos(a) * r * 1.15, Math.sin(a) * r]);
  }
  const mx = (rand() - 0.5) * 0.12;
  const my = (rand() - 0.5) * 0.12;
  const facets = rim.map(([x, y], i) => {
    const [nx, ny] = rim[(i + 1) % corners] as [number, number];
    return { points: [x, y, nx, ny, mx, my], shade: rand() };
  });
  const spikes: number[][] = [];
  const count = 3 + Math.floor(rand() * 3);
  for (let i = 0; i < count; i++) {
    // Most of them reach forward.
    const a = (rand() - 0.5) * (i < 2 ? 1.5 : 4.6);
    const long = 0.34 + rand() * 0.22;
    const bend = (rand() - 0.5) * 0.7;
    const wide = 0.055 + rand() * 0.04;
    const [cx, cy] = [Math.cos(a), Math.sin(a)];
    const kx = cx * long * 0.62 - cy * bend * 0.12;
    const ky = cy * long * 0.62 + cx * bend * 0.12;
    spikes.push([cx * 0.12 - cy * wide * 1.4, cy * 0.12 + cx * wide * 1.4, kx - cy * wide, ky + cx * wide, Math.cos(a + bend) * long, Math.sin(a + bend) * long, kx + cy * wide * 0.6, ky - cx * wide * 0.6, cx * 0.12 + cy * wide * 1.4, cy * 0.12 - cx * wide * 1.4]);
  }
  const gap = 0.05 + rand() * 0.03;
  const front = 0.13 + rand() * 0.05;
  return { facets, spikes, ridge: [rim[0], [mx, my], rim[2]].flatMap((p) => p as [number, number]), eyes: [[front, -gap], [front - rand() * 0.04, gap]] };
});

function shardOf(id: number): Shard {
  return SHARDS[id % SHARDS.length] as Shard;
}

/** `flash` 0-1: just hit. */
export function drawMonster(ctx: Ctx, x: number, y: number, id: number, angle: number, size: number, flash: number, look: Look): void {
  const s = shardOf(id);
  if (look.shell) size *= 1.35;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(0.05, 0.1, 0.32 * size, 0.26 * size, 0, 0, TAU);
  ctx.fill();
  ctx.rotate(angle);
  ctx.scale(size, size);
  const white = flash > 0.35;
  ctx.fillStyle = white ? '#fff1dc' : look.dark;
  for (const p of s.spikes) {
    polygon(ctx, p);
    ctx.fill();
  }
  for (const f of s.facets) {
    ctx.fillStyle = white ? '#ffffff' : f.shade < 0.4 ? look.face : f.shade < 0.75 ? '#4a433d' : '#5f564e';
    polygon(ctx, f.points);
    ctx.fill();
  }
  // A roof of thick plates over its back.
  if (look.shell) for (const [px, py, r] of [[-0.14, 0.03, 0.2], [0.06, -0.1, 0.17], [0.05, 0.12, 0.16]] as const) {
    // Broken stone: five corners, none like the other.
    const plate = (k: number): number[] => Array.from({ length: 5 }, (_, i) => i).flatMap((i) => {
      const odd = Math.sin(id * 3.1 + i * 4.7 + px * 40);
      const a = ((i + odd * 0.28) / 5) * TAU + id;
      return [px + Math.cos(a) * r * k * (1.05 + odd * 0.22), py + Math.sin(a) * r * k * (1.05 + odd * 0.22)];
    });
    ctx.fillStyle = look.dark;
    polygon(ctx, plate(1.12));
    ctx.fill();
    ctx.fillStyle = white ? '#ffffff' : look.face;
    polygon(ctx, plate(1));
    ctx.fill();
    ctx.fillStyle = white ? '#ffffff' : '#66676c';
    polygon(ctx, plate(0.6));
    ctx.fill();
  }
  ctx.strokeStyle = white ? '#ffffff' : look.light;
  ctx.lineWidth = 0.022;
  ctx.beginPath();
  for (let i = 0; i < s.ridge.length; i += 2) ctx.lineTo(s.ridge[i] as number, s.ridge[i + 1] as number);
  ctx.stroke();
  ctx.restore();
}

/** Where the eyes of a monster are, for the pass that draws light on top. */
export function eyesOf(id: number, x: number, y: number, angle: number, size: number): [number, number][] {
  const c = Math.cos(angle) * size;
  const k = Math.sin(angle) * size;
  return shardOf(id).eyes.map(([ex, ey]) => [x + ex * c - ey * k, y + ex * k + ey * c]);
}

/** Draws a content id into a small square picture, for buttons. */
export function drawIcon(canvas: HTMLCanvasElement, def: string, w: number, h: number): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const look = lookOf(def);
  // What hangs on the hull takes no tile of its own.
  if (look.shape === 'derrick') w = h = 1;
  const long = Math.max(w, h);
  ctx.setTransform(canvas.width / (long + 0.2), 0, 0, canvas.height / (long + 0.2), 0, 0);
  ctx.clearRect(0, 0, long + 0.2, long + 0.2);
  ctx.translate(0.1 + (long - w) / 2, 0.1 + (long - h) / 2);
  // An item that a research opens is pictured as itself.
  if (itemLook(def).canister) drawCanister(ctx, 0.5, 0.5, itemLook(def), 0.9);
  else if (look.shape === 'wall') drawWall(ctx, 0, 0, look, 1, 0);
  else if (look.shape === 'door') drawDoor(ctx, 0, 0, look, 1, 0, false, false, false);
  else if (look.shape === 'gun' || look.shape === 'tube' || look.shape === 'jet') drawMount(ctx, w / 2, h / 2, Math.min(w, h), look, -0.6, 1, 0);
  else if (look.shape === 'derrick') drawDerrick(ctx, 0, 0, [1, 0], 1, 0.5, look);
  else if (look.shape === 'crop') drawCrop(ctx, 0, 0, 3, 1, itemLook(def));
  else drawObject(ctx, 0, 0, w, h, look, { filled: ['ore', 'stone', 'steel', 'shale'], tray: 0.6, level: 0.7, item: 'steel' });
}
