// Stands in for the generator's model (src/ui/look/models/kit/heart.js) in the pages of tools/heart2.mjs only: the address
// says which design it is, and `globalThis.heart2` how it stands. The game itself never sees this file.
import { slots } from '../../src/ui/look/models/kit/kit.js';
import { Mesher, Rig } from '../../src/ui/look/models/kit/kit.js';
import { RigSet } from '../../src/ui/look/models/kit/rig.js';
import * as now from '../../src/ui/look/models/kit/heart.js?real';
import * as a from '../../src/ui/look/models/kit/heart-2a.js';
import * as b from '../../src/ui/look/models/kit/heart-2b.js';
import * as c from '../../src/ui/look/models/kit/heart-2c.js';
import * as d from '../../src/ui/look/models/kit/heart-2d.js';
import * as three from '../../src/ui/look/models/kit/heart-3.js';

const all = { now, a, b, c, d, three };
const [, design = 'now'] = /[#&]design=(\w+)/.exec(globalThis.location?.hash ?? '') ?? [];
const model = all[design];
const stage = (globalThis.heart2 = { design, fitting: false, fitted: 1, hurt: false, burn: 0.7, fuel: 1, triangles: {}, reach: {} });
export const EYE_AT = model.EYE_AT;

export function build() {
  const rigs = { done: model.build() };
  if (model.parts) [rigs.old, rigs.parts] = [now.build(), model.parts.build()];
  else if (model.fitting) {
    // While it is fitted: the machine of today with some of its parts off, and the new ones lying in it.
    rigs.old = now.build();
    const m = new Mesher();
    model.fitting(m, slots('heart'));
    rigs.parts = new Rig('heart', m, { cap: 1, glows: 2 });
  }
  for (const [k, r] of Object.entries(rigs)) {
    stage.triangles[k] = r.tri;
    // How far it reaches from its middle: more than 1.5 would lie over a neighbouring tile.
    r.geometry.computeBoundingBox();
    const { min, max } = r.geometry.boundingBox;
    stage.reach[k] = [Math.max(-min.x, max.x, -min.z, max.z), max.y].map((v) => Math.round(v * 100) / 100);
  }
  return new RigSet('heart', rigs);
}

export function pose(o, s, t) {
  const words = { ...s, hurt: stage.hurt, burn: stage.burn, fuel: stage.fuel, light: s.light / (stage.surge ?? 1) };
  const to = (key) => ({ put: () => o.put(key, words) });
  if (!stage.fitting || !(model.fitting || model.parts)) return model.pose(to('done'), words, t);
  // The rig that is posed last stays the one the game asks about.
  if (model.parts) model.parts.pose({ put: () => o.put('parts', words) }, { ...words, fitted: stage.fitted });
  else o.put('parts', words).glow(2, 0).done();
  now.pose({ put: () => { const r = o.put('old', words); for (const part of model.off?.(stage.fitted) ?? model.OFF ?? []) r.hide(part); return r; } }, words, t);
}
