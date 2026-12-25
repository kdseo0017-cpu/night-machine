/**
 * The light of many small burning things, each a lamp of its own with shadows, and the molten iron they leave: all of
 * them one draw call, laid over the finished picture (gl/post.ts) with its depths at hand.
 *
 * The camera looks almost straight down, so how high a thing is can hardly be seen. Its light tells it: a lamp high up
 * lies on the ground faint and wide; as it sinks its light gathers and brightens under it. From the depths of the picture
 * the shader finds what stands where and which way it faces, lights it as a real lamp at that height would, and walks
 * toward the lamp to see whether something stands in between.
 */
import * as THREE from 'three';
import { uploadRange } from '../gl/batch';
import { HULL_PARS, sharedUniforms } from '../gl/lit';
import { CLOUD_FRAME } from '../gl/post';
import { RELIEF_PARS } from '../gl/relief';
import { GROUND_Y } from '../dims';

export interface Lamp {
  x: number;
  y: number;
  z: number;
  /** How strongly it shines: the light that falls on what is one tile away. */
  k: number;
  /** Tiles on the ground around it that it lights. */
  reach: number;
  /** Molten iron under it: tiles, and how hot it is, 0-1. 0 = none. */
  pool: number;
  heat: number;
  seed: number;
  /** It clings to a body: how far the heat has soaked into the shell around it, in tiles. */
  soaked: number;
}
/** Steps on the way to the lamp, for each quality. */
export const SHADE = { high: 9, low: 5, light: 0 } as const;

export class Lamps {
  count = 0;
  private readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly data: THREE.InstancedBufferAttribute[];
  private readonly ranges = [0, 1, 2].map(() => ({ start: 0, count: 0 }));

