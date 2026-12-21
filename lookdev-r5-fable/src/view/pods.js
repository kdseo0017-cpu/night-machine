// What the machine stands and moves on (round 5): corner track pods and anchoring jacks.
//
//   pod     a long, heavy twin-belt track unit under every convex corner of the hull's outline. Most of it hides
//           under the hull: about half a tile of thick bevelled plates shows past the side along its whole
//           length, and a little past the front or back. Nothing of it stands on the deck. The machine never
//           turns: for a sideways move the pods swivel in place (they follow machine.dir), the hull stays as it is.
//   plates  roll over the top of each pod while the machine travels and stop when it stops
//   jack    one hydraulic outrigger beside every pod: tucked under the hull while driving; while the machine
//           anchors it slides out, its foot presses the ground and its lamp goes from blinking amber to steady
//
// Everything is instanced: all pod bodies are one draw call, all plates one, all jacks one, all jack lamps one.
// Positions come from the draw list (machine.pods, machine.dir, machine.travel, machine.anchor).
import * as THREE from 'three';
import { Mesher, paint, tone } from './geo.js';
import { Batch } from './batch.js';
import { GROUND_Y, POD } from './dims.js';
import { P } from './props.js';

const _m = new THREE.Matrix4(), _base = new THREE.Matrix4(), _l = new THREE.Matrix4();
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), _e = new THREE.Euler();
const _c = new THREE.Color();

const L = POD.len, W = POD.wid, TOP = POD.top, BOTTOM = GROUND_Y + 0.02;
const SPINE = 0.2; // half width of the frame between the two belts
const EDGE = 0.02; // the belts stop this far short of the pod's side
const BELT_W = W / 2 - SPINE - EDGE, BELT_C = SPINE + BELT_W / 2; // width and centre of one belt
const ARC = 0.14; // the plates turn around the ends on this radius
const RUN = L / 2 - ARC - 0.03; // half length of the straight top run
const PLATE_Y = TOP - 0.115, LOOP = 4 * RUN + 2 * Math.PI * ARC, PLATES = 19, PITCH = LOOP / PLATES;
const COVER = 1.15; // length of the armoured cover over the middle of the belts
// Heavy machine paint (director, 2026-12-21: not yellow): gunmetal body, dark steel shoes with worn bars.
const GUN = paint('#34373d', 0.55, 0.6), GUN_TOP = paint('#474b52', 0.5, 0.6), GUN_EDGE = paint('#5d626a', 0.45, 0.65);
const SHOE = paint('#62676f', 0.5, 0.6), BAR = paint('#989fa8', 0.42, 0.65), BOLT = paint('#8d939b', 0.4, 0.7);
/** How far a pod slides in under the hull when it is tucked away (its k = 0). */
const TUCK_X = POD.side + 0.1, TUCK_Z = POD.end + 0.08;

/**
 * Jacks [test values]: how far along the hull's side from the corner (just past the pod), how far the arm slides
 * out, the foot's size, and how far the hull rises when the feet have taken the weight.
 */
export const JACK = { along: L - POD.end + 0.85, reach: 0.98, foot: 0.42, lift: 0.1 };

function podBody() {
  const b = new Mesher(), h = TOP - BOTTOM;
  // the frame between the belts, with a blunt nose at each end
  b.box(0, BOTTOM + (h - 0.02) / 2, 0, SPINE * 2, h - 0.02, L - 0.2, GUN, { bevel: 0.035, top: GUN_TOP });
  for (const s of [-1, 1]) {
    b.box(0, BOTTOM + h / 2, s * (L / 2 - 0.09), SPINE * 2 + 0.1, h, 0.18, GUN, { bevel: 0.04, top: GUN_EDGE });
    b.cyl(0, TOP - 0.004, s * (L / 2 - 0.36), 0.085, 0.03, 8, BOLT); // a bolt head on the nose
    // the belt's dark core and the wheels at both ends
    b.box(s * BELT_C, BOTTOM + 0.1, 0, BELT_W - 0.04, 0.17, L - 0.4, P.black, { bevel: 0 });
    for (const e of [-1, 1]) b.cyl(s * BELT_C, PLATE_Y - ARC, e * RUN, ARC - 0.045, BELT_W + 0.02, 10, P.iron, { axis: 'x' });
  }
  // a thick armoured cover over the middle of both belts: the plates roll out from under it at both ends
  b.box(0, TOP - 0.04, 0, W + 0.06, 0.1, COVER, GUN, { bevel: 0.05, top: GUN_TOP });
  for (const e of [-1, 1]) b.box(0, TOP - 0.035, e * (COVER / 2 - 0.07), W + 0.08, 0.1, 0.1, GUN_EDGE, { bevel: 0.025 });
  for (const s of [-1, 1]) for (const e of [-1, 1]) b.cyl(s * BELT_C, TOP + 0.012, e * 0.24, 0.075, 0.022, 8, BOLT, { top: tone(BOLT, 1.1) });
  return b.geometry();
}

