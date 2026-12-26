/**
 * Ground that has been struck by the great white beam: charred, torn open along its own joints, and molten in them. Uneven
 * everywhere: here a wide run of melt, there a thread, there cold crust. It cools from white over orange to black.
 *
 * While it burns the light can stand in it as a core with an edge: the plates of the ground themselves go white, one by
 * one, and what stands before them is black. And a few times sand and dust race away from it, low over the ground.
 */
import * as THREE from 'three';
import { GROUND_Y } from '../dims';
import { HEAT } from '../gl/clouds';
import { sharedUniforms } from '../gl/lit';
import { RELIEF_PARS } from '../gl/relief';
import { OVER } from './ribbon';
import { LAND_FRAG, LAND_VERT } from './land';
import { SOIL_PARS, type Soil } from './soil';

/** How far the char and the cracks reach, and the dust that races away, in radii of the place. [Claude, for testing] */
const REACH = 2.1, FAR = 3.3;
/** The white core: half as wide as the place and a little more. Its share of the radius. [Claude, for testing] */
export const CORE = 0.6;
/** The swells of dust: seconds after the blow; tiles they run at the most. [Claude, for testing] */
export const SWELLS = [0, 1.6, 3.22] as const;
const RUN = 12.5;

const VERT = /* glsl */ `
  uniform vec4 uAt; uniform vec2 uGone;
  #ifdef PRINT
  ${LAND_VERT}
  #endif
  varying vec2 vP; varying vec2 vW;
  void main() {
    vP = position.xy * ${FAR.toFixed(2)}; vW = uAt.xy + vP * uAt.z + uGone;
    #ifdef PRINT
    gl_Position = nmOnLand(vW);
    #else
    gl_Position = projectionMatrix * viewMatrix * vec4(vW.x, ${(GROUND_Y + 0.04).toFixed(3)}, vW.y, 1.0);
    #endif
  }`;

