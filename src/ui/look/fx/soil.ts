/**
 * What the ground remembers of the blows, whichever weapon struck: one small map around the base that every mark writes
 * into and reads. It has one set of rules and knows no weapon:
 *
 *   hot        what glows stays above what does not, and of two that glow the hotter one is seen
 *   newer      a newer mark covers an older one softly, but only where that one has gone cold; where it is dug out, almost wholly
 *   to stay    what has gone cold is printed into the land and lies there for good (land.ts)
 *   the place  the ragged edges belong to the place on the ground, not to the mark: the same tongue joins two marks
 *
 * The map lies on the ground, not on the picture: it repeats every SPAN tiles, and what the machine drives over comes in
 * where the old ground went out. Nothing has to be moved for that. Nothing needs to be wiped either: a mark gives way only to
 * what came after it.
 * [All numbers: Claude, for testing]
 */
import * as THREE from 'three';
import { uploadRange } from '../gl/batch';
import { Land } from './land';

/** Tiles until the map repeats: more than is ever fought over around one base. Its size in dots for each quality, and that of the heat. */
const SPAN = 64;
const SIZE = { high: 640, low: 512, light: 320 } as const;
const HEAT_SIZE = { high: 256, low: 192, light: 128 } as const;
/** Blows and glowing pieces in one picture. */
const ROOM = 512;
/** Seconds a blow is kept for those who come later: iron runs into the holes it finds. */
const KEPT = 30;
/** Seconds after which the clock of the map is set back: it is written in small numbers, and they get coarse. */
const EPOCH = 256;

/** Something struck the ground, in tiles: one place, or a line from there to `to`. */
export interface Blow {
  x: number;
  y: number;
  to?: { x: number; y: number };
  /** How far it reaches from its middle, and how deep it digs, 0 = it only blackens, 1 = a crater. */
  wide: number;
  deep: number;
  /** 0-1: how thickly it covers what was there. */
  covers?: number;
  /** 0-1: how much of what was molten there flies to the rim; the rest is gone. */
  throws?: number;
  /** 0-1 of `wide`: nothing that lay within it is left; beyond it older marks stay, half molten. */
  core?: number;
  seed: number;
}

export const SOIL_NOISE = /* glsl */ `
  float soH(vec2 p) { p = fract(p * vec2(0.1031, 0.1030) + 0.137); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
  float soN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(soH(i), soH(i + vec2(1, 0)), f.x), mix(soH(i + vec2(0, 1)), soH(i + 1.0), f.x), f.y); }`;

/** For the shader of a mark: `nmGives(place in the picture, when it was made, how hot it is 0-1)` = how much of it gives way there to others. */
export const SOIL_PARS = /* glsl */ `
  uniform sampler2D uSoil; uniform sampler2D uSoilHeat; uniform vec4 uSoilAt;
  const float SOIL_TILE = ${(1 / SPAN).toFixed(6)};
  float nmGives(vec2 p, float born, float hot) {
    vec2 uv = (p + uSoilAt.xy) * SOIL_TILE;
    vec4 s = textureLod(uSoil, uv, 0.0); vec2 warm = textureLod(uSoilHeat, uv, 0.0).rg;
    // what glowed there is gone where a later blow has dug it out
    float heat = warm.r * (s.a > 0.004 ? 1.0 - smoothstep(0.2, 0.6, s.r / s.a - warm.g) * smoothstep(0.25, 0.6, s.g) : 1.0), gives = smoothstep(0.1, 0.35, heat - hot);
    if (s.a > 0.004) {
      float t = s.r / s.a, newer = smoothstep(0.35, 0.8, t - born) * smoothstep(0.0, 0.3, uSoilAt.z - t) * max(smoothstep(0.08, 0.7, s.g), smoothstep(0.15, 0.6, s.b)); // by its depth: that falls off softly, the time does not
      gives = max(gives, newer * mix(1.0 - smoothstep(0.08, 0.5, hot), 1.0, 0.85 * smoothstep(0.3, 0.7, s.g)));
    }
    return gives;
  }`;

