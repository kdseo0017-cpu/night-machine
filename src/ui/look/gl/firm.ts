import * as THREE from 'three';
import { GROUND_Y, WALL_H } from '../dims';
import { style } from './lit';

/**
 * A base does not bend. The waves of weapons on trial show the picture beneath them a little beside its place: monsters, the air
 * and the open ground may do so, but floors, walls and furniture keep their places. Whoever bends the picture hands its material
 * to `firm`: then nothing is moved where the base lies, and nobody beside it gets a piece of it.
 * The game invites no weapon on trial; none of its shaders is touched.
 */

const U = {
  /** The deck, one point for a tile. */
  uFirmMap: { value: null as THREE.DataTexture | null },
  /** Place on that map of the lower left corner of the picture, on the ground; and per picture to the right and up. */
  uFirmAt: { value: new THREE.Vector4() },
  /** How much further down on the map the same spot of the picture lies at the height of the walls. */
  uFirmTop: { value: 0 },
};

const PARS = /* glsl */ `
  uniform sampler2D uFirmMap; uniform vec4 uFirmAt; uniform float uFirmTop;
  float nmBase(vec2 uv) { vec2 m = uFirmAt.xy + uv * uFirmAt.zw; return max(texture2D(uFirmMap, m).r, texture2D(uFirmMap, m + vec2(0.0, uFirmTop)).r); }
  vec4 nmFirm(sampler2D under, vec2 to) { vec2 here = gl_FragCoord.xy / uScreen; return texture2D(under, mix(to, here, smoothstep(0.05, 0.6, max(nmBase(here), nmBase(to))))); }
`;

export function firm(material: THREE.ShaderMaterial): void {
  if (!style.lines) return;
  const to = 'texture2D(tUnder, ', f = material.fragmentShader, main = f.indexOf('void main() {');
  if (main < 0 || !f.includes(to) || !f.includes('uniform vec2 uScreen')) throw new Error(`firm: ${material.name} looks at no picture`);
  Object.assign(material.uniforms, U);
  material.fragmentShader = f.slice(0, main) + PARS + f.slice(main).replaceAll(to, 'nmFirm(tUnder, ');
}

/** The base has this shape from now on. */
export function firmBase(has: (x: number, y: number) => boolean, width: number, height: number): void {
  U.uFirmMap.value?.dispose();
  U.uFirmMap.value = null;
  if (!style.lines) return;
  const map = new THREE.DataTexture(new Uint8Array(width * height), width, height, THREE.RedFormat);
  const data = map.image.data as Uint8Array;
  for (let i = 0; i < data.length; i++) data[i] = has(i % width, Math.floor(i / width)) ? 255 : 0;
  Object.assign(map, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, unpackAlignment: 1, needsUpdate: true });
  U.uFirmMap.value = map;
}

const _p = new THREE.Vector3();
/** Tiles east and south of the spot that the camera sees at (x, y) of its picture, -1 to 1, on the height `up`. */
function seenAt(camera: THREE.Camera, x: number, y: number, up: number): [number, number] {
  _p.set(x, y, 0).unproject(camera);
  const [px, py, pz] = [_p.x, _p.y, _p.z];
  _p.set(x, y, 0.5).unproject(camera);
  const k = (up - py) / (_p.y - py);
  return [px + (_p.x - px) * k, pz + (_p.z - pz) * k];
}
/** The camera looks there now. */
export function firmLook(camera: THREE.Camera): void {
  const map = U.uFirmMap.value;
  if (!map) return;
  const { width, height } = map.image;
  const [x0, y0] = seenAt(camera, -1, -1, GROUND_Y), [x1, y1] = seenAt(camera, 1, 1, GROUND_Y);
  U.uFirmAt.value.set(x0 / width, y0 / height, (x1 - x0) / width, (y1 - y0) / height);
  U.uFirmTop.value = (seenAt(camera, -1, -1, WALL_H)[1] - y0) / height;
}
/** For tests: what the shaders are told. */
export const firmTold = U;
