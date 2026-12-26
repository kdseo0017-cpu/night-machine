import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { battleConfig, MARKINGS, PATCHES, START_CONFIGS } from '../../config';
import { footprint, frontOf, objectDef } from '../../sim/battle/derive';
import { swapSpots } from '../../sim/battle/placement';
import { Camera } from '../camera';
import { OTTER_SCARVES } from '../looks';
import { Session } from '../session';
import * as dims from './dims';
import { GROUND_Y, TILT } from './dims';
import { facing } from './facing';
import { Flow, FLOW } from './flow';
import { distance, pause } from './gaze';
import { MAX_CONE, shared } from './gl/lit';
import { Jolt, JOLT } from './jolt';
import { CREW, goodsOf, KIT, kitOf, stackOf } from './kit';
import { LightRig } from './lights';
import { LAMPS, tierAt } from './tiers';
import { follow, Show, STREAM_FIRE, wakes, waveFront } from '../show';
import { digsFrom, joinsOf, steady } from './outside';
import { boxesOn, pick, type OtterBox } from './pick';
import { APART, gunKit, handdrill, HEARTS, type HeartLook } from './kit/things';
import { restState, type KitModule, type KitOptions, type KitState, type KitThing, type Motion } from './kit/types';
import { combatRack, modelDims, monster, otter as otterModel, RigSet, type Model, type Rig, type Words } from './models';
import { boxBefore } from './world';

const cfg = START_CONFIGS.lastDay.battle;

