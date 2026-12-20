// Furniture and facilities. One builder per tile letter: it gets the block of tiles the letter covers
// (x0, y0, w, h) and adds solids to the shared meshers. To add a new tile kind, add a builder to PROPS.
//
// B = { matteIn, metalIn, decalIn, glowRoom, glowGen, glowLever, floor }  (see world.js)
import { lin, mul, mixc } from './geo.js';
import { hash2 } from '../core/rng.js';

export const C = {
  steelD: lin('#30343a'),
  steel: lin('#565c63'),
  steelL: lin('#858b91'),
  iron: lin('#3c3936'),
  rust: lin('#7c4a2b'),
  hull: lin('#2a2c30'),
  yellow: lin('#b98d25'),
  wood: lin('#7b5737'),
  woodD: lin('#553a25'),
  woodL: lin('#9a7650'),
  cream: lin('#b8b09c'),
  paper: lin('#c9c4b4'),
  blanket: [lin('#8b4238'), lin('#4c6a49'), lin('#3f5b7a'), lin('#9a7a34')],
  soil: lin('#33251b'),
  leaf: lin('#46733a'),
  leafL: lin('#7d9f47'),
  veg: [lin('#c26a2a'), lin('#b5382e'), lin('#c9b84a')],
  white: lin('#b4b8ba'),
  teal: lin('#3f8482'),
  copper: lin('#8c5a2e'),
  crate: lin('#7d6040'),
  crateG: lin('#4b5a46'),
  drumB: lin('#3b5570'),
  drumO: lin('#9a6a2c'),
  canvas: lin('#8a7d64'),
  red: lin('#9c3328'),
  black: lin('#16171a'),
  glass: lin('#5d8a7c'),
  // glows (HDR: values above 1 bloom)
  warm: lin('#ffb46a', 2.6),
  grow: lin('#ff9ad8', 2.2),
  screen: lin('#6fd8ff', 2.2),
  green: lin('#62ff8a', 2.0),
  burner: lin('#ff6a22', 2.6),
  gen: lin('#ff8a2a', 4.0),
  genHot: lin('#ffd08a', 6.0),
};

const rnd = (x, y, k) => hash2(x, y, k);

function bed(B, x0, y0, w, h) {
  // 1 x 2, head to the north
  const cx = x0 + w / 2, cz = y0 + h / 2, k = Math.floor(rnd(x0, y0, 1) * 4);
  B.matteIn.box(cx, 0.13, cz, 0.84, 0.26, h - 0.14, C.woodD, { bevel: 0.03 });
  B.matteIn.box(cx, 0.3, cz, 0.76, 0.12, h - 0.22, C.cream, { bevel: 0.04 });
  B.matteIn.box(cx, 0.33, cz + h * 0.16, 0.8, 0.14, h * 0.6, C.blanket[k], { bevel: 0.05 });
  B.matteIn.box(cx, 0.345, cz - h * 0.08, 0.8, 0.12, 0.12, mul(C.blanket[k], 1.35), { bevel: 0.03 });
  B.matteIn.box(cx, 0.39, cz - h / 2 + 0.3, 0.5, 0.1, 0.3, mul(C.paper, 1.05), { bevel: 0.05 });
  B.matteIn.box(cx, 0.26, cz - h / 2 + 0.07, 0.86, 0.52, 0.08, C.woodD, { bevel: 0.02 });
}

