/**
 * Ruts: every track pod presses a pair of them into the ground. They are fixed to the world, so they fall behind as the
 * machine travels, whichever way, and weather away with distance. One mesh, drawn right after the ground and only
 * where the ground is seen: it darkens what is already there, so that nothing of it shows in the dark.
 *
 * The way the machine came is kept as a few bends, each with the places its pods had there; between two bends every pod
 * has drawn one straight strip.
 */
import * as THREE from 'three';
import { GROUND_Y, POD } from './dims';
import { GROUND_MARK } from './ground';

const LEN = 15, HALF = POD.wid / 2 + 0.2;
/** Strips that can be drawn at once: pods times straight stretches. */
const STRIPS = 16 * 14;
/** Two pods closer together than this, across the way, run in one rut. */
const SAME = 0.35;

interface Place {
  x: number;
  z: number;
}
/** Where the machine was: tiles it had driven by then, and where its pods stood on the ground. */
interface Bend {
  gone: number;
  pods: Place[];
}
/** One strip: from `a`, the older end, to `b`, half as wide as `HALF` says; `age` = tiles driven since, at `b`; `gone` = tiles driven by then. */
export interface Rut {
  a: Place;
  b: Place;
  age: number;
  gone: number;
}

/**
 * The strips to draw. Where one pod runs behind another they share a rut: what lies between the two is fresh, and the one
 * behind has the rest, or the ground would be darkened twice.
 */
export function rutsOf(bends: readonly Bend[], length = LEN): Rut[] {
  const out: Rut[] = [];
  const now = bends[bends.length - 1]?.gone ?? 0;
  for (let k = bends.length - 1; k > 0; k--) {
    const [from, to] = [bends[k - 1] as Bend, bends[k] as Bend];
    const since = now - to.gone;
    if (since >= length) break;
    to.pods.forEach((end, i) => {
      const start = from.pods[i] as Place;
      const far = Math.hypot(end.x - start.x, end.z - start.z);
      if (far < 0.02) return;
      const [ux, uz] = [(end.x - start.x) / far, (end.z - start.z) / far];
      // The nearest pod that comes along behind this one, in its rut.
      let next = Infinity;
      to.pods.forEach((p, j) => {
        const [dx, dz] = [end.x - p.x, end.z - p.z];
        const back = dx * ux + dz * uz;
        if (j !== i && back > 0.5 && back < next && Math.abs(dx * uz - dz * ux) < SAME) next = back;
      });
      const led = next < Infinity;
      const age = since - (led ? next : 0);
      const long = Math.min(far, led ? next : length - since);
      out.push({ a: { x: end.x - ux * long, z: end.z - uz * long }, b: end, age, gone: to.gone });
    });
  }
  return out;
}

export class Ruts {
  readonly mesh: THREE.Mesh;
  private readonly material: THREE.ShaderMaterial;
  private readonly at = new THREE.BufferAttribute(new Float32Array(STRIPS * 4 * 3), 3).setUsage(THREE.DynamicDrawUsage);
  private readonly uv = new THREE.BufferAttribute(new Float32Array(STRIPS * 4 * 4), 4).setUsage(THREE.DynamicDrawUsage);
  private bends: Bend[] = [];