describe('the kit', () => {
  // What the rules do not know yet, and the rig, which takes no tile.
  const sizes: Record<string, { w: number; h: number }> = { hospital: { w: 1, h: 2 }, ...Object.fromEntries(Object.entries(cfg.objects).map(([id, o]) => [id, { w: o.w, h: o.h }])), ...Object.fromEntries(Object.entries(battleConfig.buildings).map(([id, { w, h }]) => [id, { w, h }])), rig: { w: 4, h: 2 } };
  const all: [string, KitModule][] = [...Object.entries(KIT), ['crew', CREW], ...HEARTS.map((x, i): [string, KitModule] => [`heart of tier ${i + 1}`, x.kit]), ['handdrill', handdrill], ['piece turret', gunKit('turret')], ['piece mortar', gunKit('mortar')], ['piece flame', gunKit('flame')], ['piece autocannon', gunKit('autocannon', 0.6)], ...Object.keys(cfg.items).map((id): [string, KitModule] => [`item ${id}`, goodsOf(id)]), ...Object.keys(cfg.items).flatMap((id): [string, KitModule][] => { const pile = stackOf(id); return pile ? [[`pile of ${id}`, pile]] : []; })];

  it('has a model for everything the game can put on the map', () => {
    const ids = [...Object.keys(cfg.structures), ...Object.keys(cfg.objects), ...Object.keys(cfg.monsters), ...Object.keys(cfg.terrain)];
    expect(ids.filter((id) => !(id in KIT))).toEqual([]);
  });

  /** The box round everything a copy shows, its parts moved to where the pose has put them. */
  const boxOf = (rig: Rig, but: readonly string[] = []): THREE.Box3 => {
    const box = new THREE.Box3();
    const at = rig.geometry.getAttribute('position');
    const bone = rig.geometry.getAttribute('aBone');
    const place = new THREE.Matrix4();
    rig.getMatrixAt(rig.at, place);
    const p = new THREE.Vector3();
    for (let i = 0; i < at.count; i++) {
      const m = rig.mat.subarray(bone.getX(i) * 12, bone.getX(i) * 12 + 12) as unknown as number[];
      if (but.includes(rig.bones[bone.getX(i)]?.name ?? '')) continue;
      // Hidden parts are shrunk to nothing.
      if (m.slice(0, 3).every((v) => v === 0)) continue;
      const row = (k: number): number => (m[k] as number) * at.getX(i) + (m[k + 1] as number) * at.getY(i) + (m[k + 2] as number) * at.getZ(i) + (m[k + 3] as number);
      box.expandByPoint(p.set(row(0), row(4), row(8)).applyMatrix4(place));
    }
    return box;
  };
  /** Builds a thing, poses one copy in the middle, and measures it. */
  const measure = (kit: KitModule, o: KitOptions, state: KitState): THREE.Box3 => {
    if (!('model' in kit)) return new THREE.Box3().setFromObject(kit.build(o));
    const object = kit.model.build({ cap: 1 });
    const words: Words = { x: 0, y: 0, z: 0, yaw: 0, face: 0, aim: 0, scale: 1 };
    kit.say(state, words, o);
    kit.model.pose(object, words, 1.7);
    const rig = object instanceof RigSet ? (Object.values(object.rigs).find((r) => r.count > 0) as Rig) : object;
    kit.posed?.(rig, state);
    return boxOf(rig);
  };

  it('puts every part where its own turn and the parts it hangs on bring it', () => {
    const rig = (monster.build({ cap: 1 }) as RigSet).rigs[0]!.put({ x: 0, y: 0, z: 0 });
    const own = rig.bones.map((_, i) => ({ turn: i % 3 === 0 ? [0, 0, 0] : [0.3 * i, -0.7 + 0.2 * i, 0.11 * i], move: [0.02 * i, -0.01 * i, 0.03], size: 1 + 0.1 * (i % 4) }));
    own.forEach(({ turn: [x, y, z], move: [mx, my, mz], size }, i) => void rig.turn(rig.bones[i]!.name, x!, y, z).move(rig.bones[i]!.name, mx!, my, mz).size(rig.bones[i]!.name, size));
    rig.done();
    const placed: THREE.Matrix4[] = [];
    rig.bones.forEach(({ x, y, z, parent }, i) => {
      const { turn: [rx, ry, rz], move: [mx, my, mz], size } = own[i]!;
      const about = new THREE.Matrix4().makeTranslation(x + mx!, y + my!, z + mz!).multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')));
      const at = about.scale(new THREE.Vector3(size, size, size)).multiply(new THREE.Matrix4().makeTranslation(-x, -y, -z));
      placed[i] = parent < 0 ? at : placed[parent]!.clone().multiply(at);
      // Columns there, rows here.
      const rows = placed[i]!.clone().transpose().elements.slice(0, 12);
      rows.forEach((n, k) => expect(rig.mat[i * 12 + k]).toBeCloseTo(n, 4));
      expect(rig.data[i * 12 + 3]).toBe(rig.mat[i * 12 + 3]);
    });
  });

  it('looks the parts of a monster up by name only once, however many there are of it', () => {
    const set = monster.build({ cap: 4 }) as RigSet;
    const words = (seed: number): Words => ({ x: 0, y: 0, z: 0, yaw: 0, face: 0, aim: 0, scale: 1, kind: 0, act: 'walk', seed });
    monster.pose(set, words(1), 0.4);
    const asked = vi.spyOn(set.rigs[0]!.index, 'get');
    for (let i = 0; i < 20; i++) monster.pose(set, words(i), 0.4 + i);
    expect(asked).not.toHaveBeenCalled();
  });

  it('works out a rock, a vein and a great lode only once while they lie there, and anew when some of it is dug or its neighbour goes', () => {
    for (const thing of [KIT.tallRock!, KIT.oreVein!, KIT.field!, KIT.richVein!] as KitThing[]) {
      const object = thing.model.build({ cap: 2 });
      const rigs = object instanceof RigSet ? Object.values(object.rigs) : [object];
      const done = rigs.map((r) => vi.spyOn(r, 'done'));
      const joins = { left: true, right: false, front: false, back: false };
      const draw = (x: number, amount: number, left = true, seed = 0.37): number[] => {
        const words: Words = { x, y: 0, z: 0, yaw: 0, face: 0, aim: 0, scale: 1 };
        thing.say({ ...restState(), seed, amount, joins: { ...joins, left } }, words, { w: 1, h: 1, stage: 0, variant: 0 });
        object.begin();
        thing.model.pose(object, words, 0);
        object.end();
        const rig = rigs.find((r) => r.count > 0)!;
        expect(rig.instanceMatrix.array[12]).toBeCloseTo(x, 5);
        return [...rig.data.subarray(0, rig.width * 4)];
      };
      const times = (): number => done.reduce((n, d) => n + d.mock.calls.length, 0);
      const first = draw(0, 1);
      const dug = draw(0.1, 0.4);
      const alone = draw(0.2, 1, false);
      expect(times()).toBe(3);
      expect(dug).not.toEqual(first);
      expect(alone).not.toEqual(first);
      for (let i = 0; i < 5; i++) expect(draw(0.2 + i / 10, 1, false)).toEqual(alone);
      expect(times()).toBe(3);
      expect(draw(1, 1)).toEqual(first);
      // Another one is another one, though everything else about it is the same.
      expect(draw(1, 1, true, 0.62)).not.toEqual(first);
    }
  });

  it.each(all)('%s keeps to its tiles and to the height the mouse goes by', (id, kit) => {
    const complain = vi.spyOn(console, 'error');
    const { w, h } = kit.wide ? { w: 2, h: 1 } : (sizes[HEARTS.some((x) => x.kit === kit) ? 'heart' : id] ?? { w: 1, h: 1 });
    const variants = 'variants' in kit ? (kit.variants ?? 1) : 1;
    for (let variant = 0; variant < variants; variant++) for (const stage of [0, 1, 2, 3, 4, 5]) {
      const box = measure(kit, { w, h, stage, variant }, restState());
      // A little more for a barrel and doors that hang in their hinges; the stained earth round a great lode runs out further.
      // The long barrels of a gun that fires over the outer wall reach a hand's breadth beyond that (see the next test).
      const more = id === cfg.land.lodes.def ? 0.75 : kit.stream && stage < 5 ? kit.stream.mouth - w / 2 + 0.01 : 0.42;
      expect(Math.max(-box.min.x, box.max.x), 'x').toBeLessThan(w / 2 + more);
      expect(Math.max(-box.min.z, box.max.z), 'z').toBeLessThan(h / 2 + more);
      if (stage < 5) expect(Math.abs(box.max.y - kit.height), `height ${box.max.y}`).toBeLessThan(0.16);
    }
    expect(complain.mock.calls).toEqual([]);
    complain.mockRestore();
  });

  it('a gun with long barrels keeps all but these inside its block, wherever it aims and whichever way is out', () => {
    const guns = all.filter(([, kit]) => kit.stream);
    expect(guns.length).toBeGreaterThan(0);
    for (const [id, kit] of guns) {
      if (!('model' in kit)) throw new Error('no model');
      const { w } = sizes[id]!;
      const object = kit.model.build({ cap: 1 });
      for (let out = 0; out < 4; out++) for (let i = 0; i < 16; i++) for (const rise of [0, STREAM_FIRE.rise]) {
        const aim = (i / 16) * Math.PI * 2;
        const words: Words = { x: 0, y: 0, z: 0, yaw: 0, face: 0, aim, scale: 1 };
        kit.say({ ...restState(), out: (out * Math.PI) / 2, rise }, words, { w, h: w, stage: 0, variant: 0 });
        kit.model.pose(object, words, 0);
        const rig = object instanceof RigSet ? (Object.values(object.rigs).find((r) => r.count > 0) as Rig) : object;
        const box = boxOf(rig, ['spin', 'hot']);
        expect(Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z), `out ${out}, aim ${i}`).toBeLessThanOrEqual(w / 2);
        // And the barrels look where it aims.
        const whole = boxOf(rig);
        const on = (c: number, low: number, high: number): number => Math.max(c * low, c * high);
        expect(on(Math.cos(aim), whole.min.x, whole.max.x) + on(Math.sin(aim), whole.min.z, whole.max.z), `out ${out}, aim ${i}`).toBeGreaterThan((kit.stream?.mouth ?? 0) - 0.1);
      }
    }
  });

  it('the generator keeps to its tiles while its next tier is fitted, and loses and gains parts as the work goes on', () => {
    const [first, second] = HEARTS as [HeartLook, HeartLook];
    const own = { w: 3, h: 3, stage: 0, variant: 0 };
    /** How many of its parts are to be seen. */
    const seen = (kit: KitThing, fitted: number): number => {
      const rig = kit.model.build({ cap: 1 }) as Rig;
      const words: Words = { x: 0, y: 0, z: 0, yaw: 0, face: 0, aim: 0 };
      kit.say({ ...restState(), fitted }, words, own);
      kit.model.pose(rig, words, 0);
      return rig.bones.filter((_, i) => rig.mat[i * 12] !== 0 || rig.mat[i * 12 + 2] !== 0).length;
    };
    const parts = second.parts as KitThing;
    const shares = [0, 0.1, 0.3, 0.5, 0.7, 1];
    for (const fitted of shares.slice(1)) {
      const box = measure(parts, own, { ...restState(), fitted });
      expect(Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z)).toBeLessThan(1.5);
      expect(box.max.y).toBeLessThan(parts.height + 0.6);
    }
    const lying = shares.map((x) => seen(parts, x));
    expect(lying).toEqual([...lying].sort((a, b) => a - b));
    expect(lying.at(-1)).toBeGreaterThan(lying[0] as number);
    expect(seen(first.kit, 0)).toBe(seen(first.kit, -1));
    expect(seen(first.kit, 1)).toBeLessThan(seen(first.kit, -1));
  });

  it('the level of a tank grows from one and the same end; turned, that end is the lower one', () => {
    const tank = kitOf('fuelTank');
    if (!('model' in tank)) throw new Error('no model');
    /** Where the level reaches from and to, along the tank, and how high up the turned one it reaches. */
    const level = (fuel: number): { from: number; to: number; turned: number } => {
      const rig = tank.model.build({ cap: 1 }) as Rig;
      const words: Words = { x: 0, y: 0, z: 0, yaw: 0, face: 0, aim: 0 };
      tank.say({ ...restState(), fuel }, words, { w: 2, h: 1, stage: 0, variant: 0 });
      tank.model.pose(rig, words, 0);
      const bone = rig.bones.findIndex((b) => b.name === 'level');
      const at = rig.geometry.getAttribute('position');
      const of = rig.geometry.getAttribute('aBone');
      const xs = [...Array(at.count).keys()].filter((i) => of.getX(i) === bone).map((i) => rig.mat[bone * 12]! * at.getX(i) + rig.mat[bone * 12 + 3]!);
      const [from, to] = [Math.min(...xs), Math.max(...xs)];
      return { from, to, turned: new THREE.Vector3(to, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2).z };
    };
    const [low, half, full] = [level(0.1), level(0.5), level(1)];
    expect(half.from).toBeCloseTo(low.from);
    expect(full.from).toBeCloseTo(low.from);
    expect(half.to - half.from).toBeCloseTo((full.to - full.from) / 2);
    expect(low.to).toBeLessThan(half.to);
    // Up the picture is toward smaller y of the map.
    expect(full.turned).toBeLessThan(half.turned);
  });

  it('its window is amber where there is fuel and black where there is none', () => {
    const tank = kitOf('fuelTank');
    if (!('model' in tank)) throw new Error('no model');
    const { geometry, bones } = tank.model.build({ cap: 1 }) as Rig;
    const [at, of, color] = ['position', 'aBone', 'color'].map((name) => geometry.getAttribute(name) as THREE.BufferAttribute);
    const top = [...Array(at!.count).keys()].filter((i) => at!.getY(i) > 0.88 && Math.abs(at!.getX(i)) < 0.73 && Math.abs(at!.getZ(i)) < 0.14);
    const paints = (name: string) => top.filter((i) => bones[of!.getX(i)]?.name === name).map((i) => [color!.getX(i), color!.getY(i), color!.getZ(i)] as const);
    const [fuel, glass] = [paints('level'), paints('tank')];
    expect(Math.min(fuel.length, glass.length)).toBeGreaterThan(3);
    // Never the red of the eyes: at least a third as much green as red.
    for (const [r, g, b] of fuel) expect([r > 0.05, g > r / 3, g > 3 * b]).toEqual([true, true, true]);
    for (const paint of glass) expect(Math.max(...paint)).toBeLessThan(0.05);
    // It is dull: a smooth one mirrors the lamp of the room, and the fuel is white.
    const rough = geometry.getAttribute('aMat') as THREE.BufferAttribute;
    for (const i of top.filter((n) => ['level', 'edge'].includes(bones[of!.getX(n)]?.name ?? ''))) expect(rough.getX(i)).toBeGreaterThan(0.75);
    // Nothing runs along the window, or the fuel is a plank: at one place across it has one colour from end to end.
    const across = new Map<string, Set<string>>();
    for (const i of top.filter((n) => bones[of!.getX(n)]?.name === 'level')) {
      const at0 = `${at!.getY(i).toFixed(4)} ${at!.getZ(i).toFixed(4)}`;
      across.set(at0, (across.get(at0) ?? new Set()).add([color!.getX(i), color!.getY(i), color!.getZ(i)].map((x) => x.toFixed(4)).join(' ')));
    }
    expect([...across.values()].every((all) => all.size === 1)).toBe(true);
  });

  it('the floor of the bunkers is far darker than the shale that lies in them, at every tier', async () => {
    // @ts-expect-error The models are plain JavaScript; only what the game takes from them has types.
    const { slots } = await import('./models/kit/kit.js');
    const light = (p: { c: number[] }): number => Math.max(...p.c);
    const { hollow, shale } = slots('heart') as Record<string, { c: number[] }>;
    expect(6 * light(hollow!)).toBeLessThan(0.6 * light(shale!));
    for (const { kit } of HEARTS) {
      const { geometry, bones } = kit.model.build({ cap: 1 }) as Rig;
      const [of, color] = ['aBone', 'color'].map((name) => geometry.getAttribute(name) as THREE.BufferAttribute);
      const floor = [...Array(of!.count).keys()].filter((i) => hollow!.c.every((x, k) => Math.abs(color!.getComponent(i, k) - x) < 1e-6));
      expect(floor.length).toBeGreaterThan(3);
      // It is no part of what goes with the fuel.
      expect(floor.some((i) => bones[of!.getX(i)]?.name.startsWith('shale'))).toBe(false);
    }
  });

  it('and it follows what is in the tank without a jump, up and down', () => {
    expect(follow(undefined, 0.7, 0.1)).toBe(0.7);
    for (const [from, to] of [[0.2, 0.9], [0.9, 0.2]] as const) {
      let [now, most] = [from as number, 0];
      for (let i = 0; i < 60; i++) {
        const next = follow(now, to, 1 / 30);
        most = Math.max(most, Math.abs(next - now));
        expect(Math.abs(to - next)).toBeLessThanOrEqual(Math.abs(to - now));
        now = next;
      }
      expect(Math.abs(to - now)).toBeLessThan(0.02);
      expect(most).toBeLessThan(0.1);
    }
  });

  const motions: [string, KitModule, Motion[]][] = [
    ['otter', CREW, ['idle', 'walk', 'carry', 'build', 'dig', 'reach', 'cook', 'plant', 'harvest', 'eat', 'relax', 'haul', 'carried', 'ready', 'fire', 'hit', 'gear', 'sleep', 'down',
      'lean', 'scan', 'patrol', 'warm', 'pat', 'talk', 'talkSat', 'sip', 'clean', 'doze', 'toss', 'watch', 'watchSat']],
    ['shard', kitOf('shard'), ['idle', 'walk', 'strike', 'push', 'cling', 'die']],
    ['shelled', kitOf('shelled'), ['idle', 'walk', 'strike', 'push', 'cling', 'die']],
  ];
  it.each(motions)('%s moves in every way it has, close to its place', (_id, kit, all) => {
    for (const motion of all) for (const geared of [false, true]) {
      const box = measure(kit, { w: 1, h: 1, stage: 0, variant: 0 }, { ...restState(), motion, geared, seed: 3, since: 0.4, left: 0.2, walked: 1.3, speed: 3, done: 0.5 });
      expect(Number.isFinite(box.max.y + box.min.x + box.max.z), motion).toBe(true);
      expect(Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z), motion).toBeLessThan(1.5);
    }
  });

  it('an otter wears the scarf it is given, and the ten looks of the model stay as they are', () => {
    const before = JSON.stringify(otterModel.LOOKS);
    const rig = (CREW as KitThing).model.build({ cap: 1 }) as Rig;
    const row = (scarf: [number, number, number] | null): string => {
      const words: Words = { x: 0, y: 0, z: 0, face: 0 };
      (CREW as KitThing).say({ ...restState(), scarf }, words, { w: 1, h: 1, stage: 0, variant: 0 });
      (CREW as KitThing).model.pose(rig, words, 1);
      return Array.from(rig.data).join();
    };
    const own = row(null);
    expect(row([0.125, 0.25, 0.375])).toContain('0.125,0.25,0.375');
    expect(row(null)).toBe(own);
    expect(JSON.stringify(otterModel.LOOKS)).toBe(before);
  });

  it('the shelled one is clearly larger than a shard, and both show how hot they are', () => {
    const wide = (id: string): number => {
      let sum = 0;
      for (let seed = 0; seed < 6; seed++) {
        const box = measure(kitOf(id), { w: 1, h: 1, stage: 0, variant: 0 }, { ...restState(), seed });
        sum += (box.max.x - box.min.x) * (box.max.z - box.min.z);
      }
      return Math.sqrt(sum / 6);
    };
    expect(wide('shelled')).toBeGreaterThan(1.15 * wide('shard'));
    for (const id of ['shard', 'shelled']) {
      const words: Words = { x: 0, y: 0, z: 0 };
      (kitOf(id) as KitThing).say({ ...restState(), heat: 0.7 }, words, { w: 1, h: 1, stage: 0, variant: 0 });
      expect(words.heat).toBe(0.7);
    }
  });

  it('the pilot flame stands ready at the projector, and at no other gun', () => {
    expect(['flame', 'turret', 'mortar'].map((id) => kitOf(id).pilot !== undefined)).toEqual([true, false, false]);
  });

  it('a striker reaches out just when its blow lands', () => {
    const kit = kitOf('shard') as KitThing;
    const since = (left: number): number => {
      const words: Words = { x: 0, y: 0, z: 0 };
      kit.say({ ...restState(), motion: 'strike', left, every: 1 }, words, { w: 1, h: 1, stage: 0, variant: 0 });
      return words.since as number;
    };
    // The model rears up for 0.3 seconds and comes down in the next 0.055.
    expect(since(0)).toBeGreaterThan(0.3);
    expect(since(0)).toBeLessThan(0.355);
    expect(since(0.5)).toBeGreaterThan(since(0));
    expect(since(1)).toBeCloseTo(since(0), 6);
  });

  it('the shapes that were chosen keep to their triangles', () => {
    const most = {
      wall: 300, door: 1000, turret: 2500, mortar: 3000, flame: 2500, shard: 1500, shelled: 1500, heart: 12000, gearRack: 6500, bed: 2500, hospital: 3500, stove: 4000, workbench: 4000, researchBench: 4000, smelter: 4000, refinery: 4000, fuelTank: 1500, pebbleBoard: 1500, lever: 1500, materialRack: 2000, freezerRack: 2200, rig: 5000, oreVein: 700, richVein: 1500, mushroom: 3500, potato: 3500, fiberwood: 3500,
    };
    for (const [id, limit] of Object.entries(most)) {
      expect(Object.keys(KIT)).toContain(id);
      const object = (kitOf(id) as KitThing).model.build();
      const rigs = object instanceof RigSet ? Object.values(object.rigs) : [object];
      for (const rig of rigs) expect((rig.geometry.index?.count ?? 0) / 3, rig.name).toBeLessThanOrEqual(limit);
    }
    // Every tier of the generator, and what lies in it while it is fitted, by the limit of the first.
    for (const kit of HEARTS.flatMap((x) => [x.kit, ...(x.parts ? [x.parts] : [])])) expect(((kit.model.build() as Rig).geometry.index?.count ?? 0) / 3).toBeLessThanOrEqual(most.heart);
  });

  it('the old bunker keeps to its place and its triangles, and its door opens', async () => {
    const { bunker } = cfg.rescue;
    // @ts-expect-error The models are plain JavaScript; only what the game takes from them has types.
    const model = (await import('./models/kit/bunker.js')) as Model;
    const rig = model.build() as Rig;
    expect((rig.geometry.index?.count ?? 0) / 3).toBeLessThanOrEqual(6000);
    rig.geometry.computeBoundingBox();
    const { min, max } = rig.geometry.boundingBox as THREE.Box3;
    // Its tiles, and earth that runs out over the bare ground around them.
    expect(Math.max(-min.x, max.x)).toBeLessThan(bunker.w / 2 + bunker.margin);
    expect(Math.max(-min.z, max.z)).toBeLessThan(bunker.h / 2 + bunker.margin);
    const foot = (open: number): readonly number[] => {
      model.pose(rig, { x: 0, y: 0, z: 0, open }, 0);
      return rig.spot([0, 0, 0], 'door', 0, 0.1, bunker.h / 2);
    };
    expect(foot(1)[2]).toBeLessThan((foot(0)[2] as number) - 1);
  });

  it.each(['x', 'y', 'z'])('a cylinder along %s is not inside out', async (axis) => {
    // @ts-expect-error The models are plain JavaScript; only what the game takes from them has types.
    const { Mesher, paint } = await import('./models/kit/geo.js');
    for (const seg of [6, 12]) {
      const { index, attributes } = new Mesher().cyl(0, 0, 0, 0.5, 2, seg, paint('#888888'), { axis, capStart: true }).geometry() as THREE.BufferGeometry;
      const [a, b, c] = [0, 0, 0].map(() => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
      let volume = 0;
      for (let i = 0; i < (index?.count ?? 0); i += 3) {
        [a, b, c].forEach((v, k) => v.fromBufferAttribute(attributes.position as THREE.BufferAttribute, index?.getX(i + k) ?? 0));
        volume += a.dot(b.cross(c)) / 6;
      }
      // That of the round one is pi / 2; one that is inside out has a volume below nothing.
      expect(volume, `${seg} sides`).toBeGreaterThan(1);
    }
  });

  it('an otter that changes opens the box it stands before', () => {
    const session = new Session({ seed: 8, start: 'lastDay' });
    const board = session.board();
    const rack = board.b.objects.find((o) => objectDef(board.cfg, o).gearRack);
    const { bones } = combatRack.build() as unknown as { bones: { name: string; x: number; z: number }[] };
    for (const turned of [false, true]) {
      const o = { ...rack, turned } as NonNullable<typeof rack>;
      const spots = swapSpots(board, o);
      const [w, h] = turned ? [1, 4] : [4, 1];
      const middle = { x: (o.tile % board.d.width) + w / 2, y: Math.floor(o.tile / board.d.width) + h / 2 };
      spots.forEach((tile, spot) => {
        const box = bones.find((b) => b.name === `tuba${boxBefore(spot, spots.length, turned)}`) as (typeof bones)[number];
        // Its front is turned to the right.
        const at = turned ? { x: middle.x + box.z, y: middle.y - box.x } : { x: middle.x + box.x, y: middle.y + box.z };
        const from = { x: (tile % board.d.width) + 0.5, y: Math.floor(tile / board.d.width) + 0.5 };
        expect(Math.hypot(from.x - at.x, from.y - at.y), `${turned} ${spot}`).toBeLessThan(1.05);
      });
    }
  });

  it('a great lode lies low, loses its blocks as it is dug, and leaves a trench', () => {
    const kit = kitOf(cfg.land.lodes.def) as KitThing;
    const on = { left: true, right: true, front: false, back: true };
    const boxOf = (amount: number, seed: number): THREE.Box3 => measure(kit, { w: 1, h: 1, stage: 0, variant: 0 }, { ...restState(), seed, amount, joins: on });
    for (let i = 0; i < 12; i++) {
      const [whole, half, none] = [1, 0.5, 0].map((amount) => boxOf(amount, i / 12)) as [THREE.Box3, THREE.Box3, THREE.Box3];
      // The machine drives over it; its feet are higher.
      expect(whole.max.y).toBeLessThan(0.45);
      expect(whole.max.y).toBeGreaterThan(0.12);
      expect(half.max.y).toBeLessThanOrEqual(whole.max.y + 1e-6);
      expect(none.max.y).toBeLessThan(0.12);
      expect(none.max.x - none.min.x).toBeGreaterThan(0.9); // still there
    }
  });

  it('every otter has the scarf that goes with its face, as in the lists of the game', () => {
    OTTER_SCARVES.forEach((hex, seed) => {
      const words: Words = { x: 0, y: 0, z: 0 };
      CREW.say({ ...restState(), seed }, words, { w: 1, h: 1, stage: 0, variant: 0 });
      expect(otterModel.LOOKS[words.who as number]?.scarf).toEqual(new THREE.Color(hex).toArray());
    });
  });

  it('a drawn otter shows its patch and its one mark, none of the ten features, and is still one mesh', () => {
    // The snout is the least there is and needs no part of its own.
    expect(['snout', ...otterModel.PATCHES]).toEqual([...PATCHES]);
    expect([...otterModel.MARKS]).toEqual([...MARKINGS]);
    const rig = otterModel.build({}) as Rig;
    expect(rig).toBeInstanceOf(THREE.InstancedMesh);
    // A part that is hidden has shrunk to nothing.
    const shown = (words: Words): string[] => {
      otterModel.pose(rig, words, 0);
      return rig.bones.flatMap(({ name }, i) => (/^[cf]:/.test(name) && Math.hypot(...rig.data.slice(i * 12, i * 12 + 3)) > 0.01 ? [name] : []));
    };
    for (const patch of PATCHES) {
      for (const mark of MARKINGS) {
        const words: Words = { x: 0, y: 0, z: 0 };
        CREW.say({ ...restState(), coat: { fur: [1, 1, 1], patch, mark } }, words, { w: 1, h: 1, stage: 0, variant: 0 });
        expect(shown(words).sort()).toEqual([...(patch === 'snout' ? [] : [`c:${patch}`]), `c:${mark}`].sort());
      }
    }
    const plain: Words = { x: 0, y: 0, z: 0 };
    CREW.say(restState(), plain, { w: 1, h: 1, stage: 0, variant: 0 });
    expect(shown(plain).every((name) => name.startsWith('f:'))).toBe(true);
  });

  it('the models are as high as the rest of the picture takes them for', () => {
    for (const k of ['WALL_H', 'GROUND_Y', 'STEP_H', 'DOOR_H', 'RUBBLE_H'] as const) expect(modelDims[k]).toBe(dims[k]);
  });
});

