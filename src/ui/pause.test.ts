/** Orders while the game is paused: they take effect at once, and no time passes (docs/design/raids-screen.md, 1.7.2). */
import { describe, expect, it } from 'vitest';
import { checkClockOrder, hashWorld, replay } from '../core';
import { outerNeighbours } from '../sim/battle/derive';
import { checkBattle, checkBattleOrder } from '../sim/battle/invariants';
import type { Otter } from '../sim/battle/types';
import { eachStanding } from '../sim/battle/terrain';
import type { GameCommand, GameEvent } from '../sim/types';
import { parseRecord, parseSlot, Session } from './session';

/** A day on which the crew has work, stopped while several otters are between two tiles. */
function busy(start: 'beginning' | 'lastDay' = 'lastDay'): Session {
  const session = new Session({ seed: 11, start });
  session.send({ type: 'debug.goods', item: 'stone', amount: 200 });
  session.send({ type: 'debug.goods', item: 'steel', amount: 200 });
  const walking = (): number => session.world.state.battle!.otters.filter((o) => o.cost > 0).length;
  for (let i = 0; i < 6000 && (i < 300 || walking() < 2); i++) session.frame(1.3 / 30);
  expect(walking()).toBeGreaterThan(1);
  session.paused = true;
  return session;
}

const tileAt = (s: Session, x: number, y: number): number => {
  const { b, d } = s.board();
  return (b.deck.y + y) * d.width + b.deck.x + x;
};

/** Everything the player can order, as this base allows it. Later ones may build on what the earlier ones did. */
function orders(s: Session): { give: () => GameCommand; shows: () => boolean }[] {
  const { b, map, cfg, d } = s.board();
  const job = (test: (j: (typeof b.jobs)[number]) => boolean): boolean => s.board().b.jobs.some(test);
  const free = (n: number): number[] => {
    const out: number[] = [];
    for (let y = 1; y < b.deck.size - 1; y++) for (let x = 1; x < b.deck.size - 1; x++) {
      const t = tileAt(s, x, y);
      if (d.objectOn[t]! < 0 && !map.base[String(t)] && !b.otters.some((o) => o.y * d.width + o.x === t) && !job((j) => j.tile === t)) out.push(t);
    }
    return out.slice(0, n);
  };
  /** Free tiles with another free one beneath. */
  const roomy = (): number[] => {
    const all = free(999);
    return all.filter((t) => all.includes(t + d.width));
  };
  const [o, second] = b.otters;
  // A wall of the hull for a door, and a thing that can be taken down.
  const [walled] = Object.keys(map.base).map(Number).filter((t) => {
    const x = (t % d.width) - b.deck.x;
    const y = Math.floor(t / d.width) - b.deck.y;
    return d.outer[t] === 1 && !map.base[String(t)]!.wrecked && !map.mount[String(t)] && x > 2 && y === 0 && !job((j) => j.tile === t);
  });
  const inner = walled!;
  const bed = b.objects.find((x) => x.def === 'bed')!.tile;
  const rock = (): number => {
    const found: number[] = [];
    eachStanding(cfg, d.seed, b, d.width, d.height, (t) => {
      if (d.deck[t] !== 1) found.push(t);
    });
    const near = (t: number): number => Math.hypot((t % d.width) - b.deck.x - 6, Math.floor(t / d.width) - b.deck.y - 6);
    return found.sort((p, q) => near(p) - near(q))[0]!;
  };
  const drawn = b.objects.find((x) => (cfg.objects[x.def]?.device?.draw ?? 0) > 0);
  const [spare, ...line] = roomy().slice(0, 5);
  const gun = Number(Object.keys(map.mount)[0]);
  return [
    ...line.map((tile, i) => ({ give: (): GameCommand => ({ type: 'build.place', def: 'wall', tile, turned: false, more: i > 0 }), shows: () => job((j) => j.tile === tile && j.def === 'wall') })),
    { give: () => ({ type: 'build.place', def: 'door', tile: inner, turned: false }), shows: () => job((j) => j.tile === inner) },
    { give: () => ({ type: 'job.cancel', job: b.jobs.find((j) => j.tile === inner)!.id }), shows: () => !job((j) => j.tile === inner) },
    { give: () => ({ type: 'order.undo' }), shows: () => job((j) => j.tile === inner && j.def === 'door') },
    { give: () => ({ type: 'job.cancel', job: b.jobs.find((j) => j.tile === inner)!.id }), shows: () => !job((j) => j.tile === inner) },
    { give: () => ({ type: 'build.place', def: 'boundWall', tile: inner, turned: false }), shows: () => job((j) => j.tile === inner && j.def === 'boundWall') },
    { give: () => ({ type: 'job.cancel', job: b.jobs.find((j) => j.tile === inner)!.id }), shows: () => !job((j) => j.tile === inner) },
    { give: () => ({ type: 'demolish.order', tile: bed }), shows: () => job((j) => j.tile === bed && j.kind === 'demolish') },
    { give: () => ({ type: 'order.undo' }), shows: () => !job((j) => j.tile === bed) },
    { give: () => ({ type: 'object.move', object: b.objects.find((x) => x.tile === bed)!.id, tile: spare!, turned: false }), shows: () => job((j) => j.tile === spare) },
    { give: () => ({ type: 'mount.move', from: gun, to: inner }), shows: () => job((j) => j.tile === inner && j.layer === 'mount') },
    { give: () => ({ type: 'otter.mark', otter: o!.id, column: 'hauling', mark: 'never' }), shows: () => o!.marks.hauling === 'never' },
    { give: () => ({ type: 'otter.shift', otter: -1, shift: 'night' }), shows: () => b.otters.every((x) => x.shift === 'night') },
    { give: () => ({ type: 'otter.diet', otter: -1, diet: 'sparing' }), shows: () => b.otters.every((x) => x.diet === 'sparing') },
    { give: () => ({ type: 'otter.activity', otter: second!.id, activity: 'overwork' }), shows: () => second!.activity === 'overwork' },
    { give: () => ({ type: 'target.set', item: 'simpleMeal', amount: 17, noLimit: false }), shows: () => b.targets.simpleMeal?.amount === 17 },
    { give: () => ({ type: 'crop.limit', def: 'mushroom', amount: 23 }), shows: () => b.cropLimits.mushroom === 23 },
    { give: () => ({ type: 'device.power', object: drawn!.id, on: !drawn!.on }), shows: () => drawn!.on === false },
    { give: () => ({ type: 'dig.mark', tiles: [rock()], on: true }), shows: () => Object.keys(b.land.marked).length > 0 },
    { give: () => ({ type: 'rebuild.set', on: false }), shows: () => !b.rebuild },
    { give: () => ({ type: 'rebuild.set', on: true }), shows: () => b.rebuild },
    { give: () => ({ type: 'otter.arm', otter: o!.id, on: true }), shows: () => o!.armed },
    { give: () => ({ type: 'otter.move', otter: o!.id, tile: free(9).at(-1)! }), shows: () => o!.order >= 0 },
    { give: () => ({ type: 'debug.raid', count: 6 }), shows: () => b.raid !== null },
    { give: () => ({ type: 'lever.set', down: true }), shows: () => b.leverDown },
    { give: () => ({ type: 'crew.stance', stance: 'inside' }), shows: () => b.stance === 'inside' },
    { give: () => ({ type: 'debug.wreck', tile: Object.keys(map.base).map(Number).find((t) => d.outer[t] === 1)! }), shows: () => Object.values(map.base).some((x) => x.wrecked) },
    { give: () => ({ type: 'lever.set', down: false }), shows: () => !b.leverDown && job((j) => j.kind === 'repair') },
  ];
}

