/**
 * Would this picture come out as the last one did? While the game is paused and the view stands, nothing in it changes,
 * and the page goes on showing the last picture by itself: the graphics card can rest while the player thinks.
 *
 * It does not guess from the game what might have changed. It looks at everything the card would be given: where each
 * thing is, its copies, its lists of corners, its material's numbers, the lamps and the camera. All of it is folded into
 * two numbers and compared with those of the last picture.
 */
import * as THREE from 'three';

type Numbers = Float32Array | Uint8Array | Uint16Array | Uint32Array | Int32Array | Float64Array | Uint8ClampedArray | Int8Array | Int16Array;

const one = new Float64Array(1);
const bits = new Int32Array(one.buffer);

export class Still {
  private a = 0;
  private b = 0;
  private lastA = 0;
  private lastB = 0;
  private known = false;
  private readonly words = new WeakMap<object, Int32Array>();

  /** The next picture has to be drawn, whatever it is: the last one is gone. */
  forget(): void {
    this.known = false;
  }

  /** `more` = numbers that are in no scene: those of the last passes. */
  same(scenes: readonly THREE.Object3D[], camera: THREE.OrthographicCamera, uniforms: Readonly<Record<string, THREE.IUniform>>, more: readonly number[]): boolean {
    this.a = 0x811c9dc5 | 0;
    this.b = 0x9e3779b9 | 0;
    for (const n of more) this.number(n);
    this.list(camera.matrixWorld.elements);
    this.list(camera.projectionMatrix.elements);
    this.table = null;
    this.uniforms(uniforms);
    for (const scene of scenes) {
      scene.updateMatrixWorld();
      scene.traverseVisible(this.object);
    }
    const same = this.known && this.a === this.lastA && this.b === this.lastB;
    this.lastA = this.a;
    this.lastB = this.b;
    this.known = true;
    return same;
  }

  private word(w: number): void {
    this.a = Math.imul(this.a ^ w, 0x01000193);
    this.b = Math.imul((this.b << 13) | (this.b >>> 19), 5) + (w ^ 0x5bd1e995) | 0;
  }

  private number(n: number): void {
    one[0] = n;
    this.word(bits[0] as number);
    this.word(bits[1] as number);
  }

  private list(ns: ArrayLike<number>): void {
    for (let i = 0; i < ns.length; i++) this.number(ns[i] as number);
  }

  /** The first `n` numbers of a long list, by their bits. */
  private long(ns: Numbers, n: number): void {
    if (ns.BYTES_PER_ELEMENT !== 4) return this.list(ns.subarray(0, n));
    let w = this.words.get(ns);
    if (!w) this.words.set(ns, (w = new Int32Array(ns.buffer, ns.byteOffset, ns.length)));
    const end = Math.min(n, w.length);
    for (let i = 0; i < end; i++) this.word(w[i] as number);
  }

  private readonly object = (o: THREE.Object3D): void => {
    this.word(o.id);
    this.list(o.matrixWorld.elements);
    const light = o as THREE.SpotLight;
    if (light.isLight) {
      this.list(light.color.toArray());
      for (const n of [light.intensity, light.distance ?? 0, light.angle ?? 0, light.penumbra ?? 0]) this.number(n);
      if ((light as THREE.Light).castShadow && light.target) this.list(light.target.matrixWorld.elements);
      const { groundColor } = o as THREE.HemisphereLight;
      if (groundColor) this.list(groundColor.toArray());
    }
    const mesh = o as THREE.InstancedMesh & { tex?: THREE.DataTexture };
    if (!mesh.geometry) return;
    this.table = mesh.tex ?? null;
    if (mesh.isInstancedMesh) {
      this.word(mesh.count);
      this.long(mesh.instanceMatrix.array as Numbers, mesh.count * 16);
      if (mesh.instanceColor) this.long(mesh.instanceColor.array as Numbers, mesh.count * 3);
      // Where the parts of the copies are (models/kit/rig.js): one row of the table for each.
      if (mesh.tex) this.long(mesh.tex.image.data as Float32Array, mesh.count * mesh.tex.image.width * 4);
    }
    this.geometry(mesh.geometry, mesh.isInstancedMesh ? mesh.count : Infinity);
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) this.material(m as THREE.Material);
  };

  private geometry(g: THREE.BufferGeometry, copies: number): void {
    this.word(g.id);
    this.word(g.drawRange.start);
    this.number(g.drawRange.count);
    const { instanceCount } = g as THREE.InstancedBufferGeometry;
    if (instanceCount !== undefined) this.number(instanceCount);
    if (g.index) this.word(g.index.version);
    for (const name of Object.keys(g.attributes)) {
      const at = g.attributes[name] as THREE.BufferAttribute;
      // Lists of copies are written anew for every picture, mostly with the same numbers.
      const n = Math.min(copies, instanceCount ?? copies);
      if ((at as THREE.InstancedBufferAttribute).isInstancedBufferAttribute && n < Infinity) this.long(at.array as Numbers, n * at.itemSize);
      else this.word(at.version ?? -1);
    }
  }

  private material(m: THREE.Material): void {
    this.word((m as unknown as { id: number }).id);
    this.word(m.version);
    this.number(m.opacity);
    const { color, uniforms } = m as THREE.ShaderMaterial & { color?: THREE.Color };
    if (color) this.list(color.toArray());
    if (uniforms) this.uniforms(uniforms);
  }

  /** The table of the copies' parts: its rows were looked at, and it is sent anew also when it holds what it held. */
  private table: THREE.Texture | null = null;
  private texture(t: THREE.Texture): void {
    this.word(t.id);
    if (t === this.table) return;
    this.word(t.version);
  }

  private uniforms(all: Readonly<Record<string, THREE.IUniform>>): void {
    for (const name in all) this.value((all[name] as THREE.IUniform).value);
  }

  private readonly room: number[] = [];
  private value(v: unknown): void {
    if (typeof v === 'number') this.number(v);
    else if (typeof v === 'boolean') this.word(v ? 1 : 0);
    else if (v === null || v === undefined) this.word(7);
    else if (Array.isArray(v)) for (const x of v) this.value(x);
    else if (ArrayBuffer.isView(v)) this.long(v as Numbers, (v as Numbers).length);
    else if ((v as THREE.Texture).isTexture) this.texture(v as THREE.Texture);
    else if ((v as THREE.Vector4).toArray) {
      this.room.length = 0;
      (v as THREE.Vector4).toArray(this.room);
      this.list(this.room);
    }
  }
}