describe('the front of a machine', () => {
  it('its model looks at the tile where its otter stands, in all four directions, and lies on its own tiles', () => {
    const width = 100;
    const tile = 50 * width + 50;
    const machines = Object.keys(cfg.objects).filter((id) => cfg.objects[id]!.front);
    expect(machines.length).toBeGreaterThan(0);
    for (const id of machines) for (const turned of [false, true]) for (const flipped of [false, true]) {
      const def = cfg.objects[id]!;
      const o = { tile, turned, flipped };
      const front = frontOf(def, o, width)!;
      const yaw = facing(def, o, kitOf(id), width);
      const cos = Math.round(Math.cos(yaw));
      const sin = Math.round(Math.sin(yaw));
      // Its +z, on the map.
      expect([id, turned, flipped, -sin + 0, cos + 0]).toEqual([id, turned, flipped, front.dx + 0, front.dy + 0]);
      // The models of tables are 2 wide and 1 deep, the cabinets 1 wide and 2 deep.
      const [w, h] = kitOf(id).wide ? [2, 1] : [def.w, def.h];
      const own = footprint(def, tile, turned, width).map((t) => t % width);
      expect([id, turned, flipped, sin === 0 ? w : h]).toEqual([id, turned, flipped, Math.max(...own) - Math.min(...own) + 1]);
    }
  });

  it('an otter at work looks straight at the machine', () => {
    for (const [turned, flipped] of [[false, false], [true, false], [false, true], [true, true]] as const) {
      const session = new Session({ seed: 3, start: 'lastDay' });
      const board = session.board();
      const { b, d } = board;
      const o = b.objects.find((x) => x.def === 'smelter')!;
      Object.assign(o, { turned, flipped });
      const front = frontOf(cfg.objects.smelter!, o, d.width)!;
      const worker = b.otters[0]!;
      Object.assign(worker, { device: o.id, cost: 0, x: front.tile % d.width, y: Math.floor(front.tile / d.width) });
      const show = new Show(() => {}, () => {});
      for (let i = 0; i < 60; i++) show.update(session, 1 / 30);
      const { angle } = show.otterView(worker.id);
      expect([turned, flipped, Math.round(Math.cos(angle)) + 0, Math.round(Math.sin(angle)) + 0]).toEqual([turned, flipped, -front.dx + 0, -front.dy + 0]);
    }
  });
});

