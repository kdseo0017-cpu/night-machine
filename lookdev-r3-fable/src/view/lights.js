// The light rig. Exactly 16 real lights are created once and never added or removed:
//
//    1  hemisphere   sky light (overcast day / night planet glow / nothing in the dark era)
//    1  directional  sun or moon                                              [shadow]
//   10  point        generator [shadow, the one point shadow] + 9 small ones without shadow
//                    (muzzle flashes first, the rest become room lamps)
//    4  spot         A, B [shadow]: turret searchlights, or the room fill light from above
//                    C, D [no shadow]: blast flash / forward lamps
//
// A light that is not needed has intensity 0; lights that flicker only change brightness.
import * as THREE from 'three';
import { WALL_H, GROUND_Y } from './dims.js';
import { deckCookie } from './tex/misc.js';
import { hash2 } from '../core/rng.js';

/** Looks per light tier. Light is looks only: nothing here feeds back into the game. */
export const LOOK = {
  // indoor / actorSky: how much of the sky light reaches room surfaces / the crew (rooms are deep boxes).
  // groundDim: how dark the open ground reads in this tier (looks only).
  day: {
    sky: '#cfcac4', floor: '#8c8076', hemi: 2.4,
    sun: '#ffe6c8', sunI: 1.6, sunDir: [-0.3, 1, -0.22], shadowRadius: 3.5,
    exposure: 1.0, bloom: 0.28, vignette: 0.2, eyes: 1.4, chitin: 0,
    search: 60, searchColor: '#fff0d0', gen: [8, 3.4], genReach: 9,
    indoor: 0.6, actorSky: 0.8, groundDim: 1.14, blast: 0.8,
  },
  night: {
    sky: '#7c9bbe', floor: '#141c2a', hemi: 2.3,
    sun: '#9db8e8', sunI: 0.012, sunDir: [0.34, 1, -0.3], shadowRadius: 2.5,
    exposure: 1.0, bloom: 0.36, vignette: 0.34, eyes: 2.4, chitin: 0.26,
    search: 150, searchColor: '#ffe2b0', gen: [16, 3.0], genReach: 5.8,
    indoor: 0.1, actorSky: 0.85, groundDim: 0.5, blast: 1.0,
  },
  dark: {
    sky: '#000000', floor: '#000000', hemi: 0,
    sun: '#000000', sunI: 0, sunDir: [0, 1, 0], shadowRadius: 2,
    exposure: 1.0, bloom: 0.6, vignette: 0.25, eyes: 2.4, chitin: 0,
    search: 200, searchColor: '#ffe2b0', gen: [2.3, 3.0], genReach: 4.6,
    indoor: 0.42, actorSky: 0.42, groundDim: 1.0, blast: 1.0,
  },
};

const ROOM_LAMP = {
  bedroom: { color: '#ffc890', k: 1.0 },
  lever: { color: '#ffd9a8', k: 0.8 },
  med: { color: '#dfe8f6', k: 0.55 },
  field: { color: '#ffb4dc', k: 1.0 },
  hall: { color: '#ffc080', k: 0.9 },
  supply: { color: '#ffd0a0', k: 0.6 },
  kitchen: { color: '#ffcf96', k: 1.0 },
  storage: { color: '#ffc890', k: 0.8 },
  deck: { color: '#ffc890', k: 1.0 },
};

const N_POOL = 9;
const _c = new THREE.Color();

