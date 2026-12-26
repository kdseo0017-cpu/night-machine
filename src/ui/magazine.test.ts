/** What a gun shows of its magazine is what the simulation says is left in it. */
import { expect, it } from 'vitest';
import { battleConfig } from '../config';
import { Session } from './session';
import { Show } from './show';

const { item, holds: FULL } = battleConfig.battle.weapons.turret!.ammo!;

it('a gun shows as much of its rounds as its store holds, and full again when an otter has loaded it', () => {
  const session = new Session({ seed: 8, start: 'beginning' });
  const { b, map } = session.board();
  const tile = Object.keys(map.mount).find((x) => map.mount[x]!.def === 'turret')!;
  const show = new Show(() => {}, () => {});
  show.settle(session);
  for (const pieces of [FULL, FULL / 2, 1, 0, FULL]) {
    b.magazines[tile] = { holds: pieces > 0 ? { [item]: pieces } : {}, begun: 0 };
    show.update(session, 0);
    expect(show.mountView(Number(tile)).full).toBeCloseTo(pieces / FULL);
  }
});
