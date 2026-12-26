/**
 * The shockwave of a great blast: a ring of dense air that runs out over the ground. Nothing in it shines. What lies
 * behind it is seen a little beside its place; in the dark it is not seen at all. All rings are one draw call, laid over the picture with the baked clouds (gl/post.ts).
 */
import * as THREE from 'three';
import { firm } from '../gl/firm';
import { uploadRange } from '../gl/batch';
import { HULL_PARS, sharedUniforms } from '../gl/lit';
import { CLOUD_FRAME } from '../gl/post';
import { smoothstep } from '../noise';

/** Tiles: how thick the front is, and how far it moves what is behind it; how much it brightens and darkens it; its mist; how much of it is left over the base. */
export interface Front { thick: number; shift: number; shade: number; mist: number; home: number }
/** Of a great blast. [Claude, for testing] */
const FRONT: Front = { thick: 0.8, shift: 0.7, shade: 0.1, mist: 0, home: 0.12 };
const ROOM = 8;

export class Rings {
  count = 0;
  private readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly at = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 4), 4);
  private readonly how = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 4), 4);
  private readonly ranges = [0, 1].map(() => ({ start: 0, count: 0 }));

  /** `front`: a weapon may have a ring of its own kind. `order`: what is laid over the picture after it (a lower number is earlier) lies on top of the bent air. */
  constructor(scene: THREE.Scene, order = -2, front = FRONT) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('iAt', this.at);
    g.setAttribute('iHow', this.how);
    g.instanceCount = 0;
    const material = new THREE.ShaderMaterial({
      name: 'rings',
      uniforms: { ...sharedUniforms('uHull', 'uAmbient', 'uSunCol'), tUnder: CLOUD_FRAME.tUnder, uScreen: CLOUD_FRAME.uScreen },
      vertexShader: /* glsl */ `
        attribute vec4 iAt; // x, height, z, how far the front is
        attribute vec4 iHow; // strength, seed, mist, stretch along x
        varying vec2 vP; varying vec2 vAt; varying vec2 vX; varying vec2 vZ; flat varying vec4 vHow; flat varying float vFar;
        void main() {
          vP = position.xz * (iAt.w + 1.6);
          vec3 p = iAt.xyz + vec3(vP.x, 0.0, vP.y);
          vAt = p.xz; vHow = iHow; vFar = iAt.w;
          mat4 m = projectionMatrix * viewMatrix;
          vX = m[0].xy * 0.5; vZ = m[2].xy * 0.5; // one tile east and south, as steps on the picture
          gl_Position = m * vec4(p, 1.0);
          gl_Position.z = 0.0;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tUnder; uniform vec2 uScreen; uniform vec3 uAmbient; uniform vec3 uSunCol;
        ${HULL_PARS}
        varying vec2 vP; varying vec2 vAt; varying vec2 vX; varying vec2 vZ; flat varying vec4 vHow; flat varying float vFar;
        void main() {
          float r = length(vP), a = atan(vP.y, vP.x);
          // the ground is not even: the front runs a little ahead here and stays behind there
          float far = vFar * (1.0 + 0.012 * sin(a * 7.0 + vHow.y * 6.0) + 0.008 * sin(a * 17.0 + vHow.y * 20.0));
          float x = (r - far) / ${front.thick.toFixed(2)}, y = x + 2.6;
          float one = exp(-x * x), two = 0.4 * exp(-y * y * 0.7), k = (one + two) * vHow.x;
          // over the base the air bends less: the walls and rooms stay in their place
          k *= mix(${front.home.toFixed(2)}, 1.0, smoothstep(0.0, 0.8, nmBeside(vAt)));
          if (k < 0.015) discard;
          float push = (x * one + y * two) * vHow.x;
          vec2 way = vP / max(r, 1e-3) * push * -${front.shift.toFixed(2)};
          vec3 c = texture2D(tUnder, gl_FragCoord.xy / uScreen + vX * way.x + vZ * way.y).rgb;
          c *= 1.0 + push * ${front.shade.toFixed(2)};
          float mist = one * vHow.z * ${front.mist.toFixed(2)};
          c = c * (1.0 + mist * 1.6) + (uAmbient * 0.12 + uSunCol * 0.1) * mist;
          gl_FragColor = vec4(c, smoothstep(0.015, 0.16, k));
        }`,
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    });
    firm(material);
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.name = 'rings';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  begin(): void {
    this.count = 0;
  }

  /** `far` = tiles it has come of `reach`. */
  put(x: number, y: number, z: number, far: number, reach: number, seed: number): boolean {
    const k = smoothstep(0.3, 1.6, far) * (1 - smoothstep(0.72, 1, far / reach));
    if (k < 0.01 || this.count >= ROOM) return false;
    const i = this.count++ * 4;
    this.at.set([x, y, z, far], i);
    this.how.set([k, seed, 1 - smoothstep(0.2, 0.75, far / reach), 1], i);
    return true;
  }

  end(): boolean {
    this.mesh.geometry.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    if (this.count > 0) [this.at, this.how].forEach((a, i) => uploadRange(a, this.ranges[i] as { start: number; count: number }, this.count * 4));
    return this.count > 0;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
