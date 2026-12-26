/**
 * What stays of a battle: one picture of the ground around the base, fixed to the land. Every mark is printed into it once,
 * when nothing in it moves any more, and costs nothing from then on: so there may be any number of them. They stay as long as
 * the machine stands there; when it drives off they stay behind and go out of sight with the land. For looking only: nothing
 * of it is saved, after loading a game the ground is clean.
 *
 * It keeps what a thing looks like, not how it was lit: its colour, the way its surface leans, and how it shines. So iron
 * and craters keep their relief, by day, by night and under every lamp.
 *
 *   order      what came later lies on top
 *   soot       lies on soot without getting darker than the darkest of it
 *   a blow     throws earth over part of what is older: so a place that is struck again and again does not end all black
 *   great heat leaves nothing of what lay in its core
 *   wind       after some hours dust lies on it and blown sand in its hollows: it breaks up, but it does not go
 *
 * The picture repeats every SPAN tiles like the map of the soil (soil.ts); land that comes in while the machine drives is wiped.
 * [All numbers: Claude, for testing]
 */
import * as THREE from 'three';
import { GROUND_Y } from '../dims';
import { GROUND_MARK } from '../ground';
import { DAY } from '../tiers';
import { HULL_PARS, LIGHT_PARS, MAX_CONE, MAX_FLASH, sharedUniforms, style } from '../gl/lit';
import { SOIL_NOISE, type Blow } from './soil';

/** Tiles until it repeats, and its size in dots for each quality: two pictures of four bytes a dot, 50, 18 and 8 MB. */
const SPAN = 64;
const SIZE = { high: 2560, low: 1536, light: 1024 } as const;
/** A second, coarse one says when each place was last struck, in hours of the game: 2, 1 and 0.5 MB at the most. */
const WHEN = { high: 512, low: 384, light: 256 } as const;
/** Hours after which sand begins to gather in the hollows, and until they hold all they can. */
const SAND = { from: 1.5, full: 20 } as const;
/** Tiles over which it fades out at its border, far beyond the field. */
const RIM = 3;
/** Blows whose thrown earth is laid in one picture; more wait for the next one. */
const ROOM = 64;

/**
 * For a shader that prints (`defines: { PRINT: 1 }`, `glslVersion: THREE.GLSL3`): the vertex shader sets
 * `gl_Position = nmOnLand(place in the picture)`; the other one calls `nmPrint(colour, way of the surface, shine, cover)`
 * with the bare colour, without any light, and nothing that glows.
 */
export const LAND_VERT = /* glsl */ `
  uniform vec4 uLand;
  vec4 nmOnLand(vec2 p) { return vec4((p + uLand.xy) * ${(2 / SPAN).toFixed(6)} - 1.0, 0.0, 1.0); }`;
export const LAND_FRAG = /* glsl */ `
  layout(location = 0) out highp vec4 nmSkin; layout(location = 1) out highp vec4 nmShape;
  // a line that is thinner than a dot there would fall apart into points: it is drawn a dot wide and as much fainter
  float nmLine(float from, float to, float d, float dot1) { float w = max(to, 1.2 * dot1); return (1.0 - smoothstep(min(from, w * 0.3), w, d)) * min(1.0, 0.25 + 0.75 * to / w); }
  void nmPrint(vec3 c, vec3 n, float shine, float a) {
    nmSkin = vec4(sqrt(min(c * 3.0, 1.0)) * a, a);
    nmShape = vec4((n.xz * 0.5 + 0.5) * a, min(shine * 8.0, 1.0) * a, a);
  }
  // soot is no shape: what lies under it keeps its own
  void nmSoot(vec3 c, float a) { nmSkin = vec4(sqrt(min(c * 3.0, 1.0)) * a, a); nmShape = vec4(0.0); }`;

