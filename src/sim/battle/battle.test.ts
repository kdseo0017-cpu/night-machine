/**
 * The fight: raids, monsters, turrets, power, repairs and building. Goods, devices, driving and the dark era have
 * their own files. Expected values come from the config; decided values are pinned once, in
 * "decided numbers".
 */
import { describe, expect, it } from 'vitest';
import { START_CONFIGS, battleConfig, type BattleConfig } from '../../config';
import { Recorder, hashWorld, loadWorld, replay, saveWorld } from '../../core';
import { createGameSim } from '..';
import { footprint, landAt, objectDef } from './derive';
import { readBattle, type Board } from './battle';
import { entryChance } from './breach';
import { calendarTick } from './calendar';
import { maySend } from './commands';
import { checkBattle, checkPower } from './invariants';
import { materials } from './goods';
import { jobWaits, openRepairs } from './jobs';
import { jobTiles } from './placement';
import { getsThrough } from './heat';
import { pushMultiplier } from './monsters';
import { givePower, powerUse, turretDraw, type PowerClaim } from './power';
import { CORNERS, HOUSE, NO_RACKS, arm, bench, disarm, eventsOf, have, putBuilding, putObject, spent, stageRaid, supplies, type Bench, fell, BARE, fromSide, giving } from './testHelpers';
import type { Monster } from './types';

const B = battleConfig.battle;
const SHARD = B.monsters.shard!;

describe('decided numbers (docs/DECISIONS.md)', () => {
  it('are pinned here and nowhere else', () => {
    expect(B.deck.size).toBe(9);
    expect(B.alarm.seconds).toBe(30);
    expect(B.push.rows).toEqual([3, 5]);
    expect(B.push.cap).toBe(3);
    expect([B.breach.certain, B.breach.zero]).toEqual([2, 10]);
    expect(B.weapons.mortar).toMatchObject({ damage: 15, shotSeconds: 4, range: 16, minRange: 3, blast: 1, flightSeconds: 1, draw: 20 });
    expect(B.weapons.turret!.draw).toBe(10);
    expect([SHARD.speed, SHARD.windupSeconds, B.otter.speed, B.otter.swapSeconds]).toEqual([3, 0.3, 3, 4]);
    expect([B.work.repairRatio, B.work.wreckRepairShare, B.work.demolishRefund, B.work.rubbleRefund]).toEqual([0.75, 0.25, 0.5, 0.25]);
    expect(B.door.closeSeconds).toBe(0.6);
    expect(B.structures.door!.hp).toBe(B.structures.wall!.hp);
  });
});

describe('the start', () => {
  it('every start in the config can be set up and stands by its own rules', () => {
    for (const config of Object.values(START_CONFIGS)) {
      const t = bench(1, { start: config.battle.start });
      t.run(5);
    }
  });

  it('lays rocks out from the seed, none within the clearance of the machine', () => {
    const rocks = (seed: number): number[] => {
      const t = bench(seed);
      const g = readBattle(t.sim, t.world)!;
      return [...g.d.land.keys()].filter((i) => landAt(g.d, g.cfg, i)?.blocksMove);
    };
    expect(rocks(1)).toEqual(rocks(1));
    expect(rocks(2)).not.toEqual(rocks(1));
    for (let seed = 1; seed <= 20; seed++) {
      const t = bench(seed);
      const { width } = t.world.state.map;
      const parts = [t.b.deck, ...t.b.joined];
      const { size } = t.b.deck;
      const all = rocks(seed);
      expect(all.length).toBeGreaterThan(20);
      for (const tile of all) {
        const [tx, ty] = [tile % width, Math.floor(tile / width)];
        expect(Math.min(...parts.map(({ x, y }) => Math.max(x - tx, tx - (x + size - 1), y - ty, ty - (y + size - 1))))).toBeGreaterThan(B.land.clearance);
      }
    }
  });
});

describe('alarm and lever', () => {
  it('the lever is locked until the alarm, and locks again once raised after the raid', () => {
    const t = bench();
    expect(t.reason({ type: 'lever.set', down: true })).toBe('leverLocked');
    t.step({ type: 'debug.raid', count: 0 });
    expect(t.reason({ type: 'debug.raid', count: 0 })).toBe('raidActive');
    t.step({ type: 'lever.set', down: true });
    expect(t.reason({ type: 'lever.set', down: true })).toBe('unchanged');
    t.b.monsters.length = 0;
    t.step();
    expect(t.b.raid).toBeNull();
    expect(t.b.leverDown).toBe(true);
    expect(t.reason({ type: 'debug.raid', count: 0 })).toBe('leverDown');
    t.step({ type: 'lever.set', down: false });
    expect(t.reason({ type: 'lever.set', down: true })).toBe('leverLocked');
  });

  it('the calendar goes on in a fight, whatever the lever [director 2026-12-26]', () => {
    const t = bench();
    const at = (): number => calendarTick(t.b, t.world.clock);
    const from = at();
    t.step({ type: 'debug.raid', count: 0 });
    t.step({ type: 'lever.set', down: true });
    t.run(100);
    expect(t.b.raid).not.toBeNull();
    expect(at() - from).toBe(102);
  });

  it('the first monster reaches a wall about 30 s of walking after the alarm', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const t = bench(seed);
      t.step({ type: 'debug.raid', count: 0 });
      const from = t.world.clock.tick;
      t.until(() => t.b.records[0]!.contactTick >= 0, t.seconds(60));
      const took = (t.b.records[0]!.contactTick - from) / t.config.tickRate;
      expect(took).toBeGreaterThan(B.alarm.seconds - 0.5);
      expect(took).toBeLessThan(B.alarm.seconds / (1 - SHARD.slowMax) + B.alarm.startDelayMaxSeconds);
    }
  });

  it('monsters come from the side the arrow points to', () => {
    for (const seed of [1, 2, 3, 4]) {
      const t = bench(seed);
      t.step({ type: 'debug.raid', count: 0 });
      const raid = t.b.raid!;
      const mid = t.b.deck.x + (t.b.deck.size - 1) / 2;
      const midY = t.b.deck.y + (t.b.deck.size - 1) / 2;
      for (const m of t.b.monsters) {
        const dx = m.x - mid;
        const dy = m.y - midY;
        const dot = dx * raid.dirX + dy * raid.dirY;
        expect(dot).toBeGreaterThan(0);
        expect((dot * dot) / ((dx * dx + dy * dy) * (raid.dirX ** 2 + raid.dirY ** 2))).toBeGreaterThan(B.alarm.halfArcCosSquared - 0.01);
      }
    }
  });

  it('with the lever up no otter shoots; with it down the turrets fire within a second and the otters after changing', () => {
    const up = bench();
    stageRaid(up, [[4, -4]], 1e6);
    expect(eventsOf(up.run(up.seconds(8)), 'shot').filter((e) => e.weapon === B.otter.weapon)).toEqual([]);

    const t = bench();
    stageRaid(t, [[4, -4]], 1e6);
    const pulled = t.world.clock.tick;
    const events = [...t.step({ type: 'lever.set', down: true }), ...t.run(t.seconds(20))];
    const turret = eventsOf(events, 'shot').filter((e) => e.weapon === 'turret');
    const otter = eventsOf(events, 'shot').filter((e) => e.weapon === B.otter.weapon);
    expect(turret[0]!.tick - pulled).toBeLessThan(t.seconds(1));
    expect(otter.length).toBeGreaterThan(0);
    const geared = eventsOf(events, 'otter.geared');
    expect(geared.map((e) => e.outfit)).toEqual(['gear', 'gear', 'gear']);
    expect(otter[0]!.tick).toBeGreaterThan(geared[0]!.tick);
    expect(geared[0]!.tick - pulled).toBeGreaterThanOrEqual(t.seconds(B.otter.swapSeconds) - 1);
  });
});

