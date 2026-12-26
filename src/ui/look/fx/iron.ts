/**
 * Molten iron that runs, the light it throws, and the smoke that stands over it: computed on the graphics card while it
 * happens, on small maps that lie on the ground.
 *
 *   bed     the desert's own relief there, read once when the shot falls
 *   metal   how thick the iron lies and how hot it is. It runs down the relief into the joints of the ground, meets its
 *           neighbours, cools from the thin ends inward, and sets
 *   light   what the metal shines, spread over the ground around it, and the light of what still falls. One soft field in
 *           the shape of the iron, whatever the number of lumps
 *   smoke   two sheets, a low one and a high one, carried by a restless wind. At the wall it turns aside and runs along it.
 *           Its third channel stays where it is: how hot the ground itself has become, under the iron and between it;
 *           the fourth: how far it is scorched, some tiles beyond the rim
 *
 * Two draws lay it all over the finished picture (gl/post.ts): the ground with its iron, and the veil.
 * [All numbers: Claude, for testing]
 */
import * as THREE from 'three';
import { uploadRange } from '../gl/batch';
import { HULL_PARS, LIGHT_PARS, MAX_CONE, MAX_FLASH, sharedUniforms } from '../gl/lit';
import { CLOUD_FRAME } from '../gl/post';
import { RELIEF_PARS, VS } from '../gl/relief';
import { GROUND_Y } from '../dims';
import { DAY, SUN_DIR } from '../tiers';
import { hash2, smoothstep } from '../noise';
import { LAND_FRAG, LAND_VERT } from './land';
import { lies, smokes } from '../gl/veil';
import { feels, WIND_BACK, windOn } from '../gl/wind';
import { SOIL_PARS, type Blow, type Soil } from './soil';

/** Tiles each map covers, and its size in pixels for each quality. */
const METAL = { span: 15, size: { high: 512, low: 384, light: 256 } } as const;
const AIR = { span: 22, light: { high: 176, low: 176, light: 96 }, smoke: { high: 448, low: 320, light: 176 } } as const;
/** Steps toward the light, to see whether somebody stands in it. */
const SHADE = { high: 7, low: 4, light: 0 } as const;
/** Seconds of one step of the flow, and the most of them for one picture. */
const STEP = 1 / 160;
const MOST = 18;
/** Places that can be fed at once. */
const ROWS = 1200;
/** Seconds a map is kept after the shot: until the last black iron has faded out. */
const LASTS = 17;
const FADES = 3;
/** In how many steps it goes over to the land at the end (land.ts). */
const STEPS = 8;
/** How deep a crater lies for iron that runs, in tiles of the bed; and how much of a blow's reach is laid bare. */
const DENT = 0.16;
const HOLE = 0.62;
/** The same where nothing is thrown but all of it burns away. */
const BURNS = 0.88;
/** Where iron that was torn open smoulders on: so many places round a hole, tiles, seconds, and how strongly. */
const RIM = { places: 7, wide: [0.25, 0.6], lasts: [2.4, 6], fire: 2.8 } as const;

const NOISE = /* glsl */ `
  float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }`;
/** Iron from black over a short red and orange to pale yellow: hot iron is nearly white, and orange is only its edge. */
const IRON = /* glsl */ `
  vec3 iron(float h) { return vec3(3.35, 2.8, 1.6) * vec3(smoothstep(0.12, 0.62, h) * (0.3 + 0.7 * smoothstep(0.38, 0.85, h)), pow(smoothstep(0.24, 0.92, h), 1.85), pow(smoothstep(0.4, 0.98, h), 1.9)); }`;

const BED = /* glsl */ `
  uniform vec3 uBox; uniform float uFine; varying vec2 vUv;
  ${RELIEF_PARS}
  ${NOISE}
  void main() {
    vec2 g = uBox.xy + vUv * uBox.z + uReliefK.xy;
    nmRl = log2(uFine * float(textureSize(uRelief, 0).x));
    // Its broad falls and joints lead the iron; fine furrows that wander and part gather it into runs.
    vec2 w = g + (vec2(n2(g * 1.9), n2(g * 1.9 + 31.0)) - 0.5) * 0.9 + (vec2(n2(g * 6.0), n2(g * 6.0 + 17.0)) - 0.5) * 0.22;
    float a = abs(n2(w * 0.85 + 3.0) - 0.5), b = abs(n2(w * 1.45 + 51.0) - 0.5);
    float furrows = 0.26 * (1.0 - smoothstep(0.0, 0.13, a)) + 0.15 * (1.0 - smoothstep(0.0, 0.1, b));
    gl_FragColor = vec4((nmField(g).z - 0.5) * 0.4 * 2.6 + (n2(g * 0.45 + 9.0) - 0.5) * 0.4 - furrows + (n2(g * 11.0) - 0.5) * 0.012, 0.0, 0.0, 1.0);
  }`;

// thickness, heat it holds, fire that is still fed to it, how far the ground is burnt; there above 1 = torn open by a blow: 1.5 at the edge of the hole, 2 in its middle
const FLOW = /* glsl */ `
  uniform sampler2D tM; uniform sampler2D tB; uniform vec2 uT; uniform vec3 uBox; varying vec2 vUv;
  ${NOISE}
  vec4 me; float bed;
  // what leaves toward that side: thickness, heat
  vec2 leaves(vec2 o) {
    vec4 it = texture2D(tM, vUv + o * uT.x); float falls = bed - texture2D(tB, vUv + o * uT.x).r, d = falls + me.r - it.r;
    vec4 up = d > 0.0 ? me : it; float T = up.g / max(up.r, 1e-5);
    // stiff when it cools; a thin skin stays where it is
    float f = min(up.r * 0.21, max(abs(d) - 0.0035, 0.0) * 0.24 + max(sign(d) * falls, 0.0) * 2.4 * smoothstep(0.002, 0.012, abs(d))) * smoothstep(0.3, 0.62, T) * smoothstep(0.002, 0.006, up.r) * mix(0.35, 1.0, smoothstep(0.0, 0.012, sign(d) * falls));
    return sign(d) * f * vec2(1.0, T);
  }
  void main() {
    me = texture2D(tM, vUv); bed = texture2D(tB, vUv).r;
    vec2 q = me.rg - leaves(vec2(1, 0)) - leaves(vec2(-1, 0)) - leaves(vec2(0, 1)) - leaves(vec2(0, -1));
    q.r = max(q.r, 0.0);
    float T = q.g / max(q.r, 1e-5);
    vec2 g = uBox.xy + vUv * uBox.z;
    float own = 0.45 + 1.1 * n2(g * 0.9 + 7.0); // each place cools at its own pace
    T += me.b * uT.y * 5.0 * (1.08 - T);
    T -= uT.y * (0.24 + 0.4 * own * (0.4 + 0.006 / (q.r + 0.012))) * (0.25 + 0.75 * clamp(T, 0.0, 1.0));
    T = clamp(T, 0.0, 1.06);
    gl_FragColor = vec4(q.r, q.r * T, me.b * (1.0 - uT.y * 7.0), me.a > 1.0 ? me.a : max(me.a - uT.y * 0.02, smoothstep(0.001, 0.009, q.r)));
  }`;

// Something strikes into it: a hole is torn, its floor is bare, and what lay in it flies outward in tongues, broken open and hot
// again if it was not yet cold. The same for the map of the baked ground, where nothing flies: there only the floor is laid bare.
const BURST = /* glsl */ `
  uniform sampler2D tM; uniform vec3 uBox; uniform vec4 uFrom4; uniform vec4 uHow; uniform float uCore; varying vec2 vUv; // both ends; how wide, how deep, how much flies, seed; core of a great heat
  ${NOISE}
  void main() {
    vec4 m = texture2D(tM, vUv); vec2 p = uBox.xy + vUv * uBox.z, ab = uFrom4.zw - uFrom4.xy, on = uFrom4.xy + ab * clamp(dot(p - uFrom4.xy, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0), v = p - on;
    float far = length(v), a = uHow.x, r = far / a + (n2(p * 1.6 + uHow.w) * 0.55 + n2(p * 4.3 + uHow.w) * 0.45 - 0.5) * 0.85, bare = smoothstep(1.02, 0.8, r) * uHow.y, half1 = 0.0;
    if (uCore > 0.0) { float e = r + (n2(p * 0.8 + 7.0) - 0.5) * 0.5; bare = smoothstep(uCore + 0.1, uCore - 0.08, e); half1 = (1.0 - bare) * smoothstep(1.25, 0.6, e); }
    #ifdef METAL
    float T = m.g / max(m.r, 1e-5), u = (far / a - 0.85) / 1.5, was = 0.0;
    for (int i = 0; i < 5; i++) { float t = float(i) * 1.2566; was = max(was, texture2D(tM, (p + vec2(cos(t), sin(t)) * a * 0.7 - uBox.xy) / uBox.z).a); }
    float torn = m.a, inside = uHow.z > 0.0 ? smoothstep(1.7, 0.4, r) : 0.0; m *= 1.0 - bare;
    // round the core of a great heat it is half molten: thinner, full of holes, and aglow once more
    m.r *= 1.0 - half1 * (0.3 + 0.68 * smoothstep(0.42, 0.6, n2(p * 1.9 + uHow.w) * 0.65 + n2(p * 5.1) * 0.35)); T = max(T, 0.8 * half1);
    // its lip: the crust is pushed up there, thick and broken
    m.r += uHow.y * 0.03 * smoothstep(0.004, 0.02, m.r) * smoothstep(0.9, 1.05, r) * (1.0 - smoothstep(1.1, 1.5, r)) * smoothstep(0.35, 0.65, n2(p * 4.0 + uHow.w));
    m.g = m.r * T;
    // the rim: it cracks, and shows its heat once more
    float rim = smoothstep(0.8, 1.05, r) * (1.0 - smoothstep(1.1, 1.75, r)); m.g = m.r * min(T + 0.4 * uHow.z * rim * smoothstep(0.12, 0.4, T), 1.0);
    if (u > 0.0 && u < 1.0 && uHow.z > 0.0) {
      vec2 way = v / max(far, 1e-3); float turn = atan(way.y, way.x), tongue = smoothstep(0.5, 0.74, n2(vec2(turn * 3.1 + 40.0, uHow.w)) * 0.7 + n2(vec2(turn * 8.0 + 90.0, uHow.w + 3.0)) * 0.3 + 0.16 * (1.0 - u)), drops = smoothstep(0.35 + 0.35 * u, 0.7 + 0.2 * u, n2(p * 5.5 + uHow.w));
      vec4 s = texture2D(tM, (on + way * a * mix(0.85, 0.1, u) - uBox.xy) / uBox.z); float hot = s.g / max(s.r, 1e-5), add = min(s.r, 0.05) * uHow.z * tongue * drops * (1.0 - u) * 1.5;
      m.r += add; m.g += add * min(hot + 0.5 * smoothstep(0.12, 0.4, hot), 1.0);
    }
    // (no step at its edge: it goes from clean over burnt to torn)
    if (inside > 0.0) m.a = max(m.a, max(torn * step(0.001, inside), 2.0 * inside * smoothstep(0.05, 0.4, was) * smoothstep(0.2, 0.6, uHow.y)));
    if (r < 3.4 && uHow.z > 0.0) { float k = smoothstep(3.4, 2.4, r) * smoothstep(0.3, 0.6, max(was, m.a)); if (k > 0.0) m.a = max(m.a, 1.0 + 0.05 * k); }
    #else
    // the sand it digs up is scorched already; round the hole the ground is as hot again as it was in it
    float rim = smoothstep(0.85, 1.1, r) * (1.0 - smoothstep(1.2, 1.9, r)) * uHow.z; m.b = max(m.b, 0.95 * rim * smoothstep(0.2, 0.5, m.b)); m.ba *= 1.0 - bare * vec2(1.0, 0.3);
    #endif
    gl_FragColor = m;
  }`;

