/**
 * The generator's card (docs/DECISIONS.md, 2026-12-25, addendum 40): what decides over the whole base is done at the
 * generator. How it stands, how its power is shared out, its fuel, the lever and the way to drive, its next tier.
 */
import { turretTiles } from './parts';
import type { Board } from '../sim/battle/battle';
import { fuelRate, full, hasFuel, heldFuel, homeLine } from '../sim/battle/devices';
import { fuelPlan } from '../sim/battle/era';
import { readGenerator, type GeneratorReading } from '../sim/battle/generator';
import { anchorMoves, awaitsFuel } from '../sim/battle/travel';
import { escape, kw, meter, powerBar, sender } from './bits';
import { callsOff, fleesNow } from './drive';
import { t } from './i18n';
import { leavesNow, spanText } from './timeWords';
import { itemSign } from './looks';
import { upgradeHtml } from './generator';
import { pictureOf } from './research';
import type { Session } from './session';
import { canFire, drawOf, fightShares, homeShares, isBad, isFought, statesOf, type Kind, type One, type Shares, type State } from './shares';
import { wayOut } from './wayOut';
import { examples, spanWords, together, type Span } from './together';

/** The width of a bar in the card, in pixels (style.css: the card's width less its edges). */
const BAR_WIDTH = 312;

/** The card. */
export function heartCard(session: Session, board: Board): string {
  const { b, cfg } = board;
  const now = readGenerator(board);
  const home = homeShares(board);
  const fight = fightShares(board);
  const [text, bad] = now.running ? stateOf(board, home) : [stoppedText(session, board, now), true];
  const head = `<div class="state"><b class="title" data-ask="heart:${Math.round(cfg.fuel.capacity / fuelRate(board))}">${escape(t('thing.heart'))} <small>${escape(t('heart.tier', { n: b.tier }))}</small></b><span class="held" data-ask="signal">${escape(t('bar.signal'))} ${Math.round(b.signal)}</span></div><div class="${bad ? 'bad' : 'dim'}">${escape(text)}</div>`;
  const pulls = `<div id="pulls">${driveHtml(session, board)}${leverHtml(session, board, now)}</div>${courseHtml(session, board)}`;
  const raise = upgradeHtml(board);
  const fuel = fuelHtml(board, now, cfg.fuel.capacity);
  // A stopped one gives nothing to share out: what matters is to get it going.
  if (!now.running) return head + startHtml(now, startsNow(session, board), b.leverDown) + fuel + pulls + raise;
  // Both bars on one scale, so that what the generator gives is as long in the one as in the other.
  const scale = Math.max(now.full, home.asked);
  const power = homeHtml(home, scale, !b.leverDown, b.raid !== null, now) + fightHtml(board, fight, scale, now);
  // In a raid every second counts: the lever comes first.
  return b.raid ? head + pulls + power + fuel + raise : head + power + fuel + pulls + raise;
}

/** Is there fuel aboard that somebody would bring to it? */
const canCome = ({ fuels }: GeneratorReading): boolean => fuels.some((x) => x.brought && x.elsewhere > 0);

/** The one thing to do with a generator that has stopped. Without fuel the button says what is missing; it calls only when it is time to press it (`wayOut`). */
function startHtml(now: GeneratorReading, calls: boolean, leverDown: boolean): string {
  const { startable } = now;
  const comes = canCome(now);
  return `<div class="start${calls ? ' calls' : ''}">${sender({ type: 'generator.start' }, escape(t(startable ? 'generator.start' : comes ? (leverDown ? 'fuel.leverDown' : 'generator.awaits') : 'generator.noFuel')), false, { off: !startable })}</div>`;
}

