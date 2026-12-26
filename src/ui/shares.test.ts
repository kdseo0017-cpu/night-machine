/** The generator's card: what its two bars show is what the rules give (docs/DECISIONS.md, 2026-12-25, addendum 40). */
import { beforeAll, describe, expect, it } from 'vitest';
import type { Board } from '../sim/battle/battle';
import { homePower } from '../sim/battle/devices';
import { objectDef } from '../sim/battle/derive';
import { readPower, turretDraw } from '../sim/battle/power';
import { outputOf } from '../sim/battle/tier';
import { fightHtml, heartCard, homeHtml, tilesOfShare } from './heart';
import { setLang, t } from './i18n';
import { Notes, heartTile } from './notes';
import { Session } from './session';
import { blocksOf, drawOf, fightShares, homeShares, statesOf, type Block, type One, type Shares } from './shares';
import { standing } from '../sim/battle/outlook';
import { together } from './together';
import './testHouse';

beforeAll(() => setLang('en'));

const game = () => {
  const session = new Session({ seed: 8, start: 'lastDay' });
  const run = (test: () => boolean, ticks = 40_000): void => {
    for (let i = 0; i < ticks && !test(); i++) session.frame(1 / 30);
    expect(test()).toBe(true);
  };
  /** As it stands now: what is counted only once between two ticks is counted anew, for the tests change things by hand. */
  const board = (): Board => {
    session.sim.dropDerived(session.world);
    return session.board();
  };
  return { session, board, run };
};

const sizes = (blocks: readonly Block[], of: (x: Block) => number): number => blocks.reduce((n, x) => n + of(x), 0);
/** What a bar shows as given, and as asked for in vain. */
const given = (shares: Shares): number => sizes(blocksOf(shares), (x) => x.draw - x.past);
const missing = (shares: Shares): number => sizes(blocksOf(shares), (x) => x.past);

/** The bar at home against the rule, whatever the state. */
function agrees(board: Board): void {
  const { engine, cooling, growing, demand, share } = homePower(board);
  const home = homeShares(board);
  expect(given(home)).toBeCloseTo(engine + cooling + growing + demand * share, 6);
  expect(given(home)).toBeLessThanOrEqual(outputOf(board) + 1e-6);
  expect(given(home) + missing(home)).toBeCloseTo(home.asked, 6);
}

describe('the power at home', () => {
  it('its blocks add up to what the rules give: in peace, on the way, short of power', () => {
    const { session, board, run } = game();
    run(() => homePower(board()).demand > 0);
    agrees(board());
    const { b, cfg } = board();
    b.travel.phase = 'moving';
    expect(blocksOf(homeShares(board()))[0]).toMatchObject({ kind: 'engine', draw: cfg.travel.engineDraw, past: 0 });
    agrees(board());
    b.travel.phase = 'anchored';
    // More racks than the generator can cool.
    const rack = b.objects.find((o) => objectDef(cfg, o).coolDraw > 0)!;
    const { coolDraw } = objectDef(cfg, rack);
    const many = Math.ceil(outputOf(board()) / coolDraw) + 2;
    for (let i = 0; i < many; i++) b.objects.push({ ...rack, id: 9000 + i });
    agrees(board());
    const row = homeShares(board()).kinds.find((k) => k.id === rack.def)!;
    expect(row.ones.length).toBe(b.objects.filter((o) => o.def === rack.def).length);
    expect(drawOf(row)).toBe(row.ones.length * coolDraw);
    expect(statesOf(row)[0]).toEqual(['warm', row.ones.filter((x) => !x.fed).length]);
    expect(missing(homeShares(board()))).toBeGreaterThan(0);
    expect(heartCard(session, board())).toContain(t('shares.warm'));
  });

  it('what stands still keeps its row, with 0 and the reason', () => {
    const { board } = game();
    const { b, cfg } = board();
    const machine = b.objects.find((o) => (objectDef(cfg, o).device?.draw ?? 0) > 0)!;
    machine.on = false;
    const row = homeShares(board()).kinds.find((k) => k.id === machine.def)!;
    expect(row.ones.some((x) => x.draw === 0 && x.state === 'off')).toBe(true);
    expect(blocksOf(homeShares(board())).some((x) => x.draw === 0)).toBe(false);
    agrees(board());
  });

  it('with the lever down it shows what comes after', () => {
    const { board, run } = game();
    run(() => homePower(board()).demand > 0);
    const before = homeShares(board());
    board().b.leverDown = true;
    // In one picture, where what was counted for the fight is still known.
    const now = board();
    expect(homePower(now).demand).toBe(0);
    expect(homeShares(now)).toEqual(before);
    expect(homePower(now).demand).toBe(0);
  });
});

