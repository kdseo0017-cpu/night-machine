// The otters. One rig for all of them: work clothes, combat gear, tools and the ten features are parts that show or hide.
//   state: { x, y, z, face, act, prev, mix, who: 0..9, outfit: 'work' | 'combat', bandaged, since, k, mood, step, hurt, seed }
//     face    where it looks: an angle on the map, 0 = +x (right), a quarter turn = +z (down the picture)
//     act     one of ACTS;  prev + mix (0..1): blend from the pose of prev into the pose of act
//     who     which of the ten otters (scarf, fur and one feature: LOOKS);  scarf: another colour for its scarf
//     coat    { fur: [r, g, b], patch, mark }: a drawn otter instead of one of the ten (no feature; PATCHES, MARKS)
//     since   seconds since its last shot (act 'fire') or since it was hit
//     k       progress 0..1 of acts that have an end: 'gear' (0 = work clothes, 1 = combat gear on), 'fall', a throw of the
//             pebble ('toss', and for who looks on: 'watch'); how much of the talking it does ('talk')
//     mood    'tired' | 'hungry': changes how it stands and walks;  step: tiles walked (else it walks by the clock)
//   hands(state, t, out) -> where goods lie in its paws;  muzzle(state, out) -> the end of its rifle
//   burden(state) -> the state of an otter that this one carries over its shoulder (act 'haul')
import { Mesher, paint, tone, tintPaint, lin } from './geo.js';
import { Rig } from './rig.js';
import { P, clamp01, smooth, frac, lerp, TAU } from './common.js';
import { ARMOR, ARMOR_D, HELMET, launcher, rifle } from './gear.js';

export const ACTS = ['idle', 'walk', 'carry', 'dig', 'build', 'cook', 'plant', 'harvest', 'eat', 'sleep', 'ready', 'fire', 'hit', 'down', 'haul', 'carried', 'gear', 'relax', 'tired', 'hungry', 'study', 'craft', 'reach', 'lean', 'scan', 'patrol', 'warm', 'pat', 'talk', 'talkSat', 'sip', 'clean', 'doze', 'toss', 'watch', 'watchSat'];
const FUR = tintPaint(2, 1, 0.85), FUR_L = tintPaint(2, 1.22, 0.85), FUR_D = tintPaint(2, 0.62, 0.85), CREAM = paint('#f0d9b4', 0.85), NOSE = paint('#1c1512', 0.4), EYE = paint('#120d0b', 0.2), SHINE = paint('#ffffff', 0.3);
const DENIM = paint('#3f7fce', 0.8), DENIM_L = paint('#5a97de', 0.8), DENIM_D = paint('#2c5c9c', 0.82), BRASS = paint('#e8b843', 0.4, 0.5), SCARF = tintPaint(1, 1, 0.9), SCARF_D = tintPaint(1, 0.7, 0.9);
const HANDLE = paint('#b5793f', 0.7);

/** Ten looks: scarf, fur, feature. Told apart by the scarf first (it lies over the back), then by what is on the head. */
export const LOOKS = [
  ['#e0402f', '#93603a', 'straw'], ['#f2b52a', '#7a4a2c', 'goggles'], ['#3fae58', '#a9713f', 'blaze'], ['#3e8fe0', '#6d4630', 'cap'], ['#9a5fd0', '#96653f', 'flower'],
  ['#f27a2c', '#5b3d2c', 'beanie'], ['#20b5ac', '#b27c4a', 'glasses'], ['#f07fae', '#84532f', 'bow'], ['#e9e4d6', '#6a4a38', 'band'], ['#8db52e', '#8a6a55', 'mask'],
].map(([s, f, feature]) => ({ scarf: lin(s), fur: lin(f), feature }));
export const FEATURES = LOOKS.map((l) => l.feature);
/** What a drawn otter may show besides its fur: how far the pale patch reaches (the snout alone needs no part), and one mark that is seen from above. */
export const PATCHES = ['cheeks', 'throat', 'mask'], MARKS = ['ear', 'brows', 'stripe', 'crown', 'tail'];
const PALE = paint('#f6ead2', 0.85);

const NECK = [0.02, 0.5], SHOULDER = [0.0, 0.43, 0.185], HIP = [0.0, 0.16, 0.105];

