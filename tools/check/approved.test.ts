/**
 * The looks that the director has approved, each as five marks in approved.txt: its form, its paint, how it is posed, and the
 * shader it takes its light with in the high and in the light picture. A mark that differs says that the look has changed, never that it is wrong. When the
 * change was asked for, look at it (`npm run look`), write the marks anew with
 *   npx vitest run tools/check/approved -u
 * and let the commit say who wanted it.
 */
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { expect, it } from 'vitest';
import { kitOf, CREW } from '../../src/ui/look/kit';
import { gunKit, HEARTS } from '../../src/ui/look/kit/things';
import { restState, type KitModule, type KitState, type Motion } from '../../src/ui/look/kit/types';
import { style } from '../../src/ui/look/gl/lit';
import type { Rig } from '../../src/ui/look/models';
import { Stamper } from '../../src/ui/look/stamp';
import { Walls } from '../../src/ui/look/walls';
import { Session } from '../../src/ui/session';
import '../../src/ui/testHouse';

const MOTIONS: Record<string, readonly Motion[]> = {
  otter: ['idle', 'walk', 'carry', 'build', 'dig', 'reach', 'craft', 'study', 'cook', 'plant', 'harvest', 'eat', 'relax', 'ready', 'fire', 'hit', 'gear', 'sleep', 'down', 'lean', 'scan', 'patrol', 'warm', 'pat', 'talk', 'talkSat', 'sip', 'clean', 'doze', 'toss', 'watch', 'watchSat', 'haul', 'carried'],
  monster: ['idle', 'walk', 'strike', 'push', 'cling', 'stun', 'die'],
};
/** What things are shown doing, one after the other; what means nothing to a thing leaves it as it is. */
const STATES: readonly Partial<KitState>[] = [
  {}, { works: true, tray: 0.5, busy: 1 }, { off: true }, { open: 1, opened: 1.5 }, { locked: 1 }, { used: true }, { joins: { left: true, right: true, front: false, back: false } },
  { heat: 0.8 }, { slack: 1 }, { awake: 0 }, { fired: 0.05, shots: 1 }, { warm: 0.7 }, { fuel: 0.3, drive: 1 }, { fitted: 0.5 }, { lowered: 0, pumped: 1.3 }, { boxes: [1, 0, 0.5], charges: 2 },
];
const doing = (motions: readonly Motion[], more: Partial<KitState> = {}): Partial<KitState>[] => motions.map((motion) => ({ motion, walked: 0.7, speed: 1, since: 0.3, done: 0.4, left: 0.2, every: 1.2, ...more }));

/** Those on ops' list of 2026-12-25: walls of every step, turrets, racks, bed, generator, rig, smelter, monsters, otters. */
const APPROVED: Record<string, { kit: KitModule; w?: number; h?: number; states?: readonly Partial<KitState>[] }> = {
  door: { kit: kitOf('door') }, boundDoor: { kit: kitOf('boundDoor') }, concreteDoor: { kit: kitOf('concreteDoor') },
  turret: { kit: kitOf('turret') }, mortar: { kit: kitOf('mortar') }, flame: { kit: kitOf('flame') },
  'turret as a piece': { kit: gunKit('turret') }, 'mortar as a piece': { kit: gunKit('mortar') }, 'flame as a piece': { kit: gunKit('flame') },
  materialRack: { kit: kitOf('materialRack') }, freezerRack: { kit: kitOf('freezerRack') }, gearRack: { kit: kitOf('gearRack'), w: 4 },
  bed: { kit: kitOf('bed'), h: 2 },
  ...Object.fromEntries(HEARTS.map(({ kit }, i) => [`generator ${i + 1}`, { kit, w: 3, h: 3 }])),
  rig: { kit: kitOf('rig'), w: 4, h: 2 },
  smelter: { kit: kitOf('smelter'), w: 2 },
  shard: { kit: kitOf('shard'), states: doing(MOTIONS.monster!) }, shelled: { kit: kitOf('shelled'), states: doing(MOTIONS.monster!) },
  otter: { kit: CREW, states: [...doing(MOTIONS.otter!), ...doing(['idle', 'walk', 'ready', 'fire'], { geared: true }), ...doing(['ready', 'fire'], { geared: true, launcher: true })] },
};

