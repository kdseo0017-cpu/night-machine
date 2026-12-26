/** Ammunition outside the walls: told on the card of a turret, and once between two raids. */
import { beforeEach, describe, expect, it } from 'vitest';
import { battleConfig } from '../config';
import { shutOut } from './ammoPlace';
import { setLang, t } from './i18n';
import { Notes } from './notes';
import { Session } from './session';
import { thingCard } from './thingCard';

const ROUND = battleConfig.battle.weapons.turret!.ammo!.item;

/** Everything here is only read, so the books need not agree with what is set by hand. */
const setup = () => {
  const session = new Session({ seed: 8, start: 'beginning' });
  const { b, d, map } = session.board();
  const look = (): ReturnType<Session['board']> => (session.sim.dropDerived(session.world), session.board());
  // The open side is closed by walls.
  const wall = structuredClone(Object.values(map.base).find((x) => !x.door && !x.wrecked)!);
  const { deck } = b;
  for (let y = 0; y < deck.size; y++) map.base[String((deck.y + y) * d.width + deck.x)] = structuredClone(wall);
  const at = (x: number, y: number): number => (deck.y + y) * d.width + deck.x + x;
  const lay = (tile: number): void => {
    for (const goods of [...Object.values(b.stock), ...b.objects.map((o) => o.holds)]) delete goods[ROUND];
    b.stock[String(tile)] = { ...b.stock[String(tile)], [ROUND]: 100 };
  };
  const rack = (tile: number): void => void b.objects.push({ ...structuredClone(b.objects[0]!), id: 9000 + b.objects.length, def: 'materialRack', tile, turned: false, accepts: [ROUND], holds: {}, makes: '' });
  const gun = Number(Object.keys(map.mount)[0]);
  const notes = new Notes();
  const told = () => notes.chips(session, look()).filter((c) => c.id === 'outside');
  /** The clock goes on in small steps, as it does on the screen. */
  const pass = (hours: number): void => {
    for (let i = 0; i < hours * 4; i++) {
      session.world.clock.tick += session.hourTicks / 4;
      notes.chips(session, look());
    }
  };
  return { session, b, look, at, lay, rack, gun, notes, told, pass };
};

describe('ammunition outside the walls', () => {
  beforeEach(() => setLang('en'));

  it('is told of on the card of the turret, with what helps as long as there is no room inside', () => {
    const { session, b, look, at, lay, rack, gun } = setup();
    const card = (): string => thingCard(session, look(), gun);
    const help = t('ammo.outsideHelp', { place: t('thing.materialRack') });
    lay(at(-3, 4));
    expect(look().d.inside[at(-3, 4)]).toBe(0);
    expect(card()).toContain(t('ammo.outside'));
    expect(card()).toContain(help);
    // One that stands there but does not take it: that is told instead.
    rack(at(6, 5));
    expect(look().d.inside[at(6, 5)]).toBe(1);
    const stands = b.objects.at(-1)!;
    stands.accepts = [];
    expect(card()).toContain(t('ammo.outsideTake', { place: t('thing.materialRack'), item: t(`item.${ROUND}`) }));
    stands.accepts = [ROUND];
    expect(card()).toContain(t('ammo.outside'));
    expect(card()).not.toContain(help);
    // In the raid itself building helps no more.
    b.raid = { index: 0, dirX: 1, dirY: 0 } as unknown as typeof b.raid;
    expect(card()).toContain(t('ammo.outsideNow'));
    b.raid = null;
    lay(at(6, 5));
    expect(card()).not.toContain(t('ammo.outside'));
  });

  it('is one notice after some hours, that stays closed until the next raid is over and goes when a rack stands', () => {
    const { b, look, at, lay, rack, told, pass, notes } = setup();
    lay(at(-3, 4));
    expect(shutOut(look())).toEqual([ROUND]);
    expect(told()).toEqual([]);
    pass(8);
    expect(told()).toMatchObject([{ colour: 'yellow', closable: true, tile: at(-3, 4), text: t('note.ammoOutside', { items: t(`item.${ROUND}`), help: t('ammo.outsideHelp', { place: t('thing.materialRack') }) }) }]);
    notes.close('outside');
    pass(8);
    expect(told()).toEqual([]);
    b.records.push({} as (typeof b.records)[number]);
    pass(24);
    expect(told()).toHaveLength(1);
    rack(at(6, 5));
    expect(told()).toEqual([]);
  });
});
