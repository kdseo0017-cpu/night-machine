/**
 * Space in the grip of the pulse emitter. Like gl/bend.ts it only reads the finished picture from another spot: the ground itself is not
 * touched. For a blink all that is seen there is drawn together toward the middle. Then the air stands thick: the picture of the ground
 * bends in large soft waves, more so close to whatever is held, and fades out unevenly: no line, no ring and no dome tells where it ends.
 * What stands or hangs over the ground is told by its depth and stays exactly where it is, for the player aims there; those that hang high
 * have a hair of violet light along their outline. One draw call for all of it.
 */
import * as THREE from 'three';
import { GROUND_Y } from '../dims';
import { HULL_PARS, shared, sharedUniforms } from '../gl/lit';
import { CLOUD_FRAME } from '../gl/post';
import { Sprites } from '../gl/sprites';

/** Seconds until its light holds the place; in which space clenches; in which the bending snaps back. [Claude, for testing; the clenching is the order of 2026-12-26] */
export const PRESS = { flight: 0.15, draw: 0.15, falls: 0.14 };
/** How far the field goes that way, as a share of its radius: no two sides alike. */
export const edgeAt = (angle: number, seed: number): number => 0.97 + 0.055 * Math.sin(angle * 2 + seed) + 0.05 * Math.sin(angle * 3 - seed * 1.7) + 0.035 * Math.sin(angle * 7 + seed * 2.3) + 0.02 * Math.sin(angle * 13 - seed * 3.1);
/** Tiles by which it moves the picture: in the clenching, in the waves, close to a body. From how high on a thing counts as lifted. [Claude, for testing] */
const SHIFT = { draw: 0.85, waves: 0.3, body: 0.3 }, HIGH = 0.6;
/** The fold that slides along the edge of the held space: how wide, how strongly it bends (over 1 = what lies in its middle is seen turned round), how strongly it shows, and how fast its open arcs wander round (radians a second). [Claude, for testing] */
const FOLD = { wide: 0.55, bends: 1.9, light: 0.36, turns: 0.38 };
/** The map of who is held where: cells along one side, fields that have a place in it, and how much wider than the field it is. */
const MAP = { n: 64, fields: 4, wide: 1.5 };

/** Whoever hangs there: where, how wide the bending round it is, how high, and half the width of its shadow. */
export interface Held { x: number; y: number; wide: number; high: number; shade: number }
/** What lies a tile higher is seen so many tiles farther up in the picture, for the eye looks down a little aslant. */
export const ASLANT = Math.tan((10 * Math.PI) / 180);

const VERT = /* glsl */ `
  uniform float uGround;
  attribute vec4 iA; // its middle: x, height, z; its radius
  attribute vec4 iB; // seed; its place in the map; seconds; how far space is clenched
  attribute vec4 iC; // how strongly it holds (below 0 = it swings back); light on outlines; light in folds; how dark their shadows are
  varying vec2 vP; varying vec2 vX; varying vec2 vZ; varying vec4 vA; varying vec4 vB; varying vec4 vC; varying vec2 vDeep;
  void main() {
    mat4 all = projectionMatrix * viewMatrix;
    vP = position.xy * 2.0 * iA.w * ${MAP.wide.toFixed(1)};
    gl_Position = all * vec4(iA.x + vP.x, iA.y, iA.z + vP.y, 1.0);
    vX = (all * vec4(1.0, 0.0, 0.0, 0.0)).xy * 0.5; vZ = (all * vec4(0.0, 0.0, 1.0, 0.0)).xy * 0.5;
    // how deep this flat piece lies, and how high over the ground
    vDeep = vec2(gl_Position.z * 0.5 + 0.5, iA.y - uGround);
    gl_Position.z = 0.0;
    vA = iA; vB = iB; vC = iC;
  }`;

/** The height of the waves: true noise, or for the light picture a few sines. */
const FULL = /* glsl */ `
  float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float nz(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); return mix(mix(h1(i), h1(i + vec2(1.0, 0.0)), f.x), mix(h1(i + vec2(0.0, 1.0)), h1(i + vec2(1.0, 1.0)), f.x), f.y); }`;
const LEAN = /* glsl */ `
  float nz(vec2 p) { return 0.5 + 0.24 * (sin(p.x * 2.3 + 1.7 * sin(p.y * 1.1)) + sin(p.y * 2.7 + 1.3 * p.x)); }`;

