// Procedural low-poly models for the look-dev mockup (method C: top-down 3D).
// Everything is built in code: primitive geometry + MeshStandardMaterial and two small
// procedural canvas textures. No external assets.
//
// Conventions: 1 unit = 1 tile, Y up, each model's base sits at local y = 0 and (except
// makeHull) is centered on its footprint. Characters face +x.
import * as THREE from 'three';

// ---------------------------------------------------------------- palette
const C = {
  steel: 0x555a5e, steelDark: 0x34383b, steelLight: 0x7b8185, steelCap: 0x696f73,
  rust: 0x6e4630, rustDark: 0x4a2f22, grime: 0x25272a,
  hazard: 0xc8a024, black: 0x161718, red: 0x9c2f22,
  wood: 0x6a543c, woodDark: 0x4a3a2a, cloth: 0x7b3d34, linen: 0xb9b3a2, soil: 0x2e241c, leaf: 0x4f7a3c,
  fur: 0x80593a, furDark: 0x5a3d28, furLight: 0xd2bb9a, nose: 0x1d1512,
  work: 0xcf7f22, workDark: 0x8c5418, belt: 0x3a2c20,
  armor: 0x345a60, armorLight: 0x55808a, armorDark: 0x1c2f33, gun: 0x1b1d20,
  ash: 0x2f2c2a, ashMid: 0x4f4a45, bone: 0xa39d8f, boneDark: 0x7d776b, maw: 0x30100e,
  rock: 0x403e3b,
};