const mark = (parts: readonly unknown[]): string => createHash('sha1').update(JSON.stringify(parts)).digest('hex').slice(0, 8);
/** To the ten-thousandth of a tile or of a colour: what is finer nobody sees. */
const plain = (numbers: ArrayLike<number>): number[] => Array.from(numbers, (n) => Math.round(n * 1e4));
const drawn = (g: THREE.BufferGeometry, names: (name: string) => boolean): unknown[] =>
  Object.keys(g.attributes).filter(names).sort().map((name) => [name, plain((g.getAttribute(name) as THREE.BufferAttribute).array)]);
const FORM = new Set(['position', 'normal', 'aBone', 'aX']);

/** The text with only those parts that the switches of this surface turn on, so that a line meant for stone does not count for steel. Conditions of Three.js itself stay as they are. */
function switched(text: string, defines: Record<string, unknown>): string {
  const out: string[] = [];
  /** Open conditions: `own` = decided here; `on` = this branch counts; `done` = one of its branches did already. */
  const open: { own: boolean; on: boolean; done: boolean }[] = [];
  const known = (cond: string): boolean => (cond.match(/[A-Za-z_]\w*/g) ?? []).every((x) => x in defines);
  const holds = (cond: string): boolean => {
    const filled = cond.replace(/[A-Za-z_]\w*/g, (x) => String(defines[x]));
    if (!/^[\d\s.()<>=!&|+*-]*$/.test(filled)) throw new Error(`cannot decide "#if ${cond}"`);
    return Boolean(new Function(`return (${filled});`)());
  };
  for (const line of text.split('\n')) {
    const [, word = '', cond = ''] = /^\s*#\s*(ifdef|ifndef|if|elif|else|endif)\b\s*(.*?)\s*$/.exec(line) ?? [];
    const top = open.at(-1);
    if (word.startsWith('if')) {
      const own = word === 'if' && known(cond), on = !own || holds(cond);
      open.push({ own, on, done: on });
      if (own) continue;
    } else if (word !== '' && top?.own) {
      if (word === 'endif') open.pop();
      else {
        top.on = !top.done && (word === 'else' || holds(cond));
        top.done ||= top.on;
      }
      continue;
    }
    if (open.every((x) => x.on)) out.push(line);
    if (word === 'endif') open.pop();
  }
  if (open.length > 0) throw new Error('a condition in the shader is never closed');
  return out.join('\n');
}

/** What the card is told of a surface, without notes, in the high picture or in the light one. */
function shaderOf(material: THREE.Material, lean: boolean): unknown[] {
  const was = style.lean;
  try {
    style.lean = lean;
    const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    (material.onBeforeCompile as unknown as (s: typeof sh) => void)(sh);
    const defines = (material as { defines?: Record<string, unknown> }).defines ?? {};
    const bare = (text: string): string => switched(text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, ''), defines).replace(/\s+/g, ' ');
    const texts = [bare(sh.vertexShader), bare(sh.fragmentShader)];
    // Switches that are used as numbers, too.
    const left = Object.entries(defines).filter(([name]) => texts.some((t) => new RegExp(`\\b${name}\\b`).test(t)));
    return [texts, left, plain((sh.uniforms as { uKeepMine: { value: THREE.Vector3 } }).uKeepMine.value.toArray())];
  } finally {
    style.lean = was;
  }
}
const surface = (m: THREE.MeshStandardMaterial): unknown[] => [m.type, plain(m.color.toArray()), plain(m.emissive.toArray()), plain([m.roughness, m.metalness, m.opacity]), m.transparent, m.side, m.vertexColors];

type Marks = Record<'form' | 'paint' | 'pose' | 'high' | 'light', string>;

