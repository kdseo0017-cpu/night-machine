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
// Nothing here keeps state between frames: every sprite is a function of the ages in the draw list, so the
// same list always gives the same picture. No object is created per frame.
import * as THREE from 'three';
import { GROUND_Y, WALL_H, POD, shellPos, breachSpark, SPARK_TIME } from './dims.js';
import { shared, sharedUniforms, LIGHT_PARS, MAX_FLASH, MAX_CONE, lit } from './lit.js';
import { shardFaces, addFaces, Mesher, paint } from './geo.js';
import { Batch, uploadRange } from './batch.js';
import { hash2, rng } from '../core/rng.js';
import { JACK_LANDS, jackX, jackZ } from './pods.js';
import { weaponFx } from './weapons.js';
import { eventFx } from './skyfx.js';

const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler();
const _c = new THREE.Color(), _v = [0, 0, 0];
const TAU = Math.PI * 2;

/** How much of the shell's height is shown as an upward shift on a straight-down screen (fades out with tilt). */
export const SHELL_SCREEN_LIFT = 0.5;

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

const _spark = [0, 0, 0];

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
    this.lift = 0;
    this.speed = 0;
    this.bx = 0; this.bz = 0;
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
    console.warn(`[lookdev] ${msg}`);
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

  sync(list, info, tier, half) {
    const P = this.puffs, t = list.time;
    // Only a straight-down camera cannot show height: there (and only there) a shell's height is also drawn as a
    // shift up the screen. At the default tilt of 80 degrees everything flies at its true height.
    this.lift = list.camera.tilt >= 89.5 ? SHELL_SCREEN_LIFT : 0;
    this.speed = list.machine.speed;
    // the world falls behind along -dir while the machine drives: smoke and dust that hang in the air go with it
    const bx = -list.machine.dir.x * this.speed, bz = -list.machine.dir.y * this.speed;
    this.bx = bx; this.bz = bz;
    P.begin(); this.glow.begin(); this.decal.begin(); this.debris.begin();

    // ---- guns: a sharp flame for 0.08 - 0.15 s, then smoke that the next flash lights from inside
    for (const o of list.otters) if (o.outfit === 'combat') this.gun(o.x, o.h + 0.62, o.y, o.facing, o.sinceShot, 0.72, 0.9, o.id + 1);
    for (const tu of list.turrets) {
      if (!tu.on || tu.ghost) continue;
      const s = tu.sinceShot, ca = Math.cos(tu.aim), sa = Math.sin(tu.aim), x = tu.x + 0.5, z = tu.y + 0.5;
      if (tu.kind === 'basic') { if (tu.firing) this.gun(x, WALL_H + 0.33, z, tu.aim, s, 0.6, 1.35, 20 + tu.x); continue; }
      if (s < 0) continue;
      // mortar: a thump of flame out of the tube and a ring of smoke rolling off the wall top
      const mx = x + ca * 0.35, mz = z + sa * 0.35, my = WALL_H + 0.75;
      if (s < 0.15) { const k = 1 - s / 0.15; this.disc(mx, my + 0.2, mz, 1.7, 5 * k, 3.2 * k, 1.5 * k); this.fire(mx + ca * 0.2, my + 0.3, mz + sa * 0.2, 0.7 + s * 3, 4 * k, 2 * k, 0.6 * k, 0.9 * k, s * 9, 3); }
      if (s < 2.4) for (let i = 0; i < 7; i++) {
        const a = s / 2.4, r = hash2(i, 11, 5) * TAU, d = 0.25 + a * (0.5 + hash2(i, 12, 5) * 0.7);
        this.smoke(mx + Math.cos(r) * d, my + 0.1 + a * 0.9, mz + Math.sin(r) * d, 0.55 + a * 1.3, SMOKE, 1, 0.5 * Math.min(1, s / 0.05) * (1 - a) ** 1.5, r + a, i + 0.5, 1);
      }
    }

    // ---- tracers and where they land
    for (const s of list.shots) {
      if (s.kind === 'rotary') continue; // the rotary cannon draws its own stream (weapons.js)
      const life = 0.07;
      const dx = s.x1 - s.x0, dy = s.h1 - s.h0, dz = s.y1 - s.y0, len = Math.hypot(dx, dy, dz) || 1, big = s.kind === 'turret';
      if (s.age < life) {
        const head = Math.min(1, (s.age / life) * 1.15 + 0.12), tail = Math.max(0, head - 3.0 / len);
        this.streak(s.x0 + dx * tail, s.h0 + dy * tail, s.y0 + dz * tail, s.x0 + dx * head, s.h0 + dy * head, s.y0 + dz * head, big ? 0.2 : 0.14, 4.2, 3.0, 1.3);
      } else if (s.age < life + 0.1) {
        const k = 1 - (s.age - life) / 0.1;
        this.disc(s.x1, s.h1 + 0.1, s.y1, 0.55, 2.6 * k, 1.6 * k, 0.6 * k);
        for (let i = 0; i < 3; i++) {
          const r = hash2(i, Math.floor(s.x1 * 31 + s.y1 * 17), 3) * TAU, d = (s.age - life) * 9;
          this.streak(s.x1 + Math.cos(r) * d * 0.4, s.h1 + 0.1 + d * 0.3, s.y1 + Math.sin(r) * d * 0.4, s.x1 + Math.cos(r) * d, s.h1 + 0.1 + d * 0.5, s.y1 + Math.sin(r) * d, 0.06, 3 * k, 1.6 * k, 0.5 * k);
        }
      }
    }

    // ---- the mortar shell (its arc is drawn by the signs)
    for (const sh of list.shells) {
      if (sh.age > sh.flight || sh.kind !== 'mortar') continue;
      shellPos(_v, sh, sh.age / sh.flight, this.lift);
      this.disc(_v[0], _v[1], _v[2], 0.75, 4.5, 2.6, 1.0);
      this.disc(_v[0], _v[1], _v[2], 0.3, 6, 5, 3.4);
    }

    // ---- blasts
    for (const b of list.blasts) {
      const a = b.age, id = b.id, gy = b.h, r7 = !!(list.stages && list.stages.fire); // round 7: no even disc, no ring
      if (b.kind !== 'shell') continue;
      // the scorch stays
      this.mark(_m.compose(_p.set(b.x, gy + 0.07, b.y), _q.identity(), _s.set(3.6, 1, 3.3)), _c.setRGB(0.8 * Math.min(1, a / 0.08) * Math.max(0, 1 - a / 40), hash2(id, 3, 9), 0));
      if (a < 0.14 && r7) for (let i = 0; i < 5; i++) { const k = 1 - a / 0.14, w = hash2(id, i, 83) * TAU, d = hash2(id, i, 84) * (0.9 + a * 5); this.disc(b.x + Math.cos(w) * d, gy + 0.7, b.y + Math.sin(w) * d, 0.9 + hash2(id, i, 85) * 0.9 + a * 7, 5 * k, 3.6 * k, 2.1 * k); }
      else if (a < 0.14) { const k = 1 - a / 0.14; this.disc(b.x, gy + 0.7, b.y, 2.2 + a * 14, 9 * k, 7 * k, 4.5 * k); }
      if (a < 0.4 && !r7) { const k = (1 - a / 0.4) ** 2; this.ring(b.x, gy + 0.3, b.y, 1.2 + a * 12, 1.6 * k, 0.9 * k, 0.4 * k); }
      if (a < 0.7) {
        // the fireball: burning gas, it carries its own light
        for (let i = 0; i < 10; i++) {
          const r = hash2(i, id, 21) * TAU, d = (0.2 + hash2(i, id, 22) * 0.8) * Math.min(1, a / 0.18) * 1.2;
          const k = (1 - a / 0.7) ** 1.5, s = 0.5 + hash2(i, id, 23) * 0.55 + a * 1.3;
          this.fire(b.x + Math.cos(r) * d, gy + 0.45 + a * 1.5, b.y + Math.sin(r) * d, s, (r7 ? 2.8 : 3.4) * k, (r7 ? 1.4 + hash2(i, id, 24) * 0.5 : 1.0 + hash2(i, id, 24) * 0.7) * k, (r7 ? 0.45 : 0.2) * k, 0.9 * k, r + a * 2, i);
        }
      }
      if (a < 0.9) {
        // sparks thrown outward
        for (let i = 0; i < 26; i++) {
          const r = hash2(i, id, 31) * TAU, v = 3 + hash2(i, id, 32) * 7, up = 2 + hash2(i, id, 33) * 4.5, life = 0.3 + hash2(i, id, 34) * 0.55;
          if (a > life) continue;
          const a0 = Math.max(0, a - 0.04), k = 1 - a / life, f1 = v * a * (1 - a * 0.5), f0 = v * a0 * (1 - a0 * 0.5);
          this.streak(b.x + Math.cos(r) * f0, Math.max(gy, gy + 0.2 + up * a0 - 9 * a0 * a0), b.y + Math.sin(r) * f0, b.x + Math.cos(r) * f1, Math.max(gy, gy + 0.2 + up * a - 9 * a * a), b.y + Math.sin(r) * f1, 0.08, 4 * k, 2 * k, 0.5 * k);
        }
      }
      if (a < 3.6) {
        // smoke: dark soot of its own colour, glowing only where the fire and the embers light it from below
        for (let i = 0; i < 13; i++) {
          const r = hash2(i, id, 41) * TAU, d = hash2(i, id, 42) * 1.3, k = a / 3.6, grow = 0.9 + k * 2.3;
          this.smoke(b.x + Math.cos(r) * d * (0.5 + k) + bx * a * 0.5, gy + 0.6 + k * 2.6, b.y + Math.sin(r) * d * (0.5 + k) + k * 0.3 + bz * a * 0.5, r7 ? grow * (0.6 + 0.6 * hash2(i, id, 44)) : grow, SOOT, r7 ? 0.25 + 1.1 * hash2(i, id, 43) ** 2 : 0.8 + hash2(i, id, 43) * 0.8, 0.62 * Math.min(1, a / 0.12) * (1 - k) ** 1.3, r + k, i + id, 1);
        }
      }
      if (a < 9) for (let i = 0; i < 44; i++) this.chunk(b.x, gy + 0.25, b.y, gy, id, i, a, BLAST_DEBRIS);
    }

    // ---- puffs from the stage: a breach, blows on the wall, a monster going down
    for (const p of list.puffs) {
      const big = p.kind === 'breach', burn = p.kind === 'burn', death = p.kind === 'death' || burn, life = big ? 2.8 : death ? 1.3 : 0.5;
      if (big && p.age < 40) for (let i = 0; i < 38; i++) this.chunk(p.x, 0.5, p.y, i % 3 ? 0 : -0.06, p.id, i, p.age, BREACH_DEBRIS);
      // a monster going down: a few angular fragments of its body, and black ash that only shows where light falls on it
      if (death && !burn && p.age < DEATH_DEBRIS.life) for (let i = 0; i < 6; i++) this.chunk(p.x, p.h + 0.22, p.y, p.h, p.id, i, p.age, DEATH_DEBRIS);
      if (p.age > life) continue;
      const n = big ? 18 : death ? 7 : 4, k = p.age / life;
      for (let i = 0; i < n; i++) {
        const r = hash2(i, p.id, 51) * TAU, d = hash2(i, p.id, 52) * (big ? 1.3 : death ? 0.5 : 0.3);
        const grow = (big ? 0.8 + k * 2.1 : death ? 0.34 + k * 0.75 : 0.28 + k * 0.5) * (0.7 + hash2(i, p.id, 53) * 0.6), spread = Math.min(1, p.age / (big ? 0.7 : 0.15));
        this.smoke(p.x + Math.cos(r) * d * spread, p.h + 0.3 + k * (big ? 1.6 : death ? 0.25 : 0.4), p.y + Math.sin(r) * d * spread, grow, death ? ASH : DUST, 0.8 + hash2(i, p.id, 54) * 0.4, (death ? 0.7 : 0.5) * (1 - k) ** 1.2 * Math.min(1, p.age / 0.06), r, i + p.id, 1);
      }
    }

    // ---- the swarm raises dust: it has no light of its own, so it shows only where a cone or a blast reaches it
    for (const mo of list.monsters) {
      if (mo.act !== 'walk' && mo.act !== 'push') continue;
      const life = 0.9, n = mo.act === 'walk' ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const u = t / life + hash2(mo.id, i, 61), age = (u - Math.floor(u)) * life, k = age / life, seed = Math.floor(u) * 7 + mo.id + i * 3;
        const v = mo.act === 'walk' ? 2.2 : 0.2;
        this.smoke(mo.x - Math.cos(mo.facing) * (0.25 + v * age) + (hash2(seed, 1, 62) - 0.5) * 0.5 + bx * age, mo.h + 0.12 + k * 0.55, mo.y - Math.sin(mo.facing) * (0.25 + v * age) + (hash2(seed, 2, 62) - 0.5) * 0.5 + bz * age,
          0.4 + k * 0.9, DUST, 1, 0.34 * Math.min(1, age / 0.1) * (1 - k), seed, seed, 0.3);
      }
    }

    // ---- while the machine drives: exhaust trailing back, dust rising behind every pod
    if (this.speed > 0.05) {
      // while it brakes the plumes thin out: the dust settles
      const sp = this.speed, px = -bz / sp, pz = bx / sp, thin = Math.min(1, sp / 0.6); // (px, pz): across the travel direction
      for (let e = 0; e < info.exhausts.length; e++) {
        const ex = info.exhausts[e], N = 22, life = 3.6;
        for (let i = 0; i < N; i++) {
          const u = t / life + i / N + e * 0.37, age = (u - Math.floor(u)) * life, k = age / life, seed = Math.floor(u) * N + i;
          const wob = (hash2(seed, e, 61) - 0.5) * 1.3 * k, s = 0.45 + k * 2.3;
          this.smoke(ex.x + px * wob + bx * age * 0.8, 1.4 + k * 1.9, ex.z + 0.1 + pz * wob + bz * age * 0.8, s, SMOKE, 0.75 + hash2(seed, e, 62) * 0.5, 0.8 * thin * Math.min(1, age / 0.12) * (1 - k) ** 1.1, seed, seed, 1);
        }
      }
      const pods = list.machine.pods;
      for (let e = 0; e < pods.length; e++) {
        const pod = pods[e], N = 11, life = 1.9;
        if (pod.gone) continue;
        for (let i = 0; i < N; i++) {
          const u = t / life + i / N + e * 0.21, age = (u - Math.floor(u)) * life, k = age / life, seed = Math.floor(u) * N + i, s = 0.55 + k * 1.9;
          const j = (hash2(seed, e, 71) - 0.5) * (POD.wid + 0.3);
          // thrown up at the rear end of the pod; once in the air it stays with the world and falls behind
          const ex = pod.cx + (bx / sp) * (POD.len / 2 - 0.1) + px * j, ez = pod.cy + (bz / sp) * (POD.len / 2 - 0.1) + pz * j;
          this.smoke(ex + bx * age * 0.9, GROUND_Y + 0.25 + k * 0.7, ez + bz * age * 0.9, s, DUST, 1, 0.52 * thin * Math.min(1, age / 0.1) * (1 - k), seed, seed, 0.4);
          // and a thinner spray where the front of the belts bites the ground
          if (i % 2 === 0) this.smoke(pod.cx - (bx / sp) * (POD.len / 2) + px * j * 1.3 + bx * age * 0.9, GROUND_Y + 0.2 + k * 0.5, pod.cy - (bz / sp) * (POD.len / 2) + pz * j * 1.3 + bz * age * 0.9, s * 0.7, DUST, 1, 0.3 * thin * Math.min(1, age / 0.1) * (1 - k), seed + 5, seed + 5, 0.4);
        }
      }
    }
    // ---- anchoring: where a jack's foot lands the soil is pressed dark and a ring of dust rolls out and settles
    const anchor = list.machine.anchor;
    if (anchor > 0) {
      const pods = list.machine.pods;
      for (let e = 0; e < pods.length; e++) {
        const p = pods[e], ap = anchor * (p.k ?? 1);
        if (ap < JACK_LANDS) continue;
        const fx = jackX(p, 1), fz = jackZ(p), k = (ap - JACK_LANDS) / 0.24;
        this.mark(_m.compose(_p.set(fx, GROUND_Y + 0.03, fz), _q.identity(), _s.set(1.7, 1, 1.7)), _c.setRGB(0.38 * Math.min(1, k * 5), hash2(e, 4, 9), 0));
        if (k < 1) for (let i = 0; i < 9; i++) {
          const r = (i / 9) * TAU + hash2(i, e, 91) * 0.5, d = 0.42 + k * (0.75 + hash2(i, e, 92) * 0.5);
          this.smoke(fx + Math.cos(r) * d, GROUND_Y + 0.12 + k * 0.3, fz + Math.sin(r) * d, 0.45 + k * 0.9, DUST, 1, 0.5 * (1 - k) ** 1.3 * Math.min(1, k * 8), r, i + e * 9, 0.4);
        }
      }
    }
    // ---- a breach keeps shedding dust: a thin haze drifts out of the hole and shows the light that leaks through it
    for (let e = 0; e < info.rubble.length; e++) {
      const b = info.rubble[e], life = 2.6, N = 7;
      for (let i = 0; i < N; i++) {
        const u = t / life + i / N + e * 0.4, age = (u - Math.floor(u)) * life, k = age / life, seed = Math.floor(u) * N + i + e * 50;
        const side = (hash2(seed, 3, 95) - 0.5) * 0.9;
        this.smoke(b.x + b.ox * (0.2 + k * 1.5) - b.oz * side + bx * age * 0.5, 0.25 + k * 0.7, b.z + b.oz * (0.2 + k * 1.5) + b.ox * side + bz * age * 0.5,
          0.6 + k * 1.3, DUST, 1, 0.34 * Math.sin(k * Math.PI), seed, seed, 0.5);
      }
    }
    // ---- and the light strip it cut spits sparks from one of the broken wall ends
    for (let e = 0; e < info.rubble.length; e++) {
      if (!breachSpark(_spark, t, e)) continue;
      const b = info.rubble[e], a = _spark[0], side = _spark[1], gain = _spark[2], cyc = Math.floor(t / 1.4 + 0.5 + e * 0.37);
      const ex = b.x - b.oz * side * 0.48 - b.ox * 0.25, ez = b.z + b.ox * side * 0.48 - b.oz * 0.25, ey = WALL_H - 0.12;
      if (a < 0.2) this.disc(ex, ey + 0.05, ez, 1.1 * gain * (1 - a / 0.2), 2.6, 3.4, 4.6);
      for (let i = 0; i < 12; i++) {
        const life = 0.22 + hash2(i, cyc, 98) * (SPARK_TIME - 0.22);
        if (a > life) continue;
        // thrown towards the hole and a little outward, then falling
        const r = Math.atan2(b.ox * side * 0.6 + b.oz * 0.5, -b.oz * side * 0.6 + b.ox * 0.5) + (hash2(i, cyc, 99) - 0.5) * 2.4;
        const v = 1.8 + hash2(i, cyc, 100) * 3.6, up = 0.8 + hash2(i, cyc, 101) * 2.6, a0 = Math.max(0, a - 0.07), k = (1 - a / life) * gain;
        this.streak(ex + Math.cos(r) * v * a0, Math.max(0.02, ey + up * a0 - 9 * a0 * a0), ez + Math.sin(r) * v * a0,
          ex + Math.cos(r) * v * a, Math.max(0.02, ey + up * a - 9 * a * a), ez + Math.sin(r) * v * a, 0.085, 4.2 * k, 5.4 * k, 7.4 * k);
      }
    }
    // ---- core haze: thin warm air over the heart
    if (info.gen) for (let i = 0; i < 4; i++) {
      const life = 4.5, u = t / life + i / 4, age = (u - Math.floor(u)) * life, k = age / life, seed = Math.floor(u) * 4 + i;
      this.smoke(info.gen.x + (hash2(seed, 1, 81) - 0.5) * 0.9, 1.0 + k * 1.3, info.gen.z + (hash2(seed, 2, 81) - 0.5) * 0.9, 1.0 + k * 1.2, SMOKE, 1.2, 0.1 * Math.sin(k * Math.PI), seed, seed, 1);
    }

    // ---- the test weapons of the firing range
    weaponFx(this, list);
    if (list.event) eventFx(this, list, info, half);

    P.end(); this.glow.end(); this.decal.end(); this.debris.end();
    if (this.debris.n) uploadRange(this.heat, this.heatRange, this.debris.n);

    // ---- motes
    const U = this.motes.material.uniforms;
    const still = list.event ? list.event.still : 0;
    this.motes.visible = (tier.mote > 0 && (shared.uConeN.value > 0 || shared.uFlashN.value > 0)) || still > 0.01;
    U.uBox.value.set(list.camera.x - half.x - 3, list.camera.y - half.y - 4, half.x * 2 + 6, half.y * 2 + 8);
    U.uOff.value.set(list.machine.offset.x, list.machine.offset.y);
    U.uGain.value = Math.max(tier.mote, still);
  }

  gun(x, y, z, facing, s, reach, size, seed) {
    if (s < 0) return;
    const ca = Math.cos(facing), sa = Math.sin(facing), mx = x + ca * reach, mz = z + sa * reach;
    if (s < 0.09) {
      const k = 1 - s / 0.09;
      this.streak(mx - ca * 0.08, y, mz - sa * 0.08, mx + ca * size, y, mz + sa * size, size * 0.85, 5 * k, 3.3 * k, 1.5 * k, 2);
    }
    // gun smoke: drifts on from the muzzle and thins out; the next flash shines through it
    if (s < 1.1) for (let i = 0; i < 3; i++) {
      const k = s / 1.1, d = 0.2 + i * 0.22 + s * (0.7 - i * 0.15);
      this.smoke(mx + ca * d + (hash2(i, seed, 7) - 0.5) * 0.2 + this.bx * s * 0.6, y + 0.05 + k * 0.5, mz + sa * d + (hash2(i, seed, 8) - 0.5) * 0.2 + this.bz * s * 0.6, (0.3 + k * 0.7) * size, SMOKE, 1, 0.42 * (1 - k) ** 1.4, seed + i, seed * 3 + i, 1);
    }
  }
}

const BLAST_DEBRIS = { v0: 1.2, v1: 5.5, u0: 2.2, u1: 5.5, s0: 0.05, s1: 0.2, life: 9, hot: 0.4, col: [0.2, 0.19, 0.185], k0: 0.5, k1: 0.9 };
const BREACH_DEBRIS = { v0: 0.4, v1: 2.6, u0: 1.2, u1: 3.4, s0: 0.07, s1: 0.22, life: 40, hot: 0, col: [0.26, 0.28, 0.3], k0: 0.6, k1: 0.9 };
// a monster breaks into a few angular pieces of its own stone: no fluids, nothing glows
const DEATH_DEBRIS = { v0: 0.5, v1: 2.0, u0: 1.0, u1: 2.0, s0: 0.1, s1: 0.15, life: 4.5, hot: 0, col: [0.047, 0.043, 0.038], k0: 0.7, k1: 0.7 };
const ASH = [0.05, 0.048, 0.045];
