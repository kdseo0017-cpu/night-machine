/**
 * Draws the baked fire and smoke of a blast with the lights that are on right now.
 *
 * One rectangle per cloud, but not a flat board: every pixel knows how high the smoke under it stands, so it finds its
 * own place in the world, asks every lamp, flash and searchlight how strongly and from which side they reach that place,
 * and mixes the six baked light maps accordingly. What stands higher than the smoke is drawn in front of it, softly.
 * Between two baked moments every pixel is carried along by the baked motion from both sides and then mixed.
 */
import * as THREE from 'three';
import { TILT } from '../dims';
import { smoothstep } from '../noise';
import { moment, type At, type Bake, type Moment } from './baked';
import { HULL_PARS, LIGHT_PARS, MAX_CONE, MAX_FLASH, sharedUniforms } from './lit';
import { CLOUD_FRAME } from './post';

const A = (TILT * Math.PI) / 180;

/** The colour of a glowing body (linear, luminance 1); h = 1 is white-hot. */
export const HEAT = /* glsl */ `
vec3 nmHeat(float h) {
  float T = 700.0 + 2350.0 * h;
  vec3 c = exp(-14388.0 / (vec3(0.61, 0.545, 0.465) * T) + 14388.0 / (0.61 * T)) * vec3(1.0, 0.93, 0.95);
  c.gb += c.r * vec2(0.055, 0.012); // glowing soot films as orange, not as signal red
  return c / dot(c, vec3(0.2126, 0.7152, 0.0722));
}`;

/** Light that arrives at a point, sorted by the side it comes from: east (+x), west, above, below, south (+z), north. */
const SIDES = /* glsl */ `
uniform float uSelf;
vec3 nmE, nmW, nmS, nmN, nmA, nmB;
void nmAdd(vec3 dir, vec3 col) {
  vec3 q = dir * dir;
  if (dir.x > 0.0) nmE += col * q.x; else nmW += col * q.x;
  if (dir.y > 0.0) nmA += col * q.y; else nmB += col * q.y;
  if (dir.z > 0.0) nmS += col * q.z; else nmN += col * q.z;
}
void nmGather(vec3 p) {
  nmE = nmW = nmS = nmN = uAmbient * 0.4; nmA = uAmbient * 0.9; nmB = uAmbient * 0.15;
  nmAdd(uSunDir, uSunCol);
  for (int i = 0; i < ${MAX_FLASH}; i++) {
    if (i >= uFlashN) break;
    if (i == uOwn) continue; // the fire's own light on its own smoke is baked
    vec3 v = uFlashPos[i].xyz - p; float d = max(length(v), 0.35);
    nmAdd(v / d, uFlashCol[i] * nmFlashAtt(d, uFlashPos[i].w));
  }
  for (int i = 0; i < ${MAX_CONE}; i++) {
    if (i >= uConeN || uSelf > 0.0) break; // beside such a light no searchlight is seen
    vec3 toL; float a = nmConeSoft(p, i, toL);
    nmAdd(toL, uConeCol[i].rgb * a);
  }
}`;

const VERT = /* glsl */ `
  uniform vec3 uOrigin; uniform vec4 uBox; uniform vec2 uScale; // box: x0, v0, width, height on the picture, in tiles of the bake
  uniform vec3 uCamRight; uniform vec3 uCamUp;
  varying vec2 vP;
  void main() {
    vP = uBox.xy + (position.xy + 0.5) * uBox.zw;
    gl_Position = projectionMatrix * viewMatrix * vec4(uOrigin + (uCamRight * vP.x * uScale.y - uCamUp * vP.y) * uScale.x, 1.0);
    gl_Position.z = 0.0;
  }`;

