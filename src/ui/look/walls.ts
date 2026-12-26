/**
 * The wall of the base. All its tiles are one body of stone in one mesh, so that no joint shows between them; but every
 * tile has a stretch of that mesh to itself, and a tile that is built, struck, breached or gets a gun is laid anew only
 * together with those around it.
 */
import { spanOf } from '../../sim/map/tiles';
import * as THREE from 'three';
import type { Board } from '../../sim/battle/battle';
import { crackStage } from '../art';
import { onDeck } from '../../sim/battle/derive';
import { stepOf } from '../../sim/battle/raise';
import { lit } from './gl/lit';
import { materials } from './gl/materials';
import { HURT, RUINS } from './kit/things';
import { ladder, wall, type Shape } from './models';
import { Bind, Pour, POURS, type Rising } from './pour';
import type { Raised } from '../show';

/** The state of a tile in one number: 0 = no wall. */
const DOOR = 1;
const WRECK = 2;
const WALL = 3;
/** On top of WALL: twice the stage of damage, and one for a gun. */
const HIT = 2;
/** On top of all that: this for every step of the wall above the first. */
const STRONG = 16;
/** The same tile without that. */
const plain = (state: number): number => state % STRONG;

/** What a corner has: its numbers per attribute. */
const PARTS = [['position', 3, 'p'], ['normal', 3, 'n'], ['color', 3, 'c'], ['aMat', 4, 'mt']] as const;
/**
 * Room, so that no blow has to wait for the whole mesh to be copied: a battered tile has nine times the corners of a
 * whole one, so each gets that many at once; and its triangles move to a larger stretch when they outgrow theirs.
 */
const CORNERS = 1450;
const SPARE = { first: 1.15, again: 1.6 };
/** How much more than what is used the mesh has after it has been laid as a whole. */
const ROOM = { v: 1.2, i: 3.5 };
/**
 * Milliseconds of a picture for the wall: under heavy fire the last pieces follow a few pictures later. Where more
 * tiles than MANY change in one picture, as when a game is loaded, all are laid at once.
 */
const LAY_MS = 1.5;
const MANY = 20;
/** Seconds after which it is too late to show how a wall was raised. */
const FRESH = 0.25;
const NONE: ReadonlyMap<number, Raised> = new Map();
/** So many blows are seen at once. */
const BLOWS = 8;
/** Tiles that a blow moves by, how fast that dies away, and how fast it swings. */
const SHAKE = { far: 0.045, fades: 16, swings: 60 };

/** How far a struck piece is thrown to and fro, so many seconds after the blow. */
export const jolt = ({ age, power }: { age: number; power: number }): number => SHAKE.far * power * Math.exp(-age * SHAKE.fades) * Math.cos(age * SHAKE.swings);

interface Stretch {
  /** First corner and room for corners; the same for the index. */
  v: number;
  vRoom: number;
  i: number;
  iRoom: number;
}

/** One mesh with a stretch for every tile. */
class Body {
  readonly geometry = new THREE.BufferGeometry();
  private readonly at = new Map<number, Stretch>();
  private used = { v: 0, i: 0 };
  private room = { v: 0, i: 0 };

  private get index(): THREE.BufferAttribute {
    return this.geometry.index as THREE.BufferAttribute;
  }

  /** More room: what lies there is copied as it is. */
  private grow(v: number, i: number): void {
    const { geometry, room } = this;
    if (this.used.v + v <= room.v && this.used.i + i <= room.i) return;
    const old = PARTS.map(([name]) => (room.v > 0 ? (geometry.getAttribute(name) as THREE.BufferAttribute).array : null));
    const index = room.i > 0 ? this.index.array : null;
    if (this.used.v + v > room.v) room.v = Math.ceil((this.used.v + v) * 1.4);
    if (this.used.i + i > room.i) room.i = Math.ceil((this.used.i + i) * 1.4);
    geometry.dispose();
    PARTS.forEach(([name, size], k) => {
      const array = new Float32Array(room.v * size);
      if (old[k]) array.set(old[k]);
      geometry.setAttribute(name, new THREE.BufferAttribute(array, size).setUsage(THREE.DynamicDrawUsage));
    });
    const list = new Uint32Array(room.i);
    if (index) list.set(index);
    geometry.setIndex(new THREE.BufferAttribute(list, 1).setUsage(THREE.DynamicDrawUsage));
  }

