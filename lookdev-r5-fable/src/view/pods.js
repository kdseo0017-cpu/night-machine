// What the machine stands and moves on (round 5): corner track pods and anchoring jacks.
//
//   pod     a chunky twin-belt track unit under every convex corner of the hull's outline. Its body hides under
//           the hull; about half a tile of thick bevelled plates shows past the side and a little past the front
//           or back. Nothing of it stands on the deck. The machine never turns: for a sideways move the pods
//           swivel in place (they follow machine.dir), the hull stays as it is.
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
const SPINE = 0.16; // half width of the frame between the two belts
const EDGE = 0.02; // the belts stop this far short of the pod's side
const BELT_W = W / 2 - SPINE - EDGE, BELT_C = SPINE + BELT_W / 2; // width and centre of one belt
const ARC = 0.125; // the plates turn around the ends on this radius
const RUN = L / 2 - ARC - 0.03; // half length of the straight top run
const PLATE_Y = TOP - 0.1, LOOP = 4 * RUN + 2 * Math.PI * ARC, PLATES = 12, PITCH = LOOP / PLATES;
const FENDER = 0.52; // length of the yellow mudguard that ties the pod to the hull's side

/** Jacks [test values]: how far along the hull's side from the corner, how far the arm slides out, the foot's size. */
export const JACK = { along: 2.75, reach: 0.82, foot: 0.3, lift: 0.06 };

function podBody() {
  const b = new Mesher(), h = TOP - BOTTOM;
  // the frame between the belts, with a blunt steel nose at each end
  b.box(0, BOTTOM + (h - 0.02) / 2, 0, SPINE * 2, h - 0.02, L - 0.16, P.yellow, { bevel: 0.035 });
  for (const s of [-1, 1]) {
    b.box(0, BOTTOM + h / 2, s * (L / 2 - 0.07), SPINE * 2 + 0.06, h, 0.14, P.steelD, { bevel: 0.03 });
    b.cyl(0, TOP - 0.004, s * (L / 2 - 0.3), 0.07, 0.03, 8, P.steelL); // a bolt head on the nose
    // the belt's dark core and the wheels at both ends
    b.box(s * BELT_C, BOTTOM + 0.1, 0, BELT_W - 0.04, 0.17, L - 0.36, P.black, { bevel: 0 });
    for (const e of [-1, 1]) b.cyl(s * BELT_C, PLATE_Y - ARC, e * RUN, ARC - 0.04, BELT_W + 0.02, 10, P.iron, { axis: 'x' });
  }
  // a thick yellow mudguard over the middle of both belts: the plates roll out from under it at both ends
  b.box(0, TOP - 0.03, 0, W + 0.06, 0.08, FENDER, P.yellow, { bevel: 0.04 });
  for (const e of [-1, 1]) b.box(0, TOP - 0.028, e * (FENDER / 2 - 0.05), W + 0.07, 0.08, 0.07, P.steelD, { bevel: 0.02 });
  for (const s of [-1, 1]) b.cyl(s * BELT_C, TOP + 0.012, 0, 0.08, 0.02, 8, P.steelL, { top: tone(P.steelL, 1.1) });
  return b.geometry();
}

function podPlate() {
  // one link of both belts: two wide, thick steel shoes, each with a raised bar across it
  const b = new Mesher(), c = paint('#666c74', 0.45, 0.5);
  for (const s of [-1, 1]) {
    b.box(s * BELT_C, 0, 0, BELT_W, 0.08, PITCH - 0.04, c, { bevel: 0.03, bottom: true });
    b.box(s * BELT_C, 0.045, 0, BELT_W - 0.07, 0.04, 0.12, tone(c, 1.4), { bevel: 0.018 });
  }
  return b.geometry();
}

function jackGeo() {
  // Faces +x (out from the hull); the origin is where the arm leaves the hull's side when fully out.
  const b = new Mesher(), y = -0.14;
  b.box(-0.45, y, 0, 0.9, 0.16, 0.26, P.steelD, { bevel: 0.03 }); // the outer arm
  b.box(-0.2, y + 0.085, 0, 0.36, 0.03, 0.12, P.yellow, { bevel: 0.01 }); // a hazard stripe on it
  b.cyl(0, y + 0.02, 0, 0.17, 0.2, 10, P.yellow, { top: tone(P.yellow, 0.85) }); // the cylinder head over the foot
  b.cyl(0, y + 0.13, 0, 0.09, 0.04, 8, P.steelL);
  return b.geometry();
}

