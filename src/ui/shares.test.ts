/** The generator's card: what its two bars show is what the rules give (docs/DECISIONS.md, 2026-12-25, addendum 40). */
import { beforeAll, describe, expect, it } from 'vitest';
import type { Board } from '../sim/battle/battle';
import { fuelRate, heartOf, homePower } from '../sim/battle/devices';
import { groundBefore, hungOn, onField } from '../sim/battle/rig';
import { nearestField } from '../sim/battle/terrain';
import { lengthOf } from '../sim/battle/travel';
import { tilesOf, wayOut } from './wayOut';
import { objectDef } from '../sim/battle/derive';
import { readGenerator } from '../sim/battle/generator';
import { readPower, turretDraw } from '../sim/battle/power';
import { outputOf } from '../sim/battle/tier';
import { kw } from './bits';
import { fightHtml, heartCard, homeHtml, lastsText, tilesOfShare } from './heart';
import { setLang, t } from './i18n';
import { Notes, heartTile } from './notes';
import { Session } from './session';
import { blocksOf, drawOf, fightShares, homeShares, statesOf, type Block, type One, type Shares } from './shares';
import { standing } from '../sim/battle/outlook';
import { spanText } from './timeWords';
import { spanWords, together } from './together';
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
  const { cooling, growing, demand, share } = homePower(board);
  const home = homeShares(board);
  expect(given(home)).toBeCloseTo(cooling + growing + demand * share, 6);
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
    const fight = fightShares(board());
    const all = Object.values(map.mount).filter((m) => !m.wrecked).reduce((n, m) => n + (config.battle.weapons[m.def]?.draw ?? 0), 0);
    expect(fight.asked).toBe(all);
    expect(given(fight)).toBe(Math.min(all, fight.output));
    expect(given(fight) + missing(fight)).toBe(all);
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
      const fight = fightShares(board());
      const claims = Object.entries(b.aiming).map(([key, a]) => ({ draw: turretDraw(config, map.mount[key]!.def), on: a.onSince >= 0 }));
      expect(fight.asked).toBe(claims.reduce((n, c) => n + c.draw, 0));
      expect(missing(fight)).toBe(claims.filter((c) => !c.on).reduce((n, c) => n + c.draw, 0));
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
    const fight = fightShares(g);
    const parts = (html: string): string[] => ['class="state"', 'class="bar', 'class="kinds"'].filter((x) => html.includes(x));
    const [home, away] = [homeHtml(homeShares(g), 500, true, false, readGenerator(g)), fightHtml(g, fight, 500, readGenerator(g))];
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

  it('tells what each number of power is, and how many can fire together with what is not used and with the lever down', () => {
    const { board, card } = armed(...mixed);
    const { config, map } = board();
    const { full, home, turrets, wasted } = readGenerator(board());
    const html = card();
    expect(turrets).toBe(0);
    for (const [key, n] of [['shares.home', home], ['shares.of', full], ['shares.fight', turrets], ['shares.unused', wasted]] as const) expect(html).toContain(t(key, { power: kw(n) }));
    for (const def of new Set(mixed)) expect(html).toContain(t('shares.each', { power: kw(turretDraw(config, def)) }));
    for (const [key, power] of [['shares.withRest', full - home], ['shares.withLever', full]] as const) {
      const can = together(config, power, map.mount);
      expect(can.least).toBeLessThan(can.all);
      expect(html).toContain(t(key, { n: spanWords(can), all: can.all }));
    }
    expect(html).toContain(t('shares.examples'));
    expect(blocks(html)).toEqual(mixed.map(() => ''));
  });

  it('has the rows of home: the same columns, with what one draws where home says so, and what all draw at the end', () => {
    const html = armed(...mixed).card();
    const rows = (side: string) => html.split('<div class="kind').slice(1).filter((x) => x.includes(`data-ask="share.${side}.`));
    // Whether a thing has a small drawing or only a place for its picture is no column.
    const columns = (row: string): string[] => [...row.replace('<i></i>', '').matchAll(/<(span|em|i|b)>/g)].map((m) => m[1]!).slice(0, 5);
    expect(rows('fight').length).toBe(new Set(mixed).size);
    const form = columns(rows('home')[0]!.replace(/<em>.*?<\/em>/, '<em></em>'));
    for (const row of rows('fight')) expect(columns(row)).toEqual(form);
  });

  it('says so when all can fire together, without examples', () => {
    const html = armed('turret', 'mortar', 'flame').card();
    expect(html).toContain(t('shares.withLeverAll'));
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

  it('shows in peace too what fires with the power that is not used', () => {
    const { board, card, walls } = armed(...mixed);
    const { b } = board();
    b.aiming = { [walls[0]!]: { onSince: 1 } as (typeof b.aiming)[string] };
    expect(b.raid).toBeNull();
    expect(blocks(card()).filter((x) => x === 'fires')).toHaveLength(1);
    expect(card()).toContain(t('shares.now', { n: 1 }));
  });
});