export class LightRig {
  constructor(scene, mats) {
    this.scene = scene;
    this.mats = mats;
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 0);
    this.sun = new THREE.DirectionalLight(0xffffff, 0);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -32, right: 32, top: 23, bottom: -23, near: 1, far: 90 });
    this.sun.shadow.camera.updateProjectionMatrix();
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.03;

    this.gen = new THREE.PointLight('#ff8a3a', 0, 11, 1.7);
    this.gen.castShadow = true;
    this.gen.shadow.mapSize.set(512, 512);
    this.gen.shadow.camera.near = 0.12;
    this.gen.shadow.camera.far = 12;
    this.gen.shadow.bias = -0.006;
    this.gen.shadow.radius = 1.6;
    this.gen.shadow.autoUpdate = false;
    this.gen.shadow.needsUpdate = true;

    this.pool = [];
    for (let i = 0; i < N_POOL; i++) this.pool.push(new THREE.PointLight(0xffffff, 0, 5, 2));

    const spot = (shadow) => {
      const s = new THREE.SpotLight(0xffffff, 0, 14, 0.2, 0.7, 1.8);
      if (shadow) {
        s.castShadow = true;
        s.shadow.mapSize.set(1024, 1024);
        s.shadow.bias = -0.002;
        s.shadow.radius = 2;
        s.shadow.camera.near = 0.25;
        s.map = mats.tx.searchCookie; // a mask is always set, so the shader never has to change
      }
      return s;
    };
    this.sA = spot(true);
    this.sB = spot(true);
    this.sC = spot(false);
    this.sD = spot(false);
    this.all = [this.hemi, this.sun, this.gen, ...this.pool, this.sA, this.sB, this.sC, this.sD];
    for (const l of this.all) scene.add(l);
    for (const l of [this.sun, this.sA, this.sB, this.sC, this.sD]) scene.add(l.target);
    this.deckMask = null;
    this.fillRect = null;
    this.genDirty = true;
    this.lastKey = '';
  }

  /** The map changed: repaint the deck mask of the room fill light (a 256 px canvas, only on map changes). */
  setMap(map, info) {
    const { x0, x1, z0, z1 } = info.bounds;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const r = Math.hypot(x1 - x0, z1 - z0) / 2 + 0.6;
    this.fill = { cx, cz, r, h: 46 };
    if (this.deckMask) this.deckMask.dispose();
    this.deckMask = deckCookie(map, [cx - r, cz - r, cx + r, cz + r]);
    this.genDirty = true;
  }

  apply(list, info, focus) {
    const look = LOOK[list.light.tier];
    const lit = list.light.rooms === 'lit';
    const t = list.time;

    // ---- sky and sun / moon
    this.hemi.color.set(look.sky);
    this.hemi.groundColor.set(look.floor);
    this.hemi.intensity = look.hemi;
    this.sun.color.set(look.sun);
    this.sun.intensity = look.sunI;
    this.sun.shadow.radius = look.shadowRadius;
    const d = look.sunDir, dl = Math.hypot(d[0], d[1], d[2]);
    this.sun.target.position.set(focus.x, 0, focus.z);
    this.sun.position.set(focus.x + (d[0] / dl) * 50, (d[1] / dl) * 50, focus.z + (d[2] / dl) * 50);
    this.sun.shadow.autoUpdate = look.sunI > 0.03; // the faint night glow throws no shadows: its shadow map is left alone

    // ---- generator: a lantern low inside its frame; it pulses, and it burns hotter while the lever is down
    const key = `${list.map.key}:${list.map.rev}`;
    if (key !== this.lastKey) { this.lastKey = key; this.genDirty = true; }
    if (info.gen) {
      const pulse = 1 + 0.1 * Math.sin(t * 5.2) + 0.05 * Math.sin(t * 13.7 + 1.3) + 0.04 * (hash2(Math.floor(t * 24), 3, 5) - 0.5);
      const combat = list.light.lever === 'down';
      this.gen.position.set(info.gen.x, 0.86, info.gen.z); // just under the (invisible) roof
      this.gen.intensity = (combat ? look.gen[0] : look.gen[1]) * pulse;
      this.gen.distance = look.genReach;
      this.genPulse = pulse;
    } else {
      this.gen.intensity = 0;
      this.genPulse = 1;
    }
    this.gen.shadow.needsUpdate = this.genDirty;
    this.genDirty = false;

    // ---- the nine small lights: muzzle flashes first, then the generator's halo, then room lamps
    let n = 0;
    const take = () => (n < N_POOL ? this.pool[n++] : null);
    const flash = (x, y, z, since, power, reach = 2.8) => {
      const l = take();
      if (!l) return;
      const k = since >= 0 && since < 0.085 ? Math.pow(1 - since / 0.085, 1.5) : 0;
      l.position.set(x, y, z);
      l.color.set('#ffd49a');
      l.intensity = power * k;
      l.distance = reach;
      l.decay = 2;
    };
    for (const o of list.otters) if (o.outfit === 'combat') flash(o.x + Math.cos(o.facing) * 0.95, (o.h || 0) + 0.8, o.y + Math.sin(o.facing) * 0.95, o.sinceShot ?? -1, 5, 2.4);
    for (const tu of list.turrets) {
      if (!tu.on || tu.ghost) continue;
      if (tu.kind === 'mortar') flash(tu.x + 0.5, WALL_H + 0.9, tu.y + 0.5, tu.sinceShot ?? -1, 30, 4);
      else if (tu.firing) flash(tu.x + 0.5 + Math.cos(tu.aim) * 0.5, WALL_H + 0.55, tu.y + 0.5 + Math.sin(tu.aim) * 0.5, tu.sinceShot ?? -1, 14, 3.2);
    }
    if (info.gen) {
      const l = take();
      if (l) {
        l.position.set(info.gen.x, 2.4, info.gen.z);
        l.color.set('#ff9648');
        l.intensity = (list.light.lever === 'down' ? 4.5 : 3) * this.genPulse;
        l.distance = 3.4;
        l.decay = 2;
      }
    }
    if (lit) {
      const rooms = info.rooms.filter((r) => ROOM_LAMP[r.name]).sort((a, b) => b.n - a.n);
      for (const r of rooms) {
        const l = take();
        if (!l) break;
        const spec = ROOM_LAMP[r.name];
        const reach = Math.max(r.x1 - r.x0, r.y1 - r.y0) / 2;
        l.position.set(r.cx, 2.3, r.cz);
        l.color.set(spec.color);
        l.intensity = 8.5 * spec.k * (list.light.tier === 'day' ? 0.75 : 1);
        l.distance = reach + 2.6;
        l.decay = 1.6;
      }
    }
    while (n < N_POOL) this.pool[n++].intensity = 0;

    // ---- spots A and B: searchlights of the turrets that have a target, or the room fill from above
    const beams = list.turrets.filter((tu) => tu.on && tu.beam && !tu.ghost);
    const search = (s, tu) => {
      if (s.map !== this.mats.tx.searchCookie) s.map = this.mats.tx.searchCookie;
      // Low and nearly level, just ahead of the muzzle (clear of the turret's own shadow): the lit ground is a
      // fan that starts a couple of tiles out, widens, and dies within the light's short reach.
      s.position.set(tu.x + 0.5 + Math.cos(tu.aim) * 0.85, WALL_H + 0.34, tu.y + 0.5 + Math.sin(tu.aim) * 0.85);
      s.target.position.set(tu.x + 0.5 + Math.cos(tu.aim) * 6.2, GROUND_Y, tu.y + 0.5 + Math.sin(tu.aim) * 6.2);
      s.color.set(look.searchColor);
      s.intensity = look.search;
      s.angle = 0.3;
      s.penumbra = 0.9;
      s.distance = 8.5;
      s.decay = 1.5;
      s.shadow.camera.far = 14;
      s.shadow.autoUpdate = true;
    };
    const off = (s) => { s.intensity = 0; if (s.shadow) s.shadow.autoUpdate = false; };
    if (lit && this.fill) {
      const f = this.fill, s = this.sA;
      if (s.map !== this.deckMask) s.map = this.deckMask;
      s.position.set(f.cx, f.h, f.cz + 0.02);
      s.target.position.set(f.cx, 0, f.cz);
      s.color.set('#ffd9b0');
      s.intensity = (list.light.tier === 'day' ? 1.8 : 1.35) * f.h * f.h; // candela so that the floor gets ~1.35 lux-ish
      s.angle = Math.atan(f.r / f.h);
      s.penumbra = 0;
      s.distance = 0;
      s.decay = 2;
      s.shadow.camera.far = f.h + 4;
      s.shadow.autoUpdate = true;
      if (beams[0]) search(this.sB, beams[0]); else off(this.sB);
    } else {
      if (beams[0]) search(this.sA, beams[0]); else off(this.sA);
      if (beams[1]) search(this.sB, beams[1]); else off(this.sB);
    }

    // ---- spots C and D: blast flash from straight above (no shadow, so no giant shadows next to a blast),
    //      or the two forward lamps, which die out within a few tiles
    const cd = [this.sC, this.sD];
    let used = 0;
    if (list.light.headlights) {
      for (const hl of info.headlamps.slice(0, 2)) {
        const s = cd[used++];
        s.position.set(hl.x, 0.75, hl.z);
        s.target.position.set(hl.x, GROUND_Y, hl.z - 2.6);
        s.color.set('#ffe9c4');
        s.intensity = 30;
        s.angle = 0.62;
        s.penumbra = 0.9;
        s.distance = 5.2;
        s.decay = 1.1;
      }
    } else {
      const blasts = [...list.blasts].sort((a, b) => a.age - b.age).slice(0, 2);
      for (const b of blasts) {
        const s = cd[used++];
        const k = b.age < 0.03 ? b.age / 0.03 : Math.exp(-(b.age - 0.03) * 5.5);
        s.position.set(b.x, 6.5, b.y + 0.02);
        s.target.position.set(b.x, GROUND_Y, b.y);
        s.color.set('#ffb468');
        s.intensity = 620 * look.blast * k * (b.power ?? 1);
        s.angle = 0.5;
        s.penumbra = 1;
        s.distance = 0;
        s.decay = 2;
      }
    }
    while (used < 2) cd[used++].intensity = 0;
    return look;
  }

  count() {
    let lights = 0, shadowLights = 0, pointShadows = 0;
    this.scene.traverse((o) => {
      if (!o.isLight) return;
      lights++;
      if (o.castShadow) { shadowLights++; if (o.isPointLight) pointShadows++; }
    });
    return { lights, shadowLights, pointShadows };
  }
}