/** How much of a monster's eyes the smoke lets through: whoever walks in it must still be seen. */
const BLAST_EYES = '0.8';
const FRAG = /* glsl */ `
  precision highp sampler2DArray;
  uniform sampler2DArray tA; uniform sampler2DArray tB; uniform sampler2DArray tAux; uniform sampler2DArray tHeat;
  uniform vec4 uWinA; uniform vec4 uWinB; // window of each moment: centre, size, layer
  uniform float uAspect; uniform vec2 uScale; // tiles per tile of the bake, -1 = mirrored
  uniform float uToe; uniform vec4 uMix; // share of the second moment, seconds between the two, fire gain, heat shift
  uniform vec3 uOrigin; uniform vec3 uSoot; uniform vec3 uPale; uniform float uFade; uniform float uInner; uniform float uAfter; uniform float uOutside;
  uniform vec3 uAmbient; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform int uOwn;
  uniform sampler2D tUnder; uniform sampler2D uDepth; uniform vec2 uScreen; uniform float uNear; uniform float uFar; uniform vec3 uCamPos; uniform vec3 uCamFwd;
  ${HULL_PARS}
  ${LIGHT_PARS}
  ${SIDES}
  ${HEAT}
  varying vec2 vP;
  const float SN = ${Math.sin(A).toFixed(6)};
  uniform float uLean; uniform float uTall; uniform float uAge; uniform float uWhite; uniform float uSplit; uniform float uBreath; uniform float uFoot; uniform float uRoom;
  vec2 move(vec2 e) { vec2 v = e * 2.0 - 1.0; return v * abs(v) * 30.0; }
  void read(vec4 win, vec2 p, float dt, out vec4 a, out vec4 b, out vec4 x, out vec2 h) {
    vec2 sz = win.z * vec2(1.0, uAspect), uv = (p - win.xy) / sz + 0.5;
    vec2 m = move(texture(tAux, vec3(uv, win.w)).xy);
    uv = (p - m * dt - win.xy) / sz + 0.5;
    vec3 q = vec3(uv, win.w);
    a = texture(tA, q); b = texture(tB, q); x = texture(tAux, q); h = texture(tHeat, q).rg; h = vec2(h.r * 1.25, h.g * h.g * 4.0);
    vec2 e = step(vec2(0.0), uv) * step(uv, vec2(1.0)); float in01 = e.x * e.y;
    a *= in01; b *= in01;
    // stored values -> light: the maps hold square roots, the fire a logarithm
    a *= a; b.xy *= b.xy;
    b.w = (exp2(b.w * 8.588715) - 1.0) / 6.0;
  }
  float fireAt(vec2 p) {
    vec2 a = (p - uWinA.xy) / (uWinA.z * vec2(1.0, uAspect)) + 0.5, b = (p - uWinB.xy) / (uWinB.z * vec2(1.0, uAspect)) + 0.5;
    return (exp2(mix(texture(tB, vec3(a, uWinA.w)).a, texture(tB, vec3(b, uWinB.w)).a, uMix.x) * 8.588715) - 1.0) / 6.0;
  }
  float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float nz(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
  void main() {
    vec2 p = vP; float f = uMix.x;
    if (uWhite > 0.0) p.x *= 1.0 + 0.07 * (nz(vec2(uAge * 7.0, 3.0 + p.y * 0.2 + uAge * 5.0)) - 0.5) * exp(-p.x * p.x / 9.0) * smoothstep(0.0, -3.0, p.y);
    vec2 still = p;
    // every blow drives the vapour round the foot outward, and it falls back
    if (uWhite > 0.0) { float r = length(p) * (1.0 + 0.3 * (nz(p * 0.6 + 7.0) - 0.5)); p *= 1.0 - 0.17 * uBreath * smoothstep(2.0, 4.0, r) * smoothstep(-6.0, -2.0, p.y); }
    vec4 a0, b0, x0, a1, b1, x1; vec2 h0, h1;
    read(uWinA, p, f * uMix.y + uAfter, a0, b0, x0, h0);
    read(uWinB, p, (f - 1.0) * uMix.y, a1, b1, x1, h1);
    vec4 A = mix(a0, a1, f), B = mix(b0, b1, f), X = mix(x0, x1, f);
    float fire0 = b0.w * (1.0 - f), fire1 = b1.w * f, fire = fire0 + fire1;
    float heat = (h0.x * fire0 + h1.x * fire1) / max(fire, 1e-5);
    float alpha = B.z, dusty = mix(x0.w * b0.z, x1.w * b1.z, f) / max(alpha, 1e-3);
    if (alpha < 0.002 && fire < 0.002) discard;
    // where this bit of smoke is
    float tall = X.z * uTall;
    vec3 P = uOrigin + vec3(p.x * uScale.y, tall, (p.y + tall * uLean) / SN) * uScale.x;
    tall *= uScale.x;
    float near = dot(P - uCamPos, uCamFwd), scene = uNear + texture2D(uDepth, gl_FragCoord.xy / uScreen).r * (uFar - uNear);
    float seen = smoothstep(-0.12, 0.3, (scene - near) / (tall + 0.15));
    nmGather(P);
    // the light that stands in the middle of it: from the nearest place on it, and from higher up
    float own = 0.0; if (uSelf > 0.0) {
      vec3 v = vec3(uOrigin.x, P.y + 1.0, uOrigin.z) - P; float d = max(length(v), 0.6);
      nmAdd(v / d, vec3(uSelf * 1.5 / (0.35 + 0.24 * d * d)));
      // where it strikes it is brightest
      v = vec3(uOrigin.x, uOrigin.y + 0.7, uOrigin.z) - P; d = max(length(v), 0.6);
      nmAdd(v / d, vec3(uSelf * 8.0 / (0.9 + 0.2 * d * d)));
      own = uSelf * 0.34 / (1.0 + 0.05 * d * d);
    }
    if (uScale.y < 0.0) { vec3 s = nmE; nmE = nmW; nmW = s; }
    // light from below: what the ground under the smoke sends up, read from the finished picture
    vec2 su = gl_FragCoord.xy / uScreen; vec3 un = vec3(0.0);
    for (int i = 0; i < 4; i++) { float a = float(i) * 1.5708; un += min(texture2D(tUnder, su + vec2(cos(a), sin(a) * 1.7778) * 0.014).rgb, vec3(1.5)); }
    if (uSelf > 0.0) un = vec3(dot(un, vec3(0.3, 0.59, 0.11)));
    nmB += un * (0.25 * 2.2);
    vec3 lit = nmE * A.x + nmW * A.y + nmS * A.z + nmN * A.w + nmA * B.x + nmB * B.y;
    // so much light finds its way through white vapour that its far side is a cold grey and never black
    lit += own * alpha * (0.45 + 0.55 * clamp(B.x + B.y, 0.0, 1.0)) * vec3(0.84, 0.93, 1.1);
    if (uFoot > 0.0) {
      // Once the light is gone it hangs there as grey vapour that the melt only tinges: strongly coloured plumes would be flames.
      float gone = smoothstep(4.98, 5.06, uAge);
      lit = mix(lit, vec3(dot(lit, vec3(0.3, 0.59, 0.11))) * vec3(1.05, 1.0, 0.95), 0.72 * gone);
    }
    vec3 c = mix(uSoot, uPale, clamp(dusty, 0.0, 1.0)) * lit * 0.31831;
    float al = alpha, veil = smoothstep(0.004, 0.035, alpha);
    // white vapour: the thin parts let the ground through, the thick ones are the whiter for it
    if (uWhite > 0.0) { veil *= mix(0.14, 1.0, smoothstep(0.08, 0.92, alpha)); c *= 0.62 + 1.0 * smoothstep(0.6, 0.98, alpha); }
    al *= veil; c *= veil; // the last steps of the stored numbers would show as thin outlines
    // the fire gets the toe of a film: the hottest parts stay white, what the soot half hides falls back to orange and
    // dark, so the billows keep their shape inside the glare
    float show = fire * fire / (fire + uToe + 1e-4);
    if (uWhite > 0.0) {
      // a light without any colour; only where the hot air bends at its edge is it split, by a hair
      float w = 0.1 * uSplit * (0.6 + 0.8 * fract(sin(floor(p.y * 5.0) * 12.99) * 43758.5));
      float mid = fireAt(p) + 0.4;
      float side = p.x < 0.0 ? -w : w; vec3 f3 = fire * clamp(vec3(fireAt(p - vec2(side, 0.0)) + 0.4, mid, fireAt(p + vec2(side, 0.0)) + 0.4) / mid, 0.7, 1.35);
      // the first moment is a burst, torn into tongues
      if (uAge < 0.7) { float r = length(p), a = atan(p.y, p.x), n = nz(vec2(a * 1.6 + 20.0, r * 0.7 - uAge * 12.0)) * 0.45 + nz(p * 1.5 * (1.0 - 0.6 * uAge) + 40.0) * 0.35 + nz(p * 3.7 + 9.0 - uAge * 5.0) * 0.2; float torn = mix(1.0, smoothstep(0.2, 0.8, n + 0.4 * (1.2 - r)), smoothstep(0.7, 0.35, uAge) * smoothstep(-3.5, -1.0, p.y)); f3 *= torn; c *= 0.75 + 0.25 * torn; }
      // when the light goes, all of it goes at once
      float burns = smoothstep(5.04, 5.0, uAge); f3 *= burns;
      // the light comes slantwise from somewhere else and burns in the ground itself: here is only the vapour of it
      float low = 1.0 - step(1e-3, uFoot); f3 *= low;
      vec3 s3 = f3 * f3 / (f3 + uToe) * uMix.z;
      // It wells up out of the ground on a broad foot, narrows as it climbs, and is lost in the dark. Solid white only low down and in its heart;
      // toward its edge it is torn into strands of unequal width with dark between them, which climb faster the higher they are.
      float up = max(0.0, -p.y), late = smoothstep(1.0, 4.8, uAge), wide = mix(2.6, 1.45, smoothstep(0.0, 6.5, up)) * (1.0 - 0.2 * late), e0 = abs(p.x) / wide, core = smoothstep(1.4, 0.95, e0) * smoothstep(2.4, 0.9, p.y) * burns * low;
      float y = 8.0 * log(1.0 + up / 4.0) - max(0.0, p.y) - uAge * 15.0, x = p.x / wide * 1.9 + 0.1 * sin(y * 0.5) + 0.55 * (nz(vec2(p.x * 0.8 + 3.0, y * 0.2)) - 0.5);
      float broad = nz(vec2(x * 1.3 + 17.0, y * 0.09)), mid1 = nz(vec2(x * 3.4 + 9.0, y * 0.16)), thin1 = nz(vec2(x * 8.5, y * 0.3)), knot = nz(vec2(x * 1.1 + 31.0, y * 0.42));
      float strand = broad * 0.45 + mid1 * 0.33 + thin1 * 0.22 + 0.3 * (knot - 0.5), high = smoothstep(0.5, 5.0, up), need = mix(0.3, 0.62, smoothstep(0.1, 1.05, e0)) * mix(0.45, 1.0, high);
      float there = smoothstep(need - 0.07, need + 0.13, strand), foot = 1.0 - high;
      vec3 body = (1.0 - exp(-s3 * 1.8)) * (0.1 + 0.75 * foot * smoothstep(1.1, 0.5, e0) + there * (0.6 + 0.35 * foot + (0.5 + 0.5 * late) * smoothstep(0.7, 0.0, e0)) * (0.7 + 0.6 * strand));
      if (uFoot <= 0.0) c *= 1.0 - 0.72 * smoothstep(1.0, 5.0, up) * (1.0 - core) * burns;
      c = mix(c + min(s3, vec3(1.2)) * 0.3 * there, c * (1.0 - 0.8 * min(1.0, s3.g)) + body, core);
      // the prism: where the light runs out into the air it is split, red outside and blue within; and once more, in pieces, in the thin haze round the foot
      float l = dot(c, vec3(0.3, 0.59, 0.11)), e = s3.g, thin = 1.0 - smoothstep(0.75, 1.1, l);
      float red = smoothstep(0.015, 0.06, e) * smoothstep(0.24, 0.1, e), blue = smoothstep(0.14, 0.3, e) * smoothstep(0.85, 0.45, e);
      float here = smoothstep(0.25, 0.65, nz(vec2(p.x * 0.8 + 3.0, p.y * 0.45 + uAge * 6.0))); red *= here; blue *= here; // now here, now there, never a drawn line
      vec2 o = vec2(p.x, p.y + 0.6) * vec2(1.0, 1.08); float far = length(o) - 4.3 - 0.5 * (nz(o * 0.6 + uAge * 0.4) - 0.5), some = smoothstep(0.46, 0.74, nz(vec2(atan(o.y, o.x) * 1.9 + 5.0, uAge * 0.7))) * smoothstep(0.1, 0.4, alpha) * smoothstep(0.3, 1.0, uAge) * smoothstep(5.0, 4.9, uAge);
      some *= low; red += some * exp(-pow((far - 0.13) / 0.09, 2.0)); blue += some * exp(-pow((far + 0.11) / 0.1, 2.0));
      c += l * thin * uSplit * (red * vec3(0.3, -0.05, -0.2) + blue * vec3(-0.2, 0.0, 0.3));
    } else c += nmHeat(clamp(heat + uMix.w + clamp(0.05 * log2((fire + 0.02) / 4.0), -0.2, 0.06), 0.0, 1.05)) * show * uMix.z;
    // the smoke lit from within: what the soot let through
    c += (uWhite > 0.0 ? vec3(1.0) : nmHeat(clamp(heat * 0.92 + uMix.w, 0.3, 0.8))) * mix(h0.y, h1.y, f) * uInner * uMix.z * al * (0.25 + 1.5 * B.y / max(alpha, 0.05));
    // nothing from outside hangs over the base
    float beside = smoothstep(-0.05, 0.3, nmBeside(P.xz));
    // So much vapour stands so high that its true place says nothing: what counts is where it is seen. It runs out softly over the edge, the farther the higher it is.
    if (uFoot > 0.0) beside = smoothstep(-0.05 - min(2.5, 0.35 * tall), 0.3, nmBeside(uOrigin.xz + vec2(p.x * uScale.y, p.y / SN) * uScale.x));
    float k = seen * uFade * mix(1.0, beside, uOutside);
    // where only its foot burns the vapour stays low, and climbs once the light is gone
    if (uFoot > 0.0) k *= smoothstep(-1.75, 1.75, p.y + min(4.7 + 6.5 * max(0.0, uAge - 5.0), uRoom) + 1.6 * (nz(p * 0.6 + 4.0) - 0.5));
    // and while the light burns it is a thin veil: open over the core, in rags round it, and thinnest farther out, where the ground has to be seen
    if (uFoot > 0.0) { float r = length(still) * uScale.x + 1.6 * (nz(still * 0.7 + vec2(3.0, uAge * 0.7)) - 0.5); k *= mix(uFoot * mix(0.12, 1.0, smoothstep(2.4, 4.4, r)) * mix(1.0, 0.45, smoothstep(4.2, 8.0, r)) * mix(0.4, 1.0, smoothstep(0.4, 2.0, uAge)), 1.0, smoothstep(5.0, 6.1, uAge)); }
    // red eyes glow through it
    vec3 behind = texture2D(tUnder, su).rgb;
    k *= 1.0 - (1.0 - uWhite) * ${BLAST_EYES} * smoothstep(0.25, 1.0, behind.r) * smoothstep(0.45, 0.2, behind.g / max(behind.r, 1e-3));
    gl_FragColor = vec4(c * k, al * k);
  }`;

