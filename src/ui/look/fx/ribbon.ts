/**
 * Long light: the path of a slug, the shaft of a beam, the rays of a slit. One flat piece per line that turns its broad
 * side to the camera; all of them are one draw call. Each adds its light and may darken what lies behind it as well:
 * by day a white line on bright ground is seen only by its dark edge.
 */
import * as THREE from 'three';
import { sharedUniforms } from '../gl/lit';
import { Sprites } from '../gl/sprites';

export const LINE = {
  /** A clean line, hot in the middle; it breaks up from the edge as it dies. */
  rail: 0,
  /** A shaft of light in the air, brightest in the middle, with dust drifting through it. */
  shaft: 1,
  /** The same path wound up into a corkscrew that opens. */
  coil: 2,
  /** A channel torn into the air: two bright lips, a thread of lightning, vapour between them. */
  torn: 3,
  /** So dense that it has an edge: a white core as thin as a blade in a colourless trembling of the air. */
  razor: 4,
  /** It comes out of the glass thin and is soon a broad shaft: solid white with an edge, and a thin veil of racing threads round it. It ends in the core that it burns, `SWELL.on` tiles past its middle. */
  swell: 5,
} as const;

/** Tiles that a swelling line reaches past the place it strikes; half its width there. How thick it is at its two ends, 1 = as drawn, are the numbers for the darkness (there) and for the far end (here). Give it a width of at least four times that. [Claude, for testing] */
export const SWELL = { on: 0.9, half: 0.85 };

/** The width at which a razor line is as thick as it was drawn. */
export const RAZOR = 0.36;

const VERT = /* glsl */ `
  attribute vec4 iA; // one end, width there
  attribute vec4 iB; // the other end, width there
  attribute vec4 iC; // colour, how much it darkens
  attribute vec4 iD; // kind, age 0-1, seed, share of its strength at the far end
  uniform vec3 uCamFwd; uniform vec3 uCamRight;
  varying vec2 vUv; varying vec4 vCol; varying vec4 vD; varying float vLen; varying float vWide;
  void main() {
    float u = position.x + 0.5, v = position.y * 2.0;
    vec3 ab = iB.xyz - iA.xyz;
    vLen = max(length(ab), 1e-3);
    vec3 ax = ab / vLen, side = cross(ax, uCamFwd);
    side = length(side) < 1e-4 ? uCamRight : normalize(side);
    vWide = mix(iA.w, iB.w, u);
    vUv = vec2(u, v); vCol = iC; vD = iD;
    gl_Position = projectionMatrix * viewMatrix * vec4(iA.xyz + ab * u + side * v * 0.5 * vWide, 1.0);
  }`;

