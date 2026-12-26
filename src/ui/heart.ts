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
import { escape, meter, powerBar, sender } from './bits';
import { callsOff, fleesNow } from './drive';
import { t } from './i18n';
import { leavesNow } from './timeWords';
import { itemSign } from './looks';
import { upgradeHtml } from './generator';
import { pictureOf } from './research';
import type { Session } from './session';
import { drawOf, fightShares, homeShares, isBad, isFought, statesOf, type Kind, type One, type Shares, type State } from './shares';
import { examples, spanWords, together, type Span, type Together } from './together';

/** The width of a bar in the card, in pixels (style.css: the card's width less its edges). */
const BAR_WIDTH = 312;

/** The card. */
export function heartCard(session: Session, board: Board): string {
  const { b, cfg } = board;
  const now = readGenerator(board);
  const hours = Math.round(cfg.fuel.capacity / fuelRate(board));
  const home = homeShares(board);
  const fight = fightShares(board);
  const can = together(board.config, fight.output, board.map.mount);
  const [text, bad] = stateOf(session, board, home, can);
  const head = `<div class="state"><b class="title" data-ask="heart:${hours}">${escape(t('thing.heart'))} <small>${escape(t('heart.tier', { n: b.tier }))}</small></b><span class="held" data-ask="signal">${escape(t('bar.signal'))} ${Math.round(b.signal)}</span></div><div class="${bad ? 'bad' : 'dim'}">${escape(text)}</div>`;
  const { ordered } = b.fuel;
  const filled = full(board) && !ordered;
  const fill = sender({ type: 'fuel.fill', on: !ordered }, escape(t(ordered ? 'fuel.filling' : filled ? 'fuel.full' : 'fuel.fill')), ordered, { ask: 'fuel', off: filled });
  const fuel = `<div class="fuel"><div>${meter(t('fuel.store'), heldFuel(board), cfg.fuel.capacity, '#ff9a2e')}<div class="dim">${escape(fuelText(now))}</div></div>${fill}</div>${choiceHtml(now)}`;
  // Both bars on one scale, so that what the generator gives is as long in the one as in the other.
  const scale = Math.max(home.output, home.asked);
  const power = homeHtml(home, scale, !b.leverDown, b.raid !== null) + fightHtml(board, fight, can, scale);
  const pulls = `<div id="pulls">${driveHtml(session, board)}${leverHtml(session, board)}</div>${courseHtml(session, board)}`;
  const raise = upgradeHtml(board);
  const start = startHtml(now);
  // In a raid every second counts: the lever comes first.
  return b.raid ? head + start + pulls + power + fuel + raise : head + start + power + fuel + pulls + raise;
}

/** The one thing to do with a generator that has stopped. */
function startHtml({ running, startable }: GeneratorReading): string {
  return running ? '' : `<div class="raise">${sender({ type: 'generator.start' }, escape(t('generator.start')), false, { off: !startable })}</div>`;
}

/** What is in it of each fuel that it takes, what burns in an hour, and how long that lasts. */
function fuelText({ fuels, burns, engine, hours }: GeneratorReading): string {
  const held = fuels.length > 1 ? fuels.map(({ item, inside }) => `${t(`item.${item}`)} ${inside}`) : [];
  return [...held, t('fuel.burns', { n: burns + engine }), lastsText({ hours })].join(' · ');
}

/** How long the fuel lasts at what burns now. */
export const lastsText = ({ hours }: Pick<GeneratorReading, 'hours'>): string => t('fuel.lasts', { n: Math.floor(hours.store), all: Math.floor(hours.aboard) });

/** Which fuel is brought and burnt first, where there is a choice. */
function choiceHtml({ choice }: GeneratorReading): string {
  if (!choice) return '';
  return `<div class="raise">${(['refinedFirst', 'rawOnly'] as const).map((x) => sender({ type: 'fuel.choose', choice: x }, escape(t(`fuel.choose.${x}`)), x === choice, { ask: 'fuelChoice' })).join('')}</div>`;
}

/** How the generator stands, in one line, and whether that is bad. */
function stateOf(session: Session, board: Board, home: Shares, can: Span): [string, boolean] {
  const { b } = board;
  if (!b.fuel.running) return [t(hasFuel(board) ? 'fuel.ready' : 'fuel.stopped'), true];
  if (b.raid && anchorMoves(b.travel)) return [t('turret.silent'), true];
  if (b.raid && !b.leverDown) return [t('heart.unarmed'), true];
  if (b.leverDown) return b.raid ? [t('heart.fight'), false] : [t('heart.after'), true];
  const { share } = homeLine(board);
  if (share < 1) return [t('heart.short', { n: Math.floor(100 * share) }), true];
  if (home.kinds.some((k) => k.ones.some((x) => isBad(x.state)))) return [t('heart.lacks'), true];
  const moving = b.travel.phase === 'moving';
  if (can.least === can.all) return [t(moving ? 'heart.drives' : 'heart.enough'), false];
  // Plenty at home says nothing about a fight.
  return [t(moving ? 'heart.drivesButFight' : 'heart.butFight', { n: spanWords(can), all: can.all }), false];
}

