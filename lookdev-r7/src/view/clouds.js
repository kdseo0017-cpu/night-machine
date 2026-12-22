// Draws the baked fire, smoke and dust (round 7) with the lights that are on right now.
//
// One rectangle per cloud, but not a flat board: every pixel knows how high the smoke under it stands, so
//   - it finds its own place in the world, asks every lamp, flash, searchlight and the far light how strongly and
//     from which side they reach that place, and mixes the six baked light maps accordingly (a searchlight from the
//     east brightens the east flanks of the billows and leaves the west flanks dark);
//   - walls, turrets and otters that stand higher than the smoke are drawn in front of it, softly.
// The fire inside is baked as brightness after the soot has eaten its share, and as a temperature; its colour is
// that of a glowing body at that temperature.
//
// Between two baked moments every pixel is carried along by the baked motion from both sides and then mixed, so slow
// motion shows no doubled edges.
import * as THREE from 'three';
import { GROUND_Y } from './dims.js';
import { shared, sharedUniforms, LIGHT_PARS, MAX_FLASH, MAX_CONE } from './lit.js';
import { moment } from './baked.js';

// the base the bakes were made for (tiles: x, y from .. to): the big block and the bump on its north side
const BASE_KEEP = [[0, 1, 24, 20], [10, 0, 15, 1.5]];

const TILT = (80 * Math.PI) / 180; // the camera the bakes were made for

export const CLOUD_FRAME = { uDepth: { value: null }, uScreen: { value: new THREE.Vector2(1, 1) }, uNear: { value: 1 }, uFar: { value: 200 }, uCamPos: { value: new THREE.Vector3() }, tUnder: { value: null } };

/** The colour of a glowing body (linear, luminance 1); h = 1 is white-hot. */
export const HEAT_COLOR = /* glsl */ `
vec3 nmHeat(float h) {
  float T = 700.0 + 2350.0 * h;
  vec3 c = exp(-14388.0 / (vec3(0.61, 0.545, 0.465) * T) + 14388.0 / (0.61 * T)) * vec3(1.0, 0.93, 0.95);
  c.gb += c.r * vec2(0.055, 0.012); // a camera's green sees some of the orange light too: glowing soot films as orange, not as signal red
  return c / dot(c, vec3(0.2126, 0.7152, 0.0722));
}`;

/** Light that arrives at a point, sorted by the side it comes from: lx = east (+x) / west, ly = above / below, lz = south (+z) / north. */
export const SIDES = /* glsl */ `
vec3 nmE, nmW, nmS, nmN, nmA, nmB;
void nmAdd(vec3 dir, vec3 col) {
  vec3 q = dir * dir;
  if (dir.x > 0.0) nmE += col * q.x; else nmW += col * q.x;
  if (dir.y > 0.0) nmA += col * q.y; else nmB += col * q.y;
  if (dir.z > 0.0) nmS += col * q.z; else nmN += col * q.z;
}
void nmGather(vec3 p) {
  nmE = nmW = nmS = nmN = vec3(0.0); nmA = uAmbient * 0.9; nmB = uAmbient * 0.15;
  nmE += uAmbient * 0.4; nmW += uAmbient * 0.4; nmS += uAmbient * 0.4; nmN += uAmbient * 0.4;
  nmAdd(uKeyDir, uKeyCol);
  for (int i = 0; i < ${MAX_FLASH}; i++) {
    if (i >= uGlowN) break;
    float own = i == uOwn ? uOwnK : uOthers; // the fire's own light on its own smoke is baked (0); a dust front gets what the lamp gives the ground
    if (own <= 0.0) continue;
    vec3 v = uFlashPos[i].xyz - p; float d = max(length(v), 0.35);
    nmAdd(v / d, uFlashCol[i] * own * nmFlashAtt(d, uFlashPos[i].w));
  }
  for (int i = 0; i < ${MAX_CONE}; i++) {
    if (i >= uConeN) break;
    vec3 toL; float a = nmConeAtt(p, i, toL);
    nmAdd(toL, uConeCol[i].rgb * a);
  }
}`;

const VERT = /* glsl */ `
  uniform vec3 uOrigin; uniform vec4 uBox; // box: x0, v0, width, height on the picture, in tiles
  uniform vec3 uCamRight; uniform vec3 uCamUp;
  varying vec2 vP;
  void main() {
    vP = uBox.xy + (position.xy + 0.5) * uBox.zw;
    gl_Position = projectionMatrix * viewMatrix * vec4(uOrigin + uCamRight * vP.x - uCamUp * vP.y, 1.0);
    gl_Position.z = 0.0;
  }`;

