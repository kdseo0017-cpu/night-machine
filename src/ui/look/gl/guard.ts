/**
 * The last word on flashes, whatever fires: it looks at the finished picture instead of at the weapons.
 *
 * The picture is cut into small cells. Two maps remember, for each of them:
 *
 *   watch   how bright it is, and when it last grew brighter by a step that counts as one half of a flash (WCAG 2.3.1)
 *   weigh   how many flashes the area around it has seen in the last second: what many cells do at once is one flash, and
 *           cells that flicker each for itself, like a burning crowd, add up. As long as there are few, everything is shown as it
 *           is drawn. When there are too many, the cells of this area follow what is drawn only slowly: they keep their mean
 *           brightness and lose the flashing. What happens there is still seen.
 *
 * It is less light that is let through, before the tone curve: a fire that is held down is a darker orange, not a grey.
 * A picture that does not flash is not touched. Two passes over a few thousand cells; the last pass of the picture (post.ts)
 * reads how much of each place is let through.
 */
import * as THREE from 'three';
import { LIMITS } from '../limits';

const VS = 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
/** Readings across one cell. */
const TAPS = 4;
/** Cells from the top of the picture to its bottom. */
export const DOWN = 48;
const { flash } = LIMITS;
const f = (v: number): string => v.toFixed(4);

/** Where a cell of this picture was in the last one: the maps go with the ground when the camera moves. */
const BEFORE = /* glsl */ `
  uniform vec3 uFrom;
  ivec2 before(ivec2 cell) { return ivec2(floor((vec2(cell) + 0.5 - uCells * 0.5) * uFrom.x + uCells * 0.5 + uFrom.yz)); }
  bool inside(ivec2 cell) { return all(greaterThanEqual(cell, ivec2(0))) && all(lessThan(cell, ivec2(uCells))); }`;

/** `tone` = the curve of post.ts. */
const watch = (tone: string, lean: boolean): string => /* glsl */ `
  precision highp float;
  in vec2 vUv;
  layout(location = 0) out vec4 oWhen; layout(location = 1) out vec4 oLight;
  uniform sampler2D tScene; uniform sampler2D tBloom; uniform sampler2D tSmoke; uniform float uSmoke; uniform sampler2D tWhen; uniform sampler2D tLight;
  uniform vec2 uCells; uniform float uBloom; uniform float uExposure; uniform float uDt; uniform float uNew; uniform vec2 uSlip;
  ${BEFORE}
  ${tone}
  void main() {
    vec2 from = (floor(vUv * uCells) - uSlip) / uCells;
    // how bright the cell comes out with all its light, a half and a quarter of it
    vec3 Ys = vec3(0.0);
    const vec3 LUM = vec3(0.2126, 0.7152, 0.0722);
    for (int j = 0; j < ${TAPS}; j++) for (int i = 0; i < ${TAPS}; i++) {
      vec2 at = from + (vec2(float(i), float(j)) + 0.5) / ${f(TAPS)} / uCells;
      vec3 c = max(textureLod(tScene, at, 0.0).rgb, 0.0);
      ${lean ? 'if (uSmoke > 0.5) { vec4 s = textureLod(tSmoke, at, 0.0); c = c * (1.0 - s.a) + s.rgb; }' : ''}
      c = (c + textureLod(tBloom, at, 0.0).rgb * uBloom) * uExposure;
      Ys += vec3(dot(aces(c), LUM), dot(aces(c * 0.5), LUM), dot(aces(c * 0.25), LUM));
    }
    Ys /= ${f(TAPS * TAPS)};
    // One broken pixel must not stay in the memory.
    if (!(Ys.x >= 0.0 && Ys.x <= 2.0)) Ys = vec3(0.0);
    ivec2 old = before(ivec2(vUv * uCells));
    bool fresh = uNew > 0.5 || !inside(old);
    float Y = Ys.x, mean = fresh ? Y : texelFetch(tLight, old, 0).a;
    oLight = vec4(Ys, fresh ? Y : Y + (mean - Y) * exp(-uDt / ${f(flash.mean)}));
    // seconds since the last three rises; the level it turned at, under zero while it falls
    if (fresh) { oWhen = vec4(9.0, 9.0, 9.0, -Y - 1.0); return; }
    vec4 when = texelFetch(tWhen, old, 0);
    vec3 ago = min(when.xyz + uDt, vec3(9.0));
    bool up = when.w > 0.0;
    float turn = abs(when.w) - 1.0;
    if (up) {
      turn = max(turn, Y);
      if (turn - Y >= ${f(flash.step)}) { up = false; turn = Y; }
    } else {
      turn = min(turn, Y);
      if (Y - turn >= ${f(flash.step)} && turn < ${f(flash.dark)}) { ago = vec3(0.0, ago.xy); up = true; turn = Y; }
    }
    oWhen = vec4(ago, up ? turn + 1.0 : -turn - 1.0);
  }`;

