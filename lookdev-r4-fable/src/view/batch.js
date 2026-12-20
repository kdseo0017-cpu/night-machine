// One instanced batch = one draw call for every copy of a part (all monster bodies, all tread plates ...).
// Round 3 re-sent every batch's whole buffer every frame; here
//   - only the used range is uploaded (addUpdateRange), and
//   - a batch whose contents did not change is not touched at all (same()).
// A batch that runs out of room grows (and says so) instead of silently dropping instances.
import * as THREE from 'three';

const WHITE = new THREE.Color(1, 1, 1);

/**
 * Mark the first `count` numbers of a buffer for upload. three.js' own addUpdateRange() makes a new object per
 * call; here one range object per buffer is kept and handed over again, so nothing is created per frame.
 */
export function uploadRange(attr, range, count) {
  range.start = 0;
  range.count = count;
  attr.updateRanges.length = 0;
  attr.updateRanges.push(range);
  attr.needsUpdate = true;
}

export class Batch {
  constructor(scene, name, geometry, material, cap, { cast = false, receive = true, color = true, order = 0 } = {}) {
    this.scene = scene;
    this.name = name;
    this.opts = { cast, receive, color, order };
    this.geometry = geometry;
    this.material = material;
    this.n = 0;
    this.key = null;
    this.rangeM = { start: 0, count: 0 };
    this.rangeC = { start: 0, count: 0 };
    this.make(cap);
  }

  make(cap) {
    const old = this.mesh;
    const mesh = new THREE.InstancedMesh(this.geometry, this.material, cap);
    mesh.name = this.name;
    mesh.frustumCulled = false;
    mesh.castShadow = this.opts.cast;
    mesh.receiveShadow = this.opts.receive;
    mesh.renderOrder = this.opts.order;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (this.opts.color) { mesh.setColorAt(0, WHITE); mesh.instanceColor.setUsage(THREE.DynamicDrawUsage); }
    if (old) {
      mesh.instanceMatrix.array.set(old.instanceMatrix.array);
      if (this.opts.color) mesh.instanceColor.array.set(old.instanceColor.array);
      this.scene.remove(old);
      old.dispose();
    }
    mesh.count = this.n;
    this.cap = cap;
    this.mesh = mesh;
    this.scene.add(mesh);
  }

  /** True when the batch was last filled for the same key: the caller can skip refilling it. */
  same(key) {
    if (key === this.key) return true;
    this.key = key;
    return false;
  }

  begin() { this.n = 0; }

  put(matrix, color = WHITE) {
    if (this.n >= this.cap) {
      this.make(this.cap * 2);
      const msg = `batch "${this.name}" was full and grew to ${this.cap} instances`;
      Batch.warnings.push(msg);
      console.warn(`[lookdev] ${msg}`);
    }
    matrix.toArray(this.mesh.instanceMatrix.array, this.n * 16);
    if (this.opts.color) { const a = this.mesh.instanceColor.array, i = this.n * 3; a[i] = color.r; a[i + 1] = color.g; a[i + 2] = color.b; }
    this.n++;
  }

  end() {
    const m = this.mesh;
    m.count = this.n;
    if (!this.n) return;
    uploadRange(m.instanceMatrix, this.rangeM, this.n * 16);
    if (this.opts.color) uploadRange(m.instanceColor, this.rangeC, this.n * 3);
  }
}
Batch.warnings = [];
