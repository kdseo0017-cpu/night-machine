/**
 * Pieces of crust that a blow tears out of iron on the ground: few and heavy, dark plates that turn over in their flight,
 * some of them still glowing where they broke. They fly out over the edge of the fire that threw them, so they are laid over
 * the finished picture. For looking only. [All numbers: Claude, for testing]
 */
import * as THREE from 'three';
import { GROUND_Y } from '../dims';
import { uploadRange } from '../gl/batch';
import { sharedUniforms } from '../gl/lit';
import { CLOUD_FRAME } from '../gl/post';
import { hash2 } from '../noise';

const ROOM = 48;
const FALLS = 9.5;

interface Piece {
  x: number;
  y: number;
  dx: number;
  dy: number;
  up: number;
  size: number;
  seed: number;
  heat: number;
  age: number;
  lasts: number;
}

export class Crusts {
  private pieces: Piece[] = [];
  private readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly at = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 4), 4);
  private readonly how = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 4), 4);
  private readonly ranges = [0, 1].map(() => ({ start: 0, count: 0 }));

  constructor(scene: THREE.Scene, order: number) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('iAt', this.at);
    g.setAttribute('iHow', this.how);
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      name: 'crusts',
      uniforms: { ...CLOUD_FRAME, ...sharedUniforms('uAmbient', 'uSunCol', 'uSunDir') },
      vertexShader: /* glsl */ `
        attribute vec4 iAt; // place, size
        attribute vec4 iHow; // turn, how it lies over, heat, seed
        varying vec2 vQ; flat varying vec4 vHow; varying float vDeep; flat varying vec3 vN; uniform vec3 uCamPos;
        void main() {
          vQ = position.xy * 1.15; vHow = iHow; float c = cos(iHow.x), s = sin(iHow.x), l = cos(iHow.y), k = sin(iHow.y);
          vec2 q = vQ * iAt.w * vec2(1.0, 0.72); vec3 p = vec3(c * q.x - s * l * q.y, k * q.y, s * q.x + c * l * q.y); // a plate, tipped over
          vN = vec3(s * k, l, -c * k); if (vN.y < 0.0) vN = -vN;
          vec4 v = viewMatrix * vec4(iAt.xyz + p, 1.0); vDeep = -v.z; gl_Position = projectionMatrix * v; gl_Position.z = 0.0;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uAmbient; uniform vec3 uSunCol; uniform vec3 uSunDir; uniform sampler2D uDepth; uniform vec2 uScreen; uniform float uNear; uniform float uFar;
        varying vec2 vQ; flat varying vec4 vHow; varying float vDeep; flat varying vec3 vN;
        float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          if (uNear + texture2D(uDepth, gl_FragCoord.xy / uScreen).r * (uFar - uNear) < vDeep - 0.02) discard;
          // broken, not cut: a few straight sides of unequal length, chipped
          float a = atan(vQ.y, vQ.x), r = 9.0, S = vHow.w * 50.0;
          for (int i = 0; i < 6; i++) { float t = (float(i) + 0.7 * h2(vec2(float(i), S))) * 1.0472, d = 0.5 + 0.42 * h2(vec2(float(i) + 9.0, S)); r = min(r, d / max(cos(a - t), 0.05)); }
          float e = r - length(vQ) + (n2(vQ * 5.0 + S) - 0.5) * 0.16; if (e < 0.0) discard;
          float rough = n2(vQ * 3.0 + S) * 0.6 + n2(vQ * 8.0 + S) * 0.4;
          vec3 c = vec3(0.03, 0.028, 0.028) * (0.5 + rough) * (uAmbient + uSunCol * max(dot(normalize(vN + vec3(rough - 0.5, 0.0, 0.5 - rough)), uSunDir), 0.0) * 1.6);
          // it glows where it broke, along some sides and in a crack
          float k = vHow.z * max(smoothstep(0.34, 0.04, e) * smoothstep(0.25, 0.5, n2(vec2(a * 1.6 + 7.0, S))), smoothstep(0.05, 0.0, abs(n2(vQ * 1.7 + S + 3.0) - 0.5)) * 0.8);
          c += mix(vec3(0.9, 0.24, 0.03), vec3(3.4, 1.9, 0.6), k) * k;
          gl_FragColor = vec4(c, 1.0);
        }`,
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    }));
    this.mesh.name = 'crusts';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  /** Something struck there, so wide; `heat` 0-1 of what it struck. Returns nothing: they fall where they fall. */
  fling(x: number, y: number, wide: number, heat: number, seed: number, many: number): void {
    for (let i = 0; i < many && this.pieces.length < ROOM; i++) {
      const h = (k: number): number => hash2(i, seed, k);
      const a = ((i + 0.8 * h(301)) / many) * Math.PI * 2;
      const up = 7 + 4 * h(302);
      const lasts = (2 * up) / FALLS;
      const far = 3.6 + 3.4 * h(303);
      this.pieces.push({ x: x + Math.cos(a) * wide * 0.4, y: y + Math.sin(a) * wide * 0.4, dx: (Math.cos(a) * far) / lasts, dy: (Math.sin(a) * far) / lasts, up, size: 0.24 + 0.26 * h(304), seed: h(305), heat: h(306) < 0.65 ? heat * (0.6 + 0.4 * h(307)) : 0.1 * heat, age: 0, lasts });
    }
  }

  /** `lands` hears where each comes down, how large and how hot. */
  update(dt: number, passed: { x: number; y: number }, lands: (x: number, y: number, size: number, heat: number, seed: number) => void): void {
    for (const p of this.pieces) {
      p.age += dt;
      p.x -= passed.x;
      p.y -= passed.y;
      if (p.age >= p.lasts) lands(p.x + p.dx * p.lasts, p.y + p.dy * p.lasts, p.size, p.heat * Math.exp(-p.lasts * 0.35), p.seed);
    }
    this.pieces = this.pieces.filter((p) => p.age < p.lasts);
  }

  /** Returns whether any is seen. */
  draw(): boolean {
    this.pieces.forEach((p, i) => {
      this.at.setXYZW(i, p.x + p.dx * p.age, GROUND_Y + 0.1 + p.up * p.age - 0.5 * FALLS * p.age * p.age, p.y + p.dy * p.age, p.size);
      this.how.setXYZW(i, p.seed * 40 + p.age * (1.5 + 2 * p.seed), p.seed * 9 + p.age * (3 + 3.5 * p.seed), p.heat * Math.exp(-p.age * 0.35), p.seed);
    });
    const n = this.pieces.length;
    this.mesh.visible = n > 0;
    this.mesh.geometry.instanceCount = n;
    if (n > 0) [this.at, this.how].forEach((a, i) => uploadRange(a, this.ranges[i] as { start: number; count: number }, n * 4));
    return n > 0;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
