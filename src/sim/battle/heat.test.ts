/** Shells, heat and the flame turret (docs/DECISIONS.md, 2026-12-22, late night, and 2026-12-24, addendum 33). */
import { describe, expect, it } from 'vitest';
import { START_CONFIGS, battleConfig, type StartDef } from '../../config';
import { hashWorld } from '../../core';
import { loadWorld, saveWorld } from '../../core/serialize';
import { createGameSim } from '..';
import { getsThrough, shellNow, warm } from './heat';
import { readBattle } from './battle';
import { checkHeat, markBattle } from './invariants';
import { coverage } from './placement';
import { bench, eventsOf, HOUSE, setAll, stageRaid, type Bench } from './testHelpers';
import type { Monster } from './types';

const B = battleConfig.battle;
const TICKS = battleConfig.tickRate;
const FLAME = B.weapons.flame!;
const GUN = B.weapons.turret!;
const { softens, burns, most } = B.heat;
const [SHARD, HARD] = [B.monsters.shard!, B.monsters.shelled!];
const FAR_OFF = 1e9;

/** A house whose only turrets are these, with nobody who shoots, and monsters that stand where they are put. */
function range(turrets: StartDef['turrets'], spots: [number, number][], def = 'shard', hp?: number): { t: Bench; ms: Monster[] } {
  const t = bench(1, { start: { ...HOUSE, doors: [], turrets, objects: HOUSE.objects.filter((o) => !B.objects[o.def]?.onHull) } });
  const ms = stageRaid(t, spots, hp, def);
  for (const m of ms) m.wake = FAR_OFF;
  setAll(t, { armed: false });
  t.step({ type: 'lever.set', down: true });
  return { t, ms };
}
const mine = [{ def: 'flame', x: 4, y: 0 }];

describe('a shell', () => {
  it('is worth what the director decided, pinned here and nowhere else', () => {
    expect([SHARD.shell, HARD.shell, GUN.penetration, B.shell.least, softens]).toEqual([0, 45, 25, 0.1, { from: 400, to: 800, by: 0.75 }]);
    // The shares the director was shown: cold and hot, for a normal and a thick shell.
    const share = (shell: number, pen: number): number => Math.round(100 * getsThrough(B, shell, pen));
    expect([share(45, 25), share(45, 50), share(45, 120)]).toEqual([23, 62, 95]);
    expect([share(90, 25), share(90, 50), share(90, 120)]).toEqual([12, 23, 73]);
    expect([share(45 * 0.25, 25), share(90 * 0.25, 25)]).toEqual([92, 62]);
  });

  it('lets everything through when there is none, and never less than the least', () => {
    expect(getsThrough(B, 0, 0)).toBe(1);
    for (const shell of [1, 45, 90, 1e6]) {
      for (const pen of [0, 1, 25, 120]) {
        expect(getsThrough(B, shell, pen)).toBeGreaterThanOrEqual(B.shell.least);
        expect(getsThrough(B, shell, pen)).toBeLessThan(1);
      }
    }
  });

  it('softens evenly between its two temperatures, without a step', () => {
    const { ms: [m] } = range([], [[4, -3]], 'shelled');
    const at = (heat: number): number => shellNow(B, { ...m!, heat });
    expect([at(0), at(softens.from), at(softens.to), at(most)]).toEqual([HARD.shell, HARD.shell, HARD.shell * (1 - softens.by), HARD.shell * (1 - softens.by)]);
    expect(at((softens.from + softens.to) / 2)).toBeCloseTo(HARD.shell * (1 - softens.by / 2));
    for (let heat = 0; heat < most; heat++) expect(at(heat) - at(heat + 1)).toBeLessThanOrEqual((HARD.shell * softens.by) / (softens.to - softens.from) + 1e-9);
  });

  it('takes its share out of every hit', () => {
    for (const heat of [0, 1000]) {
      const { t, ms: [m] } = range([{ def: 'turret', x: 4, y: 0 }], [[4, -3]], 'shelled', 1e6);
      const ticks = 10 * TICKS;
      let hits = 0;
      for (let i = 0; i < ticks; i++) {
        m!.heat = heat;
        hits += eventsOf(t.step(), 'shot').filter((e) => e.hit).length;
      }
      expect(hits).toBeGreaterThan(5);
      const burnt = heat >= burns.from ? (burns.damage * ticks) / TICKS : 0;
      const each = GUN.damage * getsThrough(B, shellNow(B, { ...m!, heat }), GUN.penetration);
      expect(1e6 - m!.hp).toBeCloseTo(hits * each + burnt, 3);
    }
  });
});

