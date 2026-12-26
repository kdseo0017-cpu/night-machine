/**
 * What a railgun's slug does to the air and the ground, drawn from four small gas simulations (tools/range/bake/rail.cpp).
 *
 * One shader for all of it. Along the line every pixel has an age of its own: the slug was there so many moments ago.
 * So the furrow runs out after the slug, the front of pressure becomes a cone, and nothing moves in steps. The dust is lit
 * by the lamps, flashes and searchlights that are on, as the smoke of a blast is (gl/clouds.ts), and besides by the line
 * itself, whose light was sent through the dust in the simulation.
 */
import * as THREE from 'three';
import type { Bake } from '../../../src/ui/look/gl/baked';
import { HULL_PARS, LIGHT_PARS, MAX_CONE, MAX_FLASH, sharedUniforms } from '../../../src/ui/look/gl/lit';
import { CLOUD_FRAME } from '../../../src/ui/look/gl/post';

/** Which channels of a bake go where: as in gl/baked.ts, without the pair that only fires need. */
export const LAYOUT = [
  ['a', [0, 1, 2, 3], false],
  ['b', [4, 5, 6, 7], false],
  ['aux', [8, 9, 10, 11], true],
] as const;

const VERT = /* glsl */ `
  uniform vec3 uFrom; uniform vec3 uWay; uniform vec4 uBox; // box: from, to along the way; half the width; how far along its first pixel lies
  uniform vec3 uCamFwd; uniform float uFlat;
  varying vec2 vP; varying vec3 vW;
  void main() {
    vec3 side = uFlat > 0.5 ? normalize(vec3(-uWay.z, 0.0, uWay.x)) : normalize(cross(uCamFwd, uWay));
    if (side.x * -uWay.z + side.z * uWay.x < 0.0) side = -side;
    vP = vec2(mix(uBox.x, uBox.y, position.x + 0.5), position.y * 2.0 * uBox.z);
    vW = uFrom + uWay * vP.x + side * vP.y;
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
    gl_Position.z = 0.0;
  }`;