const FEED_V = /* glsl */ `
  attribute vec4 iAt; // place, radius, seed
  attribute vec4 iGive;
  uniform vec3 uBox; varying vec2 vQ; flat varying vec4 vGive; flat varying float vSeed;
  void main() { vQ = position.xy; vGive = iGive; vSeed = iAt.w; gl_Position = vec4((iAt.xy + position.xy * iAt.z - uBox.xy) / uBox.z * 2.0 - 1.0, 0.0, 1.0); }`;
const FEED = /* glsl */ `
  varying vec2 vQ; flat varying vec4 vGive; flat varying float vSeed;
  ${NOISE}
  void main() {
    vec2 q = vQ + (vec2(n2(vQ * 2.7 + vSeed * 91.0), n2(vQ * 2.7 - vSeed * 57.0)) - 0.5) * 0.9;
    float r = dot(q, q); if (r > 1.0) discard;
    gl_FragColor = vGive * (1.0 - r) * (1.0 - r) * (0.6 + 0.8 * n2(vQ * 6.0 + vSeed * 33.0));
  }`;

const SHINE = /* glsl */ `
  uniform sampler2D tM; uniform vec3 uBox; uniform vec3 uFrom; uniform float uDot; varying vec2 vUv;
  void main() {
    vec2 p = (uBox.xy + vUv * uBox.z - uFrom.xy) / uFrom.z; vec3 c = vec3(0.0);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 u = p + vec2(x, y) * uDot / 3.0; if (min(u.x, u.y) < 0.0 || max(u.x, u.y) > 1.0) continue;
      vec4 m = texture2D(tM, u); float T = m.g / max(m.r, 1e-5), on = smoothstep(0.002, 0.012, m.r);
      // pale straw while it burns, gold and orange when it cools
      c += on * mix(vec3(1.0, 0.4, 0.1) * 0.35, vec3(1.0, 0.88, 0.66), smoothstep(0.55, 0.95, T)) * pow(clamp(T, 0.0, 1.06), 4.0) * (0.55 + 0.45 * smoothstep(0.01, 0.05, m.r));
    }
    gl_FragColor = vec4(c, 0.0);
  }`;
const SPREAD = /* glsl */ `
  uniform sampler2D tM; uniform vec2 uT; varying vec2 vUv;
  void main() {
    vec4 c = texture2D(tM, vUv) * 0.1964825501511404;
    c += (texture2D(tM, vUv + uT * 1.4117647) + texture2D(tM, vUv - uT * 1.4117647)) * 0.2969069646728344;
    c += (texture2D(tM, vUv + uT * 3.2941176) + texture2D(tM, vUv - uT * 3.2941176)) * 0.09447039785044732;
    c += (texture2D(tM, vUv + uT * 5.1764706) + texture2D(tM, vUv - uT * 5.1764706)) * 0.010381362401148057;
    gl_FragColor = c;
  }`;
const GATHER = /* glsl */ `
  uniform sampler2D tM; uniform sampler2D tB; uniform sampler2D tC; varying vec2 vUv;
  void main() { gl_FragColor = vec4(texture2D(tM, vUv).rgb * 2.0 + texture2D(tB, vUv).rgb * 1.25 * vec3(1.0, 0.93, 0.84) + texture2D(tC, vUv).rgb * 0.8 * vec3(1.0, 0.86, 0.7), 0.0); }`;
// a lamp at some height: how much of it arrives straight from above is kept in the fourth channel
const LAMP = /* glsl */ `
  varying vec2 vQ; flat varying vec4 vGive; flat varying float vSeed;
  void main() {
    float r = dot(vQ, vQ); if (r > 1.0) discard;
    float R = vSeed, h = vGive.a, d2 = r * R * R + h * h, e = h / (d2 * sqrt(d2)) * (1.0 - r) * (1.0 - r);
    gl_FragColor = vec4(vGive.rgb * e, vGive.r * e * smoothstep(0.3, 1.2, h));
  }`;

const BLOW = /* glsl */ `
  uniform sampler2D tM; uniform sampler2D tB; uniform vec3 uBox; uniform vec3 uFrom; uniform vec2 uT; uniform vec2 uWind; uniform vec2 uOff; uniform float uNow; varying vec2 vUv;
  ${HULL_PARS}
  ${NOISE}
  float field(vec2 p, float t) { return n2(p * 0.55 + vec2(t * 0.21, 3.0)) * 0.9 + n2(p * 1.3 - vec2(5.0, t * 0.55)) * 0.5 + n2(p * 2.7 + vec2(t * 0.9, -t * 0.7)) * 0.34 + n2(p * 5.9 + vec2(-t * 1.7, t)) * 0.13; }
  // sharper than the card's own reading: smoke must not melt into fog
  vec4 crisp(vec2 uv) {
    vec2 s = 1.0 / uT.xx, p = uv * s - 0.5, f = fract(p); p = (floor(p) + 0.5) / s;
    vec2 a = f * (-0.5 + f * (1.0 - 0.5 * f)), b = 1.0 + f * f * (-2.5 + 1.5 * f), c = f * (0.5 + f * (2.0 - 1.5 * f)), d = f * f * (-0.5 + 0.5 * f), m = b + c, k = p + c / m / s;
    vec4 plain = texture2D(tM, uv), r = texture2D(tM, vec2(k.x, p.y - uT.x)) * m.x * a.y + texture2D(tM, vec2(p.x - uT.x, k.y)) * a.x * m.y + texture2D(tM, k) * m.x * m.y + texture2D(tM, vec2(p.x + 2.0 * uT.x, k.y)) * d.x * m.y + texture2D(tM, vec2(k.x, p.y + 2.0 * uT.x)) * m.x * d.y;
    return max(mix(plain, r / (m.x * a.y + a.x * m.y + m.x * m.y + d.x * m.y + m.x * d.y), 0.12), 0.0);
  }
  vec2 turned(vec2 v, vec2 p) {
    // the wall is higher than the low smoke: it runs along it
    p -= uOff; float d = nmBeside(p), k = 1.0 - smoothstep(0.1, 1.5, d); if (k <= 0.0) return v;
    vec2 n = normalize(vec2(nmBeside(p + vec2(0.05, 0.0)) - d, nmBeside(p + vec2(0.0, 0.05)) - d) + 1e-5); float in1 = min(dot(v, n), 0.0);
    vec2 t = vec2(-n.y, n.x); return v - n * in1 * k * 1.25 - t * sign(dot(uWind, t) + 1e-4) * in1 * 0.7 * k;
  }
  void main() {
    vec2 p = uBox.xy + vUv * uBox.z; float dt = uT.y;
    float e = 0.09, a = field(p - uWind * uNow * 0.5, uNow);
    vec2 curl = vec2(field(p + vec2(0.0, e) - uWind * uNow * 0.5, uNow) - a, a - field(p + vec2(e, 0.0) - uWind * uNow * 0.5, uNow)) / e;
    vec2 low = turned(uWind * 0.42 + curl * 0.95, p), high = turned(uWind * 1.15 + curl * 1.05, p);
    // and jostles below what these maps can hold
    vec2 jog = (vec2(h2(p * 37.0 + uNow), h2(p * 53.0 - uNow)) - 0.5) * 2.4;
    float l = crisp(vUv - (low + jog) * dt / uBox.z).r, h = crisp(vUv - (high + jog) * dt / uBox.z).g;
    // it boils off the metal, rises from the one sheet into the other, and tears
    vec2 u = (p - uFrom.xy) / uFrom.z; vec4 m = min(u.x, u.y) > 0.0 && max(u.x, u.y) < 1.0 ? texture2D(tB, u) : vec4(0.0);
    float T = m.g / max(m.r, 1e-5), puff = n2(p * 1.7 + vec2(uNow * 1.9, -uNow)) ;
    l += dt * 7.5 * smoothstep(0.004, 0.02, m.r) * smoothstep(0.55, 1.0, T) * smoothstep(0.2, 0.8, puff);
    float up = l * dt * 0.62; l -= up; h += up;
    float torn = n2(p * 1.1 - uWind * uNow * 0.7 + 40.0) * 0.7 + n2(p * 2.9 - uWind * uNow * 0.7) * 0.3;
    l -= dt * (0.12 * l + 0.012 * torn); h -= dt * (0.05 * h + (0.25 * h + 0.02) * smoothstep(0.4, 0.8, torn));
    // thick smoke spreads: left alone it would lie there in flat sheets
    l -= dt * 4.0 * max(l - 0.75, 0.0); h -= dt * 4.0 * max(h - 0.6, 0.0);
    // the ground: iron that lies on it heats it through, it creeps a little outward, and each place cools at its own pace
    vec2 o = vec2(uT.x, 0.0); float G = texture2D(tM, vUv).b, round = 0.25 * (texture2D(tM, vUv + o.xy).b + texture2D(tM, vUv - o.xy).b + texture2D(tM, vUv + o.yx).b + texture2D(tM, vUv - o.yx).b);
    G += (round - G) * min(0.5, dt * 2.2); G -= dt * (0.035 + 0.1 * n2(p * 0.9 + 7.0)) * (0.35 + 0.65 * G);
    G = clamp(max(G, 0.72 * smoothstep(0.002, 0.012, m.r) * smoothstep(0.35, 0.85, T)), 0.0, 1.0);
    vec2 rim = smoothstep(vec2(0.0), vec2(0.06), vUv) * smoothstep(vec2(0.0), vec2(0.06), 1.0 - vUv);
    float out1 = smoothstep(-0.1, 0.25, nmBeside(p - uOff)) * rim.x * rim.y;
    gl_FragColor = vec4(max(vec2(l, h), 0.0) * out1, G * out1, max(texture2D(tM, vUv).a - dt * 0.02, 0.0) * out1);
  }`;