describe('orders while the game is paused', () => {
  it('take effect at once and move nobody', () => {
    const s = busy();
    const { b } = s.board();
    const clock = { ...s.world.clock };
    const seen = (): string => JSON.stringify([b.otters.map((o) => s.spot('otter', o.id)), s.tickNow, s.ground]);
    const before = seen();
    const all = orders(s);
    for (const { give, shows } of all) {
      const command = give();
      s.send(command);
      let events: GameEvent[] = [];
      expect(checkBattleOrder(s.world, () => (events = s.frame(1 / 60)))).toEqual([]);
      expect([command, events.filter((e) => e.type === 'command.rejected'), shows()]).toEqual([command, [], true]);
      expect(checkBattle(s.world, s.sim.config, false)).toEqual([]);
      // What an order says is said once.
      expect(s.frame(1 / 60)).toEqual([]);
    }
    expect(all.length).toBeGreaterThan(20);
    expect(checkClockOrder(clock, s.world.clock)).toEqual([]);
    expect(seen()).toBe(before);
    // Those of a raid that was called stand where they set out from.
    expect(b.monsters.map((m) => s.spot('monster', m.id))).toEqual(b.monsters.map(({ x, y }) => ({ x, y })));
  });

  it('drive the machine only when the game goes on', () => {
    const s = busy();
    s.send({ type: 'travel.steer', dx: 1, dy: 0 });
    expect(checkBattleOrder(s.world, () => s.frame(1 / 60))).toEqual([]);
    expect(s.board().b.travel.way).not.toBeNull();
    s.send({ type: 'travel.set', moving: false });
    s.frame(1 / 60);
    expect(s.board().b.travel.way).toBeNull();
    // Something to fetch, and room for it.
    s.board().b.objects.find((o) => s.board().cfg.objects[o.def]?.fuelStore)!.holds = {};
    s.send({ type: 'debug.goods', item: s.board().cfg.fuel.item, amount: 20 });
    s.send({ type: 'fuel.fill', on: true });
    s.frame(1 / 60);
    expect(s.board().b.fuel.ordered).toBe(true);
  });

  it('lead to the same world as in a replay, and in a save made in the middle of them', () => {
    const s = busy();
    const all = orders(s);
    const give = (part: typeof all): void => {
      for (const x of part) {
        s.send(x.give());
        s.frame(1 / 60);
      }
    };
    give(all.slice(0, 12));
    const slot = parseSlot(JSON.stringify(s.slot()))!;
    const record = parseRecord(JSON.stringify(s.record()))!;
    const loaded = new Session(slot);
    loaded.paused = true;
    expect(hashWorld(loaded.world)).toBe(hashWorld(s.world));
    // A record that ends in the pause: replayed, watched, and skipped through.
    expect(hashWorld(replay(s.sim, record))).toBe(record.endHash);
    const watch = new Session(record);
    for (let i = 0; i < 20_000 && !watch.ended; i++) watch.frame(0.1);
    expect(hashWorld(watch.world)).toBe(record.endHash);
    const skipped = new Session(record);
    skipped.skipToNextRaid();
    expect(hashWorld(skipped.world)).toBe(record.endHash);
    // The save is an earlier moment of this run, before and after more orders in the same pause; those are not in it.
    expect(s.cameFrom(slot)).toBe(true);
    const more: GameCommand[] = [{ type: 'crop.limit', def: 'mushroom', amount: 31 }, { type: 'otter.diet', otter: -1, diet: 'normal' }];
    for (const run of [s, loaded]) {
      for (const c of more) {
        run.send(c);
        run.frame(1 / 60);
      }
    }
    expect(s.cameFrom(slot)).toBe(true);
    expect(new Session(slot).cameFrom(s.slot())).toBe(false);
    // Both go on, and an order comes in the very tick that the pause was in.
    for (const run of [s, loaded]) {
      run.send({ type: 'otter.shift', otter: -1, shift: 'day' });
      run.paused = false;
      while (run.world.clock.tick < record.endTick + 900) run.frame(1 / 30);
    }
    expect(hashWorld(loaded.world)).toBe(hashWorld(s.world));
    expect(s.cameFrom(slot)).toBe(true);
    for (const run of [s, loaded]) expect(hashWorld(replay(run.sim, run.record()))).toBe(hashWorld(s.world));
    expect(loaded.record().entries).toEqual(s.record().entries);
    expect(s.record().entries.filter((e) => e.tick === record.endTick)).toHaveLength(1);
  });
});

