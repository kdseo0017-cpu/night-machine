// The view: a draw list comes in, a 3D picture goes out. It never computes game rules.
//
//   sync(list)   moves every object, light and effect to what the list says
//   render()     what lies under the dark -> 3D scene -> bright -> blur -> blur -> finish
//   resize(w, h) follows the window
//
// Static things (the tile map, its light maps, its outline seen from the dark) are rebuilt only when the map changes.
// Nothing in sync() or render() keeps anything from one frame to the next: the same list always gives the same picture.
import * as THREE from 'three';
import { makeMaterials } from './materials.js';
import { buildWorld } from './world.js';
import { Ground } from './ground.js';
import { LightRig } from './lights.js';
import { LightMaps } from './lightmap.js';
import { Post } from './post.js';
import { Actors } from './actors.js';
import { Pods } from './pods.js';
import { Ruts } from './ruts.js';
import { Fx } from './fx.js';
import { Beams } from './beams.js';
import { Batch } from './batch.js';
import { shared } from './lit.js';
import { GAZE, SHEET } from './look.js';
import { CH } from './props.js';
import { FRAME_W, FRAME_H } from './dims.js';
import { makeRelief } from './relief.js';
import { DK, HullField, snagTexture } from './darkfield.js';
import { Under, UNDER } from './under.js';
import { Sheet } from './sheet.js';
import { loadField } from './baked.js';
import { hash2, fbm } from '../core/rng.js';

