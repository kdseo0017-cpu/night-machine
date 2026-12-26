import * as THREE from 'three';
import { afterEach, expect, it } from 'vitest';
import { style } from './lit';
import { puffMaterial } from './sprites';
import { feels, WIND, WIND_UNIFORMS as U, wind, windBox, windOn } from './wind';

const lines = style.lines;
afterEach(() => {
  style.lines = lines;
  wind.begin();
  wind.end(false);
});
const on = (owner: number, x: number, z: number, half = 1, since = 100): { bits: number; wider: number } => {
  const out = { bits: 0, wider: 0 };
  windOn(owner, x, z, half, since, out);
  return out;
};
const slug = (age: number): void => wind.slit(5, { x: 0, y: 1, z: 0 }, { x: 40, y: 0, z: 0 }, 0.3, age, 170);

it('the game carries no wind: without weapons on trial no puff is touched', () => {
  style.lines = false;
  expect(puffMaterial().vertexShader).not.toContain('nmWindOn');
  style.lines = true;
  expect(puffMaterial().vertexShader).toContain('nmWindOn');
});

it('a blow moves the smoke of all others within its reach, never its own, and none that came after it', () => {
  wind.begin();
  wind.burst(1, 10, 10, 2, 0.5);
  wind.end(false);
  expect(on(2, 11, 10).bits).toBe(1);
  expect(on(0, 11, 10).wider).toBeGreaterThan(2);
  expect(on(1, 11, 10)).toEqual({ bits: 0, wider: 0 });
  expect(on(2, 40, 10).bits).toBe(0);
  expect(on(2, 11, 10, 1, 0.4).bits).toBe(0);
});

it('the newest blow comes first, and nothing stays for the next picture', () => {
  wind.begin();
  wind.burst(1, 0, 0, 2, 2);
  wind.burst(3, 0, 0, 2, 0.1);
  wind.end(false);
  expect((U.uWindA.value as THREE.Vector4[]).slice(0, 2).map((v) => v.w)).toEqual([0.1, 2]);
  wind.begin();
  wind.end(false);
  expect(U.uWindN.value).toBe(0);
});

it('the smoke comes back: a blow ends softly and then costs nothing', () => {
  const wide = (age: number): number => {
    wind.begin();
    wind.burst(1, 0, 0, 2, age);
    wind.end(false);
    return U.uWindN.value === 0 ? 0 : (U.uWindA.value[0] as THREE.Vector4).z;
  };
  expect(wide(WIND.back[0])).toBeCloseTo(2);
  expect(wide(WIND.back[0] + 1)).toBeLessThan(2);
  expect(wide(WIND.back[1])).toBe(0);
});

it('a cut reaches along its whole line and hardly beside it, and it closes', () => {
  wind.begin();
  slug(0.5);
  wind.end(false);
  expect(on(1, 30, 1).bits).toBe(1);
  expect(on(1, 30, 9).bits).toBe(0);
  expect(on(1, -9, 0).bits).toBe(0);
  wind.begin();
  slug(WIND.shuts[1] * 1.45 + 1);
  wind.end(false);
  expect(U.uWindN.value).toBe(0);
});

it('of too many blows the strongest stay, fewer in light quality, and the weakest of them have faded', () => {
  const blow = (light: boolean): number => {
    wind.begin();
    for (let i = 0; i < 40; i++) wind.burst(1, i, 0, 0.5 + i * 0.05, 0.5);
    wind.end(light);
    return U.uWindN.value;
  };
  expect(blow(false)).toBe(WIND.most);
  expect(Math.min(...U.uWindA.value.map((v) => v.z))).toBeLessThan(0.3);
  expect(blow(true)).toBe(WIND.light);
});

it('a mesh knows whose it is by the scene it lies in', () => {
  const own = new THREE.Scene(), mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial());
  own.userData.owner = 4;
  own.add(mesh);
  expect(feels(mesh).owner).toBe(4);
  expect(mesh.material.uniforms).toHaveProperty('uWindOwner');
});

it('the rectangle of a cloud grows to where it is shoved, not to the side the blow came from, and not at all without one', () => {
  const box = (): number[] => {
    const { x0, x1, y0, y1, bits } = windBox(2, 10, 0, 1, 0, 1, 100, -2, 2, -2, 2);
    return [-2 - x0, x1 - 2, -2 - y0, y1 - 2, bits];
  };
  wind.begin();
  wind.end(false);
  expect(box()).toEqual([0, 0, 0, 0, 0]);
  wind.begin();
  wind.burst(1, 6, 0, 2, 0.8);
  wind.end(false);
  const [left, right, , , bits] = box() as [number, number, number, number, number];
  expect(bits).toBe(1);
  expect(right).toBeGreaterThan(0.05);
  expect(left).toBeLessThan(right);
  // Mirrored, the other side of the picture lies away from the blow.
  const flipped = windBox(2, 10, 0, 1, 0, -1, 100, -2, 2, -2, 2);
  expect(-2 - flipped.x0).toBeCloseTo(right);
  expect(flipped.x1 - 2).toBeCloseTo(left);
});
