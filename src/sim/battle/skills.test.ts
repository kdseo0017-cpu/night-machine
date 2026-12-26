/** What an otter can do well (docs/design/power-research-craft-skills.md, 10; docs/design/raids-screen.md, 3.1 to 3.3). */
import { describe, expect, it } from 'vitest';
import { battleConfig, COLUMNS, SKILLS, type BattleConfig, type Skill, type StartDef } from '../../config';
import { bindRng, hashWorld, loadWorld, saveWorld } from '../../core';
import { readBattle, type Battle } from './battle';
import { landAt } from './derive';
import { otterHit } from './guns';
import { moodStep, workSpeed } from './needs';
import { inDigReach } from './outside';
import { evenChance, learn, marksFrom, mostLevel, startSkills, stepOf, toNext } from './skills';
import { BARE, bench, eventsOf, fell, give, HOUSE, NO_RACKS, objectOf, putBuilding, putObject, setAll, setCrop, stageRaid, type Bench } from './testHelpers';
import type { Otter } from './types';

const B = battleConfig.battle;
const S = B.skills;
const HOUR = B.time.hourSeconds * battleConfig.tickRate;
const LIGHT: Partial<BattleConfig> = { era: { ...B.era, on: false } };
/** The skills of the game, not the even ones of other tests. */
const REAL: Partial<BattleConfig> = { ...LIGHT, skills: S };
/** Monsters that only stand there. */
const STILL: BattleConfig['monsters'] = Object.fromEntries(Object.entries(B.monsters).map(([id, m]) => [id, { ...m, speed: 0, wallDamage: 0, otterDamage: 0 }]));
/** A house in the morning with room for machines, and nothing to do in it. */
const SHOP: StartDef = { ...HOUSE, hour: B.time.workFrom, crops: [], goods: {}, targets: {}, research: [], objects: HOUSE.objects.filter((o) => o.def !== 'freezerRack' && o.def !== 'materialRack') };
const board = (t: Bench): Battle => readBattle(t.sim, t.world) as Battle;
const set = (o: Otter, skill: Skill, level: number, xp = 0): void => void (o.skills[skill] = { level, xp });
/** All that an otter has learnt so far in a skill, in points of an hour's work. */
const learnt = (o: Otter, skill: Skill): number => (S.steps.slice(0, o.skills[skill].level).reduce((a, x) => a + x, 0) * HOUR + o.skills[skill].xp) / HOUR;
const only = (t: Bench, column: (typeof COLUMNS)[number]): void => {
  for (const o of t.b.otters) for (const c of COLUMNS) o.marks[c] = c === column ? 'first' : 'never';
  setAll(t, { hunger: 100, rest: 100 });
};

describe('decided numbers of skills', () => {
  it('are pinned here and nowhere else', () => {
    expect(SKILLS).toEqual(['shooting', 'construction', 'crafting', 'farming', 'cooking', 'medicine', 'research', 'mining']);
    expect(S.speed).toEqual([0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.16, 1.32, 1.48, 1.64, 1.8, 1.96, 2.12]);
    expect(S.steps).toEqual([680, 1768, 3536, 5984, 8840, 10880, 12920, 14960, 18360, 22440, 31280, 46240]);
    expect([S.talents.none, S.talents.passion, S.talents.genius]).toEqual([{ pace: 1, most: 6 }, { pace: 2, most: 9 }, { pace: 4, most: 12 }]);
    expect([S.leastSpeed, S.perHour, S.perShotSecond, S.care, S.shooting]).toEqual([0.1, 100, 16, { carry: 150, feed: 100, own: 300, other: 400, perLevel: 0.03 }, { zero: 2, perLevel: 0.05, fastFrom: 6, faster: 0.05 }]);
    expect(S.steps).toHaveLength(S.speed.length - 1);
  });
});

