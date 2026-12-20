// Otters, monsters, turrets and the mortar.
import { lin } from './prim.js';
import { limb, WALL_H } from './base.js';

/** How far characters lean toward the camera (a shear, so heights stay true). Pure top-down would show only the tops of heads. */
export const LEAN = 0.72;

const FUR = '#8f6642', FUR_D = '#5c3f27', CREAM = '#f0dcb4';

/**
 * outfit: 'work' (bare head, denim overalls) or 'combat' (helmet, olive uniform, rifle).
 * facing: angle around the up axis; 0 looks at the camera's bottom (south), PI/2 looks east.
 */
export function otter(ctx, x, z, facing, outfit, opts = {}) {
  counts.otters++;
  const y0 = opts.y || 0;
  const combat = outfit === 'combat';
  const cloth = combat ? '#4a5a30' : '#4f80b4';
  const cloth2 = combat ? '#3b4826' : '#3d6896';
  ctx.place(x, y0, z, facing, () => {
    const sit = opts.sit ? -0.08 : 0;
    // legs + boots
    for (const sx of [-0.09, 0.09]) ctx.box('matte', lin(combat ? '#26271f' : FUR_D), 0.12, 0.14, 0.15, sx, 0.07, 0.02);
    // tail
    limb(ctx, 'matte', lin(FUR_D), [0, 0.2, -0.12], [opts.tail || 0.1, 0.05, -0.44], 0.12);
    // body
    ctx.sph('matte', lin(cloth), 0.21, 0, 0.32 + sit, 0, 1.0, 1.0, 0.88);
    if (!combat) {
      ctx.box('matte', lin(CREAM), 0.2, 0.12, 0.05, 0, 0.42 + sit, 0.16);
      for (const sx of [-0.09, 0.09]) ctx.box('matte', lin(cloth2), 0.05, 0.18, 0.06, sx, 0.44 + sit, 0.15);
    } else {
      ctx.box('matte', lin('#2a3320'), 0.38, 0.06, 0.34, 0, 0.26 + sit, 0);
      ctx.box('matte', lin('#33402a'), 0.26, 0.2, 0.1, 0, 0.36 + sit, -0.19);
    }
    // arms
    const armCol = lin(combat ? cloth2 : FUR);
    const gy = 0.6;
    if (opts.aim) {
      limb(ctx, 'matte', armCol, [-0.2, 0.42, 0.02], [-0.04, gy - 0.04, 0.34], 0.1);
      limb(ctx, 'matte', armCol, [0.2, 0.42, 0.02], [0.1, gy - 0.04, 0.2], 0.1);
    } else if (opts.reach) {
      limb(ctx, 'matte', armCol, [-0.2, 0.4, 0.02], [-0.16, 0.4, 0.26], 0.1);
      limb(ctx, 'matte', armCol, [0.2, 0.4, 0.02], [0.16, 0.4, 0.26], 0.1);
    } else {
      for (const sx of [-0.22, 0.22]) ctx.sph('matte', armCol, 0.075, sx, 0.33 + sit, 0.03, 1, 1.6, 1);
    }
    // head: big, with a pale face so it reads as an otter at a glance
    const hy = 0.62 + sit;
    ctx.sph('matte', lin(FUR), 0.2, 0, hy, 0, 1.08, 0.92, 1.0);
    ctx.sph('matte', lin(CREAM), 0.135, 0, hy - 0.05, combat ? 0.17 : 0.12, 1.2, 0.8, 0.9);
    ctx.sph('matte', lin('#1a1210'), 0.04, 0, hy - 0.02, combat ? 0.285 : 0.235);
    for (const sx of [-0.085, 0.085]) ctx.sph('matte', lin('#120c0a'), 0.03, sx, hy + 0.05, 0.165);
    if (combat) {
      ctx.sph('matte', lin('#5a6a34'), 0.2, 0, hy + 0.085, -0.07, 1.06, 0.7, 1.05);
      ctx.cyl('matte', lin('#2c361a'), 0.215, 0.225, 0.04, 10, 0, hy + 0.035, -0.07);
      ctx.box('matte', lin('#2c361a'), 0.07, 0.03, 0.36, 0, hy + 0.215, -0.07);
    } else {
      for (const sx of [-0.16, 0.16]) ctx.sph('matte', lin(FUR_D), 0.065, sx, hy + 0.15, -0.02);
    }
    // things in the hands
    if (combat) {
      const g0 = opts.aim ? [0.04, gy, 0.02] : [0.2, 0.3, 0.0];
      const g1 = opts.aim ? [0.04, gy, 0.72] : [0.2, 0.62, 0.1];
      limb(ctx, 'metal', lin('#141618'), g0, g1, 0.065);
      if (opts.aim) ctx.box('matte', lin('#6a4a2c'), 0.07, 0.1, 0.2, 0.04, gy - 0.03, 0.02);
    }
    if (opts.prop === 'can') {
      ctx.cyl('metal', lin('#3fa6b6'), 0.1, 0.11, 0.17, 8, 0.16, 0.36, 0.3);
      limb(ctx, 'metal', lin('#3fa6b6'), [0.16, 0.38, 0.36], [0.16, 0.46, 0.54], 0.045);
    }
    if (opts.prop === 'pan') {
      ctx.cyl('metal', lin('#2a2c2e'), 0.12, 0.1, 0.04, 8, 0.16, 0.42, 0.34);
    }
    if (opts.prop === 'bowl') {
      ctx.cyl('matte', lin('#e8e2d2'), 0.08, 0.06, 0.05, 8, 0, 0.4, 0.26);
    }
  }, LEAN);
}

