/**
 * Signs thrown on the world (docs/ART_DIRECTION.md, section 4): what is about to be placed, a field of fire, plans, the
 * thing under the mouse, where a shell will land. They are light, not paint and not screen panels: additive, soft, below
 * the level that blooms.
 *
 *   cells   one draw call for every tile of every sign
 *   ghosts  things that are planned or carried, as holograms, from the same kit as the real ones
 *   arcs    the paths of the mortar shells: dots that run toward where they land
 */
import * as THREE from 'three';
import type { Board } from '../../sim/battle/battle';
import { rackAt } from '../../sim/battle/goods';
import { hungBefore, outward } from '../../sim/battle/rig';
import { objectDef } from '../../sim/battle/derive';
import { facing } from './facing';
import { runsUp } from '../doorway';
import { jobTiles } from '../../sim/battle/placement';
import { wallToCome } from '../../sim/battle/waiting';
import { awayFrom, type Show } from '../show';
import { fieldTiles, isFitted, lookTiles, type Signs } from '../signs';
import { GROUND_Y, RUBBLE_H, SHELL_PEAK, STEP_H, WALL_H } from './dims';
import { RIG_MOVE, RIG_NORMAL, RIG_PARS, sharedUniforms } from './gl/lit';
import { kitOf } from './kit';
import { rest, restState } from './kit/types';
import { mortar, type RigUniforms } from './models';
import { Stamper } from './stamp';
import { SIGN } from './tiers';

const ROOM = 2048;
const ARCS = 8;
const DOTS = 72;
/** Kinds of cells. */
const K = { range: 0, ok: 1, blocked: 2, hover: 3, plan: 4, repair: 5, land: 6, room: 7, group: 8, field: 9, uses: 10, well: 11, bare: 12, stand: 13 } as const;
/** What a place to stand at borrows its colour from. */
const STANDS = { plan: K.plan, ok: K.ok, blocked: K.blocked, open: K.hover } as const;
/** Seconds after which a field of fire is worked out again: the ground may have moved. */
const FIELD_AGE = 0.5;
/** The camera hardly shows how high a shell flies, so its path is bent up the screen a little more. */
export const SHELL_LIFT = 0.1;
export const MUZZLE_H = WALL_H + mortar.PLAN.mouth.up;
/** Where a mortar shell is after a share of its flight: x, height, z. */
export function shellAt(s: { x0: number; y0: number; x: number; y: number }, u: number): [number, number, number] {
  const arc = 4 * SHELL_PEAK * u * (1 - u);
  return [s.x0 + (s.x - s.x0) * u, MUZZLE_H + (GROUND_Y - MUZZLE_H) * u + arc, s.y0 + (s.y - s.y0) * u - arc * SHELL_LIFT];
}

function cellMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'signCells',
    uniforms: {
      ...sharedUniforms('uTime'),
      uSignK: { value: 1 },
      uCol: { value: [SIGN.range, SIGN.ok, SIGN.blocked, SIGN.hover, SIGN.plan, SIGN.repair, SIGN.arc, SIGN.room, SIGN.hover, SIGN.field, SIGN.uses, SIGN.well, SIGN.bare] },
    },
    vertexShader: /* glsl */ `
      attribute vec4 iA; // middle (x, height, z), kind
      attribute vec4 iB; // is there an outline on the north, east, south, west side?
      attribute vec4 iC; // inner corners: NE, SE, SW, NW
      attribute vec4 iD; // half size x, z; how far along; how red, or -1 = a plan without its fill, or the kind whose colour a place to stand at has
      uniform vec3 uCol[13];
      varying vec2 vUv; varying vec2 vW; varying vec4 vE; varying vec4 vC; varying float vK; varying vec4 vD; varying vec3 vCol;
      void main() {
        float grow = iA.w > 2.5 && iA.w < 6.5 ? 0.1 : 0.0;
        vec2 h = iD.xy + grow;
        vec3 wp = vec3(iA.x + position.x * 2.0 * h.x, iA.y, iA.z + position.z * 2.0 * h.y);
        vUv = position.xz * 2.0 * h; vW = wp.xz; vE = iB; vC = iC; vK = iA.w; vD = iD; vCol = iA.w > 12.5 ? uCol[int(iD.w + 0.5)] : mix(uCol[int(iA.w + 0.5)], uCol[2], max(iD.w, 0.0));
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uSignK;
      varying vec2 vUv; varying vec2 vW; varying vec4 vE; varying vec4 vC; varying float vK; varying vec4 vD; varying vec3 vCol;
      void main() {
        vec3 col;
        if (vK > 12.5) {
          // here an otter stands to use a thing: a dashed square and two feet in it, unless somebody is on it
          vec2 q = abs(vUv) - vD.xy + 0.06;
          float r = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.06;
          float dash = smoothstep(0.3, 0.45, abs(fract((vUv.x + vUv.y) * 3.0) - 0.5) * 2.0);
          float feet = 1.0 - smoothstep(0.85, 1.15, length(vec2(abs(vUv.x) - 0.12, vUv.y) / vec2(0.075, 0.13)));
          col = vCol * ((1.0 - smoothstep(0.012, 0.045, abs(r + 0.03))) * dash + feet * (1.0 - vE.x)) * vD.z;
        } else if (vK < 0.5 || (vK > 6.5 && vK < 10.5)) {
          // what can be shot at: a white edge along the outline, fading to nothing inward; a room the same with a tint,
          // things that are open as one only the edge
          float d = 9.0;
          if (vE.x > 0.5) d = min(d, vUv.y + 0.5);
          if (vE.y > 0.5) d = min(d, 0.5 - vUv.x);
          if (vE.z > 0.5) d = min(d, 0.5 - vUv.y);
          if (vE.w > 0.5) d = min(d, vUv.x + 0.5);
          if (vC.x > 0.5) d = min(d, length(vUv - vec2(0.5, -0.5)));
          if (vC.y > 0.5) d = min(d, length(vUv - vec2(0.5, 0.5)));
          if (vC.z > 0.5) d = min(d, length(vUv - vec2(-0.5, 0.5)));
          if (vC.w > 0.5) d = min(d, length(vUv - vec2(-0.5, -0.5)));
          float line = 1.0 - smoothstep(0.04, 0.09, d);
          if (vK < 0.5 && vD.z > 0.5) col = vCol * 0.5 * (1.0 - smoothstep(0.02, 0.05, d));
          else if (vK < 0.5) col = vCol * (0.035 + line + 0.32 * exp(-d * 2.6));
          else if (vK < 7.5) col = vCol * (0.16 + 0.7 * line);
          else col = vCol * line * (vK > 8.5 ? 1.0 : 0.8 + 0.2 * sin(uTime * 4.0));
        } else {
          // distance to the edge of the rounded rectangle, inside below 0
          vec2 q = abs(vUv) - vD.xy + 0.08;
          float r = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.08;
          float rim = 1.0 - smoothstep(0.02, 0.06, abs(r + 0.05));
          if (vK < 2.5) {
            float cross = vK > 1.5 ? 1.0 - smoothstep(0.03, 0.08, min(abs(vUv.x - vUv.y), abs(vUv.x + vUv.y)) * 0.707) : 0.0;
            col = vCol * (0.13 * step(r, 0.0) + rim + cross * step(r, -0.1) * 0.8);
          } else if (vK < 3.5) {
            col = vCol * ((1.0 - smoothstep(0.0, 0.035, abs(r))) + 0.3 * exp(-abs(r) * 14.0)) * (0.8 + 0.2 * sin(uTime * 4.0));
          } else if (vK > 10.5) {
            // the tile a rig pumps from: filled where shale lies, only a frame on bare ground
            col = vCol * ((vK < 11.5 ? 0.42 * step(r, 0.0) : 0.0) + rim);
          } else if (vK < 5.5) {
            // a plan: a dashed outline and a faint fill
            float dash = smoothstep(0.35, 0.5, abs(fract((vW.x + vW.y) * 2.0) - 0.5) * 2.0);
            col = vCol * (0.13 * step(r, 0.0) * step(-0.5, vD.w) + rim * dash);
          } else {
            // a shell is coming: brackets close in on the tiles it will hit
            vec2 a = abs(vUv);
            float close = mix(0.9, 0.0, vD.z), e = max(a.x, a.y) - (vD.x - 0.9 + close), corner = step(vD.x - 0.9 + close - 0.6, min(a.x, a.y));
            float line = 1.0 - smoothstep(0.025, 0.07, abs(e));
            float field = step(max(a.x, a.y), vD.x - 0.9);
            col = vCol * (line * corner * (0.5 + 0.7 * vD.z) + field * (0.02 + 0.02 * vD.z));
          }
        }
        gl_FragColor = vec4(col * uSignK, 1.0);
      }`,
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
  });
}

function arcMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'signArc',
    uniforms: { ...sharedUniforms('uCamFwd', 'uTime'), uColor: { value: SIGN.arc } },
    vertexShader: /* glsl */ `
      attribute vec2 aT; // share of the path, side
      attribute vec4 iFrom; // x, z, share flown, brightness
      attribute vec2 iTo;
      uniform vec3 uCamFwd;
      varying vec2 vT; varying vec2 vS;
      vec3 at(float u) {
        float h0 = ${MUZZLE_H.toFixed(2)}, arc = 4.0 * ${SHELL_PEAK.toFixed(1)} * u * (1.0 - u);
        return vec3(mix(iFrom.x, iTo.x, u), h0 + (${GROUND_Y.toFixed(2)} - h0) * u + arc, mix(iFrom.y, iTo.y, u) - arc * ${SHELL_LIFT.toFixed(2)});
      }
      void main() {
        vec3 p = at(aT.x), dir = normalize(at(aT.x + 0.01) - at(aT.x - 0.01));
        vec3 side = normalize(cross(dir, uCamFwd));
        vT = aT; vS = iFrom.zw;
        gl_Position = projectionMatrix * viewMatrix * vec4(p + side * aT.y * 0.085, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uTime;
      varying vec2 vT; varying vec2 vS;
      void main() {
        // dots that run toward the landing point; the shell uses them up, and has the way free round itself
        float dash = 1.0 - smoothstep(0.2, 0.34, abs(fract(vT.x * 30.0 - uTime * 2.2) - 0.5));
        float soft = 1.0 - vT.y * vT.y;
        float trail = (vT.x < vS.x ? 0.6 * exp(-(vS.x - vT.x) * 14.0) : 0.3) * smoothstep(0.03, 0.075, abs(vT.x - vS.x));
        float ends = smoothstep(0.0, 0.03, vT.x) * (1.0 - smoothstep(0.97, 1.0, vT.x));
        gl_FragColor = vec4(uColor * dash * soft * trail * ends * vS.y, 1.0);
      }`,
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
}

