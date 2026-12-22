// The four materials of the whole picture. No texture is painted or loaded: colour, roughness and metalness
// come per vertex from the geometry (geo.js), light comes from lit.js.
//
//   solid   everything the settlers built and the actors: clean colour fields, bevels that catch the light
//   ground  the hostile world: fully matte broken rock (also carries the dark era's gaze sheen)
//   emit    every glowing part of the base in ONE draw call: an additive layer over the lit bases; how bright
//           each part glows is one entry of a small channel array per frame (lamps of room 3, the cables, ...)
//   unlit   tiny emitters that are instanced with the actors (monster eyes, searchlight lenses)
import * as THREE from 'three';
import { lit, sharedUniforms } from './lit.js';
import { CH } from './props.js';
import { GROUND_Y } from './dims.js';

export function makeMaterials() {
  const solid = lit(new THREE.MeshStandardMaterial({ name: 'solid', vertexColors: true, roughness: 0.6, metalness: 0 }), { room: true, vmat: true });
  const ground = lit(new THREE.MeshStandardMaterial({ name: 'ground', vertexColors: true, roughness: 1, metalness: 0 }), { room: true, vmat: false, gaze: true, relief: true });
  const grass = lit(new THREE.MeshStandardMaterial({ name: 'grass', vertexColors: true, roughness: 1, metalness: 0 }), { room: true, vmat: false, gaze: true, relief: true, bend: GROUND_Y - 0.17 });
  const chan = Array.from({ length: CH.COUNT }, () => new THREE.Vector3());
  const emit = new THREE.ShaderMaterial({
    name: 'emit',
    uniforms: { ...sharedUniforms('uTime'), uChan: { value: chan }, uCableFront: { value: -1e9 } },
    vertexColors: true,
    vertexShader: /* glsl */ `
      attribute vec2 aX; // channel, distance along the power line (cables only)
      uniform vec3 uChan[${CH.COUNT}];
      varying vec3 vCol; varying vec2 vCable;
      void main() {
        int ch = int(aX.x + 0.5);
        vCol = color * uChan[ch];
        vCable = vec2(ch == ${CH.CABLE} ? 1.0 : 0.0, aX.y);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uCableFront; uniform float uTime;
      varying vec3 vCol; varying vec2 vCable;
      void main() {
        vec3 c = vCol;
        if (vCable.x > 0.5) {
          // the power line lights up from the generator outward, with a hot head; pulses keep running along it
          float d = uCableFront - vCable.y;
          float on = smoothstep(0.0, 0.25, d);
          float head = exp(-max(d, 0.0) * 1.6) * step(0.0, d);
          float pulse = pow(0.5 + 0.5 * sin(vCable.y * 1.9 - uTime * 6.0), 6.0);
          c *= on * (0.75 + 0.6 * pulse + 2.2 * head);
        }
        gl_FragColor = vec4(c, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const unlit = new THREE.MeshBasicMaterial({ name: 'unlit', toneMapped: false });
  return { solid, ground, grass, emit, unlit, chan };
}
