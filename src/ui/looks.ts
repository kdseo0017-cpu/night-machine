/**
 * The manifest of looks: which shape and colours a content id is drawn with. Drawing code asks for a look and
 * never for a content name. Colours are those of a fully lit thing; the light map darkens them.
 */

export type Shape = 'wall' | 'door' | 'gun' | 'tube' | 'step' | 'rack' | 'heart' | 'bed' | 'derrick' | 'furnace' | 'tank' | 'board' | 'table' | 'shelf' | 'stove' | 'crop' | 'deck' | 'rock' | 'vein' | 'field' | 'shard';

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
  rig: { shape: 'derrick', face: '#e08a2c', light: '#ffc07a', dark: '#6e3d0f', accent: '#cfd8de' },
  smelter: { shape: 'furnace', face: '#8d5a4c', light: '#c99482', dark: '#43261f', accent: '#ff9a3a', glow: { color: [255, 130, 50], reach: 2.2, strength: 0.5 } },
  fuelTank: { shape: 'tank', face: '#6b7391', light: '#b3bbdb', dark: '#2c3046', accent: '#ff9a2e' },
  pebbleBoard: { shape: 'board', face: '#8b6a44', light: '#d9c49a', dark: '#4a3522', accent: '#9fc6c2' },
  materialRack: { shape: 'shelf', face: '#a88a63', light: '#e8cb9c', dark: '#40352a', accent: '#f2bd6c' },
  freezerRack: { shape: 'shelf', face: '#7fa9c4', light: '#d6efff', dark: '#2b4152', accent: '#bfe8ff' },
  stove: { shape: 'stove', face: '#8a8f96', light: '#d5dade', dark: '#3a3f45', accent: '#ff8a3a', glow: { color: [255, 160, 80], reach: 1.8, strength: 0.4 } },
  mushroom: { shape: 'crop', face: '#c9a2d8', light: '#f3ddfb', dark: '#6b4a78', accent: '#5a4633' },
  module: { shape: 'deck', face: '#6d7780', light: '#aab6bf', dark: '#343b41', accent: '#ff9a2e' },
  tallRock: { shape: 'rock', face: '#7f786d', light: '#a49c8e', dark: '#4b463f', accent: '#5f594f' },
  oreVein: { shape: 'vein', face: '#6f5d50', light: '#94806f', dark: '#40342c', accent: '#e0793a' },
  field: { shape: 'field', face: '#2a2b38', light: '#4a4c62', dark: '#1c1d27', accent: '#5d6080' },
  shard: { shape: 'shard', face: '#38332f', light: '#8d857b', dark: '#1d1a18', accent: '#ff5a4c' },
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
  shale: { face: '#454c56', light: '#c0c9d3', dark: '#2b3038' },
  ore: { face: '#ff8f38', light: '#ffd3a0', dark: '#754e3d' },
  stone: { face: '#8e8f90', light: '#c4c5c4', dark: '#5d5f61' },
  steel: { face: '#8fa0ae', light: '#e3ecf3', dark: '#566573' },
  mushroom: { face: '#df6a4f', light: '#fbe9d0', dark: '#7d3022' },
  fineMeal: { face: '#ffb84a', light: '#ffe7a8', dark: '#8a5414' },
  simpleMeal: { face: '#d8c48a', light: '#f6ebc6', dark: '#7a683a' },
  preservedMeal: { face: '#8fae6a', light: '#d3e6b6', dark: '#4a5f33' },
};
const PLAIN_ITEM: ItemLook = { face: '#999999', light: '#cccccc', dark: '#555555' };

/** How a kind of goods is drawn, in racks, on the floor, in an otter's arms and in the panels. */
export function itemLook(id: string): ItemLook {
  return ITEM_LOOKS[id] ?? PLAIN_ITEM;
}

/** A drawing on whole pixels: the field of a sign counts 20 and is shown 18 pixels wide. */
export const pixels = (drawing: string): string => `<g transform="scale(${20 / 18})">${drawing}</g>`;

/** Many shapes in three tones: what stands in front is drawn last. */
const tones = ({ face, light, dark }: ItemLook, ...shapes: readonly (readonly [whole: string, top: string, side: string])[]): string =>
  shapes.map(([whole, top, side]) => `<path d="${whole}" fill="${face}"/><path d="${side}" fill="${dark}"/><path d="${top}" fill="${light}"/>`).join('');
const ingot = (x: number, y: number): readonly [string, string, string] => [`M${x + 1.5} ${y}h5l1.5 6h-8z`, `M${x + 1.5} ${y}h5l.5 2h-6z`, `M${x + 7} ${y + 2}l1 4h-2l-.5-4z`];

/**
 * The signs of the items, on a field of 20 by 20: what people think of first when they hear the name, in two or three
 * flat tones: a fire on black lumps, a rock with metal in it, boulders, ingots. Each has an outline of its own, so that
 * nobody needs the colour to tell them apart, and what is dark has a light upper edge.
 */
