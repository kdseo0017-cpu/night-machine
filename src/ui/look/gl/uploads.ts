/**
 * three.js sends every list of numbers of a shader to the graphics card again for every material of every picture, even
 * when nothing in it has changed. The lists that all surfaces share (lamps, flashes, searchlights, the outline of the
 * hull; lit.ts) are the longest, and most of them stay as they are for many pictures. Here each is sent to a shader
 * only when it is new to it.
 */
import type * as THREE from 'three';

type List = readonly (number | { toArray(into: number[], at: number): unknown })[];
interface Watched {
  readonly value: List;
  readonly last: number[];
  readonly now: number[];
  version: number;
}
/** What three.js keeps for one list of a shader. */
interface Slot {
  id: string;
  sent?: number;
  setValue(gl: unknown, value: unknown, textures: unknown): void;
}

const flat = (value: List, into: number[]): void => {
  into.length = 0;
  for (const v of value) {
    if (typeof v === 'number') into.push(v);
    else v.toArray(into, into.length);
  }
};

export class Uploads {
  private readonly lists = new Map<string, Watched>();
  private readonly known = new WeakSet<object>();

  /** `shared` = the uniforms that all shaders share; only its lists are watched. */
  constructor(shared: Readonly<Record<string, { value: unknown }>>) {
    for (const [id, { value }] of Object.entries(shared)) if (Array.isArray(value)) this.lists.set(id, { value: value as List, last: [], now: [], version: 0 });
  }

  /** Before a picture, when all lists are written: which of them are new? */
  look(): void {
    for (const w of this.lists.values()) {
      flat(w.value, w.now);
      if (w.now.length === w.last.length && w.now.every((n, i) => n === w.last[i])) continue;
      for (let i = 0; i < w.now.length; i++) w.last[i] = w.now[i] as number;
      w.version++;
    }
  }

  /** After a picture: shaders that were used for the first time get the short way from now on. */
  teach(renderer: THREE.WebGLRenderer): void {
    for (const program of renderer.info.programs ?? []) {
      if (this.known.has(program)) continue;
      const uniforms = program.getUniforms() as unknown as { seq: Slot[] };
      this.known.add(program);
      for (const slot of uniforms.seq) {
        const w = this.lists.get(slot.id);
        if (!w) continue;
        const send = slot.setValue;
        slot.setValue = (gl, value, textures) => {
          if (value === w.value && slot.sent === w.version) return;
          slot.sent = value === w.value ? w.version : -1;
          send.call(slot, gl, value, textures);
        };
      }
    }
  }
}
