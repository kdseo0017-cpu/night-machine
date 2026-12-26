/**
 * Earth thrown by a blow: dark, narrow, ragged jets of soil and stones that shoot out through the fire, stand for a moment
 * and fall apart into clods. Each is one bent strip along its way that faces the camera, torn by noise; the side of it that faces a fire is lit. All of them are one
 * draw call, laid over the picture with the baked clouds (gl/post.ts). For looking only.
 */
import * as THREE from 'three';
import { uploadRange } from '../gl/batch';
import { HULL_PARS, LIGHT_PARS, MAX_FLASH, sharedUniforms } from '../gl/lit';

const ROOM = 110;
const PARTS = 7;

export class Spikes {
  count = 0;
  private readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly from = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 4), 4);
  private readonly to = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 4), 4);
  private readonly how = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 3), 3);
  private readonly ranges = [0, 1, 2].map(() => ({ start: 0, count: 0 }));

  constructor(scene: THREE.Scene, order: number) {
    const g = new THREE.InstancedBufferGeometry();
    const at: number[] = [];
    const index: number[] = [];
    for (let i = 0; i <= PARTS; i++) at.push(i / PARTS, -1, 0, i / PARTS, 1, 0);
    for (let i = 0; i < PARTS; i++) index.push(2 * i, 2 * i + 2, 2 * i + 3, 2 * i, 2 * i + 3, 2 * i + 1);
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    g.setIndex(index);
    g.setAttribute('iFrom', this.from);
    g.setAttribute('iTo', this.to);
    g.setAttribute('iHow', this.how);
    g.instanceCount = 0;
    const material = new THREE.ShaderMaterial({
      name: 'spikes',
      uniforms: sharedUniforms('uAmbient', 'uSunCol', 'uFlashN', 'uGlowN', 'uFlashPos', 'uFlashCol', 'uHull', 'uCamRight', 'uCamUp', 'uCamFwd', 'uConeN', 'uConeApex', 'uConeAxis', 'uConeCol', 'uConeDecay', 'uConeLow'),
      vertexShader: /* glsl */ `
        attribute vec4 iFrom; // its foot, half its width
        attribute vec4 iTo; // its tip, seed
        attribute vec3 iHow; // how far it has fallen apart, how hot its foot is, how high it bends
        uniform vec3 uCamRight; uniform vec3 uCamUp;
        varying vec2 vP; varying vec3 vW; varying vec3 vSide; flat varying vec4 vHow;
        void main() {
          float u = position.x;
          vec3 whole = iTo.xyz - iFrom.xyz, way = whole + vec3(0.0, iHow.z * 4.0 * (1.0 - 2.0 * u), 0.0);
          vec2 a = vec2(dot(way, uCamRight), dot(way, uCamUp));
          a /= max(length(a), 1e-3);
          vP = position.xy;
          vSide = uCamUp * a.x - uCamRight * a.y;
          vW = iFrom.xyz + whole * u + vec3(0.0, iHow.z * 4.0 * u * (1.0 - u), 0.0) + vSide * position.y * iFrom.w;
          vHow = vec4(iHow.xy, iTo.w, length(whole) / max(iFrom.w, 0.01));
          gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
          gl_Position.z = 0.0;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uAmbient; uniform vec3 uSunCol; uniform vec3 uCamFwd;
        ${LIGHT_PARS}
        ${HULL_PARS}
        varying vec2 vP; varying vec3 vW; varying vec3 vSide; flat varying vec4 vHow;
        float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1.0, 0.0)), f.x), mix(h1(i + vec2(0.0, 1.0)), h1(i + vec2(1.0, 1.0)), f.x), f.y); }
        void main() {
          float u = vP.x, v = vP.y, seed = vHow.z * 57.0, gone = vHow.x;
          // a loose fan of soil: dense near the foot, then only clods of it, of every size
          float wide = mix(0.3, 0.95, sqrt(u));
          // drawn out along its way at the foot, round clods and crumbs at the tip
          vec2 q = vec2(u * vHow.w * mix(0.55, 1.0, u), v * mix(1.5, 1.0, u)) + seed;
          float big = n2(q * 1.3), mid = n2(q * 3.7 + 9.0), small = n2(q * 9.0 + 4.0), crumb = n2(q * 19.0 + 2.0), n = big * 0.34 + mid * 0.36 + small * 0.22 + crumb * 0.08;
          float core = 1.05 - abs(v) / wide * 0.95 - u * 0.85 - gone * 1.7, body = core + (n - 0.5) * 4.2;
          // between the clods hangs the dust of them
          float veil = 0.5 * smoothstep(-0.35, 0.8, core + (big - 0.5) * 1.3) * (0.55 + 0.9 * mid);
          float a = max(smoothstep(0.0, 0.55, body) * 0.95, min(veil, 0.7)) * smoothstep(0.0, 0.08, u) * smoothstep(0.0, 0.3, nmBeside(vW.xz));
          if (a < 0.01) discard;
          // round clods: the noise is their relief
          vec3 N = normalize(vSide * (v / wide + (mid - 0.5) * 1.6) - uCamFwd * 0.7 + vec3(small - 0.5, 0.0, big - 0.5));
          vec3 lit = vec3(0.0);
          for (int i = 0; i < ${MAX_FLASH}; i++) { if (i >= uFlashN) break; vec3 w = uFlashPos[i].xyz - vW; float d = sqrt(dot(w, w) + 1.6); lit += uFlashCol[i] * nmFlashAtt(d, uFlashPos[i].w) * 0.1 * max(dot(N, w / d) + 0.05, 0.0); }
          // earth stays earth, however near the fire is
          lit = uAmbient * 0.45 + uSunCol * 0.2 + lit / (1.0 + 0.55 * max(lit.r, lit.g));
          vec3 c = mix(vec3(0.27, 0.172, 0.095), vec3(0.12, 0.072, 0.04), smoothstep(0.0, 0.6, body)) * (0.35 + 1.1 * n) * lit;
          // the fire it comes out of shines through its thin edges and at its foot
          c += vec3(1.2, 0.4, 0.07) * vHow.y * ((1.0 - smoothstep(0.0, 0.5, body)) * 0.35 + (1.0 - smoothstep(0.0, 0.3, u)) * 0.5);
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
  /** From foot to tip (x, height, z each); `gone` 0-1 = how far it has fallen apart, `hot` 0-1, `bend` = tiles by which its middle stands higher. */
  put(ax: number, ay: number, az: number, bx: number, by: number, bz: number, half: number, gone: number, hot: number, seed: number, bend: number): void {
    if (gone >= 1 || this.count >= ROOM) return;
    const i = this.count++;
    this.from.setXYZW(i, ax, ay, az, half);
    this.to.setXYZW(i, bx, by, bz, seed);
    this.how.setXYZ(i, gone, hot, bend);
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
