/**
 * The front of a shockwave: air so dense that what lies behind it is seen a little beside its place. Nothing here shines
 * and nothing has a colour of its own; the finished picture is only read from another spot. One flat piece per wave, laid
 * over the picture with the baked clouds (post.ts).
 */
import * as THREE from 'three';
import { firm } from './firm';
import { smoothstep } from '../noise';
import { HULL_PARS, sharedUniforms } from './lit';
import { CLOUD_FRAME } from './post';

/** Tiles: how thick the front is, and how far it moves what is behind it; how much it brightens and darkens it. [Claude, for testing] */
const FRONT = { thick: 0.42, shift: 0.34, shade: 0.22 };

const VERT = /* glsl */ `
  uniform vec4 uFrom; // x, height, z, angle
  uniform float uSize;
  varying vec2 vP; varying vec2 vX; varying vec2 vZ; varying vec2 vAt;
  vec4 seen(vec3 p) { return projectionMatrix * viewMatrix * vec4(p, 1.0); }
  void main() {
    vP = vec2(position.x + 0.5, position.y) * vec2(uSize, uSize * 2.0);
    float c = cos(uFrom.w), s = sin(uFrom.w);
    vec3 at = uFrom.xyz + vec3(c * vP.x - s * vP.y, 0.0, s * vP.x + c * vP.y);
    gl_Position = seen(at);
    vAt = at.xz;
    // one tile along the wave and across it, as steps on the picture
    vX = (seen(at + vec3(c, 0.0, s)) - gl_Position).xy * 0.5;
    vZ = (seen(at + vec3(-s, 0.0, c)) - gl_Position).xy * 0.5;
    gl_Position.z = 0.0;
  }`;

const FRAG = /* glsl */ `
  uniform sampler2D tUnder; uniform vec2 uScreen;
  uniform float uFar; uniform float uHalf; uniform float uK;
  ${HULL_PARS}
  varying vec2 vP; varying vec2 vX; varying vec2 vZ; varying vec2 vAt;
  void main() {
    float r = length(vP), a = abs(atan(vP.y, vP.x));
    float x = (r - uFar) / ${FRONT.thick.toFixed(2)};
    // a second, weaker front follows: the air falls back behind the first
    float y = x + 2.3;
    float one = exp(-x * x), two = 0.45 * exp(-y * y), edge = smoothstep(uHalf * 1.1, uHalf * 0.72, a);
    // it begins outside: the walls and the rooms do not bend
    edge *= smoothstep(0.2, 0.7, nmBeside(vAt));
    float k = max(one, two) * edge * uK;
    if (k < 0.02) discard;
    float push = (x * one + y * two) * edge * uK;
    vec2 way = vP / max(r, 1e-3) * push * -${FRONT.shift.toFixed(2)};
    vec3 c = texture2D(tUnder, gl_FragCoord.xy / uScreen + vX * way.x + vZ * way.y).rgb;
    gl_FragColor = vec4(c * (1.0 + push * ${FRONT.shade.toFixed(2)}), smoothstep(0.02, 0.2, k));
  }`;

export class Bend {
  private readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly U = {
    ...sharedUniforms('uHull'),
    uFrom: { value: new THREE.Vector4() }, uSize: { value: 1 }, uFar: { value: 0 }, uHalf: { value: 0.7 }, uK: { value: 0 },
    tUnder: CLOUD_FRAME.tUnder, uScreen: CLOUD_FRAME.uScreen,
  };

  constructor(scene: THREE.Scene) {
    const material = new THREE.ShaderMaterial({ name: 'bend', uniforms: this.U, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
    firm(material);
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  hide(): void {
    this.mesh.visible = false;
  }

  /** `far` = tiles the front has come of `reach`; `half` = half the angle of the cone; `force` = 1 for a common gun. */
  show(x: number, height: number, y: number, angle: number, far: number, reach: number, half: number, force = 1): boolean {
    const k = smoothstep(0.1, 0.8, far) * (1 - smoothstep(0.82, 1, far / reach));
    this.mesh.visible = k > 0.01;
    this.U.uFrom.value.set(x, height, y, angle);
    this.U.uSize.value = reach + 1;
    this.U.uFar.value = far;
    this.U.uHalf.value = half;
    this.U.uK.value = k * force;
    return this.mesh.visible;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