const BINS = 10;
const weigh = /* glsl */ `
  precision highp float;
  in vec2 vUv; out vec4 oLet;
  uniform sampler2D tWhen; uniform sampler2D tLight; uniform sampler2D tLet;
  uniform vec2 uCells; uniform float uDt; uniform float uNew; uniform float uCalm; uniform float uHeld;
  ${BEFORE}
  void main() {
    ivec2 cell = ivec2(vUv * uCells), last = ivec2(uCells) - 1;
    vec4 Ys = texelFetch(tLight, cell, 0);
    float Y = Ys.x;
    // what is let through; how bright it was shown; how free the area is; seconds since a blow was let through
    if (uNew > 0.5) { oLet = vec4(1.0, Y, 1.0, 9.0); return; }
    // The rises of the last second in the area around, every other cell of it, by tenths of a second.
    float many[${BINS}];
    for (int i = 0; i < ${BINS}; i++) many[i] = 0.0;
    float blow = 9.0, rising = 0.0;
    for (int j = -3; j <= 2; j++) for (int i = -4; i <= 3; i++) {
      ivec2 there = clamp(cell + 2 * ivec2(i, j) + 1, ivec2(0), last);
      blow = min(blow, texelFetch(tLet, clamp(before(there), ivec2(0), last), 0).a);
      vec4 light = texelFetch(tLight, there, 0);
      rising += step(${f(flash.blow[0])}, light.x - light.a);
      vec3 ago = texelFetch(tWhen, there, 0).xyz * ${f(BINS / flash.window)};
      for (int k = 0; k < 3; k++) if (ago[k] < ${f(BINS)}) many[int(ago[k])] += 1.0;
    }
    // A quarter of the area at once is a flash. The one that begins just now does not count yet: the first is shown whole.
    float flashes = 0.0;
    for (int i = ${flash.first}; i < ${BINS}; i++) flashes += min(1.0, many[i] / 12.0);
    ivec2 old = before(cell);
    vec4 was = texelFetch(tLet, clamp(old, ivec2(0), last), 0);
    // What comes into the picture is as free as the place beside it.
    if (!inside(old)) was.g = Y;
    vec2 limit = uCalm > 0.5 ? vec2(${f(flash.calm[0])}, ${f(flash.calm[1])}) : vec2(${f(flash.free[0])}, ${f(flash.free[1])});
    float goal = 1.0 - smoothstep(limit.x, limit.y, flashes);
    float free = was.b + (goal - was.b) * (1.0 - exp(-uDt / (goal < was.b ? ${f(flash.shuts)} : ${f(flash.opens)})));
    if (free > 0.995) free = 1.0;
    float most = ${f(flash.follows)} * uDt;
    // The reserved strike: light that came and stays is one half of a flash, it need not creep. (A fireball stays that long, too: its
    // next one shall not.)
    vec4 when = texelFetch(tWhen, cell, 0);
    float more = uCalm < 0.5 && uHeld < 9.0 && blow <= uHeld && when.w > 0.0 && when.x > ${f(flash.stays[0])} ? ${f(flash.stays[1])} * uDt : most;
    // However many pictures there are in a second.
    float shown = mix(was.g + clamp(Y - was.g, -most, more), Y, 1.0 - pow(1.0 - free, 60.0 * uDt));
    // A hit must hit: a blow is let through whole, if the area has had none for a second. Unlike flicker it lifts many cells at
    // once far over what they were.
    blow = min(blow, was.a) + uDt;
    float ago = min(was.a + uDt, 9.0);
    // Who has all great flashes to itself may strike once, whatever was here before: the others are held down for it.
    bool open = blow > min(uHeld, ${f(flash.window)}) || blow < ${f(flash.blow[1])};
    if (uCalm < 0.5 && open && rising >= ${f(flash.blow[2])}) ago = blow < ${f(flash.blow[1])} ? blow : 0.0;
    // Meanwhile it only grows brighter: one blow is one flash.
    if (ago < ${f(flash.blow[1])}) shown = max(max(shown, Y), was.g);
    // Nothing glows on when its light is gone.
    shown = min(shown, Y * ${f(flash.lifts)});
    // How much light makes it that bright.
    float share = shown >= Y ? min(shown / max(Y, 1e-3), ${f(flash.lifts)})
      : shown >= Ys.y ? exp2(-(Y - shown) / max(Y - Ys.y, 1e-4))
      : shown >= Ys.z ? 0.5 * exp2(-(Ys.y - shown) / max(Ys.y - Ys.z, 1e-4))
      : 0.25 * shown / max(Ys.z, 1e-4);
    oLet = vec4(share, shown, free, ago);
  }`;

