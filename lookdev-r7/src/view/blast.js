// Round 7: everything the big blast of scene=blast does to the picture. The stage only says when it landed; from its
// age alone this file works out
//   - the baked fire and smoke (clouds.js) and the lamp that carries their light to the ground, the base and the dust
//   - sparks and scorch
//   - the smoke's soft shade in the light of the far flash
// Nothing is remembered between frames: the same moment is always the same picture.
import * as THREE from 'three';
import { GROUND_Y } from './dims.js';
import { shared, MAX_BALL } from './lit.js';
import { BURST } from './lights.js';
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
  late: 5, // the eye opens as the fire dies: by this much more its last light counts (the picture of the fire does the same through its toe)
  flare: 0.02, // seconds the light needs to come up
  pale: 0.52, cool: 0.56, lamp: 1.0, stand: 4.2, roam: 0.3, // the light it throws on everything else, from the same numbers: how much paler than the flame, and never redder than a flame of this heat;
  // the lamp stands at one height and hardly follows the fire: a rising lamp would light the ground far away a second time
  soot: [0.06, 0.056, 0.053], mist: [0.42, 0.41, 0.375], mistDense: 0.4, dust: [0.29, 0.25, 0.2],
  // the dust fronts: how thick, how streaky, how long they take to go; how much of it sinks back, from when, over how
  // long; how much stronger the fire's lamp is for them than the plain flash the shared array holds; how pale they are, early and late
  near: { dense: 1.7, grain: 0.7, tail: 1.1, settle: 0.75, from: 2.4, over: 2.4, own: 4.5, pale: 2.3, late: 1.3 }, far: { dense: 1.8, grain: 0.3, tail: 2.6, settle: 0.3, from: 8.6, over: 2.5, own: 0, pale: 2.1, late: 2.1 },
  drown: 0.7, // how much of the searchlights and the turrets' muzzle flashes is lost beside the full fire
  shade: 12, // the most the smoke's shade in the far light weighs: with the full weight of the black smoke the ground beside it went as black as the smoke itself, and it seemed to lean on the wall
  muzzle: 0.4, // how much of the muzzle flashes the dust shows: a whole bank of it lit up at every shot
  inner: 0.5, // how much of the fire's light that wanders inside the smoke is seen
  hand: { from: 6.38, over: 0.14 }, // script seconds: the late front's bake has the whole smoke now (it comes in over this one until 6.37: handAt in tools/bake/front.cpp), so what lies under it can go without the ground showing through
  safe: { fire: 0.17, lamp: 0.2, rise: 0.6, shift: 0.14, pale: 0.85 }, // flashes reduced: a dim fire would turn deep red, so it burns yellower instead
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
    this.swell = {}; this.eye = null; // view.js hands in the exposure: { on, curve }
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

  /** With flashes reduced the fire comes up slowly and dimmer. */
  calm(s, safe) { return safe ? BIG.safe.fire * smooth(s / BIG.safe.rise) : 1; }

  /** What the baked fire asks of the two lamps at `s` seconds after the ignition: far (the burst lamp), near (the shared flash), where and how high they stand. */
  lamp(s, safe) {
    const L = fireLight(_l, this.bakes.hero, s + IGN), k = BIG.lamp * (1 + BIG.late * smooth((s - 0.9) / 1.5)) * (safe ? BIG.safe.lamp * smooth(s / BIG.safe.rise) : 1);
    L.far = k * (0.6 * L.east + 0.4 * L.side); L.near = k * 0.5 * L.side; L.tall = BIG.stand; L.x *= BIG.roam; L.z *= BIG.roam;
    return L;
  }

  /**
   * One swell, not two. What the ground gets depends on more than the fire's strength: the eye closes and opens, and the
   * late light is let through more. All of that together is worked out
   * once, as the brightness of the ground 6, 9 and 13 tiles away, and made to come up at once and then only fall, at
   * each of the three (a stretch that would rise again is levelled with what came before it). The answer is by how much
   * the lamps are turned.
   */
  steady(s, safe) {
    const key = `${safe ? 1 : 0}${this.eye && this.eye.on ? 1 : 0}`, dt = 1 / 120;
    let T = this.swell[key];
    if (!T) {
      const F = this.bakes.hero.frames, n = Math.ceil((F[F.length - 1].t - IGN) / dt) + 1, E = this.eye && this.eye.on ? this.eye.curve(this.bakes.hero, true, safe) : null, last = Math.round((safe ? 0.9 : 0.4) / dt);
      const raw = [6, 9, 13].map((r) => Float64Array.from({ length: n }, (_, i) => {
        const L = this.lamp(i * dt, safe), y = L.tall, d2 = r * r + y * y, d = Math.sqrt(d2);
        return (y / d) * (L.far * (1 - (d / 60) ** 4) ** 2 / d ** BURST.decay + L.near * (1 - d2 / 1600) ** 2 / (0.3 + d2)) * (E ? E[Math.min(E.length - 1, Math.round(((i * dt + BLAST.ignite) / BLAST.period) * (E.length - 1)))] : 1);
      }));
      let top = 1;
      for (let i = 1; i < last && i < n; i++) if (raw[1][i] > raw[1][top]) top = i;
      T = this.swell[key] = new Float32Array(n).fill(1);
      for (const R of raw) {
        // pool what rises after the top with what came before it (each block: sum, count)
        const blocks = [];
        for (let i = top; i < n; i++) { let a = R[i], c = 1; while (blocks.length && a / c > blocks[blocks.length - 1][0] / blocks[blocks.length - 1][1]) { const p = blocks.pop(); a += p[0]; c += p[1]; } blocks.push([a, c]); }
        let i = top; for (const [a, c] of blocks) for (let j = 0; j < c; j++, i++) if (R[i] > 1e-6) T[i] = Math.min(R === raw[0] ? 40 : T[i], a / c / R[i], 40);
      }
      const was = raw.map((R) => R[top] * T[top]);
      for (let i = top; i < n; i++) { raw.forEach((R, q) => { if (R[i] > 1e-6) T[i] = Math.min(T[i], was[q] / R[i]); }); raw.forEach((R, q) => { was[q] = R[i] * T[i]; }); }
      for (let j = 0; j < top; j++) T[j] = raw[1][j] > 1e-6 ? Math.min(40, (raw[1][top] * T[top] * (safe ? Math.min(1, raw[1][j] / raw[1][top]) : smooth((j * dt) / BIG.flare))) / raw[1][j]) : 1;
    }
    const x = s / dt, i = Math.min(T.length - 1, Math.floor(x)), j = Math.min(T.length - 1, i + 1);
    return T[i] + (T[j] - T[i]) * (x - i);
  }

  /** Beside the fire a searchlight or a muzzle flash is a weak lamp: how much of one standing at (x, y) is left to see (on top of the bright fire and the passing dust they would count as flashes of their own). */
  outshine(list, x, y) {
    let k = 1;
    for (const b of list.blasts) if (b.kind === 'thermo') { const s = b.age - IGN; if (s > 0) k = Math.min(k, 1 - BIG.drown * smooth((34 - Math.hypot(x - b.x, y - b.y)) / 18) * smooth(s / 0.15) * (1 - smooth((s - 1.1) / 1.7))); }
    return k;
  }

  /** The lamps: called while the light rig collects its lights (weapons.js). b: the blast in the draw list. */
  lights(rig, b, safe) {
    const a = b.age, s = a - IGN;
    if (a < 0.2) rig.flash(b.x, GROUND_Y + 0.6, b.y, 6, _c.setRGB(1, 0.8, 0.5), rig.spike(16 * (1 - a / 0.2)));
    // the burster keeps a faint pale light inside the fuel mist, so it can be seen spreading in the dark
    if (s < 0.09) rig.flash(b.x, GROUND_Y + 2.6, b.y, 13, _c.setRGB(1, 0.95, 0.88), 12 * smooth(a / 0.2) * (1 - smooth((s - 0.04) / 0.05)));
    if (!this.bakes || s <= 0) return;
    const L = this.lamp(s, safe);
    if (L.far + L.near < 0.02) return;
    heatColor(_c, Math.max(BIG.cool, L.heat) + (safe ? BIG.safe.shift : 0)).lerp(PALE, safe ? BIG.safe.pale : BIG.pale); // the lit smoke around the fire sends its light on, too: a little paler than the flame
    // toward the base and the ground around: what leaves the fire sideways; the lamp stands where the fire is
    const k = this.steady(s, safe);
    rig.burst(b.x + L.x, GROUND_Y + L.tall, b.y + L.z, 60, _c, k * L.far);
    rig.flash(b.x + L.x, GROUND_Y + L.tall, b.y + L.z, 40, _c, k * L.near, true);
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
        U.uSoot.value.set(BIG.soot[0], BIG.soot[1], BIG.soot[2]);
        const pale = K.pale + (K.late - K.pale) * smooth((u - K.from) / 1.2);
        U.uPale.value.set(BIG.dust[0] * pale, BIG.dust[1] * pale, BIG.dust[2] * pale);
        U.uOwn.value = view.rig.ownPick; U.uOwnK.value = K.own; U.uOthers.value = BIG.muzzle; U.uGrain.value = K.grain; U.uSpread.value = 0.6 / (2 * view.half.x);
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
      const C = this.hero[n++], U = C.U, front = u - BLAST.front.at;
      // the late front carries the smoke away round the base: from then on it is drawn with the front's own dust.
      // First the new picture covers the old one, then the old one goes: two half-clear layers would let the lit ground through
      const fade = 1 - smooth((u - BIG.hand.from) / BIG.hand.over);
      // the newest blast owns the embers; those of the last one lie on until the next ignition
      if (s > 0 && s < BLAST.period && !this.embers.mesh.visible) this.embers.show(b.x, b.y, s, _front.set(FAR_DIR.x, FAR_DIR.y, BLAST.front.x * FAR_DIR.x + BLAST.front.y * FAR_DIR.y + BLAST.front.speed * front, u > BLAST.far ? BLAST.front.speed : 0), safe ? 0.5 : 1);
      const pale = s > 0.1 ? BIG.dust : BIG.mist;
      U.uPale.value.set(pale[0], pale[1], pale[2]);
      U.uSoot.value.set(BIG.soot[0], BIG.soot[1], BIG.soot[2]);
      U.uOwn.value = view.rig.ownPick;
      U.uToe.value = BIG.toe[0] + (BIG.toe[1] - BIG.toe[0]) * smooth((s - 0.9) / 1.7);
      U.uInner.value = BIG.inner * smooth((s - 0.7) / 1.2);
      const gone = sinceFront(b.x, b.y, u); // seconds since the late front swept this place
      C.show(b.x, b.y, Math.min(a, end), { fade, gain: BIG.fire * this.calm(s, safe) * fireLight(_l, this.bakes.hero, a).even, shift: safe ? BIG.safe.shift : 0, dense: BIG.mistDense + (1 - BIG.mistDense) * smooth((s + 0.02) / 0.12) });
      this.any = this.any || C.mesh.visible;
      // its shade in the far light
      const f = F[C.at.a], B = f.balls, dim = (gone > 0 ? Math.exp(-gone * 1.2) : 1), drift = gone > 0 ? 9 * (1 - Math.exp(-gone / 0.6)) : 0;
      if (shared.uBallN.value === 0 && dim > 0.02) {
        const m = Math.min(MAX_BALL, B.length); let sum = 1e-6; for (const q of B) sum += q[4];
        const most = dim * Math.min(1, BIG.shade / sum);
        for (let j = 0; j < m; j++) { shared.uBallP.value[j].set(b.x + B[j][0] + FAR_DIR.x * drift, GROUND_Y + B[j][1], b.y + B[j][2] + FAR_DIR.y * drift, B[j][3]); shared.uBallK.value[j] = B[j][4] * most; }
        shared.uBallN.value = m;
      }
    }
  }
}
export { CLOUD_FRAME, TAU };