/** Shared by the two that are seen. */
const SEEN = /* glsl */ `
  uniform sampler2D tM; uniform sampler2D tL; uniform sampler2D tS; uniform vec3 uBox; uniform vec3 uAir; uniform float uFade; uniform float uNow; uniform float uAge; uniform vec2 uOff; // so far the ground has driven past since the shot: the maps and all their patterns stay with it
  uniform sampler2D uDepth; uniform vec2 uScreen; uniform float uNear; uniform float uFar; uniform float uEat; uniform vec2 uEatBand; uniform float uPx;
  ${HULL_PARS}
  ${NOISE}
  float deep(vec2 uv) { return uNear + textureLod(uDepth, uv, 0.0).r * (uFar - uNear); }
  // the smallest map would show its squares: there it is read rounded
  vec4 metal(vec2 uv) {
    #if STEPS > 0
    return textureLod(tM, uv, 0.0);
    #else
    vec2 s = vec2(textureSize(tM, 0)), p = uv * s - 0.5, f = fract(p); p -= f;
    vec2 a = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0, b = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0, d = f * f * f / 6.0, c = 1.0 - a - b - d, g0 = a + b, g1 = c + d, h0 = (p - 0.5 + b / g0) / s, h1 = (p + 1.5 + d / g1) / s;
    return (textureLod(tM, h0, 0.0) * g0.x + textureLod(tM, vec2(h1.x, h0.y), 0.0) * g1.x) * g0.y + (textureLod(tM, vec2(h0.x, h1.y), 0.0) * g0.x + textureLod(tM, h1, 0.0) * g1.x) * g1.y;
    #endif
  }`;
const GROUND_V = /* glsl */ `
  #ifdef PRINT
  ${LAND_VERT}
  varying vec2 vLand;
  #endif
  uniform vec3 uCamPos; uniform vec3 uAir; uniform vec2 uOff; varying vec3 vRay; flat varying vec3 vFwd; flat varying vec3 vUp; flat varying vec3 vStep;
  void main() {
    mat3 v = mat3(viewMatrix); vUp = vec3(v[0].y, v[1].y, v[2].y); vFwd = -vec3(v[0].z, v[1].z, v[2].z);
    vec2 g = uAir.xy + (position.xy * 0.5 + 0.5) * uAir.z; vec3 p = vec3(g.x - uOff.x, ${GROUND_Y.toFixed(2)}, g.y - uOff.y);
    #ifdef PRINT
    vLand = g; gl_Position = nmOnLand(p.xz);
    #else
    vRay = p - vFwd * dot(p - uCamPos, vFwd);
    mat4 m = projectionMatrix * viewMatrix; vStep = vec3(m[0].x, m[1].y, m[2].y) * 0.5;
    gl_Position = m * vec4(p, 1.0); gl_Position.z = 0.0;
    #endif
  }`;
