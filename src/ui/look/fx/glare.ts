/**
 * A lens that the great white light goes through: for a moment too bright to look at. White glare in its glass, split into
 * colours only at the rim of the glare, and against it the post and the wall it stands on are black. No rays and no star:
 * nothing is drawn but light that falls off, and what stands in its way. One flat piece for each lens, in one draw call.
 */
import * as THREE from 'three';
import { sharedUniforms } from '../gl/lit';
import { CLOUD_FRAME } from '../gl/post';

const MOST = 2;
/** Tiles: how far its light is seen, half the width of the white. [Claude, for testing] */
const SIZE = { far: 8, white: 0.42 };

/** The way the light goes on from the first lens, as it is seen in the picture (right, up), one long. */
export interface Way {
  x: number;
  y: number;
}
const VERT = /* glsl */ `
  attribute float aOf; uniform vec4 uAt[${MOST}];
  varying vec2 vP; varying float vK; varying vec3 vW; varying float vH;
  void main() {
    vec4 at = uAt[int(aOf + 0.5)]; vP = position.xy * ${SIZE.far.toFixed(1)}; vK = at.w; vH = at.y;
    vW = vec3(at.x + vP.x, at.y, at.z - vP.y);
    gl_Position = at.w > 0.003 ? projectionMatrix * viewMatrix * vec4(vW, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
    gl_Position.z = 0.0;
  }`;
const FRAG = /* glsl */ `
  uniform sampler2D uDepth; uniform vec2 uScreen; uniform float uNear; uniform float uFar; uniform vec3 uCamPos; uniform vec3 uCamFwd; uniform vec2 uWay; uniform float uBare;
  varying vec2 vP; varying float vK; varying vec3 vW; varying float vH;
  void main() {
    float r = length(vP); if (r > ${SIZE.far.toFixed(1)}) discard;
    // how high whatever is seen here stands: the shaft and the iron of the head hide the light from us, the walls far below do not
    float scene = uNear + texture2D(uDepth, gl_FragCoord.xy / uScreen).r * (uFar - uNear), h = vW.y + uCamFwd.y * (scene - dot(vW - uCamPos, uCamFwd));
    float solid = smoothstep(1.7, 2.4, h) * smoothstep(3.4, 1.7, r);
    // where the light itself goes on nothing stands before it
    solid *= 1.0 - step(0.1, dot(uWay, uWay)) * smoothstep(-0.45, -0.25, dot(vP, uWay)) * smoothstep(0.4, 0.3, abs(vP.x * uWay.y - vP.y * uWay.x));
    float strong = min(vK, 1.0);
    vec3 q = r * vec3(0.94, 1.0, 1.07), white = smoothstep(vec3(${(SIZE.white * 1.5).toFixed(3)}), vec3(${(SIZE.white * 0.75).toFixed(3)}), q / (0.5 + 0.35 * strong + 0.75 * max(0.0, vK - 0.5)));
    vec3 air = (0.1 + 0.25 * max(0.0, vK - 0.5)) / (0.1 + q * q) * smoothstep(${SIZE.far.toFixed(1)}, 1.5, r);
    white *= 1.0 - uBare; air *= 1.0 - 0.7 * uBare;
    vec3 c = white * 2.6 + air * 1.5 * (1.0 - 0.9 * solid * (1.0 - white.g));
    gl_FragColor = vec4(c * vK, clamp(0.88 * solid * min(vK * 4.0, 1.0) * (1.0 - white.g), 0.0, 1.0));
  }`;

export class Glare {
  private readonly at = { value: Array.from({ length: MOST }, () => new THREE.Vector4()) };
  private readonly way = { value: new THREE.Vector2() };
  private readonly bare = { value: 0 };
  private readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

  constructor(scene: THREE.Scene) {
    const g = new THREE.BufferGeometry(), P: number[] = [], of: number[] = [], I: number[] = [];
    for (let i = 0; i < MOST; i++) {
      P.push(-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0);
      of.push(i, i, i, i);
      I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('aOf', new THREE.Float32BufferAttribute(of, 1));
    g.setIndex(I);
    const uniforms = { ...sharedUniforms('uCamFwd'), ...CLOUD_FRAME, uAt: this.at, uWay: this.way, uBare: this.bare };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      name: 'glare', uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 23;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }
  /** `k` = 1 while it cannot be looked at, less while the light only goes through it. `way`: iron is not dark before the light there; without it, dark all round. `bare`: the glass itself can still be looked at. */
  show(lenses: readonly { x: number; h: number; y: number; k: number }[], way: Way | null = null, bare = false): boolean {
    this.bare.value = bare ? 1 : 0;
    this.mesh.visible = false;
    this.way.value.set(way?.x ?? 0, way?.y ?? 0);
    this.at.value.forEach((v, i) => {
      const l = lenses[i];
      v.set(l?.x ?? 0, l?.h ?? 0, l?.y ?? 0, l?.k ?? 0);
      if (v.w > 0.003) this.mesh.visible = true;
    });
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
