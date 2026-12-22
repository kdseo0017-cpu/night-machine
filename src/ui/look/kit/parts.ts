/** What the kit's modules share: the paints of the settlers' things, and short ways to make meshes. */
import * as THREE from 'three';
import { Mesher, paint, type Paint } from '../gl/geo';
import { materials } from '../gl/materials';

export const P = {
  wall: paint('#9ba1a8', 0.74), wallSide: paint('#7b8189', 0.78), wallCore: paint('#26292e', 0.9), wallFresh: paint('#c2beb4', 0.85),
  hull: paint('#3b4048', 0.5, 0.3), steelD: paint('#454b55', 0.45, 0.35), steel: paint('#747c87', 0.4, 0.4), steelL: paint('#aab1ba', 0.34, 0.45),
  iron: paint('#3b3a3c', 0.5, 0.4), black: paint('#1a1b1e', 0.75), rubber: paint('#222428', 0.85),
  yellow: paint('#e6aa1f', 0.5), red: paint('#d24a34', 0.45), orange: paint('#e37b29', 0.5), green: paint('#4da55b', 0.5),
  blue: paint('#3d78c4', 0.48), teal: paint('#2fa9a1', 0.5), cyan: paint('#3ac6d6', 0.4), olive: paint('#6c7b4c', 0.6),
  wood: paint('#a9723f', 0.7), woodD: paint('#7a4f2c', 0.72), woodL: paint('#cb955a', 0.68),
  cream: paint('#e3d7bc', 0.8), white: paint('#dfe4e6', 0.5), canvas: paint('#b9a77d', 0.9),
  copper: paint('#c8752f', 0.36, 0.6), brick: paint('#9a5a45', 0.8), brickD: paint('#6b3b2e', 0.85), soot: paint('#221c1a', 0.95), glass: paint('#3a444c', 0.25),
} as const;

/** For parts that the copy's own colour paints. */
export const BLANK: Paint = paint([1, 1, 1], 0.7);

export function solid(name: string, fill: (m: Mesher) => void, cast = true): THREE.Mesh {
  const m = new Mesher();
  fill(m);
  const mesh = new THREE.Mesh(m.geometry(), materials().solid);
  mesh.name = name;
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  return mesh;
}

/** A part that gives light by itself. Its brightness is `userData.tint`, dark until a pose sets it. */
export function glowing(name: string, fill: (m: Mesher) => void): THREE.Mesh {
  const m = new Mesher();
  fill(m);
  const mesh = new THREE.Mesh(m.geometry(), materials().glow);
  mesh.name = name;
  mesh.userData.tint = new THREE.Color(0, 0, 0);
  return mesh;
}

export function group(...parts: THREE.Object3D[]): THREE.Group {
  const g = new THREE.Group();
  if (parts.length > 0) g.add(...parts);
  return g;
}

/** The part of this name. A module names its own parts, so a missing one is a mistake in the module. */
export function part(object: THREE.Object3D, name: string): THREE.Object3D {
  const found = (object.userData.parts as Record<string, THREE.Object3D> | undefined)?.[name];
  if (found) return found;
  const parts: Record<string, THREE.Object3D> = {};
  object.traverse((o) => {
    if (o.name) parts[o.name] = o;
  });
  object.userData.parts = parts;
  const now = parts[name];
  if (!now) throw new Error(`the kit has no part "${name}"`);
  return now;
}

/** Sets how a glowing part shines: a colour times a strength; above 1 it blooms. */
export function shine(object: THREE.Object3D, name: string, color: THREE.Color, strength: number): void {
  const p = part(object, name);
  p.visible = strength > 0.001;
  (p.userData.tint as THREE.Color).copy(color).multiplyScalar(strength);
}

export const ORANGE = new THREE.Color('#ff7a22');
export const WARM = new THREE.Color('#ffc27a');
export const RED = new THREE.Color('#ff2418');
export const GREEN = new THREE.Color('#6dff9a');
export const LENS = new THREE.Color('#fff0cc');
export const WHITE = new THREE.Color(1, 1, 1);

export const nothing = (): void => {};
