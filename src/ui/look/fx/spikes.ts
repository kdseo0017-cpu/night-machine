/**
 * Earth thrown by a blow: dark, narrow, ragged jets of soil and stones that shoot out through the fire, stand for a moment
 * and fall apart. Each is one flat strip along its way that faces the camera, torn by noise that runs along it. All of them are one
 * draw call, laid over the picture with the baked clouds (gl/post.ts). For looking only.
 */
import * as THREE from 'three';
import { uploadRange } from '../gl/batch';
import { HULL_PARS, LIGHT_PARS, MAX_FLASH, sharedUniforms } from '../gl/lit';

const ROOM = 160;

export class Spikes {
  count = 0;
  private readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly from = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 4), 4);
  private readonly to = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 4), 4);
  private readonly how = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 2), 2);
  private readonly ranges = [0, 1, 2].map(() => ({ start: 0, count: 0 }));

  constructor(scene: THREE.Scene, order: number) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('iFrom', this.from);
    g.setAttribute('iTo', this.to);
    g.setAttribute('iHow', this.how);
    g.instanceCount = 0;
    const material = new THREE.ShaderMaterial({
      name: 'spikes',
      uniforms: sharedUniforms('uAmbient', 'uSunCol', 'uFlashN', 'uGlowN', 'uFlashPos', 'uFlashCol', 'uHull', 'uCamRight', 'uCamUp', 'uConeN', 'uConeApex', 'uConeAxis', 'uConeCol', 'uConeDecay', 'uConeLow'),
      vertexShader: /* glsl */ `
        attribute vec4 iFrom; // its foot, half its width
        attribute vec4 iTo; // its tip, seed
        attribute vec2 iHow; // how far it has fallen apart, how hot its foot is
        uniform vec3 uCamRight; uniform vec3 uCamUp;
        varying vec2 vP; varying vec3 vW; flat varying vec4 vHow;
        void main() {
          vec3 way = iTo.xyz - iFrom.xyz;
          vec2 a = vec2(dot(way, uCamRight), dot(way, uCamUp));
          a /= max(length(a), 1e-3);
          vP = position.xy;
          vW = iFrom.xyz + way * position.x + (uCamUp * a.x - uCamRight * a.y) * position.y * iFrom.w;
          vHow = vec4(iHow, iTo.w, length(way) / max(iFrom.w, 0.01));
          gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
          gl_Position.z = 0.0;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uAmbient; uniform vec3 uSunCol;
        ${LIGHT_PARS}
        ${HULL_PARS}
        varying vec2 vP; varying vec3 vW; flat varying vec4 vHow;
        float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1.0, 0.0)), f.x), mix(h1(i + vec2(0.0, 1.0)), h1(i + vec2(1.0, 1.0)), f.x), f.y); }
        void main() {
          float u = vP.x, v = vP.y, seed = vHow.z * 57.0, gone = vHow.x;
          // narrow at the foot, widest before the tip, where it breaks into clods
          float wide = mix(0.16, 0.7, pow(u, 0.7));
          vec2 q = vec2(u * vHow.w * 0.5, v * 1.9) + seed;
          float n = n2(q) * 0.4 + n2(q * vec2(2.3, 2.6) + 9.0) * 0.35 + n2(q * 6.1 + 4.0) * 0.25;
          float body = 1.0 - abs(v) / wide + (n - 0.55) * 3.4 - pow(u, 3.0) * 1.3 - gone * 1.7;
          float a = smoothstep(0.0, 0.35, body) * smoothstep(0.0, 0.06, u) * smoothstep(0.0, 0.3, nmBeside(vW.xz));
          if (a < 0.01) discard;
          vec3 lit = uAmbient * 0.8 + uSunCol * 0.55;
          for (int i = 0; i < ${MAX_FLASH}; i++) { if (i >= uFlashN) break; vec3 w = uFlashPos[i].xyz - vW; lit += uFlashCol[i] * nmFlashAtt(sqrt(dot(w, w) + 1.6), uFlashPos[i].w) * 0.05; }
          vec3 c = vec3(0.075, 0.055, 0.038) * (0.2 + 1.4 * n * n) * lit;
          // the fire it comes out of shines through its thin edges and at its foot
          c += vec3(1.5, 0.5, 0.09) * vHow.y * ((1.0 - smoothstep(0.0, 0.45, body)) * 0.5 + (1.0 - smoothstep(0.0, 0.35, u)) * 0.6);
          gl_FragColor = vec4(c * a, a);
        }`,
      transparent: true, side: THREE.DoubleSide, depthTest: false, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.name = 'spikes';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  begin(): void {
    this.count = 0;
  }
  /** From foot to tip (x, height, z each); `gone` 0-1 = how far it has fallen apart, `hot` 0-1. */
  put(ax: number, ay: number, az: number, bx: number, by: number, bz: number, half: number, gone: number, hot: number, seed: number): void {
    if (gone >= 1 || this.count >= ROOM) return;
    const i = this.count++;
    this.from.setXYZW(i, ax, ay, az, half);
    this.to.setXYZW(i, bx, by, bz, seed);
    this.how.setXY(i, gone, hot);
  }
  end(): boolean {
    this.mesh.geometry.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    if (this.count > 0) [this.from, this.to, this.how].forEach((a, i) => uploadRange(a, this.ranges[i] as { start: number; count: number }, this.count * a.itemSize));
    return this.count > 0;
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