const FRAG = (lean: boolean): string => /* glsl */ `
  uniform sampler2D tUnder; uniform vec2 uScreen; uniform sampler2D uDepth; uniform float uNear; uniform float uFar; uniform vec3 uSunDir; uniform float uDay; uniform sampler2D tHeld;
  ${HULL_PARS}
  varying vec2 vP; varying vec2 vX; varying vec2 vZ; varying vec4 vA; varying vec4 vB; varying vec4 vC; varying vec2 vDeep;
  // how high over the ground the picture is there
  float high(vec2 at) { return vDeep.y + (vDeep.x - textureLod(uDepth, at, 0.0).r) * (uFar - uNear) * 0.985; }
  float stands(vec2 at) { return smoothstep(0.05, 0.1, high(at)); }
  ${lean ? LEAN : FULL}
  float wave(vec2 p) { p += vec2(0.05, -0.035) * vB.z; return ${lean ? 'nz(p * 0.45 + vB.x)' : 'nz(p * 0.62 + vB.x + 0.7 * nz(p * 0.4 - vB.x)) + 0.32 * nz(p * 1.5 - vB.x)'}; }
  void main() {
    float r = length(vP), R = vA.w, a = atan(vP.y, vP.x), hold = vC.x; vec2 way = vP / max(r, 1e-3), push = vec2(0.0), here = gl_FragCoord.xy / uScreen;
    float out1 = smoothstep(0.1, 0.6, nmBeside(vA.xz + vP)), own = nz(vec2(cos(a), sin(a)) * 1.6 + vB.x);
    vec4 held = texture2D(tHeld, vec2((clamp(vP.x / (R * ${(MAP.wide * 2).toFixed(1)}) + 0.5, 0.012, 0.988) + vB.y) / ${MAP.fields.toFixed(1)}, vP.y / (R * ${(MAP.wide * 2).toFixed(1)}) + 0.5));
    vec3 glow = vec3(0.0); float shade = 0.0, free = 0.0;
    // it thins out over more than a tile, farther on some sides than on others
    float inside = smoothstep(1.24, 0.6, r / R + 0.5 * (own - 0.5)) * out1;
    // space clenches: all is drawn toward the middle in uneven folds, bodies as well
    if (vB.w > 0.004) { float x = clamp(r / (R * 1.4), 0.0, 1.0); push -= way * ${SHIFT.draw.toFixed(2)} * vB.w * sin(3.1416 * pow(x, 0.8)) * (0.55 + 0.9 * own) * out1; free = 1.0; shade -= 0.35 * vB.w * inside; }
    if (abs(hold) > 0.004) {
      float e = 0.12, w0 = wave(vP), away = smoothstep(0.9, 2.4, nmBeside(vA.xz + vP)); inside *= away; vec2 slope = vec2(wave(vP + vec2(e, 0.0)) - w0, wave(vP + vec2(0.0, e)) - w0) / e;
      push += slope * ${SHIFT.waves.toFixed(2)} * inside * hold;
      float close = 0.0;
      ${lean ? '' : `push += (held.rg * 255.0 - 128.0) / 127.0 * ${SHIFT.body.toFixed(2)} * hold * away; close = held.b;`}
      // where the held space ends the air lies in a fold, as the edge of a thick lens: open arcs, never a ring, that slide slowly over the ground
      float turn = a - vB.z * ${FOLD.turns.toFixed(2)}, far = r / R + 0.55 * (nz(vP * 0.42 + vB.x + vB.z * vec2(0.3, -0.21)) - 0.5), arc = smoothstep(0.44, 0.6, nz(vec2(cos(turn), sin(turn)) * 1.25 + vB.x * 1.9 + vB.z * 0.1));
      float s = (far - 0.96) * R / ${FOLD.wide.toFixed(2)}, bell = exp(-s * s), fold = arc * away * out1 * min(abs(hold), 1.25);
      push += way * ${(FOLD.wide * FOLD.bends).toFixed(3)} * s * bell * fold;
      if (vC.z > 0.0) {
        // the folds of the air: one flank a little lighter, the other darker, and a breath of violet along some of their backs
        vec2 sky = normalize(mix(vec2(-0.5, -0.86), uSunDir.xz + 1e-3, uDay));
        shade += (-2.0 * s * bell * dot(way, sky) * ${FOLD.light.toFixed(2)} + 0.16 * bell * bell * bell * bell) * fold * min(vC.z, 1.0) * uDay;
        glow += vec3(0.42, 0.3, 1.0) * bell * bell * fold * vC.z * mix(0.009, 0.016, uDay);
        float back = 1.0 - abs(w0 - 0.66) * 5.0, some = smoothstep(0.45, 0.75, nz(vP * 0.8 + vB.x * 3.0));
        shade += dot(slope, sky) * mix(0.0, 0.2, uDay) * inside * hold * vC.z;
        glow += vec3(0.42, 0.3, 1.0) * (smoothstep(0.0, 1.0, back) * some * (0.15 + 1.1 * min(close, 1.0)) + 0.3 * close * close) * inside * max(hold, 0.0) * vC.z * mix(0.03, 0.02, uDay);
      }
    }
    vec2 from = here - vX * push.x - vZ * push.y;
    float up = high(here), still = free > 0.5 ? 0.0 : smoothstep(0.05, 0.1, up), rim = 0.0;
    if (still > 0.5) from = here;
    ${lean ? '' : `else if (free < 0.5) {
      // close to where a thing stands in the way the bending lets go softly
      vec2 x = vX * 0.16, z = vZ * 0.16; float way1 = stands(from + x) + stands(from - x) + stands(from + z) + stands(from - z);
      from = mix(from, here, smoothstep(0.0, 2.6, way1)); if (stands(from) > 0.5) from = here;
    }`}
    ${lean ? 'else if (free < 0.5 && stands(from) > 0.5) from = here;' : ''}
    if (vC.y * hold > 0.01 && up > ${HIGH.toFixed(2)} && held.b > 0.03) {
      // a hair of light where whatever hangs high turns away from the eye, on the one side from which the light of the folds falls: beside it the picture is much lower
      vec2 n = vec2(0.0), q; float drop;
      ${[[1, 0], [-1, 0], [0, 1], [0, -1], ...(lean ? [] : [[0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]])].map(([x, z]) => `q = vec2(${(x as number).toFixed(1)}, ${(z as number).toFixed(1)}); ${(lean ? [0.05] : [0.035, 0.085]).map((d) => `drop = smoothstep(0.12, 0.4, up - high(here + (vX * q.x + vZ * q.y) * ${d})); n += q * drop;`).join(' ')}`).join('\n      ')}
      float some = nz(vP * 1.7 + vB.x), side = dot(n, normalize(vec2(-0.62, -0.78) + (some - 0.5) * vec2(1.4, -1.1))) / ${lean ? '1.6' : '4.2'};
      rim = smoothstep(0.12, 1.0, side) * (0.25 + 0.95 * smoothstep(0.3, 0.7, nz(vP * 3.7 - vB.x)));
      // by night a trace of the same light lies on those of its faces that look that way, so that it has a body
      vec2 lies = clamp(vec2(high(here + vX * 0.03), high(here + vZ * 0.03)) - up, -0.09, 0.09) / 0.03;
      rim = (rim + (1.0 - uDay) * 0.075 * smoothstep(-0.2, 1.6, dot(lies, vec2(0.62, 0.78)))) * smoothstep(0.03, 0.2, held.b);
    }
    vec3 c = texture2D(tUnder, from).rgb;
    // the soft shadows of those that hang there: on the ground only, and hardly bent, or nobody would know whose each is
    vec2 on = (vP - push * 0.25) / (R * ${(MAP.wide * 2).toFixed(1)}) + 0.5;
    if (free < 0.5) c *= mix(vec3(1.0), vec3(0.1, 0.08, 0.095), texture2D(tHeld, vec2((clamp(on.x, 0.012, 0.988) + vB.y) / ${MAP.fields.toFixed(1)}, on.y)).a * vC.w * (1.0 - still) * out1);
    c = c * max(1.0 + shade * (1.0 - still), 0.05) + glow * (1.0 - still) + vec3(0.5, 0.36, 1.0) * rim * vC.y * max(hold, 0.0) * mix(0.75, 0.5, uDay);
    gl_FragColor = vec4(c, smoothstep(${MAP.wide.toFixed(1)}, ${(MAP.wide - 0.12).toFixed(2)}, r / R));
  }`;

