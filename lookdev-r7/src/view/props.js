// Furniture and facilities, in the settler grammar: chunky rounded solids, clean colour fields, no textures.
// One builder per tile letter: it gets the block of tiles the letter covers (x0, y0, w, h) and adds solids to
// the shared meshers. To add a new tile kind, add a builder to PROPS (and its letter to core/tiles.js).
//
//   B.S  lit solids (colour + roughness + metalness per vertex)
//   B.E  emitters: an additive glow laid over a lit base; its brightness comes from a channel (see CH)
import { paint, tone, mixPaint, glow } from './geo.js';
import { hash2 } from '../core/rng.js';

/** Emitter channels: one brightness per channel per frame, so the whole base's glow is one draw call. */
export const CH = {
  GEN: 0, HEAD: 1, TAIL: 2, LEVER_UP: 3, LEVER_DOWN: 4, CABLE: 5, ON: 6, DOOR: 7,
  lamp: (room) => 8 + room, // the lamp globes of a room
  dev: (room) => 24 + room, // home devices in a room (screens, burners, grow lights): off in combat
  COUNT: 40,
};

export const P = {
  wall: paint('#9ba1a8', 0.74), wallSide: paint('#7b8189', 0.78), wallCore: paint('#26292e', 0.9),
  hull: paint('#3b4048', 0.5, 0.3), steelD: paint('#454b55', 0.45, 0.35), steel: paint('#747c87', 0.4, 0.4), steelL: paint('#aab1ba', 0.34, 0.45),
  iron: paint('#3b3a3c', 0.5, 0.4), black: paint('#1a1b1e', 0.75), rubber: paint('#222428', 0.85),
  yellow: paint('#e6aa1f', 0.5), red: paint('#d24a34', 0.45), orange: paint('#e37b29', 0.5), green: paint('#4da55b', 0.5),
  blue: paint('#3d78c4', 0.48), teal: paint('#2fa9a1', 0.5), cyan: paint('#3ac6d6', 0.4), olive: paint('#6c7b4c', 0.6),
  wood: paint('#a9723f', 0.7), woodD: paint('#7a4f2c', 0.72), woodL: paint('#cb955a', 0.68),
  cream: paint('#e3d7bc', 0.8), paper: paint('#ece6d5', 0.85), white: paint('#dfe4e6', 0.5),
  blanket: [paint('#cf4d3e', 0.92), paint('#4f9d58', 0.92), paint('#3f76bd', 0.92), paint('#dba92c', 0.92)],
  soil: paint('#4a3424', 0.95), leaf: paint('#3ea53a', 0.6), leafL: paint('#93d640', 0.58),
  veg: [paint('#f08b2a', 0.5), paint('#e3483b', 0.5), paint('#f2d24c', 0.5)],
  canvas: paint('#b9a77d', 0.9), crate: paint('#bb8740', 0.72), crateG: paint('#70895a', 0.72),
  drumB: paint('#3f74b5', 0.42, 0.2), drumO: paint('#e1872f', 0.42, 0.2), copper: paint('#c8752f', 0.36, 0.6),
  glass: paint('#3a444c', 0.25), lampOff: paint('#8c8a84', 0.35),
  // glows (linear values above 1 bloom)
  gWarm: glow('#ffb86a', 1), gGrow: glow('#ff8fe0', 2.6), gScreen: glow('#5fdcff', 2.4), gGreen: glow('#5dff8c', 2.2),
  gBurner: glow('#ff6a22', 3.0), gGen: glow('#ff8426', 3.4), gGenHot: glow('#ffd9a0', 6.5), gHead: glow('#fff1cc', 6),
  gTail: glow('#ff3a20', 3.5), gUp: glow('#6dffae', 2.6), gDown: glow('#ff4a22', 3.4), gCable: glow('#ff7a1c', 2.6), gOne: glow('#ffffff', 1),
};

