/**
 * What rises from burning thermite: a white-hot root that tears off into thin pale smoke, computed as a real gas flow
 * (tools/range/bake-thermite.cpp) and seen straight from above, so that it may lie in any wind. All of them are one draw
 * call, laid over the finished picture. Its fire is added; its smoke is lit by the sky, the lamps, and its own root.
 */
import * as THREE from 'three';
import { smokes } from '../gl/veil';
import { uploadRange } from '../gl/batch';
import type { Bake } from '../gl/baked';
import { looped } from '../gl/fire';
import { HULL_PARS, LIGHT_PARS, MAX_FLASH, sharedUniforms } from '../gl/lit';
import { CLOUD_FRAME } from '../gl/post';
import { feels, WIND_ON } from '../gl/wind';

export interface Root {
  x: number;
  y: number;
  z: number;
  /** Tiles per tile of the simulation; seconds of its own. */
  size: number;
  t: number;
  mirrored: boolean;
  /** How hot the root is, 0-1, and how thick the smoke. */
  heat: number;
  smoke: number;
  /** Which way it streams, counted from the wind: in the air what drags it along is its own speed. */
  turn?: number;
  /** How much of it is earth instead of smoke, 0-1: brown and dense. */
  earth?: number;
}
/** How steeply the smoke rises while the wind carries it. */
const RISE = 0.34;
/** Meshes of its net, along it and across. */
const NET = [8, 4] as const;

export class Roots {
  count = 0;
  private readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly data: THREE.InstancedBufferAttribute[];
  private readonly ranges = [0, 1, 2].map(() => ({ start: 0, count: 0 }));

