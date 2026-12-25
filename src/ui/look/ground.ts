/**
 * The start terrain: a grey-brown waste with sparse traces of hardy life (docs/ART_DIRECTION.md, "Start terrain").
 *
 *   - calm, warm, darker than the steel of the base: large soft patches of tone
 *   - wide shallow rock steps: flat slabs a hand high, with a sloped rim that catches the light on one side
 *   - low grass and moss in the hostile grammar: chunky tufts and angular patches, matte, dull olive and khaki
 *
 * One piece of ground, 64 x 64 tiles, seamless in x and z, drawn as a grid of copies and slid by the way the machine
 * has driven: it can flow for ever without a rebuild. It is two meshes: the flat part (dirt, rock steps, moss) and the
 * part that throws shadows (stones, grass). The rocks that stop shots and feet are the world's own and not made here.
 */
import * as THREE from 'three';
import { GROUND_Y } from './dims';
import { Cells } from './gl/cells';
import { addFaces, lin, Mesher, paint, shardFaces, type Paint, type Vec3 } from './gl/geo';
import { fbm, rng, type Rng } from './noise';

const P = 64, COLS = 3, ROWS = 2, GRID = 1;
// The copies must cover the view plus the little that small pieces hang over a tile's edge: three copies across
// and two down reach up to 64 tiles to either side and 32 up and down, whatever the zoom or the window's shape.
const VIEW_PAD = 2;
/** What the stencil says where the ground is seen (not in the light version). */
export const GROUND_MARK = 1;
// Everything stays below the level monsters stand on (GROUND_Y), like round 4's ground: marks on the ground
// and feet are never buried by a rock step.
const BASE = GROUND_Y - 0.17, TUFT_TOP = GROUND_Y + 0.2;
const TAU = Math.PI * 2;
const _m = new THREE.Matrix4();
type Flat = [number, number];

// linear albedo. The ground is BROWN earth (director, 2026-12-22): warm against the base's cool steel and against the
// charcoal monsters, which drowned in the earlier grey. Grass
// and moss are dull olive and khaki, never brighter or more saturated than the base.
const DIRT = [lin('#94704c'), lin('#a57f57'), lin('#805f41')] as const; // mid, sandy, dark
const ROCK = lin('#967a5c'), ROCK_RIM = lin('#866b50');
const MOSS = [lin('#62644c'), lin('#6c6b53'), lin('#5a5d48')] as const;
const GRASS = [lin('#727453'), lin('#7d7a59'), lin('#6a6d4e')] as const, STRAW = lin('#918766');
/** How much life one piece of ground carries: clusters, lone tufts, lone moss patches. */
const LIFE = { clusters: 26, tufts: 34, moss: 20 };

const mix3 = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mul3 = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const matte = (c: Vec3): Paint => paint(c, 1, 0);
const wrap = (v: number): number => ((v % P) + P) % P;