function model() {
  const m = new Mesher();
  // ---- legs: short, with big soft feet that show from above when it walks
  for (const [n, s] of [['legL', -1], ['legR', 1]]) m.part(n, HIP[0], HIP[1], s * HIP[2], () => {
    m.cyl(0.0, 0.1, s * 0.105, 0.085, 0.16, 8, DENIM_D);
    m.ball(0.055, 0.035, s * 0.115, 0.125, 0.05, 0.075, FUR_D, { seg: 9, rings: 4 });
  });
  m.part('body', -0.02, 0.14, 0, () => {
    // ---- the body: a pear, wider below
    m.ball(-0.04, 0.3, 0, 0.215, 0.245, 0.215, FUR, { seg: 10, rings: 5, paintFn: (nx, ny) => (nx > 0.6 && ny > -0.2 ? CREAM : FUR) });
  });
  // ---- the thick tail in two halves
  m.part('tail', -0.2, 0.2, 0, () => { m.tube([[-0.16, 0.2, 0, 0.098], [-0.28, 0.17, 0, 0.092], [-0.38, 0.15, 0, 0.078]], 8, FUR, { flatY: 0.8, paintFn: (i, up) => (up > 0 ? FUR : FUR_D) }); }, 'body');
  m.part('tail2', -0.38, 0.15, 0, () => { m.tube([[-0.36, 0.152, 0, 0.078], [-0.46, 0.14, 0, 0.066], [-0.55, 0.13, 0, 0.045]], 8, FUR_D, { flatY: 0.75 }); }, 'tail');
  // ---- work clothes: overalls with a bib and crossed straps
  m.part('work', 0, 0.3, 0, () => {
    m.ball(-0.04, 0.27, 0, 0.236, 0.2, 0.232, DENIM, { seg: 12, rings: 5, paintFn: (nx, ny) => (ny < -0.1 ? DENIM_D : DENIM) });
    m.box(-0.19, 0.44, 0, 0.1, 0.07, 0.24, DENIM_L, { bevel: 0.03 });
    for (const s of [-1, 1]) {
      m.at(-0.08, 0.515, s * 0.095, s * 0.16, () => m.box(0, 0, 0, 0.3, 0.045, 0.065, DENIM_D, { bevel: 0.015, bottom: true }));
      m.box(-0.205, 0.485, s * 0.075, 0.055, 0.03, 0.06, BRASS, { bevel: 0.01 });
    }
  }, 'body');
  // ---- combat gear: a green vest over everything, thick shoulders, a flat pack
  m.part('combat', -0.04, 0.32, 0, () => {
    m.ball(-0.04, 0.29, 0, 0.25, 0.225, 0.245, ARMOR, { seg: 12, rings: 5, paintFn: (nx, ny) => (ny < 0 ? ARMOR_D : ARMOR) });
    m.box(-0.24, 0.36, 0, 0.14, 0.27, 0.29, ARMOR_D, { top: tone(ARMOR, 1.12), bevel: 0.045 });
    for (const s of [-1, 1]) m.ball(-0.01, 0.47, s * 0.2, 0.1, 0.07, 0.08, ARMOR, { seg: 9, rings: 4, paintFn: (nx, ny) => (ny > 0.3 ? tone(ARMOR, 1.2) : ARMOR_D) });
  }, 'body');
  // ---- the scarf: a thick ring round the neck, two tails over the back
  m.part('scarf', -0.02, 0.52, 0, () => {
    const pts = []; for (let i = 0; i <= 10; i++) { const a = (i / 10) * TAU; pts.push([Math.cos(a) * 0.17 - 0.0, 0.525 + Math.cos(a) * -0.02, Math.sin(a) * 0.175, 0.072]); }
    m.tube(pts, 6, SCARF, { cap: false, paintFn: (i, up) => (up > -0.1 ? SCARF : SCARF_D) });
    m.at(-0.24, 0.5, 0.05, 0.22, () => { m.box(-0.06, 0, 0, 0.27, 0.055, 0.115, SCARF, { bevel: 0.02, bottom: true }); m.box(-0.205, 0, 0, 0.035, 0.056, 0.116, SCARF_D, { bevel: 0.012, bottom: true }); }, 0, 0.35);
    m.at(-0.22, 0.51, -0.055, -0.28, () => m.box(-0.03, 0, 0, 0.19, 0.05, 0.1, SCARF_D, { bevel: 0.02, bottom: true }), 0, 0.3);
  }, 'body');
  // ---- arms: chubby, hanging; the paw is lighter
  for (const [n, s] of [['armL', -1], ['armR', 1]]) m.part(n, SHOULDER[0], SHOULDER[1], s * SHOULDER[2], () => {
    m.tube([[0.0, 0.43, s * 0.185, 0.07], [0.005, 0.32, s * 0.205, 0.066], [0.015, 0.23, s * 0.21, 0.06]], 8, FUR_L);
    m.ball(0.02, 0.2, s * 0.21, 0.08, 0.066, 0.078, CREAM, { seg: 8, rings: 4 });
  }, 'body');
  // ---- the head: broad and flat, small round ears, a wide pale muzzle, a big nose
  const hx = 0.07, hy = 0.665;
  m.part('head', NECK[0], NECK[1], 0, () => {
    m.ball(hx, hy, 0, 0.2, 0.158, 0.205, FUR, { seg: 14, rings: 7, paintFn: (nx, ny) => (ny < -0.35 ? CREAM : nx > 0.72 && ny < 0.3 ? CREAM : ny > 0.75 ? FUR_L : FUR) });
    for (const s of [-1, 1]) {
      m.ball(hx + 0.145, hy - 0.035, s * 0.055, 0.092, 0.07, 0.082, CREAM, { seg: 9, rings: 5 });
      m.ball(hx - 0.06, hy + 0.075, s * 0.178, 0.05, 0.055, 0.045, FUR_D, { seg: 8, rings: 5 });
      m.ball(hx - 0.045, hy + 0.09, s * 0.182, 0.03, 0.035, 0.03, CREAM, { seg: 6, rings: 4 });
    }
    m.ball(hx + 0.215, hy + 0.012, 0, 0.042, 0.036, 0.06, NOSE, { seg: 8, rings: 5 });
  }, 'body');
  m.part('eyes', hx + 0.1, hy + 0.095, 0, () => { for (const s of [-1, 1]) { m.ball(hx + 0.115, hy + 0.085, s * 0.1, 0.038, 0.038, 0.034, EYE, { seg: 8, rings: 5 }); m.ball(hx + 0.128, hy + 0.118, s * 0.108, 0.013, 0.01, 0.013, SHINE, { seg: 5, rings: 3 }); } }, 'head');
  m.part('shut', hx + 0.1, hy + 0.095, 0, () => { for (const s of [-1, 1]) m.at(hx + 0.13, hy + 0.1, s * 0.1, 0, () => m.box(0, 0, 0, 0.025, 0.02, 0.085, EYE, { bevel: 0.005 }), 0, -0.7); }, 'head');
  m.part('helmet', hx, hy + 0.03, 0, () => {
    const d = tone(HELMET, 0.66), x = hx - 0.025, y = hy + 0.02;
    m.ball(x, y, 0, 0.222, 0.19, 0.228, HELMET, { seg: 14, rings: 4, half: true });
    m.ball(x - 0.004, y + 0.002, 0, 0.232, 0.212, 0.05, SCARF, { seg: 10, rings: 5, half: true });
    m.cyl(x, y + 0.004, 0, 0.236, 0.04, 14, d, { cap: false });
    m.box(x + 0.205, y + 0.035, 0, 0.09, 0.04, 0.2, d, { bevel: 0.015 });
  }, 'head');
  // ---- the ten features
  const F = (name, fn) => m.part(`f:${name}`, hx, hy + 0.12, 0, fn, 'head');
  F('straw', () => { const S = paint('#ecc76a', 0.85); m.cyl(hx - 0.03, hy + 0.125, 0, 0.27, 0.028, 16, S, { bevel: 0.01 }); m.cyl(hx - 0.03, hy + 0.185, 0, 0.145, 0.11, 14, tone(S, 0.93), { r2: 0.125, top: tone(S, 1.08) }); m.cyl(hx - 0.03, hy + 0.152, 0, 0.15, 0.035, 14, SCARF, { cap: false }); });
  F('goggles', () => { for (const s of [-1, 1]) { m.cyl(hx + 0.03, hy + 0.165, s * 0.085, 0.078, 0.05, 12, P.steelD, { bevel: 0.012 }); m.cyl(hx + 0.03, hy + 0.193, s * 0.085, 0.052, 0.012, 10, paint('#5fe0f0', 0.15), { bevel: 0 }); } m.box(hx - 0.01, hy + 0.115, 0, 0.06, 0.06, 0.4, P.black, { bevel: 0.02 }); });
  F('blaze', () => { const W = paint('#f6efe2', 0.85); m.ball(hx + 0.02, hy + 0.035, 0, 0.192, 0.132, 0.062, W, { seg: 12, rings: 6 }); });
  F('cap', () => { const C = paint('#d8d2c2', 0.75); m.ball(hx - 0.02, hy + 0.075, 0, 0.185, 0.115, 0.19, C, { seg: 12, rings: 4, half: true }); m.ball(hx - 0.02, hy + 0.077, 0, 0.192, 0.13, 0.07, SCARF, { seg: 10, rings: 4, half: true }); m.box(hx + 0.185, hy + 0.09, 0, 0.17, 0.028, 0.25, SCARF_D, { bevel: 0.012, bottom: true }); });
  F('flower', () => { const x = hx - 0.02, z = 0.13, y = hy + 0.15; for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; m.ball(x + Math.cos(a) * 0.058, y, z + Math.sin(a) * 0.058, 0.045, 0.022, 0.045, paint('#fff2f6', 0.6), { seg: 7, rings: 3 }); } m.ball(x, y + 0.015, z, 0.034, 0.025, 0.034, P.yellow, { seg: 7, rings: 3 }); });
  F('beanie', () => { m.ball(hx - 0.04, hy + 0.05, 0, 0.195, 0.17, 0.2, SCARF, { seg: 14, rings: 5, half: true, paintFn: (nx, ny) => (ny > 0.62 ? SCARF : SCARF_D) }); m.cyl(hx - 0.04, hy + 0.065, 0, 0.208, 0.055, 14, P.cream, { cap: false }); m.ball(hx - 0.05, hy + 0.235, 0, 0.065, 0.055, 0.065, P.cream, { seg: 8, rings: 5 }); });
  F('glasses', () => { for (const s of [-1, 1]) { const pts = []; for (let i = 0; i <= 10; i++) { const a = (i / 10) * TAU; pts.push([hx + 0.13 + Math.cos(a) * 0.05, hy + 0.115 - Math.cos(a) * 0.03, s * 0.1 + Math.sin(a) * 0.06, 0.014]); } m.tube(pts, 5, P.black, { cap: false }); m.box(hx + 0.02, hy + 0.105, s * 0.19, 0.2, 0.02, 0.02, P.black, { bevel: 0.004 }); } m.box(hx + 0.135, hy + 0.12, 0, 0.02, 0.02, 0.09, P.black, { bevel: 0.004 }); });
  F('bow', () => { for (const s of [-1, 1]) m.at(hx - 0.05, hy + 0.17, s * 0.07, 0, () => m.ball(0, 0, 0, 0.06, 0.04, 0.075, SCARF, { seg: 8, rings: 4 })); m.ball(hx - 0.05, hy + 0.18, 0, 0.035, 0.035, 0.035, SCARF_D, { seg: 7, rings: 4 }); });
  F('band', () => { const R = paint('#c8372b', 0.8); m.cyl(hx, hy + 0.07, 0, 0.196, 0.062, 16, R, { cap: false }); m.at(hx - 0.2, hy + 0.06, 0.03, 0.3, () => m.box(-0.06, 0, 0, 0.16, 0.03, 0.06, R, { bevel: 0.01, bottom: true }), 0, 0.3); m.at(hx - 0.2, hy + 0.05, -0.03, -0.4, () => m.box(-0.05, 0, 0, 0.13, 0.03, 0.055, tone(R, 0.8), { bevel: 0.01, bottom: true }), 0, 0.3); });
  F('mask', () => { const D = tintPaint(2, 0.3, 0.85); for (const s of [-1, 1]) m.ball(hx + 0.06, hy + 0.055, s * 0.1, 0.105, 0.085, 0.085, D, { seg: 9, rings: 5 }); m.ball(hx - 0.09, hy + 0.09, 0, 0.09, 0.075, 0.12, D, { seg: 9, rings: 5 }); });
  // ---- the coat of a drawn otter: larger pale patches, and the marks
  const C = (name, fn) => m.part(`c:${name}`, hx, hy, 0, fn, 'head');
  C('cheeks', () => { for (const s of [-1, 1]) m.ball(hx + 0.1, hy - 0.035, s * 0.1, 0.105, 0.085, 0.108, CREAM, { seg: 10, rings: 5 }); });
  C('mask', () => { m.ball(hx + 0.07, hy - 0.025, 0, 0.155, 0.13, 0.198, CREAM, { seg: 14, rings: 6 }); });
  m.part('c:throat', 0.08, 0.42, 0, () => { m.ball(0.1, 0.43, 0, 0.135, 0.15, 0.125, CREAM, { seg: 10, rings: 6 }); }, 'body');
  C('ear', () => { m.ball(hx - 0.06, hy + 0.08, 0.18, 0.062, 0.066, 0.056, PALE, { seg: 9, rings: 5 }); });
  C('brows', () => { for (const s of [-1, 1]) m.ball(hx + 0.065, hy + 0.13, s * 0.092, 0.036, 0.024, 0.052, PALE, { seg: 8, rings: 4 }); });
  C('stripe', () => { m.ball(hx + 0.02, hy + 0.035, 0, 0.194, 0.135, 0.044, PALE, { seg: 12, rings: 6 }); });
  C('crown', () => { m.ball(hx - 0.055, hy + 0.1, 0, 0.09, 0.07, 0.095, PALE, { seg: 10, rings: 5 }); });
  m.part('c:tail', -0.38, 0.15, 0, () => { m.tube([[-0.44, 0.143, 0, 0.076], [-0.5, 0.136, 0, 0.068], [-0.57, 0.13, 0, 0.05]], 8, PALE, { flatY: 0.8 }); }, 'tail2');
  // ---- bandages: round the belly, one arm and the tail, and over the head where no hat is
  const GAUZE = paint('#f4efe4', 0.9), GAUZE_D = tone(GAUZE, 0.82);
  m.part('gauze', -0.04, 0.3, 0, () => { m.cyl(-0.04, 0.27, 0, 0.262, 0.07, 14, GAUZE, { cap: false }); m.cyl(-0.04, 0.335, 0, 0.258, 0.05, 14, GAUZE_D, { cap: false }); }, 'body');
  m.part('gauzeArm', 0, 0.33, -0.2, () => { m.cyl(0.004, 0.31, -0.203, 0.084, 0.1, 10, GAUZE, { bevel: 0.01 }); }, 'armL');
  m.part('gauzeHead', hx, hy + 0.07, 0, () => { m.ball(hx - 0.075, hy + 0.012, 0, 0.055, 0.168, 0.214, GAUZE, { seg: 12, rings: 6 }); m.ball(hx - 0.03, hy + 0.012, 0, 0.03, 0.166, 0.21, GAUZE_D, { seg: 12, rings: 6 }); }, 'head');
  m.part('gauzeTail', -0.28, 0.17, 0, () => { m.tube([[-0.25, 0.178, 0, 0.106], [-0.34, 0.158, 0, 0.1]], 8, GAUZE, { flatY: 0.82 }); }, 'tail');
  // ---- what it holds
  m.part('rifle', 0.1, 0.46, 0.1, () => m.at(0.2, 0.47, 0.1, 0, () => rifle(m)), 'body');
  m.part('launcher', 0.1, 0.46, 0.1, () => m.at(0.2, 0.47, 0.1, 0, () => launcher(m)), 'body');
  const paw = [0.02, 0.19, 0.21];
  const tool = (name, fn) => m.part(name, paw[0], paw[1], paw[2], fn, 'armR');
  tool('hammer', () => { m.box(paw[0] + 0.1, paw[1], paw[2], 0.3, 0.045, 0.045, HANDLE, { bevel: 0.012, bottom: true }); m.box(paw[0] + 0.25, paw[1] - 0.02, paw[2], 0.13, 0.25, 0.14, P.steelL, { bevel: 0.025, bottom: true }); });
  tool('spoon', () => { m.box(paw[0] + 0.08, paw[1] - 0.05, paw[2], 0.2, 0.026, 0.026, P.steelL, { bevel: 0.006, bottom: true }); m.ball(paw[0] + 0.2, paw[1] - 0.05, paw[2], 0.045, 0.02, 0.035, P.steelL, { seg: 7, rings: 3 }); });
  tool('ladle', () => { m.box(paw[0] + 0.02, paw[1] - 0.12, paw[2], 0.035, 0.3, 0.035, HANDLE, { bevel: 0.01, bottom: true }); });
  tool('trowel', () => { m.box(paw[0] + 0.05, paw[1] - 0.04, paw[2], 0.05, 0.12, 0.05, P.red, { bevel: 0.012, bottom: true }); m.box(paw[0] + 0.06, paw[1] - 0.15, paw[2], 0.03, 0.14, 0.09, P.steelL, { bevel: 0.01, bottom: true }); });
  m.part('bowl', -0.02 + paw[0], paw[1], -paw[2], () => { const x = paw[0] - 0.02, y = paw[1] - 0.06, z = -paw[2] + 0.07; m.at(x, y, z, 0, () => { m.cyl(0, 0, 0, 0.13, 0.09, 12, HANDLE, { axis: 'x', r2: 0.1 }); m.cyl(0.05, 0, 0, 0.105, 0.012, 12, paint('#e08a3a', 0.5), { axis: 'x', bevel: 0 }); }); }, 'armL');
  // a pale rag, for the rifle
  tool('rag', () => m.box(paw[0] + 0.05, paw[1] - 0.05, paw[2], 0.13, 0.05, 0.1, P.white, { bevel: 0.015 }));
  m.part('mug', paw[0], paw[1], paw[2], () => { m.cyl(paw[0] + 0.0, paw[1] - 0.05, paw[2] - 0.05, 0.07, 0.12, 10, P.white, { axis: 'x' }); m.cyl(paw[0] + 0.062, paw[1] - 0.05, paw[2] - 0.05, 0.05, 0.01, 10, paint('#6b3f22', 0.4), { axis: 'x', bevel: 0 }); }, 'armR');
  return m;
}
const HIDE = ['gauze', 'gauzeArm', 'gauzeHead', 'gauzeTail', 'work', 'combat', 'helmet', 'rifle', 'launcher', 'hammer', 'spoon', 'ladle', 'trowel', 'bowl', 'mug', 'rag', 'shut'];

