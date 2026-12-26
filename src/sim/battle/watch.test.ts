/** The invariants themselves: each case is a fault, or a false alarm, that they once got wrong. */
import { describe, expect, it } from 'vitest';
import { battleConfig } from '../../config';
import { readBattle } from './battle';
import { crowdTiles } from './derive';
import { StuckWatch, checkBattle, checkBattleStep, markBattle } from './invariants';
import { BARE, HOUSE, NO_RACKS, bench, objectOf, stageRaid } from './testHelpers';

const B = battleConfig.battle;

describe('the watch over repairs', () => {
  it('sees a dent nobody is to mend, whatever furniture is planned elsewhere', () => {
    const t = bench(1, NO_RACKS);
    t.step({ type: 'build.place', def: 'materialRack', tile: t.at(5, 6), turned: false });
    const dent = t.at(4, 0);
    t.b.damage[String(dent)] = 100;
    expect(checkBattle(t.world, t.config)).toContain(`nobody is to mend tile ${dent}`);
  });

  it('sees a fallen turret nobody is to raise', () => {
    const t = bench(1, NO_RACKS);
    const corner = t.at(0, 0);
    t.world.state.map.mount[String(corner)]!.wrecked = true;
    delete t.b.aiming[String(corner)];
    expect(checkBattle(t.world, t.config)).toContain(`nobody is to raise the turret at ${corner}`);
  });
});

describe('the watch over fuel', () => {
  /** An otter that takes the same single piece to the generator again and again. */
  const crumbs = (dark: boolean): string[] => {
    const t = bench(1, NO_RACKS);
    const heart = t.b.objects.find((o) => B.objects[o.def]?.fuelStore)!;
    const [o] = t.b.otters;
    const watch = new StuckWatch(t.config);
    t.b.era.dark = dark;
    const out: string[] = [];
    for (let i = 0; i < 12 * B.day.flutter.most; i++) {
      t.world.clock.tick++;
      o!.haul = i % 2 === 0 ? { item: B.fuel.item, amount: 1, picks: [], to: { at: 'object', id: heart.id } } : null;
      o!.job = i % 2 === 0 ? -1 : 77;
      out.push(...watch.check(t.world).filter((x) => x.includes('again and again')));
    }
    return out;
  };
  it('lets single pieces pass in the dark only', () => {
    expect(crumbs(true)).toEqual([]);
    expect(crumbs(false).length).toBeGreaterThan(0);
  });
});

describe('the watch over heaps', () => {
  it('knows that a tile may be filled and partly emptied in one tick', () => {
    const t = bench(1);
    const rack = objectOf(t, 'materialRack');
    const full = Math.floor(B.goods.floorVolume / B.items.stone!.volume);
    // Every floor tile is full but one, from which somebody is about to take the rest.
    const [a, c] = [t.at(5, 6), t.at(4, 6)];
    for (const o of t.b.objects) if (B.objects[o.def]?.rackVolume) o.accepts = [];
    for (let y = 1; y < 8; y++) for (let x = 1; x < 8; x++) if (t.at(x, y) !== rack.tile) t.b.stock[String(t.at(x, y))] = { stone: full };
    t.b.stock[String(a)] = { stone: full - 5 };
    const [o] = t.b.otters;
    o!.haul = { item: 'stone', amount: 5, picks: [{ from: { at: 'tile', id: a }, amount: 5 }], to: { at: 'job', id: 1 } };
    const mark = markBattle(t.b, t.world, t.config);
    // Five came down there and five on the full tile beside it; then the otter took its own.
    t.b.stock[String(c)] = { stone: full + 5 };
    o!.haul = null;
    const heaps = (m: typeof mark): string[] => checkBattleStep(m, t.world, t.config).filter((x) => x.includes('room elsewhere'));
    expect(heaps(mark)).toEqual([]);
    // With nobody taking anything it is a fault.
    expect(heaps({ ...mark, picked: {} })).toHaveLength(1);
  });
});

describe('the watch over crowds', () => {
  /** What it says about one that pushes for a while with this tile right in front of it. */
  const says = (onDeck: boolean, inside = false): string[] => {
    // Two rows further north than the first one, so that the first row of a crowd at its south wall reaches over the corner of that.
    const t = bench(1, { ...BARE, start: { ...HOUSE, modules: [{ x: -B.deck.size, y: -2, closed: true }] } });
    const { map } = t.world.state;
    const { width } = map;
    const { d } = readBattle(t.sim, t.world)!;
    // A place at the wall of one module whose crowd reaches over the corner of another, or over free ground alone.
    const spots = d.outerPlaces.flatMap((p) => {
      const back = p.tile - p.wall;
      const near = crowdTiles(B.push.rows.slice(0, 1), p.tile, p.wall, width, () => true);
      return near.filter((x) => (d.inside[x] === 1) === onDeck && (onDeck || d.outWalk[x] === 1) && d.outWalk[x + back] === 1).map((front) => ({ ...p, front, at: front + back }));
    });
    const spot = spots[0]!;
    if (onDeck) map.base[String(spot.front)]!.wrecked = true;
    const [striker, pusher] = stageRaid(t, [[0, -6], [1, -6]], 1e6);
    for (const [m, tile, role] of [[striker!, spot.tile, 'strike'], [pusher!, spot.at, 'push']] as const) Object.assign(m, { x: tile % width, y: Math.floor(tile / width), role, place: spot.id, inside });
    t.b.places.push({ id: spot.id, tile: spot.tile, wall: spot.wall, striker: striker!.id, pushers: [pusher!.id], due: 1e9 });
    const watch = new StuckWatch(t.config);
    const out: string[] = [];
    for (let i = 0; i < t.seconds(B.push.closeUpSeconds + 1); i++) {
      t.world.clock.tick++;
      out.push(...watch.check(t.world).filter((x) => x.includes('behind the free place')));
    }
    return out;
  };

  it('lets one outside stand behind a fallen wall of another module, which it does not step onto to push', () => {
    expect(says(true)).toEqual([]);
    expect(says(false).length).toBeGreaterThan(0);
    // One that goes in does step onto it.
    expect(says(true, true).length).toBeGreaterThan(0);
  });
});
