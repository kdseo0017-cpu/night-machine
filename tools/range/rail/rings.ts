/**
 * Rings of condensed vapour that stand upright round the path of the slug, drift apart and are torn. Each is a wreath in
 * space, added up along the line of sight; as the path is level, one sees it from above almost on its edge: a narrow,
 * broken ellipse across the line, never a circle.
 */
import * as THREE from 'three';
import { smokes } from '../../../src/ui/look/gl/veil';
import { feels, WIND_ON } from '../../../src/ui/look/gl/wind';
import { LIGHT_PARS, MAX_CONE, MAX_FLASH, HULL_PARS, sharedUniforms } from '../../../src/ui/look/gl/lit';
import { CLOUD_FRAME } from '../../../src/ui/look/gl/post';

const VERT = /* glsl */ `
  uniform vec3 uAt; uniform float uSize; uniform vec3 uCamFwd;
  uniform float uAge; varying vec3 vW; varying float vLeft;
  ${WIND_ON}
  void main() {
    vec3 r = normalize(cross(uCamFwd, vec3(0.0, 0.0, 1.0))), u = cross(r, uCamFwd);
    vW = uAt + (r * position.x + u * position.y) * 2.0 * uSize;
    vec3 on = uAt; vLeft = nmWindOn(on, uAge, uWindOwner);
    gl_Position = projectionMatrix * viewMatrix * vec4(vW + on - uAt, 1.0);
    gl_Position.z = 0.0;
  }`;
const FRAG = /* glsl */ `
  uniform vec3 uAt; uniform vec3 uAxis; uniform float uSize; uniform float uR; uniform float uThick; uniform float uAge; uniform float uSeed; uniform float uK; uniform float uTorn; uniform vec3 uOwn; uniform vec4 uGap;
  uniform vec3 uAmbient; uniform vec3 uSunDir; uniform vec3 uSunCol;
  uniform sampler2D uDepth; uniform vec2 uScreen; uniform float uNear; uniform float uFar; uniform vec3 uCamPos; uniform vec3 uCamFwd;
  varying vec3 vW; varying float vLeft;
  ${HULL_PARS}
  ${LIGHT_PARS}
  float h3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float n3(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  void main() {
    float scene = uNear + texture2D(uDepth, gl_FragCoord.xy / uScreen).r * (uFar - uNear), at = dot(vW - uCamPos, uCamFwd);
    float step_ = 2.0 * uSize / 40.0, sum = 0.0, low = 0.0;
    float jit = h3(vec3(gl_FragCoord.xy, 3.0));
    for (int i = 0; i < 40; i++) {
      float t = -uSize + (float(i) + jit) * step_;
      if (at + t > scene) break;
      vec3 p = vW + uCamFwd * t - uAt;
      // The air that still turns pulls the wreath out of its plane, here more and there less.
      vec3 w = vec3(n3(p * 1.6 + uSeed * 31.0), n3(p * 1.6 + uSeed * 57.0 + 9.0), n3(p * 1.6 + uSeed * 83.0 + 4.0)) - 0.5;
      p += w * (0.1 + 0.6 * uTorn);
      float a = dot(p, uAxis), r = length(p - uAxis * a);
      // Thick and thin by turns, and its lower half is poorer: it has the ground to breathe.
      float x = a / uThick, e = (r - uR) / (uThick * 1.5 + 0.1 * uR), d = exp(-x * x - e * e);
      if (d < 0.01) continue;
      float n = 0.62 * n3(p * 3.4 + uSeed * 19.0 - uAxis * uAge * 0.5) + 0.38 * n3(p * 8.5 + uSeed * 7.0);
      // One side of it was blown away: some are only half a wreath.
      float gone = uGap.w * smoothstep(-0.35, 0.3, dot(normalize(p - uAxis * a + 1e-4), uGap.xyz) + 0.9 * (n - 0.5));
      sum += (1.0 - gone) * d * smoothstep(0.22 + 0.14 * uTorn, 0.74 + 0.1 * uTorn, n) * (0.22 + 1.2 * smoothstep(0.32, 0.72, n3(normalize(p - uAxis * a + 1e-4) * 1.5 + uSeed * 41.0))) * step_;
    }
    float al = (1.0 - exp(-sum * uK)) * mix(1.0, smoothstep(-0.1, 0.4, nmBeside(vW.xz)), 1.0) * vLeft;
    if (al < 0.004) discard;
    vec3 lit = uAmbient * 1.6 + uSunCol * 0.8;
    for (int i = 0; i < ${MAX_FLASH}; i++) { if (i >= uFlashN) break; float d = max(distance(uFlashPos[i].xyz, vW), 0.35); lit += uFlashCol[i] * nmFlashAtt(d, uFlashPos[i].w) * 0.6; }
    for (int i = 0; i < ${MAX_CONE}; i++) { if (i >= uConeN) break; vec3 l; lit += uConeCol[i].rgb * nmConeSoft(vW, i, l) * 0.7; }
    vec3 c = vec3(0.74, 0.79, 0.86) * lit * 0.31831 + uOwn;
    gl_FragColor = vec4(c * al, al * 0.92);
  }`;

