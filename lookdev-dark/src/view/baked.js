// The baked folds of the dark (tools/bake): how they get onto the graphics card. Each number (relief, slope along, slope
// across) is a grey picture of its own; the files sit in the page itself as text (tools/build.mjs) and are put together ON
// the graphics card into one picture with three channels.
import * as THREE from 'three';

const VS = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
// no vertical flip anywhere: v = 0 is the top row of a picture
const FS = 'uniform sampler2D t0; uniform sampler2D t1; uniform sampler2D t2; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(t0, vUv).r, texture2D(t1, vUv).r, texture2D(t2, vUv).r, 1.0); }';
const text = (id) => { const e = document.getElementById(id); if (!e) throw new Error(`the baked file ${id} is missing`); return e.textContent; };
function bytes(b64) {
  const s = atob(b64.trim()), a = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
  return a;
}

/** Resolves to { texture, height, slope (what a stored 1.0 stands for), bytes }. quality low: half the size. */
export async function loadField(renderer, name, quality) {
  const index = JSON.parse(text(`bake:${name}.json`)), half = quality === 'low' ? 2 : 1, w = index.w / half, h = index.h / half;
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), U = {};
  quad.frustumCulled = false;
  await Promise.all([0, 1, 2].map(async (i) => {
    // the numbers in the file must arrive unchanged: no colour management, no alpha handling
    const bmp = await createImageBitmap(new Blob([bytes(text(`bake:${name}-${i}.avif`))], { type: 'image/avif' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const t = new THREE.Texture(bmp);
    Object.assign(t, { format: THREE.RedFormat, internalFormat: 'R8', type: THREE.UnsignedByteType, flipY: false, premultiplyAlpha: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, colorSpace: THREE.NoColorSpace, needsUpdate: true });
    U[`t${i}`] = { value: t };
  }));
  quad.material = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: U, depthTest: false, depthWrite: false });
  const rt = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, type: THREE.UnsignedByteType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, wrapS: THREE.RepeatWrapping, wrapT: name === 'lie' ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping });
  rt.texture.colorSpace = THREE.NoColorSpace; rt.texture.anisotropy = 4;
  renderer.setRenderTarget(rt); renderer.render(quad, cam); renderer.setRenderTarget(null);
  for (const u of Object.values(U)) { u.value.dispose(); u.value.image.close(); }
  quad.material.dispose(); quad.geometry.dispose();
  return { target: rt, texture: rt.texture, height: index.height, slope: index.slope, bytes: Math.round((w * h * 4 * 4) / 3) };
}
