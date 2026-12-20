// Puts the pieces together: one function per scene.
import * as THREE from 'three';
import { BIG, SMALL } from './map.js';
import { Ctx, lin, rng } from './prim.js';
import { buildBase, buildRoofShade, WALL_H } from './base.js';
import { otter, monster, turret, mortar } from './actors.js';
import { makeGround, groundMesh, rocks, GROUND_Y } from './ground.js';
import { flash, tracer, beam, plume, puff, explosion, shellTrail, breachDust } from './fx.js';
import { floorAtlas, softSprite, grainTexture, hatchTexture } from './tex.js';
import { LAYER_UNLIT, LAYER_LIGHT0 } from './render.js';
import { placementPreview } from './preview.js';

export const TILE_PX = 36;
// Light strengths and the final "film" settings, in one place for tuning.
const L = {
  nightSky: '#7fa0e0', nightGround: '#141a2a', nightHemi: 0.3, moon: '#8fa8e8', moonI: 0.5,
  daySky: '#d6d0c6', dayGround: '#5a5048', dayHemi: 0.8, sun: '#efe6d8', sunI: 2.1,
  gen: 16, shot: 6, tflash: 9, boom: 40, spot: 120,
  lookNight: { clear: [0, 0, 0], exposure: 1.0, bloom: [0.35, 0.45, 1.0], vignette: 0.3, sat: 1.05 },
  lookDay: { clear: [0, 0, 0], exposure: 1.0, bloom: [0.25, 0.4, 1.1], vignette: 0.2, sat: 0.95 },
  lookDark: { clear: [0, 0, 0], exposure: 1.0, bloom: [0.35, 0.45, 1.0], vignette: 0.0, sat: 1.05 },
};
const STEP_H = 0.5;
const TRACK_TOP = 0.31;
const E = Math.PI / 2, W = -Math.PI / 2, N = Math.PI, S = 0;
const face = (dx, dz) => Math.atan2(dx, dz);

let TEX = null;
function materials() {
  TEX ??= { atlas: floorAtlas(), soft: softSprite(), grain: grainTexture(), hatch: hatchTexture() };
  const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, ...o });
  const basic = (o) => new THREE.MeshBasicMaterial({ vertexColors: true, ...o });
  return {
    matte: std({ roughness: 0.92, metalness: 0 }),
    wall: std({ roughness: 0.95, metalness: 0, map: TEX.grain }),
    metal: std({ roughness: 0.5, metalness: 0.3 }),
    gloss: std({ roughness: 0.36, metalness: 0.1 }),
    floor: new THREE.MeshStandardMaterial({ vertexColors: true, map: TEX.atlas, roughness: 0.86, metalness: 0 }),
    ground: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, map: TEX.grain }),
    glow: basic({}),
    add: basic({ blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
    addSoft: basic({ blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, map: TEX.soft, side: THREE.DoubleSide }),
    smoke: basic({ transparent: true, depthWrite: false, map: TEX.soft, side: THREE.DoubleSide }),
    overlay: basic({ transparent: true, depthWrite: false, side: THREE.DoubleSide }),
    hatch: basic({ transparent: true, depthWrite: false, map: TEX.hatch, side: THREE.DoubleSide }),
    roof: new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }),
  };
}

class Rig {
  constructor() {
    this.scene = new THREE.Scene();
    this.passes = 1;
  }
  _slot(light, pass) {
    light.layers.set(LAYER_LIGHT0 + pass);
    this.passes = Math.max(this.passes, pass + 1);
    this.scene.add(light);
    return light;
  }
  hemi(sky, ground, intensity) {
    return this._slot(new THREE.HemisphereLight(sky, ground, intensity), 0);
  }
  sun(hex, intensity, dir, centre, size) {
    const l = new THREE.DirectionalLight(hex, intensity);
    l.position.set(centre[0] + dir[0], dir[1], centre[1] + dir[2]);
    l.target.position.set(centre[0], 0, centre[1]);
    this.scene.add(l.target);
    l.castShadow = true;
    l.shadow.mapSize.set(4096, 4096);
    const c = l.shadow.camera;
    c.left = -size[0] / 2; c.right = size[0] / 2; c.top = size[1] / 2; c.bottom = -size[1] / 2;
    c.near = 1; c.far = 120;
    l.shadow.bias = -0.0006;
    l.shadow.normalBias = 0.03;
    l.shadow.radius = 2.5;
    return this._slot(l, 0);
  }
  point(pass, hex, intensity, x, y, z, dist, shadow = true, size = 512) {
    const l = new THREE.PointLight(hex, intensity, dist, 2);
    l.position.set(x, y, z);
    if (shadow) {
      l.castShadow = true;
      l.shadow.mapSize.set(size, size);
      l.shadow.camera.near = 0.06;
      l.shadow.camera.far = dist;
      l.shadow.bias = -0.004;
      l.shadow.normalBias = 0.03;
      l.shadow.radius = 2;
    }
    return this._slot(l, pass);
  }
  spot(pass, hex, intensity, from, to, dist, angle, penumbra = 0.7, shadow = true) {
    const l = new THREE.SpotLight(hex, intensity, dist, angle, penumbra, 2);
    l.position.set(...from);
    l.target.position.set(...to);
    this.scene.add(l.target);
    if (shadow) {
      l.castShadow = true;
      l.shadow.mapSize.set(1024, 1024);
      l.shadow.camera.near = 0.2;
      l.shadow.camera.far = dist;
      l.shadow.bias = -0.002;
      l.shadow.normalBias = 0.03;
    }
    return this._slot(l, pass);
  }
}

