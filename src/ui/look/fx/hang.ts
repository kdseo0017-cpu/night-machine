/**
 * What hangs in the air over a place that a pulse holds, and what is dragged into it before: real stones, each with its shadow well apart
 * from it on the ground, for from above only the shadow tells that a thing hangs; a few ribbons of dust that stand as if cut out of the
 * moment; the shadows of the bodies that are lifted; and, by night, a pale low air under all of them, so that bodies are dark shapes before
 * it. The caller says for every picture what is where (fx/pulse.ts): this only draws it. The stones are one model of few shapes, all the
 * rest is one draw call.
 */
import * as THREE from 'three';
import { shared } from '../gl/lit';
import { Sprites } from '../gl/sprites';
import { KINDS, build, pose } from '../models/kit/clods';
import type { RigSet } from '../models';
import { buildModel } from '../stamp';
import { EDGE_GLSL } from './press';
import { OVER } from './ribbon';

const KIND = { shade: 0, ribbon: 1, streak: 2, air: 3, blaze: 4, thread: 5 };
const ROOM = 620;

const VERT = /* glsl */ `
  attribute vec4 iA; // its middle; its length
  attribute vec4 iB; // which way it lies, its width, a number of its own, kind
  attribute vec4 iC; // colour, how much it covers; of the air: the seed of its edge, the radius, nothing, how strong
  varying vec2 vP; varying vec4 vB; varying vec4 vC; varying vec2 vSize;
  void main() {
    float c = cos(iB.x), s = sin(iB.x); vec2 q = position.xy * vec2(iA.w, iB.y);
    vP = position.xy * 2.0; vB = iB; vC = iC; vSize = vec2(iA.w, iB.y);
    gl_Position = projectionMatrix * viewMatrix * vec4(iA.x + q.x * c - q.y * s, iA.y, iA.z + q.x * s + q.y * c, 1.0);
  }`;