/** When, and where the camera stood, on the ground of the picture; `h` = how high the picture is there. */
export interface Stand {
  t: number;
  x: number;
  y: number;
  h: number;
}
/**
 * The camera has moved from `seen` to `now`. The cells lie still on the ground: the maps are laid anew by whole cells, and `slip` is
 * what is left, less than half a cell. `next` = where the maps stand then; `from` is null after a jump to another place.
 */
export function follow(seen: Stand, now: Stand): { next: Stand; from: [number, number, number] | null; slip: [number, number] } {
  const cell = seen.h / DOWN, higher = now.h / seen.h, x = (now.x - seen.x) / cell, y = (now.y - seen.y) / cell;
  if (!(seen.h > 0) || Math.hypot(x, y) > DOWN / 2 || higher > 2 || higher < 0.5) return { next: now, from: null, slip: [0, 0] };
  if (Math.abs(higher - 1) > 1 / DOWN) return { next: now, from: [higher, x, y], slip: [0, 0] };
  const [right, up] = [Math.round(x) + 0, Math.round(y) + 0];
  return { next: { t: now.t, x: seen.x + right * cell, y: seen.y + up * cell, h: seen.h }, from: [1, right, up], slip: [x - right, y - up] };
}

export interface Seen {
  scene: THREE.Texture;
  bloom: THREE.Texture;
  smoke: THREE.Texture | null;
  /** Strength of the glow, and the exposure. */
  glow: number;
  exposure: number;
}

const map = (w: number, h: number, count: number, filter: THREE.MagnificationTextureFilter): THREE.WebGLRenderTarget =>
  new THREE.WebGLRenderTarget(w, h, { count, type: THREE.HalfFloatType, depthBuffer: false, minFilter: filter, magFilter: filter, generateMipmaps: false });

export class Guard {
  private readonly watching: THREE.ShaderMaterial;
  private readonly weighing: THREE.ShaderMaterial;
  private was: THREE.WebGLRenderTarget | null = null;
  private now: THREE.WebGLRenderTarget | null = null;
  private letWas: THREE.WebGLRenderTarget | null = null;
  private letNow: THREE.WebGLRenderTarget | null = null;
  private fresh = true;
  calm = false;
  /** Seconds since a weapon was given all great flashes to itself (`Stage.hold`); null = nobody has them. */
  held: number | null = null;
  /** How the camera moved since the maps were laid: this picture is so many times as high, and lies so many cells to the right and up. */
  readonly from = new THREE.Vector3(1, 0, 0);
  /** What is left of a cell: so far the picture lies to the right of its cells and above them. */
  readonly slip = new THREE.Vector2();