const VERT = /* glsl */ `
  attribute vec4 iFrom; // both ends, in tiles of the ground
  attribute vec4 iWhat; // how wide; how thickly it covers, or how hot; how deep, below 0 = it only lies on it; when it was made
  varying vec2 vG; flat varying vec4 vFrom; flat varying vec4 vWhat;
  void main() {
    vFrom = iFrom; vWhat = iWhat;
    vec2 mid = 0.5 * (iFrom.xy + iFrom.zw), way = iFrom.zw - iFrom.xy; float far = length(way); way = far > 1e-4 ? way / far : vec2(1.0, 0.0);
    vG = mid + way * position.x * (0.5 * far + iWhat.x * 1.3) + vec2(-way.y, way.x) * position.y * iWhat.x * 1.3;
    gl_Position = vec4(vG * ${(2 / SPAN).toFixed(6)} - 1.0, 0.0, 1.0);
  }`;
const AWAY = /* glsl */ `
  varying vec2 vG; flat varying vec4 vFrom; flat varying vec4 vWhat;
  float away() { vec2 ab = vFrom.zw - vFrom.xy, v = vG - vFrom.xy; return length(v - ab * clamp(dot(v, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0)) / vWhat.x; }`;
/** Time times cover, depth times cover, how thickly something lies there that dug nothing, cover: what comes later lies over what was there. */
const STRUCK = /* glsl */ `
  uniform float uNow; ${AWAY} ${SOIL_NOISE}
  void main() {
    float r = away() + (soN(vG * 0.9) * 0.6 + soN(vG * 2.6) * 0.4 - 0.5) * 0.4, dig = vWhat.w > 0.0 ? 0.0 : 0.24 * clamp(vWhat.z, 0.0, 1.0), c = smoothstep(1.02 - dig, 0.5 - 0.5 * dig, r) * vWhat.y; // a crater wipes only what its own black hides
    if (c < 0.0005) discard;
    gl_FragColor = vec4(uNow * c, max(vWhat.z, 0.0) * smoothstep(0.85, 0.45, r) * c, vWhat.z < 0.0 ? c : 0.0, c);
  }`;
const GLOWS = /* glsl */ `
  ${AWAY} ${SOIL_NOISE}
  void main() {
    float r = away(), k = smoothstep(1.25, 0.8, r);
    // torn: whole only in its core, outward ever fewer patches
    if (vWhat.z > 0.0) k = smoothstep(-0.08, 0.1, (soN(vG * 0.55 + 5.0) * 0.45 + soN(vG * 1.5) * 0.3 + soN(vG * 4.3) * 0.25) * 1.15 - mix(0.0, 0.72, smoothstep(0.3, 1.0, r)) - smoothstep(0.95, 1.3, r));
    if (vWhat.y * k < 0.02) discard;
    gl_FragColor = vec4(vWhat.y * k, vWhat.w, 0.0, 0.0);
  }`;
const BACK = /* glsl */ `
  uniform sampler2D tM; varying vec2 vUv;
  void main() { vec4 m = texture2D(tM, vUv); gl_FragColor = vec4(max(m.r - ${EPOCH.toFixed(1)} * m.a, 0.0), m.gba); }`;

type Row = readonly [number, number, number, number, number, number, number, number];

export class Soil {
  /** Seconds, on the clock of the map. It is set back now and then: a mark says when it was made as `now` less its age. */
  now = 1;
  /** Draws it took for the last picture. */
  passes = 0;
  readonly uniforms: { uSoil: THREE.IUniform<THREE.Texture | null>; uSoilHeat: THREE.IUniform<THREE.Texture | null>; uSoilAt: THREE.IUniform<THREE.Vector4> };
  /** The blows of the last seconds, as they lie in the picture now, and how long ago. */
  recent: (Blow & { age: number })[] = [];
  /** The blows of this picture. */
  fell: Blow[] = [];
  /** Where all of it lies when it has gone cold. */
  readonly land: Land;
  private readonly heard: ((blow: Blow) => void)[] = [];
  private readonly gone = new THREE.Vector2();
  private lain: { x: number; y: number; wide: number; covers: number }[] = [];
  private blows: Row[] = [];
  private hot: Row[] = [];
  private warm = false;
  private map: THREE.WebGLRenderTarget;
  private readonly heat: THREE.WebGLRenderTarget;
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly struckBy: THREE.ShaderMaterial;
  private readonly glowing: THREE.ShaderMaterial;
  private readonly rows: readonly [THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute];
  private readonly ranges = [0, 1].map(() => ({ start: 0, count: 0 })) as [{ start: number; count: number }, { start: number; count: number }];
  private readonly clears = new THREE.Color();

