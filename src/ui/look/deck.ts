/**
 * What the machine is built on, and what is laid into it: floor plates, hull and bumpers, headlamps and exhausts, the
 * light strips along the walls, and the power lines from the heart to the turrets. A few meshes, built again only when
 * the map changes.
 */
import * as THREE from 'three';
import type { LeverScene } from '../lamps';
import { GROUND_Y, POD, WALL_H } from './dims';
import { glow, Mesher, paint, tone, type Paint, type Vec3 } from './gl/geo';
import { sharedUniforms, ZONES } from './gl/lit';
import { materials } from './gl/materials';
import { bare, SIDES, type Hull, type Part } from './hull';
import { P } from './kit/parts';
import type { Strip } from './lightmap';
import { hash2 } from './noise';
import { areasOf, dye, floorOf, scheme, type Area, type Placed } from './scheme';

/** Glowing parts: the first channels are the light zones. */
export const HEAD = ZONES;
/** Two on each side of the machine: it drives any way and never turns. */
export const HEADLAMPS = 8;
export const TAIL = HEAD + HEADLAMPS;
const CHANNELS = TAIL + 1;
const LINES = 24;

const GROOVE = paint('#1a1b1e', 0.75);
const COPPER = paint('#33251c', 0.6, 0.3);
const WHITE = glow('#ffffff', 1);
const LAMP_OFF = paint('#8c8a84', 0.35);
/** The light strip in a wall, on trial [director 2026-12-24]: a thin line, dark by day. How wide it and its ledge are, their colours, and how bright the line itself is; the room gets the light of `Strip`. */
const LINE_OF_LIGHT = { wide: 0.03, ledge: 0.05, off: paint('#34322f', 0.8), bed: paint('#2b2a28', 0.9), bright: 0.2 };

/** A cargo deck; what is left of a wall that was torn off; the ends of its cables. */
const BARE = paint('#6d7178', 0.5, 0.35);
const TORN = paint('#8d9197', 0.6, 0.2);
const WIRE = paint('#d08a4a', 0.4, 0.6);
/** Tiles from a corner to where a bumper begins. */
const BUMPER = POD.wid - POD.side + 0.06;

export interface Headlamp {
  x: number;
  z: number;
  /** -1 or 1: which of the two on its side it is, from the left to the right of one who looks out there. */
  side: number;
  /** The way out from the hull. */
  out: readonly [number, number];
}

/** The two lamps that burn for a way, and which way each of them shines: both of the side that is foremost, or on a slant the last one of each of two sides. */
export function leading({ dx, dy }: { dx: number; dy: number }, lamps: readonly Headlamp[]): { lamp: Headlamp; x: number; z: number }[] {
  const long = Math.hypot(dx, dy) || 1;
  const [x, z] = [dx / long, dy / long];
  // How far each lamp is ahead, seen along the way; the two foremost on sides that look that way.
  const facing = lamps.filter((l) => l.out[0] * x + l.out[1] * z > 0.38);
  if (new Set(facing.map((l) => l.out)).size < 2) return facing.map((lamp) => ({ lamp, x, z }));
  const corner = (l: Headlamp): number => l.x * Math.sign(x) + l.z * Math.sign(z);
  return [...facing].sort((p, q) => corner(q) - corner(p)).slice(0, 2).map((lamp) => ({ lamp, x, z }));
}

export interface DeckPlan {
  hull: Hull;
  /** A wall that stands, or a door: strips hang on walls only. */
  wall: (x: number, y: number) => 'wall' | 'door' | 'wreck' | null;
  scene: LeverScene;
  /** How much of a room a tile is, 0-1 (lightmap.ts). */
  room: (x: number, y: number) => number;
  /** What stands on the deck: it says what each part of the floor is for. */
  things: readonly Placed[];
}