describe('the start', () => {
  it('each otter is good at one thing and fair at a second, and its marks follow from that', () => {
    const { otters } = bench(1, REAL).b;
    const name = (o: Otter): object => Object.fromEntries(SKILLS.filter((s) => o.skills[s].level !== S.rest).map((s) => [s, o.skills[s].level]));
    expect(otters.map(name)).toEqual([{ mining: 5, construction: 3 }, { crafting: 5, research: 3, construction: 2 }, { cooking: 5, farming: 3, construction: 2 }]);
    const marks = bench(1, { ...REAL, start: HOUSE }).b.otters.map((o) => Object.fromEntries(COLUMNS.filter((c) => c !== 'research' || o.marks.mining !== 'first').map((c) => [c, o.marks[c]])));
    expect(marks[0]).toMatchObject({ mining: 'first', construction: 'normal', hauling: 'normal', crafting: 'helping', care: 'helping' });
    expect(marks[1]).toMatchObject({ crafting: 'first', research: 'normal', hauling: 'normal', construction: 'helping' });
    expect(marks[2]).toMatchObject({ cooking: 'first', growing: 'normal', hauling: 'normal', mining: 'helping' });
  });

  it('medicine is the column care, and shooting among the two best sets construction', () => {
    const with_ = (levels: Partial<Record<Skill, number>>): ReturnType<typeof marksFrom> => {
      const cfg = { ...B, skills: { ...S, crew: [levels] } };
      return marksFrom(cfg, startSkills(cfg, 0));
    };
    expect(with_({ medicine: 5, mining: 3 })).toMatchObject({ care: 'first', mining: 'normal', construction: 'helping' });
    expect(with_({ shooting: 5, mining: 3 })).toMatchObject({ mining: 'normal', construction: 'normal' });
    expect(with_({ mining: 5, shooting: 3 })).toMatchObject({ mining: 'first', construction: 'normal' });
    expect(with_({ construction: 5, shooting: 3 })).toMatchObject({ construction: 'first' });
    expect(Object.values(with_({ shooting: 5, mining: 3 }))).not.toContain('never');
  });
});