/** Look numbers of a shell's blast. The fire is less than a quarter as wide as the big one of round 7, and much quicker. */
export const BLAST = {
  /** Tiles per tile of the simulation, and the simulation's second in which the fire starts. */
  scale: 0.2, ignite: 0.9,
  /** How much faster than the simulation it runs: this much once the smoke rolls, twice as fast at first, for about `rush` seconds. */
  pace: 1.1, rush: 0.5,
  /** Seconds in which the fire goes out: what is left is the heavy black smoke. */
  burn: [0.32, 1.05] as const,
  /** Brightness of the fire; how much its dim parts are held back, early and late. */
  fire: 0.55, toe: [2.6, 0.25] as const, inner: 0.5,
  /** Seconds after the fire at which the smoke starts to thin out, and how long that takes. */
  thin: 1.3, over: 1.3,
  /** With flashes reduced: a dim fire would turn deep red, so it burns yellower instead. */
  calm: { fire: 0.17, shift: 0.14 },
};

/** How far the simulation has come after `age` seconds, from the start of the fire. */
const elapsed = (age: number): number => BLAST.pace * (age + BLAST.rush * (1 - Math.exp(-age / BLAST.rush)));
const burning = (age: number): number => 1 - smoothstep(BLAST.burn[0], BLAST.burn[1], age);