describe('picking in the leaning picture', () => {
  const session = new Session({ seed: 8, start: 'lastDay' });
  const board = session.board();
  const { b, d, cfg: battle } = board;
  const camera = new Camera();
  camera.width = 1707;
  camera.height = 769;
  camera.x = b.deck.x + 4.5;
  camera.y = b.deck.y + 4.75;
  camera.lean(TILT);
  /** The tile that a point in space is seen as. */
  const hit = (x: number, y: number, up: number, otters: OtterBox[] = []): [number, number, number] => {
    const seen = pick(board, camera, camera.screenX(x), camera.screenY(y, up), otters);
    return [Math.floor(seen.x), Math.floor(seen.y), seen.otters[0] ?? -1];
  };
  const tiles = (keys: string[]): [number, number, string][] => keys.map((k) => [Number(k) % d.width, Math.floor(Number(k) / d.width), k]);

  it.each([11, 20, 46])('finds what stands on a tile by its top and by its front, zoomed to %i tiles', (view) => {
    camera.view = view;
    for (const [x, y] of tiles([...Object.keys(board.map.base), ...Object.keys(board.map.mount)])) {
      const boxes = boxesOn(board, x, y);
      const high = boxes.reduce((p, q) => (q.top > p.top ? q : p));
      for (const u of [0.15, 0.5, 0.85]) for (const v of [0.15, 0.5, 0.85]) {
        const at = [high.x0 + (high.x1 - high.x0) * u, high.z0 + (high.z1 - high.z0) * v] as const;
        expect(hit(at[0], at[1], high.top - 1e-6)).toEqual([x, y, -1]);
      }
      // The front of a wall, where nothing stands before it.
      if (boxes.length === 1 && boxesOn(board, x, y + 1).length === 0) expect(hit(x + 0.5, y + 0.9999, high.top * 0.6)).toEqual([x, y, -1]);
    }
    for (const o of b.objects) {
      const def = objectDef(battle, o);
      const [w, h] = o.turned ? [def.h, def.w] : [def.w, def.h];
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const x = (o.tile % d.width) + i;
        const y = Math.floor(o.tile / d.width) + j;
        expect(hit(x + 0.5, y + 0.5, (boxesOn(board, x, y)[0]?.top ?? 0) - 1e-6)).toEqual([x, y, -1]);
      }
    }
  });

  it('finds the ground, and the rocks in front of it', () => {
    camera.view = 60;
    let rocks = 0;
    const hung = b.objects.filter((o) => objectDef(battle, o).onHull).map((o) => ({ x: o.tile % d.width, y: Math.floor(o.tile / d.width) }));
    for (let y = b.deck.y - 20; y < b.deck.y + 28; y++) for (let x = b.deck.x - 22; x < b.deck.x + 30; x++) {
      const t = y * d.width + x;
      if (d.deck[t] === 1) continue;
      if (d.land[t] !== 0) {
        rocks++;
        expect(hit(x + 0.5, y + 0.5, (boxesOn(board, x, y)[0]?.top ?? 0) - 1e-6)).toEqual([x, y, -1]);
      } else if (boxesOn(board, x, y + 1).length === 0 && !hung.some((h) => Math.hypot(x - h.x, y - h.y) < 3)) expect(hit(x + 0.5, y + 0.5, GROUND_Y)).toEqual([x, y, -1]);
    }
    expect(rocks).toBeGreaterThan(0);
  });

  it('finds an otter by its head and its feet, and not behind a wall', () => {
    camera.view = 20;
    const at = { x: b.deck.x + 1.5, y: b.deck.y + 2.5 };
    const otters = [{ id: 7, at, floor: 0, lying: false }];
    expect(hit(at.x, at.y, 0.8, otters)[2]).toBe(7);
    expect(hit(at.x, at.y + 0.3, 0.05, otters)[2]).toBe(7);
    expect(hit(at.x + 0.6, at.y, 0, otters)[2]).toBe(-1);
    // Close behind the lower wall, its feet are hidden by the wall's top.
    const low = [{ id: 7, at: { x: b.deck.x + 3.5, y: b.deck.y + 7.9 }, floor: 0, lying: false }];
    expect(hit(b.deck.x + 3.5, b.deck.y + 8.05, 1, low)).toEqual([b.deck.x + 3, b.deck.y + 8, -1]);
  });
});

