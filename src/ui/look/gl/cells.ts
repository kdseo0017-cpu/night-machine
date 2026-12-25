/**
 * A large still mesh of which only the part in view is drawn. The triangles are sorted into square
 * cells; whenever the view reaches other cells, a new list of triangles is written, and the graphics card never hears of
 * the rest. One draw call, as before, and in the order of the mesh: where two triangles lie equally high, it decides.
 */
import * as THREE from 'three';

interface Cell {
  at: number;
  seen: boolean;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

/** Side of a cell in tiles. [Claude, for testing] */
const SIDE = 4;

export class Cells {
  private readonly cells: Cell[] = [];
  /** Every triangle: its corners, and its cell. */
  private readonly all: Uint32Array;
  private readonly cellOf: Uint16Array;
  private readonly index: THREE.BufferAttribute;
  private shown = false;

  /** `copies` = where the mesh is laid again, all as one: the list of its vertices is written out for each. */
  constructor(readonly geometry: THREE.BufferGeometry, copies: readonly { x: number; z: number }[] = [{ x: 0, z: 0 }]) {
    const at = geometry.getAttribute('position') as THREE.BufferAttribute;
    const old = geometry.getIndex() as THREE.BufferAttribute;
    const points = at.count;
    const byKey = new Map<string, Cell>();
    this.all = new Uint32Array(old.count * copies.length);
    this.cellOf = new Uint16Array(this.all.length / 3);
    let n = 0;
    copies.forEach((c, k) => {
      for (let i = 0; i < old.count; i += 3) {
        const v = [old.getX(i), old.getX(i + 1), old.getX(i + 2)] as const;
        const xs = v.map((p) => at.getX(p) + c.x);
        const zs = v.map((p) => at.getZ(p) + c.z);
        const key = [xs, zs].map((q) => Math.floor(((q[0] as number) + (q[1] as number) + (q[2] as number)) / 3 / SIDE)).join();
        let cell = byKey.get(key);
        if (!cell) {
          byKey.set(key, (cell = { at: this.cells.length, seen: false, x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity }));
          this.cells.push(cell);
        }
        this.cellOf[n / 3] = cell.at;
        for (const p of v) this.all[n++] = p + k * points;
        cell.x0 = Math.min(cell.x0, ...xs);
        cell.x1 = Math.max(cell.x1, ...xs);
        cell.z0 = Math.min(cell.z0, ...zs);
        cell.z1 = Math.max(cell.z1, ...zs);
      }
    });
    for (const name of Object.keys(geometry.attributes)) {
      const a = geometry.getAttribute(name) as THREE.BufferAttribute;
      const size = a.itemSize;
      const all = new Float32Array(a.array.length * copies.length);
      copies.forEach((c, k) => {
        all.set(a.array, k * a.array.length);
        if (name !== 'position') return;
        for (let i = k * points; i < (k + 1) * points; i++) {
          all[i * size] = (all[i * size] as number) + c.x;
          all[i * size + 2] = (all[i * size + 2] as number) + c.z;
        }
      });
      geometry.setAttribute(name, new THREE.BufferAttribute(all, size));
    }
    this.index = new THREE.BufferAttribute(new Uint32Array(this.all.length), 1).setUsage(THREE.DynamicDrawUsage);
    geometry.setIndex(this.index);
    geometry.setDrawRange(0, 0);
  }

  /** What lies in this rectangle is drawn from now on. In the mesh's own measures. */
  view(x0: number, x1: number, z0: number, z1: number): void {
    let other = !this.shown;
    for (const c of this.cells) {
      const seen = c.x1 > x0 && c.x0 < x1 && c.z1 > z0 && c.z0 < z1;
      if (seen !== c.seen) other = true;
      c.seen = seen;
    }
    if (!other) return;
    this.shown = true;
    const { all, cellOf } = this;
    const seen = Uint8Array.from(this.cells, (c) => (c.seen ? 1 : 0));
    const list = this.index.array;
    let n = 0;
    for (let i = 0, t = 0; t < cellOf.length; i += 3, t++) {
      if (seen[cellOf[t] as number] === 0) continue;
      list[n++] = all[i] as number;
      list[n++] = all[i + 1] as number;
      list[n++] = all[i + 2] as number;
    }
    this.index.clearUpdateRanges();
    this.index.addUpdateRange(0, n);
    this.index.needsUpdate = true;
    this.geometry.setDrawRange(0, n);
  }
}
