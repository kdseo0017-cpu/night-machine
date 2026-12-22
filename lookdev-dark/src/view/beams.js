// Volumetric beams: searchlights and headlights as cones of lit air, not as pools painted on the floor.
// One mesh, one draw call, up to four cones. Each cone is placed by the vertex shader straight from the shared
// cone array (the same numbers that drive the real spot lamps), so the beam always starts at its lamp and
// follows its target. The fragment shader walks the view ray through the cone and adds up the light the dust
// in the air scatters back: it falls off with distance, fades to nothing at the cone's edge, and the dust in it
// flows on the wind and falls behind when the machine drives (in whatever direction it drives).
import * as THREE from 'three';
import { sharedUniforms, LIGHT_PARS, MAX_CONE } from './lit.js';
import { GROUND_Y } from './dims.js';
import { DK, DARK_SKY, DARK_PARS, DARK_FREE } from './darkfield.js';

const SEG = 20;

export class Beams {
  constructor(scene, quality) {
    const pos = [], cone = [], idx = [];
    for (let c = 0; c < MAX_CONE; c++) {
      const o = pos.length / 3;
      pos.push(0, 0, 0);
      for (let i = 0; i < SEG; i++) { const a = (i / SEG) * Math.PI * 2; pos.push(Math.cos(a), Math.sin(a), 1); }
      pos.push(0, 0, 1);
      for (let i = 0; i < SEG + 2; i++) cone.push(c);
      for (let i = 0; i < SEG; i++) { const a = o + 1 + i, b = o + 1 + ((i + 1) % SEG); idx.push(o, a, b, o + SEG + 1, b, a); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aCone', new THREE.Float32BufferAttribute(cone, 1));
    g.setIndex(idx);
    const steps = quality === 'low' ? 6 : 10;
    this.material = new THREE.ShaderMaterial({
      name: 'beams', defines: { NM_WAY: 0 },
      uniforms: { ...DK, ...sharedUniforms('uFlashN', 'uGlowN', 'uFlashPos', 'uFlashCol', 'uConeN', 'uConeApex', 'uConeAxis', 'uConeCol', 'uConeDecay', 'uCamFwd', 'uTime'), uGain: { value: 1 }, uOff: { value: new THREE.Vector2() } },
      vertexShader: /* glsl */ `
        attribute float aCone;
        ${LIGHT_PARS}
        varying vec3 vW; varying float vI;
        void main() {
          int i = int(aCone + 0.5);
          if (i >= uConeN) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          vec3 ax = uConeAxis[i].xyz;
          vec3 u = normalize(cross(ax, abs(ax.y) < 0.95 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
          vec3 v = cross(ax, u);
          float c = uConeAxis[i].w, reach = uConeApex[i].w;
          float wide = sqrt(max(0.0, 1.0 - c * c)) / c * 1.04;
          vW = uConeApex[i].xyz + (ax + (u * position.x + v * position.y) * wide) * position.z * reach;
          vI = aCone;
          gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uCamFwd; uniform float uTime; uniform float uGain; uniform vec2 uOff;
        ${LIGHT_PARS}
        ${DARK_SKY}
        ${DARK_PARS}
        ${DARK_FREE}
        varying vec3 vW; varying float vI;
        float h3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
        float n3(vec3 p) {
          vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y),
                     mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
        }
        void main() {
          int i = int(vI + 0.5);
          vec3 apex = uConeApex[i].xyz, ax = uConeAxis[i].xyz, d = uCamFwd;
          float c2 = uConeAxis[i].w * uConeAxis[i].w;
          // where the view ray is inside the cone: (v . ax)^2 >= cos^2 * |v|^2
          vec3 co = vW - apex;
          float da = dot(d, ax), ca = dot(co, ax);
          float A = da * da - c2, B = 2.0 * (da * ca - c2 * dot(d, co)), C = ca * ca - c2 * dot(co, co);
          float disc = B * B - 4.0 * A * C;
          if (A >= 0.0 || disc <= 0.0) discard;
          float sq = sqrt(disc), t0 = (-B + sq) / (2.0 * A), t1 = (-B - sq) / (2.0 * A);
          if (dot(co + d * (t0 + t1) * 0.5, ax) < 0.0) discard;
          // the ground ends the beam
          float tg = (${GROUND_Y.toFixed(2)} - vW.y) / d.y;
          t1 = min(t1, tg);
          if (t1 <= t0) discard;
          float dt = (t1 - t0) / float(${steps}), sum = 0.0;
          for (int k = 0; k < ${steps}; k++) {
            vec3 p = vW + d * (t0 + (float(k) + 0.5) * dt);
            // lit air, softer than the pool on the ground: brightest on the axis and fading to nothing at the
            // edge (no rim to see), dying away with distance well before the lamp's reach, no hot spike at the lamp
            vec3 v = p - apex;
            float dl = max(length(v), 1e-3), cc = dot(v, ax) / dl;
            float e = clamp((cc - uConeAxis[i].w) / (1.0 - uConeAxis[i].w), 0.0, 1.0);
            float x = dl / uConeApex[i].w, win = clamp(1.0 - x * x * x, 0.0, 1.0);
            float att = e * e * (3.0 - 2.0 * e) * win * win / max(pow(dl, uConeDecay), 0.7);
            // dust in the air: it hangs in the world (so it falls behind a running machine), thicker near the
            // ground, and drifts through the beam on the wind
            vec3 q = (p + vec3(uOff.x, 0.0, uOff.y)) * vec3(0.55, 1.4, 0.55) + vec3(uTime * 0.22, -uTime * 0.04, uTime * 0.13);
            float dust = 0.3 + 1.7 * n3(q) * n3(q * 2.7 + 7.0);
            sum += att * dust * (1.0 + 0.5 * smoothstep(1.2, ${GROUND_Y.toFixed(2)}, p.y));
          }
          // the dark swallows the beam where it begins
          vec3 at = vW + d * mix(t0, t1, 0.6);
          gl_FragColor = vec4(uConeCol[i].rgb * sum * dt * uGain * nmDkFree(at.xz, 0.9), 1.0);
        }`,
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.BackSide,
    });
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.name = 'beams';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 7;
    scene.add(this.mesh);
  }

  sync(list, now, coneN) {
    this.mesh.visible = coneN > 0 && now.beam > 0;
    this.material.uniforms.uGain.value = 0.085 * now.beam;
    this.material.uniforms.uOff.value.set(list.machine.offset.x, list.machine.offset.y);
  }
}