describe('the camera push', () => {
  const far = (j: Jolt, calm = false): number => Math.hypot(...j.offset(calm));

  it('never leaves its limit, however much falls down at once', () => {
    const j = new Jolt();
    let most = 0;
    for (let i = 0; i < 600; i++) {
      if (i < 300 && i % 3 === 0) j.hit(i % 2 ? 'wall' : 'blast', Math.cos(i), Math.sin(i));
      j.update(1 / 60);
      most = Math.max(most, far(j));
    }
    expect(most).toBeGreaterThan(0.05);
    expect(most).toBeLessThanOrEqual(JOLT.most);
  });

  it('is one slow push that is over after about a second', () => {
    const j = new Jolt();
    j.hit('wall', 1, 0);
    const way: number[] = [];
    for (let i = 0; i < 90; i++) {
      j.update(1 / 60);
      way.push(j.offset(true)[0] / JOLT.calm);
    }
    expect(Math.max(...way)).toBeCloseTo(JOLT.push.wall, 2);
    expect(Math.max(...way.slice(66).map(Math.abs))).toBeLessThan(0.02);
    // Two turns are one there-and-back; three of these in a second would be the limit for flashing.
    const turns = way.filter((x, i) => i > 1 && Math.abs(x) > 0.005 && (x - (way[i - 1] as number)) * ((way[i - 1] as number) - (way[i - 2] as number)) < 0);
    expect(turns.length).toBeLessThanOrEqual(3);
  });

  it('is nearly gone with reduced flashing', () => {
    const j = new Jolt();
    j.hit('wall', 1, 0);
    j.update(0.15);
    expect(far(j, true)).toBeLessThan(0.03);
  });
});

