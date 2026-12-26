import { buildModel, litRig } from '../../../src/ui/look/stamp';
import { WALL_H } from '../../../src/ui/look/dims';
import * as A from '../../../src/ui/look/models/kit/autocannon.js';
import * as T from '../../../src/ui/look/models/kit/thermite.js';
import * as K from '../../../src/ui/look/models/kit/rockets.js';
import { buildGun, poseGun } from '../rail/guns.js';
const edge = (rig: any) => litRig(rig, { edge: true }); const plain = (rig: any) => litRig(rig);
class R { sets: any[]; form = 'a'; places: any[] = []; on = null;
  constructor(stage: any) { this.sets = [buildModel(() => A.build({ cap: 2 }), plain), buildModel(() => (T as any).build({ cap: 2 }), edge), buildModel(() => K.build({ cap: 2 }), edge), buildModel(() => buildGun(2) as any, edge)]; for (const s of this.sets) stage.scene.add(s); }
  set(_w: string, f: string, p: any[]) { this.form = f; this.places = p; } fire() {} wind() {} ready() { return true; } over() { return false; } update() {} adapt() {} light() {}
  draw() { const [a, t, k, g] = this.sets; const up = -Math.PI / 2; for (const s of this.sets) s.begin(); const y = WALL_H + 0.01; const [p, q, r] = this.places;
    if (this.form === 'a') A.pose(a, { x: p.x, y, z: p.y, out: up, aim: up, wake: 1, beam: up, lit: 0, spin: 0.05, kick: 0, fed: 0, heat: 0, dark: (globalThis as any).NIGHT ? 1 : 0 }, 0);
    else { (T as any).pose(t, { x: p.x, y, z: p.y, yaw: -up, load: 1, since: -1, aim: 0, next: 0 }); (K as any).pose(k, { x: q.x, y, z: q.y, yaw: -up, aim: 0, up: 1, kick: 0 }); poseGun(g, { x: r.x, y, z: r.y, yaw: -up, turn: 0, charge: 0, since: -1, store: 0.6 }); }
    for (const s of this.sets) s.end(); }
  dispose() {} }
export const pack: any = { weapons: [{ id: 'ranks', name: 'r', row: false, forms: [{ id: 'a', name: 'a', idea: '', tiles: [2, 2] }, { id: 'b', name: 'b', idea: '', tiles: [2, 2] }] }], sounds: {}, make: (s: any) => new R(s) };