describe('the power in a fight', () => {
  it('in peace it is what all turrets would take at once', () => {
    const { session, board } = game();
    const { config, map } = board();
    const fight = fightShares(board(), session.world.state);
    const all = Object.values(map.mount).filter((m) => !m.wrecked).reduce((n, m) => n + (config.battle.weapons[m.def]?.draw ?? 0), 0);
    expect(fight.asked).toBe(all);
    expect(given(fight)).toBe(Math.min(all, fight.output));
    expect(given(fight) + missing(fight)).toBe(all);
    expect(heartCard(session, board())).toContain(t('shares.ifAll', { n: all }));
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
      const { standby } = readPower(session.world.state, config);
      const claims = Object.entries(b.aiming).map(([key, a]) => ({ ...turretDraw(config, map.mount[key]!.def), on: a.onSince >= 0 }));
      expect(fight.asked).toBe(standby + claims.reduce((n, c) => n + c.firing, 0));
      // One that may not fire is red as a whole, also the little it draws standing by.
      expect(missing(fight)).toBe(claims.filter((c) => !c.on).reduce((n, c) => n + c.standby + c.firing, 0));
      expect(given(fight) + missing(fight)).toBe(fight.asked);
      const states = fight.kinds.flatMap((k) => k.ones.map((x) => x.state));
      expect([states.filter((x) => x === 'fires').length, states.filter((x) => x === 'noPower').length]).toEqual([claims.filter((c) => c.on).length, claims.filter((c) => !c.on).length]);
      return ++seen > 200;
    });
  });
});

describe('one form for both', () => {
  const one = (draw: number, fed = true): One => ({ draw, fed, state: '', tiles: [draw] });
  const shares: Shares = { output: 100, share: 1, asked: 155, kinds: [{ id: 'smelter', each: 50, ones: [one(50), one(50), one(50, false)] }, { id: 'freezerRack', each: 1, ones: [one(1), one(1), one(1), one(2)] }] };

  it('home and fight are put together from the same parts', () => {
    const { session, board } = game();
    const g = board();
    const fight = fightShares(g, session.world.state);
    const parts = (html: string): string[] => ['class="state"', 'class="bar', 'class="kinds"'].filter((x) => html.includes(x));
    const [home, away] = [homeHtml(homeShares(g), 500, true), fightHtml(g, fight, together(g.config, fight.output, g.map.mount), 500)];
    expect(parts(home)).toHaveLength(3);
    expect(parts(away)).toEqual(parts(home));
  });

  it('a block for each thing, those too narrow together, and last in red what gets nothing', () => {
    expect(blocksOf(shares, 3).map((x) => [x.kind, x.draw, x.past, x.first])).toEqual([
      ['smelter', 50, 0, true],
      ['smelter', 50, 0, false],
      ['freezerRack', 5, 5, true],
      ['smelter', 50, 50, true],
    ]);
    expect(blocksOf(shares).filter((x) => x.kind === 'freezerRack').length).toBe(4);
    // One that lies across the end is red from there on.
    expect(blocksOf({ ...shares, output: 70 })[1]).toMatchObject({ draw: 50, past: 30 });
  });
});