function podPlate() {
  // one link of both belts: two wide, thick steel shoes, each with a raised bar across it
  const b = new Mesher();
  for (const s of [-1, 1]) {
    b.box(s * BELT_C, 0, 0, BELT_W, 0.1, PITCH - 0.045, SHOE, { bevel: 0.035, bottom: true });
    b.box(s * BELT_C, 0.055, 0, BELT_W - 0.08, 0.045, 0.14, BAR, { bevel: 0.02 });
  }
  return b.geometry();
}

function jackGeo() {
  // Faces +x (out from the hull); the origin is where the arm's head stands when fully out.
  const b = new Mesher(), y = -0.14;
  b.box(-0.52, y, 0, 1.04, 0.18, 0.36, GUN, { bevel: 0.04, top: GUN_TOP }); // the outer arm
  for (const x of [-0.34, -0.52]) b.box(x, y + 0.095, 0, 0.09, 0.03, 0.26, P.orange, { bevel: 0.01 }); // hazard marks on it
  b.cyl(0, y + 0.02, 0, 0.21, 0.22, 10, GUN_TOP, { top: GUN_EDGE }); // the cylinder head over the foot
  b.cyl(0, y + 0.14, 0, 0.1, 0.04, 8, BOLT);
  return b.geometry();
}

function jackFoot() {
  // the pad that goes down on the ground: a wide eight-sided steel shoe with a raised middle, on a polished rod
  const b = new Mesher();
  b.cyl(0, 0.03, 0, JACK.foot, 0.06, 8, P.steelD, { turn: Math.PI / 8, smooth: false, top: tone(P.steelD, 1.15), bevel: 0.02 });
  b.cyl(0, 0.05, 0, JACK.foot * 0.74, 0.1, 8, P.steel, { turn: Math.PI / 8, smooth: false, top: tone(P.steel, 1.12), bevel: 0.025 });
  b.cyl(0, 0.17, 0, 0.07, 0.2, 8, P.steelL);
  return b.geometry();
}

function jackLamp() {
  const b = new Mesher(), w = paint([1, 1, 1]);
  b.box(-0.78, -0.04, 0, 0.12, 0.02, 0.12, w, { bevel: 0 });
  return b.geometry({ colors: false, mat: false, normals: false });
}

/** World matrix from position and yaw, then pitch about the local x axis. */
function mat(out, x, y, z, yaw, pitch = 0) {
  _e.set(pitch, yaw, 0, 'YXZ');
  return out.compose(_p.set(x, y, z), _q.setFromEuler(_e), _s);
}

const smooth = (v) => { const t = v < 0 ? 0 : v > 1 ? 1 : v; return t * t * (3 - 2 * t); };
const AMBER = new THREE.Color().setRGB(1.0, 0.55, 0.1), LOCKED = new THREE.Color().setRGB(0.55, 1.0, 0.7);

/** The phases of anchoring, from the anchor progress a (0..1): arms out, feet down, weight taken. */
export const jackOut = (a) => smooth((a - 0.05) / 0.4);
export const jackDown = (a) => smooth((a - 0.45) / 0.3);
export const JACK_LANDS = 0.75; // the feet touch the ground at this progress
export const hullLift = (a) => JACK.lift * smooth((a - JACK_LANDS) / 0.2);
/** Where the foot of a pod's jack stands (x across the hull's side, z along it). */
export const jackX = (p, out) => p.x + p.sx * (JACK.reach * out - 0.2);
export const jackZ = (p) => p.y - p.sy * JACK.along;

export class Pods {
  constructor(scene, mats) {
    this.body = new Batch(scene, 'podBody', podBody(), mats.solid, 8, { cast: true });
    this.plate = new Batch(scene, 'podPlate', podPlate(), mats.solid, 128);
    this.jack = new Batch(scene, 'jack', jackGeo(), mats.solid, 8, { cast: true });
    this.foot = new Batch(scene, 'jackFoot', jackFoot(), mats.solid, 8, { cast: true });
    this.lamp = new Batch(scene, 'jackLamp', jackLamp(), mats.unlit, 8, { receive: false, order: 3 });
    this.podsRef = null;
    this.yaw = 1e9;
    this.sliding = false;
    this.lift = 0; // how far the hull stands above its driving height (the view lowers the ground by this much)
  }

