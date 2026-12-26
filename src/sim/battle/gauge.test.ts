/** Who would fire and who would lack the power (director 2026-12-25), and the bar that shows it. */
import { describe, expect, it } from 'vitest';
import { battleConfig } from '../../config';
import { hashWorld } from '../../core';
import { loneBar } from '../../ui/bits';
import { outlookShares } from '../../ui/shares';
import { readBattle, type Board } from './battle';
import { firingBefore, firingNow, plannedMounts, standing, type Outlook } from './outlook';
import { atOnce, turretDraw } from './power';
import { BARE, bench, disarm, putBuilding, stageRaid, type Bench } from './testHelpers';

const { block } = battleConfig.battle.power;
const { output } = battleConfig.battle.growth.tiers[0]!;
const BASIC = turretDraw(battleConfig, block);

const board = (t: Bench): Board => readBattle(t.sim, t.world)!;
/** The outlook before the north wall at deck column 4, with these turrets along that wall and no others. */
function ahead(t: Bench, ...defs: string[]): Outlook {
  const row = Object.fromEntries(defs.map((def, x) => [String(t.at(x, 0)), standing(def)]));
  return firingBefore(board(t), t.world.state, row, t.at(4, 0));
}
const firing = (o: Outlook, on: boolean): number[] => o.claims.filter((c) => c.on === on).map((c) => c.firing);
const sum = (list: number[]): number => list.reduce((a, b) => a + b, 0);
const many = (n: number, def = block): string[] => Array.from({ length: n }, () => def);

describe('who fires at monsters before a stretch of wall', () => {
  it('as many as the output carries beyond the standby of all; the others are left without', () => {
    const t = bench();
    for (const n of [1, 5, 7]) {
      const o = ahead(t, ...many(n));
      expect(o).toMatchObject({ output, standby: n * BASIC.standby });
      const fit = Math.min(n, Math.floor((output - o.standby) / BASIC.firing));
      expect([firing(o, true).length, firing(o, false).length]).toEqual([fit, n - fit]);
    }
  });

  it('each counts with what it really draws', () => {
    const o = ahead(bench(), 'turret', 'mortar', 'flame');
    const own = (def: string): number => turretDraw(battleConfig, def).firing;
    expect(o.claims.map((c) => c.firing).sort((a, b) => a - b)).toEqual(['flame', 'turret', 'mortar'].map(own).sort((a, b) => a - b));
  });

  it('a turret that cannot see that place has no part in it but its standby', () => {
    const t = bench();
    const far = firingBefore(board(t), t.world.state, { [t.at(4, 8)]: standing(block) }, t.at(4, 0));
    expect(far).toEqual({ output, standby: BASIC.standby, claims: [] });
  });

  it('where nothing can stand before the wall, the nearest place that can be struck counts', () => {
    const t = bench();
    const g = board(t);
    const places = g.d.outerPlaces.filter((p) => p.wall !== t.at(4, 0));
    expect(places.length).toBeLessThan(g.d.outerPlaces.length);
    const blocked = { ...g, d: { ...g.d, outerPlaces: places } };
    const o = firingBefore(blocked, t.world.state, { [t.at(4, 0)]: standing(block) }, t.at(4, 0));
    expect(o.claims).toHaveLength(1);
  });

  it('is what the raid then does: the same turrets have power in the first tick with such monsters', () => {
    const t = bench(1, BARE);
    disarm(t);
    const wall = t.at(4, 0);
    ['turret', 'mortar', 'turret', 'mortar', 'flame', 'turret', 'turret'].forEach((def, i) => putBuilding(t, def, i + 1, 0));
    const g = board(t);
    const o = firingBefore(g, t.world.state, plannedMounts(g), wall);
    expect(firing(o, false).length).toBeGreaterThan(0);
    // No room is left for the smallest of those without power.
    expect(output - o.standby - sum(firing(o, true))).toBeLessThan(Math.min(...firing(o, false)));
    const place = g.d.outerPlaces.find((p) => p.wall === wall)!;
    const { deck } = t.b;
    stageRaid(t, [place.tile, ...place.fan].map((k) => [(k % g.d.width) - deck.x, Math.floor(k / g.d.width) - deck.y]));
    t.step({ type: 'lever.set', down: true });
    expect(firingNow(board(t), t.world.state)).toEqual(o);
  });

  it('looking changes nothing in the world', () => {
    const t = bench();
    const was = hashWorld(t.world);
    ahead(t, ...many(7));
    plannedMounts(board(t));
    firingNow(board(t), t.world.state);
    expect(hashWorld(t.world)).toBe(was);
  });
});