/** Its store, how long that lasts, what burns in an hour (the generator, and apart from it the engine while the machine drives), and at a tier that takes both fuels how much there is of each and which burns first. */
function fuelHtml(board: Board, now: GeneratorReading, capacity: number): string {
  const { fuels, choice } = now;
  const { ordered } = board.b.fuel;
  const { leverDown } = board.b;
  const filled = full(board) && !ordered;
  // With the lever down everybody is in the fight, and nobody brings any.
  const waits = leverDown && !filled;
  const fill = sender({ type: 'fuel.fill', on: !ordered }, escape(t(waits ? 'fuel.leverFirst' : ordered ? 'fuel.filling' : filled ? 'fuel.full' : 'fuel.fill')), ordered && !waits, { ask: 'fuel', off: filled || waits });
  const each = choice ? fuels.map(({ item, inside, elsewhere }) => `<div class="dim">${escape(t('fuel.held', { name: t(`item.${item}`), n: inside, more: elsewhere }))}</div>`).join('') : '';
  const choose = choice ? `<div class="either">${(['rawOnly', 'refinedFirst'] as const).map((x) => sender({ type: 'fuel.choose', choice: x }, escape(t(`fuel.choose.${x}`)), x === choice, { ask: 'fuelChoice' })).join('')}</div>` : '';
  return `<div class="fuel"><div>${meter(t('fuel.store'), heldFuel(board), capacity, '#ff9a2e')}</div>${fill}</div><div class="fuelText">${now.running || now.startable ? `<div>${escape(lastsText(now))}</div>` : ''}${now.running || now.engine > 0 ? `<div class="dim">${escape(t(now.engine > 0 ? 'fuel.burnsBoth' : 'fuel.burns', { n: now.burns, engine: now.engine }))}</div>` : ''}${waits && (now.running || now.startable) ? `<div class="dim">${escape(t('fuel.leverDown'))}</div>` : ''}${each}</div>${choose}`;
}

/** How long the fuel lasts at what burns now, and with what else can be brought to it, where that is more. */
export function lastsText({ hours }: Pick<GeneratorReading, 'hours'>): string {
  const [left, all] = [hours.store, hours.aboard].map((n) => spanText(n >= 1 ? Math.floor(n) : n)) as [string, string];
  return t(left === all ? 'fuel.lastsOnly' : 'fuel.lasts', { left, all });
}

/** Will any piece of fuel do? In the dark the machine sets off by itself, and in a raid the turrets are silent without power [ops 2026-12-26]. */
const anyWillDo = (session: Session, board: Board): boolean => session.sky.dark || (board.b.raid !== null && hasFuel(board));

/** Is it time to start the generator again? */
const startsNow = (session: Session, board: Board): boolean => anyWillDo(session, board) || wayOut(board).enough;

/** How a generator stands that has stopped: whether the fuel aboard takes the machine to the nearest field. */
function stoppedText(session: Session, board: Board, { startable }: GeneratorReading): string {
  const { have, need, enough } = wayOut(board);
  if (board.b.raid && !startable) return t('fuel.stoppedRaid');
  if (anyWillDo(session, board) || need === 0) return t(startable ? 'fuel.ready' : 'fuel.stopped');
  if (need === null) return t('fuel.noField', { have });
  return enough ? t(startable ? 'fuel.leave' : 'fuel.stopped') : t('fuel.way', { have, need });
}

/** How a generator stands that runs, in one line, and whether that is bad. */
function stateOf(board: Board, home: Shares): [string, boolean] {
  const { b } = board;
  if (b.raid && anchorMoves(b.travel)) return [t('turret.silent'), true];
  if (b.raid && !b.leverDown) return [t('heart.unarmed'), true];
  if (b.leverDown) return b.raid ? [t('heart.fight'), false] : [t('heart.after'), true];
  const { share } = homeLine(board);
  if (share < 1) return [t('heart.short', { n: Math.floor(100 * share) }), true];
  if (home.kinds.some((k) => k.ones.some((x) => isBad(x.state)))) return [t('heart.lacks'), true];
  return [t('heart.enough'), false];
}

/**
 * The power at home: what it takes at this moment, of how much, and the things that take it. Its colour is
 * bright while the home holds the power (`bright`). `folded` = its bar alone, as in a raid: the fight has the screen.
 */
