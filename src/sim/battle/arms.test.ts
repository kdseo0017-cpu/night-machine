/** The otters' choice between a rifle and a flamethrower, the swap at the rack, and where one with fire stands. */
import { describe, expect, it } from 'vitest';
import { battleConfig, type StartDef } from '../../config';
import { hashWorld } from '../../core';
import { loadWorld, saveWorld } from '../../core/serialize';
import { chosenWeapon, heldWeapon } from './arms';
import { bench, eventsOf, HOUSE, stageRaid, type Bench } from './testHelpers';
import type { Monster, Otter } from './types';

const B = battleConfig.battle;
const TICKS = battleConfig.tickRate;
const [RIFLE, FIRE] = B.otter.weapons as [string, string];
const FLAME = B.weapons[FIRE]!;
const SWAP = Math.round(B.otter.swapSeconds * TICKS);

/** The house without turrets and doors: only its otters fight. */
const HOME: StartDef = { ...HOUSE, doors: [], turrets: [] };
const home = (seed = 1): Bench => bench(seed, { start: HOME });

/** A raid with monsters that stand where they are put, and the lever down; everybody has changed and stands where it wants to. */
function fight(t: Bench, spots: [number, number][], hp = 1e6, def = 'shard'): Monster[] {
  const ms = stageRaid(t, spots, hp, def);
  for (const m of ms) m.wake = 1e9;
  if (!t.b.leverDown) t.step({ type: 'lever.set', down: true });
  t.until(() => t.b.otters.every((o) => o.outfit === 'gear' && o.swapping === 0 && o.cost === 0 && o.post >= 0), 60 * TICKS);
  return ms;
}
const choose = (t: Bench, o: Otter, weapon: string): unknown => t.step({ type: 'otter.weapon', otter: o.id, weapon });
/** Sends one to a tile of the deck and waits until it is there. */
function send(t: Bench, o: Otter, x: number, y: number): void {
  t.step({ type: 'otter.move', otter: o.id, tile: t.at(x, y) });
  t.until(() => o.y * t.world.state.map.width + o.x === t.at(x, y) && o.cost === 0, 30 * TICKS);
}