export class Cloud {
  private readonly U;
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly at: At = { a: 0, b: 0, f: 0, dt: 1 };

  constructor(scene: THREE.Scene, order: number, private readonly bake: Bake, kind?: Cloud) {
    const own = <T>(value: T): { value: T } => ({ value });
    this.U = {
      ...sharedUniforms('uFlashN', 'uGlowN', 'uFlashPos', 'uFlashCol', 'uConeN', 'uConeApex', 'uConeAxis', 'uConeCol', 'uConeDecay', 'uConeLow', 'uAmbient', 'uSunDir', 'uSunCol', 'uCamRight', 'uCamUp', 'uCamFwd', 'uHull'),
      ...CLOUD_FRAME,
      tA: own(bake.stacks.a), tB: own(bake.stacks.b), tAux: own(bake.stacks.aux), tHeat: own(bake.stacks.heat),
      uAspect: own(bake.aspect), uWinA: own(new THREE.Vector4()), uWinB: own(new THREE.Vector4()), uMix: own(new THREE.Vector4()), uBox: own(new THREE.Vector4()),
      uOrigin: own(new THREE.Vector3()), uScale: own(new THREE.Vector2(1, 1)), uSoot: own(new THREE.Vector3(0.06, 0.056, 0.053)), uPale: own(new THREE.Vector3(0.29, 0.25, 0.2)),
      uFade: own(1), uAfter: own(0), uToe: own(0), uInner: own(0), uOutside: own(1), uOwn: own(-1), uLean: own(bake.lean ?? Math.cos(A)), uTall: own(bake.tall ?? 16), uAge: own(0), uWhite: own(0), uSplit: own(0), uBreath: own(0), uSelf: own(0), uFoot: own(0), uRoom: own(1e3),
    };
    const material = new THREE.ShaderMaterial({ name: 'cloud', uniforms: this.U, vertexShader: VERT, fragmentShader: FRAG, transparent: true, side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    this.mesh = new THREE.Mesh(kind?.mesh.geometry ?? new THREE.PlaneGeometry(1, 1), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  hide(): void {
    this.mesh.visible = false;
  }
  /** 0-1: how far what surrounds the white light is driven outward just now. */
  set breath(k: number) {
    this.U.uBreath.value = k;
  }

  /** Tiles up the picture that a low white cloud may climb: a base that lies there stays free. */
  set room(tiles: number) {
    this.U.uRoom.value = tiles / this.U.uScale.value.x;
  }

  /** The blast as it is `age` seconds after it began. `own` = place of its lamp in the shared lights; `seed` turns and sizes it. */
  show(x: number, y: number, z: number, outside: boolean, age: number, seed: number, own: number, calm: boolean): boolean {
    const { U } = this;
    const s = elapsed(age);
    const fade = 1 - smoothstep(BLAST.thin, BLAST.thin + BLAST.over, age);
    this.mesh.visible = fade > 0.003;
    if (!this.mesh.visible) return false;
    const t = s + BLAST.ignite;
    const fire = BLAST.fire * burning(age) * (calm ? BLAST.calm.fire * smoothstep(0, 0.5, s) : 1) * evenness(this.bake, t);
    U.uToe.value = BLAST.toe[0] + (BLAST.toe[1] - BLAST.toe[0]) * smoothstep(0.9, 2.6, s);
    U.uInner.value = BLAST.inner * smoothstep(0.7, 1.9, s);
    this.put(x, y, z, outside, t, BLAST.scale * (0.92 + 0.2 * seed), seed > 0.5, fire, calm ? BLAST.calm.shift : 0, fade, own);
    return true;
  }

  /** Another bake, moment by moment: `t` = its second, `fire` and `inner` = how bright its fire and the light inside its smoke are. Its light has no colour, `split` = tiles by which it is torn into colours at its edge, `self` = how strongly it lights its own smoke; that is pale rock vapour. `foot` = 0: a column climbs out of it; else the light burns in the ground, and of its vapour only this share is seen as long as it does. */
  play(x: number, y: number, z: number, t: number, scale: number, fire: number, inner: number, split: number, self: number, fade: number, foot = 0): void {
    this.mesh.visible = fade > 0.003;
    if (!this.mesh.visible) return;
    this.U.uFoot.value = foot;
    this.U.uToe.value = 9;
    this.U.uSplit.value = split;
    this.U.uSelf.value = Math.max(self, 1e-4); // above 0: no searchlight is drawn in it
    this.U.uInner.value = inner;
    this.U.uWhite.value = 1;
    this.U.uAge.value = t;
    this.U.uSoot.value.set(0.34, 0.34, 0.335);
    this.U.uPale.value.set(0.42, 0.415, 0.405);
    this.put(x, y, z, true, t, scale, false, fire, 0, fade, -1);
  }

  private put(x: number, y: number, z: number, outside: boolean, t: number, scale: number, mirrored: boolean, fire: number, shift: number, fade: number, own: number): void {
    const { U } = this;
    const { frames } = this.bake;
    const M = moment(this.at, frames, t);
    const a = frames[M.a] as Moment;
    const b = frames[M.b] as Moment;
    U.uOrigin.value.set(x, y, z);
    U.uOutside.value = outside ? 1 : 0;
    U.uScale.value.set(scale, mirrored ? -1 : 1);
    U.uWinA.value.set(a.cx, a.cv, a.size, M.a);
    U.uWinB.value.set(b.cx, b.cv, b.size, M.b);
    U.uMix.value.set(M.f, M.dt, fire, shift);
    const over = Math.max(0, t - (frames[frames.length - 1] as Moment).t);
    U.uAfter.value = over > 0 ? 1.2 * (1 - Math.exp(-over / 1.2)) : 0;
    U.uFade.value = fade;
    U.uOwn.value = own;
    // The rectangle holds both windows.
    const q = this.bake.aspect / 2;
    const x0 = Math.min(a.cx - a.size / 2, b.cx - b.size / 2);
    const x1 = Math.max(a.cx + a.size / 2, b.cx + b.size / 2);
    const y0 = Math.min(a.cv - a.size * q, b.cv - b.size * q);
    const y1 = Math.max(a.cv + a.size * q, b.cv + b.size * q);
    U.uBox.value.set(x0, y0, x1 - x0, y1 - y0);
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

const sides = (f: Moment): number => (f.power.slice(0, 5).reduce((n, v) => n + v, 0)) / 5;
const evens = new WeakMap<Bake, number[]>();

/**
 * One flash, not two: in the simulation the last fuel burns half a second after the first and the light swells again.
 * From its first peak on the fire may only lose brightness; this is by how much it is held back at simulation time t.
 */
function evenness(bake: Bake, t: number): number {
  let E = evens.get(bake);
  if (!E) {
    const S = bake.frames.map(sides);
    let peak = 0;
    bake.frames.forEach((f, i) => {
      if (f.t < BLAST.ignite + 0.2 && (S[i] as number) > (S[peak] as number)) peak = i;
    });
    let low = Infinity;
    E = S.map((v, i) => {
      if (i < peak || v <= 0) return 1;
      low = Math.min(low, v);
      return low / v;
    });
    evens.set(bake, E);
  }
  const M = moment(_at, bake.frames, t);
  return (E[M.a] as number) * (1 - M.f) + (E[M.b] as number) * M.f;
}
const _at: At = { a: 0, b: 0, f: 0, dt: 1 };

/** 0-1: how strongly the fire shines, `age` seconds after the blast began. */
export function fireLight(bake: Bake, age: number): number {
  const t = elapsed(age) + BLAST.ignite;
  const { frames } = bake;
  if (t >= (frames[frames.length - 1] as Moment).t) return 0;
  const M = moment(_at, frames, t);
  const v = sides(frames[M.a] as Moment) * (1 - M.f) + sides(frames[M.b] as Moment) * M.f;
  return (v * burning(age) * evenness(bake, t)) / Math.max(1e-6, peakOf(bake));
}
const peaks = new WeakMap<Bake, number>();
function peakOf(bake: Bake): number {
  let p = peaks.get(bake);
  if (p === undefined) peaks.set(bake, (p = Math.max(...bake.frames.map(sides))));
  return p;
}

/** 0-1: how strongly the fire of any bake shines at its second `t`, as it was computed. */
export function shine(bake: Bake, t: number): number {
  const M = moment(_at, bake.frames, t);
  return (sides(bake.frames[M.a] as Moment) * (1 - M.f) + sides(bake.frames[M.b] as Moment) * M.f) / Math.max(1e-6, peakOf(bake));
}
