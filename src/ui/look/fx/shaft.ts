/**
 * A shaft of white light that stands on a gun and goes straight up out of the picture. The camera looks down along it, so
 * only its first tiles are drawn: hard and narrow at the root, then it is lost in its own glare. One flat piece.
 */
import * as THREE from 'three';

/** Tiles: how far up the picture it is seen, half its width, half the width of the piece. [Claude, for testing] */
const SHAFT = { long: 13, half: 0.42, side: 3.4, below: 1.4 };

const VERT = /* glsl */ `
  uniform vec3 uAt;
  varying vec2 vP;
  void main() {
    vP = vec2(position.x * ${(SHAFT.side * 2).toFixed(1)}, mix(-${SHAFT.below.toFixed(2)}, ${SHAFT.long.toFixed(2)}, position.y + 0.5));
    gl_Position = projectionMatrix * viewMatrix * vec4(uAt.x + vP.x, uAt.y, uAt.z - vP.y, 1.0);
    gl_Position.z = 0.0;
  }`;
const FRAG = /* glsl */ `
  uniform float uK; uniform float uAge;
  varying vec2 vP;
  float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float nz(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
  float body(float x, float w, float soft) { return smoothstep(w + 0.07 + soft, w - 0.05 - 0.5 * soft, abs(x)); }
  void main() {
    float up = max(0.0, vP.y), y = vP.y - uAge * 30.0, far = clamp(up / ${SHAFT.long.toFixed(2)}, 0.0, 1.0);
    float w = ${SHAFT.half.toFixed(2)} * (1.0 + 0.5 * far) + 0.05 * (nz(vec2(y * 0.9, 3.0)) - 0.5);
    float strand = smoothstep(0.35, 0.75, nz(vec2(vP.x * 6.0, y * 0.35)) * 0.6 + nz(vec2(vP.x * 13.0 + 5.0, y * 0.8)) * 0.4);
    float root = length(vec2(vP.x, min(vP.y, 0.0))), foot = vP.y < 0.0 ? smoothstep(w + 0.05, w - 0.1, root) : 1.0;
    float soft = 0.9 * far; strand = mix(strand, 0.45, min(1.0, far * 1.8));
    // the edge is torn into colours by a hair
    vec3 b = vec3(body(vP.x - 0.012, w, soft), body(vP.x, w, soft), body(vP.x + 0.012, w, soft)) * foot;
    float gone = pow(1.0 - far, 2.4), glare = exp(-pow(abs(vP.x) / (0.5 + 1.1 * far), 1.3) * 1.7) * smoothstep(-${SHAFT.below.toFixed(2)}, 0.3, vP.y);
    vec3 c = b * (0.55 + 1.9 * strand) * gone + glare * 0.34 * pow(1.0 - far, 1.2);
    c += 1.6 * exp(-dot(vP, vP) * 1.6);
    gl_FragColor = vec4(c * uK, 0.0);
  }`;

export class Shaft {
  private readonly at = { value: new THREE.Vector3() };
  private readonly k = { value: 0 };
  private readonly age = { value: 0 };
  private readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

  constructor(scene: THREE.Scene) {
    const uniforms = { uAt: this.at, uK: this.k, uAge: this.age };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      name: 'shaft', uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 22;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }
  /** `k` = 0-1 how strongly it burns, `age` = seconds since it was lit. */
  show(x: number, height: number, y: number, k: number, age: number): boolean {
    this.mesh.visible = k > 0.003;
    this.at.value.set(x, height, y);
    this.k.value = k;
    this.age.value = age;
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