describe('the turrets in the card', () => {
  /** The base with these turrets on its outer walls, and no others. */
  const armed = (...defs: string[]) => {
    const { session, board } = game();
    const { map, d } = board();
    const walls = Object.keys(map.base).filter((key) => d.outer[Number(key)] === 1);
    for (const key of Object.keys(map.mount)) delete map.mount[key];
    defs.forEach((def, i) => (map.mount[walls[i]!] = standing(def)));
    const card = (): string => heartCard(session, board());
    return { session, board, card, walls: walls.slice(0, defs.length).map(Number) };
  };
  const mixed = ['turret', 'turret', 'turret', 'turret', 'mortar', 'mortar', 'flame', 'flame'];
  /** The blocks of the turrets, with what each looks like. */
  const blocks = (html: string): string[] => [...html.slice(html.indexOf('data-keep="fight"')).matchAll(/<i class="(\w*)" style="width:calc/g)].map((m) => m[1]!);

  it('tells standby and firing apart, for all and for each kind, and how many can fire together', () => {
    const { board, card } = armed(...mixed);
    const { config, map } = board();
    const { least, most, all, standby, spare } = together(config, outputOf(board()), map.mount);
    expect([least < all, all]).toEqual([true, mixed.length]);
    const html = card();
    expect(html).toContain(t('shares.split', { standby, spare }));
    for (const def of new Set(mixed)) expect(html).toContain(t('shares.draws', turretDraw(config, def)));
    const n = t('shares.span', { least, most });
    expect(html).toContain(t('shares.atOnce', { n, all }));
    // The line at the top does not promise more.
    expect(html).toContain(t('heart.butFight', { n, all }));
    expect(html).not.toContain(t('heart.enough'));
    expect(html).toContain(t('shares.examples'));
    expect(blocks(html)).toEqual(mixed.map(() => ''));
  });

  it('has the rows of home: the same columns, with what one draws where home says so, and what all draw at the end', () => {
    const html = armed(...mixed).card();
    const rows = (side: string) => html.split('<div class="kind').slice(1).filter((x) => x.includes(`data-ask="share.${side}.`));
    const columns = (row: string): string[] => [...row.matchAll(/<(span|em|i|b)>/g)].map((m) => m[1]!).slice(0, 5);
    expect(rows('fight').length).toBe(new Set(mixed).size);
    const form = columns(rows('home')[0]!.replace(/<em>.*?<\/em>/, '<em></em>'));
    for (const row of rows('fight')) expect(columns(row)).toEqual(form);
  });

  it('says so when all can fire together, without examples', () => {
    const html = armed('turret', 'mortar', 'flame').card();
    expect(html).toContain(t('shares.together'));
    expect(html).toContain(t('heart.enough'));
    expect(html).not.toContain(t('shares.examples'));
  });

  it('in a fight each block shows what its turret is at, and the line counts them', () => {
    const { board, card, walls } = armed(...mixed);
    const { b } = board();
    b.raid = { dirX: 1, dirY: 0, index: 0 } as unknown as typeof b.raid;
    b.leverDown = true;
    const aim = (onSince: number) => ({ onSince }) as (typeof b.aiming)[string];
    b.aiming = { [walls[0]!]: aim(1), [walls[4]!]: aim(1), [walls[5]!]: aim(-1) };
    const html = card();
    const now = blocks(html);
    expect(['fires', 'lacks', 'rests'].map((x) => now.filter((y) => y === x).length)).toEqual([2, 1, mixed.length - 3]);
    expect(html).toContain(t('shares.now', { n: 2 }));
    expect(html).toContain(t('shares.waiting', { n: 1 }));
    expect(html).not.toContain(t('shares.examples'));
    b.aiming = {};
    expect(card()).toContain(t('shares.now', { n: 0 }));
    expect(card()).not.toContain('class="bad">');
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

  it('every row and every block names things that stand on the base', () => {
    const { session, board, run } = game();
    run(() => homePower(board()).demand > 0);
    const asks = [...heartCard(session, board()).matchAll(/data-ask="(share\.[^"]+)"/g)].map((m) => m[1]!);
    expect(asks.length).toBeGreaterThan(3);
    // The engine is no thing on the deck.
    for (const ask of new Set(asks.filter((x) => !x.startsWith('share.home.engine')))) {
      const { fed, without } = tilesOfShare(session, board(), ask)!;
      expect(fed.length + without.length, ask).toBeGreaterThan(0);
    }
    expect(tilesOfShare(session, board(), 'power')).toBeNull();
  });
});
