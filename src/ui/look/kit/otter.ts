/**
 * An otter, about a tile tall, in two outfits: overalls for work, and combat gear with a helmet, a pack and a rifle.
 * The scarf tells who it is. It carries, hammers, aims, lies in bed and falls.
 */
import * as THREE from 'three';
import { Mesher, paint, tone } from '../gl/geo';
import { BLANK, group, part, solid, WHITE } from './parts';
import type { KitModule } from './types';

const FUR = paint('#8c5c38', 0.85);
const FUR_D = paint('#5e3b24', 0.85);
const CREAM = paint('#e0c095', 0.85);
const NOSE = paint('#1c1512', 0.5);
const DENIM = paint('#3f80ca', 0.8);
const DENIM_D = paint('#2f62a0', 0.8);
const BRASS = paint('#e0b040', 0.4, 0.5);
const ARMOR = paint('#62803f', 0.55);
const ARMOR_D = paint('#45592f', 0.6);
export const HELMET = paint('#7f9d50', 0.42);
const STRIPE = paint('#f4e6a4', 0.5);
const GUN = paint('#26282c', 0.4, 0.5);
const GUN_L = paint('#5a5f66', 0.35, 0.6);
const STOCK = paint('#8a5a34', 0.7);

/** Its size against the plan it is drawn to. */
const SIZE = 1.22;

export function rifle(m: Mesher): void {
  m.box(0.06, 0, 0, 0.36, 0.06, 0.055, GUN, { bottom: true });
  m.cyl(0.34, 0.005, 0, 0.018, 0.24, 6, GUN_L, { axis: 'x' });
  m.box(-0.17, -0.012, 0, 0.14, 0.075, 0.05, STOCK, { bottom: true });
  m.box(0.1, 0.042, 0, 0.1, 0.03, 0.035, GUN_L);
}

function body(m: Mesher, geared: boolean): void {
  // Hunched: the back shows behind the head when seen from above.
  m.ball(-0.06, 0.3, 0, 0.2, 0.25, 0.175, FUR, {
    seg: 12,
    rings: 7,
    paintFn: (nx, ny, nz) => {
      if (geared) return Math.abs(nz) > 0.8 ? ARMOR_D : ny > 0.55 ? ARMOR : ARMOR_D;
      if (nx > 0.55 && ny < 0.6) return CREAM;
      if (Math.abs(nz) > 0.72) return FUR;
      return ny > 0.2 ? DENIM : DENIM_D;
    },
  });
  if (geared) {
    for (const s of [-1, 1]) m.box(-0.02, 0.5, s * 0.15, 0.18, 0.07, 0.11, ARMOR);
    m.box(-0.2, 0.4, 0, 0.13, 0.22, 0.24, ARMOR_D);
    m.box(-0.2, 0.516, 0, 0.07, 0.012, 0.19, STRIPE, { bevel: 0 });
  } else {
    for (const s of [-1, 1]) {
      m.box(-0.08, 0.548, s * 0.07, 0.22, 0.025, 0.055, DENIM_D);
      m.box(0.03, 0.545, s * 0.07, 0.04, 0.03, 0.06, BRASS);
    }
    m.box(-0.2, 0.4, 0, 0.07, 0.11, 0.15, DENIM_D);
  }
  for (const s of [-1, 1]) m.ball(0.1, 0.03, s * 0.09, 0.08, 0.03, 0.05, FUR_D, { seg: 6, rings: 3 });
}

function head(m: Mesher, helmet: boolean): void {
  const top = tone(FUR, 1.12);
  m.ball(0, 0, 0, 0.155, 0.13, 0.145, FUR, { seg: 12, rings: 7, paintFn: (nx, ny) => (nx > 0.5 && ny < 0.5 ? CREAM : ny > 0.6 ? top : FUR) });
  m.ball(0.125, -0.005, 0, 0.085, 0.07, 0.085, CREAM, { seg: 8, rings: 5 });
  m.ball(0.2, 0.015, 0, 0.03, 0.026, 0.035, NOSE, { seg: 6, rings: 4 });
  if (helmet) {
    const dark = tone(HELMET, 0.72);
    m.ball(-0.03, 0.035, 0, 0.18, 0.125, 0.17, HELMET, { seg: 12, rings: 5, half: true, paintFn: (nx, ny, nz) => (Math.abs(nz) < 0.16 && nx < 0.75 ? STRIPE : ny > 0.5 ? HELMET : dark) });
    m.cyl(-0.03, 0.035, 0, 0.19, 0.03, 12, tone(HELMET, 0.6), { cap: false });
    m.box(0.13, 0.1, 0, 0.05, 0.04, 0.12, ARMOR_D);
  } else for (const s of [-1, 1]) m.ball(-0.05, 0.1, s * 0.115, 0.045, 0.04, 0.035, FUR_D, { seg: 6, rings: 4 });
}

