/**
 * What the great white beam does to the picture around it. Its light has no colour: near it everything loses its own and
 * turns to pale greys. And the pressure of the blow, which is only bent air: a front behind which the picture is read a
 * little beside its place. Nothing here shines. One flat piece, laid over the finished picture before the smoke.
 */
import * as THREE from 'three';
import { HULL_PARS, sharedUniforms } from '../gl/lit';
import { CLOUD_FRAME } from '../gl/post';

/** Tiles: how far the piece reaches, and how far colour is lost (never in the rooms); how thick the front is, how far it moves what lies behind it. [Claude, for testing] */
const FAR = 44, REACH = 12;
const FRONT = { thick: 0.7, shift: 0.5, shade: 0.2 };

const VERT = /* glsl */ `
  uniform vec3 uAt;
  varying vec2 vP; varying vec2 vAt; varying vec2 vX; varying vec2 vZ;
  vec4 seen(vec3 p) { return projectionMatrix * viewMatrix * vec4(p, 1.0); }
  void main() {
    vP = position.xy * ${(FAR * 2).toFixed(1)}; vec3 at = vec3(uAt.x + vP.x, 0.0, uAt.y + vP.y);
    gl_Position = seen(at); vAt = at.xz;
    vX = (seen(at + vec3(1, 0, 0)) - gl_Position).xy * 0.5; vZ = (seen(at + vec3(0, 0, 1)) - gl_Position).xy * 0.5;
    gl_Position.z = 0.0;
  }`;
const FRAG = /* glsl */ `
  uniform sampler2D tUnder; uniform vec2 uScreen; uniform vec3 uAt; uniform vec2 uWave;
  ${HULL_PARS}
  varying vec2 vP; varying vec2 vAt; varying vec2 vX; varying vec2 vZ;
  float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
  void main() {
    float r = length(vP); vec2 way = vP / max(r, 0.01);
    // the air ahead of it was not even, so the front is no drawn circle
    float x = (r - uWave.x - (n2(way * 3.1 + 9.0) - 0.5) * 1.6) / ${FRONT.thick.toFixed(2)}, push = x * exp(-x * x) * uWave.y * smoothstep(0.2, 0.7, nmBeside(vAt));
    vec2 to = way * push * -${FRONT.shift.toFixed(2)};
    vec3 c = texture2D(tUnder, gl_FragCoord.xy / uScreen + vX * to.x + vZ * to.y).rgb * (1.0 + push * ${FRONT.shade.toFixed(2)});
    float k = uAt.z * smoothstep(${REACH.toFixed(1)} + 1.5 * n2(vP * 0.4), 5.5, r) * smoothstep(0.0, 0.6, nmBeside(vAt)), grey = dot(c, vec3(0.3, 0.59, 0.11));
    // what glows of itself keeps its colour: far brighter in red than sunlit sand ever is
    k *= 1.0 - smoothstep(0.85, 1.4, c.r - c.b) * smoothstep(0.52, 0.4, c.g / max(c.r, 1e-3));
    if (k + abs(push) < 0.004) discard;
    // and what it falls on is over-lit; whatever stands in a shadow stays dark
    float glare = k * smoothstep(9.5, 4.5, r); grey = mix(grey, 1.0 - exp(-grey * 5.0), glare);
    gl_FragColor = vec4(mix(c, vec3(grey) * vec3(1.0, 1.0, 1.015), k), 1.0);
  }`;

export class Bleach {
  private readonly at = { value: new THREE.Vector3() };
  private readonly wave = { value: new THREE.Vector2() };
  private readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

  constructor(scene: THREE.Scene) {
    const uniforms = { ...sharedUniforms('uHull'), tUnder: CLOUD_FRAME.tUnder, uScreen: CLOUD_FRAME.uScreen, uAt: this.at, uWave: this.wave };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ name: 'bleach', uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -2;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }
  /** `k` = 0-1 how much colour is lost; `far` = tiles the front has run, `push` = 0-1 how hard it still is. */
  show(x: number, y: number, k: number, far: number, push: number): boolean {
    this.mesh.visible = k > 0.004 || push > 0.01;
    this.at.value.set(x, y, k);
    this.wave.value.set(far, push);
    return this.mesh.visible;
  }
  hide(): void {
    this.mesh.visible = false;
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
