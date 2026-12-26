/** Wounds and care (docs/design/body-rooms-care.md, 2 to 4, 10 to 15 and 20). */
import { describe, expect, it } from 'vitest';
import { battleConfig, COLUMNS, type BattleConfig, type Mark, type StartDef } from '../../config';
import { readBattle, type Battle } from './battle';
import { careLacks, holdsPost, recovery } from './care';
import { cureOver, moodReasons, workSpeed } from './needs';
import { bench, disarm, eventsOf, fell, free, HOUSE, putBuilding, putObject, setAll, stageRaid, type Bench } from './testHelpers';
import type { Otter } from './types';
import { healPerHour, hurtOtter, orderStop, painOf, stopTicks } from './wounds';

const B = battleConfig.battle;
const W = B.wounds;
const HOUR = B.time.hourSeconds * battleConfig.tickRate;
const board = (t: Bench): Battle => readBattle(t.sim, t.world) as Battle;
type Three = [Otter, Otter, Otter];

/** The house by day with a crew that is well and has nothing to do; every bed that is asked for. */
function house(beds: readonly (readonly [def: string, x: number, y: number])[] = [], start: Partial<StartDef> = {}, over: Partial<BattleConfig> = {}): Bench {
  const t = bench(1, { era: { ...B.era, on: false }, start: { ...HOUSE, hour: B.time.workFrom, crops: [], targets: {}, goods: {}, objects: HOUSE.objects.filter((o) => ['heart', 'gearRack', 'firingStep'].includes(o.def)), ...start }, ...over });
  for (const [def, x, y] of beds) putObject(t, def, x, y);
  setAll(t, { hunger: 100, rest: 100 });
  for (const o of t.b.otters) for (const c of COLUMNS) o.marks[c] = 'never';
  return t;
}
const crew = (t: Bench): Three => t.b.otters as Three;
/** Hits an otter as a monster would, between two ticks. */
function hit(t: Bench, o: Otter, damage: number): boolean {
  return hurtOtter(contextOf(t), o, damage);
}
/** The board with what a change needs beside it: events go nowhere, and dice come from the world. */
function contextOf(t: Bench): Battle {
  const g = board(t);
  return Object.assign(g, { tick: t.world.clock.tick, ctx: { world: t.world, state: t.world.state, emit: () => undefined, end: () => undefined, rng: () => dice } as never });
}
let roll = 0;
const dice = { range: (from: number, to: number): number => from + roll * (to - from) };
const bleed = (o: Otter, hp: number, bleeding: number): void => void Object.assign(o, { hp, bleeding });
const lay = (t: Bench, o: Otter, hp: number, bleeding = 0): void => {
  fell(t, o);
  bleed(o, hp, bleeding);
};
/** A raid that never arrives. */
function far(t: Bench): void {
  disarm(t);
  stageRaid(t, [[4, 40]], 1e6)[0]!.wake = 1e9;
}
const care = (t: Bench, marks: [Mark, Mark, Mark]): void => crew(t).forEach((o, i) => (o.marks.care = marks[i] as Mark));

describe('numbers of the design', () => {
  it('are pinned here and nowhere else', () => {
    expect([W.least, B.otter.hp, W.bleed, W.upFrom, W.floorPerHour, W.injuredAt, W.injuryOver]).toEqual([-100, 100, { perDamage: 0.016, most: 1.6 }, 30, 2, [30, 0], 80]);
    expect(W.stopSeconds).toEqual([4.5, 4.3, 4.1, 3.9, 3.7, 3.5, 3.3, 3, 2.8, 2.6, 2.4, 2.2, 2]);
    expect([B.objects.bed!.healPerHour, B.objects.hospital!.healPerHour, B.day.rooms.sickRoom!.patients!.healPerHour]).toEqual([8, 10, 16]);
    expect(Object.fromEntries(Object.entries(W.injuries).map(([id, x]) => [id, x.weight]))).toEqual({ leg: 1, arm: 1, ribs: 1, sight: 0.5, concussion: 0.5 });
    expect([W.injuries.leg!.walk, W.injuries.arm!.work, W.injuries.arm!.fireRate, W.injuries.ribs!.taken, W.injuries.ribs!.walk, W.injuries.sight!.hit, W.injuries.concussion!.mood]).toEqual([0.75, 0.85, 0.88, 1.2, 0.9, -0.15, -10]);
    expect([B.skills.care.own, B.skills.care.other]).toEqual([300, 400]);
  });
});