const arm = (name: string, geared: boolean): THREE.Mesh =>
  solid(name, (m) => {
    m.cyl(0.1, 0, 0, 0.05, 0.2, 8, geared ? ARMOR : FUR, { axis: 'x', r2: 0.042, cap: false });
    m.ball(0.21, 0, 0, 0.05, 0.045, 0.05, FUR_D, { seg: 6, rings: 4 });
  }, false);

const named = (name: string, ...parts: THREE.Object3D[]): THREE.Group => {
  const g = group(...parts);
  g.name = name;
  return g;
};

const HEAD = { x: 0.1, y: 0.57 };
const UP = new THREE.Vector3(0, 1, 0);
/** On its back, the head toward +x and the face up. */
const ON_BACK = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 1, 0).normalize(), Math.PI);
const FALLEN = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.5, 0, -1.35, 'YXZ'));

export const otter: KitModule = {
  height: 0.85,
  build() {
    const scarf = solid('scarf', (m) => {
      m.cyl(0.02, 0.475, 0, 0.185, 0.085, 12, BLANK, { r2: 0.15 });
      m.at(-0.17, 0.47, 0.05, 0.25, () => m.box(-0.08, 0, 0, 0.24, 0.03, 0.09, BLANK, { bottom: true, bevel: 0.01 }), 0, 0.35);
    }, false);
    scarf.userData.tint = new THREE.Color();
    const blanket = solid('blanket', (m) => m.ball(0, 0, 0, 0.32, 0.16, 0.3, BLANK, { seg: 12, rings: 6, half: true }), false);
    blanket.userData.tint = new THREE.Color();
    blanket.position.set(0.2, 0, 0);
    const tool = named(
      'tool',
      solid('hammer', (m) => {
        m.box(0, 0.09, 0, 0.035, 0.3, 0.035, STOCK, { bottom: true });
        m.box(0.02, 0.25, 0, 0.17, 0.09, 0.09, GUN_L, { bottom: true });
      }, false),
    );
    const guns = named('gun', solid('rifle', rifle));
    const upright = named(
      'upright',
      named('bodyWork', solid('bodyWorkMesh', (m) => body(m, false))),
      named('bodyGear', solid('bodyGearMesh', (m) => body(m, true))),
      scarf,
      named('head', named('headBare', solid('headBareMesh', (m) => head(m, false))), named('headGear', solid('headGearMesh', (m) => head(m, true))), solid('eyes', (m) => {
        for (const s of [-1, 1]) m.ball(0.085, 0.085, s * 0.075, 0.024, 0.022, 0.024, NOSE, { seg: 5, rings: 3 });
      }, false)),
      named('armL', named('armLWork', arm('armLWorkMesh', false)), named('armLGear', arm('armLGearMesh', true))),
      named('armR', named('armRWork', arm('armRWorkMesh', false)), named('armRGear', arm('armRGearMesh', true)), tool),
      solid('tail', (m) => {
        // Thick at the root, short, with a round tip: a rudder, not a rat's tail.
        m.cyl(-0.15, 0, 0, 0.05, 0.3, 8, FUR, { axis: 'x', r2: 0.1, cap: false });
        m.ball(-0.3, 0, 0, 0.058, 0.048, 0.05, FUR_D, { seg: 6, rings: 4 });
      }, false),
      guns,
      named('load'),
    );
    return group(upright, blanket);
  },
  pose(object, s, time) {
    const t = time + s.seed * 1.7;
    let bob = Math.sin(t * 2.2) * 0.006;
    let lean = 0;
    let nod = 0;
    let look = 0;
    // Arms: turned sideways, and dropped.
    let lYaw = 0.5;
    let lDrop = 0.9;
    let rYaw = -0.5;
    let rDrop = 0.9;
    let wag = Math.sin(t * 1.7) * 0.25;
    const down = s.act === 'down';
    const lies = s.act === 'lie';
    const w = Math.sin(s.walked * 11);
    if (s.act === 'walk') {
      bob = Math.abs(w) * 0.035;
      lYaw = 0.35;
      lDrop = 0.9 - w * 0.6;
      rYaw = -0.35;
      rDrop = 0.9 + w * 0.6;
      wag = w * 0.4;
      lean = -0.06;
    }
    if (s.loaded) {
      lYaw = 0.12;
      rYaw = -0.12;
      lDrop = rDrop = 0.12;
      lean = 0.08;
    } else if (s.geared && s.act !== 'walk' && s.act !== 'work' && s.act !== 'swap') {
      // Holds the rifle; raised when it aims.
      lYaw = 0.42;
      rYaw = -0.2;
      lDrop = s.aiming ? 0.12 : 0.5;
      rDrop = s.aiming ? 0.2 : 0.6;
      lean = s.aiming ? 0.04 + 0.08 * s.kick : 0;
    }
    if (s.act === 'work') {
      // The hammer goes up slowly and comes down fast.
      const beat = (t * 2.2) % 1;
      const up = beat < 0.7 ? beat / 0.7 : 1 - (beat - 0.7) / 0.3;
      rYaw = -0.1;
      rDrop = 0.55 - up * 1.3;
      lYaw = 0.3;
      lDrop = 0.5;
      nod = 0.18;
      bob = 0.012 * up;
    } else if (s.act === 'swap') {
      const k = Math.sin(t * 9);
      lYaw = -0.4 + 0.3 * k;
      rYaw = 0.4 + 0.3 * k;
      lDrop = 0.4 + 0.3 * k;
      rDrop = 0.4 - 0.3 * k;
      look = 0.15 * k;
    } else if (s.act === 'stand' && !s.aiming) look = 0.35 * Math.sin(t * 0.6);
    if (down || lies) {
      lYaw = down ? 1.2 : 0.5;
      rYaw = down ? -1.5 : -0.5;
      lDrop = rDrop = down ? 0.1 : 0.9;
      wag = 0.2;
      nod = look = 0;
      bob = 0;
    }
    object.scale.setScalar(SIZE);
    const upright = part(object, 'upright');
    if (lies) {
      upright.quaternion.copy(ON_BACK);
      upright.position.set(-0.02, 0.24 + 0.008 * Math.sin(t * 1.6), 0);
    } else if (down) {
      upright.quaternion.copy(FALLEN);
      upright.position.set(-0.28, 0.2, 0);
    } else {
      upright.quaternion.setFromAxisAngle(UP, 0);
      upright.rotation.set(0, 0, lean);
      upright.position.set(-0.05 * s.kick, bob, 0);
    }
    const gun = s.geared && !lies && !s.loaded && s.act !== 'work' && s.act !== 'swap';
    part(object, 'bodyWork').visible = !s.geared;
    part(object, 'bodyGear').visible = s.geared;
    part(object, 'headBare').visible = !s.geared;
    part(object, 'headGear').visible = s.geared;
    for (const side of ['armL', 'armR']) {
      part(object, `${side}Work`).visible = !s.geared;
      part(object, `${side}Gear`).visible = s.geared;
    }
    part(object, 'eyes').visible = !s.asleep && !down;
    part(object, 'tool').visible = s.act === 'work';
    part(object, 'tool').position.set(0.22, 0, 0);
    const h = part(object, 'head');
    h.position.set(HEAD.x, HEAD.y, 0);
    h.rotation.set(0, look, -nod);
    h.scale.setScalar(1.14);
    const armL = part(object, 'armL');
    armL.position.set(0.02, 0.44, 0.16);
    armL.rotation.set(0, -lYaw, -lDrop);
    const armR = part(object, 'armR');
    armR.position.set(0.02, 0.44, -0.16);
    armR.rotation.set(0, -rYaw, -rDrop);
    const tail = part(object, 'tail');
    tail.position.set(-0.16, 0.07, 0);
    tail.rotation.set(0, wag, 0);
    const rifleAt = part(object, 'gun');
    rifleAt.visible = gun;
    rifleAt.position.set(0.24 - 0.06 * s.kick, s.aiming || down ? 0.44 : 0.38, down ? 0.3 : 0.07);
    rifleAt.rotation.set(0, 0, s.aiming || down ? 0 : -0.25);
    const load = part(object, 'load');
    load.position.set(0.34, 0.36, 0);
    load.visible = s.loaded;
    const color = s.scarf ?? WHITE;
    (part(object, 'scarf').userData.tint as THREE.Color).copy(color);
    const blanket = part(object, 'blanket');
    blanket.visible = lies && s.asleep;
    (blanket.userData.tint as THREE.Color).copy(color).multiplyScalar(0.72);
    blanket.position.y = 0.2 + 0.012 * Math.sin(t * 1.6);
  },
};