function jackFoot() {
  // the pad that goes down on the ground: an eight-sided steel shoe on a short polished rod
  const b = new Mesher();
  b.cyl(0, 0.035, 0, JACK.foot, 0.07, 8, P.steel, { turn: Math.PI / 8, smooth: false, top: tone(P.steel, 1.1), bevel: 0.02 });
  b.cyl(0, 0.13, 0, 0.07, 0.2, 8, P.steelL);
  return b.geometry();
}

function jackLamp() {
  const b = new Mesher(), w = paint([1, 1, 1]);
  b.box(-0.47, -0.045, 0, 0.1, 0.02, 0.1, w, { bevel: 0 });
  return b.geometry({ colors: false, mat: false, normals: false });
}

/** World matrix from position and yaw, then pitch about the local x axis. */
function mat(out, x, y, z, yaw, pitch = 0) {
  _e.set(pitch, yaw, 0, 'YXZ');
  return out.compose(_p.set(x, y, z), _q.setFromEuler(_e), _s);
}

const AMBER = new THREE.Color().setRGB(1.0, 0.55, 0.1), LOCKED = new THREE.Color().setRGB(0.55, 1.0, 0.7);

export class Pods {
  constructor(scene, mats) {
    this.body = new Batch(scene, 'podBody', podBody(), mats.solid, 8, { cast: true });
    this.plate = new Batch(scene, 'podPlate', podPlate(), mats.solid, 96);
    this.jack = new Batch(scene, 'jack', jackGeo(), mats.solid, 8, { cast: true });
    this.foot = new Batch(scene, 'jackFoot', jackFoot(), mats.solid, 8, { cast: true });
    this.lamp = new Batch(scene, 'jackLamp', jackLamp(), mats.unlit, 8, { receive: false, order: 3 });
    this.podsRef = null;
    this.yaw = 1e9;
    this.feet = []; // where the feet stand (for the dust they raise): filled in sync, reused
  }

  /** The draw list's machine: { pods: [{ x, y, sx, sy, cx, cy }], dir, travel, anchor (0..1) } */
  sync(list) {
    const M = list.machine, pods = M.pods, yaw = Math.atan2(-M.dir.x, -M.dir.y);
    const moved = pods !== this.podsRef || yaw !== this.yaw;
    if (moved) {
      this.podsRef = pods; this.yaw = yaw;
      this.body.begin();
      for (const p of pods) this.body.put(mat(_m, p.cx, 0, p.cy, yaw));
      this.body.end();
      this.plate.key = this.jack.key = null;
    }
    // plates: evenly spaced along the loop; the top run moves toward the travel direction
    if (!this.plate.same(M.travel)) {
      this.plate.begin();
      const shift = ((M.travel % PITCH) + PITCH) % PITCH;
      for (const p of pods) {
        mat(_base, p.cx, 0, p.cy, yaw);
        for (let k = 0; k < PLATES; k++) {
          const s = k * PITCH + shift;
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
    // jacks: out and down while the machine anchors
    const a = M.anchor;
    if (!this.jack.same(a)) {
      const out = smooth((a - 0.05) / 0.4), down = smooth((a - 0.45) / 0.3);
      this.jack.begin(); this.foot.begin();
      this.feet.length = 0;
      for (const p of pods) {
        // on the hull's side face, a little way in from the corner; the arm slides out sideways
        const jx = p.x + p.sx * (JACK.reach * out - 0.06), jz = p.y - p.sy * JACK.along;
        this.jack.put(mat(_m, jx, 0, jz, p.sx > 0 ? 0 : Math.PI));
        this.foot.put(mat(_m, jx, -0.24 + (GROUND_Y + 0.01 + 0.24) * down, jz, 0));
        this.feet.push(jx, jz);
      }
      this.jack.end(); this.foot.end();
    }
    // lamps: dark while driving, blinking amber while the jacks move, steady once the machine is anchored
    this.lamp.begin();
    if (a > 0.001) {
      const blink = a < 1 ? (Math.sin(list.time * 10) > 0 ? 3.2 : 0.25) : 1.6;
      _c.copy(a < 1 ? AMBER : LOCKED).multiplyScalar(blink);
      const out = smooth((a - 0.05) / 0.4);
      for (const p of pods) this.lamp.put(mat(_m, p.x + p.sx * (JACK.reach * out - 0.06), 0, p.y - p.sy * JACK.along, p.sx > 0 ? 0 : Math.PI), _c);
    }
    this.lamp.end();
  }
}

const smooth = (v) => { const t = v < 0 ? 0 : v > 1 ? 1 : v; return t * t * (3 - 2 * t); };