describe('the choice', () => {
  it('is a rifle for everybody until the player says otherwise, and is refused when it makes no sense', () => {
    const t = home();
    const [o] = t.b.otters as [Otter];
    expect(t.b.otters.map((x) => chosenWeapon(B, x))).toEqual(t.b.otters.map(() => RIFLE));
    expect(RIFLE).toBe(B.otter.weapon);
    expect(t.reason({ type: 'otter.weapon', otter: 999, weapon: FIRE })).toBe('noOtter');
    expect(t.reason({ type: 'otter.weapon', otter: o.id, weapon: 'turret' })).toBe('unknownWeapon');
    expect(t.reason({ type: 'otter.weapon', otter: o.id, weapon: RIFLE })).toBe('unchanged');
    expect(t.reason({ type: 'otter.weapon', otter: o.id, weapon: 7 } as never)).toBe('badPayload');
    choose(t, o, FIRE);
    expect(chosenWeapon(B, o)).toBe(FIRE);
    // Back to the ordinary one, and nothing of it is left in the state.
    choose(t, o, RIFLE);
    expect('weapon' in o || 'holds' in o).toBe(false);
  });

  it('costs nothing in work clothes: the weapon comes with the gear, and goes with it', () => {
    const t = home();
    const [o, other] = t.b.otters as [Otter, Otter];
    choose(t, o, FIRE);
    expect([o.outfit, o.swapping, heldWeapon(B, o)]).toEqual(['work', 0, RIFLE]);
    fight(t, [[4, -30]]);
    expect([heldWeapon(B, o), heldWeapon(B, other)]).toEqual([FIRE, RIFLE]);
    t.b.monsters.length = 0;
    t.step();
    t.step({ type: 'lever.set', down: false });
    t.until(() => o.outfit === 'work', 60 * TICKS);
    expect([chosenWeapon(B, o), 'holds' in o]).toEqual([FIRE, false]);
  });

  it('sends one in gear to the rack in the middle of a raid, for the time of a swap, and back to its place', () => {
    const t = home();
    const [o] = t.b.otters as [Otter];
    fight(t, [[4, -30]]);
    send(t, o, 4, 1);
    choose(t, o, FIRE);
    let changing = 0;
    t.until(() => {
      changing += o.swapping > 0 ? 1 : 0;
      expect(o.outfit).toBe('gear');
      return heldWeapon(B, o) === FIRE;
    }, 60 * TICKS);
    expect(changing).toBe(SWAP);
    t.until(() => o.cost === 0 && o.y * t.world.state.map.width + o.x === t.at(4, 1), 30 * TICKS);
  });

  it('is taken back on the way or in the middle of the swap without a price, and an order does not begin it anew', () => {
    const t = home();
    const [o] = t.b.otters as [Otter];
    fight(t, [[4, -30]]);
    choose(t, o, FIRE);
    t.until(() => o.swapping > 0, 30 * TICKS);
    t.run(10);
    const left = o.swapping;
    t.step({ type: 'otter.move', otter: o.id, tile: t.at(7, 4) });
    expect(o.swapping).toBeLessThan(left);
    choose(t, o, RIFLE);
    expect([o.swapping, heldWeapon(B, o), o.outfit]).toEqual([0, RIFLE, 'gear']);
    t.until(() => o.cost === 0 && o.y * t.world.state.map.width + o.x === t.at(7, 4), 30 * TICKS);
  });

  it('leaves an otter fighting with what it has while no rack can be reached', () => {
    const t = home();
    const [o] = t.b.otters as [Otter];
    const [m] = fight(t, [[4, -2]]);
    send(t, o, 4, 1);
    t.b.objects = t.b.objects.filter((x) => !B.objects[x.def]!.gearRack);
    t.b.objectsRev++;
    choose(t, o, FIRE);
    const shots = eventsOf(t.run(5 * TICKS), 'shot').filter((e) => e.shooter === o.id);
    expect([heldWeapon(B, o), shots.length > 0, m!.hp < 1e6]).toEqual([RIFLE, true, true]);
  });

  it('lasts through a save, and the loaded game goes on as it was', () => {
    const t = home(3);
    const [o] = t.b.otters as [Otter];
    choose(t, o, FIRE);
    fight(t, [[4, -2], [5, -2], [4, -3]], undefined, 'shelled');
    t.run(2 * TICKS);
    const copy = loadWorld(saveWorld(t.world), t.config.version);
    choose(t, o, RIFLE);
    t.sim.step(copy, [{ type: 'otter.weapon', otter: o.id, weapon: RIFLE }]);
    for (let i = 0; i < 12 * TICKS; i++) {
      t.step();
      t.sim.step(copy, []);
    }
    expect(heldWeapon(B, o)).toBe(RIFLE);
    expect(hashWorld(copy)).toBe(hashWorld(t.world));
  });
});

