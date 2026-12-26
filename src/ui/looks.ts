/**
 * The manifest of looks: which shape and colours a content id is drawn with. Drawing code asks for a look and
 * never for a content name. Colours are those of a fully lit thing; the light map darkens them.
 */

export type Shape = 'wall' | 'door' | 'gun' | 'tube' | 'jet' | 'step' | 'rack' | 'heart' | 'bed' | 'derrick' | 'furnace' | 'tank' | 'board' | 'table' | 'bench' | 'desk' | 'shelf' | 'stove' | 'crop' | 'deck' | 'rock' | 'vein' | 'field' | 'shard';

export interface Look {
  shape: Shape;
  face: string;
  light: string;
  dark: string;
  accent: string;
  /** The light it gives while it works; that of a fire flickers, that of a lamp is steady. */
  glow?: { color: readonly [number, number, number]; reach: number; strength: number; steady?: boolean };
  /** Chips and dust fly up from it as a piece is done. */
  sheds?: boolean;
  /** Monsters: bullets glance off its shell while that is cold. */
  shell?: boolean;
  /** Guns: they fire a stream of rounds that are seen on their way, not single shots. */
  stream?: boolean;
  /** Guns: they throw out empty cases, which stay lying about. */
  cases?: boolean;
  /** Walls and doors: bound with iron bands, or cast in one piece with bars inside; none = plain stone. */
  finish?: 'bound' | 'cast';
}

