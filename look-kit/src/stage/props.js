// The things of one scene: hand in plain states per kit id, it builds the rigs once and draws them every frame.
import { KIT } from '../kit/index.js';

export class Props {
  constructor(scene) { this.scene = scene; this.rigs = new Map(); this.lists = new Map(); }
  /** Make a rig ahead of time, with options (cap, cells, ...). Building it again replaces it. */
  build(id, options = {}, key = id) {
    const old = this.rigs.get(key);
    if (old) { this.scene.remove(old); old.dispose(); }
    const o = KIT[id].build(options);
    this.scene.add(o); this.rigs.set(key, o);
    return o;
  }
  begin() { for (const l of this.lists.values()) l.length = 0; }
  put(id, s) { let l = this.lists.get(id); if (!l) this.lists.set(id, (l = [])); l.push(s); return s; }
  /** Pose everything; fx gets the smoke, sparks and small lights of the things that have some. */
  draw(fx, t) {
    for (const [id, l] of this.lists) {
      const M = KIT[id];
      if (!this.rigs.has(id)) { if (!l.length) continue; this.build(id, { cap: Math.max(1, l.length) }); }
      const o = this.rigs.get(id);
      o.begin();
      for (let i = 0; i < l.length; i++) M.pose(o, l[i], l[i].t ?? t);
      o.end();
      if (M.air) for (let i = 0; i < l.length; i++) M.air(fx, l[i], l[i].t ?? t);
    }
  }
  dispose() { for (const o of this.rigs.values()) { this.scene.remove(o); o.dispose(); } this.rigs.clear(); }
}