const rnd = (x, y, k) => hash2(x, y, k);

/** A glowing box / cylinder / ball: a lit base in the solids, the same shape again in the emitters. */
export function glowBox(B, ch, cx, cy, cz, sx, sy, sz, G, base = P.glass, o = {}) {
  B.S.box(cx, cy, cz, sx, sy, sz, base, o);
  B.E.extra = ch;
  B.E.box(cx, cy, cz, sx, sy, sz, G, o);
}
export function glowCyl(B, ch, cx, cy, cz, r, h, seg, G, base = P.glass, o = {}) {
  B.S.cyl(cx, cy, cz, r, h, seg, base, o);
  B.E.extra = ch;
  B.E.cyl(cx, cy, cz, r, h, seg, G, o);
}
export function glowBall(B, ch, cx, cy, cz, r, G, base = P.lampOff, o = { seg: 10, rings: 6 }) {
  B.S.ball(cx, cy, cz, r, r, r, base, o);
  B.E.extra = ch;
  B.E.ball(cx, cy, cz, r, r, r, G, o);
}
/** Run fn inside the same local frame on both meshers. */
export function both(B, x, y, z, rotY, fn, rotX = 0, rotZ = 0) {
  B.S.at(x, y, z, rotY, () => B.E.at(x, y, z, rotY, fn, rotX, rotZ), rotX, rotZ);
}

function bed(B, x0, y0, w, h) {
  // 1 x 2, head to the north: a frame, a mattress, a blanket in one clear colour, a pillow
  const cx = x0 + w / 2, cz = y0 + h / 2, k = Math.floor(rnd(x0, y0, 1) * 4), S = B.S;
  S.box(cx, 0.14, cz, 0.86, 0.28, h - 0.12, P.woodD);
  S.box(cx, 0.33, cz, 0.76, 0.14, h - 0.24, P.cream);
  S.box(cx, 0.37, cz + h * 0.17, 0.8, 0.16, h * 0.58, P.blanket[k]);
  S.box(cx, 0.4, cz - h * 0.09, 0.8, 0.1, 0.16, tone(P.blanket[k], 1.3));
  S.box(cx, 0.43, cz - h / 2 + 0.3, 0.5, 0.12, 0.3, P.white);
  S.box(cx, 0.3, cz - h / 2 + 0.08, 0.88, 0.6, 0.1, P.wood);
}

function table(B, x0, y0, w, h) {
  const cx = x0 + w / 2, cz = y0 + h / 2, S = B.S;
  S.box(cx, 0.4, cz, w - 0.2, 0.1, h - 0.2, P.woodL);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) S.box(cx + sx * (w / 2 - 0.22), 0.18, cz + sz * (h / 2 - 0.2), 0.1, 0.36, 0.1, P.woodD);
  // bowls and mugs (plain food, no ammunition anywhere)
  for (let i = 0; i < w; i++) {
    const bx = x0 + 0.5 + i + (rnd(x0 + i, y0, 2) - 0.5) * 0.2, bz = cz + (rnd(x0 + i, y0, 3) - 0.5) * 0.2;
    S.cyl(bx, 0.48, bz, 0.12, 0.07, 10, P.cream, { r2: 0.16, top: P.veg[i % 3], bevel: 0.02 });
    S.cyl(bx + 0.27, 0.495, bz + 0.12, 0.06, 0.1, 8, P.blue, { top: P.black, bevel: 0.015 });
  }
  for (let i = 0; i < w; i++) for (const z of [y0 + h + 0.02, y0 - 0.02]) S.cyl(x0 + 0.5 + i, 0.14, z, 0.18, 0.28, 12, P.red, { top: tone(P.red, 1.15) });
}

