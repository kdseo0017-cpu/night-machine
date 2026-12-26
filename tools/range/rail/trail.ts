/**
 * The slug itself and what it leaves in the air: a needle of white heat, pointed in front and drawn out behind; where it has
 * passed, a thin core of ionised air that glows for a quarter of a second and only fades; then a straight, taut trail of
 * vapour that widens and is torn by the wind. One piece, turned to the camera round the way of the slug.
 */
import * as THREE from 'three';
import { smokes } from '../../../src/ui/look/gl/veil';
import { feels, WIND_BACK, windOn } from '../../../src/ui/look/gl/wind';
import { HULL_PARS, LIGHT_PARS, MAX_CONE, MAX_FLASH, sharedUniforms } from '../../../src/ui/look/gl/lit';
import { CLOUD_FRAME } from '../../../src/ui/look/gl/post';

/** Tiles: length of the needle; seconds: how long the core glows, and how long the vapour hangs. [Claude, for testing] */
export const TRAIL = { needle: 5.4, core: 0.27, hangs: 2.5 };
const HALF = 1.1;

const VERT = /* glsl */ `
  uniform vec3 uFrom; uniform vec3 uWay; uniform vec2 uBox; uniform vec3 uCamFwd; uniform float uWider;
  varying vec2 vP; varying vec3 vW;
  void main() {
    vec3 side = normalize(cross(uCamFwd, uWay));
    vP = vec2((position.x + 0.5) * uBox.x, position.y * 2.0 * (uBox.y + uWider));
    vW = uFrom + uWay * vP.x + side * vP.y;
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
    gl_Position.z = 0.0;
  }`;
const FRAG = /* glsl */ `
  uniform vec3 uTime; uniform vec2 uBox; uniform float uSoft; // age, speed, seed
  uniform vec3 uAmbient; uniform vec3 uSunCol;
  uniform sampler2D uDepth; uniform vec2 uScreen; uniform float uNear; uniform float uFar; uniform vec3 uCamPos; uniform vec3 uCamFwd;
  varying vec2 vP; varying vec3 vW;
  ${HULL_PARS}
  ${LIGHT_PARS}
  float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float nz(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
  uniform vec3 uWay; uniform int uWindBits;
  ${WIND_BACK}
  void main() {
    vec2 seen = vP; float thick = 1.0, low = 0.0;
    if (uWindBits != 0) { vec2 on = nmWindFrom(vW.xz, uWindBits, false, thick, low) - vW.xz; seen += vec2(dot(on, normalize(uWay.xz)), dot(on, normalize(vec2(-uWay.z, uWay.x)))); if (thick < 0.004) discard; }
    float a = seen.x, b = seen.y, d = uTime.x * uTime.y - a; if (d <= 0.0) discard;
    float q = d / uTime.y, seed = uTime.z * 70.0;
    float scene = uNear + texture2D(uDepth, gl_FragCoord.xy / uScreen).r * (uFar - uNear), open = smoothstep(-0.05, 0.12, scene - dot(vW - uCamPos, uCamFwd));
    vec3 c = vec3(0.0); float al = 0.0;
    // vapour: it lies in strands along the way; the wind widens it and takes it to pieces, but it stays a straight line
    float w = 0.05 + 0.3 * pow(q, 0.75), y = (b + 0.1 * q) / w;
    if (abs(y) < 2.6) {
      float n = 0.6 * nz(vec2(a * 0.9 + seed, y * 1.1 + q * 0.7)) + 0.4 * nz(vec2(a * 2.3 + seed, y * 2.1 - q)), torn = smoothstep(0.35, 2.0, q);
      float veil = exp(-y * y) * smoothstep(0.1 + 0.26 * torn, 0.66 + 0.2 * torn, n + 0.06) * smoothstep(0.03, 0.2, q) * (1.0 - smoothstep(1.1, ${TRAIL.hangs.toFixed(2)}, q)) * 0.55
        // Both ends run out, raggedly.
        * smoothstep(0.0, 1.4, a - 0.5 * n) * smoothstep(0.0, 2.6, uBox.x - a - 0.9 * n);
      vec3 lit = uAmbient * 1.3 + uSunCol * 0.8;
      for (int i = 0; i < ${MAX_FLASH}; i++) { if (i >= uFlashN) break; float r = max(distance(uFlashPos[i].xyz, vW), 0.35); lit += uFlashCol[i] * nmFlashAtt(r, uFlashPos[i].w) * 0.5; }
      for (int i = 0; i < ${MAX_CONE}; i++) { if (i >= uConeN) break; vec3 l; lit += uConeCol[i].rgb * nmConeSoft(vW, i, l) * 0.6; }
      c = (vec3(0.62, 0.69, 0.8) * lit * 0.31831 + vec3(0.01, 0.03, 0.09) * exp(-q / 0.4)) * veil; al = veil;
      if (uWindBits != 0) nmWindThick(c, al, thick);
    }
    // core: once lit it only fades, and wavers a little as it goes; brightest in the middle of its length and of its width
    float left = pow(clamp(1.0 - q / ${TRAIL.core.toFixed(2)}, 0.0, 1.0), 1.35);
    if (left > 0.0) {
      float along = a / uBox.x, live = (0.72 + 0.5 * nz(vec2(a * 1.7 + seed, q * 7.0))) * (0.72 + 0.55 * exp(-pow((along - 0.45) / 0.34, 2.0)));
      float z = b - (nz(vec2(a * 0.7 + seed, q * 8.0)) - 0.5) * 0.09 * smoothstep(0.02, 0.24, q);
      c += left * live * uSoft * (3.4 * exp(-pow(z / 0.034, 2.0)) * vec3(0.72, 0.9, 1.1) + 1.1 * exp(-pow(z / 0.12, 2.0)) * vec3(0.05, 0.28, 1.0));
    }
    // needle
    if (d < ${TRAIL.needle.toFixed(1)}) {
      float body = smoothstep(0.0, 1.0, d) * pow(1.0 - d / ${TRAIL.needle.toFixed(1)}, 0.75), n = 0.06 * body + 1e-4, u = b / n, v = b / (n * 3.0 + 0.02);
      c += uSoft * (4.6 * exp(-u * u) * vec3(0.88, 0.97, 1.08) + 1.7 * body * exp(-v * v) * vec3(0.02, 0.26, 1.15));
    }
    c *= open; al *= open;
    if (al < 0.003 && c.b < 0.004) discard;
    gl_FragColor = vec4(c, al);
  }`;

