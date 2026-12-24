/**
 * The manifest of looks: which shape and colours a content id is drawn with. Drawing code asks for a look and
 * never for a content name. Colours are those of a fully lit thing; the light map darkens them.
 */

export type Shape = 'wall' | 'door' | 'gun' | 'tube' | 'nozzle' | 'step' | 'rack' | 'heart' | 'bed' | 'derrick' | 'furnace' | 'tank' | 'board' | 'table' | 'bench' | 'desk' | 'shelf' | 'stove' | 'crop' | 'deck' | 'rock' | 'vein' | 'field' | 'shard' | 'shelled';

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
  flame: { shape: 'nozzle', face: '#c9896a', light: '#f3c3a4', dark: '#4d3022', accent: '#ff9a2e' },
  firingStep: { shape: 'step', face: '#e0b04a', light: '#ffdf8d', dark: '#7a5c1f', accent: '#5a4418' },
  gearRack: { shape: 'rack', face: '#6f7f93', light: '#a9bace', dark: '#35404d', accent: '#ff9a2e' },
  heart: { shape: 'heart', face: '#7d868e', light: '#c3ccd3', dark: '#343b41', accent: '#ff8a1f' },
  bed: { shape: 'bed', face: '#7fb1c9', light: '#f4efe2', dark: '#8a623c', accent: '#5d93ad' },
  rig: { shape: 'derrick', face: '#e08a2c', light: '#ffc07a', dark: '#6e3d0f', accent: '#cfd8de' },
  smelter: { shape: 'furnace', face: '#8d5a4c', light: '#c99482', dark: '#43261f', accent: '#ff9a3a', glow: { color: [255, 130, 50], reach: 2.2, strength: 0.5 } },
  fuelTank: { shape: 'tank', face: '#6b7391', light: '#b3bbdb', dark: '#2c3046', accent: '#ff9a2e' },
  pebbleBoard: { shape: 'board', face: '#8b6a44', light: '#d9c49a', dark: '#4a3522', accent: '#9fc6c2' },
  materialRack: { shape: 'shelf', face: '#a88a63', light: '#e8cb9c', dark: '#40352a', accent: '#f2bd6c' },
  freezerRack: { shape: 'shelf', face: '#7fa9c4', light: '#d6efff', dark: '#2b4152', accent: '#bfe8ff' },
  stove: { shape: 'stove', face: '#8a8f96', light: '#d5dade', dark: '#3a3f45', accent: '#ff8a3a', glow: { color: [255, 160, 80], reach: 1.8, strength: 0.4 } },
  // Plain stand-ins until the real look comes.
  workbench: { shape: 'bench', face: '#8f9aa3', light: '#d3dce2', dark: '#3b444c', accent: '#d9b45a' },
  refinery: { shape: 'furnace', face: '#5f7a63', light: '#a5c4a8', dark: '#26352a', accent: '#ffc23a', glow: { color: [255, 190, 70], reach: 2, strength: 0.4 } },
  researchBench: { shape: 'desk', face: '#6a7f9c', light: '#b4c8e2', dark: '#2c3a4d', accent: '#8fe3ff', glow: { color: [140, 215, 255], reach: 1.8, strength: 0.35 } },
  mushroom: { shape: 'crop', face: '#c9a2d8', light: '#f3ddfb', dark: '#6b4a78', accent: '#5a4633' },
  module: { shape: 'deck', face: '#6d7780', light: '#aab6bf', dark: '#343b41', accent: '#ff9a2e' },
  tallRock: { shape: 'rock', face: '#7f786d', light: '#a49c8e', dark: '#4b463f', accent: '#5f594f' },
  oreVein: { shape: 'vein', face: '#6f5d50', light: '#94806f', dark: '#40342c', accent: '#e0793a' },
  field: { shape: 'field', face: '#2a2b38', light: '#4a4c62', dark: '#1c1d27', accent: '#5d6080' },
  shard: { shape: 'shard', face: '#38332f', light: '#8d857b', dark: '#1d1a18', accent: '#ff5a4c' },
  shelled: { shape: 'shelled', face: '#5b6470', light: '#a9b6c4', dark: '#1d1a18', accent: '#ff5a4c' },
};

/** What is seen of an otter passing its time: a cup, a pat, a talk, a rifle being cleaned, a doze, a pebble, or nothing but the way it looks. */
export type Gesture = 'cup' | 'pat' | 'talk' | 'clean' | 'doze' | 'pebble' | 'none';

const GESTURES: Record<string, Gesture> = { talk: 'talk', drink: 'cup', patGenerator: 'pat', stoke: 'pat', cleanGun: 'clean', doze: 'doze', toss: 'pebble', play: 'pebble' };

export function gestureOf(act: string): Gesture {
  return GESTURES[act] ?? 'none';
}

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
  chemfuel: { face: '#e8a51f', light: '#ffe08a', dark: '#7a4f08' },
  component: { face: '#c9a24a', light: '#f7e2a4', dark: '#5e4a1c' },
  turret: { face: '#d9dee1', light: '#ffffff', dark: '#4b545b' },
  mortar: { face: '#b9c2a5', light: '#e6edd2', dark: '#444b38' },
  flame: { face: '#c9896a', light: '#f3c3a4', dark: '#4d3022' },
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

