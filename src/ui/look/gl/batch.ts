/**
 * One instanced batch = one draw call for every copy of a part (all monster bodies, all wall blocks ...). Only the used
 * range is sent to the graphics card. A batch that runs out of room grows instead of dropping copies.
 */
import * as THREE from 'three';
import { materials } from './materials';

const WHITE = new THREE.Color(1, 1, 1);

interface Range {
  start: number;
  count: number;
}

/** Marks the first `count` numbers of a buffer for upload; one range object per buffer is kept, so nothing is created per frame. */
export function uploadRange(attr: THREE.BufferAttribute, range: Range, count: number): void {
  range.start = 0;
  range.count = count;
  attr.updateRanges.length = 0;
  attr.updateRanges.push(range);
  attr.needsUpdate = true;
}

export interface BatchOptions {
  cast?: boolean;
  receive?: boolean;
  order?: number;
  layer?: number;
}

export class Batch {
  mesh: THREE.InstancedMesh;
  count = 0;
  private room: number;
  private readonly rangeM: Range = { start: 0, count: 0 };
  private readonly rangeC: Range = { start: 0, count: 0 };

  constructor(
    private readonly scene: THREE.Object3D,
    readonly name: string,
    private readonly geometry: THREE.BufferGeometry,
    private readonly material: THREE.Material,
    room: number,
    private readonly o: BatchOptions = {},
  ) {
    this.room = room;
    this.mesh = this.make(room);
  }

  private make(room: number): THREE.InstancedMesh {
    const { o } = this;
    const mesh = new THREE.InstancedMesh(this.geometry, this.material, room);
    mesh.name = this.name;
    // A copy may stand anywhere: the batch as a whole is never out of the picture.
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.castShadow = o.cast ?? false;
    if (o.cast) mesh.customDepthMaterial = materials().shade;
    mesh.receiveShadow = o.receive ?? true;
    mesh.renderOrder = o.order ?? 0;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.setColorAt(0, WHITE);
    mesh.instanceColor?.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    mesh.visible = false;
    this.scene.add(mesh);
    return mesh;
  }

  begin(): void {
    this.count = 0;
  }

  put(matrix: THREE.Matrix4, color: THREE.Color = WHITE): void {
    if (this.count >= this.room) this.grow();
    const { mesh, count } = this;
    // Not by the methods of three: they take any sort of list, and that is slow for the thousands of copies in a picture.
    const to = mesh.instanceMatrix.array as Float32Array;
    const from = matrix.elements;
    for (let i = 0, at = count * 16; i < 16; i++) to[at + i] = from[i] as number;
    if (mesh.instanceColor) {
      const colors = mesh.instanceColor.array as Float32Array;
      colors[count * 3] = color.r;
      colors[count * 3 + 1] = color.g;
      colors[count * 3 + 2] = color.b;
    }
    this.count++;
  }

  private grow(): void {
    const old = this.mesh;
    this.room *= 2;
    this.mesh = this.make(this.room);
    this.mesh.instanceMatrix.array.set(old.instanceMatrix.array);
    if (old.instanceColor) this.mesh.instanceColor?.array.set(old.instanceColor.array);
    this.scene.remove(old);
    old.dispose();
  }

  end(): void {
    const { mesh, count } = this;
    mesh.count = count;
    mesh.visible = count > 0;
    if (count === 0) return;
    uploadRange(mesh.instanceMatrix, this.rangeM, count * 16);
    if (mesh.instanceColor) uploadRange(mesh.instanceColor, this.rangeC, count * 3);
  }

  dispose(): void {
    this.scene.remove(this.mesh);
    this.mesh.dispose();
  }
}
