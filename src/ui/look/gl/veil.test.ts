import * as THREE from 'three';
import { afterEach, expect, it } from 'vitest';
import { style } from './lit';
import { noShaft, shaft, smokes, underSmoke } from './veil';

const make = (): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> =>
  new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ vertexShader: 'void main() { vec3 p = position; gl_Position = vec4(p, 1.0); }', fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }' }));
const lines = style.lines;
afterEach(() => {
  style.lines = lines;
  noShaft();
});

it('the game carries no map of the smoke: without weapons on trial no shader is touched', () => {
  style.lines = false;
  const a = make(), b = make();
  smokes(a, { at: 'vec3(0.0, nmY, 0.0)', y: 'p.y' });
  underSmoke(a.material, 'p.y', 'vCol');
  expect(a.material.vertexShader).toBe(b.material.vertexShader);
  expect(a.material.fragmentShader).toBe(b.material.fragmentShader);
  expect(a.material.uniforms).toEqual({});
});

it('what smokes ends with the map, inside its main function, and knows its height', () => {
  style.lines = true;
  const { material } = (() => {
    const m = make();
    smokes(m, { at: 'vec3(0.0, nmY, 0.0)', y: 'p.y', low: true });
    return m;
  })();
  expect(material.vertexShader).toMatch(/vVeilY = p\.y;\s*}$/);
  expect(material.fragmentShader).toMatch(/nmVeil\(vec3\(0\.0, vVeilY, 0\.0\)\);\s*}$/);
  expect(material.fragmentShader.indexOf('void nmVeil')).toBeLessThan(material.fragmentShader.indexOf('void main'));
  for (const name of ['uVeil', 'uVeilOn', 'tVeil', 'uShaft']) expect(material.uniforms).toHaveProperty(name);
});

it('of several shafts of light the strongest counts, and none stays for the next picture', () => {
  style.lines = true;
  const m = make();
  smokes(m, { at: 'vec3(0.0)' });
  const at = (m.material.uniforms.uShaft as THREE.IUniform<THREE.Vector4>).value;
  shaft(1, 2, 3, 0.5);
  shaft(4, 5, 6, 0.2);
  expect(at.toArray()).toEqual([1, 2, 3, 0.5]);
  noShaft();
  expect(at.w).toBe(0);
});