  reserve(): void {
    this.grow(this.used.v * (ROOM.v - 1), this.used.i * (ROOM.i - 1));
  }

  set(tile: number, shape: Shape | null): void {
    const [v, i] = shape ? [shape.p.length / 3, shape.idx.length] : [0, 0];
    let s = this.at.get(tile);
    if (!s) {
      if (!shape) return;
      this.at.set(tile, (s = { v: 0, vRoom: 0, i: 0, iRoom: 0 }));
    }
    if (i > s.iRoom) {
      // What it leaves stays empty.
      if (s.iRoom > 0) this.fill(s, null);
      const need = 3 * Math.ceil((i * (s.iRoom > 0 ? SPARE.again : SPARE.first)) / 3);
      this.grow(0, need);
      [s.i, s.iRoom] = [this.used.i, need];
      this.used.i += need;
      this.geometry.setDrawRange(0, this.used.i);
    }
    if (v > s.vRoom) {
      const need = Math.max(v, CORNERS);
      this.grow(need, 0);
      [s.v, s.vRoom] = [this.used.v, need];
      this.used.v += need;
    }
    this.fill(s, shape);
  }

  private fill(s: Stretch, shape: Shape | null): void {
    const { index } = this;
    const list = index.array as Uint32Array;
    // Triangles without a size are not drawn.
    list.fill(0, s.i, s.i + s.iRoom);
    index.addUpdateRange(s.i, s.iRoom);
    index.needsUpdate = true;
    if (!shape) return;
    shape.idx.forEach((n, k) => (list[s.i + k] = s.v + n));
    for (const [name, size, from] of PARTS) {
      const attribute = this.geometry.getAttribute(name) as THREE.BufferAttribute;
      attribute.array.set(shape[from], s.v * size);
      attribute.addUpdateRange(s.v * size, shape[from].length);
      attribute.needsUpdate = true;
    }
  }
}

export class Walls {
  /** Every tile and its state, in the last picture and in this one; and those that are still to be laid anew. */
  private laid = new Map<number, number>();
  private now = new Map<number, number>();
  private readonly due = new Set<number>();
  /** Tiles that become a better wall just now. Until its blow such a tile is laid as what it was. */
  private readonly pours = new Map<number, Rising>();
  /** The state such a tile had before. */
  private readonly before = new Map<number, number>();
  private readonly damp = { value: Array.from({ length: POURS }, () => new THREE.Vector3()) };
  /** Where the iron came down since the last picture: there the dust flies up. */
  readonly settled: { x: number; y: number }[] = [];
  private readonly body = new Body();
  private readonly blows = { value: Array.from({ length: BLOWS }, () => new THREE.Vector4()) };
  private readonly stones: THREE.Mesh;
  /** The plain body inside: it alone throws the shadow. */
  private core: THREE.InstancedMesh | null = null;
  private readonly root = new THREE.Group();

  constructor(scene: THREE.Scene) {
    const material = lit(new THREE.MeshStandardMaterial({ name: 'wall', vertexColors: true, roughness: 1, metalness: 0 }), { ruins: RUINS, rock: 'rock' });
    this.shaken(material);
    this.stones = new THREE.Mesh(this.body.geometry, material);
    this.stones.name = 'wall';
    this.stones.receiveShadow = true;
    this.stones.frustumCulled = this.stones.matrixAutoUpdate = this.stones.visible = false;
    this.root.add(this.stones);
    scene.add(this.root);
  }