function camera(cx, cz, w, h) {
  const vw = w / TILE_PX, vh = h / TILE_PX;
  const cam = new THREE.OrthographicCamera(-vw / 2, vw / 2, vh / 2, -vh / 2, 0.1, 100);
  cam.position.set(cx, 40, cz);
  cam.up.set(0, 0, -1);
  cam.lookAt(cx, 0, cz);
  cam.updateProjectionMatrix();
  return { cam, view: { x0: cx - vw / 2 - 2, x1: cx + vw / 2 + 2, z0: cz - vh / 2 - 2, z1: cz + vh / 2 + 2 } };
}

function finish(ctx, rig, mats, ground, view) {
  const add = (m) => m && rig.scene.add(m);
  add(groundMesh(ground, view, mats.ground));
  add(ctx.build('floor', mats.floor, { cast: false }));
  add(ctx.build('wall', mats.wall));
  add(ctx.build('matte', mats.matte));
  const rock = ctx.build('rock', mats.matte, { cast: false });
  add(rock);
  add(ctx.build('metal', mats.metal));
  add(ctx.build('gloss', mats.gloss));
  add(ctx.build('glow', mats.glow, { cast: false, receive: false, layer: LAYER_UNLIT }));
  add(ctx.build('smoke', mats.smoke, { cast: false, receive: false, layer: LAYER_UNLIT, order: 1 }));
  add(ctx.build('overlay', mats.overlay, { cast: false, receive: false, layer: LAYER_UNLIT, order: 2 }));
  add(ctx.build('hatch', mats.hatch, { cast: false, receive: false, layer: LAYER_UNLIT, order: 2 }));
  add(ctx.build('addSoft', mats.addSoft, { cast: false, receive: false, layer: LAYER_UNLIT, order: 3 }));
  add(ctx.build('add', mats.add, { cast: false, receive: false, layer: LAYER_UNLIT, order: 4 }));
  const roof = ctx.build('roof', mats.roof, { cast: true, receive: false });
  add(roof);
  return { roof, rock, ground: rig.scene.children.find((c) => c.material === mats.ground) };
}

// ---------------------------------------------------------------- lamps of the big machine (peacetime)
const WARM = '#ffb469', COOL = '#d6ecff', GROW = '#eaffd2';
// Wall lamps: [wall tile x, wall tile y, side the lamp hangs on, colour, strength]
const BIG_LAMP_SPECS = [
  [5, 1, 'S', WARM, 4.2], [2, 7, 'N', WARM, 4.2], [7, 7, 'N', WARM, 4.2],
  [10, 4, 'E', '#ffc888', 3.4],
  [17, 8, 'N', COOL, 5.0], [14, 5, 'E', COOL, 4.4],
  [21, 5, 'E', WARM, 1.7], [21, 12, 'E', WARM, 1.7],
  [4, 7, 'S', GROW, 4.2], [4, 13, 'N', GROW, 4.2],
  [9, 13, 'N', WARM, 3.2], [17, 10, 'W', WARM, 2.6], [11, 15, 'E', WARM, 3.6], [16, 17, 'W', WARM, 3.2],
  [20, 10, 'S', '#ffd9a0', 2.0],
  [5, 13, 'S', WARM, 4.0], [0, 16, 'E', WARM, 3.6], [6, 19, 'N', WARM, 3.6],
  [21, 13, 'S', '#ffcf98', 3.0], [16, 15, 'E', '#ffcf98', 3.0], [19, 19, 'N', '#ffcf98', 3.6],
];
const SMALL_LAMP_SPECS = [[3, 0, 'S', WARM, 4.2], [0, 7, 'E', WARM, 3.6], [8, 2, 'W', WARM, 3.2], [5, 8, 'N', WARM, 3.6]];
const LAMP_H = 1.6, LAMP_OUT = 0.36;
function lampList(specs) {
  return specs.map(([wx, wy, side, c, i]) => {
    const d = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }[side];
    return { x: wx + 0.5 + d[0] * (0.5 + LAMP_OUT), z: wy + 0.5 + d[1] * (0.5 + LAMP_OUT), wx: wx + 0.5 + d[0] * 0.42, wz: wy + 0.5 + d[1] * 0.42, h: LAMP_H, c, i, bulb: c === WARM ? '#ffd9a0' : c };
  });
}
const BIG_LAMPS = lampList(BIG_LAMP_SPECS);
const SMALL_LAMPS = lampList(SMALL_LAMP_SPECS);