describe('speed', () => {
  it('is that of the level, less hunger, never under the least, times the mood', () => {
    const t = bench(1, { ...BARE, ...REAL });
    const o = t.b.otters[0]!;
    const mood = moodStep(board(t), o).work;
    S.speed.forEach((speed, level) => {
      set(o, 'cooking', level);
      expect(workSpeed(board(t), o, 'cooking')).toBeCloseTo(speed * mood, 12);
    });
    const worst = B.day.malnutrition.steps.at(-1)!;
    o.malnutrition = worst.from;
    expect(workSpeed(board(t), o, 'cooking')).toBeCloseTo(S.speed.at(-1)! * (1 - worst.slower) * mood, 12);
    const slow = bench(1, { ...BARE, ...LIGHT, skills: { ...S, speed: S.speed.map(() => 0.01) } });
    expect(workSpeed(board(slow), slow.b.otters[0]!, 'cooking')).toBeCloseTo(S.leastSpeed * moodStep(board(slow), slow.b.otters[0]!).work, 12);
    expect(workSpeed(board(t), t.b.otters[1]!, '')).toBeCloseTo(moodStep(board(t), t.b.otters[1]!).work, 12);
  });

  it('counts for the skill of the work, and gives no more goods for it', () => {
    // Ticks for one piece at the workbench, and what comes out.
    const piece = (level: number): { ticks: number; made: number } => {
      const t = bench(1, { ...REAL, start: SHOP });
      only(t, 'crafting');
      for (const o of t.b.otters) set(o, 'crafting', level);
      putObject(t, 'smelter', 7, 1);
      const pot = objectOf(t, 'smelter');
      const { item, per } = B.objects.smelter!.device!.takes!;
      give(t, { object: pot.id }, item, per * 2);
      t.until(() => pot.progress > 0, 4 * HOUR);
      const from = t.world.clock.tick;
      const made = eventsOf(t.until(() => pot.progress === 0, 40 * HOUR), 'device.made');
      return { ticks: t.world.clock.tick - from, made: made.length };
    };
    const [slow, fast] = [piece(1), piece(5)];
    expect(slow.made).toBe(fast.made);
    expect(slow.ticks / fast.ticks).toBeCloseTo(S.speed[5]! / S.speed[1]!, 1);
  });

  it('counts for digging, sowing and harvesting', () => {
    // How far the work comes in the ticks after it has begun.
    const digs = (level: number): number => {
      const t = bench(1, { ...REAL, start: { ...HOUSE, hour: B.time.workFrom, goods: {} } });
      only(t, 'mining');
      for (const o of t.b.otters) set(o, 'mining', level);
      const g = board(t);
      t.step({ type: 'dig.mark', tiles: [...g.d.land.keys()].filter((x) => landAt(g.d, g.cfg, x)?.item === 'stone' && inDigReach(g, x)).slice(0, 40), on: true });
      t.until(() => t.b.otters.some((o) => (o.dig?.progress ?? 0) > 0), 4 * HOUR);
      const o = t.b.otters.find((x) => (x.dig?.progress ?? 0) > 0)!;
      const was = o.dig!.progress;
      t.run(5);
      return o.dig!.progress - was;
    };
    expect(digs(5) / digs(1)).toBeCloseTo(S.speed[5]! / S.speed[1]!, 1);
    const tends = (level: number, ripe: boolean): number => {
      const t = bench(1, { ...REAL, start: SHOP });
      only(t, 'growing');
      for (const o of t.b.otters) set(o, 'farming', level);
      setCrop(t, t.at(5, 5), 'mushroom');
      const crop = t.b.crops[String(t.at(5, 5))]!;
      const { hours } = B.day.crops.mushroom!;
      if (ripe) Object.assign(crop, { sown: true, grown: hours, peak: hours });
      t.sim.dropDerived(t.world);
      t.until(() => crop.work > 0, 2 * HOUR);
      const was = crop.work;
      t.run(10);
      return crop.work - was;
    };
    for (const ripe of [false, true]) expect(tends(5, ripe) / tends(1, ripe)).toBeCloseTo(S.speed[5]! / S.speed[1]!, 1);
  });

  it('a repair in a raid is no faster at the highest level', () => {
    const mended = (level: number, raid: boolean): number => {
      const t = bench(1, { ...NO_RACKS, ...REAL, structures: B.structures });
      only(t, 'construction');
      for (const o of t.b.otters) set(o, 'construction', level);
      putBuilding(t, 'wall', 6, 6);
      const key = String(t.at(6, 6));
      t.b.damage[key] = 200;
      if (raid) stageRaid(t, [[40, 40]], 1e6);
      let most = 0;
      for (let i = 0; i < 20 * battleConfig.tickRate; i++) {
        const was = t.b.damage[key] ?? 0;
        t.step();
        most = Math.max(most, was - (t.b.damage[key] ?? 0));
      }
      return most;
    };
    const calm = mended(6, false);
    expect(calm).toBeGreaterThan(0);
    expect(calm).toBeGreaterThan(mended(5, false));
    const even = mended(5, true);
    expect(even).toBeGreaterThan(0);
    expect(mended(mostLevel(board(bench(1, REAL))), true)).toBeLessThanOrEqual(even * 1.0001);
    expect(mended(S.speed.length - 1, true)).toBeLessThanOrEqual(even * 1.0001);
  });
});