  /** Around a blow the stone is thrown to and fro, less the farther from it: so no gap opens. Concrete that is still wet is dark. */
  private shaken(material: THREE.Material): void {
    const light = material.onBeforeCompile;
    const key = material.customProgramCacheKey();
    material.onBeforeCompile = (sh, renderer) => {
      light(sh, renderer);
      sh.uniforms.uBlows = this.blows;
      sh.uniforms.uDamp = this.damp;
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec3 uDamp[${POURS}];`).replace('#include <color_fragment>', `#include <color_fragment>
      if ( vNmMat.x > 0.92 && vNmMat.x < 0.96 ) for ( int i = 0; i < ${POURS}; i ++ ) {
        vec2 q = abs( vRock.xz - uDamp[ i ].xy );
        diffuseColor.rgb *= 1.0 - 0.8 * uDamp[ i ].z * ( 1.0 - smoothstep( 0.47, 0.56, max( q.x, q.y ) ) );
      }`);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nuniform vec4 uBlows[${BLOWS}];`).replace('#include <project_vertex>', `for ( int i = 0; i < ${BLOWS}; i ++ ) {
        vec2 q = abs( position.xz - uBlows[ i ].xy );
        transformed.xz += uBlows[ i ].zw * ( 1.0 - smoothstep( 0.45, 0.95, max( q.x, q.y ) ) );
      }
      #include <project_vertex>`);
    };
    material.customProgramCacheKey = () => `${key}:blows`;
  }

  /** Lays anew what has changed. `hits` = the blows that are still felt, by tile. */
  update({ b, d, map, cfg, config }: Board, hits: ReadonlyMap<number, { age: number; dx: number; dy: number; power: number }>, dt = 0, raised: ReadonlyMap<number, Raised> = NONE): void {
    const { now: laid, laid: now, due } = this;
    [this.laid, this.now] = [laid, now];
    now.clear();
    this.settled.length = 0;
    const taken = new Set(Object.keys(map.mount).flatMap((key) => spanOf(map, config, map.mount[key]?.def ?? '', Number(key))));
    for (const key of Object.keys(map.base)) {
      const base = map.base[key];
      if (!base) continue;
      const strong = STRONG * Math.max(0, stepOf(cfg, base.def));
      if (config.buildings[base.def]?.door === true) now.set(Number(key), DOOR);
      else if (base.wrecked) now.set(Number(key), WRECK + strong);
      else now.set(Number(key), WALL + HIT * (HURT[crackStage(b.damage[key] ?? 0, cfg.structures[base.def]?.hp ?? 0)] as number) + (taken.has(Number(key)) ? 1 : 0) + strong);
    }
    this.out = (x, y) => !onDeck(b, d.width, y * d.width + x);
    this.pour(d.width, dt, raised);
    const around = (tile: number, far: number): void => {
      due.add(tile);
      for (let y = -far; y <= far; y++) for (let x = -far; x <= far; x++) due.add(tile + y * d.width + x);
    };
    let changes = 0;
    // A wall that comes or goes changes on which side its neighbours break out, and so what is beside those.
    const changed = (tile: number, was: number, is: number): void => {
      changes++;
      around(tile, was === 0 || is === 0 ? 2 * wall.REACH : wall.REACH);
    };
    for (const [tile, state] of now) if (laid.get(tile) !== state) changed(tile, laid.get(tile) ?? 0, state);
    for (const [tile, state] of laid) if (!now.has(tile)) changed(tile, state, 0);
    if (changes > 0) this.shade(d.width);
    if (due.size > 0) this.lay(d.width, changes > MANY ? Infinity : LAY_MS);

    let n = 0;
    for (const [tile, hit] of hits) {
      if (n >= BLOWS || plain(now.get(tile) ?? 0) < WALL) continue;
      this.shake(n++, tile, d.width, hit);
    }
    for (const [tile, { blow }] of this.pours) if (blow && n < BLOWS) this.shake(n++, tile, d.width, blow);
    for (; n < BLOWS; n++) this.blows.value[n]?.set(0, 0, 0, 0);
  }

  private shake(n: number, tile: number, width: number, hit: { age: number; dx: number; dy: number; power: number }): void {
    const by = jolt(hit);
    this.blows.value[n]?.set((tile % width) + 0.5, Math.floor(tile / width) + 0.5, hit.dx * by, hit.dy * by);
  }

  /** Begins, carries on and ends the change of a wall into a better one. Only a whole wall that was seen before shows it. */
  private pour(width: number, dt: number, raised: ReadonlyMap<number, Raised>): void {
    const { now, laid, pours } = this;
    const steps = (state: number): number => Math.floor(state / STRONG), whole = (state: number): boolean => plain(state) >= WALL && plain(state) < WALL + HIT;
    if (raised.size <= MANY) {
      for (const [tile, { age }] of raised) {
        const [is, was] = [now.get(tile) ?? 0, laid.get(tile) ?? 0];
        if (pours.size >= POURS) break;
        if (age > FRESH || pours.has(tile) || !whole(is) || plain(was) < WALL || steps(was) >= steps(is)) continue;
        const Moment = steps(is) === 1 ? Bind : Pour;
        pours.set(tile, new Moment(tile % width, Math.floor(tile / width), this.look(width), this.stones.material as THREE.Material, this.root));
        this.before.set(tile, was);
      }
    }
    let n = 0;
    for (const [tile, pour] of pours) {
      pour.update(dt);
      const is = now.get(tile) ?? 0;
      // Torn down, struck or raised again in the meantime: then it is at once what it is.
      if (pour.age >= pour.times.end || steps(is) <= steps(this.before.get(tile) ?? 0) || !whole(is)) {
        pour.dispose();
        pours.delete(tile);
        continue;
      }
      if (pour.age < pour.times.blow) now.set(tile, this.before.get(tile) ?? 0);
      else if (!pour.laid) {
        pour.laid = true;
        pour.update(0);
        if (pour.dusty) this.settled.push({ x: pour.x + 0.5, y: pour.y + 0.5 });
      }
      this.damp.value[n++]?.set(pour.x + 0.5, pour.y + 0.5, pour.damp);
    }
    for (; n < POURS; n++) this.damp.value[n]?.set(0, 0, 0);
  }

  private out: (x: number, y: number) => boolean = () => false;
  private look(width: number): Parameters<typeof ladder.layStep>[2] {
    const state = (x: number, y: number): number => this.now.get(y * width + x) ?? 0;
    return {
      at: (x, y) => ([null, 'door', 'wreck', 'wall'] as const)[Math.min(WALL, plain(state(x, y)))] ?? null,
      hurt: (x, y) => Math.max(0, Math.floor((plain(state(x, y)) - WALL) / HIT)),
      seat: (x, y) => plain(state(x, y)) >= WALL && (plain(state(x, y)) - WALL) % HIT === 1,
      strong: (x, y) => Math.floor(state(x, y) / STRONG) === 2,
      step: (x, y) => Math.floor(state(x, y) / STRONG),
      out: this.out,
    };
  }

  /** Lays what is due, for so many milliseconds; at least one tile. */
  private lay(width: number, ms: number): void {
    const { now, due, body } = this;
    const until = performance.now() + ms;
    const look = this.look(width);
    for (const tile of due) {
      due.delete(tile);
      if ((now.get(tile) ?? 0) < WRECK) {
        body.set(tile, null);
        continue;
      }
      const [x, y] = [tile % width, Math.floor(tile / width)];
      body.set(tile, ladder.layStep(x, y, look));
      if (performance.now() > until) break;
    }
    if (ms === Infinity) body.reserve();
  }

  /** The bodies inside: a little smaller than the stone, and low where it has broken out. */
  private shade(width: number): void {
    const tiles = [...this.now].filter(([, is]) => plain(is) >= WALL);
    if (!this.core || this.core.instanceMatrix.count < tiles.length) {
      this.core?.removeFromParent();
      this.core?.dispose();
      this.core?.geometry.dispose();
      const material = this.core?.material ?? new THREE.MeshBasicMaterial({ name: 'wallCore', colorWrite: false, depthWrite: false });
      this.core = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, Math.ceil(tiles.length * 1.4));
      this.core.name = 'wallCore';
      this.core.castShadow = true;
      this.core.customDepthMaterial = materials().shadeBare;
      this.core.frustumCulled = this.core.matrixAutoUpdate = false;
      this.root.add(this.core);
    }
    const { core } = this;
    const m = new THREE.Matrix4();
    const inset = (beside: number): number => (plain(this.now.get(beside) ?? 0) >= WALL ? 0 : wall.CORE.inset);
    tiles.forEach(([tile, is], i) => {
      const high = plain(is) >= WALL + HIT ? wall.CORE.struck : wall.CORE.whole;
      const [l, r, t, u] = [inset(tile - 1), inset(tile + 1), inset(tile - width), inset(tile + width)];
      core.setMatrixAt(i, m.makeScale(1 - l - r, high, 1 - t - u).setPosition((tile % width) + 0.5 + (l - r) / 2, high / 2, Math.floor(tile / width) + 0.5 + (t - u) / 2));
    });
    this.stones.visible = [...this.now.values()].some((is) => is >= WRECK);
    core.count = tiles.length;
    core.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    for (const pour of this.pours.values()) pour.dispose();
    this.root.removeFromParent();
    this.body.geometry.dispose();
    (this.stones.material as THREE.Material).dispose();
    this.core?.geometry.dispose();
    (this.core?.material as THREE.Material | undefined)?.dispose();
    this.core?.dispose();
  }
}
