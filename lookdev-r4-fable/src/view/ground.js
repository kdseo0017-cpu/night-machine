// The waste around the machine: one big textured plane plus loose rocks (one instanced mesh).
// When the machine drives, the ground does not get redrawn: its textures slide and the rocks wrap around.
import * as THREE from 'three';
import { Mesher, lin } from './geo.js';
import { GROUND_Y } from './dims.js';
import { rng, hash2 } from '../core/rng.js';

const SIZE_X = 120, SIZE_Z = 90, MACRO_TILES = 37;

function rockGeometry() {
  const b = new Mesher(0.9);
  const base = lin('#6a5f55');
  b.ball(0, 0.12, 0, 0.5, 0.36, 0.42, base, { seg: 8, rings: 5, colFn: (nx, ny) => [base[0] * (0.7 + ny * 0.4), base[1] * (0.7 + ny * 0.4), base[2] * (0.7 + ny * 0.4)] });
  // knock the vertices about so it is a lump, not an egg
  for (let i = 0; i < b.p.length; i += 3) {
    const k = 1 + (hash2(Math.round(b.p[i] * 40), Math.round(b.p[i + 2] * 40 + b.p[i + 1] * 17), 7) - 0.5) * 0.36;
    b.p[i] *= k; b.p[i + 2] *= k;
    b.p[i + 1] = Math.max(0, b.p[i + 1] * (0.8 + (k - 1)));
  }
  const g = b.geometry();
  g.computeVertexNormals();
  return g;
}

export class Ground {
  constructor(mats, scene) {
    this.mats = mats;
    const T = mats.GROUND_TEX_TILES;
    const g = new THREE.PlaneGeometry(SIZE_X, SIZE_Z, 1, 1);
    g.rotateX(-Math.PI / 2);
    // uv in tiles of the ground texture; the three maps share this, the macro map has its own period
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * SIZE_X) / T, (uv.getY(i) * SIZE_Z) / T);
    this.plane = new THREE.Mesh(g, mats.m.ground);
    this.plane.position.y = GROUND_Y;
    this.plane.receiveShadow = true;
    this.plane.name = 'ground';
    scene.add(this.plane);
    const macro = mats.tx.macro;
    macro.repeat.set(T / MACRO_TILES, T / MACRO_TILES);
    this.rocks = new THREE.InstancedMesh(rockGeometry(), mats.m.rock, 160);
    this.rocks.castShadow = true;
    this.rocks.receiveShadow = true;
    this.rocks.name = 'rocks';
    this.rocks.frustumCulled = false;
    scene.add(this.rocks);
    this.seedKey = '';
    this.spots = [];
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
  }

  /** Scatter rocks in the lanes beside the machine (never under it), once per map. */
  layout(bounds, tracks) {
    const key = `${bounds.x0},${bounds.x1},${bounds.z0},${bounds.z1}`;
    if (key === this.seedKey) return;
    this.seedKey = key;
    const r = rng(9107);
    let left = bounds.x0, right = bounds.x1;
    for (const t of tracks) { left = Math.min(left, t.x0); right = Math.max(right, t.x1); }
    this.spots = [];
    const cx = (bounds.x0 + bounds.x1) / 2, cz = (bounds.z0 + bounds.z1) / 2;
    this.center = { x: cx, z: cz };
    for (let i = 0; i < this.rocks.count; i++) {
      const sideLeft = r() < 0.5;
      const d = 1.2 + Math.pow(r(), 1.6) * 32;
      const x = sideLeft ? left - d : right + d;
      const z = cz + (r() - 0.5) * (SIZE_Z - 6);
      const big = r() < 0.12;
      const s = big ? 0.7 + r() * 0.7 : 0.18 + r() * 0.36;
      this.spots.push({ x, z, s, sy: 0.6 + r() * 0.7, rot: r() * 6.28, tilt: (r() - 0.5) * 0.4 });
    }
    this.plane.position.x = cx;
    this.plane.position.z = cz;
  }

  update(travel) {
    const T = this.mats.GROUND_TEX_TILES, { ground } = this.mats.tx, macro = this.mats.tx.macro;
    const off = ((travel / T) % 1 + 1) % 1;
    // the plane's uv origin sits at the plane centre, so sliding the offset is all that is needed
    for (const t of [ground.map, ground.normalMap, ground.ormMap]) t.offset.y = off;
    macro.offset.y = ((travel / MACRO_TILES) % 1 + 1) % 1;
    const span = SIZE_Z - 6, z0 = this.center.z - span / 2;
    for (let i = 0; i < this.spots.length; i++) {
      const s = this.spots[i];
      const z = z0 + ((((s.z - z0 + travel) % span) + span) % span);
      this._e.set(s.tilt, s.rot, 0);
      this._q.setFromEuler(this._e);
      this._m.compose(new THREE.Vector3(s.x, GROUND_Y - 0.02, z), this._q, new THREE.Vector3(s.s, s.s * s.sy, s.s));
      this.rocks.setMatrixAt(i, this._m);
    }
    this.rocks.instanceMatrix.needsUpdate = true;
  }
}