export function build({ cap = 12 } = {}) { return new Rig('otter', model(), { cap, glows: 1, tints: 3 }); }

// ---------------------------------------------------------------------------------------------------- poses
// A pose is a handful of numbers. Arms: swing (0 = hanging, a quarter turn = straight ahead, more = up), in (toward the
// middle), out (away from the body). Everything is a function of time, so any moment can be drawn on its own.
const REST = { up: 0, fwd: 0, lean: 0, roll: 0, twist: 0, sq: 0, hp: 0, hy: 0, hr: 0, ls: 0.12, li: 0, lo: 0.1, rs: 0.12, ri: 0, ro: 0.1, gl: 0, gr: 0, ty: 0, tz: 0, t2: 0, lie: 0, side: 0, shut: 0, ar: 1, lr: 1, tool: '' };
const blink = (t, n) => (frac(t * 0.27 + n * 0.37) < 0.035 ? 1 : 0);
const A = {
  idle(p, t, n) {
    const b = Math.sin(t * 2.1 + n);
    p.sq = b * 0.018; p.hy = 0.35 * Math.sin(t * 0.5 + n * 2) * smooth(Math.sin(t * 0.31 + n) * 2); p.hr = 0.06 * Math.sin(t * 0.7 + n);
    p.ls = 0.12 + b * 0.05; p.rs = 0.12 + b * 0.05; p.ty = 0.25 * Math.sin(t * 1.3 + n); p.t2 = 0.3 * Math.sin(t * 1.3 + n - 0.7); p.shut = blink(t, n);
  },
  walk(p, t, n, s) {
    const a = s.step !== undefined ? s.step * 4.6 : t * 11 + n, c = Math.sin(a), tired = s.mood === 'tired' ? 0.6 : 1;
    p.gl = c * 1.0 * tired; p.gr = -c * 1.0 * tired; p.ls = 0.2 - c * 0.85 * tired; p.rs = 0.2 + c * 0.85 * tired; p.li = p.ri = 0.12;
    p.up = Math.abs(Math.cos(a)) * 0.045 * tired; p.roll = c * 0.1; p.twist = c * 0.13; p.hy = -c * 0.1; p.lean = -0.13; p.hp = 0.08; p.ty = -c * 0.34; p.t2 = -Math.sin(a - 0.9) * 0.4; p.shut = blink(t, n);
  },
  carry(p, t, n, s) { A.walk(p, t, n, s); const q = Math.sin(t * 11 + n) * 0.03; p.ls = p.rs = 1.42 + q; p.li = -0.12; p.ri = 0.12; p.lo = p.ro = 0; p.lean = 0.07; p.hp = 0.12; p.ar = 1.3; },
  // at the drill's console: both paws on the handles, shaken through, now and then a pull at the lever
  dig(p, t, n) { const v = Math.sin(t * 46) * 0.022, u = frac(t * 0.35 + n), k = u < 0.18 ? Math.sin((u / 0.18) * Math.PI) : 0; p.lean = -0.1 + v; p.fwd = 0.0; p.ls = 1.4 + v * 2; p.rs = 1.4 - v * 2 + k * 0.7; p.li = 0.12; p.ri = -0.12; p.ar = 1.55 - k * 0.4; p.up = Math.abs(v) * 0.4; p.hp = -0.1 + v; p.ty = 0.2 * Math.sin(t * 2 + n); p.t2 = 0.35 * Math.sin(t * 2 + n - 0.8); p.twist = -k * 0.25; p.shut = blink(t, n); },
  // hammering: a slow lift, a hard blow, a small bounce
  build(p, t, n) { const u = frac(t * 1.45 + n * 0.3), up = u < 0.55 ? smooth(u / 0.55) : Math.max(0, 1 - (u - 0.55) / 0.1), hit = u > 0.65 ? Math.exp(-(u - 0.65) * 16) : 0; p.rs = 1.25 + 1.75 * up + 0.2 * hit; p.ri = -0.05; p.ro = 0.05; p.ls = 1.35; p.li = -0.15; p.ar = 1.5; p.lean = -0.2 + 0.24 * up; p.twist = -0.2 * up + 0.12; p.up = -0.02 * hit; p.sq = -0.03 * hit; p.hp = -0.2 + 0.1 * up; p.hy = -0.12; p.gl = 0.35; p.gr = -0.35; p.ty = 0.3 * up; p.t2 = 0.3 * up; p.tool = 'hammer'; p.shut = hit > 0.5 ? 1 : 0; },
  cook(p, t, n) { const a = t * 3.4 + n; p.rs = 1.4 + 0.2 * Math.sin(a); p.ri = 0.12 + 0.36 * Math.cos(a); p.ro = 0; p.ls = 1.35; p.li = 0.1; p.ar = 1.55; p.roll = 0.07 * Math.sin(t * 1.7 + n); p.twist = 0.1 * Math.cos(a); p.lean = -0.12; p.hr = 0.14 * Math.sin(t * 1.7 + n); p.hp = -0.12; p.ty = 0.55 * Math.sin(t * 1.7 + n); p.t2 = 0.5 * Math.sin(t * 1.7 + n - 0.8); p.tool = 'ladle'; p.shut = frac(t * 0.13 + n) < 0.3 ? 1 : 0; },
  plant(p, t, n) { const a = Math.sin(t * 5.2 + n); p.up = -0.05; p.lean = -0.72; p.fwd = -0.1; p.hp = 0.28; p.rs = 1.75 + 0.45 * a; p.ri = -0.05; p.ls = 1.75 - 0.45 * a; p.li = 0.05; p.ar = 1.6; p.gl = 0.5; p.gr = -0.4; p.tz = 0.35; p.ty = 0.3 * a; p.t2 = 0.3 * a; p.twist = 0.1 * a; p.tool = 'trowel'; p.shut = blink(t, n); },
  // reaching down, a tug, holding it up with pride
  harvest(p, t, n) { const u = frac(t * 0.45 + n * 0.21), dn = u < 0.45 ? smooth(u / 0.3) : 1 - smooth((u - 0.45) / 0.2), tug = u > 0.3 && u < 0.45 ? Math.sin(((u - 0.3) / 0.15) * Math.PI * 3) : 0; p.lean = -0.75 * dn + 0.08 * (1 - dn) + tug * 0.05; p.up = -0.05 * dn; p.rs = lerp(1.9, 1.75, dn); p.ls = lerp(1.9, 1.75, dn); p.ri = 0.1; p.li = -0.1; p.ar = 1.5; p.hp = 0.3 * dn + 0.15 * (1 - dn); p.gl = 0.35; p.gr = -0.35; p.ty = (1 - dn) * 0.5 * Math.sin(t * 9); p.t2 = p.ty; p.tz = 0.3 * dn; },
  eat(p, t, n) { const u = frac(t * 0.55 + n * 0.3), up = u < 0.3 ? smooth(u / 0.3) : u < 0.5 ? 1 : 1 - smooth((u - 0.5) / 0.25), chew = u > 0.5 ? Math.sin(t * 17) * 0.05 : 0; p.ls = 1.4; p.li = -0.35; p.rs = 1.35 + 0.62 * up; p.ri = 0.25 + 0.45 * up; p.ro = 0; p.ar = 1.45 - 0.3 * up; p.hp = -0.2 + 0.2 * up + chew; p.hr = chew; p.lean = 0.03; p.sq = chew * 0.2; p.ty = 0.35 * Math.sin(t * 2.2 + n); p.t2 = 0.35 * Math.sin(t * 2.2 + n - 0.7); p.tool = 'eat'; p.shut = up > 0.8 ? 1 : 0; },
  // on its back, paws on its chest, as otters do
  sleep(p, t, n) { const b = Math.sin(t * 1.9 + n * 1.7); p.lie = 1; p.sq = b * 0.03; p.ls = p.rs = 1.25 + b * 0.05; p.li = -0.75; p.ri = 0.75; p.hp = 0.12; p.hy = 0.22 * Math.sin(n * 3); p.gl = p.gr = 0.2; p.shut = 1; },
  ready(p, t, n) { A.idle(p, t, n); p.rs = 0.9; p.ri = 0.55; p.ls = 1.15; p.li = -0.55; p.lean = -0.08; p.tool = 'rifle'; p.hy *= 0.6; },
  // Braced: the barrel over the edge of the wall, feet apart, the whole small body pressed into the stock. The kick turns the shoulder back and rocks it onto its
  // back foot; then it settles and leans in again for the next shot. The launcher throws it back twice as far, and for longer.
  fire(p, t, n, s) {
    const a = s.since ?? 9, b = a - 0.03, big = s.launcher ? 1.8 : 1, k = a < 0 ? 0 : (b < 0 ? a / 0.03 : Math.exp((-b * 8) / big) * Math.cos((b * 7) / big)) * big, in_ = a < 0 ? 1 : smooth((a - 0.45) / 0.4);
    p.rs = 1.55; p.ri = 0.42; p.ro = 0.1; p.ls = 1.68; p.li = -0.6; p.lean = -0.16 - 0.1 * in_ + 0.24 * k; p.fwd = 0.03 * in_ - 0.07 * k; p.twist = 0.26 * k; p.hp = 0.06 + 0.05 * in_ - 0.16 * k; p.hr = 0.16; p.sq = -0.05 * in_ - 0.05 * k;
    p.gl = 0.55; p.gr = -0.65 - 0.12 * k; p.ty = 0.1 * Math.sin(t * 2 + n) + 0.35 * k; p.t2 = 0.35 * k; p.tz = 0.12 * in_; p.kick = k; p.tool = 'aim'; p.shut = 0;
  },
  hit(p, t, n, s) { const a = s.since ?? 0, k = Math.exp(-a * 5); p.lean = 0.5 * k; p.roll = 0.25 * k; p.fwd = -0.14 * k; p.ls = 0.4 + 1.7 * k; p.rs = 0.4 + 1.4 * k; p.lo = p.ro = 0.8 * k + 0.1; p.hp = 0.35 * k; p.up = 0.05 * Math.sin(Math.min(1, a * 5) * Math.PI); p.gl = 0.5 * k; p.gr = -0.3 * k; p.ty = 0.7 * k; p.shut = a < 0.5 ? 1 : 0; },
  down(p, t, n) { p.side = 1; p.ls = 0.9; p.rs = 1.5; p.li = -0.2; p.lo = 0.2; p.ro = 0.1; p.hp = 0.2; p.hr = 0.25; p.gl = 0.7; p.gr = 0.1; p.ty = 0.5; p.t2 = 0.4; p.shut = 1; p.sq = Math.sin(t * 1.4 + n) * 0.02; },
  // another otter over its shoulder: bent under the weight, both paws up behind the neck
  haul(p, t, n, s) { A.walk(p, t, n, s); p.lean = -0.38; p.ls = 2.5; p.rs = 2.5; p.li = -0.3; p.ri = 0.3; p.lo = p.ro = 0.25; p.hp = 0.3; p.up *= 0.6; p.roll *= 0.6; },
  carried(p, t, n) { const b = Math.sin(t * 11) * 0.06; p.over = 1; p.ls = 1.5 + b; p.rs = 1.7 + b; p.lo = p.ro = 0.15; p.hp = -0.5 + b; p.gl = 0.75 + b; p.gr = 0.6 - b; p.tz = -0.5; p.shut = 1; },
  // changing: the vest over the shoulders, the helmet down with both paws, the rifle last (k 0 -> 1)
  gear(p, t, n, s) { const k = clamp01(s.k ?? frac(t * 0.25)), w = Math.sin(t * 13); if (k < 0.45) { p.ls = 1.5 + 0.8 * Math.sin(k * 7) + w * 0.1; p.rs = 1.5 + 0.8 * Math.sin(k * 7) - w * 0.1; p.lo = p.ro = 0.35; p.twist = w * 0.16; p.lean = -0.1; p.hp = 0.1; } else if (k < 0.75) { const q = smooth((k - 0.45) / 0.25); p.ls = p.rs = 3.0 - 0.75 * q; p.li = -0.35; p.ri = 0.35; p.hp = -0.2 * q; p.sq = -0.03 * q; } else { p.rs = 0.9; p.ri = 0.55; p.ls = 1.15; p.li = -0.55; p.lean = 0.08; p.hp = 0.05; } p.gk = k; p.ty = w * 0.1; },
  // evening: sitting on the floor, legs out, leaning back, a warm mug
  relax(p, t, n) { const b = Math.sin(t * 1.2 + n), sip = smooth(Math.sin(t * 0.55 + n * 2) * 3 - 2); p.up = -0.115; p.lean = 0.42; p.gl = p.gr = 1.45; p.lr = 1.7; p.lo = 0.1; p.fwd = -0.05; p.rs = 1.15 + 0.75 * sip; p.ri = 0.45 + 0.3 * sip; p.ls = 0.55; p.li = -0.5; p.hp = 0.05 - 0.2 * sip; p.hr = 0.18 * Math.sin(t * 0.8 + n); p.ty = 0.7 + 0.35 * b; p.t2 = 0.6 + 0.35 * Math.sin(t * 1.2 + n - 0.8); p.sq = b * 0.02; p.tool = 'mug'; p.shut = frac(t * 0.11 + n * 0.3) < 0.45 ? 1 : 0; },
  // tired: it hangs forward from the hips, arms dangling, sinks, catches itself with a start; now and then a long yawn
  tired(p, t, n) {
    const u = frac(t / 9 + n * 0.31), y = u > 0.74 ? smooth((u - 0.74) / 0.07) * (1 - smooth((u - 0.92) / 0.08)) : 0, d = frac(t / 2.9 + n), nod = (d < 0.86 ? smooth(d / 0.86) : 1 - (d - 0.86) / 0.14) * (1 - y), b = Math.sin(t * 1.1 + n);
    p.lean = -0.3 - 0.16 * nod + 0.52 * y; p.hp = -0.5 - 0.22 * nod + 1.0 * y; p.hr = 0.14 * b; p.roll = 0.1 * b; p.fwd = -0.07 - 0.05 * nod + 0.07 * y;
    p.ls = 0.42 + 0.14 * nod + 0.08 * b + 2.1 * y; p.rs = 0.42 + 0.14 * nod - 0.08 * b + 2.1 * y; p.lo = p.ro = 0.02 + 0.75 * y; p.ar = 1.12 + 0.35 * y; p.sq = -0.05 + 0.09 * y; p.ty = 0.1 * b; p.t2 = 0.1; p.tz = 0.12; p.shut = 1;
  },
  // hungry: it leans back, looks down at its belly and rubs it with both paws
  hungry(p, t, n) {
    const a = t * 3.4 + n;
    p.lean = 0.34; p.fwd = -0.03; p.hp = -0.16; p.hr = 0.3 * Math.sin(t * 0.9 + n); p.ls = 0.82 + 0.16 * Math.sin(a); p.li = -0.85 + 0.22 * Math.cos(a); p.rs = 0.82 - 0.16 * Math.sin(a); p.ri = 0.85 + 0.22 * Math.cos(a); p.ar = 1.08;
    p.gl = p.gr = 0.3; p.lr = 1.15; p.sq = -0.03 + 0.02 * Math.sin(a); p.ty = 0.2 * Math.sin(t + n); p.tz = 0.1; p.shut = blink(t, n);
  },
  // at a bench: leaning in, one paw at work, the head going from paper to screen
  study(p, t, n) { const a = Math.sin(t * 7 + n), look = smooth(Math.sin(t * 0.8 + n) * 2) - 0.5; p.lean = -0.22; p.rs = 1.4 + 0.14 * a; p.ri = 0.1 + 0.16 * a; p.ls = 1.4 - 0.1 * a; p.li = -0.05; p.ar = 1.5; p.hp = -0.1; p.hy = look * 0.8; p.ty = 0.35 * Math.sin(t * 1.4 + n); p.t2 = 0.35 * Math.sin(t * 1.4 + n - 0.7); p.shut = blink(t, n); },
  // at the workbench: the left paw holds the part, the right one works on it in short strokes; now and then it looks at it from the side
  craft(p, t, n) { const u = frac(t * 0.19 + n * 0.3), rest = u > 0.8 ? Math.sin(((u - 0.8) / 0.2) * Math.PI) : 0, a = Math.sin(t * 6.2 + n) * (1 - rest); p.lean = -0.24 + 0.1 * rest; p.ls = 1.5 + 0.08 * rest; p.li = 0.22; p.rs = 1.5 + 0.09 * a + 0.12 * rest; p.ri = 0.2 + 0.2 * a; p.lo = p.ro = 0; p.ar = 1.5; p.hp = -0.2 + 0.12 * rest; p.hr = 0.05 * a + 0.3 * rest; p.twist = 0.05 * a; p.gl = 0.2; p.gr = -0.2; p.ty = 0.3 * Math.sin(t * 1.3 + n); p.t2 = 0.3 * Math.sin(t * 1.3 + n - 0.8); p.shut = blink(t, n); },
  reach(p, t, n) { const b = Math.sin(t * 2 + n); p.lean = -0.25; p.ls = p.rs = 1.55 + b * 0.04; p.li = -0.1; p.ri = 0.1; p.ar = 1.5; p.hp = 0.05; p.gl = 0.2; p.gr = -0.2; p.ty = 0.2 * b; p.shut = blink(t, n); },
};
// ---- with nothing to do: small and plain, nothing that could be taken for work. Told apart from above by where the paws
// are, by what lies in them and by which way the head goes.
const seat = (p) => { p.up = -0.115; p.fwd = -0.05; p.gl = p.gr = 1.45; p.lr = 1.7; };
Object.assign(A, {
  // at the wall: on tiptoe, both paws over its edge, the nose just above it, looking to and fro
  lean(p, t, n) { const b = Math.sin(t * 1.1 + n), look = Math.sin(t * 0.45 + n * 1.7); p.fwd = 0.17; p.up = 0.1; p.lr = 1.65; p.lean = -0.1; p.ls = p.rs = 2.35; p.li = -0.12; p.ri = 0.12; p.lo = p.ro = 0.08; p.ar = 1.72; p.hp = 0.22; p.hy = 0.75 * look; p.hr = 0.08 * b; p.gl = 0.12; p.gr = -0.3; p.ty = 0.6 * Math.sin(t * 0.9 + n); p.t2 = 0.5 * Math.sin(t * 0.9 + n - 0.8); p.shut = blink(t, n); },
  // the lookout: one paw on the wall, the other one over its eyes; the whole body goes round with the look
  scan(p, t, n) { const look = Math.sin(t * 0.55 + n); p.fwd = 0.12; p.lean = -0.08; p.twist = 0.3 * look; p.hy = 0.55 * look; p.hp = 0.1; p.rs = 2.62; p.ri = 0.5; p.ro = 0; p.ar = 1.42; p.ls = 1.7; p.li = 0.1; p.lo = 0.12; p.gl = 0.2; p.gr = -0.2; p.ty = -0.35 * look; p.t2 = -0.3 * look; p.shut = blink(t, n); },
  // the round: a stroll with the paws behind the back, looking out on the left, where the wall is
  patrol(p, t, n, s) { A.walk(p, t, n, s); p.lean = 0.03; p.ls = p.rs = -0.85; p.li = 0.55; p.ri = -0.55; p.ar = 1.15; p.gl *= 0.8; p.gr *= 0.8; p.hy = 0.5 + 0.35 * Math.sin(t * 0.8 + n); },
  // the stoker by the warm generator: both paws held out to it, now and then rubbed together
  warm(p, t, n) { const b = Math.sin(t * 1.2 + n), rub = smooth(Math.sin(t * 0.7 + n * 2) * 4 - 2.2), a = Math.sin(t * 8) * rub; p.fwd = 0.04; p.lean = -0.04; p.roll = 0.05 * b; p.ls = 1.42 + 0.12 * a; p.rs = 1.42 - 0.12 * a; p.li = -0.3 * rub; p.ri = 0.3 * rub; p.ar = 1.3; p.hp = -0.05 + 0.05 * b; p.hy = 0.5 * Math.sin(t * 0.38 + n) * (1 - rub); p.ty = 0.3 * b; p.t2 = 0.3 * b; p.shut = blink(t, n); },
  // three pats on its flank, and a nod
  pat(p, t, n) { const u = frac(t * 0.26 + n * 0.3), k = u < 0.55 ? Math.abs(Math.sin((u / 0.55) * Math.PI * 3)) : 0, nod = u > 0.62 && u < 0.86 ? Math.sin(((u - 0.62) / 0.24) * Math.PI) : 0; p.fwd = 0.12; p.lean = -0.1; p.rs = u < 0.6 ? 1.2 + 0.62 * k : 1.2; p.ri = -0.06; p.ar = 1.4; p.ls = 0.25; p.lo = 0.3; p.hp = 0.08 - 0.36 * nod; p.hr = 0.1; p.ty = 0.45 * Math.sin(t * 3 + n); p.t2 = 0.4 * Math.sin(t * 3 + n - 0.8); p.shut = nod > 0.5 ? 1 : blink(t, n); },
  // `s.k` = how much of the talking is its own: it speaks with both paws, or it listens, its head on one side, and nods
  talk(p, t, n, s) { const k = clamp01(s.k ?? 0), a = Math.sin(t * 4.3 + n), c = Math.sin(t * 3.1 + n * 2), nod = Math.max(0, Math.sin(t * 1.9 + n * 3)) ** 8 * (1 - k); p.lean = 0.02 - 0.06 * k; p.rs = 0.35 + k * (0.95 + 0.3 * a); p.ro = 0.1 + k * (0.42 + 0.26 * c); p.ls = 0.35 + k * (0.8 + 0.28 * c); p.lo = 0.1 + k * (0.38 - 0.24 * a); p.li = -0.45 * (1 - k); p.ri = 0.45 * (1 - k); p.ar = 1.12 + 0.43 * k; p.hp = 0.05 * k * Math.sin(t * 5.1 + n) - 0.34 * nod; p.hr = 0.2 * (1 - k); p.twist = 0.07 * k * c; p.ty = 0.3 * Math.sin(t * 1.5 + n); p.t2 = 0.3 * Math.sin(t * 1.5 + n - 0.8); p.shut = blink(t, n); },
  talkSat(p, t, n, s) { A.talk(p, t, n, s); seat(p); p.lean = 0.14; },
  // a mug, on its feet
  sip(p, t, n) { const b = Math.sin(t * 1.2 + n), up = smooth(Math.sin(t * 0.6 + n * 2) * 3 - 2); p.lean = 0.03 + 0.06 * up; p.rs = 1.4 + 0.5 * up; p.ri = 0.12 + 0.5 * up; p.ls = 0.6; p.li = -0.6; p.ar = 1.5 - 0.35 * up; p.hp = 0.04 - 0.16 * up; p.hy = 0.4 * Math.sin(t * 0.5 + n) * (1 - up); p.roll = 0.03 * b; p.ty = 0.3 * b; p.t2 = 0.3 * b; p.tool = 'mug'; p.shut = up > 0.7 ? 1 : blink(t, n); },
  // the rifle across its lap, a rag that goes slowly along it
  clean(p, t, n) { const a = Math.sin(t * 1.7 + n), b = Math.sin(t * 1.2 + n); seat(p); p.lean = 0.1; p.ls = 1.05; p.li = 0.12; p.lo = 0.2; p.rs = 1.25; p.ri = 0.35 - 0.42 * a; p.ro = 0; p.ar = 1.35; p.hp = -0.24; p.hy = 0.2 * a; p.ty = 0.6 + 0.2 * b; p.t2 = 0.5 + 0.2 * b; p.tool = 'rag'; p.shut = blink(t, n); },
  // nodding off where it sits, its tail round it
  doze(p, t, n) { const d = frac(t / 4.6 + n), nod = d < 0.88 ? smooth(d / 0.88) : 1 - (d - 0.88) / 0.12, b = Math.sin(t * 1.5 + n); seat(p); p.lean = 0.2 - 0.1 * nod; p.ls = p.rs = 0.95; p.li = -0.7; p.ri = 0.7; p.hp = -0.12 - 0.5 * nod; p.hr = 0.2 * nod; p.sq = 0.025 * b; p.ty = 1.0; p.t2 = 0.9; p.shut = 1; },
  // its throw: the paw goes up, the pebble leaves it, and it is caught again. The pebble itself is drawn by the game.
  toss(p, t, n, s) { const k = clamp01(s.k ?? 0), up = Math.sin(k * Math.PI), b = Math.sin(t * 1.3 + n); seat(p); p.lean = 0.16 - 0.1 * up; p.rs = 1.3 + 0.6 * up; p.ri = 0.02; p.ro = 0.12 + 0.2 * up; p.ar = 1.5; p.ls = 1.1; p.li = -0.3; p.hp = -0.12 + 0.34 * up; p.ty = 0.6 + 0.3 * b; p.t2 = 0.5 + 0.3 * b; },
  // looking on, the paws clasped before its belly, the head going up and down with the pebble
  watch(p, t, n, s) { const up = Math.sin(clamp01(s.k ?? 0) * Math.PI), b = Math.sin(t * 1.1 + n); p.lean = -0.14; p.ls = p.rs = 0.75; p.li = -0.7; p.ri = 0.7; p.hp = -0.16 + 0.3 * up; p.hr = 0.1 * b; p.roll = 0.03 * b; p.ty = -0.3 + 0.3 * b; p.t2 = 0.3 * b; p.shut = blink(t, n); },
  watchSat(p, t, n, s) { A.watch(p, t, n, s); seat(p); p.lean = 0.1; p.ls = p.rs = 1.0; p.ty = -0.6 + 0.2 * Math.sin(t * 1.1 + n); p.t2 = -0.5; },
});
const mk = (act, t, s) => { const p = { ...REST, kick: 0, over: 0, gk: -1 }; (A[act] || A.idle)(p, t, s.seed ?? (s.who || 0) * 1.37, s); if (s.mood === 'tired' && act !== 'sleep') { p.hp -= 0.34; p.lean -= 0.1; if (act === 'walk') { p.lean -= 0.14; p.fwd -= 0.06; p.ls = 0.5 + 0.2 * p.gl; p.rs = 0.5 + 0.2 * p.gr; p.li = p.ri = 0; p.roll *= 1.8; p.shut = frac(t * 0.4) < 0.5 ? 1 : 0; } } if (s.mood === 'hungry' && (act === 'walk' || act === 'idle')) { p.lean = 0.16; p.hp = -0.1; p.ls = 0.85; p.li = -0.85; p.rs = 0.85 + 0.12 * Math.sin(t * 3.4); p.ri = 0.85; } return p; };