export function homeHtml(shares: Shares, scale: number, bright: boolean, folded: boolean, { full: output, home }: Pick<GeneratorReading, 'full' | 'home'>): string {
  const { kinds, share } = shares;
  return `<div class="shares home${bright ? '' : ' waits'}"><div class="state"><b data-ask="power">${escape(t('shares.home', { power: kw(home) }))}</b><span class="dim">${escape(t('shares.of', { power: kw(output) }))}</span></div>${powerBar('home', shares, scale, BAR_WIDTH)}${folded ? '' : `<div class="kinds" data-keep="home">${kinds.map((k) => rowHtml(k, share)).join('')}</div>`}</div>`;
}

/** The bar of the turrets, as long as the output: first, empty, what the home has, then those that fire, and what is left to fire with. */
function fightBar(output: number, home: number, on: readonly { id: string; tile: number; draw: number }[], scale: number): string {
  const part = (n: number): string => `width:${((100 * n) / Math.max(1, scale)).toFixed(2)}%`;
  const left = output - home - on.reduce((sum, x) => sum + x.draw, 0);
  return `<div class="bar"><u style="${part(output)}"></u>${home > 0 ? `<i class="gone" style="${part(home)}"></i>` : ''}${on.map((x) => `<i class="fires" style="${part(x.draw)}" data-ask="share.fight.${x.id}.${x.tile}"></i>`).join('')}${left > 0 ? `<i class="left" style="${part(left)}"></i>` : ''}</div>`;
}

/**
 * The power of the turrets (director, 2026-12-26), in the same form as at home and right under it: they begin where the home
 * ends, and what nobody uses is what they can still fire with. They fire with it at any time, and with the lever down with all of it: how many together is said for both. While
 * there is something to shoot at the blocks are the turrets that fire in this tick, and the line counts them.
 */
export function fightHtml(board: Board, shares: Shares, scale: number, { full: output, home, turrets, wasted }: Pick<GeneratorReading, 'full' | 'home' | 'turrets' | 'wasted'>): string {
  const { config, map, b } = board;
  const live = isFought(board);
  const ones = shares.kinds.flatMap((k) => k.ones);
  const [fire, wait] = (['fires', 'noPower'] as const).map((state) => ones.filter((x) => x.state === state).length) as [number, number];
  const on = shares.kinds.flatMap((k) => k.ones.filter((x) => x.state === 'fires').map((x) => ({ id: k.id, tile: x.tiles[0] ?? -1, draw: k.each })));
  const [rest, whole] = [together(config, output - home, map.mount), together(config, output, map.mount)];
  const many = (key: string, can: Span): string => escape(can.least === can.all ? t(`${key}All`) : t(key, { n: spanWords(can), all: can.all }));
  const now = canFire(board) ? (live ? `${escape(t('shares.now', { n: fire }))}${wait > 0 ? ` · <span class="bad">${escape(t('shares.waiting', { n: wait }))}</span>` : ''}` : b.leverDown ? '' : many('shares.withRest', rest)) : escape(t('turret.silent'));
  const sets = live ? [] : examples(config, output, map.mount);
  const told = sets.map((of) => `<span>${escape(of.map(({ def, count }) => t('shares.some', { name: t(`gun.${def}`), n: count })).join(' + '))}</span>`);
  const lever = live && b.leverDown ? '' : many(b.leverDown ? 'shares.withAll' : 'shares.withLever', whole);
  const note = whole.all === 0 ? '' : [now, lever].filter(Boolean).map((x) => `<div class="atOnce">${x}</div>`).join('') + (told.length > 0 ? `<div class="examples dim">${escape(t('shares.examples'))} ${told.join(' · ')}</div>` : '');
  const rows = shares.kinds.map((k) => {
    const blocks = k.ones.map((x) => `<i class="${live ? BLOCK[x.state] ?? 'rests' : ''}" style="width:calc(var(--unit) * ${k.each})" data-ask="share.fight.${k.id}.${x.tiles[0]}"></i>`);
    return `<div class="gun">${columns('fight', k, '', t('shares.each', { power: kw(k.each) }))}<div class="blocks">${blocks.join('')}</div></div>`;
  });
  return `<div class="shares fight${b.leverDown || fire > 0 ? '' : ' waits'}" style="--unit:${(BAR_WIDTH / Math.max(1, scale)).toFixed(4)}px"><div class="state"><b>${escape(t('shares.fight', { power: kw(turrets) }))}</b><span class="dim">${escape(t('shares.unused', { power: kw(wasted) }))}</span></div>${fightBar(output, home, on, scale)}${note}<div class="kinds" data-keep="fight">${rows.join('')}</div></div>`;
}

