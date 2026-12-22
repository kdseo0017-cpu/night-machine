// The ground under and around the machine. Two themes share one small interface:
//   waste  the start terrain of round 5: grey-brown waste with rock steps, rocks, grass and moss (the default)
//   crack  round 4's broken bedrock, kept for comparison and as a candidate for a later terrain (&ground=crack)
// A theme is only built when it is first asked for; the other one is hidden and costs nothing.
import { CrackGround } from './groundCrack.js';
import { WasteGround } from './groundWaste.js';

const NO_TRACKS = [];

export class Ground {
  constructor(mats, scene) {
    this.mats = mats;
    this.scene = scene;
    this.themes = { waste: null, crack: null };
    this.theme = '';
  }

  /** list.ground = { theme, life }; list.machine = { dir, offset }; bounds = the hull's footprint. */
  sync(list, bounds, half) {
    const want = list.ground.theme === 'crack' ? 'crack' : 'waste';
    if (want !== this.theme) {
      if (this.themes[this.theme]) this.themes[this.theme].show(false);
      this.theme = want;
      if (!this.themes[want]) this.themes[want] = want === 'crack' ? new CrackGround(this.mats, this.scene) : new WasteGround(this.mats, this.scene);
    }
    const g = this.themes[want];
    if (want === 'crack') g.layout(bounds, NO_TRACKS);
    else g.layout(bounds, list.ground, list.machine.dir);
    g.update(list.machine.offset, list.camera, half);
  }

  /** Lower (or raise) the whole ground by y tiles. */
  sink(y) {
    const g = this.themes[this.theme];
    if (g) g.sink(y);
  }
}
