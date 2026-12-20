// Floor tiles: riveted steel plate, planks, ceramic, grating. One atlas of 8 x 8 tiles, painted once.
// Every tile ends in a dark seam, so neighbours in the atlas can blur into each other without showing.
import { rng } from '../../core/rng.js';
import { Sheet, grey, rgb, rm, bump, stain, hazard, mottle, heightNoise, hexRgb, mixRgb, sheetTextures } from './paint.js';

export const FLOOR_ATLAS_N = 8;
const C = 128;

/** Floor type -> atlas cells (variants). The draw list names floor types; the view picks a variant per tile. */
export const FLOOR_CELLS = {
  plate: [0, 1, 2, 3], // generator hall: rusty orange-brown steel
  plateDark: [4, 5], // lever room
  wood: [6, 7, 8, 9], // bedroom
  tileBlue: [10, 11], // medical / research
  mat: [12, 13], // field: green anti-slip mat
  checker: [14, 15], // kitchen / workshop
  tread: [16, 17], // storage
  plateBlue: [18, 19], // supply room
  grate: [20, 21], // firing corridor
  deck: [22, 23, 24], // open deck
  door: [25],
  hazard: [26],
  vent: [27],
};

function scratches(g, kind, r, n, light = '190,190,190', dark = '30,30,32') {
  for (let i = 0; i < n; i++) {
    const x = r() * C, y = r() * C, a = r() * 6.28, l = 6 + r() * 34;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.lineWidth = 0.6 + r() * 0.7;
    if (kind === 'a') g.strokeStyle = `rgba(${r() < 0.6 ? light : dark},${0.1 + r() * 0.2})`;
    else if (kind === 'h') g.strokeStyle = 'rgba(0,0,0,0.25)';
    else g.strokeStyle = rm(0.3, 0.6, 0.6);
    g.stroke();
  }
}

function seam(g, kind, w = 2.5) {
  // groove around the tile: dark in the albedo (dirt), low in the height
  g.lineWidth = w * 2;
  if (kind === 'a') g.strokeStyle = 'rgba(16,14,12,0.85)';
  else if (kind === 'h') g.strokeStyle = grey(0.12);
  else g.strokeStyle = rm(1, 0);
  g.strokeRect(0, 0, C, C);
  if (kind === 'h') {
    // rolled plate edge
    g.lineWidth = 2;
    g.strokeStyle = 'rgba(0,0,0,0.25)';
    g.strokeRect(w + 2, w + 2, C - 2 * w - 4, C - 2 * w - 4);
  }
}