/** How the power is shared out at home. Its colour is bright while the home holds the power (`now`). `folded` = its bar alone, as in a raid: the fight has the screen. */
export function homeHtml(shares: Shares, scale: number, now: boolean, folded = false): string {
  const { asked, output, kinds, share } = shares;
  return `<div class="shares home${now ? '' : ' waits'}"><div class="state"><b>${escape(t('shares.home'))}</b><span class="${asked > output ? 'bad' : ''}">${asked} / ${output} kW</span></div>${powerBar('home', shares, scale, BAR_WIDTH)}${folded ? '' : `<div class="kinds" data-keep="home">${kinds.map((k) => rowHtml(k, share)).join('')}</div>`}</div>`;
}

/** The bar of the turrets, as long as what they may have: those that fire (`on`, with what each draws), and what is left. */
function fightBar(output: number, on: readonly { id: string; tile: number; draw: number }[], scale: number): string {
  const part = (n: number): string => `width:${((100 * n) / Math.max(1, scale)).toFixed(2)}%`;
  const left = output - on.reduce((sum, x) => sum + x.draw, 0);
  return `<div class="bar"><u style="${part(output)}"></u>${on.map((x) => `<i class="fires" style="${part(x.draw)}" data-ask="share.fight.${x.id}.${x.tile}"></i>`).join('')}${left > 0 ? `<i class="left" style="${part(left)}"></i>` : ''}</div>`;
}

/**
 * The power of the turrets (director, 2026-12-26), in the same form as at home. Its bar is as long as the
 * output, or in a raid with the lever up as what the home leaves over. In a raid the blocks in it are the turrets that fire in this tick.
 * Under it how many can fire together, and in a fight how many do; each row shows its turrets on the scale of the bar.
 */
export function fightHtml(board: Board, shares: Shares, can: Together, scale: number): string {
  const { config, map } = board;
  const fought = isFought(board);
  const ones = shares.kinds.flatMap((k) => k.ones);
  const [fire, wait] = (['fires', 'noPower'] as const).map((state) => ones.filter((x) => x.state === state).length) as [number, number];
  const on = shares.kinds.flatMap((k) => k.ones.filter((x) => x.state === 'fires').map((x) => ({ id: k.id, tile: x.tiles[0] ?? -1, draw: k.each })));
  const all = `<span class="dim">${escape(t('shares.ifAll', { n: shares.kinds.reduce((sum, k) => sum + k.each * k.ones.length, 0) }))}</span>`;
  const now = `${escape(t('shares.now', { n: fire }))}${wait > 0 ? ` · <span class="bad">${escape(t('shares.waiting', { n: wait }))}</span>` : ''}`;
  const some = can.least === can.all ? escape(t('shares.together')) : `${escape(t('shares.atOnce', { n: spanWords(can), all: can.all }))}`;
  const sets = fought ? [] : examples(config, shares.output, map.mount);
  const told = sets.map((of) => `<span>${escape(of.map(({ def, count }) => t('shares.some', { name: t(`gun.${def}`), n: count })).join(' + '))}</span>`);
  const note = can.all === 0 ? '' : `<div class="atOnce">${fought ? now : some}</div>${told.length > 0 ? `<div class="examples dim">${escape(t('shares.examples'))} ${told.join(' · ')}</div>` : ''}`;
  const rows = shares.kinds.map((k) => {
    const blocks = k.ones.map((x) => `<i class="${fought ? BLOCK[x.state] ?? 'rests' : ''}" style="width:calc(var(--unit) * ${k.each})" data-ask="share.fight.${k.id}.${x.tiles[0]}"></i>`);
    return `<div class="gun">${columns('fight', k, '', t('shares.each', { n: k.each }))}<div class="blocks">${blocks.join('')}</div></div>`;
  });
  return `<div class="shares fight${board.b.leverDown ? '' : ' waits'}" style="--unit:${(BAR_WIDTH / Math.max(1, scale)).toFixed(4)}px"><div class="state"><b>${escape(t('shares.fight'))}</b>${all}</div><div class="split">${escape(t('shares.split', { spare: can.spare }))}</div>${fightBar(shares.output, on, scale)}${note}<div class="kinds" data-keep="fight">${rows.join('')}</div></div>`;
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
  return columns('home', k, told.map(([state, n]) => `<span class="${isBad(state) ? 'bad' : ''}">${stateText(state, n, k.ones.length, share)}</span>`).join(' '), t('shares.each', { n: k.each }));
}

/** A row, for home and fight alike: the kind and its number, a state, what one draws, what all draw. */
function columns(side: 'home' | 'fight', k: Kind, state: string, each: string): string {
  const draw = drawOf(k);
  return `<div class="kind${draw === 0 ? ' still' : ''}" data-ask="share.${side}.${k.id}">${signOf(k.id)}<span>${escape(nameOf(k.id))} <b>${k.ones.length}</b></span><em>${state}</em><i>${escape(each)}</i><b>${draw}</b></div>`;
}

function leverHtml(session: Session, board: Board): string {
  const { b } = board;
  const over = session.ended;
  const locked = !b.raid && !b.leverDown;
  const waits = b.leverDown && anchorMoves(b.travel);
  const hint = t(locked ? 'lever.locked' : !b.leverDown ? 'lever.pull' : waits ? 'turret.silent' : b.raid || over ? 'lever.on' : 'lever.raise');
  const state = locked ? 'locked' : b.leverDown ? (!b.raid && !over ? 'down raise' : 'down') : over ? '' : 'ready';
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
