/** What is outside the hull: the rig that hangs on it, what the otters dig in, and the drill in their paws. */
import * as THREE from 'three';
import type { Board } from '../../sim/battle/battle';
import { Batch } from './gl/batch';
import { CREW, kitOf } from './kit';
import { APART, handdrill, rig } from './kit/things';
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
  /** How far its beam has gone, in strokes. */
  strokes: number;
  works: boolean;
  off: boolean;
}
/** One tile of what lies outside. */
export interface GroundTile {
  def: string;
  /** Its tile now, and its column and row on the endless ground: the same piece keeps its shape while it passes. */
  x: number;
  y: number;
  column: number;
  row: number;
  /** What is left of it, 0-1. A field of shale or a great lode that is empty still shows where it was. */
  left: number;
  joins: Joins;
  /** The player wants it dug. */
  marked: boolean;
}
/** An otter digs so far from the middle of the rock: a quarter of a tile further than the next tile, or its drill would vanish in the stone. */
const REACH = 1.25;
/** The same where the ore lies flush in the ground: it stands at the edge of it, and with nowhere else to go on it. */
const REACH_FLUSH = { beside: 0.95, on: 0.5 };
/** Where one stands that digs at `at` from the tile `from` (middles), and how it looks. `flush` = nothing rises there. */
export function digsFrom(from: { x: number; y: number }, at: { x: number; y: number }, flush = false): { x: number; y: number; face: number } {
  const on = from.x === at.x && from.y === at.y;
  const face = Math.atan2(at.y - from.y, at.x - from.x);
  const far = !flush ? REACH : on ? REACH_FLUSH.on : REACH_FLUSH.beside;
  return { x: at.x - Math.cos(face) * far, y: at.y - Math.sin(face) * far, face };
}
/** Does what is dug on this tile lie flush in the ground, so that one walks and drives over it? */
export function flushAt({ d, cfg }: Board, tile: number): boolean {
  if ((d.land[tile] ?? 0) === 0) return true;
  return cfg.terrain[Object.keys(cfg.terrain)[(d.land[tile] ?? 0) - 1] ?? '']?.blocksMove === false;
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

/** The weak lamps at night [director 2026-12-23]: over the rig, over each otter that digs, and over those on a deck without walls. A digger's hangs high, so that goggles, paws and drill do not burn out while the ground around is lit as before. [Strength from the stage; Claude, for testing] */
const LAMP = { color: new THREE.Color('#ffd8a0'), k: 8, rig: { ahead: 2.8, up: 3, reach: 6 }, digger: { up: 2.8, reach: 5.6, k: 1.6 }, open: { up: 1.7, reach: 4, k: 0.7 }, day: 0.95 };

/**
 * "To be dug": a pickaxe over the tile that one sees through [director 2026-12-24], pale with a dark edge, so that it is
 * found on sunlit stone and at night; then it is fainter, so that nothing dazzles. From far away the edge keeps its width on
 * the screen, or pale would stand on pale [ops 2026-12-26].
 */
const MARK = { pale: '#ffe7ae', dark: '#101418', size: 0.94, up: 0.5, night: 0.42, day: 0.62 };
function pickaxe(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'pickaxe',
    uniforms: { uPale: { value: new THREE.Color(MARK.pale) }, uDark: { value: new THREE.Color(MARK.dark) }, uShare: { value: 1 } },
    vertexShader: /* glsl */ `
      varying vec2 vAt;
      void main() {
        vAt = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uPale; uniform vec3 uDark; uniform float uShare;
      varying vec2 vAt;
      void main() {
        // the handle runs from the lower left to the upper right, the head lies across its end
        vec2 p = vec2(vAt.x + vAt.y, vAt.y - vAt.x) * 0.7071;
        vec2 h = vec2(p.x, p.y - clamp(p.y, -0.24, 0.42));
        float handle = length(h) - 0.034;
        vec2 q = p - vec2(0.0, 0.17);
        float a = atan(q.x, -q.y), end = 0.86, k = min(abs(a) / end, 1.0);
        vec2 on = 0.41 * vec2(sin(clamp(a, -end, end)), -cos(clamp(a, -end, end)));
        float head = length(q - on) - mix(0.058, 0.012, k * k);
        float d = min(handle, head), soft = max(fwidth(d), 0.004);
        float pale = 1.0 - smoothstep(-soft, soft, d);
        float all = 1.0 - smoothstep(-soft, soft, d - max(0.036, 1.5 * fwidth(p.x)));
        gl_FragColor = vec4(mix(uDark, uPale, pale), all * uShare);
      }`,
    transparent: true, depthTest: false, depthWrite: false,
  });
}
const sheet = (size: number): THREE.BufferGeometry => new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2);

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
  private readonly ink = pickaxe();
  private readonly marks: Batch;

  constructor(
    scene: THREE.Object3D,
    private readonly stamper: Stamper,
    /** What gives off dust in this picture. */
    private readonly airs: { of: KitModule; words: Words }[],
  ) {
    this.marks = new Batch(scene, 'marks', sheet(MARK.size), this.ink, 32, { receive: false, order: 11 });
  }

  private readonly rigs: RigAt[] = [];
  private readonly diggers: { x: number; y: number }[] = [];
  private readonly open: { x: number; y: number }[] = [];

  begin(daylight: number): void {
    this.rigs.length = this.diggers.length = this.open.length = 0;
    this.marks.begin();
    (this.ink.uniforms.uShare as THREE.IUniform).value = MARK.night + (MARK.day - MARK.night) * daylight;
  }
  end(): void {
    this.marks.end();
  }

  /** The rig on the hull. */
  rig(at: RigAt, now: number): void {
    this.rigs.push(at);
    const s = rest(this.state);
    s.lowered = at.down;
    s.pumped = at.strokes;
    s.works = at.works;
    s.off = at.off;
    this.stamper.put(rig, ONE, at.x, 0, at.y, at.out, s, now);
  }

  /** One tile of rock, ore or shale. `level` = where the ground lies; `ahead` = how far it still is from its tile, between two of them. */
  ground(tile: GroundTile, level: number, ahead = { x: 0, y: 0 }): void {
    const s = rest(this.state);
    s.seed = hash2(tile.column, tile.row, 83);
    s.amount = tile.left;
    s.joins = tile.joins;
    const x = tile.x + 0.5 + ahead.x;
    const y = tile.y + 0.5 + ahead.y;
    this.stamper.put(kitOf(tile.def), ONE, x, level, y, 0, s, 0);
    if (tile.marked) this.mark(x, y, level);
  }

  /** The sign over what is to be dug, a rock or bare ground. */
  mark(x: number, y: number, level: number): void {
    this.marks.put(_m.makeTranslation(x, level + MARK.up, y));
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
    if (digs) this.diggers.push({ x, y: z });
    if (digs) this.airs.push({ of: handdrill, words: { x, y, z, yaw, dig: true } });
  }

  /** An otter on a deck without walls has a lamp too: it has to find what lies there. */
  lamp(x: number, y: number): void {
    this.open.push({ x, y });
  }

  /** The weak lamps, before the light is written down: they hang where the rigs and the otters of the last picture were. */
  lamps(light: LightRig, daylight: number): void {
    if (daylight > LAMP.day) return;
    const k = LAMP.k * (1 - daylight);
    const { rig: of, digger, open } = LAMP;
    for (const d of this.diggers) light.flash(d.x, digger.up, d.y, digger.reach, LAMP.color, k * digger.k);
    for (const o of this.open) light.flash(o.x, open.up, o.y, open.reach, LAMP.color, k * open.k);
    for (const at of this.rigs) if (at.down === 1 && !at.off) light.flash(at.x + Math.cos(at.out) * of.ahead, of.up, at.y + Math.sin(at.out) * of.ahead, of.reach, LAMP.color, k);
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