function steelCell(s, i, baseHex, r, { rivets = true, tread = false, rust = 0.5, rustCol = '120,66,30', diamond = false, metal = 0.4, rough = 0.6 } = {}) {
  const x0 = (i % FLOOR_ATLAS_N) * C, y0 = Math.floor(i / FLOOR_ATLAS_N) * C;
  const base = hexRgb(baseHex);
  s.cell(x0, y0, C, C, (g, kind) => {
    if (kind === 'a') {
      g.fillStyle = rgb(...base);
      g.fillRect(0, 0, C, C);
    } else if (kind === 'h') {
      g.fillStyle = grey(0.6);
      g.fillRect(0, 0, C, C);
    } else {
      g.fillStyle = rm(rough, metal);
      g.fillRect(0, 0, C, C);
    }
    if (tread) {
      // raised anti-slip bars
      for (let y = 18; y < C - 10; y += 20) for (let x = 14 + ((y / 20) % 2) * 12; x < C - 22; x += 24) {
        g.save();
        g.translate(x + 7, y);
        g.rotate(((y / 20) % 2 ? 1 : -1) * 0.6);
        if (kind === 'a') g.fillStyle = rgb(...mixRgb(base, [200, 200, 200], 0.12));
        else if (kind === 'h') g.fillStyle = grey(0.95);
        else g.fillStyle = rm(0.4, metal + 0.15);
        g.fillRect(-7, -2, 14, 4);
        g.restore();
      }
    }
    if (diamond) {
      for (let y = 10; y < C - 6; y += 12) for (let x = 10 + ((y / 12) % 2) * 6; x < C - 6; x += 12) {
        g.save();
        g.translate(x, y);
        g.rotate(Math.PI / 4);
        if (kind === 'a') g.fillStyle = rgb(...mixRgb(base, [210, 210, 210], 0.1));
        else if (kind === 'h') g.fillStyle = grey(0.9);
        else g.fillStyle = rm(0.4, metal + 0.15);
        g.fillRect(-3.5, -1.2, 7, 2.4);
        g.restore();
      }
    }
    scratches(g, kind, r, 22);
    // rust and grime gather along the seams and around rivets
    for (let k = 0; k < Math.round(rust * 10); k++) {
      const side = r.int(4), u = r() * C;
      const [x, y] = side === 0 ? [u, 2] : side === 1 ? [C - 2, u] : side === 2 ? [u, C - 2] : [2, u];
      stain(g, kind, x, y, 10 + r() * 22, 8 + r() * 16, `rgba(${rustCol},ALPHA)`, 0.3 + r() * 0.3, 0.95);
    }
    for (let k = 0; k < 2; k++) stain(g, kind, r() * C, r() * C, 16 + r() * 30, 12 + r() * 24, 'rgba(24,22,20,ALPHA)', 0.22, 0.85);
    seam(g, kind);
    if (rivets) for (const [bx, by] of [[13, 13], [C - 13, 13], [13, C - 13], [C - 13, C - 13]]) {
      bump(g, kind, bx, by, 4.2, { color: rgb(...mixRgb(base, [40, 40, 42], 0.35)), height: 1, roughness: 0.42, metalness: 0.65, ring: `rgba(${rustCol},0.4)` });
    }
  });
  mottle(s.ga, x0, y0, C, C, { seed: 40 + i, scale: 26, amount: 0.16, grain: 0.05 });
  heightNoise(s.gh, x0, y0, C, C, { seed: 60 + i, scale: 20, amount: 0.05, grain: 0.012 });
}

function woodCell(s, i, r) {
  const x0 = (i % FLOOR_ATLAS_N) * C, y0 = Math.floor(i / FLOOR_ATLAS_N) * C;
  const tones = ['#6b4e36', '#735439', '#624630', '#7a5b40', '#5b422d'].map(hexRgb);
  s.cell(x0, y0, C, C, (g, kind) => {
    const ph = C / 4;
    for (let p = 0; p < 4; p++) {
      const y = p * ph;
      const joint = 12 + r() * (C - 24);
      const cols = [r.pick(tones), r.pick(tones)];
      for (let seg = 0; seg < 2; seg++) {
        const xa = seg === 0 ? 0 : joint, xb = seg === 0 ? joint : C;
        if (kind === 'a') {
          g.fillStyle = rgb(...cols[seg]);
          g.fillRect(xa, y, xb - xa, ph);
          // grain
          for (let k = 0; k < 7; k++) {
            g.fillStyle = `rgba(${r() < 0.5 ? '40,24,12' : '190,150,110'},${0.08 + r() * 0.12})`;
            g.fillRect(xa + 2, y + 3 + r() * (ph - 6), xb - xa - 4, 0.8 + r());
          }
          if (r() < 0.3) stain(g, 'a', xa + r() * (xb - xa), y + ph / 2, 5 + r() * 5, 3 + r() * 3, 'rgba(46,28,14,ALPHA)', 0.6); // knot
        } else if (kind === 'h') {
          g.fillStyle = grey(0.55 + r() * 0.12);
          g.fillRect(xa, y, xb - xa, ph);
          for (let k = 0; k < 5; k++) {
            g.fillStyle = 'rgba(0,0,0,0.12)';
            g.fillRect(xa + 2, y + 3 + r() * (ph - 6), xb - xa - 4, 1);
          }
        } else {
          g.fillStyle = rm(0.72 + r() * 0.1, 0);
          g.fillRect(xa, y, xb - xa, ph);
        }
      }
      // gaps between planks and at the joint
      if (kind === 'a') g.fillStyle = 'rgba(22,12,6,0.9)';
      else if (kind === 'h') g.fillStyle = grey(0.1);
      else g.fillStyle = rm(1, 0);
      g.fillRect(0, y - 1, C, 2.2);
      g.fillRect(joint - 1, y, 2, ph);
      // nails beside the joint
      for (const nx of [joint - 6, joint + 6]) for (const ny of [y + 8, y + ph - 8]) bump(g, kind, nx, ny, 1.6, { color: 'rgb(48,40,34)', height: 0.75, roughness: 0.5, metalness: 0.5 });
    }
    if (kind === 'a') g.fillStyle = 'rgba(22,12,6,0.9)';
    else if (kind === 'h') g.fillStyle = grey(0.1);
    else g.fillStyle = rm(1, 0);
    g.fillRect(0, C - 1.2, C, 1.2);
    for (let k = 0; k < 2; k++) stain(g, kind, r() * C, r() * C, 14 + r() * 26, 10 + r() * 18, 'rgba(34,20,10,ALPHA)', 0.25, 0.9);
  });
  mottle(s.ga, x0, y0, C, C, { seed: 80 + i, scale: 30, amount: 0.12, grain: 0.04 });
  heightNoise(s.gh, x0, y0, C, C, { seed: 90 + i, scale: 12, amount: 0.03, grain: 0.01 });
}

