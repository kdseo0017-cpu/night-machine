/** Shells, the glow of hot monsters and the fire of flame turrets: plain shapes until the real look comes. */
import { disc, polygon, type Ctx } from './art';
import type { Look } from './looks';

const TAU = 2 * Math.PI;
/** Degrees at which something begins to glow, and at which it is yellow. */
const GLOW = { from: 200, full: 1000 };

/** 0-1: how far a temperature is on the way from the first glow to yellow. */
export function glowOf(heat: number): number {
  return Math.min(1, Math.max(0, (heat - GLOW.from) / (GLOW.full - GLOW.from)));
}

/** From orange to yellow; never red, which is the colour of the eyes (docs/DECISIONS.md, 2026-12-22, late night). */
export function glowColor(heat: number): readonly [number, number, number] {
  const k = glowOf(heat);
  return [255, Math.round(120 + 115 * k), Math.round(20 + 90 * k * k)];
}

/** Three plates over the back of a monster, in the direction it looks. */
const PLATES = [
  [-0.4, -0.2, -0.22, -0.36, -0.12, 0, -0.22, 0.36, -0.4, 0.2],
  [-0.2, -0.37, 0.06, -0.38, 0.12, 0, 0.06, 0.38, -0.2, 0.37, -0.1, 0],
  [0.09, -0.36, 0.28, -0.24, 0.3, 0, 0.28, 0.24, 0.09, 0.36, 0.15, 0],
];

function plates(ctx: Ctx, x: number, y: number, angle: number, size: number, each: () => void): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(size, size);
  for (const p of PLATES) {
    polygon(ctx, p);
    each();
  }
  ctx.restore();
}

export function drawShell(ctx: Ctx, x: number, y: number, angle: number, size: number, look: Look): void {
  ctx.lineWidth = 0.035;
  plates(ctx, x, y, angle, size, () => {
    ctx.fillStyle = look.face;
    ctx.fill();
    ctx.strokeStyle = look.light;
    ctx.stroke();
  });
}

/** The glow over a hot monster, drawn where things shine by themselves: with a shell on the shell, else on the body. */
export function drawHeat(ctx: Ctx, x: number, y: number, angle: number, heat: number, shell: boolean): void {
  const k = glowOf(heat);
  if (k <= 0) return;
  const [r, g, b] = glowColor(heat);
  const alpha = ctx.globalAlpha;
  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.globalAlpha = 0.25 + 0.4 * k;
  if (shell) plates(ctx, x, y, angle, 1, () => ctx.fill());
  else {
    disc(ctx, x, y, 0.24);
    ctx.fill();
  }
  ctx.globalAlpha = 0.05 + 0.08 * k;
  disc(ctx, x, y, 0.55);
  ctx.fill();
  ctx.globalAlpha = alpha;
}

/**
 * Fire from (x, y) within the outline of `fan`, its first point the turret: long tongues that run outward.
 * `now` = the picture's own time in seconds, `power` 0-1.
 */
export function drawFlame(ctx: Ctx, fan: Float32Array, x: number, y: number, angle: number, reach: number, half: number, now: number, power: number): void {
  ctx.save();
  polygon(ctx, fan as unknown as number[]);
  ctx.clip();
  const fill = ctx.createRadialGradient(x, y, 0, x, y, reach);
  fill.addColorStop(0, 'rgba(255,240,190,0.85)');
  fill.addColorStop(0.35, 'rgba(255,170,50,0.6)');
  fill.addColorStop(1, 'rgba(255,100,20,0)');
  ctx.fillStyle = fill;
  ctx.globalAlpha = 0.6 * power;
  ctx.fillRect(x - reach, y - reach, 2 * reach, 2 * reach);
  for (let i = 0; i < 16; i++) {
    const far = (now * 1.7 + i * 0.317) % 1;
    const side = angle + half * 0.85 * Math.sin(i * 2.4 + now * 3);
    const at = 0.4 + far * (reach - 0.4);
    ctx.globalAlpha = 0.75 * power * (1 - far);
    ctx.fillStyle = far < 0.35 ? '#ffe9a8' : far < 0.7 ? '#ffb03a' : '#ff7a1e';
    ctx.beginPath();
    ctx.ellipse(x + Math.cos(side) * at, y + Math.sin(side) * at, 0.16 + 0.3 * far, 0.09 + 0.16 * far, side, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}
