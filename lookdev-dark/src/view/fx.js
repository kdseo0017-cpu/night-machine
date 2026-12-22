// Smoke and dust: puffs that have NO light of their own. Their colour is what the sky, the sun, the headlights and the lamps
// of the base give them; in the dark they are only there where light falls on them. And motes: fine dust hanging in the
// headlight beams. Nothing keeps state between frames: every puff is a function of the time in the draw list.
import * as THREE from 'three';
import { GROUND_Y, POD } from './dims.js';
import { shared, sharedUniforms, LIGHT_PARS, MAX_FLASH, MAX_CONE } from './lit.js';
import { Batch, uploadRange } from './batch.js';
import { hash2, rng } from '../core/rng.js';
import { JACK_LANDS, jackX, jackZ } from './pods.js';
import { DK, DARK_SKY, DARK_PARS, DARK_FREE, snagAt } from './darkfield.js';

const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _c = new THREE.Color();
const TAU = Math.PI * 2;

class Sprites {
  constructor(scene, name, material, cap, order) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.attrs = ['iA', 'iB', 'iC'].map((k) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(k, a);
      return a;
    });
    this.ranges = this.attrs.map(() => ({ start: 0, count: 0 }));
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.name = name;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.cap = cap;
    this.n = 0;
    this.full = false;
    this.name = name;
    scene.add(this.mesh);
  }
  begin() { this.n = 0; }
  put(x, y, z, w, r, g, b, a, c0, c1, c2, c3) {
    if (this.n >= this.cap) {
      if (!this.full) { this.full = true; const msg = `sprite pool "${this.name}" is full (${this.cap}): extra sprites are not drawn`; Batch.warnings.push(msg); console.warn(`[lookdev] ${msg}`); }
      return;
    }
    const i = this.n * 4, A = this.attrs[0].array, B = this.attrs[1].array, C = this.attrs[2].array;
    A[i] = x; A[i + 1] = y; A[i + 2] = z; A[i + 3] = w;
    B[i] = r; B[i + 1] = g; B[i + 2] = b; B[i + 3] = a;
    C[i] = c0; C[i + 1] = c1; C[i + 2] = c2; C[i + 3] = c3;
    this.n++;
  }
  end() {
    this.mesh.geometry.instanceCount = this.n;
    this.mesh.visible = this.n > 0;
    if (!this.n) return;
    for (let k = 0; k < 3; k++) uploadRange(this.attrs[k], this.ranges[k], this.n * 4);
  }
}

const CAM = /* glsl */ `uniform vec3 uCamRight; uniform vec3 uCamUp; uniform vec3 uCamFwd;`;
const NOISE = /* glsl */ `
float nmHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float nmNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(nmHash(i), nmHash(i + vec2(1.0, 0.0)), f.x), mix(nmHash(i + vec2(0.0, 1.0)), nmHash(i + vec2(1.0, 1.0)), f.x), f.y);
}`;