const FRAG = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv; varying vec4 vCol; varying vec4 vD; varying float vLen; varying float vWide;
  float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
  float n1(float x) { float i = floor(x), f = fract(x); return mix(h1(i), h1(i + 1.0), f * f * (3.0 - 2.0 * f)); }
  float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); float a = i.x + i.y * 57.0; return mix(mix(h1(a), h1(a + 1.0), f.x), mix(h1(a + 57.0), h1(a + 58.0), f.x), f.y); }
  void main() {
    float s = vUv.x * vLen, y = vUv.y, w = y * vWide * 0.5, age = vD.y, seed = vD.z;
    float ends = smoothstep(0.0, 0.25, s) * smoothstep(0.0, 0.5, vLen - s), far = vD.x > 3.5 ? 1.0 : mix(1.0, vD.w, vUv.x);
    vec3 c = vec3(0.0); float dark = 0.0;
    if (vD.x < 0.5) {
      // the middle stays thin and white, the glow round it is the colour
      float thin = 0.035 * (1.0 - 0.6 * age), q = w / thin;
      float bead = mix(1.0, smoothstep(0.25, 0.75, n1(s * 1.7 + seed * 91.0)), smoothstep(0.35, 1.0, age));
      float core = exp(-q * q) * bead, halo = exp(-abs(w) * 13.0) * 0.17 * bead + exp(-abs(w) * 3.6) * 0.03;
      c = mix(vCol.rgb, vec3(dot(vCol.rgb, vec3(0.34))), 0.75) * core * 2.6 + vCol.rgb * halo;
      dark = smoothstep(1.0, 0.1, abs(y) * 1.6);
    } else if (vD.x < 1.5) {
      // soft at its edge: it is lit air, not a stick
      float body = max(0.0, 1.0 - y * y), dust = n2(vec2(s * 0.9 - uTime * 1.1, w * 4.0 + seed * 17.0 + uTime * 0.5)) * 0.65 + n2(vec2(s * 2.7 + uTime * 0.7, w * 9.0 - uTime)) * 0.35;
      dust = mix(0.5, dust, smoothstep(0.3, 0.9, vWide)); // in a thin ray it would be a rope
      c = vCol.rgb * body * body * (0.45 + 1.1 * dust);
      dark = body * 0.75;
    } else if (vD.x < 2.5) {
      // two strands, one much weaker; where they pass in front they are brighter
      float open = smoothstep(0.0, 0.8, age) * (0.35 + 0.65 * n1(s * 0.5 + seed * 31.0)), turn = s * 3.1 + 2.4 * n1(s * 0.45 + seed * 3.0) + seed * 6.28 - age * 4.0;
      float fade = 1.0 - smoothstep(0.15, 1.0, age + 0.5 * n1(s * 1.1 + seed * 5.0));
      for (int i = 0; i < 2; i++) {
        float a = turn + float(i) * 3.1416, at = sin(a) * 0.8 * open * vWide * 0.5, d = (w - at) / (0.028 + 0.035 * age) / sqrt(1.0 + 20.0 * open * open * vWide * vWide * cos(a) * cos(a));
        c += mix(vCol.rgb, vec3(dot(vCol.rgb, vec3(0.34))), 0.35) * exp(-d * d) * (0.6 + 0.4 * cos(a)) * fade * (i == 0 ? 1.4 : 0.45);
      }
      c += vCol.rgb * exp(-w * w * 40.0) * 0.12 * fade * (1.0 - age);
      dark = exp(-w * w * 8.0) * fade * 0.5;
    } else if (vD.x > 4.5) {
      float u = clamp(s / (vLen - ${SWELL.on.toFixed(1)}), 0.0, 1.0), full = mix(vD.w, vCol.a, u), hold = 0.12 + ${(SWELL.half - 0.12).toFixed(2)} * pow(u, 0.5) * full, aw = abs(w);
      // its end is round, for it stands in what it burns
      float past = max(0.0, s - vLen + ${(SWELL.on * 1.5).toFixed(2)}) / ${(SWELL.on * 1.5).toFixed(2)}; hold *= sqrt(max(0.0, 1.0 - past * past));
      // threads race along its edge toward the place
      float run = s * 1.1 - uTime * 26.0, side = step(0.0, w) * 40.0, border = hold * (1.0 + 0.05 * (n1(s * 2.1 - uTime * 21.0 + side) - 0.5)) + 0.05 * (n1(s * 6.0 - uTime * 34.0 + side) - 0.5);
      float soft = 0.05 + 0.03 * hold, core = smoothstep(border + soft, border - soft, aw), out1 = max(0.0, aw - border);
      float thread = n2(vec2(run * 0.35, w * 9.0 + 5.0)) * 0.6 + n2(vec2(run, w * 21.0)) * 0.4, veil = exp(-out1 * 3.4) * (0.05 + 0.32 * thread * thread * thread) * (1.0 - past) * max(0.4, 1.0 + 1.5 * (full - 1.0));
      // by a hair it is split where it leaves the air: red without, blue within
      float some = smoothstep(0.45, 0.7, n1(s * 0.7 - uTime * 2.0 + side)) * smoothstep(0.35, 0.8, u), red = exp(-pow((aw - border - 0.07) / 0.045, 2.0)) * some, blue = exp(-pow((aw - border + 0.1) / 0.06, 2.0)) * some;
      float from = smoothstep(0.0, 0.1, s);
      c = vCol.rgb * (vec3(2.3) * core * (1.0 - blue * vec3(0.8, 0.5, 0.0)) + veil + red * vec3(0.34, 0.07, 0.0) * (1.0 - past)) * from;
      ends = 1.0; dark = core * 0.95 * from * smoothstep(0.0, 0.5, vCol.g); // it hides nothing once it goes out
    } else if (vD.x > 3.5) {
      // Its second and its last number are here how high it goes at either end, 0-1: nearer to us it is a little wider, and
      // the air round it glows less, for its glow lies on the ground far below it.
      float high = clamp(mix(vD.y, vD.w, vUv.x), 0.0, 1.0), aw = abs(w) / (1.0 + 0.45 * high), edge = 0.5 * vWide / (1.0 + 0.45 * high);
      // threads that race along it, and a border that trembles
      float thread = n2(vec2(s * 1.3 - uTime * 31.0, w * 26.0 + seed)) * 0.6 + n2(vec2(s * 4.1 - uTime * 47.0, w * 60.0)) * 0.4;
      float border = edge * (0.72 + 0.28 * n1(s * 2.3 - uTime * 23.0 + step(0.0, w) * 40.0));
      float sheath = smoothstep(border, border * 0.55, aw) * (0.025 + 0.24 * thread * thread * thread);
      float full = vWide / ${RAZOR.toFixed(2)}, at = aw / full, core = smoothstep(0.062, 0.04, at) * mix(5.5, 3.0, high) + exp(-at * 34.0) * mix(0.5, 0.25, high); // a thicker body of light is thicker in its white too
      c = vCol.rgb * (core + sheath);
      dark = max(smoothstep(border * 1.25, border * 0.5, aw) * 0.8, smoothstep(0.2, 0.05, at));
    } else {
      float gap = (0.06 + 0.72 * sqrt(age)) * (0.75 + 0.5 * n1(s * 1.9 + seed * 13.0));
      float lip = (abs(y) - gap) / 0.13, thread = (y - (n1(s * 3.3 + seed * 7.0 + floor(uTime * 24.0) * 3.7) - 0.5) * 1.2 * gap) * vWide * 0.5 / 0.022;
      float die = 1.0 - smoothstep(0.1, 1.0, age);
      c = vCol.rgb * (exp(-lip * lip) * 0.4 * die * die + exp(-thread * thread) * 2.4 * pow(max(0.0, 1.0 - age * 2.2), 1.5)) + vCol.rgb * exp(-y * y * 9.0) * 0.18 * die * die;
      dark = smoothstep(gap + 0.1, gap * 0.3, abs(y)) * die;
    }
    gl_FragColor = vec4(c * ends * far, clamp(dark * vCol.a * ends * far, 0.0, 1.0));
  }`;

/** Adds what it shines, and takes away what its last number says. */
export const OVER = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;

const ROOM = 96;

/** Uses the pool of the sprites with one row of numbers more. */
export class Ribbons {
  private readonly sprites: Sprites;
  private readonly extra = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 4), 4);

  constructor(scene: THREE.Scene, order = 9) {
    // Never hidden by a wall top or a monster: it is the brightest thing there is.
    const material = new THREE.ShaderMaterial({ name: 'ribbons', uniforms: sharedUniforms('uCamFwd', 'uCamRight', 'uTime'), vertexShader: VERT, fragmentShader: FRAG, ...OVER, depthTest: false });
    this.sprites = new Sprites(scene, 'ribbons', material, ROOM, order);
    this.extra.setUsage(THREE.DynamicDrawUsage);
    this.sprites.mesh.geometry.setAttribute('iD', this.extra);
  }

  begin(): void {
    this.sprites.begin();
  }
  put(kind: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, wide: number, wideFar: number, r: number, g: number, b: number, dark: number, age = 0, seed = 0, far = 1): void {
    const n = this.sprites.count;
    if (n >= ROOM) return;
    this.sprites.put(ax, ay, az, wide, bx, by, bz, wideFar, r, g, b, dark);
    (this.extra.array as Float32Array).set([kind, age, seed, far], n * 4);
  }
  end(): void {
    this.sprites.end();
    if (this.sprites.count > 0) this.extra.needsUpdate = true;
  }
  get mesh(): THREE.Object3D {
    return this.sprites.mesh;
  }
  get used(): boolean {
    return this.sprites.count > 0;
  }
  dispose(): void {
    this.sprites.dispose();
  }
}

