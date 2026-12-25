/** Monsters outside go for what breaks sooner close by [director 2026-12-25, for testing]. */
import { describe, expect, it } from 'vitest';
import { battleConfig } from '../../config';
import { hashWorld, loadWorld, saveWorld } from '../../core/serialize';
import { crowdTiles } from './derive';
import { CORNERS, bench, eventsOf, putBuilding, stageRaid, type Bench } from './testHelpers';

const B = battleConfig.battle;
const NEAR = B.weakSpots.tiles;
/** The last tile of a side: from the place before the first one it is as far as a monster looks. */
const LAST = B.deck.size - 1;

/** A closed house, all its walls alike, with no door and no turret on them. */
const house = (weakSpots = B.weakSpots, more = {}): Bench => bench(1, { start: { ...CORNERS, turrets: [] }, weakSpots, ...more });

/** Another wall on a tile. */
function wall(t: Bench, def: string, x: number, y: number): void {
  t.world.state.map.base[String(t.at(x, y))]!.def = def;
  t.world.state.map.rev++;
  t.sim.dropDerived(t.world);
}

/** Cuts a door into a wall. */
function door(t: Bench, x: number, y: number): void {
  delete t.world.state.map.base[String(t.at(x, y))];
  putBuilding(t, 'door', x, y);
}

/** The wall that the first strike hits, for a monster that starts right before the wall at `x` of the upper side. */
function firstStruck(t: Bench, x: number): number {
  stageRaid(t, [[x, -1]]);
  let struck = -1;
  t.until(() => {
    struck = eventsOf(t.step(), 'wall.struck')[0]?.tile ?? -1;
    return struck >= 0;
  }, t.seconds(20));
  return struck;
}

