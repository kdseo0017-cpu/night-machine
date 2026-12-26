/**
 * What the rules remember from tick to tick, so that a great battle runs smoothly, is never anything but what they would find out
 * anew: a wall that falls, a crowd that moves on, a gun of any size. Whoever leaves out a reason to forget fails here.
 */
import { describe, expect, it } from 'vitest';
import { hashWorld } from '../../src/core';
import { readBattle } from '../../src/sim/battle/battle';
import { seen } from '../../src/sim/battle/derive';
import { seesTile } from '../../src/sim/battle/sight';
import type { GameCommand } from '../../src/sim/types';
import { great } from './scene';

/** Numbers from 0 to 1 that look like chance and are always the same. */
function chance(seed: number): () => number {
  let s = seed;
  return () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) >>> 8) / (1 << 24);
}
const FOUR = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

describe('what a great battle remembers', () => {
  it('who sees whom, asked now and then, by guns of every size, while walls fall and rocks pass', () => {
    const rnd = chance(12345);
    const { sim, world } = great({ base: 'four', monsters: 5, drives: false });
    const { d } = readBattle(sim, world)!;
    const { width: w, height: h, box } = d;
    const any = <T>(list: readonly T[]): T => list[Math.floor(rnd() * list.length)] as T;
    const all = Array.from({ length: w * h }, (_, i) => i);
    const deck = all.filter((t) => d.deck[t] === 1);
    const near = all.filter((t) => Math.abs((t % w) - box.x - box.w / 2) < box.w / 2 + 25 && Math.abs(Math.floor(t / w) - box.y - box.h / 2) < box.h / 2 + 20);
    const ways = [[1, 1, true], [2, 2, false], [2, 2, true], [3, 3, true], [1, 3, false], [4, 4, false]] as const;
    d.stands.splice(0, d.stands.length, ...ways.map(([gw, gh, overLine]) => ({ w: gw, h: gh, overLine })));
    /** The rule for `overLine` in its own words: the whole straight line of the outer wall through each tile that the gun touches. */
    const lines = (tile: number, gw: number, gh: number): Set<number> => {
      const out = new Set<number>();
      for (let i = 0; i < gw * gh; i++) {
        for (const [dx, dy] of [[0, 0], ...FOUR] as const) {
          const t = tile + Math.floor(i / gw) * w + (i % gw) + dy * w + dx;
          if (d.outer[t] !== 1) continue;
          out.add(t);
          for (const [ex, ey] of FOUR) for (let to = t + ey * w + ex; d.outer[to] === 1; to += ey * w + ex) out.add(to);
        }
      }
      return out;
    };
    const viewers = Array.from({ length: 28 }, (_, i) => {
      const tile = i % 7 === 0 ? any(near) : any(deck);
      const k = i % (ways.length + 1);
      return { tile, k, eye: k * w * h + tile };
    });
    const targets = Array.from({ length: 250 }, () => any(near));
    const answers = { yes: 0, no: 0 };
    for (let turn = 0; turn < 160; turn++) {
      if (turn % 10 === 0) {
        const many = [0, 0.01, 0.05, 0.2][(turn / 10) % 4] as number;
        for (const t of near) if (d.deck[t] !== 1) d.sight[t] = rnd() < many ? 1 : 0;
      }
      if (turn % 40 === 5) for (const t of deck) d.sight[t] = rnd() < 0.12 ? 1 : 0;
      for (let i = 0; i < 1 + (turn % 5); i++) d.sight[any(deck)]! ^= 1;
      const own = any(viewers).tile;
      if (turn % 3 === 0 && d.deck[own] === 1) d.sight[own]! ^= 1;
      // One end of the hull is torn off and comes back: then the line of the wall is another.
      if (turn % 50 === 30) {
        for (let x = 0; x < w; x++) d.outer[box.y * w + x] = turn % 100 === 30 ? 0 : d.deck[box.y * w + x]!;
        d.shape += '*';
      }
      d.sightStale = true;
      const over = viewers.map(({ tile, k }) => (k > 0 && ways[k - 1]![2] ? lines(tile, ways[k - 1]![0], ways[k - 1]![1]) : null));
      viewers.forEach(({ tile, k, eye }, i) => {
        const way = k > 0 ? ways[k - 1] : undefined;
        const blocks = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h && d.sight[y * w + x] === 1 && !over[i]?.has(y * w + x);
        for (const to of targets) {
          // Not everything is asked every time: so some answers get old.
          if (rnd() < 0.8) continue;
          const is = seesTile(blocks, tile % w, Math.floor(tile / w), to % w, Math.floor(to / w), way?.[0], way?.[1], way ? true : undefined);
          if (seen(d, eye, to) !== is) throw new Error(`turn ${turn}: ${way?.join('x') ?? 'one'} on ${tile} -> ${to} should be ${is}`);
          answers[is ? 'yes' : 'no']++;
        }
      });
    }
    expect(Math.min(answers.yes, answers.no)).toBeGreaterThan(10_000);
  });

  it.each([true, false])('a battle in which walls fall goes on the same when all of it is forgotten again and again (drives: %s)', (drives) => {
    const { sim, world: kept, orders } = great({ base: 'four', monsters: 200, drives });
    let anew = structuredClone(kept);
    const walls = Object.keys(kept.state.map.base).filter((_, i) => i % 5 === 0).map(Number);
    let shells = 0;
    const rnd = chance(7);
    /** What everybody on the deck sees now, as far as it is known, against the rule itself. */
    const look = (): void => {
      const { d } = readBattle(sim, kept)!;
      const { width: w, height: h, box } = d;
      const blocks = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h && d.sight[y * w + x] === 1;
      for (let i = 0; i < 400; i++) {
        const [x, y] = [box.x + Math.floor(rnd() * box.w), box.y + Math.floor(rnd() * box.h)];
        const [tx, ty] = [x + Math.floor(rnd() * 15) - 7, y + Math.floor(rnd() * 15) - 7];
        if (d.deck[y * w + x] === 1 && seen(d, y * w + x, ty * w + tx) !== seesTile(blocks, x, y, tx, ty)) throw new Error(`${x},${y} -> ${tx},${ty}`);
      }
    };
    for (let i = 0; i < 1100; i++) {
      const wreck: GameCommand[] = i >= 500 && i % 25 === 0 && walls.length > 0 ? [{ type: 'debug.wreck', tile: walls.shift() as number }] : [];
      const given = i === 0 ? orders : wreck;
      // A copy of a world knows nothing: all that is worked out from it is worked out anew.
      if (i >= 500 && i % 3 === 0) anew = structuredClone(anew);
      shells += sim.step(kept, given).events.filter((e) => e.type === 'shell.fired').length;
      sim.step(anew, given);
      if (i >= 500 && i % 25 < 2) look();
      if (i % 25 === 0 && hashWorld(anew) !== hashWorld(kept)) throw new Error(`the two differ by tick ${i}`);
    }
    expect(hashWorld(anew)).toBe(hashWorld(kept));
    expect(shells).toBeGreaterThan(0);
  });
});
