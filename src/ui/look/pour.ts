/**
 * The moment in which a tile of granite becomes concrete, at the end of the work on it: bars come up out of the stone, dark
 * wet concrete rises over them between straight edges, it sets with one heavy blow, and dries to its pale grey. With the
 * blow the wall itself is laid anew under it (walls.ts), so that the joint to its neighbours is gone then.
 * No flash and no glow. Nothing here is a rule: the tile is concrete for the rules from the first moment on.
 */
import * as THREE from 'three';
import { concrete, type Shape } from './models';

/** Seconds: when each part begins and ends. `drown` = the bars go under; `sets` = the wet mass drops the last bit; `blow` = it is down, and the wall is laid. */
export const POUR = { bars: [0, 0.55], wet: [0.45, 1.02], drown: [0.72, 1.02], sets: [1.06, 1.2], blow: 1.2, dry: [1.25, 1.9], end: 1.9 } as const;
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

export class Pour {
  age = 0;
  /** Set once the wall has been laid as concrete. */
  laid = false;
  private readonly root = new THREE.Group();
  private readonly bars: THREE.Mesh;
  private readonly wet: THREE.Mesh;
  /** The wet concrete at rest, how long each of its points waits, and where it comes from. */
  private readonly rest: Float32Array;
  private readonly late: readonly number[];
  private readonly from: readonly number[];

  constructor(readonly x: number, readonly y: number, look: Parameters<typeof concrete.pour>[2], material: THREE.Material, scene: THREE.Object3D) {
    const shapes = concrete.pour(x, y, look);
    [this.bars, this.wet] = [shapes.bars, shapes.wet].map((s) => {
      const mesh = new THREE.Mesh(geometryOf(s), material);
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      this.root.add(mesh);
      return mesh;
    }) as [THREE.Mesh, THREE.Mesh];
    this.rest = Float32Array.from(shapes.wet.p);
    [this.late, this.from] = [shapes.late, shapes.from];
    scene.add(this.root);
    this.pose();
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
