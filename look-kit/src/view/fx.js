// Effects, as four lit media (docs/ART_DIRECTION.md, section 3) plus the things that really emit light.
//
//   puffs   gun smoke, dust, blast smoke, exhaust, core haze. A puff has NO light of its own: its colour is
//           what the sky, the sun, the searchlight cones and the flashes of the shared light array give it.
//           In the dark it is invisible; where a cone sweeps it or a blast goes off inside it, it shows.
//   motes   fine dust hanging in the air: points that only cones and flashes light up.
//   debris  angular fragments thrown by blasts and breaches: lit solids that tumble; hot ones glow and cool
//           from white-yellow through orange and dark red to ash.
//   glows   muzzle flames, tracers, sparks, the shell: these ARE light sources (additive, they bloom).
//
// Nothing here keeps state between frames: every sprite is a function of ages, so the same moment always gives
// the same picture. The modules of the kit ask for effects in their air(fx, state, time).
import * as THREE from 'three';
import { GROUND_Y } from './dims.js';
import { shared, sharedUniforms, LIGHT_PARS, MAX_FLASH, MAX_CONE, lit } from './lit.js';
import { shardFaces, addFaces, Mesher, paint } from '../kit/geo.js';
import { Batch, uploadRange } from './batch.js';
import { hash2, rng } from '../core/rng.js';

const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler();
const _c = new THREE.Color();
const TAU = Math.PI * 2;

// ---------------------------------------------------------------------------------------------------- sprites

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
      if (!this.full) { this.full = true; const msg = `sprite pool "${this.name}" is full (${this.cap}): extra sprites are not drawn`; Batch.warnings.push(msg); console.warn(`[look-kit] ${msg}`); }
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