/** An irregular angular outline around (cx, cz): n points, radius R, squashed by `flat` along a random axis. */
function outline(r: Rng, cx: number, cz: number, R: number, n: number, rough: number, flat: number): Flat[] {
  const a0 = r() * TAU, phi = r() * Math.PI, cp = Math.cos(phi), sp = Math.sin(phi), out: Flat[] = [];
  for (let i = 0; i < n; i++) {
    const a = a0 + ((i + (r() - 0.5) * 0.7) * TAU) / n, rad = R * (1 - rough * r());
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad * flat;
    out.push([cx + x * cp - z * sp, cz + x * sp + z * cp]);
  }
  return out;
}
const inside = (poly: readonly Flat[], x: number, z: number): boolean => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i] as Flat, b = poly[j] as Flat;
    if ((a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
};
const shrink = (poly: readonly Flat[], cx: number, cz: number, by: number): Flat[] => poly.map((p) => { const dx = p[0] - cx, dz = p[1] - cz, l = Math.hypot(dx, dz) || 1, g = Math.min(by, l * 0.6); return [p[0] - (dx / l) * g, p[1] - (dz / l) * g]; });
const moved = (poly: readonly Flat[], dx: number, dz: number): Flat[] => poly.map((p) => [p[0] + dx, p[1] + dz]);

/** The tile as two meshers: `flat` (dirt, rock steps, moss: only receives shadows) and `life` (stones, grass: casts them). */
function buildTile(): { flat: Mesher; life: Mesher } {
  const r = rng(51015), F = new Mesher(), S = new Mesher();
  /** A face that looks up (whatever order its points come in). */
  const face = (G: Mesher, pts: Vec3[], P0: Paint): void => {
    let ny = 0;
    for (let i = 0; i < pts.length; i++) { const a = pts[i] as Vec3, b = pts[(i + 1) % pts.length] as Vec3; ny += (a[2] - b[2]) * (a[0] + b[0]); }
    G.fan(ny < 0 ? pts.slice().reverse() : pts, P0);
  };
  /** A flat cap from its centre, so an outline with a hollow still fills cleanly. */
  const cap = (G: Mesher, poly: readonly Flat[], cx: number, cz: number, y: number, P0: Paint): void => {
    for (let i = 0; i < poly.length; i++) { const a = poly[i] as Flat, b = poly[(i + 1) % poly.length] as Flat; face(G, [[cx, y, cz], [a[0], y, a[1]], [b[0], y, b[1]]], P0); }
  };

  // ---- the dirt: one calm sheet; its tone drifts in large soft patches (the noise repeats with the tile)
  const tone = (x: number, z: number): Vec3 => {
    const f = fbm(x / 16, z / 16, 31, 3, P / 16), g = fbm(x / 8 + 3, z / 8, 47, 2, P / 8);
    const c = f < 0.5 ? mix3(DIRT[2], DIRT[0], f * 2) : mix3(DIRT[0], DIRT[1], (f - 0.5) * 2);
    return mul3(c, 0.9 + g * 0.2);
  };
  const n = P / GRID, row: number[] = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) row.push(F.v(i * GRID, BASE, j * GRID, 0, 1, 0, matte(tone(i * GRID, j * GRID))));
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = row[j * (n + 1) + i] as number; F.q(a, a + n + 1, a + n + 2, a + 1); }

  // ---- wide shallow rock steps. A step that hangs over the tile's edge is also drawn on the far side, so every
  //      copy of the tile is whole by itself.
  const ledges: { poly: Flat[]; y: number }[] = [];
  const ledge = (cx: number, cz: number, R: number, y0: number, h: number, depth: number): void => {
    const poly = outline(r, cx, cz, R, 6 + Math.floor(r() * 4), 0.26, 0.5 + r() * 0.5), w = 0.14 + r() * 0.2;
    const top = shrink(poly, cx, cz, w), k = 0.92 + r() * 0.16, y1 = y0 + h;
    const cRim = matte(mul3(mix3(ROCK_RIM, tone(cx, cz), 0.35), k)), dip = (r() - 0.35) * 0.03;
    // the top is a few broad facets, each a touch lighter or darker: a slab of rock, not a paper cut-out
    const tops = top.map(() => matte(mul3(mix3(ROCK, tone(cx, cz), 0.35), k * (0.95 + r() * 0.1))));
    for (const dx of [-P, 0, P]) for (const dz of [-P, 0, P]) {
      if (cx + dx + R < 0 || cx + dx - R > P || cz + dz + R < 0 || cz + dz - R > P) continue;
      const t = moved(top, dx, dz), o = moved(poly, dx, dz);
      for (let i = 0; i < t.length; i++) { const a = t[i] as Flat, b = t[(i + 1) % t.length] as Flat; face(F, [[cx + dx, y1 + dip, cz + dz], [a[0], y1, a[1]], [b[0], y1, b[1]]], tops[i] as Paint); }
      for (let i = 0; i < o.length; i++) {
        const j = (i + 1) % o.length, ti = t[i] as Flat, tj = t[j] as Flat, oi = o[i] as Flat, oj = o[j] as Flat;
        face(F, [[ti[0], y1, ti[1]], [tj[0], y1, tj[1]], [oj[0], y0 - 0.03, oj[1]], [oi[0], y0 - 0.03, oi[1]]], cRim);
      }
      ledges.push({ poly: t, y: y1 });
    }
    // a second, smaller step on top of some
    if (depth < 1 && r() < 0.45) ledge(cx + (r() - 0.5) * R * 0.5, cz + (r() - 0.5) * R * 0.4, R * (0.42 + r() * 0.2), y1, 0.035 + r() * 0.035, depth + 1);
  };
  for (let i = 0; i < 34; i++) ledge(r() * P, r() * P, 2.2 + r() * r() * 4.6, BASE, 0.04 + r() * 0.045, 0);
  const heightAt = (x: number, z: number): number => {
    let y = BASE;
    for (const l of ledges) if (l.y > y && inside(l.poly, x, z)) y = l.y;
    return y;
  };
  /** The height under a disc of radius R, or null where it would straddle the edge of a step. */
  const level = (x: number, z: number, R: number): number | null => {
    const y = heightAt(x, z);
    for (let i = 0; i < 6; i++) if (Math.abs(heightAt(x + Math.cos(i * 1.047) * R, z + Math.sin(i * 1.047) * R) - y) > 1e-6) return null;
    return y;
  };

  // ---- small loose stones (they pass under the machine)
  for (let i = 0; i < 230; i++) {
    const x = r() * P, z = r() * P, size = 0.05 + r() * r() * 0.16, y = heightAt(x, z);
    const faces = shardFaces(r, size, size * (0.45 + r() * 0.3), size * (0.6 + r() * 0.5), 6, { depth: [0.42, 0.9] });
    const cc = mul3(mix3(ROCK, tone(x, z), 0.3), 0.85 + r() * 0.3);
    S.at(x, y + size * 0.2, z, r() * TAU, () => addFaces(S, faces, matte(cc), { paintFn: (_nx, ny) => matte(mul3(cc, ny > 0.5 ? 1.12 : ny > -0.1 ? 0.78 : 0.5)) }), (r() - 0.5) * 0.5, (r() - 0.5) * 0.5);
  }

  // ---- scree: beds of flat chips, so the dirt is not one empty fill (no shadows: they are part of the floor)
  const chip = (x: number, z: number, R: number): void => {
    x = wrap(x); z = wrap(z);
    const y = heightAt(x, z), poly = outline(r, x, z, R, 4 + Math.floor(r() * 2), 0.4, 0.5 + r() * 0.5), c = mul3(mix3(ROCK, tone(x, z), 0.55), 0.84 + r() * 0.3);
    const tx = (r() - 0.5) * 0.5, tz = (r() - 0.5) * 0.5;
    face(F, poly.map((p): Vec3 => [p[0], y + 0.012 + R * 0.25 + (p[0] - x) * tx + (p[1] - z) * tz, p[1]]), matte(c));
  };
  for (let i = 0; i < 26; i++) {
    const cx = r() * P, cz = r() * P, R = 1.5 + r() * 3;
    for (let k = 0, nC = 10 + Math.floor(r() * 22); k < nC; k++) { const a = r() * TAU, d = Math.sqrt(r()) * R; chip(cx + Math.cos(a) * d, cz + Math.sin(a) * d, 0.05 + r() * r() * 0.13); }
  }
  for (let i = 0; i < 260; i++) chip(r() * P, r() * P, 0.04 + r() * r() * 0.1);

  // ---- traces of life: the same places at every density, more of them as it goes up
  const L = LIFE;
  /** Moss: a few overlapping angular sheets, lighter toward the middle. */
  const moss = (q: Rng, x: number, z: number, R: number): boolean => {
    x = wrap(x); z = wrap(z);
    const y = level(x, z, R * 0.8);
    if (y === null) return false;
    const c = MOSS[Math.floor(q() * 3)] as Vec3, k = 0.92 + q() * 0.16, lobes = 2 + Math.floor(q() * 3);
    for (let i = 0; i < lobes; i++) {
      const a = q() * TAU, d = i ? R * (0.35 + q() * 0.45) : 0, lx = x + Math.cos(a) * d, lz = z + Math.sin(a) * d, lr = R * (i ? 0.45 + q() * 0.3 : 0.8);
      if (level(lx, lz, lr * 0.8) !== y) continue;
      cap(F, outline(q, lx, lz, lr, 5 + Math.floor(q() * 3), 0.4, 0.6 + q() * 0.4), lx, lz, y + 0.006 + i * 0.002, matte(mul3(c, k * (0.9 + q() * 0.08))));
    }
    const ix = x + (q() - 0.5) * R * 0.3, iz = z + (q() - 0.5) * R * 0.3;
    cap(F, outline(q, ix, iz, R * 0.5, 5, 0.35, 0.7), ix, iz, y + 0.02, matte(mul3(c, k * 1.08)));
    return true;
  };
  /**
   * Grass: a chunky clump, not blades. A low star-shaped mound of broad facets with a second, smaller star on
   * top; from above it reads as one faceted rosette about half a tile to a tile across.
   */
  const star = (x: number, y: number, z: number, R: number, h: number, n: number, turn: number, cIn: Vec3, cOut: Vec3, q: Rng, closed: boolean): void => {
    const top: Vec3 = [x, Math.min(y + h, TUFT_TOP), z], ring: Vec3[] = [];
    for (let i = 0; i < n * 2; i++) {
      const a = turn + (i * Math.PI) / n + (q() - 0.5) * 0.3, rad = i % 2 ? R * (0.5 + q() * 0.16) : R * (0.74 + q() * 0.26);
      ring.push([x + Math.cos(a) * rad, y + (i % 2 ? 0 : 0.035), z + Math.sin(a) * rad]);
    }
    for (let i = 0; i < n * 2; i++) {
      const a = ring[i] as Vec3, b = ring[(i + 1) % (n * 2)] as Vec3, shade = 0.9 + q() * 0.2;
      const pa = matte(mul3(i % 2 ? cIn : cOut, shade)), pb = matte(mul3(i % 2 ? cOut : cIn, shade));
      S.tri(top, b, a, matte(mul3(cIn, shade * 0.92)), pb, pa);
    }
    // the underside closes the shape: it is what throws the clump's shadow
    if (closed) for (let i = 1; i + 1 < n * 2; i++) S.tri(ring[0] as Vec3, ring[i] as Vec3, ring[i + 1] as Vec3, matte(mul3(cIn, 0.5)));
  };
  const tuft = (q: Rng, x: number, z: number, s: number): void => {
    x = wrap(x); z = wrap(z);
    const y = heightAt(x, z), c = GRASS[Math.floor(q() * 3)] as Vec3, k = 0.9 + q() * 0.2, n = 4 + Math.floor(q() * 3), R = (0.3 + q() * 0.18) * s, turn = q() * TAU;
    const tip = mul3(mix3(c, STRAW, 0.45 + q() * 0.4), k), side = q() * TAU;
    star(x, y, z, R, 0.13 * s, n, turn, mul3(c, k * 0.84), tip, q, true);
    // a smaller lump grown against its side, and a crown on top: the outline is a clump, not a neat star
    star(x + Math.cos(side) * R * 0.7, y, z + Math.sin(side) * R * 0.7, R * (0.5 + q() * 0.2), 0.1 * s, 4, turn + 0.9, mul3(c, k * 0.8), tip, q, false);
    star(x + (q() - 0.5) * R * 0.3, y + 0.06 * s, z + (q() - 0.5) * R * 0.3, R * (0.45 + q() * 0.12), 0.13 * s, 4, turn + 0.5, mul3(c, k), mul3(mix3(c, STRAW, 0.75), k * 1.04), q, false);
  };
  const qt = rng(8102), qm = rng(8103);
  for (let i = 0; i < L.clusters; i++) {
    // a cluster: one or two moss patches with clumps gathered on and around them
    const q = rng(9000 + i), cx = q() * P, cz = q() * P, R = 1.2 + q() * 2.0;
    for (let k = 0, tries = 0, nM = 1 + Math.floor(q() * 2); k < nM && tries < 8; tries++) if (moss(q, cx + (q() - 0.5) * R, cz + (q() - 0.5) * R, 0.6 + q() * 0.8)) k++;
    for (let k = 0, nT = 2 + Math.floor(q() * 5); k < nT; k++) { const a = q() * TAU, d = Math.sqrt(q()) * R; tuft(q, cx + Math.cos(a) * d, cz + Math.sin(a) * d, 0.8 + q() * 0.5); }
  }
  for (let i = 0; i < L.tufts; i++) tuft(qt, qt() * P, qt() * P, 0.8 + qt() * 0.4);
  for (let i = 0, tries = 0; i < L.moss && tries < L.moss * 6; tries++) if (moss(qm, qm() * P, qm() * P, 0.4 + qm() * 0.6)) i++;
  return { flat: F, life: S };
}

