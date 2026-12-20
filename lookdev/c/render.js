// Approach C: top-down low-poly 3D with real 3D lights and shadows (three.js).
// Models come from models.js (built by a separate agent); this file assembles the scene and lights it.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import * as M from './models.js';
import { resolveScene, rocks, rng, frontRadius } from '../shared/scene.js';
import { drawFog } from '../shared/fog.js';

export const SEARCH = { cold: 0xbfdcff, warm: 0xffd482 };

let R = null;
function setup(canvas) {
  if (R) return R;
  const dpr = canvas.width / 1280;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(dpr);
  renderer.setSize(1280, 720, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const composer = new EffectComposer(renderer);
  const camera = new THREE.PerspectiveCamera(30, 1280 / 720, 1, 200);
  const renderPass = new RenderPass(new THREE.Scene(), camera);
  const bloom = new UnrealBloomPass(new THREE.Vector2(1280, 720), 0.55, 0.45, 0.9);
  const grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uGrain: { value: 0.07 }, uVig: { value: 0.9 }, uSeed: { value: 1.0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uGrain; uniform float uVig; uniform float uSeed; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + uSeed) * 43758.5453); }
      void main(){ vec4 c = texture2D(tDiffuse, vUv); vec2 d = (vUv - 0.5) * vec2(1.25, 1.0);
        float v = 1.0 - uVig * pow(clamp(length(d) * 1.1, 0.0, 1.0), 2.4);
        c.rgb *= v; float l = dot(c.rgb, vec3(0.299, 0.587, 0.114)); c.rgb += (h(gl_FragCoord.xy) - 0.5) * uGrain * smoothstep(0.0, 0.22, l); c.rgb = max(c.rgb, 0.0); gl_FragColor = c; }`,
  });
  composer.addPass(renderPass);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  composer.addPass(grade);
  R = { renderer, composer, camera, renderPass, bloom, grade };
  return R;
}

const DECK_Y = 0.12;
const FACE = { e: 0, s: -Math.PI / 2, n: Math.PI / 2, w: Math.PI };

export async function render(canvas, sceneName, patch = {}) {
  const sc = resolveScene(sceneName, patch.layout ?? 'block', patch);
  const { renderer, composer, camera, renderPass, bloom, grade } = setup(canvas);
  const L = sc.layout;
  const scene = new THREE.Scene();
  const day = sc.time === 'day', dark = sc.time === 'dark';
  scene.background = new THREE.Color(day ? 0x2a2a2c : 0x000000);
  const searchColor = SEARCH[patch.searchColor ?? 'cold'];

  // Camera: top-down, tilted ~20 degrees from vertical toward the south.
  const cx = L.w / 2, cz = L.h / 2;
  const tilt = THREE.MathUtils.degToRad(patch.tilt ?? 20);
  const dist = L.name === 'block' ? 40 : 34;
  camera.position.set(cx, Math.cos(tilt) * dist, cz + Math.sin(tilt) * dist);
  camera.lookAt(cx, 0, cz + (L.name === 'block' ? 0.2 : 0.4));
  camera.updateProjectionMatrix();

  // ---- ground ----
  const groundTex = groundTexture(sc.moving, dark);
  groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping;
  groundTex.repeat.set(10, 10);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ map: groundTex, roughness: 0.95, metalness: 0, color: dark ? 0x000000 : day ? 0xdce2e8 : 0x6a6a6a }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(cx, 0, cz);
  ground.receiveShadow = true;
  scene.add(ground);
  if (!dark) {
    for (const k of rocks(L.name === 'block' ? 7 : 11, 30)) {
      const r = M.makeRock(k.seed);
      r.position.set(k.x * (L.w / 9), 0, k.y * (L.h / 9));
      r.scale.setScalar(0.6 + k.size * 0.8);
      scene.add(r);
    }
    // track ruts behind the machine
    const rutMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false });
    for (const tx of [-0.78, L.w + 0.78]) { const rut = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 30), rutMat); rut.rotation.x = -Math.PI / 2; rut.position.set(tx, 0.005, L.h + 15.5); scene.add(rut); }
  }

  // ---- hull ----
  const hull = M.makeHull(L.w, L.h);
  scene.add(hull);
  if (sc.moving && hull.userData.treads) hull.userData.treads.forEach((g) => { g.position.z += 0.11; });

  // ---- tiles ----
  const wallish = (x, y) => { const t = L.tileAt(x, y); return !!t && (t.kind === 'wall' || t.kind === 'door' || t.kind === 'wreck'); };
  for (const t of L.tiles) {
    const px = t.x + 0.5, pz = t.y + 0.5;
    const mask = { n: wallish(t.x, t.y - 1), s: wallish(t.x, t.y + 1), w: wallish(t.x - 1, t.y), e: wallish(t.x + 1, t.y) };
    let obj = null;
    if (t.kind === 'wall') obj = M.makeWall(mask);
    else if (t.kind === 'wreck') obj = M.makeWreckedWall(mask);
    else if (t.kind === 'door') obj = M.makeDoor(L.doors.find((d) => d.x === t.x && d.y === t.y).axis, t.open);
    if (obj) { obj.position.set(px, DECK_Y, pz); scene.add(obj); }
  }
  // floor conduits from the generator (glow orange when defense power flows)
  addConduits(scene, sc);

  // ---- furniture ----
  const combatCount = sc.otters.filter((o) => o.outfit === 'combat').length;
  let genCore = null;
  for (const f of L.furniture) {
    let o = null;
    const fx = f.x + f.w / 2, fz = f.y + f.h / 2;
    switch (f.kind) {
      case 'generator': o = M.makeGenerator(); genCore = o.userData.core; break;
      case 'lever': o = M.makeLever(!!sc.lever); break;
      case 'rack': o = M.makeRack(f.h, Math.max(0, f.h - 1 - combatCount)); break;
      case 'bed': o = M.makeBed(); break;
      case 'workbench': o = M.makeWorkbench(f.w); break;
      case 'crate': o = M.makeCrate(); break;
      case 'shelf': o = M.makeShelf(); break;
      case 'planter': o = M.makePlanter(); break;
    }
    if (o) { o.position.set(fx, DECK_Y, fz); scene.add(o); }
  }

  // ---- lights ----
  const hemi = new THREE.HemisphereLight(day ? 0xb8c4cc : 0x30405a, day ? 0x3a352e : 0x0a0806, day ? 2.6 : dark ? 0.12 : sc.dusk ? 2.4 : 0.8);
  scene.add(hemi);
  if (day) {
    const sun = new THREE.DirectionalLight(0xc8d2da, 0.9);
    sun.position.set(cx - 8, 20, cz - 6); sun.target.position.set(cx, 0, cz);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14 });
    sun.shadow.radius = 6;
    scene.add(sun, sun.target);
  }
  if (dark) {
    // the dark era: no sky, but a cold glint along the hull and treads keeps the machine's outline (the cover hides the ground)
    const rim = new THREE.DirectionalLight(0x7f9bc0, 2.4);
    rim.position.set(cx - 10, 18, cz - 12); rim.target.position.set(cx, 0, cz);
    scene.add(rim, rim.target);
  }
  if (!day && !dark) {
    // faint cold sky light so silhouettes outside the walls still read
    const moon = new THREE.DirectionalLight(0x7f9bc0, sc.dusk ? 3.2 : 1.2);
    moon.position.set(cx - 10, 18, cz - 12); moon.target.position.set(cx, 0, cz);
    scene.add(moon, moon.target);
  }
  // inside fill so the deck never goes to pure black at night (very faint, warm)
  const lampsOn = sc.lamps.filter((l) => l.on);
  for (const l of sc.lamps) {
    const fix = M.makeLampFixture();
    fix.position.set(l.x, DECK_Y + 0.95, l.y);
    setEmissive(fix, l.on ? 2.5 : 0);
    scene.add(fix);
    if (!l.on) continue;
    const pl = new THREE.PointLight(0xffa860, day ? 5 : 9, sc.breach ? 8 : 5.5, 1.5);
    pl.position.set(l.x, DECK_Y + 1.15, l.y);
    pl.castShadow = true; pl.shadow.mapSize.set(512, 512); pl.shadow.bias = -0.002; pl.shadow.radius = 3;
    scene.add(pl);
  }
  const gen = L.furniture.find((f) => f.kind === 'generator');
  if (gen) {
    const g = new THREE.PointLight(sc.genBoost ? 0xff6a24 : 0xff8a40, sc.genBoost ? 30 : 6, sc.genBoost ? 5.2 : 3.8, sc.genBoost ? 2.0 : 1.3);
    g.position.set(gen.x + 0.5, DECK_Y + 2.6, gen.y + 0.5);
    g.castShadow = true; g.shadow.mapSize.set(1024, 1024); g.shadow.bias = -0.002;
    scene.add(g);
    if (genCore) { genCore.emissive = new THREE.Color(0xff6a24); genCore.emissiveIntensity = sc.genBoost ? 3 : 1.4; }
  }
  if (!day) for (const d of sc.doorLamps) {
    const rl = new THREE.PointLight(0xff2a18, sc.alarm ? 3.5 : 1.6, sc.alarm ? 3 : 1.8, 1.5);
    rl.position.set(d.x, DECK_Y + 0.9, d.y);
    scene.add(rl);
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.12), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff3020).multiplyScalar(3) }));
    bulb.position.set(d.x + (d.side === 'w' ? -0.45 : 0), DECK_Y + 0.8, d.y + (d.side === 'n' ? -0.45 : 0));
    scene.add(bulb);
  }
  if (sc.alarm) {
    const lev = L.furniture.find((f) => f.kind === 'lever');
    const al = new THREE.PointLight(0xff3020, 4, 2.6, 1.5);
    al.position.set(lev.x + 0.5, DECK_Y + 0.8, lev.y + 0.3);
    scene.add(al);
  }

  // ---- turrets + searchlights ----
  for (const t of sc.turrets) {
    const tur = M.makeTurret();
    tur.position.set(t.cx, DECK_Y + 0.75, t.cy); tur.scale.setScalar(1.45);
    tur.userData.head.rotation.y = -t.aim;
    const live = sc.turretsOn || sc.searchlights;
    setEmissive(tur, live ? (t.beam ? 4 : 1.2) : 0.6, live ? searchColor : 0xff5530);
    scene.add(tur);
    if (sc.searchlights && t.beam) {
      const reach = sc.beamEaten ? 4.5 : 11;
      const ox = t.cx + Math.cos(t.aim) * 0.4, oz = t.cy + Math.sin(t.aim) * 0.4, oy = DECK_Y + 1.35;
      const sp = new THREE.SpotLight(searchColor, sc.beamEaten ? 60 : 140, sc.beamEaten ? reach + 1 : 0, 0.3, 0.65, 1.6);
      sp.position.set(ox, oy, oz);
      sp.target.position.set(t.cx + Math.cos(t.aim) * reach, 0, t.cy + Math.sin(t.aim) * reach);
      sp.castShadow = true; sp.shadow.mapSize.set(1024, 1024); sp.shadow.bias = -0.0015; sp.shadow.camera.near = 0.3;
      scene.add(sp, sp.target);
      scene.add(beamMesh(ox, oy, oz, t.aim, reach, searchColor, sc.beamEaten));
    }
    if (t.firing) {
      const mx = t.cx + Math.cos(t.aim) * 0.75, mz = t.cy + Math.sin(t.aim) * 0.75, my = DECK_Y + 1.15;
      const fl = new THREE.PointLight(0xffe0a0, 9, 3.5, 1.5);
      fl.position.set(mx, my + 0.2, mz);
      scene.add(fl);
      scene.add(flashMesh(mx, my, mz, t.aim, 0.6));
      const target = nearestMonster(sc, t);
      const len = target ? target.d - 0.4 : 6;
      scene.add(tracer(mx, my, mz, t.aim, 0.9, Math.min(len, 2.6), 0.1), tracer(mx, my, mz, t.aim, 2.4, Math.min(len, 4.2), -0.1));
      if (target) { const hit = new THREE.PointLight(0xffc070, 6, 2.2, 1.5); hit.position.set(target.m.x, 0.6, target.m.y); scene.add(hit); }
    }
  }

  // ---- characters ----
  for (const o of sc.otters) {
    const pose = o.act === 'sleep' ? 'sleep' : o.act;
    const ot = M.makeOtter(o.outfit, pose, { serious: !!sc.serious });
    ot.position.set(o.x, DECK_Y + (o.act === 'sleep' ? 0.32 : 0), o.y);
    ot.rotation.y = o.act === 'sleep' ? -Math.PI / 2 : FACE[o.facing];
    ot.scale.setScalar(2.0); liftMaterials(ot, o.outfit === 'combat' ? (sc.roomLights ? 0.22 : 0.12) : 0.1);
    setEmissive(ot, 3, 0x60e0ff);
    scene.add(ot);
    if (o.outfit === 'combat' && o.act === 'aim') {
      const ang = -FACE[o.facing];
      const mx = o.x + Math.cos(ang) * 0.6, mz = o.y + Math.sin(ang) * 0.6;
      const fl = new THREE.PointLight(0xffe0a0, 6, 2.5, 1.5); fl.position.set(mx, 0.7, mz); scene.add(fl);
      scene.add(flashMesh(mx, DECK_Y + 0.4, mz, ang, 0.5));
      scene.add(tracer(mx, DECK_Y + 0.4, mz, ang, 1.0, 2.6, 0));
    }
  }
  for (const m of sc.monsters) {
    const mo = M.makeMonster(m.state);
    const inside = m.x > 0 && m.x < L.w && m.y > 0 && m.y < L.h;
    mo.position.set(m.x, inside ? DECK_Y : 0, m.y);
    mo.rotation.y = -m.angle;
    mo.scale.setScalar(2.3); darkenMonster(mo);
    scene.add(mo);
    if (m.swallow) scene.add(inkBlobs(m));
  }

  if (sc.breach) addBreach(scene, sc);
  if (dark || sc.darkFront) scene.add(darkCover(sc));
  if (sc.fog) scene.add(fogCover(sc));

  // ---- post ----
  renderer.toneMappingExposure = day ? 1.35 : 1.15;
  bloom.strength = day ? 0.25 : sc.searchlights ? 0.38 : 0.6;
  grade.uniforms.uGrain.value = day ? 0.07 : 0.14;
  grade.uniforms.uVig.value = day ? 0.5 : 0.85;
  renderPass.scene = scene;
  composer.render();
  disposeScene(scene);
}

// ---------- helpers ----------
function darkenMonster(obj) {
  // Darker, heavier carapace: clone materials and pull the color toward dark red-brown.
  obj.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    o.material = o.material.clone();
    o.material.color.lerp(new THREE.Color(0x24160f), 0.75);
  });
}

function liftMaterials(obj, amount) {
  // Otters: a touch of self-light (clone materials so shared ones are not changed).
  obj.traverse((o) => {
    if (!o.isMesh || !o.material || (obj.userData.emissive ?? []).includes(o.material)) return;
    o.material = o.material.clone();
    o.material.emissive = o.material.color.clone();
    o.material.emissiveIntensity = amount;
  });
}

function setEmissive(obj, intensity, color) {
  for (const m of obj.userData.emissive ?? []) {
    if (color !== undefined) m.emissive = new THREE.Color(color);
    m.emissiveIntensity = intensity;
  }
}

function nearestMonster(sc, t) {
  return sc.monsters.filter((m) => m.state !== 'dead').map((m) => {
    const a = Math.atan2(m.y - t.cy, m.x - t.cx);
    return { m, d: Math.hypot(m.x - t.cx, m.y - t.cy), da: Math.abs(Math.atan2(Math.sin(a - t.aim), Math.cos(a - t.aim))) };
  }).filter((q) => q.da < 0.5).sort((p, q) => p.d - q.d)[0];
}

let _gt = {};
function groundTexture(moving, dark) {
  const key = `${moving}`;
  if (_gt[key]) return _gt[key];
  const n = 512, c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d'), r = rng(12);
  g.fillStyle = '#4a453f'; g.fillRect(0, 0, n, n);
  for (let i = 0; i < 1400; i++) { g.fillStyle = r() < 0.5 ? `rgba(25,22,20,${0.06 + r() * 0.12})` : `rgba(120,112,100,${0.04 + r() * 0.06})`; g.beginPath(); g.ellipse(r() * n, r() * n, 2 + r() * 20, 2 + r() * 12, r() * 3, 0, 7); g.fill(); }
  if (moving) for (let i = 0; i < 500; i++) { g.strokeStyle = r() < 0.5 ? 'rgba(20,18,16,0.35)' : 'rgba(130,122,110,0.2)'; g.lineWidth = 0.5 + r() * 2; const x = r() * n, y = r() * n; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 20 + r() * 70); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  _gt[key] = t;
  return t;
}

function addConduits(scene, sc) {
  if (sc.layout.name !== 'block') return;
  const g = [4.5, 4.5];
  const def = [[g, [4.5, 0.85], [0.9, 0.85]], [[4.5, 0.85], [8.1, 0.85]], [g, [3.15, 4.5], [3.15, 8.1], [0.9, 8.1]], [g, [7.5, 4.5], [7.5, 8.1], [8.1, 8.1]]];
  const home = [[g, [4.5, 2.4]], [g, [6.6, 4.5], [6.6, 5.6]], [g, [2.6, 4.5], [2.6, 6.4]]];
  const pipe = new THREE.MeshStandardMaterial({ color: 0x2c2e30, roughness: 0.6, metalness: 0.5 });
  const hot = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff6a24).multiplyScalar(2.2) });
  const warm = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff9a50).multiplyScalar(0.6) });
  const lay = (path, mat, w, h) => {
    for (let k = 0; k < path.length - 1; k++) {
      const [x0, z0] = path[k], [x1, z1] = path[k + 1];
      const len = Math.hypot(x1 - x0, z1 - z0);
      const m = new THREE.Mesh(new THREE.BoxGeometry(len + w, h, w), mat);
      m.position.set((x0 + x1) / 2, DECK_Y + h / 2, (z0 + z1) / 2);
      m.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
      m.receiveShadow = true;
      scene.add(m);
    }
  };
  for (const p of [...def, ...home]) lay(p, pipe, 0.12, 0.03);
  if (sc.genBoost) for (const p of def) lay(p, hot, 0.045, 0.04);
  else if (sc.roomLights && sc.time !== 'day') for (const p of home) lay(p, warm, 0.03, 0.035);
}

function beamTexture(eaten) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 256;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(eaten ? 0.3 : 0.4, 'rgba(255,255,255,0.22)'); gr.addColorStop(0.75, 'rgba(255,255,255,0.06)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 256);
  const side = g.createLinearGradient(0, 0, 64, 0);
  side.addColorStop(0, 'rgba(0,0,0,1)'); side.addColorStop(0.45, 'rgba(0,0,0,0)'); side.addColorStop(0.55, 'rgba(0,0,0,0)'); side.addColorStop(1, 'rgba(0,0,0,1)');
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = side; g.fillRect(0, 0, 64, 256);
  if (eaten) { const r = rng(3); for (let i = 0; i < 40; i++) { g.beginPath(); g.ellipse(r() * 64, 60 + r() * 196, 4 + r() * 12, 3 + r() * 8, 0, 0, 7); g.fill(); } }
  const t = new THREE.CanvasTexture(c); return t;
}

// Light hanging in the air: a flat additive fan from the lamp along the beam (fake volumetric).
function beamMesh(ox, oy, oz, aim, reach, color, eaten) {
  const w = Math.tan(0.3) * reach * 2;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array([0, 0, 0, reach, 0, -w / 2, reach, 0, w / 2, 0, 0, 0]);
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, reach, -oy + 0.05, -w / 2, reach, -oy + 0.05, w / 2]), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0.5, 1, 0, 0, 1, 0]), 2));
  void pos;
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(eaten ? 0.14 : 0.075), map: beamTexture(eaten), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const m = new THREE.Mesh(geo, mat);
  m.position.set(ox, oy, oz);
  m.rotation.y = -aim;
  return m;
}

function flashMesh(x, y, z, aim, s = 1) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,250,230,1)'); gr.addColorStop(0.3, 'rgba(255,210,140,0.7)'); gr.addColorStop(1, 'rgba(255,160,60,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  g.fillStyle = 'rgba(255,255,240,1)'; g.beginPath(); g.moveTo(32, 26); g.lineTo(64, 32); g.lineTo(32, 38); g.closePath(); g.fill();
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.4 * s, 1.0 * s), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: new THREE.Color(3, 2.6, 2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.rotation.z = -aim;
  m.position.set(x + Math.cos(aim) * 0.3 * s, y + 0.05, z + Math.sin(aim) * 0.3 * s);
  return m;
}

function tracer(x, y, z, aim, d0, d1, off) {
  const len = Math.max(0.2, d1 - d0);
  const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.025, 0.025), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.2, 1.8) }));
  const mid = (d0 + d1) / 2;
  m.position.set(x + Math.cos(aim) * mid - Math.sin(aim) * off, y, z + Math.sin(aim) * mid + Math.cos(aim) * off);
  m.rotation.y = -aim;
  return m;
}

function addBreach(scene, sc) {
  const [bx, by] = sc.breach.split(',').map(Number);
  // Warm room light escaping through the hole: a shadowed spot from inside the room pointing out.
  const leak = new THREE.SpotLight(0xffa050, 160, 8.5, 0.62, 0.8, 1.2);
  leak.position.set(bx - 0.9, DECK_Y + 0.55, by + 0.5);
  leak.target.position.set(bx + 6, 0, by + 0.5);
  leak.castShadow = true; leak.shadow.mapSize.set(1024, 1024); leak.shadow.bias = -0.002;
  scene.add(leak, leak.target);
  scene.add(beamMesh(bx + 0.6, DECK_Y + 0.5, by + 0.5, 0, 5, 0xffa860, false), beamMesh(bx + 0.6, DECK_Y + 0.5, by + 0.5, 0, 3, 0xffa860, false));
  // cold dark air pushing in: dark translucent wisps on the deck inside the hole
  const r = rng(5);
  const wispMat = new THREE.MeshBasicMaterial({ color: 0x03060b, transparent: true, opacity: 0.78, depthWrite: false });
  for (let i = 0; i < 18; i++) {
    const w = new THREE.Mesh(new THREE.CircleGeometry(0.25 + r() * 0.4, 10), wispMat);
    w.rotation.x = -Math.PI / 2;
    w.scale.set(1.6, 0.6, 1);
    { const d = r() * 2.2; w.position.set(bx - 0.1 - d, DECK_Y + 0.02 + i * 0.002, by + 0.5 + (r() - 0.5) * (0.6 + d * 0.9)); }
    scene.add(w);
  }
  // a second, unshadowed spot at the hole itself throws the warm fan far out over the ground
  const fan = new THREE.SpotLight(0xffa458, 260, 10, 0.42, 0.7, 1.1);
  fan.position.set(bx + 0.7, DECK_Y + 0.9, by + 0.5);
  fan.target.position.set(bx + 6.5, 0, by + 0.5);
  scene.add(fan, fan.target);
}

// The dark: a black sheet above the ground with a ragged hole for the machine (dark era) or a closing ring (dark front).
function darkCover(sc) {
  const L = sc.layout, n = 1024, span = 60;
  const c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, n, n);
  const toPx = (x, z) => [((x - (L.w / 2 - span / 2)) / span) * n, ((z - (L.h / 2 - span / 2)) / span) * n];
  g.globalCompositeOperation = 'destination-out';
  const r = rng(sc.darkFront ? 17 : 21);
  g.filter = sc.darkFront ? 'blur(1px)' : 'blur(3px)';
  g.beginPath();
  if (sc.darkFront) {
    for (let i = 0; i <= 720; i++) {
      const an = (i / 720) * Math.PI * 2;
      const rr = frontRadius(sc, an, r() * 0.12);
      const [px, py] = toPx(L.w / 2 + Math.cos(an) * rr, L.h / 2 + Math.sin(an) * rr);
      i ? g.lineTo(px, py) : g.moveTo(px, py);
    }
  } else {
    const x0 = -1.12, z0 = -0.85, x1 = L.w + 1.12, z1 = L.h + 0.52;
    const pts = [];
    const per = 2 * ((x1 - x0) + (z1 - z0)), steps = 240;
    for (let i = 0; i < steps; i++) {
      let d = (i / steps) * per; let x, z, nx, nz;
      if (d < x1 - x0) { x = x0 + d; z = z0; nx = 0; nz = 1; } else if ((d -= x1 - x0) < z1 - z0) { x = x1; z = z0 + d; nx = -1; nz = 0; } else if ((d -= z1 - z0) < x1 - x0) { x = x1 - d; z = z1; nx = 0; nz = -1; } else { d -= x1 - x0; x = x0; z = z1 - d; nx = 1; nz = 0; }
      const bite = Math.pow(r(), 2) * 0.6; pts.push(toPx(x + nx * bite, z + nz * bite));
    }
    pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
  }
  g.closePath(); g.fill();
  if (sc.beamEaten) {
    // cut the short searchlight wedges out of the dark, with bitten ends
    g.filter = 'blur(2px)';
    for (const t of sc.turrets) {
      const [ox, oy] = toPx(t.cx, t.cy), len = (4.6 / span) * n;
      g.beginPath(); g.moveTo(ox, oy); g.arc(ox, oy, len, t.aim - 0.3, t.aim + 0.3); g.closePath(); g.fill();
    }
    g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000';
    for (const t of sc.turrets) {
      const [ox, oy] = toPx(t.cx, t.cy);
      for (let k = 0; k < 30; k++) { const d = ((2.4 + Math.sqrt(r()) * 2.4) / span) * n, an = t.aim + (r() - 0.5) * 0.7, s2 = ((0.2 + r() * 0.5) / span) * n * (d / ((3 / span) * n)); g.beginPath(); g.ellipse(ox + Math.cos(an) * d, oy + Math.sin(an) * d, s2, s2 * 0.6, an, 0, 7); g.fill(); }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(span, span), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, color: 0x000000 }));
  m.material.alphaMap = tex; m.material.map = null;
  // alpha from the canvas alpha channel: use a second texture copy as alpha via onBeforeCompile-free trick
  m.material = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, depthWrite: false, depthTest: false });
  m.material.alphaMap = alphaFromCanvas(c);
  m.rotation.x = -Math.PI / 2;
  m.position.set(L.w / 2, sc.darkFront ? 0.9 : 0.25, L.h / 2);
  m.renderOrder = 10;
  return m;
}
// Vision-off test: a black sheet just above head height with holes where an otter or a turret can see.
function fogCover(sc) {
  const L = sc.layout, n = 1024, span = 40, S = n / span;
  const c = document.createElement('canvas'); c.width = c.height = n;
  drawFog(c.getContext('2d'), sc, { W: n, H: n, S, ox: -(L.w / 2 - span / 2) * S, oy: -(L.h / 2 - span / 2) * S }, { feather: 2 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(span, span), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, depthWrite: false, depthTest: false }));
  m.material.alphaMap = alphaFromCanvas(c);
  m.rotation.x = -Math.PI / 2;
  m.position.set(L.w / 2, DECK_Y + 0.8, L.h / 2);
  m.renderOrder = 11;
  return m;
}
function alphaFromCanvas(c) {
  // alphaMap reads the green channel: bake alpha into a grey image.
  const n = c.width, o = document.createElement('canvas'); o.width = o.height = n;
  const src = c.getContext('2d').getImageData(0, 0, n, n), og = o.getContext('2d'), dst = og.createImageData(n, n);
  for (let i = 0; i < src.data.length; i += 4) { const a = src.data[i + 3]; dst.data[i] = dst.data[i + 1] = dst.data[i + 2] = a; dst.data[i + 3] = 255; }
  og.putImageData(dst, 0, 0);
  return new THREE.CanvasTexture(o);
}

function inkBlobs(m) {
  const grp = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0x020204, roughness: 0.15, metalness: 0.4 }); // oily: catches glints
  const r = rng(Math.floor(m.x * 10 + m.y * 3));
  const toDark = Math.atan2(m.y - 4.5, m.x - 4.5);
  for (let i = 0; i < 22; i++) {
    const s = (0.15 + r() * 0.35) * m.swallow * 1.6;
    const b = new THREE.Mesh(new THREE.SphereGeometry(s, 7, 5), mat);
    const an = toDark + (r() - 0.5) * 2.4, d = 0.2 + r() * 0.9;
    b.position.set(m.x + Math.cos(an) * d, 0.25 + r() * 0.35, m.y + Math.sin(an) * d);
    grp.add(b);
  }
  return grp;
}

function disposeScene(scene) {
  scene.traverse((o) => {
    if (o.geometry && !o.geometry.userData?.shared) o.geometry.dispose?.();
    if (o.isLight && o.shadow?.map) o.shadow.map.dispose();
  });
}