function addLamps(rig, lamps, firstPass, perPass = 5, k = 1) {
  lamps.forEach((l, i) => rig.point(firstPass + Math.floor(i / perPass), l.c, l.i * k, l.x, l.h, l.z, 8, true, 512));
  return firstPass + Math.ceil(lamps.length / perPass);
}

// ---------------------------------------------------------------- monsters
function swarm(map, ground, o) {
  const r = rng(o.seed || 31);
  const taken = new Set();
  const out = [];
  const onTrack = (x, y) => map.tracks.some((t) => x >= t.x0 && x < t.x1 && y >= t.y0 && y < t.y1);
  const put = (x, y, facing, extra = {}) => {
    const k = `${x},${y}`;
    if (taken.has(k)) return false;
    taken.add(k);
    const gy = onTrack(x, y) ? TRACK_TOP : ground.height(x + 0.5, y + 0.5);
    out.push({ x: x + 0.5, z: y + 0.5, y: gy, facing, tx: x, ty: y, ...extra });
    return true;
  };
  for (const c of o.crowds) {
    // c: striker tile, outward direction (ox,oy), fill of row 1 and row 2
    const [sx, sy] = c.at, [ox, oy] = c.out;
    const px = -oy, py = ox;
    const inward = face(-ox, -oy);
    put(sx, sy, inward, { rear: true, striker: true });
    for (let k = -1; k <= 1; k++) if (r() < (c.fill1 ?? 0.9)) put(sx + ox + px * k, sy + oy + py * k, face(-ox - px * k * 0.5, -oy - py * k * 0.5) + r.range(-0.15, 0.15));
    for (let k = -2; k <= 2; k++) if (r() < (c.fill2 ?? 0.6)) put(sx + ox * 2 + px * k, sy + oy * 2 + py * k, face(-ox * 2 - px * k * 0.7, -oy * 2 - py * k * 0.7) + r.range(-0.2, 0.2));
  }
  for (const g of o.streams || []) {
    for (let i = 0; i < g.n; i++) {
      for (let tries = 0; tries < 12; tries++) {
        const x = Math.round(g.x + r.range(-g.rx, g.rx)), y = Math.round(g.y + r.range(-g.ry, g.ry));
        if (o.avoid && o.avoid(x + 0.5, y + 0.5)) continue;
        if (put(x, y, face(g.to[0] - x, g.to[1] - y) + r.range(-0.25, 0.25))) {
          const m = out[out.length - 1];
          m.x += r.range(-0.22, 0.22);
          m.z += r.range(-0.22, 0.22);
          break;
        }
      }
    }
  }
  return out;
}

function drawSwarm(ctx, list) {
  list.forEach((m, i) => monster(ctx, m.x, m.z, m.facing, i * 7 + 3, { y: m.y, rear: m.rear }));
}

// ---------------------------------------------------------------- the three main scenes and bonus scenes