const glsl3 = (r: number, g: number, b: number): string => `vec3(${[r, g, b].map((v) => v.toFixed(4)).join(', ')})`;
/** What falls on level ground on a clear day, and what of it comes straight from the sun: the dark plates are painted for that light. */
const NOON = glsl3(DAY.hemiSky.r + DAY.sun.r * SUN_DIR.y, DAY.hemiSky.g + DAY.sun.g * SUN_DIR.y, DAY.hemiSky.b + DAY.sun.b * SUN_DIR.y);
const SUN = glsl3(DAY.sun.r, DAY.sun.g, DAY.sun.b);
/** What the land makes of that light where it is level (land.ts): iron printed there has to look as it did. */
const LEVEL = glsl3(DAY.hemiSky.r * 0.7 + DAY.sun.r * SUN_DIR.y, DAY.hemiSky.g * 0.7 + DAY.sun.g * SUN_DIR.y, DAY.hemiSky.b * 0.7 + DAY.sun.b * SUN_DIR.y);
const GROUND_F = /* glsl */ `
  #ifdef PRINT
  #define NM_LIVE 0.0
  #else
  #define NM_LIVE 1.0
  #endif
  #ifdef PRINT
  ${LAND_FRAG}
  uniform vec2 uSteps; varying vec2 vLand; // how much of it lay here still, and how much does now: the rest goes over to the land
  #endif
  ${SEEN}
  ${IRON}
  ${RELIEF_PARS}
  ${SOIL_PARS}
  uniform vec3 uAmbient; uniform vec3 uSunCol; uniform vec3 uSunDir;
  ${LIGHT_PARS}
  // Beside, behind and beyond a searchlight it gives exactly nothing: out before the dear part begins.
  bool nmConeMiss(vec3 p, int i) { vec3 v = p - uConeApex[i].xyz; float ahead = dot(v, uConeAxis[i].xyz); return ahead < -1.5 || ahead > uConeApex[i].w + 1.5 || (uConeLow[i] < 0.5 && (ahead <= 0.0 || ahead * ahead < uConeAxis[i].w * uConeAxis[i].w * dot(v, v))); }
  // The light that really falls there, 1 = as on a clear day: all of it, and what glances off a slope. Slag and cold iron have none of their own.
  void falls(vec3 p, vec3 n, out vec3 even, out vec3 slant) {
    #ifdef PRINT
    even = vec3(1.0); slant = vec3(0.0);
    #else
    even = uAmbient + uSunCol * max(uSunDir.y, 0.0); slant = uSunCol * smoothstep(0.18, 0.98, dot(n, uSunDir));
    for (int i = 0; i < ${MAX_FLASH}; i++) {
      if (i >= uFlashN) break;
      vec3 v = uFlashPos[i].xyz - p; float d = max(length(v), 1e-3); if (d > uFlashPos[i].w) continue;
      vec3 k = uFlashCol[i] * nmFlashAtt(d, uFlashPos[i].w); v /= d; even += k * max(v.y, 0.0); slant += k * smoothstep(0.18, 0.98, dot(n, v));
    }
    for (int i = 0; i < ${MAX_CONE}; i++) {
      if (i >= uConeN) break; if (nmConeMiss(p, i)) continue;
      vec3 v; vec3 k = uConeCol[i].rgb * nmConeAtt(p, i, v); even += k * max(v.y, 0.0); slant += k * smoothstep(0.18, 0.98, dot(n, v));
    }
    even /= ${NOON}; slant /= ${SUN};
    #endif
  }
  // loose earth: lumps of three sizes, round on top and with dark gaps between them
  float lumps(vec2 p) { vec2 i = floor(p), f = fract(p); float top = 0.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(x, y); float k = h2(i + o + 23.0); vec2 v = o + vec2(h2(i + o), h2(i + o + 41.0)) - f; top = max(top, k * (1.0 - dot(v, v) / (0.06 + 0.8 * k * k))); } return sqrt(top); }
  float clods(vec2 p) { p += (vec2(n2(p * 5.0), n2(p * 5.0 + 7.0)) - 0.5) * 0.16; vec2 q = mat2(0.8, 0.6, -0.6, 0.8) * p, r = mat2(0.28, 0.96, -0.96, 0.28) * p; return max(lumps(q * 2.9) * 0.62 * smoothstep(0.5, 0.7, n2(p * 1.5 + 50.0)), max(lumps(r * 5.6 + 3.0) * 0.5, lumps(q * 10.0 + 9.0) * 0.36)) + n2(p * 1.7 + 20.0) * 0.22 + n2(r * 21.0) * 0.14; }
  varying vec3 vRay; flat varying vec3 vFwd; flat varying vec3 vUp; flat varying vec3 vStep;
  void main() {
    #ifdef PRINT
    vec2 W = vLand; float high = 0.0, beside = 1.0; vec3 P = vec3(W.x - uOff.x, ${GROUND_Y.toFixed(2)}, W.y - uOff.y), lean = vec3(0.0, 1.0, 0.0); float shine = 0.0;
    #else
    vec2 uv = gl_FragCoord.xy / uScreen, tx = 1.0 / uScreen; float d0 = deep(uv);
    vec3 P = vRay + vFwd * d0; float high = P.y - ${GROUND_Y.toFixed(2)}, beside = nmBeside(P.xz), aboard = smoothstep(-1.3, -0.1, beside);
    vec2 W = P.xz + uOff;
    #endif
    vec2 at = (W - uAir.xy) / uAir.z; if (min(at.x, at.y) < 0.0 || max(at.x, at.y) > 1.0) discard;
    #ifdef PRINT
    vec4 L = vec4(0.0); float eaten = 0.0;
    #else
    vec4 L = texture2D(tL, at); vec2 in4 = min(at, 1.0 - at); L *= smoothstep(0.0, 0.2, min(in4.x, in4.y));
    float eaten = uEat * smoothstep(uEatBand.x, uEatBand.y, nmAway(P.xz));
    #endif
    vec3 c = vec3(0.0); float cover = 0.0;
    vec2 mu = (W - uBox.xy) / uBox.z; bool in3 = min(mu.x, mu.y) > 0.0 && max(mu.x, mu.y) < 1.0;
    vec4 m = in3 ? metal(mu) : vec4(0.0);
    // what was laid bare may reach over the edge of the map: there it runs out unevenly
    vec2 rest = min(mu, 1.0 - mu); m.a *= smoothstep(0.0, 0.1, min(rest.x, rest.y) - 0.05 * n2(W * 0.9 + 60.0));
    vec2 baked2 = texture2D(tS, at).ba; float G = baked2.x;
    // and only where the iron has scorched the ground: beyond that the crater is another's to show (scars.ts)
    m.a *= smoothstep(0.08, 0.4, baked2.y + 0.3 * (n2(W * 1.9 + 44.0) - 0.5));
    // its rim is torn: bays run in, tongues run out
    if (G > 0.004) { float bay = smoothstep(0.34, 0.7, n2(W * 1.15 + 31.0) * 0.62 + n2(W * 2.7 + 7.0) * 0.38) * (1.0 - smoothstep(0.6, 1.0, G)); G = max(G - 0.44 * bay, 0.0) / (1.0 - 0.44 * bay); }
    if (max(max(L.r, m.a), max(G, baked2.y)) < 0.004) discard;
    #ifndef PRINT
    if (L.r > 0.004 && aboard > 0.0) {
      float r1 = deep(uv + vec2(tx.x, 0.0)), l1 = deep(uv - vec2(tx.x, 0.0)), t1 = deep(uv + vec2(0.0, tx.y)), b1 = deep(uv - vec2(0.0, tx.y));
      float gx = abs(r1 - d0) < abs(d0 - l1) ? r1 - d0 : d0 - l1, gy = abs(t1 - d0) < abs(d0 - b1) ? t1 - d0 : d0 - b1, px = tx.x / vStep.x;
      vec3 n = normalize(cross(vec3(px, 0.0, 0.0) + vFwd * gx, vUp * px + vFwd * gy)); if (dot(n, vFwd) > 0.0) n = -n;
      float stone = smoothstep(0.05, 0.16, high), open = 1.0; vec3 albedo = vec3(0.2, 0.205, 0.21);
      if (beside > 0.02) {
        if (stone < 1.0 && uReliefK.z > 0.0) {
          nmRu = P.xz + uReliefK.xy; nmRl = log2(1.0 / uPx * float(textureSize(uRelief, 0).x)); vec4 f = nmField(nmRu);
          n = normalize(mix(normalize(vec3(-f.x, 1.0, -f.y) * vec3(uReliefK.z, 1.0, uReliefK.z)), n, stone)); open = clamp(0.42 + f.w * 1.16, 0.35, 1.18);
        }
        albedo = mix(mix(vec3(0.27, 0.165, 0.088), vec3(0.27, 0.205, 0.135), smoothstep(0.6, 3.0, L.r)) * open, vec3(0.062, 0.058, 0.055), stone);
      }
      // the light comes from where the field is brighter
      float e = 0.022; vec2 g = vec2(texture2D(tL, at + vec2(e, 0.0)).g - texture2D(tL, at - vec2(e, 0.0)).g, texture2D(tL, at + vec2(0.0, e)).g - texture2D(tL, at - vec2(0.0, e)).g) / max(L.g, 1e-4);
      float sure = length(g); vec2 way = g / max(sure, 1e-4); sure = sure / (0.35 + sure); float top = clamp(L.a / max(L.r, 1e-4), 0.0, 1.0);
      // metal and its fountains stand low: they light flanks, and what lies flat only at a slant
      vec3 l = normalize(vec3(way.x * sure, 0.42 - 0.3 * stone, way.y * sure));
      float side = mix(max(dot(n, l) + 0.12, 0.0) / 1.12 * (0.55 + 0.75 * sure), max(n.y, 0.0), top) * mix(1.0, 1.9, stone * (1.0 - top));
      float shut = 0.0;
      for (int i = 0; i < 10; i++) { float a = float(i) * 2.4 + 0.4; vec2 o = vec2(cos(a), sin(a)) * (0.1 + 0.03 * float(i)); shut += smoothstep(0.04, 0.3, d0 - deep(uv + vec2(o.x * vStep.x, o.y * vStep.z))); }
      side *= 1.0 - 0.8 * smoothstep(0.06, 0.6, shut / 10.0);
      #if STEPS > 0
      if (L.r * side > 0.02 && sure > 0.15) {
        vec3 to = vec3(way.x, 0.55 + top, way.y) * 1.5; vec2 q = vec2(to.x * vStep.x, to.y * vStep.y + to.z * vStep.z); float slope = dot(to, vFwd), hide = 0.0, jit = h2(gl_FragCoord.xy * 0.37) * 0.7;
        for (int i = 0; i < STEPS; i++) { float k = (float(i) + 0.4 + jit) / float(STEPS); float over = d0 + slope * k - deep(uv + q * k); hide = max(hide, smoothstep(0.03, 0.14, over) * (1.0 - 0.6 * k)); }
        side *= 1.0 - 0.9 * hide * smoothstep(0.15, 0.5, sure);
      }
      #endif
      // rock and wall faces turned toward it glow back warm
      c = albedo * L.rgb * side * aboard * mix(vec3(1.0), vec3(2.6, 1.7, 0.95), stone * (1.0 - top)); c /= 1.0 + 0.5 * max(c.r, max(c.g, c.b));
    }
    #endif
    if (baked2.y > 0.01 && beside > -0.02) {
      // scorched sand: dark tongues that reach out from the middle, no two of the same length
      vec2 o = W - uBox.xy - 0.5 * uBox.z; float a = atan(o.y, o.x), far = length(o);
      float tongue = n2(vec2(a * 3.4 + 20.0, far * 0.35)) * 0.55 + n2(vec2(a * 9.0 + 60.0, far * 0.6)) * 0.3 + n2(W * 5.0) * 0.15;
      // its edge is sharp, and soft where a crater of others touches it
      vec2 so = (P.xz + uSoilAt.xy) * SOIL_TILE; float by = 0.0; for (int i = 0; i < 4; i++) { float t = float(i) * 1.5708 + 0.6; by = max(by, textureLod(uSoil, so + vec2(cos(t), sin(t)) * 0.9 * SOIL_TILE, 0.0).g); }
      float wide = 0.2 * smoothstep(0.03, 0.4, by), burns = min(baked2.y, 1.0) * 0.75 + tongue * 0.62 - 0.12;
      #ifdef PRINT
      // what stays is no outline: it thins out in blotches and grains
      wide = 0.27; burns += (n2(W * 1.3 + 17.0) - 0.5) * 0.36 + (n2(W * 3.7 + 5.0) - 0.5) * 0.26 + (n2(W * 8.0) - 0.5) * 0.18 - 0.05;
      #endif
      float black = smoothstep(0.47 - wide, 0.63 + wide, burns) * smoothstep(0.02, 0.2, baked2.y) * (1.0 - smoothstep(0.06, 0.2, high)) * uFade * 0.66;
      c *= 1.0 - black; cover = black;
    }
    vec3 even = vec3(0.0), slant = vec3(0.0);
    // The end in the dark: place by place, the thick pools last, what still glows dulls from orange to dark red and sinks. (By day it only pales.)
    float night = 1.0 - smoothstep(0.05, 0.5, uSunCol.g), ebbs = uAge + 3.4 * (n2(W * 0.7 + 71.0) - 0.5) + 1.6 * (n2(W * 2.3 + 11.0) - 0.5);
    float dug = smoothstep(1.36, 1.56, m.a + 0.25 * (n2(W * 3.4 + 3.0) - 0.5)) * uFade, torn = max(smoothstep(1.0, 1.05, m.a), smoothstep(0.05, 0.35, textureLod(uSoil, (W - uOff + uSoilAt.xy) * SOIL_TILE, 0.0).g));
    if ((G > 0.01 || m.a > 0.004) && beside > -0.02) {
      vec3 n = vec3(0.0, 1.0, 0.0);
      if (dug > 0.0 && m.r < 0.003) {
        // loose earth: a bowl full of clods
        vec2 e = vec2(0.022, 0.0); float h0 = clods(W); vec2 t = vec2(3.0 / float(textureSize(tM, 0).x), 0.0);
        vec2 bowl = vec2(textureLod(tM, mu + t.xy, 0.0).a - textureLod(tM, mu - t.xy, 0.0).a, textureLod(tM, mu + t.yx, 0.0).a - textureLod(tM, mu - t.yx, 0.0).a) / (2.0 * t.x * uBox.z);
        n = normalize(vec3(bowl.x * 1.9 - (clods(W + e.xy) - h0) * 3.4, 1.0, bowl.y * 1.9 - (clods(W + e.yx) - h0) * 3.4));
      } else if (m.r > 0.0) {
        vec2 t = vec2(1.0 / float(textureSize(tM, 0).x), 0.0);
        n = normalize(vec3(textureLod(tM, mu - t.xy, 0.0).r - textureLod(tM, mu + t.xy, 0.0).r, 0.12 / uBox.z, textureLod(tM, mu - t.yx, 0.0).r - textureLod(tM, mu + t.yx, 0.0).r));
      }
      falls(P, n, even, slant);
      #ifdef PRINT
      lean = n;
      #endif
    }
    if (G > 0.01 && beside > -0.02) {
      // burnt black, in plates; it glows only in the thin cracks between them, some alive and some out, and that wanders
      vec2 w = W * 1.25 + (vec2(n2(W * 1.1 + 5.0), n2(W * 1.1 + 23.0)) - 0.5) * 2.2 + (vec2(n2(W * 3.7), n2(W * 3.7 + 13.0)) - 0.5) * 0.7, i = floor(w), f = fract(w); float f1 = 9.0, f2 = 9.0;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(x, y); vec2 d = o + vec2(h2(i + o), h2(i + o + 41.0)) - f; float e = dot(d, d); if (e < f1) { f2 = f1; f1 = e; } else f2 = min(f2, e); }
      float gap = (sqrt(f2) - sqrt(f1)) * 0.5, fine = abs(n2(W * 4.6 + 40.0) - 0.5) * 0.22, dot1 = (STEPS > 0 ? 0.9 : 1.4) / uPx;
      float ebb = night * smoothstep(5.0, 13.0, ebbs), alive = smoothstep(0.42 + 0.2 * ebb, 0.68 + 0.14 * ebb, n2(W * 0.85 + vec2(uNow * 0.16, -uNow * 0.11)) * 0.6 + n2(W * 2.6 - uNow * 0.3) * 0.4);
      // never thinner than a dot of the picture: then dimmer instead
      float wide = 0.008 + 0.026 * alive * G * n2(W * 3.1 + 60.0) * 1.6, seen = max(wide, dot1), crack = (1.0 - smoothstep(seen * 0.4, seen * 1.5, gap)) * min(1.0, 0.35 + 0.65 * wide / seen);
      crack = max(crack, 0.5 * (1.0 - smoothstep(0.004, 0.012 + dot1 * 0.5, fine)) * alive) * smoothstep(0.1, 0.65, G) * (0.16 + 0.94 * alive);
      float low = 1.0 - smoothstep(0.06, 0.2, high), baked = low * smoothstep(0.03, 0.3, G) * uFade, k = NM_LIVE * clamp(crack, 0.0, 1.0);
      vec3 ember = mix(vec3(1.35, 0.36, 0.045), vec3(0.5, 0.165, 0.022), smoothstep(0.0, 0.65, ebb)) * k * sqrt(k) * (1.0 - smoothstep(0.6, 1.0, ebb)) + vec3(0.7, 0.55, 0.2) * pow(k, 6.0) * (1.0 - smoothstep(0.0, 0.35, ebb));
      // the plates themselves: soot and slag, a breath of dull red while they are fresh
      vec3 slag = vec3(0.013, 0.0115, 0.011) * even * (0.6 + 1.1 * n2(W * 9.0)) + vec3(0.03, 0.006, 0.002) * G * (1.0 - smoothstep(1.2, 3.0, uAge));
      c = mix(c, c * vec3(0.1, 0.09, 0.09) + slag, baked) + ember * baked; cover = max(cover, baked * 0.92);
    }
    if (dug > 0.0 && beside > -0.02) {
      // The hole: dark earth thrown about, darkest at the bottom and under the edge of the crust that stands toward the sun.
      float h0 = clods(W), low = 1.0 - smoothstep(0.06, 0.2, high), crust = textureLod(tM, mu + uSunDir.xz * 0.16 / uBox.z, 0.0).r, shade = 1.0 - NM_LIVE * 0.75 * smoothstep(0.004, 0.02, crust) * smoothstep(0.05, 0.4, uSunCol.g);
      vec3 earth = mix(vec3(0.014, 0.01, 0.008), vec3(0.082, 0.054, 0.035), smoothstep(0.12, 0.85, h0)) * (1.0 - 0.55 * smoothstep(1.6, 1.95, m.a));
      // dusty where it has dried, and the wall that looks to the sun is lit
      vec2 t = vec2(4.0 / float(textureSize(tM, 0).x), 0.0), wall = vec2(textureLod(tM, mu + t.xy, 0.0).a - textureLod(tM, mu - t.xy, 0.0).a, textureLod(tM, mu + t.yx, 0.0).a - textureLod(tM, mu - t.yx, 0.0).a);
      float steep = length(wall), lit = smoothstep(0.08, 0.5, steep) * smoothstep(0.1, 0.9, dot(wall / max(steep, 1e-4), normalize(uSunDir.xz))) * smoothstep(0.25, 0.6, h0);
      earth *= 1.35; earth += NM_LIVE * vec3(0.05, 0.034, 0.021) * lit * shade;
      #ifdef PRINT
      earth *= 1.4;
      #else
      earth *= even * 0.45 + slant * 1.1 * shade + L.rgb / (1.0 + L.r) * 0.45;
      #endif
      c = mix(c, earth, dug * low); cover = max(cover, dug * low * 0.96);
    }
    if (m.a > 0.004 && beside > -0.02) {
      float low = 1.0 - smoothstep(0.08, 0.24, high);
      float T = m.g / max(m.r, 1e-5), on = smoothstep(0.0022, 0.0065, m.r + (n2(W * 23.0) - 0.5) * 0.003);
      // skin: dark plates drift on it while it cools, and tear
      float skin = n2(W * 6.0 + m.r * 7.0) * 0.6 + n2(W * 14.0 - m.r * 9.0) * 0.4, crust = smoothstep(0.0, 0.5, skin - 0.25 - 1.05 * smoothstep(0.5, 1.0, T));
      float thin = smoothstep(0.004, 0.03, m.r), h = T * (0.8 + 0.2 * thin) - 0.42 * crust * (1.05 - T) - 0.1 * (1.0 - thin) - 0.22 * smoothstep(0.42, 0.72, skin) * (1.0 - 0.35 * smoothstep(0.9, 1.05, T));
      // where it lies thick a skin floats on it: dark flakes, and bright rifts that tear open and shut again
      if (m.r > 0.012) {
        vec2 q = W * 3.6 + (vec2(n2(W * 5.0 + uNow * 0.35), n2(W * 5.0 + 9.0 - uNow * 0.35)) - 0.5) * 1.1, i = floor(q), f = fract(q); float f1 = 9.0, f2 = 9.0, id = 0.0;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(x, y); float a = h2(i + o), b = h2(i + o + 41.0); vec2 w = o + 0.5 + 0.38 * vec2(sin(uNow * (0.5 + a) + a * 40.0), cos(uNow * (0.5 + b) + b * 40.0)) - f; float e = dot(w, w); if (e < f1) { f2 = f1; f1 = e; id = a; } else f2 = min(f2, e); }
        float gap = sqrt(f2) - sqrt(f1), open = 0.08 + 0.42 * n2(W * 1.6 + vec2(uNow * 0.5, -uNow * 0.3));
        h -= smoothstep(open * 0.45, open + 0.12, gap) * (0.24 + 0.34 * id) * smoothstep(0.012, 0.035, m.r) * (1.15 - 0.55 * smoothstep(0.85, 1.05, T));
      }
      // from the third second on the pools go dark from the edge inward, plate by plate; the rifts last longest
      float late = smoothstep(2.3, 5.2, uAge + 1.2 * (n2(W * 0.9 + 5.0) - 0.5));
      h -= late * (0.42 * (1.0 - smoothstep(0.012, 0.055, m.r)) + 0.16 * smoothstep(0.4, 0.6, skin));
      float sinks = night * smoothstep(5.6, 13.0, ebbs - 1.8 * smoothstep(0.02, 0.07, m.r));
      #ifdef PRINT
      h = 0.0;
      #endif
      h = min(h, mix(1.1, 0.36, smoothstep(0.0, 0.6, sinks))) - 0.2 * smoothstep(0.55, 1.0, sinks);
      // cold iron: dark, and it shows only by the light that falls on it, that of the metal beside it too
      vec3 set = vec3(0.012, 0.011, 0.011) * (even + L.rgb * 0.6) + vec3(0.03, 0.03, 0.032) * slant;
      float mine = on * low * uFade, burnt = min(m.a, 1.0) * (1.0 - on) * (1.0 - dug) * 0.4 * low * uFade;
      // it lies on the ground: a dark seam runs around it
      c *= 1.0 - 0.7 * smoothstep(0.0003, 0.002, m.r) * (1.0 - on) * low * uFade;
      h -= 0.16 * torn * (1.0 - smoothstep(0.02, 0.06, m.r)) * smoothstep(1.02, 0.8, T);
      vec3 glows = NM_LIVE * iron(h);
      if (h < 0.72) {
        // It cools from orange over a dull dark orange to brown, never through red: that belongs to the eyes. What a blow has opened cools another way, too: the glow draws back into the joints.
        // (iron that ran into the hole of another weapon cools like that, too)
        vec2 q = W * 4.2 + (vec2(n2(W * 5.0), n2(W * 5.0 + 9.0)) - 0.5) * 1.2, i = floor(q), f = fract(q); float f1 = 9.0, f2 = 9.0;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(x, y), d = o + vec2(h2(i + o), h2(i + o + 41.0)) - f; float e = dot(d, d); if (e < f1) { f2 = f1; f1 = e; } else f2 = min(f2, e); }
        float gap = sqrt(f2) - sqrt(f1), cools = 1.0 - smoothstep(0.34, mix(0.62, 0.72, torn), h), joint = 1.0 - smoothstep(0.03, 0.1 + 0.5 * (1.0 - cools), gap);
        vec3 dull = mix(vec3(0.05, 0.017, 0.005), vec3(1.5, 0.52, 0.075), smoothstep(0.14, 0.6, h)) * smoothstep(0.1, 0.3, h) * mix(1.0, 0.06 + 0.94 * joint, torn * smoothstep(0.0, 0.5, cools));
        glows = mix(glows, dull, smoothstep(0.0, 0.35, cools));
      }
      c = mix(c, glows, mine); cover = max(cover, mine * 0.93);
      c = mix(c, set, mine * (1.0 - smoothstep(0.08, mix(0.3, 0.42, torn), h))); c *= 1.0 - burnt; cover = max(cover, burnt);
      #ifdef PRINT
      // once it lies there for good it is no longer fresh: dull, grey-brown where dust has settled, darker in its folds
      float dusty = n2(W * 1.7 + 31.0) * 0.5 + n2(W * 6.3 + 3.0) * 0.3 + n2(W * 19.0) * 0.2; c = mix(c, mix(vec3(0.027, 0.0245, 0.023), vec3(0.066, 0.053, 0.041), smoothstep(0.3, 0.7, dusty)) * mix(0.55, 1.1, smoothstep(0.45, 0.95, lean.y)) * ${LEVEL}, mine);
      shine = 0.022 * mine;
      #endif
    }
    #ifdef PRINT
    if (cover < 0.004) discard;
    cover = min(cover, 0.98); nmPrint(max(c, 0.0) / cover / ${LEVEL}, lean, shine / cover / ${SUN}.g, cover * (uSteps.x - uSteps.y) / (1.0 - cover * uSteps.y));
    #else
    // what is cold here lets through what still glows below it (soil.ts)
    // (where the iron came later it is torn over the heat, not gone)
    float later = smoothstep(0.5, 1.5, uSoilAt.z - uAge - textureLod(uSoilHeat, (P.xz + uSoilAt.xy) * SOIL_TILE, 0.0).g);
    float lets = beside > -0.02 ? 0.75 * mix(1.0, smoothstep(0.5, 0.62, n2(W * 1.9 + 9.0) * 0.6 + n2(W * 5.0) * 0.4), later) * nmGives(P.xz, 1e6, 0.0) * (1.0 - smoothstep(0.12, 0.6, c.r)) : 0.0; c *= 1.0 - lets; cover *= 1.0 - lets;
    c *= 1.0 - 0.75 * eaten;
    if (max(max(c.r, c.g), cover) < 0.0008) discard;
    gl_FragColor = vec4(c, cover * (1.0 - 0.8 * eaten));
    #endif
  }`;

