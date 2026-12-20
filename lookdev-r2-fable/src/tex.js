// All textures are painted by code on canvases. No image files.
import * as THREE from 'three';
import { rng } from './prim.js';

export const ATLAS_N = 4;
const CELL = 128;
export const FLOOR = { woodA: 0, woodB: 1, field: 2, med: 3, hall: 4, lever: 5, kitchen: 6, storage: 7, supply: 8, corridor: 9, hazard: 10, deck: 11, door: 12 };

function noise(g, x0, y0, n, alpha, r) {
  for (let i = 0; i < n; i++) {
    const v = r() < 0.5 ? 0 : 255;
    g.fillStyle = `rgba(${v},${v},${v},${alpha * r()})`;
    g.fillRect(x0 + r() * CELL, y0 + r() * CELL, 1 + r() * 2, 1 + r() * 2);
  }
}

export function floorAtlas() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = CELL * ATLAS_N;
  const g = cv.getContext('2d');
  const r = rng(7);
  const cell = (i, fn) => {
    const x = (i % ATLAS_N) * CELL, y = Math.floor(i / ATLAS_N) * CELL;
    g.save();
    g.beginPath();
    g.rect(x, y, CELL, CELL);
    g.clip();
    g.translate(x, y);
    fn();
    g.restore();
    noise(g, x, y, 260, 0.05, r);
  };
  const wood = (base, seamShift) => () => {
    const cols = [base, '#8a5d36', '#7a5230', '#946740'];
    for (let p = 0; p < 4; p++) {
      g.fillStyle = cols[(p + seamShift) % 4];
      g.fillRect(0, p * 32, CELL, 32);
      g.fillStyle = 'rgba(30,16,6,0.55)';
      g.fillRect(0, p * 32, CELL, 2);
      g.fillRect(((p * 53 + seamShift * 31) % 100) + 10, p * 32, 2, 32);
      g.fillStyle = 'rgba(255,220,170,0.07)';
      g.fillRect(0, p * 32 + 3, CELL, 2);
    }
  };
  const plate = (base, line, opts = {}) => () => {
    g.fillStyle = base;
    g.fillRect(0, 0, CELL, CELL);
    g.strokeStyle = line;
    g.lineWidth = 3;
    g.strokeRect(1.5, 1.5, CELL - 3, CELL - 3);
    if (opts.rivets) {
      g.fillStyle = line;
      for (const [a, b] of [[14, 14], [114, 14], [14, 114], [114, 114]]) g.fillRect(a - 3, b - 3, 6, 6);
    }
    if (opts.tread) {
      g.fillStyle = 'rgba(255,255,255,0.05)';
      for (let y = 20; y < CELL; y += 24) for (let x = 20 + ((y / 24) % 2) * 12; x < CELL - 10; x += 24) g.fillRect(x, y, 10, 3);
    }
  };
  cell(FLOOR.woodA, wood('#84582f', 0));
  cell(FLOOR.woodB, wood('#8f6239', 2));
  cell(FLOOR.field, () => {
    g.fillStyle = '#35513a';
    g.fillRect(0, 0, CELL, CELL);
    g.strokeStyle = '#27402d';
    g.lineWidth = 3;
    g.strokeRect(1.5, 1.5, CELL - 3, CELL - 3);
    g.fillStyle = 'rgba(160,220,140,0.06)';
    for (let y = 12; y < CELL; y += 16) g.fillRect(8, y, CELL - 16, 3);
  });
  cell(FLOOR.med, () => {
    g.fillStyle = '#7fb0cf';
    g.fillRect(0, 0, CELL, CELL);
    g.fillStyle = '#8fc0dc';
    g.fillRect(0, 0, 64, 64);
    g.fillRect(64, 64, 64, 64);
    g.strokeStyle = '#5c8fb0';
    g.lineWidth = 3;
    for (const v of [0, 64, 128]) {
      g.beginPath(); g.moveTo(v, 0); g.lineTo(v, CELL); g.stroke();
      g.beginPath(); g.moveTo(0, v); g.lineTo(CELL, v); g.stroke();
    }
  });
  cell(FLOOR.hall, plate('#6a4530', '#4b2f20', { tread: true, rivets: true }));
  cell(FLOOR.lever, plate('#5b5f63', '#3f4347', { rivets: true }));
  cell(FLOOR.kitchen, () => {
    g.fillStyle = '#a08a58';
    g.fillRect(0, 0, CELL, CELL);
    g.fillStyle = '#8a7447';
    g.fillRect(0, 0, 64, 64);
    g.fillRect(64, 64, 64, 64);
    g.strokeStyle = 'rgba(60,45,20,0.5)';
    g.lineWidth = 2;
    g.strokeRect(1, 1, CELL - 2, CELL - 2);
  });
  cell(FLOOR.storage, plate('#565c50', '#3d4239', { tread: true }));
  cell(FLOOR.supply, plate('#4e5a5c', '#384345', { rivets: true }));
  cell(FLOOR.corridor, () => {
    g.fillStyle = '#42464b';
    g.fillRect(0, 0, CELL, CELL);
    g.fillStyle = '#2c3034';
    for (let y = 8; y < CELL; y += 20) for (let x = 8; x < CELL; x += 20) g.fillRect(x, y, 12, 12);
  });
  cell(FLOOR.hazard, () => {
    g.fillStyle = '#c49a22';
    g.fillRect(0, 0, CELL, CELL);
    g.fillStyle = '#26221c';
    for (let k = -CELL; k < CELL * 2; k += 44) {
      g.beginPath(); g.moveTo(k, 0); g.lineTo(k + 22, 0); g.lineTo(k + 22 - CELL, CELL); g.lineTo(k - CELL, CELL); g.fill();
    }
    g.fillStyle = '#55595c';
    g.fillRect(16, 16, CELL - 32, CELL - 32);
  });
  cell(FLOOR.deck, plate('#4a4d50', '#35383b', { rivets: true, tread: true }));
  cell(FLOOR.door, () => {
    g.fillStyle = '#3c3f42';
    g.fillRect(0, 0, CELL, CELL);
    g.fillStyle = '#c49a22';
    g.fillRect(0, 0, CELL, 10);
    g.fillRect(0, CELL - 10, CELL, 10);
    g.fillRect(0, 0, 10, CELL);
    g.fillRect(CELL - 10, 0, 10, CELL);
  });
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 4;
  return t;
}