describe('the searchlights', () => {
  it('keep their places when there are more guns than places, however often each fires', () => {
    const rig = new LightRig(new THREE.Scene(), 'low');
    const at = { x: 0, y: 0 };
    const shown = (time: number, weight: (i: number) => number): Map<number, number> => {
      rig.begin();
      for (let i = 0; i < MAX_CONE + 4; i++) rig.cone(i, i * 4, 1, 0, i * 4, 0, -8, LAMPS.search, 1, weight(i));
      rig.apply(tierAt(0, 0), at, { x: 20, y: 10 }, [], 1, 1, time);
      return new Map(Array.from({ length: shared.uConeN.value }, (_, k) => [(shared.uConeApex.value[k] as THREE.Vector4).x / 4, (shared.uConeCol.value[k] as THREE.Vector4).x]));
    };
    for (let f = 0; f < 60; f++) shown(f / 60, () => 2);
    const before = shown(1, () => 2);
    expect(before.size).toBe(MAX_CONE);
    // Everyone fires in turn: nobody's lamp jumps.
    for (let f = 1; f <= 60; f++) expect([...shown(1 + f / 60, (i) => 2 + 0.4 * ((f + i) % 2)).keys()].sort()).toEqual([...before.keys()].sort());
    // Two find a target while two others lose theirs: they change over, and no lamp's light ever jumps.
    let last = shown(2.1, () => 2);
    const lost = [...last.keys()].slice(0, 2);
    for (let f = 1; f <= 90; f++) {
      const now = shown(2.1 + f / 60, (i) => (lost.includes(i) ? 1 : 2));
      const full = Math.max(...now.values());
      for (const i of new Set([...now.keys(), ...last.keys()])) expect(Math.abs((now.get(i) ?? 0) - (last.get(i) ?? 0))).toBeLessThan(full * 0.1);
      expect(now.size).toBeLessThanOrEqual(MAX_CONE);
      last = now;
    }
    expect(lost.some((i) => last.has(i))).toBe(false);
  });
});

