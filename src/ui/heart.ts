/**
 * The generator's card (docs/DECISIONS.md, 2026-12-25, addendum 40): what decides over the whole base is done at the
 * generator. How it stands, how its power is shared out, its fuel, the lever and the way to drive, its next tier.
 */
import type { Board } from '../sim/battle/battle';
import { fuelRate, full, heldFuel, homeLine, readFuel } from '../sim/battle/devices';
import { fuelPlan } from '../sim/battle/era';
import { atOnce } from '../sim/battle/power';
import { awaitsFuel } from '../sim/battle/travel';
import { escape, meter, powerBar, sender } from './bits';
import { SIGNS } from './gizmos';
import { callsOff, fleesNow } from './drive';
import { t } from './i18n';
import { leavesNow } from './timeWords';
import { itemSign } from './looks';
import { upgradeHtml } from './generator';
import { pictureOf } from './research';
import type { Session } from './session';
import { drawOf, fightShares, homeShares, isBad, isFought, statesOf, type Kind, type One, type Shares, type State } from './shares';

/** The width of a bar in the card, in pixels (style.css: the card's width less its edges). */
const BAR_WIDTH = 312;

/** The card. */
export function heartCard(session: Session, board: Board): string {
  const { b, cfg } = board;
  const { store, elsewhere } = readFuel(board);
  const hours = Math.round(cfg.fuel.capacity / fuelRate(board));
  const home = homeShares(board);
  const fight = fightShares(board, session.world.state);
  const [text, bad] = stateOf(session, board, home);
  const head = `<div class="state"><b class="title" data-ask="heart:${hours}">${escape(t('thing.heart'))} <small>${escape(t('heart.tier', { n: b.tier }))}</small></b><span class="held" data-ask="signal">${escape(t('bar.signal'))} ${Math.round(b.signal)}</span></div><div class="${bad ? 'bad' : 'dim'}">${escape(text)}</div>`;
  const { ordered } = b.fuel;
  const filled = full(board) && !ordered;
  const fill = sender({ type: 'fuel.fill', on: !ordered }, escape(t(ordered ? 'fuel.filling' : filled ? 'fuel.full' : 'fuel.fill')), ordered, { ask: 'fuel', off: filled });
  const fuel = `<div class="fuel"><div>${meter(t('fuel.store'), heldFuel(board), cfg.fuel.capacity, '#ff9a2e')}<div class="dim">${escape(t('fuel.hours', { n: Math.floor(store) }))} · ${escape(t('fuel.elsewhere', { n: Math.floor(elsewhere) }))}</div></div>${fill}</div>`;
  const can = atOnce(board.config, fight.output, board.map.mount);
  // Both bars on one scale, so that what the generator gives is as long in the one as in the other.
  const scale = Math.max(home.output, home.asked, fight.asked);
  const power = sharesHtml('home', t('shares.home'), home, scale, !b.leverDown, b.raid !== null) + sharesHtml('fight', t(isFought(board) ? 'shares.fight' : 'shares.ifAll'), fight, scale, b.leverDown, false, can.all > 0 ? `<div class="atOnce">${escape(t('shares.atOnce', { n: can.can, all: can.all }))}</div>` : '');
  const pulls = `<div id="pulls">${driveHtml(session, board)}${leverHtml(session, board)}</div>${courseHtml(session, board)}`;
  const raise = upgradeHtml(board);
  // In a raid every second counts: the lever comes first.
  return b.raid ? head + pulls + power + fuel + raise : head + power + fuel + pulls + raise;
}

/** How the generator stands, in one line, and whether that is bad. */
function stateOf(session: Session, board: Board, home: Shares): [string, boolean] {
  const { b } = board;
  if (b.raid && !b.leverDown) return [t('heart.unarmed'), true];
  if (b.leverDown) return b.travel.phase !== 'anchored' ? [t('lever.anchoring'), true] : b.raid ? [t('heart.fight'), false] : [t('heart.after'), true];
  const { share } = homeLine(board);
  if (share < 1) return [t('heart.short', { n: Math.floor(100 * share) }), true];
  if (home.kinds.some((k) => k.ones.some((x) => isBad(x.state)))) return [t('heart.lacks'), true];
  return [t(b.travel.phase === 'moving' ? 'heart.drives' : 'heart.enough'), false];
}

/** How the power is shared out on one `side`: the same for both but for the colour, which is bright on the side that holds `now`. `folded` = its bar alone, as for the home in a raid: the fight has the screen. `note` = a line under the bar. */
export function sharesHtml(side: 'home' | 'fight', name: string, shares: Shares, scale: number, now: boolean, folded = false, note = ''): string {
  const { asked, output, kinds, share } = shares;
  return `<div class="shares ${side}${now ? '' : ' waits'}"><div class="state"><b>${escape(name)}</b><span class="${asked > output ? 'bad' : ''}">${asked} / ${output}</span></div>${powerBar(side, shares, scale, BAR_WIDTH)}${note}${folded ? '' : `<div class="kinds" data-keep="${side}">${kinds.map((k) => rowHtml(side, k, share)).join('')}</div>`}</div>`;
}

const nameOf = (id: string): string => t(id === 'engine' ? 'shares.engine' : `thing.${id}`);

/** What is to be said of so many things of a kind that has `count` of them. */
function stateText(state: State, n: number, count: number, share: number): string {
  const text = t(`shares.${state}`, { n: Math.floor(100 * share) });
  return escape(state === 'slow' || count === 1 ? text : `${text} ${n}`);
}

