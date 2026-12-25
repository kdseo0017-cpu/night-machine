/**
 * A pillar of light that stands on one round place: the light in it streams down without pause, its foot burns the ground to
 * liquid glass, and hard streaks run outward from it on all sides. Two flat pieces, two draw calls: the pillar itself,
 * upright, so that it runs up out of the picture; and the ground, from the shock ring to the cold crater.
 * All numbers [Claude, for testing].
 */
import * as THREE from 'three';
import { GROUND_Y } from '../dims';
import { HEAT } from '../gl/clouds';
import { sharedUniforms } from '../gl/lit';
import { OVER } from './ribbon';

/** Tiles from the middle to the end of the longest streak beyond the rim, and how high the pillar is. */
const STREAKS = 14;
const HIGH = 150;
/** The camera looks down at 80 degrees: so much of a height is seen as a way up the picture. */
const LEAN = 0.176;
/** Seconds from one wave of light in the pillar to the next: slower than three in a second by far. */
export const BEAT = 0.85;

const NOISE = /* glsl */ `
  float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
  vec2 h2(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
  float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i).x, h2(i + vec2(1.0, 0.0)).x, f.x), mix(h2(i + vec2(0.0, 1.0)).x, h2(i + vec2(1.0, 1.0)).x, f.x), f.y); }`;

const UP_VERT = /* glsl */ `
  uniform vec4 uAt; // x, z, radius now, share of the light
  varying float vU; varying float vS;
  void main() {
    vU = position.x;
    vec3 p = vec3(uAt.x + position.x * uAt.z, ${GROUND_Y.toFixed(3)}, uAt.y);
    if (position.y < 0.0) { p.z -= position.y * uAt.z; vS = position.y * uAt.z; }
    else { p.y += position.y * ${HIGH.toFixed(1)}; vS = position.y * ${(HIGH * LEAN).toFixed(2)}; }
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    gl_Position.z = 0.0; // it reaches higher than the camera stands
  }`;
const UP_FRAG = /* glsl */ `
  uniform vec4 uAt; uniform float uTime; uniform float uSolid; uniform float uSoft; uniform float uOn;
  varying float vU; varying float vS;
  ${NOISE}
  void main() {
    float R = uAt.z, k = uAt.w, w = vU * R;
    float d = vS < 0.0 ? length(vec2(vU, vS / R)) : abs(vU);
    // its foot has no edge: it dissolves into the blaze
    float foot = smoothstep(R * 1.5, -R * 0.2, vS), boil = n2(vec2(w * 0.9, vS * 0.9 + uTime * 3.0)) * 0.6 + n2(vec2(w * 2.3 + 7.0, vS * 2.1 + uTime * 6.0)) * 0.4;
    d += (n2(vec2(w * 1.7 + 9.0, vS * 0.7 + uTime * 9.0)) - 0.5) * 0.05 + (boil - 0.5) * 0.5 * foot;
    // light that falls: fine threads, very fast
    float fall = vS + uTime * 44.0;
    float threads = n2(vec2(w * 11.0, fall * 0.13)) * 0.5 + n2(vec2(w * 27.0 + 40.0, fall * 0.24)) * 0.5;
    // waves that run down it, one after the other, and burst at the foot
    float run = (1.0 - fract(uOn / ${BEAT.toFixed(2)})) * 24.0, wave = exp(-pow((vS - run) / 1.6, 2.0)) + 0.5 * smoothstep(0.0, 6.0, vS - run) * exp(-max(0.0, vS - run) * 0.3);
    float inside = smoothstep(1.0 + 0.12 * foot, 0.9 - 0.45 * foot, d), heart = smoothstep(0.95, 0.2, d);
    float body = (0.62 + 0.8 * heart) * (0.72 + 0.75 * threads * threads + 0.55 * wave * uSoft);
    // a hard white core in the middle of it
    float aw = abs(w);
    body += 1.5 * smoothstep(0.2 * R, 0.05 * R, aw + 0.1 * R * (threads - 0.5)) * step(0.0, vS + R * 0.4);
    // stones from the ground float up in it and are gone
    vec2 g = vec2(w * 1.5, (vS - uTime * 2.6) * 1.2), i = floor(g), q = fract(g) - 0.5; vec2 r = h2(i);
    float speck = step(0.8, r.x) * smoothstep(0.24, 0.12, length(q - (r - 0.5) * 0.4) / max(0.2, 1.0 - vS / 7.0)) * step(-R * 0.6, vS) * step(vS, 7.0);
    body *= 1.0 - 0.75 * speck * inside;
    // farther up it is less dense: it must not wipe out what stands behind it
    float up = mix(1.0, 0.5, smoothstep(1.0, 15.0, vS));
    // where it strikes it is densest
    body += foot * (0.35 + 0.75 * heart) * (0.75 + 0.5 * threads);
    vec3 c = vec3(1.0, 0.985, 0.955) * body * 2.1 * inside * up;
    // the faintest fringe, at the outer edge alone: white-gold, palest blue, palest rose
    vec3 fringe = vec3(1.0, 0.84, 0.55) * exp(-pow((d - 0.955) / 0.03, 2.0)) + vec3(0.62, 0.8, 1.0) * exp(-pow((d - 1.0) / 0.028, 2.0)) + vec3(1.0, 0.7, 0.8) * exp(-pow((d - 1.045) / 0.03, 2.0));
    c += fringe * 0.34 * up * (1.0 - foot);
    // lit air round it
    c += vec3(1.0, 0.93, 0.8) * 0.2 * exp(-max(0.0, d - 1.0) * R * 0.9) * smoothstep(1.5, 1.1, d) * (1.0 - inside) * up;
    float cover = inside * mix(1.0, 0.5, smoothstep(R * 0.7, R * 0.7 + 12.0, vS)) * uSolid;
    gl_FragColor = vec4(c * k * mix(0.05, 1.0, uSolid), cover * min(1.0, k));
  }`;

