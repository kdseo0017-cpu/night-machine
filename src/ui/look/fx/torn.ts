/**
 * Ground that has been struck by the great white beam: charred, torn open along its own joints, and molten in them. Uneven
 * everywhere: here a wide run of melt, there a thread, there cold crust. It cools from white over orange to black.
 */
import * as THREE from 'three';
import { GROUND_Y } from '../dims';
import { HEAT } from '../gl/clouds';
import { sharedUniforms } from '../gl/lit';
import { RELIEF_PARS } from '../gl/relief';
import { OVER } from './ribbon';
import { SOIL_PARS, type Soil } from './soil';

/** How far it reaches, in radii of the place. [Claude, for testing] */
const REACH = 2.1;

const VERT = /* glsl */ `
  uniform vec4 uAt; uniform vec2 uGone;
  varying vec2 vP; varying vec2 vW;
  void main() {
    vP = position.xy * ${REACH.toFixed(2)}; vW = uAt.xy + vP * uAt.z + uGone;
    gl_Position = projectionMatrix * viewMatrix * vec4(vW.x, ${(GROUND_Y + 0.04).toFixed(3)}, vW.y, 1.0);
  }`;

const FRAG = /* glsl */ `
  uniform vec4 uAt; uniform float uOn; uniform float uOff; uniform float uTime; uniform vec3 uAmbient; uniform vec3 uSunCol;
  varying vec2 vP; varying vec2 vW;
  ${RELIEF_PARS}
  ${HEAT}
  ${SOIL_PARS}
  float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
  float fb(vec2 p) { return n2(p) * 0.5 + n2(p * 2.1 + 7.0) * 0.3 + n2(p * 4.3 + 19.0) * 0.2; }
  float joint(vec2 p) { // 0 in the middle of a joint between two plates
    vec2 i = floor(p), f = fract(p); float a = 9.0, b = 9.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), r = g + vec2(h1(i + g), h1(i + g + 31.7)) - f; float d = dot(r, r); if (d < a) { b = a; a = d; } else b = min(b, d); }
    return sqrt(b) - sqrt(a);
  }
  void main() {
    float q = length(vP); if (uOn < 0.0 || q > ${REACH.toFixed(2)}) discard;
    vec2 g = vW + uReliefK.xy, at = vW - uAt.xy;
    nmRl = log2(max(1.0, float(textureSize(uRelief, 0).x) * length(dFdx(vW))));
    float low = nmField(g).a, big = fb(at * 0.33 + 3.0), mid = fb(at * 0.9 + 11.0), fine = fb(at * 3.1 + 5.0);
    float rough = q * 0.72 + (big - 0.5) * 0.9 + (mid - 0.5) * 0.35, grow = smoothstep(0.0, 4.6, uOn);
    // char: thick in the middle, blown out in tongues
    float tongue = fb(at / max(length(at), 0.3) * 3.4 + 23.0), burnt = smoothstep(1.55 + 0.9 * (tongue - 0.4), 0.75, rough) * smoothstep(0.05, 0.9, uOn);
    vec3 day = uAmbient + uSunCol * 0.6, c = vec3(0.022, 0.02, 0.019) * day * (0.5 + fine) + vec3(0.2, 0.19, 0.18) * day * smoothstep(0.62, 0.8, mid) * 0.4;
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
      float joints = max(max(own, large) * (0.3 + 0.7 * broken), small * broken * 0.8) * smoothstep(1.75, 1.2, q), hot = joints * joints * runs * (0.7 + 0.5 * exp(-max(age, 0.0) * 2.0) + 0.5 * smoothstep(3.4, 5.0, uOn));
      vec3 white = mix(vec3(1.0, 0.72, 0.42), vec3(1.0, 0.95, 0.88), smoothstep(0.25, 0.9, hot)) * hot * 4.2;
      float still = smoothstep(0.0, 0.12, uOff); glow = mix(white, glow, still); cover = max(cover, min(1.0, joints * runs));
    }
    // while it burns the ground boils in a ragged ring round its foot: broad blisters that swell and burst, no veins
    if (uOff < 0.35) { float w = length(at) + (fb(at * 0.7 + 33.0) - 0.5) * 3.4, some = smoothstep(0.44, 0.6, fb(at * 0.5 + 51.0 + 0.12 * uTime)), ring = smoothstep(1.7, 2.5, w) * smoothstep(3.9, 2.9, w) * some, blister = fb(at * 1.7 + vec2(0.7, -0.5) * uTime) * 0.6 + fb(at * 4.1 - vec2(0.9, 0.6) * uTime) * 0.4; float b = ring * smoothstep(0.43, 0.6, blister) * smoothstep(0.35, 1.3, uOn) * smoothstep(0.35, 0.0, uOff); vec3 boil = nmHeat(0.5 + 0.45 * smoothstep(0.42, 0.72, blister)); boil = mix(vec3(1.0, 0.95, 0.88) * dot(boil, vec3(0.3, 0.59, 0.11)), boil, smoothstep(0.0, 0.12, uOff)); glow += boil * b * (0.6 + 2.2 * smoothstep(0.45, 0.7, blister)); cover = max(cover, b); }
    cover = max(cover, melt);
    float edge = smoothstep(${REACH.toFixed(2)}, ${(REACH - 0.5).toFixed(2)}, q);
    if (cover * edge < 0.004) discard;
    edge *= 1.0 - nmGives(vW, uSoilAt.z - uOn, exp(-max(uOff, 0.0) / 9.0));
    gl_FragColor = vec4((c * cover + glow) * edge, cover * edge);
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

export class Torn {
  private readonly at = { value: new THREE.Vector4() };
  private readonly gone = { value: new THREE.Vector2() };
  private readonly on = { value: -1 };
  private readonly off = { value: -1 };
  private readonly was = { x: 0, y: 0 };
  private stood = -1;
  private readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

  constructor(scene: THREE.Scene, private readonly soil: Soil) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const uniforms = { ...soil.uniforms, ...sharedUniforms('uTime', 'uAmbient', 'uSunCol', 'uRelief', 'uReliefK'), uAt: this.at, uGone: this.gone, uOn: this.on, uOff: this.off };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'torn', uniforms, vertexShader: VERT, fragmentShader: FRAG, ...OVER, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1.5; // over all that never glows (scars.ts): where it has gone cold it gives way by itself
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  /** `gone` = how far the ground has moved past the machine so far. */
  set(s: Standing, gone: { x: number; y: number }): void {
    if (s.on < 0.02) Object.assign(this.was, { x: gone.x, y: gone.y });
    this.gone.value.set(gone.x - this.was.x, gone.y - this.was.y);
    this.at.value.set(s.x, s.y, s.radius, 0);
    this.on.value = s.on;
    this.off.value = s.off;
    this.mesh.visible = s.on >= 0;
    if (s.on < 0) {
      this.stood = -1;
      return;
    }
    if (this.stood < 0) this.soil.struck({ x: s.x, y: s.y, wide: s.radius * 1.25, deep: 1, throws: 0, seed: s.radius });
    this.stood = s.on;
    this.soil.glows(s.x, s.y, s.x, s.y, s.radius * 1.4, Math.exp(-Math.max(s.off, 0) / 9));
  }
  hide(): void {
    this.stood = -1;
    this.mesh.visible = false;
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