function table(B, x0, y0, w, h) {
  const cx = x0 + w / 2, cz = y0 + h / 2;
  B.matteIn.box(cx, 0.4, cz, w - 0.24, 0.08, h - 0.22, C.wood, { bevel: 0.025 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.matteIn.box(cx + sx * (w / 2 - 0.22), 0.18, cz + sz * (h / 2 - 0.2), 0.08, 0.36, 0.08, C.woodD);
  // bowls and a mug (plain food, no ammunition anywhere)
  for (let i = 0; i < w; i++) {
    const bx = x0 + 0.5 + i + (rnd(x0 + i, y0, 2) - 0.5) * 0.2, bz = cz + (rnd(x0 + i, y0, 3) - 0.5) * 0.2;
    B.matteIn.cyl(bx, 0.47, bz, 0.13, 0.06, 10, C.cream, { r2: 0.16, colTop: C.veg[i % 3] });
    B.metalIn.cyl(bx + 0.26, 0.48, bz + 0.12, 0.055, 0.09, 8, C.steelL, { colTop: C.black });
  }
  // stools
  for (let i = 0; i < w; i++) {
    B.matteIn.cyl(x0 + 0.5 + i, 0.14, y0 + h + 0.02, 0.17, 0.28, 10, C.woodL, { colTop: C.wood });
    B.matteIn.cyl(x0 + 0.5 + i, 0.14, y0 - 0.02, 0.17, 0.28, 10, C.woodL, { colTop: C.wood });
  }
}

function stove(B, x0, y0) {
  const cx = x0 + 0.5, cz = y0 + 0.5;
  B.metalIn.box(cx, 0.24, cz, 0.88, 0.48, 0.84, C.steel, { bevel: 0.03 });
  B.metalIn.box(cx, 0.5, cz - 0.36, 0.88, 0.34, 0.1, C.steelD);
  for (const [dx, dz, lit] of [[-0.2, -0.12, 0], [0.2, -0.12, 1], [-0.2, 0.2, 0], [0.2, 0.2, 0]]) {
    B.metalIn.cyl(cx + dx, 0.49, cz + dz, 0.13, 0.02, 10, C.black);
    if (lit) B.glowRoom.cyl(cx + dx, 0.5, cz + dz, 0.105, 0.02, 10, C.burner);
  }
  B.metalIn.cyl(cx + 0.2, 0.57, cz - 0.12, 0.12, 0.14, 10, C.steelL, { colTop: lin('#8a5a30') });
  B.metalIn.box(cx + 0.36, 0.6, cz - 0.12, 0.16, 0.03, 0.04, C.iron);
}

function workbench(B, x0, y0, w) {
  const cx = x0 + w / 2, cz = y0 + 0.5;
  B.matteIn.box(cx, 0.42, cz, w - 0.1, 0.1, 0.8, C.woodL, { bevel: 0.02 });
  B.metalIn.box(cx, 0.2, cz, w - 0.2, 0.4, 0.7, C.steelD);
  B.metalIn.box(x0 + 0.3, 0.54, cz + 0.2, 0.2, 0.14, 0.28, C.steel, { bevel: 0.03 }); // vise
  B.metalIn.box(x0 + 0.3, 0.6, cz + 0.2, 0.36, 0.04, 0.05, C.steelL);
  B.matteIn.box(x0 + w - 0.45, 0.53, cz - 0.12, 0.5, 0.14, 0.3, C.red, { bevel: 0.03 }); // toolbox
  B.metalIn.box(x0 + w - 0.45, 0.61, cz - 0.12, 0.2, 0.03, 0.05, C.steelL);
  B.metalIn.cyl(x0 + 1.0, 0.49, cz + 0.18, 0.11, 0.04, 8, C.steelL, { colTop: C.steel }); // gear
  B.matteIn.box(x0 + 0.95, 0.48, cz - 0.2, 0.5, 0.03, 0.09, C.wood, {});
  B.metalIn.box(x0 + w - 0.5, 0.48, cz + 0.24, 0.34, 0.03, 0.05, C.steelL);
}

function planter(B, x0, y0, w) {
  const cz = y0 + 0.5;
  B.matteIn.box(x0 + w / 2, 0.14, cz, w - 0.08, 0.28, 0.86, C.woodD, { bevel: 0.03 });
  B.matteIn.box(x0 + w / 2, 0.27, cz, w - 0.2, 0.06, 0.72, C.soil);
  for (let i = 0; i < w * 3; i++) for (let j = 0; j < 2; j++) {
    const px = x0 + 0.22 + i / 3 + (rnd(i, y0 * 7 + j, 4) - 0.5) * 0.08, pz = cz - 0.17 + j * 0.34 + (rnd(i, y0 * 7 + j, 5) - 0.5) * 0.06;
    const s = 0.09 + rnd(i, y0 * 7 + j, 6) * 0.07;
    const col = mixc(C.leaf, C.leafL, rnd(i, y0 * 7 + j, 7));
    B.matteIn.ball(px, 0.3 + s * 0.6, pz, s, s * 0.75, s, col, { seg: 7, rings: 3, half: true });
    if (rnd(i, y0 * 7 + j, 8) < 0.3) B.matteIn.ball(px + s * 0.5, 0.36 + s * 0.4, pz + s * 0.3, 0.035, 0.035, 0.035, C.veg[(i + j) % 3], { seg: 5, rings: 3 });
  }
  // grow-light bar on two posts along the north edge
  B.metalIn.box(x0 + 0.12, 0.36, cz - 0.4, 0.06, 0.72, 0.06, C.steelD);
  B.metalIn.box(x0 + w - 0.12, 0.36, cz - 0.4, 0.06, 0.72, 0.06, C.steelD);
  B.metalIn.box(x0 + w / 2, 0.72, cz - 0.4, w - 0.2, 0.05, 0.1, C.steelD);
  B.glowRoom.box(x0 + w / 2, 0.75, cz - 0.4, w - 0.4, 0.02, 0.05, C.grow);
}

function medBed(B, x0, y0, w, h) {
  const cx = x0 + w / 2, cz = y0 + h / 2;
  B.metalIn.box(cx, 0.16, cz, 0.8, 0.3, h - 0.16, C.steelL, { bevel: 0.03 });
  B.matteIn.box(cx, 0.34, cz, 0.72, 0.1, h - 0.24, C.white, { bevel: 0.04 });
  B.matteIn.box(cx, 0.37, cz + h * 0.14, 0.74, 0.1, h * 0.5, C.teal, { bevel: 0.04 });
  B.matteIn.box(cx, 0.41, cz - h / 2 + 0.3, 0.44, 0.08, 0.26, C.paper, { bevel: 0.04 });
  // drip stand and a small monitor
  B.metalIn.cyl(cx + 0.44, 0.45, cz - h / 2 + 0.2, 0.025, 0.9, 6, C.steelL);
  B.matteIn.box(cx + 0.44, 0.9, cz - h / 2 + 0.2, 0.1, 0.14, 0.1, C.glass, { bevel: 0.02 });
  B.metalIn.box(cx - 0.44, 0.5, cz + h / 2 - 0.25, 0.14, 0.3, 0.22, C.steelD, { bevel: 0.02 });
  B.glowRoom.box(cx - 0.44, 0.66, cz + h / 2 - 0.25, 0.09, 0.02, 0.15, C.green);
}

function desk(B, x0, y0, w) {
  const cx = x0 + w / 2, cz = y0 + 0.5;
  B.metalIn.box(cx, 0.4, cz, w - 0.1, 0.08, 0.82, C.steel, { bevel: 0.02 });
  B.metalIn.box(cx, 0.18, cz, w - 0.2, 0.36, 0.7, C.steelD);
  // monitor leaning back so the screen faces up a little
  B.metalIn.box(x0 + 0.6, 0.56, cz - 0.24, 0.6, 0.26, 0.1, C.black, { bevel: 0.02 });
  B.glowRoom.at(x0 + 0.6, 0.58, cz - 0.17, 0, () => B.glowRoom.plane(0, 0, 0, 0.5, 0.2, C.screen), -0.9);
  B.glowRoom.box(x0 + 0.6, 0.445, cz + 0.02, 0.4, 0.01, 0.1, mul(C.screen, 0.35));
  B.matteIn.plane(x0 + 1.3, 0.445, cz + 0.05, 0.3, 0.4, C.paper);
  B.matteIn.at(x0 + 1.55, 0.447, cz - 0.18, 0.5, () => B.matteIn.plane(0, 0, 0, 0.26, 0.34, mul(C.paper, 0.9)));
  B.matteIn.cyl(x0 + 1.72, 0.52, cz + 0.2, 0.08, 0.16, 8, C.glass, { colTop: mul(C.glass, 1.5) });
  B.glowRoom.cyl(x0 + 1.72, 0.605, cz + 0.2, 0.05, 0.01, 8, mul(C.green, 0.5));
}

function crate(B, x0, y0) {
  const cx = x0 + 0.5, cz = y0 + 0.5, k = rnd(x0, y0, 11), a = (rnd(x0, y0, 12) - 0.5) * 0.3;
  if (k < 0.34) {
    // wooden crate with battens
    const col = k < 0.2 ? C.crate : C.crateG;
    B.matteIn.at(cx, 0, cz, a, () => {
      B.matteIn.box(0, 0.33, 0, 0.78, 0.66, 0.78, col, { bevel: 0.02 });
      B.matteIn.box(0, 0.67, -0.3, 0.8, 0.03, 0.1, mul(col, 0.7));
      B.matteIn.box(0, 0.67, 0.3, 0.8, 0.03, 0.1, mul(col, 0.7));
      B.matteIn.box(0, 0.675, 0, 0.1, 0.03, 0.8, mul(col, 0.8));
    });
  } else if (k < 0.6) {
    // two drums
    for (const [dx, dz, c] of [[-0.19, -0.14, C.drumB], [0.2, 0.17, k < 0.47 ? C.drumO : C.drumB]]) {
      B.metalIn.cyl(cx + dx, 0.35, cz + dz, 0.24, 0.7, 12, c, { colTop: mul(c, 0.8) });
      B.metalIn.cyl(cx + dx, 0.71, cz + dz, 0.25, 0.03, 12, mul(c, 1.25), { cap: false });
      B.metalIn.cyl(cx + dx + 0.1, 0.715, cz + dz - 0.06, 0.04, 0.03, 6, C.steelL);
    }
  } else if (k < 0.82) {
    // shelf unit: steel frame, boxes and sacks on top
    B.metalIn.box(cx, 0.4, cz, 0.86, 0.8, 0.7, C.steelD, { bevel: 0.02 });
    B.matteIn.box(cx - 0.2, 0.87, cz - 0.08, 0.36, 0.14, 0.4, C.canvas, { bevel: 0.05 });
    B.matteIn.box(cx + 0.22, 0.86, cz + 0.1, 0.3, 0.12, 0.3, C.crate, { bevel: 0.02 });
    B.matteIn.box(cx + 0.2, 0.84, cz - 0.22, 0.26, 0.08, 0.2, C.crateG, { bevel: 0.02 });
  } else {
    // stacked boxes under a tarp
    B.matteIn.at(cx, 0, cz, a, () => {
      B.matteIn.box(0, 0.22, 0, 0.82, 0.44, 0.74, C.crate, { bevel: 0.02 });
      B.matteIn.box(-0.1, 0.56, 0.05, 0.56, 0.26, 0.5, C.canvas, { bevel: 0.08 });
      B.matteIn.box(0.28, 0.5, -0.2, 0.2, 0.12, 0.2, C.crateG, { bevel: 0.02 });
    });
  }
}

/**
 * Generator 3 x 3: an open frame around a glowing core, like a lantern. The real light sits low inside it,
 * so the four pylons throw long shadows across the hall floor and the walls keep the light in the room.
 */
function generator(B, x0, y0) {
  const cx = x0 + 1.5, cz = y0 + 1.5;
  B.metalIn.box(cx, 0.06, cz, 2.76, 0.12, 2.76, C.steelD, { bevel: 0.05 });
  for (const s of [-1, 1]) {
    B.matteIn.box(cx, 0.122, cz + s * 1.3, 2.6, 0.01, 0.08, C.yellow);
    B.matteIn.box(cx + s * 1.3, 0.122, cz, 0.08, 0.01, 2.6, C.yellow);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    B.metalIn.box(cx + sx * 1.08, 0.5, cz + sz * 1.08, 0.4, 0.9, 0.4, C.steel, { bevel: 0.06 });
    B.metalIn.cyl(cx + sx * 1.08, 0.96, cz + sz * 1.08, 0.1, 0.04, 6, C.steelL);
    // copper feed pipe from the core to the pylon
    B.metalIn.at(cx + sx * 0.6, 0.6, cz + sz * 0.6, Math.atan2(-sz, sx), () => B.metalIn.cyl(0, 0, 0, 0.07, 0.62, 8, C.copper, { axis: 'x' }));
  }
  // top frame
  for (const s of [-1, 1]) {
    B.metalIn.box(cx, 0.9, cz + s * 1.08, 1.76, 0.1, 0.2, C.steelD, { bevel: 0.03 });
    B.metalIn.box(cx + s * 1.08, 0.9, cz, 0.2, 0.1, 1.76, C.steelD, { bevel: 0.03 });
  }
  // core: dark drum with glowing bands and a glowing crown
  B.genCore.cyl(cx, 0.45, cz, 0.6, 0.66, 16, C.iron, { colTop: C.steelD });
  B.genCore.cyl(cx, 0.83, cz, 0.44, 0.1, 16, C.steelD, { colTop: C.iron });
  B.glowGen.cyl(cx, 0.785, cz, 0.585, 0.012, 24, C.gen, { r2: 0.585 });
  B.genCore.cyl(cx, 0.79, cz, 0.47, 0.014, 16, C.steelD);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.39;
    B.glowGen.at(cx, 0.885, cz, a, () => B.glowGen.box(0.26, 0, 0, 0.2, 0.012, 0.06, C.genHot));
  }
  B.glowGen.cyl(cx, 0.89, cz, 0.1, 0.012, 10, C.genHot);
  for (const [bh, br] of [[0.3, 0.61], [0.55, 0.61]]) B.glowGen.cyl(cx, bh, cz, br, 0.05, 16, C.gen, { cap: false });
  // side tanks
  B.metalIn.cyl(cx - 1.08, 0.36, cz, 0.2, 0.5, 10, C.rust, { colTop: mul(C.rust, 0.8) });
  B.metalIn.cyl(cx + 1.08, 0.36, cz, 0.2, 0.5, 10, C.steel, { colTop: C.steelD });
}

function lever(B, x0, y0) {
  const cx = x0 + 0.5, cz = y0 + 0.5;
  B.metalIn.box(cx, 0.22, cz, 0.8, 0.44, 0.84, C.steelD, { bevel: 0.05 });
  B.metalIn.box(cx, 0.455, cz, 0.5, 0.03, 0.7, C.steel, { bevel: 0.01 });
  B.matteIn.box(cx, 0.475, cz, 0.09, 0.01, 0.52, C.black);
  B.matteIn.box(cx - 0.3, 0.445, cz, 0.06, 0.01, 0.7, C.yellow);
  B.matteIn.box(cx + 0.3, 0.445, cz, 0.06, 0.01, 0.7, C.yellow);
  // lamps: [0] north end = "up / running", [1] south end = "down / combat"
  B.leverUp.cyl(cx + 0.17, 0.48, cz - 0.24, 0.05, 0.02, 8, lin('#7dffb0', 2.2));
  B.leverDown.cyl(cx + 0.17, 0.48, cz + 0.24, 0.05, 0.02, 8, lin('#ff5a2a', 2.6));
}

/** Gun rack 1 x 4: four open bays. The rifles and helmets in the bays come from the draw list. */
function rack(B, x0, y0, w) {
  const cz = y0 + 0.5;
  B.metalIn.box(x0 + w / 2, 0.06, cz, w - 0.06, 0.12, 0.84, C.steelD, { bevel: 0.03 });
  B.metalIn.box(x0 + w / 2, 0.42, cz - 0.36, w - 0.06, 0.84, 0.1, C.steel, { bevel: 0.02 });
  for (let i = 0; i <= w; i++) B.metalIn.box(x0 + 0.03 + i * (w - 0.06) / w, 0.36, cz, 0.06, 0.72, 0.8, C.steel, { bevel: 0.02 });
  for (let i = 0; i < w; i++) {
    B.matteIn.box(x0 + 0.5 + i, 0.13, cz + 0.02, 0.72, 0.02, 0.62, mul(C.canvas, 0.55));
    B.matteIn.box(x0 + 0.5 + i, 0.845, cz - 0.36, 0.3, 0.01, 0.06, C.yellow);
  }
}

export const PROPS = { b: bed, t: table, k: stove, w: workbench, f: planter, m: medBed, r: desk, x: crate, G: generator, L: lever, R: rack };
/** Letters whose tiles are grouped into one block (the rest are built tile by tile). */
export const GROUPED = new Set(['b', 't', 'w', 'f', 'm', 'r', 'G', 'R']);