function ceramicCell(s, i, r, cols, { groutCol = [70, 92, 104], n = 2, rough = 0.32, chips = 2 } = {}) {
  const x0 = (i % FLOOR_ATLAS_N) * C, y0 = Math.floor(i / FLOOR_ATLAS_N) * C;
  s.cell(x0, y0, C, C, (g, kind) => {
    const t = C / n;
    for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) {
      const col = cols[(j + k + (cols.length > 2 ? r.int(2) : 0)) % cols.length];
      if (kind === 'a') g.fillStyle = rgb(col[0] * (0.95 + r() * 0.1), col[1] * (0.95 + r() * 0.1), col[2] * (0.95 + r() * 0.1));
      else if (kind === 'h') g.fillStyle = grey(0.62 + r() * 0.04);
      else g.fillStyle = rm(rough + r() * 0.1, 0);
      g.fillRect(k * t, j * t, t, t);
    }
    // grout lines
    if (kind === 'a') g.strokeStyle = rgb(...groutCol);
    else if (kind === 'h') g.strokeStyle = grey(0.2);
    else g.strokeStyle = rm(0.95, 0);
    g.lineWidth = 3;
    for (let k = 0; k <= n; k++) {
      g.beginPath(); g.moveTo(k * t, 0); g.lineTo(k * t, C); g.stroke();
      g.beginPath(); g.moveTo(0, k * t); g.lineTo(C, k * t); g.stroke();
    }
    for (let c = 0; c < chips; c++) {
      const cx = r.int(n + 1) * t + (r() - 0.5) * 8, cy = r() * C;
      g.beginPath();
      g.ellipse(cx, cy, 3 + r() * 5, 2 + r() * 4, r() * 3, 0, 7);
      if (kind === 'a') g.fillStyle = 'rgba(60,62,62,0.7)';
      else if (kind === 'h') g.fillStyle = grey(0.3);
      else g.fillStyle = rm(0.95, 0);
      g.fill();
    }
    scratches(g, kind, r, 8, '255,255,255', '40,50,60');
    for (let k = 0; k < 2; k++) stain(g, kind, r() * C, r() * C, 12 + r() * 26, 10 + r() * 18, 'rgba(40,44,46,ALPHA)', 0.2, 0.7);
  });
  mottle(s.ga, x0, y0, C, C, { seed: 100 + i, scale: 30, amount: 0.07, grain: 0.03 });
  heightNoise(s.gh, x0, y0, C, C, { seed: 110 + i, scale: 30, amount: 0.02, grain: 0.006 });
}

