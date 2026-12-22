// The view: a draw list comes in, a 3D picture goes out. It never computes game rules.
//
//   sync(list)   moves every object, light and effect to what the list says
//   render()     draws one frame (3D scene -> bright -> blur -> blur -> finish)
//   resize(w, h) follows the window
//
// Static things (the tile map and its light maps) are rebuilt only when the map in the list changes.
// Moving things are instanced batches; only what changed is sent to the graphics card.
// Nothing in sync() or render() creates an object: every vector, matrix and colour is reused.
import * as THREE from 'three';
import { makeMaterials } from './materials.js';
import { buildWorld } from './world.js';
import { Ground } from './ground.js';
import { LightRig } from './lights.js';
import { LightMaps } from './lightmap.js';
import { Post } from './post.js';
import { Actors, ghostTurret } from './actors.js';
import { Pods } from './pods.js';
import { Ruts } from './ruts.js';
import { Modules } from './modules.js';
import { Fx } from './fx.js';
import { Weapons } from './weapons.js';
import { Beams } from './beams.js';
import { Signs } from './signs.js';
import { Batch } from './batch.js';
import { shared } from './lit.js';
import { TIER, GAZE } from './look.js';
import { CH } from './props.js';
import { FRAME_W, FRAME_H } from './dims.js';
import { BlastShow, CLOUD_FRAME } from './blast.js';
import { makeRelief } from './relief.js';
import { Shock } from './shock.js';
import { loadBake, hasBake } from './baked.js';

