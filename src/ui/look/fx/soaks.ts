/**
 * The heat that creeps through a shell from the burning lump that sticks to it: all of them one draw call, laid over the
 * finished picture with its depths at hand. The plates glow, their edges first; the cracks between them stay dark.
 */
import * as THREE from 'three';
import { uploadRange } from '../gl/batch';
import { HULL_PARS, sharedUniforms } from '../gl/lit';
import { CLOUD_FRAME } from '../gl/post';
import { GROUND_Y } from '../dims';

export interface Soak {
  x: number;
  y: number;
  z: number;
  /** Tiles the heat has come, and how hot it is there, 0-1. */
  far: number;
  heat: number;
  seed: number;
}

export class Soaks {
  count = 0;
  private readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly data: [THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute];
  private readonly ranges = [0, 1].map(() => ({ start: 0, count: 0 }));

  constructor(scene: THREE.Scene, private readonly room: number, order: number) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.data = ['iAt', 'iHow'].map((name) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    }) as [THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute];
    g.instanceCount = 0;
    const material = new THREE.ShaderMaterial({
      name: 'soaks',
      uniforms: { ...CLOUD_FRAME, ...sharedUniforms('uEat', 'uPx', 'uHull') },
      vertexShader: /* glsl */ `
        attribute vec4 iAt; attribute vec4 iHow; uniform vec3 uCamPos;
        varying vec3 vRay; flat varying vec4 vAt; flat varying vec4 vHow; flat varying vec3 vFwd;
        void main() {
          vAt = iAt; vHow = iHow; mat3 v = mat3(viewMatrix); vFwd = -vec3(v[0].z, v[1].z, v[2].z);
          vec3 p = iAt.xyz + position * (iAt.w * 1.5 + 0.1); vRay = p - vFwd * dot(p - uCamPos, vFwd);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); gl_Position.z = 0.0;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uDepth; uniform vec2 uScreen; uniform float uNear; uniform float uFar; uniform float uEat; uniform float uPx;
        ${HULL_PARS}
        varying vec3 vRay; flat varying vec4 vAt; flat varying vec4 vHow; flat varying vec3 vFwd;
        float deep(vec2 uv) { return uNear + textureLod(uDepth, uv, 0.0).r * (uFar - uNear); }
        float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          vec2 uv = gl_FragCoord.xy / uScreen, tx = max(1.0, uPx * 0.028) / uScreen; float d0 = deep(uv);
          vec3 P = vRay + vFwd * d0, q = P - vAt.xyz; float high = P.y - ${GROUND_Y.toFixed(2)};
          float body = smoothstep(0.1, 0.24, high) * (1.0 - smoothstep(1.3, 1.5, high)) * smoothstep(-0.04, 0.02, nmBeside(P.xz)); if (body <= 0.0) discard;
          // its front is ragged: plate by plate
          float r = length(q * vec3(1.0, 0.6, 1.0)) / vAt.w + (n2(P.xz * 6.0 + vHow.y * 50.0) - 0.5) * 0.55, k = 1.0 - smoothstep(0.35, 1.15, r); if (k <= 0.0) discard;
          float sx = deep(uv + vec2(tx.x, 0.0)) + deep(uv - vec2(tx.x, 0.0)) - 2.0 * d0, sy = deep(uv + vec2(0.0, tx.y)) + deep(uv - vec2(0.0, tx.y)) - 2.0 * d0;
          float edge = smoothstep(0.006, 0.06, max(sx, sy)), crack = smoothstep(0.004, 0.035, max(-sx, -sy));
          float h = vHow.x * k * (0.62 + 0.24 * n2(q.xz * 11.0 + vHow.y * 30.0) + 0.5 * edge) * (1.0 - 0.8 * crack);
          vec3 c = vec3(1.7, 0.95, 0.3) * vec3(smoothstep(0.03, 0.75, h), pow(smoothstep(0.1, 1.0, h), 1.25), pow(smoothstep(0.35, 1.05, h), 1.6)) * body * (1.0 - 0.3 * uEat);
          if (c.r < 0.002) discard;
          gl_FragColor = vec4(c, 0.0);
        }`,
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, 
      // Several lumps on one shell make more of it glow, not the same place brighter.
      blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    });
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.name = 'soaks';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  begin(): void {
    this.count = 0;
  }
  put(o: Soak): void {
    if (this.count >= this.room || o.far <= 0.02 || o.heat <= 0.02) return;
    const i = this.count++ * 4;
    this.data[0].set([o.x, o.y, o.z, o.far], i);
    this.data[1].set([o.heat, o.seed, 0, 0], i);
  }
  end(): boolean {
    this.mesh.geometry.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    if (this.count > 0) this.data.forEach((a, i) => uploadRange(a, this.ranges[i] as { start: number; count: number }, this.count * 4));
    return this.count > 0;
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