describe('hits and bleeding', () => {
  it('every hit adds to the bleeding, up to a limit, and what is lost by it in seconds is what the table says', () => {
    const t = house();
    const [o] = crew(t);
    for (let i = 1; i <= 12; i++) {
      hit(t, o, 5);
      expect(o.bleeding).toBeCloseTo(Math.min(W.bleed.most, 5 * i * W.bleed.perDamage), 9);
    }
    free(t, o);
    care(t, ['never', 'never', 'never']);
    // Nobody can come: the others are down as well but one, which has no way.
    bleed(o, 50, 0.8);
    o.swapping = 1e6;
    for (const x of crew(t).slice(1)) x.swapping = 1e6;
    t.until(() => o.down, t.seconds(50 / 0.8 + 1));
    expect(o.hp).toBeLessThanOrEqual(0);
  });

  it('goes on in one that is down, to the least health there is, and nothing heals meanwhile', () => {
    const t = house([['bed', 1, 1]]);
    const [o, ...rest] = crew(t);
    for (const x of rest) x.swapping = 1e6;
    lay(t, o, -90, W.bleed.most);
    t.run(t.seconds(10));
    expect([o.hp, o.bleeding]).toEqual([W.least, W.bleed.most]);
  });

  it('with broken ribs the next hit takes more', () => {
    const t = house();
    const [o] = crew(t);
    o.injury = 'ribs';
    hit(t, o, 10);
    expect(B.otter.hp - o.hp).toBeCloseTo(10 * W.injuries.ribs!.taken, 9);
  });

  it('wakes a sleeper, and lets the Medicine of the last helper be forgotten', () => {
    const t = house([['bed', 1, 1]]);
    const [o] = crew(t);
    Object.assign(o, { asleep: true, nursed: 6 });
    hit(t, o, 10);
    expect([o.asleep, o.nursed]).toEqual([false, 0]);
  });

  it('the end of a raid gives no health back', () => {
    const t = house();
    far(t);
    const [o] = crew(t);
    o.hp = 40;
    t.b.monsters.length = 0;
    t.step();
    expect(t.b.raid).toBeNull();
    expect(o.hp).toBe(40);
  });
});

describe('major injuries and pain', () => {
  it('come from a hit through 30 or through 0, one at a time, by weight', () => {
    const t = house();
    const [o] = crew(t);
    const after = (hp: number, damage: number, at: number): string => {
      Object.assign(o, { hp, injury: '', down: false, bleeding: 0 });
      roll = at;
      hit(t, o, damage);
      return o.injury;
    };
    expect([after(100, 60, 0), after(35, 4, 0), after(30, 10, 0)]).toEqual(['', '', '']);
    expect([after(35, 5, 0), after(35, 5, 0.3), after(35, 5, 0.6), after(35, 5, 0.8), after(35, 5, 0.99)]).toEqual(['leg', 'arm', 'ribs', 'sight', 'concussion']);
    expect(after(20, 20, 0)).toBe('leg');
    Object.assign(o, { hp: 35, injury: 'sight', down: false });
    hit(t, o, 10);
    expect(o.injury).toBe('sight');
  });

  it('are gone with health 80', () => {
    const t = house([['bed', 1, 1]]);
    const [o] = crew(t);
    Object.assign(o, { hp: W.injuryOver - 0.001, injury: 'leg', asleep: true, activity: 'cure', bed: t.b.objects.find((x) => x.def === 'bed')!.id });
    t.until(() => o.injury === '', HOUR);
    expect(o.hp).toBeGreaterThanOrEqual(W.injuryOver);
  });

  it('do what they say: slower work, lower mood', () => {
    const t = house();
    const [o] = crew(t);
    const g = board(t);
    const speed = workSpeed(g, o, '');
    o.injury = 'arm';
    expect(workSpeed(g, o, '')).toBeCloseTo(speed * W.injuries.arm!.work, 9);
    o.injury = 'concussion';
    expect(moodReasons(g, o)).toContainEqual({ id: 'concussion', mood: W.injuries.concussion!.mood, until: -1 });
    o.injury = '';
    const pain = [100, 75, 74, 51, 50, 26, 25, -10].map((hp) => painOf(g, Object.assign(o, { hp })));
    expect(pain).toEqual([0, 0, -3, -3, -6, -6, -10, -10]);
    expect(moodReasons(g, o)).toContainEqual({ id: 'pain', mood: -10, until: -1 });
  });

  it('a hurt leg makes slow', () => {
    const walk = (injury: string): number => {
      const t = house();
      far(t);
      const [o] = crew(t);
      Object.assign(o, { injury, hp: W.injuryOver / 2, outfit: 'gear', armed: true });
      t.step({ type: 'otter.move', otter: o.id, tile: t.at(5, 7) });
      const from = t.world.clock.tick;
      t.until(() => o.cost === 0 && t.at(5, 7) === o.y * t.world.state.map.width + o.x, HOUR);
      return t.world.clock.tick - from;
    };
    expect(walk('') / walk('leg')).toBeCloseTo(W.injuries.leg!.walk, 1);
  });
});