  constructor(scene: THREE.Scene, private readonly room: number, order: number, steps: number, color: THREE.Color) {
    const g = new THREE.InstancedBufferGeometry();
    // Eight corners around the circle: a square would ask for a quarter more of the picture.
    const far = 1 / Math.cos(Math.PI / 8);
    g.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: 8 }, (_, i) => [Math.cos((i + 0.5) * Math.PI / 4) * far, 0, Math.sin((i + 0.5) * Math.PI / 4) * far]).flat(), 3));
    g.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 6, 0, 6, 7]);
    this.data = ['iAt', 'iHow', 'iPool'].map((name) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    });
    g.instanceCount = 0;
    const material = new THREE.ShaderMaterial({
      name: 'lamps',
      defines: { STEPS: steps },
      uniforms: { ...sharedUniforms('uHull', 'uRelief', 'uReliefK', 'uEat', 'uEatBand', 'uPx'), ...CLOUD_FRAME, uCol: { value: color } },
      vertexShader: /* glsl */ `
        attribute vec4 iAt; // place, strength
        attribute vec4 iHow; // reach, seed, soaked
        attribute vec4 iPool; // size, heat
        uniform vec3 uCamPos;
        varying vec3 vRay; flat varying vec4 vAt; flat varying vec4 vHow; flat varying vec4 vPool; flat varying vec3 vFwd; flat varying vec3 vUp; flat varying vec4 vStep;
        void main() {
          vAt = iAt; vHow = iHow; vPool = iPool;
          mat3 v = mat3(viewMatrix);
          vUp = vec3(v[0].y, v[1].y, v[2].y);
          vFwd = -vec3(v[0].z, v[1].z, v[2].z);
          // on the ground under it; what stands there is seen a little further up
          vec3 p = vec3(iAt.x, ${GROUND_Y.toFixed(2)}, iAt.z) + vec3(position.x, 0.0, position.z) * iHow.x;
          vRay = p - vFwd * dot(p - uCamPos, vFwd);
          // one tile east, up and south, as steps on the picture
          mat4 m = projectionMatrix * viewMatrix;
          vStep = vec4(m[0].x, m[1].y, m[2].y, 0.0) * 0.5;
          gl_Position = m * vec4(p, 1.0);
          gl_Position.z = 0.0;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uDepth; uniform vec2 uScreen; uniform float uNear; uniform float uFar; uniform vec3 uCol;
        uniform float uEat; uniform vec2 uEatBand; uniform float uPx;
        ${HULL_PARS}
        ${RELIEF_PARS}
        varying vec3 vRay; flat varying vec4 vAt; flat varying vec4 vHow; flat varying vec4 vPool; flat varying vec3 vFwd; flat varying vec3 vUp; flat varying vec4 vStep;
        float deep(vec2 uv) { return uNear + textureLod(uDepth, uv, 0.0).r * (uFar - uNear); }
        float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
        // iron from dark red to pale yellow; never white
        vec3 iron(float h) { return h <= 0.0 ? vec3(0.0) : vec3(2.5, 1.45, 0.56) * vec3(smoothstep(0.02, 0.62, h), pow(smoothstep(0.1, 0.95, h), 1.35), pow(smoothstep(0.34, 1.04, h), 1.8)); }
        void main() {
          vec2 uv = gl_FragCoord.xy / uScreen, tx = 1.0 / uScreen;
          float d0 = deep(uv);
          vec3 P = vRay + vFwd * d0, L = vAt.xyz;
          float high = P.y - ${GROUND_Y.toFixed(2)}, beside = nmBeside(P.xz);
          vec3 to = L - P;
          float flat2 = dot(to.xz, to.xz), d2 = dot(to, to) + 0.012;
          float win = clamp(1.0 - flat2 / (vHow.x * vHow.x), 0.0, 1.0); win *= win;
          vec3 c = vec3(0.0);
          float aboard = smoothstep(-1.3, -0.1, beside), eaten = uEat * smoothstep(uEatBand.x, uEatBand.y, nmAway(P.xz));
          // Nothing is asked further where even a face turned to it would show no light.
          if (win * vAt.w / (d2 + 0.16) > 0.005 && aboard > 0.0) {
            // which way it faces: from the nearer neighbour on each side
            float r1 = deep(uv + vec2(tx.x, 0.0)), l1 = deep(uv - vec2(tx.x, 0.0)), t1 = deep(uv + vec2(0.0, tx.y)), b1 = deep(uv - vec2(0.0, tx.y));
            float gx = abs(r1 - d0) < abs(d0 - l1) ? r1 - d0 : d0 - l1, gy = abs(t1 - d0) < abs(d0 - b1) ? t1 - d0 : d0 - b1;
            float px = tx.x / vStep.x; // a pixel, in tiles
            vec3 dx = vec3(px, 0.0, 0.0) + vFwd * gx, dy = vUp * px + vFwd * gy;
            vec3 n = normalize(cross(dx, dy)); if (dot(n, vFwd) > 0.0) n = -n;
            vec3 albedo;
            if (beside < 0.02) albedo = vec3(0.2, 0.205, 0.21);
            else {
              float stone = smoothstep(0.05, 0.16, high);
              float open = 1.0;
              if (stone < 1.0 && uReliefK.z > 0.0) {
                nmRu = P.xz + uReliefK.xy; nmRl = log2(1.0 / uPx * float(textureSize(uRelief, 0).x));
                vec4 f = nmField(nmRu);
                n = normalize(mix(normalize(vec3(-f.x, 1.0, -f.y) * vec3(uReliefK.z, 1.0, uReliefK.z)), n, stone));
                open = clamp(0.42 + f.w * 1.16, 0.35, 1.18);
              }
              // brown earth, or the dark stone of a body
              albedo = mix(vec3(0.27, 0.165, 0.088) * open, vec3(0.058, 0.055, 0.053), stone);
            }
            vec3 l = to / sqrt(d2);
            // a burning lump is no point: what lies close beside it is lit from its whole height
            float face = max(dot(n, l) + 0.05, 0.0) / 1.05;
            float lit = vAt.w * win * face / (d2 + 0.16);
            // what stands close by keeps the light of everything away from the foot of it
            if (lit > 0.02) {
              float shut = 0.0;
              for (int i = 0; i < 12; i++) { float a = float(i) * 2.4 + 0.4; vec2 o = vec2(cos(a), sin(a)) * (0.09 + 0.022 * float(i)); shut += smoothstep(0.04, 0.3, d0 - deep(uv + vec2(o.x * vStep.x, o.y * vStep.z))); }
              lit *= 1.0 - 0.94 * smoothstep(0.04, 0.55, shut / 12.0);
            }
            #if STEPS > 0
            if (lit > 0.012) {
              // toward the lamp, as far as anything out there is tall enough to stand in its light
              float reach = min(1.0, max(0.05, 0.95 - high) / max(to.y, 0.02)), hide = 0.0;
              reach = min(reach, 2.6 / max(sqrt(flat2), 0.01));
              float slope = dot(to, vFwd);
              vec2 way = vec2(to.x * vStep.x, to.y * vStep.y + to.z * vStep.z);
              float jit = h2(gl_FragCoord.xy * 0.37) * 0.6;
              for (int i = 0; i < STEPS; i++) {
                float k = (float(i) + 0.5 + jit) / float(STEPS); k = k * mix(0.55, 1.0, k) * reach;
                float over = d0 + slope * k - deep(uv + way * k);
                // what holds the lamp itself does not hide it
                hide = max(hide, smoothstep(0.03, 0.12, over) * smoothstep(0.18, 0.4, sqrt(flat2) * (1.0 - k)));
              }
              lit *= 1.0 - 0.94 * hide;
            }
            #endif
            c = albedo * uCol * lit * aboard; c /= 1.0 + 0.55 * max(c.r, max(c.g, c.b));
          }
          if (vPool.x > 0.0 && beside > -0.02) {
            vec2 q = P.xz - L.xz; float s = vHow.y * 91.0, r = length(q);
            // where it ran: along the low places, in tongues, with drops around it
            vec2 bent = q + (vec2(n2(q * 7.0 + s), n2(q * 7.0 - s + 9.0)) - 0.5) * vPool.x * 1.5 + (vec2(n2(q * 19.0 + s), n2(q * 19.0 - s + 9.0)) - 0.5) * vPool.x * 0.35;
            r = length(bent * vec2(0.85, 1.12)); float edge = vPool.x * 0.98;
            float in1 = 1.0 - smoothstep(0.55, 1.0, r / edge);
            float skin = n2(q * 21.0 + s + 3.0) * 0.6 + n2(q * 47.0 - s) * 0.4;
            float low = 1.0 - smoothstep(0.1, 0.3, high) * step(vHow.z, 0.0);
            // the middle stays hot the longest; the skin tears into dark crust while it cools
            float heat = vPool.y * (0.62 + 0.55 * in1) - (1.0 - in1) * 0.3 - (1.0 - vPool.y) * 0.75 * skin;
            vec2 cell = floor(q * 9.0); float one = h2(cell + s);
            float drops = step(0.74, one) * (1.0 - smoothstep(1.2, 3.1, r / vPool.x)) * step(length(fract(q * 9.0) - 0.25 - 0.5 * vec2(h2(cell - s), h2(cell + s + 7.0))), 0.04 + 0.6 * (one - 0.74));
            c = c * (1.0 - 0.5 * in1 * low) + iron(heat) * in1 * low + iron(vPool.y * 0.66 - 0.12) * drops * low * 0.8;
          }
          if (vHow.z > 0.0 && beside > 0.0) {
            // the shell around it glows, brightest where it clings, along the edges of the stone first
            vec3 q = P - L; float r = length(q) / vHow.z, k = exp(-r * r * 1.6) * smoothstep(0.12, 0.3, high);
            float grain = 0.72 + 0.5 * n2(q.xz * 9.0 + vHow.y * 50.0);
            // the faces only redden; the cracks and edges between them are what blazes
            float r2 = deep(uv + vec2(tx.x, 0.0)), l2 = deep(uv - vec2(tx.x, 0.0)), t2 = deep(uv + vec2(0.0, tx.y)), b2 = deep(uv - vec2(0.0, tx.y));
            float crease = smoothstep(0.012, 0.09, max(abs(r2 + l2 - 2.0 * d0), abs(t2 + b2 - 2.0 * d0)));
            float h = k * grain * (0.52 + 0.75 * crease);
            c += vec3(1.7, 0.66, 0.12) * vec3(smoothstep(0.04, 0.8, h), smoothstep(0.14, 0.95, h), smoothstep(0.4, 1.0, h)) * vPool.z;
          }
          c *= 1.0 - 0.8 * eaten;
          if (max(c.r, c.g) < 0.0006) discard;
          gl_FragColor = vec4(c, 0.0);
        }`,
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.name = 'lamps';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  begin(): void {
    this.count = 0;
  }
  put(o: Lamp): void {
    if (this.count >= this.room) return;
    const i = this.count++ * 4;
    const [at, how, pool] = this.data as [THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute];
    at.set([o.x, o.y, o.z, o.k], i);
    how.set([o.reach, o.seed, o.soaked, 0], i);
    pool.set([o.pool, o.heat, Math.min(1, o.heat * 1.4), 0], i);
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