class Ring {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  readonly U = {
    ...sharedUniforms('uFlashN', 'uGlowN', 'uFlashPos', 'uFlashCol', 'uConeN', 'uConeApex', 'uConeAxis', 'uConeCol', 'uConeDecay', 'uConeLow', 'uAmbient', 'uSunDir', 'uSunCol', 'uCamFwd', 'uHull'),
    ...CLOUD_FRAME,
    uAt: { value: new THREE.Vector3() }, uAxis: { value: new THREE.Vector3(1, 0, 0) }, uSize: { value: 1 }, uR: { value: 0.5 }, uThick: { value: 0.1 }, uAge: { value: 0 }, uSeed: { value: 0 }, uK: { value: 0 }, uTorn: { value: 0 }, uOwn: { value: new THREE.Vector3() }, uGap: { value: new THREE.Vector4() },
  };
  constructor(scene: THREE.Scene) {
    const material = new THREE.ShaderMaterial({ name: 'vapour ring', uniforms: this.U, vertexShader: VERT, fragmentShader: FRAG, transparent: true, side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 9;
    this.mesh.visible = false;
    scene.add(this.mesh);
    feels(this.mesh);
    smokes(this.mesh, { at: 'vW + vec3(0.0, 0.4, 0.0)', late: true });
  }
}

export class Rings {
  private readonly all: Ring[] = [];
  private n = 0;
  constructor(scene: THREE.Scene, most: number) {
    for (let i = 0; i < most; i++) this.all.push(new Ring(scene));
  }
  begin(): void {
    this.n = 0;
  }
  /** `gap` = the side that is missing (x, y, z) and how much of it (w); `axis` = the way of the slug, a little askew; `size` = half its width when it is grown; `life` = seconds it hangs there. */
  put(at: THREE.Vector3, axis: THREE.Vector3, size: number, age: number, life: number, seed: number, own: THREE.Color, glow: number, gap: THREE.Vector4): void {
    const ring = this.all[this.n];
    if (!ring || age <= 0 || age > life) return;
    this.n++;
    const { U, mesh } = ring;
    const q = age / life;
    // It springs open, then hardly grows; it only gets thinner and wider.
    U.uR.value = size * (0.3 + 0.7 * (1 - Math.exp(-age * 11)) + 0.22 * q);
    U.uThick.value = 0.055 + 0.17 * q;
    U.uSize.value = U.uR.value + U.uThick.value * 2.2 + 0.14 + 0.45 * q;
    U.uAge.value = age;
    U.uSeed.value = seed;
    U.uTorn.value = q ** 1.2;
    U.uK.value = 4.6 * Math.min(1, age / 0.03) * (1 - q) ** 1.3 / (1 + 1.4 * q);
    U.uAt.value.copy(at);
    U.uAxis.value.copy(axis).normalize();
    U.uGap.value.copy(gap);
    U.uOwn.value.set(own.r, own.g, own.b).multiplyScalar(glow);
    mesh.visible = true;
  }
  end(): void {
    for (let i = this.n; i < this.all.length; i++) (this.all[i] as Ring).mesh.visible = false;
  }
  dispose(): void {
    for (const { mesh } of this.all) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
}
