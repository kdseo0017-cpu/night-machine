// After the 3D picture is drawn: 2 stages.
//   1. bloom        bright things (lamps, flashes, the generator core) bleed a little
//   2. finish       tone curve, vignette, and a dither that never lifts pure black
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const Finish = {
  uniforms: { tDiffuse: { value: null }, exposure: { value: 1 }, vignette: { value: 0.3 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float exposure; uniform float vignette; varying vec2 vUv;
    // Tone curve: straight near black (a dark scene must keep its faint detail), rolling off towards white.
    vec3 tone(vec3 c) {
      c *= exposure;
      const float w2 = 20.0;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      vec3 keepHue = c * ((1.0 + l / w2) / (1.0 + l));
      vec3 perChannel = c * (1.0 + c / w2) / (1.0 + c);
      return clamp(mix(keepHue, perChannel, 0.6), 0.0, 1.0);
    }
    vec3 toSrgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec3 c = max(texture2D(tDiffuse, vUv).rgb, 0.0);
      vec2 d = (vUv - 0.5) * vec2(1.0, 0.72);
      c *= mix(1.0, 1.0 - vignette, smoothstep(0.25, 0.75, length(d)));
      c = toSrgb(tone(c));
      float sig = max(c.r, max(c.g, c.b));
      c += (hash(gl_FragCoord.xy) - 0.5) / 255.0 * smoothstep(0.0, 4.0 / 255.0, sig);
      gl_FragColor = vec4(c, 1.0);
    }`,
};

export class Post {
  constructor(renderer, scene, camera, w, h, samples) {
    const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples });
    this.composer = new EffectComposer(renderer, rt);
    this.composer.setPixelRatio(1);
    this.composer.setSize(w, h);
    this.composer.addPass(new RenderPass(scene, camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.5, 0.55, 1.0);
    this.composer.addPass(this.bloom);
    this.finish = new ShaderPass(Finish);
    this.composer.addPass(this.finish);
    this.stages = 2;
  }
  render(look) {
    this.bloom.strength = look.bloom;
    this.finish.uniforms.exposure.value = look.exposure;
    this.finish.uniforms.vignette.value = look.vignette;
    this.composer.render();
  }
}