describe('monsters at the walls', () => {
  it('push: the square root of the crowd, at most 3x', () => {
    expect([1, 4, 9, 16].map((n) => pushMultiplier(battleConfig, n))).toEqual([1, 2, 3, 3]);
  });

  it('the first strike comes 0.3 s after taking a place, then once per interval, with the push of the crowd', () => {
    const t = bench();
    disarm(t);
    stageRaid(t, [[4, -1]], 1e6);
    const events = t.run(t.seconds(3));
    const hits = eventsOf(events, 'wall.struck');
    const contact = eventsOf(events, 'raid.contact')[0]!;
    expect(hits[0]!.tick - contact.tick).toBe(t.seconds(SHARD.windupSeconds));
    expect(hits[1]!.tick - hits[0]!.tick).toBe(t.seconds(SHARD.strikeSeconds));
    expect(hits[0]!.damage).toBe(SHARD.wallDamage);
  });

  it('strikes only from the four facing tiles, one monster per tile, and crowds push', () => {
    const t = bench(3, { ...BARE });
    disarm(t);
    const spots: [number, number][] = [];
    for (let k = 0; k < 20; k++) spots.push([1 + (k % 7), -4 - Math.floor(k / 7)]);
    stageRaid(t, spots, 1e6);
    const events = t.run(t.seconds(8));
    const hits = eventsOf(events, 'wall.struck');
    const w = t.world.state.map.width;
    expect(hits.length).toBeGreaterThan(10);
    for (const h of hits) {
      expect([1, w]).toContain(Math.abs(h.tile - h.from));
      expect(h.damage).toBeLessThanOrEqual(SHARD.wallDamage * Math.min(B.push.cap, Math.sqrt(h.crowd)) + 1e-9);
    }
    expect(Math.max(...hits.map((h) => h.crowd))).toBeGreaterThan(1);
  });

  it('a pusher that steps up takes over the clock of the place', () => {
    const t = bench();
    disarm(t);
    // Strikers on both sides, so that the one behind has no place of its own to go to.
    stageRaid(t, [[3, -1], [4, -1], [5, -1], [4, -2]], 1e6);
    t.until(() => t.b.places.length === 3 && t.b.places.some((p) => p.pushers.length === 1), t.seconds(3));
    const place = t.b.places.find((p) => p.pushers.length === 1)!;
    const last = eventsOf(t.until(() => false || place.due > t.world.clock.tick + t.seconds(SHARD.strikeSeconds) - 2, t.seconds(3)), 'wall.struck');
    expect(last.length).toBeGreaterThan(0);
    const due = place.due;
    const striker = t.b.monsters.find((m) => m.id === place.striker)!;
    striker.hp = 1e-3;
    // A shell on the striker kills it; the pusher behind survives with its huge health.
    t.b.shells.push({ weapon: 'mortar', land: t.world.clock.tick, x: striker.x, y: striker.y, ground: false });
    t.step();
    const next = eventsOf(t.run(t.seconds(SHARD.strikeSeconds) + 1), 'wall.struck').filter((e) => e.from === place.tile);
    expect(next[0]!.tick).toBe(due);
  });

  it('a wall that falls becomes passable rubble and wrecks the turret on it', () => {
    const t = bench();
    const tile = t.at(0, 0);
    t.step({ type: 'debug.raid', count: 0 }, { type: 'debug.wreck', tile });
    const { map } = t.world.state;
    expect(map.base[String(tile)]!.wrecked).toBe(true);
    expect(map.mount[String(tile)]!.wrecked).toBe(true);
    expect(t.b.damage[String(tile)]).toBeUndefined();
  });
});