export class View {
  constructor(canvas, { ss = 1, quality = 'high', way = 'sheet' } = {}) {
    this.ss = ss;
    way = { plates: 1, cloud: 2 }[way] || 0; // the ways that were tried for the dark
    this.quality = quality;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(1);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.info.autoReset = false; // count every pass of a frame
    this.renderer.setClearColor(0x000000, 1);
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 260);
    this.camera.up.set(0, 0, -1);
    this.mats = makeMaterials();
    this.ground = new Ground(this.mats, this.scene);
    this.rig = new LightRig(this.scene, quality);
    this.maps = new LightMaps();
    this.actors = new Actors(this.scene, this.mats);
    this.pods = new Pods(this.scene, this.mats);
    this.ruts = new Ruts(this.scene);
    this.fx = new Fx(this.scene, quality, way);
    this.beams = new Beams(this.scene, quality);
    this.hull = new HullField();
    this.under = new Under(this.renderer, quality);
    this.sheet = new Sheet(this.scene, quality, way);
    this.sheet.addUnder(this.scene);
    DK.uDkSnag.value = snagTexture(hash2, fbm);
    // the sheet lies on these: the big rocks always, the base only when it is being swallowed
    for (const b of this.ground.rocks) b.mesh.layers.enable(UNDER);
    this.onDeck = [this.actors.b.tBase, this.actors.b.moBase, this.actors.b.tHead, this.actors.b.moTube, this.pods.body];
    this.post = new Post(this.renderer, this.scene, this.camera, quality);
    this.world = null;
    this.mapRef = null;
    this.frame = { drawCalls: 0, triangles: 0 };
    this.width = this.height = 0;
    this.px = 36; // CSS pixels per tile at zoom 1
    this.zoom = 1;
    this.half = { x: 27, y: 15 }; // half the picture, in tiles, at the current zoom
    this.covered = (x, y) => this.reach(x, y) > 0.25;
    this.bakedBytes = 0;
    this.fields = {};
  }

  /** w, h: the size of the picture in CSS pixels. The frame of 53.3 x 30 tiles always fits inside it. */
  resize(w, h) {
    w = Math.max(16, Math.round(w)); h = Math.max(16, Math.round(h));
    if (w === this.width && h === this.height) return;
    this.width = w; this.height = h;
    const pw = Math.round(w * this.ss), ph = Math.round(h * this.ss);
    this.renderer.setSize(pw, ph, false);
    const px = Math.min(w / FRAME_W, h / FRAME_H), hw = w / px / 2, hh = h / px / 2;
    Object.assign(this.camera, { left: -hw, right: hw, top: hh, bottom: -hh });
    this.px = px;
    this.zoom = 0; // forces the next sync to set the projection
    // 4x MSAA is a quality option: not at q=low, and not when the picture is already rendered larger (ss > 1)
    this.post.resize(pw, ph, this.quality !== 'low' && this.ss <= 1);
  }

  /** Get the baked folds onto the graphics card (once). */
  load() {
    return (this.loaded ||= (async () => {
      for (const [name, u, k] of [['lip', DK.uDkFold, DK.uDkFoldK], ['lie', DK.uDkLie, DK.uDkLieK]]) {
        const f = await loadField(this.renderer, name, this.quality);
        this.fields[name] = f; u.value = f.texture; k.value.set(f.height, f.slope, f.slope, 0); this.bakedBytes += f.bytes;
      }
    })());
  }

  /** How many tiles the closing edge lies past a place of the deck (the same field the shader reads, without its scallops). */
  reach(x, z) { const D = this.dark; return D && D.lid > 0 ? this.hull.at(x, z) + 11.6 * D.lid : -9; }

  sync(list) {
    if (list.map !== this.mapRef) {
      if (this.world) { this.scene.remove(this.world.group); this.world.dispose(); }
      this.world = buildWorld(list.map, this.mats);
      this.scene.add(this.world.group);
      this.mapRef = list.map;
      this.maps.bake(list.map, this.world.info);
      this.hull.build(list.map, this.world.info.gen);
    }
    const info = this.world.info, L = list.light, cam = this.camera, zoom = list.camera.zoom || 1, tilt = (list.camera.tilt * Math.PI) / 180;
    if (zoom !== this.zoom) {
      this.zoom = cam.zoom = zoom;
      cam.updateProjectionMatrix();
      shared.uPx.value = this.px * this.ss * zoom;
      this.half.x = (cam.right - cam.left) / 2 / zoom; this.half.y = (cam.top - cam.bottom) / 2 / zoom;
    }
    const cx = list.camera.x, cz = list.camera.y;
    cam.position.set(cx, Math.sin(tilt) * 100, cz + Math.cos(tilt) * 100);
    cam.lookAt(cx, 0, cz);
    cam.updateMatrixWorld();
    const e = cam.matrixWorld.elements;
    shared.uCamRight.value.set(e[0], e[1], e[2]); shared.uCamUp.value.set(e[4], e[5], e[6]); shared.uCamFwd.value.set(-e[8], -e[9], -e[10]);

    this.dark = list.dark;
    this.fade = list.fade;
    this.rig.apply(list, info, this.half);

    // glowing parts: one brightness (or colour) per channel
    const ch = this.mats.chan;
    ch[CH.GEN].setScalar(this.rig.genGlow);
    ch[CH.HEAD].setScalar(L.headlights);
    ch[CH.TAIL].setScalar(Math.min(1, list.machine.speed / 0.3) * list.machine.engine);
    ch[CH.LEVER_UP].setScalar(L.gen); ch[CH.LEVER_DOWN].setScalar(0.03);
    ch[CH.CABLE].setScalar(0); ch[CH.ON].setScalar(0); ch[CH.DOOR].setScalar(0);
    for (const r of info.rooms) { ch[CH.lamp(r.index)].copy(this.rig.lampGlow[r.index]); ch[CH.dev(r.index)].setScalar(this.rig.devGlow[r.index]); }

    this.ground.layout(info.bounds, list.ground, list.machine.dir);
    this.ground.update(list.machine.offset, list.camera, this.half);
    if (!shared.uRelief.value) shared.uRelief.value = makeRelief(this.renderer, this.quality === 'low' ? 512 : 1024);
    // the relief lies fixed in the world: it slides under the machine with the ground
    shared.uReliefK.value.set(list.machine.offset.x, list.machine.offset.y, 1, 0.9);
    this.actors.sync(list, info, this.rig.now, this.covered);
    this.pods.sync(list);
    this.ruts.sync(list);
    // Anchored, the hull stands a little higher on its jacks. [mock-up cheat] Instead of raising the hull and everything on
    // it, the ground and what lies on it go down by the same amount.
    const lift = -this.pods.lift;
    this.ground.sink(lift);
    this.ruts.mesh.position.y = lift;
    this.fx.sync(list, info, this.rig.now, this.half, this.hull);
    this.beams.sync(list, this.rig.now, this.rig.coneN);

    // the passing gaze
    const n = Math.min(4, list.gaze.length), gs = GAZE.strength * (list.safe ? 0.55 : 1);
    for (let i = 0; i < n; i++) {
      const g = list.gaze[i];
      shared.uGazeA.value[i].set(g.x, g.y, g.radius, g.width * (list.safe ? 1.6 : 1));
      shared.uGazeB.value[i].set(g.angle, g.span, g.strength * gs, g.ghost);
    }
    shared.uGazeN.value = n;
    shared.uGazeCol.value.set(GAZE.color.r, GAZE.color.g, GAZE.color.b);

    // the dark
    const D = list.dark, taken = !!D && D.lid > 0;
    this.sheet.sync(list, this.half, lift, SHEET);
    this.under.sync(list, this.half, lift);
    // while the lid closes, the sheet lies on the base; when nothing of it is left to see, the base is not drawn any more
    for (const o of this.world.group.children) if (o.name === 'solids') { if (taken) o.layers.enable(UNDER); else o.layers.disable(UNDER); }
    for (const b of this.onDeck) if (taken) b.mesh.layers.enable(UNDER); else b.mesh.layers.disable(UNDER);
    const shut = taken && D.lid >= 0.999;
    for (const o of this.world.group.children) o.layers[shut ? 'disable' : 'enable'](0);
    for (const b of [...Object.values(this.actors.b), ...this.actors.bodies, this.pods.body, this.pods.plate, this.pods.jack, this.pods.foot]) b.mesh.layers[shut ? 'disable' : 'enable'](0);
    this.darkOn = !!D && D.on;
  }

  render() {
    this.renderer.info.reset();
    if (this.darkOn) this.under.render(this.scene);
    this.post.render(this.rig.now, this.fade);
    const r = this.renderer.info.render;
    this.frame.drawCalls = r.calls;
    this.frame.triangles = r.triangles;
  }

  /** Build every shader the scene can need now, so that a lamp that goes out does not stutter. */
  warm() {
    const spots = this.rig.spots, was = spots.map((s) => s.visible), hidden = [];
    this.scene.traverse((o) => { if (!o.isLight && !o.visible) { hidden.push(o); o.visible = true; } });
    this.renderer.setRenderTarget(this.post.rt);
    for (let n = 0; n <= spots.length; n += spots.length) { for (const s of spots) s.visible = n > 0; this.renderer.compile(this.scene, this.camera); }
    this.renderer.setRenderTarget(null);
    for (const o of hidden) o.visible = false;
    for (let i = 0; i < spots.length; i++) spots[i].visible = was[i];
  }

  /** Structure numbers of the last frame. */
  info() {
    const c = this.rig.count();
    return {
      drawCalls: this.frame.drawCalls, triangles: this.frame.triangles, lights: c.lights, shadowLights: c.shadowLights, activeLights: c.activeLights,
      textures: this.renderer.info.memory.textures, programs: this.renderer.info.programs.length, postPasses: this.post.passes, monsters: this.actors.monsters, msaa: this.post.samples,
      bakedMB: Math.round(this.bakedBytes / 104857.6) / 10, // graphics memory of the baked pictures
      warnings: Batch.warnings.slice(),
    };
  }
}