function puffMaterial(cloud = false) {
  return new THREE.ShaderMaterial({
    name: 'puffs', defines: { NM_WAY: 0, CLOUD: cloud ? 1 : 0 },
    uniforms: { ...DK, ...sharedUniforms('uFlashN', 'uGlowN', 'uFlashPos', 'uFlashCol', 'uConeN', 'uConeApex', 'uConeAxis', 'uConeCol', 'uConeDecay', 'uAmbient', 'uSunDir', 'uSunCol', 'uCamRight', 'uCamUp', 'uCamFwd') },
    vertexShader: /* glsl */ `
      attribute vec4 iA; // centre, size
      attribute vec4 iB; // albedo, opacity
      attribute vec4 iC; // turn, how sharply the dark cuts it off, seed, forward scatter
      ${CAM}
      uniform vec3 uAmbient; uniform vec3 uSunDir; uniform vec3 uSunCol;
      ${LIGHT_PARS}
      ${DARK_SKY}
      ${DARK_PARS}
      ${DARK_FREE}
      varying vec2 vUv; varying vec4 vCol; varying vec3 vLight; varying vec2 vFx;
      void main() {
        vec2 q = position.xy;
        float c = cos(iC.x), s = sin(iC.x);
        vec2 r = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
        vec3 centre = iA.xyz;
        vec3 wp = centre + (uCamRight * r.x + uCamUp * r.y) * iA.w;
        // a soft ball: the normal leans out from the centre and toward the camera
        vec3 n = normalize(uCamRight * r.x * 1.7 + uCamUp * r.y * 1.7 - uCamFwd * 0.7);
        float gone = nmDkSky(centre.xz);
        vec3 L = mix(uAmbient, uDkSky, gone) * (0.24 + 0.08 * n.y);
        #if CLOUD == 1
        L += uDkSky * (0.4 + 2.2 * max(dot(n, normalize(vec3(-0.6, 0.62, -0.5))), 0.0)); // the same last trace of light the sheet gets
        #endif
        L += uSunCol * ((0.3 + 0.7 * max(dot(n, uSunDir), 0.0)) * 0.3 * (1.0 - gone));
        for (int i = 0; i < ${MAX_FLASH}; i++) {
          if (i >= uGlowN) break;
          vec3 v = uFlashPos[i].xyz - centre;
          float d = length(v);
          float att = nmFlashAtt(max(d, iA.w * 0.4), uFlashPos[i].w);
          float wrap = 0.5 + 0.5 * dot(n, v / max(d, 1e-3));
          // a flash inside or just behind the puff shines through it
          float through = smoothstep(iA.w * 1.3, 0.0, d) * iC.w;
          L += uFlashCol[i] * att * (wrap * 0.3 + through * 0.6);
        }
        for (int i = 0; i < ${MAX_CONE}; i++) {
          if (i >= uConeN) break;
          vec3 toL;
          float att = nmConeAtt(wp, i, toL);
          L += uConeCol[i].rgb * att * (0.45 + 0.55 * max(dot(n, toL), 0.0)) * 0.3;
        }
        vLight = L;
        vUv = q;
        vCol = iB;
        // nothing that hangs in the air gets out into the dark
        #if CLOUD == 0
        vCol.a *= nmDkFree(centre.xz, 1.0 + iC.y);
        #endif
        vFx = vec2(0.0, iC.z);
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying vec4 vCol; varying vec3 vLight; varying vec2 vFx;
      ${NOISE}
      void main() {
        float d = length(vUv) * 2.0;
        float n = nmNoise(vUv * 3.1 + vFx.y * 17.0) * 0.6 + nmNoise(vUv * 7.3 - vFx.y * 9.0) * 0.4;
        float a = smoothstep(1.0, 0.2, d + (n - 0.5) * 0.7) * vCol.a;
        if (a < 0.003) discard;
        vec3 smoke = vCol.rgb * vLight * a;
        vec3 fire = vCol.rgb * a * (0.6 + 0.8 * n);
        gl_FragColor = vec4(mix(smoke, fire, vFx.x), a * (1.0 - vFx.x * 0.9));
      }`,
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
}

function decalMaterial() {
  // scorch marks: only ever darken what is under them
  return new THREE.ShaderMaterial({
    name: 'decals',
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vK;
      void main() { vUv = position.xz * 2.0; vK = instanceColor; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vK;
      ${NOISE}
      void main() {
        float d = length(vUv), n = nmNoise(vUv * 2.6 + vK.g * 40.0) * 0.6 + nmNoise(vUv * 6.5 + vK.g * 11.0) * 0.4;
        float ray = nmNoise(vec2(atan(vUv.y, vUv.x) * 5.0, vK.g * 7.0));
        float a = smoothstep(1.0, 0.15, d + (n - 0.5) * 0.5 + (ray - 0.5) * 0.35) * vK.r;
        gl_FragColor = vec4(vec3(0.004), a);
      }`,
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  });
}

function moteGeometry(n, seed) {
  const r = rng(seed), a = new Float32Array(n * 4);
  for (let i = 0; i < n * 4; i++) a[i] = r();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(a, 4));
  return g;
}

function moteMaterial() {
  return new THREE.ShaderMaterial({
    name: 'motes',
    uniforms: { ...sharedUniforms('uFlashN', 'uGlowN', 'uFlashPos', 'uFlashCol', 'uConeN', 'uConeApex', 'uConeAxis', 'uConeCol', 'uConeDecay', 'uAir', 'uPx'), uBox: { value: new THREE.Vector4() }, uOff: { value: new THREE.Vector2() }, uGain: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      uniform vec4 uBox; // x0, z0, width, depth
      uniform float uAir; uniform vec2 uOff; uniform float uPx; uniform float uGain;
      ${LIGHT_PARS}
      varying vec3 vCol;
      void main() {
        // dust hanging in the air: it drifts slowly, and falls behind when the machine drives
        vec3 w = vec3(sin(uAir * 0.21 + aSeed.w * 6.28), sin(uAir * 0.17 + aSeed.x * 9.0), cos(uAir * 0.19 + aSeed.z * 5.0)) * 0.45;
        vec3 p = vec3(uBox.x + fract(aSeed.x + (w.x - uOff.x) / uBox.z) * uBox.z, ${GROUND_Y.toFixed(2)} + 0.1 + aSeed.y * aSeed.y * 2.6 + w.y * 0.2, uBox.y + fract(aSeed.z + (w.z - uOff.y) / uBox.w) * uBox.w);
        vec3 L = vec3(0.0);
        for (int i = 0; i < ${MAX_CONE}; i++) { if (i >= uConeN) break; vec3 toL; L += uConeCol[i].rgb * nmConeAtt(p, i, toL); }
        for (int i = 0; i < ${MAX_FLASH}; i++) { if (i >= uFlashN) break; L += uFlashCol[i] * nmFlashAtt(distance(uFlashPos[i].xyz, p), uFlashPos[i].w) * 0.5; }
        vCol = L * (0.05 + 0.1 * aSeed.w) * uGain;
        gl_Position = dot(vCol, vec3(1.0)) < 0.004 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(p, 1.0);
        gl_PointSize = uPx * (0.045 + 0.05 * aSeed.w);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vCol;
      void main() { vec2 d = gl_PointCoord - 0.5; float k = 1.0 - smoothstep(0.1, 0.5, length(d)); gl_FragColor = vec4(vCol * k, 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
}

const SMOKE = [0.3, 0.29, 0.28], DUST = [0.37, 0.33, 0.28];

export class Fx {
  constructor(scene, quality, way = 0) {
    if (way === 2) this.cloud = new Sprites(scene, 'cloud', puffMaterial(true), 1600, 7); // a way that was tried
    this.puffs = new Sprites(scene, 'puffs', puffMaterial(), 512, 8);
    this.decal = new Batch(scene, 'pressed', new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), decalMaterial(), 16, { receive: false, order: 1 });
    this.motes = new THREE.Points(moteGeometry(quality === 'low' ? 1400 : 3000, 4242), moteMaterial());
    this.motes.name = 'motes'; this.motes.frustumCulled = false; this.motes.renderOrder = 9;
    scene.add(this.motes);
  }

  smoke(x, y, z, size, col, k, alpha, turn, seed, scatter = 0.6) { this.puffs.put(x, y, z, size, col[0] * k, col[1] * k, col[2] * k, alpha, turn, 0, seed, scatter); }

  /** hull: the outline of the base as the dark sees it (darkfield.js) */
  sync(list, info, now, half, hull) {
    const t = list.time, M = list.machine, sp = M.speed;
    // the world falls behind while the machine drives: what hangs in the air goes with it
    const bx = -M.dir.x * sp, bz = -M.dir.y * sp;
    this.puffs.begin(); this.decal.begin();
    // ---- the engine: exhaust trails back while it runs; when it has died the last of it drifts off
    if (sp > 0.05 && M.engine > 0) {
      const px = -bz / sp, pz = bx / sp, thin = Math.min(1, sp / 0.6);
      for (let e = 0; e < info.exhausts.length; e++) {
        const ex = info.exhausts[e], N = 22, life = 3.6;
        for (let i = 0; i < N; i++) {
          const u = t / life + i / N + e * 0.37, age = (u - Math.floor(u)) * life, k = age / life, seed = Math.floor(u) * N + i, wob = (hash2(seed, e, 61) - 0.5) * 1.3 * k;
          this.smoke(ex.x + px * wob + bx * age * 0.8, 1.4 + k * 1.9, ex.z + 0.1 + pz * wob + bz * age * 0.8, 0.45 + k * 2.3, SMOKE, 0.75 + hash2(seed, e, 62) * 0.5, 0.8 * thin * Math.min(1, age / 0.12) * (1 - k) ** 1.1, seed, seed, 1);
        }
      }
    }
    if (sp > 0.05) {
      const px = -bz / sp, pz = bx / sp, thin = Math.min(1, sp / 0.6), pods = M.pods;
      for (let e = 0; e < pods.length; e++) {
        const pod = pods[e], N = 11, life = 1.9;
        for (let i = 0; i < N; i++) {
          const u = t / life + i / N + e * 0.21, age = (u - Math.floor(u)) * life, k = age / life, seed = Math.floor(u) * N + i, s = 0.55 + k * 1.9, j = (hash2(seed, e, 71) - 0.5) * (POD.wid + 0.3);
          // thrown up at the rear end of the pod; once in the air it stays with the world and falls behind
          this.smoke(pod.cx + (bx / sp) * (POD.len / 2 - 0.1) + px * j + bx * age * 0.9, GROUND_Y + 0.25 + k * 0.7, pod.cy + (bz / sp) * (POD.len / 2 - 0.1) + pz * j + bz * age * 0.9, s, DUST, 1, 0.52 * thin * Math.min(1, age / 0.1) * (1 - k), seed, seed, 0.4);
          // and a thinner spray where the front of the belts bites the ground
          if (i % 2 === 0) this.smoke(pod.cx - (bx / sp) * (POD.len / 2) + px * j * 1.3 + bx * age * 0.9, GROUND_Y + 0.2 + k * 0.5, pod.cy - (bz / sp) * (POD.len / 2) + pz * j * 1.3 + bz * age * 0.9, s * 0.7, DUST, 1, 0.3 * thin * Math.min(1, age / 0.1) * (1 - k), seed + 5, seed + 5, 0.4);
        }
      }
    }
    // ---- anchoring: where a jack's foot lands the soil is pressed dark and a ring of dust rolls out and settles
    if (M.anchor > JACK_LANDS) for (let e = 0; e < M.pods.length; e++) {
      const p = M.pods[e], fx = jackX(p, 1), fz = jackZ(p), k = (M.anchor - JACK_LANDS) / 0.24;
      this.decal.put(_m.compose(_p.set(fx, GROUND_Y + 0.03, fz), _q.identity(), _s.set(1.7, 1, 1.7)), _c.setRGB(0.38 * Math.min(1, k * 5), hash2(e, 4, 9), 0));
      if (k < 1) for (let i = 0; i < 9; i++) {
        const r = (i / 9) * TAU + hash2(i, e, 91) * 0.5, d = 0.42 + k * (0.75 + hash2(i, e, 92) * 0.5);
        this.smoke(fx + Math.cos(r) * d, GROUND_Y + 0.12 + k * 0.3, fz + Math.sin(r) * d, 0.45 + k * 0.9, DUST, 1, 0.5 * (1 - k) ** 1.3 * Math.min(1, k * 8), r, i + e * 9, 0.4);
      }
    }
    // ---- the foot of the front: it pushes the dust of the land before it
    const D = list.dark;
    if (D && D.on && D.front.side > 0) {
      const F = D.front, O = M.offset, gap = 0.75, off = (O.x * -F.z + O.y * F.x), first = Math.floor((off - 36) / gap);
      for (let i = first; i < first + 72 / gap; i++) {
        const c = i * gap - off, u = t / 1.05 + hash2(i, 3, 95), k = u - Math.floor(u), seed = Math.floor(u) * 7 + i;
        const px = D.mid.x + F.x * F.pos - F.z * c, pz = D.mid.z + F.z * F.pos + F.x * c, edge = 1.6 - snagAt(px + O.x, pz + O.y) * 1.5;
        const ahead = edge + 0.1 + 1.9 * k * (1.25 - 0.5 * k) + 0.5 * hash2(seed, 5, 95), x = px + F.x * ahead, z = pz + F.z * ahead;
        if (hull.at(x, z) < D.hold.beside + 0.8) continue;
        this.puffs.put(x, GROUND_Y + 0.25 + 0.7 * k, z, 0.9 + 2.0 * k, DUST[0], DUST[1], DUST[2], 0.85 * Math.min(1, k * 6) * (1 - k) ** 1.2 * (0.4 + 0.6 * hash2(seed, 6, 95)), seed, -0.7, seed, 0.4);
      }
    }
    if (this.cloud) this.billow(list, hull, half);
    // ---- core haze: thin warm air over the heart
    if (info.gen && list.light.gen > 0.05) for (let i = 0; i < 4; i++) {
      const life = 4.5, u = t / life + i / 4, age = (u - Math.floor(u)) * life, k = age / life, seed = Math.floor(u) * 4 + i;
      this.smoke(info.gen.x + (hash2(seed, 1, 81) - 0.5) * 0.9, 1.0 + k * 1.3, info.gen.z + (hash2(seed, 2, 81) - 0.5) * 0.9, 1.0 + k * 1.2, SMOKE, 1.2, 0.1 * Math.sin(k * Math.PI) * list.light.gen, seed, seed, 1);
    }
    this.puffs.end(); this.decal.end();
    // ---- motes
    const U = this.motes.material.uniforms;
    this.motes.visible = now.mote > 0.01 && shared.uConeN.value > 0;
    U.uBox.value.set(list.camera.x - half.x - 3, list.camera.y - half.y - 4, half.x * 2 + 6, half.y * 2 + 8);
    U.uOff.value.set(M.offset.x, M.offset.y);
    U.uGain.value = now.mote;
  }

  /** A way that was tried: the dark as a heavy cloud that rolls over the land (see README, "Three ways"). */
  billow(list, hull, half) {
    const D = list.dark, F = D.front, O = list.machine.offset, t = list.time, W = this.cloud;
    W.begin();
    const ball = (x, z, i, r) => { const k = hash2(i, r, 97), roll = t * (0.5 + 0.5 * k) + i; W.put(x + Math.cos(roll) * 0.35, GROUND_Y + 1.2 + k * 1.2, z + Math.sin(roll) * 0.35, 3.2 + 2.6 * k, 0.2, 0.21, 0.235, 0.8, roll * 0.4, 0, i * 3 + r, 0.3); };
    if (F.side) {
      const gap = 1.3, off = O.x * -F.z + O.y * F.x, first = Math.floor((off - 36) / gap);
      for (let r = 6; r >= 0; r--) for (let i = first; i < first + 72 / gap; i++) {
        const c = i * gap - off + (r % 2) * 0.6, a = F.pos + F.side * (1.0 - r * 1.3 - hash2(i, r, 98)), x = D.mid.x + F.x * a - F.z * c, z = D.mid.z + F.z * a + F.x * c;
        if (hull.at(x, z) > D.hold.beside + 1.2) ball(x, z, i, r);
      }
    }
    const w = list.map.w / 2, h = list.map.h / 2;
    for (let r = 5; r >= 0; r--) for (let i = 0; i < 70; i++) {
      // round the hull, and inward with the lid
      const a = (i / 70) * TAU + r * 0.03, out = (D.hold.beside + 1.4 + r * 1.3) * (1 - D.lid) + D.lid * (r * 1.2 - 1), rim = Math.min(w / Math.max(1e-3, Math.abs(Math.cos(a))), h / Math.max(1e-3, Math.abs(Math.sin(a)))) * Math.max(0, 1 - D.lid * 1.1);
      const x = D.mid.x + Math.cos(a) * (rim + out), z = D.mid.z + Math.sin(a) * (rim + out), s = F.side ? F.side * (F.pos - (x - D.mid.x) * F.x - (z - D.mid.z) * F.z) : 9;
      if (s > 0) ball(x, z, i + 100, r);
    }
    W.end();
  }
}