function raidBig(kind, o, w, h) {
  const night = kind === 'night';
  const map = BIG;
  const mats = materials();
  const rig = new Rig();
  const { cam, view } = camera(19.2, 10.0, w, h);
  const ctx = new Ctx();
  const ground = makeGround(map, view);
  const st = { leverDown: true, lightsOn: false, breach: night && o.breach, gearOut: 4, lamps: BIG_LAMPS };
  buildBase(ctx, map, st);

  // Monsters: four crowds on the east wall, one on the south-east corner, and a loose wave still coming.
  const boom = [27.6, 14.2];
  const crowds = [
    { at: [24, 4], out: [1, 0], fill1: 0.9, fill2: 0.55 },
    { at: [24, 9], out: [1, 0], fill1: 1, fill2: 0.8 },
    { at: [24, 13], out: [1, 0], fill1: 0.9, fill2: 0.5 },
    { at: [24, 17], out: [1, 0], fill1: 0.7, fill2: 0.45 },
    { at: [23, 20], out: [0, 1], fill1: 0.9, fill2: 0.5 },
    { at: [24, 19], out: [1, 0], fill1: 0.4, fill2: 0 },
  ];
  const list = swarm(map, ground, {
    crowds,
    streams: [
      { n: 6, x: 31, y: 4, rx: 3.5, ry: 3.5, to: [24, 5] },
      { n: 6, x: 33, y: 11, rx: 4, ry: 3, to: [24, 10] },
      { n: 5, x: 31, y: 19, rx: 3.5, ry: 3, to: [24, 17] },
      { n: 3, x: 40, y: 8, rx: 3, ry: 6, to: [24, 10] },
    ],
    avoid: (x, z) => Math.hypot(x - boom[0], z - boom[1]) < 1.7,
    seed: 31,
  }).filter((m) => Math.hypot(m.x - boom[0], m.z - boom[1]) > 1.3);
  if (st.breach) {
    // The striker has broken through: one monster is on the rubble, one is already in the firing corridor.
    const s = list.find((m) => m.tx === 24 && m.ty === 9);
    if (s) { s.x = 23.55; s.y = 0.22; s.rear = false; }
    list.push({ x: 22.5, z: 9.42, y: 0.03, facing: W + 0.5, rear: false });
  }
  drawSwarm(ctx, list);
  rocks(ctx, ground, view, (x, z) => list.some((m) => Math.hypot(m.x - x, m.z - z) < 0.8));

  // Crew: four otters in combat gear on the east firing steps, shooting over the wall.
  const shots = [];
  map.raidSteps.forEach(([sx, sy], i) => {
    const turned = st.breach && sy === 11;
    const fx = sx + 0.8, fz = sy + 0.62;
    if (turned) {
      otter(ctx, sx + 0.5, fz, N, 'combat', { y: STEP_H, aim: true });
      shots.push({ from: [sx + 0.52, 1.25, sy - 0.15], dir: [0, -1], to: [22.5, 1.0, 9.9], inside: true });
    } else {
      otter(ctx, fx, fz, E, 'combat', { y: STEP_H, aim: true });
      const tgt = [[27.3, 3.2], [28.6, 7.9], [27.5, 11.3], [28.2, 16.6]][i];
      const mz = sy + 0.5 - 0.2;
      shots.push({ from: [23.75, 1.3, mz], dir: [1, (tgt[1] - mz) / (tgt[0] - 23.75)], to: [tgt[0], 0.4, tgt[1]] });
    }
  });

  // Turrets: all four are powered; the two eastern ones fire.
  const aims = { '23,1': [31.5, 4.5], '23,19': [31.0, 18.5] };
  const tShots = [];
  for (const t of map.find('T')) {
    const a = aims[`${t.x},${t.y}`];
    const dir = a ? [a[0] - t.x - 0.5, a[1] - t.y - 0.5] : [t.x < 12 ? -1 : 1, t.y < 10 ? -1 : 1];
    const ang = face(dir[0], dir[1]);
    turret(ctx, t.x, t.y, ang, true);
    const len = Math.hypot(dir[0], dir[1]);
    const u = [dir[0] / len, dir[1] / len];
    const head = [t.x + 0.5 + u[0] * 0.55, WALL_H + 0.36, t.y + 0.5 + u[1] * 0.55];
    const lamp = [t.x + 0.5 + u[0] * 0.1, WALL_H + 0.55, t.y + 0.5 + u[1] * 0.1];
    if (a) tShots.push({ head, lamp, u, target: a });
    else beam(ctx, lamp, [lamp[0] + u[0] * 4, GROUND_Y + 0.1, lamp[2] + u[1] * 4], 0.2, '#ffe2b0', night ? 0.1 : 0.03);
  }
  const mt = map.find('M')[0];
  mortar(ctx, mt.x, mt.y, face(boom[0] - mt.x - 0.5, boom[1] - mt.y - 0.5), true);

  // Drawn effects.
  const flashHex = '#ffd27a';
  for (const s of shots) {
    const d = Math.hypot(s.dir[0], s.dir[1]);
    const u = [s.dir[0] / d, s.dir[1] / d];
    flash(ctx, s.from[0], s.from[1], s.from[2], u[0], u[1], 0.55, flashHex);
    tracer(ctx, [s.from[0] + u[0] * 0.6, 1.25, s.from[2] + u[1] * 0.6], [s.to[0], s.inside ? 1.0 : 0.9, s.to[2]], '#fff0b8', 0.05, 0.55, 0.55, (s.from[2] * 7) % 0.5);
  }
  for (const t of tShots) {
    const tgt = [t.target[0], GROUND_Y + 0.3, t.target[1]];
    beam(ctx, t.lamp, [t.target[0] + t.u[0] * 1.5, GROUND_Y + 0.12, t.target[1] + t.u[1] * 1.5], 0.17, '#ffe2b0', night ? 0.2 : 0.06);
    flash(ctx, t.head[0], t.head[1] + 0.2, t.head[2], t.u[0], t.u[1], 0.75, '#ffc060');
    for (const side of [-0.1, 0.1]) {
      const ox = -t.u[1] * side, oz = t.u[0] * side;
      tracer(ctx, [t.head[0] + ox + t.u[0] * 0.8, 1.3, t.head[2] + oz + t.u[1] * 0.8], [tgt[0] + ox, 0.6, tgt[2] + oz], '#ffb45a', 0.07, 0.8, 0.5, side > 0 ? 0.3 : 0);
    }
    ctx.quad('addSoft', [...lin('#ffb45a', 2.5), 1], 0.9, 0.9, tgt[0], 0.7, tgt[2], 0);
  }
  shellTrail(ctx, [mt.x + 0.5, 2, mt.y + 0.5], [boom[0], 2, boom[1]], 2.6);
  plume(ctx, mt.x + 0.9, 2.0, mt.y + 0.2, 0.12, -0.1, 4, 0.5, 0.15, [0.3, 0.28, 0.26], 0.35, 4);
  explosion(ctx, boom[0], GROUND_Y, boom[1], 1.0);
  // two monsters caught at the edge of the blast, knocked over
  monster(ctx, boom[0] + 1.45, boom[1] - 0.9, 2.2, 91, { y: 0.1 });
  monster(ctx, boom[0] - 0.9, boom[1] + 1.5, -1.1, 92, { y: 0.05 });
  plume(ctx, 14.22, 1.4, 9.78, 0.1, -0.16, 5, 0.45, 0.16, night ? [0.2, 0.2, 0.22] : [0.5, 0.5, 0.5], 0.3, 2);
  if (st.breach) breachDust(ctx, 23.5, 9.5);

  // Lights.
  if (night) {
    buildRoofShade(ctx, map);
    rig.hemi(L.nightSky, L.nightGround, L.nightHemi);
    rig.sun(L.moon, L.moonI, [-12, 17, -11], [19, 10], [70, 50]);
  } else {
    buildRoofShade(ctx, map);
    rig.hemi(L.daySky, L.dayGround, L.dayHemi);
    rig.sun(L.sun, L.sunI, [-12, 17, -11], [19, 10], [70, 50]);
  }
  const k = night ? 1 : 0.9;
  rig.point(1, '#ff7a22', L.gen * (night ? 1 : 1.15), 13.5, 1.75, 10.5, 12, true, 1024);
  shots.forEach((s, i) => rig.point(i < 3 ? 1 : 2, '#ffc978', L.shot * k, s.inside ? s.from[0] : 24.45, 1.7, s.from[2] + (s.inside ? -0.4 : 0), 8));
  tShots.forEach((t) => rig.point(2, '#ffb45a', L.tflash * k, t.head[0] + t.u[0] * 0.6, t.head[1] + 0.5, t.head[2] + t.u[1] * 0.6, 9));
  rig.point(2, '#ff9a40', L.boom * k, boom[0], 1.0, boom[1], 11, true, 1024);
  tShots.forEach((t) => rig.spot(3, '#ffe6bd', night ? L.spot : L.spot * 0.35, [t.lamp[0], t.lamp[1] + 0.1, t.lamp[2]], [t.target[0], GROUND_Y, t.target[1]], 18, 0.2, 0.8));
  rig.point(3, '#ffb060', 4 * k, mt.x + 0.8, 2.1, mt.y + 0.3, 5, false);

  const { roof } = finish(ctx, rig, mats, ground, view);
  const look = night ? { passes: rig.passes, ...L.lookNight } : { passes: rig.passes, ...L.lookDay };
  look.onPass = (p) => { if (roof) roof.visible = p === 0; };
  return { scene: rig.scene, camera: cam, look };
}

