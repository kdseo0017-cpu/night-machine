/** Sight is remembered in two layers, the machine and the ground, so that driving does not make everybody look anew. What it says is what the plain rule says. */
import { describe, expect, it } from 'vitest';
import { battleConfig } from '../../config';
import { readBattle } from './battle';
import { gunEye, layGround, seen } from './derive';
import { seesTile } from './sight';
import { bench } from './testHelpers';

/** A number from 0 to 1 that looks like chance and is always the same. */
const hash2 = (tile: number, turn: number, k: number): number => ((Math.imul(tile * 31 + turn * 7 + k, 2654435761) >>> 8) % 10007) / 10007;
const { modules, seed } = { modules: [{ x: 9, y: 0, closed: true }], seed: 8 };

describe('who sees whom', () => {
  it('is the same as by the rule itself, with rocks that pass, walls that fall and furniture that comes', () => {
    const t = bench(seed, { start: { ...battleConfig.battle.start, modules } });
    const { d, b } = readBattle(t.sim, t.world)!;
    const { width: w, height: h } = d;
    const deck = Array.from({ length: w * h }, (_, i) => i).filter((i) => d.deck[i] === 1);
    const tiles = Array.from({ length: w * h }, (_, i) => i).filter((i) => Math.abs((i % w) - b.deck.x - 9) < 22 && Math.abs(Math.floor(i / w) - b.deck.y - 4) < 18);
    const viewers = [...[0, 4, 40, 85, 100, 130, 161].map((i) => deck[i]!), tiles[3]!];
    const guns = viewers.slice(0, 5).map((v) => ({ tile: v, eye: gunEye(d, battleConfig, 'autocannon', v) }));
    const answers = { yes: 0, no: 0 };
    const compare = (): void => {
      // A line runs along the wall that a gun touches; the rule for it is told in bigGuns.test.ts.
      const plain = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h && d.sight[y * w + x] === 1;
      for (const v of viewers) {
        for (const to of tiles) {
          const is = seesTile(plain, v % w, Math.floor(v / w), to % w, Math.floor(to / w));
          if (seen(d, v, to) !== is) throw new Error(`${v} -> ${to} should be ${is}`);
          answers[is ? 'yes' : 'no']++;
        }
      }
      for (const { eye } of guns) {
        const kept = tiles.map((to) => seen(d, eye, to));
        d.views.clear();
        d.hullViews.clear();
        expect(tiles.map((to) => seen(d, eye, to))).toEqual(kept);
      }
    };
    compare();
    for (let turn = 1; turn <= 12; turn++) {
      const many = turn % 3 === 0 ? 0.1 : 0.02;
      for (const to of tiles) if (d.deck[to] !== 1) d.sight[to] = hash2(to, turn, 1) < many ? 1 : 0;
      if (turn % 4 === 0) for (const at of deck) if (hash2(at, turn, 2) < 0.1) d.sight[at] = d.sight[at] === 1 ? 0 : 1;
      // A wall or two at a time, as in a battle: then what was seen elsewhere is kept.
      if (turn % 4 === 2) for (let i = 0; i < turn / 2; i++) d.sight[deck[Math.floor(hash2(i, turn, 3) * deck.length)]!]! ^= 1;
      d.sightStale = true;
      const was = d.hullStamp;
      compare();
      expect(d.hullStamp > was).toBe(turn % 2 === 0);
    }
    expect(Math.min(answers.yes, answers.no)).toBeGreaterThan(5000);
  });

  it('looks anew only where a wall fell near the way', () => {
    const t = bench(seed, { start: { ...battleConfig.battle.start, modules } });
    const { d, b } = readBattle(t.sim, t.world)!;
    const at = (x: number, y: number): number => (b.deck.y + y) * d.width + b.deck.x + x;
    const [viewer, near, far, wall] = [at(0, 4), at(8, 4), at(0, 8), at(6, 4)];
    for (const to of [near, far]) seen(d, viewer, to);
    // An answer nobody would give: it is still there afterwards only if nobody looked.
    const view = d.hullViews.get(viewer)!;
    const kept = view[far]! ^ 1;
    view[far] = kept;
    view[near]! ^= 1;
    const lie = view[near]! & 1;
    d.sight[wall]! ^= 1;
    d.sightStale = true;
    for (const to of [near, far]) seen(d, viewer, to);
    expect(view[far]! & 1).toBe(kept & 1);
    expect(view[near]! >> 1).toBe(d.hullStamp);
    d.sight[wall]! ^= 1;
    d.sightStale = true;
    seen(d, viewer, near);
    expect(view[near]! & 1).not.toBe(lie);
  });

  it('looks past the machine only once while it drives', () => {
    const t = bench(seed, { start: { ...battleConfig.battle.start, modules } });
    const { d, b } = readBattle(t.sim, t.world)!;
    seen(d, b.deck.y * d.width + b.deck.x, 5);
    const [hull, all] = [d.hullStamp, d.viewStamp];
    for (let i = 0; i < 30; i++) {
      b.travel.x++;
      layGround(d, b, t.config);
      seen(d, b.deck.y * d.width + b.deck.x, 5);
    }
    expect(d.hullStamp).toBe(hull);
    expect(d.viewStamp).toBeGreaterThan(all);
  });
});