function stove(B, x0, y0, w, h, ctx) {
  const cx = x0 + 0.5, cz = y0 + 0.5, S = B.S;
  S.box(cx, 0.25, cz, 0.88, 0.5, 0.86, P.white);
  S.box(cx, 0.56, cz - 0.36, 0.88, 0.22, 0.12, P.steelD);
  for (const [dx, dz, on] of [[-0.2, -0.1, 0], [0.2, -0.1, 1], [-0.2, 0.22, 0], [0.2, 0.22, 0]]) {
    S.cyl(cx + dx, 0.505, cz + dz, 0.13, 0.02, 10, P.black, { bevel: 0 });
    if (on) glowCyl(B, ctx.dev, cx + dx, 0.515, cz + dz, 0.11, 0.02, 10, P.gBurner, P.black, { bevel: 0 });
  }
  S.cyl(cx + 0.2, 0.6, cz - 0.1, 0.13, 0.16, 10, P.steelL, { top: P.orange });
  S.box(cx + 0.38, 0.62, cz - 0.1, 0.18, 0.04, 0.05, P.black);
}

function workbench(B, x0, y0, w) {
  const cx = x0 + w / 2, cz = y0 + 0.5, S = B.S;
  S.box(cx, 0.42, cz, w - 0.08, 0.12, 0.82, P.woodL);
  S.box(cx, 0.19, cz, w - 0.22, 0.38, 0.7, P.steelD);
  S.box(x0 + 0.3, 0.56, cz + 0.2, 0.22, 0.16, 0.3, P.blue); // vise
  S.box(x0 + 0.3, 0.63, cz + 0.2, 0.38, 0.05, 0.07, P.steelL);
  S.box(x0 + w - 0.45, 0.56, cz - 0.12, 0.5, 0.16, 0.32, P.red); // toolbox
  S.box(x0 + w - 0.45, 0.65, cz - 0.12, 0.22, 0.04, 0.06, P.steelL);
  S.cyl(x0 + 1.0, 0.5, cz + 0.18, 0.12, 0.05, 8, P.steelL, { smooth: false });
  S.box(x0 + 0.95, 0.495, cz - 0.2, 0.5, 0.04, 0.1, P.wood);
  S.box(x0 + w - 0.5, 0.495, cz + 0.24, 0.34, 0.04, 0.06, P.yellow);
}

function planter(B, x0, y0, w, h, ctx) {
  // the farm: a trough of dark soil, round vivid crops in clusters, a grow light on two posts
  const cz = y0 + 0.5, S = B.S;
  S.box(x0 + w / 2, 0.15, cz, w - 0.06, 0.3, 0.88, P.wood);
  S.box(x0 + w / 2, 0.29, cz, w - 0.22, 0.06, 0.7, P.soil, { bevel: 0 });
  for (let i = 0; i < w * 3; i++) for (let j = 0; j < 2; j++) {
    const px = x0 + 0.22 + i / 3 + (rnd(i, y0 * 7 + j, 4) - 0.5) * 0.08, pz = cz - 0.17 + j * 0.34 + (rnd(i, y0 * 7 + j, 5) - 0.5) * 0.06;
    const s = 0.1 + rnd(i, y0 * 7 + j, 6) * 0.07;
    S.ball(px, 0.31 + s * 0.6, pz, s, s * 0.8, s, mixPaint(P.leaf, P.leafL, rnd(i, y0 * 7 + j, 7)), { seg: 7, rings: 3, half: true });
    if (rnd(i, y0 * 7 + j, 8) < 0.32) S.ball(px + s * 0.5, 0.38 + s * 0.4, pz + s * 0.3, 0.04, 0.04, 0.04, P.veg[(i + j) % 3], { seg: 5, rings: 3 });
  }
  S.box(x0 + 0.12, 0.38, cz - 0.4, 0.08, 0.76, 0.08, P.steelD);
  S.box(x0 + w - 0.12, 0.38, cz - 0.4, 0.08, 0.76, 0.08, P.steelD);
  S.box(x0 + w / 2, 0.76, cz - 0.4, w - 0.16, 0.07, 0.12, P.steelD);
  glowBox(B, ctx.dev, x0 + w / 2, 0.8, cz - 0.4, w - 0.4, 0.03, 0.06, P.gGrow, P.glass, { bevel: 0 });
}