/** uv rectangle [u0,v0,u1,v1] of one atlas cell, slightly inset so neighbours do not bleed in. */
export function atlasRect(i) {
  const s = 1 / ATLAS_N, pad = 3 / (CELL * ATLAS_N);
  const cx = i % ATLAS_N, cy = Math.floor(i / ATLAS_N);
  return [cx * s + pad, 1 - (cy + 1) * s + pad, (cx + 1) * s - pad, 1 - cy * s - pad];
}

/** Soft round blob used for smoke, dust and glows. */
export function softSprite() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  gr.addColorStop(0.7, 'rgba(255,255,255,0.14)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Fine grain for the wasteland so the ground is not perfectly smooth. */
export function grainTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const g = cv.getContext('2d');
  const r = rng(99);
  g.fillStyle = '#b4b4b4';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) {
    const v = 120 + Math.floor(r() * 120);
    g.fillStyle = `rgba(${v},${v},${v},${0.25 + r() * 0.5})`;
    const s = 1 + r() * 2.5;
    g.fillRect(r() * 256, r() * 256, s, s);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Diagonal hatch for tiles a turret cannot see. */
export function hatchTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const g = cv.getContext('2d');
  g.strokeStyle = 'rgba(255,255,255,0.9)';
  g.lineWidth = 5;
  for (let k = -64; k < 128; k += 21) {
    g.beginPath(); g.moveTo(k, 64); g.lineTo(k + 64, 0); g.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