describe('the picture of the guns', () => {
  it('no gun fires before it is awake', () => {
    for (const w of Object.values(cfg.weapons)) expect(wakes(w)).toBeLessThan(w.shotSeconds);
  });

  it('a wave of air moves monsters from where they were seen to where they are, dazed for its time', () => {
    const session = new Session({ seed: 3, start: 'lastDay' });
    session.send({ type: 'debug.raid', count: 4 });
    session.frame(0.1);
    const show = new Show(() => {}, () => {});
    show.settle(session);
    show.update(session, 0.1);
    const { b, config } = session.board();
    const m = b.monsters[0] as (typeof b.monsters)[number];
    const v = show.monsters.get(m.id) as NonNullable<ReturnType<typeof show.monsters.get>>;
    const seen = { x: v.x, y: v.y };
    // It stands still where the wave has put it.
    Object.assign(m, { x: m.x + 2, toX: m.x + 2, toY: m.y, cost: 0, progress: 0, wake: session.world.clock.tick + 2 * config.tickRate });
    show.wave({ from: { x: seen.x - 2, y: seen.y }, angle: 0, reach: 4.5, wide: 5, still: 2, pushed: [{ id: m.id, dx: 2, dy: 0 }] });
    session.speed = 1;
    let far = seen.x;
    for (let f = 0; f < 60; f++) {
      session.frame(1 / 60);
      show.update(session, 1 / 60);
      expect(v.x).toBeGreaterThanOrEqual(far - 0.02);
      far = v.x;
    }
    expect(v.x).toBeCloseTo(m.x + 0.5, 1);
    expect(v.stun).toBeGreaterThan(0.9);
    expect(waveFront(10, 4.5)).toBe(4.5);
  });
});

