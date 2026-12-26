/**
 * Burning fuel, drawn from two small bakes of a real gas flow (tools/bake-fire.cpp): the jet of a flame projector, and a fire
 * that stands on the ground or on a monster. Each kind is one draw call, however many of them burn.
 *
 *   jets    a strip from the nozzle outward. What left the nozzle a moment ago flies the way the nozzle looked then: a
 *           strip that is swung round bends like the water from a hose.
 *   fires   upright pictures of one tile and a half, each at its own moment of the same loop.
 *
 * Fire is light: it is added, and what its soot covers is dark. Between two baked moments every pixel is carried along by
 * the baked motion. Nothing of it hangs over the rooms.
 */
import * as THREE from 'three';
import type { Bake } from './baked';
import { HEAT } from './clouds';
import { HULL_PARS, sharedUniforms } from './lit';

/** Bends of a jet: the way the nozzle looked while the fuel that is now so far out left it, at this many places along it. */
export const BENDS = 8;
const STRIPS = 20;
/** The colour of the smoke, how far it hides what is behind it, and how much denser it is than it was computed: it must be seen on pale sand. [Claude, for testing] */
const SMOKE = { color: [0.075, 0.07, 0.066], thick: 0.92, dense: 2.2 };

const READ = /* glsl */ `
  precision highp sampler2DArray;
  uniform sampler2DArray tA; uniform sampler2DArray tAux;
  uniform vec3 uSoot;
  ${HULL_PARS}
  ${HEAT}
  vec2 nmMove(vec2 e) { vec2 v = e * 2.0 - 1.0; return v * abs(v) * 30.0; }
  // one moment of the bake, carried on by dt: smoke lit from above, coverage, fire, temperature
  vec4 nmMoment(vec2 uv, float layer, float dt, vec2 size) {
    uv -= nmMove(texture(tAux, vec3(uv, layer)).xy) * dt / size;
    vec3 a = texture(tA, vec3(uv, layer)).rgb;
    vec2 e = step(vec2(0.0), uv) * step(uv, vec2(1.0));
    return vec4(a.r * a.r, a.g, (exp2(a.b * 8.588715) - 1.0) / 6.0, texture(tAux, vec3(uv, layer)).z * 1.25) * vec4(vec3(e.x * e.y), 1.0);
  }
  vec4 nmBetween(vec2 uv, vec2 layers, float f, float dt, vec2 size) {
    vec4 a = nmMoment(uv, layers.x, f * dt, size), b = nmMoment(uv, layers.y, (f - 1.0) * dt, size);
    float fire = mix(a.z, b.z, f);
    return vec4(mix(a.xyz, b.xyz, f), mix(a.w * a.z, b.w * b.z, f) / max(fire, 1e-4));
  }
  // gain = brightness, toe = how far the dim parts are held back, cool = how much colder than it was computed
  vec4 nmFire(vec4 q, vec3 light, float gain, float toe, float cool, float thick) {
    float show = q.z * q.z / (q.z + toe + 1e-4);
    vec3 c = uSoot * light * q.x * thick + nmHeat(clamp(q.w - cool + clamp(0.05 * log2((q.z + 0.02) / 4.0), -0.2, 0.06), 0.12, 1.05)) * show * gain;
    return vec4(c, (1.0 - pow(max(1.0 - q.y, 0.0), ${SMOKE.dense.toFixed(1)})) * thick);
  }`;
/** Light on the smoke: the sky, the sun, and a little of the fire below it. */
const SKY = /* glsl */ `uAmbient * 0.7 + uSunCol * max(uSunDir.y, 0.0) * 0.3`;

interface Pool {
  geometry: THREE.InstancedBufferGeometry;
  data: Map<string, THREE.InstancedBufferAttribute>;
}
function pool(room: number, position: number[], index: number[], attributes: Record<string, number>): Pool {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.instanceCount = 0;
  const data = new Map<string, THREE.InstancedBufferAttribute>();
  for (const [name, size] of Object.entries(attributes)) {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(room * size), size);
    a.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, a);
    data.set(name, a);
  }
  return { geometry, data };
}

