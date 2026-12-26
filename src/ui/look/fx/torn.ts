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
import { sharedUniforms, style } from '../gl/lit';
import { RELIEF_PARS } from '../gl/relief';
import { OVER } from './ribbon';
import { LAND_FRAG, LAND_VERT, SEEN } from './land';
import { SOIL_PARS, type Soil } from './soil';
import { SCAR } from './scar';

/** How far the char and the cracks reach, and the dust that races away, in radii of the place. [Claude, for testing] */
const REACH = 2.1, FAR = 3.3;
/** The white core: half as wide as the place and a little more. Its share of the radius. [Claude, for testing] */
export const CORE = 0.6;
/** Tiles the swells of dust run at the most: that of the blow, and those a surge of the light drives out. [Claude, for testing] */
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
  uniform vec4 uAt; uniform float uCore; uniform float uReach; uniform vec2 uFoot; uniform vec4 uWaves; uniform float uOn; uniform float uOff; uniform float uLeft; uniform float uBody; uniform vec2 uGone; uniform float uTime; uniform vec3 uAmbient; uniform vec3 uSunCol;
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
  ${SCAR}
  #ifdef PRINT
  // the same joints once more, for the way their lips lean
  float cracks(vec2 at) { vec2 bent = at + vec2(fb(at * 0.8), fb(at * 0.8 + 40.0)) * 1.6; return smoothstep(0.16, 0.0, joint(bent * 0.42)); }
  #endif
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
    float n = (near + out1) / 6.0, thick = smoothstep(0.33, 0.68, n + 0.12 * smoothstep(1.3, 0.0, d)) * band * smoothstep(1.7, 0.75, age);
    // its light comes from the core alone: the side that looks there is pale, the other one dark
    float shine = uCore * 1.7 / (1.0 + 0.028 * r * r) * clamp(0.55 + 2.6 * (near - out1) / 3.0 + 0.35 * smoothstep(0.0, 1.5, d), 0.12, 1.25);
    // grains, not paint: it is thinner here and there down to the smallest
    vec2 along = at - way * r * 0.5; float grain = n2((along - way * step1 * 0.5) * 15.0 + seed) * 0.5 + n2(at * 27.0 - way * step1 * 4.0) * 0.5;
    thick *= 0.72 + 0.5 * smoothstep(0.2, 0.8, grain);
    vec3 c = mix(vec3(0.44, 0.31, 0.19), vec3(0.45, 0.35, 0.25), smoothstep(8.0, 3.0, r)) * (0.82 + 0.36 * grain) * (shine + (uAmbient + uSunCol * 0.7) * 0.45);
    float al = thick * 0.85;
    return vec4(c * al, al);
  }
  vec4 dust(vec2 at) {
    vec4 all = vec4(0.0);
    if (uOn < 1.75) all = swell(at, uOn, 3.0);
    if (uWaves.y > 0.0 && uOn > uWaves.x && uOn < uWaves.x + 1.75) { vec4 s = swell(at, uOn - uWaves.x, 16.7 + uWaves.x) * uWaves.y; all = s + all * (1.0 - s.a); }
    if (uWaves.w > 0.0 && uOn > uWaves.z && uOn < uWaves.z + 1.75) { vec4 s = swell(at, uOn - uWaves.z, 30.4 + uWaves.z) * uWaves.w; all = s + all * (1.0 - s.a); }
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
    // char: thick in the middle, blown out in tongues
    float lod = nmRl; nmRl += 3.0; float deep = smoothstep(0.52, 0.36, nmField(g).a); nmRl = lod; // the same ground, blurred: near a crack
    float burnt = scar(at, g, q, deep, smoothstep(0.05, 2.4, uOn));
    #ifdef PRINT
    vec3 day = vec3(1.0);
    #else
    vec3 day = uAmbient + uSunCol * 0.6;
    #endif
    vec3 c = mix(vec3(0.05, 0.034, 0.023), vec3(0.021, 0.019, 0.018), smoothstep(0.35, 0.95, burnt)) * day * (0.45 + 1.1 * fine);
    float cover = burnt * (0.62 + 0.3 * fine + 0.12 * mid) * mix(1.0, 0.8, smoothstep(0.5, 1.5, q));
    // where it burnt longest nothing of what grew there shows through: it is ash
    float ashes = smoothstep(0.7, 0.97, burnt) * smoothstep(1.35, 0.75, q) * smoothstep(0.3, 1.5, uOn); c += vec3(0.055, 0.037, 0.023) * (1.0 - cover) * ashes * day; cover = mix(cover, 1.0, 0.7 * ashes);
    // the joints of the ground itself, and where it is hit hardest new ones between them
    vec2 bent = at + vec2(fb(at * 0.8), fb(at * 0.8 + 40.0)) * 1.6;
    float wide = max(0.0, 1.25 - rough) * (0.25 + 0.75 * grow);
    float own = smoothstep(0.47, 0.34, low) * smoothstep(1.45, 0.9, rough - 0.25 * grow);
    #ifdef PRINT
    const vec2 hair = vec2(0.05, 0.1); // thinner than a dot of the land it would fall apart into points
    #else
    const vec2 hair = vec2(0.02, 0.01);
    #endif
    float large = smoothstep(hair.x + 0.34 * wide * mid, 0.0, joint(bent * 0.42)), small = smoothstep(hair.y + 0.15 * wide * fine, 0.0, joint(bent * 1.15 + 9.0)) * smoothstep(1.15, 0.6, rough);
    float broken = smoothstep(0.38, 0.6, fb(at * 0.6 + 61.0)); // here and there it is closed
    // On about half of the sides they stay shut; on the others they run far out, thick at the root and with forks: the same ones while it burns and after.
    float kept = max(smoothstep(1.0, 0.75, q), smoothstep(0.44, 0.52, fb(at / max(length(at), 0.3) * 1.5 + at * 0.09 + 23.0))) * smoothstep(2.05, 1.65, q);
    own *= kept; large *= kept * smoothstep(1.75, 1.2, q); small *= kept * smoothstep(1.45, 1.0, q);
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
    glow += vec3(1.0, 0.23, 0.03) * 0.16 * smoothstep(1.15, 0.3, rough) * burnt * (0.4 + fine) * exp(-0.45 * t) * smoothstep(0.1, 1.2, uOn);
    float much = smoothstep(0.38, 0.66, fb(at * 0.36 + 71.0) + 0.1 * (1.0 - q)); glow *= mix(0.04 + 1.2 * much * much, 0.75, lake); // much here, hardly any there
    // deepest in the middle, where it runs together; outward the joints are thin and dim
    glow *= (0.3 + 0.9 * max(lake, smoothstep(0.95, 0.1, rough))) * 1.0;
    // while it burns the cracks run outward, one after the other, lit from below: white-hot, and yellow only where they end
    if (uOff < 0.12) {
      float turn = fb(at / max(length(at), 0.3) * 1.9 + 47.0), starts = 0.35 + 2.3 * max(0.0, q - 0.5) + 2.8 * max(0.0, turn - 0.3), age = uOn - starts, runs = smoothstep(0.0, 0.5, age);
      float far = smoothstep(0.9, 1.9, q), seam = max(max(own, large) * (0.45 + 0.55 * broken), small * broken * 0.6);
      float hot = (uCore > 0.0 ? 1.25 * pow(seam, mix(3.0, 4.2, far)) * mix(1.15, 1.05, far) : seam * seam) * runs * (0.85 + 0.5 * exp(-max(age, 0.0) * 2.0) + 0.75 * smoothstep(2.6, 4.8, uOn));
      vec3 white = mix(mix(vec3(1.0, 0.72, 0.42), vec3(1.0, 0.95, 0.88), smoothstep(0.25, 0.9, hot)), vec3(1.0, 0.34, 0.09), smoothstep(0.55, 1.0, far)) * hot * mix(4.2, 2.0, far);
      // they lie deep: a dark lip runs along them
      float lip = smoothstep(0.03, 0.4, seam) * runs; c *= 1.0 - 0.75 * lip;
      float still = smoothstep(0.0, 0.05, uOff); glow = mix(white, glow, still); cover = max(cover, max(lip * 0.85, min(1.0, seam * runs) * (0.4 + 0.6 * max(burnt, smoothstep(0.0, 1.0, hot)))));
    }
    // while it burns the ground boils in a ragged ring round its foot: broad blisters that swell and burst, no veins
    if (uOff < 0.35 && uReach <= 0.0) { float w = length(at) + (fb(at * 0.7 + 33.0) - 0.5) * 3.4, some = smoothstep(0.44, 0.6, fb(at * 0.5 + 51.0 + 0.12 * uTime)), ring = smoothstep(1.7, 2.5, w) * smoothstep(3.9, 2.9, w) * some, blister = fb(at * 1.7 + vec2(0.7, -0.5) * uTime) * 0.6 + fb(at * 4.1 - vec2(0.9, 0.6) * uTime) * 0.4; float b = ring * smoothstep(0.43, 0.6, blister) * smoothstep(0.35, 1.3, uOn) * smoothstep(0.35, 0.0, uOff); vec3 boil = nmHeat(0.5 + 0.45 * smoothstep(0.42, 0.72, blister)); boil = mix(vec3(1.0, 0.95, 0.88) * dot(boil, vec3(0.3, 0.59, 0.11)), boil, smoothstep(0.0, 0.12, uOff)); glow += boil * b * (0.6 + 2.2 * smoothstep(0.45, 0.7, blister)); cover = max(cover, b); }
    cover = max(cover, melt);
    if (uCore > 0.0) {
      // The core: whole plates of the ground are white-hot, and it ends where the last of them ends. It takes one more of them now and then.
      float r = length(at), under = cover, stays = uOff < 0.0 ? 1.0 : uCore; vec3 bed = c, molten = glow; // what comes to light when it goes out
      // plates of very unequal size, or they would be a pattern
      vec2 bend = (at + 2.6 * (vec2(fb(at * 0.42 + 2.0), fb(at * 0.42 + 42.0)) - 0.5) + 0.3 * (vec2(n2(at * 2.3), n2(at * 2.3 + 33.0)) - 0.5)) * 1.3;
      // broad ones that held, and between them such as broke into pieces
      vec4 pl = plate(bend * 0.6); float fell = step(0.58, pl.y), of = 0.6; pl.x /= 0.6;
      if (fell > 0.5) { vec4 bit = plate(bend * 1.2 + 5.0); bit.x = min(bit.x / 1.2, pl.x); pl = bit; pl.zw -= 5.0; of = 1.2; }
      vec2 mid2 = at + (pl.zw / of - bend) / 1.3;
      float reach = uReach, inside = reach - length(mid2) - 0.4 * (pl.y - 0.5) - 0.9 * (fb(mid2 * 0.6 + 13.0) - 0.5);
      float white = smoothstep(0.0, 0.16, inside), line = smoothstep(0.13, 0.02, pl.x), hair = smoothstep(0.075, 0.02, pl.x);
      // near its rim it is seen what burns: crusts of unequal size drift on the white and are eaten up
      float crust = smoothstep(0.47, 0.52, fb(at * 1.7 + at / max(r, 0.4) * 0.8 * uOn + 27.0)) * smoothstep(0.42, 0.72, length(at - uFoot) / reach) * (1.0 - line);
      vec3 burn = vec3(0.97, 0.99, 1.0) * mix(2.3, 0.1 + 0.4 * fine, crust * 0.95);
      // the plates next to it stand black in glowing joints, the nearer the wider, and where one would be a mere hair there is none; some already glow through
      float next = smoothstep(-0.35 - 3.4 * max(0.0, fb(mid2 * 0.42 + 60.0) - 0.3) * smoothstep(0.0, 1.2, uOn), -0.03, inside) * (1.0 - white), gapes = 0.2 * next * smoothstep(0.38, 0.66, fb(at * 0.9 + 14.0)), gap = smoothstep(gapes + 0.01, 0.0, pl.x) * smoothstep(0.045, 0.1, gapes) * next * smoothstep(0.3, 0.5, fb(at * 0.7 + 34.0)), through = smoothstep(0.55, 0.8, pl.y) * smoothstep(0.35, 0.75, fb(at * 2.4 - 1.1 * uTime)) * next;
      vec3 beside = vec3(1.0, 0.93, 0.84) * (2.6 * gap * (0.35 + 0.65 * smoothstep(0.3, 0.6, fb(at * 1.2 + 0.9 * uTime))) + 0.5 * through);
      // their black thins out away from the core, as soot does, or a whole plate would lie there like a scrap of paper
      float sooty = smoothstep(1.15, 0.15, r - reach + 1.7 * (fb(at * 0.95 + 5.0) - 0.45) + 0.5 * (fine - 0.5));
      glow = mix(glow * mix(1.0, 0.3, next), burn, white) + beside; float black = next * sooty * max(smoothstep(0.7, 0.2, -inside), smoothstep(0.42, 0.58, fb(mid2 * 1.3 + 21.0))); c *= 1.0 - 0.7 * black; // some lie bare in their glowing joints
      // some have tipped: one side catches the light; some are gone, and the hole is black
      float lean2 = fract(pl.y * 7.3) * 6.283, tips = step(0.45, fract(pl.y * 13.7)), hole = step(0.8, fract(pl.y * 23.1)) * next * sooty;
      c += vec3(0.16, 0.12, 0.085) * tips * next * (1.0 - hole) * smoothstep(-0.1, 0.55, dot(at - mid2, vec2(cos(lean2), sin(lean2)))); c *= 1.0 - 0.85 * hole;
      // a trace of the colours of a prism, only on its edge and only here and there
      float some = smoothstep(0.42, 0.62, fb(at * 0.7 + 0.25 * uTime + 81.0)), rimmed = smoothstep(0.75, 0.0, abs(inside));
      glow += some * rimmed * (white * smoothstep(0.11, 0.03, pl.x) * smoothstep(1.2, 1.8, burn.g) * vec3(-1.5, -0.8, 0.0) + (1.0 - white) * smoothstep(0.13, 0.03, pl.x) * smoothstep(0.045, 0.1, gapes) * vec3(0.3, 0.07, 0.0));
      glow = max(glow, 0.0) * (uOff < 0.0 ? uCore : 1.0); cover = max(cover, max(white, max(smoothstep(0.0, 0.75, black) * 0.94, gap)));
      glow = mix(molten, glow, stays); cover = mix(under, cover, stays); c = mix(bed, c, stays);
    }
    float edge = smoothstep(${REACH.toFixed(2)}, ${(REACH - 0.5).toFixed(2)}, q);
    #ifdef PRINT
    if (cover * edge < 0.004) discard;
    // what is left are the joints between broken plates, as in dry earth: only the great ones, sharp and dark, and here and there closed
    float opens = smoothstep(0.36, 0.44, fb(at * 0.95 + 131.0)) * smoothstep(0.05, 0.3, large), chips = (n2(at * 4.7 + 9.0) - 0.5) * 0.05 + (n2(at * 11.0) - 0.5) * 0.03;
    float gapes = joint(bent * 0.42) + chips, broad = 0.022 + 0.05 * wide * mid, seam2 = max(smoothstep(broad + 0.02, broad, gapes) * opens, smoothstep(0.55, 0.8, own)), lip2 = smoothstep(broad + 0.11, broad + 0.02, gapes) * opens * (1.0 - seam2);
    // every plate has sunk a little its own way, and its edge has crumbled toward the joint
    vec4 slab = plate(bent * 0.42); float held = smoothstep(0.25, 0.7, burnt);
    vec2 slope = vec2(cracks(at + vec2(0.05, 0.0)) - cracks(at - vec2(0.05, 0.0)), cracks(at + vec2(0.0, 0.05)) - cracks(at - vec2(0.0, 0.05))) * 10.0;
    vec2 leans = clamp(slope * 0.13 * lip2, -0.6, 0.6) + (vec2(slab.y, fract(slab.y * 7.7)) - 0.5) * 0.36 * held + (vec2(n2(at * 5.0), n2(at * 5.0 + 23.0)) - 0.5) * 0.4 * burnt;
    c *= mix(1.0, 0.82 + 0.36 * fract(slab.y * 3.3), held); c = mix(c, vec3(0.01, 0.009, 0.009), seam2); cover = max(cover, 0.95 * seam2);
    nmPrint(c, normalize(vec3(leans.x, 1.0, leans.y)), 0.0, cover * edge);
    #else
    // what came later lies over it, once it is cold (fx/soil.ts); the dust in the air does not care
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

/** How the light bears on the place while it stands there. */
export interface Strain {
  /** How far the core reaches from the middle, in tiles (0 = there is none: the light is drawn elsewhere), and where in it the light stands. */
  reach: number;
  foot: { x: number; y: number };
  /** Two more swells of dust: the second in which each begins, and how strong it is, 0 = none. */
  waves: readonly [number, number, number, number];
}

/** So many places may glow at once: the oldest makes room. Seconds after the light until its body lies on the land for good (land.ts), and until the last glow of it goes out. [Claude, for testing] */
const ROOM = 4;
const LASTS = { print: 1, from: 60, gone: 90, hurried: 3 };

interface Place {
  readonly at: THREE.Vector4;
  readonly gone: THREE.Vector2;
  readonly was: { x: number; y: number };
  readonly how: { on: { value: number }; off: { value: number }; left: { value: number }; body: { value: number }; core: { value: number }; reach: { value: number }; foot: { value: THREE.Vector2 }; waves: { value: THREE.Vector4 } };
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
    const how = { on: { value: -1 }, off: { value: -1 }, left: { value: 1 }, body: { value: 1 }, core: { value: 0 }, reach: { value: 0 }, foot: { value: new THREE.Vector2() }, waves: { value: new THREE.Vector4() } };
    const uniforms = { ...this.soil.uniforms, ...sharedUniforms('uTime', 'uAmbient', 'uSunCol', 'uRelief', 'uReliefK'), uAt: { value: at }, uGone: { value: gone }, uOn: how.on, uOff: how.off, uLeft: how.left, uBody: how.body, uCore: how.core, uReach: how.reach, uFoot: how.foot, uWaves: how.waves };
    const mesh = new THREE.Mesh(this.plane, new THREE.ShaderMaterial({ name: 'torn', uniforms, vertexShader: VERT, fragmentShader: FRAG, ...OVER, ...(style.lean ? {} : SEEN), side: THREE.DoubleSide }));
    mesh.name = 'torn';
    mesh.frustumCulled = false;
    mesh.renderOrder = 1.5; // over all that never glows (scars.ts): where it has gone cold it gives way by itself
    mesh.visible = false;
    this.scene.add(mesh);
    const place = { at, gone, was: { x: 0, y: 0 }, how, mesh, used: false };
    this.places.push(place);
    return place;
  }

  /** `gone` = how far the ground has moved past the machine so far; `core` = 0-1 how brightly the light itself stands in it, 0 = it is drawn elsewhere; `strain`: how the light that stands in it bears on it. To be called for every picture. */
  set(s: Standing, gone: { x: number; y: number }, core = 0, strain: Strain = { reach: core > 0 ? CORE * s.radius : 0, foot: { x: 0, y: 0 }, waves: [0, 0, 0, 0] }): void {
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
      this.now.how.reach.value = strain.reach;
      this.now.how.foot.value.set(strain.foot.x, strain.foot.y);
      this.now.how.waves.value.fromArray(strain.waves);
    }
    for (const p of this.places) {
      const { on, off, left } = p.how;
      if (p.used && p !== this.now) {
        p.how.core.value = 0;
        on.value += dt;
        off.value = Math.max(0, off.value) + dt;
        p.how.core.value = 0;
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
