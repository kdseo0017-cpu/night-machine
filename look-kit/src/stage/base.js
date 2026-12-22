// A base for the page, put together from the kit: floor, walls, doors, pods and anchors come from the kit's modules;
// hull plates, the room light strips and the power lines are round 7's (one solid mesh, one glowing mesh).
// Nothing here is a rule of the game.
import * as THREE from 'three';
import { Mesher, paint, tone, glow } from '../kit/geo.js';
import { P } from '../kit/common.js';
import * as wall from '../kit/wall.js';
import * as door from '../kit/door.js';
import * as deck from '../kit/deck.js';
import * as pod from '../kit/pod.js';
import * as anchor from '../kit/anchor.js';
import { WALL_H, GROUND_Y, POD } from '../view/dims.js';
import { ROOM } from '../view/look.js';
import { sharedUniforms } from '../view/lit.js';
import { hash2 } from '../core/rng.js';
import { tileAt, isWall, isDoor, isDeck } from '../core/tiles.js';

const CH = { HEAD: 0, TAIL: 1, CABLE: 2, lamp: (r) => 3 + r, COUNT: 20 };
const COPPER_DARK = paint('#4a2c18', 0.5, 0.4), LAMP_OFF = paint('#8c8a84', 0.35);
const G = { one: glow('#ffffff', 1), cable: glow('#ff7a1c', 2.6), head: glow('#fff1cc', 6), tail: glow('#ff3a20', 3.5) };