function marksOf(kit: KitModule, w: number, h: number, states: readonly Partial<KitState>[]): Marks {
  const scene = new THREE.Scene();
  const stamper = new Stamper(scene);
  stamper.begin();
  for (const stage of [0, 1, 2, 3, 4, 5]) for (const state of stage === 0 ? states : [{}]) stamper.put(kit, { w, h, stage, variant: 0 }, 0, 0, 0, 0.3, { ...restState(), seed: 3, ...state }, 1.7);
  stamper.end();
  const rigs: Rig[] = [];
  scene.traverse((x) => x instanceof THREE.InstancedMesh && 'tints' in x && rigs.push(x as unknown as Rig));
  if (rigs.length === 0 || rigs.every((r) => r.count === 0)) throw new Error('nothing was drawn');
  const of = (look: (r: Rig) => unknown): string => mark(rigs.map((r) => [r.name, look(r)]));
  return {
    form: of((r) => [drawn(r.geometry, (name) => FORM.has(name)), r.geometry.index && [...r.geometry.index.array]]),
    paint: of((r) => [drawn(r.geometry, (name) => !FORM.has(name)), surface(r.material as THREE.MeshStandardMaterial), r.castShadow, r.receiveShadow]),
    pose: of((r) => [r.count, plain(r.instanceMatrix.array.slice(0, r.count * 16)), plain(r.data.slice(0, r.count * r.width * 4))]),
    high: of((r) => shaderOf(r.material as THREE.Material, false)),
    light: of((r) => shaderOf(r.material as THREE.Material, true)),
  };
}

/** The walls of the start, all of one step: whole, cracked in every stage, and one broken. They are one body, not pieces of the kit. */
function wallMarks(def: string): Marks {
  const { map, b, cfg, config, ...board } = new Session({ seed: 8, start: 'beginning' }).board();
  const tiles = Object.keys(map.base).filter((k) => config.buildings[map.base[k]!.def]?.door !== true);
  for (const k of tiles) map.base[k]!.def = def;
  const shoot = (): THREE.Mesh => {
    const scene = new THREE.Scene();
    const walls = new Walls(scene);
    for (let i = 0; i < 300; i++) walls.update({ ...board, map, b, cfg, config }, new Map());
    return scene.getObjectByName('wall') as THREE.Mesh;
  };
  const whole = shoot();
  tiles.forEach((k, i) => i % 5 > 0 && (b.damage[k] = cfg.structures[def]!.hp * 0.2 * (i % 5)));
  map.base[tiles[7]!]!.wrecked = true;
  const hurt = shoot();
  // Only what is drawn: the lists have room for more.
  const shown = ({ geometry: g }: THREE.Mesh, names: (name: string) => boolean): unknown[] => {
    const corners = Array.from({ length: g.drawRange.count }, (_, i) => g.index!.getX(i));
    return Object.keys(g.attributes).filter(names).sort().map((name) => {
      const at = g.getAttribute(name) as THREE.BufferAttribute;
      return [name, corners.flatMap((i) => plain(at.array.slice(i * at.itemSize, (i + 1) * at.itemSize)))];
    });
  };
  const material = whole.material as THREE.MeshStandardMaterial;
  return {
    form: mark(shown(whole, (name) => FORM.has(name))),
    paint: mark([shown(whole, (name) => !FORM.has(name)), surface(material)]),
    pose: mark([shown(hurt, () => true)]),
    high: mark(shaderOf(material, false)),
    light: mark(shaderOf(material, true)),
  };
}

it('what the director has approved looks as it did', async () => {
  const rows: [string, Marks][] = [
    ...['wall', 'boundWall', 'concreteWall'].map((def): [string, Marks] => [def, wallMarks(def)]),
    ...Object.entries(APPROVED).map(([name, { kit, w = 1, h = 1, states = STATES }]): [string, Marks] => [name, marksOf(kit, w, h, states)]),
  ];
  const line = (...cells: string[]): string => cells.map((x, i) => x.padEnd(i === 0 ? 20 : 10)).join('').trimEnd();
  const text = ['Marks of the approved looks (tools/check/approved.test.ts). A mark that differs = the look has changed.', '', line('', 'form', 'paint', 'pose', 'high', 'light'), ...rows.map(([name, m]) => line(name, m.form, m.paint, m.pose, m.high, m.light)), ''].join('\n');
  await expect(text, 'an approved look has CHANGED (which one and in what: the lines below). If it was asked for, see it with `npm run look`, then `npx vitest run tools/check/approved -u`').toMatchFileSnapshot('./approved.txt');
}, 120_000);