const FRAG = /* glsl */ `
  uniform float uDay;
  varying vec2 vP; varying vec4 vB; varying vec4 vC; varying vec2 vSize;
  float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float nz(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1.0, 0.0)), f.x), mix(h1(i + vec2(0.0, 1.0)), h1(i + vec2(1.0, 1.0)), f.x), f.y); }
  ${EDGE_GLSL}
  void main() {
    float kind = vB.w, seed = vB.z * 57.0, a = 0.0; vec3 c = vec3(0.0);
    if (kind < 0.5) {
      // a shadow: the outline of a broken thing, soft all round
      float w = atan(vP.y, vP.x), rim = 0.74 + 0.1 * sin(w * 3.0 + seed) + 0.07 * sin(w * 5.0 - seed * 1.7);
      a = smoothstep(rim + 0.12, rim - 0.2, length(vP)) * vC.a;
    } else if (kind < 1.5) {
      // a ribbon of dust: a bent band, torn into strands along its length, that thins out at both ends
      float s = vP.x * vSize.x * 0.5, bow = 0.34 * sin(s * 1.1 + seed) + 0.5 * (nz(vec2(s * 0.7, seed)) - 0.5), y = vP.y - bow;
      float wide = 0.5 * (0.35 + 0.9 * nz(vec2(s * 1.3 + 9.0, seed))), body = smoothstep(wide, 0.0, abs(y)) * smoothstep(1.0, 0.45, abs(vP.x));
      float strand = 0.5 * nz(vec2(s * 1.6 + seed, y * 2.6)) + 0.3 * nz(vec2(s * 3.4, y * 4.5 + seed)) + 0.2 * nz(vec2(s * 9.0 - seed, y * 9.0));
      a = body * smoothstep(0.22, 0.8, strand) * vC.a; c = vC.rgb * a * (0.75 + 0.5 * strand);
    } else if (kind < 2.5) {
      // something that rushes in: a bent streak, thick and torn at its head, thin behind
      float u = vP.x * 0.5 + 0.5, bow = 0.62 * sin(u * 2.6 + seed) * (1.0 - 0.7 * u) + 0.16 * sin(u * 9.0 + seed * 3.0), wide = 0.42 * pow(u, 0.7) * smoothstep(1.0, 0.88, u) * (0.5 + nz(vec2(u * 7.0, seed)));
      float body = smoothstep(wide + 0.04, 0.0, abs(vP.y - bow)) * smoothstep(0.0, 0.35, u);
      a = body * smoothstep(0.12, 0.5, nz(vec2(u * vSize.x * 3.0, vP.y * 7.0 + seed))) * vC.a; c = vC.rgb * a;
    } else if (kind > 4.5) {
      // a discharge: one hair that runs in jerks from end to end, with a stub where it could not decide
      float u = vP.x * 0.5 + 0.5, s = u * vSize.x, y = vP.y * vSize.y * 0.5, tied = smoothstep(0.0, 0.12, u) * smoothstep(1.0, 0.88, u); vec2 way = vec2(0.0);
      for (int i = 0; i < 3; i++) { float n = s * (i == 0 ? 3.1 : i == 1 ? 7.7 : 17.0), at = floor(n), k = i == 0 ? 0.34 : i == 1 ? 0.13 : 0.05, a0 = h1(vec2(at, seed)), a1 = h1(vec2(at + 1.0, seed)); way += vec2(mix(a0, a1, n - at) - 0.5, (a1 - a0) * (i == 0 ? 3.1 : i == 1 ? 7.7 : 17.0)) * k; }
      float off = abs(y - way.x * tied) / sqrt(1.0 + way.y * way.y * tied), thin = smoothstep(0.022, 0.006, off);
      c = (vec3(0.86, 0.8, 1.0) * thin + vec3(0.36, 0.24, 0.95) * 0.16 * exp(-off * 22.0)) * vC.a * smoothstep(1.0, 0.8, abs(vP.y)) * smoothstep(0.0, 0.03, u) * smoothstep(1.0, 0.97, u); a = thin * 0.6;
    } else if (kind > 3.5) {
      // the light of the slam: white under the blow, torn into tongues, violet where it ends
      vec2 p = vP * vSize.x * 0.5; float w = atan(p.y, p.x), r = length(p) / vC.y, age = vC.z; vec2 d = vec2(cos(w), sin(w));
      float lobe = nz(d * 1.5 + seed), tongue = 0.42 + 0.95 * lobe + 0.35 * (nz(d * 4.5 - seed) - 0.5), x = r / (tongue * (0.85 + 0.3 * age)) + 0.55 * (nz(p * 1.7 + seed) - 0.5) + 0.3 * (nz(p * 5.0 - seed) - 0.5), grit = 0.55 + 0.75 * nz(p * 3.1 + seed) * (0.6 + 0.8 * nz(p * 9.0));
      float core = smoothstep(1.0, 0.1, x), skirt = smoothstep(1.2, 0.85, x) * smoothstep(0.55, 0.95, x);
      c = (mix(vec3(0.62, 0.56, 0.95), vec3(1.0, 0.97, 1.0), core) * pow(core, 1.5) * grit * 1.15 + vec3(0.3, 0.2, 0.75) * 0.3 * skirt * grit) * vC.a;
    } else {
      // the light of the field by night: it comes from below, through torn seams, and leaves it black between them; gone before the edge
      vec2 p = vP * vSize.x * 0.5; float far = length(p) / vC.y / edge(atan(p.y, p.x) + vB.x, vC.x);
      if (far > 1.1) discard;
      float big = nz(p * 0.8 + seed), fine = nz(p * 2.3 + seed + big * 2.0), grit = nz(p * 7.0 + seed);
      float seam = 1.0 - abs(2.0 * nz(p * 1.15 + seed * 1.3 + 0.5 * vec2(fine, big)) - 1.0), wisp = (0.75 * smoothstep(0.62, 0.98, seam) + 0.3 * smoothstep(0.5, 0.85, big)) * (0.6 + 0.8 * grit), there = smoothstep(1.04, 0.62, far + 0.3 * (fine - 0.5) + 0.1 * (grit - 0.5));
      c = mix(vec3(0.120, 0.098, 0.150), vec3(0.190, 0.176, 0.270), wisp) * there * (0.03 + 1.35 * wisp) * mix(1.0, 0.45, smoothstep(0.35, 0.95, far)) * vC.a;
    }
    if (a + c.r < 0.006) discard;
    gl_FragColor = vec4(c, a);
  }`;

