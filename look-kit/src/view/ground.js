// The ground under and around the machine: round 7's brown waste (one theme only here).
import { WasteGround } from './groundWaste.js';

export class Ground {
  constructor(mats, scene) { this.g = new WasteGround(mats, scene); this.on = false; }
  sync(list, bounds, half) {
    this.g.layout(bounds, list.ground, list.machine.dir);
    this.g.update(list.machine.offset, list.camera, half);
  }
  show(on) { if (on !== this.on) { this.on = on; this.g.show(on); } }
  sink(y) { this.g.sink(y); }
}