const M_BODY = '#211c29', M_LEG = '#15121b', M_BACK = '#3a3346';

/** One-tile monster: a solid, dark, insect-like body (placeholder look) that fits inside its tile, legs included. */
export const counts = { monsters: 0, otters: 0 };

export function monster(ctx, x, z, facing, seed, opts = {}) {
  counts.monsters++;
  const y0 = opts.y || 0;
  const s = 0.86 + ((seed * 37) % 100) / 100 * 0.14;
  const ph = ((seed * 53) % 100) / 100;
  ctx.place(x, y0, z, facing, () => {
    const lift = opts.rear ? 0.1 : 0;
    ctx.sph('gloss', lin(M_BODY), 0.19, 0, 0.2, -0.17, 1.0, 0.72, 1.3);
    ctx.sph('gloss', lin(M_BACK), 0.1, 0, 0.3, -0.2, 0.9, 0.5, 1.6);
    ctx.sph('gloss', lin(M_BODY), 0.15, 0, 0.21 + lift * 0.5, 0.09, 1.0, 0.75, 1.0);
    ctx.sph('gloss', lin(M_BODY), 0.105, 0, 0.2 + lift, 0.28, 1.05, 0.8, 1.0);
    for (const sx of [-1, 1]) {
      limb(ctx, 'gloss', lin(M_LEG), [sx * 0.05, 0.17 + lift, 0.34], [sx * 0.11, 0.14 + lift, 0.44], 0.035);
      ctx.sph('glow', lin('#e9f0ff', 2.6), 0.03, sx * 0.055, 0.265 + lift, 0.325);
      for (let i = 0; i < 3; i++) {
        const zz = 0.16 - i * 0.15;
        const sw = Math.sin((ph + i * 0.33 + (sx > 0 ? 0.5 : 0)) * Math.PI * 2) * 0.07;
        const knee = [sx * 0.3, 0.34, zz + sw * 0.5 + (i - 1) * -0.05];
        const foot = [sx * 0.42, 0.02 + (opts.rear && i === 0 ? 0.3 : 0), zz + sw + (i - 1) * -0.1 + (opts.rear && i === 0 ? 0.2 : 0)];
        limb(ctx, 'gloss', lin(M_LEG), [sx * 0.1, 0.22, zz], knee, 0.045);
        limb(ctx, 'gloss', lin(M_LEG), knee, foot, 0.04);
      }
    }
  }, 0, s);
}

