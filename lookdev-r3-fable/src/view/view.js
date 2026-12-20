// The view: a draw list comes in, a 3D picture goes out. It never computes game rules.
//
//   sync(list)  moves every object, light and effect to what the list says
//   render()    draws one frame (3D scene -> bloom -> finish)
//
// Static things (the tile map) are rebuilt only when the map in the list changes.
// Moving things are instanced batches whose matrices are rewritten every frame.
import * as THREE from 'three';
import { makeMaterials } from './materials.js';
import { buildWorld } from './world.js';
import { Ground } from './ground.js';
import { LightRig } from './lights.js';
import { Post } from './post.js';
import { Actors } from './actors.js';
import { Fx } from './fx.js';
import { Overlay } from './overlay.js';
import { TILE_PX } from './dims.js';

export class View {
  constructor(canvas, { ss = 1 } = {}) {
    const w = Math.round(1920 * ss), h = Math.round(1080 * ss);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, h, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.info.autoReset = false; // count every pass of a frame: shadows, scene, post
    this.renderer.setClearColor(0x000000, 1);
    this.scene = new THREE.Scene();
    const hh = 1080 / TILE_PX / 2, hw = 1920 / TILE_PX / 2;
    this.camera = new THREE.OrthographicCamera(-hw, hw, hh, -hh, 1, 200);
    this.camera.up.set(0, 0, -1);
    this.mats = makeMaterials();
    this.ground = new Ground(this.mats, this.scene);
    this.rig = new LightRig(this.scene, this.mats);
    this.actors = new Actors(this.scene, this.mats);
    this.fx = new Fx(this.scene, this.mats);
    this.overlay = new Overlay(this.scene, this.mats);
    this.post = new Post(this.renderer, this.scene, this.camera, w, h, ss > 1 ? 0 : 4);
    this.world = null;
    this.worldKey = '';
    this.look = null;
    this.frame = { drawCalls: 0, triangles: 0 };
  }

  sync(list) {
    const key = `${list.map.key}:${list.map.rev}`;
    if (key !== this.worldKey) {
      if (this.world) { this.scene.remove(this.world.group); this.world.dispose(); }
      this.world = buildWorld(list.map, this.mats);
      this.scene.add(this.world.group);
      this.worldKey = key;
      this.ground.layout(this.world.info.bounds, list.map.tracks);
      this.rig.setMap(list.map, this.world.info);
    }
    const info = this.world.info;
    // camera: straight down at tilt 90; lower tilts look from the south side
    const tilt = (list.camera.tilt * Math.PI) / 180;
    this.camera.position.set(list.camera.x, Math.sin(tilt) * 80, list.camera.y + Math.cos(tilt) * 80);
    this.camera.lookAt(list.camera.x, 0, list.camera.y);
    this.camera.updateMatrixWorld();

    this.ground.update(list.machine.travel);
    this.actors.sync(list, info);
    this.fx.sync(list, info, this.camera);
    this.overlay.sync(list, info);
    const look = (this.look = this.rig.apply(list, info, { x: list.camera.x, z: list.camera.y }));

    // glow circuits: unlit meshes, their brightness is just a number per frame
    const m = this.mats.m, lit = list.light.rooms === 'lit', combat = list.light.lever === 'down';
    if (this.world.roof) this.world.roof.visible = !lit;
    m.glowRoom.color.setScalar(lit ? 1 : 0.0);
    m.glowGen.color.setScalar((combat ? 1.25 : 0.6) * (this.rig.genPulse ?? 1));
    m.glowHead.color.setScalar(list.light.headlights ? 1 : 0.0);
    m.glowTail.color.setScalar(list.machine.moving ? 1 : 0.0);
    m.glowLeverUp.color.setScalar(combat ? 0.02 : 1);
    m.glowLeverDown.color.setScalar(combat ? 1 : 0.02);
    m.cable.emissiveIntensity = list.light.power ? 0.4 : 0;
    this.mats.tx.pulse.offset.x = -((list.time * 0.55) % 1);
    m.chitin.emissiveIntensity = look.chitin;
    // sky share per surface class (uniforms only, no shader change)
    for (const k of ['floor', 'matteIn', 'metalIn']) m[k].aoMapIntensity = 1 - look.indoor;
    for (const k of ['fur', 'gear']) m[k].aoMapIntensity = 1 - look.actorSky;
    m.ground.color.setScalar(look.groundDim);
    m.rock.color.setScalar(look.groundDim);
    this.actors.setLook(look);
  }

  render() {
    this.renderer.info.reset();
    this.post.render(this.look);
    const r = this.renderer.info.render;
    this.frame = { drawCalls: r.calls, triangles: r.triangles };
  }

  /** Structure numbers of the last frame. */
  info() {
    const c = this.rig.count();
    return {
      drawCalls: this.frame.drawCalls,
      triangles: this.frame.triangles,
      lights: c.lights,
      shadowLights: c.shadowLights,
      pointShadows: c.pointShadows,
      textures: this.renderer.info.memory.textures,
      programs: this.renderer.info.programs.length,
      postStages: this.post.stages,
    };
  }
}