describe('the fuel in the card', () => {
  /** The generator has stopped, with so much in it, and with nothing else in the base unless `rest`. */
  const stopped = (inside: number, rest: boolean) => {
    const { session, board, run } = game();
    const { b } = board();
    if (!rest) for (const goods of [...Object.values(b.stock), ...b.objects.map((o) => o.holds)]) delete (goods as Record<string, number>).shale;
    heartOf(board())!.holds = inside > 0 ? { shale: inside } : {};
    Object.assign(b.fuel, { running: false, fire: 0 });
    session.sim.dropDerived(session.world);
    return { session, board, run, html: heartCard(session, board()) };
  };
  const button = (html: string): string => /<div class="start[^"]*"><button[^>]*>/.exec(html)![0];

  it('a stopped generator comes first, with one button, and no shares of a power that is not there', () => {
    const { session, board, html } = stopped(250, true);
    expect(html).toContain(`<div class="bad">${t(onField(board()) ? 'fuel.ready' : 'fuel.leave')}</div><div class="start calls">`);
    expect(html).toContain(t('generator.start'));
    expect(button(html)).not.toContain('disabled');
    expect(html).not.toContain('class="shares');
    session.send({ type: 'generator.start' });
    session.frame(1 / 30);
    expect(heartCard(session, board())).not.toContain('class="start');
  });

  it('without fuel the button says what is missing', () => {
    const dry = stopped(0, false).html;
    expect(button(dry)).toContain('disabled');
    expect(dry).toContain(t('generator.noFuel'));
    const { board, html } = stopped(0, true);
    expect(readGenerator(board()).fuels[0]!.elsewhere).toBeGreaterThan(0);
    expect(html).toContain(t('generator.awaits'));
  });

  it('away from a field it says how much the drive to the nearest takes, and calls only when there is so much', () => {
    const { session, board, run } = stopped(1, false);
    const { b, cfg } = board();
    // Off any field.
    while (onField(board())) b.travel.x++;
    const at = (n: number): string => {
      heartOf(board())!.holds = n > 0 ? { shale: n } : {};
      return heartCard(session, board());
    };
    at(1);
    const need = wayOut(board()).need!;
    // Driving, generator included, and the anchor to fold first.
    expect(need).toBeGreaterThanOrEqual(Math.ceil((cfg.travel.foldSeconds / cfg.time.hourSeconds) * fuelRate(board())));
    for (const [n, enough] of [[need - 1, false], [need, true]] as const) {
      const html = at(n);
      expect(html).toContain(enough ? t('fuel.leave') : t('fuel.way', { have: n, need }));
      expect(html.includes('class="start calls"')).toBe(enough);
      expect(button(html)).not.toContain('disabled');
    }
    // Nothing in it: the line goes on counting, and the button says what is missing.
    expect(at(0)).toContain(t('fuel.way', { have: 0, need }));
    expect(at(0)).toContain(t('generator.noFuel'));
    // It suffices, also when the base stands for some hours before it goes: the machine arrives with the generator running.
    at(need);
    const field = nearestField(cfg, board().d.seed, b, board().d.box)!;
    const { x, y } = groundBefore(board(), hungOn(board())[0]!.o);
    const near = tilesOf(field).reduce((p, q) => (lengthOf(q.x - x, q.y - y) < lengthOf(p.x - x, p.y - y) ? q : p));
    session.send({ type: 'generator.start' });
    const from = session.world.clock.tick;
    run(() => session.world.clock.tick - from >= cfg.fuel.idleHours * cfg.time.hourSeconds * board().config.tickRate);
    session.send({ type: 'travel.go', x: b.travel.x + near.x - x, y: b.travel.y + near.y - y });
    run(() => board().b.travel.phase === 'moving');
    run(() => board().b.travel.phase === 'anchored');
    expect([onField(board()), board().b.fuel.running]).toEqual([true, true]);
  });

  it('in a raid it calls with any fuel at all, for the turrets are silent without it', () => {
    const { session, board } = stopped(1, false);
    const { b } = board();
    while (onField(board())) b.travel.x++;
    const calls = (): boolean => heartCard(session, board()).includes('class="start calls"');
    expect([wayOut(board()).enough, calls()]).toEqual([false, false]);
    b.raid = { dirX: 1, dirY: 0, index: 0 } as unknown as typeof b.raid;
    expect(calls()).toBe(true);
    expect(heartCard(session, board())).toContain(t('fuel.ready'));
    heartOf(board())!.holds = {};
    expect(calls()).toBe(false);
    expect(button(heartCard(session, board()))).toContain('disabled');
    expect(heartCard(session, board())).toContain(t('fuel.stoppedRaid'));
  });

  it('in a raid without power the lever asks to be raised while there is fuel to bring, and never to be pulled', () => {
    const { session, board } = stopped(0, true);
    const { b } = board();
    b.leverDown = true;
    b.raid = { dirX: 1, dirY: 0, index: 0 } as unknown as typeof b.raid;
    const lever = (): [string, string] => {
      const [, state, hint] = /<button id="lever" class="([^"]*)".*?id="leverHint">([^<]*)</.exec(heartCard(session, board()))!;
      return [state!, hint!];
    };
    expect(readGenerator(board()).fuels.some((x) => x.elsewhere > 0)).toBe(true);
    expect(lever()).toEqual(['down raise', t('lever.raise')]);
    b.leverDown = false;
    expect(lever()).toEqual(['', t('lever.noPower')]);
    heartOf(board())!.holds = { shale: 1 };
    expect(lever()).toEqual(['', t('lever.noPower')]);
    b.leverDown = true;
    expect(lever()).toEqual(['down', t('lever.noPower')]);
    b.fuel.running = true;
    expect(lever()).toEqual(['down', t('lever.on')]);
    b.leverDown = false;
    expect(lever()).toEqual(['ready', t('lever.pull')]);
  });

  it('where no field is known it says how much there is, and that otters can dig', () => {
    const { session, board } = stopped(7, false);
    const { b } = board();
    while (onField(board())) b.travel.x++;
    const g = board();
    const bare: Board = { ...g, cfg: { ...g.cfg, growth: { ...g.cfg.growth, fieldHolds: 0 } } };
    expect(wayOut(bare)).toEqual({ have: 7, need: null, enough: false });
    const html = heartCard(session, bare);
    expect(html).toContain(t('fuel.noField', { have: 7 }));
    expect(html).not.toContain('class="start calls"');
  });

  it('with the lever down it says that nobody can bring fuel, and so does the button that asks for it', () => {
    const { session, board } = stopped(0, true);
    const { b } = board();
    const card = (): string => heartCard(session, board());
    expect(card()).toContain(t('generator.awaits'));
    b.leverDown = true;
    expect(card()).toContain(t('fuel.leverDown'));
    expect(card()).not.toContain(t('generator.awaits'));
    expect(/<button[^>]*data-ask="fuel"[^>]*>[^<]*/.exec(card())![0]).toMatch(new RegExp(`disabled.*${t('fuel.leverFirst')}`));
    // It runs, and some is left: the line stands with the fuel.
    heartOf(board())!.holds = { shale: 40 };
    b.fuel.running = true;
    expect(card()).toContain(`<div class="dim">${t('fuel.leverDown')}</div>`);
    b.leverDown = false;
    expect(card()).not.toContain(t('fuel.leverDown'));
    expect(card()).toContain(t('fuel.fill'));
  });

  it('the notice about fuel for less than a day stands once, leads there, and goes with more fuel', () => {
    const { session, board } = stopped(0, false);
    const { b, cfg } = board();
    b.fuel.running = true;
    const notes = new Notes();
    const told = (hours: number) => {
      heartOf(board())!.holds = { shale: Math.ceil(hours * readGenerator(board()).burns) };
      return notes.chips(session, board()).filter((c) => c.id === 'fuelLow');
    };
    const { noticeHours } = cfg.fuel;
    expect(told(noticeHours + 1)).toEqual([]);
    const first = told(noticeHours - 1);
    expect(first).toEqual([expect.objectContaining({ tile: heartTile(board()), text: t('chip.fuelLow') })]);
    expect(told(noticeHours - 3)).toEqual(first);
    expect(told(noticeHours + cfg.era.shortAgainHours + 1)).toEqual([]);
  });

  it('both fuels and the choice between them come with the tier that takes both', () => {
    const { session, board } = game();
    expect(heartCard(session, board())).not.toContain('fuel.choose');
    board().b.tier = 2;
    session.sim.dropDerived(session.world);
    const html = heartCard(session, board());
    for (const x of ['rawOnly', 'refinedFirst'] as const) expect(html).toContain(t(`fuel.choose.${x}`));
    for (const { item, inside, elsewhere } of readGenerator(board()).fuels) expect(html).toContain(t('fuel.held', { name: t(`item.${item}`), n: inside, more: elsewhere }));
  });

  it('says days and hours, and the whole only where it is more', () => {
    expect(lastsText({ hours: { store: 30.9, aboard: 50 } })).toBe(t('fuel.lasts', { left: spanText(30), all: spanText(50) }));
    expect(lastsText({ hours: { store: 30.2, aboard: 30.8 } })).toBe(t('fuel.lastsOnly', { left: spanText(30) }));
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
    // One that has stopped leaves nothing over.
    session.world.state.battle!.fuel.running = false;
    expect(alarm().text).not.toContain(t('chip.unarmed'));
    session.world.state.battle!.fuel.running = true;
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
    for (const ask of new Set(asks.filter(() => true))) {
      const { fed, without } = tilesOfShare(session, board(), ask)!;
      expect(fed.length + without.length, ask).toBeGreaterThan(0);
    }
    expect(tilesOfShare(session, board(), 'power')).toBeNull();
  });
});