describe('the flowing picture of a fast game', () => {
  const frame = 1 / 60;
  const running = (speed: number, calm = false): Flow => {
    const flow = new Flow();
    for (let i = 0; i < 30; i++) flow.share(speed, false, frame, calm);
    return flow;
  };

  it('is whole at normal speed, and flows the more the faster the game', () => {
    const share = (speed: number, calm = false): number => running(speed, calm).share(speed, false, frame, calm);
    expect(share(1)).toBe(1);
    expect(share(1, true)).toBe(1);
    expect([3, 6, 12].map((v) => share(v))).toEqual([3, 6, 12].map((v) => 1 - Math.exp(-frame / ((v - 1) * FLOW.each))));
    expect(share(12, true)).toBeLessThan(share(12));
  });

  it('is whole from the first picture of a pause on, at any speed', () => {
    for (const speed of [3, 6, 12]) for (const calm of [false, true]) {
      const flow = running(speed, calm);
      expect(flow.share(speed, false, frame, calm)).toBeLessThan(1);
      for (let i = 0; i < 5; i++) expect(flow.share(speed, true, frame, calm)).toBe(1);
      expect(flow.share(speed, false, frame, calm)).toBeLessThan(1);
    }
  });

  it('clears up within a moment when the game falls back to normal speed', () => {
    const flow = running(12);
    const after = Array.from({ length: 30 }, () => flow.share(1, false, frame, false));
    expect(after[0]).toBeLessThan(1);
    expect(after.at(-1)).toBe(1);
  });
});

describe('the mining outside', () => {
  it('keeps both paws of a digging otter on its drill, whenever one looks', () => {
    for (let who = 0; who < 9; who++) for (let now = 0; now < 40; now += 0.37) {
      // The motion pulls a lever in the first 18 hundredths of each turn.
      const turn = steady(now, who) * 0.35 + who * APART;
      expect(turn - Math.floor(turn)).toBeGreaterThan(0.19);
    }
  });
  it('puts a digger a quarter of a tile further from the rock than the next tile, also across a corner', () => {
    for (const [dx, dy] of [[1, 0], [0, -1], [-1, 1]] as const) {
      const at = { x: 5.5, y: 7.5 };
      const { x, y, face } = digsFrom({ x: at.x - dx, y: at.y - dy }, at);
      expect(Math.hypot(at.x - x, at.y - y)).toBeCloseTo(1.25, 6);
      expect(Math.cos(face) * dx + Math.sin(face) * dy).toBeGreaterThan(0.99);
    }
  });
  it('knows its neighbours by their side on the map', () => {
    expect(joinsOf((dx, dy) => dx === 1 && dy === 1)).toMatchObject({ rightFront: true, left: false, right: false, front: false, back: false, leftBack: false });
    expect(joinsOf((dx, dy) => dx === 0 && dy === -1).back).toBe(true);
  });
});

describe('the gaze of the dark', () => {
  const between = (pace: { speed: number; left: number }): [number, number] => [pause(pace, 0), pause(pace, 1)];
  it('is rare at full speed, every few seconds while the machine slows down, and more and more often while it stands', () => {
    // The rhythm of docs/ART_DIRECTION.md, 3.4.
    expect(between({ speed: 1, left: 1 })).toEqual([20, 40]);
    const [from, to] = between({ speed: 0.01, left: 1 });
    expect(from).toBeCloseTo(6, 0);
    expect(to).toBeCloseTo(10, 0);
    const standing = [1, 0.6, 0.3, 0].map((left) => pause({ speed: 0, left }, 0.5));
    expect(standing).toEqual([...standing].sort((a, b) => b - a));
    expect(standing[0]).toBeLessThanOrEqual(from);
  });
  it('closes in round the hull while the machine stands', () => {
    const near = [{ speed: 1, left: 1 }, { speed: 0, left: 1 }, { speed: 0, left: 0.5 }, { speed: 0, left: 0 }].map((pace) => distance(pace, 0.5));
    expect(near).toEqual([...near].sort((a, b) => b - a));
    expect(near.at(-1)).toBeGreaterThan(0);
  });
});