export class Ground {
  private readonly flat: THREE.InstancedMesh;
  private readonly life: THREE.InstancedMesh;
  private readonly last = { x: 1e9, y: 1e9, cx: 1e9, cy: 1e9, hx: 0 };

  /** The light picture draws only what is in view: all copies are one mesh then. */
  private readonly cells: Cells[] = [];

  constructor(private readonly scene: THREE.Scene, material: THREE.Material, lean = false) {
    const made = buildTile();
    if (!lean) {
      // One layer lies on another here, and the upper ones were built last: from the last to the first, and only what
      // lies truly higher wins, the same picture comes out and hardly a place is lit twice. Every place where the ground
      // is seen is marked for the ruts.
      for (const { idx } of [made.flat, made.life]) for (let i = 0, j = idx.length - 3; i < j; i += 3, j -= 3) for (let k = 0; k < 3; k++) [idx[i + k], idx[j + k]] = [idx[j + k] as number, idx[i + k] as number];
      Object.assign(material, { depthFunc: THREE.LessDepth, stencilWrite: true, stencilRef: GROUND_MARK, stencilZPass: THREE.ReplaceStencilOp });
    }
    const make = (mesher: Mesher, name: string, cast: boolean): THREE.InstancedMesh => {
      const o = new THREE.InstancedMesh(mesher.geometry(), material, COLS * ROWS);
      if (lean) this.cells.push(new Cells(o.geometry, Array.from({ length: COLS * ROWS }, (_, i) => ({ x: (i % COLS) * P, z: Math.floor(i / COLS) * P }))));
      o.name = name;
      o.frustumCulled = false;
      o.receiveShadow = true;
      o.castShadow = cast;
      // Drawn after what stands on it and before all that is laid over it: what is hidden anyway costs nothing then.
      o.renderOrder = 2.2;
      scene.add(o);
      return o;
    };
    this.flat = make(made.flat, 'ground', false);
    this.life = make(made.life, 'groundLife', true);
    // What grows on the ground hides a little of it, too.
    if (!lean) this.life.renderOrder = 2.1;
  }

