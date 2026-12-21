// Assembling a module (round 5). A module that is part of the tile map is drawn with the map (world.js). While one
// is being built - its `built` in the draw list is between 0 and 1 - this kit draws it:
//   [test value] the frame grows out cell by cell from the tile where the new module touches the base, then the
//   deck plates are laid on it one after the other in the same order; each plate drops the last half tile, lands
//   bright and settles to the deck's own paint. When built reaches 1 the stage puts the module's tiles into the
//   map, and the same plates are then part of the static deck.
// Two instanced batches (frame cells, plates): two draw calls while a module is being built, none otherwise.
import * as THREE from 'three';
import { Mesher, paint } from './geo.js';
import { Batch } from './batch.js';
import { GROUND_Y } from './dims.js';
import { P } from './props.js';
import { deckPaint } from './world.js';
import { hash2 } from '../core/rng.js';

const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _c = new THREE.Color();
// when, in `built`, things happen: a cell's frame and plate start later the farther the cell is from the contact tile
const FRAME_SPAN = 0.5, FRAME_TIME = 0.07, PLATE_FROM = 0.13, PLATE_SPAN = 0.6, PLATE_TIME = 0.1, GLOW_TIME = 0.07, DROP = 0.55;

function frameCell() {
  // one tile of hull frame: a dark tub with two girders crossing in it and a node where they meet
  const b = new Mesher(), top = -0.13;
  b.box(0, (GROUND_Y + top) / 2, 0, 1.0, top - GROUND_Y, 1.0, P.hull, { bevel: 0 });
  b.box(0, top + 0.03, 0, 1.0, 0.06, 0.16, P.steelD, { bevel: 0.02 });
  b.box(0, top + 0.03, 0, 0.16, 0.06, 1.0, P.steelD, { bevel: 0.02 });
  b.cyl(0, top + 0.035, 0, 0.13, 0.07, 8, P.steel, { bevel: 0.02 });
  return b.geometry();
}

function deckPlate() {
  // the same plate the static deck is made of; its paint comes per instance
  const b = new Mesher();
  b.box(0, -0.03, 0, 0.97, 0.06, 0.97, paint([1, 1, 1], 0.5, 0.15));
  return b.geometry();
}

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

export class Modules {
  constructor(scene, mats) {
    this.frame = new Batch(scene, 'moduleFrame', frameCell(), mats.solid, 160, { cast: true });
    this.plate = new Batch(scene, 'modulePlate', deckPlate(), mats.solid, 160, { cast: true });
    this.frame.mesh.visible = this.plate.mesh.visible = false;
  }

  /** list.machine.modules: [{ x, y, w, h, built (0..1), contact?: { x, y } }] */
  sync(list) {
    let key = 0;
    for (const m of list.machine.modules) if (m.built > 0 && m.built < 1) key += m.built + m.x * 7 + m.y * 13;
    if (this.frame.same(key)) return;
    this.frame.begin(); this.plate.begin();
    for (const m of list.machine.modules) {
      const b = m.built;
      if (!(b > 0 && b < 1)) continue;
      const cx = m.contact ? m.contact.x : m.x, cy = m.contact ? m.contact.y : m.y;
      let far = 1;
      for (const x of [m.x, m.x + m.w - 1]) for (const y of [m.y, m.y + m.h - 1]) far = Math.max(far, Math.abs(x - cx) + Math.abs(y - cy));
      for (let y = m.y; y < m.y + m.h; y++) for (let x = m.x; x < m.x + m.w; x++) {
        const d = (Math.abs(x - cx) + Math.abs(y - cy)) / far;
        // the frame cell swells into place
        const f = clamp01((b - FRAME_SPAN * d) / FRAME_TIME);
        if (f <= 0) continue;
        const g = 1 - (1 - f) * (1 - f);
        this.frame.put(_m.compose(_p.set(x + 0.5, (1 - g) * -0.12, y + 0.5), _q.identity(), _s.set(0.35 + 0.65 * g, 1, 0.35 + 0.65 * g)));
        // the plate comes down on it
        const start = PLATE_FROM + PLATE_SPAN * d + hash2(x, y, 31) * 0.025, u = clamp01((b - start) / PLATE_TIME);
        if (u <= 0) continue;
        const fall = (1 - u) * (1 - u), hot = 1 + 0.55 * (1 - clamp01((b - start - PLATE_TIME) / GLOW_TIME)) * (u >= 1 ? 1 : 0.4);
        const c = deckPaint(x, y).c;
        this.plate.put(_m.compose(_p.set(x + 0.5, fall * DROP, y + 0.5), _q.identity(), _s.set(1, 1, 1)), _c.setRGB(c[0] * hot, c[1] * hot, c[2] * hot));
      }
    }
    this.frame.end(); this.plate.end();
    this.frame.mesh.visible = this.frame.n > 0;
    this.plate.mesh.visible = this.plate.n > 0;
  }
}