function darkEra(o, w, h) {
  const map = BIG;
  const mats = materials();
  const rig = new Rig();
  const { cam, view } = camera(12.0, 10.6, w, h);
  const ctx = new Ctx();
  const ground = makeGround(map, view);
  const st = { leverDown: false, lightsOn: true, moving: true, gearOut: 0, lamps: BIG_LAMPS };
  buildBase(ctx, map, st);
  rocks(ctx, ground, view, () => false);

  // Crew in work clothes: eating, watering, research, cooking.
  otter(ctx, 4.55, 4.6, S, 'work', { sit: true, prop: 'bowl' });
  otter(ctx, 5.5, 6.45, N, 'work', { sit: true });
  otter(ctx, 4.4, 10.75, N - 0.5, 'work', { prop: 'can', reach: true });
  otter(ctx, 18.6, 3.75, N, 'work', { reach: true });
  otter(ctx, 6.5, 15.75, N, 'work', { prop: 'pan', reach: true });

  // Turrets are off while the machine runs; they rest facing outward.
  for (const t of map.find('T')) turret(ctx, t.x, t.y, face(t.x < 12 ? -1 : 1, t.y < 10 ? -1 : 1), false);
  const mt = map.find('M')[0];
  mortar(ctx, mt.x, mt.y, E, false);

  // Forward lights on the front wall, eaten by the dark after a few tiles.
  const heads = [4.5, 19.5];
  for (const hx of heads) {
    ctx.block('metal', lin('#3a3f44'), 0.7, 0.3, 0.5, 0.05, hx, WALL_H + 0.15, 1.42, 0);
    ctx.box('glow', lin('#fff1cf', 5), 0.5, 0.2, 0.08, hx, WALL_H + 0.16, 1.15);
    beam(ctx, [hx, WALL_H + 0.2, 1.1], [hx, GROUND_Y + 0.05, -2.9], 0.42, '#ffe9bf', 0.5);
  }
  // Exhaust at the back and dust thrown up by the tracks: the machine is running.
  for (const ex of [6.5, 17.5]) {
    ctx.box('metal', lin('#2e2f31'), 0.5, 0.4, 0.7, ex, 0.3, 20.2);
    ctx.cyl('matte', lin('#050505'), 0.16, 0.16, 0.02, 8, ex, 0.51, 20.3);
    ctx.box('glow', lin('#ff4a22', 2.6), 0.16, 0.08, 0.06, ex - 0.45, 0.2, 20.36);
    ctx.box('glow', lin('#ff4a22', 2.6), 0.16, 0.08, 0.06, ex + 0.45, 0.2, 20.36);
    plume(ctx, ex, 0.7, 20.45, 0.0, 0.26, 20, 0.45, 0.085, [0.13, 0.12, 0.115], 0.42, ex * 3);
    plume(ctx, ex + 0.1, 0.72, 20.6, 0.01, 0.3, 14, 0.6, 0.1, [0.09, 0.085, 0.08], 0.3, ex * 7 + 1);
  }
  for (const t of map.tracks) {
    const cx = (t.x0 + t.x1) / 2;
    plume(ctx, cx - 0.35, 0.05, t.y1 + 0.1, 0, 0.3, 12, 0.7, 0.1, [0.075, 0.062, 0.05], 0.42, cx * 5 + 100);
    plume(ctx, cx + 0.4, 0.05, t.y1 + 0.2, 0, 0.34, 10, 0.6, 0.1, [0.075, 0.062, 0.05], 0.36, cx * 5 + 200);
    // side marker lamps so the running tracks can be seen
    for (const z of [3.5, 10.5, 17.5]) ctx.box('glow', lin('#ff9a3a', 2.4), 0.1, 0.06, 0.22, t.x0 < 0 ? t.x1 - 0.02 : t.x0 + 0.02, 0.42, z);
  }
  plume(ctx, 14.22, 1.4, 9.78, 0.02, 0.2, 5, 0.42, 0.16, [0.55, 0.52, 0.5], 0.28, 2);

  // Lights: no sky at all. Room lamps, the generator, forward lights, small track lamps.
  // A weak warm fill lets the wall tops be seen; the ground is left out of that pass so the outside stays pure black.
  rig.hemi('#ffdcb8', '#5a4634', 0.9);
  let p = addLamps(rig, BIG_LAMPS, 1, 5, 2.0);
  rig.point(p, '#ff8a30', 10, 13.5, 1.75, 10.5, 9, true, 1024);
  for (const hx of heads) rig.spot(p, '#ffe9bf', 260, [hx, WALL_H + 0.25, 0.9], [hx, GROUND_Y, -3.2], 6.2, 0.62, 0.9, false);
  p += 1;
  for (const t of map.tracks) for (const z of [3.5, 10.5, 17.5]) rig.point(p, '#ff9a3a', 0.9, t.x0 < 0 ? t.x1 - 0.35 : t.x0 + 0.35, 0.9, z, 3.2, false);
  for (const ex of [6.5, 17.5]) rig.point(p, '#ff5a2a', 1.6, ex, 0.9, 20.9, 3.5, false);

  const made = finish(ctx, rig, mats, ground, view);
  const look = { passes: rig.passes, ...L.lookDark };
  look.onPass = (pp) => { made.ground.visible = pp !== 0; if (made.rock) made.rock.visible = pp !== 0; };
  return { scene: rig.scene, camera: cam, look };
}