function glowMaterial(chan: THREE.Vector3[]): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'deckGlow',
    uniforms: { uChan: { value: chan } },
    vertexColors: true,
    vertexShader: /* glsl */ `
      attribute float aChan;
      uniform vec3 uChan[${CHANNELS}];
      varying vec3 vCol;
      void main() {
        vCol = color * uChan[int(aChan + 0.5)];
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: 'varying vec3 vCol; void main() { gl_FragColor = vec4(vCol, 1.0); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
}

/** How bright the end of a power line is, at the foot of its gun: it tells which gun is fed. Never more than the scheme gives every line.
 * `along` = how much of that the rest of the line has: 0 = a dark cable, 1 = lit from the heart to the gun. [Claude, for testing] */
const LINE = { fires: 1, idle: 0.28, off: 0.03, along: 0 };

function lineMaterial(filled: Float32Array, bright: Float32Array): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'powerLines',
    uniforms: { uPulse: { value: 0 }, uFilled: { value: filled }, uBright: { value: bright }, uCol: { value: new THREE.Color('#ff7a1c').multiplyScalar(2.6) } },
    vertexShader: /* glsl */ `
      attribute vec4 aLine; // which line, tiles from the heart, side (-1 to 1), tiles to its end
      uniform float uFilled[${LINES}]; uniform float uBright[${LINES}];
      varying vec4 vL;
      void main() {
        int i = int(aLine.x + 0.5);
        vL = vec4(uFilled[i] - aLine.y, aLine.w, uBright[i], aLine.z);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uCol; uniform float uPulse;
      varying vec4 vL;
      void main() {
        // a pulse runs out to the gun when it is switched on; what stays lit is only the end at the gun's foot:
        // a dozen lines lit all the way were a web of orange over every room
        float on = smoothstep(0.0, 0.25, vL.x);
        if (on <= 0.0) discard;
        float pulse = exp(-max(vL.x, 0.0) * 1.6), foot = max(1.0 - smoothstep(0.8, 1.15, vL.y), ${LINE.along.toFixed(2)});
        float core = 0.55 + 0.9 * (1.0 - vL.w * vL.w);
        gl_FragColor = vec4(uCol * core * on * (0.8 * foot * vL.z + 1.3 * pulse * uPulse), 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
}

/** Collects a mesh whose vertices carry one more number: the channel they glow in. */
class Glows {
  readonly m = new Mesher();
  readonly chan: number[] = [];
  add(channel: number, fill: (m: Mesher) => void): void {
    fill(this.m);
    while (this.chan.length < this.m.vertexCount) this.chan.push(channel);
  }
}

export class Deck {
  /** One light per channel. */
  readonly chan = Array.from({ length: CHANNELS }, () => new THREE.Vector3());
  readonly headlamps: Headlamp[] = [];
  /** `out` = the way out from the hull there. */
  readonly exhausts: { x: number; z: number; out: readonly [number, number] }[] = [];
  strips: Strip[] = [];
  /** Small lamps at the edge of a part without walls. */
  edge: Strip[] = [];
  private readonly filled = new Float32Array(LINES);
  private readonly bright = new Float32Array(LINES);
  private readonly glowMat = glowMaterial(this.chan);
  private readonly lineMat = lineMaterial(this.filled, this.bright);
  private readonly root = new THREE.Group();
  private lines: { tile: number; length: number }[] = [];

  constructor(private readonly scene: THREE.Scene) {
    scene.add(this.root);
  }

  private mesh(m: Mesher, material: THREE.Material, name: string, cast: boolean): THREE.Mesh {
    const o = new THREE.Mesh(m.geometry(), material);
    o.name = name;
    o.castShadow = cast;
    o.receiveShadow = true;
    o.matrixAutoUpdate = false;
    o.frustumCulled = false;
    return o;
  }

  private work: Generator<void, void> | null = null;

  /** Builds the deck of this plan at once. */
  build(plan: DeckPlan): void {
    this.start(plan);
    while (!this.go());
  }

  /** Begins the deck of this plan. It takes too long for one picture of a raid, so each `go` does a part of it, and the old deck stays until all of it is ready. */
  start(plan: DeckPlan): void {
    this.work = this.parts(plan);
  }

  /** Goes on with it; says whether nothing is left to do. */
  go(): boolean {
    if (this.work?.next().done !== false) this.work = null;
    return this.work === null;
  }

  private *parts(plan: DeckPlan): Generator<void, void> {
    const { hull, wall } = plan;
    const { box } = hull;
    const floor = new Mesher();
    const solids = new Mesher();
    const glows = new Glows();
    const areas = areasOf(box, (x, y) => hull.has(x, y) && wall(x, y) === null, plan.things);
    for (let y = 0; y < box.h; y++) {
      for (let x = 0; x < box.w; x++) {
        const [tx, ty] = [box.x + x, box.y + y];
        if (!hull.has(tx, ty) || wall(tx, ty) === 'wall') continue;
        if (hull.inside(tx, ty)) this.floorPlate(floor, tx, ty, x, y, areas[x + y * box.w] ?? 'hall');
        else this.barePlate(floor, tx, ty, hull);
      }
    }
    yield;
    for (const p of hull.parts) this.under(hull, p, solids);
    this.joints(plan, solids);
    this.ends(hull, solids, glows);
    this.torn(plan, solids);
    this.layStrips(plan, solids, glows);
    yield;
    const { mesh: current, lines } = this.layLines(plan, solids);
    yield;
    // After what stands on it: a floor that is covered costs nothing then.
    const ground = this.mesh(floor, materials().whole, 'floor', false);
    ground.renderOrder = 1;
    yield;
    const rest = this.mesh(solids, materials().whole, 'deckParts', true);
    yield;
    dye('deck', rest.geometry);
    const g = this.mesh(glows.m, this.glowMat, 'deckGlow', false);
    g.geometry.setAttribute('aChan', new THREE.Float32BufferAttribute(glows.chan, 1));
    g.receiveShadow = false;
    g.renderOrder = 3;
    yield;
    this.clear();
    this.lines = lines;
    this.root.add(current, ground, rest, g);
  }

  /** The floor of a room; `x`, `y` = the tile's place in the box, by which its little differences are drawn. */
  private floorPlate(floor: Mesher, tx: number, ty: number, x: number, y: number, area: Area): void {
    const p: Paint = paint(floorOf(area)[hash2(x, y, 1) < 0.5 ? 0 : 1], 0.5, 0.15);
    const px = tx + 0.5;
    const pz = ty + 0.5;
    floor.box(px, -0.03, pz, 0.97, 0.06, 0.97, tone(p, 0.97 + hash2(x, y, 3) * 0.06));
    // A few plates carry a hatch or rivets, so that the floor is not one even grid.
    const kind = hash2(x, y, 7);
    if (kind < 0.12) floor.box(px, 0.002, pz, 0.56, 0.006, 0.56, tone(p, 0.86), { bevel: 0 });
    else if (kind < 0.4) for (const [a, b] of [[-1, -1], [1, 1]] as const) floor.box(px + a * 0.38, 0.003, pz + b * 0.38, 0.05, 0.008, 0.05, tone(p, 0.72), { bevel: 0 });
  }

  /** A part without walls is a cargo deck: large steel plates of three tiles, bars against slipping, eyes to tie the load to, a low lip round it. */
  private barePlate(floor: Mesher, tx: number, ty: number, { parts, size, has }: Hull): void {
    const p = parts.find((q) => tx >= q.x && ty >= q.y && tx < q.x + size && ty < q.y + size);
    if (!p) return;
    const x = tx - p.x;
    const y = ty - p.y;
    const px = tx + 0.5;
    const pz = ty + 0.5;
    const plate = tone(BARE, 0.94 + hash2(Math.floor(x / 3), Math.floor(y / 3), 5) * 0.12);
    // The gap between two plates is wide, the line between two tiles of one plate only a hair.
    const gap = (i: number): [number, number] => [i % 3 === 0 ? 0.03 : 0.004, i % 3 === 2 ? 0.03 : 0.004];
    const [l, r] = gap(x);
    const [t, b] = gap(y);
    floor.box(px + (l - r) / 2, -0.03, pz + (t - b) / 2, 1 - l - r, 0.06, 1 - t - b, plate, { bevel: 0.012 });
    for (const [a, c] of [[-0.25, -0.25], [0.25, 0.25], [0.25, -0.25], [-0.25, 0.25]] as const) {
      floor.at(px + a, 0.004, pz + c, a * c > 0 ? Math.PI / 4 : -Math.PI / 4, () => floor.box(0, 0, 0, 0.2, 0.01, 0.035, tone(plate, 1.16), { bevel: 0 }));
    }
    if (x % 3 === 1 && y % 3 === 1) {
      floor.cyl(px, 0.004, pz, 0.12, 0.012, 10, tone(BARE, 0.45), { bevel: 0 });
      floor.box(px, 0.016, pz, 0.2, 0.024, 0.045, P.steelL, { bevel: 0.008 });
    }
    for (const [dx, dy] of SIDES) {
      if (has(tx + dx, ty + dy)) continue;
      floor.box(px + dx * 0.46, 0.03, pz + dy * 0.46, dx === 0 ? 1 : 0.08, 0.08, dy === 0 ? 1 : 0.08, tone(BARE, 0.6), { bevel: 0.015 });
    }
  }

  /** The body under one part, its bumpers at the front and the rear between the track pods, and the skirts along its sides. */
  private under(hull: Hull, p: Part, S: Mesher): void {
    const { size, has } = hull;
    const cx = p.x + size / 2;
    const cz = p.y + size / 2;
    S.box(cx, (GROUND_Y - 0.05) / 2 - 0.03, cz, size + 0.02, -GROUND_Y - 0.06, size + 0.02, P.hull, { bevel: 0 });
    for (const side of SIDES) {
      const [dx, dy] = side;
      for (const { from, to } of bare(hull, p, side)) {
        if (dx !== 0) {
          // Where a pod stands under the corner the bumper stops before it.
          const x = dx > 0 ? p.x + size - 1 : p.x;
          const a = from === 0 && !has(x, p.y - 1) ? BUMPER : from;
          const b = to === size && !has(x, p.y + size) ? size - BUMPER : to;
          if (b > a) S.box(cx + dx * (size / 2 + 0.15), -0.05, p.y + (a + b) / 2, 0.3, 0.24, b - a, P.steelD);
        } else {
          const a = Math.max(from, POD.len - 0.45);
          const b = Math.min(to, size - POD.len + 0.45);
          if (b > a) S.box(p.x + (a + b) / 2, -0.06, cz + dy * (size / 2 + 0.05), b - a, 0.16, 0.14, P.steelD);
        }
      }
    }
  }

  /** Where two parts are joined: a dark seam with a clamp over it every third tile. */
  private joints({ hull, wall }: DeckPlan, S: Mesher): void {
    const { parts, size, has } = hull;
    const owner = (x: number, y: number): number => parts.findIndex((p) => x >= p.x && y >= p.y && x < p.x + size && y < p.y + size);
    parts.forEach((p, n) => {
      for (const [dx, dy] of [[1, 0], [0, 1]] as const) {
        for (const at of [0, size]) {
          for (let i = 0; i < size; i++) {
            const x = dx ? p.x + at : p.x + i;
            const y = dy ? p.y + at : p.y + i;
            const other = owner(x - (at ? 0 : dx), y - (at ? 0 : dy));
            if (other <= n || !has(x, y) || !has(x - dx, y - dy)) continue;
            const [cx, cz] = [dx ? x : x + 0.5, dy ? y : y + 0.5];
            S.box(cx, -0.012, cz, dx ? 0.13 : 1, 0.04, dy ? 0.13 : 1, P.black, { bevel: 0 });
            if (i % 3 !== 1 || wall(x, y) === 'wall' || wall(x - dx, y - dy) === 'wall') continue;
            S.box(cx, 0.012, cz, dx ? 0.42 : 0.24, 0.04, dy ? 0.42 : 0.24, P.steel, { bevel: 0.012 });
            for (const s of [-1, 1]) S.cyl(cx + dx * s * 0.14, 0.035, cz + dy * s * 0.14, 0.035, 0.02, 6, P.steelL, { bevel: 0 });
          }
        }
      }
    });
  }

  /** Lamps on all four sides, since any of them may be foremost, and the exhausts, always at the left. */
  private ends(hull: Hull, S: Mesher, G: Glows): void {
    const { box, parts, size, inside } = hull;
    this.headlamps.length = this.exhausts.length = 0;
    for (const out of SIDES) {
      const [dx, dy] = out;
      // The parts that lie outermost on this side, and the edge they end in.
      const edge = dx > 0 ? box.x + box.w : dx < 0 ? box.x : dy > 0 ? box.y + box.h : box.y;
      const ends = parts.filter((p) => (dx !== 0 ? p.x + (dx > 0 ? size : 0) : p.y + (dy > 0 ? size : 0)) === edge).map((p) => (dx !== 0 ? p.y : p.x));
      const [from, to] = [Math.min(...ends), Math.max(...ends) + size];
      for (const k of [-1, 1]) {
        // Out at the corners, beside whatever hangs there.
        const along = (from + to) / 2 + k * ((to - from) / 2 - 1.05);
        const [x, z] = dx !== 0 ? [edge, along] : [along, edge];
        const walled = inside(Math.floor(x - dx * 0.5), Math.floor(z - dy * 0.5));
        const at = (m: Mesher, far: number, y: number, w: number, h: number, d: number, p: Paint, how?: { bevel: number }): Mesher => m.box(x + dx * far, y, z + dy * far, dx !== 0 ? w : d, h, dx !== 0 ? d : w, p, how);
        if (!walled) at(S, 0.12, 0.2, 0.2, 0.44, 0.24, P.steelD);
        at(S, 0.2, 0.62, 0.4, 0.42, 0.56, P.yellow);
        at(S, 0.2, 0.86, 0.46, 0.07, 0.64, P.steelD);
        at(S, 0.41, 0.62, 0.03, 0.23, 0.37, P.glass);
        G.add(HEAD + this.headlamps.length, (m) => {
          at(m, 0.41, 0.62, 0.04, 0.24, 0.38, glow('#fff1cc', 6), { bevel: 0.01 });
          at(m, 0.34, 0.9, 0.07, 0.016, 0.3, glow('#fff1cc', 3), { bevel: 0 });
        });
        // Looking out toward +x the right hand is at +z, toward +y it is at -x.
        this.headlamps.push({ x: x + dx * 0.45, z: z + dy * 0.45, side: dx !== 0 ? k * dx : -k * dy, out });
      }
    }
    const rears = parts.filter((p) => p.x === box.x).map((p) => p.y);
    const rear = { from: Math.min(...rears), to: Math.max(...rears) + size };
    for (const k of [-0.2, 0.2]) {
      const z = (rear.from + rear.to) / 2 + k * size;
      const x = box.x - 0.24;
      S.cyl(x, 0.55, z, 0.17, 1.4, 12, P.iron, { top: P.black });
      S.cyl(x, 1.2, z, 0.2, 0.1, 12, P.orange, { cap: false });
      S.box(box.x - 0.12, 0.32, z, 0.24, 0.54, 0.48, P.steelD);
      S.box(box.x - 0.04, 0.56, z + 0.42, 0.08, 0.05, 0.2, P.glass);
      G.add(TAIL, (m) => m.box(box.x - 0.05, 0.57, z + 0.42, 0.09, 0.05, 0.2, glow('#ff3a20', 3.5)));
      this.exhausts.push({ x, z, out: [-1, 0] });
    }
  }

  /**
   * Where the rim of the closed part has neither a wall nor the wreck of one, a piece of the machine was torn off: stumps
   * of the wall, plates bent outward and the ends of cables lie along that edge until a wall stands there.
   */
  private torn({ hull, wall }: DeckPlan, S: Mesher): void {
    const { box, inside } = hull;
    for (let y = box.y; y < box.y + box.h; y++) {
      for (let x = box.x; x < box.x + box.w; x++) {
        if (!inside(x, y) || wall(x, y) !== null) continue;
        for (const [dx, dy] of SIDES) {
          if (inside(x + dx, y + dy)) continue;
          // Its own frame: z runs out over the edge, x along it.
          const r = (n: number): number => hash2(x * 4 + dx, y * 4 + dy, 200 + n);
          S.at(x + 0.5 + dx * 0.5, 0, y + 0.5 + dy * 0.5, Math.atan2(dx, dy), () => {
            // What is left of the wall's foot: a ragged row of stumps, higher here and there.
            for (let i = 0; i < 3; i++) {
              if (r(i) < 0.2) continue;
              const high = 0.07 + 0.2 * r(i + 3) ** 2;
              const u = -0.34 + i * 0.33 + (r(i + 6) - 0.5) * 0.08;
              S.at(u, high / 2, -0.16 - 0.12 * r(i + 9), (r(i + 12) - 0.5) * 0.5, () => S.box(0, 0, 0, 0.2 + 0.12 * r(i + 15), high, 0.2, tone(TORN, 0.8 + 0.3 * r(i + 18)), { bevel: 0.015 }), (r(i + 21) - 0.3) * 0.5);
            }
            // Plates of the floor, bent up or down over the edge, each with a torn end.
            for (let i = 0; i < 2; i++) {
              const u = -0.26 + i * 0.5 + (r(i + 24) - 0.5) * 0.14;
              const wide = 0.15 + 0.1 * r(i + 26);
              const long = 0.2 + 0.26 * r(i + 28);
              const up = 0.35 + 0.75 * r(i + 30);
              S.at(u, 0.01, -0.02, (r(i + 32) - 0.5) * 0.6, () => {
                const p = tone(P.steelL, 0.62 + 0.3 * r(i + 34));
                const [a, b, c] = [r(i + 36), r(i + 38), r(i + 40)].map((v) => long * (0.55 + 0.6 * v)) as [number, number, number];
                const top: Vec3[] = [[-wide, 0, 0], [-wide * 0.9, 0, a], [-wide * 0.25, 0, b * 0.7], [wide * 0.3, 0, c * 1.15], [wide, 0, a * 0.6], [wide, 0, 0]];
                S.fan(top, p);
                S.fan([...top].reverse(), tone(p, 0.45));
              }, -up * 0.6);
            }
            // Cables: dark, with a bright copper end.
            if (r(42) < 0.62) {
              let [u, v, turn] = [(r(43) - 0.5) * 0.7, -0.1, (r(44) - 0.5) * 1.1];
              const bits = 3 + Math.floor(3 * r(45));
              for (let i = 0; i < bits; i++) {
                const long = 0.17;
                const [nu, nv] = [u + Math.sin(turn) * long, v + Math.cos(turn) * long];
                S.at((u + nu) / 2, 0.045, (v + nv) / 2, turn, () => S.cyl(0, 0, 0, i === bits - 1 ? 0.018 : 0.034, long + 0.02, 6, i === bits - 1 ? WIRE : P.black, { axis: 'z', bevel: 0 }));
                [u, v] = [nu, nv];
                turn += (r(46 + i) - 0.5) * 1.5;
              }
            }
          });
        }
      }
    }
  }

  /**
   * Room light: a slim strip built into the top inner edge of the walls. No bulbs and no fixtures: the light of a room
   * is part of its walls. Each tile-long piece belongs to the zone of the lamp of the lever scene that is nearest.
   */
  private layStrips({ hull, wall, room, scene }: DeckPlan, S: Mesher, G: Glows): void {
    const { box, has, inside, size } = hull;
    this.strips = [];
    this.edge = [];
    const lamps = scene.lamps;
    const zoneOf = (x: number, z: number): number => {
      let best = 0;
      let near = Infinity;
      lamps.forEach((l, i) => {
        const d = (l.x - x) ** 2 + (l.y - z) ** 2;
        if (d < near) {
          near = d;
          best = i;
        }
      });
      return Math.min(ZONES - 1, Math.floor((best / Math.max(1, lamps.length)) * ZONES));
    };
    for (let y = box.y; y < box.y + box.h; y++) {
      for (let x = box.x; x < box.x + box.w; x++) {
        if (!has(x, y) || wall(x, y) !== null) continue;
        // A deck that lies open has none, not even along the outside of the room beside it.
        if (!inside(x, y) && room(x, y) < 0.5) continue;
        for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as const) {
          if (wall(x + dx, y + dy) !== 'wall') continue;
          const ex = x + 0.5 + dx * 0.45;
          const ez = y + 0.5 + dy * 0.45;
          const flat = dy !== 0;
          const zone = zoneOf(ex, ez);
          const { wide, ledge, off, bed, bright } = LINE_OF_LIGHT;
          const [lx, lz] = [x + 0.5 + dx * (0.49 - wide / 2), y + 0.5 + dy * (0.49 - wide / 2)];
          const line = (m: Mesher, up: number, w: number, p: Paint): Mesher => m.box(lx, WALL_H - up, lz, flat ? 1 : w, 0.05, flat ? w : 1, p, { bevel: 0.015 });
          line(S, 0.2, ledge, bed);
          line(S, 0.15, wide, off);
          G.add(zone, (m) => line(m, 0.15, wide, tone(WHITE, bright)));
          this.strips.push({ x: ex - dx * 0.15, z: ez - dy * 0.15, zone });
        }
      }
    }
    // A part without walls has small hooded lamps on its lip instead, three to a side, until a wall takes their place.
    for (const part of hull.parts) {
      if (part.closed) continue;
      for (const side of SIDES) {
        const [dx, dy] = side;
        for (const i of [1, (size - 1) / 2, size - 2]) {
          const x = part.x + (dx === 0 ? i : dx > 0 ? size - 1 : 0);
          const y = part.y + (dy === 0 ? i : dy > 0 ? size - 1 : 0);
          if (has(x + dx, y + dy) || wall(x, y) !== null) continue;
          const ex = x + 0.5 + dx * 0.44;
          const ez = y + 0.5 + dy * 0.44;
          const zone = zoneOf(ex, ez);
          S.at(ex, 0, ez, Math.atan2(-dx, -dy), () => {
            S.box(0, 0.1, 0, 0.3, 0.12, 0.09, P.steelD, { bevel: 0.015 });
            S.box(0, 0.165, 0.03, 0.34, 0.025, 0.15, P.steel, { bevel: 0.008 });
            S.box(0, 0.105, 0.047, 0.22, 0.05, 0.01, LAMP_OFF, { bevel: 0 });
          });
          G.add(zone, (m) => m.at(ex, 0, ez, Math.atan2(-dx, -dy), () => m.box(0, 0.105, 0.05, 0.22, 0.05, 0.012, tone(WHITE, 0.6), { bevel: 0 })));
          this.edge.push({ x: ex - dx * 0.1, z: ez - dy * 0.1, zone });
        }
      }
    }
  }

  /** Power lines: a groove under cover plates on the floor, a tray over the walls. Dark copper without power. */
  private layLines({ wall, scene }: DeckPlan, S: Mesher): { mesh: THREE.Mesh; lines: { tile: number; length: number }[] } {
    const pos: number[] = [];
    const at: number[] = [];
    const idx: number[] = [];
    const lines = scene.lines.slice(0, LINES).map((l) => ({ tile: l.tile, length: 0 }));
    scene.lines.slice(0, LINES).forEach((line, n) => {
      const count = line.points.length / 2;
      const first = at.length;
      let d = 0;
      const high = (i: number): boolean => wall(Math.floor(line.points[2 * i] as number), Math.floor(line.points[2 * i + 1] as number)) === 'wall';
      for (let i = 1; i < count; i++) {
        const ax = line.points[2 * i - 2] as number;
        const az = line.points[2 * i - 1] as number;
        const bx = line.points[2 * i] as number;
        const bz = line.points[2 * i + 1] as number;
        const long = Math.hypot(bx - ax, bz - az);
        if (long < 1e-6) continue;
        const cx = (ax + bx) / 2;
        const cz = (az + bz) / 2;
        const top = wall(Math.floor(cx), Math.floor(cz)) === 'wall' || (high(i) && high(i - 1));
        const y = top ? WALL_H + 0.02 : 0;
        const turn = Math.atan2(-(bz - az), bx - ax);
        const nx = (-(bz - az) / long) * 0.055;
        const nz = ((bx - ax) / long) * 0.055;
        S.at(cx, y, cz, turn, () => {
          S.box(0, 0.004, 0, long + 0.02, 0.01, 0.24, GROOVE, { bevel: 0 });
          S.box(0, 0.011, 0, long + 0.02, 0.008, 0.11, COPPER, { bevel: 0 });
          if (top) for (const s of [-1, 1]) S.box(0, 0.025, s * 0.11, long + 0.02, 0.045, 0.04, P.steel, { bevel: 0 });
          else if (i % 2 === 0) S.box(0, 0.024, 0, 0.15, 0.034, 0.32, tone(P.steel, 0.4 + hash2(i, n, 91) * 0.1));
        });
        const k = pos.length / 3;
        const h = y + 0.018;
        pos.push(ax + nx, h, az + nz, bx + nx, h, bz + nz, bx - nx, h, bz - nz, ax - nx, h, az - nz);
        at.push(n, d, 1, d, n, d + long, 1, d + long, n, d + long, -1, d + long, n, d, -1, d);
        idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
        d += long;
      }
      (lines[n] as { length: number }).length = d;
      for (let i = first; i < at.length; i += 4) at[i + 3] = d - (at[i + 3] as number);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aLine', new THREE.Float32BufferAttribute(at, 4));
    g.setIndex(idx);
    const o = new THREE.Mesh(g, this.lineMat);
    o.name = 'powerLines';
    o.frustumCulled = false;
    o.renderOrder = 3;
    return { mesh: o, lines };
  }

  /**
   * How far the current has run along each line, and how bright its end is: `much` = 1 for a gun that fires, 0 for one that waits,
   * below 0 for one that is off. A gun that is awake before its turn, since it has a target, has its line filled as it wakes.
   */
  current(scene: LeverScene, load: (tile: number) => { much: number; awake: number }): void {
    (this.lineMat.uniforms.uPulse as THREE.IUniform).value = scheme.light.line;
    this.lines.forEach(({ tile, length }, i) => {
      // While the next deck is under way the scene may have other lines already than those that lie here.
      const line = scene.lines[i]?.tile === tile ? scene.lines[i] : scene.lines.find((l) => l.tile === tile);
      const { much, awake } = load(tile);
      const k = Math.max(line ? scene.current(line) : 0, scene.down ? awake * scene.source : 0);
      // The pulse runs on past the end, or it would stay standing there.
      this.filled[i] = k <= 0 ? -1 : k * (length + 3);
      this.bright[i] = (much < 0 ? LINE.off + (LINE.idle - LINE.off) * (1 + much) : LINE.idle + (LINE.fires - LINE.idle) * much) * scheme.light.line;
    });
  }

  private clear(): void {
    for (const o of [...this.root.children]) {
      this.root.remove(o);
      (o as THREE.Mesh).geometry.dispose();
    }
  }

  dispose(): void {
    this.work = null;
    this.clear();
    this.glowMat.dispose();
    this.lineMat.dispose();
    this.scene.remove(this.root);
  }
}