  /** `wind` = which way it blows, on the map. */
  constructor(scene: THREE.Scene, private readonly room: number, private readonly bake: Bake, order: number, wind: number) {
    const s = bake.steady ?? { x0: 0, long: 1, wide: 1, fps: 20, loop: [0, 1], dies: 0 };
    const g = new THREE.InstancedBufferGeometry();
    // A net, so that the wind can bend it (gl/wind.ts).
    const at: number[] = [], index: number[] = [];
    for (let j = 0; j <= NET[1]; j++) for (let i = 0; i <= NET[0]; i++) at.push(i / NET[0], j / NET[1] - 0.5, 0);
    for (let j = 0; j < NET[1]; j++) for (let i = 0; i < NET[0]; i++) {
      const a = j * (NET[0] + 1) + i, b = a + NET[0] + 1;
      index.push(a, a + 1, b + 1, a, b + 1, b);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    g.setIndex(index);
    this.data = ['iAt', 'iNow', 'iHow'].map((name) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(room * 4), 4);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    });
    g.instanceCount = 0;
    const material = new THREE.ShaderMaterial({
      name: 'roots',
      uniforms: {
        ...sharedUniforms('uFlashN', 'uGlowN', 'uFlashPos', 'uFlashCol', 'uConeN', 'uConeApex', 'uConeAxis', 'uConeCol', 'uConeDecay', 'uConeLow', 'uAmbient', 'uSunDir', 'uSunCol', 'uHull', 'uEat', 'uEatBand', 'uEatCol'),
        ...CLOUD_FRAME, tA: { value: bake.stacks.a }, tAux: { value: bake.stacks.aux }, uWay: { value: new THREE.Vector2(Math.cos(wind), Math.sin(wind)) },
      },
      vertexShader: /* glsl */ `
        attribute vec4 iAt; // place, size
        attribute vec4 iNow; // two moments, share of the second, -1 = mirrored
        attribute vec4 iHow; // heat, smoke, turn, earth
        uniform vec2 uWay; uniform vec3 uAmbient; uniform vec3 uSunCol; uniform vec3 uSunDir;
        ${LIGHT_PARS}
        ${WIND_ON}
        varying float vLeft;
        varying vec2 vUv; varying vec3 vP; varying vec3 vSky; flat varying vec4 vNow; flat varying vec4 vHow;
        void main() {
          float along = ${s.x0.toFixed(4)} + position.x * ${s.long.toFixed(4)}, aside = position.y * ${s.wide.toFixed(4)};
          float tc = cos(iHow.z), ts = sin(iHow.z); vec2 way = vec2(uWay.x * tc - uWay.y * ts, uWay.x * ts + uWay.y * tc);
          vec3 p = iAt.xyz + vec3(way.x * along - way.y * aside, max(along, 0.0) * ${RISE.toFixed(2)}, way.y * along + way.x * aside) * iAt.w;
          vLeft = 1.0;
          if (uWindN > 0) { // the root itself stays where it burns: only what streams off it is blown aside
            vec3 on = p; float free = smoothstep(0.1, 1.4, along), left = nmWindOn(on, -1.0, uWindOwner); p = mix(p, on, free); vLeft = mix(1.0, left, free);
          }
          vUv = vec2(position.x, position.y * iNow.w + 0.5); vP = p; vNow = iNow; vHow = iHow;
          vec3 L = uAmbient * 0.36 + uSunCol * max(uSunDir.y, 0.0) * 0.36;
          vec3 m = iAt.xyz + vec3(way.x, 0.6, way.y) * iAt.w * (0.6 + position.x * 2.0);
          for (int i = 0; i < ${MAX_FLASH}; i++) { if (i >= uGlowN) break; float d = max(distance(uFlashPos[i].xyz, m), 0.9); L += uFlashCol[i] * nmFlashAtt(d, uFlashPos[i].w) * 0.2; }
          for (int i = 0; i < 6; i++) { if (i >= uConeN) break; vec3 toL; L += uConeCol[i].rgb * nmConeSoft(m, i, toL) * 0.16; }
          vSky = L * (1.0 - 0.35 * smoothstep(0.2, 1.0, uSunCol.g * max(uSunDir.y, 0.0)));
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
          gl_Position.z = 0.0;
        }`,
      fragmentShader: /* glsl */ `
        precision highp sampler2DArray;
        uniform sampler2DArray tA; uniform sampler2DArray tAux; uniform sampler2D uDepth; uniform vec2 uScreen; uniform float uNear; uniform float uFar; uniform vec3 uCamPos; uniform vec3 uCamFwd;
        uniform float uEat; uniform vec2 uEatBand; uniform vec3 uEatCol;
        ${HULL_PARS}
        varying float vLeft;
        varying vec2 vUv; varying vec3 vP; varying vec3 vSky; flat varying vec4 vNow; flat varying vec4 vHow;
        const vec2 SIZE = vec2(${s.long.toFixed(4)}, ${s.wide.toFixed(4)});
        vec2 move(vec2 e) { vec2 v = e * 2.0 - 1.0; return v * abs(v) * 30.0; }
        // light from above, coverage, fire, light of its own root
        vec4 one(float layer, float dt) {
          vec2 uv = vUv - move(texture(tAux, vec3(vUv, layer)).xy) * dt / SIZE;
          vec4 a = texture(tA, vec3(uv, layer));
          vec2 e = step(vec2(0.0), uv) * step(uv, vec2(1.0));
          return vec4(a.r * a.r, a.g, (exp2(a.b * 8.588715) - 1.0) / 6.0, a.a * a.a) * e.x * e.y;
        }
        void main() {
          vec4 q = mix(one(vNow.x, vNow.z * ${(1 / s.fps).toFixed(5)}), one(vNow.y, (vNow.z - 1.0) * ${(1 / s.fps).toFixed(5)}), vNow.z);
          float along = ${s.x0.toFixed(4)} + vUv.x * SIZE.x;
          // cream at the root, peach, salmon where it tears off
          float f = q.z * vHow.x, show = f * f / (f + 0.35), h = clamp(f * 0.42, 0.0, 1.0) * (1.0 - smoothstep(0.15, 1.3, along) * 0.55);
          vec3 fire = mix(vec3(1.0, 0.27, 0.13), mix(vec3(1.0, 0.45, 0.2), vec3(1.0, 0.62, 0.27), smoothstep(0.25, 0.7, h)), smoothstep(0.02, 0.35, h)) * min(show * 1.15, 2.1);
          q.xyw *= vLeft;
          float a = q.y * vHow.y;
          vec3 own = mix(vec3(1.0, 0.76, 0.5), vec3(1.0, 0.68, 0.48), smoothstep(0.1, 1.1, along)) * q.w * 4.6 * vHow.x;
          vec3 c = mix(vec3(0.66, 0.65, 0.63), vec3(0.3, 0.185, 0.095), vHow.w) * (vSky * (0.35 * q.y + 0.65 * q.x) + own * q.y) * vHow.y;
          float eaten = uEat * smoothstep(uEatBand.x, uEatBand.y, nmAway(vP.xz));
          c = mix(c, uEatCol * a, eaten * 0.85);
          float near = dot(vP - uCamPos, uCamFwd), scene = uNear + texture2D(uDepth, gl_FragCoord.xy / uScreen).r * (uFar - uNear);
          float k = smoothstep(-0.35, 0.05, scene - near) * smoothstep(-0.02, 0.35, nmBeside(vP.xz));
          gl_FragColor = vec4((c + fire * (1.0 - 0.5 * eaten)) * k, a * k * (1.0 - 0.6 * eaten));
          if (max(gl_FragColor.a, gl_FragColor.r) < 0.003) discard;
        }`,
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    material.uniforms.uCamFwd = sharedUniforms('uCamFwd').uCamFwd as THREE.IUniform;
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.name = 'roots';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.mesh.visible = false;
    scene.add(this.mesh);
    feels(this.mesh);
    smokes(this.mesh, { at: 'vP' });
  }

  begin(): void {
    this.count = 0;
  }
  put(o: Root): void {
    if (this.count >= this.room || (o.heat <= 0.01 && o.smoke <= 0.01)) return;
    const { fps, loop } = this.bake.steady as NonNullable<Bake['steady']>;
    const i = this.count++ * 4;
    const [at, now, how] = this.data as [THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute];
    at.set([o.x, o.y, o.z, o.size], i);
    now.set([...looped(loop, o.t * fps), o.mirrored ? -1 : 1], i);
    how.set([o.heat, o.smoke, o.turn ?? 0, o.earth ?? 0], i);
  }
  end(): boolean {
    this.mesh.geometry.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    if (this.count > 0) this.data.forEach((a, i) => uploadRange(a, this.ranges[i] as { start: number; count: number }, this.count * 4));
    return this.count > 0;
  }
  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
