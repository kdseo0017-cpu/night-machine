/**
 * Ground that has been melted: a strip that is laid piece by piece and cools by itself, from white over orange to a black
 * crust in whose cracks it still glows. All strips are one draw call; a piece knows when it was laid, the shader does the rest.
 */
import * as THREE from 'three';
import { GROUND_Y } from '../dims';
import { HEAT } from '../gl/clouds';
import { sharedUniforms } from '../gl/lit';
import { OVER } from './ribbon';
import { SOIL_PARS, type Soil } from './soil';

const ROOM = 1024;
/** Seconds: until the crust closes, and until nothing of it is left. [Claude, for testing] */
export const COOL = { crust: 6.5, gone: 300 };

/** How hot a piece is as a whole, for the others (soil.ts): the same sum here and in the shader. */
const glowsStill = (age: number, hot: number): number => hot * Math.exp(-age / 14);
const GLOWS = 'vHot * exp(-vAge / 14.0)';

const VERT = /* glsl */ `
  attribute vec4 iA; // both ends (x, z)
  attribute vec4 iB; // the way across at both ends
  attribute vec4 iC; // when each end was laid, half its width, how hot
  attribute vec2 iD; // how far the ground had come then (x, z)
  uniform float uNow; uniform vec2 uGone; uniform float uNext; varying vec2 vW; varying float vLeft;
  varying vec2 vAt; varying vec2 vR; varying float vV; varying float vAge; varying float vHot; varying float vHalf;
  void main() {
    float u = position.x + 0.5; vV = position.y * 2.0;
    vec2 off = iD - uGone, p = mix(iA.xy, iA.zw, u) + mix(iB.xy, iB.zw, u) * vV * iC.z * 1.9;
    // the oldest pieces fade before the room is needed for new ones
    vLeft = uNext < 0.0 ? 1.0 : smoothstep(0.0, ${(ROOM / 8).toFixed(1)}, mod(float(gl_InstanceID) - uNext + ${ROOM.toFixed(1)}, ${ROOM.toFixed(1)}));
    vAt = p; vW = p + off; vHalf = iC.z; vR = vec2(iC.w < 0.0 ? u : 0.0, vV); // the round end of a strip: hot below 0
    vAge = uNow - mix(iC.x, iC.y, u); vHot = abs(iC.w);
    gl_Position = projectionMatrix * viewMatrix * vec4(p.x + off.x, ${(GROUND_Y + 0.035).toFixed(3)}, p.y + off.y, 1.0);
  }`;

const FRAG = /* glsl */ `
  uniform vec3 uAmbient; uniform vec3 uSunCol; varying vec2 vW; varying float vLeft;
  ${SOIL_PARS}
  varying vec2 vAt; varying vec2 vR; varying float vV; varying float vAge; varying float vHot; varying float vHalf;
  ${HEAT}
  vec2 h2(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
  float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i).x, h2(i + vec2(1.0, 0.0)).x, f.x), mix(h2(i + vec2(0.0, 1.0)).x, h2(i + vec2(1.0, 1.0)).x, f.x), f.y); }
  // plates of crust: how far to the nearest crack, and the number of the plate
  vec2 plates(vec2 p) {
    vec2 i = floor(p), f = fract(p); float a = 9.0, b = 9.0, id = 0.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y)), o = h2(i + g), r = g + o - f; float d = dot(r, r);
      if (d < a) { b = a; a = d; id = o.x; } else if (d < b) b = d;
    }
    return vec2(sqrt(b) - sqrt(a), id);
  }
  void main() {
    if (vAge < 0.0) discard;
    float rough = n2(vAt * 3.1) * 0.6 + n2(vAt * 8.7) * 0.4;
    // 1 = the edge of what was melted; the scorch reaches almost twice as far
    float r = length(vR) * 1.9 + (rough - 0.5) * 0.55, pool = smoothstep(1.03, 0.9, r), burn = smoothstep(1.9, 0.75, r);
    float leave = 1.0 - smoothstep(${(COOL.gone * 0.6).toFixed(1)}, ${COOL.gone.toFixed(1)}, vAge);
    if (burn * leave < 0.01) discard;
    // the middle keeps its heat longest
    float slow = mix(0.55, 1.25, 1.0 - r * r * 0.8) * mix(0.8, 1.2, rough), t = vAge / max(0.2, slow * vHot);
    float heat = exp(-t * 0.34) * vHot;
    vec2 wind = vec2(n2(vAt * 2.3 + 5.0), n2(vAt * 2.3 + 40.0)) * 1.3 + vec2(n2(vAt * 7.0), n2(vAt * 7.0 + 9.0)) * 0.35, plate = plates(vAt * 2.7 / max(0.55, vHalf * 1.6) + wind);
    float closed = smoothstep(${(COOL.crust * 0.14).toFixed(2)}, ${COOL.crust.toFixed(2)}, t + plate.y * 1.4), crack = smoothstep(0.08 + 0.24 * rough * rough, 0.0, plate.x) * smoothstep(0.2, 0.6, n2(vAt * 1.7 + 70.0) + 0.4 * heat);
    // under the crust it stays hot for long: the cracks go out last
    float deep = max(0.62 * exp(-t * 0.16), 0.06) * vHot, shown = mix(1.0, crack * 0.9 + 0.1 * plate.y, closed);
    heat = mix(heat, max(heat, deep), closed);
    float T = clamp(heat * 1.05 - (1.0 - pool) * 0.35, 0.0, 1.05);
    vec3 glow = nmHeat(T) * pow(T, 3.1) * 15.0 * pool * shown;
    // a narrow red hem on the ground beside it
    glow += vec3(1.0, 0.16, 0.02) * smoothstep(1.35, 0.95, r) * (1.0 - pool) * heat * heat * 1.1;
    vec3 stone = vec3(0.028, 0.026, 0.027) * (uAmbient + uSunCol * 0.6) * mix(0.5, 1.5, plate.y) * (1.0 - 0.7 * crack) * closed * pool;
    float cover = max(pool * 0.97, burn * 0.86);
    leave *= vLeft * (1.0 - nmGives(vW, uSoilAt.z - vAge, ${GLOWS}));
    gl_FragColor = vec4((glow + stone) * leave, cover * leave);
  }`;

