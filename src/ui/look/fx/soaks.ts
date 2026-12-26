/**
 * The heat that creeps through a shell from the burning lump that sticks to it: all of them one draw call, laid over the
 * finished picture with its depths at hand. It is cream beside the lump, orange a plate further, dull red at the last ones,
 * and some plates stay stone. When it cools the edges darken first, and the last red sits in the cracks.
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
  /** 0 = still fed, 1 = all but cold. */
  cooled: number;
  seed: number;
  /** The bright spot right under the lump, 0-1. */
  spot: number;
}

export class Soaks {
  count = 0;
  private readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly through: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly data: [THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute];
  private readonly ranges = [0, 1].map(() => ({ start: 0, count: 0 }));

  constructor(scene: THREE.Scene, private readonly room: number, order: number, through: number) {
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
        varying vec3 vRay; flat varying vec4 vAt; flat varying vec4 vHow; flat varying vec3 vFwd; flat varying vec3 vUp; flat varying float vPx;
        void main() {
          vAt = iAt; vHow = iHow; mat3 v = mat3(viewMatrix); vUp = vec3(v[0].y, v[1].y, v[2].y); vPx = projectionMatrix[0].x * 0.5; vFwd = -vec3(v[0].z, v[1].z, v[2].z);
          vec3 p = iAt.xyz + position * (iAt.w * 1.5 + 0.1); vRay = p - vFwd * dot(p - uCamPos, vFwd);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); gl_Position.z = 0.0;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uDepth; uniform vec2 uScreen; uniform float uNear; uniform float uFar; uniform float uEat; uniform float uPx;
        ${HULL_PARS}
        varying vec3 vRay; flat varying vec4 vAt; flat varying vec4 vHow; flat varying vec3 vFwd; flat varying vec3 vUp; flat varying float vPx;
        float deep(vec2 uv) { return uNear + textureLod(uDepth, uv, 0.0).r * (uFar - uNear); }
        float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
        void main() {
          vec2 uv = gl_FragCoord.xy / uScreen, tx = max(1.0, uPx * 0.028) / uScreen; float d0 = deep(uv);
          vec3 P = vRay + vFwd * d0, q = P - vAt.xyz; float high = P.y - ${GROUND_Y.toFixed(2)};
          float body = smoothstep(0.1, 0.24, high) * (1.0 - smoothstep(1.3, 1.5, high)) * smoothstep(0.08, 0.16, nmBeside(P.xz)); if (body <= 0.0) discard;
          // which plate this is, by the way it faces
          vec2 t1 = 1.0 / uScreen; float R = deep(uv + vec2(t1.x, 0.0)), L = deep(uv - vec2(t1.x, 0.0)), T = deep(uv + vec2(0.0, t1.y)), B = deep(uv - vec2(0.0, t1.y)), px = t1.x / vPx;
          float gx = abs(R - d0) < abs(d0 - L) ? R - d0 : d0 - L, gy = abs(T - d0) < abs(d0 - B) ? T - d0 : d0 - B;
          vec3 n = normalize(cross(vec3(px, 0.0, 0.0) + vFwd * gx, vUp * px + vFwd * gy)); if (dot(n, vFwd) > 0.0) n = -n;
          float plate = h2(floor(n.xz * 4.0 + 0.5) + floor(vHow.y * 90.0)), cool = vHow.z;
          // the feet of the hull are flat iron and stand close to it: they take no heat
          body *= 1.0 - smoothstep(0.97, 0.995, n.y) * (1.0 - smoothstep(0.55, 0.7, nmBeside(P.xz)));
          // the heat jumps from plate to plate, and comes late to some
          float r = length(q * vec3(1.0, 0.6, 1.0)) / vAt.w + (plate - 0.4) * 0.62 + (n2(P.xz * 7.0 + vHow.y * 50.0) - 0.5) * 0.3, k = 1.0 - smoothstep(0.05, 1.2, r); if (k <= 0.0) discard;
          float sx = deep(uv + vec2(tx.x, 0.0)) + deep(uv - vec2(tx.x, 0.0)) - 2.0 * d0, sy = deep(uv + vec2(0.0, tx.y)) + deep(uv - vec2(0.0, tx.y)) - 2.0 * d0;
          float edge = smoothstep(0.006, 0.06, max(sx, sy)), crack = smoothstep(0.004, 0.035, max(-sx, -sy));
          float grain = n2(P.xz * 13.0 + vHow.y * 30.0) * 0.6 + n2(P.xz * 31.0) * 0.4;
          // lit from the lump: a plate that turns its back is a shade darker
          float faces = 0.78 + 0.3 * dot(n, normalize(vec3(-q.x, 0.35, -q.z)));
          float warm = k * (0.74 + 0.3 * grain + 0.22 * edge) * faces * (1.0 - 0.75 * crack);
          float late = k * (0.5 + 0.5 * grain) * (1.0 - 0.9 * edge) * (0.35 + 1.0 * crack);
          // where one body ends and another begins it stays black
          float rim = smoothstep(0.1, 0.3, max(max(abs(R - d0), abs(L - d0)), max(abs(T - d0), abs(B - d0)))); rim = max(rim, smoothstep(0.12, 0.34, max(sx, sy)));
          float h = vHow.x * mix(warm * (1.0 - 0.45 * cool), late, smoothstep(0.1, 0.75, cool)) * (1.0 - smoothstep(0.75, 1.0, cool));
          h = max(h, vHow.w * exp(-dot(q.xz, q.xz) * 34.0) * (0.8 + 0.3 * grain) * (1.0 - 0.6 * crack)) * (1.0 - rim);
          vec3 c = vec3(1.15, 0.76, 0.34) * vec3(smoothstep(0.03, 0.55, h), pow(smoothstep(0.05, 0.95, h), 1.4), pow(smoothstep(0.4, 1.05, h), 1.8)) * body * (1.0 - 0.3 * uEat);
          if (c.r < 0.002 && rim < 0.02) discard;
          #ifdef THROUGH
          gl_FragColor = vec4(c * vec3(0.6, 0.52, 0.5), 0.6 * smoothstep(0.1, 0.5, h) * body); return;
          #endif
          // hot stone hides its own colour: the glow is no lamp on grey
          gl_FragColor = vec4(c, max(0.94 * smoothstep(0.03, 0.4, h), 0.85 * rim * smoothstep(0.1, 0.5, k * vHow.x)) * body);
        }`,
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.name = 'soaks';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.mesh.visible = false;
    scene.add(this.mesh);
    // The same once more over the smoke, half as strong: what is this hot is seen through it.
    const { uniforms } = material;
    material.uniforms = {}; // both share them; textures of render targets cannot be cloned
    const light = material.clone();
    light.defines = { THROUGH: 1 };
    light.uniforms = material.uniforms = uniforms;
    this.through = new THREE.Mesh(g, light);
    Object.assign(this.through, { name: 'soaks', frustumCulled: false, renderOrder: through, visible: false });
    scene.add(this.through);
  }

  begin(): void {
    this.count = 0;
  }
  put(o: Soak): void {
    if (this.count >= this.room || o.far <= 0.02 || Math.max(o.heat, o.spot) <= 0.02) return;
    const i = this.count++ * 4;
    this.data[0].set([o.x, o.y, o.z, o.far], i);
    this.data[1].set([o.heat, o.seed, o.cooled, o.spot], i);
  }
  end(): boolean {
    this.mesh.geometry.instanceCount = this.count;
    this.mesh.visible = this.through.visible = this.count > 0;
    if (this.count > 0) this.data.forEach((a, i) => uploadRange(a, this.ranges[i] as { start: number; count: number }, this.count * 4));
    return this.count > 0;
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.through.removeFromParent();
    this.through.material.dispose();
  }
}