const DOWN_VERT = /* glsl */ `
  uniform vec4 uAt; uniform vec2 uGone; uniform float uFull;
  varying vec2 vP;
  void main() {
    vP = position.xy * (uFull * 2.2 + ${STREAKS.toFixed(1)});
    gl_Position = projectionMatrix * viewMatrix * vec4(uAt.x + vP.x + uGone.x, ${(GROUND_Y + 0.04).toFixed(3)}, uAt.y + vP.y + uGone.y, 1.0);
  }`;
const DOWN_FRAG = /* glsl */ `
  uniform vec4 uAt; uniform float uFull; uniform float uTime; uniform float uOn; uniform float uOff; uniform float uSoft;
  uniform vec3 uAmbient; uniform vec3 uSunCol;
  varying vec2 vP;
  ${HEAT}
  ${NOISE}
  vec2 plates(vec2 p) {
    vec2 i = floor(p), f = fract(p); float a = 9.0, b = 9.0, id = 0.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y)), o = h2(i + g), r = g + o - f; float d = dot(r, r);
      if (d < a) { b = a; a = d; id = o.x; } else if (d < b) b = d;
    }
    return vec2(sqrt(b) - sqrt(a), id);
  }
  // hard rays from the rim outward, n places for them; each is born, races out and dies, and the next one goes another way
  vec2 rays(float a, float r, float n, float seed, float wide, float reach, float life) {
    float x = a * n, i = mod(floor(x), n), pace = life * (0.7 + 0.7 * h1(i * 1.7 + seed)), turn = floor(uOn / pace), u = fract(uOn / pace), key = i * 7.7 + seed + turn * 13.1;
    float q = h1(key), off = (h1(key * 1.3 + 5.0) - 0.5) * 0.8, side = (fract(x) - 0.5 - off) * 6.2832 * r / n;
    float far = reach * (0.35 + 0.65 * h1(key * 2.1 + 9.0)), head = uFull * 0.8 + far * (1.0 - pow(1.0 - u, 2.6)), tail = uFull * 0.7 + far * smoothstep(0.25, 1.0, u) * 0.9;
    float w = wide * (0.5 + q) * (0.7 + r * 0.05) * (0.35 + n2(vec2(r * 1.6 - uTime * 14.0, key))) * (0.12 + 0.88 * smoothstep(head, mix(tail, head, 0.25), r)); // it ends in a point
    float line = exp(-side * side / (w * w)) * smoothstep(head, head - 4.0, r) * smoothstep(tail - 3.0, tail + 1.0, r) * (1.0 - smoothstep(0.55, 1.0, u));
    return vec2(line * (0.45 + 1.1 * n2(vec2(r * 0.75 - uTime * 15.0, key))), line);
  }
  void main() {
    float r = length(vP), a = atan(vP.y, vP.x) / 6.2832 + 0.5, k = uAt.w, q = r / uFull;
    if (uOn < 0.0) discard;
    float rough = n2(vP * 1.3) * 0.55 + n2(vP * 4.7) * 0.45;
    float front = uFull + ${STREAKS.toFixed(1)} * (1.0 - exp(-3.4 * uOn)), come = smoothstep(front, front - 1.5, r);
    float slam = exp(-uOn * 1.7);
    vec2 main_ = rays(a, r, 15.0, 3.0, 0.17, ${STREAKS.toFixed(1)}, 0.95), more = rays(fract(a + 0.031), r, 11.0, 150.0, 0.12, ${(STREAKS * 0.8).toFixed(1)}, 0.7), fine = rays(a, r, 43.0, 60.0, 0.06, 7.0, 0.5);
    main_ += more;
    float grow = smoothstep(0.3, 4.6, uOn); // the whole of it climbs for five seconds
    float out_ = smoothstep(0.92, 1.02, q);
    vec3 c = vec3(0.0); float cover = 0.0;
    // the scorched ground, a ring of ash on it, and black tongues where the streaks ran
    float burn = smoothstep(2.05, 1.05, q + (rough - 0.5) * 0.7), tongue = smoothstep(uFull + 11.0, uFull, r) * smoothstep(0.62, 0.86, n2(vP / max(r, 0.1) * 9.0) + 0.25 * rough) * 0.7;
    cover = max(burn * 0.88, tongue) * come * smoothstep(0.0, 0.5, uOn);
    float ash = smoothstep(0.98, 1.08, q) * smoothstep(1.62, 1.12, q + (rough - 0.5) * 0.5) * smoothstep(0.35, 0.7, rough) * come;
    vec3 day = uAmbient + uSunCol * 0.6;
    c += vec3(0.2, 0.19, 0.18) * ash * (day + 0.09);
    // the halo: a blaze that streams outward, steady
    float wind = n2(vec2(a * 44.0, r * 0.8 - uTime * 5.0)) * 0.6 + n2(vP * 1.1 - vP / max(r, 0.1) * uTime * 4.0) * 0.4;
    float halo = smoothstep(mix(1.9, 2.7, grow), 0.95, q);
    c += vec3(1.0, 0.7, 0.32) * halo * halo * (0.45 + 0.95 * wind) * mix(1.9, 2.9, grow) * k * come * out_;
    // where the pillar meets the ground there is only blaze; every wave of light bursts there and runs out
    c += vec3(1.0, 0.93, 0.78) * exp(-pow((q - 1.02) / 0.2, 2.0)) * (1.6 + 2.2 * wind) * k * come;
    float beat = fract(uOn / ${BEAT.toFixed(2)}), swell = (r - uFull * 0.95 - 7.5 * (1.0 - pow(1.0 - beat, 2.0))) / (0.5 + 1.6 * beat);
    c += vec3(1.0, 0.86, 0.6) * exp(-swell * swell) * (0.3 + 1.1 * wind) * 1.1 * pow(1.0 - beat, 1.6) * k * uSoft * out_ * smoothstep(0.8, 1.2, uOn);
    vec3 tint = mix(vec3(1.0, 0.94, 0.8), vec3(1.0, 0.62, 0.3), smoothstep(uFull, uFull + 9.0, r));
    c += tint * (main_.x * 3.0 + fine.x * 1.8) * (0.75 + 1.2 * slam + 0.35 * grow) * k * come * out_;
    // the ring of the blow: low dust that rolls, thicker behind its front, lit from within, thinner the farther it has run
    float at = uFull + 17.0 * (1.0 - exp(-2.3 * uOn)), behind = at - r;
    float billow = n2(vP * 0.7 - vP / max(r, 0.1) * uOn * 1.5) * 0.5 + n2(vP * 1.7 + 30.0) * 0.32 + n2(vP * 4.1) * 0.18, ebb = max(0.0, 1.0 - uOn / 1.7);
    float dust = smoothstep(-0.6, 2.6, behind + (billow - 0.5) * 3.4) * exp(-max(0.0, behind - 1.6) * 0.42) * smoothstep(0.22, 0.75, billow) * step(uFull, r) * ebb * ebb;
    c += mix(vec3(0.95, 0.66, 0.38), vec3(1.0, 0.86, 0.62), slam) * dust * (0.18 + 0.9 * billow * billow) * uSoft * exp(-uOn * 0.8);
    cover = max(cover, 0.5 * dust);
    // the ground cracks beyond the rim, farther and farther
    vec2 net = plates(vP * 0.8 + vec2(n2(vP * 1.1), n2(vP * 1.1 + 20.0)) * 0.9);
    float torn = smoothstep(0.075, 0.0, net.x) * smoothstep(1.12 + 0.75 * smoothstep(0.2, 4.5, uOn), 1.0, q + (rough - 0.5) * 0.3) * out_ * smoothstep(0.35, 0.6, n2(vP * 0.6 + 11.0) + 0.25);
    c += vec3(1.0, 0.3, 0.05) * torn * 3.4 * exp(-max(0.0, uOff) * 0.28);
    cover = max(cover, torn * 0.9);
    // the crater: liquid while it is fed, then it cools from the rim inward
    // uneven, with tongues of melt that ran over the rim
    vec2 way = vP / max(r, 0.01);
    float tongues = smoothstep(0.55, 0.95, n2(way * 5.5 + 3.0)) * 0.42 + (n2(way * 1.9 + 17.0) - 0.5) * 0.34;
    float edge = q - tongues * smoothstep(0.1, 2.5, uOn) + (rough - 0.5) * 0.16, pool = smoothstep(1.03, 0.97, edge) * smoothstep(0.0, 0.25, uOn);
    if (pool > 0.0) {
      float sunk = smoothstep(0.62, 0.5, q + (rough - 0.5) * 0.22); // the middle lies deeper and stays hot longest
      float slow = mix(0.32, 1.25, clamp(1.0 - q * q, 0.0, 1.0)) * mix(1.0, 1.5, sunk) * mix(0.85, 1.15, rough), t = max(0.0, uOff) / slow;
      vec2 swirl = vec2(n2(vP * 0.9 + 5.0), n2(vP * 0.9 + 40.0)) * 1.5, plate = plates(vP * 1.25 + swirl);
      float heat = exp(-t * 0.3), closed = smoothstep(0.9, 5.5, t + plate.y * 1.3), crack = smoothstep(0.06 + 0.16 * rough, 0.0, plate.x);
      float deep = max(0.62 * exp(-t * 0.2), 0.045), shown = mix(1.0, crack * 0.9 + 0.06 * plate.y, closed);
      float T = clamp(mix(heat, max(heat, deep), closed), 0.0, 1.05);
      vec3 g = nmHeat(T) * pow(T, 3.1) * mix(6.5, 11.0, step(uOff, 0.0)) * mix(0.16, 1.0, smoothstep(0.24, 0.6, uOn)) * shown; // at first only so bright that what stands in it is seen black
      // a shallow bowl of black glass: one lip catches the light, the other lies in the dark, a pale gloss drifts on it
      vec2 n = vP / max(r, 0.01); float wall_ = max(smoothstep(0.7, 0.97, q), 0.8 * exp(-pow((q + (rough - 0.5) * 0.22 - 0.6) / 0.06, 2.0))), lit = dot(n, vec2(0.45, 0.89));
      float gloss = smoothstep(0.62, 0.9, n2(vP * vec2(0.5, 1.5) + swirl)) * 0.7 + pow(max(0.0, lit), 3.0) * wall_ * 1.6;
      vec3 glass = vec3(0.02, 0.021, 0.024) * day * (1.0 + 1.4 * plate.y) + vec3(0.62, 0.68, 0.78) * gloss * (0.05 * day + 0.03);
      g += glass * closed * (1.0 - 0.7 * wall_ * max(0.0, -lit));
      c = mix(c, g, pool); cover = max(cover, pool * 0.985);
    }
    // its raised lip
    float lip = exp(-pow((edge - 1.05) / 0.045, 2.0)) * smoothstep(0.3, 1.0, uOn);
    c += (vec3(0.17, 0.15, 0.135) * (day + 0.09) * (0.6 + 0.8 * rough) + vec3(1.0, 0.24, 0.03) * 1.5 * rough * rough * exp(-max(0.0, uOff) * 0.55)) * lip * smoothstep(0.25, 0.6, rough);
    if (cover < 0.004 && c.r < 0.002) discard;
    gl_FragColor = vec4(c, clamp(cover, 0.0, 1.0));
  }`;