function blended(s, t) {
  const p = mk(s.act || 'idle', t, s), k = s.prev && s.prev !== s.act ? smooth(s.mix ?? 1) : 1;
  if (k < 1) { const q = mk(s.prev, t, s); for (const f in p) if (typeof p[f] === 'number' && f !== 'gk') p[f] = q[f] + (p[f] - q[f]) * k; if (k < 0.5) p.tool = q.tool; }
  return p;
}
/** All otters are drawn this much larger than they are modelled, so that they carry the picture at the game's distance. */
const BIG = 1.12;
const rs = {}, H = { p: null, s: null };
export function pose(o, s, t) {
  const p = blended(s, t), L = LOOKS[(s.who || 0) % LOOKS.length], coat = s.coat, fur = coat ? coat.fur : L.fur, face = s.face || 0, ca = Math.cos(face), sa = Math.sin(face);
  // lying: it turns about its feet, so it is moved back by half its length to stay on its spot
  const fx = (p.fwd + p.lie * 0.4) * BIG, fz = -p.side * 0.38 * BIG;
  rs.i = s.i; rs.scale = (s.scale || 1) * BIG;
  rs.x = s.x + ca * fx - sa * fz; rs.z = s.z + sa * fx + ca * fz; rs.y = (s.y || 0) + (p.up + p.lie * 0.2 + p.side * 0.19) * BIG;
  rs.yaw = -face; rs.roll = p.lie * Math.PI / 2; rs.pitch = p.side * 1.42;
  const r = o.put(rs);
  r.turn('body', p.roll, p.twist, p.lean).size('body', 1 - p.sq * 0.5, 1 + p.sq, 1 - p.sq * 0.5);
  if (p.over) r.turn('body', 0, 0, -p.over * 1.75);
  r.turn('head', p.hr, p.hy, p.hp);
  r.turn('armL', -p.lo, p.li, p.ls).turn('armR', p.ro, p.ri, p.rs);
  r.size('armL', 1, p.ar, 1).size('armR', 1, p.ar, 1);
  r.turn('legL', 0, 0, p.gl).turn('legR', 0, 0, p.gr).size('legL', 1, p.lr, 1).size('legR', 1, p.lr, 1);
  r.turn('tail', 0, p.ty, p.tz - p.lie * 0.25).turn('tail2', 0, p.t2, p.tz * 0.6);
  // clothes, tools, face
  let vest = s.outfit === 'combat' ? 1 : 0, helm = vest, gun = vest && !['build', 'carry', 'haul', 'sleep'].includes(s.act) ? 1 : 0;
  if (p.gk >= 0) { vest = smooth(p.gk / 0.4); helm = smooth((p.gk - 0.45) / 0.25); gun = p.gk > 0.78 ? 1 : 0; }
  const band = s.bandaged ? 1 : 0;
  const on = { gauze: band, gauzeArm: band, gauzeTail: band, gauzeHead: helm > 0.02 || (!s.coat && ['straw', 'cap', 'beanie'].includes(L.feature)) ? 0 : band, combat: vest, helmet: helm > 0.02 ? 1 : 0, work: vest < 1 ? 1 : 0, rifle: (gun && !s.launcher) || p.tool === 'rag' ? 1 : 0, launcher: gun && s.launcher ? 1 : 0, hammer: p.tool === 'hammer' ? 1 : 0, spoon: p.tool === 'eat' ? 1 : 0, bowl: p.tool === 'eat' ? 1 : 0, ladle: p.tool === 'ladle' ? 1 : 0, trowel: p.tool === 'trowel' ? 1 : 0, mug: p.tool === 'mug' ? 1 : 0, rag: p.tool === 'rag' ? 1 : 0, shut: p.shut > 0.5 ? 1 : 0 };
  for (const n of HIDE) if (!on[n]) r.hide(n); else if (n === 'combat' && vest < 1) r.size(n, vest, vest, vest);
  if (p.shut > 0.5) r.hide('eyes');
  if (helm > 0.02 && helm < 1) r.move('helmet', 0, 0.55 * (1 - helm), 0);
  for (const f of FEATURES) { const hat = f !== 'blaze' && f !== 'glasses' && f !== 'mask'; r.show(`f:${f}`, !coat && f === L.feature && !(hat && helm > 0.5)); }
  for (const c of PATCHES) r.show(`c:${c}`, !!coat && coat.patch === c);
  for (const c of MARKS) r.show(`c:${c}`, !!coat && coat.mark === c && !(c === 'crown' && helm > 0.5));
  if (gun) {
    const it = s.launcher ? 'launcher' : 'rifle';
    if (p.tool === 'aim') r.move(it, -0.1 * p.kick, 0.24, -0.02).turn(it, 0, 0, -0.03 - p.lean + 0.05 * p.kick);
    else if (p.side || p.lie || p.over) r.move(it, 0.1, -0.2, 0.2).turn(it, 0, 0.6, 0);
    else r.move(it, -0.05, -0.06, -0.06).turn(it, 0, 0.75, 0.35);
  }
  // Across its lap.
  if (p.tool === 'rag') r.move('rifle', 0.24, -0.15, 0.08).turn('rifle', 0, Math.PI / 2, 0);
  const flash = s.act === 'hit' ? Math.exp(-(s.since ?? 0) * 12) * 1.6 : 0;
  r.tint(0, 1 + flash, 1 + flash * 0.8, 1 + flash * 0.7).tintA(1, s.scarf ?? L.scarf).tint(2, fur[0] * (1 + flash), fur[1] * (1 + flash), fur[2] * (1 + flash));
  r.done();
  H.p = p; H.s = s;
}
/** Where goods lie in its paws: fills { x, y, z, yaw } (act 'carry' or 'reach'; anything held out in front). */
export function hands(s, t, out = {}) {
  const p = blended(s, t), f = s.face || 0, d = 0.43 + p.fwd - p.lean * 0.2;
  out.x = s.x + Math.cos(f) * d; out.z = s.z + Math.sin(f) * d; out.y = (s.y || 0) + p.up + 0.44 - p.lean * 0.1; out.yaw = -f + Math.PI / 2;
  return out;
}
export function muzzle(s, out = [0, 0, 0]) { const f = s.face || 0, c = Math.cos(f), k = Math.sin(f); out[0] = s.x + c * 0.74 - k * 0.09; out[1] = (s.y || 0) + 0.58; out[2] = s.z + k * 0.74 + c * 0.09; return out; }
/** The otter that hangs over the shoulder of one that hauls. */
export function burden(s, who) { const f = s.face || 0; return { x: s.x - Math.cos(f) * 0.06, y: (s.y || 0) + 0.47, z: s.z - Math.sin(f) * 0.06, face: f + Math.PI * 0.5, act: 'carried', who, outfit: 'combat', seed: who }; }
const _m = [0, 0, 0];
export function air(fx, s, t) {
  if (s.act === 'fire' && (s.since ?? -1) >= 0) { muzzle(s, _m); fx.gun(_m[0], _m[1], _m[2], s.face || 0, s.since, 0.85, (s.who || 0) + 1); }
  if (s.act === 'build') { const n = s.seed ?? (s.who || 0) * 1.37, u = t * 1.45 + n * 0.3, a = (frac(u) - 0.65) / 1.45; if (a > 0) { const f = s.face || 0; fx.sparks(s.x + Math.cos(f) * 0.55, (s.y || 0) + 0.35, s.z + Math.sin(f) * 0.55, Math.floor(u) * 7 + (s.who || 0), a, 5, undefined, 0.5); } }
  if (s.act === 'relax' || s.act === 'eat') for (let i = 0; i < 2; i++) { const u = t / 2.2 + i / 2, k = frac(u), f = s.face || 0; fx.smoke(s.x + Math.cos(f) * 0.32, (s.y || 0) + 0.55 + k * 0.5, s.z + Math.sin(f) * 0.32, 0.12 + k * 0.25, [0.8, 0.78, 0.74], 1, 0.2 * Math.sin(k * Math.PI), k * 3, i, 0.6); }
}
export const states = [
  ...LOOKS.map((_, who) => ({ act: 'idle', who, face: 0.9 })),
  ...LOOKS.map((_, who) => ({ act: 'ready', who, face: 0.9, outfit: 'combat' })),
  ...ACTS.filter((a) => a !== 'carried').map((act, i) => ({ act, who: i % 10, face: 0.6, outfit: ['ready', 'fire', 'hit', 'down', 'haul'].includes(act) ? 'combat' : 'work', since: 0.05 })),
];
