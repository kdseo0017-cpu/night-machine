/**
 * Draws many copies of the kit's things in few draw calls. A model from ../models draws all its copies at once. A plain
 * shape is built once and posed again for every copy; what the pose has made of its parts is written into batches, one
 * per part shape.
 */
import * as THREE from 'three';
import { Batch } from './gl/batch';
import { lit } from './gl/lit';
import { dye } from './scheme';
import type { KitModule, KitOptions, KitShape, KitState, KitThing } from './kit/types';
import { kitMaterial, RigSet, type Model, type Rig, type RigUniforms, type Words } from './models';

/** A model in use, and the rig that was posed last. */
interface Copies {
  object: Rig | RigSet;
  last: Rig | null;
}

const WHITE = new THREE.Color(1, 1, 1);
const _tint = new THREE.Color();

export const litRig = (rig: RigUniforms, { shard = false, hot = false, keep = 1, ruins = 0, edge = false, rock }: Pick<KitThing, 'shard' | 'hot' | 'keep' | 'ruins' | 'edge' | 'rock'> = {}): THREE.Material => lit(new THREE.MeshStandardMaterial({ name: 'model', vertexColors: true, roughness: 0.6, metalness: 0 }), { shard, hot, keep, ruins, edge, rock, rig: { ...rig } });

/** Builds a model with this renderer's light, or with a material of the caller's. */
export function buildModel<T>(build: () => T, material: (rig: RigUniforms) => THREE.Material = (rig) => litRig(rig)): T {
  kitMaterial.make = material;
  return build();
}

export class Stamper {
  private readonly shapes = new Map<KitShape, Map<number, THREE.Object3D>>();
  private readonly models = new Map<Model, Copies>();
  private readonly batches = new Map<string, Batch>();
  private readonly of = new Map<THREE.Mesh, Batch>();
  /** Geometries of its own, to be given back. */
  private readonly geometries = new Set<THREE.BufferGeometry>();
  private readonly plain: THREE.Material | null;

  /** `hologram` = makes the material that everything is drawn in instead of its own; the tint is then its colour, unless it is `coloured`: then a thing keeps its own. */
  constructor(
    private readonly scene: THREE.Object3D,
    private readonly hologram: ((rig?: RigUniforms) => THREE.Material) | null = null,
    private readonly coloured = hologram === null,
  ) {
    this.plain = hologram ? hologram() : null;
  }

  /** Builds these models before they are needed: a raid must not begin with a hitch. */
  prepare(things: readonly KitModule[]): void {
    for (const t of things) if ('model' in t) this.copies(t);
  }

  begin(): void {
    for (const b of this.batches.values()) b.begin();
    for (const m of this.models.values()) m.object.begin();
  }

  end(): void {
    for (const b of this.batches.values()) b.end();
    for (const m of this.models.values()) m.object.end();
  }

  /** Draws a thing with its origin at (x, y, z), turned by `yaw` from +x toward +z. What hangs on another thing may lean as well. */
  put(module: KitModule, o: KitOptions, x: number, y: number, z: number, yaw: number, state: KitState, time: number, tint: THREE.Color = WHITE, size = 1, pitch = 0, roll = 0): void {
    if ('model' in module) return this.model(module, o, { x, y, z, yaw: -yaw, face: yaw, aim: yaw, scale: size, pitch, roll }, state, time, tint);
    const object = this.shape(module, o);
    object.position.set(x, y, z);
    object.rotation.set(0, -yaw, 0);
    object.scale.setScalar(size);
    module.pose?.(object, state, time);
    object.updateMatrixWorld(true);
    this.emit(object, tint);
  }

  private model(thing: KitThing, o: KitOptions, words: Words, state: KitState, time: number, tint: THREE.Color): void {
    const copies = this.copies(thing);
    thing.say(state, words, o);
    thing.model.pose(copies.object, words, time);
    const rig = copies.last;
    if (!rig) return;
    thing.posed?.(rig, state);
    if (!this.coloured) this.dye(rig, tint);
  }

  /** The rig of a model with the copy that was drawn last still in it: what that one holds needs to know where its parts are. */
  last(module: KitModule): Rig | null {
    return ('model' in module && this.models.get(module.model)?.last) || null;
  }

  /** Gives the copy that was posed last one colour all over. */
  private dye(rig: Rig, color: THREE.Color): void {
    const first = (rig.at * rig.width + rig.uniforms.uRigAt.value.y) * 4;
    for (let t = 0; t < rig.tints; t++) color.toArray(rig.data, first + t * 4);
    rig.tex.needsUpdate = true;
  }

  private copies(thing: KitThing): Copies {
    let c = this.models.get(thing.model);
    if (c) return c;
    const object = buildModel(() => thing.model.build(), this.hologram ?? ((rig) => litRig(rig, thing)));
    const made: Copies = { object, last: object instanceof RigSet ? null : object };
    c = made;
    const rigs = object instanceof RigSet ? Object.values(object.rigs) : [object];
    for (const rig of rigs) {
      thing.made?.(rig);
      if (this.coloured && !thing.painted) dye(rig.name, rig.geometry);
      if (!this.hologram) continue;
      rig.castShadow = rig.receiveShadow = false;
      rig.renderOrder = 12;
    }
    if (object instanceof RigSet) {
      const put = object.put.bind(object);
      object.put = (key, s) => (made.last = put(key, s));
    }
    this.models.set(thing.model, made);
    this.scene.add(object);
    object.begin();
    return made;
  }

  /** The shape itself, built when it is first asked for. */
  private shape(module: KitShape, o: KitOptions): THREE.Object3D {
    let shapes = this.shapes.get(module);
    if (!shapes) this.shapes.set(module, (shapes = new Map()));
    const variant = o.variant % (module.variants ?? 1);
    const code = (o.w * 16 + o.h) * 64 + variant;
    let object = shapes.get(code);
    if (!object) {
      object = module.build({ w: o.w, h: o.h, stage: 0, variant });
      shapes.set(code, object);
      object.traverse((x) => {
        if (x instanceof THREE.Mesh && (this.coloured || !(x.material instanceof THREE.MeshBasicMaterial))) this.of.set(x, this.batchOf(x));
      });
    }
    return object;
  }

  private emit(o: THREE.Object3D, tint: THREE.Color): void {
    if (!o.visible) return;
    const batch = this.of.get(o as THREE.Mesh);
    if (batch) {
      const own = this.coloured ? (o.userData.tint as THREE.Color | undefined) : undefined;
      // What glows by itself takes no colour from outside.
      if ((o as THREE.Mesh).material instanceof THREE.MeshBasicMaterial) batch.put(o.matrixWorld, own ?? WHITE);
      else batch.put(o.matrixWorld, own ? _tint.copy(own).multiply(tint) : tint);
    }
    for (const c of o.children) this.emit(c, tint);
  }

  private batchOf(mesh: THREE.Mesh): Batch {
    const geometry = mesh.geometry;
    const material = this.plain ?? (mesh.material as THREE.Material);
    // A shape may bring plain materials: they get this renderer's light.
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
    for (const m of this.models.values()) {
      m.object.removeFromParent();
      m.object.dispose();
    }
    this.plain?.dispose();
    this.batches.clear();
    this.shapes.clear();
    this.models.clear();
    this.of.clear();
    this.geometries.clear();
  }
}