const FRAG = /* glsl */ `
  uniform vec4 uAt; uniform float uCore; uniform float uOn; uniform float uOff; uniform float uLeft; uniform float uBody; uniform vec2 uGone; uniform float uTime; uniform vec3 uAmbient; uniform vec3 uSunCol;
  varying vec2 vP; varying vec2 vW;
  ${RELIEF_PARS}
  ${HEAT}
  ${SOIL_PARS}
  #ifdef PRINT
  ${LAND_FRAG}
  #endif
  float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
  float fb(vec2 p) { return n2(p) * 0.5 + n2(p * 2.1 + 7.0) * 0.3 + n2(p * 4.3 + 19.0) * 0.2; }
  float joint(vec2 p) { // 0 in the middle of a joint between two plates
    vec2 i = floor(p), f = fract(p); float a = 9.0, b = 9.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), r = g + vec2(h1(i + g), h1(i + g + 31.7)) - f; float d = dot(r, r); if (d < a) { b = a; a = d; } else b = min(b, d); }
    return sqrt(b) - sqrt(a);
  }
  // the plate that lies here: how far its edge is, a number of its own, and its middle
  vec4 plate(vec2 p) {
    vec2 i = floor(p), f = fract(p), at = vec2(0.0); float a = 9.0, b = 9.0, n = 0.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), r = g + vec2(h1(i + g), h1(i + g + 31.7)) - f; float d = dot(r, r); if (d < a) { b = a; a = d; n = h1(i + g + 71.3); at = p + r; } else b = min(b, d); }
    return vec4(sqrt(b) - sqrt(a), n, at);
  }
  // Sand and dust that race away low over the ground: a front, open and torn, with streaks of finite length behind it. Premultiplied.
  vec4 swell(vec2 at, float age, float seed) {
    float r = length(at); vec2 way = at / max(r, 0.3);
    float ran = 1.0 - exp(-1.9 * age), side = fb(way * 1.35 + seed) * 0.6 + fb(way * 3.1 + seed + 9.0) * 0.4;
    float front = 1.6 + ${RUN.toFixed(1)} * ran * (0.62 + 0.9 * (side - 0.3)) + 2.2 * (fb(at * 0.5 + seed) - 0.5) + 0.7 * (n2(at * 1.9 + seed) - 0.5), d = front - r;
    float deep = 1.2 + 3.6 * ran, tear = smoothstep(0.36, 0.56, fb(at * 0.42 + seed * 1.7)), band = smoothstep(-0.12, 0.3, d) * smoothstep(deep, 0.2, d) * smoothstep(2.6, 3.8, r) * tear;
    if (band < 0.01) return vec4(0.0);
    // the grain is carried outward: twice, half a step apart, and mixed, or it would be drawn out into petals
    float step1 = age * 3.2 + n2(at * 0.6 + seed), fast = min(3.0, ${(RUN * 1.9 / 3.2).toFixed(2)} * exp(-1.9 * age)) + 0.25, near = 0.0, out1 = 0.0, jit = h1(gl_FragCoord.xy * 0.37) * 0.8;
    for (int k = 0; k < 2; k++) {
      float u = fract(step1 + 0.5 * float(k)), w = 1.0 - abs(2.0 * u - 1.0); vec2 q = at - way * fast * (u - 0.5) + floor(step1 + 0.5 * float(k)) * 3.7 + 19.0 * float(k) + seed;
      for (int i = 0; i < 6; i++) { float n = (n2((q + way * 0.3 * (float(i) + jit)) * 2.4) * 0.5 + n2((q + way * 0.13 * (float(i) + jit)) * 6.1) * 0.5) * w; if (i < 3) near += n; else out1 += n; }
    }
    float n = (near + out1) / 6.0, thick = smoothstep(0.45, 0.6, n + 0.1 * smoothstep(1.3, 0.0, d)) * band * smoothstep(1.7, 0.75, age);
    // its light comes from the core alone: the side that looks there is pale, the other one dark
    float shine = uCore * 1.7 / (1.0 + 0.028 * r * r) * clamp(0.55 + 2.6 * (near - out1) / 3.0 + 0.35 * smoothstep(0.0, 1.5, d), 0.12, 1.25);
    vec3 c = mix(vec3(0.44, 0.31, 0.19), vec3(0.45, 0.35, 0.25), smoothstep(8.0, 3.0, r)) * (0.75 + 0.5 * n2(at * 11.0)) * (shine + (uAmbient + uSunCol * 0.7) * 0.45);
    float al = thick * 0.85;
    return vec4(c * al, al);
  }
  vec4 dust(vec2 at) {
    vec4 all = vec4(0.0);
    ${SWELLS.map((s, i) => `if (uOn > ${s.toFixed(2)} && uOn < ${(s + 1.75).toFixed(2)}) { vec4 s = swell(at, uOn - ${s.toFixed(2)}, ${(i * 13.7 + 3).toFixed(1)}); all = s + all * (1.0 - s.a); }`).join('\n    ')}
    return all;
  }
  void main() {
    float q = length(vP); if (uOn < 0.0 || q > ${FAR.toFixed(2)}) discard;
    #ifdef PRINT
    if (q > ${REACH.toFixed(2)}) discard;
    #else
    vec4 blown = dust(vW - uAt.xy - uGone) * smoothstep(${FAR.toFixed(2)}, ${(FAR - 0.6).toFixed(2)}, q);
    if (q > ${REACH.toFixed(2)}) { if (blown.a < 0.004) discard; gl_FragColor = blown; return; }
    #endif
    vec2 g = vW + uReliefK.xy, at = vW - uAt.xy - uGone;
    nmRl = log2(max(1.0, float(textureSize(uRelief, 0).x) * length(dFdx(vW))));
    float low = nmField(g).a, big = fb(at * 0.33 + 3.0), mid = fb(at * 0.9 + 11.0), fine = fb(at * 3.1 + 5.0);
    float rough = q * 0.72 + (big - 0.5) * 0.9 + (mid - 0.5) * 0.35, grow = smoothstep(0.0, 4.6, uOn);
    #ifdef PRINT
    // what stays is no disc: bays run into it, and it thins out in grains (the vapour still hides the change)
    rough += (fb(g * 0.27 + 61.0) - 0.5) * 1.5 * smoothstep(0.3, 1.0, q) + (fine - 0.5) * 0.3 + (n2(g * 6.0) - 0.5) * 0.12;
    #endif
    // char: thick in the middle, blown out in tongues
    float tongue = fb(at / max(length(at), 0.3) * 3.4 + 23.0), burnt = smoothstep(1.55 + 0.9 * (tongue - 0.4), 0.75, rough) * smoothstep(0.05, 0.9, uOn);
    #ifdef PRINT
    vec3 day = vec3(1.0); float ash = 0.2;
    #else
    vec3 day = uAmbient + uSunCol * 0.6; float ash = 0.4;
    #endif
    vec3 c = vec3(0.022, 0.02, 0.019) * day * (0.5 + fine) + vec3(0.2, 0.19, 0.18) * day * smoothstep(0.62, 0.8, mid) * ash;
    float cover = burnt * (0.72 + 0.2 * fine);
    // the joints of the ground itself, and where it is hit hardest new ones between them
    vec2 bent = at + vec2(fb(at * 0.8), fb(at * 0.8 + 40.0)) * 1.6;
    float wide = max(0.0, 1.25 - rough) * (0.25 + 0.75 * grow);
    float own = smoothstep(0.47, 0.34, low) * smoothstep(1.45, 0.9, rough - 0.25 * grow);
    float large = smoothstep(0.02 + 0.34 * wide * mid, 0.0, joint(bent * 0.42)), small = smoothstep(0.01 + 0.15 * wide * fine, 0.0, joint(bent * 1.15 + 9.0)) * smoothstep(1.15, 0.6, rough);
    float broken = smoothstep(0.38, 0.6, fb(at * 0.6 + 61.0)); // here and there it is closed
    float melt = max(max(own, large) * (0.35 + 0.65 * broken), small * broken);
    // where it was hit hardest it is a shallow lake with a ragged shore, longer than wide, and no middle of its own
    vec2 off = at / uAt.z - vec2(0.1, -0.06); float shore = length(off * mat2(0.94, 0.34, -0.5, 1.25)) + (fb(at * 0.55 + 80.0) - 0.5) * 0.95 + (fine - 0.5) * 0.22;
    float lake = smoothstep(0.52, 0.4, shore) * smoothstep(0.3, 2.0, uOn);
    // crust on it: plates of every size that drift, crack and thin out; it closes slowly from the shore
    float after = max(0.0, uOff); vec2 sway = vec2(sin(uTime * 0.31 + at.y * 0.9), cos(uTime * 0.23 + at.x * 0.8)) * 0.16 + vec2(0.05, 0.03) * after;
    vec2 q1 = at + 0.7 * vec2(fb(at * 1.3 + 3.0), fb(at * 1.3 + 51.0)) + sway; float thin = fb(at * 0.8 + 17.0 + sway * 0.5);
    float crack = max(smoothstep(0.07 + 0.55 * thin * thin, 0.0, joint(q1 * 0.95)), 0.8 * smoothstep(0.02 + 0.2 * thin * thin, 0.0, joint(q1 * 2.3 + 9.0)) * smoothstep(0.42, 0.55, thin));
    float open = smoothstep(0.55, 0.66, thin + 0.1 * exp(-0.5 * after) - 0.025 * after - 0.25 * smoothstep(0.2, 0.5, shore));
    melt = mix(melt, max(crack, open * (0.55 + 0.45 * fine)) + 0.04 * fine, lake);
    melt *= smoothstep(0.0, 0.35, uOn - 0.5 * q);
    float slag = lake * (fb(q1 * 1.9 + vec2(0.0, 0.22) * uTime) * 0.65 + fb(q1 * 5.0 - 0.15 * uTime) * 0.35 - 0.5);
    float t = after, slow = 0.6 + 1.5 * fb(at * 0.7 + 90.0) + 0.6 * melt, skin = smoothstep(0.42, 0.66, fb(at * 2.6 + vec2(0.05, 0.02) * uTime + 33.0) + 0.05 * t) * smoothstep(0.3, 3.0, t);
    float T = clamp((0.62 + 0.42 * melt - 0.22 * q + 0.2 * (mid - 0.5) - 0.1 * lake + 0.9 * slag) * exp(-0.15 * t / slow), 0.0, 1.0);
    vec3 glow = nmHeat(T) * pow(T, 3.4) * 7.5 * melt * (1.0 - 0.88 * skin * (1.0 - 0.7 * lake));
    // the ground round a joint is hot too, and glows long after
    glow += vec3(1.0, 0.23, 0.03) * 0.16 * smoothstep(1.35, 0.4, rough) * (0.4 + fine) * exp(-0.3 * t) * smoothstep(0.1, 1.2, uOn);
    float much = smoothstep(0.38, 0.66, fb(at * 0.36 + 71.0) + 0.1 * (1.0 - q)); glow *= mix(0.04 + 1.2 * much * much, 0.75, lake); // much here, hardly any there
    // deepest in the middle, where it runs together; outward the joints are thin and dim
    glow *= (0.3 + 0.9 * max(lake, smoothstep(0.95, 0.1, rough))) * 1.0;
    // while it burns the cracks run outward, one after the other, lit from below: white-hot, and yellow only where they end
    if (uOff < 0.12) {
      float turn = fb(at / max(length(at), 0.3) * 1.9 + 47.0), starts = 0.35 + 2.3 * max(0.0, q - 0.45) + 3.4 * max(0.0, turn - 0.3), age = uOn - starts, runs = smoothstep(0.0, 0.5, age);
      float joints = max(max(own, large) * (0.3 + 0.7 * broken), small * broken * 0.8) * smoothstep(1.95, 1.3, q), hot = (uCore > 0.0 ? 1.15 * pow(joints, 4.5) : joints * joints) * runs * (0.85 + 0.5 * exp(-max(age, 0.0) * 2.0) + 0.75 * smoothstep(2.6, 4.8, uOn));
      vec3 white = mix(vec3(1.0, 0.72, 0.42), vec3(1.0, 0.95, 0.88), smoothstep(0.25, 0.9, hot)) * hot * 4.2;
      float still = smoothstep(0.0, 0.12, uOff); glow = mix(white, glow, still); cover = max(cover, min(1.0, joints * runs));
    }
    // while it burns the ground boils in a ragged ring round its foot: broad blisters that swell and burst, no veins
    if (uOff < 0.35 && uCore <= 0.0) { float w = length(at) + (fb(at * 0.7 + 33.0) - 0.5) * 3.4, some = smoothstep(0.44, 0.6, fb(at * 0.5 + 51.0 + 0.12 * uTime)), ring = smoothstep(1.7, 2.5, w) * smoothstep(3.9, 2.9, w) * some, blister = fb(at * 1.7 + vec2(0.7, -0.5) * uTime) * 0.6 + fb(at * 4.1 - vec2(0.9, 0.6) * uTime) * 0.4; float b = ring * smoothstep(0.43, 0.6, blister) * smoothstep(0.35, 1.3, uOn) * smoothstep(0.35, 0.0, uOff); vec3 boil = nmHeat(0.5 + 0.45 * smoothstep(0.42, 0.72, blister)); boil = mix(vec3(1.0, 0.95, 0.88) * dot(boil, vec3(0.3, 0.59, 0.11)), boil, smoothstep(0.0, 0.12, uOff)); glow += boil * b * (0.6 + 2.2 * smoothstep(0.45, 0.7, blister)); cover = max(cover, b); }
    cover = max(cover, melt);
    if (uCore > 0.0) {
      // The core: whole plates of the ground are white-hot, and it ends where the last of them ends. It takes one more of them now and then.
      float rim = ${CORE.toFixed(2)} * uAt.z, r = length(at); 
      // plates of very unequal size, or they would be a pattern
      vec2 bend = (at + 2.6 * (vec2(fb(at * 0.42 + 2.0), fb(at * 0.42 + 42.0)) - 0.5) + 0.3 * (vec2(n2(at * 2.3), n2(at * 2.3 + 33.0)) - 0.5)) * 1.3;
      vec4 pl = plate(bend); vec2 mid2 = at + (pl.zw - bend) / 1.3;
      float reach = rim * (0.74 + 0.12 * smoothstep(0.0, 0.12, uOn) + 0.24 * smoothstep(0.3, 4.8, uOn)), inside = reach - length(mid2) - 0.4 * (pl.y - 0.5) - 0.9 * (fb(mid2 * 0.6 + 13.0) - 0.5);
      float white = smoothstep(0.0, 0.16, inside), line = smoothstep(0.13, 0.02, pl.x), hair = smoothstep(0.075, 0.02, pl.x);
      // near its rim it is seen what burns: crusts of unequal size drift on the white and are eaten up
      float crust = smoothstep(0.47, 0.52, fb(at * 1.7 + at / max(r, 0.4) * 0.8 * uOn + 27.0)) * smoothstep(0.42, 0.72, r / rim) * (1.0 - line);
      vec3 burn = vec3(0.97, 0.99, 1.0) * mix(2.3, 0.1 + 0.4 * fine, crust * 0.95);
      // the plates next to it stand black in glowing joints, the nearer the wider; some already glow through
      float next = smoothstep(-0.35 - 3.4 * max(0.0, fb(mid2 * 0.42 + 60.0) - 0.3) * smoothstep(0.0, 1.2, uOn), -0.03, inside) * (1.0 - white), gap = smoothstep(0.02 + 0.11 * next, 0.0, pl.x) * next, through = smoothstep(0.55, 0.8, pl.y) * smoothstep(0.35, 0.75, fb(at * 2.4 - 1.1 * uTime)) * next;
      vec3 beside = vec3(1.0, 0.93, 0.84) * (2.6 * gap * (0.35 + 0.65 * smoothstep(0.3, 0.6, fb(at * 1.2 + 0.9 * uTime))) + 0.5 * through);
      glow = mix(glow * mix(1.0, 0.3, next), burn, white) + beside; c *= 1.0 - 0.7 * next;
      // a trace of the colours of a prism, only on its edge and only here and there
      float some = smoothstep(0.42, 0.62, fb(at * 0.7 + 0.25 * uTime + 81.0)), rimmed = smoothstep(0.75, 0.0, abs(inside));
      glow += some * rimmed * (white * smoothstep(0.11, 0.03, pl.x) * vec3(-1.7, -0.9, 0.0) + (1.0 - white) * smoothstep(0.24, 0.05, pl.x) * vec3(0.75, 0.16, 0.0));
      glow = max(glow, 0.0) * uCore; cover = max(cover, max(white, smoothstep(0.0, 0.4, next) * 0.94));
    }
    float edge = smoothstep(${REACH.toFixed(2)}, ${(REACH - 0.5).toFixed(2)}, q);
    #ifdef PRINT
    if (cover * edge < 0.004) discard;
    nmPrint(c, vec3(0.0, 1.0, 0.0), 0.0, cover * edge);
    #else
    edge *= uLeft * (1.0 - 0.7 * nmGives(vW, uSoilAt.z - uOn, exp(-max(uOff, 0.0) / 9.0)));
    // when it has cooled a little, its body lies on the land already
    vec4 all = vec4((c * cover * uBody + glow) * edge, cover * edge * uBody); all = blown + all * (1.0 - blown.a);
    if (max(max(all.r, all.g), all.a) < 0.004) discard;
    gl_FragColor = all;
    #endif
  }`;