export interface Standing {
  x: number;
  y: number;
  /** Tiles from the middle to the rim, and how much of it the pillar fills now (it swells, and thins to a thread). */
  radius: number;
  wide: number;
  /** 0-1.2: how bright it is; 0-1: how much it hides what stands in it. */
  k: number;
  solid: number;
  /** Seconds since the blow, and since it went out (below 0 while it stands). */
  on: number;
  off: number;
}

export class Pillar {
  private readonly at = { value: new THREE.Vector4() };
  private readonly gone = { value: new THREE.Vector2() };
  private readonly full = { value: 1 };
  private readonly solid = { value: 0 };
  private readonly soft = { value: 1 };
  private readonly on = { value: -1 };
  private readonly off = { value: -1 };
  private readonly was = { x: 0, y: 0 };
  readonly up: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly down: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

  constructor(scene: THREE.Scene) {
    const plate = (corners: number[], index: number[], material: THREE.ShaderMaterial, order: number): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
      g.setIndex(index);
      const m = new THREE.Mesh(g, material);
      m.name = material.name;
      m.frustumCulled = false;
      m.renderOrder = order;
      m.visible = false;
      scene.add(m);
      return m;
    };
    const { at: uAt, gone: uGone, full: uFull, solid: uSolid, soft: uSoft, on: uOn, off: uOff } = this;
    this.up = plate(
      [-1.5, -1.5, 0, 1.5, -1.5, 0, -1.5, 0, 0, 1.5, 0, 0, -1.5, 1, 0, 1.5, 1, 0], [0, 1, 3, 0, 3, 2, 2, 3, 5, 2, 5, 4],
      new THREE.ShaderMaterial({ name: 'pillar', uniforms: { ...sharedUniforms('uTime'), uAt, uSolid, uSoft, uOn }, vertexShader: UP_VERT, fragmentShader: UP_FRAG, ...OVER, depthTest: false, side: THREE.DoubleSide }), 8);
    this.down = plate(
      [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], [0, 1, 2, 0, 2, 3],
      new THREE.ShaderMaterial({ name: 'crater', uniforms: { ...sharedUniforms('uTime', 'uAmbient', 'uSunCol'), uAt, uGone, uFull, uSoft, uOn, uOff }, vertexShader: DOWN_VERT, fragmentShader: DOWN_FRAG, ...OVER, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }), 1);
  }

  /** `gone` = how far the ground has moved past the machine so far. */
  set(s: Standing, gone: { x: number; y: number }, calm: boolean): void {
    if (s.on < 0.02) Object.assign(this.was, { x: gone.x, y: gone.y });
    this.gone.value.set(gone.x - this.was.x, gone.y - this.was.y);
    this.at.value.set(s.x, s.y, Math.max(0.05, s.radius * s.wide), s.k * (calm ? 0.55 : 1));
    this.full.value = s.radius;
    this.solid.value = s.solid;
    this.soft.value = calm ? 0.3 : 1;
    this.on.value = s.on;
    this.off.value = s.off;
    this.up.visible = s.k > 0.003;
    this.down.visible = s.on >= 0;
  }
  hide(): void {
    this.up.visible = this.down.visible = false;
  }
  dispose(): void {
    for (const m of [this.up, this.down]) {
      m.removeFromParent();
      m.geometry.dispose();
      m.material.dispose();
    }
  }
}