/** Basic turret: one tile, on top of a wall. aim is the angle its barrels point (0 = south, PI/2 = east). */
export function turret(ctx, tx, ty, aim, on) {
  ctx.place(tx + 0.5, WALL_H, ty + 0.5, 0, () => {
    ctx.cyl('metal', lin('#394047'), 0.4, 0.45, 0.12, 8, 0, 0.06, 0, 0, Math.PI / 8, 0);
    ctx.cyl('metal', lin('#566068'), 0.3, 0.33, 0.1, 12, 0, 0.17, 0);
  });
  ctx.place(tx + 0.5, WALL_H, ty + 0.5, aim, () => {
    ctx.block('metal', lin('#6f7f8c'), 0.46, 0.26, 0.5, 0.06, 0, 0.34, -0.02, 0);
    ctx.box('metal', lin('#3b434a'), 0.5, 0.12, 0.2, 0, 0.3, -0.2);
    for (const sx of [-0.1, 0.1]) {
      ctx.cyl('metal', lin('#2a3036'), 0.058, 0.066, 0.56, 8, sx, 0.34, 0.42, Math.PI / 2, 0, 0);
      ctx.cyl('metal', lin('#0f1113'), 0.075, 0.075, 0.09, 8, sx, 0.34, 0.69, Math.PI / 2, 0, 0);
    }
    if (on) {
      ctx.cyl('glow', lin('#fff0c8', 3.5), 0.075, 0.075, 0.03, 10, 0, 0.485, 0.1);
      ctx.box('glow', lin('#ff7a18', 3.0), 0.1, 0.02, 0.06, 0, 0.475, -0.16);
    } else {
      ctx.cyl('metal', lin('#161b20'), 0.075, 0.075, 0.03, 10, 0, 0.485, 0.1);
      ctx.box('matte', lin('#3a2a1c'), 0.1, 0.02, 0.06, 0, 0.475, -0.16);
    }
  });
}

/** Mortar: a short fat tube tilted up on a square plate. Stands on walls only. */
export function mortar(ctx, tx, ty, aim, on) {
  ctx.place(tx + 0.5, WALL_H, ty + 0.5, 0, () => {
    ctx.block('metal', lin('#535a38'), 0.88, 0.1, 0.88, 0.04, 0, 0.05, 0, 0);
    for (const [sx, sz] of [[-0.34, -0.34], [0.34, -0.34], [-0.34, 0.34], [0.34, 0.34]]) ctx.cyl('metal', lin('#b8943c'), 0.05, 0.05, 0.04, 6, sx, 0.11, sz);
    ctx.cyl('metal', lin('#3b402b'), 0.3, 0.32, 0.1, 12, 0, 0.15, 0);
  });
  ctx.place(tx + 0.5, WALL_H, ty + 0.5, aim, () => {
    for (const sx of [-0.2, 0.2]) ctx.box('metal', lin('#454b30'), 0.07, 0.3, 0.26, sx, 0.3, -0.02);
    const tilt = 0.75; // from straight up, toward the target
    const a = [0, 0.26, -0.14], len = 0.66;
    const b = [0, a[1] + Math.cos(tilt) * len, a[2] + Math.sin(tilt) * len];
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    ctx.cyl('metal', lin('#2c3024'), 0.14, 0.18, len, 10, mid[0], mid[1], mid[2], tilt, 0, 0);
    ctx.cyl('metal', lin('#b8943c'), 0.165, 0.165, 0.06, 10, b[0], b[1] - 0.02, b[2] - 0.02, tilt, 0, 0);
    ctx.cyl('matte', lin('#050505'), 0.11, 0.11, 0.02, 10, b[0], b[1] + 0.012, b[2] + 0.012, tilt, 0, 0);
    if (on) ctx.box('glow', lin('#ff7a18', 3.0), 0.12, 0.02, 0.06, 0, 0.21, -0.3);
  });
}
