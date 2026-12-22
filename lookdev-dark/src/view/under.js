// What lies under the sheet. Seen from straight above, everything the sheet can lie on (rocks, monsters caught by the
// front, the walls of a swallowed base, the things that crawl beneath it) is drawn once more as nothing but its height,
// small, into a picture of its own. Five quick passes then let every height hang out to its sides, less and less with the
// distance: a sheet does not follow what it covers, it stretches from top to top. Any base and any ground work, nothing of
// this is baked. The picture is pinned to the ground, so that shapes do not swim while the machine drives.
import * as THREE from 'three';
import { DK } from './darkfield.js';
import { GROUND_Y } from './dims.js';

export const UNDER = 5; // the layer of everything the sheet can lie on
const VS = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export class Under {
  constructor(renderer, quality) {
    this.renderer = renderer;
    this.w = quality === 'low' ? 320 : 512; this.h = Math.round(this.w * 0.5938 / 2) * 2;
    const make = () => new THREE.WebGLRenderTarget(this.w, this.h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.a = make(); this.b = make();
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60);
    this.cam.up.set(0, 0, -1); this.cam.layers.set(UNDER);
    this.lift = { value: 0 };
    // heights only, the highest wins
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uLift: this.lift },
      vertexShader: `varying float vH; uniform float uLift; void main() { vec4 p = vec4(position, 1.0);
        #ifdef USE_INSTANCING
        p = instanceMatrix * p;
        #endif
        p = modelMatrix * p; vH = p.y - uLift - (${GROUND_Y.toFixed(3)}); gl_Position = projectionMatrix * viewMatrix * p; }`,
      fragmentShader: 'varying float vH; void main() { gl_FragColor = vec4(max(vH, 0.0), 0.0, 0.0, 1.0); }',
      depthTest: false, depthWrite: false, side: THREE.DoubleSide, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: { t: { value: null }, uT: { value: new THREE.Vector2(1 / this.w, 1 / this.h) }, uK: { value: new THREE.Vector4() } }, vertexShader: VS, depthTest: false, depthWrite: false,
      // each step looks farther out, lets less through, and rounds what it finds a little more
      fragmentShader: `uniform sampler2D t; uniform vec2 uT; uniform vec4 uK; varying vec2 vUv;
        void main() { float m = texture2D(t, vUv).r, s = 0.0;
          for (int i = 0; i < 8; i++) { float a = float(i) * 0.785398 + uK.z; float v = texture2D(t, vUv + vec2(cos(a), sin(a)) * uT * uK.x).r; m = max(m, v * uK.y); s += v; }
          gl_FragColor = vec4(mix(m, s * 0.125, uK.w), 0.0, 0.0, 1.0); }`,
    }));
    this.quad.frustumCulled = false;
    this.qcam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    DK.uDkUnder.value = this.a.texture;
    this.passes = 0;
  }
  /** Where the picture looks: the view and a rim around it, pinned to the ground. */
  sync(list, half, lift) {
    const O = list.machine.offset, rim = 3.5, tw = (half.x + rim) * 2, th = tw * this.h / this.w, px = tw / this.w;
    const snap = (v, o) => Math.round((v + o) / px) * px - o;
    const cx = snap(list.camera.x, O.x), cz = snap(list.camera.y, O.y);
    Object.assign(this.cam, { left: -tw / 2, right: tw / 2, top: th / 2, bottom: -th / 2 });
    this.cam.updateProjectionMatrix();
    this.cam.position.set(cx, 40, cz); this.cam.lookAt(cx, 0, cz); this.cam.updateMatrixWorld();
    this.lift.value = lift;
    DK.uDkUnderR.value.set(cx - tw / 2, cz + th / 2, 1 / tw, -1 / th);
    this.tile = this.w / tw; // texels per tile
  }
  render(scene) {
    const r = this.renderer, was = scene.overrideMaterial, auto = r.shadowMap.autoUpdate, clear = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha();
    r.shadowMap.autoUpdate = false;
    scene.overrideMaterial = this.mat;
    r.setClearColor(0x000000, 1); r.setRenderTarget(this.a); r.clear(true, false, false); r.render(scene, this.cam);
    scene.overrideMaterial = was; r.shadowMap.autoUpdate = auto; r.setClearColor(clear, alpha);
    const U = this.quad.material.uniforms; let from = this.a, to = this.b;
    for (let i = 0; i < 5; i++) {
      const step = this.tile * [0.14, 0.28, 0.5, 0.85, 0.3][i];
      U.t.value = from.texture; U.uK.value.set(step, [0.93, 0.87, 0.78, 0.66, 0][i], i * 0.39, [0.1, 0.2, 0.3, 0.4, 0.5][i]);
      r.setRenderTarget(to); r.render(this.quad, this.qcam);
      const s = from; from = to; to = s;
    }
    DK.uDkUnder.value = from.texture;
    r.setRenderTarget(null);
  }
}
