/**
 * Draws many copies of the kit's things in few draw calls. Each shape is built once and posed again for every copy; what
 * a pose has made of its parts is written into batches, one per part shape. So a kit module stays a plain little model,
 * and two hundred monsters are still only a handful of draw calls.
 */
import * as THREE from 'three';
import { Batch } from './gl/batch';
import { lit } from './gl/lit';
import type { KitModule, KitOptions, KitState } from './kit/types';

interface Template {
  object: THREE.Object3D;
  module: KitModule;
}

const WHITE = new THREE.Color(1, 1, 1);
const _tint = new THREE.Color();

export class Stamper {
  private readonly templates = new Map<KitModule, Map<number, Template>>();
  private readonly batches = new Map<string, Batch>();
  private readonly of = new Map<THREE.Mesh, Batch>();
  /** Geometries and materials of its own, to be given back. */
  private readonly geometries = new Set<THREE.BufferGeometry>();

  /** `hologram` = draws everything in this material instead of its own, without what glows. */
  constructor(
    private readonly scene: THREE.Object3D,
    private readonly hologram: THREE.Material | null = null,
  ) {}

  begin(): void {
    for (const b of this.batches.values()) b.begin();
  }

  end(): void {
    for (const b of this.batches.values()) b.end();
  }

  /** The shape itself, built when it is first asked for. */
  shape(module: KitModule, o: KitOptions): THREE.Object3D {
    let shapes = this.templates.get(module);
    if (!shapes) this.templates.set(module, (shapes = new Map()));
    const variant = o.variant % (module.variants ?? 1);
    const stage = module.breaks ? o.stage : 0;
    const code = ((o.w * 16 + o.h) * 8 + stage) * 64 + variant;
    let t = shapes.get(code);
    if (!t) {
      const object = module.build({ w: o.w, h: o.h, stage, variant });
      object.matrixAutoUpdate = true;
      t = { object, module };
      shapes.set(code, t);
      object.traverse((x) => {
        if (x instanceof THREE.Mesh && !(this.hologram && x.material instanceof THREE.MeshBasicMaterial)) this.of.set(x, this.batchOf(x));
      });
    }
    return t.object;
  }

  /** Poses a shape and draws it with its origin at (x, y, z), turned by `yaw` from +x toward +z. */
  put(module: KitModule, o: KitOptions, x: number, y: number, z: number, yaw: number, state: KitState, time: number, tint: THREE.Color = WHITE): THREE.Object3D {
    const object = this.shape(module, o);
    object.position.set(x, y, z);
    object.rotation.set(0, -yaw, 0);
    module.pose(object, state, time);
    object.updateMatrixWorld(true);
    this.emit(object, tint);
    return object;
  }

  /** Draws a shape where `at` puts it: a piece in an otter's arms. */
  putAt(module: KitModule, o: KitOptions, at: THREE.Matrix4, state: KitState, time: number): void {
    const object = this.shape(module, o);
    module.pose(object, state, time);
    object.updateMatrixWorld(true);
    object.traverseVisible((x) => {
      if (!(x instanceof THREE.Mesh)) return;
      _m.multiplyMatrices(at, x.matrixWorld);
      this.of.get(x)?.put(_m, (x.userData.tint as THREE.Color | undefined) ?? WHITE);
    });
  }

  private emit(o: THREE.Object3D, tint: THREE.Color): void {
    if (!o.visible) return;
    const batch = this.of.get(o as THREE.Mesh);
    if (batch) {
      const own = this.hologram ? undefined : (o.userData.tint as THREE.Color | undefined);
      // What glows by itself takes no colour from outside.
      if ((o as THREE.Mesh).material instanceof THREE.MeshBasicMaterial) batch.put(o.matrixWorld, own ?? WHITE);
      else batch.put(o.matrixWorld, own ? _tint.copy(own).multiply(tint) : tint);
    }
    for (const c of o.children) this.emit(c, tint);
  }

  private batchOf(mesh: THREE.Mesh): Batch {
    const geometry = mesh.geometry;
    const material = this.hologram ?? (mesh.material as THREE.Material);
    // A model from elsewhere may bring plain materials: they get this renderer's light.
    if (material instanceof THREE.MeshStandardMaterial && !material.userData.lit) lit(material, { vmat: geometry.hasAttribute('aMat') });
    const key = `${geometry.uuid} ${material.uuid} ${mesh.castShadow}`;
    let b = this.batches.get(key);
    if (!b) {
      const glows = !(material instanceof THREE.MeshStandardMaterial);
      b = new Batch(this.scene, mesh.name || 'part', geometry, material, 32, { cast: mesh.castShadow && !this.hologram, receive: !glows, order: this.hologram ? 12 : glows ? 2 : 0 });
      this.batches.set(key, b);
      this.geometries.add(geometry);
    }
    return b;
  }

  dispose(): void {
    for (const b of this.batches.values()) b.dispose();
    for (const g of this.geometries) g.dispose();
    this.batches.clear();
    this.templates.clear();
    this.of.clear();
    this.geometries.clear();
  }
}
const _m = new THREE.Matrix4();
