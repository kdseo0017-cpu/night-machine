/**
 * A large still mesh of which only the part in view is drawn, for the light picture. The triangles are sorted into square
 * cells; whenever the view reaches other cells, a new list of triangles is written, and the graphics card never hears of
 * the rest. One draw call, as before.
 */
import * as THREE from 'three';

interface Cell {
  /** Where its triangles begin in the sorted list, and how many numbers they take. */
  from: number;
  count: number;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

/** Side of a cell in tiles. [Claude, for testing] */
const SIDE = 4;

export class Cells {
  private readonly cells: Cell[] = [];
  private readonly sorted: Uint32Array;
  private readonly index: THREE.BufferAttribute;
  private shown = '';

  /** `copies` = where the mesh is laid again, all as one: the list of its vertices is written out for each. */
  constructor(readonly geometry: THREE.BufferGeometry, copies: readonly { x: number; z: number }[] = [{ x: 0, z: 0 }]) {
    const at = geometry.getAttribute('position') as THREE.BufferAttribute;
    const old = geometry.getIndex() as THREE.BufferAttribute;
    const points = at.count;
    const byCell = new Map<string, { cell: Cell; list: number[] }>();
    copies.forEach((c, k) => {
      for (let i = 0; i < old.count; i += 3) {
        const v = [old.getX(i), old.getX(i + 1), old.getX(i + 2)] as const;
        const xs = v.map((p) => at.getX(p) + c.x);
        const zs = v.map((p) => at.getZ(p) + c.z);
        const key = [xs, zs].map((q) => Math.floor(((q[0] as number) + (q[1] as number) + (q[2] as number)) / 3 / SIDE)).join();
        let into = byCell.get(key);
        if (!into) byCell.set(key, (into = { cell: { from: 0, count: 0, x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity }, list: [] }));
        for (const p of v) into.list.push(p + k * points);
        const { cell } = into;
        cell.x0 = Math.min(cell.x0, ...xs);
        cell.x1 = Math.max(cell.x1, ...xs);
        cell.z0 = Math.min(cell.z0, ...zs);
        cell.z1 = Math.max(cell.z1, ...zs);
      }
    });
    this.sorted = new Uint32Array(old.count * copies.length);
    let n = 0;
    for (const { cell, list } of byCell.values()) {
      this.sorted.set(list, n);
      cell.from = n;
      cell.count = list.length;
      n += list.length;
      this.cells.push(cell);
    }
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
    this.index = new THREE.BufferAttribute(new Uint32Array(this.sorted.length), 1).setUsage(THREE.DynamicDrawUsage);
    geometry.setIndex(this.index);
    geometry.setDrawRange(0, 0);
  }

  /** What lies in this rectangle is drawn from now on. In the mesh's own measures. */
  view(x0: number, x1: number, z0: number, z1: number): void {
    const seen = this.cells.filter((c) => c.x1 > x0 && c.x0 < x1 && c.z1 > z0 && c.z0 < z1);
    const key = seen.map((c) => c.from).join();
    if (key === this.shown) return;
    this.shown = key;
    let n = 0;
    for (const c of seen) {
      this.index.array.set(this.sorted.subarray(c.from, c.from + c.count), n);
      n += c.count;
    }
    this.index.clearUpdateRanges();
    this.index.addUpdateRange(0, n);
    this.index.needsUpdate = true;
    this.geometry.setDrawRange(0, n);
  }
}