function emitMaterial() {
  const chan = Array.from({ length: CH.COUNT }, () => new THREE.Vector3());
  const m = new THREE.ShaderMaterial({
    name: 'emit',
    uniforms: { ...sharedUniforms('uTime'), uChan: { value: chan }, uFront: { value: -1e9 } },
    vertexColors: true,
    vertexShader: /* glsl */ `
      attribute vec2 aX; // channel, distance along the power line (cables only)
      uniform vec3 uChan[${CH.COUNT}];
      varying vec3 vCol; varying vec2 vCable;
      void main() {
        int ch = int(aX.x + 0.5);
        vCol = color * uChan[ch];
        vCable = vec2(ch == ${CH.CABLE} ? 1.0 : 0.0, aX.y);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uFront; uniform float uTime;
      varying vec3 vCol; varying vec2 vCable;
      void main() {
        vec3 c = vCol;
        if (vCable.x > 0.5) {
          // the power line lights up from the heart outward, with a hot head; pulses keep running along it
          float d = uFront - vCable.y, on = smoothstep(0.0, 0.25, d), head = exp(-max(d, 0.0) * 1.6) * step(0.0, d);
          float pulse = pow(0.5 + 0.5 * sin(vCable.y * 1.9 - uTime * 6.0), 6.0);
          c *= on * (0.75 + 0.6 * pulse + 2.2 * head);
        }
        gl_FragColor = vec4(c, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  return { m, chan };
}

/**
 * plan: { rows: ['###', ...]  # wall, D door, . floor, blank = outside
 *         rooms: rows of letters, names: { a: { floor, accent } }, corners: [[x, z, sx, sz]] pods, core: { x, w, z0, z1 },
 *         floorLines: [[[x, y], ...]], trays: [[ax, ay, bx, by, distance]], heart: { x, z }, plain: no hull parts }
 */
export class Base {
  constructor(view, plan) {
    this.view = view; this.plan = plan;
    const { rows } = plan, h = rows.length, w = rows[0].length;
    this.w = w; this.h = h;
    this.group = new THREE.Group();
    view.scene.add(this.group);
    const letters = [...new Set(plan.rooms.join('').replace(/[ .]/g, ''))];
    this.rooms = letters.map((l, i) => ({ letter: l, index: i + 1, name: plan.names[l].floor, accent: plan.names[l].accent || null, warm: 1, emergency: 0, sx: 0, sz: 0, n: 0 }));
    const info = (this.info = { roomIndex: rows.map((r) => [...r].map(() => 0)), lamps: [], pylons: [], gen: plan.heart || null });
    this.tiles = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const r = this.rooms.find((q) => q.letter === plan.rooms[y][x]);
      if (r) { info.roomIndex[y][x] = r.index; r.sx += x + 0.5; r.sz += y + 0.5; r.n++; }
      const c = rows[y][x];
      if (c === '.') { const f = plan.floors?.[y]?.[x], n = f && plan.names[f]; this.tiles.push({ x: x + 0.5, z: y + 0.5, room: n ? n.floor : r ? r.name : 'deck' }); }
    }
    for (const r of this.rooms) { r.x = r.sx / r.n; r.z = r.sz / r.n; r.dist = plan.heart ? Math.hypot(r.x - plan.heart.x, r.z - plan.heart.z) : 0; }
    if (plan.heart) for (const sx of [-1, 1]) for (const sz of [-1, 1]) info.pylons.push({ x: plan.heart.x + sx * 1.12, z: plan.heart.z + sz * 1.12, r: 0.2 });
    this.damage = new Map(); // 'x,y' -> 1..3 | 'wreck'
    this.damageRev = 0; this.shownRev = -1;
    this.doors = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (isDoor(rows, x, y)) this.doors.push({ x: x + 0.5, z: y + 0.5, yaw: isWall(rows, x - 1, y) || isWall(rows, x + 1, y) ? 0 : Math.PI / 2, open: 0, lock: 0, hurt: 0, tx: x, ty: y });
    this.wallRig = wall.build({ cap: 128 }); this.doorRig = door.build({}); this.deckRig = deck.build({ cap: w * h });
    this.group.add(this.wallRig, this.doorRig, this.deckRig);
    this.pods = (plan.corners || []).map(([x, z, sx, sz]) => { const c = pod.podAt(x, z, sx, sz); return { x: c.x, z: c.z, cx: c.x, cy: c.z, sx, sz, side: sx, ax: x, az: z - sz * pod.ANCHOR_ALONG }; });
    if (this.pods.length) { this.podRig = pod.build({ cap: this.pods.length }); this.anchorRig = anchor.build({ cap: this.pods.length }); this.group.add(this.podRig, this.anchorRig); }
    this.statics();
    view.bake({ rows, w, h }, info);
    this.deckRig.begin();
    for (const t of this.tiles) deck.pose(this.deckRig, t);
    for (const e of plan.edges || []) deck.pose(this.deckRig, e);
    this.deckRig.end();
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (rows[y][x] !== ' ') { x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); z0 = Math.min(z0, y); z1 = Math.max(z1, y + 1); }
    this.bounds = { x0, x1, z0, z1 };
  }

  hurt(x, y, stage) { const k = `${x},${y}`; if ((this.damage.get(k) || 0) === stage) return; if (stage) this.damage.set(k, stage); else this.damage.delete(k); this.damageRev++; }

  statics() {
    const S = new Mesher(), E = new Mesher(), { rows } = this.plan, { w, h } = this, info = this.info;
    const lampBox = (ch, x, y, z, sx, sy, sz, g, base, o) => { S.box(x, y, z, sx, sy, sz, base, o); E.extra = ch; E.box(x, y, z, sx, sy, sz, g, o); };
    // room light: a slim strip built into the top inner edge of the walls of every room
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const room = info.roomIndex[y][x];
      if (!room) continue;
      for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
        if (!isWall(rows, x + dx, y + dy)) continue;
        const ex = x + 0.5 + dx * 0.5, ez = y + 0.5 + dy * 0.5, along = dy !== 0;
        S.box(ex - dx * 0.05, WALL_H - 0.2, ez - dy * 0.05, along ? 1 : 0.14, 0.05, along ? 0.14 : 1, P.steelD, { bevel: 0.015 });
        lampBox(CH.lamp(room), ex - dx * 0.05, WALL_H - 0.15, ez - dy * 0.05, along ? 1 : 0.08, 0.05, along ? 0.08 : 1, G.one, LAMP_OFF, { bevel: 0.015 });
        info.lamps.push({ x: ex - dx * 0.2, z: ez - dy * 0.2, room });
      }
    }
    if (!this.plan.plain) this.hull(S, lampBox);
    this.cables(S, E);
    const mesh = (m, mat, cast, opts) => {
      const o = new THREE.Mesh(m.geometry(opts), mat);
      o.castShadow = cast; o.receiveShadow = cast; o.frustumCulled = false; o.matrixAutoUpdate = false;
      this.group.add(o);
      return o;
    };
    mesh(S, this.view.mats.solid, true, {});
    this.emit = emitMaterial();
    mesh(E, this.emit.m, false, { normals: false, mat: false, extra: true }).renderOrder = 2;
  }

  hull(S, lampBox) {
    const { rows, core } = this.plan, { w, h } = this;
    for (let y = 0; y < h; y++) {
      let a = -1, b = -1;
      for (let x = 0; x < w; x++) if (isDeck(rows, x, y)) { if (a < 0) a = x; b = x + 1; }
      if (a >= 0) S.box((a + b) / 2, (GROUND_Y - 0.05) / 2, y + 0.5, b - a + 0.02, -GROUND_Y - 0.05, 1.0, P.hull, { bevel: 0 });
    }
    // bumper beams along the front and rear edges; they stop short of a corner with a pod, so its nose shows
    const gap = POD.wid - POD.side + 0.06, corner = (x, z) => this.pods.some((p) => p.ax === x && p.az + p.sz * pod.ANCHOR_ALONG === z);
    const beam = (x0, x1, z, zv) => { const a = x0 + (corner(x0, zv) ? gap : -0.15), b = x1 - (corner(x1, zv) ? gap : -0.15); if (b - a > 0.3) S.box((a + b) / 2, -0.05, z, b - a, 0.24, 0.3, P.steelD); };
    beam(0, w, -0.15, 0); beam(0, w, h + 0.15, h);
    this.headlamps = []; this.exhausts = [];
    for (const fx of [core.x + core.w * 0.24, core.x + core.w * 0.76]) {
      S.box(fx, 0.62, -0.2, 0.56, 0.42, 0.4, P.yellow);
      S.box(fx, 0.86, -0.2, 0.64, 0.07, 0.46, P.steelD);
      lampBox(CH.HEAD, fx, 0.62, -0.41, 0.38, 0.24, 0.04, G.head, P.glass, { bevel: 0.01 });
      lampBox(CH.HEAD, fx, 0.9, -0.34, 0.3, 0.016, 0.07, tone(G.head, 0.5), P.glass, { bevel: 0 });
      this.headlamps.push({ x: fx, z: -0.43 });
    }
    for (const ex of [core.x + core.w * 0.36, core.x + core.w * 0.64]) {
      S.cyl(ex, 0.55, h + 0.24, 0.17, 1.4, 12, P.iron, { top: P.black });
      S.cyl(ex, 1.2, h + 0.24, 0.2, 0.1, 12, P.orange, { cap: false });
      S.box(ex, 0.32, h + 0.12, 0.48, 0.54, 0.24, P.steelD);
      lampBox(CH.TAIL, ex + 0.42, 0.56, h + 0.04, 0.2, 0.05, 0.08, G.tail, P.glass, { bevel: 0.015 });
      this.exhausts.push({ x: ex, z: h + 0.24 });
    }
  }

  cables(S, E) {
    let min = 0, max = 1;
    const strip = (x0, z0, x1, z1, y, width, d0, d1) => {
      const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1, nx = ((-dz / l) * width) / 2, nz = ((dx / l) * width) / 2, ex = ((dx / l) * width) / 2, ez = ((dz / l) * width) / 2;
      const a = [x0 - ex + nx, y, z0 - ez + nz], b = [x1 + ex + nx, y, z1 + ez + nz], c = [x1 + ex - nx, y, z1 + ez - nz], d = [x0 - ex - nx, y, z0 - ez - nz];
      S.quad(a, b, c, d, [0, 1, 0], COPPER_DARK);
      E.extra = CH.CABLE;
      const at = (p, v) => { E.extra2 = v; return E.v(p[0], y + 0.002, p[2], 0, 1, 0, G.cable); };
      const i0 = at(a, d0); at(b, d1); at(c, d1); at(d, d0);
      E.q(i0, i0 + 1, i0 + 2, i0 + 3);
      E.extra2 = 0;
      min = Math.min(min, d0); max = Math.max(max, d1);
    };
    for (const line of this.plan.floorLines || []) {
      let total = 0;
      for (let i = 0; i + 1 < line.length; i++) total += Math.hypot(line[i + 1][0] - line[i][0], line[i + 1][1] - line[i][1]);
      let d = -total;
      for (let i = 0; i + 1 < line.length; i++) {
        const [ax, az] = line[i], [bx, bz] = line[i + 1], l = Math.hypot(bx - ax, bz - az), horiz = Math.abs(bx - ax) > Math.abs(bz - az), cx = (ax + bx) / 2, cz = (az + bz) / 2;
        S.box(cx, 0.004, cz, horiz ? l + 0.26 : 0.26, 0.008, horiz ? 0.26 : l + 0.26, P.black, { bevel: 0 });
        strip(ax, az, bx, bz, 0.012, 0.1, d, d + l);
        const n = Math.max(1, Math.round(l / 0.5));
        for (let k = 0; k < n; k++) { const f = (k + 0.5) / n; S.box(ax + (bx - ax) * f, 0.02, az + (bz - az) * f, horiz ? 0.2 : 0.36, 0.04, horiz ? 0.36 : 0.2, tone(P.steel, 0.9 + hash2(k, i, 91) * 0.2)); }
        d += l;
      }
    }
    const yT = WALL_H + 0.045;
    for (const [ax, ay, bx, by, d] of this.plan.trays || []) {
      const x0 = ax + 0.5, z0 = ay + 0.5, x1 = bx + 0.5, z1 = by + 0.5, horiz = ay === by, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
      S.box(cx, yT, cz, horiz ? 1.3 : 0.3, 0.06, horiz ? 0.3 : 1.3, P.steelD, { bevel: 0.015 });
      for (const s of [-1, 1]) S.box(cx + (horiz ? 0 : s * 0.13), yT + 0.045, cz + (horiz ? s * 0.13 : 0), horiz ? 1.3 : 0.045, 0.045, horiz ? 0.045 : 1.3, P.steel, { bevel: 0.012 });
      S.box(cx, yT + 0.05, cz, horiz ? 0.09 : 0.34, 0.04, horiz ? 0.34 : 0.09, P.steelL, { bevel: 0.012 });
      strip(x0, z0, x1, z1, yT + 0.034, 0.11, d, d + 1);
      for (const [tx, ty] of [[ax, ay], [bx, by]]) if (isDoor(this.plan.rows, tx, ty)) S.box(tx + 0.5, WALL_H - 0.05, ty + 0.5, horiz ? 1 : 0.36, 0.12, horiz ? 0.36 : 1, P.steelD);
    }
    this.line = { min, max };
  }

  /** s: { time, travel, speed (0..1), anchor: 0..1, cable: 0..1 how far the power lines are lit, headlights: 0..1 } */
  sync(s) {
    const { rows } = this.plan;
    if (this.shownRev !== this.damageRev) {
      this.shownRev = this.damageRev;
      const outer = (x, y) => { for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (tileAt(rows, x + a, y + b) === ' ') return true; return false; };
      this.wallRig.begin();
      for (const q of wall.layout(this.w, this.h, (x, y) => tileAt(rows, x, y) === '#', outer, (x, y) => this.damage.get(`${x},${y}`) || 0)) wall.pose(this.wallRig, q);
      this.wallRig.end();
    }
    this.doorRig.begin();
    for (const d of this.doors) { d.hurt = this.damage.get(`${d.tx},${d.ty}`) || 0; door.pose(this.doorRig, d, s.time); }
    this.doorRig.end();
    const ph = pod.anchorPhases(s.anchor || 0);
    this.lift = ph.lift;
    if (this.podRig) {
      this.podRig.begin(); this.anchorRig.begin();
      for (const p of this.pods) {
        pod.pose(this.podRig, { x: p.x, y: -ph.lift, z: p.z, travel: s.travel || 0 });
        anchor.pose(this.anchorRig, { x: p.ax, z: p.az, side: p.side, ...ph }, s.time);
      }
      this.podRig.end(); this.anchorRig.end();
    }
    const ch = this.emit.chan;
    ch[CH.HEAD].setScalar(s.headlights || 0);
    ch[CH.TAIL].setScalar(Math.min(1, (s.speed || 0) / 0.3));
    ch[CH.CABLE].setScalar(1);
    this.emit.m.uniforms.uFront.value = s.cable > 0 ? this.line.min + (this.line.max - this.line.min + 0.5) * s.cable : -1e9;
  }
  /** After the lights are worked out: how bright the strips glow. */
  glow() { for (const r of this.rooms) this.emit.chan[CH.lamp(r.index)].copy(this.view.lights.lampGlow[r.index]); }

  dispose() {
    this.view.scene.remove(this.group);
    this.group.traverse((o) => { if (o.dispose && o.isInstancedMesh) o.dispose(); else if (o.geometry) o.geometry.dispose(); });
    this.emit.m.dispose();
  }
}
export { ROOM };
