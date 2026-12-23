/**
 * The mining outside: the rig on the hull, what the otters dig in, and the drill in their paws. The rules here know none
 * of it yet, so nothing in the game puts a `Yard` together. The only one so far is that of the test page
 * (tools/range/outside.ts), which gives it to `LookPainter.yard`.
 */
import * as THREE from 'three';
import { Batch } from './gl/batch';
import { CREW } from './kit';
import { APART, field, handdrill, oreVein, rig, rock } from './kit/things';
import { rest, restState, type Joins, type KitModule, type KitOptions } from './kit/types';
import type { LightRig } from './lights';
import { hash2 } from './noise';
import type { Stamper } from './stamp';
import type { Rig, Words } from './models';

/** The rig: the middle of its place on the edge of the hull, and the way out from there. */
export interface RigAt {
  x: number;
  y: number;
  /** From +x toward +y, as every angle on the map. */
  out: number;
  /** How far it is let down, 0-1. */
  down: number;
  /** How much it has pumped, in seconds of slow pumping: on bare ground it grows by 1 a second, on shale by 3. */
  pumped: number;
  works: boolean;
  off: boolean;
}
export type GroundKind = 'rock' | 'ore' | 'shale';
/** One tile of what lies outside. */
export interface GroundTile {
  kind: GroundKind;
  /** Its tile now, and its column on the endless ground: the same piece keeps its shape while it passes. */
  x: number;
  y: number;
  column: number;
  /** What is left of it, 0-1. */
  left: number;
  joins: Joins;
  /** The player wants it dug. */
  marked: boolean;
}
/** An otter outside. Its tool is on its back while it walks, and in its paws while it digs. */
export interface Digger {
  /** Its place among the otters: they do not all look alike. */
  who: number;
  x: number;
  y: number;
  face: number;
  digs: boolean;
  /** Tiles it has walked so far; null = it stands. */
  walked: number | null;
  /** What it carries home. */
  load: string | null;
}
export interface Yard {
  rig: RigAt | null;
  ground: readonly GroundTile[];
  diggers: readonly Digger[];
}

const KINDS: Record<GroundKind, KitModule> = { rock, ore: oreVein, shale: field };
/** An otter digs so far from the middle of the rock: a quarter of a tile further than the next tile, or its drill would vanish in the stone. */
const REACH = 1.25;
/** Where one stands that digs at `at` from the tile `from` (middles), and how it looks. */
export function digsFrom(from: { x: number; y: number }, at: { x: number; y: number }): { x: number; y: number; face: number } {
  const face = Math.atan2(at.y - from.y, at.x - from.x);
  return { x: at.x - Math.cos(face) * REACH, y: at.y - Math.sin(face) * REACH, face };
}

/**
 * The motion `dig` pulls a lever now and then, as at a console. For a hand drill time runs to and fro between two pulls,
 * so that both paws stay on it. `who` = its place among the otters.
 */
export function steady(now: number, who: number): number {
  const seed = who * APART;
  const [from, to] = [0.2, 0.97];
  const u = (now * 0.35 + seed) / (to - from);
  const k = 1 - Math.abs((((u % 2) + 2) % 2) - 1);
  return (from + (to - from) * k + 20 - (seed % 1)) / 0.35;
}

/** On which sides more of the same lies. */
export function joinsOf(same: (dx: number, dy: number) => boolean): Joins {
  return { left: same(-1, 0), right: same(1, 0), front: same(0, 1), back: same(0, -1), leftBack: same(-1, -1), rightBack: same(1, -1), leftFront: same(-1, 1), rightFront: same(1, 1) };
}

/** The weak lamps at night [director 2026-12-23]: over the rig, and over each otter that digs. [Strength from the stage; Claude, for testing] */
const LAMP = { color: new THREE.Color('#ffd8a0'), k: 8, rig: { ahead: 2.8, up: 3, reach: 6 }, digger: { up: 1.7, reach: 5 }, day: 0.95 };

/** "To be dug": four thin corners round a tile, seen through everything. At night they are fainter, so that nothing dazzles. */
const MARK = { color: '#d9cfb4', far: 0.43, long: 0.2, wide: 0.035, up: 0.5, night: 0.18, day: 0.5 };
function corners(): THREE.BufferGeometry {
  const { far, long, wide } = MARK;
  const place: number[] = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const [w, d] of [[long, wide], [wide, long]] as const) {
    const [x, z] = [sx * (far - w / 2), sz * (far - d / 2)];
    for (const [i, j] of [[-1, 1], [1, 1], [1, -1], [-1, 1], [1, -1], [-1, -1]] as const) place.push(x + (i * w) / 2, 0, z + (j * d) / 2);
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(place, 3));
}

