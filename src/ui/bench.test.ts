/** What the screen says when something is planned that is made at a machine which does not stand yet. */
import { describe, expect, it } from 'vitest';
import { firstChip, firstText } from './bench';
import { setLang, t } from './i18n';
import { Notes } from './notes';
import { Session } from './session';

describe('a turret without a workbench', () => {
  it('is told of on its card and in one notice, until the workbench is planned', () => {
    setLang('en');
    const session = new Session({ seed: 8, start: 'beginning' });
    const { map } = session.board();
    const look = (): ReturnType<Session['board']> => (session.sim.dropDerived(session.world), session.board());
    const chips = (): string[] => new Notes().chips(session, look()).filter((x) => x.id === 'first').map((x) => x.text);
    const place = t('thing.workbench');
    const free = Object.keys(map.base).filter((x) => !map.mount[x] && !map.base[x]!.door && !map.base[x]!.wrecked).map(Number);
    expect(firstText(look(), { turret: 1 })).toBe(t('about.first', { place }));
    expect([firstText(look(), { stone: 1 }), firstText(look(), {})]).toEqual(['', '']);
    expect(chips()).toEqual([]);
    const plan = (def: string, tile: number): void => {
      const { b } = session.board();
      b.jobs.push({ ...structuredClone(b.jobs[0]!), id: 90000 + b.jobs.length, kind: 'build', layer: def === 'turret' ? 'mount' : 'object', def, tile, cost: def === 'turret' ? { turret: 1 } : { steel: 1 }, got: {}, otter: -1 });
    };
    plan('turret', free[0]!);
    plan('turret', free[1]!);
    expect(chips()).toEqual([t('chip.first', { items: t('thing.turret'), place })]);
    expect(firstChip(look(), session.world.clock)).toMatchObject({ tile: free[0], def: 'workbench' });
    plan('workbench', free[2]!);
    expect(chips()).toEqual([]);
    expect(firstText(look(), { turret: 1 })).toBe('');
  });
});