/** How the block of a turret looks in a fight. */
const BLOCK: Partial<Record<State, string>> = { fires: 'fires', noPower: 'lacks' };

const nameOf = (id: string): string => t(`thing.${id}`);

/** What is to be said of so many things of a kind that has `count` of them. */
function stateText(state: State, n: number, count: number, share: number): string {
  const text = t(`shares.${state}`, { n: Math.floor(100 * share) });
  return escape(state === 'slow' || count === 1 ? text : `${text} ${n}`);
}

const signOf = (id: string): string => (itemSign(id) ? `<svg viewBox="0 0 20 20">${itemSign(id)}</svg>` : pictureOf(id) ? `<img src="${pictureOf(id)}" alt="">` : '<i></i>');

function rowHtml(k: Kind, share: number): string {
  // There is room for the most pressing state. The others are told when the row is pointed at.
  const told = statesOf(k).slice(0, 1);
  return columns('home', k, told.map(([state, n]) => `<span class="${isBad(state) ? 'bad' : ''}">${stateText(state, n, k.ones.length, share)}</span>`).join(' '), t('shares.each', { power: kw(k.each) }));
}

/** A row, for home and fight alike: the kind and its number, a state, what one draws, what all draw. */
function columns(side: 'home' | 'fight', k: Kind, state: string, each: string): string {
  const draw = drawOf(k);
  return `<div class="kind${draw === 0 ? ' still' : ''}" data-ask="share.${side}.${k.id}">${signOf(k.id)}<span>${escape(nameOf(k.id))} <b>${k.ones.length}</b></span><em>${state}</em><i>${escape(each)}</i><b>${escape(kw(draw))}</b></div>`;
}

/** The lever, and what it asks for. Without power it does not ask to be pulled: down it gives the turrets nothing, and nobody brings fuel. */
function leverHtml(session: Session, board: Board, now: GeneratorReading): string {
  const { b } = board;
  const over = session.ended;
  const locked = !b.raid && !b.leverDown;
  const silent = b.raid !== null && !over && !now.running;
  const upForFuel = silent && b.leverDown && !now.startable && canCome(now);
  const hint = t(locked ? 'lever.locked' : upForFuel ? 'lever.raise' : silent ? 'lever.noPower' : !b.leverDown ? 'lever.pull' : !canFire(board) ? 'turret.silent' : b.raid || over ? 'lever.on' : 'lever.raise');
  const state = locked ? 'locked' : b.leverDown ? (upForFuel || (!b.raid && !over) ? 'down raise' : 'down') : over || silent ? '' : 'ready';
  return `<button id="lever" class="${state}" data-does="lever" data-ask="lever" aria-pressed="${b.leverDown}"><span class="slot"><span class="handle"><i></i></span></span><span class="lamp"></span><span class="name">${escape(t('lever.name'))} (L)</span><span class="hint" id="leverHint">${escape(hint)}</span></button>`;
}

