// The scripts of the scenes: what happens when. Example situations only; no rule lives here. Times are seconds of the
// scene. `loop`: the scene starts over after so long (null: it goes on for ever). Everything marked "for testing" in the
// README is a choice of this mock-up.
import { BIG } from './maps.js';
import { tileAt } from '../core/tiles.js';

const N = -Math.PI / 2, S = Math.PI / 2, E = 0;
const MACHINE_SPEED = 1.5; // tiles per second

function racksOf(map) {
  const out = [];
  map.rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) if (row[x] === 'R' && row[x - 1] !== 'R') {
      let w = 1;
      while (row[x + w] === 'R') w++;
      out.push({ x, y, w });
    }
  });
  return out;
}
/** Turrets as the map places them; all of them rest: they cannot fire while the machine drives, and nothing comes in the dark. */
function turretsOf(map) {
  const out = [], cx = map.w / 2, cy = map.h / 2;
  map.rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) { const c = tileAt(map.rows, x, y); if (c === 'T') out.push({ x, y, kind: 'basic', home: Math.atan2(y < cy ? -1 : 1, x > cx ? 1 : -1) }); else if (c === 'M') out.push({ x, y, kind: 'mortar', home: E }); } });
  return out;
}

// what the crew does; `home`: the way to the heart when the lights go out (through the doors)
const CREW = [
  { x: 3.5, y: 17.08, face: N, act: 'eat', home: [[5.5, 16.6], [10.4, 16.5], [13.0, 16.3], [13.2, 12.75]] },
  { x: 2.6, y: 10.5, face: N, act: 'water', walk: { a: { x: 2.6, y: 10.5, face: N }, b: { x: 6.3, y: 10.5, face: S }, go: 2.6, stay: 3.4, offset: 4.6 }, home: [[7.4, 10.5], [10.9, 10.4]] },
  { x: 18.6, y: 3.12, face: N, act: 'desk', home: [[16.5, 5.0], [16.5, 8.8], [15.75, 10.2]] },
  { x: 6.5, y: 15.12, face: N, act: 'cook', home: [[8.2, 16.5], [10.4, 16.5], [13.9, 16.2], [14.2, 12.8]] },
];
const base = (o) => ({ map: BIG, camera: { x: 12, y: 10, zoom: 0.75 }, speed: MACHINE_SPEED, crew: CREW, turrets: turretsOf(BIG), racks: racksOf(BIG), grace: 15, sky: 'dark', loop: null, skip: 0, ...o });

export const SCENES = {
  come: {
    label: '1. 어둠이 온다', loop: 14,
    // the machine is still folding its anchors (5 s in all, the scene joins in after 1.7 s) when the edge shows
    make: () => base({ key: 'come', sky: 'dusk', loop: 14, depart: { from: 0.66 }, dusk: { at: 7.0 }, monsters: 26 }),
  },
  run: {
    label: '2. 달린다', loop: null,
    make: () => base({ key: 'run', gaze: { first: 7 } }),
  },
  lost: {
    label: '3-가. 멈춘다: 어둠이 덮는다', loop: 27,
    make: () => base({ key: 'lost', loop: 27, fuel: { out: 1.2 }, gaze: { first: 1.5 } }),
  },
  host: {
    label: '3-나. 멈춘다: 작은 눈들', loop: 27,
    make: () => base({ key: 'host', loop: 27, fuel: { out: 1.2 }, host: true, gaze: { first: 1.5 } }),
  },
  saved: {
    label: '4. 마지막 순간에 산다', loop: 14,
    // joins in at the sixth second of standing; the engine catches at the twelfth
    make: () => base({ key: 'saved', loop: 14, fuel: { out: 1.2, back: 12 }, skip: 8.0, gaze: { first: 1.5 } }),
  },
  dawn: {
    label: '5. 빛이 돌아온다', loop: 15,
    make: () => base({ key: 'dawn', sky: 'dawn', loop: 15, dawn: { at: 5.6 }, anchor: { at: 8.0 } }),
  },
};
