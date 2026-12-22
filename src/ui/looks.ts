/**
 * The manifest of looks: which shape and colours a content id is drawn with. Drawing code asks for a look and
 * never for a content name. Colours are those of a fully lit thing; the light map darkens them.
 */

export type Shape = 'wall' | 'door' | 'gun' | 'tube' | 'step' | 'rack' | 'heart' | 'bed' | 'drill' | 'furnace' | 'scoop' | 'table' | 'shelf' | 'stove' | 'crop' | 'deck' | 'rock' | 'shard';

export interface Look {
  shape: Shape;
  face: string;
  light: string;
  dark: string;
  accent: string;
  /** The light it gives while it works. */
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
  drill: { shape: 'drill', face: '#e08a2c', light: '#ffc07a', dark: '#6e3d0f', accent: '#cfd8de' },
  smelter: { shape: 'furnace', face: '#8d5a4c', light: '#c99482', dark: '#43261f', accent: '#ff9a3a', glow: { color: [255, 130, 50], reach: 2.2, strength: 0.5 } },
  collector: { shape: 'scoop', face: '#6f9a8b', light: '#a9d1c3', dark: '#2f4a41', accent: '#d8c9a8' },
  materialRack: { shape: 'shelf', face: '#a88a63', light: '#e8cb9c', dark: '#40352a', accent: '#f2bd6c' },
  freezerRack: { shape: 'shelf', face: '#7fa9c4', light: '#d6efff', dark: '#2b4152', accent: '#bfe8ff' },
  stove: { shape: 'stove', face: '#8a8f96', light: '#d5dade', dark: '#3a3f45', accent: '#ff8a3a', glow: { color: [255, 160, 80], reach: 1.8, strength: 0.4 } },
  mushroom: { shape: 'crop', face: '#c9a2d8', light: '#f3ddfb', dark: '#6b4a78', accent: '#5a4633' },
  module: { shape: 'deck', face: '#6d7780', light: '#aab6bf', dark: '#343b41', accent: '#ff9a2e' },
  tallRock: { shape: 'rock', face: '#7f786d', light: '#a49c8e', dark: '#4b463f', accent: '#5f594f' },
  shard: { shape: 'shard', face: '#38332f', light: '#8d857b', dark: '#1d1a18', accent: '#ff5a4c' },
};

const PLAIN: Look = { shape: 'table', face: '#999999', light: '#cccccc', dark: '#555555', accent: '#ffffff' };

export function lookOf(id: string): Look {
  return LOOKS[id] ?? PLAIN;
}

export interface ItemLook {
  face: string;
  light: string;
  dark: string;
}

const ITEM_LOOKS: Record<string, ItemLook> = {
  shale: { face: '#4a4f6b', light: '#8d93c0', dark: '#23263a' },
  ore: { face: '#c2662f', light: '#f2a56b', dark: '#6b3413' },
  stone: { face: '#b7b2a4', light: '#e6e2d6', dark: '#6d695e' },
  steel: { face: '#a9d3e6', light: '#f0fbff', dark: '#4c7486' },
  mushroom: { face: '#c9a2d8', light: '#f3ddfb', dark: '#6b4a78' },
  fineMeal: { face: '#ffb84a', light: '#ffe7a8', dark: '#8a5414' },
  simpleMeal: { face: '#d8c48a', light: '#f6ebc6', dark: '#7a683a' },
  preservedMeal: { face: '#8fae6a', light: '#d3e6b6', dark: '#4a5f33' },
};
const PLAIN_ITEM: ItemLook = { face: '#999999', light: '#cccccc', dark: '#555555' };

/** How a kind of goods is drawn, in racks, on the floor, in an otter's arms and in the panels. */
export function itemLook(id: string): ItemLook {
  return ITEM_LOOKS[id] ?? PLAIN_ITEM;
}

/** One colour for each step of the mood, the lowest first (docs/design/raids-screen.md, 2.4.1). */
export const MOOD_COLORS = ['#e0304a', '#d9772e', '#c9d0d6', '#3fcf8e', '#ffc845'] as const;

/** The build panel: what stands in which drawer. Whatever is missing here comes last. */
export const DRAWERS: readonly { id: string; things: readonly string[] }[] = [
  { id: 'defence', things: ['wall', 'door', 'turret', 'mortar', 'firingStep', 'gearRack'] },
  { id: 'living', things: ['bed', 'stove', 'mushroom', 'freezerRack'] },
  { id: 'work', things: ['drill', 'smelter', 'collector', 'materialRack'] },
  { id: 'module', things: ['module'] },
];

/** Colours that tell the otters apart, in the order they appear. */
export const OTTER_SCARVES = ['#ffd23e', '#5fd2a4', '#ff8fb0'] as const;