const VEIL_V = /* glsl */ `
  uniform vec2 uOff;
  uniform vec3 uAir; uniform vec3 uAmbient; uniform vec3 uSunCol; uniform vec3 uSunDir;
  ${LIGHT_PARS}
  varying vec3 vP; varying vec3 vSky; varying float vDay;
  void main() {
    vDay = smoothstep(0.2, 1.0, uSunCol.g * max(uSunDir.y, 0.0));
    vec2 g = uAir.xy + (position.xy * 0.5 + 0.5) * uAir.z; vP = vec3(g.x - uOff.x, ${(GROUND_Y + 1).toFixed(2)}, g.y - uOff.y);
    vec3 L = uAmbient * 0.4 + uSunCol * max(uSunDir.y, 0.0) * 0.36;
    for (int i = 0; i < 6; i++) { if (i >= uConeN) break; vec3 toL; L += uConeCol[i].rgb * nmConeSoft(vP, i, toL) * 0.2; }
    vSky = L; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); gl_Position.z = 0.0;
  }`;
const VEIL_F = /* glsl */ `
  ${SEEN}
  uniform vec3 uEatCol; uniform vec2 uWind; uniform int uWindBits;
  varying vec3 vP; varying vec3 vSky; varying float vDay;
  ${WIND_BACK}
  void main() {
    // The blows of others move it (gl/wind.ts); the iron under it goes on smoking, so it soon fills again.
    vec2 from = vP.xz; float thick = 1.0, low = 0.0; if (uWindBits != 0) from = nmWindFrom(from, uWindBits, true, thick, low);
    vec2 W = from + uOff;
    vec2 at = (W - uAir.xy) / uAir.z; if (max(texture2D(tS, at).r, texture2D(tS, at).g) < 0.002) discard;
    // wisps finer than the map: its edges are drawn out by small eddies that drift with it
    vec2 q = W - uWind * uNow * 0.6, curl = vec2(n2(q * 2.6 + vec2(uNow * 0.3, 0.0)), n2(q * 2.6 + vec2(19.0, uNow * 0.3))) - 0.5, small = vec2(n2(q * 7.0 + curl * 3.0), n2(q * 7.0 + 31.0 - curl * 3.0)) - 0.5;
    vec2 s = texture2D(tS, at + (curl * 0.17 + small * 0.05) / uAir.z).rg; q += curl * 0.3;
    float fine = n2(q * 4.3) * 0.5 + n2(q * 9.7 + 5.0) * 0.32 + n2(q * 21.0) * 0.18;
    // torn open here and there, so that the dark ground looks through
    s *= mix(0.12, 1.15, smoothstep(0.36, 0.6, n2(q * 0.8 + 3.0) * 0.62 + n2(q * 1.9) * 0.38));
    s *= (0.35 + 1.5 * fine) * mix(0.45, 1.2, smoothstep(0.6, 3.6, nmBeside(vP.xz)));
    // over the middle it lies thinner, so that the iron is seen; by day, when it is white, thinner still at first. It gathers at the rim and high up
    float thin = max(0.52, vDay * (1.0 - smoothstep(4.0, 8.0, uAge))), mid = 1.0 - smoothstep(2.2, 5.6, length(W - uBox.xy - 0.5 * uBox.z) + 1.4 * (n2(q * 0.7 + 9.0) - 0.5));
    s *= 1.0 - thin * mid * vec2(0.92, 0.85) * mix(0.8, 1.0, smoothstep(0.3, 0.6, n2(q * 1.2 + 21.0)));
    s.g *= 1.0 + 0.5 * thin * (1.0 - mid);
    // what is hot under it burns its way through
    vec2 mu = (W - uBox.xy) / uBox.z; vec4 m = min(mu.x, mu.y) > 0.0 && max(mu.x, mu.y) < 1.0 ? texture2D(tM, mu) : vec4(0.0);
    s *= 1.0 - 0.9 * smoothstep(0.003, 0.02, m.r) * smoothstep(0.45, 0.9, m.g / max(m.r, 1e-5));
    float e = 0.013; vec2 r1 = texture2D(tS, at + vec2(e, 0.0)).rg - texture2D(tS, at - vec2(e, 0.0)).rg, r2 = texture2D(tS, at + vec2(0.0, e)).rg - texture2D(tS, at - vec2(0.0, e)).rg;
    float k = 0.022; vec4 l = texture2D(tL, at), lx = texture2D(tL, at + vec2(k, 0.0)), l0 = texture2D(tL, at - vec2(k, 0.0)), ly = texture2D(tL, at + vec2(0.0, k)), l2 = texture2D(tL, at - vec2(0.0, k));
    vec3 wide = (l.rgb * 2.0 + lx.rgb + l0.rgb + ly.rgb + l2.rgb) / 6.0; vec2 g = vec2(lx.g - l0.g, ly.g - l2.g) / max(wide.g, 0.01);
    float turn = clamp(-dot(vec2(r1.x + r1.y, r2.x + r2.y), g) * 6.0, -0.8, 1.0);
    // lit from below: warm where it is thin and near the metal, paler and colder higher up
    vec3 under = l.rgb * vec3(1.0, 0.84, 0.66) * 0.42 * exp(-s.r * 0.55) * (1.0 + turn), over = wide * vec3(0.92, 0.88, 0.84) * 0.34 * exp(-(s.r + s.g) * 0.35) * (1.0 + turn);
    under /= 1.0 + 0.75 * under.r; over /= 1.0 + 0.75 * over.r;
    float a1 = 1.0 - exp(-s.r * 0.95), a2 = 1.0 - exp(-s.g * 0.85); a1 *= 0.72; a2 *= 0.66;
    vec3 body = mix(vec3(0.66, 0.66, 0.67), vec3(0.4, 0.39, 0.385), vDay), sky = vSky * (1.0 + 0.35 * turn);
    vec3 c = body * (sky * 0.8 + under) * a1; c = c * (1.0 - a2) + body * (sky + over) * a2; float a = a1 + a2 - a1 * a2;
    float eaten = uEat * smoothstep(uEatBand.x, uEatBand.y, nmAway(vP.xz)); c = mix(c, uEatCol * a, eaten * 0.8); a *= 1.0 - 0.6 * eaten;
    float show = uFade * smoothstep(-0.02, 0.3, nmBeside(vP.xz));
    if (uWindBits != 0) nmWindThick(c, a, thick);
    gl_FragColor = vec4(c, a) * show;
  }`;