describe('the flamethrower', () => {
  /** One otter with fire on the step behind the wall, the others where they see nothing. */
  function burner(spots: [number, number][], def = 'shard', hp = 1e6): { t: Bench; o: Otter; ms: Monster[] } {
    const t = home();
    const [o, ...rest] = t.b.otters as [Otter, ...Otter[]];
    choose(t, o, FIRE);
    const ms = fight(t, spots, hp, def);
    rest.forEach((x, i) => send(t, x, 4 + i, 6));
    send(t, o, 4, 1);
    return { t, o, ms };
  }

  it('has no power, no hit damage, two thirds of the turret\'s heat, and less reach than a rifle', () => {
    expect([FLAME.draw, FLAME.damage, FLAME.fire]).toEqual([0, 0, 'flame']);
    expect(FLAME.heat / B.weapons.flame!.heat).toBeCloseTo(2 / 3, 1);
    expect(FLAME.range).toBeLessThan(B.weapons[RIFLE]!.range);
    // As hot as it can keep something, the body burns.
    expect(FLAME.heat / B.heat.cooling).toBeGreaterThan(B.heat.burns.from);
  });

  it('burns over the wall from a firing step, what is in its cone and nothing else', () => {
    const { t, o, ms } = burner([[4, -1], [5, -2], [1, -1], [4, -4], [-2, 1]]);
    for (const m of ms) m.heat = 0;
    const events = t.run(3 * TICKS);
    expect(eventsOf(events, 'flame').filter((e) => e.shooter === o.id && e.weapon === FIRE).length).toBeGreaterThan(5);
    expect(eventsOf(events, 'shot')).toEqual([]);
    expect(ms.map((m) => m.heat > 0)).toEqual([true, true, false, false, false]);
    expect([Object.keys(t.b.damage), t.b.otters.map((x) => x.hp)]).toEqual([[], t.b.otters.map(() => B.otter.hp)]);
  });

  it('does nothing through a standing wall, and nothing while its otter walks', () => {
    const { t, o, ms } = burner([[4, -1]]);
    send(t, o, 4, 2); // two tiles behind the wall, off the step
    for (const m of ms) m.heat = 0;
    t.run(3 * TICKS);
    expect(ms[0]!.heat).toBe(0);
    t.step({ type: 'otter.move', otter: o.id, tile: t.at(7, 4) });
    while (o.cost > 0) expect(eventsOf(t.step(), 'flame')).toEqual([]);
  });

  it('burns inside once the wall is down', () => {
    const { t, o, ms } = burner([[4, -1]]);
    send(t, o, 4, 2);
    t.step({ type: 'debug.wreck', tile: t.at(4, 0) });
    Object.assign(ms[0]!, { heat: 0 });
    expect(eventsOf(t.run(TICKS), 'flame').some((e) => e.shooter === o.id)).toBe(true);
  });

  it('makes a shell soft and burns a body, later than the turret would', () => {
    const { t, ms: [m] } = burner([[4, -1]], 'shelled');
    Object.assign(m!, { heat: 0, hp: 1e6 });
    const from = t.world.clock.tick;
    t.until(() => m!.heat > B.heat.softens.from, 20 * TICKS);
    t.until(() => m!.hp < 1e6, 40 * TICKS);
    const took = (t.world.clock.tick - from) / TICKS;
    expect(took).toBeGreaterThan(5);
    expect(took).toBeLessThan(15);
  });
});

describe('where one with fire stands', () => {
  it('is a step with monsters at the wall in its reach; a rifle stays with the step toward the raid', () => {
    const t = home();
    const [o] = t.b.otters as [Otter];
    choose(t, o, FIRE);
    // The raid comes from the north, and strikes the wall in the east.
    const ms = stageRaid(t, [[9, 4], [9, 5], [9, 3]], 1e6);
    Object.assign(t.b.raid!, { dirX: 0, dirY: -1000 });
    t.step({ type: 'lever.set', down: true });
    t.until(() => heldWeapon(B, o) === FIRE, 60 * TICKS);
    t.until(() => o.cost === 0 && o.x === t.b.deck.x + 7 && o.y === t.b.deck.y + 4, 60 * TICKS);
    t.until(() => ms.some((m) => m.heat > 0), 10 * TICKS);
  });

  it('is kept while nobody is at the wall', () => {
    const t = home();
    const [o] = t.b.otters as [Otter];
    choose(t, o, FIRE);
    fight(t, [[4, -30]]);
    const first = o.post;
    const walked = (seconds: number): number => {
      let n = 0;
      for (let i = 0; i < seconds * TICKS; i++) {
        const before = o.cost;
        t.step();
        n += before === 0 && o.cost > 0 ? 1 : 0;
      }
      return n;
    };
    expect([walked(10), o.post]).toEqual([0, first]);
  });
});