export interface Stone {
  kind: number;
  x: number; y: number; z: number;
  yaw: number; pitch: number; roll: number;
  scale: number;
}

export class Hang {
  private readonly stones: RigSet;
  private readonly quads: Sprites;
  private readonly day = { value: 0 };
  /** Where a shadow falls for each tile that a thing hangs high. */
  private lean: readonly [number, number] = [0, 0];

  constructor(scene: THREE.Scene) {
    this.stones = buildModel(() => build());
    scene.add(this.stones);
    this.quads = new Sprites(scene, 'hang', new THREE.ShaderMaterial({ name: 'hang', uniforms: { uDay: this.day }, vertexShader: VERT, fragmentShader: FRAG, ...OVER, side: THREE.DoubleSide }), ROOM, 3);
  }

  begin(sun: number): void {
    this.day.value = sun;
    const { x, y, z } = shared.uSunDir.value, k = Math.min(1 / Math.max(y, 0.2), 0.95 / Math.max(Math.hypot(x, z), 0.01));
    // By night the light is in the field itself, over the middle: a shadow lies a little below its thing.
    this.lean = [-x * k * sun, -z * k * sun + 0.55 * (1 - sun)];
    this.stones.begin();
    this.quads.begin();
  }
  /** A stone, its middle there; `ground` = where its shadow lies. */
  stone(s: Stone, ground: number, dark: number): void {
    pose(this.stones, s);
    this.shade(s.x, s.y - ground, s.z, s.scale * 1.15, s.scale * 0.95, s.yaw, ground, dark, s.kind * 0.37 + s.scale);
  }
  /** The shadow of a thing that hangs `high` over the ground at (x, z). */
  shade(x: number, high: number, z: number, long: number, wide: number, turn: number, ground: number, dark: number, seed: number): void {
    const more = 1.1 + 0.25 * high;
    if (dark > 0.01) this.quads.put(x + this.lean[0] * high, ground + 0.022, z + this.lean[1] * high, long * more, turn, wide * more, seed % 1, KIND.shade, 0, 0, 0, dark);
  }
  ribbon(x: number, h: number, z: number, long: number, wide: number, turn: number, seed: number, [r, g, b]: readonly [number, number, number], k: number): void {
    if (k > 0.01) this.quads.put(x, h, z, long, turn, wide, seed, KIND.ribbon, r, g, b, k);
  }
  /** Something on its way from its tail to its head: `turn` = the way it goes. */
  streak(x: number, h: number, z: number, long: number, wide: number, turn: number, seed: number, [r, g, b]: readonly [number, number, number], k: number): void {
    if (k > 0.01) this.quads.put(x, h, z, long, turn, wide, seed, KIND.streak, r, g, b, k);
  }
  air(x: number, h: number, z: number, radius: number, turn: number, rim: number, seed: number, k: number): void {
    if (k > 0.01) this.quads.put(x, h, z, radius * 2.3, turn, radius * 2.3, seed, KIND.air, rim, radius, 0, k);
  }
  /** A discharge from (x, z) to (tx, tz). */
  thread(x: number, h: number, z: number, tx: number, tz: number, seed: number, k: number): void {
    this.quads.put((x + tx) / 2, h, (z + tz) / 2, Math.hypot(tx - x, tz - z), Math.atan2(tz - z, tx - x), 0.9, seed, KIND.thread, 0, 0, 0, k);
  }
  /** The light of the slam on the ground; `age` = 0-1. */
  blaze(x: number, h: number, z: number, radius: number, rim: number, seed: number, k: number, age: number): void {
    this.quads.put(x, h, z, radius * 3.2, 0, radius * 3.2, seed, KIND.blaze, rim, radius, age, k);
  }
  end(): void {
    this.stones.end();
    this.quads.end();
  }
  get meshes(): THREE.Object3D[] {
    return [this.stones, this.quads.mesh];
  }
  dispose(): void {
    this.stones.removeFromParent();
    this.stones.dispose();
    this.quads.dispose();
  }
}
/** Shapes of stones there are. */
export const SHAPES = KINDS;