export class Press {
  private readonly pool: Sprites;
  private readonly day = { value: 0 };
  private readonly map: THREE.DataTexture;
  private readonly sums = new Float32Array(MAP.n * MAP.n * 4);
  private used1 = 0;

  /** `over` = what is laid over the finished picture (`Stage.over`). */
  constructor(over: THREE.Scene, private readonly lean: boolean) {
    this.map = new THREE.DataTexture(new Uint8Array(MAP.n * MAP.n * MAP.fields * 4).fill(128), MAP.n * MAP.fields, MAP.n);
    this.map.magFilter = this.map.minFilter = THREE.LinearFilter;
    this.map.needsUpdate = true;
    const material = new THREE.ShaderMaterial({
      name: 'press', uniforms: { ...sharedUniforms('uHull', 'uSunDir'), tUnder: CLOUD_FRAME.tUnder, uScreen: CLOUD_FRAME.uScreen, uDepth: CLOUD_FRAME.uDepth, uNear: CLOUD_FRAME.uNear, uFar: CLOUD_FRAME.uFar, uGround: { value: GROUND_Y }, uDay: this.day, tHeld: { value: this.map } },
      vertexShader: VERT, fragmentShader: FRAG(lean),
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    });
    this.pool = new Sprites(over, 'press', material, 24, -1);
  }
  begin(sun: number): void {
    this.day.value = sun;
    this.used1 = 0;
    this.pool.begin();
  }
  /** Space over a place: `clench` and `hold` = 0-1; `rim`, `folds` = how much light lies on outlines and in the folds; `held` = who hangs in it; `away` = how far off its shadow lies for each tile of its height. */
  grip(x: number, h: number, y: number, radius: number, seed: number, seconds: number, clench: number, hold: number, rim: number, folds: number, held: readonly Held[], away: number): void {
    if (clench < 0.004 && Math.abs(hold) < 0.004) return;
    const place = this.used1++ % MAP.fields;
    this.chart(place, x, y, radius, held, away);
    this.pool.put(x, h, y, radius, seed, place, seconds, clench, hold, rim, folds, this.day.value);
  }
  /** Writes down who hangs where, as a slope toward each and how near one is: the picture bends more there. */
  private chart(place: number, x: number, y: number, radius: number, held: readonly Held[], away: number): void {
    const { n, fields, wide } = MAP, { sums } = this, cell = (radius * wide * 2) / n, data = this.map.image.data as Uint8Array;
    sums.fill(0);
    for (const q of held) {
      const [cx, cy] = [(q.x - x) / cell + n / 2 - 0.5, (q.y - y) / cell + n / 2 - 0.5], far = (q.wide * 2.2) / cell;
      for (let j = Math.max(1, Math.ceil(cy - far)); j <= Math.min(n - 2, cy + far); j++) for (let i = Math.max(1, Math.ceil(cx - far)); i <= Math.min(n - 2, cx + far); i++) {
        const [dx, dy] = [((cx - i) * cell) / q.wide, ((cy - j) * cell) / q.wide], k = Math.exp(-(dx * dx + dy * dy) * 1.1), at = (j * n + i) * 4;
        sums[at] = (sums[at] as number) + dx * k * 1.9;
        sums[at + 1] = (sums[at + 1] as number) + dy * k * 1.9;
        sums[at + 2] = (sums[at + 2] as number) + k;
      }
    }
    // The shadows, soft all round; the higher a thing hangs the smaller and the paler. They lie on the side away from the sun.
    const { x: sx, z: sz } = shared.uSunDir.value, flat = Math.max(0.01, Math.hypot(sx, sz));
    for (const q of held) {
      const [cx, cy] = [(q.x - (sx / flat) * away * q.high - x) / cell + n / 2 - 0.5, (q.y - ASLANT * q.high - (sz / flat) * away * q.high - y) / cell + n / 2 - 0.5], wide1 = (q.shade * (1.12 - 0.1 * q.high)) / cell, k = Math.min(1, q.high * 2) * (0.98 - 0.1 * q.high);
      for (let j = Math.max(1, Math.ceil(cy - wide1)); j <= Math.min(n - 2, cy + wide1); j++) for (let i = Math.max(1, Math.ceil(cx - wide1)); i <= Math.min(n - 2, cx + wide1); i++) {
        const at = (j * n + i) * 4 + 3, d = Math.hypot(cx - i, cy - j) / wide1, dark = k * Math.min(1, Math.max(0, (1 - d) * 2.6));
        sums[at] = Math.max(sums[at] as number, dark);
      }
    }
    const byte = (v: number): number => Math.round(128 + 127 * Math.max(-1, Math.min(1, v)));
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const at = (j * n + i) * 4, to = (j * n * fields + place * n + i) * 4;
      data[to] = byte(sums[at] as number);
      data[to + 1] = byte(sums[at + 1] as number);
      data[to + 2] = Math.min(255, Math.round((sums[at + 2] as number) * 255));
      data[to + 3] = Math.round((sums[at + 3] as number) * 255);
    }
    this.map.needsUpdate = true;
  }
  get mesh(): THREE.Object3D {
    return this.pool.mesh;
  }
  end(): void {
    this.pool.end();
  }
  get used(): boolean {
    return this.pool.count > 0;
  }
  dispose(): void {
    this.map.dispose();
    this.pool.dispose();
  }
}