function medBed(B, x0, y0, w, h, ctx) {
  const cx = x0 + w / 2, cz = y0 + h / 2, S = B.S;
  S.box(cx, 0.17, cz, 0.82, 0.32, h - 0.14, P.steelL);
  S.box(cx, 0.36, cz, 0.72, 0.12, h - 0.24, P.white);
  S.box(cx, 0.4, cz + h * 0.15, 0.76, 0.12, h * 0.5, P.teal);
  S.box(cx, 0.44, cz - h / 2 + 0.3, 0.44, 0.1, 0.26, P.paper);
  S.cyl(cx + 0.44, 0.48, cz - h / 2 + 0.2, 0.03, 0.96, 6, P.steelL);
  S.box(cx + 0.44, 0.94, cz - h / 2 + 0.2, 0.12, 0.16, 0.12, P.cyan);
  S.box(cx - 0.44, 0.5, cz + h / 2 - 0.25, 0.16, 0.34, 0.24, P.steelD);
  glowBox(B, ctx.dev, cx - 0.44, 0.68, cz + h / 2 - 0.25, 0.1, 0.02, 0.16, P.gGreen, P.glass, { bevel: 0 });
}

function desk(B, x0, y0, w, h, ctx) {
  // research desk: the lab's cool cyan comes from its screens
  const cx = x0 + w / 2, cz = y0 + 0.5, S = B.S;
  S.box(cx, 0.4, cz, w - 0.08, 0.1, 0.84, P.white);
  S.box(cx, 0.18, cz, w - 0.22, 0.36, 0.7, P.steelD);
  S.box(x0 + 0.6, 0.6, cz - 0.26, 0.62, 0.3, 0.12, P.black);
  both(B, x0 + 0.6, 0.6, cz - 0.19, 0, () => { B.E.extra = ctx.dev; B.E.plane(0, 0, 0, 0.5, 0.22, P.gScreen); }, -0.95);
  glowBox(B, ctx.dev, x0 + 0.6, 0.455, cz + 0.04, 0.42, 0.012, 0.12, tone(P.gScreen, 0.3), P.black, { bevel: 0 });
  S.plane(x0 + 1.3, 0.452, cz + 0.05, 0.3, 0.4, P.paper);
  S.at(x0 + 1.55, 0.454, cz - 0.18, 0.5, () => S.plane(0, 0, 0, 0.26, 0.34, tone(P.paper, 0.9)));
  S.cyl(x0 + 1.72, 0.54, cz + 0.2, 0.08, 0.18, 8, P.cyan, { top: tone(P.cyan, 1.3) });
}