/** What stands on the round place now. */
export interface Standing {
  x: number;
  y: number;
  /** Tiles from its middle to its rim. */
  radius: number;
  /** Seconds since the blow, and since the light went out (below 0 while it stands). */
  on: number;
  off: number;
}

/** So many places may glow at once: the oldest makes room. Seconds after the light until its body lies on the land for good (land.ts), and until the last glow of it goes out. [Claude, for testing] */
const ROOM = 4;
const LASTS = { print: 1, from: 60, gone: 90, hurried: 3 };

interface Place {
  readonly at: THREE.Vector4;
  readonly gone: THREE.Vector2;
  readonly was: { x: number; y: number };
  readonly how: { on: { value: number }; off: { value: number }; left: { value: number }; body: { value: number }; core: { value: number } };
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  used: boolean;
}

export class Torn {
  private readonly places: Place[] = [];
  /** On which the light stands, or stood last. */
  private now: Place | null = null;
  private era = 0;
  private last = 0;
  private readonly plane = new THREE.BufferGeometry();
  private readonly prints: THREE.ShaderMaterial;

  constructor(private readonly scene: THREE.Scene, private readonly soil: Soil) {
    this.plane.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    this.plane.setIndex([0, 1, 2, 0, 2, 3]);
    // The first one is there from the start: its shader is built with all others.
    const first = this.make();
    this.prints = soil.land.material('tornPrint', VERT, FRAG, { ...first.mesh.material.uniforms });
    soil.land.warm(first.mesh, this.prints);
    this.era = soil.era;
  }