export class Trail {
  private readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly U = {
    ...sharedUniforms('uFlashN', 'uGlowN', 'uFlashPos', 'uFlashCol', 'uConeN', 'uConeApex', 'uConeAxis', 'uConeCol', 'uConeDecay', 'uConeLow', 'uAmbient', 'uSunCol', 'uCamFwd', 'uHull'),
    ...CLOUD_FRAME,
    uFrom: { value: new THREE.Vector3() }, uWay: { value: new THREE.Vector3(1, 0, 0) }, uBox: { value: new THREE.Vector2(1, HALF) }, uTime: { value: new THREE.Vector3() }, uSoft: { value: 1 }, uWindBits: { value: 0 }, uWider: { value: 0 },
  };
  private readonly wind;
  private readonly blow = { bits: 0, wider: 0 };
  constructor(scene: THREE.Scene) {
    const material = new THREE.ShaderMaterial({ name: 'trail of the slug', uniforms: this.U, vertexShader: VERT, fragmentShader: FRAG, transparent: true, side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 8;
    this.mesh.visible = false;
    scene.add(this.mesh);
    this.wind = feels(this.mesh);
    smokes(this.mesh, { at: 'vW', late: true, quiet: true }); // it flies under the clouds of others
  }
  show(from: THREE.Vector3, to: THREE.Vector3, age: number, speed: number, seed: number, soft: number): void {
    const { U } = this;
    U.uFrom.value.copy(from);
    U.uWay.value.copy(to).sub(from);
    U.uBox.value.x = U.uWay.value.length();
    U.uWay.value.normalize();
    U.uTime.value.set(age, speed, seed);
    const long = U.uBox.value.x, way = U.uWay.value;
    windOn(this.wind.owner, from.x + (way.x * long) / 2, from.z + (way.z * long) / 2, long / 2, age, this.blow);
    U.uWindBits.value = this.blow.bits;
    U.uWider.value = this.blow.wider;
    U.uSoft.value = soft;
    this.mesh.visible = age > 0 && age < U.uBox.value.x / speed + TRAIL.hangs;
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