const LOOKS: Record<string, Look> = {
  wall: { shape: 'wall', face: '#aeb9c1', light: '#dfe8ed', dark: '#59646d', accent: '#8c98a1' },
  door: { shape: 'door', face: '#c98f4a', light: '#f0c284', dark: '#6b4a26', accent: '#8a5f30' },
  boundWall: { shape: 'wall', face: '#b9b2a4', light: '#ece4d3', dark: '#645d52', accent: '#958d7f', finish: 'bound' },
  boundDoor: { shape: 'door', face: '#cf8a44', light: '#f5c283', dark: '#6c4522', accent: '#8d5a2a', finish: 'bound' },
  concreteWall: { shape: 'wall', face: '#c9cecd', light: '#e8ebea', dark: '#7b8284', accent: '#a9afb0', finish: 'cast' },
  concreteDoor: { shape: 'door', face: '#dcc095', light: '#f4e2c2', dark: '#82705a', accent: '#a58f70', finish: 'cast' },
  turret: { shape: 'gun', face: '#d9dee1', light: '#ffffff', dark: '#4b545b', accent: '#ff9a2e', cases: true },
  mortar: { shape: 'tube', face: '#b9c2a5', light: '#e6edd2', dark: '#444b38', accent: '#ff7a2e' },
  autocannon: { shape: 'gun', face: '#cbd2d6', light: '#f4f6f7', dark: '#41494f', accent: '#ff9a2e', stream: true, cases: true },
  flame: { shape: 'jet', face: '#a9b0b4', light: '#dfe5e8', dark: '#3f464c', accent: '#ff9a2e' },
  firingStep: { shape: 'step', face: '#e0b04a', light: '#ffdf8d', dark: '#7a5c1f', accent: '#5a4418' },
  gearRack: { shape: 'rack', face: '#6f7f93', light: '#a9bace', dark: '#35404d', accent: '#ff9a2e' },
  heart: { shape: 'heart', face: '#7d868e', light: '#c3ccd3', dark: '#343b41', accent: '#ff8a1f' },
  bed: { shape: 'bed', face: '#7fb1c9', light: '#f4efe2', dark: '#6f6e6c', accent: '#5d93ad' },
  hospital: { shape: 'bed', face: '#8fa39f', light: '#f4f6f6', dark: '#aab4b8', accent: '#1c9a94' },
  rig: { shape: 'derrick', face: '#e08a2c', light: '#ffc07a', dark: '#6e3d0f', accent: '#cfd8de' },
  smelter: { shape: 'furnace', face: '#8d5a4c', light: '#c99482', dark: '#43261f', accent: '#ff9a3a', glow: { color: [255, 130, 50], reach: 2.2, strength: 0.5 }, sheds: true },
  fuelTank: { shape: 'tank', face: '#6b7391', light: '#b3bbdb', dark: '#2c3046', accent: '#ff9a2e' },
  pebbleBoard: { shape: 'board', face: '#8b6a44', light: '#d9c49a', dark: '#4a3522', accent: '#9fc6c2' },
  materialRack: { shape: 'shelf', face: '#a88a63', light: '#e8cb9c', dark: '#40352a', accent: '#f2bd6c' },
  freezerRack: { shape: 'shelf', face: '#7fa9c4', light: '#d6efff', dark: '#2b4152', accent: '#bfe8ff' },
  stove: { shape: 'stove', face: '#8a8f96', light: '#d5dade', dark: '#3a3f45', accent: '#ff8a3a', glow: { color: [255, 160, 80], reach: 1.8, strength: 0.4 } },
  // At work only the magnifier or the screens light up, and softly [director 2026-12-23]. What the refinery stirs gives no light.
  workbench: { shape: 'bench', face: '#8f9aa3', light: '#d3dce2', dark: '#3b444c', accent: '#d9b45a', glow: { color: [255, 224, 176], reach: 1.6, strength: 0.25, steady: true } },
  refinery: { shape: 'furnace', face: '#5f7a63', light: '#a5c4a8', dark: '#26352a', accent: '#ffc23a' },
  researchBench: { shape: 'desk', face: '#6a7f9c', light: '#b4c8e2', dark: '#2c3a4d', accent: '#8fe3ff', glow: { color: [170, 205, 235], reach: 1.7, strength: 0.25, steady: true } },
  mushroom: { shape: 'crop', face: '#c9a2d8', light: '#f3ddfb', dark: '#6b4a78', accent: '#5a4633' },
  potato: { shape: 'crop', face: '#9fbf6a', light: '#dff0b8', dark: '#41542a', accent: '#5a4633' },
  module: { shape: 'deck', face: '#6d7780', light: '#aab6bf', dark: '#343b41', accent: '#ff9a2e' },
  tallRock: { shape: 'rock', face: '#7f786d', light: '#a49c8e', dark: '#4b463f', accent: '#5f594f' },
  oreVein: { shape: 'vein', face: '#6f5d50', light: '#94806f', dark: '#40342c', accent: '#e0793a' },
  richVein: { shape: 'vein', face: '#5b6068', light: '#8b929c', dark: '#4a2c20', accent: '#b8512a' },
  field: { shape: 'field', face: '#2a2b38', light: '#4a4c62', dark: '#1c1d27', accent: '#5d6080' },
  shard: { shape: 'shard', face: '#38332f', light: '#8d857b', dark: '#1d1a18', accent: '#ff5a4c' },
  shelled: { shape: 'shard', face: '#4a4a4f', light: '#a7a9ad', dark: '#1a1a1d', accent: '#ff5a4c', shell: true },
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
  shale: { face: '#4d5562', light: '#c6d0da', dark: '#262b33' },
  chemfuel: { face: '#e59a2c', light: '#c9d3dc', dark: '#5c6874' },
  component: { face: '#a7b3bd', light: '#e8eef3', dark: '#56636f' },
  ore: { face: '#ff8f38', light: '#ffd3a0', dark: '#6d483a' },
  stone: { face: '#939495', light: '#cfd0cf', dark: '#5a5c5f' },
  steel: { face: '#a3b4c1', light: '#e8f0f6', dark: '#5b6b79' },
  steelRound: { face: '#d9a441', light: '#f6dc94', dark: '#7d5519' },
  explosiveShell: { face: '#7f8f63', light: '#b9c795', dark: '#414b33' },
  turret: { face: '#a3aeb8', light: '#c9d3dc', dark: '#4b545d' },
  mortar: { face: '#a3aeb8', light: '#dfe6ec', dark: '#414950' },
  flame: { face: '#a3aeb8', light: '#dfe6ec', dark: '#414950' },
  autocannon: { face: '#a3aeb8', light: '#dfe6ec', dark: '#414950' },
  mushroom: { face: '#df6a4f', light: '#fbe9d0', dark: '#7d3022' },
  potato: { face: '#c79a58', light: '#5f4120', dark: '#a0763c' },
  luxuryMeal: { face: '#f0b64a', light: '#f4f8fa', dark: '#d8402e' },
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

/** A drawing in flat tones, each a colour and what it fills: the first is the whole outline, the others lie on it. */
export const flat = (...tones: readonly (readonly [color: string, shape: string])[]): string => pixels(tones.map(([color, shape]) => `<path d="${shape}" fill="${color}"/>`).join(''));

/** One tooth of the wheel, pointing up, and all of them round the middle of the field. */
const TEETH = '<path d="M7 1h4l.5 4h-5z"/>';
const turned = (tooth: string): string => Array.from({ length: 8 }, (_, i) => `<g transform="rotate(${i * 45} 9 9)">${tooth}</g>`).join('');

/**
 * The signs of the items, on a field of 20 by 20: for each what people think of first when they hear the name, and of
 * that one single bold thing, whose outline alone says what it is [director 2026-12-24]. Two or three flat tones; what is
 * dark has a light upper edge.
 */
const ITEM_SIGNS: Record<string, (look: ItemLook) => string> = {
  // A lump of black fuel that burns.
  shale: ({ face, light, dark }) =>
    flat(
      ['#ff8a2e', 'M9 0c.5 3 4 5 4 9v3H5C4 11 4 10 4 9c0-2 1.5-3 2-5l1.5 1.5C8.5 4 9 2 9 0z'],
      ['#ffd97a', 'M9 5c0 2 2 3 2 5v2H6v-2c0-1.5 1-2 1-3l1 .5C8.5 7 9 6 9 5z'],
      [face, 'M1 12l2-4 4-1 3 3 4-3 3 4-1 4-3 3H4l-3-3z'],
      [light, 'M1 12l2-4 4-1-1 4-3 2zM10 10l4-3 3 4-4 1z'],
      [dark, 'M13 12l4-1-1 4-3 3H9z'],
    ),
  // A rock with metal in it.
  ore: ({ face, light, dark }) =>
    flat(
      [dark, 'M1 12l2-6 4-2 2-3h5l1 4 2 5-2 6-6 1-6-1z'],
      ['#a37c67', 'M3 6l4-2 2 4-4 2-3 1z'],
      ['#44302a', 'M15 5l2 5-2 6-6 1 2-8z'],
      [face, 'M7 4l2-3h5l1 4-3 3H8zM3 11l4-2 3 2-1 4H5zM12 11l3-1v4l-3 1z'],
      [light, 'M7 4l2-3h5l-3 3zM3 11l4-2-1 3z'],
    ),
  // One heavy boulder, broken off: a peak, a lower shoulder, a flat foot.
  stone: ({ face, light, dark }) => flat([face, 'M1 14l1-6 4-5 4-1 3 4 3 2 1 5-1 4H2z'], [light, 'M2 8l4-5 4-1-1 5-4 3zM13 6l3 2-2 3-3 0z'], [dark, 'M10 2l3 4-2 5h3l2-3 1 5-1 4H9l1-6-1-4z']),
  // A short, heavy piece of a beam: a wide top, a drawn-in waist, a wide foot.
  steel: ({ face, light, dark }) =>
    flat(
      [dark, 'M1 5l6-3h10v3l-2 1v2l2 2v4l-6 3H1v-4l2-2V9L1 8z'],
      ['#2f3a45', 'M9 9l2-1 6-3-2 1v2l-6 3z'],
      ['#c3d0da', 'M9 11l6-3 2 2-6 3z'],
      [face, 'M1 5h10v3L9 9v2l2 2v4H1v-4l2-2V9L1 8z'],
      [light, 'M1 5l6-3h10l-6 3z'],
    ),
  // A toothed wheel: eight broad teeth and a hole.
  component: ({ face, light, dark }) =>
    pixels(`<g fill="${face}">${turned(TEETH)}<circle cx="9" cy="9" r="6"/></g><path d="M3.4 7a6 6 0 0 1 11.2 0l-1.6.6a4.3 4.3 0 0 0-8 0z" fill="${light}"/><path d="M3.4 11a6 6 0 0 0 11.2 0l-1.6-.6a4.3 4.3 0 0 1-8 0z" fill="${dark}"/><circle cx="9" cy="9" r="2.6" fill="#12161b"/>`),
  // A fuel can from its broad side: a handle, a cross pressed into the sheet, a cut-off shoulder with the spout, which alone is amber.
  chemfuel: ({ face, light, dark }) =>
    flat(
      [dark, 'M2 5V1h7v4h2l4 4v8H2zM4 3v2h3V3z'],
      [light, 'M2 1h7v4H7V3H4v2H2zM2 5h9l1 1H2z'],
      ['#8793a0', 'M4 8.5L5.5 7 8.5 10l3-3L13 8.5 10 11.5l3 3L11.5 16l-3-3-3 3L4 14.5l3-3z'],
      [face, 'M11 5l2-3 4 3-2 3z'],
    ),
  // A piece of a belt: three brass cartridges with steel points, held by one dark link.
  steelRound: ({ face, light, dark }) =>
    flat(
      [dark, 'M1 6h4v11H1zM7 6h4v11H7zM13 6h4v11h-4z'],
      ['#b9c6d1', 'M1 6c0-2 1-4 2-5 1 1 2 3 2 5zM7 6c0-2 1-4 2-5 1 1 2 3 2 5zM13 6c0-2 1-4 2-5 1 1 2 3 2 5z'],
      [face, 'M1 7h4v8H1zM7 7h4v8H7zM13 7h4v8h-4z'],
      [light, 'M1 7h1.500v8H1zM7 7h1.500v8H7zM13 7h1.500v8H13z'],
      ['#2f3a45', 'M0 10h18v3H0z'],
      ['#6f7f8d', 'M0 10h18v1H0z'],
    ),
  // One stubby shell on its base: a wide body that runs into a point, the fuse at its tip, a yellow ring and a copper band.
  explosiveShell: ({ face, light, dark }) =>
    flat(
      [dark, 'M9 0c3 2 6 6 6 10v8H3v-8c0-4 3-8 6-10z'],
      [face, 'M9 1.500c2.500 2 5 5 5 8.500v2H4v-2c0-3.500 2.500-6.500 5-8.500z'],
      [light, 'M9 1.500c-1 2.500-2 5-2 8.500v2H4v-2c0-3.500 2.500-6.500 5-8.500z'],
      ['#dfe6ec', 'M9 0c1.200.8 2.300 2 3.200 3.500H5.800C6.700 2 7.800.8 9 0z'],
      ['#ffd23e', 'M4 9h10v1.500H4z'],
      ['#d07a3a', 'M3 13h12v2H3z'],
      [face, 'M4 15.500h10v1.500H4z'],
    ),
  // The guns as goods: the iron dome on its ring with the thick barrel, the steel box with the tube that leans out of it.
  turret: ({ face, light, dark }) =>
    flat(
      [dark, 'M1 13h1C2 8 4 5 7.5 5h1L15.5 2 17.5 6.5 13 8.5c.7 1.3 1 2.8 1 4.5h1v4H1z'],
      [face, 'M3 12.5C3 8.5 5 6 8 6c3 0 5 2.5 5 6.5z'],
      [light, 'M8.5 8L14.8 5.2l1 2.3L9.5 10.3z'],
      ['#efe6cf', 'M14 4l2-.9 1.6 3.7-2 .9z'],
      ['#6b7681', 'M2 14h12v2H2z'],
    ),
  mortar: ({ face, light, dark }) =>
    flat(
      [dark, 'M1 9h4L4 2l8-1.5L13.5 9H17v8.5H1z'],
      [face, 'M6 9L5.3 5l6-1 .9 5z'],
      [light, 'M4 2.2l8-1.5.6 3.3-8 1.5z'],
      ['#15181c', 'M6 2.7l4.2-.8.2 1.2-4.2.8z'],
      ['#7e8a95', 'M2 10h14v3H2z'],
      ['#59636d', 'M2 14h14v2.5H2z'],
    ),
  // Two long barrels out of a broad housing.
  autocannon: ({ face, light, dark }) =>
    flat(
      [dark, 'M0 7h9v10H0z'],
      [face, 'M1 8h7v5H1z'],
      [light, 'M1 8h7v1.5H1z'],
      [dark, 'M9 7.5h9v3H9zM9 11.5h9v3H9z'],
      [light, 'M9 8h8v1.2H9zM9 12h8v1.2H9z'],
      ['#59636d', 'M1 14h7v2.5H1z'],
    ),
  // The low wide housing, its short thick nozzle, and the fire that says what it is for.
  flame: ({ face, light, dark }) =>
    flat(
      [dark, 'M0 9l2-2h6l2 2v8H0z'],
      [face, 'M1 9.5L2.5 8h5L9 9.5V13H1z'],
      [light, 'M2.5 8h5L9 9.5H1z'],
      ['#6b7681', 'M1 14h8v2H1z'],
      [light, 'M9 9.5h3v3H9z'],
      ['#ff8a2e', 'M12 11c1-3 3-3 3-7 2 2 3 4 3 7s-2 5-4 4c-1-.5-2-2-2-4z'],
      ['#ffd97a', 'M12.5 11c1-1.500 2.500-1.500 3-3.500 1 1.500 1 3.500 0 4.500s-2.500.5-3-1z'],
    ),
  mushroom: ({ face, light, dark }) => pixels(`<path d="M7 9h4l1 7-1 1H7l-1-1z" fill="${light}"/><path d="M1 9c0-4.5 3.5-7.5 8-7.5S17 4.5 17 9l-1 1H2z" fill="${face}"/><path d="M1 9h16l-1 1H2z" fill="${dark}"/><path d="M5 5h2v2H5zM11 6h2v2h-2zM9 3h1v1H9z" fill="${light}"/>`),
  potato: ({ face, light, dark }) => pixels(`<path d="M1 11C1 7 5 6 8 4s9-1 9 4-4 7-9 7-7-1-7-4z" fill="${face}"/><path d="M1 11c3 3 13 2 16-3 0 5-4 7-9 7s-7-1-7-4z" fill="${dark}"/><path d="M6 8h2v1.5H6zM11 6.5h2V8h-2z" fill="${light}"/>`),
  // A wide plate that is full: potatoes, greens and a small mushroom [director 2026-12-25: no two eggs].
  luxuryMeal: ({ face, light, dark }) => pixels(`<ellipse cx="9" cy="11.6" rx="9" ry="5.6" fill="#8b98a4"/><ellipse cx="9" cy="10.7" rx="9" ry="5.5" fill="${light}"/><ellipse cx="9" cy="10.5" rx="6.9" ry="3.9" fill="#cfdae1"/><path d="M3 9.5C2.5 6.5 5 5 7.5 6.5L8 10zM15 9.5c.5-3-2-4.5-4.5-3L10 10z" fill="#5fb04f"/><ellipse cx="6.3" cy="10.3" rx="2.9" ry="2.1" fill="${face}"/><ellipse cx="11.7" cy="10.3" rx="2.9" ry="2.1" fill="#e39a2f"/><path d="M8 8h2v3.2H8z" fill="#f3e3c4"/><path d="M5.8 8.2C5.8 5.7 7.2 4.6 9 4.6s3.2 1.1 3.2 3.6z" fill="${dark}"/><circle cx="8.2" cy="6.6" r=".7" fill="#ffe9d8"/>`),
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
  // The tools stand here (hud.ts).
  { id: 'orders', things: [] },
  { id: 'defence', things: ['wall', 'boundWall', 'concreteWall', 'door', 'boundDoor', 'concreteDoor', 'turret', 'mortar', 'flame', 'autocannon', 'firingStep', 'gearRack'] },
  { id: 'production', things: ['smelter', 'workbench', 'researchBench', 'refinery', 'rig', 'fuelTank', 'materialRack'] },
  { id: 'living', things: ['bed', 'hospital', 'stove', 'mushroom', 'potato', 'freezerRack', 'pebbleBoard'] },
  { id: 'expansion', things: ['module'] },
];

/** Colours that tell the otters apart, in the order they appear: in the look each goes with a face of its own (look/kit/things.ts). */
export const OTTER_SCARVES = ['#f2b52a', '#3fae58', '#f07fae', '#3e8fe0', '#f27a2c', '#e9e4d6', '#9a5fd0', '#e0402f', '#20b5ac', '#8db52e'] as const;

/** Colour of an otter's health bar, by its share of full health (docs/design/raids-screen.md, 1.9.8). */
/** The bar of an otter that is down, and of one that bleeds. */
export const DOWN = '#8b6fd0';
export const BLEEDS = '#ff3b57';

export function healthColor(share: number): string {
  return share < 0.3 ? '#ff5a4c' : share < 0.6 ? '#ffd23e' : '#5dff9a';
}