const FRAG = /* glsl */ `
  precision highp sampler2DArray;
  uniform sampler2DArray tA; uniform sampler2DArray tB; uniform sampler2DArray tAux;
  uniform vec4 uPiece; // begin, length, width of the simulated piece, tiles per tile of it
  uniform vec4 uTime;  // age, last moment, how the moments lie, number of them
  uniform float uSpeed; uniform float uRepeat; uniform float uSeed; uniform float uTorn; uniform float uFront; uniform float uLift; uniform float uOutside;
  uniform vec3 uWay; uniform vec4 uBox; uniform vec3 uDust; uniform vec3 uSmoke; uniform vec4 uOwnCol; uniform float uFade; uniform float uGain; uniform vec2 uThin; uniform float uFollow;
  uniform vec3 uAmbient; uniform vec3 uSunDir; uniform vec3 uSunCol;
  uniform sampler2D tUnder; uniform sampler2D uDepth; uniform vec2 uScreen; uniform float uNear; uniform float uFar; uniform vec3 uCamPos; uniform vec3 uCamFwd;
  varying vec2 vP; varying vec3 vW;
  ${HULL_PARS}
  ${LIGHT_PARS}
  float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float nz(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
  // Light by the side it comes from, in the frame of the way: ahead, behind, right, left, above.
  float side[5];
  vec3 nmE, nmW, nmS, nmN, nmA;
  void add(vec3 d, vec3 col) {
    vec2 f = normalize(uWay.xz); d = vec3(dot(d.xz, f), d.y, dot(d.xz, vec2(-f.y, f.x)));
    vec3 q = d * d;
    if (d.x > 0.0) nmE += col * q.x; else nmW += col * q.x;
    if (d.z > 0.0) nmS += col * q.z; else nmN += col * q.z;
    if (d.y > 0.0) nmA += col * q.y;
  }
  void gather(vec3 p) {
    nmE = nmW = nmS = nmN = uAmbient * 0.4; nmA = uAmbient * 0.9;
    add(uSunDir, uSunCol);
    for (int i = 0; i < ${MAX_FLASH}; i++) { if (i >= uFlashN) break; vec3 v = uFlashPos[i].xyz - p; float d = max(length(v), 0.35); add(v / d, uFlashCol[i] * nmFlashAtt(d, uFlashPos[i].w)); }
    for (int i = 0; i < ${MAX_CONE}; i++) { if (i >= uConeN) break; vec3 l; float a = nmConeSoft(p, i, l); add(l, uConeCol[i].rgb * a); }
  }
  vec2 enc(vec2 e) { vec2 v = e * 2.0 - 1.0; return v * abs(v) * 30.0; }
  void read(vec2 uv, float k, float dt, float flip, out vec4 a, out vec4 b, out vec4 x) {
    vec2 m = enc(texture(tAux, vec3(uv, k)).xy) * dt / uPiece.yz; m.y = -m.y * -1.0;
    vec3 q = vec3(uv - m, k); a = texture(tA, q); b = texture(tB, q); x = texture(tAux, q);
    a *= a; b.xy *= b.xy; b.w = (exp2(b.w * 8.588715) - 1.0) / 6.0;
  }
  void main() {
    float along = vP.x, wide = vP.y, size = uPiece.w;
    float age = uTime.x - max(0.0, along) / uSpeed;
    vec3 c = vec3(0.0); float al = 0.0;
    vec2 su = gl_FragCoord.xy / uScreen;
    float sceneAt = uNear + texture2D(uDepth, su).r * (uFar - uNear);
    // ---- the front of pressure: a trembling seam in the air that runs out to both sides, and is a cone because the slug is ahead of it
    if (uFront > 0.0 && age > 0.0 && age < 0.3) {
      float far = 9.0 * (1.0 - exp(-age * 5.0)), q = abs(wide) - far * (0.94 + 0.12 * nz(vec2(along * 1.3, wide > 0.0 ? 2.0 : 9.0)));
      float w = smoothstep(-0.55, -0.05, q) * smoothstep(0.1, 0.0, q) * (1.0 - smoothstep(0.08, 0.3, age)) * uFront * smoothstep(0.1, 1.8, along) * smoothstep(0.0, 1.5, uBox.y - along) * smoothstep(1.0, 0.6, abs(wide) / uBox.z); // no edge of its own
      if (w > 0.01) {
        vec2 px = vec2(-uWay.z, -uWay.x) * sign(wide); // the way out, on the picture
        vec3 bent = max(texture2D(tUnder, su + px * w * 0.012 * vec2(uScreen.y / uScreen.x, 1.0)).rgb, 0.0);
        c = bent * (1.0 + 0.5 * w); al = min(1.0, w * 3.0); c *= al;
      }
    }
    if (age > 0.0) {
      float piece = along / size + uSeed * uPiece.y * 2.0, k = 1.0, flip = 1.0;
      vec2 p;
      if (uRepeat > 0.5) { // end to end, every second one mirrored
        float n = piece / uPiece.y, f = fract(n); if (mod(floor(n), 2.0) > 0.5) { f = 1.0 - f; flip = -1.0; } p = vec2(mix(0.02, 0.98, f), wide / size / uPiece.z + 0.5);
      } else p = vec2((along / size - uPiece.x) / uPiece.y, wide / size / uPiece.z + 0.5);
      float t = age, m = pow(clamp(t / uTime.y, 0.0, 1.0), 1.0 / uTime.z) * (uTime.w - 1.0), i0 = min(floor(m), uTime.w - 2.0), f = m - i0;
      float t0 = uTime.y * pow(i0 / (uTime.w - 1.0), uTime.z), t1 = uTime.y * pow((i0 + 1.0) / (uTime.w - 1.0), uTime.z);
      vec4 a0, b0, x0, a1, b1, x1;
      read(p, i0, t - t0, flip, a0, b0, x0); read(p, i0 + 1.0, t - t1, flip, a1, b1, x1);
      vec4 A = mix(a0, a1, f), B = mix(b0, b1, f), X = mix(x0, x1, f);
      vec2 rim = smoothstep(vec2(0.0), vec2(uRepeat > 0.5 ? 0.0001 : 0.05, 0.09), p) * smoothstep(vec2(0.0), vec2(uRepeat > 0.5 ? 0.0001 : 0.05, 0.09), 1.0 - p); float edge = rim.x * rim.y;
      // How much of it there is, unevenly along the way.
      float ends = uRepeat > 0.5 ? smoothstep(0.0, uTorn > 0.5 ? 0.9 : 2.2, uBox.y - along + (nz(vP * 1.7) - 0.5) * 0.9) * smoothstep(-0.1, 0.5, along) : 1.0;
      float share = uFade * edge * ends * (1.0 - smoothstep(uThin.x, uThin.y, age * (0.85 + 0.3 * nz(vec2(along * 0.6, uSeed * 9.0)))));
      if (uTorn > 0.0) {
        // The torn air glows by itself. At first it is as hot as a spark, then it falls to a deep blue, and goes out in pieces.
        float rag = smoothstep(0.12, 0.75, 0.6 * nz(vec2(along * 0.9 + uSeed * 90.0, 7.0)) + 0.4 * nz(vec2(along * 4.1, uSeed * 50.0 + age * 5.0)));
        float hot = B.w * uGain * mix(1.0, 0.12 + 1.35 * rag, smoothstep(0.0, 0.04, age) * 0.35 + 0.65) * smoothstep(0.0, 0.03, age), cool = exp(-age / 0.05), late = exp(-age / 0.17), spot = 0.35 + 1.3 * nz(vec2(along * 2.3 + uSeed * 40.0, 3.0));
        vec3 blue = mix(vec3(0.05, 0.10, 0.34), vec3(0.24, 0.44, 0.98), clamp(hot * 0.8 * late + cool, 0.0, 1.0));
        blue = mix(blue, vec3(0.92, 0.97, 1.08), cool * cool * smoothstep(0.3, 1.4, hot) * 0.85);
        float bright = hot * (1.25 * cool * smoothstep(0.15, 1.1, hot) * (0.35 + 0.8 * spot) + 1.15 * late * spot + 0.05 * exp(-age / 0.4)) * share;
        // what is left of it is thin pale vapour that takes the light of others
        gather(vW); vec3 lit = (nmA * 0.6 + (nmE + nmW + nmS + nmN) * 0.25) * 0.31831;
        float veil = clamp(hot * 0.16, 0.0, 0.3) * share * smoothstep(0.02, 0.2, age);
        float seen = smoothstep(-0.05, 0.15, sceneAt - dot(vW - uCamPos, uCamFwd));
        c = (blue * bright * uOwnCol.a + lit * 0.5 * veil) * seen; al = veil * seen;
      } else {
        float alpha = B.z, dusty = X.w; float tall = X.z * 28.0 / 6.0 * size;
        vec3 P = vec3(vW.x, vW.y + tall - uLift, vW.z);
        float seen = smoothstep(-0.12, 0.3, (sceneAt - dot(P - uCamPos, uCamFwd)) / (tall + 0.15));
        gather(P);
        if (flip < 0.0) { vec3 s = nmE; nmE = nmW; nmW = s; }
        if (uRepeat > 0.5) { float n = fract(piece / uPiece.y), m1 = 0.5 * (A.x + A.y), q = 0.5 * smoothstep(0.2, 0.0, min(n, 1.0 - n)) * 2.0; A.x = mix(A.x, m1, q); A.y = mix(A.y, m1, q); } // no seam where two pieces meet
        vec3 lit = nmE * A.x + nmW * A.y + nmS * A.z + nmN * A.w + nmA * B.x;
        // the line's own light, which was sent through this very dust
        float near = uRepeat > 0.5 ? 1.0 / (0.35 + abs(wide)) : 1.0 / (0.5 + 0.5 * dot(vP, vP));
        vec3 own = uOwnCol.rgb * B.y * near * (uRepeat > 0.5 ? exp(-age / uOwnCol.a) : exp(-uTime.x / uOwnCol.a));
        float veil = smoothstep(0.004, 0.04, alpha) * share;
        vec3 body = mix(uSmoke, uDust, clamp(dusty, 0.0, 1.0));
        vec3 d = body * (lit + own * 3.14159) * 0.31831;
        // vapour that still burns: white, then blue, and a trace of the iron's own red where it goes out
        float hot = B.w * uGain; if (hot > 0.0) { float w = clamp(hot * 0.5, 0.0, 1.0); d += mix(mix(vec3(0.34, 0.16, 0.12), vec3(0.16, 0.34, 1.0), smoothstep(0.02, 0.3, hot)), vec3(0.95, 0.98, 1.05), w * w) * hot * hot / (hot + 0.35); }
        float o = alpha * veil * seen;
        c = c * (1.0 - o) + d * veil * seen; al = al * (1.0 - o) + o;
      }
    }
    if (al < 0.002 && max(c.r, c.b) < 0.002) discard;
    float k = mix(1.0, smoothstep(-0.05, 0.3, nmBeside(vW.xz)), uOutside);
    vec3 behind = texture2D(tUnder, su).rgb; // red eyes glow through it
    k *= 1.0 - 0.6 * (1.0 - step(0.5, uTorn)) * smoothstep(0.25, 1.0, behind.r) * smoothstep(0.45, 0.2, behind.g / max(behind.r, 1e-3));
    gl_FragColor = vec4(c * k, al * k);
  }`;

