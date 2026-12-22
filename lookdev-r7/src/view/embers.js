// Round 7: burning bits thrown out of the fire. Each one is a short streak along its own way: it is fast at first, the
// air stops it, it sinks, lies on the ground and goes out. When the late shock front blows over it, it is carried along
// and glows up once more. The whole path is worked out in the shader from the age of the blast alone.
import * as THREE from 'three';
import { GROUND_Y } from './dims.js';
import { shared, sharedUniforms } from './lit.js';
import { CLOUD_FRAME, HEAT_COLOR } from './clouds.js';
import { hash2 } from '../core/rng.js';

const COUNT = 260;
const VERT = /* glsl */ `
  attribute vec4 aA; // direction, speed outward, speed upward, start (seconds after the ignition)
  attribute vec4 aB; // life, size, wobble, how hot
  uniform float uAge; uniform vec3 uFrom; uniform vec4 uFront; uniform float uTile; uniform float uGain;
  uniform vec3 uCamRight; uniform vec3 uCamUp; uniform vec3 uCamFwd;
  varying vec2 vQ; varying vec3 vCol; varying float vZ;
  ${HEAT_COLOR}
  float blown = 0.0;
  vec3 way(float t) {
    float k = 1.5 + aB.z, far = (1.0 - exp(-k * t)) / k; vec2 d = vec2(cos(aA.x), sin(aA.x));
    vec3 p = uFrom; p.y += 0.8;
    p.xz += d * (1.6 + aA.y * far) + vec2(sin(t * 2.3 + aB.z * 40.0), cos(t * 1.9 + aB.z * 70.0)) * 0.35 * min(1.0, t);
    p.y = max(${GROUND_Y.toFixed(3)} + 0.06, p.y + aA.z * far * 1.3 - 0.75 * t - 0.12 * t * t);
    float q = (uFront.z - dot(p.xz, uFront.xy)) / max(uFront.w, 0.1) - (uAge - aA.w - t); // seconds since the late front passed it
    if (uFront.w > 0.0 && q > 0.0) { p.xz += uFront.xy * (5.0 + 6.0 * aB.z) * (1.0 - exp(-q / 0.7)); p.y += 0.7 * q * exp(-q / 0.5); blown = (1.0 - exp(-q * 12.0)) * exp(-q / 0.8); } else blown = 0.0;
    return p;
  }
  void main() {
    float t = uAge - aA.w, k = t / aB.x;
    vQ = position.xy * 2.0; vCol = vec3(0.0); vZ = 0.0;
    vec3 b = way(max(0.0, t - 0.03)), a = way(max(t, 0.0));
    float hot = aB.w * exp(-1.9 * k) + 0.55 * blown * step(k, 1.6) , on = step(0.0, t) * max(1.0 - smoothstep(0.8, 1.0, k), blown);
    if (on <= 0.0 || hot < 0.05) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    vec2 u = vec2(dot(a - b, uCamRight), dot(a - b, uCamUp)); float len = length(u); vec2 dir = len > 1e-4 ? u / len : vec2(1.0, 0.0);
    float w = max(aB.y, 1.1 / uTile); // never thinner than a pixel; a thinner one is dimmer instead
    vec2 o = dir * position.x * (len + w * 2.0) + vec2(-dir.y, dir.x) * position.y * w * 2.0;
    vec3 p = (a + b) * 0.5 + uCamRight * o.x + uCamUp * o.y;
    vCol = nmHeat(clamp(hot * 0.75, 0.02, 1.0)) * (9.0 * hot * hot) * on * uGain * (aB.y / w) * (w * 2.0 / (len + w * 2.0) * 0.7 + 0.3);
    vec4 v = viewMatrix * vec4(p, 1.0); vZ = -v.z;
    gl_Position = projectionMatrix * v; gl_Position.z = 0.0;
  }`;
const FRAG = /* glsl */ `
  uniform sampler2D uDepth; uniform vec2 uScreen; uniform float uNear; uniform float uFar;
  varying vec2 vQ; varying vec3 vCol; varying float vZ;
  void main() {
    float scene = uNear + texture2D(uDepth, gl_FragCoord.xy / uScreen).r * (uFar - uNear);
    if (scene < vZ - 0.05) discard;
    float a = max(0.0, 1.0 - dot(vQ, vQ));
    gl_FragColor = vec4(vCol * a * a, 0.0);
  }`;

export class Embers {
  constructor(scene, order) {
    const own = (v) => ({ value: v }), g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1);
    g.index = q.index; g.setAttribute('position', q.attributes.position);
    const A = new Float32Array(COUNT * 4), B = new Float32Array(COUNT * 4);
    for (let i = 0; i < COUNT; i++) {
      const h = (k) => hash2(i, k, 771);
      A.set([h(1) * Math.PI * 2, 5 + 26 * h(2) ** 2.2, 4 + 11 * h(3), 0.04 + 1.5 * h(4) ** 2], i * 4);
      B.set([1.2 + 5.5 * h(5) ** 2, 0.02 + 0.035 * h(6) ** 2, h(7), 0.75 + 0.35 * h(8)], i * 4);
    }
    g.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aB', new THREE.InstancedBufferAttribute(B, 4));
    g.instanceCount = COUNT;
    this.U = { ...sharedUniforms('uCamRight', 'uCamUp', 'uCamFwd'), ...CLOUD_FRAME, uAge: own(0), uFrom: own(new THREE.Vector3()), uFront: own(new THREE.Vector4()), uTile: own(27), uGain: own(1) };
    const m = new THREE.ShaderMaterial({ name: 'embers', uniforms: this.U, vertexShader: VERT, fragmentShader: FRAG, transparent: true, side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.name = 'embers'; this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.visible = false;
    scene.add(this.mesh);
  }
  /** s: seconds since the ignition at (x, z); front: the late front as (direction, line, speed), speed 0 = none. */
  show(x, z, s, front, gain) {
    this.mesh.visible = s > 0;
    this.U.uAge.value = s; this.U.uFrom.value.set(x, GROUND_Y, z); this.U.uFront.value.copy(front); this.U.uGain.value = gain; this.U.uTile.value = shared.uPx.value;
  }
}
