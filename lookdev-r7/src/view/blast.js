// Round 7: everything the big blast of scene=blast does to the picture. The stage only says when it landed; from its
// age alone this file works out
//   - the baked fire and smoke (clouds.js) and the lamp that carries their light to the ground, the base and the dust
//   - sparks and scorch
//   - the smoke's soft shade in the light of the far flash
// Nothing is remembered between frames: the same moment is always the same picture.
import * as THREE from 'three';
import { GROUND_Y } from './dims.js';
import { shared, MAX_BALL } from './lit.js';
import { Cloud, fireLight, evenOut, heatColor, CLOUD_FRAME } from './clouds.js';
import { Embers } from './embers.js';
import { hash2 } from '../core/rng.js';
import { BLAST, FAR_DIR, sinceFront } from '../core/blast.js';

const TAU = Math.PI * 2, IGN = BLAST.ignite - BLAST.land;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _c = new THREE.Color(), _front = new THREE.Vector4(), _l = {};

/** Look numbers of the blast. */
export const BIG = {
  fire: 0.55, toe: [2.6, 0.25], // brightness of the baked fire on the picture; how much its dim parts are held back, early and late (clouds.js)
  late: 2.2, // the eye opens as the fire dies: by this much more its last light counts (the picture of the fire does the same through its toe)
  pale: 0.12, lamp: 1.0, // the light it throws on everything else, from the same numbers
  soot: [0.06, 0.056, 0.053], mist: [0.42, 0.41, 0.375], mistDense: 0.4, dust: [0.29, 0.25, 0.2],
  // the dust fronts: how thick, how streaky, how long they take to go; how much of it sinks back, from when, over how
  // long; how much stronger the fire's lamp is for them than the plain flash the shared array holds
  near: { dense: 1, grain: 0.9, tail: 1.8, settle: 0.75, from: 2.3, over: 2.6, own: 3, pale: 1 }, far: { dense: 1.7, grain: 1.0, tail: 2.6, settle: 0.4, from: 8.2, over: 2.5, own: 0, pale: 1.3 },
  safe: { fire: 0.32, lamp: 0.3, rise: 0.5, shift: -0.05 },
};
const PALE = new THREE.Color(1.25, 0.95, 0.62);
const DEBRIS = { v0: 3.0, v1: 10, u0: 3.5, u1: 8.0, s0: 0.05, s1: 0.2, life: 9, hot: 0.8, col: [0.16, 0.15, 0.145], k0: 0.5, k1: 0.9 };

export class BlastShow {
  constructor() {
    this.scene = new THREE.Scene(); // what is laid over the finished 3D picture (post.js)
    this.scene.matrixWorldAutoUpdate = false;
    this.hero = null;
    this.bakes = null;
    this.any = false;
  }
  /** The bakes have arrived. */
  use(bakes) {
    this.bakes = bakes;
    if (bakes.hero) evenOut(bakes.hero, IGN);
    this.embers = new Embers(this.scene, 7);
    this.near = bakes.near ? new Cloud(this.scene, 'nearDust', 1, true) : null;
    this.far = bakes.far ? new Cloud(this.scene, 'farDust', 6, true) : null;
    if (this.near) this.near.use(bakes.near);
    if (this.far) this.far.use(bakes.far);
    this.hero = [0, 1].map((i) => { const c = new Cloud(this.scene, `blastSmoke${i}`, 2 + i); c.use(bakes.hero); return c; });
  }

  /** With flashes reduced the fire comes up slowly, dimmer and cooler (so its white part shrinks too). */
  calm(s, safe) { return safe ? BIG.safe.fire * smooth(s / BIG.safe.rise) : 1; }