describe('heat', () => {
  it('goes in and out more slowly the larger the body, whatever the shell', () => {
    const { t, ms } = range([], [[4, -3], [6, -3]]);
    const [light, heavy] = ms as [Monster, Monster];
    heavy.def = 'shelled';
    warm(B, light, FLAME, 0.1);
    warm(B, heavy, FLAME, 0.1);
    expect(light.heat / heavy.heat).toBeCloseTo(HARD.size / SHARD.size);
    for (const m of ms) Object.assign(m, { heat: burns.from - 1, hp: 1e6 });
    t.run(TICKS);
    const lost = ms.map((m) => burns.from - 1 - m.heat);
    expect(lost[0]).toBeGreaterThan(1.2 * lost[1]!);
    expect(HARD.size).toBeGreaterThan(SHARD.size);
    expect(ms.map((m) => m.hp)).toEqual([1e6, 1e6]);
    t.until(() => ms.every((m) => m.heat === 0), 60 * TICKS);
  });

  it('burns the body above its temperature, whatever the shell, and never goes beyond the most', () => {
    const { t, ms: [m] } = range([], [[4, -3]], 'shelled', 1000);
    m!.heat = most;
    t.run(10);
    expect(1000 - m!.hp).toBeCloseTo((10 * burns.damage) / TICKS);
    warm(B, m!, FLAME, 1000);
    expect(m!.heat).toBe(most);
  });

  it('kills, and the kill counts for the fire', () => {
    const { t, ms: [m] } = range([], [[4, -3], [6, -3]]);
    Object.assign(m!, { heat: most, hp: burns.damage / TICKS });
    const events = t.run(2);
    expect(eventsOf(events, 'monster.died')).toMatchObject([{ id: m!.id, weapon: burns.weapon }]);
    expect(t.b.records.at(-1)!.kills).toEqual({ [burns.weapon]: 1 });
  });
});