  constructor(scene: THREE.Scene, private readonly renderer: THREE.WebGLRenderer, quality: 'high' | 'low' | 'light') {
    this.land = new Land(scene, renderer, quality);
    const target = (size: number): THREE.WebGLRenderTarget => new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
    this.map = target(SIZE[quality]);
    this.heat = target(HEAT_SIZE[quality]);
    this.uniforms = { uSoil: { value: this.map.texture }, uSoilHeat: { value: this.heat.texture }, uSoilAt: { value: new THREE.Vector4() } };
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.rows = ['iFrom', 'iWhat'].map((name) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 4), 4);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    }) as [THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute];
    const lays = { vertexShader: VERT, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor } as const;
    this.struckBy = new THREE.ShaderMaterial({ name: 'soil', ...lays, fragmentShader: STRUCK, uniforms: { uNow: { value: 0 } }, blendDst: THREE.OneMinusSrcAlphaFactor });
    this.glowing = new THREE.ShaderMaterial({ name: 'soilHeat', ...lays, fragmentShader: GLOWS, blendDst: THREE.OneFactor, blendEquation: THREE.MaxEquation });
    this.mesh = new THREE.Mesh(g, this.struckBy);
    this.mesh.frustumCulled = false;
    // Both shaders are built now, not at the first blow.
    this.wipe();
    this.lay(this.map, this.struckBy, [[0, 0, 0, 0, 1, 0, 0, 0]]);
    this.lay(this.heat, this.glowing, [[0, 0, 0, 0, 1, 0, 0, 0]]);
  }

  /** Whoever has a map of its own hears of every blow. */
  onStruck(hears: (blow: Blow) => void): () => void {
    this.heard.push(hears);
    return () => void this.heard.splice(this.heard.indexOf(hears), 1);
  }

  /** Something struck the ground there, just now. */
  struck(blow: Blow): void {
    this.recent.push({ ...blow, age: 0 });
    this.fell.push(blow);
    this.put(this.blows, blow.x, blow.y, blow.to?.x ?? blow.x, blow.to?.y ?? blow.y, blow.wide, blow.covers ?? 1, blow.core ? 0.2 * blow.deep : Math.max(blow.deep, 0.6 * (blow.covers ?? 1)), blow.core ?? 0);
    for (const hears of this.heard) hears(blow);
  }
  /** Something is spread over it, so wide, and covers what still glows below: `much` adds up to 1. */
  lies(x: number, y: number, wide: number, much: number): void {
    this.put(this.blows, x, y, x, y, wide, much, -1, 0);
    this.lain.push({ x, y, wide, covers: Math.min(1, much * 2) });
  }
  /** Something glows there in this picture, from a to b, so wide to either side and so hot, 0-1; `torn` = whole only in its core, in patches farther out; `age` = its seconds. */
  glows(ax: number, ay: number, bx: number, by: number, wide: number, heat: number, age: number, torn = false): void {
    if (heat > 0.02) this.put(this.hot, ax, ay, bx, by, wide, heat, torn ? 1 : 0, this.now - age);
  }

  /** The map repeats: what lies over its edge is drawn at the other one, too. */
  private put(list: Row[], ax: number, ay: number, bx: number, by: number, wide: number, much: number, deep: number, core: number): void {
    const { x: gx, y: gy } = this.gone;
    const [x, y] = [ax + gx, ay + gy];
    const [ox, oy] = [Math.floor(x / SPAN) * SPAN, Math.floor(y / SPAN) * SPAN];
    const [x0, y0, x1, y1] = [x - ox, y - oy, bx + gx - ox, by + gy - oy];
    const reach = wide * 1.3;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const [sx, sy] = [i * SPAN, j * SPAN];
      if (Math.max(x0, x1) + sx + reach < 0 || Math.min(x0, x1) + sx - reach > SPAN || Math.max(y0, y1) + sy + reach < 0 || Math.min(y0, y1) + sy - reach > SPAN) continue;
      list.push([x0 + sx, y0 + sy, x1 + sx, y1 + sy, wide, much, deep, core]);
    }
  }

  /** `ground` = how far the ground has moved past the machine so far, `passed` = since the last picture, `mid` = the middle of the base, `hour` = hours of the game, counted on from day to day. */
  update(dt: number, ground: { x: number; y: number }, passed: { x: number; y: number }, mid: { x: number; y: number }, hour: number): void {
    this.now += dt;
    this.land.update(ground, mid, hour);
    this.gone.set(ground.x, ground.y);
    for (const b of this.recent) {
      b.age += dt;
      b.x -= passed.x;
      b.y -= passed.y;
      if (b.to) b.to = { x: b.to.x - passed.x, y: b.to.y - passed.y };
    }
    this.recent = this.recent.filter((b) => b.age < KEPT);
  }

  /** Writes down what this picture brought. To be called when all marks have spoken, before anything is drawn. */
  write(): void {
    this.passes = 0;
    if (this.now > EPOCH * 2) this.setBack();
    if (this.blows.length > 0) {
      (this.struckBy.uniforms.uNow as THREE.IUniform).value = this.now;
      this.lay(this.map, this.struckBy, this.blows);
    }
    if (this.hot.length > 0 || this.warm) {
      this.work(() => {
        this.renderer.setRenderTarget(this.heat);
        this.renderer.clear();
      });
      if (this.hot.length > 0) this.lay(this.heat, this.glowing, this.hot);
      this.warm = this.hot.length > 0;
    }
    // Older marks are on the land by now: what they threw goes over those.
    this.land.struck(this.fell);
    if (this.lain.length > 0) this.land.made(this.lain);
    this.lain = [];
    this.fell = [];
    this.blows = [];
    this.hot = [];
    this.uniforms.uSoilAt.value.set(this.gone.x, this.gone.y, this.now, 0);
  }

  private setBack(): void {
    const next = this.map.clone();
    const material = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: BACK, uniforms: { tM: { value: this.map.texture } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    this.work(() => {
      this.renderer.setRenderTarget(next);
      this.renderer.render(quad, this.cam);
    });
    quad.geometry.dispose();
    material.dispose();
    this.map.dispose();
    this.map = next;
    this.uniforms.uSoil.value = next.texture;
    this.now -= EPOCH;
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
    this.passes++;
  }
  private lay(to: THREE.WebGLRenderTarget, by: THREE.ShaderMaterial, list: readonly Row[]): void {
    const n = Math.min(ROOM, list.length);
    for (let i = 0; i < n; i++) {
      const r = list[i] as Row;
      this.rows[0].setXYZW(i, r[0], r[1], r[2], r[3]);
      this.rows[1].setXYZW(i, r[4], r[5], r[6], r[7]);
    }
    this.rows.forEach((a, i) => uploadRange(a, this.ranges[i] as { start: number; count: number }, n * 4));
    this.mesh.geometry.instanceCount = n;
    this.mesh.material = by;
    this.work(() => {
      this.renderer.setRenderTarget(to);
      this.renderer.render(this.mesh, this.cam);
    });
  }
  private wipe(): void {
    this.work(() => {
      for (const t of [this.map, this.heat]) {
        this.renderer.setRenderTarget(t);
        this.renderer.clear();
      }
    });
  }
  /** Counts the places it has been at: marks of an earlier one are gone. */
  era = 0;
  /** Another place: nothing has struck there yet. */
  clear(): void {
    this.era++;
    this.recent = [];
    this.fell = [];
    this.land.clear();
    this.blows = [];
    this.hot = [];
    this.wipe();
  }

  dispose(): void {
    this.land.dispose();
    this.map.dispose();
    this.heat.dispose();
    this.mesh.geometry.dispose();
    this.struckBy.dispose();
    this.glowing.dispose();
  }
}