  /** The lamps: called while the light rig collects its lights (weapons.js). b: the blast in the draw list. */
  lights(rig, b, safe) {
    const a = b.age, s = a - IGN;
    if (a < 0.2) rig.flash(b.x, GROUND_Y + 0.6, b.y, 6, _c.setRGB(1, 0.8, 0.5), rig.spike(16 * (1 - a / 0.2)));
    // the burster keeps a faint pale light inside the fuel mist, so it can be seen spreading in the dark
    if (s < 0.09) rig.flash(b.x, GROUND_Y + 2.6, b.y, 13, _c.setRGB(1, 0.95, 0.88), 12 * smooth(a / 0.2) * (1 - smooth((s - 0.04) / 0.05)));
    if (!this.bakes || s <= 0) return;
    const L = fireLight(_l, this.bakes.hero, a), k = BIG.lamp * (1 + BIG.late * smooth((s - 1.1) / 1.5)) * (safe ? BIG.safe.lamp * smooth(s / BIG.safe.rise) : 1);
    if (L.up < 0.05) return;
    heatColor(_c, L.heat + (safe ? BIG.safe.shift : 0)).lerp(PALE, BIG.pale); // the lit smoke around the fire sends its light on, too: a little paler than the flame
    // toward the base and the ground around: what leaves the fire sideways; the lamp stands where the fire is
    const y = Math.max(2.2, L.y + 0.6);
    rig.burst(b.x + L.x, GROUND_Y + y, b.y + L.z, 60, _c, k * (0.6 * L.east + 0.4 * L.side));
    rig.flash(b.x + L.x, GROUND_Y + y, b.y + L.z, 40, _c, k * 0.5 * L.side, true);
  }

  /** What is not baked: sparks, thrown stones, the scorch mark (called from weapons.js into the effect pools). */
  trail(fx, b, safe) {
    const a = b.age, id = b.id, gy = GROUND_Y, s = a - IGN;
    if (a < 0.12) { const k = 1 - a / 0.12; fx.disc(b.x, gy + 0.4, b.y, 1.3 + a * 6, 3.2 * k, 2.4 * k, 1.5 * k); }
    if (s <= 0) return;
    fx.mark(_m.compose(_p.set(b.x, gy + 0.08, b.y), _q.identity(), _s.set(12.5, 1, 12)), _c.setRGB(0.8 * Math.min(1, s / 0.5) * Math.max(0, 1 - a / 50), hash2(id, 3, 9), 0));
    // stones: each sets off when the fire reaches it (so they come out of the fireball, not as a ring ahead of it)
    for (let i = 0; i < 48; i++) {
      const r = 0.6 + 2.6 * Math.sqrt(hash2(i, id, 71)), u = s - 0.05 - r * 0.02 - 0.05 * hash2(i, id, 72);
      if (u > 0 && u < DEBRIS.life) fx.chunk(b.x + Math.cos(i * 2.4) * r, gy + 0.5, b.y + Math.sin(i * 2.4) * r, gy, id, i, u, DEBRIS);
    }
  }

  /** The two dust fronts run by the clock of the script and lie on the map where they were computed. */
  dust(list, view) {
    for (const [C, bake, key] of [[this.near, this.bakes.near, 'near'], [this.far, this.bakes.far, 'far']]) {
      if (!C) continue;
      const K = BIG[key], F = bake.frames, from = F[0].t, end = F[F.length - 1].t;
      for (const b of list.blasts) {
        const u = b.age + BLAST.land;
        if (b.kind !== 'thermo' || u < from || u > end + K.tail) continue;
        const U = C.U, fade = smooth((u - from) / 0.05) * (1 - smooth((u - end) / K.tail));
        if (key === 'near') U.uShove.value.set(FAR_DIR.x, FAR_DIR.y, BLAST.front.x * FAR_DIR.x + BLAST.front.y * FAR_DIR.y + BLAST.front.speed * (u - BLAST.front.at), u > BLAST.far ? BLAST.front.speed : 0);
        U.uPale.value.set(BIG.dust[0] * K.pale, BIG.dust[1] * K.pale, BIG.dust[2] * K.pale);
        U.uOwn.value = view.rig.ownPick; U.uOwnK.value = K.own; U.uGrain.value = K.grain; U.uSpread.value = 0.6 / (2 * view.half.x);
        C.show(0, 0, u, { fade, dense: K.dense * (1 - K.settle * smooth((u - K.from) / K.over)) });
        this.any = this.any || C.mesh.visible;
        break;
      }
    }
  }

