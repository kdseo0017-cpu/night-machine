// The wasteland around the machine: a low-poly, slightly bumpy plane with craters, rocks and old track ruts.
import * as THREE from 'three';
import { lin, rng } from './prim.js';

export const GROUND_Y = -0.45;

function hash(ix, iz) {
  let n = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}
const fbm = (x, z) => vnoise(x * 0.35, z * 0.35) * 0.55 + vnoise(x * 0.9, z * 0.9) * 0.3 + vnoise(x * 2.3, z * 2.3) * 0.15;

export function makeGround(map, view) {
  const r = rng(5);
  const craters = [];
  for (let i = 0; i < 44; i++) craters.push({ x: view.x0 + r() * (view.x1 - view.x0), z: view.z0 + r() * (view.z1 - view.z0), rad: 0.5 + r() * r() * 2.2 });
  const bx0 = -3, bx1 = map.w + 3, bz0 = -1, bz1 = map.h + 1;
  const nearBase = (x, z, m) => x > bx0 - m && x < bx1 + m && z > bz0 - m && z < bz1 + m;
  const height = (x, z) => {
    let h = (fbm(x, z) - 0.5) * 0.3 + (vnoise(x * 5.1, z * 5.1) - 0.5) * 0.07;
    for (const c of craters) {
      if (nearBase(c.x, c.z, c.rad)) continue;
      const d = Math.hypot(x - c.x, z - c.z) / c.rad;
      if (d < 1.3) h += d < 1 ? -0.3 * (1 - d * d) + 0.09 * d * d : 0.09 * (1 - (d - 1) / 0.3);
    }
    return GROUND_Y + h;
  };
  const shade = (x, z) => {
    let s = 0.74 + fbm(x + 40, z - 17) * 0.4 + vnoise(x * 3.7 + 9, z * 3.7) * 0.16;
    for (const c of craters) {
      if (nearBase(c.x, c.z, c.rad)) continue;
      const d = Math.hypot(x - c.x, z - c.z) / c.rad;
      if (d < 1) s *= 0.72 + 0.28 * d;
    }
    // Ruts the tracks left behind (the machine came from the bottom of the screen).
    for (const t of map.tracks) if (z > t.y1 - 0.5 && x > t.x0 - 0.1 && x < t.x1 + 0.1) s *= 0.78 + 0.1 * Math.sin(z * 12.6);
    return s;
  };
  return { height, shade, craters, nearBase };
}

export function groundMesh(g, view, material) {
  const w = view.x1 - view.x0, d = view.z1 - view.z0;
  const step = 0.2;
  const geo = new THREE.PlaneGeometry(w, d, Math.round(w / step), Math.round(d / step)).rotateX(-Math.PI / 2).translate((view.x0 + view.x1) / 2, 0, (view.z0 + view.z1) / 2);
  const p = geo.attributes.position;
  const col = new Float32Array(p.count * 3);
  const base = lin('#88807a');
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    p.setY(i, g.height(x, z));
    const s = g.shade(x, z);
    col[i * 3] = base[0] * s;
    col[i * 3 + 1] = base[1] * s;
    col[i * 3 + 2] = base[2] * s;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 6, p.getZ(i) / 6);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.frustumCulled = false;
  return mesh;
}

export function rocks(ctx, g, view, keepClear) {
  const r = rng(77);
  for (let i = 0; i < 260; i++) {
    const x = view.x0 + r() * (view.x1 - view.x0), z = view.z0 + r() * (view.z1 - view.z0);
    const s = 0.05 + r() * r() * r() * 0.36;
    if (g.nearBase(x, z, 0.5) || keepClear(x, z)) continue;
    const v = 0.12 + r() * 0.06;
    ctx.sph('rock', [v, v * 0.9, v * 0.8], s, x, g.height(x, z) + s * 0.25, z, 1 + r() * 0.5, 0.6, 1 + r() * 0.4, r() * 3, 0);
  }
}