describe('getting up', () => {
  it('needs all four conditions', () => {
    const t = house();
    const [o, ...rest] = crew(t);
    for (const x of rest) x.swapping = 1e6;
    const up = (values: Partial<Otter>): boolean => {
      fell(t, o);
      Object.assign(o, { hp: W.upFrom, bleeding: 0, malnutrition: 0, exhaustion: 0, hunger: 100, rest: 100, ...values });
      t.step();
      return !o.down;
    };
    expect(up({})).toBe(true);
    expect([up({ hp: W.upFrom - 1 }), up({ bleeding: 0.1, hp: 60 }), up({ malnutrition: 0.71 }), up({ exhaustion: 0.51 })]).toEqual([false, false, false, false]);
    expect(recovery(board(t), Object.assign(o, { hp: -35, malnutrition: 0, exhaustion: 0 }))).toBeCloseTo(0.5, 9);
  });
});

describe('healing', () => {
  it('by where it lies, and in a hospital bed by the Medicine of whoever stopped the bleeding', () => {
    const t = house([['bed', 1, 1], ['hospital', 2, 1], ['hospital', 7, 6]]);
    for (const [x, y] of [[6, 5], [7, 5], [5, 6]] as const) putBuilding(t, 'wall', x, y);
    putBuilding(t, 'door', 5, 7);
    const [o] = crew(t);
    fell(t, o);
    const g = board(t);
    const at = (x: number, y: number, nursed = 0): number => healPerHour(g, Object.assign(o, { nursed, bed: t.b.objects.find((b) => b.tile === t.at(x, y))!.id }));
    expect([at(1, 1), at(1, 1, 10), at(2, 1), at(7, 6)]).toEqual([8, 8, 10, 16]);
    expect(at(2, 1, 10)).toBeCloseTo(13, 9);
    o.bed = -1;
    expect(healPerHour(g, o)).toBe(W.floorPerHour);
    o.down = false;
    expect(healPerHour(g, o)).toBe(0);
  });

  it('runs on the clock of the colony: not while a fight has it stopped', () => {
    const t = house();
    const [o] = crew(t);
    lay(t, o, -50);
    far(t);
    t.step({ type: 'lever.set', down: true });
    const was = o.hp;
    t.run(t.seconds(20));
    expect(o.hp).toBe(was);
  });

  it('rest cure lasts until the health is full', () => {
    const t = house([['bed', 1, 1]]);
    const [o] = crew(t);
    o.hp = 90;
    expect(cureOver(board(t), o)).toBe(false);
    t.step({ type: 'otter.activity', otter: o.id, activity: 'cure' });
    t.until(() => o.activity === 'normal', 3 * HOUR);
    expect(o.hp).toBe(B.otter.hp);
  });
});

