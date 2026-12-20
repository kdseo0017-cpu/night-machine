// Multi-pass lighting: the scene is drawn once per small group of lights and the results are added up,
// so many shadow-casting lamps fit. Then bloom (glow) and a film-like tone curve.
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

export const LAYER_UNLIT = 1;
export const LAYER_LIGHT0 = 10;

const VERT = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

export class Pipeline {
  constructor(canvas, w, h, ss) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    this.renderer.autoClear = false;
    this.w = w;
    this.h = h;
    const W = Math.round(w * ss), H = Math.round(h * ss);
    const mk = (depth) => new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: depth, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.rtA = mk(true);
    this.rtB = mk(true);
    this.addQuad = new FullScreenQuad(
      new THREE.ShaderMaterial({
        uniforms: { t: { value: null } },
        vertexShader: VERT,
        fragmentShader: /* glsl */ `uniform sampler2D t; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(t, vUv).rgb, 1.0); }`,
        blending: THREE.AdditiveBlending,
        depthTest: false,
        depthWrite: false,
        transparent: true,
      }),
    );
    this.bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.6, 0.5, 1.0);
    this.finalQuad = new FullScreenQuad(
      new THREE.ShaderMaterial({
        uniforms: { t: { value: null }, exposure: { value: 1 }, vignette: { value: 0.25 }, texel: { value: new THREE.Vector2(1 / W, 1 / H) }, lift: { value: new THREE.Vector3(0, 0, 0) }, sat: { value: 1 } },
        vertexShader: VERT,
        fragmentShader: /* glsl */ `
          uniform sampler2D t; uniform float exposure; uniform float vignette; uniform vec2 texel; uniform vec3 lift; uniform float sat;
          varying vec2 vUv;
          vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0); }
          float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
          void main(){
            vec3 c = texture2D(t, vUv).rgb;
            c = max(c, 0.0) * exposure;
            vec2 q = vUv - 0.5;
            c *= 1.0 - vignette * smoothstep(0.35, 0.9, length(q * vec2(1.0, 0.8)) * 1.4);
            float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
            c = mix(vec3(l), c, sat);
            c = aces(c);
            c = pow(c, vec3(1.0/2.2));
            c += lift;
            c += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
            gl_FragColor = vec4(c, 1.0);
          }`,
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.emissive = [];
  }

  /**
   * look: { passes, clear:[r,g,b], exposure, bloom:[strength, radius, threshold], vignette, sat }
   * Lights sit on layer LAYER_LIGHT0 + passIndex. Pass 0 also draws the unlit glow meshes.
   */
  render(scene, camera, look) {
    const r = this.renderer;
    const t0 = performance.now();
    camera.layers.set(0);
    camera.layers.enable(LAYER_UNLIT);
    camera.layers.enable(LAYER_LIGHT0);
    look.onPass?.(0);
    r.setRenderTarget(this.rtA);
    r.setClearColor(new THREE.Color().setRGB(...(look.clear || [0, 0, 0])), 1);
    r.clear();
    r.render(scene, camera);
    r.setClearColor(0x000000, 1);
    const saved = this.emissive.map((m) => m.emissiveIntensity);
    this.emissive.forEach((m) => (m.emissiveIntensity = 0));
    for (let k = 1; k < look.passes; k++) {
      camera.layers.set(0);
      camera.layers.enable(LAYER_LIGHT0 + k);
      look.onPass?.(k);
      r.setRenderTarget(this.rtB);
      r.clear();
      r.render(scene, camera);
      r.setRenderTarget(this.rtA);
      this.addQuad.material.uniforms.t.value = this.rtB.texture;
      this.addQuad.render(r);
    }
    this.emissive.forEach((m, i) => (m.emissiveIntensity = saved[i]));
    const [bs, br, bt] = look.bloom || [0.6, 0.5, 1.0];
    if (bs > 0) {
      this.bloom.strength = bs;
      this.bloom.radius = br;
      this.bloom.threshold = bt;
      this.bloom.render(r, null, this.rtA, 0, false);
    }
    r.setRenderTarget(null);
    const u = this.finalQuad.material.uniforms;
    u.t.value = this.rtA.texture;
    u.exposure.value = look.exposure ?? 1;
    u.vignette.value = look.vignette ?? 0.25;
    u.sat.value = look.sat ?? 1;
    this.finalQuad.render(r);
    return performance.now() - t0;
  }
}