function raidSmall(o, w, h) {
  const map = SMALL;
  const mats = materials();
  const rig = new Rig();
  const { cam, view } = camera(10.5, 4.5, w, h);
  const ctx = new Ctx();
  const ground = makeGround(map, view);
  const st = { leverDown: true, lightsOn: false, gearOut: 3, lamps: SMALL_LAMPS };
  buildBase(ctx, map, st);
  const list = swarm(map, ground, {
    crowds: [
      { at: [9, 2], out: [1, 0], fill1: 0.9, fill2: 0.5 },
      { at: [9, 6], out: [1, 0], fill1: 1, fill2: 0.7 },
    ],
    streams: [
      { n: 5, x: 16, y: 1, rx: 3, ry: 3, to: [9, 2] },
      { n: 6, x: 17, y: 7, rx: 3.5, ry: 3, to: [9, 6] },
      { n: 3, x: 23, y: 4, rx: 3, ry: 4, to: [9, 4] },
    ],
    seed: 44,
  });
  drawSwarm(ctx, list);
  rocks(ctx, ground, view, (x, z) => list.some((m) => Math.hypot(m.x - x, m.z - z) < 0.8));

  const shots = [];
  map.raidSteps.forEach(([sx, sy], i) => {
    if (sx > 4) {
      otter(ctx, sx + 0.8, sy + 0.62, E, 'combat', { y: STEP_H, aim: true });
      const tgt = [[12.6, 2.4], [13.2, 6.3]][i] || [13, sy];
      const mz = sy + 0.3;
      shots.push({ from: [8.75, 1.3, mz], dir: [1, (tgt[1] - mz) / (tgt[0] - 8.75)], to: [tgt[0], 0.4, tgt[1]] });
    } else {
      otter(ctx, sx + 0.2, sy + 0.62, W, 'combat', { y: STEP_H, aim: true });
    }
  });
  const aims = { '8,0': [14.5, 0.5], '8,8': [15.2, 9.0] };
  const tShots = [];
  for (const t of map.find('T')) {
    const a = aims[`${t.x},${t.y}`];
    const dir = a ? [a[0] - t.x - 0.5, a[1] - t.y - 0.5] : [t.x < 4 ? -1 : 1, t.y < 4 ? -1 : 1];
    turret(ctx, t.x, t.y, face(dir[0], dir[1]), true);
    const len = Math.hypot(dir[0], dir[1]);
    const u = [dir[0] / len, dir[1] / len];
    const head = [t.x + 0.5 + u[0] * 0.55, WALL_H + 0.36, t.y + 0.5 + u[1] * 0.55];
    const lamp = [t.x + 0.5 + u[0] * 0.1, WALL_H + 0.55, t.y + 0.5 + u[1] * 0.1];
    if (a) tShots.push({ head, lamp, u, target: a });
    else beam(ctx, lamp, [lamp[0] + u[0] * 4, GROUND_Y + 0.1, lamp[2] + u[1] * 4], 0.2, '#ffe2b0', 0.1);
  }
  for (const s of shots) {
    const d = Math.hypot(s.dir[0], s.dir[1]);
    const u = [s.dir[0] / d, s.dir[1] / d];
    flash(ctx, s.from[0], s.from[1], s.from[2], u[0], u[1], 0.55);
    tracer(ctx, [s.from[0] + u[0] * 0.6, 1.25, s.from[2] + u[1] * 0.6], [s.to[0], 0.9, s.to[2]], '#fff0b8', 0.05, 0.55, 0.55, (s.from[2] * 7) % 0.5);
  }
  for (const t of tShots) {
    const tgt = [t.target[0], GROUND_Y + 0.3, t.target[1]];
    beam(ctx, t.lamp, [t.target[0] + t.u[0] * 1.5, GROUND_Y + 0.12, t.target[1] + t.u[1] * 1.5], 0.17, '#ffe2b0', 0.2);
    flash(ctx, t.head[0], t.head[1] + 0.2, t.head[2], t.u[0], t.u[1], 0.75, '#ffc060');
    for (const side of [-0.1, 0.1]) {
      const ox = -t.u[1] * side, oz = t.u[0] * side;
      tracer(ctx, [t.head[0] + ox + t.u[0] * 0.8, 1.3, t.head[2] + oz + t.u[1] * 0.8], [tgt[0] + ox, 0.6, tgt[2] + oz], '#ffb45a', 0.07, 0.8, 0.5, side > 0 ? 0.3 : 0);
    }
    ctx.quad('addSoft', [...lin('#ffb45a', 2.5), 1], 0.9, 0.9, tgt[0], 0.7, tgt[2], 0);
  }
  plume(ctx, 5.22, 1.4, 4.78, 0.1, -0.16, 5, 0.45, 0.16, [0.2, 0.2, 0.22], 0.3, 2);

  buildRoofShade(ctx, map);
  rig.hemi(L.nightSky, L.nightGround, L.nightHemi);
  rig.sun(L.moon, L.moonI, [-12, 17, -11], [10, 4.5], [70, 50]);
  rig.point(1, '#ff7a22', L.gen, 4.5, 1.75, 5.5, 12, true, 1024);
  shots.forEach((s) => rig.point(1, '#ffc978', L.shot, 9.45, 1.7, s.from[2], 8));
  tShots.forEach((t) => rig.point(2, '#ffb45a', L.tflash, t.head[0] + t.u[0] * 0.6, t.head[1] + 0.5, t.head[2] + t.u[1] * 0.6, 9));
  tShots.forEach((t) => rig.spot(2, '#ffe6bd', L.spot, [t.lamp[0], t.lamp[1] + 0.1, t.lamp[2]], [t.target[0], GROUND_Y, t.target[1]], 18, 0.2, 0.8));
  const { roof } = finish(ctx, rig, mats, ground, view);
  return { scene: rig.scene, camera: cam, look: { passes: rig.passes, ...L.lookNight, onPass: (pp) => { if (roof) roof.visible = pp === 0; } } };
}