describe('the turrets once all is built', () => {
  it('takes in plans and carried turrets, but for those that are named', () => {
    const t = bench();
    const g = board(t);
    const [from] = Object.keys(g.map.mount) as [string];
    const [to, fresh] = [t.at(4, 0), t.at(5, 0)];
    t.b.jobs.push({ kind: 'move', layer: 'mount', tile: to, from: Number(from), def: '' } as (typeof t.b.jobs)[number]);
    t.b.jobs.push({ kind: 'build', layer: 'mount', tile: fresh, from: -1, def: 'mortar' } as (typeof t.b.jobs)[number]);
    const all = plannedMounts(board(t));
    expect([all[from], all[String(to)]?.def, all[String(fresh)]?.def]).toEqual([undefined, g.map.mount[from]?.def, 'mortar']);
    expect(plannedMounts(board(t), (j) => j.tile === fresh)[String(fresh)]).toBeUndefined();
  });
});

describe('how many can fire at once', () => {
  const row = (...defs: string[]) => Object.fromEntries(defs.map((def, i) => [String(i), standing(def)]));
  const fit = (n: number): number => Math.min(n, Math.floor(Math.max(0, output - n * BASIC.standby) / BASIC.firing));

  it('all of one kind: what the output carries beyond the standby of all, so one more can make it fewer', () => {
    const list = Array.from({ length: 21 }, (_, n) => atOnce(battleConfig, output, row(...many(n))));
    expect(list).toEqual(list.map((_, n) => ({ can: fit(n), all: n })));
    expect(list.some((x, n) => n > 0 && x.can < list[n - 1]!.can)).toBe(true);
  });

  it('agrees with the turrets when all of them have a target', () => {
    const o = ahead(bench(), ...many(7));
    expect(o.claims).toHaveLength(7);
    expect(atOnce(battleConfig, output, row(...many(7))).can).toBe(firing(o, true).length);
  });

  it('of several kinds those that need the most come first, whatever the order they stand in; a wreck neither draws nor counts', () => {
    const kinds = ['turret', 'turret', 'mortar', 'turret', 'mortar', 'flame'];
    const careful = atOnce(battleConfig, output, row(...kinds));
    expect(atOnce(battleConfig, output, row(...[...kinds].reverse()))).toEqual(careful);
    expect(careful.can).toBeLessThanOrEqual(firing(ahead(bench(), ...kinds), true).length);
    expect(atOnce(battleConfig, output, { ...row(...kinds), 99: { ...standing('mortar'), wrecked: true } })).toEqual(careful);
  });
});

describe('the power bar', () => {
  /** So many turrets of a kind each: the first `on` fire, the next `off` lack the power, the rest have no target. */
  const bar = (turrets: readonly { def: string; on?: number; off?: number; idle?: number }[]) => {
    const kinds = turrets.flatMap(({ def, on = 0, off = 0, idle = 0 }) => [...many(on, def).map((d) => [d, true] as const), ...many(off, def).map((d) => [d, false] as const), ...many(idle, def).map((d) => [d, null] as const)]);
    const mounts = Object.fromEntries(kinds.map(([def], tile) => [String(tile), standing(def)]));
    const claims = kinds.flatMap(([def, on], tile) => (on === null ? [] : [{ tile, firing: turretDraw(battleConfig, def).firing, on }]));
    const standby = sum(kinds.map(([def]) => turretDraw(battleConfig, def).standby));
    return loneBar(outlookShares(battleConfig, { output, standby, claims }, mounts), 240);
  };
  const widths = (html: string): number[] => [...html.matchAll(/width:([\d.]+)%/g)].map((m) => Number(m[1]));
  const whole = (def: string): number => sum(Object.values(turretDraw(battleConfig, def)));

  it('one block for each turret, as long as what it draws, and red for those left without; no words', () => {
    const html = bar([{ def: block, on: 1, off: 1, idle: 1 }, { def: 'mortar', on: 1 }]);
    expect([html.split('<i ').length - 1, html.split('--past:100.00%').length - 1]).toEqual([4, 1]);
    // The kinds that draw the most come first.
    const [frame, mortar, basic, idle, off] = widths(html) as [number, number, number, number, number];
    expect(basic / frame).toBeCloseTo(whole(block) / output, 2);
    expect(idle / frame).toBeCloseTo(BASIC.standby / output, 2);
    expect(mortar / frame).toBeCloseTo(whole('mortar') / output, 2);
    expect(off).toBeCloseTo(basic, 1);
    expect(html.replace(/<[^>]*>/g, '')).toBe('');
  });

  it('what does not fit sticks out beyond the end, and nothing runs out of the picture', () => {
    for (const html of [bar([{ def: block, on: 4, off: 3 }]), bar([{ def: block, off: 20 }]), bar([{ def: 'mortar', idle: Math.ceil(output / turretDraw(battleConfig, 'mortar').standby) + 1 }])]) {
      const [frame = 0, ...rest] = widths(html);
      expect(sum(rest)).toBeGreaterThan(frame);
      expect(sum(rest)).toBeLessThanOrEqual(100.2);
    }
  });
});