describe('the flame turret', () => {
  it('has the range, the power and the price the director decided, pinned here and nowhere else', () => {
    expect([FLAME.range, FLAME.heatRange, FLAME.draw / GUN.draw, FLAME.damage]).toEqual([7, 10, 0.5, 0]);
    expect([FLAME.burnSeconds, FLAME.restSeconds, burns.damage]).toEqual([3, 3, 1]);
    expect([B.objects.workbench!.device!.recipes!.flame!.takes, B.structures.flame!.needs]).toEqual([{ steel: 30, component: 1, chemfuel: 20 }, 'refinery']);
  });

  /** The ticks at which it burned, for so many seconds. */
  const burstsOf = (t: Bench, seconds: number): number[] => {
    const out: number[] = [];
    for (let i = 0; i < seconds * TICKS; i++) for (const e of eventsOf(t.step(), 'flame')) out.push(e.tick);
    return out;
  };
  /** Runs of bursts with a pause between them: first and last tick of each. */
  const goes = (ticks: number[]): [number, number][] =>
    ticks.reduce<[number, number][]>((out, tick) => {
      const now = out.at(-1);
      if (now && tick - now[1] <= FLAME.shotSeconds * TICKS + 1) now[1] = tick;
      else out.push([tick, tick]);
      return out;
    }, []);

  it('burns for its seconds and rests for its seconds, again and again, and keeps its power all the while', () => {
    const { t } = range(mine, [[4, -2]], 'shard', 1e6);
    t.step({ type: 'crew.stance', stance: 'inside' });
    const key = String(t.at(4, 0));
    const since = t.b.aiming[key]!.onSince;
    const runs = goes(burstsOf(t, 4 * (FLAME.burnSeconds + FLAME.restSeconds)));
    // The last one may have been cut off.
    expect(runs.length).toBeGreaterThanOrEqual(4);
    runs.length = 4;
    const burst = Math.round(FLAME.shotSeconds * TICKS);
    for (const [from, to] of runs) {
      expect(to - from + burst).toBeLessThanOrEqual(FLAME.burnSeconds * TICKS);
      expect(to - from + 2 * burst).toBeGreaterThan(FLAME.burnSeconds * TICKS);
    }
    for (let i = 1; i < runs.length; i++) {
      const rest = runs[i]![0] - runs[i - 1]![1];
      expect(rest).toBeGreaterThanOrEqual(FLAME.restSeconds * TICKS);
      expect(rest).toBeLessThanOrEqual(FLAME.restSeconds * TICKS + burst);
    }
    expect(t.b.aiming[key]!.onSince).toBe(since);
  });

  it('counts only what it burns: whoever lost its target goes on where it was, and is fresh after its rest time', () => {
    const { t, ms: [m] } = range(mine, [[4, -2]], 'shard', 1e6);
    const { y } = m!;
    const put = (at: number): void => void Object.assign(m!, { y: at, toY: at });
    const key = String(t.at(4, 0));
    t.run(2 * TICKS);
    const { burnt } = t.b.fires![key]!;
    expect(burnt).toBeGreaterThan(TICKS);
    put(y - 20);
    t.run((FLAME.restSeconds - 1) * TICKS);
    expect(t.b.fires![key]!.burnt).toBe(burnt);
    put(y);
    const [first] = goes(burstsOf(t, FLAME.burnSeconds));
    expect(first![1] - first![0]).toBeLessThan(FLAME.burnSeconds * TICKS - burnt);
    put(y - 20);
    t.run(FLAME.restSeconds * TICKS + 1);
    expect(t.b.fires).toBeUndefined();
    // The lever takes the rest from nobody.
    put(y);
    t.run(FLAME.burnSeconds * TICKS);
    t.step({ type: 'lever.set', down: false });
    t.step({ type: 'lever.set', down: true });
    expect(burstsOf(t, FLAME.restSeconds - 1)).toEqual([]);
  });

  it('the checks notice one that burns too long or in its rest', () => {
    const { t } = range(mine, [[4, -2]], 'shard', 1e6);
    const key = String(t.at(4, 0));
    let burst: ReturnType<Bench['step']> = [];
    let mark = markBattle(t.b, t.world, t.config);
    while (eventsOf(burst, 'flame').length === 0) {
      mark = markBattle(t.b, t.world, t.config);
      burst = t.step();
    }
    const check = (): string => checkHeat(mark, burst, t.world, t.config).join();
    expect(check()).toBe('');
    mark.fires[key] = { burnt: FLAME.burnSeconds * TICKS, last: t.world.clock.tick - TICKS };
    expect(check()).toContain('in its rest');
    t.b.fires![key]!.burnt = FLAME.burnSeconds * TICKS + 1;
    expect(check()).toContain('in one go');
  });

  it('burns less than a basic turret shoots, and alone it has a shell wholly soft in one go and not cold again before the next', () => {
    expect(burns.damage).toBeLessThan((GUN.damage * GUN.hitChance) / GUN.shotSeconds);
    const { t, ms: [m] } = range(mine, [[4, -2]], 'shelled', 1e6);
    t.until(() => m!.heat >= softens.to, FLAME.burnSeconds * TICKS);
    // From the second go on it is never cold.
    t.run((FLAME.burnSeconds + FLAME.restSeconds) * TICKS);
    for (let i = 0; i < 3 * (FLAME.burnSeconds + FLAME.restSeconds) * TICKS; i++) {
      t.step();
      expect(m!.heat).toBeGreaterThan(softens.from);
    }
  });

  it('heats all it sees in its cone, and nothing beside it, behind it or beyond where its heat ends', () => {
    const { t, ms } = range(mine, [[4, -2], [4, -3], [5, -3], [7, -1], [4, -FLAME.heatRange - 1], [1, -1], [4, -FLAME.range - 1], [4, -FLAME.heatRange]], 'shard', 1e6);
    const events = t.run(TICKS);
    const [near, behind, beside, side, far, other, beyond, last] = ms.map((m) => m.heat > 0);
    expect([near, behind, beside, beyond, last]).toEqual([true, true, true, true, true]);
    expect([side, far, other]).toEqual([false, false, false]);
    const bursts = eventsOf(events, 'flame');
    expect(bursts.length).toBeGreaterThanOrEqual(Math.floor(1 / FLAME.shotSeconds) - 1);
    expect(bursts[0]).toMatchObject({ weapon: 'flame', shooter: t.at(4, 0), x: ms[0]!.x, y: ms[0]!.y });
    expect(eventsOf(events, 'shot')).toEqual([]);
  });

  it('burns only at the anchor and with a monster in reach, whatever the lever', () => {
    const away = range(mine, [[4, -FLAME.range - 1]], 'shard', 1e6);
    expect(eventsOf(away.t.run(2 * TICKS), 'flame')).toEqual([]);
    const { t } = range(mine, [[4, -2]], 'shard', 1e6);
    t.run(TICKS);
    t.step({ type: 'lever.set', down: false });
    expect(eventsOf(t.run(TICKS), 'flame').length).toBeGreaterThan(0);
    t.step({ type: 'travel.set', moving: true });
    expect(eventsOf(t.run(TICKS), 'flame')).toEqual([]);
  });

  it('reaches just the tiles that the screen shows as its field while it is placed', () => {
    const [cx, cy] = [8, 0];
    const { t, ms: [m] } = range([{ def: 'flame', x: cx, y: cy }], [[cx, cy - 1]], 'shard', 1e6);
    const field = new Set(coverage(readBattle(t.sim, t.world)!, 'flame', t.at(cx, cy)));
    let shown = 0;
    for (let y = cy - FLAME.heatRange - 1; y <= cy + FLAME.heatRange + 1; y++) {
      for (let x = cx - FLAME.heatRange - 1; x <= cx + FLAME.heatRange + 1; x++) {
        // Only on the ground outside.
        if (x >= 0 && x <= 8 && y >= 0 && y <= 8) continue;
        Object.assign(m!, { x: t.b.deck.x + x, y: t.b.deck.y + y, toX: t.b.deck.x + x, toY: t.b.deck.y + y, heat: 0 });
        t.b.aiming = {};
        delete t.b.fires;
        // Pointed right there: that is as far as anybody can send it.
        t.b.byPlace = { [t.at(cx, cy)]: t.at(x, y) };
        t.run(Math.ceil(FLAME.shotSeconds * TICKS) + 2);
        const sees = field.has(t.at(x, y));
        expect(m!.heat > 0, `${x}, ${y}`).toBe(sees);
        if (sees) shown++;
      }
    }
    expect(shown).toBeGreaterThan(FLAME.heatRange ** 2);
  });

  it('never hurts the machine or its otters', () => {
    const { t } = range(mine, [[4, -1]], 'shard', 1e6);
    Object.assign(t.b.otters[0]!, { x: t.b.deck.x + 4, y: t.b.deck.y + 1 });
    t.run(10 * TICKS);
    expect([Object.keys(t.b.damage), t.b.otters.map((o) => o.hp)]).toEqual([[], t.b.otters.map(() => B.otter.hp)]);
  });

  it('a save in the middle of the fire goes on as it was', () => {
    const { t } = range([...mine, { def: 'turret', x: 8, y: 0 }], [[4, -2], [5, -2], [4, -3]], 'shelled');
    t.run(3 * TICKS);
    expect(t.b.monsters.some((m) => m.heat > softens.from)).toBe(true);
    const copy = loadWorld(saveWorld(t.world), t.config.version);
    for (let i = 0; i < 10 * TICKS; i++) {
      t.step();
      t.sim.step(copy, []);
    }
    expect(hashWorld(copy)).toBe(hashWorld(t.world));
  });
});