abstract class Fires {
  count = 0;
  protected readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  constructor(scene: THREE.Scene, name: string, private readonly pool: Pool, private readonly room: number, bake: Bake, order: number, vertexShader: string, fragmentShader: string) {
    const material = new THREE.ShaderMaterial({
      name,
      uniforms: {
        ...sharedUniforms('uHull', 'uAmbient', 'uSunDir', 'uSunCol', 'uCamRight', 'uCamUp', 'uEat', 'uEatBand'),
        tA: { value: bake.stacks.a }, tAux: { value: bake.stacks.aux }, uSoot: { value: new THREE.Vector3(...SMOKE.color) }, uMoments: EVEN_OF,
      },
      vertexShader, fragmentShader,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(pool.geometry, material);
    this.mesh.name = name;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }
  begin(): void {
    this.count = 0;
  }
  /** Writes one more down; false when there is no room. */
  protected write(values: Record<string, readonly number[]>): boolean {
    if (this.count >= this.room) return false;
    for (const [name, a] of this.pool.data) a.set(values[name] as number[], this.count * a.itemSize);
    this.count++;
    return true;
  }
  end(): void {
    this.mesh.geometry.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    if (this.count === 0) return;
    for (const a of this.pool.data.values()) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.count * a.itemSize);
      a.needsUpdate = true;
    }
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/** Two moments of a bake and how far between them. */
export type Between = readonly [number, number, number];

/** Moments of the loop that lie over each other where a jet burns evenly; the tools compare it with fewer. */
export const EVEN_OF = { value: 4 };

export interface Jet {
  /** The nozzle: x, height, z. */
  at: readonly [number, number, number];
  /** Height over which it runs out, over the ground. */
  low: number;
  /** Angles on the map at `BENDS` places, from the nozzle to its end. */
  bends: readonly number[];
  now: Between;
  /** What it turns into, and how far it has: the last fire after the nozzle has shut. */
  then: Between;
  mixed: number;
  mirrored: boolean;
  /** Its length, 1 = as it was baked, and brightness. */
  long: number;
  bright: number;
  /** 0-1: how evenly it burns. At 1 it is the mean of `EVEN_OF` moments of its loop: the same stream, but its tongues do not flicker. */
  even: number;
}
/** Look numbers of the jet; `white` = how much brighter and hotter the thin stream is over its first `stream` tiles. [Claude, for testing] */
const JET = { gain: 0.78, toe: 0.6, cool: 0.03, white: 1.6, stream: 1.5 };

export class Jets extends Fires {
  /** `aboard` = it may burn over the base: the fire that a launcher throws out behind it. */
  constructor(scene: THREE.Scene, room: number, private readonly bake: Bake, order: number, aboard = false) {
    const at: number[] = [];
    const index: number[] = [];
    for (let i = 0; i <= STRIPS; i++) at.push(i / STRIPS, -0.5, 0, i / STRIPS, 0.5, 0);
    for (let i = 0; i < STRIPS; i++) index.push(2 * i, 2 * i + 2, 2 * i + 1, 2 * i + 1, 2 * i + 2, 2 * i + 3);
    const s = bake.steady ?? { x0: 0, long: 1, wide: 1, fps: 30, loop: [0, 1], dies: 1 };
    const size = `vec2(${s.long.toFixed(4)}, ${s.wide.toFixed(4)})`;
    super(scene, 'jets', pool(room, at, index, { iAt: 4, iNow: 3, iThen: 4, iHow: 4, iBendA: 4, iBendB: 4 }), room, bake, order, /* glsl */ `
      attribute vec4 iAt; // nozzle, height at its end
      attribute vec3 iNow; attribute vec4 iThen; // two moments and the share of the second; a = how far it has turned into the other
      attribute vec4 iHow; // -1 = mirrored, length, brightness, how evenly it burns
      attribute vec4 iBendA; attribute vec4 iBendB;
      uniform vec3 uAmbient; uniform vec3 uSunDir; uniform vec3 uSunCol;
      varying vec2 vUv; varying vec2 vAt; flat varying vec3 vNow; flat varying vec4 vThen; flat varying vec3 vHow; varying vec3 vSky;
      float bend(float k) { int i = int(k); return i < 4 ? iBendA[i] : iBendB[i - 4]; }
      void main() {
        float along = ${s.x0.toFixed(4)} + position.x * ${s.long.toFixed(4)}, far = max(along, 0.0) * iHow.y;
        float k = clamp(along / ${(s.long + s.x0).toFixed(4)}, 0.0, 1.0) * ${(BENDS - 1).toFixed(1)}, i = min(floor(k), ${(BENDS - 2).toFixed(1)});
        float a = mix(bend(i), bend(i + 1.0), k - i);
        vec2 dir = vec2(cos(a), sin(a)), way = vec2(cos(iBendA.x), sin(iBendA.x));
        // the little that lies behind the nozzle does not bend
        vec2 p = iAt.xz + (along < 0.0 ? way * along : dir * far) + vec2(-dir.y, dir.x) * position.y * ${s.wide.toFixed(4)} * mix(1.0, iHow.y, 0.5);
        float y = mix(iAt.y, iAt.w, smoothstep(0.0, 1.8, far));
        vUv = vec2(position.x, position.y * iHow.x + 0.5); vAt = p; vNow = iNow; vThen = iThen; vHow = iHow.yzw;
        vSky = ${SKY};
        gl_Position = projectionMatrix * viewMatrix * vec4(p.x, y, p.y, 1.0);
      }`, /* glsl */ `
      uniform float uEat; uniform vec2 uEatBand; uniform float uMoments;
      varying vec2 vUv; varying vec2 vAt; flat varying vec3 vNow; flat varying vec4 vThen; flat varying vec3 vHow; varying vec3 vSky;
      ${READ}
      const vec2 SIZE = ${size};
      const float DT = ${(1 / s.fps).toFixed(5)};
      void main() {
        vec4 q = nmBetween(vUv, vNow.xy, vNow.z, DT, SIZE);
        if (vHow.z > 0.001) {
          // Its tongues race through every place of the picture, several in a second. Other moments of the loop on top keep it steady.
          const vec2 LOOP = vec2(${s.loop[0].toFixed(1)}, ${(s.loop[1] - s.loop[0]).toFixed(1)});
          vec4 sum = vec4(q.xyz, q.w * q.z);
          for (float i = 1.0; i < uMoments; i++) {
            vec4 e = nmBetween(vUv, LOOP.x + mod(vNow.xy - LOOP.x + floor(LOOP.y * i / uMoments), LOOP.y), vNow.z, DT, SIZE);
            sum += vHow.z * vec4(e.xyz, e.w * e.z);
          }
          sum /= 1.0 + (uMoments - 1.0) * vHow.z;
          q = vec4(sum.xyz, sum.w / max(sum.z, 1e-4));
        }
        if (vThen.w > 0.001) {
          vec4 e = nmBetween(vUv, vThen.xy, vThen.z, DT, SIZE);
          float fire = mix(q.z, e.z, vThen.w);
          q = vec4(mix(q.xyz, e.xyz, vThen.w), mix(q.w * q.z, e.w * e.z, vThen.w) / max(fire, 1e-4));
        }
        float stream = 1.0 - smoothstep(0.2, ${JET.stream.toFixed(2)}, vUv.x * SIZE.x + ${s.x0.toFixed(4)});
        vec4 c = nmFire(q, vSky + vec3(0.9, 0.36, 0.09) * min(q.z, 1.5), ${JET.gain.toFixed(2)} * vHow.y * (1.0 + ${JET.white.toFixed(2)} * stream), ${JET.toe.toFixed(2)} * (1.0 - 0.8 * stream), ${JET.cool.toFixed(2)} - 0.16 * stream, ${SMOKE.thick.toFixed(2)});
        // It leaves over the wall its gun stands on; the fire ends on it, and the smoke before it. The edge of the bake runs out softly.
        float out1 = ${aboard ? '1.0' : 'nmBeside(vAt)'};
        vec2 rim = smoothstep(vec2(0.0), vec2(0.03, 0.1), vUv) * smoothstep(vec2(0.0), vec2(0.14, 0.1), 1.0 - vUv);
        float k = rim.x * rim.y, smoky = k * smoothstep(-0.05, 0.4, out1);
        gl_FragColor = vec4(c.rgb * k * smoothstep(-0.75, -0.3, out1), c.a * smoky);
        if (max(gl_FragColor.a, gl_FragColor.r) < 0.003) discard;
      }`);
  }
  put(j: Jet): void {
    this.write({
      iAt: [...j.at, j.low], iNow: j.now, iThen: [...j.then, j.mixed], iHow: [j.mirrored ? -1 : 1, j.long, j.bright, j.even], iBendA: j.bends.slice(0, 4), iBendB: j.bends.slice(4, 8),
    });
  }
  get steady(): NonNullable<Bake['steady']> {
    return this.bake.steady as NonNullable<Bake['steady']>;
  }
}

/** Look numbers of a standing fire; `foot` = where in the picture it stands on its place, from the left and from the top. [Claude, for testing] */
const STAND = { gain: 0.95, toe: 0.3, foot: [0.53, 0.46] };

export class Standing extends Fires {
  constructor(scene: THREE.Scene, room: number, private readonly bake: Bake, order: number) {
    const s = bake.steady ?? { long: 1, wide: 1, fps: 20, loop: [0, 1] };
    super(scene, 'fires', pool(room, [-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], [0, 1, 2, 0, 2, 3], { iAt: 4, iNow: 3, iHow: 4 }), room, bake, order, /* glsl */ `
      attribute vec4 iAt; // place, size
      attribute vec3 iNow; // two moments, share of the second
      attribute vec4 iHow; // -1 = mirrored, brightness, share of the smoke, 1 = it comes from outside
      uniform vec3 uCamRight; uniform vec3 uCamUp; uniform vec3 uAmbient; uniform vec3 uSunDir; uniform vec3 uSunCol;
      varying vec2 vUv; varying vec2 vAt; flat varying vec3 vNow; flat varying vec3 vHow; varying vec3 vSky;
      void main() {
        vec3 p = iAt.xyz + (uCamRight * (position.x - iHow.x * ${((STAND.foot[0] as number) - 0.5).toFixed(3)}) + uCamUp * (position.y - ${(0.5 - (STAND.foot[1] as number)).toFixed(3)})) * iAt.w;
        vUv = vec2(position.x * iHow.x + 0.5, 0.5 - position.y); vAt = p.xz; vNow = iNow; vHow = iHow.yzw;
        vSky = ${SKY};
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`, /* glsl */ `
      varying vec2 vUv; varying vec2 vAt; flat varying vec3 vNow; flat varying vec3 vHow; varying vec3 vSky;
      ${READ}
      void main() {
        vec4 c = nmFire(nmBetween(vUv, vNow.xy, vNow.z, ${(1 / s.fps).toFixed(5)}, vec2(${s.long.toFixed(4)}, ${s.wide.toFixed(4)})), vSky, ${STAND.gain.toFixed(2)} * vHow.x, ${STAND.toe.toFixed(2)}, 0.12 * (1.0 - min(vHow.x, 1.0)), ${SMOKE.thick.toFixed(2)} * vHow.y);
        vec2 q = abs(vUv - 0.5) * 2.0;
        float k = smoothstep(1.0, 0.8, max(q.x, q.y)) * mix(1.0, smoothstep(-0.05, 0.3, nmBeside(vAt)), vHow.z);
        gl_FragColor = c * k;
        if (max(gl_FragColor.a, gl_FragColor.r) < 0.003) discard;
      }`);
  }
  /** `t` = seconds of its own; `size` = tiles across the whole picture, of which the fire takes the middle. */
  put(x: number, y: number, z: number, size: number, t: number, mirrored: boolean, bright: number, smoke: number, outside: boolean): void {
    const { fps, loop } = this.bake.steady as NonNullable<Bake['steady']>;
    this.write({ iAt: [x, y, z, size], iNow: looped(loop, t * fps), iHow: [mirrored ? -1 : 1, bright, smoke, outside ? 1 : 0] });
  }
}

/** The place in a loop of moments. */
export function looped([from, to]: readonly [number, number], at: number): Between {
  const n = to - from;
  const u = ((at % n) + n) % n;
  const i = Math.floor(u);
  return [from + i, from + ((i + 1) % n), u - i];
}
