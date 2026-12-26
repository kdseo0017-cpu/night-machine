/**
 * What a railgun's slug does to the air and the ground, drawn from four small gas simulations (tools/range/bake/rail.cpp).
 *
 * One shader for all of it. Along the line every pixel has an age of its own: the slug was there so many moments ago.
 * So the furrow runs out after the slug, and nothing moves in steps. The dust is lit
 * by the lamps, flashes and searchlights that are on, as the smoke of a blast is (gl/clouds.ts), and besides by the line
 * itself, whose light was sent through the dust in the simulation.
 */
import * as THREE from 'three';
import { smokes } from '../../../src/ui/look/gl/veil';
import { feels, WIND_BACK, windOn } from '../../../src/ui/look/gl/wind';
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
  uniform vec3 uCamFwd; uniform float uFlat; uniform float uWider;
  varying vec2 vP; varying vec3 vW; flat varying vec3 vSide;
  void main() {
    vec3 side = uFlat > 0.5 ? normalize(vec3(-uWay.z, 0.0, uWay.x)) : normalize(cross(uCamFwd, uWay));
    if (side.x * -uWay.z + side.z * uWay.x < 0.0) side = -side;
    vSide = side;
    vP = vec2(mix(uBox.x - uWider, uBox.y + uWider, position.x + 0.5), position.y * 2.0 * (uBox.z + uWider));
    vW = uFrom + uWay * vP.x + side * vP.y;
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
    gl_Position.z = 0.0;
  }`;

const FRAG = /* glsl */ `
  precision highp sampler2DArray;
  uniform sampler2DArray tA; uniform sampler2DArray tB; uniform sampler2DArray tAux;
  uniform vec4 uPiece; // begin, length, width of the simulated piece, tiles per tile of it
  uniform vec4 uTime;  // age, last moment, how the moments lie, number of them
  uniform float uSpeed; uniform float uRepeat; uniform float uSeed; uniform float uTorn; uniform float uSlow; uniform float uLift; uniform float uOutside;
  uniform vec3 uWay; uniform vec4 uBox; uniform vec3 uDust; uniform vec3 uSmoke; uniform vec4 uOwnCol; uniform float uFade; uniform float uGain; uniform vec2 uThin; uniform float uFollow;
  uniform vec3 uAmbient; uniform vec3 uSunDir; uniform vec3 uSunCol;
  uniform sampler2D tUnder; uniform sampler2D uDepth; uniform vec2 uScreen; uniform float uNear; uniform float uFar; uniform vec3 uCamPos; uniform vec3 uCamFwd;
  varying vec2 vP; varying vec3 vW; flat varying vec3 vSide; uniform int uWindBits;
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
  ${WIND_BACK}
  void main() {
    vec2 at = vP; float thick = 1.0, low = 0.0;
    if (uWindBits != 0) { vec2 on = nmWindFrom(vW.xz, uWindBits, false, thick, low) - vW.xz; at += vec2(dot(on, normalize(uWay.xz)), dot(on, normalize(vSide.xz))); if (thick < 0.004) discard; }
    float along = at.x, wide = at.y, size = uPiece.w;
    float age = uTime.x - max(0.0, along) / uSpeed;
    vec3 c = vec3(0.0); float al = 0.0;
    vec2 su = gl_FragCoord.xy / uScreen;
    float sceneAt = uNear + texture2D(uDepth, su).r * (uFar - uNear);
    if (age > 0.0) {
      float piece = along / size + uSeed * uPiece.y * 2.0, k = 1.0, flip = 1.0;
      vec2 p;
      if (uRepeat > 0.5) { // end to end, every second one mirrored
        float n = piece / uPiece.y, f = fract(n); if (mod(floor(n), 2.0) > 0.5) { f = 1.0 - f; flip = -1.0; } p = vec2(mix(0.02, 0.98, f), wide / size / uPiece.z + 0.5);
      } else p = vec2((along / size - uPiece.x) / uPiece.y, wide / size / uPiece.z + 0.5);
      float t = age * uSlow, m = pow(clamp(t / uTime.y, 0.0, 1.0), 1.0 / uTime.z) * (uTime.w - 1.0), i0 = min(floor(m), uTime.w - 2.0), f = m - i0;
      float t0 = uTime.y * pow(i0 / (uTime.w - 1.0), uTime.z), t1 = uTime.y * pow((i0 + 1.0) / (uTime.w - 1.0), uTime.z);
      vec4 a0, b0, x0, a1, b1, x1;
      read(p, i0, t - t0, flip, a0, b0, x0); read(p, i0 + 1.0, t - t1, flip, a1, b1, x1);
      vec4 A = mix(a0, a1, f), B = mix(b0, b1, f), X = mix(x0, x1, f);
      vec2 rim = smoothstep(vec2(0.0), vec2(uRepeat > 0.5 ? 0.0001 : 0.2, 0.09), p) * smoothstep(vec2(0.0), vec2(uRepeat > 0.5 ? 0.0001 : 0.2, 0.09), 1.0 - p); float edge = rim.x * rim.y;
      // How much of it there is, unevenly along the way.
      float ends = uRepeat > 0.5 ? smoothstep(0.0, uTorn > 0.5 ? 0.9 : 2.2, uBox.y - along + (nz(at * 1.7) - 0.5) * 0.9) * smoothstep(-0.1, 0.5, along) : 1.0;
      float share = uFade * edge * ends * (1.0 - smoothstep(uThin.x, uThin.y, age * (0.85 + 0.3 * nz(vec2(along * 0.6, uSeed * 9.0)))));
      if (uTorn > 0.0) {
        // The air the slug went through: for a moment it glows, thin and uneven, then it is one thread of pale vapour that
        // hangs there, takes the light of others, and is pulled to pieces by the wind.
        float hot = B.w * uGain * smoothstep(0.0, 0.03, age), rag = nz(vec2(along * 0.9 + uSeed * 90.0, 7.0)), fine = nz(vec2(along * 3.7, uSeed * 50.0));
        float early = exp(-age / 0.06), late = exp(-age / 0.42);
        vec3 blue = mix(vec3(0.05, 0.16, 0.62), vec3(0.62, 0.82, 1.05), clamp(early * hot, 0.0, 1.0));
        float bright = hot * (1.1 * early * (0.3 + 0.9 * rag) + 0.16 * late * smoothstep(0.2, 0.8, 0.6 * rag + 0.4 * fine)) * share;
        gather(vW); vec3 lit = (nmA * 0.6 + (nmE + nmW + nmS + nmN) * 0.25) * 0.31831;
        float veil = clamp(hot * 0.9, 0.0, 0.5) * share * smoothstep(0.02, 0.2, age) * mix(1.0, smoothstep(0.25, 0.7, 0.55 * rag + 0.45 * fine), smoothstep(0.6, 1.8, age));
        float seen = smoothstep(-0.05, 0.15, sceneAt - dot(vW - uCamPos, uCamFwd));
        c = (blue * bright * uOwnCol.a + (vec3(0.74, 0.79, 0.86) * lit + vec3(0.012, 0.028, 0.075) * late) * veil) * seen; al = veil * seen;
      } else {
        float alpha = B.z, dusty = X.w; float tall = X.z * 28.0 / 6.0 * size;
        vec3 P = vec3(vW.x, vW.y + tall - uLift, vW.z);
        float seen = smoothstep(-0.12, 0.3, (sceneAt - dot(P - uCamPos, uCamFwd)) / (tall + 0.15));
        gather(P);
        if (flip < 0.0) { vec3 s = nmE; nmE = nmW; nmW = s; }
        if (uRepeat > 0.5) { float n = fract(piece / uPiece.y), m1 = 0.5 * (A.x + A.y), q = 0.5 * smoothstep(0.2, 0.0, min(n, 1.0 - n)) * 2.0; A.x = mix(A.x, m1, q); A.y = mix(A.y, m1, q); } // no seam where two pieces meet
        vec3 lit = nmE * A.x + nmW * A.y + nmS * A.z + nmN * A.w + nmA * B.x;
        // the line's own light, which was sent through this very dust
        float near = uRepeat > 0.5 ? 1.0 / (0.35 + abs(wide)) : 1.0 / (0.5 + 0.5 * dot(at, at));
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
    if (uWindBits != 0) nmWindThick(c, al, thick);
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
  /** Its moments pass so many times as fast; 1 = as computed. */
  slow?: number;
}

export class Wake {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly U;
  private readonly air: { readonly owner: number };
  private readonly blow = { bits: 0, wider: 0 };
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
      uSpeed: own(100), uRepeat: own(kind.repeat ? 1 : 0), uSeed: own(0), uTorn: own(kind.torn ? 1 : 0), uSlow: own(kind.slow ?? 1), uLift: own(kind.lift * kind.size), uOutside: own(kind.outside ? 1 : 0),
      uFrom: own(new THREE.Vector3()), uWay: own(new THREE.Vector3(1, 0, 0)), uBox: own(new THREE.Vector4()), uFlat: own(kind.torn ? 0 : 1),
      uDust: own(new THREE.Vector3(...kind.dust)), uSmoke: own(new THREE.Vector3(...kind.smoke)), uOwnCol: own(new THREE.Vector4()), uFade: own(1), uGain: own(kind.gain), uThin: own(new THREE.Vector2(...kind.thin)), uFollow: own(0), uWindBits: own(0), uWider: own(0),
    };
    const material = new THREE.ShaderMaterial({ name: 'wake', uniforms: this.U, vertexShader: VERT, fragmentShader: FRAG, transparent: true, side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.mesh.visible = false;
    scene.add(this.mesh);
    this.air = feels(this.mesh);
    smokes(this.mesh, { at: 'vW + vec3(0.0, 0.4, 0.0)', late: true, sided: ['gather', 'add'] });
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
    // What blows elsewhere on the field moves it: a circle round all of it is near enough.
    const { blow } = this, mid = (U.uBox.value.x + U.uBox.value.y) / 2, way = U.uWay.value;
    windOn(this.air.owner, from.x + way.x * mid, from.z + way.z * mid, Math.hypot(U.uBox.value.y - U.uBox.value.x, 2 * U.uBox.value.z) / 2, age, blow);
    U.uWindBits.value = blow.bits;
    U.uWider.value = blow.wider;
    U.uTime.value.x = age;
    U.uSpeed.value = speed;
    U.uSeed.value = seed;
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