export interface WakeKind {
  /** Tiles per tile of the simulation; is it laid end to end along the way; does it glow and nothing else. */
  size: number;
  repeat: boolean;
  torn: boolean;
  /** How the moments lie in time (`warp` in rail.cpp). */
  warp: number;
  /** Seconds between which it thins out. */
  thin: readonly [number, number];
  dust: readonly [number, number, number];
  smoke: readonly [number, number, number];
  /** Brightness of what glows in it. */
  gain: number;
  /** Height of the middle of the simulated thing over the simulated ground: 0 for what lies on the ground. */
  lift: number;
  /** Stops at the base. */
  outside: boolean;
  /** Does the cone of pressure run out from it, 0-1. */
  front: number;
}

export class Wake {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly U;
  constructor(scene: THREE.Scene, private readonly bake: Bake, private readonly kind: WakeKind, order: number) {
    const own = <T>(value: T): { value: T } => ({ value });
    const first = bake.frames[0]!;
    const last = bake.frames[bake.frames.length - 1]!;
    const long = first.size;
    this.U = {
      ...sharedUniforms('uFlashN', 'uGlowN', 'uFlashPos', 'uFlashCol', 'uConeN', 'uConeApex', 'uConeAxis', 'uConeCol', 'uConeDecay', 'uConeLow', 'uAmbient', 'uSunDir', 'uSunCol', 'uCamFwd', 'uHull'),
      ...CLOUD_FRAME,
      tA: own(bake.stacks.a), tB: own(bake.stacks.b), tAux: own(bake.stacks.aux),
      uPiece: own(new THREE.Vector4(first.cx - long / 2, long, long * bake.aspect, kind.size)),
      uTime: own(new THREE.Vector4(0, last.t, kind.warp, bake.frames.length)),
      uSpeed: own(100), uRepeat: own(kind.repeat ? 1 : 0), uSeed: own(0), uTorn: own(kind.torn ? 1 : 0), uFront: own(0), uLift: own(kind.lift * kind.size), uOutside: own(kind.outside ? 1 : 0),
      uFrom: own(new THREE.Vector3()), uWay: own(new THREE.Vector3(1, 0, 0)), uBox: own(new THREE.Vector4()), uFlat: own(kind.torn ? 0 : 1),
      uDust: own(new THREE.Vector3(...kind.dust)), uSmoke: own(new THREE.Vector3(...kind.smoke)), uOwnCol: own(new THREE.Vector4()), uFade: own(1), uGain: own(kind.gain), uThin: own(new THREE.Vector2(...kind.thin)), uFollow: own(0),
    };
    const material = new THREE.ShaderMaterial({ name: 'wake', uniforms: this.U, vertexShader: VERT, fragmentShader: FRAG, transparent: true, side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  /**
   * `from`, `to` = where the slug came from and went; what is laid end to end reaches from one to the other, anything else
   * stands at `from` and points toward `to`. `own` = colour of the light within, and in how many seconds it falls.
   */
  show(from: THREE.Vector3, to: THREE.Vector3, age: number, speed: number, seed: number, fade: number, own: THREE.Color, fall: number, bright = 1): boolean {
    const { U, kind } = this;
    const [, late] = kind.thin;
    U.uWay.value.copy(to).sub(from);
    const long = U.uWay.value.length();
    this.mesh.visible = age >= 0 && age < late * 1.2 + (kind.repeat ? long / speed : 0) && fade > 0.003;
    if (!this.mesh.visible) return false;
    U.uWay.value.normalize();
    if (!kind.torn) { U.uWay.value.y = 0; U.uWay.value.normalize(); }
    U.uFrom.value.copy(from);
    const { x, y, z, w } = U.uPiece.value;
    if (kind.repeat) U.uBox.value.set(0, long, (z * w) / 2, 0);
    else U.uBox.value.set(x * w, (x + y) * w, (z * w) / 2, 0);
    U.uTime.value.x = age;
    U.uSpeed.value = speed;
    U.uSeed.value = seed;
    U.uFront.value = kind.front;
    U.uFade.value = fade;
    U.uOwnCol.value.set(own.r * bright, own.g * bright, own.b * bright, kind.torn ? bright : fall);
    return true;
  }
  hide(): void {
    this.mesh.visible = false;
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