export class Melt {
  private readonly geometry = new THREE.InstancedBufferGeometry();
  private readonly attrs: THREE.InstancedBufferAttribute[];
  private readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly now = { value: 0 };
  private readonly gone = { value: new THREE.Vector2() };
  /** Which piece is laid over next, once there is no room left. */
  private readonly after = { value: -1 };
  private next = 0;
  private filled = 0;

  constructor(scene: THREE.Scene, private readonly soil: Soil) {
    const g = this.geometry;
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.attrs = ([['iA', 4], ['iB', 4], ['iC', 4], ['iD', 2]] as const).map(([name, size]) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * size), size);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    });
    g.instanceCount = 0;
    const material = new THREE.ShaderMaterial({ name: 'melt', uniforms: { ...soil.uniforms, ...sharedUniforms('uAmbient', 'uSunCol'), uNow: this.now, uGone: this.gone, uNext: this.after }, vertexShader: VERT, fragmentShader: FRAG, ...OVER, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.name = 'melt';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1.5; // over all that never glows (scars.ts): where it has gone cold it gives way by itself
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  /** `now` in seconds, `gone` = how far the ground has moved past the machine so far. */
  update(now: number, gone: { x: number; y: number }): void {
    this.now.value = now;
    this.gone.value.set(gone.x, gone.y);
    this.mesh.visible = this.filled > 0;
    const [A, , C, D] = this.attrs as [THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute];
    for (let i = 0; i < this.filled; i++) {
      const [age, hot] = [now - C.getY(i), Math.abs(C.getW(i))];
      const [x, y] = [D.getX(i) - gone.x, D.getY(i) - gone.y];
      if (age >= 0 && glowsStill(age, hot) > 0.05) this.soil.glows(A.getX(i) + x, A.getY(i) + y, A.getZ(i) + x, A.getW(i) + y, C.getZ(i) * 1.3, glowsStill(age, hot), age);
    }
  }

  /** One piece from a to b: the ways across at both ends (unit length), when each was laid, half the width, and 0-1 how hot. */
  lay(ax: number, az: number, bx: number, bz: number, nax: number, naz: number, nbx: number, nbz: number, ta: number, tb: number, half: number, hot: number): void {
    const i = this.next;
    const [A, B, C, D] = this.attrs as [THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute];
    A.setXYZW(i, ax, az, bx, bz);
    B.setXYZW(i, nax, naz, nbx, nbz);
    C.setXYZW(i, ta, tb, half, hot);
    D.setXY(i, this.gone.value.x, this.gone.value.y);
    // Only now and then is anything laid: then the whole of it goes to the graphics card, 14 numbers a piece.
    for (const a of this.attrs) a.needsUpdate = true;
    this.next = (i + 1) % ROOM;
    this.soil.struck({ x: ax, y: az, to: { x: bx, y: bz }, wide: half * 1.6, deep: 0.8, throws: 0, seed: i });
    this.filled = Math.min(ROOM, this.filled + 1);
    this.after.value = this.filled < ROOM ? -1 : this.next;
    this.geometry.instanceCount = this.filled;
    this.mesh.visible = true;
  }

  clear(): void {
    this.after.value = -1;
    this.next = this.filled = this.geometry.instanceCount = 0;
    this.mesh.visible = false;
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.geometry.dispose();
    this.mesh.material.dispose();
  }
}
