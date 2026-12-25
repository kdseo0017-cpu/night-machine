/** The generator's card: what its two bars show is what the rules give (docs/DECISIONS.md, 2026-12-25, addendum 40). */
import { beforeAll, describe, expect, it } from 'vitest';
import type { Board } from '../sim/battle/battle';
import { homePower } from '../sim/battle/devices';
import { objectDef } from '../sim/battle/derive';
import { readPower, turretDraw } from '../sim/battle/power';
import { outputOf } from '../sim/battle/tier';
import { heartCard, tilesOfShare } from './heart';
import { setLang, t } from './i18n';
import { Notes, heartTile } from './notes';
import { Session } from './session';
import { fightShares, given, homeShares, inRows, missing, type Kind } from './shares';
import './testHouse';

beforeAll(() => setLang('en'));

const game = () => {
  const session = new Session({ seed: 8, start: 'lastDay' });
  const run = (test: () => boolean, ticks = 40_000): void => {
    for (let i = 0; i < ticks && !test(); i++) session.frame(1 / 30);
    expect(test()).toBe(true);
  };
  return { session, board: () => session.board(), run };
};

/** The bar at home against the rule, whatever the state. */
function agrees(board: Board): void {
  const { engine, cooling, growing, demand, share } = homePower(board);
  const home = homeShares(board);
  const output = outputOf(board);
  expect(given(home)).toBeCloseTo(engine + cooling + growing + demand * share, 6);
  expect(given(home)).toBeLessThanOrEqual(output + 1e-6);
  expect(given(home) + missing(home)).toBeCloseTo(home.asked, 6);
}

describe('the power at home', () => {
  it('its pieces add up to what the rules give: in peace, on the way, short of power', () => {
    const { session, board, run } = game();
    run(() => homePower(board()).demand > 0);
    agrees(board());
    const { b, cfg } = board();
    b.travel.phase = 'moving';
    expect(homeShares(board()).pieces[0]).toMatchObject({ kind: 'engine', size: cfg.travel.engineDraw });
    agrees(board());
    b.travel.phase = 'anchored';
    // More racks than the generator can cool.
    const rack = b.objects.find((o) => objectDef(cfg, o).coolDraw > 0)!;
    const many = Math.ceil(outputOf(board()) / objectDef(cfg, rack).coolDraw) + 2;
    for (let i = 0; i < many; i++) b.objects.push({ ...rack, id: 9000 + i });
    agrees(board());
    const row = homeShares(board()).kinds.find((k) => k.id === rack.def)!;
    expect(row).toMatchObject({ means: 'warm', count: many + b.objects.filter((o) => o.def === rack.def && o.id < 9000).length });
    expect(missing(homeShares(board()))).toBeGreaterThan(0);
    expect(heartCard(session, board())).toContain(t('shares.warm'));
  });

  it('machines that get a part say how fast they are, and with the lever down it shows what comes after', () => {
    const { board, run } = game();
    run(() => homePower(board()).demand > 0);
    const before = homeShares(board());
    board().b.leverDown = true;
    expect(homePower(board()).demand).toBe(0);
    expect(homeShares(board())).toEqual(before);
  });

  it('puts the smallest together when there are too many rows, never one without power', () => {
    const kind = (id: string, draw: number, means: Kind['means'] = ''): Kind => ({ id, tone: 'machine', count: 1, draw, means, tiles: [draw], without: [] });
    const all = [kind('a', 5, 'stands'), kind('b', 10), kind('c', 20), kind('d', 30)];
    expect(inRows(all, 4)).toEqual(all);
    const rows = inRows(all, 3);
    expect(rows.map((k) => [k.id, k.count, k.draw])).toEqual([['a', 1, 5], ['d', 1, 30], ['others', 2, 30]]);
    expect(rows.reduce((n, k) => n + k.draw, 0)).toBe(all.reduce((n, k) => n + k.draw, 0));
  });
});

describe('the power in a fight', () => {
  it('in peace it is what all turrets would take at once', () => {
    const { session, board } = game();
    const { config, map } = board();
    const fight = fightShares(board(), session.world.state);
    const all = Object.values(map.mount).filter((m) => !m.wrecked).reduce((n, m) => n + (config.battle.weapons[m.def]?.draw ?? 0), 0);
    expect(given(fight) + missing(fight)).toBe(all);
    expect(fight.asked).toBe(all);
    expect(given(fight)).toBeLessThanOrEqual(Math.max(fight.output, readPower(session.world.state, config).standby));
    expect(heartCard(session, board())).toContain(t('shares.ifAll'));
  });

  it('in a raid it is what happens in that tick', () => {
    const { session, board, run } = game();
    session.send({ type: 'debug.raid', count: 40 });
    session.frame(1 / 30);
    session.send({ type: 'lever.set', down: true });
    let seen = 0;
    run(() => {
      const { b, map, config } = board();
      if (!b.leverDown || Object.keys(b.aiming).length === 0) return false;
      const fight = fightShares(board(), session.world.state);
      const { standby, output } = readPower(session.world.state, config);
      const claims = Object.entries(b.aiming).map(([key, a]) => ({ size: turretDraw(config, map.mount[key]!.def).firing, on: a.onSince >= 0 }));
      const sum = (on: boolean): number => claims.filter((c) => c.on === on).reduce((n, c) => n + c.size, 0);
      expect([given(fight), missing(fight)]).toEqual([standby + sum(true), sum(false)]);
      expect(given(fight)).toBeLessThanOrEqual(Math.max(output, standby));
      for (const k of fight.kinds) expect(k.fight!.fires + k.fight!.off + k.fight!.idle).toBe(k.count);
      return ++seen > 200;
    });
    expect(heartCard(session, board())).not.toContain(t('shares.ifAll'));
  });
});

describe('the card', () => {
  it('holds the lever and the way to drive; in a raid the lever comes before the power', () => {
    const { session, board } = game();
    const at = (): [number, number, number] => {
      const html = heartCard(session, board());
      return [html.indexOf('data-does="drive"'), html.indexOf('data-does="lever"'), html.indexOf('class="shares')];
    };
    const [drive, lever, power] = at();
    expect([drive > 0, lever > 0, power < drive]).toEqual([true, true, true]);
    session.send({ type: 'debug.raid', count: 5 });
    session.frame(1 / 30);
    expect(at()[1]).toBeLessThan(at()[2]);
    // The alarm leads there, and says that the turrets are off until the lever is down.
    const alarm = () => new Notes().chips(session, board()).find((c) => c.id === 'raid')!;
    expect(alarm()).toMatchObject({ tile: heartTile(board()), urgent: true });
    expect(alarm().text).toContain(t('chip.unarmed'));
    session.send({ type: 'lever.set', down: true });
    session.frame(1 / 30);
    expect(alarm()).toMatchObject({ urgent: false });
    expect(alarm().text).not.toContain(t('chip.unarmed'));
  });

  it('every row and every piece names things that stand on the base', () => {
    const { session, board, run } = game();
    run(() => homePower(board()).demand > 0);
    const asks = [...heartCard(session, board()).matchAll(/data-ask="(share\.[^"]+)"/g)].map((m) => m[1]!);
    expect(asks.length).toBeGreaterThan(3);
    for (const ask of new Set(asks)) {
      const { fed, without } = tilesOfShare(session, board(), ask)!;
      expect(fed.length + without.length, ask).toBeGreaterThan(0);
    }
    expect(tilesOfShare(session, board(), 'power')).toBeNull();
  });
});