  constructor(private readonly draw: (material: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget) => void, tone: string, lean: boolean) {
    const mat = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial =>
      new THREE.ShaderMaterial({ name: 'guard', glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader, uniforms, depthTest: false, depthWrite: false });
    const cells = { value: new THREE.Vector2(1, 1) }, dt = { value: 0 }, fresh = { value: 1 }, from = { value: this.from };
    this.watching = mat(watch(tone, lean), {
      tScene: { value: null }, tBloom: { value: null }, tSmoke: { value: null }, uSmoke: { value: 0 }, tWhen: { value: null }, tLight: { value: null },
      uCells: cells, uDt: dt, uNew: fresh, uFrom: from, uSlip: { value: this.slip }, uBloom: { value: 0 }, uExposure: { value: 1 },
    });
    this.weighing = mat(weigh, { tWhen: { value: null }, tLight: { value: null }, tLet: { value: null }, uCells: cells, uDt: dt, uNew: fresh, uFrom: from, uCalm: { value: 0 }, uHeld: { value: 9 } });
  }

  /** `wide` = how many times as wide as high the picture is. */
  resize(wide: number): void {
    const down = DOWN, across = Math.max(2, Math.round(DOWN * wide));
    if (this.now?.width === across && this.now.height === down) return;
    this.free();
    this.was = map(across, down, 2, THREE.NearestFilter);
    this.now = map(across, down, 2, THREE.NearestFilter);
    this.letWas = map(across, down, 1, THREE.LinearFilter);
    this.letNow = map(across, down, 1, THREE.LinearFilter);
    (this.watching.uniforms.uCells as THREE.IUniform<THREE.Vector2>).value.set(across, down);
    this.fresh = true;
  }

  /** The next picture shows another place: nothing of the last ones counts. */
  forget(): void {
    this.fresh = true;
  }

  /** Looks at a picture `dt` seconds after the last one; what comes back tells in its red how much of each place is let through. */
  look(seen: Seen, dt: number): THREE.Texture {
    // What strikes while the others fall silent is not the one who asked for it.
    const struck = this.held !== null && this.held >= flash.lead ? this.held - flash.lead : 9;
    const { was, now, letWas, letNow } = this;
    if (!was || !now || !letWas || !letNow) throw new Error('the guard has no size yet');
    const set = (of: THREE.ShaderMaterial, values: Record<string, unknown>): void => {
      for (const [name, value] of Object.entries(values)) (of.uniforms[name] as THREE.IUniform).value = value;
    };
    set(this.watching, {
      tScene: seen.scene, tBloom: seen.bloom, tSmoke: seen.smoke, uSmoke: seen.smoke ? 1 : 0, uBloom: seen.glow, uExposure: seen.exposure,
      tWhen: was.textures[0], tLight: was.textures[1], uDt: dt, uNew: this.fresh ? 1 : 0,
    });
    this.draw(this.watching, now);
    set(this.weighing, { tWhen: now.textures[0], tLight: now.textures[1], tLet: letWas.texture, uCalm: this.calm ? 1 : 0, uHeld: struck });
    this.draw(this.weighing, letNow);
    this.was = now;
    this.now = was;
    this.letWas = letNow;
    this.letNow = letWas;
    this.fresh = false;
    return letNow.texture;
  }

  private free(): void {
    for (const t of [this.was, this.now, this.letWas, this.letNow]) t?.dispose();
    this.was = this.now = this.letWas = this.letNow = null;
  }
  dispose(): void {
    this.free();
    this.watching.dispose();
    this.weighing.dispose();
  }
}
