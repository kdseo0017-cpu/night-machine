/**
 * The baked fire of a shell's blast: how its pictures get onto the graphics card.
 *
 * A bake is a run of moments of a real gas simulation (made for look-dev round 7), seen by the game's own camera. For
 * every moment it holds, per pixel: how the smoke looks when light comes from each of six sides, how much it covers, how
 * strongly and how hot it burns, how high it stands, how it moves, and how much of it is pale dust. Nothing in it is a
 * finished picture: colour and brightness are worked out live from the lights that are on (clouds.ts).
 *
 * The files sit in the page itself as text (tools/build.mjs). Each is one grey picture with many moments side by side;
 * they are unpacked on the graphics card into stacks of layers:
 *   a      light from the east, west, south, north
 *   b      light from above, light from below, coverage, fire
 *   aux    motion right, motion down, height, share of dust
 *   heat   the temperature of the fire, and its light that wanders about inside the smoke
 */
import * as THREE from 'three';
import type { Quality } from '../../painter';

export interface Moment {
  /** Seconds. */
  t: number;
  /** Middle and width of the window this moment was drawn in, in tiles of the simulation. */
  cx: number;
  cv: number;
  size: number;
  /** Light sent east, west, south, north, up and down. */
  power: number[];
}
interface Index {
  w: number;
  h: number;
  aw: number;
  ah: number;
  cols: number;
  frames: Moment[];
  lean?: number;
  /** Tiles that the largest stored height stands for, if not 16. */
  tall?: number;
  pages: { ch: number; page: number; file: string }[];
  steady?: Steady;
}
/** Of a fire that burns on (fire.ts): the rectangle it was computed in, in tiles, the moments that repeat, and the one from which it dies. */
export interface Steady {
  x0: number;
  long: number;
  wide: number;
  fps: number;
  loop: readonly [number, number];
  dies: number;
}
type Stack = 'a' | 'b' | 'aux' | 'heat';
export interface Bake {
  frames: Moment[];
  aspect: number;
  /** Tiles up the picture for each tile of height, where it was not drawn as the camera sees it. */
  lean?: number;
  /** Tiles that the largest stored height stands for, if not 16. */
  tall?: number;
  stacks: Record<Stack, THREE.Texture>;
  steady: Steady | null;
  bytes: number;
  dispose(): void;
}

const VS = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
// One layer: four grey files make the four channels. No flip anywhere: v = 0 is the top row of a picture.
const FS = /* glsl */ `
  uniform sampler2D t0; uniform sampler2D t1; uniform sampler2D t2; uniform sampler2D t3; uniform vec4 uCell; uniform vec2 uHalfTexel;
  varying vec2 vUv;
  void main() {
    vec2 uv = uCell.xy + clamp(vUv, uHalfTexel, 1.0 - uHalfTexel) * uCell.zw;
    gl_FragColor = vec4(texture2D(t0, uv).r, texture2D(t1, uv).r, texture2D(t2, uv).r, texture2D(t3, uv).r);
  }`;

type Layout = readonly (readonly [Stack, readonly number[], boolean])[];
const STACKS: Layout = [
  ['a', [0, 1, 2, 3], false],
  ['b', [4, 5, 6, 7], false],
  ['aux', [8, 9, 10, 11], true],
  ['heat', [12, 13], true],
];
/**
 * A fire that burns on, seen straight from above. It needs less:
 *   a      how bright its smoke looks in light from above, coverage, fire
 *   aux    motion right, motion down, temperature, height
 */
export const FIRE: Layout = [
  ['a', [0, 1, 2], false],
  ['aux', [8, 9, 10, 11], true],
];
/** Dust alone: nothing in it burns. */
export const DUST: Layout = STACKS.filter(([stack]) => stack !== 'heat');
const SMALL_COLS = 8;

const text = (id: string): string | null => document.getElementById(id)?.textContent ?? null;

function bytes(b64: string): Uint8Array<ArrayBuffer> {
  const s = atob(b64.trim());
  const a = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
  return a;
}