function crate(B, x0, y0) {
  const cx = x0 + 0.5, cz = y0 + 0.5, k = rnd(x0, y0, 11), a = (rnd(x0, y0, 12) - 0.5) * 0.3, S = B.S;
  if (k < 0.34) {
    // crate with a cross of battens
    const col = k < 0.2 ? P.crate : P.crateG;
    S.at(cx, 0, cz, a, () => {
      S.box(0, 0.34, 0, 0.8, 0.68, 0.8, col);
      for (const r of [Math.PI / 4, -Math.PI / 4]) S.at(0, 0.685, 0, r, () => S.box(0, 0, 0, 0.92, 0.035, 0.1, tone(col, 0.7)));
      for (const s of [-1, 1]) { S.box(0, 0.685, s * 0.345, 0.8, 0.035, 0.1, tone(col, 0.78)); S.box(s * 0.345, 0.685, 0, 0.1, 0.035, 0.8, tone(col, 0.78)); }
    });
  } else if (k < 0.6) {
    for (const [dx, dz, c] of [[-0.19, -0.14, P.drumB], [0.2, 0.17, k < 0.47 ? P.drumO : P.drumB]]) {
      S.cyl(cx + dx, 0.36, cz + dz, 0.25, 0.72, 14, c, { top: tone(c, 0.85) });
      S.cyl(cx + dx + 0.1, 0.735, cz + dz - 0.06, 0.05, 0.03, 6, P.steelL);
    }
  } else if (k < 0.82) {
    // shelf unit with boxes and a sack on top
    S.box(cx, 0.4, cz, 0.88, 0.8, 0.72, P.steelD);
    S.box(cx - 0.2, 0.88, cz - 0.08, 0.38, 0.16, 0.42, P.canvas);
    S.box(cx + 0.22, 0.87, cz + 0.1, 0.3, 0.14, 0.3, P.crate);
    S.box(cx + 0.2, 0.85, cz - 0.22, 0.28, 0.1, 0.2, P.blue);
  } else {
    S.at(cx, 0, cz, a, () => {
      S.box(0, 0.23, 0, 0.84, 0.46, 0.76, P.crate);
      S.box(-0.1, 0.59, 0.05, 0.56, 0.26, 0.5, P.canvas);
      S.box(0.28, 0.53, -0.2, 0.22, 0.14, 0.22, P.crateG);
    });
  }
}

/**
 * Generator 3 x 3, the heart: an open frame around a glowing core, like a lantern. Its light is baked into
 * the generator light map, where the four pylons throw long shadows across the hall.
 */
function generator(B, x0, y0, w, h, ctx) {
  const cx = x0 + 1.5, cz = y0 + 1.5, S = B.S;
  S.box(cx, 0.07, cz, 2.8, 0.14, 2.8, P.steelD);
  for (const s of [-1, 1]) {
    S.box(cx, 0.142, cz + s * 1.3, 2.6, 0.012, 0.09, P.yellow, { bevel: 0 });
    S.box(cx + s * 1.3, 0.142, cz, 0.09, 0.012, 2.6, P.yellow, { bevel: 0 });
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    S.box(cx + sx * 1.12, 0.52, cz + sz * 1.12, 0.4, 0.94, 0.4, P.steel);
    S.box(cx + sx * 1.12, 1.01, cz + sz * 1.12, 0.26, 0.06, 0.26, P.yellow);
    S.at(cx + sx * 0.86, 0.6, cz + sz * 0.86, Math.atan2(-sz, sx), () => S.cyl(0, 0, 0, 0.09, 0.5, 8, P.copper, { axis: 'x', cap: false }));
    ctx.pylons.push({ x: cx + sx * 1.12, z: cz + sz * 1.12, r: 0.2 });
  }
  S.cyl(cx, 0.42, cz, 0.98, 0.74, 24, P.iron, { top: P.steelD });
  S.cyl(cx, 0.81, cz, 1.02, 0.07, 24, P.steel, { cap: false });
  // the furnace window: a glowing bed behind a heavy grille
  glowCyl(B, CH.GEN, cx, 0.8, cz, 0.76, 0.02, 24, P.gGen, P.black, { bevel: 0 });
  glowCyl(B, CH.GEN, cx, 0.805, cz, 0.34, 0.02, 16, P.gGenHot, P.black, { bevel: 0 });
  for (let i = -2; i <= 2; i++) {
    const z = i * 0.28, half = Math.sqrt(Math.max(0.01, 0.78 * 0.78 - z * z));
    S.box(cx, 0.85, cz + z, half * 2, 0.07, 0.1, P.steelD);
  }
  S.box(cx, 0.875, cz, 0.13, 0.07, 1.54, P.steelD);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.39;
    S.cyl(cx + Math.cos(a) * 0.9, 0.85, cz + Math.sin(a) * 0.9, 0.055, 0.05, 6, P.steelL);
  }
  // glowing bands round the drum (seen at a tilt)
  B.E.extra = CH.GEN;
  for (const bh of [0.24, 0.52]) B.E.cyl(cx, bh, cz, 0.99, 0.05, 24, tone(P.gGen, 0.8), { cap: false });
}