const ITEM_SIGNS: Record<string, (look: ItemLook) => string> = {
  shale: (look) =>
    pixels(
      `<path d="M9.5 0c0 2.5 4 5 4 8L12 12H7L5 8.5c0-2.5 1-3 1.5-4.5l1.5 1.5C9 4 9 2 9.5 0z" fill="#ff8a2e"/><path d="M9.5 5c.5 2 1.5 2.5 1 6H8c-1-3 1-3 1.5-6z" fill="#ffd97a"/>${tones(look, ['M1 14l1-4 3-1 3 3v4H2z', 'M2 10l3-1-1 3-2.5 1z', 'M5 12l1-2 2 2v4H5z'], ['M10 11l3-2 3 1 1 4-1 2h-6z', 'M10 11l3-2v3l-3 1z', 'M13 13l3-3 1 4-1 2h-3z'], ['M5 14l2-2 3 0 2 3-1 2H6z', 'M5 14l2-2h3l-1 1.5-3 1z', 'M9 14l1-2 2 3-1 2H9z'])}`,
    ),
  ore: ({ face, light, dark }) =>
    pixels(
      `<path d="M1 11l1-4 4-2 2-4 4 2h3v4l2 3-2 5-4 2-6-1z" fill="${dark}"/><path d="M2 7l4-2 2-4 4 2-2 3-5 2z" fill="#a37c67"/><path d="M15 7l2 3-2 5-4 2 1-6z" fill="#4f352a"/><path d="M4 9l3-1 2 2-1 3H5zM11 4h3v3h-3zM10 11l3-1 1 2-1 3h-3z" fill="${face}"/><path d="M4 9l3-1v2l-3 1zM11 4h3l-3 2zM10 11l3-1v2l-3 1z" fill="${light}"/>`,
    ),
  stone: (look) =>
    pixels(tones(look, ['M1 11l1-5 4-3 4 1 2 4-2.5 8H3z', 'M2 6l4-3 4 1-3 4-5 1z', 'M8 8l2-4 2 4-2.5 8H7z'], ['M12.5 9l2.5-.5 2 3.5-.5 4H10.5z', 'M12.5 9l2.5-.5-1 3.5-2.5.5z', 'M14.5 12l.5-3.5 2 3.5-.5 4H14z'])),
  steel: (look) => pixels(tones(look, ingot(5, 3), ingot(1, 9), ingot(9, 9))),
  mushroom: ({ face, light, dark }) => pixels(`<path d="M7 9h4l1 7-1 1H7l-1-1z" fill="${light}"/><path d="M1 9c0-4.5 3.5-7.5 8-7.5S17 4.5 17 9l-1 1H2z" fill="${face}"/><path d="M1 9h16l-1 1H2z" fill="${dark}"/><path d="M5 5h2v2H5zM11 6h2v2h-2zM9 3h1v1H9z" fill="${light}"/>`),
  fineMeal: ({ face, light, dark }) => pixels(`<circle cx="9" cy="4" r="2" fill="${face}"/><path d="M3 12a6 6.5 0 0 1 12 0z" fill="${face}"/><path d="M5 10.5C5.3 9 6 8 7.5 7.5" stroke="${light}" fill="none"/><path d="M3 11h12v1H3z" fill="${dark}"/><path d="M1 13h16v2H1z" fill="${light}"/>`),
  simpleMeal: ({ face, light, dark }) => pixels(`<path d="M1 9h16c0 4-2.5 7-5 7H6c-2.5 0-5-3-5-7z" fill="${face}"/><path d="M1 9h16v1.5H1z" fill="${light}"/><path d="M4 14h10l-2 2H6z" fill="${dark}"/><path d="M6.5 7.5c-1.5-1.5 1.5-3 0-5M11.5 7.5c-1.5-1.5 1.5-3 0-5" stroke="#dfe8ed" fill="none" stroke-width="1.2"/>`),
  preservedMeal: ({ face, dark }) => pixels(`<path d="M3 4h12v11c0 1-2.5 2-6 2s-6-1-6-2z" fill="#aab6be"/><path d="M3 7h12v7H3z" fill="${face}"/><path d="M3 8.5h12M3 11.5h12" stroke="${dark}"/><path d="M3 4c0-1.5 2.5-2.5 6-2.5s6 1 6 2.5-2.5 2-6 2-6-.5-6-2z" fill="#e3eaee"/>`),
};

/** The drawing of an item's sign as SVG, or '' when it has none. */
export function itemSign(id: string): string {
  return ITEM_SIGNS[id]?.(itemLook(id)) ?? '';
}

/** Mouths for the steps of the mood, the lowest first, in the same field. */
export const MOOD_MOUTHS = ['M5.8 15c1.4-2.8 7-2.8 8.4 0', 'M6.2 14.3c1.5-1.5 6.1-1.5 7.6 0', 'M6.5 13.5h7', 'M6 12.7c1.5 1.8 6.5 1.8 8 0', 'M5.5 12c1.2 3.9 7.8 3.9 9 0z'] as const;

/** One colour for each step of the mood, the lowest first (docs/design/raids-screen.md, 2.4.1). */
export const MOOD_COLORS = ['#e0304a', '#d9772e', '#c9d0d6', '#3fcf8e', '#ffc845'] as const;

/** The build panel: what stands in which drawer. Whatever is missing here comes last. */
export const DRAWERS: readonly { id: string; things: readonly string[] }[] = [
  { id: 'defence', things: ['wall', 'door', 'turret', 'mortar', 'firingStep', 'gearRack'] },
  { id: 'living', things: ['bed', 'stove', 'mushroom', 'freezerRack', 'pebbleBoard'] },
  { id: 'work', things: ['smelter', 'fuelTank', 'materialRack'] },
  { id: 'module', things: ['module'] },
];

/** Colours that tell the otters apart, in the order they appear: in the look each goes with a face of its own (look/kit/things.ts). */
export const OTTER_SCARVES = ['#f2b52a', '#3fae58', '#f07fae', '#3e8fe0', '#f27a2c', '#e9e4d6', '#9a5fd0', '#e0402f', '#20b5ac', '#8db52e'] as const;

/** Colour of an otter's health bar, by its share of full health (docs/design/raids-screen.md, 1.9.8). */
export function healthColor(share: number): string {
  return share < 0.3 ? '#ff5a4c' : share < 0.6 ? '#ffd23e' : '#5dff9a';
}
