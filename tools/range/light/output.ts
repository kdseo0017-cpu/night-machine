/**
 * What the great beam gives while it burns: never still, never twice the same, and with no beat in it (director,
 * 2026-12-26: an output that is alive by itself, not a beam that pushes on purpose). Everything follows from the number
 * of the shot and the second. For the eye alone: the harm is even. [All numbers: Claude, for testing]
 */
import { hash2, smoothstep } from '../../../src/ui/look/noise';

const smooth = (v: number): number => smoothstep(0, 1, v);
/** Uneven waves, 0-1: `lane` tells several of them apart. */
function drift(x: number, lane: number, shot: number): number {
  const i = Math.floor(x), f = x - i, a = hash2(i + 64, lane, shot + 211), b = hash2(i + 65, lane, shot + 211);
  return a + (b - a) * f * f * (3 - 2 * f);
}

/** Waves of the width, slow ones and quick ones over each other: how many a second, and their share. */
const WAVES = [[0.8, 0.4], [1.9, 0.3], [4.7, 0.19], [11.3, 0.11]] as const;
/** How far it swells over its base; it never gets thinner than that. */
const SWING = 0.18;
/** Once or twice it surges, drawn by lot: around which second, how far off that at the most, and how strongly. It is up in `up` seconds and sinks back slowly. */
const SURGE = { near: [1.4, 3.6], off: [0.6, 0.7], k: [0.12, 0.15], up: 0.16, sinks: 1.6, both: 0.65 } as const;
/** The foot wanders by so many tiles at the most, in waves of so many a second. */
const STRAY = { far: 0.3, waves: [[0.42, 0.68], [1.15, 0.32]] } as const;

export interface Surge { at: number; k: number }
/** The surges of one shot, in seconds after the light has reached a place. */
export function surges(shot: number): Surge[] {
  const both = hash2(1, 7, shot + 307) < SURGE.both, first = hash2(2, 7, shot + 307) < 0.5;
  return SURGE.near.flatMap((near, i) => (both || (i === 0) === first
    ? [{ at: near + (hash2(3 + i, 7, shot + 307) * 2 - 1) * (SURGE.off[i] as number), k: SURGE.k[0] + (SURGE.k[1] - SURGE.k[0]) * hash2(5 + i, 7, shot + 307) }] : []));
}
/** How thick the light is that has flowed for `t` seconds: 1 = its base. */
export function output(shot: number, t: number, lots: readonly Surge[] = surges(shot)): number {
  let v = 0;
  for (let i = 0; i < WAVES.length; i++) v += (WAVES[i] as readonly [number, number])[1] * drift(t * (WAVES[i] as readonly [number, number])[0], i, shot);
  let k = 1 + SWING * Math.max(0, Math.min(1, (v - 0.5) * 1.7 + 0.5));
  for (const s of lots) if (t > s.at) k += s.k * smooth((t - s.at) / SURGE.up) * Math.exp(-Math.max(0, t - s.at - SURGE.up) * SURGE.sinks);
  return k;
}
/** Where its foot stands, in tiles beside its middle: a great hose that is held by a machine. */
export function stray(shot: number, t: number, into: { x: number; y: number }): void {
  let [x, y] = [0, 0];
  for (let i = 0; i < STRAY.waves.length; i++) {
    const [often, share] = STRAY.waves[i] as readonly [number, number];
    x += share * (drift(t * often, 11 + i, shot) * 2 - 1);
    y += share * (drift(t * often + 0.5, 21 + i, shot) * 2 - 1);
  }
  const far = Math.hypot(x, y), k = (STRAY.far * 1.5 * smooth(t / 0.6)) / Math.max(1, far * 1.5);
  [into.x, into.y] = [x * k, y * k];
}