const FRAG = /* glsl */ `
  precision highp sampler2DArray;
  uniform sampler2DArray tA; uniform sampler2DArray tB; uniform sampler2DArray tAux; uniform sampler2DArray tHeat;
  uniform vec4 uWinA; uniform vec4 uWinB; // window of each moment: centre, size, layer
  uniform float uAspect; // height of the window / its width
  uniform float uTime; uniform float uGrain; uniform float uSpread; uniform vec4 uKeep; uniform vec4 uKeepB; uniform float uToe;
  uniform vec4 uMix; // share of the second moment, seconds between the two, fire gain, heat shift
  uniform vec3 uOrigin; uniform vec3 uSoot; uniform vec3 uPale; uniform float uFade; uniform float uDense;
  uniform float uRag; uniform float uInner; // how much of the fire's light that wanders inside the smoke is seen
  uniform vec3 uAmbient; uniform vec3 uKeyDir; uniform vec3 uKeyCol; uniform int uOwn; uniform float uOwnK; uniform float uOthers;
  uniform float uAfter; // seconds past the last baked moment: the dust keeps coasting
  uniform sampler2D tUnder; uniform sampler2D uDepth; uniform vec2 uScreen; uniform float uNear; uniform float uFar; uniform vec3 uCamPos; uniform vec3 uCamFwd;
  ${LIGHT_PARS}
  ${SIDES}
  ${HEAT_COLOR}
  varying vec2 vP;
  const float SN = ${Math.sin(TILT).toFixed(6)}, CS = ${Math.cos(TILT).toFixed(6)};
  vec2 move(vec2 e) { vec2 v = e * 2.0 - 1.0; return v * abs(v) * 30.0; }
  float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  void read(vec4 win, vec2 p, float dt, out vec4 a, out vec4 b, out vec4 x, out vec2 h) {
    vec2 sz = win.z * vec2(1.0, uAspect), uv = (p - win.xy) / sz + 0.5;
    vec2 m = move(texture(tAux, vec3(uv, win.w)).xy);
    uv = (p - m * dt - win.xy) / sz + 0.5;
    vec3 q = vec3(uv, win.w);
    a = texture(tA, q); x = texture(tAux, q);
    #ifdef DUST
    vec2 o = texture(tB, q).rg; b = vec4(o.r, o.r * 0.6, o.g, 0.0); h = vec2(0.0);
    #else
    b = texture(tB, q); h = texture(tHeat, q).rg; h = vec2(h.r * 1.25, h.g * h.g * 4.0);
    #endif
    vec2 e = step(vec2(0.0), uv) * step(uv, vec2(1.0)); float in01 = e.x * e.y;
    a *= in01; b *= in01;
    // stored values -> light (the maps hold square roots, the fire a logarithm)
    a *= a; b.xy *= b.xy;
    #ifndef DUST
    b.w = (exp2(b.w * 8.588715) - 1.0) / 6.0;
    #endif
  }
  void main() {
    vec2 p = vP; float thin = 1.0;
    vec4 a0, b0, x0, a1, b1, x1; vec2 h0, h1; float f = uMix.x;
    read(uWinA, p, f * uMix.y + uAfter, a0, b0, x0, h0);
    read(uWinB, p, (f - 1.0) * uMix.y, a1, b1, x1, h1);
    vec4 A = mix(a0, a1, f), B = mix(b0, b1, f), X = mix(x0, x1, f);
    float fire0 = b0.w * (1.0 - f), fire1 = b1.w * f, fire = fire0 + fire1;
    float heat = (h0.x * fire0 + h1.x * fire1) / max(fire, 1e-5);
    float alpha = B.z;
    #ifdef DUST
    // finer streaks than the bake can hold: a grain that rides along with the baked motion, two copies taking turns
    {
      vec2 g = vec2(p.x, p.y / SN), v = move(X.xy); v.y /= SN;
      float ph = fract(uTime * 1.7), k = abs(ph * 2.0 - 1.0);
      vec2 q0 = (g - v * (ph - 0.5) / 1.7) * 2.1, q1 = (g - v * (fract(ph + 0.5) - 0.5) / 1.7) * 2.1 + 17.3;
      float n0 = noise(q0) * 0.6 + noise(q0 * 2.7) * 0.4, n1 = noise(q1) * 0.6 + noise(q1 * 2.7) * 0.4;
      float n = mix(n0, n1, k), sharp = clamp(1.0 + uGrain * (n - 0.5) * 2.0, 0.0, 2.0);
      thin *= mix(1.0, sharp, 1.0 - 0.6 * alpha);
      A *= mix(1.0, sharp, 0.25); B.xy *= mix(1.0, sharp, 0.25);
    }
    #endif
    if (alpha < 0.002 && fire < 0.002) discard;
    // where this bit of smoke is
    float tall = X.z * 16.0;
    vec3 P = uOrigin + vec3(p.x, tall, (p.y + tall * CS) / SN);
    float near = dot(P - uCamPos, uCamFwd), scene = uNear + texture2D(uDepth, gl_FragCoord.xy / uScreen).r * (uFar - uNear);
    float seen = smoothstep(-0.35, 0.75, (scene - near) / (tall + 0.15));
    nmGather(P);
    // light from below: what the ground, the deck and the lit rooms under the smoke send up (read from the finished picture)
    vec2 su = gl_FragCoord.xy / uScreen; vec3 un = vec3(0.0);
    for (int i = 0; i < 5; i++) { float a = float(i) * 1.2566; un += min(texture2D(tUnder, su + vec2(cos(a), sin(a) * 1.7778) * uSpread).rgb, vec3(1.5)); }
    nmB += un * (0.2 * 2.2);
    vec3 lit = nmE * A.x + nmW * A.y + nmS * A.z + nmN * A.w + nmA * B.x + nmB * B.y;
    vec3 c = mix(uSoot, uPale, clamp(X.w, 0.0, 1.0)) * lit * 0.31831;
    #ifndef DUST
    { // RAG: the old smoke thins from its rim inward, unevenly; the late front's bake goes on from there (tools/bake/front.cpp)
      vec2 c0 = vec2((p.x + 2.3) / 11.0, (p.y + 2.0) / 11.5); c0.x *= c0.x > 0.0 ? 0.85 : 1.0; float q0 = atan(c0.y, c0.x);
      thin *= 1.0 - uRag * smoothstep(0.55, 1.05, length(c0) + 0.1 * sin(3.0 * q0 + 1.0) + 0.08 * sin(5.0 * q0 + 2.6) + 0.05 * sin(9.0 * q0 + 0.7));
    }
    #endif
    float al = 1.0 - pow(max(1.0 - alpha, 0.0), uDense * thin); // thinner smoke: the same shape, less of it
    c *= alpha > 1e-4 ? al / alpha : 1.0;
    float veil = smoothstep(0.004, 0.035, alpha); al *= veil; c *= veil; // the last steps of the stored numbers would show as thin outlines
    // on the picture the fire gets the toe of a film: the hottest parts stay white, what the soot half hides falls back
    // to orange and dark, so the billows keep their shape inside the glare
    float show = fire * fire / (fire + uToe + 1e-4);
    c += nmHeat(clamp(heat + uMix.w + clamp(0.05 * log2((fire + 0.02) / 4.0), -0.2, 0.06), 0.0, 1.05)) * show * uMix.z * thin;
    #ifndef DUST
    // the smoke lit from within: what the soot let through, strongest where little of it lies in the way
    float inner = mix(h0.y, h1.y, f);
    c += nmHeat(clamp(heat * 0.92 + uMix.w, 0.3, 0.8)) * inner * uInner * uMix.z * al * (0.25 + 1.5 * B.y / max(alpha, 0.05));
    #endif
    // nothing hangs over the base (the bakes keep clear of it; this only takes away what the filtering smears across the edge)
    vec2 g = uOrigin.xz + vec2(p.x, p.y / SN); vec2 q = max(uKeep.xy - g, g - uKeep.zw); float out01 = smoothstep(-0.05, 0.3, max(q.x, q.y));
    q = max(uKeepB.xy - g, g - uKeepB.zw); out01 *= smoothstep(-0.05, 0.3, max(q.x, q.y));
    float k = seen * uFade * out01;
    gl_FragColor = vec4(c * k, al * k);
  }`;

