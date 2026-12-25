/** Fields of shale run dry, and each rig counts for itself (docs/DECISIONS.md, 2026-12-24, addendum 21). */
import { describe, expect, it } from 'vitest';
import { battleConfig, type BattleConfig } from '../../config';
import { loadWorld, saveWorld } from '../../core/serialize';
import { readBattle, type Board } from './battle';
import { deviceStatus, paceHere } from './devices';
import { groundBefore, onField, overField } from './rig';
import { fieldKey, fieldShare, fieldsOnMap, inField, leftInField, nearestField, richAt } from './terrain';
import { BARE, bench, HOUSE, objectOf, putObject, type Bench } from './testHelpers';

const B = battleConfig.battle;
const HOUR = B.time.hourSeconds * battleConfig.tickRate;
const RIG = B.objects.rig!.device!;
const HOLDS = B.growth.fieldHolds;
const board = (t: Bench): Board => readBattle(t.sim, t.world)!;

/** The house with its rig in the middle of a field, or so many tiles off. */
function onIt(over: Partial<BattleConfig> = {}, dx = 0, dy = 0): { t: Bench; key: string } {
  const t = bench(1, { ...BARE, era: { ...B.era, on: false }, start: { ...HOUSE, crops: [], hour: B.time.workFrom }, ...over });
  const { width, height } = t.world.state.map;
  const [f] = fieldsOnMap(B, 1, t.b, width, height);
  const [x, y] = [Math.floor(f!.midX / 2), Math.floor(f!.midY / 2)];
  const from = groundBefore(board(t), objectOf(t, 'rig'));
  t.b.travel.x += x - from.x + dx;
  t.b.travel.y += y - from.y + dy;
  t.sim.dropDerived(t.world);
  return { t, key: fieldKey(B, x, y) };
}
/** As if so much had been pumped out of a field before. */
function drain(t: Bench, key: string, n: number): void {
  t.b.land.pumped[key] = n;
  t.b.made.shale = (t.b.made.shale ?? 0) + n;
  t.b.used.shale = (t.b.used.shale ?? 0) + n;
  t.b.dug.shale = (t.b.dug.shale ?? 0) + n;
}

describe('the nearest field', () => {
  const nearest = (t: Bench): ReturnType<typeof nearestField> => nearestField(B, board(t).d.seed, t.b, board(t).d.box);
  const mid = (f: ReturnType<typeof nearestField>): [number, number] => [Math.floor(f!.midX / 2), Math.floor(f!.midY / 2)];

  it('is the one the machine stands on, and the next one once that is dry', () => {
    const { t, key } = onIt();
    expect(fieldKey(B, ...mid(nearest(t)))).toBe(key);
    drain(t, key, HOLDS - 1);
    expect(fieldKey(B, ...mid(nearest(t)))).toBe(key);
    drain(t, key, HOLDS);
    const next = nearest(t);
    expect(fieldKey(B, ...mid(next))).not.toBe(key);
    expect(richAt(B, board(t).d.seed, t.b, ...mid(next))).toBe(true);
  });

  it('is really the nearest of all around, wherever the machine is', () => {
    const { t } = onIt();
    const { square } = B.land.fields;
    for (const [x, y] of [[0, 0], [37, 61], [-444, 90], [1234, -777]] as const) {
      Object.assign(t.b.travel, { x, y });
      const { box, seed } = board(t).d;
      /** Tiles from the hull to the nearest tile of a field, looked for one by one. */
      const gap = (gx: number, gy: number): number => Math.hypot(Math.max(0, box.x + x - gx - 1, gx - box.x - x - box.w), Math.max(0, box.y + y - gy - 1, gy - box.y - y - box.h));
      let least = Number.POSITIVE_INFINITY;
      const all = fieldsOnMap(B, seed, t.b, 5 * square, 5 * square, { x: x + box.x - 2 * square, y: y + box.y - 2 * square });
      const f = nearest(t)!;
      let own = Number.POSITIVE_INFINITY;
      for (const q of all) for (let gy = (q.midY - q.h + 1) / 2; gy <= (q.midY + q.h) / 2; gy++) for (let gx = (q.midX - q.w + 1) / 2; gx <= (q.midX + q.w) / 2; gx++) {
        if (!inField(q, gx, gy)) continue;
        least = Math.min(least, gap(gx, gy));
        if (q.midX === f.midX && q.midY === f.midY) own = Math.min(own, gap(gx, gy));
      }
      // Its corners are round, the search takes it as an oblong: a tile or two.
      expect(own - least).toBeLessThan(4);
    }
  });
});

