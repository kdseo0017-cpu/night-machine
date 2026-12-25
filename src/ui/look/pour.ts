/**
 * The moments in which a tile of the wall becomes one of a better step.
 *
 * Squared stone [Claude, for testing]: its flat iron slides on along the edges from both ends of the tile and closes with
 * one short clang.
 *
 * Reinforced concrete: bars come up out of the stone, dark wet concrete rises over them between straight edges, it sets
 * with one heavy blow, and dries to its pale grey.
 *
 * With the blow the wall itself is laid anew under it (walls.ts), so that the joint to its neighbours is gone then. No flash
 * and no glow. Nothing here is a rule: for the rules the tile is of the better step from the first moment on.
 */
import * as THREE from 'three';
import { SETS } from '../show';
import { concrete, ladder, type Shape } from './models';

/** Seconds: when each part begins and ends. `drown` = the bars go under; `sets` = the wet mass drops the last bit; `blow` = it is down, and the wall is laid. */
export const POUR = { bars: [0, 0.55], wet: [0.45, 1.02], drown: [0.72, 1.02], sets: [1.06, SETS[2]], blow: SETS[2], dry: [1.25, 1.9], end: 1.9 } as const;
/** More of them at once would only be noise: the others change without it. */
export const POURS = 4;
/** So much higher the wet concrete stands before it sets. */
const PROUD = 0.09;
/** How hard the blow is; a monster's is 1. */
const POWER = 1.5;

const share = ([from, to]: readonly [number, number], t: number): number => Math.min(1, Math.max(0, (t - from) / (to - from)));
/** 1 = soaked, 0 = dry: how much darker the new concrete is. */
export const dampAt = (t: number): number => 1 - share(POUR.dry, t) ** 0.8;

const geometryOf = (s: Shape): THREE.BufferGeometry => {
  const g = new THREE.BufferGeometry();
  for (const [name, size, from] of [['position', 3, 'p'], ['normal', 3, 'n'], ['color', 3, 'c'], ['aMat', 4, 'mt']] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(s[from], size));
  g.setIndex(s.idx);
  return g;
};

type Look = Parameters<typeof concrete.pour>[2];
const meshes = (shapes: readonly Shape[], material: THREE.Material, root: THREE.Object3D): THREE.Mesh[] => shapes.map((s) => {
  const mesh = new THREE.Mesh(geometryOf(s), material);
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  root.add(mesh);
  return mesh;
});

/** What a tile goes through while it becomes a better one. Until its `blow` it is laid as what it was. */
export interface Rising {
  readonly x: number;
  readonly y: number;
  age: number;
  /** Set once the wall has been laid as what it is now. */
  laid: boolean;
  readonly times: { readonly blow: number; readonly end: number };
  /** Does dust fly up with the blow? */
  readonly dusty: boolean;
  /** 1 = soaked, 0 = dry. */
  readonly damp: number;
  readonly blow: { age: number; dx: number; dy: number; power: number } | null;
  update(dt: number): void;
  dispose(): void;
}

/** Seconds until the iron closes, how far away a half begins and how high over its place, in tiles; how hard the blow is. */
export const BIND = { blow: SETS[1], end: 0.9 } as const;
const COMES = { from: 0.5, over: 0.35, power: 0.6 };

export class Bind implements Rising {
  age = 0;
  laid = false;
  readonly times = BIND;
  readonly dusty = false;
  readonly damp = 0;
  private readonly root = new THREE.Group();
  private readonly halves: THREE.Mesh[];

  constructor(readonly x: number, readonly y: number, look: Look, material: THREE.Material, scene: THREE.Object3D) {
    this.halves = meshes(ladder.bands(x, y, look), material, this.root);
    scene.add(this.root);
    this.update(0);
  }

  get blow(): { age: number; dx: number; dy: number; power: number } | null {
    const age = this.age - BIND.blow;
    return age >= 0 && age < 0.2 ? { age, dx: 0.7, dy: 0.7, power: COMES.power } : null;
  }

  update(dt: number): void {
    this.age += dt;
    this.root.visible = !this.laid;
    // It gathers speed until the halves meet.
    const t = share([0, BIND.blow], this.age), away = COMES.from * (1 - t * t), over = COMES.over * (1 - t) ** 2;
    this.halves.forEach((mesh, i) => {
      const by = i % 2 === 0 ? -away : away;
      mesh.position.set(i < 2 ? by : 0, over, i < 2 ? 0 : by);
    });
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const m of this.halves) m.geometry.dispose();
  }
}

export class Pour implements Rising {
  age = 0;
  laid = false;
  readonly times = POUR;
  readonly dusty = true;
  private readonly root = new THREE.Group();
  private readonly bars: THREE.Mesh;
  private readonly wet: THREE.Mesh;
  /** The wet concrete at rest, how long each of its points waits, and where it comes from. */
  private readonly rest: Float32Array;
  private readonly late: readonly number[];
  private readonly from: readonly number[];

  constructor(readonly x: number, readonly y: number, look: Look, material: THREE.Material, scene: THREE.Object3D) {
    const shapes = concrete.pour(x, y, look);
    [this.bars, this.wet] = meshes([shapes.bars, shapes.wet], material, this.root) as [THREE.Mesh, THREE.Mesh];
    this.rest = Float32Array.from(shapes.wet.p);
    [this.late, this.from] = [shapes.late, shapes.from];
    scene.add(this.root);
    this.pose();
  }

  get damp(): number {
    return this.laid ? dampAt(this.age) : 0;
  }

  /** What the blow does to the tile: as if something struck it that long ago. */
  get blow(): { age: number; dx: number; dy: number; power: number } | null {
    const age = this.age - POUR.blow;
    return age >= 0 && age < 0.3 ? { age, dx: 0.25, dy: 1, power: POWER } : null;
  }

  update(dt: number): void {
    this.age += dt;
    this.pose();
  }

  private pose(): void {
    const { age, bars, wet } = this;
    this.root.visible = !this.laid;
    // They come quickly and slow down against the stone; the concrete swells up over them, and drops the last bit.
    bars.position.y = -0.85 * (1 - share(POUR.bars, age)) ** 3 - 0.42 * share(POUR.drown, age) ** 2;
    const full = share(POUR.wet, age), proud = PROUD * (1 - share(POUR.sets, age) ** 2);
    wet.visible = full > 0;
    const at = wet.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < this.late.length; i++) {
      const [rest, from, late] = [this.rest[3 * i + 1] as number, this.from[i] as number, this.late[i] as number];
      if (rest > from) at.setY(i, from + (rest + proud - from) * share([0.6 * late, 0.4 + 0.6 * late], full));
    }
    at.needsUpdate = true;
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const m of [this.bars, this.wet]) m.geometry.dispose();
  }
}
