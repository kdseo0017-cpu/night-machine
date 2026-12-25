/**
 * The materials of the whole picture. Nothing is painted or loaded: colour, roughness and metalness come per vertex
 * from the geometry (geo.ts), light comes from lit.ts.
 *
 *   solid   everything the settlers built, and the actors: what is drawn in copies
 *   whole   the same for what is one large mesh: a material that serves both sorts is looked up anew for every picture
 *   hot     the same with a heat of its own per copy: fresh debris
 *   ground  the hostile world: fully matte (it also carries the sheen of the dark era)
 *   glow    small things that give light by themselves; the copy's colour is their brightness
 */
import * as THREE from 'three';
import { lit } from './lit';

export interface Materials {
  solid: THREE.MeshStandardMaterial;
  whole: THREE.MeshStandardMaterial;
  hot: THREE.MeshStandardMaterial;
  ground: THREE.MeshStandardMaterial;
  glow: THREE.MeshBasicMaterial;
  /** How copies throw their shadow: with a colour of their own each, and without. */
  shade: THREE.MeshDepthMaterial;
  shadeBare: THREE.MeshDepthMaterial;
}

/** One set for the whole page: a kit module may be built before any painter exists, and shaders are kept with the materials. */
let made: Materials | null = null;
export function materials(): Materials {
  made ??= {
    // Made first and so drawn first (three.js goes by the number of the material): the deck hides much of what lies in it.
    whole: lit(new THREE.MeshStandardMaterial({ name: 'solid', vertexColors: true, roughness: 0.6, metalness: 0 })),
    solid: lit(new THREE.MeshStandardMaterial({ name: 'solid', vertexColors: true, roughness: 0.6, metalness: 0 })),
    hot: lit(new THREE.MeshStandardMaterial({ name: 'hot', vertexColors: true, roughness: 1, metalness: 0 }), { heat: true }),
    ground: lit(new THREE.MeshStandardMaterial({ name: 'ground', vertexColors: true, roughness: 1, metalness: 0 }), { vmat: false, gaze: true, relief: true }),
    glow: new THREE.MeshBasicMaterial({ name: 'glow', vertexColors: true, toneMapped: false }),
    shade: new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }),
    shadeBare: new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }),
  };
  return made;
}

/** Gives back what the graphics card holds; the next painter makes its own. */
export function dropMaterials(): void {
  if (made) for (const m of Object.values(made) as THREE.Material[]) m.dispose();
  made = null;
}