describe('a weak spot close by', () => {
  it('reaches as far as a side is long', () => {
    expect(LAST).toBe(NEAR);
  });

  it('draws them: a door as far away as they look, but none a tile further', () => {
    for (const [tiles, drawn] of [[NEAR, true], [NEAR - 1, false]] as const) {
      const t = house({ tiles });
      door(t, LAST, 0);
      expect(firstStruck(t, 0)).toBe(drawn ? t.at(LAST, 0) : t.at(0, 0));
    }
    // It is the way that counts, around the corner.
    const t = house();
    door(t, LAST, 1);
    expect(firstStruck(t, 0)).toBe(t.at(0, 0));
    const near = house();
    door(near, LAST, 1);
    expect(firstStruck(near, LAST - 1)).toBe(near.at(LAST, 1));
  });

  it('is a wall of a lower step among better ones as well, or one that is cracked; the weakest of them', () => {
    const t = house();
    for (let i = 0; i <= LAST; i++) for (const [x, y] of [[i, 0], [i, LAST], [0, i], [LAST, i]] as const) if (x !== 5 || y !== 0) wall(t, 'boundWall', x, y);
    expect(firstStruck(t, 1)).toBe(t.at(5, 0));
    const cracked = house();
    cracked.b.damage[String(cracked.at(6, 0))] = 100;
    cracked.b.damage[String(cracked.at(3, 0))] = 50;
    expect(firstStruck(cracked, 2)).toBe(cracked.at(6, 0));
    // It is walking and breaking together: a scratch is not worth the way.
    const scratch = house();
    const { speed, wallDamage, strikeSeconds } = B.monsters[B.raids.monster]!;
    scratch.b.damage[String(scratch.at(7, 0))] = (5 / speed) * (wallDamage / strikeSeconds) * 0.8;
    expect(firstStruck(scratch, 2)).toBe(scratch.at(2, 0));
  });

  it('with walls all alike leaves everything as it is', () => {
    const before = (tiles: number): unknown => {
      const t = house({ tiles });
      stageRaid(t, Array.from({ length: 30 }, (_, i) => [i % 11, -5 - Math.floor(i / 11)] as [number, number]));
      t.until(() => t.b.monsters.filter((m) => m.role === 'strike').length > 4, t.seconds(20));
      return t.b.monsters.map((m) => [m.id, m.x, m.y, m.role, m.place]);
    };
    expect(before(NEAR)).toEqual(before(0));
  });

  it('takes as many as have room there, and the others spread to what is next best', () => {
    // Nothing breaks while it is watched.
    const monsters = { ...B.monsters, [B.raids.monster]: { ...B.monsters[B.raids.monster]!, wallDamage: 0.01 } };
    const t = house(B.weakSpots, { monsters });
    door(t, 4, 0);
    stageRaid(t, Array.from({ length: 40 }, (_, i) => [i % 10, -4 - Math.floor(i / 10)] as [number, number]));
    t.run(t.seconds(25));
    const at = t.b.places.find((p) => p.wall === t.at(4, 0))!;
    // Its crowd is full, or what is left of its room is taken by those next door.
    const { width } = t.world.state.map;
    const stand = new Set(t.b.monsters.map((m) => m.y * width + m.x));
    expect(crowdTiles(B.push.rows, at.tile, at.wall, width, (x) => !stand.has(x))).toEqual([]);
    expect(at.pushers.length).toBeGreaterThan(B.push.rows[0]!);
    expect(t.b.places.length).toBeGreaterThan(3);
    expect(t.b.monsters.filter((m) => m.role === 'walk')).toEqual([]);
  });

  it('leaves the crowds as they are: with nothing better close by, one joins the smallest crowd of its tile, not the one at the weaker wall', () => {
    const t = house({ tiles: 0 });
    // Two that strike, one of them with a pusher; the tile behind them is in both crowds.
    const [a, b, c, d] = stageRaid(t, [[3, -1], [4, -1], [4, -2], [3, -2]]);
    const places = [[a!, 3], [b!, 4]] as const;
    t.b.places = places.map(([m, x]) => ({ id: `${t.at(x, -1)}:${t.at(x, 0)}`, tile: t.at(x, -1), wall: t.at(x, 0), striker: m.id, pushers: [], due: 1e9 }));
    for (const [i, [m]] of places.entries()) Object.assign(m, { role: 'strike', place: t.b.places[i]!.id });
    Object.assign(c!, { role: 'push', place: t.b.places[1]!.id, slot: 0 });
    t.b.places[1]!.pushers.push(c!.id);
    t.b.damage[String(t.at(4, 0))] = 100;
    t.sim.dropDerived(t.world);
    t.step();
    expect([d!.role, d!.place]).toEqual(['push', t.b.places[0]!.id]);
  });

  it('does not draw away one that strikes, only one that has lost its place', () => {
    const t = house();
    const [m] = stageRaid(t, [[2, -1]]);
    t.run(t.seconds(2));
    t.b.damage[String(t.at(6, 0))] = 300;
    t.run(t.seconds(3));
    expect(t.b.places.map((p) => p.wall)).toEqual([t.at(2, 0)]);
    m!.role = 'walk';
    m!.place = '';
    t.b.places = [];
    t.sim.dropDerived(t.world);
    t.run(t.seconds(3));
    expect(t.b.places.map((p) => p.wall)).toEqual([t.at(6, 0)]);
  });

  it('is looked for again when others were quicker, and a game saved on the way there goes on the same', () => {
    const t = house();
    door(t, LAST, 0);
    stageRaid(t, Array.from({ length: 24 }, (_, i) => [i % 3, -1 - Math.floor(i / 3)] as [number, number]));
    t.until(() => t.b.monsters.some((m) => m.aim >= 0), t.seconds(5));
    const loaded = loadWorld(saveWorld(t.world), t.config.version);
    const struck = new Set<number>();
    for (let i = 0; i < t.seconds(20); i++) {
      for (const e of eventsOf(t.step(), 'wall.struck')) struck.add(e.tile);
      t.sim.step(loaded, []);
    }
    expect(hashWorld(loaded)).toBe(hashWorld(t.world));
    expect(struck).toContain(t.at(LAST, 0));
    expect(struck.size).toBeGreaterThan(2);
  });
});
