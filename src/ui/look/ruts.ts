/**
 * Ruts: every track pod presses a pair of them into the ground. They are fixed to the world, so they fall behind as the
 * machine travels, and weather away with distance. One mesh, drawn right after the ground: it only darkens what is
 * already there, so that nothing of it shows in the dark.
 */
import * as THREE from 'three';
import { GROUND_Y, POD } from './dims';

const LEN = 15, HALF = POD.wid / 2 + 0.2;

export class Ruts {
  readonly mesh: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;

  constructor(private readonly scene: THREE.Scene) {
    this.material = new THREE.ShaderMaterial({
      name: 'ruts',
      uniforms: { uOff: { value: new THREE.Vector2() }, uDir: { value: new THREE.Vector2(1, 0) } },
      vertexShader: /* glsl */ `
        attribute vec2 aUv; // across (tiles from the pod's middle), along (tiles behind the pod)
        varying vec2 vUv; varying vec2 vW;
        void main() {
          vUv = aUv;
          vW = position.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec2 uOff; uniform vec2 uDir;
        varying vec2 vUv; varying vec2 vW;
        float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
        }
        void main() {
          vec2 w = mod(vW + uOff, 4096.0); // fixed to the world
          float u = abs(vUv.x) + (noise(w * 2.3) - 0.5) * 0.035;
          // two troughs, one per belt, with soft shoulders
          float trough = smoothstep(${(POD.wid / 2 + 0.02).toFixed(3)}, ${(POD.wid / 2 - 0.05).toFixed(3)}, u) * smoothstep(0.16, 0.23, u);
          // the prints of the plates, across the trough
          float s = dot(w, uDir) / 0.37;
          float lug = smoothstep(0.3, 0.46, abs(fract(s + (noise(w * 1.7) - 0.5) * 0.3) - 0.5));
          // the loose dirt pushed up beside each trough is a little lighter
          float berm = smoothstep(0.1, 0.05, abs(u - ${(POD.wid / 2 + 0.07).toFixed(3)})) + 0.6 * smoothstep(0.08, 0.03, abs(u - 0.1));
          // weathering: old ruts break up and fade
          float age = max(vUv.y, 0.0) / ${LEN.toFixed(1)};
          float n = noise(w * 0.9) * 0.6 + noise(w * 3.1) * 0.4;
          float keep = 1.0 - smoothstep(0.0, 1.0, age + (n - 0.5) * 0.5 * smoothstep(0.0, 0.3, age));
          float dark = trough * (0.25 + 0.07 * lug) * keep;
          gl_FragColor = vec4(vec3(1.0 - dark + berm * 0.07 * keep), 1.0);
        }`,
      depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor,
    });
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.material);
    this.mesh.name = 'ruts';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -2;
    scene.add(this.mesh);
  }

  /** One strip per line of pods, from the leading pod to LEN tiles behind the last one. */
  layout(pods: readonly { x: number; z: number }[]): void {
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    const y = GROUND_Y + 0.012;
    const rows = [...new Set(pods.map((p) => p.z))];
    rows.forEach((z, i) => {
      const xs = pods.filter((p) => p.z === z).map((p) => p.x);
      const lead = Math.max(...xs), under = lead - Math.min(...xs), end = lead - under - LEN, k = i * 4;
      pos.push(lead, y, z - HALF, lead, y, z + HALF, end, y, z + HALF, end, y, z - HALF);
      uv.push(-HALF, -under, HALF, -under, HALF, LEN, -HALF, LEN);
      idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aUv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    this.mesh.geometry.dispose();
    this.mesh.geometry = g;
  }

  update(driven: number, lift: number): void {
    (this.material.uniforms.uOff as THREE.IUniform<THREE.Vector2>).value.set(driven, 0);
    this.mesh.position.y = -lift;
  }

  dispose(): void {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