  /** The draw list's machine: { pods: [{ x, y, sx, sy, cx, cy, k? }], dir, travel, anchor (0..1) } */
  sync(list) {
    const M = list.machine, pods = M.pods, yaw = Math.atan2(-M.dir.x, -M.dir.y);
    // k: 1 = in place (the default), 0 = tucked in under the hull; it only moves while a module is being attached
    let sliding = false;
    for (const p of pods) { const k = p.k ?? 1; if (k > 0 && k < 1) sliding = true; }
    const moved = pods !== this.podsRef || yaw !== this.yaw || sliding || this.sliding;
    this.sliding = sliding;
    if (moved) {
      this.podsRef = pods; this.yaw = yaw;
      this.body.begin();
      for (const p of pods) { if (p.gone) continue; const k = p.k ?? 1; this.body.put(mat(_m, p.cx - p.sx * TUCK_X * (1 - k), 0, p.cy - p.sy * TUCK_Z * (1 - k), yaw)); }
      this.body.end();
      this.plate.key = this.jack.key = null;
    }
    // plates: evenly spaced along the loop; the top run moves toward the travel direction
    if (!this.plate.same(M.travel)) {
      this.plate.begin();
      const shift = ((M.travel % PITCH) + PITCH) % PITCH;
      for (const p of pods) {
        if (p.gone) continue;
        const k = p.k ?? 1;
        mat(_base, p.cx - p.sx * TUCK_X * (1 - k), 0, p.cy - p.sy * TUCK_Z * (1 - k), yaw);
        for (let i = 0; i < PLATES; i++) {
          const s = i * PITCH + shift;
          let y, z, pitch;
          if (s < 2 * RUN) { y = PLATE_Y; z = RUN - s; pitch = 0; } // the top run, rear to front
          else if (s < 2 * RUN + Math.PI * ARC * 0.5) { const a = (s - 2 * RUN) / ARC; y = PLATE_Y - ARC + Math.cos(a) * ARC; z = -RUN - Math.sin(a) * ARC; pitch = a; } // over the front wheel
          else if (s > LOOP - Math.PI * ARC * 0.5) { const a = (LOOP - s) / ARC; y = PLATE_Y - ARC + Math.cos(a) * ARC; z = RUN + Math.sin(a) * ARC; pitch = -a; } // coming up over the rear wheel
          else continue; // underneath
          this.plate.put(_m.multiplyMatrices(_base, mat(_l, 0, y, z, 0, pitch)));
        }
      }
      this.plate.end();
    }
    // jacks: out and down while the machine anchors (a pod that is tucked in keeps its jack in)
    const a = M.anchor;
    this.lift = hullLift(a);
    const sameJacks = this.jack.same(a);
    if (moved || !sameJacks) {
      this.jack.begin(); this.foot.begin();
      for (const p of pods) {
        if (p.gone) continue; // swallowed by a new module: only its rut is left
        const ap = a * (p.k ?? 1), jx = jackX(p, jackOut(ap)), jz = jackZ(p);
        this.jack.put(mat(_m, jx, 0, jz, p.sx > 0 ? 0 : Math.PI));
        // the foot hangs under the arm's head and comes down on the ground (which the view lowers by the lift)
        this.foot.put(mat(_m, jx, -0.27 + (GROUND_Y + 0.01 + 0.27) * jackDown(ap) - this.lift, jz, 0));
      }
      this.jack.end(); this.foot.end();
    }
    // lamps: dark while driving, blinking amber while the jacks move, steady once the machine is anchored
    this.lamp.begin();
    if (a > 0.001) {
      for (const p of pods) {
        const ap = a * (p.k ?? 1);
        if (ap <= 0.001) continue;
        _c.copy(ap < 1 ? AMBER : LOCKED).multiplyScalar(ap < 1 ? (Math.sin(list.time * 10) > 0 ? 3.2 : 0.25) : 1.6);
        this.lamp.put(mat(_m, jackX(p, jackOut(ap)), 0, jackZ(p), p.sx > 0 ? 0 : Math.PI), _c);
      }
    }
    this.lamp.end();
    // the pods stay on the ground when the hull rises
    this.body.mesh.position.y = this.plate.mesh.position.y = -this.lift;
  }
}
