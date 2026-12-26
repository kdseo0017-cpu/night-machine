/**
 * The pictures on the build buttons: the things of the kit as they look in the game, seen from as high, in one even
 * light. They are drawn once, all into one small picture that is read back when the graphics card has got to it: at the
 * start it has shaders to build, and nobody waits for a button.
 */
import * as THREE from 'three';
import type { Portrayed } from '../painter';
import { TILT } from './dims';
import { RIG_COLOR, RIG_MOVE, RIG_NORMAL, RIG_PARS } from './gl/lit';
import { KIT } from './kit';
import { rest, restState } from './kit/types';
import type { RigUniforms } from './models';
import { Stamper } from './stamp';

/** Tiles left free around a thing, and around a gun, whose barrel reaches out of its tile; and how it is turned. */
const ROOM = { edge: 0.06, gun: 0.2 };
const AIM = -0.6;

function paper(rig?: RigUniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'portrait',
    vertexColors: true,
    defines: { NM_RIG: rig ? 1 : 0 },
    uniforms: { ...rig },
    vertexShader: /* glsl */ `
      varying vec3 vN; varying vec3 vPaint; varying vec3 vNmGlow;
      #if NM_RIG == 1
      attribute vec4 aMat;
      ${RIG_PARS}
      #endif
      void main() {
        vec3 objectNormal = normal, transformed = position;
        vec3 vColor = color;
        vNmGlow = vec3(0.0);
        #if NM_RIG == 1
          ${RIG_NORMAL}
          ${RIG_MOVE}
          ${RIG_COLOR}
        #elif defined(USE_INSTANCING_COLOR)
          vColor *= instanceColor;
        #endif
        vPaint = vColor;
        vN = mat3(instanceMatrix) * objectNormal;
        gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(transformed, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vN; varying vec3 vPaint; varying vec3 vNmGlow;
      void main() {
        vec3 n = normalize(vN + 1e-5);
        float sun = max(0.0, dot(n, normalize(vec3(-0.55, 0.75, -0.45))));
        vec3 c = vPaint * (0.24 + 0.26 * max(0.0, n.y) + 1.35 * sun) + vNmGlow;
        gl_FragColor = vec4(pow(1.0 - exp(-1.35 * c), vec3(1.0 / 2.2)), 1.0);
      }`,
  });
}

export async function portraits(renderer: THREE.WebGLRenderer, things: readonly Portrayed[], size: number): Promise<Map<string, ImageData>> {
  const known = things.filter(({ def }) => KIT[def]);
  const out = new Map<string, ImageData>();
  if (known.length === 0) return out;
  const scene = new THREE.Scene();
  const stamper = new Stamper(scene, paper, true);
  const sheet = new THREE.WebGLRenderTarget(size, size * known.length, { samples: 4 });
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 40);
  camera.up.set(0, 0, -1);
  const tilt = (TILT * Math.PI) / 180;
  camera.position.set(0, 20 * Math.sin(tilt), 20 * Math.cos(tilt));
  camera.lookAt(0, 0, 0);
  const state = rest(restState());
  Object.assign(state, { seed: 1, grow: 1, awake: 1, fuel: 0.7 });
  const [target, clear, alpha] = [renderer.getRenderTarget(), renderer.getClearColor(new THREE.Color()), renderer.getClearAlpha()];
  renderer.setClearColor(0x000000, 0);
  known.forEach(({ def, w, h, gun }, i) => {
    const kit = KIT[def];
    if (!kit) return;
    // What hangs on the hull takes no tile of its own.
    const reach = 'reaches' in kit ? (kit.reaches ?? 0) : 0;
    stamper.begin();
    stamper.put(kit, { w, h, stage: 0, variant: 0 }, -reach / 2, 0, 0, gun ? AIM : 0, state, 0, undefined, kit.times);
    stamper.end();
    const half = Math.max(w, h, reach) / 2 + (gun ? ROOM.gun : ROOM.edge);
    Object.assign(camera, { left: -half, right: half, top: half, bottom: -half });
    camera.updateProjectionMatrix();
    sheet.viewport.set(0, i * size, size, size);
    sheet.scissor.copy(sheet.viewport);
    sheet.scissorTest = true;
    renderer.setRenderTarget(sheet);
    renderer.clear();
    renderer.render(scene, camera);
  });
  const all = new Uint8Array(size * size * known.length * 4);
  const read = renderer.readRenderTargetPixelsAsync(sheet, 0, 0, size, size * known.length, all);
  renderer.setRenderTarget(target);
  renderer.setClearColor(clear, alpha);
  stamper.dispose();
  try {
    await read;
  } finally {
    sheet.dispose();
  }
  known.forEach(({ def }, i) => {
    const picture = new ImageData(size, size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const from = ((i * size + size - 1 - y) * size + x) * 4;
      const to = (y * size + x) * 4;
      const a = all[from + 3] as number;
      picture.data[to + 3] = a;
      // At its edge a thing is mixed with nothing, which is black here.
      for (let k = 0; k < 3; k++) picture.data[to + k] = a > 0 ? ((all[from + k] as number) * 255) / a : 0;
    }
    out.set(def, picture);
  });
  return out;
}
