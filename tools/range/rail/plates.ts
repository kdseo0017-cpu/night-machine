/** Broken plates of shell: heavy, slow for their size, they turn in the air, throw a shadow, strike the ground once and lie. */
import * as THREE from 'three';
import { Batch } from '../../../src/ui/look/gl/batch';
import { addFaces, Mesher, paint, shardFaces } from '../../../src/ui/look/gl/geo';
import { lit } from '../../../src/ui/look/gl/lit';
import { hash2, rng } from '../../../src/ui/look/noise';

/** How a plate is thrown: tiles a second outward and up, its size, seconds until it is gone. */
export interface Throw {
  angle: number;
  spread: number;
  out: readonly [number, number];
  up: readonly [number, number];
  size: readonly [number, number];
  life: number;
  color: readonly [number, number, number];
}
const FALLS = 15;

export class Plates {
  private readonly batch: Batch;
  private readonly shape: THREE.BufferGeometry;
  private readonly slate = lit(new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0.04 }), { vmat: false });
  constructor(scene: THREE.Scene, room: number) {
    const m = new Mesher();
    addFaces(m, shardFaces(rng(413), 0.5, 0.17, 0.4, 9, { depth: [0.5, 0.92], keepBottom: false }), paint([1, 1, 1], 1));
    this.shape = m.geometry();
    this.batch = new Batch(scene, 'plates', this.shape, this.slate, room, { cast: true });
  }
  begin(): void {
    this.batch.begin();
  }
  end(): void {
    this.batch.end();
  }
  put(x: number, y: number, z: number, floor: number, seed: number, i: number, age: number, o: Throw): void {
    const left = Math.min(1, (o.life - age) / 0.6);
    if (age < 0 || left <= 0) return;
    const h = (k: number): number => hash2(i * 17 + k, seed, 37);
    const mix = ([a, b]: readonly [number, number], k: number): number => a + (b - a) * k;
    const angle = o.angle + (h(1) - 0.5) * o.spread;
    const size = mix(o.size, h(2) ** 1.6);
    // The large ones fly less far.
    const v = mix(o.out, h(3)) * (1.15 - 0.35 * ((size - o.size[0]) / Math.max(0.01, o.size[1] - o.size[0])));
    const up = mix(o.up, h(4));
    const land = (up + Math.sqrt(up * up + 2 * FALLS * Math.max(0, y - floor))) / FALLS;
    const t = Math.max(0, age - land);
    const hop = 0.22 * (FALLS * land - up);
    const rest = (2 * hop) / FALLS;
    // It slides on for a moment after the second landing.
    const slide = 0.3 * (1 - Math.exp(-Math.max(0, t - rest) * 7));
    const far = v * (Math.min(age, land) + 0.45 * Math.min(t, rest) + 0.25 * slide);
    const high = t <= 0 ? y + up * age - 0.5 * FALLS * age * age : t < rest ? floor + hop * t - 0.5 * FALLS * t * t : floor;
    const spun = Math.min(age, land) + 0.5 * Math.min(t, rest);
    const flat = Math.min(1, t / Math.max(0.05, rest));
    const turn = (h(5) - 0.5) * 15 * spun;
    _q.setFromEuler(_e.set(turn * (1 - flat) + (h(8) - 0.5) * 0.4 * flat, h(6) * 6.3 + turn * 0.4, (h(7) - 0.5) * 9 * spun * (1 - flat) + (h(9) - 0.5) * 0.4 * flat));
    _m.compose(_p.set(x + Math.cos(angle) * far, high + size * 0.12, z + Math.sin(angle) * far), _q, _s.set(size * left, size * (0.8 + 0.5 * h(10)) * left, size * (0.7 + 0.5 * h(11)) * left));
    const tone = 0.7 + 0.7 * h(12);
    this.batch.put(_m, _c.setRGB(o.color[0] * tone, o.color[1] * tone, o.color[2] * tone));
  }
  dispose(): void {
    this.batch.dispose();
    this.shape.dispose();
    this.slate.dispose();
  }
}
const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _e = new THREE.Euler();
const _c = new THREE.Color();