function placing(which, o, w, h) {
  // Overcast day, peacetime: rooms lit, lever up. A basic turret is being placed.
  const map = BIG;
  const mats = materials();
  const rig = new Rig();
  const { cam, view } = camera(16.0, 10.0, w, h);
  const ctx = new Ctx();
  const ground = makeGround(map, view);
  const st = { leverDown: false, lightsOn: true, gearOut: 0, lamps: BIG_LAMPS };
  buildBase(ctx, map, st);
  rocks(ctx, ground, view, () => false);
  otter(ctx, 4.55, 4.6, S, 'work', { sit: true, prop: 'bowl' });
  otter(ctx, 4.4, 10.75, N - 0.5, 'work', { prop: 'can', reach: true });
  otter(ctx, 18.6, 3.75, N, 'work', { reach: true });
  otter(ctx, 6.5, 15.75, N, 'work', { prop: 'pan', reach: true });
  for (const t of map.find('T')) turret(ctx, t.x, t.y, face(t.x < 12 ? -1 : 1, t.y < 10 ? -1 : 1), false);
  const mt = map.find('M')[0];
  mortar(ctx, mt.x, mt.y, E, false);
  const spot = which === 'A' ? [23, 6] : [18, 5];
  placementPreview(ctx, map, spot, 9.5, ground);
  buildRoofShade(ctx, map);
  rig.hemi(L.daySky, L.dayGround, L.dayHemi);
  rig.sun(L.sun, L.sunI, [-12, 17, -11], [16, 10], [70, 50]);
  const p = addLamps(rig, BIG_LAMPS, 1, 5, 0.8);
  rig.point(p, '#ff8a30', 10, 13.5, 1.75, 10.5, 9, true, 1024);
  const { roof } = finish(ctx, rig, mats, ground, view);
  const look = { passes: rig.passes, ...L.lookDay };
  look.onPass = (pp) => { if (roof) roof.visible = pp === 0; };
  return { scene: rig.scene, camera: cam, look };
}

export const SCENES = [
  { id: 'day', label: '1 낮 습격' },
  { id: 'night', label: '2 밤 습격' },
  { id: 'dark', label: '3 암흑기 내정' },
  { id: 'small', label: '덤 1 · 9×9 밤 습격' },
  { id: 'placeA', label: '덤 2-① 포탑 놓기(벽 위)' },
  { id: 'placeB', label: '덤 2-② 포탑 놓기(바닥)' },
];

export function buildScene(id, o, w, h) {
  switch (id) {
    case 'day': return raidBig('day', o, w, h);
    case 'night': return raidBig('night', o, w, h);
    case 'dark': return darkEra(o, w, h);
    case 'small': return raidSmall(o, w, h);
    case 'placeA': return placing('A', o, w, h);
    case 'placeB': return placing('B', o, w, h);
    default: return raidBig('night', o, w, h);
  }
}