/** Middle of the back, on the clothes, in the space of the otter's model; and a paw, in that of its arm. */
const BACK = [-0.26, 0.4, 0] as const;
const PAW = [0.02, 0.2, 0.21] as const;
/** How much shorter the arms are than at a console: there they are stretched far out. */
const ARMS = 0.78;

const ONE: KitOptions = { w: 1, h: 1, stage: 0, variant: 0 };
const _m = new THREE.Matrix4();
const _b = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();

export class Outside {
  private readonly state = restState();
  private readonly ink = new THREE.MeshBasicMaterial({ color: MARK.color, transparent: true, depthTest: false, depthWrite: false });
  private readonly marks: Batch;

  constructor(
    scene: THREE.Object3D,
    private readonly stamper: Stamper,
    /** What gives off dust in this picture. */
    private readonly airs: { of: KitModule; words: Words }[],
  ) {
    this.marks = new Batch(scene, 'marks', corners(), this.ink, 32, { receive: false, order: 11 });
  }

  begin(daylight: number): void {
    this.marks.begin();
    this.ink.opacity = MARK.night + (MARK.day - MARK.night) * daylight;
  }
  end(): void {
    this.marks.end();
  }

  /** The rig on the hull. */
  rig(at: RigAt, now: number): void {
    const s = rest(this.state);
    s.lowered = at.down;
    s.pumped = at.pumped;
    s.works = at.works;
    s.off = at.off;
    this.stamper.put(rig, ONE, at.x, 0, at.y, at.out, s, now);
  }

  /** One tile of rock, ore or shale. `level` = where the ground lies; `ahead` = how far it has moved on between two tiles. */
  ground(tile: GroundTile, level: number, ahead = 0): void {
    if (tile.left <= 0) return;
    const s = rest(this.state);
    s.seed = hash2(tile.column, tile.y, 83);
    s.amount = tile.left;
    s.joins = tile.joins;
    const x = tile.x + 0.5 + ahead;
    const y = tile.y + 0.5;
    this.stamper.put(KINDS[tile.kind], ONE, x, level, y, 0, s, 0);
    if (tile.marked) this.marks.put(_m.makeTranslation(x, level + MARK.up, y));
  }

  /** Gives the otter that was drawn last its drill: into its paws, or on its back. One that digs is drawn at the time `steady`. */
  tool(face: number, digs: boolean, now: number): void {
    const otter = this.stamper.last(CREW);
    if (!otter) return;
    const s = rest(this.state);
    s.digs = digs;
    s.slung = !digs;
    const place = digs ? inPaws(otter, face) : onBack(otter);
    const { x, y, z, yaw, pitch, roll } = place;
    this.stamper.put(handdrill, ONE, x, y, z, -yaw, s, now, undefined, 1, pitch, roll);
    if (digs) this.airs.push({ of: handdrill, words: { x, y, z, yaw, dig: true } });
  }

  /** The weak lamps of a yard. Before the light is written down. */
  lamps(light: LightRig, yard: Yard, daylight: number): void {
    if (daylight > LAMP.day) return;
    const k = LAMP.k * (1 - daylight);
    const { rig: of, digger } = LAMP;
    for (const d of yard.diggers) if (d.digs) light.flash(d.x, digger.up, d.y, digger.reach, LAMP.color, k);
    const at = yard.rig;
    if (at && at.down === 1) light.flash(at.x + Math.cos(at.out) * of.ahead, of.up, at.y + Math.sin(at.out) * of.ahead, of.reach, LAMP.color, k);
  }

  dispose(): void {
    this.marks.dispose();
    this.marks.mesh.geometry.dispose();
    this.ink.dispose();
  }
}

interface Held {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
}
function inPaws(otter: Rig, face: number): Held {
  otter.size('armL', 1, ARMS, 1).size('armR', 1, ARMS, 1).done();
  const [a, b] = (['armL', 'armR'] as const).map((arm, i) => otter.spot([0, 0, 0], arm, PAW[0], PAW[1], i === 1 ? PAW[2] : -PAW[2])) as [[number, number, number], [number, number, number]];
  return { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, z: (a[2] + b[2]) / 2, yaw: -face, pitch: 0, roll: 0 };
}
function onBack(otter: Rig): Held {
  const [x, y, z] = otter.spot([0, 0, 0], 'body', ...BACK);
  const o = (otter.index.get('body') as number) * 12;
  const k = (i: number): number => otter.mat[o + i] as number;
  _b.set(k(0), k(1), k(2), 0, k(4), k(5), k(6), 0, k(8), k(9), k(10), 0, 0, 0, 0, 1);
  _m.fromArray(otter.instanceMatrix.array, otter.at * 16).multiply(_b).decompose(_p, _q, _s);
  _e.setFromQuaternion(_q, 'YXZ');
  return { x, y, z, yaw: _e.y, pitch: _e.x, roll: _e.z };
}