export class Cloud {
  constructor(scene, name, order, dust = false) {
    const own = (v) => ({ value: v });
    this.U = {
      ...sharedUniforms('uTime', 'uFlashN', 'uGlowN', 'uFlashPos', 'uFlashCol', 'uConeN', 'uConeApex', 'uConeAxis', 'uConeCol', 'uConeDecay', 'uAmbient', 'uKeyDir', 'uKeyCol', 'uCamRight', 'uCamUp', 'uCamFwd'),
      ...CLOUD_FRAME,
      tA: own(null), tB: own(null), tAux: own(null), tHeat: own(null),
      uAspect: own(1), uWinA: own(new THREE.Vector4()), uWinB: own(new THREE.Vector4()), uMix: own(new THREE.Vector4()), uBox: own(new THREE.Vector4()),
      uOrigin: own(new THREE.Vector3()), uSoot: own(new THREE.Vector3(0.062, 0.058, 0.055)), uPale: own(new THREE.Vector3(0.4, 0.36, 0.3)),
      uFade: own(1), uDense: own(1), uAfter: own(0), uGrain: own(0.9), uToe: own(0), uSpread: own(0.01), uInner: own(0), uRag: own(0), uOthers: own(1), uKeep: own(new THREE.Vector4(...BASE_KEEP[0])), uKeepB: own(new THREE.Vector4(...BASE_KEEP[1])), uOwn: own(-1), uOwnK: own(0),
    };
    const m = new THREE.ShaderMaterial({ name, defines: dust ? { DUST: 1 } : {}, uniforms: this.U, vertexShader: VERT, fragmentShader: FRAG, transparent: true, side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m);
    this.mesh.name = name; this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.visible = false;
    scene.add(this.mesh);
    this.at = { a: 0, b: 0, f: 0, dt: 1 };
    this.bake = null;
  }
  use(bake) {
    this.bake = bake;
    const U = this.U;
    U.tA.value = bake.texA; U.tB.value = bake.texB; U.tAux.value = bake.aux; U.tHeat.value = bake.heat || bake.aux;
  }
  hide() { this.mesh.visible = false; }
  /** Show the bake as it is `t` seconds after its start, standing at (x, z) on the ground. */
  show(x, z, t, { fade = 1, gain = 1, shift = 0, dense = 1 } = {}) {
    const F = this.bake.frames, U = this.U, M = moment(this.at, this.bake, t);
    if (fade <= 0.002 || t < 0) { this.mesh.visible = false; return M; }
    const A = F[M.a], B = F[M.b];
    this.mesh.visible = true;
    U.uOrigin.value.set(x, GROUND_Y, z);
    U.uWinA.value.set(A.cx, A.cv, A.size, M.a); U.uWinB.value.set(B.cx, B.cv, B.size, M.b);
    U.uMix.value.set(M.f, M.dt, gain, shift);
    const over = Math.max(0, t - F[F.length - 1].t);
    U.uAfter.value = over > 0 ? 1.2 * (1 - Math.exp(-over / 1.2)) : 0;
    U.uFade.value = fade; U.uDense.value = dense;
    // the rectangle holds both windows
    const q = this.bake.aspect / 2;
    U.uAspect.value = this.bake.aspect;
    const x0 = Math.min(A.cx - A.size / 2, B.cx - B.size / 2), x1 = Math.max(A.cx + A.size / 2, B.cx + B.size / 2), y0 = Math.min(A.cv - A.size * q, B.cv - B.size * q), y1 = Math.max(A.cv + A.size * q, B.cv + B.size * q);
    U.uBox.value.set(x0, y0, x1 - x0, y1 - y0);
    return M;
  }
}

/**
 * One flash, not two: in the simulation the last fuel burns half a second after the first and the light swells again.
 * From its first peak on the fire may only lose brightness; `even` says for every moment by how much it is held back.
 */
export function evenOut(bake, ignite) {
  const F = bake.frames, S = F.map((f) => (f.power[0] + f.power[1] + f.power[2] + f.power[3] + f.power[4]) / 5);
  let peak = 0;
  for (let i = 0; i < F.length; i++) if (F[i].t < ignite + 0.2 && S[i] > S[peak]) peak = i;
  let low = Infinity;
  F.forEach((f, i) => { f.even = 1; if (i >= peak && S[i] > 0) { low = Math.min(low, S[i]); f.even = low / S[i]; } });
}

/** The light a baked fire gives off at time t (candela-like: intensity toward each side), and from where. Writes into `o`. */
export function fireLight(o, bake, t) {
  const F = bake.frames, n = F.length;
  o.up = o.east = o.side = 0; o.x = o.z = 0; o.y = 1; o.heat = 0.6; o.even = 1;
  if (t < F[0].t || t > F[n - 1].t) return o;
  const M = moment(o.at || (o.at = { a: 0, b: 0, f: 0, dt: 1 }), bake, t), A = F[M.a], B = F[M.b], f = M.f, mix = (a, b) => a + (b - a) * f;
  o.up = mix(A.power[4], B.power[4]); o.east = mix(A.power[0], B.power[0]);
  o.side = mix((A.power[0] + A.power[1] + A.power[2] + A.power[3]) / 4, (B.power[0] + B.power[1] + B.power[2] + B.power[3]) / 4);
  const wa = A.power[4] * (1 - f), wb = B.power[4] * f, w = wa + wb;
  if (w > 1e-4) { o.x = (A.at[0] * wa + B.at[0] * wb) / w; o.y = (A.at[1] * wa + B.at[1] * wb) / w; o.z = (A.at[2] * wa + B.at[2] * wb) / w; o.heat = (A.heat * wa + B.heat * wb) / w; }
  o.even = mix(A.even ?? 1, B.even ?? 1);
  o.up *= o.even; o.east *= o.even; o.side *= o.even;
  return o;
}

/** The same colour as in the shader, for the lamps. */
export function heatColor(c, h) {
  const T = 700 + 2350 * h, e = (l) => Math.exp(-14388 / (l * T) + 14388 / (0.61 * T)), r = 1, g = e(0.545) * 0.93 + 0.055, b = e(0.465) * 0.95 + 0.012, L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return c.setRGB(r / L, g / L, b / L);
}
