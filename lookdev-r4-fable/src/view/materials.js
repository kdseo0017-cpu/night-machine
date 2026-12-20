// All textures are painted here once; all materials are created here once. Nothing in this file runs per frame.
import * as THREE from 'three';
import { groundTextures, GROUND_TEX_TILES } from './tex/ground.js';
import { wallTextures } from './tex/wall.js';
import { floorTextures } from './tex/floor.js';
import { grungeTextures, softSprite, smokeSprite, flashSprite, hatchTexture, searchCookie, flatTexture } from './tex/misc.js';
import { canvas, texture } from './tex/paint.js';
import { fbm } from '../core/rng.js';

/** How much of the sky a room sees: rooms are deep boxes, so sky light reaches them weaker than open ground. */
export const INDOOR_SKY = 0.42;

function macroTexture() {
  // Very large soft blotches: breaks up the repetition of the ground texture (it tiles on a different period).
  const cv = canvas(128);
  const g = cv.getContext('2d');
  const img = g.createImageData(128, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
    const n = fbm(x / 32, y / 32, 901, 4, 4);
    const v = Math.max(0, Math.min(1, 0.72 + (n - 0.5) * 1.1)) * 255;
    const i = (y * 128 + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return texture(cv, { repeat: true, aniso: 1 });
}

function pulseTexture() {
  // One bright pulse on a dim line: slides along the power cables.
  const cv = canvas(128, 1);
  const g = cv.getContext('2d');
  const img = g.createImageData(128, 1);
  for (let x = 0; x < 128; x++) {
    const d = Math.min(Math.abs(x - 64), 128 - Math.abs(x - 64)) / 64;
    const v = 0.5 + 0.5 * Math.pow(Math.max(0, 1 - d * 3.2), 2);
    img.data[x * 4] = img.data[x * 4 + 1] = img.data[x * 4 + 2] = v * 255;
    img.data[x * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = texture(cv, { repeat: true, aniso: 1, mip: false });
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

/** MeshBasicMaterial whose instances carry their own opacity (attribute iAlpha). For smoke and dust. */
function alphaInstanced(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float iAlpha;\nvarying float vIAlpha;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvIAlpha = iAlpha;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vIAlpha;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vIAlpha;');
  };
  return mat;
}

export function makeMaterials() {
  const tx = {
    ground: groundTextures(),
    wall: wallTextures(),
    floor: floorTextures(),
    grunge: grungeTextures(),
    soft: softSprite(),
    smoke: smokeSprite(),
    flash: flashSprite(),
    hatch: hatchTexture(),
    searchCookie: searchCookie(),
    black: flatTexture(0, 0, 0),
    macro: macroTexture(),
    pulse: pulseTexture(),
  };
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const indoor = { aoMap: tx.black, aoMapIntensity: 1 - INDOOR_SKY };
  const grunge = (rough, metal, extra = {}) => std({
    vertexColors: true,
    map: tx.grunge.map,
    normalMap: tx.grunge.normalMap,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughnessMap: tx.grunge.ormMap,
    roughness: rough,
    metalness: metal,
    ...extra,
  });
  const basic = (o) => new THREE.MeshBasicMaterial(o);
  const add = (o) => basic({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, ...o });

  const m = {
    // ---- the world
    ground: std({
      map: tx.ground.map,
      normalMap: tx.ground.normalMap,
      normalScale: new THREE.Vector2(1.5, 1.5),
      roughnessMap: tx.ground.ormMap,
      roughness: 1,
      metalness: 0,
      aoMap: tx.macro,
      aoMapIntensity: 1,
    }),
    rock: grunge(0.95, 0),
    floor: std({
      vertexColors: true,
      map: tx.floor.map,
      normalMap: tx.floor.normalMap,
      normalScale: new THREE.Vector2(1.3, 1.3),
      roughnessMap: tx.floor.ormMap,
      metalnessMap: tx.floor.ormMap,
      roughness: 1,
      metalness: 1,
      ...indoor,
    }),
    wall: std({
      vertexColors: true,
      map: tx.wall.map,
      normalMap: tx.wall.normalMap,
      normalScale: new THREE.Vector2(1.6, 1.6),
      roughnessMap: tx.wall.ormMap,
      metalnessMap: tx.wall.ormMap,
      roughness: 1,
      metalness: 1,
    }),
    matteIn: grunge(0.92, 0, indoor),
    metalIn: grunge(0.55, 0.45, indoor),
    matteOut: grunge(0.92, 0),
    metalOut: grunge(0.55, 0.45),
    // ---- actors
    fur: grunge(0.95, 0, indoor),
    gear: grunge(0.6, 0.3, indoor),
    chitin: grunge(0.5, 0.08, { emissive: new THREE.Color('#20283a'), emissiveIntensity: 0 }),
    // ---- things that glow. Unlit; the colour is scaled per frame (values over 1 bloom).
    glowRoom: basic({ vertexColors: true, toneMapped: false }),
    glowGen: basic({ vertexColors: true, toneMapped: false }),
    glowHead: basic({ vertexColors: true, toneMapped: false }),
    glowTail: basic({ vertexColors: true, toneMapped: false }),
    glowLeverUp: basic({ vertexColors: true, toneMapped: false }),
    glowLeverDown: basic({ vertexColors: true, toneMapped: false }),
    eyes: basic({ toneMapped: false }),
    lens: basic({ toneMapped: false }),
    cable: std({ color: new THREE.Color('#5a3a22'), roughness: 0.6, metalness: 0.5, emissive: new THREE.Color('#ff7a1a'), emissiveIntensity: 0, emissiveMap: tx.pulse }),
    // ---- effects
    fxGlow: add({ map: tx.soft }),
    fxFlash: add({ map: tx.flash }),
    fxTracer: add({ map: tx.soft }),
    fxSmoke: alphaInstanced(basic({ map: tx.smoke, transparent: true, depthWrite: false, toneMapped: false })),
    fxDecal: alphaInstanced(basic({ map: tx.soft, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })),
    fxSpark: add({}),
    // ---- placement preview (UI paint on the ground)
    overlay: basic({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
    hatch: basic({ map: tx.hatch, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
    // ---- invisible in the picture: only its depth goes into the shadow maps
    shadowOnly: basic({ colorWrite: false, depthWrite: false }),
  };
  return { tx, m, GROUND_TEX_TILES };
}