describe('through the hole', () => {
  it('certain within 2 tiles, then a straight fall to nobody at 10 tiles', () => {
    const { certain, zero } = B.breach;
    expect(entryChance(battleConfig, 0)).toBe(1);
    expect(entryChance(battleConfig, certain * 10)).toBe(1);
    expect(entryChance(battleConfig, zero * 10)).toBe(0);
    expect(entryChance(battleConfig, ((certain + zero) / 2) * 10)).toBeCloseTo(0.5, 9);
    expect(entryChance(battleConfig, Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('near monsters go in, far ones stay at their walls', () => {
    const t = bench();
    disarm(t);
    const [near, far] = stageRaid(t, [[4, -1], [4, 9]], 1e6);
    t.until(() => t.b.places.length === 2, t.seconds(3));
    const events = t.step({ type: 'debug.wreck', tile: t.at(4, 0) });
    expect(eventsOf(events, 'breach')[0]).toMatchObject({ entered: 1, outside: 2 });
    expect([near!.inside, far!.inside]).toEqual([true, false]);
    expect(far!.role).toBe('strike');
  });

  it('a fallen corner alone opens no way in', () => {
    const t = bench();
    disarm(t);
    stageRaid(t, [[0, -1]], 1e6);
    t.run(5);
    expect(eventsOf(t.step({ type: 'debug.wreck', tile: t.at(0, 0) }), 'breach')).toEqual([]);
  });

  it('a hole left open from the last raid lets monsters in when they arrive', () => {
    const t = bench();
    disarm(t);
    t.step({ type: 'debug.wreck', tile: t.at(4, 0) });
    const [m] = stageRaid(t, [[4, -4]], 1e6);
    m!.rollOnArrival = true;
    t.until(() => m!.inside, t.seconds(4));
  });

  it('each monster rolls once per hole: an old hole gives no second chance at a new one', () => {
    const t = bench();
    disarm(t);
    t.step({ type: 'debug.wreck', tile: t.at(6, 8) });
    const far = stageRaid(t, Array.from({ length: 40 }, (_, i) => [i - 16, -16] as [number, number]), 1e6);
    for (const m of far) m.rollOnArrival = true;
    // Everybody is more than 10 tiles away: nobody goes in now, and the old hole is far from where they arrive.
    const [fell] = eventsOf(t.step({ type: 'debug.wreck', tile: t.at(4, 0) }), 'breach');
    expect(fell).toMatchObject({ entered: 0 });
    expect(t.b.raid!.oldHoles).toEqual([t.at(6, 8)]);
    t.until(() => far.every((m) => m.place !== '' || m.inside || m.waiting), t.seconds(20));
    expect(far.filter((m) => m.inside)).toEqual([]);
  });

  it('monsters inside go for the nearest standing otter and never for one that is down', () => {
    const t = bench();
    disarm(t);
    stageRaid(t, [[4, -1]], 1e6);
    t.step({ type: 'debug.wreck', tile: t.at(4, 0) });
    const events = t.until(() => t.world.over !== null, t.seconds(120));
    const downed = eventsOf(events, 'otter.down').map((e) => e.otter);
    expect(downed).toHaveLength(t.b.otters.length);
    for (const hit of eventsOf(events, 'otter.struck')) {
      const fell = eventsOf(events, 'otter.down').find((e) => e.otter === hit.otter)!;
      expect(hit.tick).toBeLessThanOrEqual(fell.tick);
    }
    expect(t.world.over).toEqual({ result: 'lose', reason: 'battle.lose.allDown' });
    expect(t.b.otters.every((o) => o.down)).toBe(true);
  });
});

describe('turrets and power', () => {
  const put = (t: Bench, def: string, x: number, y: number): string => {
    const key = String(t.at(x, y));
    t.world.state.map.mount[key] = { def, wrecked: false, door: null };
    arm(t);
    t.world.state.map.rev++;
    return key;
  };
  const UNIT = B.weapons.turret!.draw;
  /** Generator output that lets `n` basic turrets fire. */
  const outputFor = (n: number): Partial<BattleConfig> => ({ ...BARE, growth: giving(UNIT * n) });
  const board = (t: Bench): Board => readBattle(t.sim, t.world)!;
  /** Monsters that stand still and do not die. */
  const targets = (t: Bench, spots: [number, number][]): Monster[] => {
    const list = stageRaid(t, spots, 1e9);
    for (const m of list) m.wake = 1e9;
    t.step({ type: 'crew.stance', stance: 'inside' });
    return list;
  };
  const move = (t: Bench, m: Monster, x: number, y: number): void => {
    m.x = m.toX = t.b.deck.x + x;
    m.y = m.toY = t.b.deck.y + y;
  };
  const isOn = (t: Bench, key: string): boolean | undefined => (t.b.aiming[key] ? t.b.aiming[key].onSince >= 0 : undefined);

  it('a turret without a target draws nothing, and one that fires draws its whole number [director 2026-12-26]', () => {
    const t = bench(1, BARE);
    const { output } = B.growth.tiers[0]!;
    const [m] = targets(t, [[4, -40]]);
    t.step({ type: 'lever.set', down: true });
    expect(powerUse(board(t))).toEqual({ output, home: 0, spare: output, on: [], left: output });
    move(t, m!, 4, -3);
    t.step();
    const { on, left } = powerUse(board(t));
    expect(on.length).toBeGreaterThan(0);
    for (const x of on) expect(x.draw).toBe(B.weapons[x.def]!.draw);
    expect(left).toBe(output - on.reduce((sum, x) => sum + x.draw, 0));
  });

  it('power goes down the line: held ones first, then the nearest to the walls, then the most damage for its power, then by tile; what does not fit is skipped', () => {
    const claim = (tile: number, draw: number, away: number, held = false, worth = 1): PowerClaim => ({ tile, draw, away, held, worth });
    const given = (spare: number, ...claims: PowerClaim[]): number[] => [...givePower(spare, claims)];
    expect(given(2, claim(1, 1, 9), claim(2, 1, 4), claim(3, 1, 1))).toEqual([3, 2]);
    expect(given(1, claim(7, 1, 4), claim(5, 1, 4))).toEqual([5]);
    expect(given(1, claim(5, 1, 4), claim(7, 1, 4, false, 2), claim(9, 1, 5, false, 3))).toEqual([7]);
    expect(given(2, claim(1, 1, 25, true), claim(2, 1, 0), claim(3, 1, 1))).toEqual([1, 2]);
    expect(given(2, claim(1, 1, 1), claim(2, 2, 2), claim(3, 1, 3))).toEqual([1, 3]);
    expect(given(0, claim(1, 1, 0))).toEqual([]);
  });

  it('what is on fires at full speed, what is off not at all, and a turret without a target is neither', () => {
    const shots = (n: number): Record<string, number> => {
      const t = bench(1, outputFor(n));
      targets(t, [[4, -4]]); // the two northern corners see it, the southern ones do not
      t.step({ type: 'lever.set', down: true });
      const out: Record<string, number> = {};
      for (const e of eventsOf(t.run(t.seconds(20)), 'shot')) if (e.weapon === 'turret') out[e.shooter] = (out[e.shooter] ?? 0) + 1;
      expect(Object.keys(t.b.aiming)).toEqual([String(t.at(0, 0)), String(t.at(8, 0))]);
      expect(Object.values(t.b.aiming).filter((a) => a.onSince >= 0)).toHaveLength(n);
      return out;
    };
    const full = Object.values(shots(2));
    expect(full).toHaveLength(2);
    expect(full[0]).toBe(full[1]);
    expect(full[0]).toBeGreaterThanOrEqual(Math.floor(20 / B.weapons.turret!.shotSeconds) - 1);
    expect(Object.values(shots(1))).toEqual([full[0]]);
    expect(shots(0)).toEqual({});
  });

  it('a new target means aiming for the whole reload time; losing all targets starts that over', () => {
    for (const def of ['turret', 'mortar']) {
      const t = bench(1, { ...BARE });
      disarm(t);
      const key = put(t, def, 4, 0);
      const full = t.seconds(B.weapons[def]!.shotSeconds);
      const [m] = targets(t, [[4, -5]]);
      const from = t.world.clock.tick - 1;
      const fired = (): number => {
        const e = t.until(() => t.b.aiming[key]?.reload === full, full + 1).find((x) => x.type === 'shot' || x.type === 'shell.fired');
        return e!.tick;
      };
      expect(t.b.aiming[key]).toEqual({ reload: full, onSince: from });
      t.step();
      expect(fired() - from).toBe(full);
      t.run(Math.floor(full / 2));
      move(t, m!, 4, -40);
      t.step();
      expect(t.b.aiming).toEqual({});
      move(t, m!, 4, -5);
      const again = t.world.clock.tick;
      t.step();
      t.step();
      expect(fired() - again).toBe(full);
    }
  });

  it('a turret switched on keeps its power for the hold time, then the more urgent one gets it; off stops its aiming', () => {
    const t = bench(1, outputFor(1));
    disarm(t);
    const north = put(t, 'turret', 4, 0);
    const south = put(t, 'turret', 4, 8);
    const [far, near] = targets(t, [[4, -60], [4, 30]]);
    t.step({ type: 'lever.set', down: true });
    move(t, far!, 4, -6);
    const from = t.world.clock.tick;
    t.step();
    expect([isOn(t, north), isOn(t, south)]).toEqual([true, undefined]);
    move(t, near!, 4, 11);
    t.step();
    expect([isOn(t, north), isOn(t, south)]).toEqual([true, false]);
    const waiting = t.b.aiming[south]!.reload;
    t.until(() => isOn(t, south) === true, t.seconds(5));
    expect(t.world.clock.tick - 1 - from).toBe(t.seconds(B.power.holdSeconds));
    expect(t.b.aiming[south]!.reload).toBe(waiting);
    expect(isOn(t, north)).toBe(false);
    const left = t.b.aiming[north]!.reload;
    t.run(t.seconds(3));
    expect(t.b.aiming[north]!.reload).toBe(left);
    // Without a target it gives the power up at once, hold or not.
    move(t, near!, 4, 30);
    t.step();
    expect([isOn(t, north), isOn(t, south)]).toEqual([true, undefined]);
    expect(far!.hp).toBeGreaterThan(0);
  });

  it('those next to a monster at the wall come before a mortar far off, whose shell comes down on the wall [found by the director 2026-12-25]', () => {
    const turrets = [['turret', 0, 0], ['turret', 0, 4], ['turret', 0, 8], ['turret', 5, 0], ['turret', 3, 8], ['turret', 8, 4], ['turret', 8, 8], ['flame', 8, 0], ['mortar', 2, 0], ['mortar', 2, 8]].map(([def, x, y]) => ({ def, x, y }) as (typeof CORNERS.turrets)[number]);
    const t = bench(1, { ...BARE, start: { ...CORNERS, turrets } });
    for (const m of stageRaid(t, [[9, 1], [9, 5]], 1e9)) m.wake = 1e9;
    // Not enough for all of them, whatever the numbers are.
    const [basic, flame, mortar] = ['turret', 'flame', 'mortar'].map((def) => turretDraw(t.config, def)) as [number, number, number];
    t.config.battle.growth = giving(flame + 2 * basic + mortar);
    const [first] = eventsOf(t.step({ type: 'lever.set', down: true }), 'turrets.power');
    const defOf = (tile: number): string => t.world.state.map.mount[String(tile)]!.def;
    const mortars = first!.turrets.filter((x) => defOf(x.tile) === 'mortar');
    // The same two at the same distance for all of them.
    expect(new Set(first!.turrets.map((x) => x.away))).toEqual(new Set([1]));
    const on = first!.turrets.filter((x) => x.power === 'fresh').map((x) => defOf(x.tile));
    expect(on.slice(0, 3).sort()).toEqual(['flame', 'turret', 'turret']);
    // Two monsters are not worth a shell: every other turret with a target comes before the mortars.
    expect(first!.turrets.slice(-2)).toEqual(mortars);
  });

  it('a flame with two in its fire comes before a basic turret while their shells are cold, and after it once they are soft', () => {
    const turrets = [{ def: 'turret', x: 0, y: 0 }, { def: 'flame', x: 8, y: 0 }];
    const order = (heat: number): string[] => {
      const t = bench(1, { ...BARE, start: { ...CORNERS, turrets } });
      for (const m of stageRaid(t, [[4, -1], [4, -2]], undefined, 'shelled')) Object.assign(m, { wake: 1e9, heat });
      const [first] = eventsOf(t.step({ type: 'lever.set', down: true }), 'turrets.power');
      return first!.turrets.sort((p, q) => q.worth - p.worth).map((x) => t.world.state.map.mount[String(x.tile)]!.def);
    };
    expect([order(0), order(B.heat.most)]).toEqual([['flame', 'turret'], ['turret', 'flame']]);
  });

  it('raising the lever leaves the turrets at it; leaving the anchor clears their aim [director 2026-12-26]', () => {
    const t = bench();
    targets(t, [[4, -4]]);
    t.step({ type: 'lever.set', down: true });
    const at = Object.keys(t.b.aiming);
    expect(at.length).toBeGreaterThan(0);
    t.step({ type: 'lever.set', down: false });
    expect(Object.keys(t.b.aiming)).toEqual(at);
    t.step({ type: 'travel.set', moving: true });
    t.step();
    expect(t.b.aiming).toEqual({});
  });

  it('the checks notice power given twice and a turret passed over', () => {
    const t = bench(1, outputFor(1));
    targets(t, [[4, -4]]);
    t.step({ type: 'lever.set', down: true });
    const [a, b] = [t.at(0, 0), t.at(8, 0)];
    expect(checkPower([{ type: 'turrets.power', tick: 0, turrets: [{ tile: a, away: 16, worth: 1, power: 'off' }, { tile: b, away: 25, worth: 2, power: 'fresh' }] }], t.world, t.config)).toHaveLength(1);
    for (const aim of Object.values(t.b.aiming)) aim.onSince = 0;
    expect(checkBattle(t.world, t.config).join()).toContain('turrets get');
  });

  describe('a mortar shell', () => {
    const M = B.weapons.mortar!;
    /** Where the one mortar aims first with these monsters south of it. */
    const aims = (...monsters: [number, number, string][]): { x: number; y: number } => {
      const t = bench(1, { ...BARE });
      disarm(t);
      put(t, 'mortar', 4, 8);
      stageRaid(t, monsters.map(([x, y]) => [x, y]), 1e6).forEach((m, i) => Object.assign(m, { wake: 1e9, def: monsters[i]![2] }));
      t.step({ type: 'crew.stance', stance: 'inside' }, { type: 'lever.set', down: true });
      const [shell] = eventsOf(t.run(t.seconds(M.shotSeconds + 1)), 'shell.fired');
      return { x: shell!.x - t.b.deck.x, y: shell!.y - t.b.deck.y };
    };

    it('breaks a shell where it lands and hardly by its splinters, as the director decided', () => {
      expect([M.penetration, M.splinters]).toEqual([40, 20]);
      const t = bench(1, { ...BARE });
      disarm(t);
      const [direct, beside, bare] = stageRaid(t, [[4, 14], [5, 15], [3, 14]], 1e6, 'shelled');
      bare!.def = 'shard';
      for (const m of [direct!, beside!, bare!]) m.wake = 1e9;
      t.b.shells.push({ weapon: 'mortar', land: t.world.clock.tick, x: direct!.x, y: direct!.y, ground: false });
      t.step();
      const { shell } = B.monsters.shelled!;
      const lost = [direct!, beside!, bare!].map((m) => 1e6 - m.hp);
      [getsThrough(B, shell, M.penetration), getsThrough(B, shell, M.splinters), 1].forEach((share, i) => expect(lost[i]).toBeCloseTo(M.damage * share, 6));
      expect(lost[1]).toBeLessThan(lost[0]! / 2);
    });

    it('comes down right on a shelled one among places that hit equally many', () => {
      expect(aims([4, 12, 'shard'], [8, 15, 'shelled'])).toEqual({ x: 8, y: 15 });
      // Beside each other every place around them hits both; the one with the shell under it wins, whichever it is.
      expect(aims([4, 13, 'shard'], [5, 13, 'shelled'])).toEqual({ x: 5, y: 13 });
      expect(aims([4, 13, 'shelled'], [5, 13, 'shard'])).toEqual({ x: 4, y: 13 });
    });

    it('goes for more monsters before a shell, and without one for the place nearest the middle', () => {
      const crowd = aims([4, 12, 'shard'], [5, 12, 'shard'], [8, 16, 'shelled']);
      expect(crowd.y).toBeLessThanOrEqual(13);
      expect(aims([4, 12, 'shard'], [5, 12, 'shard'], [8, 16, 'shard'])).toEqual(crowd);
      const lone = aims([4, 12, 'shard'], [8, 15, 'shard']);
      expect([lone.x, lone.y]).toEqual([4, 11]);
    });
  });

  it('mortars that aim in one tick count the crowd once for all, and each still finds its own best place', () => {
    const t = bench(1, { ...BARE });
    disarm(t);
    const [near, far] = [put(t, 'mortar', 4, 8), put(t, 'mortar', 0, 8)];
    const { mortar: M } = B.weapons;
    // Two crowds: the larger one is out of reach of the second mortar.
    const large: [number, number][] = [[18, 10], [18, 11], [19, 10], [19, 11]];
    const small: [number, number][] = [[-3, 14], [-3, 15]];
    expect(large.every(([x, y]) => x - M!.blast > M!.range && (x - 4) ** 2 + (y - 8) ** 2 < M!.range ** 2)).toBe(true);
    for (const m of stageRaid(t, [...large, ...small], 1e6)) m.wake = 1e9;
    t.step({ type: 'crew.stance', stance: 'inside' }, { type: 'lever.set', down: true });
    const shells = eventsOf(t.run(t.seconds(M!.shotSeconds + 1)), 'shell.fired');
    const hit = (tile: string, crowd: [number, number][]): boolean => {
      const s = shells.find((e) => e.tile === Number(tile))!;
      return crowd.every(([x, y]) => Math.abs(x + t.b.deck.x - s.x) <= M!.blast && Math.abs(y + t.b.deck.y - s.y) <= M!.blast);
    };
    expect([hit(near, large), hit(far, small)]).toEqual([true, true]);
    // What was counted is for the list of those who were seen in that tick, and there is one such list for all.
    const { aim } = t.sim.derived(t.world).battle!;
    expect(aim.hits.reduce((sum, n) => sum + n, 0)).toBe(aim.of!.length * (2 * M!.blast + 1) ** 2);
  });

  it('a basic turret fires only at what it sees itself; the mortar at what anyone sees', () => {
    const t = bench(1, { ...BARE });
    disarm(t);
    put(t, 'mortar', 4, 8); // sees south and the inside only
    const [m] = stageRaid(t, [[4, -5]], 1e6);
    m!.wake = 1e9; // stands still
    t.step({ type: 'crew.stance', stance: 'inside' }, { type: 'lever.set', down: true });
    expect(eventsOf(t.run(t.seconds(20)), 'shell.fired')).toEqual([]);
    put(t, 'turret', 4, 0); // now somebody sees the north side
    const events = t.run(t.seconds(10));
    expect(eventsOf(events, 'shell.fired').length).toBeGreaterThan(0);
    expect(eventsOf(events, 'shell.landed')[0]!.hits).toBe(1);
    const fired = eventsOf(events, 'shell.fired')[0]!;
    expect(eventsOf(events, 'shell.landed')[0]!.tick - fired.tick).toBe(t.seconds(B.weapons.mortar!.flightSeconds));
  });

  it("the mortar's blast hurts neither walls nor otters", () => {
    const t = bench();
    t.step({ type: 'debug.raid', count: 0 });
    const o = t.b.otters[0]!;
    t.b.shells.push({ weapon: 'mortar', land: t.world.clock.tick, x: o.x, y: o.y, ground: false });
    t.step();
    expect(o.hp).toBe(B.otter.hp);
    expect(t.b.damage).toEqual({});
  });
});

describe('work between raids', () => {
  /** Health one otter gives back per second while a raid is on. */
  const RAID_REPAIR = (SHARD.wallDamage / SHARD.strikeSeconds) * B.work.repairRatio;
  /** A raid that never arrives, with nobody shooting. */
  const farRaid = (t: ReturnType<typeof bench>): void => {
    stageRaid(t, [[4, 40]], 1e6);
    t.b.monsters[0]!.wake = 1e9;
  };
  const endRaid = (t: ReturnType<typeof bench>): void => {
    t.b.monsters.length = 0;
    t.step();
    expect(t.b.raid).toBeNull();
  };

  it('repairs partial damage without materials, faster while no raid is on', () => {
    for (const raid of [false, true]) {
      const t = bench();
      disarm(t);
      const tile = String(t.at(4, 0));
      t.b.damage[tile] = 200;
      if (raid) farRaid(t);
      t.until(() => (t.b.damage[tile] ?? 0) < 200, t.seconds(10));
      const before = t.b.damage[tile]!;
      t.run(t.config.tickRate);
      expect(before - t.b.damage[tile]!).toBeCloseTo(RAID_REPAIR * (raid ? 1 : B.work.calmRepairFactor), 6);
      t.until(() => t.b.jobs.length === 0, t.seconds(40));
      expect(t.b.damage[tile]).toBeUndefined();
      expect(spent(t)).toEqual({});
    }
  });

  it('raises a wrecked wall faster while no raid is on, and no faster than before during one', () => {
    const slow = B.structures.wall!.hp / RAID_REPAIR;
    for (const [raid, expected] of [[false, slow / B.work.calmRepairFactor], [true, slow]] as const) {
      const t = bench();
      disarm(t);
      const tile = t.at(4, 0);
      t.step({ type: 'debug.wreck', tile });
      if (raid) farRaid(t);
      t.until(() => t.b.jobs[0]!.done > 0, t.seconds(10));
      const from = t.world.clock.tick;
      t.until(() => t.b.jobs.length === 0, t.seconds(slow + 5));
      expect((t.world.clock.tick - from) / t.config.tickRate).toBeCloseTo(expected, 0);
    }
  });

  it('keeps what is done of a repair when a raid starts and when it ends', () => {
    const t = bench();
    disarm(t);
    const wall = t.at(4, 0);
    const dent = t.at(0, 4);
    t.step({ type: 'debug.wreck', tile: wall });
    t.b.damage[String(dent)] = 400;
    t.step();
    const job = t.b.jobs.find((j) => j.tile === wall)!;
    const { needed } = job;
    t.until(() => job.done > needed / 4 && t.b.damage[String(dent)]! < 350, t.seconds(30));
    let done = job.done;
    let damage = t.b.damage[String(dent)]!;
    /** Both go on from where they were, by no more than the given number of ticks of a raid's work. */
    const goesOn = (most: number): void => {
      expect(job.needed).toBe(needed);
      expect(job.done).toBeGreaterThanOrEqual(done);
      expect(job.done).toBeLessThanOrEqual(done + most);
      const left = t.b.damage[String(dent)]!;
      expect(left).toBeLessThanOrEqual(damage);
      expect(left).toBeGreaterThanOrEqual(damage - (RAID_REPAIR * most) / t.config.tickRate - 1e-6);
      [done, damage] = [job.done, left];
    };
    farRaid(t);
    goesOn(B.work.calmRepairFactor);
    t.run(t.seconds(2));
    goesOn(t.seconds(2));
    t.step({ type: 'lever.set', down: true });
    t.run(t.seconds(3));
    goesOn(0);
    endRaid(t);
    goesOn(0);
    t.step({ type: 'lever.set', down: false });
    t.until(() => t.b.jobs.length === 0, t.seconds(60));
    expect(t.world.state.map.base[String(wall)]!.wrecked).toBe(false);
    expect(t.b.damage).toEqual({});
  });

  it('fixing a wreck costs 25% rounded up; the wall comes first, then its turret', () => {
    const t = bench();
    const tile = t.at(0, 0);
    t.step({ type: 'debug.wreck', tile });
    t.step();
    const price = (def: string, item: string): number => Math.ceil((materials(B, B.structures[def]!.cost)[item] ?? 0) * B.work.wreckRepairShare);
    expect(t.b.jobs.map((j) => j.cost)).toEqual([{ stone: price('wall', 'stone') }, { steel: price('turret', 'steel') }]);
    const { map } = t.world.state;
    t.until(() => !map.base[String(tile)]!.wrecked, t.seconds(80));
    expect(map.mount[String(tile)]!.wrecked).toBe(true);
    t.until(() => !map.mount[String(tile)]!.wrecked, t.seconds(20));
    expect(t.b.jobs).toEqual([]);
    // The rounds in it are gone with the turret.
    const { item, holds } = B.weapons.turret!.ammo!;
    expect(spent(t)).toEqual({ stone: price('wall', 'stone'), steel: price('turret', 'steel'), [item]: holds });
  });

  it('nothing is repaired or built while the lever is down; the work goes on afterwards', () => {
    const t = bench();
    disarm(t);
    const tile = String(t.at(4, 0));
    t.b.damage[tile] = 60;
    stageRaid(t, [[4, 40]], 1e6);
    t.b.monsters[0]!.wake = 1e9;
    t.until(() => t.b.damage[tile]! < 60, t.seconds(10));
    t.step({ type: 'lever.set', down: true });
    const frozen = t.b.damage[tile];
    t.run(t.seconds(20));
    expect(t.b.damage[tile]).toBe(frozen);
    t.step({ type: 'lever.set', down: false });
    t.until(() => t.b.damage[tile] === undefined, t.seconds(40));
  });

  it('builds from goods brought to the site, puts them down when it is called off, and gives a turret back on demolishing', () => {
    const t = bench();
    const tile = t.at(4, 0);
    t.step({ type: 'debug.goods', item: 'turret', amount: 1 });
    const whole = have(t, 'turret');
    t.step({ type: 'build.place', def: 'turret', tile, turned: false });
    t.until(() => t.b.jobs[0]!.got.turret === 1, t.seconds(20));
    expect(have(t, 'turret')).toBe(whole);
    t.step({ type: 'job.cancel', job: t.b.jobs[0]!.id });
    expect(have(t, 'turret')).toBe(whole);
    expect(spent(t)).toEqual({});
    t.step({ type: 'build.place', def: 'turret', tile, turned: false });
    t.until(() => t.b.jobs.length === 0, t.seconds(30));
    expect(have(t, 'turret')).toBe(whole - 1);
    expect(t.world.state.map.mount[String(tile)]).toEqual({ def: 'turret', wrecked: false, door: null });
    t.step({ type: 'demolish.order', tile });
    t.until(() => t.b.jobs.length === 0, t.seconds(30));
    expect(t.world.state.map.mount[String(tile)]).toBeUndefined();
    expect(have(t, 'turret')).toBe(whole);
  });

  it('refuses what the rules forbid', () => {
    const t = bench();
    supplies(t);
    const place = (def: string, x: number, y: number): string | null => t.reason({ type: 'build.place', def, tile: t.at(x, y), turned: false });
    expect(place('turret', 1, 1)).toBe('noMountBase'); // turrets stand on walls only
    expect(place('turret', 0, 0)).toBe('unchanged'); // it stands there
    expect(place('wall', 3, 3)).toBe('fixed:heart');
    expect(place('wall', -1, 0)).toBe('notDeck');
    expect(place('firingStep', 5, 6)).toBe('noOuterWall');
    expect(place('heart', 1, 1)).toBe('notBuildable');
    expect(place('rig', 1, 1)).toBe('noOuterSide'); // it hangs on the hull
    expect(place('nothing', 1, 1)).toBe('unknownDef');
    expect(place('toString', 1, 1)).toBe('unknownDef');
    expect(t.reason({ type: 'demolish.order', tile: t.at(4, 0) })).toBe('outerWall');
    const heart = t.b.objects.find((o) => o.def === 'heart')!;
    expect(t.reason({ type: 'object.move', object: heart.id, tile: t.at(1, 1), turned: false })).toBe('notMovable');
    // Two walls would shut the way along the north side: the second one is refused.
    expect(place('wall', 3, 1)).toBe(null);
  });

  it('never lets a wall or furniture cut the deck in two', () => {
    const t = bench();
    supplies(t);
    expect(t.reason({ type: 'build.place', def: 'wall', tile: t.at(1, 2), turned: false })).toBe(null);
    expect(t.reason({ type: 'build.place', def: 'wall', tile: t.at(2, 1), turned: false })).toBe('sealsWay');
    expect(t.reason({ type: 'build.place', def: 'door', tile: t.at(2, 1), turned: false })).toBe(null);
  });

  it('takes plans during a raid, and works on them once the lever is up; turrets move after it', () => {
    const t = bench();
    supplies(t);
    // It stands outside and never comes.
    stageRaid(t, [[4, -40]], 1e6);
    t.b.monsters[0]!.wake = 1e9;
    t.b.raid!.lively = 1e9;
    t.step({ type: 'lever.set', down: true });
    const tile = t.at(6, 6);
    t.step({ type: 'build.place', def: 'wall', tile, turned: false }, { type: 'mount.move', from: t.at(0, 0), to: t.at(4, 0) });
    const waits = (): (string | null)[] => t.b.jobs.map((j) => jobWaits(readBattle(t.sim, t.world)!, j, t.world.clock));
    t.run(t.seconds(10));
    expect(waits()).toEqual(['lever', 'raid']);
    expect(t.b.jobs.every((j) => j.done === 0 && j.otter < 0)).toBe(true);
    t.step({ type: 'lever.set', down: false });
    t.until(() => t.world.state.map.base[String(tile)] !== undefined, t.seconds(120));
    expect([t.b.raid !== null, waits()]).toEqual([true, ['raid']]);
    t.step({ type: 'order.undo' });
    expect(t.b.jobs).toEqual([]);
  });

  describe('undo of what was called off', () => {
    const plansOf = (t: Bench): string[] => t.b.jobs.map((j) => [j.kind, j.layer, j.tile, j.def, j.turned, j.from].join()).sort();
    /** One stroke that calls off these plans. */
    const rub = (t: Bench, ids: readonly number[]): void => ids.forEach((job, i) => t.step({ type: 'job.cancel', job, more: i > 0 }));

    it('plans all of one stroke again; goods that were there already are used again', () => {
      const t = bench();
      supplies(t);
      const row = [2, 3, 4, 5].map((x) => t.at(x, 6));
      row.forEach((tile, i) => t.step({ type: 'build.place', def: 'wall', tile, turned: false, more: i > 0 }));
      t.until(() => t.b.jobs.some((j) => Object.keys(j.got).length > 0), t.seconds(60));
      const [plans, stone] = [plansOf(t), have(t, 'stone')];
      rub(t, t.b.jobs.map((j) => j.id));
      expect([t.b.jobs, have(t, 'stone')]).toEqual([[], stone]);
      expect(hashWorld(loadWorld(saveWorld(t.world), t.world.meta.version))).toBe(hashWorld(t.world));
      t.step({ type: 'order.undo' });
      expect(plansOf(t)).toEqual(plans);
      expect(t.reason({ type: 'order.undo' })).toBe('nothingToUndo');
      t.until(() => t.b.jobs.length === 0, t.seconds(400));
      expect([row.every((tile) => t.world.state.map.base[String(tile)]?.def === 'wall'), have(t, 'stone')]).toEqual([true, stone - row.length * B.structures.wall!.cost.stone!]);
    });

    it('brings back every kind of plan, turned as it was, and leaves out what has no room any more', () => {
      const t = bench();
      supplies(t);
      const [stove, freezer] = [putObject(t, 'stove', 1, 1), putObject(t, 'freezerRack', 1, 6)];
      const [wall, bed] = [t.at(2, 6), t.at(5, 6)];
      t.step(
        { type: 'demolish.order', tile: t.b.objects.find((o) => o.id === stove)!.tile },
        { type: 'object.move', object: freezer, tile: t.at(1, 5), turned: true },
        { type: 'mount.move', from: t.at(0, 0), to: t.at(4, 0) },
        { type: 'build.place', def: 'bed', tile: bed, turned: true },
        { type: 'build.place', def: 'wall', tile: wall, turned: false },
      );
      const plans = plansOf(t);
      expect(plans.length).toBe(5);
      rub(t, t.b.jobs.map((j) => j.id));
      expect(t.b.jobs).toEqual([]);
      putBuilding(t, 'wall', 2, 6);
      t.step({ type: 'order.undo' });
      expect(plansOf(t)).toEqual(plans.filter((x) => !x.startsWith(`build,base,${wall},`)));
    });

    it('lifts all orders to take things down that one stroke gave; only the last stroke counts', () => {
      const t = bench();
      const racks = t.b.objects.filter((o) => o.def === 'materialRack');
      expect(racks.length).toBeGreaterThan(1);
      racks.forEach((o, i) => t.step({ type: 'demolish.order', tile: o.tile, more: i > 0 }));
      expect(t.b.jobs.map((j) => j.kind)).toEqual(racks.map(() => 'demolish'));
      const plans = plansOf(t);
      rub(t, t.b.jobs.map((j) => j.id));
      t.step({ type: 'order.undo' });
      expect(plansOf(t)).toEqual(plans);
      rub(t, t.b.jobs.map((j) => j.id));
      racks.forEach((o, i) => t.step({ type: 'demolish.order', tile: o.tile, more: i > 0 }));
      t.step({ type: 'order.undo' });
      expect(t.b.jobs).toEqual([]);
      expect(t.reason({ type: 'order.undo' })).toBe('nothingToUndo');
    });

    it('takes only a yes or a no for whether a stroke goes on', () => {
      const t = bench();
      const more = 1 as unknown as boolean;
      expect([t.reason({ type: 'job.cancel', job: 1, more }), t.reason({ type: 'demolish.order', tile: 1, more })]).toEqual(['badPayload', 'badPayload']);
    });
  });

  describe('a plan on a plan', () => {
    const plansOf = (t: Bench): string[] => t.b.jobs.map((j) => [j.kind, j.layer, j.tile, j.def, j.turned, j.from].join()).sort();
    const place = (def: string, tile: number, turned = false, more = false) => ({ type: 'build.place', def, tile, turned, more }) as const;
    /** A base with stone and steel enough, and free floor at (1..5, 6). */
    const base = (): Bench => {
      const t = bench(1, { start: { ...HOUSE, crops: [] }, ...BARE });
      supplies(t);
      return t;
    };

    it('takes its place, also where only a part of it lies; its goods stay aboard; undo gives the old ones back', () => {
      const t = base();
      const [a, b, c] = [t.at(2, 6), t.at(3, 6), t.at(4, 6)];
      t.step(place('wall', a));
      t.step(place('wall', b));
      t.step(place('materialRack', c));
      t.until(() => t.b.jobs.some((j) => Object.keys(j.got).length > 0), t.seconds(60));
      const [plans, stone] = [plansOf(t), have(t, 'stone')];
      const wide = Object.keys(B.objects).find((id) => B.objects[id]!.buildable && B.objects[id]!.w === 2 && B.objects[id]!.h === 1)!;
      expect(t.reason(place(wide, a))).toBeNull();
      expect(t.b.jobs.map((j) => [j.def, j.tile])).toEqual([['materialRack', c], [wide, a]]);
      expect([have(t, 'stone'), checkBattle(t.world, t.config)]).toEqual([stone, []]);
      t.step({ type: 'order.undo' });
      expect(plansOf(t)).toEqual(plans);
      expect(t.reason({ type: 'order.undo' })).toBe('nothingToUndo');
    });

    it('nothing happens when it is the same; turned round it is another', () => {
      const t = base();
      const tile = t.at(1, 5);
      t.step(place('bed', tile));
      const id = t.b.jobs[0]!.id;
      expect(t.reason(place('bed', tile))).toBe('unchanged');
      expect([t.b.jobs.map((j) => j.id), t.b.off]).toEqual([[id], undefined]);
      expect(t.reason(place('bed', tile, true))).toBeNull();
      expect(t.b.jobs.map((j) => [j.def, j.turned])).toEqual([['bed', true]]);
    });

    it('one stroke over several is undone as one', () => {
      const t = base();
      const row = [2, 3, 4].map((x) => t.at(x, 6));
      t.step({ type: 'crop.mark', tiles: row, def: 'mushroom' });
      const plans = plansOf(t);
      row.forEach((tile, i) => t.step(place('materialRack', tile, false, i > 0)));
      expect(t.b.jobs.map((j) => [j.def, j.tile])).toEqual(row.map((tile) => ['materialRack', tile]));
      t.step({ type: 'order.undo' });
      expect(plansOf(t)).toEqual(plans);
      // Racks for a crop go on plans just the same.
      t.step(place('wall', row[1]!));
      t.step({ type: 'crop.mark', tiles: row, def: 'mushroom' });
      expect(plansOf(t)).toEqual(plans);
    });

    it('what is to be moved there stays where it is; what is moved takes the place of a plan', () => {
      const t = base();
      const [tile, bed] = [t.at(3, 6), t.b.objects.find((o) => o.def === 'bed')!];
      t.step({ type: 'object.move', object: bed.id, tile, turned: true });
      const plans = plansOf(t);
      t.step(place('wall', tile));
      expect(plansOf(t)).toEqual([['build', 'base', tile, 'wall', false, -1].join()]);
      t.step({ type: 'order.undo' });
      expect(plansOf(t)).toEqual(plans);
      t.step({ type: 'job.cancel', job: t.b.jobs[0]!.id }, place('wall', tile));
      t.step({ type: 'object.move', object: bed.id, tile, turned: true });
      expect(plansOf(t)).toEqual(plans);
    });

    it('turrets go by themselves: one takes the place of another, and neither touches what is planned for the wall', () => {
      const t = base();
      const tile = t.at(4, 0);
      t.step(place('turret', tile));
      expect(t.reason(place('door', tile))).toBe('occupied');
      t.step(place('mortar', tile));
      expect(t.b.jobs.map((j) => [j.layer, j.def])).toEqual([['mount', 'mortar']]);
      t.step({ type: 'order.undo' });
      expect(t.b.jobs.map((j) => [j.layer, j.def])).toEqual([['mount', 'turret']]);
    });

    it('a way is not sealed by it', () => {
      const u = bench();
      supplies(u);
      u.step(place('wall', u.at(1, 2)), place('door', u.at(2, 1)));
      expect(u.b.jobs).toHaveLength(2);
      expect(u.reason(place('wall', u.at(2, 1)))).toBe('sealsWay');
      expect(u.b.jobs.map((j) => j.def)).toEqual(['wall', 'door']);
    });
  });

  it('a turned thing is taken down on the tiles it stands on, and called off from each of them', () => {
    const t = bench();
    const id = putObject(t, 'stove', 1, 5, true);
    const stove = t.b.objects.find((o) => o.id === id)!;
    const g = readBattle(t.sim, t.world)!;
    const tiles = footprint(objectDef(g.cfg, stove), stove.tile, stove.turned, t.world.state.map.width);
    expect([stove.turned, tiles.length]).toEqual([true, 2]);
    t.step({ type: 'demolish.order', tile: tiles[1]! });
    expect(jobTiles(readBattle(t.sim, t.world)!, t.b.jobs[0]!)).toEqual(tiles);
    expect(tiles.map((tile) => t.reason({ type: 'demolish.order', tile }))).toEqual(['demolishOrdered', 'demolishOrdered']);
    t.until(() => t.b.jobs.length === 0, t.seconds(120));
    expect(t.b.objects.includes(stove)).toBe(false);
  });

  it('moves turrets and furniture free of charge', () => {
    const t = bench();
    t.step({ type: 'mount.move', from: t.at(0, 0), to: t.at(4, 0) });
    t.until(() => t.b.jobs.length === 0, t.seconds(30));
    const { map } = t.world.state;
    expect(map.mount[String(t.at(0, 0))]).toBeUndefined();
    expect(map.mount[String(t.at(4, 0))]?.def).toBe('turret');
    const bed = t.b.objects.find((o) => o.def === 'bed')!;
    t.step({ type: 'object.move', object: bed.id, tile: t.at(5, 6), turned: true });
    t.until(() => t.b.jobs.length === 0, t.seconds(30));
    expect([bed.tile, bed.turned]).toEqual([t.at(5, 6), true]);
    expect(spent(t)).toEqual({});
  });

});

describe('otters', () => {
  it('take the free firing steps on the side of the raid by themselves, and hold a tile they are sent to', () => {
    const t = bench();
    disarm(t);
    stageRaid(t, [[4, -40]], 1e6);
    t.b.monsters[0]!.wake = 1e9;
    fromSide(t, 0, -1000);
    t.step({ type: 'lever.set', down: true });
    t.run(t.seconds(16));
    const steps = t.b.objects.filter((o) => t.config.battle.objects[o.def]!.firingStep).map((o) => o.tile);
    const stand = (): number[] => t.b.otters.map((o) => o.y * t.world.state.map.width + o.x);
    for (const tile of stand()) expect(steps).toContain(tile);
    expect(new Set(stand()).size).toBe(3);
    expect(stand()).toContain(t.at(4, 1));
    t.step({ type: 'otter.move', otter: t.b.otters[0]!.id, tile: t.at(6, 6) });
    t.run(t.seconds(8));
    expect(stand()[0]).toBe(t.at(6, 6));
    t.step({ type: 'crew.stance', stance: 'inside' });
    t.run(t.seconds(8));
    for (const tile of stand()) expect(steps).not.toContain(tile);
    expect(t.reason({ type: 'otter.move', otter: 999, tile: t.at(6, 6) })).toBe('noOtter');
    expect(t.reason({ type: 'otter.move', otter: t.b.otters[0]!.id, tile: t.at(4, 4) })).toBe('notFloor');
    expect(t.reason({ type: 'otter.move', otter: t.b.otters[0]!.id, tile: t.at(4, -2) })).toBe('notFloor');
  });

  it('the screen offers exactly the tiles an otter can be sent to', () => {
    const t = bench();
    disarm(t);
    // The rubble of a corner is floor, but no way leads there: corners are not cut.
    t.step({ type: 'debug.wreck', tile: t.at(0, 0) });
    const { id } = t.b.otters[0]!;
    t.step({ type: 'otter.arm', otter: id, on: true });
    const offered = new Map<number, string | null>();
    const board = readBattle(t.sim, t.world)!;
    for (let y = -1; y <= B.deck.size; y++) {
      for (let x = -1; x <= B.deck.size; x++) {
        const may = maySend(board, id, t.at(x, y));
        offered.set(t.at(x, y), may.ok ? null : may.reason);
      }
    }
    expect(offered.get(t.at(0, 0))).toBe('unreachable');
    expect([...offered.values()]).toContain(null);
    for (const [tile, reason] of offered) expect([tile, t.reason({ type: 'otter.move', otter: id, tile })]).toEqual([tile, reason]);
  });

  it('goes where the player clicks only in combat gear: armed by hand or by the lever', () => {
    const t = bench();
    const { id } = t.b.otters[0]!;
    const send = { type: 'otter.move', otter: id, tile: t.at(6, 6) } as const;
    const may = (): unknown => maySend(readBattle(t.sim, t.world)!, id, send.tile);
    expect(may()).toEqual({ ok: false, reason: 'notArmed' });
    expect(t.reason(send)).toBe('notArmed');
    expect(t.b.otters[0]!.order).toBe(-1);
    t.step({ type: 'otter.arm', otter: id, on: true });
    expect(t.reason(send)).toBeNull();
    t.step({ type: 'otter.arm', otter: id, on: false });
    expect(t.reason(send)).toBe('notArmed');
    // The walk it is on is finished first, as when the lever goes up.
    expect(t.b.otters[0]!.order).toBe(send.tile);
    t.until(() => t.b.otters[0]!.order < 0, t.seconds(20));
    expect([t.b.otters[0]!.x, t.b.otters[0]!.y]).toEqual([send.tile % t.world.state.map.width, Math.floor(send.tile / t.world.state.map.width)]);
    stageRaid(t, [[4, 40]], 1e6)[0]!.wake = 1e9;
    expect(t.reason(send)).toBe('notArmed');
    t.step({ type: 'lever.set', down: true });
    expect(t.reason(send)).toBeNull();
  });

  it('one that is down stays down after the raid too, until it has healed, and nobody is well by magic', () => {
    const t = bench();
    disarm(t);
    stageRaid(t, [[4, 40]], 1e6);
    t.b.monsters[0]!.wake = 1e9;
    const o = t.b.otters[0]!;
    fell(t, o);
    t.b.otters[1]!.hp = 5;
    t.run(t.seconds(20));
    expect(o.down).toBe(true);
    t.b.monsters.length = 0;
    t.step();
    expect(t.b.otters[1]!.hp).toBe(5);
    expect(o.down).toBe(true);
    const { healPerHour } = B.objects.bed!;
    t.until(() => !o.down, ((B.wounds.upFrom / healPerHour) * B.time.hourSeconds + 40) * t.config.tickRate);
    expect(o.hp).toBeGreaterThanOrEqual(B.wounds.upFrom);
  });
});

describe('the whole battle', () => {
  it('same seed and commands give the same battle, also through a save and from the recorded log', () => {
    const sim = createGameSim(battleConfig);
    for (const seed of [11, 12, 13]) {
      const drive = (world: ReturnType<typeof sim.createWorld>, send: (c: Parameters<typeof sim.step>[1]) => void, until: number): void => {
        while (world.clock.tick < until && !world.over) {
          const b = world.state.battle!;
          if (!b.raid && b.leverDown) send([{ type: 'lever.set', down: false }]);
          else if (!b.raid && b.jobs.length === 0) send([{ type: 'debug.raid', count: 0 }]);
          else if (b.raid && !b.leverDown) send([{ type: 'lever.set', down: true }]);
          else send([]);
        }
      };
      const ticks = 6000;
      const a = sim.createWorld(seed);
      const rec = new Recorder(sim, a);
      drive(a, (c) => rec.step(c), ticks);
      const h = hashWorld(a);
      const half = sim.createWorld(seed);
      drive(half, (c) => sim.step(half, c), 2345);
      const loaded = loadWorld(saveWorld(half), battleConfig.version);
      drive(loaded, (c) => sim.step(loaded, c), ticks);
      expect(hashWorld(loaded)).toBe(h);
      expect(hashWorld(replay(sim, JSON.parse(JSON.stringify(rec.log))))).toBe(h);
      expect(checkBattle(a, battleConfig)).toEqual([]);
    }
  });

  it('a log of the battle is refused by the foundation scenario', () => {
    const sim = createGameSim(battleConfig);
    const world = sim.createWorld(1);
    const rec = new Recorder(sim, world);
    rec.step([{ type: 'debug.raid', count: 0 }]);
    expect(() => replay(createGameSim(), rec.log)).toThrow(/config/);
  });
});

describe('nobody waits for good', () => {
  it('plans side by side are all finished: builders never stand on each other\'s tiles', () => {
    // Rows of three from the untouched start; before, eight such rows left two builders waiting for each other.
    for (const [x, y, dx, dy] of [[2, 6, 1, 0], [1, 5, 0, 1], [5, 6, 1, 0], [7, 5, 0, 1], [1, 1, 0, 1]] as const) {
      const t = bench(1, NO_RACKS);
      supplies(t);
      for (let i = 0; i < 3; i++) t.reason({ type: 'build.place', def: 'door', tile: t.at(x + i * dx, y + i * dy), turned: false });
      expect(t.b.jobs.length).toBeGreaterThan(1);
      t.until(() => t.b.jobs.length === 0, t.seconds(120));
    }
  });

  it('a wall is not finished while it would shut an otter in', () => {
    const t = bench(1, NO_RACKS);
    supplies(t);
    t.b.otters.forEach((o, i) => {
      const [x, y] = [[1, 5], [7, 7], [1, 2]][i] as [number, number];
      Object.assign(o, { x: t.b.deck.x + x, y: t.b.deck.y + y, toX: t.b.deck.x + x, toY: t.b.deck.y + y });
    });
    for (const y of [1, 2, 3]) t.step({ type: 'build.place', def: 'wall', tile: t.at(1, y), turned: false });
    t.until(() => t.b.jobs.length === 0, t.seconds(120));
    for (const o of t.b.otters) expect(t.reason({ type: 'otter.arm', otter: o.id, on: true })).toBeNull();
    for (const o of t.b.otters) expect(t.reason({ type: 'otter.move', otter: o.id, tile: t.at(3, 6) })).toBeNull();
  });

  it('an order to a tile that gets built on is dropped, and the otter works again', () => {
    const t = bench();
    supplies(t);
    t.step({ type: 'build.place', def: 'wall', tile: t.at(7, 5), turned: false });
    t.until(() => t.b.jobs[0]!.done >= t.b.jobs[0]!.needed - 12, t.seconds(60));
    const far = t.b.otters.find((o) => o.id !== t.b.jobs[0]!.otter && o.x - t.b.deck.x < 7)!;
    t.step({ type: 'otter.arm', otter: far.id, on: true }, { type: 'otter.move', otter: far.id, tile: t.at(7, 5) });
    t.until(() => t.b.jobs.length === 0 && far.order < 0, t.seconds(20));
    t.step({ type: 'otter.arm', otter: far.id, on: false });
    t.until(() => far.outfit === 'work', t.seconds(20));
  });

  it('gear comes off on the spot when the rack is out of reach', () => {
    const t = bench(1, NO_RACKS);
    supplies(t);
    disarm(t);
    for (const x of [1, 7]) t.step({ type: 'build.place', def: 'door', tile: t.at(x, 3), turned: false });
    t.until(() => t.b.jobs.length === 0, t.seconds(60));
    stageRaid(t, [[4, 40]], 1e6)[0]!.wake = 1e9;
    fromSide(t, 0, -1000);
    t.step({ type: 'lever.set', down: true });
    t.run(t.seconds(16));
    t.step(...[1, 7].map((x) => ({ type: 'door.lock' as const, tile: t.at(x, 3), locked: true })));
    t.b.monsters.length = 0;
    t.step();
    t.step({ type: 'lever.set', down: false });
    t.until(() => t.b.otters.every((o) => o.outfit === 'work'), t.seconds(20));
  });

  it('an otter whose place at the rack gets built on goes to another one', () => {
    const t = bench();
    supplies(t);
    disarm(t);
    stageRaid(t, [[4, 40]], 1e6)[0]!.wake = 1e9;
    t.step({ type: 'lever.set', down: true });
    t.run(t.seconds(16));
    t.b.monsters.length = 0;
    t.step();
    t.step({ type: 'lever.set', down: false });
    t.step();
    const [o] = t.b.otters;
    // As if the wall had just been finished: the tile is taken without anybody being told.
    t.world.state.map.base[String(o!.post)] = { def: 'wall', wrecked: false, door: null };
    t.world.state.map.rev++;
    t.until(() => t.b.otters.every((x) => x.outfit === 'work'), t.seconds(30));
  });
});

describe('an order for a repair that changes nothing says why', () => {
  it('nothing damaged, on order already, something else planned', () => {
    const t = bench(1, NO_RACKS);
    disarm(t);
    const dent = t.at(3, 0);
    const order = (tile: number): string | null => t.reason({ type: 'repair.order', tile });
    expect(order(dent)).toBe('notDamaged');
    t.b.damage[String(dent)] = 200;
    t.step();
    expect(order(dent)).toBe('repairOrdered');
    expect(openRepairs(readBattle(t.sim, t.world)!)).toHaveLength(1);
    supplies(t);
    t.until(() => t.b.jobs.length === 0, t.seconds(200));
    // An inner wall that is about to be taken down is not repaired as well.
    const inner = t.at(1, 3);
    t.step({ type: 'build.place', def: 'wall', tile: inner, turned: false });
    t.until(() => t.b.jobs.length === 0, t.seconds(60));
    t.step({ type: 'demolish.order', tile: inner });
    t.b.damage[String(inner)] = 1;
    expect(order(inner)).toBe('jobHere');
    expect(t.reason({ type: 'demolish.order', tile: inner })).toBe('demolishOrdered');
  });
});

describe('doors', () => {
  it('one that fell while open closes again after its repair', () => {
    const t = bench();
    supplies(t);
    disarm(t);
    t.step({ type: 'build.place', def: 'door', tile: t.at(1, 3), turned: false });
    t.until(() => t.b.jobs.length === 0, t.seconds(60));
    const door = () => t.world.state.map.base[String(t.at(1, 3))]!;
    const two = t.b.otters.slice(0, 2).map((o) => o.id);
    t.step(...two.map((otter) => ({ type: 'otter.arm' as const, otter, on: true })));
    t.step(...two.map((otter, i) => ({ type: 'otter.move' as const, otter, tile: t.at(1, i === 0 ? 4 : 2) })));
    t.until(() => door().door!.open, t.seconds(30));
    t.step({ type: 'debug.wreck', tile: t.at(1, 3) });
    t.step();
    t.until(() => t.b.jobs.length === 0, t.seconds(200));
    t.until(() => !door().door!.open, t.seconds(5));
  });
});

describe('plans that depend on each other', () => {
  it('a fallen inner wall counts as standing, so raising it cannot cut the deck in two', () => {
    const t = bench();
    supplies(t);
    t.step({ type: 'build.place', def: 'wall', tile: t.at(1, 2), turned: false });
    t.until(() => t.b.jobs.length === 0, t.seconds(60));
    expect(t.reason({ type: 'build.place', def: 'wall', tile: t.at(2, 1), turned: false })).toBe('sealsWay');
    t.step({ type: 'debug.wreck', tile: t.at(1, 2) });
    expect(t.reason({ type: 'build.place', def: 'wall', tile: t.at(2, 1), turned: false })).toBe('sealsWay');
  });

  it('a plan that others need cannot be cancelled before them', () => {
    const t = bench(1, NO_RACKS);
    supplies(t);
    for (const [x, y] of [[1, 1], [2, 1], [1, 2]] as const) t.step({ type: 'build.place', def: 'wall', tile: t.at(x, y), turned: false });
    const [corner, a, c] = t.b.jobs.map((j) => j.id) as [number, number, number];
    expect(t.reason({ type: 'job.cancel', job: corner })).toBe('sealsWay');
    t.step({ type: 'job.cancel', job: c });
    t.step({ type: 'job.cancel', job: a });
    t.step({ type: 'job.cancel', job: corner });
    expect(spent(t)).toEqual({});
  });
});
