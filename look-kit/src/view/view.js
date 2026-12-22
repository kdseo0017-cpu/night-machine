// The kit's stage: takes what a scene says for one frame and draws it. It is round 7's view without the game's draw
// list: the things come from the kit, the rest (ground, ruts, room light, smoke, beams, finish) is round 7's.
import * as THREE from 'three';
import { Ground } from './ground.js';
import { LightRig } from './lights.js';
import { LightMaps } from './lightmap.js';
import { Post } from './post.js';
import { Ruts } from './ruts.js';
import { Fx } from './fx.js';
import { Beams } from './beams.js';
import { Batch } from './batch.js';
import { shared, lit } from './lit.js';
import { makeRelief } from './relief.js';
import { TIER, C } from './look.js';
import { FRAME_W, FRAME_H, GROUND_Y } from './dims.js';

const mixC = (out, a, b, t) => out.copy(a).lerp(b, t);
const BLACK = new THREE.Color(0, 0, 0);
/** Two light tiers mixed: t = 0 is a, 1 is b. A sun that is gone in one of them fades out. */
export function mixTier(out, a, b, t) {
  for (const k of ['exposure', 'skyIn', 'spill', 'bloom', 'ao', 'vignette', 'eyes', 'cone', 'beam', 'mote']) out[k] = a[k] + (b[k] - a[k]) * t;
  out.hemiSky = mixC(out._s ||= new THREE.Color(), a.hemiSky, b.hemiSky, t);
  out.hemiGround = mixC(out._g ||= new THREE.Color(), a.hemiGround, b.hemiGround, t);
  out.floor = [0, 1, 2].map((i) => a.floor[i] + (b.floor[i] - a.floor[i]) * t);
  const sun = mixC(out._u ||= new THREE.Color(), a.sun || BLACK, b.sun || BLACK, t);
  out.sun = sun.r + sun.g + sun.b > 0.004 ? sun : null;
  const da = a.sun ? a.sunDir : b.sunDir, db = b.sun ? b.sunDir : a.sunDir;
  out.sunDir = da.map((v, i) => v + (db[i] - v) * t);
  return out;
}
/** Evening: a low, deep sun and a cooler sky, between day and night [Claude, for testing]. */
export const DUSK = { ...TIER.day, exposure: 1.0, hemiSky: C('#7d8fb8', 0.62), hemiGround: C('#6d5c55', 0.25), sun: C('#ff9a56', 1.7), sunDir: [-0.82, 0.32, -0.45], skyIn: 0.6, spill: 0.75, bloom: 0.65, vignette: 0.16, eyes: 2, cone: 0, mote: 0 };
export { TIER };