describe('who comes', () => {
  const { mix, monster } = B.raids;
  const kinds = (t: Bench): Record<string, number> => t.b.monsters.reduce((n, m) => ({ ...n, [m.def]: (n[m.def] ?? 0) + 1 }), {} as Record<string, number>);

  it('none with a shell before their raid, then about their share, and fewer monsters for it', () => {
    const t = bench(3);
    for (let n = 1; n <= mix.fromRaid; n++) {
      t.step({ type: 'debug.raid', count: 40 });
      const now = kinds(t);
      const count = t.b.monsters.length;
      expect(t.b.records.at(-1)!.count).toBe(count);
      if (n < mix.fromRaid) expect(now).toEqual({ [monster]: 40 });
      else {
        const others = now[mix.monster]!;
        expect(Math.abs(others / count - mix.share)).toBeLessThan(0.03);
        expect(Math.abs((now[monster] ?? 0) + mix.room * others - 40)).toBeLessThanOrEqual(0.5);
      }
      t.b.monsters.length = 0;
      t.run(2);
    }
  });

  it('the third start has just the raid it names, half a minute after the start', () => {
    const { battle } = START_CONFIGS.bigRaid;
    const sim = createGameSim(START_CONFIGS.bigRaid);
    const world = sim.createWorld(5);
    const b = world.state.battle!;
    let ticks = 0;
    while (!b.raid && ticks < 60 * TICKS) {
      sim.step(world, []);
      ticks++;
    }
    expect(ticks / TICKS).toBeGreaterThan(20);
    expect(ticks / TICKS).toBeLessThan(40);
    const by = (def: string): number => b.monsters.filter((m) => m.def === def).length;
    expect(Object.fromEntries(Object.keys(battle.start.firstRaid.monsters!).map((def) => [def, by(def)]))).toEqual(battle.start.firstRaid.monsters);
    expect(battle.start.turrets.map((x) => x.def).sort()).toEqual(['flame', 'flame', 'flame', 'flame', 'mortar', 'turret', 'turret', 'turret', 'turret', 'turret']);
  });
});

