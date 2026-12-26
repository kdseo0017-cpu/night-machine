/**
 * Small things without a body of their own, as camera-facing sprites drawn in one call per pool.
 *
 *   puffs   gun smoke, dust, exhaust. A puff has no light of its own: its colour is what the sky, the sun, the
 *           searchlights and the flashes give it. In the dark it is invisible until a light falls on it.
 *   glows   muzzle flames, tracers, sparks: these are light (added, they bloom).
 *   scorch  marks on the ground that only ever darken it.
 *   motes   fine dust hanging in the air, seen only in searchlights and flashes.
 */
import * as THREE from 'three';
import { GROUND_Y } from '../dims';
import { rng } from '../noise';
import { uploadRange } from './batch';
import { feels, WIND_ON, windy } from './wind';
import { HULL_PARS, LIGHT_PARS, LINE_PARS, MAX_CONE, MAX_FLASH, MAX_LINE, sharedUniforms, withLines } from './lit';

export class Sprites {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly attrs: THREE.InstancedBufferAttribute[];
  private readonly ranges = [0, 1, 2, 3].map(() => ({ start: 0, count: 0 }));
  count = 0;

  constructor(scene: THREE.Scene, name: string, material: THREE.ShaderMaterial, private readonly room: number, order: number) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    // Whose it is (below 0: no wind moves it), and seconds since it began (below 0: nobody knows): only where there is wind (wind.ts).
    this.attrs = ['iA', 'iB', 'iC', ...(windy() ? ['iAir'] : [])].map((key) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(key, a);
      return a;
    });
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.name = name;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    scene.add(this.mesh);
    if (windy()) feels(this.mesh);
  }

  begin(): void {
    this.count = 0;
  }

  /** When the pool is full the rest is left out: it is only smoke. */
  put(x: number, y: number, z: number, w: number, r: number, g: number, b: number, a: number, c0: number, c1: number, c2: number, c3: number, owner = -1, since = -1): void {
    if (this.count >= this.room) return;
    const i = this.count++ * 4;
    const [A, B, C, D] = this.attrs.map((q) => q.array) as [Float32Array, Float32Array, Float32Array, Float32Array | undefined];
    A[i] = x;
    A[i + 1] = y;
    A[i + 2] = z;
    A[i + 3] = w;
    B[i] = r;
    B[i + 1] = g;
    B[i + 2] = b;
    B[i + 3] = a;
    C[i] = c0;
    C[i + 1] = c1;
    C[i + 2] = c2;
    C[i + 3] = c3;
    if (!D) return;
    D[i] = owner;
    D[i + 1] = since;
  }

  end(): void {
    this.mesh.geometry.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    if (this.count > 0) this.attrs.forEach((a, i) => uploadRange(a, this.ranges[i] as { start: number; count: number }, this.count * 4));
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

const NOISE = /* glsl */ `
float nmHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float nmNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(nmHash(i), nmHash(i + vec2(1.0, 0.0)), f.x), mix(nmHash(i + vec2(0.0, 1.0)), nmHash(i + vec2(1.0, 1.0)), f.x), f.y);
}`;

const READS = ['uFlashN', 'uGlowN', 'uFlashPos', 'uFlashCol', 'uConeN', 'uConeApex', 'uConeAxis', 'uConeCol', 'uConeDecay', 'uConeLow'] as const;

/** The wind shifts the middle of each: the text of a shader without it stays as it was. */
function shifted(m: THREE.ShaderMaterial, dims = 'nothing dims'): THREE.ShaderMaterial {
  if (!windy()) return m;
  const at = m.vertexShader.indexOf('void main() {'), head = m.vertexShader.slice(0, at), body = m.vertexShader.slice(at).replaceAll('iA.xyz', 'nmAt').replace(dims, `${dims} vCol.a *= nmLeft;`);
  m.vertexShader = `${head}attribute vec4 iAir; ${WIND_ON}\n${body.replace('void main() {', 'void main() { vec3 nmAt = iA.xyz; float nmLeft = 1.0; if (uWindN > 0 && iAir.x > -0.5) nmLeft = nmWindOn(nmAt, iAir.y, iAir.x);')}`;
  return m;
}

export function puffMaterial(): THREE.ShaderMaterial {
  return shifted(new THREE.ShaderMaterial({
    name: 'puffs',
    uniforms: sharedUniforms(...READS, 'uLineN', 'uLineA', 'uLineB', 'uLineCol', 'uAmbient', 'uSunDir', 'uSunCol', 'uCamRight', 'uCamUp', 'uCamFwd', 'uHull', 'uEat', 'uEatBand', 'uEatCol'),
    vertexShader: withLines(/* glsl */ `
      attribute vec4 iA; // centre, size
      attribute vec4 iB; // colour, opacity
      attribute vec4 iC; // turn, fire (1 = burning gas: it shines), seed, how much light shines through it (+2: it comes from outside)
      uniform vec3 uCamRight; uniform vec3 uCamUp; uniform vec3 uCamFwd; uniform vec3 uAmbient; uniform vec3 uSunDir; uniform vec3 uSunCol;
      ${LIGHT_PARS}
      // <lines>
      ${LINE_PARS}
      // </lines>
      varying vec2 vUv; varying vec4 vCol; varying vec3 vLight; varying vec3 vFx; varying vec2 vAt;
      void main() {
        vec2 q = position.xy;
        float c = cos(iC.x), s = sin(iC.x), outside = step(1.5, iC.w), through1 = iC.w - 2.0 * outside;
        vec2 r = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
        vec3 wp = iA.xyz + (uCamRight * r.x + uCamUp * r.y) * iA.w;
        // a soft ball: the normal leans out from the centre and toward the camera
        vec3 n = normalize(uCamRight * r.x * 1.7 + uCamUp * r.y * 1.7 - uCamFwd * 0.7);
        // dust and smoke hang in the light of the whole sky: hardly any of its blue is left in them
        vec3 L = mix(uAmbient, vec3(1.03, 1.0, 0.95) * dot(uAmbient, vec3(0.2126, 0.7152, 0.0722)), 0.85) * (0.24 + 0.08 * n.y) + uSunCol * (0.3 + 0.7 * max(dot(n, uSunDir), 0.0)) * 0.3;
        for (int i = 0; i < ${MAX_FLASH}; i++) {
          if (i >= uGlowN) break;
          vec3 v = uFlashPos[i].xyz - iA.xyz;
          float d = length(v), att = nmFlashAtt(max(d, iA.w * 0.4), uFlashPos[i].w), wrap = 0.5 + 0.5 * dot(n, v / max(d, 1e-3));
          // a flash inside or just behind the puff shines through it
          L += uFlashCol[i] * att * (wrap * 0.3 + smoothstep(iA.w * 1.3, 0.0, d) * through1 * 0.6);
        }
        for (int i = 0; i < ${MAX_CONE}; i++) {
          if (i >= uConeN) break;
          vec3 toL;
          float att = nmConeSoft(wp, i, toL);
          L += uConeCol[i].rgb * att * (0.45 + 0.55 * max(dot(n, toL), 0.0)) * 0.3;
        }
        // <lines>
        for (int i = 0; i < ${MAX_LINE}; i++) {
          if (i >= uLineN) break;
          vec3 toL;
          float att = nmLineAtt(iA.xyz, i, toL);
          L += uLineCol[i] * att * (0.18 + 0.3 * max(dot(n, toL), 0.0) + 0.35 * through1);
        }
        // </lines>
        vLight = L; vUv = q; vCol = iB; vFx = vec3(iC.y, iC.z, outside); vAt = wp.xz;
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`),
    fragmentShader: /* glsl */ `
      uniform float uEat; uniform vec2 uEatBand; uniform vec3 uEatCol;
      varying vec2 vUv; varying vec4 vCol; varying vec3 vLight; varying vec3 vFx; varying vec2 vAt;
      ${NOISE}
      ${HULL_PARS}
      void main() {
        float d = length(vUv) * 2.0;
        float n = nmNoise(vUv * 3.1 + vFx.y * 17.0) * 0.6 + nmNoise(vUv * 7.3 - vFx.y * 9.0) * 0.4;
        float a = smoothstep(1.0, 0.2, d + (n - 0.5) * 0.7) * vCol.a;
        // what comes from outside stops at the base
        a *= mix(1.0, smoothstep(-0.05, 0.4, nmBeside(vAt)), vFx.z);
        float eaten = uEat * smoothstep(uEatBand.x, uEatBand.y, nmAway(vAt));
        a *= 1.0 - 0.9 * eaten;
        if (a < 0.003) discard;
        vec3 smoke = mix(vCol.rgb * vLight, uEatCol, eaten) * a, fire = vCol.rgb * a * (0.6 + 0.8 * n);
        gl_FragColor = vec4(mix(smoke, fire, vFx.x), a * (1.0 - vFx.x * 0.9));
      }`,
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  }), 'vCol = iB;');
}

/** Shapes of a glow. `molten` + a seed from 0 to 0.99: a hard, uneven lump of burning metal; the seed may run on, then it tumbles. */
export const SHAPE = { disc: 0, streak: 1, flame: 2, molten: 3 } as const;

export function glowMaterial(): THREE.ShaderMaterial {
  return shifted(new THREE.ShaderMaterial({
    name: 'glows',
    uniforms: sharedUniforms('uCamRight', 'uCamUp', 'uCamFwd'),
    vertexShader: /* glsl */ `
      attribute vec4 iA; // centre, length (or size)
      attribute vec4 iB; // colour, shape: 0 soft disc, 1 streak, 2 muzzle flame, 3 to 4 molten lump
      attribute vec4 iC; // axis (streak, flame), width
      uniform vec3 uCamRight; uniform vec3 uCamUp; uniform vec3 uCamFwd;
      varying vec2 vUv; varying vec4 vCol;
      void main() {
        vec2 q = position.xy;
        vec3 wp;
        if (iB.a > 0.5) {
          vec3 ax = normalize(iC.xyz), side = cross(ax, uCamFwd);
          side = length(side) < 1e-4 ? uCamRight : normalize(side);
          wp = iA.xyz + ax * q.x * iA.w + side * q.y * iC.w;
        } else wp = iA.xyz + (uCamRight * q.x + uCamUp * q.y) * iA.w;
        vUv = q * 2.0; vCol = iB;
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying vec4 vCol;
      void main() {
        float s = vCol.a, k;
        if (s < 0.5) { float d = dot(vUv, vUv); k = exp(-d * 4.5) * (1.0 - smoothstep(0.7, 1.0, d)); }
        else if (s < 1.5) { float y = max(0.0, 1.0 - abs(vUv.y)); k = y * y * y * smoothstep(-1.0, 0.2, vUv.x) * (1.0 - smoothstep(0.75, 1.0, vUv.x)); }
        else if (s > 2.5) {
          // never round: a jagged outline, an orange skin, and white-hot metal within that is torn too
          float a = atan(vUv.y, vUv.x), r = length(vUv), q = (s - 3.0) * 6.2832;
          float e = 0.6 + 0.15 * sin(a * 2.0 + q) + 0.1 * sin(a * 3.0 - q * 2.0 + 1.0) + 0.06 * sin(a * 7.0 + q * 3.0) - r;
          float body = smoothstep(0.0, 0.07, e), core = smoothstep(0.1, 0.26, e + 0.12 * sin(vUv.x * 8.0 + q * 2.0) * cos(vUv.y * 7.0 - q));
          gl_FragColor = vec4(vCol.rgb * body * mix(vec3(0.42, 0.13, 0.025), vec3(1.0), core), 1.0);
          return;
        } else {
          // muzzle flame: a drop of fire that runs out into a point, two stubs of side jets, a hot root; it reddens outward
          float x = vUv.x * 0.5 + 0.5, y = abs(vUv.y), w = 1.05 * sqrt(x) * (1.0 - x) + 0.01;
          float tongue = smoothstep(w, w * 0.25, y) * smoothstep(0.0, 0.05, x);
          float jets = smoothstep(0.08, 0.0, abs(x - 0.09 - y * 0.12)) * smoothstep(0.75, 0.1, y);
          float root = exp(-((x - 0.12) * (x - 0.12) * 50.0 + y * y * 12.0));
          k = tongue * (1.5 - x) + jets * 0.5 + root * 1.6;
          gl_FragColor = vec4(vCol.rgb * k * mix(vec3(1.0), vec3(1.0, 0.62, 0.38), smoothstep(0.15, 0.9, x + y * 0.4)), 1.0);
          return;
        }
        gl_FragColor = vec4(vCol.rgb * k, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
}

/** For a flat square per mark; the instance colour carries how dark (r) and a seed (g). */
export function scorchMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'scorch',
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vK;
      void main() { vUv = position.xz * 2.0; vK = instanceColor; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vK;
      ${NOISE}
      void main() {
        float d = length(vUv), n = nmNoise(vUv * 2.6 + vK.g * 40.0) * 0.6 + nmNoise(vUv * 6.5 + vK.g * 11.0) * 0.4;
        float ray = nmNoise(vec2(atan(vUv.y, vUv.x) * 5.0, vK.g * 7.0));
        gl_FragColor = vec4(vec3(0.004), smoothstep(1.0, 0.15, d + (n - 0.5) * 0.5 + (ray - 0.5) * 0.35) * vK.r);
      }`,
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  });
}

export class Motes {
  private readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly box = new THREE.Vector4();
  private readonly off = new THREE.Vector2();
  private readonly gain = { value: 1 };

  constructor(scene: THREE.Scene, count: number) {
    const r = rng(4242);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3));
    g.setAttribute('aSeed', new THREE.Float32BufferAttribute(Float32Array.from({ length: count * 4 }, () => r()), 4));
    const material = new THREE.ShaderMaterial({
      name: 'motes',
      uniforms: { ...sharedUniforms(...READS, 'uTime', 'uPx'), uBox: { value: this.box }, uOff: { value: this.off }, uGain: this.gain },
      vertexShader: /* glsl */ `
        attribute vec4 aSeed;
        uniform vec4 uBox; uniform float uTime; uniform vec2 uOff; uniform float uPx; uniform float uGain;
        ${LIGHT_PARS}
        varying vec3 vCol;
        void main() {
          // it drifts slowly, and falls behind when the machine drives
          vec3 w = vec3(sin(uTime * 0.21 + aSeed.w * 6.28), sin(uTime * 0.17 + aSeed.x * 9.0), cos(uTime * 0.19 + aSeed.z * 5.0)) * 0.45;
          vec3 p = vec3(uBox.x + fract(aSeed.x + (w.x - uOff.x - uBox.x) / uBox.z) * uBox.z, ${GROUND_Y.toFixed(2)} + 0.1 + aSeed.y * aSeed.y * 2.6 + w.y * 0.2, uBox.y + fract(aSeed.z + (w.z - uOff.y - uBox.y) / uBox.w) * uBox.w);
          vec3 L = vec3(0.0);
          for (int i = 0; i < ${MAX_CONE}; i++) { if (i >= uConeN) break; vec3 toL; L += uConeCol[i].rgb * nmConeAtt(p, i, toL); }
          for (int i = 0; i < ${MAX_FLASH}; i++) { if (i >= uFlashN) break; L += uFlashCol[i] * nmFlashAtt(distance(uFlashPos[i].xyz, p), uFlashPos[i].w) * 0.5; }
          // soft and warm, and never white: a hard white dot in a beam looks like snow
          vec3 c = L * vec3(1.0, 0.84, 0.62) * (0.018 + 0.05 * aSeed.w * aSeed.w);
          vCol = c / (1.0 + 2.6 * max(c.r, max(c.g, c.b))) * uGain;
          gl_Position = dot(vCol, vec3(1.0)) < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(p, 1.0);
          gl_PointSize = uPx * (0.07 + 0.1 * aSeed.w);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vCol;
        void main() { vec2 d = gl_PointCoord - 0.5; float k = max(0.0, 1.0 - dot(d, d) * 4.0); gl_FragColor = vec4(vCol * k * k, 1.0); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(g, material);
    this.points.name = 'motes';
    this.points.frustumCulled = false;
    this.points.renderOrder = 9;
    scene.add(this.points);
  }

  /** The picture's rectangle, and where the machine has driven to. */
  update(view: { x0: number; x1: number; y0: number; y1: number }, driven: { x: number; y: number }, gain: number): void {
    this.points.visible = gain > 0.01;
    this.gain.value = gain;
    this.box.set(view.x0 - 3, view.y0 - 4, view.x1 - view.x0 + 6, view.y1 - view.y0 + 8);
    this.off.set(driven.x, driven.y);
  }

  dispose(): void {
    this.points.removeFromParent();
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}
