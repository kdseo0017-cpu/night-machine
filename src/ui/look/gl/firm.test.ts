import * as THREE from 'three';
import { afterEach, expect, it } from 'vitest';
import { GROUND_Y, WALL_H } from '../dims';
import { firm, firmBase, firmLook, firmTold } from './firm';
import { style } from './lit';

const make = (body = 'gl_FragColor = texture2D(tUnder, gl_FragCoord.xy / uScreen + 0.1);'): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({ name: 'wave', fragmentShader: `uniform sampler2D tUnder; uniform vec2 uScreen;\nvoid main() { ${body} }` });
const lines = style.lines;
afterEach(() => {
  style.lines = lines;
});

it('the game bends as it did: without weapons on trial no shader is touched', () => {
  style.lines = false;
  const m = make();
  firm(m);
  expect(m.fragmentShader).toBe(make().fragmentShader);
  expect(m.uniforms).toEqual({});
});

it('every look at the picture beneath asks for the base first; one that looks at none is a mistake', () => {
  style.lines = true;
  const m = make();
  firm(m);
  expect(m.fragmentShader.split('void main() {')[1]).not.toContain('texture2D(tUnder');
  expect(m.fragmentShader).toContain('nmFirm(tUnder, ');
  expect(() => firm(make('gl_FragColor = vec4(1.0);'))).toThrow('wave');
});

it('a spot of the base in the picture is found on the map of the deck, on the floor and on top of a wall', () => {
  const [w, h] = [40, 30], half = [12, 8] as const;
  const base = (): void => firmBase((x, y) => x >= 10 && x < 19 && y >= 12 && y < 21, w, h);
  style.lines = false;
  base();
  expect(firmTold.uFirmMap.value).toBeNull(); // the game makes no map
  style.lines = true;
  base();
  const camera = new THREE.OrthographicCamera(-half[0], half[0], half[1], -half[1], 1, 200);
  camera.position.set(15, 40, 16 + 20);
  camera.lookAt(15, 0, 16);
  camera.updateMatrixWorld();
  firmLook(camera);
  const at = firmTold.uFirmAt.value;
  for (const [x, y] of [[10.5, 12.5], [18, 20], [22, 9]] as const) for (const [up, more] of [[GROUND_Y, 0], [WALL_H, firmTold.uFirmTop.value]] as const) {
    const p = new THREE.Vector3(x, up, y).project(camera);
    const [u, v] = [(p.x + 1) / 2, (p.y + 1) / 2];
    expect((at.x + u * at.z) * w).toBeCloseTo(x, 4);
    expect((at.y + v * at.w + more) * h).toBeCloseTo(y, 4);
  }
  const { data } = (firmTold.uFirmMap.value as THREE.DataTexture).image as { data: Uint8Array };
  expect([data[12 * w + 10], data[20 * w + 18], data[11 * w + 10], data[12 * w + 19]]).toEqual([255, 255, 0, 0]);
});