  private make(): Place {
    const [at, gone] = [new THREE.Vector4(), new THREE.Vector2()];
    const how = { on: { value: -1 }, off: { value: -1 }, left: { value: 1 }, body: { value: 1 }, core: { value: 0 } };
    const uniforms = { ...this.soil.uniforms, ...sharedUniforms('uTime', 'uAmbient', 'uSunCol', 'uRelief', 'uReliefK'), uAt: { value: at }, uGone: { value: gone }, uOn: how.on, uOff: how.off, uLeft: how.left, uBody: how.body, uCore: how.core };
    const mesh = new THREE.Mesh(this.plane, new THREE.ShaderMaterial({ name: 'torn', uniforms, vertexShader: VERT, fragmentShader: FRAG, ...OVER, side: THREE.DoubleSide }));
    mesh.name = 'torn';
    mesh.frustumCulled = false;
    mesh.renderOrder = 1.5; // over all that never glows (scars.ts): where it has gone cold it gives way by itself
    mesh.visible = false;
    this.scene.add(mesh);
    const place = { at, gone, was: { x: 0, y: 0 }, how, mesh, used: false };
    this.places.push(place);
    return place;
  }

  /** `gone` = how far the ground has moved past the machine so far, `core` = 0-1 how brightly the light itself stands in it, 0 = it is drawn elsewhere. To be called for every picture. */
  set(s: Standing, gone: { x: number; y: number }, core: number): void {
    // By the clock of the ground: it cools on while its weapon stands still.
    const dt = Math.max(0, this.soil.now - this.last);
    this.last = this.soil.now;
    if (this.era !== this.soil.era) {
      this.era = this.soil.era;
      this.hide();
    }
    if (s.on < 0) this.now = null;
    else {
      if (!this.now) {
        this.now = this.places.find((p) => !p.used) ?? (this.places.length < ROOM ? this.make() : this.places.reduce((a, b) => (b.how.on.value > a.how.on.value ? b : a)));
        Object.assign(this.now.was, { x: gone.x, y: gone.y });
        Object.assign(this.now, { used: true });
        this.now.how.left.value = this.now.how.body.value = 1;
        this.now.at.set(s.x, s.y, s.radius, 0);
        this.soil.struck({ x: s.x, y: s.y, wide: s.radius * 1.25, deep: 1, throws: 0, core: CORE / 1.25, seed: s.radius });
        // The one that would have to make room for the next begins to fade now.
        const all = this.places.filter((p) => p.used && p !== this.now);
        if (all.length >= ROOM - 1) all.reduce((a, b) => (b.how.on.value > a.how.on.value ? b : a)).how.left.value = 0.999;
      }
      this.now.how.on.value = s.on;
      this.now.how.off.value = s.off;
      this.now.how.core.value = core;
    }
    for (const p of this.places) {
      const { on, off, left } = p.how;
      if (p.used && p !== this.now) {
        p.how.core.value = 0;
        on.value += dt;
        off.value = Math.max(0, off.value) + dt;
      }
      if (left.value < 1) left.value = Math.max(0, left.value - dt / LASTS.hurried);
      else if (off.value > LASTS.from) left.value = Math.min(0.9999, 1 - (off.value - LASTS.from) / (LASTS.gone - LASTS.from));
      if (left.value <= 0) p.used = false;
      p.mesh.visible = p.used;
      p.gone.set(p.was.x - gone.x, p.was.y - gone.y);
      if (p.used && p.how.body.value > 0 && off.value >= LASTS.print) {
        Object.assign(this.prints.uniforms, { uAt: { value: p.at }, uGone: { value: p.gone }, uOn: on, uOff: off, uLeft: left, uBody: p.how.body, uCore: p.how.core });
        const { material } = p.mesh;
        p.mesh.material = this.prints;
        this.soil.land.print(p.mesh, { x: p.at.x + p.gone.x, y: p.at.y + p.gone.y, reach: p.at.z * REACH });
        p.mesh.material = material;
        p.how.body.value = 0;
      }
      if (p.used) this.soil.glows(p.at.x + p.gone.x, p.at.y + p.gone.y, p.at.x + p.gone.x, p.at.y + p.gone.y, p.at.z * 1.05, Math.exp(-Math.max(off.value, 0) / 9), on.value, true);
    }
  }
  hide(): void {
    this.now = null;
    for (const p of this.places) p.used = p.mesh.visible = false;
  }
  dispose(): void {
    for (const p of this.places) {
      p.mesh.removeFromParent();
      p.mesh.material.dispose();
    }
    this.plane.dispose();
    this.prints.dispose();
  }
}