  constructor(private readonly scene: THREE.Scene) {
    this.material = new THREE.ShaderMaterial({
      name: 'ruts',
      uniforms: { uOff: { value: new THREE.Vector2() } },
      vertexShader: /* glsl */ `
        attribute vec4 aUv; // across (tiles from the pod's middle), along (tiles driven since), tiles driven by then
        uniform vec2 uOff;
        varying vec3 vUv; varying vec2 vW;
        void main() {
          vUv = aUv.xyz;
          vW = position.xz + uOff; // fixed to the world
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vUv; varying vec2 vW;
        // whole numbers: the same at any distance from where the run began, on either side of it
        float hash(ivec2 p) { uint h = uint(p.x) * 374761393u + uint(p.y) * 668265263u; h = (h ^ (h >> 13)) * 1274126177u; return float((h ^ (h >> 16)) & 65535u) / 65535.0; }
        float noise(vec2 p) {
          vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f);
          ivec2 c = ivec2(i);
          return mix(mix(hash(c), hash(c + ivec2(1, 0)), f.x), mix(hash(c + ivec2(0, 1)), hash(c + ivec2(1, 1)), f.x), f.y);
        }
        void main() {
          vec2 w = vW;
          float u = abs(vUv.x) + (noise(w * 2.3) - 0.5) * 0.035;
          // two troughs, one per belt, with soft shoulders
          float trough = smoothstep(${(POD.wid / 2 + 0.02).toFixed(3)}, ${(POD.wid / 2 - 0.05).toFixed(3)}, u) * smoothstep(0.16, 0.23, u);
          // the prints of the plates, across the trough
          float s = vUv.z / 0.37;
          float lug = smoothstep(0.3, 0.46, abs(fract(s + (noise(w * 1.7) - 0.5) * 0.3) - 0.5));
          // the loose dirt pushed up beside each trough is a little lighter
          float berm = smoothstep(0.1, 0.05, abs(u - ${(POD.wid / 2 + 0.07).toFixed(3)})) + 0.6 * smoothstep(0.08, 0.03, abs(u - 0.1));
          // weathering: old ruts break up and fade
          float age = max(vUv.y, 0.0) / ${LEN.toFixed(1)};
          float n = noise(w * 0.9) * 0.6 + noise(w * 3.1) * 0.4;
          float keep = 1.0 - smoothstep(0.0, 1.0, age + (n - 0.5) * 0.5 * smoothstep(0.0, 0.3, age));
          float dark = trough * (0.25 + 0.07 * lug) * keep;
          gl_FragColor = vec4(vec3(1.0 - dark + berm * 0.07 * keep), 1.0);
        }`,
      depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor,
      stencilWrite: true, stencilFunc: THREE.EqualStencilFunc, stencilRef: GROUND_MARK,
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', this.at);
    g.setAttribute('aUv', this.uv);
    const idx: number[] = [];
    for (let i = 0; i < STRIPS; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    g.setIndex(idx);
    g.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.name = 'ruts';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2.4;
    scene.add(this.mesh);
  }

  /** In the light version there is no mark: the ruts must keep below what stands on the ground, but not below the ground's own steps. */
  behind(): void {
    Object.assign(this.material, { stencilWrite: false, depthTest: true, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -20000 });
  }

  /** The machine has come here along `course`, for all one knows: nothing of an earlier way is left. */
  forget(): void {
    this.bends = [];
  }

  /** `pods` = where they are now, `driven` = where the machine is, `course` = the way it goes or came. */
  update(pods: readonly Place[], driven: { x: number; y: number; gone: number }, course: { dx: number; dy: number }, lift: number): void {
    this.mesh.position.y = -lift;
    const { bends } = this;
    const here: Bend = { gone: driven.gone, pods: pods.map((p) => ({ x: p.x + driven.x, z: p.z + driven.y })) };
    if (bends.length < 2 || bends[0]?.pods.length !== pods.length) {
      const k = (LEN + 30) / (Math.hypot(course.dx, course.dy) || 1);
      this.bends = [{ gone: here.gone - LEN - 30, pods: here.pods.map((p) => ({ x: p.x - course.dx * k, z: p.z - course.dy * k })) }, here];
    } else {
      const last = bends[bends.length - 1] as Bend;
      const before = bends[bends.length - 2] as Bend;
      if (last.pods.every((p, i) => Math.abs(p.x - (here.pods[i] as Place).x) + Math.abs(p.z - (here.pods[i] as Place).z) < 1e-4)) {
        if (this.drawn) return;
      } else if (straight(before, last, here)) bends[bends.length - 1] = here;
      else bends.push(here);
      while (bends.length > 2 && here.gone - (bends[1] as Bend).gone > LEN) bends.shift();
    }
    this.write(driven);
  }

  private drawn = false;
  private write(driven: { x: number; y: number }): void {
    const { at, uv } = this;
    const y = GROUND_Y + 0.012;
    const all = rutsOf(this.bends).slice(0, STRIPS);
    all.forEach(({ a, b, age, gone }, i) => {
      const long = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const [px, pz] = [((b.z - a.z) / long) * HALF, (-(b.x - a.x) / long) * HALF];
      ([[b, 1, 0], [b, -1, 0], [a, -1, long], [a, 1, long]] as const).forEach(([p, side, back], k) => {
        at.setXYZ(i * 4 + k, p.x - driven.x + px * side, y, p.z - driven.y + pz * side);
        // Far out the prints of the plates need small numbers: they come again every 37 tiles.
        uv.setXYZW(i * 4 + k, HALF * side, age + back, (gone % 37) - back, 0);
      });
    });
    at.needsUpdate = uv.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, all.length * 6);
    (this.material.uniforms.uOff as THREE.IUniform<THREE.Vector2>).value.set(driven.x, driven.y);
    this.drawn = true;
  }

  dispose(): void {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}

/** Does the way from `a` over `b` to `c` go on without a bend, for every pod? A stretch too short to tell counts as straight. */
function straight(a: Bend, b: Bend, c: Bend): boolean {
  return b.pods.every((p, i) => {
    const [q, r] = [a.pods[i] as Place, c.pods[i] as Place];
    const [x, z] = [p.x - q.x, p.z - q.z];
    const [u, v] = [r.x - p.x, r.z - p.z];
    const [long, more] = [Math.hypot(x, z), Math.hypot(u, v)];
    return long < 0.3 || more < 1e-4 || (Math.abs(x * v - z * u) < 0.05 * long * more && x * u + z * v > 0);
  });
}