  /** `lift` = how far the hull stands on its jacks: the ground goes down by as much. */
  update(driven: { x: number; y: number }, camera: { x: number; y: number }, half: { x: number; y: number }, lift: number): void {
    this.flat.position.y = this.life.position.y = -lift;
    const L = this.last;
    if (driven.x === L.x && driven.y === L.y && camera.x === L.cx && camera.y === L.cy && half.x === L.hx) return;
    L.x = driven.x;
    L.y = driven.y;
    L.cx = camera.x;
    L.cy = camera.y;
    L.hx = half.x;
    const viewX = half.x + VIEW_PAD, viewZ = Math.min(30, half.y + VIEW_PAD);
    const cols = Math.min(COLS, viewX * 2 <= P ? 2 : 3);
    this.flat.count = this.life.count = cols * ROWS;
    const first = (from: number, way: number): number => { const s = wrap(-way); return s + Math.floor((from - s) / P) * P; };
    const ox = first(camera.x - viewX, driven.x), oz = first(camera.y - viewZ, driven.y);
    if (this.cells.length > 0) {
      this.flat.count = this.life.count = 1;
      _m.makeTranslation(ox, 0, oz);
      this.flat.setMatrixAt(0, _m);
      this.life.setMatrixAt(0, _m);
      for (const c of this.cells) c.view(camera.x - viewX - ox, camera.x + viewX - ox, camera.y - viewZ - oz, camera.y + viewZ - oz);
    } else for (let j = 0; j < ROWS; j++) for (let i = 0; i < cols; i++) {
      _m.makeTranslation(ox + i * P, 0, oz + j * P);
      this.flat.setMatrixAt(j * cols + i, _m);
      this.life.setMatrixAt(j * cols + i, _m);
    }
    this.flat.instanceMatrix.needsUpdate = true;
    this.life.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    for (const m of [this.flat, this.life]) {
      this.scene.remove(m);
      m.geometry.dispose();
      m.dispose();
    }
  }
}