export function floorTextures() {
  const s = new Sheet(C * FLOOR_ATLAS_N);
  const R = (i) => rng(700 + i * 17);
  for (const i of FLOOR_CELLS.plate) steelCell(s, i, '#8c6238', R(i), { rust: 0.6, rustCol: '112,66,26', diamond: i === 3, metal: 0.3, rough: 0.62 });
  for (const i of FLOOR_CELLS.plateDark) steelCell(s, i, '#585c60', R(i), { rust: 0.4, metal: 0.45 });
  for (const i of FLOOR_CELLS.wood) woodCell(s, i, R(i));
  for (const i of FLOOR_CELLS.tileBlue) ceramicCell(s, i, R(i), [[108, 134, 152], [118, 144, 160]], { groutCol: [56, 72, 82] });
  for (const i of FLOOR_CELLS.checker) ceramicCell(s, i, R(i), [[130, 114, 86], [98, 86, 66]], { groutCol: [54, 42, 28], rough: 0.5, chips: 3 });
  for (const i of FLOOR_CELLS.tread) steelCell(s, i, '#5d6354', R(i), { tread: true, rivets: false, rust: 0.5 });
  for (const i of FLOOR_CELLS.plateBlue) steelCell(s, i, '#52626a', R(i), { rust: 0.5 });
  for (const i of FLOOR_CELLS.deck) steelCell(s, i, '#5a5c5c', R(i), { tread: i === FLOOR_CELLS.deck[2], rust: 0.6 });

  // field: green anti-slip mat with drain slots
  for (const i of FLOOR_CELLS.mat) {
    const x0 = (i % FLOOR_ATLAS_N) * C, y0 = Math.floor(i / FLOOR_ATLAS_N) * C, r = R(i);
    s.cell(x0, y0, C, C, (g, kind) => {
      if (kind === 'a') g.fillStyle = 'rgb(58,76,60)';
      else if (kind === 'h') g.fillStyle = grey(0.6);
      else g.fillStyle = rm(0.85, 0);
      g.fillRect(0, 0, C, C);
      for (let y = 14; y < C - 8; y += 14) for (let x = 12; x < C - 12; x += 26) {
        if (kind === 'a') g.fillStyle = 'rgba(20,30,22,0.85)';
        else if (kind === 'h') g.fillStyle = grey(0.15);
        else g.fillStyle = rm(1, 0);
        g.fillRect(x + ((y / 14) % 2) * 13, y, 14, 4);
      }
      for (let k = 0; k < 5; k++) stain(g, kind, r() * C, r() * C, 10 + r() * 24, 8 + r() * 18, r() < 0.5 ? 'rgba(70,56,36,ALPHA)' : 'rgba(22,30,22,ALPHA)', 0.35, 0.95); // soil and water marks
      seam(g, kind, 2);
    });
    mottle(s.ga, x0, y0, C, C, { seed: 130 + i, scale: 24, amount: 0.14, grain: 0.05 });
    heightNoise(s.gh, x0, y0, C, C, { seed: 140 + i, scale: 10, amount: 0.04, grain: 0.02 });
  }

  // firing corridor: dark grating
  for (const i of FLOOR_CELLS.grate) {
    const x0 = (i % FLOOR_ATLAS_N) * C, y0 = Math.floor(i / FLOOR_ATLAS_N) * C, r = R(i);
    s.cell(x0, y0, C, C, (g, kind) => {
      if (kind === 'a') g.fillStyle = 'rgb(74,78,82)';
      else if (kind === 'h') g.fillStyle = grey(0.7);
      else g.fillStyle = rm(0.55, 0.5);
      g.fillRect(0, 0, C, C);
      for (let y = 9; y < C - 8; y += 15) for (let x = 9; x < C - 8; x += 15) {
        if (kind === 'a') g.fillStyle = 'rgb(12,13,14)';
        else if (kind === 'h') g.fillStyle = grey(0.05);
        else g.fillStyle = rm(1, 0);
        g.fillRect(x, y, 9, 9);
      }
      scratches(g, kind, r, 10);
      for (let k = 0; k < 3; k++) stain(g, kind, r() * C, r() * C, 12 + r() * 22, 10 + r() * 16, 'rgba(100,56,26,ALPHA)', 0.3, 0.95);
      seam(g, kind, 2.5);
    });
    mottle(s.ga, x0, y0, C, C, { seed: 150 + i, scale: 24, amount: 0.12, grain: 0.05 });
  }

  // door threshold: steel sill with hazard edges and the slot the door slides in
  {
    const i = FLOOR_CELLS.door[0], x0 = (i % FLOOR_ATLAS_N) * C, y0 = Math.floor(i / FLOOR_ATLAS_N) * C, r = R(i);
    s.cell(x0, y0, C, C, (g, kind) => {
      if (kind === 'a') g.fillStyle = 'rgb(70,72,74)';
      else if (kind === 'h') g.fillStyle = grey(0.6);
      else g.fillStyle = rm(0.5, 0.5);
      g.fillRect(0, 0, C, C);
      hazard(g, kind, 0, 4, C, 16, 8);
      hazard(g, kind, 0, C - 20, C, 16, 8);
      scratches(g, kind, r, 26);
      seam(g, kind, 2);
    });
    mottle(s.ga, x0, y0, C, C, { seed: 161, scale: 24, amount: 0.14, grain: 0.05 });
  }
  // lever base: hazard frame around a plate
  {
    const i = FLOOR_CELLS.hazard[0], x0 = (i % FLOOR_ATLAS_N) * C, y0 = Math.floor(i / FLOOR_ATLAS_N) * C, r = R(i);
    s.cell(x0, y0, C, C, (g, kind) => {
      hazard(g, kind, 0, 0, C, C, 11);
      if (kind === 'a') g.fillStyle = 'rgb(82,84,86)';
      else if (kind === 'h') g.fillStyle = grey(0.7);
      else g.fillStyle = rm(0.5, 0.5);
      g.fillRect(18, 18, C - 36, C - 36);
      if (kind === 'h') {
        g.fillStyle = grey(0.6);
        g.fillRect(0, 0, C, 18); g.fillRect(0, C - 18, C, 18); g.fillRect(0, 0, 18, C); g.fillRect(C - 18, 0, 18, C);
      }
      scratches(g, kind, r, 20);
      seam(g, kind, 2);
    });
    mottle(s.ga, x0, y0, C, C, { seed: 171, scale: 24, amount: 0.16, grain: 0.05 });
  }
  // floor vent
  {
    const i = FLOOR_CELLS.vent[0], x0 = (i % FLOOR_ATLAS_N) * C, y0 = Math.floor(i / FLOOR_ATLAS_N) * C;
    s.cell(x0, y0, C, C, (g, kind) => {
      if (kind === 'a') g.fillStyle = 'rgb(60,62,64)';
      else if (kind === 'h') g.fillStyle = grey(0.7);
      else g.fillStyle = rm(0.5, 0.55);
      g.fillRect(0, 0, C, C);
      for (let y = 12; y < C - 10; y += 12) {
        if (kind === 'a') g.fillStyle = 'rgb(10,10,11)';
        else if (kind === 'h') g.fillStyle = grey(0.05);
        else g.fillStyle = rm(1, 0);
        g.fillRect(10, y, C - 20, 6);
      }
      seam(g, kind, 3);
    });
    mottle(s.ga, x0, y0, C, C, { seed: 181, scale: 24, amount: 0.12, grain: 0.05 });
  }
  return sheetTextures(s, { strength: 2.2, cell: C });
}