// ---------------------------------------------------------------- shared caches
const matCache = new Map();
function M(color, rough = 0.85, metal = 0.1) {
  const key = `${color}|${rough}|${metal}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, flatShading: true });
    matCache.set(key, m);
  }
  return m;
}
const steel = () => M(C.steel, 0.75, 0.35);
const steelDark = () => M(C.steelDark, 0.8, 0.35);
const steelLight = () => M(C.steelLight, 0.65, 0.4);

// Emissive materials are never shared: the scene toggles them per object.
function glow(color, intensity = 1) {
  return new THREE.MeshStandardMaterial({
    color: 0x111111, emissive: color, emissiveIntensity: intensity, roughness: 0.4, metalness: 0, flatShading: true,
  });
}

const geoCache = new Map();
function G(key, make) {
  let g = geoCache.get(key);
  if (!g) { g = make(); geoCache.set(key, g); }
  return g;
}
const unitBox = () => G('box', () => new THREE.BoxGeometry(1, 1, 1));
const cylGeo = (rt, rb, seg) => G(`cyl|${rt}|${rb}|${seg}`, () => new THREE.CylinderGeometry(rt, rb, 1, seg));
const sphGeo = (ws = 8, hs = 6) => G(`sph|${ws}|${hs}`, () => new THREE.SphereGeometry(1, ws, hs));
const coneGeo = (seg) => G(`cone|${seg}`, () => new THREE.ConeGeometry(1, 1, seg));

function box(parent, w, h, d, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(unitBox(), mat);
  m.scale.set(w, h, d); m.position.set(x, y, z); parent.add(m); return m;
}
// Upright cylinder, y = center.
function cyl(parent, rt, rb, h, seg, mat, x = 0, y = 0, z = 0) {
  const k = Math.max(rt, rb) || 1;
  const m = new THREE.Mesh(cylGeo(+(rt / k).toFixed(3), +(rb / k).toFixed(3), seg), mat);
  m.scale.set(k, h, k); m.position.set(x, y, z); parent.add(m); return m;
}
function ball(parent, rx, ry, rz, mat, x = 0, y = 0, z = 0, ws = 8, hs = 6) {
  const m = new THREE.Mesh(sphGeo(ws, hs), mat);
  m.scale.set(rx, ry, rz); m.position.set(x, y, z); parent.add(m); return m;
}
function cone(parent, r, h, seg, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(coneGeo(seg), mat);
  m.scale.set(r, h, r); m.position.set(x, y, z); parent.add(m); return m;
}
const UP = new THREE.Vector3(0, 1, 0);
// Tapered strut from point a to point b (radius ra at a, rb at b).
function strut(parent, a, b, ra, rb, seg, mat) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const k = Math.max(ra, rb);
  const m = new THREE.Mesh(cylGeo(+(rb / k).toFixed(3), +(ra / k).toFixed(3), seg), mat);
  m.scale.set(k, len, k);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(UP, dir.normalize());
  parent.add(m); return m;
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function finish(group) {
  group.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return group;
}

// Tiny deterministic RNG (mulberry32).
function rng(seed) {
  let a = (seed | 0) + 0x6d2b79f5;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- procedural textures
let hazardTex = null;
function hazardMat() {
  if (!hazardTex) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    g.fillStyle = '#17181a'; g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#c8a024';
    for (let i = -64; i < 128; i += 32) {
      g.beginPath(); g.moveTo(i, 64); g.lineTo(i + 16, 64); g.lineTo(i + 80, 0); g.lineTo(i + 64, 0); g.fill();
    }
    // grime
    const r = rng(7);
    for (let i = 0; i < 260; i++) {
      g.fillStyle = `rgba(20,16,12,${0.15 + r() * 0.3})`;
      g.fillRect(r() * 64, r() * 64, 1 + r() * 3, 1 + r() * 2);
    }
    hazardTex = new THREE.CanvasTexture(c);
    hazardTex.colorSpace = THREE.SRGBColorSpace;
    hazardTex.wrapS = hazardTex.wrapT = THREE.RepeatWrapping;
    hazardTex.magFilter = THREE.NearestFilter;
  }
  const key = 'hazardMat';
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.8, metalness: 0.15, flatShading: true });
    matCache.set(key, m);
  }
  return m;
}

// Deck plating: a 4x4-tile sheet with seams on tile borders, rivets, scuffs and rust.
function deckTexture() {
  const T = 128, N = 4;
  const c = document.createElement('canvas'); c.width = c.height = T * N;
  const g = c.getContext('2d');
  const r = rng(1234);
  for (let ty = 0; ty < N; ty++) for (let tx = 0; tx < N; tx++) {
    const v = 66 + Math.floor(r() * 16);
    g.fillStyle = `rgb(${v},${v + 4},${v + 7})`;
    g.fillRect(tx * T, ty * T, T, T);
  }
  for (let i = 0; i < 5000; i++) {
    const d = r() < 0.5 ? 0 : 255;
    g.fillStyle = `rgba(${d},${d},${d},${0.03 + r() * 0.05})`;
    g.fillRect(r() * T * N, r() * T * N, 1 + r() * 3, 1 + r() * 3);
  }
  for (let i = 0; i < 26; i++) { // rust and oil blotches
    const x = r() * T * N, y = r() * T * N, rad = 10 + r() * 34;
    const gr = g.createRadialGradient(x, y, 1, x, y, rad);
    const oil = r() < 0.35;
    gr.addColorStop(0, oil ? 'rgba(14,14,16,0.5)' : 'rgba(110,62,34,0.5)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < 60; i++) { // scuff lines
    g.strokeStyle = `rgba(160,165,170,${0.05 + r() * 0.08})`; g.lineWidth = 1;
    const x = r() * T * N, y = r() * T * N;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 60, y + (r() - 0.5) * 60); g.stroke();
  }
  for (let i = 0; i <= N; i++) { // seams
    g.fillStyle = 'rgba(12,13,15,0.85)';
    g.fillRect(i * T - 2, 0, 4, T * N); g.fillRect(0, i * T - 2, T * N, 4);
    g.fillStyle = 'rgba(150,156,160,0.22)';
    g.fillRect(i * T + 2, 0, 1, T * N); g.fillRect(0, i * T + 2, T * N, 1);
  }
  for (let ty = 0; ty < N; ty++) for (let tx = 0; tx < N; tx++) { // rivets
    for (const [ox, oy] of [[12, 12], [T - 12, 12], [12, T - 12], [T - 12, T - 12], [T / 2, 12], [T / 2, T - 12], [12, T / 2], [T - 12, T / 2]]) {
      const x = tx * T + ox, y = ty * T + oy;
      g.fillStyle = 'rgba(15,16,18,0.9)'; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill();
      g.fillStyle = 'rgba(140,146,150,0.8)'; g.beginPath(); g.arc(x - 1, y - 1, 2, 0, 7); g.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

// ---------------------------------------------------------------- 1. wall
const DIRS = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };
const WALL_H = 0.75, WALL_T = 0.6;

function rivet(parent, x, y, z) { return box(parent, 0.045, 0.03, 0.045, steelDark(), x, y, z); }

export function makeWall(mask = {}) {
  const g = new THREE.Group();
  // center post: a touch taller and wider than the arms so joints read as bolted pillars
  box(g, 0.64, WALL_H, 0.64, steel(), 0, WALL_H / 2, 0);
  box(g, 0.5, 0.03, 0.5, steelLight(), 0, WALL_H + 0.005, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) rivet(g, sx * 0.21, WALL_H + 0.03, sz * 0.21);
  box(g, 0.7, 0.1, 0.7, steelDark(), 0, 0.05, 0); // skirt
  for (const k of Object.keys(DIRS)) {
    if (!mask[k]) continue;
    const [dx, dz] = DIRS[k];
    const along = dx !== 0;
    const len = 0.5 - 0.32 + 0.001;
    const cx = dx * (0.32 + len / 2), cz = dz * (0.32 + len / 2);
    const h = WALL_H - 0.025;
    box(g, along ? len : WALL_T, h, along ? WALL_T : len, steel(), cx, h / 2, cz);
    box(g, along ? len : 0.4, 0.02, along ? 0.4 : len, M(C.steelCap, 0.7, 0.35), cx, h + 0.008, cz);
    box(g, along ? len : WALL_T + 0.04, 0.1, along ? WALL_T + 0.04 : len, steelDark(), cx, 0.05, cz);
    // rust streak on the arm top, one side only
    box(g, along ? len : 0.08, 0.012, along ? 0.08 : len, M(C.rust, 0.95, 0.05), cx + (along ? 0 : 0.25), h + 0.004, cz + (along ? 0.25 : 0));
  }
  g.userData.height = WALL_H;
  return finish(g);
}

// ---------------------------------------------------------------- 2. wrecked wall
export function makeWreckedWall(mask = {}) {
  const g = new THREE.Group();
  const seed = (mask.n ? 1 : 0) | (mask.e ? 2 : 0) | (mask.s ? 4 : 0) | (mask.w ? 8 : 0);
  const r = rng(101 + seed * 17);
  // scorched footprint
  box(g, 0.8, 0.015, 0.8, M(C.grime, 1, 0), 0, 0.008, 0);
  // torn post stub
  const stub = box(g, 0.34, 0.1, 0.3, steelDark(), -0.12, 0.05, 0.1); stub.rotation.y = 0.3;
  const stub2 = box(g, 0.16, 0.17, 0.2, steel(), 0.2, 0.085, -0.18); stub2.rotation.set(0.15, -0.5, 0.2);
  // scattered plates
  for (let i = 0; i < 6; i++) {
    const w = 0.16 + r() * 0.2, d = 0.12 + r() * 0.16;
    const p = box(g, w, 0.025, d, i % 3 === 0 ? M(C.rustDark, 0.95, 0.1) : i % 3 === 1 ? steel() : steelLight(),
      (r() - 0.5) * 0.8, 0.03 + r() * 0.06, (r() - 0.5) * 0.8);
    p.rotation.set((r() - 0.5) * 0.7, r() * 3.14, (r() - 0.5) * 0.7);
  }
  // bent beams
  for (let i = 0; i < 3; i++) {
    const a = V((r() - 0.5) * 0.6, 0.02, (r() - 0.5) * 0.6);
    const mid = V(a.x + (r() - 0.5) * 0.4, 0.1 + r() * 0.08, a.z + (r() - 0.5) * 0.4);
    const b = V(mid.x + (r() - 0.5) * 0.35, 0.03, mid.z + (r() - 0.5) * 0.35);
    strut(g, a, mid, 0.022, 0.022, 4, M(C.rust, 0.9, 0.2));
    strut(g, mid, b, 0.022, 0.022, 4, M(C.rust, 0.9, 0.2));
  }
  // ragged stumps where the wall continued
  for (const k of Object.keys(DIRS)) {
    if (!mask[k]) continue;
    const [dx, dz] = DIRS[k];
    const along = dx !== 0;
    const s = box(g, along ? 0.1 : 0.5, 0.2, along ? 0.5 : 0.1, steelDark(), dx * 0.45, 0.1, dz * 0.45);
    s.rotation.set(along ? 0 : 0.15, 0, along ? 0.15 * dx : 0);
    box(g, along ? 0.08 : 0.2, 0.12, along ? 0.2 : 0.08, steel(), dx * 0.38 + (along ? 0 : 0.12), 0.06, dz * 0.38 + (along ? -0.12 : 0));
  }
  g.userData.height = 0.2;
  return finish(g);
}

// ---------------------------------------------------------------- 3. door
export function makeDoor(axis = 'h', open = false) {
  const g = new THREE.Group();
  const d = new THREE.Group(); g.add(d); // built along x, rotated for 'v'
  if (axis === 'v') d.rotation.y = Math.PI / 2;
  // jambs
  for (const s of [-1, 1]) {
    box(d, 0.16, WALL_H, 0.66, steel(), s * 0.42, WALL_H / 2, 0);
    box(d, 0.12, 0.04, 0.56, steelLight(), s * 0.42, WALL_H + 0.005, 0);
    rivet(d, s * 0.42, WALL_H + 0.03, 0.2); rivet(d, s * 0.42, WALL_H + 0.03, -0.2);
  }
  // threshold with hazard edges
  box(d, 0.68, 0.02, 0.66, M(C.grime, 0.9, 0.2), 0, 0.01, 0);
  const t1 = box(d, 0.68, 0.022, 0.08, hazardMat(), 0, 0.012, 0.3);
  const t2 = box(d, 0.68, 0.022, 0.08, hazardMat(), 0, 0.012, -0.3);
  t1.userData.keep = t2.userData.keep = true;
  // leaves: two heavy slabs that retract into the jambs
  const leafH = WALL_H - 0.08;
  for (const s of [-1, 1]) {
    const w = open ? 0.07 : 0.335;
    const cx = s * (open ? 0.305 : 0.17);
    box(d, w, leafH, 0.3, M(0x4b4f48, 0.7, 0.4), cx, leafH / 2, 0);
    box(d, w, 0.03, 0.32, hazardMat(), cx, leafH + 0.012, 0); // striped top, the part seen from above
    if (!open) {
      box(d, 0.05, leafH * 0.6, 0.34, steelDark(), s * 0.03, leafH * 0.5, 0); // interlock bar
      box(d, 0.2, 0.12, 0.34, hazardMat(), cx, leafH * 0.5, 0); // side band
    }
  }
  const lampMat = glow(open ? 0x58d06a : 0xd8402c, 1.2);
  box(d, 0.07, 0.05, 0.07, lampMat, 0.42, WALL_H + 0.05, 0);
  g.userData.emissive = [lampMat];
  g.userData.open = open;
  return finish(g);
}

// ---------------------------------------------------------------- 4. turret
export function makeTurret() {
  const g = new THREE.Group();
  cyl(g, 0.3, 0.33, 0.08, 10, steelDark(), 0, 0.04, 0);
  cyl(g, 0.24, 0.26, 0.05, 10, M(C.hazard, 0.75, 0.2), 0, 0.105, 0); // traverse ring, a yellow collar
  const head = new THREE.Group(); head.position.y = 0.13; g.add(head);
  const hullMat = M(0x6c7468, 0.6, 0.35); // drab green-grey so it parts from the wall steel
  cyl(head, 0.2, 0.23, 0.2, 6, hullMat, -0.02, 0.1, 0);
  box(head, 0.2, 0.16, 0.3, hullMat, 0.14, 0.09, 0); // mantlet
  box(head, 0.16, 0.14, 0.24, steelDark(), -0.2, 0.09, 0); // ammo box at the back
  cyl(head, 0.09, 0.09, 0.03, 6, steelLight(), -0.04, 0.215, 0); // hatch
  for (const s of [-1, 1]) {
    const b = cyl(head, 0.032, 0.032, 0.42, 6, M(C.gun, 0.5, 0.6), 0.42, 0.1, s * 0.08);
    b.rotation.z = -Math.PI / 2;
    const br = cyl(head, 0.045, 0.045, 0.07, 6, steelDark(), 0.6, 0.1, s * 0.08);
    br.rotation.z = -Math.PI / 2; // muzzle brake
  }
  // searchlight pod on the head's left shoulder
  const lensMat = glow(0xcfe6ff, 0);
  const pod = cyl(head, 0.07, 0.055, 0.12, 8, steelDark(), 0.12, 0.26, -0.11);
  pod.rotation.z = -Math.PI / 2;
  const lens = cyl(head, 0.058, 0.058, 0.02, 8, lensMat, 0.185, 0.26, -0.11);
  lens.rotation.z = -Math.PI / 2;
  box(head, 0.04, 0.08, 0.04, steelDark(), 0.1, 0.2, -0.11);
  const muzzle = new THREE.Object3D(); muzzle.position.set(0.66, 0.1, 0); head.add(muzzle);
  const lamp = new THREE.Object3D(); lamp.position.set(0.2, 0.26, -0.11); head.add(lamp);
  g.userData.head = head; g.userData.muzzle = muzzle; g.userData.lamp = lamp;
  g.userData.emissive = [lensMat];
  return finish(g);
}

// ---------------------------------------------------------------- 5. generator
export function makeGenerator() {
  const g = new THREE.Group();
  box(g, 1.1, 0.14, 1.1, steelDark(), 0, 0.07, 0);
  box(g, 1.0, 0.03, 1.0, hazardMat(), 0, 0.15, 0).material = hazardMat();
  const shell = M(0x5d5a50, 0.65, 0.4);
  cyl(g, 0.4, 0.46, 0.46, 8, shell, 0, 0.38, 0);
  cyl(g, 0.44, 0.44, 0.06, 8, steelLight(), 0, 0.63, 0); // top flange
  cyl(g, 0.3, 0.34, 0.1, 8, steelDark(), 0, 0.7, 0); // collar around the core
  const core = glow(0xffa23c, 1.0);
  cyl(g, 0.24, 0.24, 0.06, 12, core, 0, 0.745, 0);
  ball(g, 0.15, 0.09, 0.15, core, 0, 0.76, 0, 8, 4);
  // guard bars over the core
  box(g, 0.66, 0.03, 0.05, steelDark(), 0, 0.79, 0);
  box(g, 0.05, 0.03, 0.66, steelDark(), 0, 0.79, 0);
  for (let i = 0; i < 8; i++) { // flange bolts
    const a = (i + 0.5) * Math.PI / 4;
    rivet(g, Math.cos(a) * 0.39, 0.675, Math.sin(a) * 0.39);
  }
  // cooling fin stacks at the four corners
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const f = box(g, 0.26, 0.4, 0.025, M(0x3f4446, 0.6, 0.5), sx * (0.36 + i * 0.045), 0.36, sz * (0.36 - i * 0.045) + sz * 0.045);
      f.rotation.y = -sx * sz * Math.PI / 4;
    }
  }
  // pipes: two risers and a cable trunk
  const pipe = M(C.rust, 0.7, 0.4);
  cyl(g, 0.045, 0.045, 0.5, 6, pipe, 0.5, 0.39, 0);
  strut(g, V(0.5, 0.62, 0), V(0.3, 0.68, 0), 0.045, 0.045, 6, pipe);
  cyl(g, 0.045, 0.045, 0.4, 6, pipe, -0.5, 0.34, 0.08);
  strut(g, V(-0.5, 0.52, 0.08), V(-0.34, 0.6, 0.05), 0.045, 0.045, 6, pipe);
  box(g, 0.16, 0.22, 0.2, steelDark(), 0, 0.25, 0.5); // junction box
  const gauge = glow(0xffd27a, 0.8);
  box(g, 0.08, 0.05, 0.02, gauge, 0, 0.3, 0.605);
  g.userData.core = core;
  g.userData.emissive = [core, gauge];
  return finish(g);
}

// ---------------------------------------------------------------- 6. lever
export function makeLever(down = false) {
  const g = new THREE.Group();
  box(g, 0.5, 0.06, 0.5, steelDark(), 0, 0.03, 0);
  box(g, 0.34, 0.34, 0.4, M(0x4a4f52, 0.7, 0.35), -0.02, 0.2, 0);
  const top = box(g, 0.36, 0.03, 0.42, hazardMat(), -0.02, 0.385, 0); // striped faceplate
  top.userData.keep = true;
  box(g, 0.26, 0.035, 0.07, M(C.black, 0.9, 0.1), -0.02, 0.39, 0); // slot
  const pivot = new THREE.Group(); pivot.position.set(-0.02, 0.38, 0); g.add(pivot);
  // up: handle leans back (-x) and stands tall; down: thrown forward (+x), nearly flat
  pivot.rotation.z = down ? -1.25 : 0.45;
  cyl(pivot, 0.028, 0.028, 0.36, 6, steelLight(), 0, 0.18, 0);
  const grip = cyl(pivot, 0.06, 0.06, 0.16, 8, M(down ? C.red : C.hazard, 0.6, 0.1), 0, 0.38, 0);
  grip.rotation.x = Math.PI / 2; // T-bar grip across z
  const light = glow(down ? 0xff4a30 : 0x6adf7a, 1.2);
  box(g, 0.07, 0.04, 0.07, light, -0.14, 0.41, 0.15);
  g.userData.emissive = [light];
  g.userData.handle = pivot;
  g.userData.down = down;
  return finish(g);
}

// ---------------------------------------------------------------- 7. combat gear rack
function hangingSuit(parent, x, z) {
  const s = new THREE.Group(); s.position.set(x, 0, z); parent.add(s);
  box(s, 0.22, 0.26, 0.3, M(C.armor, 0.55, 0.35), 0, 0.3, 0); // cuirass
  box(s, 0.05, 0.16, 0.2, M(C.armorLight, 0.5, 0.4), 0.12, 0.32, 0); // chest plate
  for (const sz of [-1, 1]) box(s, 0.18, 0.07, 0.12, M(C.armorLight, 0.5, 0.4), 0, 0.44, sz * 0.19); // pauldrons
  box(s, 0.16, 0.14, 0.24, M(C.armorDark, 0.6, 0.3), 0, 0.11, 0); // leg plates
  ball(s, 0.125, 0.115, 0.125, M(C.armor, 0.5, 0.4), 0.02, 0.58, 0); // helmet
  box(s, 0.2, 0.015, 0.045, M(C.armorLight, 0.5, 0.4), 0.02, 0.69, 0); // crest stripe
  box(s, 0.03, 0.04, 0.15, M(0x9fb9bd, 0.25, 0.2), 0.13, 0.58, 0); // dark visor (unlit)
  for (const sz of [-1, 1]) ball(s, 0.04, 0.04, 0.04, M(C.armor, 0.5, 0.4), 0, 0.67, sz * 0.09, 6, 4); // ear bumps
}

export function makeRack(length = 4, suitsHanging = 0) {
  const g = new THREE.Group();
  const L = length;
  box(g, 0.9, 0.05, L - 0.06, steelDark(), 0, 0.025, 0);
  box(g, 0.08, 0.72, L - 0.06, steel(), -0.41, 0.36, 0); // back panel
  box(g, 0.14, 0.03, L - 0.06, steelLight(), -0.4, 0.735, 0);
  for (let i = 0; i <= L; i++) { // dividers
    const z = -L / 2 + i + (i === 0 ? 0.05 : i === L ? -0.05 : 0);
    box(g, 0.8, 0.6, 0.045, steel(), -0.02, 0.3, z);
    box(g, 0.8, 0.02, 0.07, steelLight(), -0.02, 0.61, z);
  }
  for (let i = 0; i < L; i++) {
    const z = -L / 2 + i + 0.5;
    const rail = cyl(g, 0.018, 0.018, 0.9, 5, steelLight(), -0.2, 0.66, z); // hanger rail
    rail.rotation.x = Math.PI / 2;
    box(g, 0.5, 0.012, 0.7, M(i < suitsHanging ? C.grime : 0x202326, 0.95, 0.1), 0.05, 0.056, z); // slot floor
    box(g, 0.1, 0.03, 0.3, hazardMat(), 0.38, 0.06, z); // toe line
    if (i < suitsHanging) hangingSuit(g, -0.08, z);
    else { // empty: bare hook and a stencilled plate
      box(g, 0.03, 0.1, 0.03, steelLight(), -0.2, 0.6, z);
      box(g, 0.16, 0.014, 0.24, M(0x6b7074, 0.8, 0.2), 0.0, 0.064, z);
    }
  }
  g.userData.length = L; g.userData.suits = suitsHanging;
  return finish(g);
}

// ---------------------------------------------------------------- 8. furniture
export function makeBed() {
  const g = new THREE.Group();
  box(g, 0.84, 0.16, 1.84, steelDark(), 0, 0.1, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.06, 0.34, 0.06, steel(), sx * 0.4, 0.17, sz * 0.9);
  box(g, 0.84, 0.3, 0.05, steel(), 0, 0.25, -0.91); // headboard
  box(g, 0.76, 0.1, 1.74, M(C.linen, 0.95, 0), 0, 0.23, 0); // mattress
  box(g, 0.8, 0.07, 1.1, M(C.cloth, 0.95, 0), 0, 0.3, 0.3); // blanket
  box(g, 0.8, 0.075, 0.12, M(0x9a5a4c, 0.95, 0), 0, 0.3, -0.3); // folded edge
  const p = box(g, 0.5, 0.08, 0.3, M(0xd6d0bf, 0.95, 0), 0, 0.31, -0.63); p.rotation.y = 0.08;
  return finish(g);
}

export function makeWorkbench(len = 2) {
  const g = new THREE.Group();
  const W = len - 0.12;
  box(g, W, 0.07, 0.8, M(C.wood, 0.9, 0), 0, 0.46, 0);
  box(g, W, 0.02, 0.08, steelLight(), 0, 0.5, 0.36); // steel edge
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.07, 0.43, 0.07, steelDark(), sx * (W / 2 - 0.06), 0.215, sz * 0.33);
  box(g, W - 0.2, 0.03, 0.6, steelDark(), 0, 0.14, 0); // lower shelf
  box(g, W, 0.3, 0.04, steel(), 0, 0.62, -0.4); // back board
  // vise
  const vx = -W / 2 + 0.22;
  box(g, 0.2, 0.08, 0.18, M(0x38525a, 0.6, 0.4), vx, 0.54, 0.22);
  box(g, 0.05, 0.14, 0.2, M(0x38525a, 0.6, 0.4), vx - 0.06, 0.61, 0.22);
  box(g, 0.05, 0.14, 0.2, M(0x38525a, 0.6, 0.4), vx + 0.07, 0.61, 0.22);
  const sc = cyl(g, 0.015, 0.015, 0.24, 5, steelLight(), vx + 0.16, 0.58, 0.22); sc.rotation.z = Math.PI / 2;
  // tools
  const hx = 0.05;
  const hh = box(g, 0.26, 0.03, 0.035, M(C.woodDark, 0.9, 0), hx, 0.51, 0.1); hh.rotation.y = 0.5;
  const hd = box(g, 0.06, 0.06, 0.13, steelDark(), hx + 0.11, 0.525, 0.04); hd.rotation.y = 0.5;
  const wr = box(g, 0.3, 0.02, 0.04, steelLight(), hx + 0.1, 0.505, -0.18); wr.rotation.y = -0.3;
  box(g, 0.3, 0.14, 0.18, M(C.red, 0.7, 0.2), W / 2 - 0.25, 0.565, -0.2); // toolbox
  box(g, 0.2, 0.03, 0.03, steelDark(), W / 2 - 0.25, 0.655, -0.2);
  const gear = cyl(g, 0.08, 0.08, 0.03, 8, M(C.rust, 0.7, 0.4), W / 2 - 0.3, 0.51, 0.2);
  gear.rotation.y = 0.3;
  return finish(g);
}

export function makeCrate() {
  const g = new THREE.Group();
  box(g, 0.66, 0.5, 0.66, M(C.wood, 0.9, 0), 0, 0.25, 0);
  for (const s of [-1, 1]) {
    box(g, 0.7, 0.06, 0.08, M(C.woodDark, 0.9, 0), 0, 0.5, s * 0.3);
    box(g, 0.08, 0.06, 0.7, M(C.woodDark, 0.9, 0), s * 0.3, 0.5, 0);
    box(g, 0.08, 0.5, 0.7, M(C.woodDark, 0.9, 0), s * 0.31, 0.25, 0);
  }
  const d = box(g, 0.74, 0.03, 0.07, M(C.woodDark, 0.9, 0), 0, 0.515, 0); d.rotation.y = Math.PI / 4;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.1, 0.04, 0.1, steel(), sx * 0.3, 0.52, sz * 0.3);
  return finish(g);
}

export function makeShelf() {
  const g = new THREE.Group();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.05, 0.8, 0.05, steelDark(), sx * 0.42, 0.4, sz * 0.2);
  for (const y of [0.12, 0.44, 0.76]) box(g, 0.9, 0.035, 0.46, steel(), 0, y, 0);
  // goods on the top tier (what the camera sees)
  box(g, 0.24, 0.16, 0.28, M(C.wood, 0.9, 0), -0.28, 0.86, 0);
  cyl(g, 0.07, 0.07, 0.18, 8, M(0x2f6068, 0.6, 0.3), 0.0, 0.87, 0.08);
  cyl(g, 0.07, 0.07, 0.18, 8, M(C.red, 0.6, 0.3), 0.02, 0.87, -0.1);
  cyl(g, 0.06, 0.06, 0.12, 8, steelLight(), 0.16, 0.84, 0.02);
  box(g, 0.2, 0.1, 0.3, M(0x878067, 0.9, 0), 0.32, 0.83, 0);
  // lower tiers
  box(g, 0.3, 0.2, 0.3, M(C.woodDark, 0.9, 0), -0.2, 0.56, 0);
  box(g, 0.34, 0.16, 0.3, M(0x4c5a4a, 0.9, 0), 0.22, 0.22, 0);
  return finish(g);
}

export function makePlanter() {
  const g = new THREE.Group();
  box(g, 0.84, 0.26, 0.84, M(0x4b4f48, 0.8, 0.3), 0, 0.13, 0);
  box(g, 0.9, 0.05, 0.9, steel(), 0, 0.27, 0);
  box(g, 0.76, 0.04, 0.76, M(C.soil, 1, 0), 0, 0.29, 0);
  const r = rng(55);
  for (let ix = -1; ix <= 1; ix++) for (let iz = -1; iz <= 1; iz++) {
    const x = ix * 0.24 + (r() - 0.5) * 0.06, z = iz * 0.24 + (r() - 0.5) * 0.06;
    const h = 0.14 + r() * 0.12;
    const leafM = M(r() < 0.5 ? C.leaf : 0x628c44, 0.9, 0);
    ball(g, 0.09 + r() * 0.03, h * 0.5, 0.09 + r() * 0.03, leafM, x, 0.31 + h * 0.5, z, 6, 4);
    for (let k = 0; k < 3; k++) {
      const a = r() * 6.28;
      const lf = box(g, 0.14, 0.012, 0.05, leafM, x + Math.cos(a) * 0.07, 0.34 + r() * 0.06, z + Math.sin(a) * 0.07);
      lf.rotation.set(0, -a, 0.4);
    }
  }
  return finish(g);
}

// ---------------------------------------------------------------- 9. lamp fixture
export function makeLampFixture() {
  const g = new THREE.Group();
  const lens = glow(0xffc98a, 1.0);
  cyl(g, 0.1, 0.16, 0.07, 8, steelDark(), 0, 0.045, 0); // shade (local y=0 is the lens plane)
  cyl(g, 0.06, 0.09, 0.03, 8, lens, 0, 0.095, 0); // glowing cap seen from above
  cyl(g, 0.11, 0.11, 0.02, 8, lens, 0, 0.0, 0); // lens seen from below
  cyl(g, 0.012, 0.012, 0.16, 4, steelDark(), 0, 0.19, 0); // drop rod
  g.userData.emissive = [lens];
  return finish(g);
}

// ---------------------------------------------------------------- 10. hull
export function makeHull(w = 8, h = 6) {
  const g = new THREE.Group();
  const M0 = 0.35, DECK_Y = 0.12;
  const x0 = -M0, x1 = w + M0, z0 = -M0, z1 = h + M0;
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, W = x1 - x0, D = z1 - z0;
  // deck slab with plated top
  const tex = deckTexture();
  tex.repeat.set(W / 4, D / 4);
  tex.offset.set(x0 / 4, -z1 / 4);
  const topMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, metalness: 0.3 });
  const side = steelDark();
  const slab = new THREE.Mesh(new THREE.BoxGeometry(W, 0.1, D), [side, side, topMat, side, side, side]);
  slab.position.set(cx, DECK_Y - 0.05, cz); g.add(slab);
  // raised rim (gunwale) around the deck edge
  const rim = M(0x41464a, 0.75, 0.35);
  box(g, W + 0.08, 0.06, 0.1, rim, cx, DECK_Y + 0.0, z0 - 0.01);
  box(g, W + 0.08, 0.06, 0.1, rim, cx, DECK_Y + 0.0, z1 + 0.01);
  box(g, 0.1, 0.06, D + 0.08, rim, x0 - 0.01, DECK_Y + 0.0, cz);
  box(g, 0.1, 0.06, D + 0.08, rim, x1 + 0.01, DECK_Y + 0.0, cz);
  // tracks
  const TW = 0.85, SP = 0.25, TL = D + 0.5;
  const treads = [];
  const beltMat = M(0x1c1d1f, 0.9, 0.2), padMat = M(0x3c3f42, 0.75, 0.4);
  const padGeo = unitBox();
  for (const s of [-1, 1]) {
    const tx = s < 0 ? x0 - 0.06 - TW / 2 : x1 + 0.06 + TW / 2;
    box(g, TW, 0.07, TL, beltMat, tx, 0.035, cz); // belt
    // tread pads as one instanced mesh, grouped so the scene can slide it along z
    const tg = new THREE.Group(); tg.position.set(tx, 0, cz); g.add(tg);
    const n = Math.floor((TL - 0.1) / SP);
    const inst = new THREE.InstancedMesh(padGeo, padMat, n * 2);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (let i = 0; i < n; i++) {
      const z = -((n - 1) * SP) / 2 + i * SP;
      m4.compose(V(0, 0.085, z), q, V(TW - 0.04, 0.03, SP * 0.62)); inst.setMatrixAt(i * 2, m4);
      m4.compose(V(0, 0.105, z), q, V(TW * 0.3, 0.02, SP * 0.3)); inst.setMatrixAt(i * 2 + 1, m4); // grouser lug
    }
    inst.instanceMatrix.needsUpdate = true;
    tg.add(inst); treads.push(tg);
    // outer skirt with road-wheel hubs
    const ox = tx + s * (TW / 2 + 0.03);
    box(g, 0.06, 0.07, TL - 0.5, steelDark(), ox, 0.1, cz);
    const nw = Math.max(3, Math.round((TL - 0.8) / 0.9));
    for (let i = 0; i < nw; i++) {
      const z = cz - (TL - 0.9) / 2 + (i * (TL - 0.9)) / (nw - 1);
      const wh = cyl(g, 0.11, 0.11, 0.07, 8, M(0x4a4e50, 0.7, 0.4), ox + s * 0.03, 0.07, z); wh.rotation.z = Math.PI / 2;
      const hub = cyl(g, 0.045, 0.045, 0.09, 6, M(C.rust, 0.8, 0.3), ox + s * 0.04, 0.07, z); hub.rotation.z = Math.PI / 2;
    }
    // sprocket housings hide the belt ends (and the slide of the pads)
    for (const e of [-1, 1]) {
      const hz = cz + e * (TL / 2 - 0.08);
      box(g, TW + 0.1, 0.15, 0.34, M(0x3b3f42, 0.75, 0.4), tx, 0.075, hz);
      box(g, TW - 0.2, 0.02, 0.1, hazardMat(), tx, 0.158, hz);
    }
    // fender strip between deck and track
    box(g, 0.08, 0.05, D - 0.2, steel(), tx - s * (TW / 2 + 0.02), 0.115, cz);
  }
  // front plow at the north (-z) edge
  const PW = W + 2 * (TW + 0.1);
  const blade = box(g, PW, 0.46, 0.07, M(0x40403c, 0.7, 0.45), cx, 0.15, z0 - 0.52);
  blade.rotation.x = -0.95; // leans forward: lower lip ahead, top back toward the deck
  const lip = box(g, PW, 0.05, 0.1, steelLight(), cx, 0.03, z0 - 0.71);
  lip.rotation.x = -0.3;
  box(g, PW - 0.2, 0.03, 0.12, hazardMat(), cx, 0.27, z0 - 0.36);
  const nb = Math.max(2, Math.round(W / 2.5));
  for (let i = 0; i <= nb; i++) { // braces
    const bx = x0 + 0.3 + (i * (W - 0.6)) / nb;
    strut(g, V(bx, 0.1, z0), V(bx, 0.12, z0 - 0.5), 0.05, 0.05, 4, steelDark());
  }
  const nt = Math.round(PW / 0.6);
  for (let i = 0; i < nt; i++) { // teeth
    const t = box(g, 0.14, 0.05, 0.16, steelLight(), cx - PW / 2 + 0.3 + (i * (PW - 0.6)) / (nt - 1), 0.03, z0 - 0.8);
    t.rotation.x = -0.25;
  }
  // rear: tow beam and exhaust stubs
  box(g, W * 0.6, 0.08, 0.14, steelDark(), cx, 0.07, z1 + 0.14);
  for (const s of [-1, 1]) {
    cyl(g, 0.07, 0.08, 0.22, 6, M(C.rustDark, 0.8, 0.4), cx + s * W * 0.22, 0.2, z1 + 0.16);
    cyl(g, 0.05, 0.05, 0.02, 6, M(C.black, 1, 0), cx + s * W * 0.22, 0.315, z1 + 0.16);
  }
  g.userData.treads = treads;
  g.userData.treadSpacing = SP; // slide each treads[i].position.z within +-SP/2 (wrap) to fake motion
  g.userData.deckY = DECK_Y;
  g.userData.bounds = { x0: x0 - TW - 0.2, x1: x1 + TW + 0.2, z0: z0 - 0.9, z1: z1 + 0.3 };
  return finish(g);
}

// ---------------------------------------------------------------- 11. otter
const OTTER_POSES = {
  //        lean   armL  armR  legL   legR   tail
  idle:  { lean: 0.0, aL: 0.1, aR: 0.1, lL: 0, lR: 0, tail: 0.15 },
  walk:  { lean: -0.08, aL: 0.55, aR: -0.5, lL: -0.035, lR: 0.035, tail: 0.25 },
  run:   { lean: -0.38, aL: 1.0, aR: -0.9, lL: -0.07, lR: 0.07, tail: 0.55 },
  work:  { lean: -0.28, aL: 1.25, aR: 1.0, lL: 0, lR: 0.02, tail: 0.1 },
  carry: { lean: 0.06, aL: 1.2, aR: 1.2, lL: -0.03, lR: 0.03, tail: 0.2 },
  aim:   { lean: -0.12, aL: 1.45, aR: 1.25, lL: 0.04, lR: -0.04, tail: 0.1 },
  lever: { lean: -0.1, aL: 2.2, aR: 0.2, lL: 0.02, lR: -0.02, tail: 0.3 },
  sleep: { lean: 0.0, aL: 0.5, aR: 0.5, lL: 0, lR: 0, tail: 0.0 },
  flee:  { lean: -0.3, aL: 2.7, aR: 2.9, lL: 0.07, lR: -0.07, tail: 0.7 },
};

export function makeOtter(outfit = 'work', pose = 'idle', opts = {}) {
  // opts.serious: a grim variant for comparison (leaner, taller, smaller head, muted colors)
  const serious = !!opts.serious;
  const K = serious ? { ...C, fur: 0x4a3a2e, furDark: 0x2c221a, furLight: 0x7d6f60, work: 0x5d5446, workDark: 0x3a342c, armor: 0x2a3436, armorLight: 0x3e4a4d, armorDark: 0x161c1e } : C;
  const g = new THREE.Group();
  const P = OTTER_POSES[pose] ?? OTTER_POSES.idle;
  const combat = outfit === 'combat';
  const root = new THREE.Group(); g.add(root);
  const fur = M(K.fur, 0.9, 0), furDark = M(K.furDark, 0.9, 0), furLight = M(K.furLight, 0.9, 0);
  const suit = combat ? M(K.armor, 0.5, 0.35) : M(K.work, 0.85, 0);
  const suit2 = combat ? M(K.armorLight, 0.45, 0.4) : M(K.workDark, 0.85, 0);
  const emissive = [];

  // legs and feet (attached to root so a lean pivots at the hips)
  for (const [s, off] of [[-1, P.lL], [1, P.lR]]) {
    cyl(root, 0.05, 0.045, 0.09, 6, suit, off, 0.075, s * 0.065);
    box(root, 0.1, 0.04, 0.075, combat ? M(K.armorDark, 0.6, 0.3) : furDark, off + 0.02, 0.02, s * 0.065);
  }
  // tail: thick, tapering, dragging behind
  const tb = V(-0.09, 0.1, 0);
  const tt = V(-0.09 - Math.cos(P.tail) * 0.21, 0.035 + Math.sin(P.tail) * 0.16, 0);
  strut(root, tb, tt, 0.068, 0.026, 6, furDark);
  ball(root, 0.027, 0.027, 0.027, furDark, tt.x, tt.y, tt.z, 6, 4);
  const body = new THREE.Group(); body.position.set(0, 0.09, 0); body.rotation.z = P.lean; root.add(body);
  ball(body, 0.125, 0.135, 0.14, suit, 0, 0.13, 0); // chubby torso
  if (combat) {
    box(body, 0.06, 0.12, 0.17, suit2, 0.105, 0.15, 0); // chest plate
    for (const s of [-1, 1]) box(body, 0.12, 0.05, 0.1, suit2, 0.0, 0.235, s * 0.135); // pauldrons
    box(body, 0.08, 0.15, 0.16, M(K.armorDark, 0.6, 0.3), -0.135, 0.15, 0); // pack
  } else {
    ball(body, 0.128, 0.035, 0.143, M(K.belt, 0.9, 0.1), 0, 0.075, 0, 8, 4); // tool belt
    box(body, 0.03, 0.06, 0.08, suit2, 0.118, 0.15, 0.04); // chest pocket
    box(body, 0.05, 0.08, 0.06, M(K.belt, 0.9, 0.1), -0.02, 0.07, -0.145); // pouch
    ball(body, 0.09, 0.03, 0.1, fur, 0.015, 0.25, 0, 8, 4); // fur ruff at the open collar
  }
  // head: big, round, ~45% of the height
  const head = new THREE.Group(); head.position.set(0.03, 0.31, 0); body.add(head);
  head.rotation.z = -P.lean * 0.7; // keep looking ahead while leaning
  ball(head, 0.125, 0.118, 0.13, fur, 0, 0, 0);
  ball(head, 0.07, 0.052, 0.085, furLight, 0.085, -0.035, 0, 8, 4); // muzzle
  ball(head, 0.024, 0.02, 0.03, M(K.nose, 0.4, 0), 0.15, -0.015, 0, 6, 4); // nose
  if (combat) {
    const helm = M(K.armor, 0.45, 0.4);
    const sh = new THREE.Mesh(G('helm', () => new THREE.SphereGeometry(1, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.58)), helm);
    sh.scale.set(0.142, 0.135, 0.147); sh.position.set(-0.005, 0.008, 0); head.add(sh);
    for (const s of [-1, 1]) { ball(head, 0.05, 0.05, 0.036, furDark, -0.015, 0.118, s * 0.118, 6, 4); ball(head, 0.026, 0.028, 0.02, furLight, -0.005, 0.12, s * 0.125, 6, 4); } // fur ears out through helmet slots
    const crest = glow(0xffa040, 0.6); box(head, 0.24, 0.02, 0.05, crest, -0.01, 0.137, 0); emissive.push(crest); // amber crest stripe (reads in the dark)
    const visor = glow(0x9fe8ff, 0.7);
    box(head, 0.03, 0.028, 0.13, visor, 0.112, 0.045, 0);
    emissive.push(visor);
  } else {
    for (const s of [-1, 1]) {
      ball(head, 0.042, 0.042, 0.03, furDark, -0.01, 0.1, s * 0.098, 6, 4); // ears
      ball(head, 0.02, 0.022, 0.012, M(K.nose, 0.3, 0), 0.105, 0.03, s * 0.062, 6, 4); // eyes
    }
  }
  // arms: pivot at the shoulder, +angle swings forward
  const mkArm = (s, ang) => {
    const a = new THREE.Group(); a.position.set(0.02, 0.2, s * 0.135); a.rotation.z = ang; body.add(a);
    cyl(a, 0.038, 0.034, 0.1, 6, suit, 0, -0.05, 0);
    ball(a, 0.04, 0.04, 0.04, combat ? M(K.armorDark, 0.6, 0.3) : furDark, 0, -0.12, 0, 6, 4);
    return a;
  };
  const armL = mkArm(-1, P.aL); mkArm(1, P.aR);

  // props
  if (combat && pose !== 'sleep') {
    const gun = new THREE.Group(); body.add(gun);
    box(gun, 0.14, 0.05, 0.035, M(K.gun, 0.5, 0.5), 0, 0, 0);
    box(gun, 0.26, 0.026, 0.026, M(K.gun, 0.45, 0.6), 0.19, 0.008, 0);
    box(gun, 0.05, 0.07, 0.03, M(K.gun, 0.5, 0.5), -0.02, -0.05, 0);
    box(gun, 0.05, 0.02, 0.02, M(K.steelLight, 0.4, 0.5), 0.04, 0.035, 0);
    if (pose === 'aim') { gun.position.set(0.17, 0.21, 0.07); gun.rotation.z = -P.lean; }
    else if (pose === 'run' || pose === 'flee') { gun.position.set(0.1, 0.13, 0.13); gun.rotation.set(0, 0.2, 0.5); }
    else { gun.position.set(0.13, 0.13, 0.05); gun.rotation.set(0, 0.5, -0.25); } // slung across the chest
  }
  if (pose === 'carry') {
    box(body, 0.15, 0.13, 0.2, M(K.wood, 0.9, 0), 0.19, 0.15, 0);
    box(body, 0.16, 0.02, 0.05, M(K.woodDark, 0.9, 0), 0.19, 0.22, 0);
  }
  if (pose === 'work' && !combat) { // wrench in the leading paw
    const wr = box(armL, 0.03, 0.16, 0.03, M(K.steelLight, 0.4, 0.5), 0.02, -0.19, 0);
    wr.rotation.z = 0.3;
    box(armL, 0.06, 0.04, 0.04, M(K.steelLight, 0.4, 0.5), 0.045, -0.27, 0);
  }
  if (serious) {
    head.scale.setScalar(0.7); head.position.y += 0.05;
    body.scale.set(0.82, 1.32, 0.82);
    for (const c of root.children) if (c !== body) c.scale.y *= 1.35;
  }
  if (pose === 'sleep') { // on its back, head toward -x, tail toward +x
    root.rotation.z = Math.PI / 2;
    root.position.set(0.26, 0.13, 0);
  }
  g.userData.emissive = emissive;
  g.userData.outfit = outfit; g.userData.pose = pose;
  return finish(g);
}

// ---------------------------------------------------------------- 12. monster
// Limb targets for the +z side, in body-space design units: [knee, foot] for front / mid / rear.
const MONSTER_POSES = {
  approach: {
    y: 0.2, pitch: 0, roll: 0, jaw: 0.32,
    limbs: [[V(0.5, 0.5, 0.36), V(0.86, 0, 0.44)], [V(0.06, 0.56, 0.5), V(0.16, 0, 0.8)], [V(-0.46, 0.48, 0.42), V(-0.74, 0, 0.6)]],
  },
  cling: {
    y: 0.44, pitch: 0.6, roll: 0, jaw: 0.5, x: -0.08,
    limbs: [[V(0.46, 1.08, 0.3), V(0.84, 0.92, 0.24)], [V(0.2, 0.8, 0.5), V(0.68, 0.5, 0.5)], [V(-0.5, 0.42, 0.42), V(-0.62, 0, 0.56)]],
  },
  enter: {
    y: 0.13, pitch: -0.06, roll: 0, jaw: 0.42,
    limbs: [[V(0.56, 0.3, 0.24), V(0.92, 0, 0.3)], [V(0.12, 0.33, 0.36), V(0.34, 0, 0.42)], [V(-0.5, 0.3, 0.3), V(-0.86, 0, 0.34)]],
  },
  dead: {
    y: 0.1, pitch: 0, roll: 0.5, jaw: 0.75,
    limbs: [[V(0.4, 0.3, 0.3), V(0.3, 0.05, 0.1)], [V(0.06, 0.34, 0.34), V(0.12, 0.06, 0.12)], [V(-0.32, 0.28, 0.3), V(-0.2, 0.05, 0.1)]],
  },
};

export function makeMonster(pose = 'approach') {
  const g = new THREE.Group();
  const P = MONSTER_POSES[pose] ?? MONSTER_POSES.approach;
  const S = new THREE.Group(); S.scale.setScalar(0.85); g.add(S); // design units -> ~1.3 long
  const hide = M(C.ash, 0.32, 0.05); // dark, wet
  const hideMid = M(C.ashMid, 0.5, 0.05);
  const bone = M(C.bone, 0.6, 0.05), boneDark = M(C.boneDark, 0.65, 0.05);

  const body = new THREE.Group();
  body.position.set(P.x ?? 0, P.y, 0); body.rotation.set(P.roll, 0, P.pitch); S.add(body);
  // gaunt trunk: deep ribbed chest, starved waist, narrow hips
  ball(body, 0.27, 0.12, 0.2, hide, 0.12, 0, 0, 7, 4);
  ball(body, 0.24, 0.06, 0.085, hideMid, -0.16, 0, 0, 6, 4);
  ball(body, 0.17, 0.09, 0.14, hide, -0.4, 0, 0, 7, 4);
  ball(body, 0.16, 0.065, 0.09, hideMid, 0.4, 0.01, 0, 6, 4); // neck
  for (let i = 0; i < 4; i++) { // ribs showing through the hide
    for (const s of [-1, 1]) {
      const rb = box(body, 0.028, 0.025, 0.17, boneDark, 0.27 - i * 0.09, 0.035, s * 0.13);
      rb.rotation.set(s * 0.55, s * 0.25, 0);
    }
  }
  // bone grown through the back: a chipped shoulder shield, bare vertebrae, a hip plate
  const sh1 = cyl(body, 0.15, 0.19, 0.05, 5, bone, 0.14, 0.115, 0); sh1.rotation.y = Math.PI; sh1.scale.z = 0.12;
  box(body, 0.2, 0.03, 0.07, boneDark, 0.14, 0.15, 0);
  for (let i = 0; i < 4; i++) {
    const vb = box(body, 0.06, 0.05, 0.07, i % 2 ? bone : boneDark, -0.06 - i * 0.075, 0.06, 0); vb.rotation.z = 0.3;
    const sp = cone(body, 0.018, 0.09, 4, bone, -0.07 - i * 0.075, 0.11, 0); sp.rotation.z = 0.6;
  }
  const hp = cyl(body, 0.12, 0.14, 0.04, 5, boneDark, -0.4, 0.085, 0); hp.scale.z = 0.1;
  // tail: short bony taper
  const tl = cone(body, 0.055, 0.28, 5, hideMid, -0.68, 0, 0); tl.rotation.z = Math.PI / 2;
  for (let i = 0; i < 2; i++) box(body, 0.05, 0.03, 0.07 - i * 0.025, boneDark, -0.6 - i * 0.08, 0.04, 0);
  // eyeless head: a blunt bone shield, with a maw that splits sideways
  const head = new THREE.Group(); head.position.set(0.52, 0.01, 0); body.add(head);
  const shield = box(head, 0.2, 0.07, 0.2, bone, 0.02, 0.045, 0); shield.rotation.z = -0.12;
  box(head, 0.12, 0.05, 0.12, boneDark, -0.06, 0.07, 0);
  ball(head, 0.1, 0.05, 0.07, M(C.maw, 0.35, 0), 0.1, -0.01, 0, 6, 4); // throat, dark and wet
  for (const s of [-1, 1]) {
    const jaw = new THREE.Group(); jaw.position.set(0.06, -0.01, s * 0.05); jaw.rotation.y = -s * P.jaw; head.add(jaw);
    box(jaw, 0.26, 0.075, 0.055, hideMid, 0.13, 0, 0);
    box(jaw, 0.22, 0.03, 0.06, bone, 0.13, 0.045, 0); // bone cap, readable from above
    for (let i = 0; i < 3; i++) { // teeth along the inner edge
      const t = cone(jaw, 0.014, 0.06, 4, M(0xcfc8b4, 0.4, 0), 0.08 + i * 0.075, 0, -s * 0.04);
      t.rotation.x = -s * Math.PI / 2;
    }
    const hook = cone(jaw, 0.022, 0.08, 4, bone, 0.28, 0, -s * 0.015); hook.rotation.z = -Math.PI / 2; hook.rotation.y = s * 0.5;
  }

  // six long jointed limbs
  body.updateMatrix();
  const shoulders = [V(0.28, 0, 0.13), V(0.02, 0, 0.15), V(-0.28, 0, 0.12)];
  const limbMat = M(0x3d3935, 0.45, 0.05);
  for (const s of [-1, 1]) {
    shoulders.forEach((sh, i) => {
      const a = V(sh.x, sh.y, sh.z * s).applyMatrix4(body.matrix);
      const [k0, f0] = P.limbs[i];
      const stagger = pose === 'approach' ? (s * (i % 2 ? -1 : 1)) * 0.07 : 0; // gait offset, left vs right
      const k = V(k0.x + stagger * 0.5, k0.y, k0.z * s);
      const f = V(f0.x + stagger, f0.y, f0.z * s);
      if (pose === 'dead' && s < 0) { k.y *= 0.5; f.y = 0.03; k.z *= 1.25; } // the low side splays flat
      strut(S, a, k, 0.06, 0.036, 5, limbMat);
      ball(S, 0.05, 0.05, 0.05, boneDark, k.x, k.y, k.z, 5, 4); // knobby joint
      // forearm in two bones with a wrist, ending in a hooked claw
      const w = V().lerpVectors(k, f, 0.62); w.y += 0.05;
      strut(S, k, w, 0.036, 0.026, 5, limbMat);
      ball(S, 0.03, 0.03, 0.03, limbMat, w.x, w.y, w.z, 5, 4);
      const out = V(f.x - k.x, 0, f.z - k.z).normalize();
      const sidev = V(-out.z, 0, out.x);
      for (const c of [-1, 0, 1]) { // three hooked fingers
        const tip = V().copy(f).addScaledVector(out, c === 0 ? 0.07 : 0.03).addScaledVector(sidev, c * 0.06);
        strut(S, w, tip, 0.02, 0.006, 4, bone);
      }
    });
  }
  g.userData.pose = pose;
  return finish(g);
}

// ---------------------------------------------------------------- 13. rock
export function makeRock(seed = 1) {
  const g = new THREE.Group();
  const r = rng(seed * 7919 + 13);
  const size = 0.4 + r() * 0.8;
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  // displace by a hash of the vertex position so duplicated vertices stay welded
  const hash = (x, y, z) => {
    const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed * 19.19) * 43758.5453;
    return s - Math.floor(s);
  };
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const k = Math.round(v.x * 100) / 100, l = Math.round(v.y * 100) / 100, m = Math.round(v.z * 100) / 100;
    const d = 0.72 + hash(k, l, m) * 0.5;
    v.multiplyScalar(d);
    if (v.y < -0.25) v.y = -0.25; // flat underside
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  const shade = 0.85 + r() * 0.3;
  const col = new THREE.Color(C.rock).multiplyScalar(shade);
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: col, roughness: 0.95, metalness: 0, flatShading: true }));
  const sx = size * (0.45 + r() * 0.1), sz = size * (0.32 + r() * 0.18), sy = size * (0.22 + r() * 0.14);
  mesh.scale.set(sx, sy, sz);
  mesh.position.y = sy * 0.25;
  mesh.rotation.y = r() * Math.PI * 2;
  g.add(mesh);
  if (r() < 0.6) { // a chip lying beside it
    const chip = new THREE.Mesh(geo, mesh.material);
    const cs = size * 0.14;
    chip.scale.set(cs, cs * 0.6, cs * 0.8);
    const a = r() * 6.28;
    chip.position.set(Math.cos(a) * sx * 1.15, cs * 0.15, Math.sin(a) * sz * 1.3);
    chip.rotation.y = r() * 6.28;
    g.add(chip);
  }
  g.userData.size = size;
  return finish(g);
}