describe('experience', () => {
  it('goes on from level to level with what is left over, several at once, and stops at the highest without a talent', () => {
    const t = bench(1, { ...BARE, ...REAL });
    const g = board(t);
    const o = t.b.otters[0]!;
    set(o, 'medicine', 0);
    learn(g, o, 'medicine', S.steps[0]! - 1);
    expect(o.skills.medicine.level).toBe(0);
    expect(toNext(g, o, 'medicine')).toBeCloseTo((S.steps[0]! - 1) / S.steps[0]!, 9);
    learn(g, o, 'medicine', 11);
    expect(o.skills.medicine).toEqual({ level: 1, xp: 10 * HOUR });
    learn(g, o, 'medicine', S.steps[1]! + S.steps[2]!);
    expect(o.skills.medicine).toEqual({ level: 3, xp: 10 * HOUR });
    learn(g, o, 'medicine', 1e6);
    const { most } = S.talents[S.talent]!;
    expect([mostLevel(g), o.skills.medicine]).toEqual([most, { level: most, xp: S.steps[most - 1]! * HOUR }]);
    expect([stepOf(g, most), toNext(g, o, 'medicine')]).toEqual([S.steps[most - 1]! * HOUR, 0]);
    // A new level changes no mark.
    expect(o.marks.care).toBe('helping');
  });

  it('comes from the ticks in which work moves on, and only in the skill of that work', () => {
    const t = bench(1, { ...REAL, start: SHOP });
    putObject(t, 'researchBench', 6, 1);
    t.step({ type: 'research.choose', project: 'mortar' });
    only(t, 'research');
    const before = t.b.otters.map((o) => SKILLS.map((s) => learnt(o, s)));
    let worked = 0;
    for (let i = 0; i < HOUR; i++) {
      const all = JSON.stringify(t.b.research.progress);
      const had = t.b.otters.map((o) => o.skills.research.xp);
      t.step();
      const gained = t.b.otters.filter((o, k) => o.skills.research.xp !== had[k]).length;
      // Nothing on the way there.
      expect(gained).toBe(JSON.stringify(t.b.research.progress) === all ? 0 : 1);
      worked += gained;
    }
    expect(worked).toBeGreaterThan(HOUR / 2);
    const now = t.b.otters.map((o) => SKILLS.map((s) => learnt(o, s)));
    const more = SKILLS.map((_, i) => now.reduce((n, x, k) => n + x[i]! - before[k]![i]!, 0));
    more.forEach((n, i) => expect(n).toBeCloseTo(SKILLS[i] === 'research' ? (S.perHour * worked) / HOUR : 0, 6));
  });

  it('nothing without power', () => {
    const desk = B.objects.researchBench!;
    const greedy = { ...desk, device: { ...desk.device!, draw: 1e5 } };
    const t = bench(1, { ...REAL, objects: { ...B.objects, researchBench: greedy }, start: SHOP });
    putObject(t, 'researchBench', 6, 1);
    t.step({ type: 'research.choose', project: 'mortar' });
    only(t, 'research');
    t.run(HOUR);
    expect(t.b.otters.every((o) => o.skills.research.xp === 0)).toBe(true);
  });

  it('farming from sowing, mining from digging, construction from building', () => {
    const farm = bench(1, { ...REAL, start: SHOP });
    only(farm, 'growing');
    setCrop(farm, farm.at(5, 5), 'mushroom');
    farm.sim.dropDerived(farm.world);
    const was = farm.b.otters.map((o) => learnt(o, 'farming'));
    farm.until(() => farm.b.crops[String(farm.at(5, 5))]!.sown, 2 * HOUR);
    expect(farm.b.otters.some((o, i) => learnt(o, 'farming') > was[i]!)).toBe(true);
    const dig = bench(1, { ...REAL, start: { ...HOUSE, hour: B.time.workFrom, goods: {} } });
    only(dig, 'mining');
    const g = board(dig);
    const rocks = [...g.d.land.keys()].filter((x) => landAt(g.d, g.cfg, x)?.item === 'stone' && inDigReach(g, x));
    dig.step({ type: 'dig.mark', tiles: rocks.slice(0, 40), on: true });
    dig.until(() => dig.b.otters.some((o) => o.skills.mining.xp > 0), 4 * HOUR);
    expect(dig.b.otters.some((o) => o.carry !== null || o.dig !== null)).toBe(true);
    const build = bench(1, { ...REAL, ...NO_RACKS });
    only(build, 'construction');
    build.step({ type: 'debug.goods', item: 'stone', amount: 25 }, { type: 'debug.goods', item: 'steel', amount: 25 });
    build.step({ type: 'build.place', tile: build.at(6, 6), def: 'wall', turned: false });
    build.until(() => build.b.otters.some((o) => o.skills.construction.xp > 0), 2 * HOUR);
  });

  it('for care once and only when it is done; the better helper goes', () => {
    const t = bench(1, { ...REAL, start: { ...HOUSE, hour: B.time.workFrom } });
    setAll(t, { hunger: 100, rest: 100 });
    const [hurt, near, far] = t.b.otters as [Otter, Otter, Otter];
    for (const o of [near, far]) o.marks.care = 'first';
    set(far, 'medicine', 4);
    fell(t, hurt);
    t.until(() => t.b.otters.some((o) => o.care?.kind === 'carry'), HOUR);
    expect([near.care, far.care?.patient]).toEqual([null, hurt.id]);
    const was = learnt(far, 'medicine');
    t.until(() => far.care?.holding === true, HOUR);
    expect(learnt(far, 'medicine')).toBe(was);
    t.until(() => far.care?.kind !== 'carry', HOUR);
    expect(hurt.bed).toBeGreaterThanOrEqual(0);
    expect(learnt(far, 'medicine') - was).toBeCloseTo(S.care.carry, 9);
  });

  it('for a meal that is fed', () => {
    const t = bench(1, { ...REAL, start: { ...HOUSE, hour: B.time.workFrom } });
    setAll(t, { hunger: 100, rest: 100 });
    const [hurt, ...others] = t.b.otters as [Otter, Otter, Otter];
    for (const o of others) o.marks.care = 'first';
    fell(t, hurt);
    t.until(() => hurt.bed >= 0 && others.every((o) => o.care === null), HOUR);
    const was = others.map((o) => learnt(o, 'medicine'));
    hurt.hunger = 5;
    t.until(() => others.some((o) => o.care?.kind === 'feed'), HOUR);
    const k = others.findIndex((o) => o.care?.kind === 'feed');
    t.until(() => hurt.hunger > 20, HOUR);
    expect(others.map((o, i) => Math.round(1e6 * (learnt(o, 'medicine') - was[i]!)) / 1e6)).toEqual(others.map((_, i) => (i === k ? S.care.feed : 0)));
  });

  it('nothing for work that is done and waits for its tile to be free', () => {
    const t = bench(1, { ...REAL, ...NO_RACKS, monsters: STILL });
    only(t, 'construction');
    t.step({ type: 'debug.goods', item: 'stone', amount: 25 });
    t.step({ type: 'build.place', tile: t.at(6, 6), def: 'wall', turned: false });
    const job = t.b.jobs[0]!;
    t.until(() => job.done > 0, 4 * HOUR);
    const o = t.b.otters.find((x) => x.id === job.otter)!;
    // An otter would step aside; a monster stays.
    stageRaid(t, [[6, 6]], 1e6);
    t.until(() => job.done >= job.needed, 4 * HOUR);
    const was = learnt(o, 'construction');
    t.run(60);
    expect([t.b.jobs.includes(job), o.job]).toEqual([true, job.id]);
    expect(learnt(o, 'construction')).toBe(was);
  });
});