function driveHtml(session: Session, board: Board): string {
  const { b, cfg, config } = board;
  const { phase, left, leaving: called } = b.travel;
  const flees = fleesNow(session) || b.travel.fueled;
  const leaving = called || phase === 'moving' || phase === 'folding' || callsOff(session);
  const urgent = !leaving && (leavesNow(fuelPlan(board, session.sky)) || session.sky.dark);
  const hint = t(called ? 'drive.leaving' : awaitsFuel(b.travel) && !b.travel.fueled ? 'drive.thirsty' : `drive.${phase}`, { n: Math.ceil(left / config.tickRate), fold: cfg.travel.foldSeconds, lower: cfg.travel.lowerSeconds });
  const state = [urgent ? 'urgent' : '', leaving ? 'moving' : ''].filter(Boolean).join(' ');
  // In the dark every second counts: one press, and it is off. Else the player points at a place.
  return `<button id="drive" class="${state}" data-does="drive"><b>${escape(t(leaving ? 'drive.anchor' : flees ? 'drive.go' : 'tool.drive'))}${leaving ? '' : ' (M)'}</b><span id="driveHint">${escape(hint)}</span></button>`;
}

/** In one row, once round. */
const ARROWS = [['←', -1, 0], ['↖', -1, -1], ['↑', 0, -1], ['↗', 1, -1], ['→', 1, 0], ['↘', 1, 1], ['↓', 0, 1], ['↙', -1, 1]] as const;

/** Where to in the dark, when a mere direction is enough. */
function courseHtml(session: Session, board: Board): string {
  const { b } = board;
  if (session.ended || !fleesNow(session)) return '';
  const { way } = b.travel;
  return `<div id="course">${ARROWS.map(([arrow, dx, dy]) => `<button class="${way !== null && way.on && Math.sign(way.dx) === dx && Math.sign(way.dy) === dy ? 'on' : ''}" data-course="${dx},${dy}">${arrow}</button>`).join('')}</div>`;
}

/** What a row or a block of the two bars speaks of: `share.<side>.<kind>`, and for a block the first tiles of its things. */
function askedOf(session: Session, board: Board, ask: string): { kind: Kind; ones: One[]; share: number } | null {
  const [what, side, id, tiles] = ask.split('.');
  if (what !== 'share') return null;
  const { kinds, share } = side === 'home' ? homeShares(board) : fightShares(board);
  const kind = kinds.find((k) => k.id === id);
  if (!kind) return null;
  const only = tiles === undefined ? null : new Set(tiles.split('-').map(Number));
  return { kind, share, ones: only ? kind.ones.filter((x) => only.has(x.tiles[0] ?? -1)) : kind.ones };
}

/** Those things on the base: the ones with power or at rest, and the ones that lack it. */
export function tilesOfShare(session: Session, board: Board, ask: string): { fed: number[]; without: number[] } | null {
  const asked = askedOf(session, board, ask);
  if (!asked) return null;
  const lacks = (x: One): boolean => x.draw > 0 && !x.fed;
  // Of a turret that takes several tiles the list knows only the one it goes by.
  const tiles = (ones: One[]): number[] => ones.flatMap((x) => (board.map.mount[String(x.tiles[0])]?.def === asked.kind.id ? turretTiles(board, x.tiles[0] as number) : x.tiles));
  return { fed: tiles(asked.ones.filter((x) => !lacks(x))), without: tiles(asked.ones.filter(lacks)) };
}

/** All states of a row, when there is more to say than fits into it. */
export function shareTip(session: Session, board: Board, ask: string): string {
  const asked = askedOf(session, board, ask);
  if (!asked) return '';
  const states = statesOf({ ...asked.kind, ones: asked.ones });
  return states.length < 2 ? '' : `<b>${escape(nameOf(asked.kind.id))}</b>${states.map(([state, n]) => stateText(state, n, Infinity, asked.share)).join(' · ')}`;
}

/** How many can fire at once, before and after the turret in hand stands there; the second is a warning when it is less. */
export function atOnceHtml([before, after]: readonly [Span, Span]): string {
  const fewer = after.least < before.least || after.most < before.most;
  return `<div class="atOnce">${escape(t('gauge.atOnce', { n: spanWords(before) }))} <b class="${fewer ? 'bad' : ''}">${escape(t('gauge.after', { n: spanWords(after) }))}</b></div>`;
}
