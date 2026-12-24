/**
 * What the machine stands and moves on: corner track pods and anchoring jacks.
 *
 *   pod     a long, heavy twin-belt track unit under every corner of the hull. Most of it hides under the hull: about
 *           half a tile of thick plates shows past the side, and a little past the front or back
 *   plates  roll over the top of each pod while the machine travels
 *   jack    one hydraulic outrigger beside every pod: tucked under the hull while driving; while the machine anchors it
 *           slides out, its foot presses the ground, and its lamp goes from blinking amber to steady
 *
 * The machine drives any way and never turns: the pods under it swivel to the way it goes.
 */
import * as THREE from 'three';
import { GROUND_Y, POD } from './dims';
import { Batch } from './gl/batch';
import { Mesher, paint, tone } from './gl/geo';
import { materials } from './gl/materials';
import type { Hull } from './hull';
import { P } from './kit/parts';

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
/**
 * Jacks: how far along the hull's side from the corner (just past the pod), how far the arm slides
 * out, the foot's size, and how far the hull rises when the feet have taken the weight.
 */
export const JACK = { along: L - POD.end + 0.85, reach: 0.98, foot: 0.42, lift: 0.1 };

/** Parts of the deck there is room for. */
const MODULES = 4;

function podBody(): THREE.BufferGeometry {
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

function podPlate(): THREE.BufferGeometry {
  // one link of both belts: two wide, thick steel shoes, each with a raised bar across it
  const b = new Mesher();
  for (const s of [-1, 1]) {
    b.box(s * BELT_C, 0, 0, BELT_W, 0.1, PITCH - 0.045, SHOE, { bevel: 0.035, bottom: true });
    b.box(s * BELT_C, 0.055, 0, BELT_W - 0.08, 0.045, 0.14, BAR, { bevel: 0.02 });
  }
  return b.geometry();
}

function jackGeo(): THREE.BufferGeometry {
  // Faces +x (out from the hull); the origin is where the arm's head stands when fully out.
  const b = new Mesher(), y = -0.14;
  b.box(-0.52, y, 0, 1.04, 0.18, 0.36, GUN, { bevel: 0.04, top: GUN_TOP }); // the outer arm
  for (const x of [-0.34, -0.52]) b.box(x, y + 0.095, 0, 0.09, 0.03, 0.26, P.orange, { bevel: 0.01 }); // hazard marks on it
  b.cyl(0, y + 0.02, 0, 0.21, 0.22, 10, GUN_TOP, { top: GUN_EDGE }); // the cylinder head over the foot
  b.cyl(0, y + 0.14, 0, 0.1, 0.04, 8, BOLT);
  return b.geometry();
}

function jackFoot(): THREE.BufferGeometry {
  // the pad that goes down on the ground: a wide eight-sided steel shoe with a raised middle, on a polished rod
  const b = new Mesher();
  b.cyl(0, 0.03, 0, JACK.foot, 0.06, 8, P.steelD, { turn: Math.PI / 8, smooth: false, top: tone(P.steelD, 1.15), bevel: 0.02 });
  b.cyl(0, 0.05, 0, JACK.foot * 0.74, 0.1, 8, P.steel, { turn: Math.PI / 8, smooth: false, top: tone(P.steel, 1.12), bevel: 0.025 });
  b.cyl(0, 0.17, 0, 0.07, 0.2, 8, P.steelL);
  return b.geometry();
}

function jackLamp(): THREE.BufferGeometry {
  const b = new Mesher(), w = paint([1, 1, 1]);
  b.box(-0.78, -0.04, 0, 0.12, 0.02, 0.12, w, { bevel: 0 });
  return b.geometry();
}

/** World matrix from position and yaw, then pitch about the local x axis. */
function mat(out: THREE.Matrix4, x: number, y: number, z: number, yaw: number, pitch = 0): THREE.Matrix4 {
  _e.set(pitch, yaw, 0, 'YXZ');
  return out.compose(_p.set(x, y, z), _q.setFromEuler(_e), _s);
}

const smooth = (v: number): number => {
  const t = v < 0 ? 0 : v > 1 ? 1 : v;
  return t * t * (3 - 2 * t);
};
const AMBER = new THREE.Color().setRGB(1, 0.55, 0.1);
const LOCKED = new THREE.Color().setRGB(0.55, 1, 0.7);

/** The phases of anchoring, from its progress (0 to 1): arms out, feet down, weight taken. */
const jackOut = (a: number): number => smooth((a - 0.05) / 0.4);
const jackDown = (a: number): number => smooth((a - 0.45) / 0.3);
/** When the feet touch the ground. */
export const LANDS = 0.75;
export const hullLift = (a: number): number => JACK.lift * smooth((a - LANDS) / 0.2);

/** How fast the pods swivel to another way, radians a second of the game. [Claude, for testing] */
const SWIVEL = 1.9;

interface Pod {
  /** Its middle now, and which way is out from the hull. */
  x: number;
  z: number;
  front: number;
  side: number;
  /** The corner of the hull it stands under, and whether a jack has room beside it. */
  cx: number;
  cz: number;
  braced: boolean;
  /** Another part of the deck goes on before it, and has a pod of its own there. */
  joint: boolean;
}

export class Pods {
  private readonly body: Batch;
  private readonly plate: Batch;
  private readonly jack: Batch;
  private readonly foot: Batch;
  private readonly lamp: Batch;
  private readonly geometries: THREE.BufferGeometry[];
  pods: Pod[] = [];
  /** Where the pods point, from +x toward +y; one end is as good as the other. */
  private angle = 0;
  /** Tiles their belts have run. */
  private rolled = 0;

  constructor(scene: THREE.Scene) {
    const { solid, glow } = materials();
    this.geometries = [podBody(), podPlate(), jackGeo(), jackFoot(), jackLamp()];
    const [body, plate, jack, foot, lamp] = this.geometries as [THREE.BufferGeometry, THREE.BufferGeometry, THREE.BufferGeometry, THREE.BufferGeometry, THREE.BufferGeometry];
    this.body = new Batch(scene, 'podBody', body, solid, 4 * MODULES, { cast: true });
    this.plate = new Batch(scene, 'podPlate', plate, solid, 4 * MODULES * PLATES);
    this.jack = new Batch(scene, 'jack', jack, solid, 4 * MODULES, { cast: true });
    this.foot = new Batch(scene, 'jackFoot', foot, solid, 4 * MODULES, { cast: true });
    this.lamp = new Batch(scene, 'jackLamp', lamp, glow, 4 * MODULES, { receive: false, order: 3 });
  }

  /** Four pods and four jacks for each part of the deck; what would stand under the next part is left out. */
  layout(hull: Hull): void {
    const { size, parts, has } = hull;
    this.pods = [];
    for (const p of parts) for (const front of [1, -1]) for (const side of [-1, 1]) {
      const cx = front > 0 ? p.x + size : p.x;
      const cz = side > 0 ? p.y + size : p.y;
      const [tx, tz] = [front > 0 ? cx - 1 : cx, side > 0 ? cz : cz - 1];
      if (has(tx, tz)) continue;
      // Where another part goes on, its own pod stands there: they leave each other room.
      const joint = has(tx + front, side > 0 ? cz - 1 : cz) || has(tx + front, tz);
      const braced = !has(Math.floor(cx - front * JACK.along), tz);
      this.pods.push({ cx, cz, front, side, braced, joint, x: 0, z: 0 });
    }
    this.place();
  }

  /** Under its corner, however it is turned: as much of it shows past the hull lengthways and sideways as `POD` says. */
  private place(): void {
    const [c, s] = [Math.abs(Math.cos(this.angle)), Math.abs(Math.sin(this.angle))];
    const past = (along: number): number => POD.side + (POD.end - POD.side) * along * along;
    const half = (along: number, across: number): number => (along * L + across * W) / 2;
    for (const p of this.pods) {
      p.x = p.cx + p.front * ((p.joint ? -0.06 : past(c)) - half(c, s));
      p.z = p.cz + p.side * (past(s) - half(s, c));
    }
  }

  /** Swivels them toward the way `course` by as much as they do in `dt` seconds. True = they have moved. */
  swivel(course: { dx: number; dy: number }, dt: number): boolean {
    const left = Math.atan2(course.dy, course.dx) - this.angle;
    // Half a turn brings the same pod back.
    const by = left - Math.PI * Math.round(left / Math.PI);
    if (Math.abs(by) < 1e-4) return false;
    this.angle += Math.max(-SWIVEL * dt, Math.min(SWIVEL * dt, by));
    this.place();
    return dt > 0;
  }

  /** The belts run by what the machine drives, forward or backward. */
  roll(passed: { x: number; y: number }): void {
    this.rolled += passed.x * Math.cos(this.angle) + passed.y * Math.sin(this.angle);
  }

  /** Where the feet of the jacks stand once they are out. */
  get feet(): { x: number; y: number }[] {
    return this.pods.filter((p) => p.braced).map((p) => ({ x: p.cx - p.front * JACK.along, y: p.cz + p.side * (JACK.reach - 0.2) }));
  }

  /** `anchor` = 0 folded away to 1 holding. */
  update(anchor: number, time: number): void {
    const { body, plate, jack, foot, lamp } = this;
    const lift = hullLift(anchor);
    // The pod's own long axis is z.
    const yaw = Math.atan2(-Math.cos(this.angle), -Math.sin(this.angle));
    for (const b of [body, plate, jack, foot, lamp]) b.begin();
    const shift = ((this.rolled % PITCH) + PITCH) % PITCH;
    for (const p of this.pods) {
      mat(_base, p.x, -lift, p.z, yaw);
      body.put(_base);
      for (let i = 0; i < PLATES; i++) {
        const s = i * PITCH + shift;
        let y = PLATE_Y;
        let z = RUN - s;
        let pitch = 0;
        if (s >= 2 * RUN) {
          if (s < 2 * RUN + Math.PI * ARC * 0.5) {
            pitch = (s - 2 * RUN) / ARC;
            y = PLATE_Y - ARC + Math.cos(pitch) * ARC;
            z = -RUN - Math.sin(pitch) * ARC;
          } else if (s > LOOP - Math.PI * ARC * 0.5) {
            pitch = -(LOOP - s) / ARC;
            y = PLATE_Y - ARC + Math.cos(pitch) * ARC;
            z = RUN - Math.sin(pitch) * ARC;
          } else continue;
        }
        plate.put(_m.multiplyMatrices(_base, mat(_l, 0, y, z, 0, pitch)));
      }
      if (!p.braced) continue;
      // The jack stands beside the hull's long side, just behind or before the pod.
      const jx = p.cx - p.front * JACK.along;
      const jz = p.cz + p.side * (JACK.reach * jackOut(anchor) - 0.2);
      const out = p.side > 0 ? -Math.PI / 2 : Math.PI / 2;
      jack.put(mat(_m, jx, 0, jz, out));
      foot.put(mat(_m, jx, -0.27 + (GROUND_Y + 0.01 + 0.27) * jackDown(anchor) - lift, jz, 0));
      if (anchor > 0.001) lamp.put(mat(_m, jx, 0, jz, out), _c.copy(anchor < 1 ? AMBER : LOCKED).multiplyScalar(anchor < 1 ? (Math.sin(time * 10) > 0 ? 3.2 : 0.25) : 1.6));
    }
    for (const b of [body, plate, jack, foot, lamp]) b.end();
  }

  dispose(): void {
    for (const b of [this.body, this.plate, this.jack, this.foot, this.lamp]) b.dispose();
    for (const g of this.geometries) g.dispose();
  }
}