/** Things that are planned stand there as light. `rig` = the uniforms of a model whose parts move. */
function ghostMaterial(rig?: RigUniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'signGhost',
    defines: { NM_RIG: rig ? 1 : 0 },
    uniforms: { ...sharedUniforms('uCamFwd', 'uTime'), ...rig },
    vertexShader: /* glsl */ `
      varying vec3 vN; varying vec3 vP; varying vec3 vCol;
      #if NM_RIG == 1
      ${RIG_PARS}
      #endif
      void main() {
        vec3 objectNormal = normal, transformed = position;
        #if NM_RIG == 1
          ${RIG_NORMAL}
          ${RIG_MOVE}
          vCol = texelFetch( uRigTex, ivec2( int( uRigAt.y + 0.5 ), gl_InstanceID ), 0 ).rgb;
        #else
          vCol = instanceColor;
        #endif
        vN = normalize(mat3(instanceMatrix) * objectNormal + 1e-5);
        vec4 w = instanceMatrix * vec4(transformed, 1.0);
        vP = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uCamFwd; uniform float uTime;
      varying vec3 vN; varying vec3 vP; varying vec3 vCol;
      void main() {
        float rim = 1.0 - abs(dot(normalize(vN), uCamFwd));
        // lit from the upper left, and brighter where the height jumps: from above, that is what shows the shape
        float side = max(0.0, dot(normalize(vN), normalize(vec3(-0.7, 0.45, -0.55))));
        float edge = smoothstep(0.02, 0.16, fwidth(vP.y));
        float scan = 0.9 + 0.1 * sin(vP.y * 90.0 - uTime * 5.0);
        gl_FragColor = vec4(vCol * (0.05 + 0.7 * side * side + 0.9 * rim * rim + 0.7 * edge) * scan, 1.0);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
}

interface Field {
  key: string;
  at: number;
  tiles: ReadonlySet<number>;
  /** Within them, those from which a gun fires by itself, if that is fewer. */
  look: ReadonlySet<number> | null;
}

/** How much of the red a plan takes on that is about to be wiped away. */
const REDDER = 0.7;
/** A plan without its fill. */
const BARE = -1;
/** No thing takes up more tiles than the heart. */
const MANY = 9;
const NONE = [0, 0, 0, 0] as const;
const ALL = [1, 1, 1, 1] as const;

export class GroundSigns {
  private readonly cells: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly attrs: THREE.InstancedBufferAttribute[];
  private readonly arcs: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly from: THREE.InstancedBufferAttribute;
  private readonly to: THREE.InstancedBufferAttribute;
  private readonly ghosts: Stamper;
  private readonly state = restState();
  private field: Field | null = null;
  private n = 0;

  constructor(private readonly scene: THREE.Scene) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0.5, 0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, -0.5], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.attrs = ['iA', 'iB', 'iC', 'iD'].map((k) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 4), 4);
      g.setAttribute(k, a);
      return a;
    });
    this.cells = new THREE.Mesh(g, cellMaterial());
    this.cells.name = 'signCells';
    this.cells.renderOrder = 6;

    const t: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= DOTS; i++) {
      t.push(i / DOTS, -1, i / DOTS, 1);
      if (i < DOTS) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const ag = new THREE.InstancedBufferGeometry();
    ag.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((DOTS + 1) * 6), 3));
    ag.setAttribute('aT', new THREE.Float32BufferAttribute(t, 2));
    ag.setIndex(idx);
    this.from = new THREE.InstancedBufferAttribute(new Float32Array(ARCS * 4), 4);
    this.to = new THREE.InstancedBufferAttribute(new Float32Array(ARCS * 2), 2);
    ag.setAttribute('iFrom', this.from);
    ag.setAttribute('iTo', this.to);
    this.arcs = new THREE.Mesh(ag, arcMaterial());
    this.arcs.name = 'signArcs';
    this.arcs.renderOrder = 11;
    for (const m of [this.cells, this.arcs]) {
      m.frustumCulled = false;
      m.visible = false;
      scene.add(m);
    }
    this.ghosts = new Stamper(scene, ghostMaterial);
  }

  /** `red` = how much of the colour of refusal is in it; for a place to stand at the kind it has its colour from. */
  private cell(kind: number, x: number, y: number, z: number, hx: number, hz: number, edges: readonly number[] = NONE, corners: readonly number[] = NONE, share = 0, red = 0): void {
    if (this.n >= ROOM) return;
    const i = this.n++ * 4;
    const [A, B, C, D] = this.attrs.map((a) => a.array) as [Float32Array, Float32Array, Float32Array, Float32Array];
    A[i] = x;
    A[i + 1] = y + 0.03;
    A[i + 2] = z;
    A[i + 3] = kind;
    for (let k = 0; k < 4; k++) {
      B[i + k] = edges[k] ?? 0;
      C[i + k] = corners[k] ?? 0;
    }
    D[i] = hx;
    D[i + 1] = hz;
    D[i + 2] = share;
    D[i + 3] = red;
  }

  /** The height of what a sign on this tile lies on. */
  private top(board: Board, tile: number, mounts: boolean): number {
    const { d, map, b, cfg } = board;
    if (d.deck[tile] !== 1) return GROUND_Y + this.standing(board, tile);
    // A turret that is planned with its wall stands on the wall that is to come.
    if (mounts && wallToCome(board, tile) !== undefined) return WALL_H;
    const base = map.base[String(tile)];
    if (base) return base.wrecked ? RUBBLE_H : WALL_H;
    const o = mounts ? undefined : b.objects.find((q) => q.id === d.objectOn[tile]);
    return o && objectDef(cfg, o).firingStep ? STEP_H : 0;
  }

  /** How high the rock or the vein on a tile outside is. */
  private standing({ d, cfg }: Board, tile: number): number {
    const kind = d.land[tile] ?? 0;
    return kind > 0 ? kitOf(Object.keys(cfg.terrain)[kind - 1] as string).height : 0;
  }

  /** One rectangle around some tiles; `red` = how red, or BARE. */
  private around(board: Board, kind: number, tiles: readonly number[], y: number, red = 0): void {
    const { width } = board.d;
    const xs = tiles.map((t) => t % width);
    const ys = tiles.map((t) => Math.floor(t / width));
    const x0 = Math.min(...xs);
    const x1 = Math.max(...xs) + 1;
    const y0 = Math.min(...ys);
    const y1 = Math.max(...ys) + 1;
    this.cell(kind, (x0 + x1) / 2, y, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, NONE, NONE, 0, red);
  }

  update(board: Board, show: Show, signs: Signs, now: number, tick: number): void {
    this.n = 0;
    // The signs are light on top of the picture: on ground that lies in the sun they need less to be seen.
    (this.cells.material.uniforms.uSignK as THREE.IUniform).value = 1 - 0.38 * show.daylight;
    const { d, cfg, config } = board;
    const { width } = d;
    const together = signs.fire?.more ?? [];
    if (signs.fire) this.fieldOfFire(board, signs.fire.def, [signs.fire.tile, ...together], now);
    else this.field = null;
    this.ghosts.begin();
    const onWall = (def: string): boolean => config.buildings[def]?.layer === 'mount';
    const ghost = (def: string, tiles: readonly number[], turned: boolean, flipped: boolean, color: THREE.Color, k: number, from: number): void => {
      const o = cfg.objects[def];
      const xs = tiles.map((t) => t % width);
      const ys = tiles.map((t) => Math.floor(t / width));
      const x = (Math.min(...xs) + Math.max(...xs) + 1) / 2;
      const y = (Math.min(...ys) + Math.max(...ys) + 1) / 2;
      const state = rest(this.state);
      state.seed = 1;
      if (o?.onHull) {
        // It stands before the hull and looks out, as on its first day.
        const side = outward(board, from);
        if (!side) return;
        state.lowered = 1;
        this.ghosts.put(kitOf(def), { w: 1, h: 1, stage: 0, variant: 0 }, x - side[0] * 0.5, 0, y - side[1] * 0.5, Math.atan2(side[1], side[0]), state, now, _c.copy(color).multiplyScalar(k));
        return;
      }
      const mount = onWall(def);
      const out = awayFrom(board, x, y);
      const kit = kitOf(def);
      const along = config.buildings[def]?.door === true && runsUp(board, tiles[0] as number) ? Math.PI / 2 : 0;
      this.ghosts.put(kit, { w: o?.w ?? 1, h: o?.h ?? 1, stage: 0, variant: 0 }, x, mount ? this.top(board, tiles[0] as number, true) + 0.02 : 0.02, y, mount ? out : o ? facing(o, { tile: tiles[0] as number, turned, flipped }, kit, width) : along, state, now, _c.copy(color).multiplyScalar(k));
    };
    for (const j of signs.plans) {
      const tiles = jobTiles(board, j);
      const kind = j.kind === 'demolish' ? K.blocked : j.kind === 'repair' ? K.repair : K.plan;
      const first = tiles[0];
      if (first === undefined) continue;
      // While otters work on the generator, what they fit is seen in its own colours.
      const red = signs.going.includes(j.id) ? REDDER : j.kind === 'upgrade' && j.done > 0 ? BARE : 0;
      this.around(board, kind, tiles, this.top(board, first, onWall(j.def)), red);
      if ((j.kind === 'build' || j.kind === 'move') && j.layer !== 'deck' && !isFitted(j)) ghost(j.def, tiles, j.turned, j.flipped, SIGN.plan, 0.8, j.tile);
    }
    // Tiles marked for a crop that is not sown yet, unless its empty rack stands there.
    for (const key of Object.keys(board.b.crops)) {
      const crop = board.b.crops[key];
      if (!crop || crop.sown || kitOf(crop.def).bare) continue;
      this.around(board, K.plan, [Number(key)], 0);
      ghost(crop.def, [Number(key)], false, false, SIGN.plan, 0.8, Number(key));
    }
    this.area(K.group, new Set(signs.spots), width, GROUND_Y);
    if (signs.fields) this.borders(board, show.ground);
    const { call } = signs;
    if (call) this.cell(K.hover, call.x - show.ground.x + call.w / 2, GROUND_Y, call.y - show.ground.y + call.h / 2, call.w / 2, call.h / 2);
    const { well } = signs;
    if (well) this.cell(well.rich ? K.well : K.bare, (well.tile % width) + 0.5, GROUND_Y, Math.floor(well.tile / width) + 0.5, 0.5, 0.5);
    this.area(K.room, new Set(signs.room), width, 0);
    const [lies] = signs.patch;
    if (lies !== undefined) this.area(K.group, new Set(signs.patch), width, GROUND_Y + this.standing(board, lies));
    const [framed] = signs.frame;
    if (framed !== undefined) {
      // Not when a whole module is planned there.
      const rig = signs.frame.length === 1 ? hungBefore(board, framed) : undefined;
      const side = rig && outward(board, rig.tile);
      // What hangs on the hull is as wide as it is deep, and stands before its tile.
      if (side) this.cell(K.hover, (framed % width) + 0.5 + side[0] * 0.5, GROUND_Y, Math.floor(framed / width) + 0.5 + side[1] * 0.5, 1, 1);
      else if (rackAt(board, framed) && signs.frame.length > 1) this.area(K.group, new Set(signs.frame), width, this.frameHeight(board, framed));
      else this.around(board, K.hover, signs.frame, this.frameHeight(board, framed));
      // The wall under a turret is framed at its foot as well: the whole block is meant, not what stands on it.
      if (signs.wall) this.around(board, K.hover, signs.frame, GROUND_Y);
    }
    for (const tile of together) this.around(board, K.hover, [tile], this.frameHeight(board, tile));
    for (const tile of signs.uses) this.cell(K.uses, (tile % width) + 0.5, this.top(board, tile, true), Math.floor(tile / width) + 0.5, 0.5, 0.5, ALL);
    for (const { tile, kind, faint, stood } of signs.stands) this.cell(K.stand, (tile % width) + 0.5, 0, Math.floor(tile / width) + 0.5, 0.42, 0.42, [stood ? 1 : 0, 0, 0, 0], NONE, faint ? 0.3 : 1, STANDS[kind]);
    const { preview, hover } = signs;
    if (preview) {
      const high = this.top(board, preview.tiles[0] ?? preview.tile, onWall(preview.def));
      // A whole module is one large plate.
      const plate = preview.tiles.length > MANY;
      if (plate) this.around(board, preview.problem ? K.blocked : K.ok, preview.tiles, 0);
      else for (const t of preview.tiles) this.cell(preview.problem ? K.blocked : K.ok, (t % width) + 0.5, high, Math.floor(t / width) + 0.5, 0.48, 0.48);
      if (!plate) ghost(preview.def, preview.tiles, preview.turned, preview.flipped, preview.problem ? SIGN.blocked : SIGN.ok, 1, preview.tile);
    } else if (hover) this.cell(hover.refused ? K.blocked : K.hover, (hover.tile % width) + 0.5, this.top(board, hover.tile, false), Math.floor(hover.tile / width) + 0.5, 0.46, 0.46);
    const { marking, aim } = signs;
    // What the picked turrets burn, or would with a click: light on their field, in the colour of fire.
    if (aim && 'turrets' in aim.by) this.area(K.uses, new Set(aim.tiles), width, GROUND_Y + 0.01);
    else if (aim) {
      const at = (kind: number, t: number, high: number, half: number): void => this.cell(kind, (t % width) + 0.5, high, Math.floor(t / width) + 0.5, half, half);
      for (const w of aim.walls) at(w === aim.wall ? K.ok : K.hover, w, this.top(board, w, false), 0.48);
      for (const t of aim.tiles) at(K.ok, t, GROUND_Y, 0.48);
      for (const m of board.b.monsters) if (aim.caught.includes(m.id)) at(K.hover, m.y * width + m.x, GROUND_Y, 0.42);
    }
    if (marking) {
      for (const t of marking.tiles) this.cell(marking.on ? K.repair : K.blocked, (t % width) + 0.5, GROUND_Y + this.standing(board, t), Math.floor(t / width) + 0.5, 0.46, 0.46);
      const { box } = marking;
      if (box) this.cell(marking.on ? K.repair : K.blocked, box.x + box.w / 2, GROUND_Y, box.y + box.h / 2, box.w / 2, box.h / 2);
    }
    this.ghosts.end();
    this.shells(show, tick);
    this.cells.geometry.instanceCount = this.n;
    this.cells.visible = this.n > 0;
    if (this.n > 0) {
      for (const a of this.attrs) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, this.n * 4);
        a.needsUpdate = true;
      }
    }
  }

  private frameHeight(board: Board, tile: number): number {
    const { d, map, b, cfg } = board;
    const base = map.base[String(tile)];
    if (base) return base.wrecked ? RUBBLE_H : WALL_H;
    const o = b.objects.find((q) => q.id === d.objectOn[tile]);
    return o ? kitOf(o.def).height * (objectDef(cfg, o).firingStep ? 1 : 0.5) : 0;
  }

  private fieldOfFire(board: Board, def: string, guns: readonly number[], now: number): void {
    const { d } = board;
    const key = `${def} ${guns.join()} ${d.mapRev} ${d.objectsRev}`;
    let f = this.field;
    if (!f || f.key !== key || Math.abs(now - f.at) > FIELD_AGE) {
      f = this.field = { key, at: now, tiles: fieldTiles(board, def, guns), look: lookTiles(board, def, guns) };
    }
    this.area(K.range, f.tiles, d.width, GROUND_Y);
    // From where it fires by itself: a thin line inside, only where its field goes on beyond.
    if (f.look) this.area(K.range, f.look, d.width, GROUND_Y, f.tiles);
  }

  /** Where the fields of shale end: they lie on the ground, which is under way between two tiles. */
  private borders({ b, d }: Board, ground: { x: number; y: number }): void {
    const { width, field } = d;
    const ahead = { x: b.travel.x - ground.x, y: b.travel.y - ground.y };
    const has = (x: number, y: number): boolean => x >= 0 && x < width && field[y * width + x] === 1;
    for (let t = 0; t < field.length; t++) {
      if (field[t] !== 1) continue;
      const [x, y] = [t % width, Math.floor(t / width)];
      const edges = [has(x, y - 1) ? 0 : 1, has(x + 1, y) ? 0 : 1, has(x, y + 1) ? 0 : 1, has(x - 1, y) ? 0 : 1];
      if (edges.includes(1)) this.cell(K.field, x + 0.5 + ahead.x, GROUND_Y, y + 0.5 + ahead.y, 0.5, 0.5, edges);
    }
  }

  /** Tiles as one area with a line along its outline; with `inside` only a thin line, where that larger area goes on beyond it. */
  private area(kind: number, tiles: ReadonlySet<number>, width: number, level: number, inside?: ReadonlySet<number>): void {
    const has = (x: number, y: number): boolean => tiles.has(y * width + x) || (inside !== undefined && !inside.has(y * width + x));
    for (const t of tiles) {
      const x = t % width;
      const y = Math.floor(t / width);
      const n = has(x, y - 1) ? 0 : 1;
      const e = has(x + 1, y) ? 0 : 1;
      const s = has(x, y + 1) ? 0 : 1;
      const w = has(x - 1, y) ? 0 : 1;
      // An inner corner: both neighbours are seen, the tile across the corner is not.
      const c = [!n && !e && !has(x + 1, y - 1) ? 1 : 0, !e && !s && !has(x + 1, y + 1) ? 1 : 0, !s && !w && !has(x - 1, y + 1) ? 1 : 0, !w && !n && !has(x - 1, y - 1) ? 1 : 0];
      if (inside && ![n, e, s, w, ...c].includes(1)) continue;
      this.cell(kind, x + 0.5, level, y + 0.5, 0.5, 0.5, [n, e, s, w], c, inside ? 1 : 0);
    }
  }

  private shells(show: Show, tick: number): void {
    const n = Math.min(ARCS, show.shells.length);
    const F = this.from.array as Float32Array;
    const T = this.to.array as Float32Array;
    for (let i = 0; i < n; i++) {
      const s = show.shells[i] as Show['shells'][number];
      const k = Math.max(0, Math.min(1, (tick - s.start) / Math.max(1, s.land - s.start)));
      F.set([s.x0, s.y0, k, Math.min(1, k * 8)], i * 4);
      T.set([s.x, s.y], i * 2);
      this.cell(K.land, s.x, GROUND_Y, s.y, 2.4, 2.4, NONE, NONE, k);
    }
    this.arcs.geometry.instanceCount = n;
    this.arcs.visible = n > 0;
    this.from.needsUpdate = this.to.needsUpdate = true;
  }

  dispose(): void {
    for (const m of [this.cells, this.arcs]) {
      this.scene.remove(m);
      m.geometry.dispose();
      m.material.dispose();
    }
    this.ghosts.dispose();
  }
}
const _c = new THREE.Color();
