/**
 * A shaft of white light that stands on a gun and goes straight up out of the picture. It is of the same matter as the
 * great shaft that falls: a thin hard core, strands that race along it, a hair of prism at its edge. It grows fainter with
 * height and never ends inside the picture. One flat piece.
 */
import * as THREE from 'three';

/** Tiles: how far up the picture it is seen, half its width, half the width of the piece. [Claude, for testing] */
const SHAFT = { long: 40, half: 0.3, side: 3, below: 1.4 };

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
  void main() {
    float up = max(0.0, vP.y), y = vP.y - uAge * 26.0;
    // fainter with height, but still a line of light where it leaves the picture
    float air = (0.2 + 0.8 * exp(-up / 6.5)) * smoothstep(1.0, 0.7, up / ${SHAFT.long.toFixed(1)});
    float w = ${SHAFT.half.toFixed(2)} * (1.0 + 0.012 * up) * (1.0 + 0.16 * (nz(vec2(y * 0.5, uAge * 5.0)) - 0.5)), x = vP.x + 0.03 * sin(vP.y * 0.7 - uAge * 9.0), e = abs(x) / w;
    // long strands, now here, now there, and knots of light that race upward
    float strand = nz(vec2(x * 7.0, y * 0.09)) * 0.5 + nz(vec2(x * 17.0 + 9.0, y * 0.2)) * 0.5, knot = nz(vec2(x * 2.0 + 31.0, y * 0.35));
    strand = smoothstep(0.3, 0.72, strand + 0.4 * (knot - 0.5) + 0.12 - 0.25 * e * e);
    float foot = vP.y < 0.0 ? smoothstep(w + 0.05, w - 0.1, length(vP)) : 1.0;
    float core = smoothstep(1.12, 0.7, e) * foot, heart = exp(-e * e * 9.0) * foot;
    float glare = exp(-pow(abs(x) / 0.42, 1.2) * 1.6) * smoothstep(-${SHAFT.below.toFixed(2)}, 0.3, vP.y);
    vec3 c = vec3(core * (0.25 + 1.5 * strand) + heart * 1.3 + glare * 0.3) * air;
    // the prism at its edge: blue within, red outside, in pieces
    float here = smoothstep(0.3, 0.65, nz(vec2(x * 1.5 + 3.0, y * 0.4)));
    c += air * foot * here * (smoothstep(0.7, 0.95, e) * smoothstep(1.2, 1.0, e) * vec3(-0.06, 0.02, 0.2) + smoothstep(1.05, 1.25, e) * smoothstep(1.65, 1.35, e) * vec3(0.11, 0.015, -0.02));
    c += 1.5 * exp(-dot(vP, vP) * 1.9);
    gl_FragColor = vec4(max(c, 0.0) * uK, 0.0);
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