/** What a printing material needs besides its shaders. */
const FLAT = { glslVersion: THREE.GLSL3, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;

const OVER_V = /* glsl */ `
  attribute vec4 iFrom; attribute vec4 iWhat; // both ends; how wide, how much, its core
  ${LAND_VERT}
  varying vec2 vG; flat varying vec4 vFrom; flat varying vec4 vWhat;
  void main() {
    vFrom = iFrom; vWhat = iWhat;
    vec2 mid = 0.5 * (iFrom.xy + iFrom.zw), way = iFrom.zw - iFrom.xy; float far = length(way); way = far > 1e-4 ? way / far : vec2(1.0, 0.0);
    vG = mid + way * position.x * (0.5 * far + iWhat.x * 1.7) + vec2(-way.y, way.x) * position.y * iWhat.x * 1.7;
    gl_Position = nmOnLand(vG);
  }`;
const OVER_F = /* glsl */ `
  layout(location = 0) out highp vec4 nmSkin; layout(location = 1) out highp vec4 nmShape;
  varying vec2 vG; flat varying vec4 vFrom; flat varying vec4 vWhat;
  ${SOIL_NOISE}
  void main() {
    vec2 ab = vFrom.zw - vFrom.xy, v = vG - vFrom.xy;
    float r = length(v - ab * clamp(dot(v, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0)) / vWhat.x, n = soN(vG * 0.9) * 0.45 + soN(vG * 2.3) * 0.35 + soN(vG * 6.1) * 0.2;
    // in the core nothing is left; farther out earth lies in patches
    float a = vWhat.z > 0.0 ? smoothstep(vWhat.z + 0.14, vWhat.z - 0.1, r + (n - 0.5) * 0.7) : smoothstep(0.42, 0.62, n + 0.12 * (1.0 - r)) * smoothstep(1.6, 0.7, r + (n - 0.5) * 0.5) * vWhat.y;
    if (a < 0.004) discard;
    nmSkin = vec4(0.0, 0.0, 0.0, a); nmShape = vec4(0.0, 0.0, 0.0, a);
  }`;

/** The hour times how surely something lies there, and that. */
const WHEN_F = /* glsl */ `
  varying vec2 vG; flat varying vec4 vFrom; flat varying vec4 vWhat; uniform float uHour;
  ${SOIL_NOISE}
  void main() {
    vec2 ab = vFrom.zw - vFrom.xy, v = vG - vFrom.xy;
    float r = length(v - ab * clamp(dot(v, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0)) / vWhat.x, c = smoothstep(1.35, 0.65, r + (soN(vG * 1.1) - 0.5) * 0.5) * vWhat.y;
    if (c < 0.002) discard;
    gl_FragColor = vec4(uHour * c, c, 0.0, c);
  }`;
/** For a shader that asks: x = 0-1 how surely something struck there, y = how many hours ago. */
export const WHEN_PARS = /* glsl */ `
  uniform sampler2D uWhen; uniform vec4 uLand; uniform float uHour;
  vec2 nmWhen(vec2 p) { vec2 t = textureLod(uWhen, (p + uLand.xy) * ${(1 / SPAN).toFixed(6)}, 0.0).rg; return vec2(t.g, t.g > 0.01 ? max(uHour - t.r / t.g, 0.0) : 0.0); }`;

/** What shines is iron: grey by day, not as warm as the sun. */
const GREY = `vec3(${[DAY.sun.r, DAY.sun.g, DAY.sun.b].map((v) => (DAY.sun.g / v).toFixed(4)).join(', ')})`;

const VERT = /* glsl */ `
  uniform vec4 uMid; varying vec3 vW;
  void main() { vW = vec3(uMid.x + position.x * ${(SPAN / 2).toFixed(1)}, ${(GROUND_Y + 0.015).toFixed(3)}, uMid.y + position.z * ${(SPAN / 2).toFixed(1)}); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`;
const FRAG = /* glsl */ `
  uniform sampler2D tSkin; uniform sampler2D tShape; uniform vec4 uMid; uniform vec3 uAmbient; uniform vec3 uSunDir; uniform vec3 uSunCol;
  varying vec3 vW;
  ${WHEN_PARS}
  ${SOIL_NOISE}
  ${HULL_PARS}
  ${LIGHT_PARS}
  void main() {
    vec2 uv = (vW.xz + uLand.xy) * ${(1 / SPAN).toFixed(6)}; vec4 s = textureLod(tSkin, uv, 0.0);
    if (s.a < 0.006) discard;
    vec2 far = abs(vW.xz - uMid.xy); float a = s.a * smoothstep(${(SPAN / 2).toFixed(1)}, ${(SPAN / 2 - RIM).toFixed(1)}, max(far.x, far.y)) * smoothstep(0.0, 0.2, nmBeside(vW.xz));
    if (a < 0.004) discard;
    vec4 b = textureLod(tShape, uv, 0.0); vec3 c = s.rgb / s.a; c = c * c / 3.0;
    vec2 lean = b.a > 0.004 ? (b.xy / b.a * 2.0 - 1.0) * min(1.0, b.a / s.a) : vec2(0.0); float shine = b.z / s.a / 8.0;
    // the wind: dust on all of it, and sand where it lies flat or behind something. What lies steep stays bare.
    float old = smoothstep(${SAND.from.toFixed(1)}, ${SAND.full.toFixed(1)}, nmWhen(vW.xz).y);
    if (old > 0.0) {
      vec2 g = vW.xz + uLand.xy; float low = soN(g * 0.45 + 7.0) * 0.4 + soN(g * 1.5 + 3.0) * 0.32 + soN(g * 5.2) * 0.16 + soN(g * 14.0) * 0.06 - 0.3 * smoothstep(0.1, 0.7, length(lean)) - 0.16 * dot(lean, vec2(0.86, -0.51));
      float lies = smoothstep(-0.05, 0.1, low - mix(0.78, 0.46, old)); // never more than about a third of it
      c = mix(c, vec3(0.16, 0.104, 0.06), 0.22 * old * (1.0 - length(lean) * 0.6)); shine *= 1.0 - 0.7 * old; lean *= 1.0 - 0.5 * lies; a *= 1.0 - 0.85 * lies;
    }
    // lamps and flashes stand low and are seen from close by: they show more of its relief than the sun
    vec3 N = vec3(lean.x, sqrt(max(0.05, 1.0 - dot(lean, lean))), lean.y), M = normalize(vec3(lean.x * 1.7, N.y, lean.y * 1.7));
    float d0 = dot(N, uSunDir); vec3 lit = uAmbient * 0.7 + uSunCol * max(d0, 0.0), glint = uSunCol * smoothstep(0.18, 0.98, d0);
    for (int i = 0; i < ${MAX_FLASH}; i++) { if (i >= uFlashN) break; vec3 v = uFlashPos[i].xyz - vW; float d = max(length(v), 0.35); if (d > uFlashPos[i].w) continue; vec3 k = uFlashCol[i] * nmFlashAtt(d, uFlashPos[i].w); d = dot(M, v / d); lit += k * max(d, 0.0); glint += k * smoothstep(0.18, 0.98, d); }
    for (int i = 0; i < ${MAX_CONE}; i++) { if (i >= uConeN) break; vec3 l; vec3 k = uConeCol[i].rgb * nmConeAtt(vW, i, l); float d = dot(M, l); lit += k * max(d, 0.0); glint += k * smoothstep(0.18, 0.98, d); }
    gl_FragColor = vec4((c * lit + shine * glint * ${GREY}) * a, a);
  }`;

/** A square in the picture, in tiles. */
interface Box {
  x: number;
  y: number;
  reach: number;
}

export interface Prints {
  /** Draws that mesh into the land, once, as it lies in the picture now. Its material is made for it (LAND_VERT, LAND_FRAG). */
  print(mesh: THREE.Mesh, box: Box): void;
}

/** It lies on whatever is seen of the ground, so also on the grass that stands a little higher: nothing stays green in it. The ground marks where that is (ground.ts), but not in the light picture. */
export const SEEN = { depthTest: false, stencilWrite: true, stencilFunc: THREE.EqualStencilFunc, stencilRef: GROUND_MARK } as const;

export class Land implements Prints {
  /** Draws it took for the last picture. */
  passes = 0;
  /** Where the picture lies on the map: every printing material shares it. */
  readonly at = { value: new THREE.Vector4() };
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** For whoever asks what struck there, and when (WHEN_PARS). */
  readonly uniforms: { uWhen: THREE.IUniform<THREE.Texture>; uLand: { value: THREE.Vector4 }; uHour: { value: number } };
  private readonly map: THREE.WebGLRenderTarget;
  private readonly when: THREE.WebGLRenderTarget;
  private readonly whenBy: THREE.ShaderMaterial;
  /** The hour at which the machine came here: the picture counts from there. */
  private came: number | null = null;
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly mid = new THREE.Vector4();
  private readonly gone = { x: 0, y: 0 };
  /** The first column and row of tiles that are on it. */
  private from: { x: number; y: number } | null = null;
  private readonly spots: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly rows: readonly [THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute];
  private readonly clears = new THREE.Color();

  constructor(scene: THREE.Scene, private readonly renderer: THREE.WebGLRenderer, quality: 'high' | 'low' | 'light') {
    const size = SIZE[quality];
    this.map = new THREE.WebGLRenderTarget(size, size, { count: 2, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
    const [tSkin, tShape] = this.map.textures;
    this.when = new THREE.WebGLRenderTarget(WHEN[quality], WHEN[quality], { type: THREE.HalfFloatType, format: THREE.RGFormat, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
    this.uniforms = { uWhen: { value: this.when.texture }, uLand: this.at, uHour: { value: 0 } };
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3));
    g.setIndex([0, 2, 1, 0, 3, 2]);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      name: 'land', vertexShader: VERT, fragmentShader: FRAG,
      uniforms: { ...sharedUniforms('uFlashN', 'uGlowN', 'uFlashPos', 'uFlashCol', 'uConeN', 'uConeApex', 'uConeAxis', 'uConeCol', 'uConeDecay', 'uConeLow', 'uAmbient', 'uSunDir', 'uSunCol', 'uHull'), tSkin: { value: tSkin }, tShape: { value: tShape }, uMid: { value: this.mid }, ...this.uniforms },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      ...(style.lean ? {} : SEEN),
    }));
    this.mesh.name = 'land';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 0.9; // under all that is still fresh (scars.ts)
    this.mesh.visible = false;
    scene.add(this.mesh);
    const s = new THREE.InstancedBufferGeometry();
    s.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    s.setIndex([0, 1, 2, 0, 2, 3]);
    this.rows = ['iFrom', 'iWhat'].map((name) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 4), 4);
      a.setUsage(THREE.DynamicDrawUsage);
      s.setAttribute(name, a);
      return a;
    }) as [THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute];
    this.spots = new THREE.Mesh(s, new THREE.ShaderMaterial({ name: 'landOver', vertexShader: OVER_V, fragmentShader: OVER_F, uniforms: { uLand: this.at }, ...FLAT, blendSrc: THREE.ZeroFactor }));
    this.whenBy = new THREE.ShaderMaterial({ name: 'landWhen', vertexShader: OVER_V, fragmentShader: WHEN_F, uniforms: { uLand: this.at, uHour: this.uniforms.uHour }, ...FLAT, glslVersion: null });
    this.spots.frustumCulled = false;
    this.clear();
    // Its shader is built now, not at the first blow.
    s.instanceCount = 1;
    this.warm(this.spots, this.spots.material);
    this.lay(this.when, this.whenBy, { x: 0, y: 0, reach: 1 });
    this.clear();
  }

  /** Builds the shader of a print now, not at the first blow. It must leave nothing. */
  warm(mesh: THREE.Mesh, by: THREE.Material | THREE.Material[]): void {
    const { material } = mesh;
    const { visible } = this.mesh;
    mesh.material = by;
    this.print(mesh, { x: 0, y: 0, reach: 1 });
    mesh.material = material;
    this.mesh.visible = visible;
  }

  /** A material that prints with these shaders. `soot` = it never gets darker than the darkest of it. */
  material(name: string, vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>, soot = false, defines: Record<string, number> = {}): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({ name, vertexShader, fragmentShader, uniforms: { ...uniforms, uLand: this.at }, defines: { ...defines, PRINT: 1 }, ...FLAT, ...(soot ? { blendEquation: THREE.AddEquation, blendEquationAlpha: THREE.MaxEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor } : {}) });
  }

  /** Nothing of it is drawn any more, for measuring what it costs. */
  hide(on: boolean): void {
    this.mesh.material.visible = !on;
  }

  /** `ground` = how far the ground has moved past the machine so far; `mid` = the middle of the base; `hour` = hours of the game, counted on from day to day. To be called before anything is printed. */
  update(ground: { x: number; y: number }, mid: { x: number; y: number }, hour: number): void {
    this.passes = 0;
    this.came ??= hour;
    this.uniforms.uHour.value = Math.max(0, hour - this.came);
    this.gone.x = ground.x;
    this.gone.y = ground.y;
    this.mid.set(mid.x, mid.y, 0, 0);
    this.at.value.set(ground.x, ground.y, 0, 0);
    const now = { x: Math.floor(ground.x + mid.x) - SPAN / 2, y: Math.floor(ground.y + mid.y) - SPAN / 2 };
    const was = this.from;
    this.from = now;
    if (!was) return;
    // What comes in at one side lies where the other one went out.
    for (const k of ['x', 'y'] as const) {
      const by = now[k] - was[k];
      if (by === 0) continue;
      if (Math.abs(by) >= SPAN) return this.clear();
      const first = by > 0 ? was[k] + SPAN : now[k];
      for (let i = 0; i < Math.abs(by); i++) this.wipe(k, ((first + i) % SPAN + SPAN) % SPAN);
    }
  }

  private wipe(k: 'x' | 'y', tile: number): void {
    this.work(() => {
      for (const map of [this.map, this.when]) {
        const dots = map.width / SPAN;
        if (k === 'x') map.scissor.set(tile * dots, 0, dots, map.height);
        else map.scissor.set(0, tile * dots, map.width, dots);
        map.scissorTest = true;
        this.renderer.setRenderTarget(map);
        this.renderer.clear(true, false, false);
        map.scissorTest = false;
      }
    });
  }

  /** Something strikes there: a part of what is older goes under. */
  struck(blows: readonly Blow[]): void {
    if (this.mesh.visible) this.spread(blows, (b) => 0.75 * Math.min(1, b.deep), (box) => this.print(this.spots, box));
    this.made(blows);
  }
  /** Something lies there from now on, `covers` = how surely. */
  made(marks: readonly Pick<Blow, 'x' | 'y' | 'to' | 'wide' | 'covers'>[]): void {
    this.spread(marks, (b) => b.covers ?? 1, (box) => this.lay(this.when, this.whenBy, box));
  }

  private spread<T extends Pick<Blow, 'x' | 'y' | 'to' | 'wide' | 'core'>>(blows: readonly T[], much: (b: T) => number, draw: (box: Box) => void): void {
    for (let k = 0; k < blows.length; k += ROOM) {
      const some = blows.slice(k, k + ROOM);
      let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
      some.forEach((b, i) => {
        const to = b.to ?? b;
        this.rows[0].setXYZW(i, b.x, b.y, to.x, to.y);
        this.rows[1].setXYZW(i, b.wide, much(b), b.core ?? 0, 0);
        const r = b.wide * 1.7;
        x0 = Math.min(x0, b.x - r, to.x - r); x1 = Math.max(x1, b.x + r, to.x + r);
        y0 = Math.min(y0, b.y - r, to.y - r); y1 = Math.max(y1, b.y + r, to.y + r);
      });
      for (const a of this.rows) a.needsUpdate = true;
      this.spots.geometry.instanceCount = some.length;
      draw({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, reach: Math.max(x1 - x0, y1 - y0) / 2 });
    }
  }

  print(mesh: THREE.Mesh, box: Box): void {
    this.draw(this.map, mesh, box);
    this.mesh.visible = true;
  }
  private lay(to: THREE.WebGLRenderTarget, by: THREE.ShaderMaterial, box: Box): void {
    const { material } = this.spots;
    this.spots.material = by;
    this.draw(to, this.spots, box);
    this.spots.material = material;
  }

  private draw(to: THREE.WebGLRenderTarget, mesh: THREE.Mesh, box: Box): void {
    const { gone, at } = this;
    // It repeats: what lies over its edge is drawn at the other one, too.
    const span = (v: number): number[] => {
      const out: number[] = [];
      for (let i = Math.floor((v - box.reach) / SPAN); i <= Math.floor((v + box.reach) / SPAN); i++) out.push(-i * SPAN);
      return out;
    };
    this.work(() => {
      this.renderer.setRenderTarget(to);
      for (const x of span(box.x + gone.x)) for (const y of span(box.y + gone.y)) {
        at.value.set(gone.x + x, gone.y + y, 0, 0);
        const { visible } = mesh;
        mesh.visible = true;
        this.renderer.render(mesh, this.cam);
        mesh.visible = visible;
        this.passes++;
      }
      at.value.set(gone.x, gone.y, 0, 0);
    });
  }

  private work(what: () => void): void {
    const { renderer } = this;
    const was = renderer.getRenderTarget();
    const auto = renderer.autoClear;
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(this.clears);
    renderer.autoClear = false;
    renderer.setClearColor(0x000000, 0);
    what();
    renderer.setClearColor(this.clears, alpha);
    renderer.autoClear = auto;
    renderer.setRenderTarget(was);
  }

  /** Another place: nothing has happened there yet. */
  clear(): void {
    this.mesh.visible = false;
    this.came = null;
    this.work(() => {
      for (const map of [this.map, this.when]) {
        this.renderer.setRenderTarget(map);
        this.renderer.clear(true, false, false);
      }
    });
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.map.dispose();
    this.when.dispose();
    this.whenBy.dispose();
    for (const m of [this.mesh, this.spots]) {
      m.geometry.dispose();
      m.material.dispose();
    }
  }
}
