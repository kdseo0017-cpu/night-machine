// Frames of the lever scene for the GIF: alarm -> lever down -> rooms go dark one by one -> power floods
// into the defenses (generator flares, conduits light up) -> turrets and searchlights wake -> crew in combat gear.
const B = 'leverBefore', A = 'leverAfter';

const DARK_ORDER = (k) => { const order = [1, 0, 2, 3, 4]; const a = [1, 1, 1, 1, 1]; for (let i = 0; i < k; i++) a[order[i]] = 0; return a; };

export const LEVER_FRAMES = [
  { scene: B, patch: {}, ms: 700 },
  { scene: B, patch: { alarm: false }, ms: 250 },
  { scene: B, patch: {}, ms: 450 },
  { scene: B, patch: { lever: true }, ms: 500 },
  { scene: B, patch: { lever: true, lampOn: DARK_ORDER(1) }, ms: 260 },
  { scene: B, patch: { lever: true, lampOn: DARK_ORDER(2) }, ms: 260 },
  { scene: B, patch: { lever: true, lampOn: [0, 0, 1, 1, 1], flicker: true }, ms: 120 },
  { scene: B, patch: { lever: true, lampOn: DARK_ORDER(3) }, ms: 260 },
  { scene: B, patch: { lever: true, lampOn: DARK_ORDER(4) }, ms: 260 },
  { scene: B, patch: { lever: true, lampOn: DARK_ORDER(5) }, ms: 450 },
  { scene: B, patch: { lever: true, roomLights: false, lampOn: DARK_ORDER(5), genBoost: true }, ms: 500 },
  { scene: B, patch: { lever: true, roomLights: false, lampOn: DARK_ORDER(5), genBoost: true, turretsOn: true }, ms: 300 },
  { scene: A, patch: { otters: [
    { x: 2.5, y: 4.6, facing: 'w', outfit: 'work', act: 'run' }, { x: 2.5, y: 6.5, facing: 'w', outfit: 'work', act: 'run' }, { x: 4.5, y: 5.55, facing: 'n', outfit: 'work', act: 'lever' }] }, ms: 600 },
  { scene: A, patch: {}, ms: 1800 },
];