describe('who stops a bleeding', () => {
  it('a helper, in the time its Medicine takes, and learns from it', () => {
    const t = house([['bed', 1, 1]]);
    const [o, helper] = crew(t);
    care(t, ['never', 'first', 'never']);
    helper.skills.medicine = { level: 5, xp: 0 };
    lay(t, o, -5, 1);
    t.until(() => helper.care?.kind === 'stop' && helper.care.left > 0, t.seconds(10));
    const from = t.world.clock.tick;
    const events = t.until(() => o.bleeding === 0, t.seconds(10));
    expect(Math.abs(t.world.clock.tick - from - stopTicks(board(t), helper))).toBeLessThanOrEqual(1);
    expect(eventsOf(events, 'otter.stopped')).toMatchObject([{ otter: o.id, by: helper.id }]);
    expect([o.nursed, helper.skills.medicine.xp]).toEqual([5, B.skills.care.other * HOUR]);
    // And then it is carried to the bed.
    t.until(() => o.bed >= 0 && !helper.care, t.seconds(20));
  });

  it('a sleeper is woken for one that is down, and not for one that stands', () => {
    const t = house([['bed', 1, 1], ['bed', 2, 1]], { hour: B.time.bed + 1 });
    const [o, helper, third] = crew(t);
    care(t, ['normal', 'first', 'never']);
    setAll(t, { rest: 40 });
    t.until(() => t.b.otters.every((x) => x.asleep), 2 * HOUR);
    lay(t, o, -5, 1);
    t.until(() => helper.care !== null, t.seconds(3));
    expect([helper.asleep, helper.care!.kind, third.asleep]).toEqual([false, 'stop', true]);
  });

  it('with nobody free it does it itself, at once, and does not go to work or bed before', () => {
    const t = house();
    const [o, a, b] = crew(t);
    a.swapping = b.swapping = 1e6;
    bleed(o, 60, 1);
    t.until(() => o.stopping > 0, B.otter.thinkTicks + 1);
    const at = [o.x, o.y];
    const events = t.until(() => o.bleeding === 0, stopTicks(board(t), o) + 1);
    expect(eventsOf(events, 'otter.stopped')).toMatchObject([{ otter: o.id, by: o.id }]);
    expect([o.x, o.y]).toEqual(at);
    expect(o.skills.medicine.xp).toBe(B.skills.care.own * HOUR);
  });

  it('one that stands and bleeds is helped by somebody who is free', () => {
    const t = house();
    const [o, helper] = crew(t);
    care(t, ['never', 'first', 'never']);
    bleed(o, 60, 1);
    t.until(() => helper.care?.kind === 'stop', B.otter.thinkTicks + 1);
    t.until(() => o.bleeding === 0, t.seconds(15));
    expect(o.stopping).toBe(0);
  });

  it('it comes before carrying and feeding, and those who bleed themselves are not sent', () => {
    const t = house([['bed', 1, 1], ['bed', 2, 1]]);
    const [o, p, helper] = crew(t);
    care(t, ['never', 'never', 'first']);
    lay(t, o, -5);
    lay(t, p, -5, 1);
    t.until(() => helper.care !== null, B.otter.thinkTicks + 1);
    expect(helper.care).toMatchObject({ kind: 'stop', patient: p.id });
    const u = house([['bed', 1, 1]]);
    const [q, hurt, well] = crew(u);
    care(u, ['never', 'first', 'never']);
    lay(u, q, -5, 1);
    bleed(hurt, 50, 0.5);
    u.until(() => well.care !== null, B.otter.thinkTicks + 1);
    expect([well.care!.patient, hurt.care]).toEqual([q.id, null]);
  });

  it('by the button at any time, also while it is at its post, where it does not shoot meanwhile', () => {
    const t = house();
    const [o] = crew(t);
    expect(orderStop(contextOf(t), o.id)).toBe('notBleeding');
    stageRaid(t, [[4, -3]], 1e6)[0]!.wake = 1e9;
    disarm(t);
    t.step({ type: 'lever.set', down: true });
    t.until(() => t.b.otters.every((x) => holdsPost(board(t), x) && x.cost === 0 && x.outfit === 'gear'), t.seconds(60));
    bleed(o, 60, 0.5);
    t.run(t.seconds(3));
    // Nobody leaves a post for it, and it goes on shooting.
    expect([o.stopping, o.bleeding, t.b.otters.some((x) => x.care)]).toEqual([0, 0.5, false]);
    const events = t.step({ type: 'otter.stop', otter: o.id });
    expect(t.reason({ type: 'otter.stop', otter: o.id })).toBe('unchanged');
    events.push(...t.until(() => o.bleeding === 0, t.seconds(5)));
    expect(eventsOf(events, 'shot').filter((e) => e.shooter === o.id)).toEqual([]);
  });

  it("by the player's order, to one that is at a post as well", () => {
    const t = house();
    const [o, helper] = crew(t);
    far(t);
    t.step({ type: 'lever.set', down: true });
    t.until(() => t.b.otters.every((x) => holdsPost(board(t), x) && x.cost === 0), t.seconds(60));
    bleed(o, 60, 0.5);
    t.step({ type: 'otter.help', otter: helper.id, patient: o.id });
    expect(helper.care).toMatchObject({ kind: 'stop', patient: o.id, ordered: true });
    t.until(() => o.bleeding === 0, t.seconds(20));
    t.until(() => holdsPost(board(t), helper), t.seconds(20));
    expect(t.reason({ type: 'otter.help', otter: helper.id, patient: o.id })).toBe('notDown');
  });

  it('while the clock stands still only bleeding is seen to, not carrying', () => {
    const t = house([['bed', 1, 1]]);
    const [o, a, b] = crew(t);
    care(t, ['never', 'first', 'normal']);
    // Without steps nobody has a post once it has fallen back.
    far(t);
    t.step({ type: 'lever.set', down: true }, { type: 'crew.stance', stance: 'inside' });
    t.until(() => [a, b].every((x) => x.outfit === 'gear' && x.cost === 0 && !holdsPost(board(t), x)), t.seconds(60));
    lay(t, o, -20, 1);
    t.until(() => o.bleeding === 0, t.seconds(20));
    t.run(t.seconds(5));
    expect([o.bed, a.care, b.care]).toEqual([-1, null, null]);
    t.b.monsters.length = 0;
    t.until(() => o.bed >= 0, t.seconds(30));
  });

  it('a helper that begins to bleed on its way sees to itself, and then to the other', () => {
    const t = house();
    const [o, helper, third] = crew(t);
    care(t, ['never', 'first', 'never']);
    lay(t, o, -20, 1);
    lay(t, third, -50);
    t.until(() => helper.care !== null, B.otter.thinkTicks + 1);
    // It would go down before it has stopped both, and that would be the end.
    bleed(helper, 9, 1.2);
    t.until(() => helper.bleeding === 0, t.seconds(W.stopSeconds[0]! + 1));
    t.until(() => o.bleeding === 0, t.seconds(20));
    expect([helper.down, t.world.over]).toEqual([false, null]);
  });

  it('urgent bleeding comes before a trip for fuel', () => {
    const t = house([['bed', 1, 1]], { fuel: 50 });
    const [o, helper, third] = crew(t);
    care(t, ['never', 'first', 'never']);
    helper.marks.hauling = 'first';
    lay(t, third, -50);
    lay(t, o, -5, W.bleed.most);
    t.step({ type: 'debug.goods', item: B.fuel.item, amount: 20 });
    t.step({ type: 'fuel.fill', on: true });
    t.until(() => helper.care !== null || helper.haul !== null, B.otter.thinkTicks + 1);
    expect(helper.care).toMatchObject({ kind: 'stop', patient: o.id });
  });

  it('one that is beaten down in its bed goes on lying in it', () => {
    const t = house([['bed', 1, 1]], { hour: B.time.bed + 1 });
    const [o] = crew(t);
    setAll(t, { rest: 40 });
    t.until(() => t.b.otters.some((x) => x.asleep && x.bed >= 0), 2 * HOUR);
    const sleeper = t.b.otters.find((x) => x.asleep && x.bed >= 0) ?? o;
    const { bed } = sleeper;
    bleed(sleeper, 5, 0);
    hit(t, sleeper, 10);
    expect([sleeper.down, sleeper.asleep, sleeper.bed]).toEqual([true, false, bed]);
  });

  it('one that dies away under a monster is let go of by it in the same tick', () => {
    const t = house();
    const [o] = crew(t);
    far(t);
    const [m] = t.b.monsters;
    Object.assign(m!, { x: o.x + 1, y: o.y, toX: o.x + 1, toY: o.y, inside: true, role: 'otter', target: o.id, due: 1e9 });
    t.sim.dropDerived(t.world);
    bleed(o, 0.001, 1);
    t.step();
    expect([o.down, m!.role]).toEqual([true, 'walk']);
  });

  it('the card of one that bleeds at its post says what to do', () => {
    const t = house();
    const [o, a, b] = crew(t);
    far(t);
    t.step({ type: 'lever.set', down: true });
    t.until(() => t.b.otters.every((x) => holdsPost(board(t), x) && x.cost === 0), t.seconds(60));
    bleed(o, 60, 0.5);
    lay(t, a, -20);
    lay(t, b, -20);
    expect(careLacks(board(t), o)).toEqual(['holds']);
  });

  it('nobody goes past monsters by itself, and the card says so', () => {
    const t = house();
    const [o] = crew(t);
    far(t);
    lay(t, o, -20, 1);
    const [m] = t.b.monsters;
    Object.assign(m!, { x: o.x + 1, y: o.y, toX: o.x + 1, toY: o.y, inside: true });
    t.sim.dropDerived(t.world);
    expect(careLacks(board(t), o)).toEqual(['monsters']);
  });

  it('whoever is hurt gives the gear back on the spot', () => {
    const t = house();
    const [o] = crew(t);
    Object.assign(o, { outfit: 'gear', injury: 'leg', hp: 50 });
    const at = [o.x, o.y];
    t.until(() => o.outfit === 'work', t.seconds(B.otter.swapSeconds + 1));
    expect([o.x, o.y]).toEqual(at);
  });

  it('one that goes down while it stops its own bleeding is at it no more', () => {
    const t = house();
    const [o, a, b] = crew(t);
    a.swapping = b.swapping = 1e6;
    bleed(o, 0.5, W.bleed.most);
    t.step({ type: 'otter.stop', otter: o.id });
    t.until(() => o.down, t.seconds(2));
    expect(o.stopping).toBe(0);
  });
});
