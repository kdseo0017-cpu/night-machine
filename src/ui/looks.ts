/**
 * The manifest of looks: which shape and colours a content id is drawn with. Drawing code asks for a look and
 * never for a content name. Colours are those of a fully lit thing; the light map darkens them.
 */

export type Shape = 'wall' | 'door' | 'gun' | 'tube' | 'step' | 'rack' | 'heart' | 'bed' | 'stove' | 'bench' | 'table' | 'shelf' | 'rock' | 'shard';

export interface Look {
  shape: Shape;
  face: string;
  light: string;
  dark: string;
  accent: string;
  /** Shelves: the materials that fill one of them to the eye. The first one fills up first. */
  holds?: number;
  /** A soft light of its own that the lever does not touch. */
  glow?: { color: readonly [number, number, number]; reach: number; strength: number };
}

const LOOKS: Record<string, Look> = {
  wall: { shape: 'wall', face: '#aeb9c1', light: '#dfe8ed', dark: '#59646d', accent: '#8c98a1' },
  door: { shape: 'door', face: '#c98f4a', light: '#f0c284', dark: '#6b4a26', accent: '#8a5f30' },
  turret: { shape: 'gun', face: '#d9dee1', light: '#ffffff', dark: '#4b545b', accent: '#ff9a2e' },
  mortar: { shape: 'tube', face: '#b9c2a5', light: '#e6edd2', dark: '#444b38', accent: '#ff7a2e' },
  firingStep: { shape: 'step', face: '#e0b04a', light: '#ffdf8d', dark: '#7a5c1f', accent: '#5a4418' },
  gearRack: { shape: 'rack', face: '#6f7f93', light: '#a9bace', dark: '#35404d', accent: '#ff9a2e' },
  heart: { shape: 'heart', face: '#7d868e', light: '#c3ccd3', dark: '#343b41', accent: '#ff8a1f' },
  bed: { shape: 'bed', face: '#7fb1c9', light: '#f4efe2', dark: '#8a623c', accent: '#5d93ad' },
  stove: { shape: 'stove', face: '#b3573f', light: '#e08a6d', dark: '#5a2a1e', accent: '#ffb347' },
  researchBench: { shape: 'table', face: '#e4eef0', light: '#ffffff', dark: '#7e98a0', accent: '#5fd2d6' },
  workbench: { shape: 'bench', face: '#b98350', light: '#e6b684', dark: '#6a4524', accent: '#8f9aa3' },
  materialRack: { shape: 'shelf', face: '#a88a63', light: '#e8cb9c', dark: '#40352a', accent: '#f2bd6c', holds: 80 },
  freezerRack: { shape: 'shelf', face: '#7f98a6', light: '#c4d9e4', dark: '#2c3f4b', accent: '#6fb2e0', glow: { color: [80, 160, 255], reach: 1.8, strength: 0.55 } },
  tallRock: { shape: 'rock', face: '#7f786d', light: '#a49c8e', dark: '#4b463f', accent: '#5f594f' },
  shard: { shape: 'shard', face: '#38332f', light: '#8d857b', dark: '#1d1a18', accent: '#ff5a4c' },
};

const PLAIN: Look = { shape: 'table', face: '#999999', light: '#cccccc', dark: '#555555', accent: '#ffffff' };

export function lookOf(id: string): Look {
  return LOOKS[id] ?? PLAIN;
}

/** Colours that tell the otters apart, in the order they appear. */
export const OTTER_SCARVES = ['#ffd23e', '#5fd2a4', '#ff8fb0'] as const;