export class View {
  constructor(canvas, { ss = 1, quality = 'high' } = {}) {
    this.ss = ss;
    this.quality = quality;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(1);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.info.autoReset = false; // count every pass of a frame: shadows, scene, post
    this.renderer.setClearColor(0x000000, 1);
    this.scene = new THREE.Scene();
    this.scene.matrixWorldAutoUpdate = true;
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 200);
    this.camera.up.set(0, 0, -1);
    this.mats = makeMaterials();
    this.ground = new Ground(this.mats, this.scene);
    this.rig = new LightRig(this.scene, quality);
    this.maps = new LightMaps();
    this.actors = new Actors(this.scene, this.mats);
    this.pods = new Pods(this.scene, this.mats);
    this.ruts = new Ruts(this.scene);
    this.modules = new Modules(this.scene, this.mats);
    this.site = { x0: 0, x1: 0, z0: 0, z1: 0 };
    this.weapons = new Weapons(this.scene, this.mats);
    this.fx = new Fx(this.scene, quality);
    this.beams = new Beams(this.scene, quality);
    this.signs = new Signs(this.scene, ghostTurret());
    this.shock = new Shock(); // round 7: bent air, shake, exposure
    this.post = new Post(this.renderer, this.scene, this.camera, quality, this.shock.U);
    this.blast = this.rig.blast = this.fx.blast = new BlastShow(); // round 7
    this.show = { scene: null, frame: CLOUD_FRAME, exposure: 1, wide: 0 };
    this.world = null;
    this.mapRef = null;
    this.mapRev = -1;
    this.tier = TIER.night;
    this.frame = { drawCalls: 0, triangles: 0 };
    this.width = 0;
    this.height = 0;
    this.px = 36; // CSS pixels per tile at zoom 1
    this.zoom = 1;
    this.half = { x: 27, y: 15 }; // half the picture, in tiles, at the current zoom
  }

  /** w, h: the size of the picture in CSS pixels. The frame of 53.3 x 30 tiles always fits inside it. */
  resize(w, h) {
    w = Math.max(16, Math.round(w)); h = Math.max(16, Math.round(h));
    if (w === this.width && h === this.height) return;
    this.width = w; this.height = h;
    const pw = Math.round(w * this.ss), ph = Math.round(h * this.ss);
    this.renderer.setSize(pw, ph, false);
    const px = Math.min(w / FRAME_W, h / FRAME_H); // CSS pixels per tile
    const hw = w / px / 2, hh = h / px / 2;
    Object.assign(this.camera, { left: -hw, right: hw, top: hh, bottom: -hh });
    this.px = px;
    this.zoom = 0; // forces the next sync to set the projection
    // 4x MSAA is a quality option: not at q=low, and not when the picture is already rendered larger (ss > 1)
    this.post.resize(pw, ph, this.quality !== 'low' && this.ss <= 1);
  }

  /** Round 7: get the baked fire and smoke onto the graphics card (once; scene=blast waits for it). */
  loadBakes() {
    return (this.bakesReady ||= (async () => { const all = {}; for (const k of ['hero', 'near', 'far']) if (hasBake(k)) all[k] = await loadBake(this.renderer, k, this.quality); this.blast.use(all); })());
  }

  sync(list) {
    if (list.map !== this.mapRef || list.map.rev !== this.mapRev) {
      if (this.world) { this.scene.remove(this.world.group); this.world.dispose(); }
      this.world = buildWorld(list.map, this.mats);
      this.scene.add(this.world.group);
      this.mapRef = list.map;
      this.mapRev = list.map.rev;
      this.maps.bake(list.map, this.world.info);
    }
    const info = this.world.info, L = list.light, tier = (this.tier = TIER[L.tier]);

    // camera: straight down at tilt 90; lower tilts look from the south side
    const tilt = (list.camera.tilt * Math.PI) / 180, cam = this.camera, zoom = list.camera.zoom || 1;
    if (zoom !== this.zoom) {
      // how close the camera is: 1 = the game camera of round 5 (36 px per tile on a 1080p screen)
      this.zoom = zoom;
      cam.zoom = zoom;
      cam.updateProjectionMatrix();
      shared.uPx.value = this.px * this.ss * zoom;
      this.half.x = (cam.right - cam.left) / 2 / zoom;
      this.half.y = (cam.top - cam.bottom) / 2 / zoom;
    }
    this.blast.eye = { on: !!(list.stages && list.stages.cam), curve: (hero, baked, safe) => this.shock.curve(hero, baked, safe) };
    this.shock.sync(list, this.blast.bakes ? this.blast.bakes.hero : null, list.camera, this.half, Math.sin(tilt));
    const cx = list.camera.x + this.shock.dx, cz = list.camera.y + this.shock.dz; // only the picture shakes, not the page around it
    cam.position.set(cx, Math.sin(tilt) * 80, cz + Math.cos(tilt) * 80);
    cam.lookAt(cx, 0, cz);
    cam.updateMatrixWorld();
    const e = cam.matrixWorld.elements;
    shared.uCamRight.value.set(e[0], e[1], e[2]);
    shared.uCamUp.value.set(e[4], e[5], e[6]);
    shared.uCamFwd.value.set(-e[8], -e[9], -e[10]);

    this.rig.apply(list, info, this.half);

    // glowing parts: one brightness (or colour) per channel
    const ch = this.mats.chan, U = this.mats.emit.uniforms;
    ch[CH.GEN].setScalar(this.rig.genGlow);
    ch[CH.HEAD].setScalar(L.headlights);
    ch[CH.TAIL].setScalar(Math.min(1, list.machine.speed / 0.3));
    ch[CH.LEVER_UP].setScalar(L.leverLamp.up);
    ch[CH.LEVER_DOWN].setScalar(L.leverLamp.down);
    ch[CH.CABLE].setScalar(1);
    ch[CH.ON].setScalar(L.power);
    ch[CH.DOOR].setScalar(0);
    for (const r of info.rooms) {
      ch[CH.lamp(r.index)].copy(this.rig.lampGlow[r.index]);
      ch[CH.dev(r.index)].setScalar(this.rig.devGlow[r.index]);
    }
    U.uCableFront.value = L.cable > 0 ? info.cable.min + (info.cable.max - info.cable.min + 0.5) * L.cable : -1e9;

    // the ground keeps its big rocks off the base and off a building site next to it
    let bounds = info.bounds;
    const site = list.ground.site;
    if (site) {
      bounds = this.site;
      bounds.x0 = Math.min(info.bounds.x0, site.x); bounds.x1 = Math.max(info.bounds.x1, site.x + site.w);
      bounds.z0 = Math.min(info.bounds.z0, site.y); bounds.z1 = Math.max(info.bounds.z1, site.y + site.h);
    }
    this.ground.sync(list, bounds, this.half);
    if (list.stages && list.stages.dirt && !shared.uRelief.value) shared.uRelief.value = makeRelief(this.renderer, this.quality === 'low' ? 512 : 1024);
    // the relief lies fixed in the world: it slides under the machine with the ground
    shared.uReliefK.value.set(list.machine.offset.x, list.machine.offset.y, list.stages && list.stages.dirt ? 1 : 0, 0.9);
    this.actors.sync(list, info, tier, this.shock);
    this.pods.sync(list);
    this.ruts.sync(list);
    this.modules.sync(list);
    this.weapons.sync(list);
    this.burstInUse = false;
    for (const w of list.weapons) if (w.kind === 'beam' || w.kind === 'thermo') this.burstInUse = true;
    this.farInUse = !!list.event && (list.event.kind === 'grandA' || list.event.kind === 'blast');
    // Anchored, the hull stands a little higher on its jacks. [mock-up cheat] Instead of raising the hull and
    // everything on it, the ground and what lies on it (ruts, pods, jack feet) go down by the same amount.
    this.ground.sink(-this.pods.lift);
    this.ruts.mesh.position.y = -this.pods.lift;
    this.fx.sync(list, info, tier, this.half);
    this.blast.sync(list, this);
    this.stages = list.stages || null;
    this.beams.sync(list, tier, this.rig.coneN);
    this.signs.sync(list, info, this.fx.lift);

    // the shallow gaze: bands of sheen on the ground
    const n = Math.min(4, list.gaze.length);
    for (let i = 0; i < n; i++) {
      const g = list.gaze[i];
      shared.uGazeA.value[i].set(g.x, g.y, g.radius, g.width);
      shared.uGazeB.value[i].set(g.angle, g.span, g.strength * GAZE.strength, g.ghost);
    }
    shared.uGazeN.value = n;
    shared.uGazeCol.value.set(GAZE.color.r, GAZE.color.g, GAZE.color.b);
  }

  render() {
    this.renderer.info.reset();
    const S = this.stages;
    if (S && (S.fire || S.air || S.cam)) {
      this.show.exposure = this.shock.exposure;
      this.show.wide = S.cam ? 0.11 : 0;
      this.show.scene = S.fire && this.blast.any ? this.blast.scene : null;
      this.post.render7(this.tier, this.show);
    } else this.post.render(this.tier);
    const r = this.renderer.info.render;
    this.frame.drawCalls = r.calls;
    this.frame.triangles = r.triangles;
  }

  /** Build every shader the scene can need now, so that the first lever pull or flash does not stutter. */
  warm() {
    const spots = this.rig.spots, was = spots.map((s) => s.visible), hidden = [];
    // things that are hidden right now (a shell, a blast, a sign) get their shaders too
    this.scene.traverse((o) => { if (!o.isLight && !o.visible) { hidden.push(o); o.visible = true; } });
    // shaders differ by where they draw: build them for the picture buffer the scene really goes to, not for the window
    this.renderer.setRenderTarget(this.post.rt);
    // the burst lamp (round 6) is one more light that may or may not be on: build the shaders with and without it
    const burst = this.rig.burstLamp, burstWas = burst.visible;
    // ... and so is the far light of a background event
    const far = this.rig.far, farWas = far.visible;
    for (let f = 0; f < (this.farInUse ? 2 : 1); f++) for (let k = 0; k < (this.burstInUse ? 2 : 1); k++) {
      burst.visible = k === 1;
      far.visible = f === 1;
      for (let n = 0; n <= spots.length; n++) {
        for (let i = 0; i < spots.length; i++) spots[i].visible = i < n;
        this.renderer.compile(this.scene, this.camera);
      }
    }
    burst.visible = burstWas;
    // the clouds and embers laid over the picture (round 7)
    if (this.blast.bakes) this.renderer.compile(this.blast.scene, this.camera);
    far.visible = farWas;
    this.renderer.setRenderTarget(null);
    for (const o of hidden) o.visible = false;
    for (let i = 0; i < spots.length; i++) spots[i].visible = was[i];
  }

  /** Structure numbers of the last frame. */
  info() {
    const c = this.rig.count();
    return {
      drawCalls: this.frame.drawCalls,
      triangles: this.frame.triangles,
      lights: c.lights,
      shadowLights: c.shadowLights,
      textures: this.renderer.info.memory.textures,
      programs: this.renderer.info.programs.length,
      postPasses: this.post.passes,
      activeLights: c.activeLights,
      // extra: what the shared light array holds this frame, and anything that had to grow
      flashes: this.rig.flashN,
      flashAsked: this.rig.asked,
      cones: this.rig.coneN,
      monsters: this.actors.monsters,
      msaa: this.post.samples,
      bakedMB: this.blast.bakes ? Math.round(Object.values(this.blast.bakes).reduce((n, b) => n + b.bytes, 0) / 104857.6) / 10 : 0, // graphics memory of the baked pictures
      warnings: Batch.warnings.slice(),
    };
  }
}