function rowHtml(side: string, k: Kind, share: number): string {
  const sign = k.id === 'engine' ? `<svg viewBox="0 0 20 20">${SIGNS.move}</svg>` : itemSign(k.id) ? `<svg viewBox="0 0 20 20">${itemSign(k.id)}</svg>` : pictureOf(k.id) ? `<img src="${pictureOf(k.id)}" alt="">` : '<i></i>';
  const states = statesOf(k);
  // There is room for the most pressing state, and beside a bad one for how many fire. The others are told when the row is pointed at.
  const told = states.filter(([state], i) => i === 0 || (state === 'fires' && isBad(states[0]![0])));
  const draw = drawOf(k);
  return `<div class="kind${draw === 0 ? ' still' : ''}" data-ask="share.${side}.${k.id}">${sign}<span>${escape(nameOf(k.id))} <b>${k.ones.length}</b></span><em>${told.map(([state, n]) => `<span class="${isBad(state) ? 'bad' : ''}">${stateText(state, n, k.ones.length, share)}</span>`).join(' ')}</em><i>${escape(t('shares.each', { n: k.each }))}</i><b>${draw}</b></div>`;
}

function leverHtml(session: Session, board: Board): string {
  const { b } = board;
  const over = session.ended;
  const locked = !b.raid && !b.leverDown;
  const waits = b.leverDown && b.travel.phase !== 'anchored';
  const hint = t(locked ? 'lever.locked' : !b.leverDown ? 'lever.pull' : waits ? 'lever.anchoring' : b.raid || over ? 'lever.on' : 'lever.raise');
  const state = locked ? 'locked' : b.leverDown ? (!b.raid && !over ? 'down raise' : 'down') : over ? '' : 'ready';
  return `<button id="lever" class="${state}" data-does="lever" data-ask="lever" aria-pressed="${b.leverDown}"><span class="slot"><span class="handle"><i></i></span></span><span class="lamp"></span><span class="name">${escape(t('lever.name'))} (L)</span><span class="hint" id="leverHint">${escape(hint)}</span></button>`;
}

function driveHtml(session: Session, board: Board): string {
  const { b, cfg, config } = board;
  const { phase, left, leaving: called } = b.travel;
  const flees = fleesNow(session);
  const leaving = called || phase === 'moving' || phase === 'folding' || callsOff(session);
  const fights = b.raid !== null && b.leverDown;
  const urgent = !leaving && !fights && (leavesNow(fuelPlan(board, session.sky)) || session.sky.dark);
  const hint = t(called ? 'drive.leaving' : awaitsFuel(b.travel) ? 'drive.thirsty' : `drive.${phase}`, { n: Math.ceil(left / config.tickRate), fold: cfg.travel.foldSeconds, lower: cfg.travel.lowerSeconds });
  const state = [urgent ? 'urgent' : '', leaving ? 'moving' : '', fights && !leaving ? 'locked' : ''].filter(Boolean).join(' ');
  // In the dark every second counts: one press, and it is off. Else the player points at a place.
  return `<button id="drive" class="${state}" data-does="drive"><b>${escape(t(leaving ? 'drive.anchor' : flees ? 'drive.go' : 'tool.drive'))}${leaving ? '' : ' (M)'}</b><span id="driveHint">${escape(hint)}</span></button>`;
}

/** In one row, once round. */
const ARROWS = [['←', -1, 0], ['↖', -1, -1], ['↑', 0, -1], ['↗', 1, -1], ['→', 1, 0], ['↘', 1, 1], ['↓', 0, 1], ['↙', -1, 1]] as const;

/** Where to in the dark, when a mere direction is enough. */
function courseHtml(session: Session, board: Board): string {
  const { b } = board;
  if (session.ended || !fleesNow(session) || (b.raid && b.leverDown)) return '';
  const { way } = b.travel;
  return `<div id="course">${ARROWS.map(([arrow, dx, dy]) => `<button class="${way !== null && way.on && Math.sign(way.dx) === dx && Math.sign(way.dy) === dy ? 'on' : ''}" data-course="${dx},${dy}">${arrow}</button>`).join('')}</div>`;
}

/** What a row or a block of the two bars speaks of: `share.<side>.<kind>`, and for a block the first tiles of its things. */
function askedOf(session: Session, board: Board, ask: string): { kind: Kind; ones: One[]; share: number } | null {
  const [what, side, id, tiles] = ask.split('.');
  if (what !== 'share') return null;
  const { kinds, share } = side === 'home' ? homeShares(board) : fightShares(board, session.world.state);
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
  return { fed: asked.ones.filter((x) => !lacks(x)).flatMap((x) => x.tiles), without: asked.ones.filter(lacks).flatMap((x) => x.tiles) };
}

/** All states of a row, when there is more to say than fits into it. */
export function shareTip(session: Session, board: Board, ask: string): string {
  const asked = askedOf(session, board, ask);
  if (!asked) return '';
  const states = statesOf({ ...asked.kind, ones: asked.ones });
  return states.length < 2 ? '' : `<b>${escape(nameOf(asked.kind.id))}</b>${states.map(([state, n]) => stateText(state, n, Infinity, asked.share)).join(' · ')}`;
}

/** How many can fire at once, before and after the turret in hand stands there; the second is a warning when it is less. */
export function atOnceHtml([before, after]: readonly [number, number]): string {
  return `<div class="atOnce">${escape(t('gauge.atOnce', { n: before }))} <b class="${after < before ? 'bad' : ''}">${escape(t('gauge.after', { n: after }))}</b></div>`;
}