function lever(B, x0, y0) {
  const cx = x0 + 0.5, cz = y0 + 0.5, S = B.S;
  S.box(cx, 0.23, cz, 0.82, 0.46, 0.86, P.steelD);
  S.box(cx, 0.48, cz, 0.52, 0.05, 0.72, P.steelL);
  S.box(cx, 0.507, cz, 0.1, 0.012, 0.54, P.black, { bevel: 0 });
  S.box(cx - 0.31, 0.468, cz, 0.07, 0.012, 0.72, P.yellow, { bevel: 0 });
  S.box(cx + 0.31, 0.468, cz, 0.07, 0.012, 0.72, P.yellow, { bevel: 0 });
  // lamps: north end = "up / running", south end = "down / combat"
  glowCyl(B, CH.LEVER_UP, cx + 0.18, 0.52, cz - 0.24, 0.06, 0.03, 8, P.gUp, P.glass, { bevel: 0.01 });
  glowCyl(B, CH.LEVER_DOWN, cx + 0.18, 0.52, cz + 0.24, 0.06, 0.03, 8, P.gDown, P.glass, { bevel: 0.01 });
}

/**
 * Gun rack 1 x 4: four open bays. The rifles and helmets in the bays come from the draw list. Each bay is a shadow
 * board: pale marks in the shape of a helmet and a rifle, and two pegs. Gear in place covers its marks; an empty bay
 * shows them, so "the gear has been taken" reads without any text.
 */
function rack(B, x0, y0, w) {
  const cz = y0 + 0.5, S = B.S;
  S.box(x0 + w / 2, 0.07, cz, w - 0.04, 0.14, 0.86, P.steelD);
  S.box(x0 + w / 2, 0.44, cz - 0.36, w - 0.04, 0.88, 0.12, P.olive);
  for (let i = 0; i <= w; i++) S.box(x0 + 0.04 + (i * (w - 0.08)) / w, 0.38, cz, 0.08, 0.76, 0.8, P.olive);
  for (let i = 0; i < w; i++) {
    S.box(x0 + 0.5 + i, 0.15, cz + 0.03, 0.74, 0.02, 0.64, tone(P.canvas, 0.6), { bevel: 0 });
    S.box(x0 + 0.5 + i, 0.885, cz - 0.36, 0.34, 0.012, 0.07, P.yellow, { bevel: 0 });
    // the marks: a rifle's bar and a helmet's disc, painted on the bay floor
    S.box(x0 + 0.5 + i + 0.13, 0.166, cz + 0.02, 0.075, 0.012, 0.6, P.cream, { bevel: 0 });
    S.box(x0 + 0.5 + i + 0.13, 0.166, cz + 0.21, 0.13, 0.012, 0.14, P.cream, { bevel: 0 });
    S.cyl(x0 + 0.5 + i - 0.14, 0.166, cz - 0.18, 0.135, 0.012, 10, P.cream, { bevel: 0 });
    S.cyl(x0 + 0.5 + i - 0.14, 0.168, cz - 0.18, 0.085, 0.012, 10, tone(P.canvas, 0.6), { bevel: 0 });
    // two pegs the rifle hangs on
    for (const dz of [-0.16, 0.2]) S.cyl(x0 + 0.5 + i + 0.26, 0.2, cz + dz, 0.03, 0.08, 6, P.steelL);
  }
}

export const PROPS = { b: bed, t: table, k: stove, w: workbench, f: planter, m: medBed, r: desk, x: crate, G: generator, L: lever, R: rack };
/** Letters whose tiles are grouped into one block (the rest are built tile by tile). */
export const GROUPED = new Set(['b', 't', 'w', 'f', 'm', 'r', 'G', 'R']);