  /** Every frame, before the picture is drawn. */
  sync(list, view) {
    const on = !!(list.stages && list.stages.fire) && !!this.bakes;
    this.any = false;
    shared.uBallN.value = 0;
    if (!this.hero) return;
    for (const h of this.hero) h.hide();
    this.embers.mesh.visible = false;
    for (const h of [this.near, this.far]) if (h) h.hide();
    if (!on) return;
    const F = this.bakes.hero.frames, end = F[F.length - 1].t, safe = !!list.safe;
    let n = 0;
    this.dust(list, view);
    for (let i = list.blasts.length - 1; i >= 0 && n < 2; i--) {
      const b = list.blasts[i], a = b.age, s = a - IGN, u = a + BLAST.land; // u: seconds of the script this blast belongs to
      if (b.kind !== 'thermo' || a > end + 3) continue;
      const C = this.hero[n++], U = C.U, front = u - BLAST.front.at, base = (BLAST.front.x - b.x) * FAR_DIR.x + (BLAST.front.y - b.y) * FAR_DIR.y;
      const fade = 1 - smooth((a - end) / 2.5);
      U.uShove.value.set(FAR_DIR.x, FAR_DIR.y, base + BLAST.front.speed * front, u > BLAST.far ? BLAST.front.speed : 0);
      // the newest blast owns the embers; those of the last one lie on until the next ignition
      if (s > 0 && s < BLAST.period && !this.embers.mesh.visible) this.embers.show(b.x, b.y, s, _front.set(FAR_DIR.x, FAR_DIR.y, BLAST.front.x * FAR_DIR.x + BLAST.front.y * FAR_DIR.y + BLAST.front.speed * front, u > BLAST.far ? BLAST.front.speed : 0), safe ? 0.5 : 1);
      const pale = s > 0.1 ? BIG.dust : BIG.mist;
      U.uPale.value.set(pale[0], pale[1], pale[2]);
      U.uSoot.value.set(BIG.soot[0], BIG.soot[1], BIG.soot[2]);
      U.uOwn.value = view.rig.ownPick;
      U.uToe.value = BIG.toe[0] + (BIG.toe[1] - BIG.toe[0]) * smooth((s - 0.9) / 1.7);
      const gone = sinceFront(b.x, b.y, u); // seconds since the late front swept this place
      C.show(b.x, b.y, Math.min(a, end), { fade, gain: BIG.fire * this.calm(s, safe) * fireLight(_l, this.bakes.hero, a).even, shift: safe ? BIG.safe.shift : 0, reach: gone > -0.5 ? 9 : 0, dense: BIG.mistDense + (1 - BIG.mistDense) * smooth((s + 0.02) / 0.12) });
      this.any = this.any || C.mesh.visible;
      // its shade in the far light
      const f = F[C.at.a], B = f.balls, dim = fade * (gone > 0 ? Math.exp(-gone * 1.2) : 1), drift = gone > 0 ? 9 * (1 - Math.exp(-gone / 0.6)) : 0;
      if (shared.uBallN.value === 0 && dim > 0.02) {
        const m = Math.min(MAX_BALL, B.length);
        for (let j = 0; j < m; j++) { shared.uBallP.value[j].set(b.x + B[j][0] + FAR_DIR.x * drift, GROUND_Y + B[j][1], b.y + B[j][2] + FAR_DIR.y * drift, B[j][3]); shared.uBallK.value[j] = B[j][4] * dim; }
        shared.uBallN.value = m;
      }
    }
  }
}
export { CLOUD_FRAME, TAU };