/** The sign of a food or a finished part, on a field of 20 by 20: raw, a fine dish under its cover, a bowl, a tin; two barrels, a tube, a flame. Everything else is a square of its colour. */
const SIGNS: Record<string, (look: ItemLook) => string> = {
  mushroom: ({ face, dark }) => `<path d="M7.5 9h5l.8 7.2a1.5 1.5 0 0 1-1.5 1.8H8.2a1.5 1.5 0 0 1-1.5-1.8z" fill="#efe3d0"/><path d="M1.5 10.5C1.5 5.5 5.3 2.2 10 2.2s8.5 3.3 8.5 8.3c0 .8-17 .8-17 0z" fill="${face}" stroke="${dark}"/><circle cx="7" cy="6.7" r="1.3" fill="#fff"/><circle cx="12.5" cy="7.5" r="1.1" fill="#fff"/>`,
  fineMeal: ({ face, dark }) => `<path d="M3 13.5a7 7 0 0 1 14 0z" fill="${face}" stroke="${dark}"/><circle cx="10" cy="5" r="1.5" fill="${face}" stroke="${dark}"/><path d="M1.5 15.7h17" stroke="#fff2cf" stroke-width="2.2" stroke-linecap="round"/><path d="M6 11.5a4.2 4.2 0 0 1 2.7-2.8" stroke="#fff" fill="none" stroke-linecap="round"/>`,
  simpleMeal: ({ face, dark }) => `<path d="M2 10h16a8 7.5 0 0 1-16 0z" fill="${face}" stroke="${dark}"/><path d="M7 7.5c-1.2-1.7 1.2-2.3 0-4.3M12 7.5c-1.2-1.7 1.2-2.3 0-4.3" stroke="#dfe8ed" fill="none" stroke-width="1.3" stroke-linecap="round"/>`,
  preservedMeal: ({ face, dark }) => `<path d="M4 4.5v11.2c0 1.3 2.7 2.3 6 2.3s6-1 6-2.3V4.5z" fill="#b9c4cb" stroke="#56616a"/><path d="M4 8.2c0 1.2 2.7 2.2 6 2.2s6-1 6-2.2v5c0 1.2-2.7 2.2-6 2.2s-6-1-6-2.2z" fill="${face}" stroke="${dark}"/><ellipse cx="10" cy="4.5" rx="6" ry="2.3" fill="#e3eaee" stroke="#56616a"/>`,
  turret: ({ face, dark }) => `<path d="M6.5 11V2.5h2.4V11M11.1 11V2.5h2.4V11" fill="#9aa5ac" stroke="${dark}"/><rect x="4.5" y="8.5" width="11" height="9" rx="2.2" fill="${face}" stroke="${dark}"/><path d="M7 15h6" stroke="#ff9a2e" stroke-width="1.6" stroke-linecap="round"/>`,
  mortar: ({ face, dark }) => `<circle cx="10" cy="10.5" r="8" fill="${dark}"/><rect x="3.8" y="5" width="12.4" height="11" rx="2.4" fill="${face}" stroke="${dark}"/><circle cx="10" cy="10.5" r="3.6" fill="#0d0f0c" stroke="#e6edd2"/>`,
  flame: ({ face, dark }) => `<rect x="3.5" y="11" width="13" height="7" rx="2.2" fill="${face}" stroke="${dark}"/><path d="M10 1.5c.6 2.8 4 4 4 7.2a4 4 0 0 1-8 0c0-1.6.9-2.5 1.7-3.4.2 1 .6 1.5 1.1 1.7C8.6 5 9 3 10 1.5z" fill="#ff9a2e" stroke="${dark}"/>`,
};

/** The drawing of an item's sign as SVG, or '' when it has none. */
export function itemSign(id: string): string {
  return SIGNS[id]?.(itemLook(id)) ?? '';
}

/** Mouths for the steps of the mood, the lowest first, in the same field. */
export const MOOD_MOUTHS = ['M5.8 15c1.4-2.8 7-2.8 8.4 0', 'M6.2 14.3c1.5-1.5 6.1-1.5 7.6 0', 'M6.5 13.5h7', 'M6 12.7c1.5 1.8 6.5 1.8 8 0', 'M5.5 12c1.2 3.9 7.8 3.9 9 0z'] as const;

/** One colour for each step of the mood, the lowest first (docs/design/raids-screen.md, 2.4.1). */
export const MOOD_COLORS = ['#e0304a', '#d9772e', '#c9d0d6', '#3fcf8e', '#ffc845'] as const;

/** The build panel: what stands in which drawer. Whatever is missing here comes last. */
export const DRAWERS: readonly { id: string; things: readonly string[] }[] = [
  { id: 'defence', things: ['wall', 'door', 'turret', 'mortar', 'flame', 'firingStep', 'gearRack'] },
  { id: 'living', things: ['bed', 'stove', 'mushroom', 'freezerRack', 'pebbleBoard'] },
  { id: 'work', things: ['smelter', 'workbench', 'researchBench', 'refinery', 'fuelTank', 'materialRack'] },
  { id: 'module', things: ['module'] },
];

/** Colours that tell the otters apart, in the order they appear. */
export const OTTER_SCARVES = ['#ffd23e', '#5fd2a4', '#ff8fb0'] as const;

/** Colour of an otter's health bar, by its share of full health (docs/design/raids-screen.md, 1.9.8). */
export function healthColor(share: number): string {
  return share < 0.3 ? '#ff5a4c' : share < 0.6 ? '#ffd23e' : '#5dff9a';
}