function puffMaterial() {
  return new THREE.ShaderMaterial({
    name: 'puffs',
    uniforms: sharedUniforms('uFlashN', 'uGlowN', 'uFlashPos', 'uFlashCol', 'uConeN', 'uConeApex', 'uConeAxis', 'uConeCol', 'uConeDecay', 'uAmbient', 'uSunDir', 'uSunCol', 'uCamRight', 'uCamUp', 'uCamFwd', 'uWind'),
    vertexShader: /* glsl */ `
      attribute vec4 iA; // centre, size
      attribute vec4 iB; // albedo, opacity
      attribute vec4 iC; // turn, fire (1 = burning gas: emits), seed, forward scatter
      ${CAM}
      uniform vec3 uAmbient; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec2 uWind;
      ${LIGHT_PARS}
      varying vec2 vUv; varying vec4 vCol; varying vec3 vLight; varying vec2 vFx;
      void main() {
        vec2 q = position.xy;
        float c = cos(iC.x), s = sin(iC.x);
        vec2 r = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
        vec3 centre = iA.xyz;
        // a gust (background events) leans everything that hangs in the air: the higher, the further
        centre.xz += uWind * max(centre.y - (${GROUND_Y.toFixed(2)}), 0.0);
        vec3 wp = centre + (uCamRight * r.x + uCamUp * r.y) * iA.w;
        // a soft ball: the normal leans out from the centre and toward the camera
        vec3 n = normalize(uCamRight * r.x * 1.7 + uCamUp * r.y * 1.7 - uCamFwd * 0.7);
        vec3 L = uAmbient * (0.24 + 0.08 * n.y);
        L += uSunCol * (0.3 + 0.7 * max(dot(n, uSunDir), 0.0)) * 0.3;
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
        vFx = vec2(iC.y, iC.z);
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

function glowMaterial() {
  return new THREE.ShaderMaterial({
    name: 'glows',
    uniforms: sharedUniforms('uCamRight', 'uCamUp', 'uCamFwd'),
    vertexShader: /* glsl */ `
      attribute vec4 iA; // centre, length (or size)
      attribute vec4 iB; // colour, shape: 0 soft disc, 1 streak, 2 muzzle flame, 3 ring, 4 beam (a streak with hard ends)
      attribute vec4 iC; // axis (streak, flame), width
      ${CAM}
      varying vec2 vUv; varying vec4 vCol;
      void main() {
        vec2 q = position.xy;
        vec3 wp;
        if ((iB.a > 0.5 && iB.a < 2.5) || iB.a > 3.5) {
          vec3 ax = normalize(iC.xyz);
          vec3 side = cross(ax, uCamFwd);
          side = length(side) < 1e-4 ? uCamRight : normalize(side);
          wp = iA.xyz + ax * q.x * iA.w + side * q.y * iC.w;
        } else wp = iA.xyz + (uCamRight * q.x + uCamUp * q.y) * iA.w;
        vUv = q * 2.0;
        vCol = iB;
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying vec4 vCol;
      void main() {
        float s = vCol.a, k;
        if (s < 0.5) { float d = dot(vUv, vUv); k = exp(-d * 4.5) * (1.0 - smoothstep(0.7, 1.0, d)); }
        else if (s < 1.5) { float y = 1.0 - abs(vUv.y); k = y * y * y * smoothstep(-1.0, 0.2, vUv.x) * (1.0 - smoothstep(0.75, 1.0, vUv.x)); }
        else if (s < 2.5) {
          // muzzle flame: a hard tongue forward, two short side jets, a hot root
          float x = vUv.x * 0.5 + 0.5, y = vUv.y;
          float tongue = smoothstep(0.42 * (1.0 - x) + 0.02, 0.0, abs(y)) * smoothstep(1.0, 0.75, x) * smoothstep(0.0, 0.08, x);
          float jets = smoothstep(0.1, 0.0, abs(x - 0.14 - abs(y) * 0.25)) * smoothstep(0.95, 0.2, abs(y));
          float root = exp(-((x - 0.1) * (x - 0.1) * 60.0 + y * y * 10.0));
          k = tongue * (1.6 - x) + jets * 0.9 + root * 2.0;
        } else if (s < 3.5) { float d = length(vUv); k = exp(-(d - 0.82) * (d - 0.82) * 180.0); }
        else { float y = 1.0 - abs(vUv.y); k = y * y * y; }
        gl_FragColor = vec4(vCol.rgb * k, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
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
    uniforms: { ...sharedUniforms('uFlashN', 'uGlowN', 'uFlashPos', 'uFlashCol', 'uConeN', 'uConeApex', 'uConeAxis', 'uConeCol', 'uConeDecay', 'uAir', 'uMoteSky', 'uPx'), uBox: { value: new THREE.Vector4() }, uOff: { value: new THREE.Vector2() }, uGain: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      uniform vec4 uBox; // x0, z0, width, depth
      uniform float uAir; uniform vec3 uMoteSky; uniform vec2 uOff; uniform float uPx; uniform float uGain;
      ${LIGHT_PARS}
      varying vec3 vCol;
      void main() {
        // dust hanging in the air: it drifts slowly, and falls behind when the machine drives
        vec3 w = vec3(sin(uAir * 0.21 + aSeed.w * 6.28), sin(uAir * 0.17 + aSeed.x * 9.0), cos(uAir * 0.19 + aSeed.z * 5.0)) * 0.45;
        vec3 p = vec3(uBox.x + fract(aSeed.x + (w.x - uOff.x) / uBox.z) * uBox.z, ${GROUND_Y.toFixed(2)} + 0.1 + aSeed.y * aSeed.y * 2.6 + w.y * 0.2, uBox.y + fract(aSeed.z + (w.z - uOff.y) / uBox.w) * uBox.w);
        vec3 L = uMoteSky; // still air (background events): the dust hangs where it is and shows in the light of the sky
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

function shardGeometry() {
  const b = new Mesher(), w = paint([1, 1, 1], 1);
  addFaces(b, shardFaces(rng(77), 0.5, 0.36, 0.42, 7, { depth: [0.4, 0.9], keepBottom: false }), w);
  return b.geometry({ colors: false, mat: false });
}

// ---------------------------------------------------------------------------------------------------- the effects

const SMOKE = [0.3, 0.29, 0.28], DUST = [0.37, 0.33, 0.28], SOOT = [0.13, 0.125, 0.12];
const DEBRIS_CAP = 1024; // round 6: a rocket carpet breaks eighty monsters within two seconds

export class Fx {
  constructor(scene, quality) {
    this.puffs = new Sprites(scene, 'puffs', puffMaterial(), 3072, 8);
    this.glow = new Sprites(scene, 'glows', glowMaterial(), 1024, 10);
    this.decal = new Batch(scene, 'scorch', new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), decalMaterial(), 96, { receive: false, order: 1 });
    const heat = new THREE.InstancedBufferAttribute(new Float32Array(DEBRIS_CAP), 1);
    heat.setUsage(THREE.DynamicDrawUsage);
    const sg = shardGeometry();
    sg.setAttribute('iHeat', heat);
    this.heat = heat;
    this.heatRange = { start: 0, count: 0 };
    this.debris = new Batch(scene, 'debris', sg, lit(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), { room: true, vmat: false, heat: true }), DEBRIS_CAP, { cast: false });
    const n = quality === 'low' ? 1400 : 3000;
    this.saidFull = { scorch: false, debris: false };
    this.motes = new THREE.Points(moteGeometry(n, 4242), moteMaterial());
    this.motes.name = 'motes';
    this.motes.frustumCulled = false;
    this.motes.renderOrder = 9;
    scene.add(this.motes);
    this.rig = null; // the light rig: flash() hands lights on to it
    this.safe = false;
  }

  smoke(x, y, z, size, col, k, alpha, turn, seed, scatter = 0.6) { this.puffs.put(x, y, z, size, col[0] * k, col[1] * k, col[2] * k, alpha, turn, 0, seed, scatter); }
  fire(x, y, z, size, r, g, b, alpha, turn, seed) { this.puffs.put(x, y, z, size, r, g, b, alpha, turn, 1, seed, 0); }
  disc(x, y, z, size, r, g, b) { this.glow.put(x, y, z, size, r, g, b, 0, 0, 0, 0, 0); }
  ring(x, y, z, size, r, g, b) { this.glow.put(x, y, z, size, r, g, b, 3, 0, 0, 0, 0); }
  streak(ax, ay, az, bx, by, bz, width, r, g, b, shape = 1) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, len = Math.hypot(dx, dy, dz) || 1e-4;
    this.glow.put((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, len, r, g, b, shape, dx / len, dy / len, dz / len, width);
  }

  /** One fragment on a ballistic path with one bounce, then at rest. Everything follows from its seed and age. */
  /** A scorch mark on the ground. When the pool is full the mark is left out, and the numbers say so once. */
  mark(matrix, color) {
    if (this.decal.n >= this.decal.cap) { this.full('scorch', this.decal.cap); return; }
    this.decal.put(matrix, color);
  }
  full(name, cap) {
    if (this.saidFull[name]) return;
    this.saidFull[name] = true;
    const msg = `pool "${name}" is full (${cap}): extra pieces are not drawn`;
    Batch.warnings.push(msg);
    console.warn(`[look-kit] ${msg}`);
  }

  chunk(x0, y0, z0, floor, id, i, age, o) {
    const j = i * 13;
    const a = hash2(j + 1, id, 91) * TAU, v = o.v0 + hash2(j + 2, id, 91) * o.v1, up = o.u0 + hash2(j + 3, id, 91) * o.u1, g = 13;
    const size = o.s0 + hash2(j + 4, id, 91) * hash2(j + 4, id, 91) * o.s1;
    const T1 = (up + Math.sqrt(up * up + 2 * g * Math.max(0, y0 - floor))) / g;
    let d, y, spinT;
    if (age < T1) { d = v * age; y = y0 + up * age - 0.5 * g * age * age; spinT = age; }
    else {
      const t2 = age - T1, up2 = 0.32 * (g * T1 - up), T2 = (2 * up2) / g, v2 = v * 0.4;
      if (t2 < T2) { d = v * T1 + v2 * t2; y = floor + up2 * t2 - 0.5 * g * t2 * t2; spinT = T1 + t2 * 0.6; }
      else { d = v * T1 + v2 * T2; y = floor; spinT = T1 + T2 * 0.6; }
    }
    const fade = Math.min(1, Math.max(0, (o.life - age) / 0.7));
    if (fade <= 0) return;
    const spin = (hash2(j + 5, id, 91) - 0.5) * 22;
    _e.set(spinT * spin, a + spinT * spin * 0.6, hash2(j + 6, id, 91) * TAU + spinT * spin * 0.8);
    _q.setFromEuler(_e);
    const sq = 0.45 + hash2(j + 7, id, 91) * 0.7;
    _m.compose(_p.set(x0 + Math.cos(a) * d, y + size * 0.3, z0 + Math.sin(a) * d), _q, _s.set(size * fade, size * sq * fade, size * (0.6 + hash2(j + 8, id, 91) * 0.7) * fade));
    if (this.debris.n >= DEBRIS_CAP) { this.full('debris', DEBRIS_CAP); return; }
    // hot fragments: embers that cool to ash in 0.4 - 0.8 s
    const hot = hash2(j + 9, id, 91) < o.hot, cool = 0.4 + hash2(j + 10, id, 91) * 0.4;
    this.heat.array[this.debris.n] = hot ? Math.max(0, 1 - age / cool) : 0;
    const k = o.k0 + hash2(j + 11, id, 91) * o.k1;
    this.debris.put(_m, _c.setRGB(o.col[0] * k, o.col[1] * k, o.col[2] * k));
  }

  begin(safe) { this.puffs.begin(); this.glow.begin(); this.decal.begin(); this.debris.begin(); this.safe = safe; }

  /** Send everything of this frame to the graphics card. box: the part of the world in the picture (motes hang in it). */
  end(camera, half, offset, mote) {
    this.puffs.end(); this.glow.end(); this.decal.end(); this.debris.end();
    if (this.debris.n) uploadRange(this.heat, this.heatRange, this.debris.n);
    const U = this.motes.material.uniforms;
    this.motes.visible = mote > 0 && (shared.uConeN.value > 0 || shared.uFlashN.value > 0);
    U.uBox.value.set(camera.x - half.x - 3, camera.y - half.y - 4, half.x * 2 + 6, half.y * 2 + 8);
    U.uOff.value.set(offset.x, offset.y);
    U.uGain.value = mote;
  }

  /** A short light that reaches surfaces, smoke and dust. col = [r, g, b]. big: counts as a spike that "reduce flashing" cuts. */
  flash(x, y, z, reach, col, k, big = false) { if (this.rig) this.rig.flash(x, y, z, reach, col, big && this.safe ? k * 0.3 : k); }

  /** A gun going off s seconds ago: a sharp flame, then smoke that the next flash lights from inside. */
  gun(x, y, z, aim, s, size, seed) {
    if (s < 0) return;
    const ca = Math.cos(aim), sa = Math.sin(aim);
    if (s < 0.09) {
      const k = 1 - s / 0.09;
      this.streak(x - ca * 0.08, y, z - sa * 0.08, x + ca * size, y, z + sa * size, size * 0.85, 5 * k, 3.3 * k, 1.5 * k, 2);
      this.flash(x + ca * 0.1, y, z + sa * 0.1, 3.6 + size, MUZZLE, 8 * size * k);
    }
    if (s < 1.1) for (let i = 0; i < 3; i++) {
      const k = s / 1.1, d = 0.2 + i * 0.22 + s * (0.7 - i * 0.15);
      this.smoke(x + ca * d + (hash2(i, seed, 7) - 0.5) * 0.2, y + 0.05 + k * 0.5, z + sa * d + (hash2(i, seed, 8) - 0.5) * 0.2, (0.3 + k * 0.7) * size, SMOKE, 1, 0.42 * (1 - k) ** 1.4, seed + i + s, i + seed * 0.37, 1);
    }
  }

  /** A shot that left a = [x, y, z] s seconds ago and lands at b. */
  tracer(a, b, s, big = false) {
    const life = 0.07, dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz) || 1;
    if (s < 0) return;
    if (s < life) {
      const head = Math.min(1, (s / life) * 1.15 + 0.12), tail = Math.max(0, head - 3 / len);
      this.streak(a[0] + dx * tail, a[1] + dy * tail, a[2] + dz * tail, a[0] + dx * head, a[1] + dy * head, a[2] + dz * head, big ? 0.2 : 0.14, 4.2, 3.0, 1.3);
    } else if (s < life + 0.1) {
      const k = 1 - (s - life) / 0.1;
      this.disc(b[0], b[1] + 0.1, b[2], 0.5, 2.2 * k, 1.4 * k, 0.6 * k);
      for (let i = 0; i < 3; i++) {
        const r = hash2(i, Math.floor(b[0] * 31 + b[2] * 17), 3) * TAU, d = (s - life) * 9;
        this.streak(b[0] + Math.cos(r) * d * 0.4, b[1] + 0.1 + d * 0.3, b[2] + Math.sin(r) * d * 0.4, b[0] + Math.cos(r) * d, b[1] + 0.1 + d * 0.5, b[2] + Math.sin(r) * d, 0.06, 3 * k, 1.6 * k, 0.5 * k);
      }
    }
  }

  /** A mortar shell that burst a seconds ago (uneven flames, no ring: the look of round 7). */
  burst(x, gy, z, id, a) {
    if (a < 0) return;
    if (a < 40) this.mark(_m.compose(_p.set(x, gy + 0.07, z), _q.identity(), _s.set(3.4, 1, 3.1)), _c.setRGB(0.8 * Math.min(1, a / 0.08) * Math.max(0, 1 - a / 40), hash2(id, 3, 9), 0));
    if (a < 1.5) for (let i = 0; i < 2; i++) {
      const w = hash2(id, i, 81) * TAU, d = 0.5 + 0.9 * hash2(id, i, 82) + a * 0.6, up = (this.safe ? 30 : 95) * Math.exp(-a / 0.2) + 5 * Math.max(0, 1 - a / 1.5) ** 2;
      this.flash(x + Math.cos(w) * d, gy + (i ? 0.7 : 1.5), z + Math.sin(w) * d, i ? 8 : 12, SHELL, (i ? 0.4 : 0.6) * up);
    }
    if (a < 0.14) for (let i = 0; i < 5; i++) { const k = 1 - a / 0.14, w = hash2(id, i, 83) * TAU, d = hash2(id, i, 84) * (0.9 + a * 5); this.disc(x + Math.cos(w) * d, gy + 0.7, z + Math.sin(w) * d, 0.9 + hash2(id, i, 85) * 1.2 + a * 5, 6 * k, 4.2 * k, 2.2 * k); }
    if (a < 0.7) for (let i = 0; i < 10; i++) {
      const r = hash2(i, id, 21) * TAU, d = (0.2 + hash2(i, id, 22) * 0.8) * Math.min(1, a / 0.18) * 1.2, k = (1 - a / 0.7) ** 1.5, s = 0.5 + hash2(i, id, 23) * 0.55 + a * 1.3;
      this.fire(x + Math.cos(r) * d, gy + 0.45 + a * 1.5, z + Math.sin(r) * d, s, 2.8 * k, (1.4 + hash2(i, id, 24) * 0.5) * k, 0.45 * k, 0.9 * k, r + a * 2, i);
    }
    if (a < 0.9) for (let i = 0; i < 20; i++) {
      const r = hash2(i, id, 31) * TAU, v = 3 + hash2(i, id, 32) * 7, up = 2 + hash2(i, id, 33) * 4.5, life = 0.3 + hash2(i, id, 34) * 0.55;
      if (a > life) continue;
      const a0 = Math.max(0, a - 0.04), k = 1 - a / life, f1 = v * a * (1 - a * 0.5), f0 = v * a0 * (1 - a0 * 0.5);
      this.streak(x + Math.cos(r) * f0, Math.max(gy, gy + 0.2 + up * a0 - 9 * a0 * a0), z + Math.sin(r) * f0, x + Math.cos(r) * f1, Math.max(gy, gy + 0.2 + up * a - 9 * a * a), z + Math.sin(r) * f1, 0.08, 4 * k, 2 * k, 0.7 * k);
    }
    if (a < 3.6) for (let i = 0; i < 12; i++) {
      const r = hash2(i, id, 41) * TAU, d = hash2(i, id, 42) * 1.3, k = a / 3.6, grow = (0.9 + k * 2.3) * (0.6 + 0.6 * hash2(i, id, 44));
      this.smoke(x + Math.cos(r) * d * (0.5 + k), gy + 0.6 + k * 2.6, z + Math.sin(r) * d * (0.5 + k) + k * 0.3, grow, SOOT, 0.25 + 1.1 * hash2(i, id, 45), 0.8 * Math.min(1, a / 0.1) * (1 - k) ** 1.4, r + k, i + id, 1);
    }
    if (a < BLAST_DEBRIS.life) for (let i = 0; i < 26; i++) this.chunk(x, gy + 0.25, z, gy, id, i, a, BLAST_DEBRIS);
  }

  /** Pieces and dust of something that broke a seconds ago: { n, dust, puff: size, chunks: see WRECK_DEBRIS }. */
  crash(x, y, z, floor, id, a, o = {}) {
    const D = o.chunks || WRECK_DEBRIS, n = o.n ?? 16, life = o.life ?? 1.6;
    if (a < 0) return;
    if (a < D.life) for (let i = 0; i < n; i++) this.chunk(x, y, z, floor, id, i, a, D);
    if (a > life) return;
    const k = a / life, spread = Math.min(1, a / 0.4), puff = o.puff ?? 1;
    for (let i = 0; i < (o.puffs ?? 8); i++) {
      const r = hash2(i, id, 51) * TAU, d = hash2(i, id, 52) * 0.8 * puff;
      this.smoke(x + Math.cos(r) * d * spread, floor + 0.3 + k * 0.8, z + Math.sin(r) * d * spread, (0.5 + k * 1.2) * puff * (0.7 + hash2(i, id, 53) * 0.6), o.dust || DUST, 0.8 + hash2(i, id, 54) * 0.4, 0.55 * (1 - k) ** 1.2, r + k, i + id * 0.7, 0.6);
    }
  }

  /** A few sparks thrown from a point, age a (they last about 0.4 s). */
  sparks(x, y, z, id, a, n = 6, tone = SPARK, speed = 1) {
    if (a < 0 || a > 0.5) return;
    for (let i = 0; i < n; i++) {
      const life = 0.18 + hash2(i, id, 98) * 0.3;
      if (a > life) continue;
      const r = hash2(i, id, 99) * TAU, v = (1 + hash2(i, id, 100) * 2.6) * speed, up = 0.8 + hash2(i, id, 101) * 2.2, a0 = Math.max(0, a - 0.06), k = 1 - a / life;
      this.streak(x + Math.cos(r) * v * a0, y + up * a0 - 7 * a0 * a0, z + Math.sin(r) * v * a0, x + Math.cos(r) * v * a, y + up * a - 7 * a * a, z + Math.sin(r) * v * a, 0.07, tone[0] * k, tone[1] * k, tone[2] * k);
    }
  }
}

const MUZZLE = [1, 0.67, 0.35], SHELL = [1, 0.45, 0.168];
export const SPARK = [5, 3, 1.1], SPARK_COLD = [3.6, 4.6, 6.4], SOOT_COL = SOOT, DUST_COL = DUST, SMOKE_COL = SMOKE, ASH_COL = [0.05, 0.048, 0.045];
const BLAST_DEBRIS = { v0: 1.2, v1: 5.5, u0: 2.2, u1: 5.5, s0: 0.05, s1: 0.2, life: 9, hot: 0.4, col: [0.2, 0.19, 0.185], k0: 0.5, k1: 0.9 };
export const WRECK_DEBRIS = { v0: 0.4, v1: 2.2, u0: 1.2, u1: 3.0, s0: 0.06, s1: 0.18, life: 12, hot: 0, col: [0.3, 0.31, 0.32], k0: 0.6, k1: 0.9 };
/** A monster breaks into a few angular pieces of its own stone: no fluids, nothing glows. */
export const CRUMBLE_DEBRIS = { v0: 0.4, v1: 1.5, u0: 0.8, u1: 1.6, s0: 0.07, s1: 0.13, life: 3.2, hot: 0, col: [0.075, 0.068, 0.06], k0: 0.7, k1: 0.8 };
