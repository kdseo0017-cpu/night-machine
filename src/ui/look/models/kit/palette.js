/**
 * The named colours of everything the otters built: [colour, roughness, metalness]. They are the colours the kit has
 * today; the colour scheme in use draws each one to its own tone (kit.js, `slots`). Change one here and every chosen
 * shape follows.
 */
export const SLOTS = {
  frame: ['#454b55', 0.45, 0.35], // what carries it: base plates, posts, feet
  dark: ['#26292e', 0.8, 0.1], // openings, undersides, what lies in shade
  metal: ['#747c87', 0.4, 0.4], // bare metal
  light: ['#aab1ba', 0.34, 0.45], // pale metal: rims and tops that must catch the light
  accent: ['#e6aa1f', 0.5, 0], // ONE small mark a thing; in the scheme `tones` it is the only colour left
  mark: ['#e3d7bc', 0.8, 0], // painted signs, labels, pale outlines
  wood: ['#a9723f', 0.7, 0],
  woodDark: ['#7a4f2c', 0.72, 0],
  soil: ['#4a3424', 0.95, 0],
  cloth: ['#b9a77d', 0.9, 0], // canvas, straps, padding
  rubber: ['#222428', 0.85, 0],
  copper: ['#c8752f', 0.36, 0.6],
  glass: ['#3a444c', 0.25, 0],
};
/** What lives keeps its colour in every scheme. */
export const LIVING = {
  plant: ['#3ea53a', 0.6, 0],
  plantLight: ['#93d640', 0.58, 0],
};
/** The slot `body`: the main field of colour, by object. */
export const BODY = {
  turret: ['#e9ae22', 0.42, 0.08],
  'combat-rack': ['#5f7048', 0.6, 0],
  mushroom: ['#a9723f', 0.7, 0],
  crate: ['#a9723f', 0.7, 0],
  walkway: ['#c4902f', 0.7, 0],
  pod: ['#34373d', 0.55, 0.6],
  anchor: ['#34373d', 0.55, 0.6],
  bed: ['#a9723f', 0.7, 0],
  hospital: ['#dfe4e6', 0.5, 0],
  rack: ['#4f6f94', 0.45, 0.2],
  freezer: ['#e3eaee', 0.4, 0],
  drill: ['#e8ad20', 0.45, 0.05],
  smelter: ['#b4583a', 0.75, 0],
  refinery: ['#2f8f98', 0.4, 0.15],
  stove: ['#cf6b43', 0.5, 0],
  workbench: ['#a9723f', 0.7, 0],
  research: ['#e6eaee', 0.35, 0],
  lever: ['#d8402a', 0.42, 0], // the handle
  potato: ['#a9723f', 0.7, 0],
  fiberwood: ['#a9723f', 0.7, 0],
  mortar: ['#5f9150', 0.55, 0],
  handdrill: ['#e8ad20', 0.45, 0.05],
  vein: ['#9a8064', 1, 0], // the brown stone of the waste
  otter: ['#3f7fce', 0.8, 0], // the work clothes
  monster: ['#45423f', 1, 0],
};
export const BODY_ELSE = ['#747c87', 0.45, 0.2];
/** More slots that only one kind of object has. */
const LINEN = { linen: ['#ece6d5', 0.85, 0] }; // sheets and pillows
export const MORE = {
  // One blanket for all beds and one for all hospital beds: things of the same kind have the same colour (director, 2026-12-23).
  bed: { ...LINEN, blanket: ['#7d858e', 0.92, 0] },
  // The medical mark is teal on white, never a red cross (director, 2026-12-23), and never the green of a status light.
  hospital: { ...LINEN, blanket: ['#8fa39f', 0.9, 0], medic: ['#1c9a94', 0.5, 0] },
  potato: { water: ['#4f8f9c', 0.2, 0] }, // in the troughs
  heart: { shale: ['#465163', 0.7, 0], hollow: ['#0a0b0c', 0.95, 0] }, // the fuel in its bunkers, and their floor: where there is none it is dark
  // What the machines make, in their trays: the colours of the goods.
  drill: { shale: ['#46505f', 0.7, 0], ore: ['#6b4a3c', 0.8, 0], oreHot: ['#d06a2c', 0.4, 0.5], stone: ['#aeb1b2', 0.8, 0], stoneDark: ['#9ea2a5', 0.82, 0] },
  smelter: { ore: ['#6b4a3c', 0.8, 0], oreHot: ['#d06a2c', 0.4, 0.5], steel: ['#a9c0dc', 0.28, 0.6] },
  refinery: { chem: ['#ea6a1f', 0.38, 0.1], chemDark: ['#8f2f14', 0.45, 0.1], polymer: ['#9a6be0', 0.32, 0], polymerDark: ['#6a43b0', 0.36, 0] },
  stove: { enamel: ['#efe3c6', 0.45, 0], pot: ['#3f7fae', 0.4, 0.1], stew: ['#d9772e', 0.45, 0] },
  workbench: { part: ['#23a79c', 0.4, 0.1] }, // the component on the bench
  // The ground is nature's: the colour schemes leave it alone.
  vein: {
    groundDark: ['#805f41', 1, 0], // the earth all around, into which an edge runs out
    stone: ['#b9bcbd', 0.82, 0], stoneDark: ['#9ea2a5', 0.82, 0], ore: ['#6b4a3c', 0.8, 0], oreHot: ['#d06a2c', 0.4, 0.5], // fresh breaks: the colours of the goods
    iron: ['#716e6c', 0.44, 0.55], // a face of a great lode that broke
    shale: ['#3a4250', 0.75, 0], shaleLight: ['#566173', 0.7, 0], oil: ['#1d2026', 0.25, 0],
  },
  monster: {
    ridge: ['#62605d', 1, 0], // what faces up
    under: ['#262423', 1, 0], // what faces down or away
    glint: ['#8a8782', 0.5, 0], // a few narrow edges that answer a searchlight
  },
  goods: {
    shale: ['#3a4250', 0.75, 0], shaleLight: ['#566173', 0.7, 0], ore: ['#5a4640', 0.8, 0], oreHot: ['#c9642a', 0.4, 0.55], stone: ['#b9bcbd', 0.82, 0], stoneDark: ['#9ea2a5', 0.82, 0],
    steel: ['#a9c0dc', 0.28, 0.6], steelDark: ['#7f95b4', 0.32, 0.55], cane: ['#cdbb66', 0.6, 0], caneDark: ['#93903f', 0.65, 0],
    plate: ['#f2efe6', 0.35, 0], tray: ['#8e2f45', 0.45, 0], gold: ['#e2b13c', 0.35, 0.5], tin: ['#c4ccd2', 0.25, 0.7], label: ['#c8452f', 0.55, 0],
    chem: ['#ea6a1f', 0.38, 0.1], chemDark: ['#8f2f14', 0.45, 0.1], polymer: ['#9a6be0', 0.32, 0], polymerDark: ['#6a43b0', 0.36, 0], teal: ['#23a79c', 0.4, 0.1],
  },
};