type Row = [number, number, number, number, number, number, number, number];
interface Field {
  metal: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  smoke: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  bed: THREE.WebGLRenderTarget;
  light: THREE.WebGLRenderTarget;
  box: THREE.Vector3;
  air: THREE.Vector3;
  /** How far the ground has moved past the machine since the shot: the maps keep to the ground. */
  off: THREE.Vector2;
  age: number;
  owed: number;
  /** 1-0: how much of it does not lie on the land yet. */
  left: number;
  prints: THREE.ShaderMaterial;
  ground: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  veil: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  feeds: Row[];
  gusts: Row[];
  lamps: Row[];
  dents: Row[];
  rims: { x: number; y: number; wide: number; k: number; age: number; lasts: number; seed: number }[];
}

export class Melts {
  private readonly fields: Field[] = [];
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly plane = new THREE.PlaneGeometry(2, 2);
  private readonly quad: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly spots: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly rows: [THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute];
  private readonly ranges = [0, 1].map(() => ({ start: 0, count: 0 })) as [{ start: number; count: number }, { start: number; count: number }];
  private readonly mats: Record<'bed' | 'flow' | 'shine' | 'spread' | 'gather' | 'blow' | 'burst' | 'bare' | 'feed' | 'lamp', THREE.ShaderMaterial>;
  private readonly soft: THREE.WebGLRenderTarget[];
  private readonly clears = new THREE.Color();
  private mine = { owner: 0 } as { readonly owner: number };
  private readonly blow = { bits: 0, wider: 0 };
  private now = 0;
  /** What struck the ground since the last picture. */
  private blows: Blow[] = [];
  private readonly deaf: () => void;
  /** Draws the computing took for the last picture. */
  passes = 0;