describe('a field of shale', () => {
  it('holds what was decided, and a rig over it is six times as fast, pinned here and nowhere else', () => {
    expect([HOLDS, RIG.perHour, RIG.perHour * RIG.fieldPace]).toEqual([480, 1, 6]);
  });

  it('loses what the rig over it brings up; the pace shows it, and so does the share that is left', () => {
    const { t, key } = onIt();
    const rig = objectOf(t, 'rig');
    expect(paceHere(board(t), RIG, 'shale', rig)).toBe(RIG.perHour * RIG.fieldPace);
    const before = t.b.made.shale ?? 0;
    t.run(3 * HOUR);
    const n = (t.b.made.shale ?? 0) - before;
    expect(Math.abs(n - 3 * RIG.perHour * RIG.fieldPace)).toBeLessThanOrEqual(1);
    expect(t.b.land.pumped).toEqual({ [key]: n });
    expect(leftInField(B, t.b, key)).toBe(HOLDS - n);
    const at = groundBefore(board(t), rig);
    expect(fieldShare(B, t.b, at.x, at.y)).toBe((HOLDS - n) / HOLDS);
  });

  it('is plain ground from the tick the last piece is out, and the piece that is begun keeps its progress', () => {
    const { t, key } = onIt();
    const rig = objectOf(t, 'rig');
    drain(t, key, HOLDS - 1);
    t.until(() => t.b.land.pumped[key] === HOLDS, HOUR);
    expect([onField(board(t)), paceHere(board(t), RIG, 'shale', rig)]).toEqual([false, RIG.perHour]);
    const before = t.b.made.shale!;
    t.run(3 * HOUR);
    expect(Math.abs(t.b.made.shale! - before - 3 * RIG.perHour)).toBeLessThanOrEqual(1);
    expect(t.b.land.pumped[key]).toBe(HOLDS);
    // A piece begun on the field when another rig takes the last one.
    delete t.b.land.pumped[key];
    t.until(() => rig.progress > 20_000, HOUR);
    const { progress } = rig;
    t.b.land.pumped[key] = HOLDS;
    t.step();
    expect(rig.progress).toBeGreaterThan(progress);
  });

  it('is shared by two rigs, gives exactly what it holds, and then both go on at the plain pace', () => {
    const { t, key } = onIt();
    const first = objectOf(t, 'rig');
    // Both on the north side, one on the core and one on the module beside it, over the same field.
    const { deck, joined, travel } = t.b;
    if (joined.length === 0) joined.push({ x: deck.x - deck.size, y: deck.y, closed: false });
    t.sim.dropDerived(t.world);
    putObject(t, 'rig', -2, 0);
    const second = t.b.objects.filter((o) => o.def === 'rig')[1]!;
    const was = groundBefore(board(t), first);
    first.tile = t.at(2, 0);
    t.sim.dropDerived(t.world);
    const at = groundBefore(board(t), first);
    travel.x += was.x - at.x;
    travel.y += was.y - at.y;
    t.sim.dropDerived(t.world);
    expect([first, second].map((o) => overField(board(t), o))).toEqual([true, true]);
    drain(t, key, HOLDS - 5);
    const from = t.b.dug.shale!;
    t.until(() => t.b.land.pumped[key] === HOLDS, 2 * HOUR);
    expect(t.b.dug.shale! - from).toBe(5);
    expect([first, second].map((o) => paceHere(board(t), RIG, 'shale', o))).toEqual([RIG.perHour, RIG.perHour]);
    t.run(3 * HOUR);
    expect(t.b.land.pumped[key]).toBe(HOLDS);
    expect(t.b.dug.shale! - from - 5).toBeLessThanOrEqual(6 * RIG.perHour + 2);
  });

  it('keeps its last piece while the rig is switched off', () => {
    const { t, key } = onIt();
    const rig = objectOf(t, 'rig');
    drain(t, key, HOLDS - 1);
    t.step({ type: 'device.power', object: rig.id, on: false });
    t.run(HOUR);
    expect([t.b.land.pumped[key], overField(board(t), rig)]).toEqual([HOLDS - 1, true]);
    t.step({ type: 'device.power', object: rig.id, on: true });
    t.until(() => t.b.land.pumped[key] === HOLDS, HOUR);
  });

  it('stays dry when the machine leaves and comes back, and in a saved game', () => {
    const { t, key } = onIt();
    drain(t, key, HOLDS);
    const { x, y } = t.b.travel;
    t.b.travel.x += 300;
    t.sim.dropDerived(t.world);
    t.step();
    Object.assign(t.b.travel, { x, y });
    t.sim.dropDerived(t.world);
    const again = loadWorld(saveWorld(t.world), t.config.version);
    expect(again.state.battle!.land.pumped).toEqual({ [key]: HOLDS });
    expect(onField(board(t))).toBe(false);
    expect(onField(readBattle(t.sim, again)!)).toBe(false);
  });

  it('counts only for the rig that hangs over it: the rest of the machine may lie on it in vain', () => {
    // The hull tile of the rig is over the field, the ground before it just past the end.
    const { t } = onIt();
    const g = board(t);
    const rig = objectOf(t, 'rig');
    let off = 0;
    while (overField(g, rig, off, 0)) off++;
    t.b.travel.x += off;
    t.sim.dropDerived(t.world);
    const at = groundBefore(board(t), rig);
    expect(richAt(B, 1, t.b, at.x - 1, at.y)).toBe(true);
    expect([overField(board(t), rig), onField(board(t))]).toEqual([false, false]);
    expect(paceHere(board(t), RIG, 'shale', rig)).toBe(RIG.perHour);
    // What the outline before driving says is what holds there.
    expect(overField(board(t), rig, -off, 0)).toBe(true);
  });

  it('nothing is counted on plain ground, nor while the rig rests', () => {
    const t = bench(1, { ...BARE, start: { ...HOUSE, crops: [] } });
    t.run(2 * HOUR);
    expect(t.b.land.pumped).toEqual({});
    const there = onIt();
    const rig = objectOf(there.t, 'rig');
    there.t.step({ type: 'device.power', object: rig.id, on: false });
    there.t.run(HOUR);
    expect([there.t.b.land.pumped, deviceStatus(board(there.t), rig)]).toEqual([{}, 'off']);
  });
});