describe('shooting', () => {
  it('is done with a gun that is four fifths of a basic turret by its slower rate, and level with one in the hands of a good shot', () => {
    // Decided by the director 2026-12-26; pinned here and nowhere else.
    const { fire, damage, penetration, shotSeconds, hitChance, range } = B.weapons.turret!;
    const gun = B.weapons[B.otter.weapon]!;
    expect(gun).toMatchObject({ fire, damage, penetration, hitChance, range });
    expect(shotSeconds / gun.shotSeconds).toBeCloseTo(0.8);
    const { zero, perLevel, fastFrom, faster } = S.shooting;
    const worth = (level: number): number => (Math.min(1, hitChance + (level - zero) * perLevel) * (1 + faster * Math.max(0, level - fastFrom))) / gun.shotSeconds;
    expect(worth(6)).toBeCloseTo(hitChance / shotSeconds);
    expect(worth(5)).toBeLessThan(hitChance / shotSeconds);
    expect(worth(7)).toBeGreaterThan(hitChance / shotSeconds);
  });

  it('hits as often as it should in the long run, and the runs of misses stay short', () => {
    const rng = bindRng({}, 7, 'test');
    for (const hit of [0.35, 0.4, 0.72, 0.8, 0.94]) {
      let [hits, misses, longest] = [0, 0, 0];
      const n = 40_000;
      for (let i = 0; i < n; i++) {
        if (rng.chance(evenChance(hit, misses))) {
          hits++;
          misses = 0;
        } else longest = Math.max(longest, ++misses);
      }
      expect(Math.abs(hits / n - hit)).toBeLessThan(0.006);
      expect(evenChance(hit, longest + 5)).toBeGreaterThan(evenChance(hit, 0));
      if (hit >= 0.8) expect(longest).toBe(1);
    }
    expect([evenChance(0, 50), evenChance(1, 0)]).toEqual([0, 1]);
  });

  it('a gun in the hand uses the skill and the even spread', () => {
    // Many shots at a crowd that does not die; the share that hits, and the longest row of misses.
    const shoot = (level: number): { share: number; longest: number } => {
      const { otter } = B;
      const weapons = { ...B.weapons, [otter.weapon]: { ...B.weapons[otter.weapon]!, shotSeconds: 0.1, damage: 0 } };
      const t = bench(3, { ...NO_RACKS, ...REAL, weapons, monsters: STILL });
      t.step(...t.b.otters.map((o) => ({ type: 'otter.arm' as const, otter: o.id, on: true })));
      for (const o of t.b.otters) set(o, 'shooting', level);
      stageRaid(t, [[7, 4]], 1e6);
      const o = t.b.otters[0]!;
      let [n, hits, longest] = [0, 0, 0];
      for (let i = 0; i < 9000; i++) {
        const was = o.misses;
        const shots = eventsOf(t.step(), 'shot').filter((e) => e.shooter === o.id).length;
        Object.assign(o, { hunger: 100, rest: 100 });
        set(o, 'shooting', level);
        if (shots === 0) continue;
        n++;
        if (o.misses === 0) hits++;
        else expect(o.misses).toBe(was + 1);
        longest = Math.max(longest, o.misses);
      }
      expect(n).toBeGreaterThan(1500);
      return { share: hits / n, longest };
    };
    const [low, high] = [shoot(0), shoot(6)];
    expect(Math.abs(high.share - low.share - 6 * S.shooting.perLevel)).toBeLessThan(0.02);
    // By plain chance three misses in a row would come up dozens of times in so many shots.
    expect(low.share).toBeLessThan(0.75);
    expect(low.longest).toBeLessThan(3);
  });

  it('skill, mood and injury are added up before the running machine takes its share, and only the end is cut to 1', () => {
    const t = bench(3, { ...NO_RACKS, ...REAL });
    stageRaid(t, [[7, 4]], 1e6);
    const o = t.b.otters[0]!;
    const [target] = t.b.monsters;
    // On the ground beside the deck: what stands on the deck moves along.
    target!.x = target!.toX = t.b.deck.x - 3;
    const gun = B.weapons[B.otter.weapon]!;
    const steps = B.day.mood.steps;
    const hits = (level: number, injury: Otter['injury'], mood: number, moving = false): number => {
      set(o, 'shooting', level);
      Object.assign(o, { injury, mood });
      t.b.travel.phase = moving ? 'moving' : 'anchored';
      return otterHit(board(t), o, gun, target!);
    };
    const calm = steps.find((s) => s.name === 'calm')!;
    const low = steps[0]!;
    const { zero, perLevel } = S.shooting;
    const sum = (level: number, more = 0): number => gun.hitChance + (level - zero) * perLevel + more;
    const top = S.speed.length - 1;
    expect(sum(top)).toBeGreaterThan(1);
    expect(hits(zero, '', calm.from)).toBeCloseTo(gun.hitChance);
    expect(hits(0, '', calm.from)).toBeCloseTo(sum(0));
    expect(hits(top, '', calm.from)).toBe(1);
    const sight = B.wounds.injuries.sight!.hit;
    expect(sight).toBeLessThan(0);
    expect(hits(zero, 'sight', low.from)).toBeCloseTo(sum(zero, sight + low.hit));
    for (const level of [0, zero, top]) expect(hits(level, 'sight', calm.from, true)).toBeCloseTo(Math.min(1, sum(level, sight) * B.travel.accuracy.ground));
    // What is over 1 is not lost to somebody who is hurt or on the way.
    expect(hits(top, '', calm.from, true)).toBeCloseTo(Math.min(1, sum(top) * B.travel.accuracy.ground));
    expect(hits(top, '', calm.from, true)).toBeGreaterThan(B.travel.accuracy.ground);
  });

  describe('from a high level on', () => {
    /** One otter at a crowd that stands still and does not die, for a minute. */
    const minute = (level: number): { t: Bench; o: Otter; shots: () => number } => {
      const weapons = { ...B.weapons, [B.otter.weapon]: { ...B.weapons[B.otter.weapon]!, damage: 0 } };
      const t = bench(3, { ...NO_RACKS, ...REAL, weapons, monsters: STILL });
      t.step(...t.b.otters.map((o) => ({ type: 'otter.arm' as const, otter: o.id, on: true })));
      stageRaid(t, [[7, 4]], 1e6);
      const o = t.b.otters[0]!;
      const steady = (): void => {
        Object.assign(o, { hunger: 100, rest: 100, mood: B.day.mood.start });
        o.talents = { shooting: Object.keys(S.talents).at(-1)! };
      };
      expect(moodStep(board(t), o).fireRate).toBe(1);
      steady();
      set(o, 'shooting', level);
      t.until(() => o.outfit === 'gear' && o.reload > 0, t.seconds(30));
      set(o, 'shooting', level);
      const shots = (): number => {
        let n = 0;
        for (let i = 0; i < t.seconds(60); i++) {
          steady();
          n += eventsOf(t.step(), 'shot').filter((e) => e.shooter === o.id).length;
        }
        return n;
      };
      return { t, o, shots };
    };
    const { fastFrom, faster } = S.shooting;
    const plain = 60 / B.weapons[B.otter.weapon]!.shotSeconds;

    it('it fires faster by the level, and learns no more by the hour for it', () => {
      const learntAt = (level: number): number => {
        const { o, shots } = minute(level);
        const n = shots();
        expect(o.skills.shooting.level).toBe(level);
        expect(Math.abs(n - plain * (1 + faster * Math.max(0, level - fastFrom)))).toBeLessThanOrEqual(1);
        return o.skills.shooting.xp;
      };
      const [usual, next, top] = [learntAt(fastFrom), learntAt(fastFrom + 1), learntAt(S.speed.length - 1)] as const;
      expect(usual).toBeGreaterThan(0);
      // Give or take a shot.
      for (const xp of [next, top]) expect(Math.abs(xp / usual - 1)).toBeLessThan(1.5 / plain);
    });

    it('a save between two shots changes nothing', () => {
      const { t, o } = minute(fastFrom + 1);
      t.until(() => o.reload > 1 && !Number.isInteger(o.reload), t.seconds(10));
      const copy = loadWorld(saveWorld(t.world), t.config.version);
      for (let i = 0; i < 300; i++) {
        t.sim.step(copy, []);
        t.step();
      }
      expect(hashWorld(copy)).toBe(hashWorld(t.world));
    });
  });

  it('counts the misses with the otter, over a save as well, and learns from every shot', () => {
    const t = bench(3, { ...NO_RACKS, ...REAL });
    t.step(...t.b.otters.map((o) => ({ type: 'otter.arm' as const, otter: o.id, on: true })));
    stageRaid(t, [[7, 4]], 1e6);
    const o = t.b.otters[0]!;
    const was = learnt(o, 'shooting');
    const shots = eventsOf(t.until(() => t.b.otters.some((x) => x.misses > 0), 120 * battleConfig.tickRate), 'shot');
    expect(shots.length).toBeGreaterThan(0);
    const mine = shots.filter((e) => e.shooter === o.id && e.weapon === B.otter.weapon).length;
    expect(learnt(o, 'shooting') - was).toBeCloseTo(mine * S.perShotSecond * B.weapons[B.otter.weapon]!.shotSeconds, 9);
    const copy = loadWorld(saveWorld(t.world), t.config.version);
    expect(copy.state.battle!.otters.map((x) => x.misses)).toEqual(t.b.otters.map((x) => x.misses));
    for (let i = 0; i < 300; i++) {
      t.sim.step(copy, []);
      t.step();
    }
    expect(hashWorld(copy)).toBe(hashWorld(t.world));
  });
});