  constructor(private readonly scene: THREE.Scene, private readonly renderer: THREE.WebGLRenderer, private readonly quality: 'high' | 'low' | 'light', private readonly room: number, private readonly wind: readonly [number, number], private readonly soil: Soil) {
    const make = (fragmentShader: string, uniforms: Record<string, THREE.IUniform> = {}, vertexShader = VS, adds = false): THREE.ShaderMaterial => new THREE.ShaderMaterial({
      vertexShader, fragmentShader, depthTest: false, depthWrite: false, uniforms: { tM: { value: null }, tB: { value: null }, tC: { value: null }, uBox: { value: new THREE.Vector3() }, uFrom: { value: new THREE.Vector3() }, uT: { value: new THREE.Vector2() }, ...uniforms },
      ...(adds ? { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor } : { blending: THREE.NoBlending }),
    });
    this.mats = {
      bed: make(BED, { ...sharedUniforms('uRelief', 'uReliefK'), uFine: { value: METAL.span / METAL.size[quality] } }),
      flow: make(FLOW), shine: make(SHINE, { uDot: { value: AIR.span / AIR.light[quality] / METAL.span } }), spread: make(SPREAD), gather: make(GATHER),
      blow: make(BLOW, { ...sharedUniforms('uHull'), uWind: { value: new THREE.Vector2(...wind) }, uOff: { value: null }, uNow: { value: 0 } }),
      burst: make(`#define METAL\n${BURST}`, { uFrom4: { value: new THREE.Vector4() }, uHow: { value: new THREE.Vector4() }, uCore: { value: 0 } }), bare: make(BURST, { uFrom4: { value: new THREE.Vector4() }, uHow: { value: new THREE.Vector4() }, uCore: { value: 0 } }),
      feed: make(FEED, {}, FEED_V, true), lamp: make(LAMP, {}, FEED_V, true),
    };
    this.quad = new THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>(this.plane, this.mats.flow);
    this.quad.frustumCulled = false;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.rows = ['iAt', 'iGive'].map((name) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(ROWS * 4), 4);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    }) as [THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute];
    this.spots = new THREE.Mesh(g, this.mats.feed);
    this.spots.frustumCulled = false;
    this.mats.feed.side = this.mats.lamp.side = THREE.DoubleSide;
    this.soft = [0, 1, 2, 3].map(() => this.target(AIR.light[quality]));
    this.deaf = soil.onStruck((b) => void this.blows.push(b));
    // Once through all of it now: the card builds its shaders at their first use, and that would be felt at the first shot.
    const first = this.open(0, 0);
    this.pour(first, 0, 0, 1, 0, 0, 0, 0);
    this.lamp(first, 0, 0, 1, 0, 0, 0);
    this.blows.push({ x: 0, y: 0, wide: 1, deep: 1, seed: 0 });
    this.update(STEP * 2);
    this.light();
    for (const f of this.fields) {
      soil.land.warm(f.ground, f.prints);
      f.age = LASTS;
      f.ground.visible = f.veil.visible = false;
    }
  }

  private target(size: number, filter: THREE.MagnificationTextureFilter = THREE.LinearFilter): THREE.WebGLRenderTarget {
    return new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: filter, magFilter: filter, generateMipmaps: false });
  }

  /** A shot will come down around there: a map is laid out for it. The oldest one is given up when there are too many. */
  open(x: number, y: number): number {
    let i = this.fields.findIndex((f) => f.age >= LASTS);
    if (i < 0 && this.fields.length < this.room) i = this.fields.push(this.make()) - 1;
    if (i < 0) i = this.fields.reduce((best, f, k) => (f.age > (this.fields[best] as Field).age ? k : best), 0);
    const f = this.fields[i] as Field;
    this.print(f, 0);
    f.age = f.owed = 0;
    f.left = 1;
    f.off.set(0, 0);
    f.rims = [];
    f.box.set(x - METAL.span / 2, y - METAL.span / 2, METAL.span);
    // More room where the wind takes the smoke.
    f.air.set(x - AIR.span / 2 + this.wind[0] * 1.4, y - AIR.span / 2 + this.wind[1] * 1.4, AIR.span);
    this.work(() => {
      // To nothing in all four channels: the painter's own clear colour is solid, and that would read as burnt ground.
      const { renderer } = this;
      const alpha = renderer.getClearAlpha();
      renderer.getClearColor(this.clears);
      renderer.setClearColor(0x000000, 0);
      for (const t of [...f.metal, ...f.smoke, f.light]) {
        renderer.setRenderTarget(t);
        renderer.clear();
      }
      renderer.setClearColor(this.clears, alpha);
      this.pass('bed', f.bed, { uBox: f.box });
      // The holes that are there already: the iron will run into them.
      for (const b of this.soil.recent) this.dent(f, b);
      this.splat('feed', f.bed, f.box, f.dents);
    });
    return i;
  }

  private make(): Field {
    const { quality: q } = this;
    const metal = [this.target(METAL.size[q]), this.target(METAL.size[q])] as Field['metal'];
    const smoke = [this.target(AIR.smoke[q]), this.target(AIR.smoke[q])] as Field['smoke'];
    const light = this.target(AIR.light[q]);
    const box = new THREE.Vector3();
    const air = new THREE.Vector3();
    const off = new THREE.Vector2();
    const seen = (vertexShader: string, fragmentShader: string, name: string, order: number, extra: Record<string, THREE.IUniform>): THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> => {
      const mesh = new THREE.Mesh(name === 'veil' ? new THREE.PlaneGeometry(2, 2, 28, 28) : this.plane, new THREE.ShaderMaterial({
        name, vertexShader, fragmentShader, defines: { STEPS: SHADE[q] },
        uniforms: { ...CLOUD_FRAME, ...sharedUniforms('uHull', 'uEat', 'uEatBand', 'uPx'), tM: { value: metal[0].texture }, tL: { value: light.texture }, tS: { value: smoke[0].texture }, uBox: { value: box }, uAir: { value: air }, uOff: { value: off }, uFade: { value: 1 }, uNow: { value: 0 }, uAge: { value: 0 }, ...extra },
        transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      }));
      mesh.name = name;
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      mesh.visible = false;
      this.scene.add(mesh);
      // The iron lies under low smoke, and its own smoke lies under the clouds of others (gl/veil.ts).
      if (name === 'melt') lies(mesh.material);
      else {
        this.mine = feels(mesh);
        smokes(mesh, { at: 'vP', late: true, quiet: true });
      }
      return mesh;
    };
    const ground = seen(GROUND_V, GROUND_F, 'melt', -3, { ...this.soil.uniforms, ...sharedUniforms('uFlashN', 'uGlowN', 'uFlashPos', 'uFlashCol', 'uConeN', 'uConeApex', 'uConeAxis', 'uConeCol', 'uConeDecay', 'uConeLow', 'uAmbient', 'uSunDir', 'uSunCol', 'uRelief', 'uReliefK') });
    const prints = this.soil.land.material('meltPrint', GROUND_V, GROUND_F, { ...ground.material.uniforms, uFade: { value: 1 }, uSteps: { value: new THREE.Vector2() } }, false, { STEPS: SHADE[q] });
    return {
      metal, smoke, bed: this.target(METAL.size[q]), light, box, air, off, age: LASTS, owed: 0, feeds: [], gusts: [], lamps: [], dents: [], rims: [],
      ground, prints, left: 0,
      veil: seen(VEIL_V, VEIL_F, 'veil', 2, { ...sharedUniforms('uFlashN', 'uGlowN', 'uFlashPos', 'uFlashCol', 'uConeN', 'uConeApex', 'uConeAxis', 'uConeCol', 'uConeDecay', 'uConeLow', 'uAmbient', 'uSunDir', 'uSunCol', 'uEatCol'), uWind: { value: new THREE.Vector2(...this.wind) }, uWindBits: { value: 0 } }),
    };
  }

  /** Iron that pours out there: `thick` tiles of it, `hot` 0-1, and `fire` that keeps what lies there burning. */
  pour(i: number, x: number, y: number, radius: number, seed: number, thick: number, hot: number, fire: number): void {
    const f = this.fields[i];
    f?.feeds.push([x + f.off.x, y + f.off.y, radius, seed, thick, thick * hot, fire, 0]);
  }
  /** Smoke that is thrown up there, into the low sheet and the high one; `bakes` = heat it leaves in the ground there, `chars` = how it scorches it. */
  gust(i: number, x: number, y: number, radius: number, seed: number, low: number, high: number, bakes = 0, chars = 0): void {
    const f = this.fields[i];
    f?.gusts.push([x + f.off.x, y + f.off.y, radius, seed, low, high, bakes, chars]);
  }
  /** Something that shines, so high over the ground; only for this picture. */
  lamp(i: number, x: number, y: number, high: number, r: number, g: number, b: number): void {
    const reach = Math.min(8, 2.6 + 2.1 * high);
    const f = this.fields[i];
    f?.lamps.push([x + f.off.x, y + f.off.y, reach, reach, r, g, b, high]);
  }

  /** The machine drives: the ground goes by, and the iron with it. */
  slide(x: number, y: number): void {
    for (const f of this.fields) {
      f.off.x += x;
      f.off.y += y;
    }
  }

  private dent(f: Field, b: Blow): void {
    if (b.deep < 0.3) return;
    const n = b.to ? 3 : 1;
    for (let i = 0; i < n; i++) f.dents.push([b.x + ((b.to?.x ?? b.x) - b.x) * (i / Math.max(1, n - 1)), b.y + ((b.to?.y ?? b.y) - b.y) * (i / Math.max(1, n - 1)), b.wide * 0.8, b.seed, -DENT * b.deep, 0, 0, 0]);
  }
  /** A blow falls into iron that lies there: it is torn open, and what was in the hole flies to the rim. */
  private burst(f: Field, blow: Blow): void {
    // In the places of the map, which lies where the ground was at the shot.
    const b = { ...blow, x: blow.x + f.off.x, y: blow.y + f.off.y, to: blow.to && { x: blow.to.x + f.off.x, y: blow.to.y + f.off.y } };
    const to = b.to ?? b;
    const reach = b.wide * 2.4;
    if (Math.max(b.x, to.x) + reach < f.box.x || Math.min(b.x, to.x) - reach > f.box.x + f.box.z || Math.max(b.y, to.y) + reach < f.box.y || Math.min(b.y, to.y) - reach > f.box.y + f.box.z) return;
    const set = { uFrom4: new THREE.Vector4(b.x, b.y, to.x, to.y), uHow: new THREE.Vector4(b.wide * (b.throws ? HOLE : b.core ? 1 : BURNS), Math.max(b.deep, 0.5 * (b.covers ?? 1)), b.throws ?? 0, b.seed), uCore: b.core ?? 0 };
    if (b.deep >= 0.3) {
      // It smoulders on in some places of the rim: heat is fed to them, and shows only where iron lies.
      const warm = (b.throws ?? 0) * (1 - smoothstep(6, 11, f.age));
      if (warm > 0) for (let i = 0; i < RIM.places; i++) {
        const a = ((i + 0.8 * hash2(i, b.seed, 201)) / RIM.places) * Math.PI * 2;
        const far = b.wide * (0.62 + 0.55 * hash2(i, b.seed, 202));
        f.rims.push({ x: b.x + Math.cos(a) * far, y: b.y + Math.sin(a) * far, wide: RIM.wide[0] + (RIM.wide[1] - RIM.wide[0]) * hash2(i, b.seed, 203), k: warm, age: 0, lasts: RIM.lasts[0] + (RIM.lasts[1] - RIM.lasts[0]) * hash2(i, b.seed, 204), seed: hash2(i, b.seed, 205) });
      }
      this.pass('burst', f.metal[1], { tM: f.metal[0].texture, uBox: f.box, ...set });
      f.metal.reverse();
      this.dent(f, b);
      this.splat('feed', f.bed, f.box, f.dents);
    }
    this.pass('bare', f.smoke[1], { tM: f.smoke[0].texture, uBox: f.air, ...set });
    f.smoke.reverse();
  }

  private work(what: () => void): void {
    const { renderer } = this;
    const was = renderer.getRenderTarget();
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    what();
    renderer.autoClear = auto;
    renderer.setRenderTarget(was);
  }
  private pass(name: keyof Melts['mats'], to: THREE.WebGLRenderTarget, set: Record<string, unknown>): void {
    const m = this.mats[name];
    for (const [k, v] of Object.entries(set)) (m.uniforms[k] as THREE.IUniform).value = v;
    this.quad.material = m;
    this.renderer.setRenderTarget(to);
    this.renderer.render(this.quad, this.cam);
    this.passes++;
  }
  private splat(name: 'feed' | 'lamp', to: THREE.WebGLRenderTarget, box: THREE.Vector3, list: Row[]): void {
    const n = Math.min(ROWS, list.length);
    if (n === 0) return;
    const m = this.mats[name];
    list.slice(0, n).forEach((r, i) => {
      this.rows[0].set(r.slice(0, 4), i * 4);
      this.rows[1].set(r.slice(4), i * 4);
    });
    this.rows.forEach((a, i) => uploadRange(a, this.ranges[i] as { start: number; count: number }, n * 4));
    (m.uniforms.uBox as THREE.IUniform).value = box;
    this.spots.geometry.instanceCount = n;
    this.spots.material = m;
    this.renderer.setRenderTarget(to);
    this.renderer.render(this.spots, this.cam);
    this.passes++;
    list.length = 0;
  }

  private readonly t = new THREE.Vector2();
  update(dt: number): void {
    this.now += dt;
    this.passes = 0;
    const { quality: q, t } = this;
    this.work(() => {
      for (const f of this.fields) {
        if (f.age >= LASTS) {
          f.feeds.length = f.gusts.length = f.lamps.length = 0;
          continue;
        }
        f.age += dt;
        for (const b of this.blows) this.burst(f, b);
        for (const e of f.rims) {
          e.age += dt;
          f.feeds.push([e.x, e.y, e.wide, e.seed, 0, 0, dt * RIM.fire * e.k * (1 - e.age / e.lasts), 0]);
        }
        f.rims = f.rims.filter((e) => e.age < e.lasts);
        this.splat('feed', f.metal[0], f.box, f.feeds);
        const steps = Math.min(MOST, Math.floor((f.owed += dt / STEP)));
        f.owed = Math.min(1, f.owed - steps);
        for (let i = 0; i < steps; i++) {
          this.pass('flow', f.metal[1], { tM: f.metal[0].texture, tB: f.bed.texture, uBox: f.box, uT: t.set(1 / METAL.size[q], STEP) });
          f.metal.reverse();
        }
        this.splat('feed', f.smoke[0], f.air, f.gusts);
        this.pass('blow', f.smoke[1], { tM: f.smoke[0].texture, tB: f.metal[0].texture, uBox: f.air, uFrom: f.box, uOff: f.off, uNow: this.now, uT: t.set(1 / AIR.smoke[q], Math.min(dt, 0.05)) });
        f.smoke.reverse();
      }
    });
    this.blows = [];
  }

  /** Cold iron goes over to the land, until only `left` of it is here. */
  private print(f: Field, left: number): void {
    if (left >= f.left) return;
    (f.prints.uniforms.uSteps as THREE.IUniform<THREE.Vector2>).value.set(f.left, left);
    f.left = left;
    const { material } = f.ground;
    f.ground.material = f.prints;
    this.soil.land.print(f.ground, { x: f.air.x + f.air.z / 2 - f.off.x, y: f.air.y + f.air.z / 2 - f.off.y, reach: f.air.z / 2 });
    f.ground.material = material;
  }

  /** What the metal shines, spread out; then the two draws are ready to be seen. */
  light(): boolean {
    let any = false;
    this.work(() => {
      for (const f of this.fields) {
        const on = f.age < LASTS;
        this.print(f, on ? Math.min(1, Math.ceil(((LASTS - f.age) / FADES) * STEPS) / STEPS) : 0);
        f.ground.visible = f.veil.visible = on;
        if (!on) continue;
        any = true;
        const [a, b, c, d] = this.soft as [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget, THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
        const px = 1 / AIR.light[this.quality];
        const wide = AIR.light[this.quality] / 176;
        this.pass('shine', a, { tM: f.metal[0].texture, uBox: f.air, uFrom: f.box });
        const blur = (from: THREE.WebGLRenderTarget, to: THREE.WebGLRenderTarget, k: number): void => {
          this.pass('spread', d, { tM: from.texture, uT: this.t.set(px * k * wide, 0) });
          this.pass('spread', to, { tM: d.texture, uT: this.t.set(0, px * k * wide) });
        };
        blur(a, a, 1);
        blur(a, b, 2.7);
        blur(b, c, 6);
        this.pass('gather', f.light, { tM: a.texture, tB: b.texture, tC: c.texture });
        this.splat('lamp', f.light, f.air, f.lamps);
        for (const m of [f.ground, f.veil]) {
          const u = m.material.uniforms as Record<'tM' | 'tS' | 'uFade' | 'uNow', THREE.IUniform>;
          u.tM.value = f.metal[0].texture;
          u.tS.value = f.smoke[0].texture;
          u.uNow.value = this.now;
          (m.material.uniforms.uAge as THREE.IUniform).value = f.age;
          u.uFade.value = m === f.ground ? f.left : Math.min(1, (LASTS - f.age) / FADES);
        }
        // Its rectangle has room to spare.
        windOn(this.mine.owner, f.air.x + AIR.span / 2 - f.off.x, f.air.y + AIR.span / 2 - f.off.y, AIR.span / 2, -1, this.blow);
        (f.veil.material.uniforms.uWindBits as THREE.IUniform).value = this.blow.bits;
      }
    });
    return any;
  }

  dispose(): void {
    this.deaf();
    for (const f of this.fields) {
      for (const t of [...f.metal, ...f.smoke, f.bed, f.light]) t.dispose();
      f.prints.dispose();
      for (const m of [f.ground, f.veil]) {
        m.removeFromParent();
        m.geometry.dispose();
        m.material.dispose();
      }
    }
    for (const t of this.soft) t.dispose();
    for (const m of Object.values(this.mats)) m.dispose();
    this.spots.geometry.dispose();
    this.plane.dispose();
  }
}
