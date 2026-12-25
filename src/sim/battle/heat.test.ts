/** Shells, heat and the flame turret (docs/DECISIONS.md, 2026-12-22, late night, and 2026-12-24, addendum 33). */
import { describe, expect, it } from 'vitest';
import { START_CONFIGS, battleConfig, type StartDef } from '../../config';
import { hashWorld } from '../../core';
import { loadWorld, saveWorld } from '../../core/serialize';
import { createGameSim } from '..';
import { damageRate, getsThrough, hardYet, opens, shellNow, warm } from './heat';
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
  it('goes in and out more slowly the more it takes', () => {
    const { t, ms } = range([], [[4, -3], [6, -3]]);
    const [light, heavy] = ms as [Monster, Monster];
    heavy.def = 'shelled';
    warm(B, light, FLAME, 0.1);
    warm(B, heavy, FLAME, 0.1);
    expect(light.heat / heavy.heat).toBeCloseTo(HARD.heatCapacity / SHARD.heatCapacity);
    for (const m of ms) Object.assign(m, { heat: burns.from - 1, hp: 1e6 });
    t.run(TICKS);
    const lost = ms.map((m) => burns.from - 1 - m.heat);
    expect(lost[0]).toBeGreaterThan(2 * lost[1]!);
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
    expect([FLAME.range, FLAME.draw / GUN.draw, FLAME.damage]).toEqual([7, 0.5, 0]);
    expect([B.objects.workbench!.device!.recipes!.flame!.takes, B.structures.flame!.needs]).toEqual([{ steel: 30, component: 1, chemfuel: 20 }, 'refinery']);
  });

  it('has a shell soft in about two seconds, and it stays soft for a moment without fire', () => {
    const { t, ms: [m] } = range(mine, [[4, -2]], 'shelled', 1e6);
    const from = t.world.clock.tick;
    t.until(() => m!.heat >= softens.to, 20 * TICKS);
    expect((t.world.clock.tick - from) / TICKS).toBeGreaterThan(1.5);
    expect((t.world.clock.tick - from) / TICKS).toBeLessThan(3);
    m!.heat = most;
    t.step({ type: 'lever.set', down: false });
    t.run(TICKS);
    expect(hardYet(B, m!)).toBe(false);
    t.run(3 * TICKS);
    expect(shellNow(B, m!)).toBeLessThan(HARD.shell * (1 - softens.by / 2));
  });

  it('does less than a basic turret with the same power would, even with a crowd of 25 in its fire', () => {
    // One monster stands on a tile; 25 is what one time in a hundred stood in the cone in big raids (docs/OPEN_QUESTIONS.md, B3-R29).
    const spots: [number, number][] = [];
    for (let y = -2; y >= -6; y--) for (let x = 2; x <= 6; x++) spots.push([x, y]);
    const { t, ms } = range(mine, spots, 'shard', 1e6);
    t.step({ type: 'crew.stance', stance: 'inside' }); // no otter shoots
    t.run(5 * TICKS);
    const hot = ms.filter((m) => m.heat >= burns.from).length;
    expect(hot).toBeGreaterThan(15);
    const before = ms.reduce((sum, m) => sum + m.hp, 0);
    t.run(5 * TICKS);
    const each = (before - ms.reduce((sum, m) => sum + m.hp, 0)) / 5;
    expect(each).toBeCloseTo(hot * burns.damage, 3);
    expect((ms.length * burns.damage) / FLAME.draw).toBeLessThan(0.6 * (damageRate(GUN) / GUN.draw));
  });

  it('hardly hurts by itself: a bare monster that stands in the fire for a minute has most of its health left', () => {
    const { t, ms: [m] } = range(mine, [[4, -2]]);
    t.step({ type: 'crew.stance', stance: 'inside' });
    t.run(60 * TICKS);
    expect(m!.hp).toBeGreaterThan(0.8 * SHARD.hp);
  });

  it('the checks notice fire that takes more than burning may', () => {
    const { t, ms: [m] } = range(mine, [[4, -2]], 'shard', 1e6);
    t.run(TICKS);
    const mark = markBattle(t.b, t.world, t.config);
    expect(checkHeat(mark, [], t.world, t.config)).toEqual([]);
    m!.hp -= (2 * burns.damage) / TICKS;
    expect(checkHeat(mark, [], t.world, t.config).join()).toContain('nothing but fire');
  });

  it('turns to the nearest shell that is not soft yet, then to the nearest of all', () => {
    const { t, ms } = range(mine, [[4, -1], [4, -3], [4, -6]], 'shard', 1e6);
    const [bare, near, far] = ms as [Monster, Monster, Monster];
    near.def = far.def = 'shelled';
    const aims = (heats: [number, number]): number => {
      Object.assign(near, { heat: heats[0] });
      Object.assign(far, { heat: heats[1] });
      t.b.aiming = {};
      const [first] = eventsOf(t.run(Math.ceil(FLAME.shotSeconds * TICKS) + 1), 'flame');
      return ms.find((m) => m.x === first!.x && m.y === first!.y)!.id;
    };
    expect([aims([0, 0]), aims([most, 0]), aims([most, most])]).toEqual([near.id, far.id, bare.id]);
  });

  it('is worth to a basic turret what more of its fire gets through, and nothing without a shell or once that is soft', () => {
    const { ms: [m] } = range([], [[4, -3]], 'shelled');
    const more = getsThrough(B, HARD.shell * (1 - softens.by), GUN.penetration) - getsThrough(B, HARD.shell, GUN.penetration);
    expect(B.weapons[B.heat.opensFor]).toBe(GUN);
    expect(opens(B, m!)).toBeCloseTo(damageRate(GUN) * more, 9);
    expect(opens(B, { ...m!, heat: (softens.from + softens.to) / 2 })).toBeLessThan(opens(B, m!));
    expect([opens(B, { ...m!, heat: softens.to }), opens(B, { ...m!, def: 'shard' })]).toEqual([0, 0]);
  });

  it('heats all it sees in its cone, and nothing beside it, behind it or beyond its range', () => {
    const { t, ms } = range(mine, [[4, -2], [4, -3], [5, -3], [7, -1], [4, -FLAME.range - 1], [1, -1]], 'shard', 1e6);
    const events = t.run(TICKS);
    const [near, behind, beside, side, far, other] = ms.map((m) => m.heat > 0);
    expect([near, behind, beside]).toEqual([true, true, true]);
    expect([side, far, other]).toEqual([false, false, false]);
    const bursts = eventsOf(events, 'flame');
    expect(bursts.length).toBeGreaterThanOrEqual(Math.floor(1 / FLAME.shotSeconds) - 1);
    expect(bursts[0]).toMatchObject({ weapon: 'flame', shooter: t.at(4, 0), x: ms[0]!.x, y: ms[0]!.y });
    expect(eventsOf(events, 'shot')).toEqual([]);
  });

  it('burns only with the lever down and a monster in reach', () => {
    const away = range(mine, [[4, -FLAME.range - 1]], 'shard', 1e6);
    expect(eventsOf(away.t.run(2 * TICKS), 'flame')).toEqual([]);
    const { t } = range(mine, [[4, -2]], 'shard', 1e6);
    t.run(TICKS);
    t.step({ type: 'lever.set', down: false });
    expect(eventsOf(t.run(TICKS), 'flame')).toEqual([]);
  });

  it('reaches just the tiles that the screen shows as its field while it is placed', () => {
    const [cx, cy] = [8, 0];
    const { t, ms: [m] } = range([{ def: 'flame', x: cx, y: cy }], [[cx, cy - 1]], 'shard', 1e6);
    const field = new Map(coverage(readBattle(t.sim, t.world)!, 'flame', t.at(cx, cy)).map((c) => [c.tile, c.visible]));
    let shown = 0;
    for (let y = cy - FLAME.range - 1; y <= cy + FLAME.range + 1; y++) {
      for (let x = cx - FLAME.range - 1; x <= cx + FLAME.range + 1; x++) {
        // Only on the ground outside.
        if (x >= 0 && x <= 8 && y >= 0 && y <= 8) continue;
        Object.assign(m!, { x: t.b.deck.x + x, y: t.b.deck.y + y, toX: t.b.deck.x + x, toY: t.b.deck.y + y, heat: 0 });
        t.b.aiming = {};
        t.run(Math.ceil(FLAME.shotSeconds * TICKS) + 2);
        const sees = field.get(t.at(x, y)) === true;
        expect(m!.heat > 0, `${x}, ${y}`).toBe(sees);
        if (sees) shown++;
      }
    }
    expect(shown).toBeGreaterThan(FLAME.range ** 2);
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
    expect(battle.start.turrets.map((x) => x.def).sort()).toEqual(['flame', 'flame', 'turret', 'turret', 'turret', 'turret']);
  });
});