describe('the shockwave launcher while the game is paused', () => {
  it('is let off with the first tick, over the wall that was named last', () => {
    const s = new Session({ seed: 11, start: 'lastDay' });
    const idle = (): Otter | undefined => s.board().b.otters.find((x) => !x.carry && !x.haul && x.job < 0 && x.device < 0 && x.plot < 0 && !x.dig && !x.care);
    do s.frame(1 / 30);
    while (!idle() && s.world.clock.tick < 1e5);
    s.paused = true;
    const { b, d, cfg } = s.board();
    const step = b.objects.find((o) => cfg.objects[o.def]?.firingStep && outerNeighbours(d, o.tile).length > 0)!;
    const walls = outerNeighbours(d, step.tile);
    const o = idle()!;
    const [x, y] = [step.tile % d.width, Math.floor(step.tile / d.width)];
    Object.assign(o, { armed: true, outfit: 'gear', swapping: 0, x, y, toX: x, toY: y, cost: 0, progress: 0, order: step.tile, post: -1, idle: null, charge: cfg.shock.charge });
    b.made[cfg.shock.charge] = (b.made[cfg.shock.charge] ?? 0) + 1;
    for (const wall of [walls[0]!, walls.at(-1)!]) {
      s.send({ type: 'otter.shock', otter: o.id, wall });
      expect(checkBattleOrder(s.world, () => expect(s.frame(1 / 60)).toEqual([]))).toEqual([]);
      expect([o.fires, o.charge]).toEqual([wall, cfg.shock.charge]);
      expect(checkBattle(s.world, s.sim.config, false)).toEqual([]);
    }
    s.paused = false;
    const shots: GameEvent[] = [];
    while (shots.length === 0 && s.world.clock.tick < 1e5) shots.push(...s.frame(1 / 30).filter((e) => e.type === 'shock'));
    expect(shots).toMatchObject([{ otter: o.id, wall: walls.at(-1) }]);
    expect([o.fires, o.charge]).toEqual([-1, '']);
  });
});