export class View {
  constructor(canvas, { ss = 1, quality = 'high' } = {}) {
    this.ss = ss;
    this.quality = quality;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(1);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.info.autoReset = false; // count every pass of a frame: shadows, scene, finish
    this.renderer.setClearColor(0x000000, 1);
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 200);
    this.camera.up.set(0, 0, -1);
    this.mats = {
      solid: lit(new THREE.MeshStandardMaterial({ name: 'solid', vertexColors: true, roughness: 0.6, metalness: 0 }), { room: true, vmat: true }),
      ground: lit(new THREE.MeshStandardMaterial({ name: 'ground', vertexColors: true, roughness: 1, metalness: 0 }), { room: true, vmat: false, gaze: true, relief: true }),
      grass: lit(new THREE.MeshStandardMaterial({ name: 'grass', vertexColors: true, roughness: 1, metalness: 0 }), { room: true, vmat: false, gaze: true, relief: true, bend: GROUND_Y - 0.17 }),
    };
    this.ground = new Ground(this.mats, this.scene);
    this.lights = new LightRig(this.scene, quality);
    this.maps = new LightMaps();
    this.ruts = new Ruts(this.scene);
    this.fx = new Fx(this.scene, quality);
    this.fx.rig = this.lights;
    this.beams = new Beams(this.scene, quality);
    this.post = new Post(this.renderer, this.scene, this.camera, quality);
    this.tier = TIER.day;
    this.width = this.height = 0;
    this.half = { x: 27, y: 15 };
    this.frame = { drawCalls: 0, triangles: 0 };
  }

  /** w, h: the size of the picture in CSS pixels. At zoom 1 the frame of 53.3 x 30 tiles always fits inside it. */
  resize(w, h) {
    w = Math.max(16, Math.round(w)); h = Math.max(16, Math.round(h));
    if (w === this.width && h === this.height) return;
    this.width = w; this.height = h;
    const pw = Math.round(w * this.ss), ph = Math.round(h * this.ss);
    this.renderer.setSize(pw, ph, false);
    const px = (this.px = Math.min(w / FRAME_W, h / FRAME_H)), hw = w / px / 2, hh = h / px / 2;
    Object.assign(this.camera, { left: -hw, right: hw, top: hh, bottom: -hh });
    this.zoom = 0;
    this.post.resize(pw, ph, this.quality !== 'low' && this.ss <= 1);
  }

  /** The room light of a base: map = { rows, w, h }, info = { roomIndex, lamps, gen, pylons } (stage/base.js). */
  bake(map, info) { this.maps.bake(map, info); }

  /** The camera first: scenes need this.half to know what is in the picture. */
  look({ x, y, zoom = 1, tilt = 80 }) {
    const cam = this.camera, a = (tilt * Math.PI) / 180;
    if (zoom !== this.zoom) {
      this.zoom = zoom;
      cam.zoom = zoom;
      cam.updateProjectionMatrix();
      shared.uPx.value = this.px * this.ss * zoom;
      this.half.x = (cam.right - cam.left) / 2 / zoom; this.half.y = (cam.top - cam.bottom) / 2 / zoom;
    }
    cam.position.set(x, Math.sin(a) * 80, y + Math.cos(a) * 80);
    cam.lookAt(x, 0, y);
    cam.updateMatrixWorld();
    const e = cam.matrixWorld.elements;
    shared.uCamRight.value.set(e[0], e[1], e[2]);
    shared.uCamUp.value.set(e[4], e[5], e[6]);
    shared.uCamFwd.value.set(-e[8], -e[9], -e[10]);
  }

  /** Start a frame: after this the scene may ask for effects (view.fx) and lamps (view.lights.cone). */
  begin(safe = false) { this.lights.begin(); this.fx.begin(safe); }

  /**
   * f: { time, tier, camera: { x, y }, home, power, gen, genAt, rooms, bounds: { x0, x1, z0, z1 } | null,
   *      offset: { x, y } driven so far, dir: { x, y }, pods: [{ cx, cy }], lift, ground: false hides the waste }
   */
  end(f) {
    const tier = (this.tier = f.tier);
    this.lights.apply(f, this.half);
    const offset = f.offset || { x: 0, y: 0 }, dir = f.dir || { x: 0, y: -1 };
    if (f.ground !== false) {
      this.ground.sync({ ground: { theme: 'waste', life: f.life ?? 1 }, machine: { dir, offset }, camera: f.camera }, f.bounds || { x0: 0, x1: 0, z0: 0, z1: 0 }, this.half);
      const tufts = (this.tufts ||= {}); if (!tufts.o || !tufts.o.parent) tufts.o = this.scene.getObjectByName('wasteLife'); // stones and grass cast shadows only while the sun is up
      if (tufts.o) tufts.o.castShadow = !!f.tier.sun;
      if (!shared.uRelief.value) shared.uRelief.value = makeRelief(this.renderer, this.quality === 'low' ? 512 : 1024);
      shared.uReliefK.value.set(offset.x, offset.y, 1, 0.9);
      this.ground.sink(-(f.lift || 0));
    }
    this.ground.show(f.ground !== false);
    const pods = f.pods || [];
    this.ruts.sync({ machine: { pods, dir, offset } });
    this.ruts.mesh.position.y = -(f.lift || 0);
    this.ruts.mesh.visible = f.ground !== false && pods.length > 0;
    this.fx.end(f.camera, this.half, offset, tier.mote);
    this.beams.sync({ machine: { offset } }, tier, this.lights.coneN);
    this.renderer.info.reset();
    this.post.render(tier);
    const r = this.renderer.info.render;
    this.frame.drawCalls = r.calls; this.frame.triangles = r.triangles;
  }

  /** Build every shader the scene can need now, so that the first lever pull or shot does not stutter. */
  warm() {
    const { spots, sun } = this.lights, hidden = [], sunWas = sun.visible, was = spots.map((s) => s.visible);
    this.scene.traverse((o) => { if (!o.isLight && !o.visible) { hidden.push(o); o.visible = true; } });
    this.renderer.setRenderTarget(this.post.rt);
    for (const day of [true, false]) {
      sun.visible = day;
      for (let n = 0; n <= (day ? 0 : spots.length); n++) {
        for (let i = 0; i < spots.length; i++) spots[i].visible = i < n;
        this.renderer.compile(this.scene, this.camera);
      }
    }
    this.renderer.setRenderTarget(null);
    for (const o of hidden) o.visible = false;
    sun.visible = sunWas;
    for (let i = 0; i < spots.length; i++) spots[i].visible = was[i];
  }

  info() {
    const c = this.lights.count(), m = this.renderer.info.memory;
    return { ...this.frame, ...c, geometries: m.geometries, textures: m.textures, programs: this.renderer.info.programs.length, warnings: Batch.warnings.slice() };
  }
}