async function picture(file: string): Promise<THREE.Texture | null> {
  const b64 = text(`bake:${file}`);
  if (b64 === null) return null;
  // The numbers in the file must arrive unchanged: no colour management, no alpha handling.
  const image = await createImageBitmap(new Blob([bytes(b64)], { type: 'image/avif' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const t = new THREE.Texture(image);
  Object.assign(t, { format: THREE.RedFormat, internalFormat: 'R8', type: THREE.UnsignedByteType, flipY: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, colorSpace: THREE.NoColorSpace, unpackAlignment: 1, needsUpdate: true });
  return t;
}

/** Bytes on the graphics card of every bake that is unpacked now, by name; for the tools. */
export const unpacked = new Map<string, number>();

/** For the tests alone: a page that draws no picture unpacks nothing before its first one. */
export const unpacking = { wait: Promise.resolve() };

/** Unpacks a bake; null when the page has none or the browser cannot read it. `gone` tells that nobody wants it any more. */
export async function loadBake(renderer: THREE.WebGLRenderer, name: string, quality: Quality, gone: () => boolean, layout: Layout = STACKS): Promise<Bake | null> {
  await unpacking.wait;
  const json = text(`bake:${name}.json`);
  if (json === null) return null;
  const index = JSON.parse(json) as Index;
  const n = index.frames.length;
  const U = { t0: { value: null }, t1: { value: null }, t2: { value: null }, t3: { value: null } } as Record<string, THREE.IUniform<THREE.Texture | null>>;
  const cell = { value: new THREE.Vector4() };
  const halfTexel = { value: new THREE.Vector2() };
  const material = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { ...U, uCell: cell, uHalfTexel: halfTexel }, depthTest: false, depthWrite: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  quad.frustumCulled = false;
  const targets: THREE.WebGLArrayRenderTarget[] = [];
  const stacks = {} as Record<Stack, THREE.Texture>;
  let size = 0;
  const drop = (): void => {
    for (const t of targets) t.dispose();
  };
  try {
    for (const [key, chans, small] of layout) {
      const fw = small ? index.aw : index.w;
      const fh = small ? index.ah : index.h;
      const less = quality !== 'high' && !small ? 2 : 1;
      const w = fw / less;
      const h = fh / less;
      const cols = small ? SMALL_COLS : index.cols;
      const per = cols * cols;
      const target = new THREE.WebGLArrayRenderTarget(w, h, n, { depthBuffer: false, type: THREE.UnsignedByteType, format: chans.length === 2 ? THREE.RGFormat : THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
      target.texture.wrapS = target.texture.wrapT = THREE.ClampToEdgeWrapping;
      target.texture.colorSpace = THREE.NoColorSpace;
      targets.push(target);
      stacks[key] = target.texture;
      size += w * h * chans.length * n;
      halfTexel.value.set(0.5 / fw, 0.5 / fh);
      for (let page = 0; page * per < n; page++) {
        const files = chans.map((ch) => index.pages.find((p) => p.ch === ch && p.page === page)?.file ?? '');
        const from = await Promise.all(files.map(picture));
        const any = from.find((t) => t !== null);
        if (!any || gone()) {
          for (const t of from) t?.dispose();
          drop();
          return null;
        }
        for (let i = 0; i < 4; i++) (U[`t${i}`] as THREE.IUniform).value = from[i] ?? any;
        const image = any.image as ImageBitmap;
        const was = renderer.getRenderTarget();
        for (let k = 0; k < per && page * per + k < n; k++) {
          cell.value.set(((k % cols) * fw) / image.width, (Math.floor(k / cols) * fh) / image.height, fw / image.width, fh / image.height);
          renderer.setRenderTarget(target, page * per + k);
          renderer.render(quad, cam);
        }
        renderer.setRenderTarget(was);
        for (const t of from) {
          t?.dispose();
          (t?.image as ImageBitmap | undefined)?.close();
        }
      }
    }
  } catch {
    // The picture formats differ between browsers: without a bake the blast is drawn from plain puffs.
    drop();
    return null;
  } finally {
    material.dispose();
    quad.geometry.dispose();
  }
  unpacked.set(name, (unpacked.get(name) ?? 0) + size);
  const dispose = (): void => {
    drop();
    unpacked.set(name, (unpacked.get(name) ?? size) - size);
  };
  return { frames: index.frames, aspect: index.h / index.w, lean: index.lean, tall: index.tall, stacks, steady: index.steady ?? null, bytes: size, dispose };
}

/** Which two moments surround time t, and how far between them. */
export interface At {
  a: number;
  b: number;
  f: number;
  dt: number;
}
export function moment(o: At, frames: readonly Moment[], t: number): At {
  const n = frames.length;
  const time = (i: number): number => (frames[i] as Moment).t;
  let i = 0;
  while (i < n - 1 && time(i + 1) <= t) i++;
  o.a = i;
  o.b = Math.min(n - 1, i + 1);
  o.dt = Math.max(1e-4, time(o.b) - time(i));
  o.f = o.b === i ? 0 : Math.min(1, Math.max(0, (t - time(i)) / o.dt));
  return o;
}
