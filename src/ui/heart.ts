/**
 * The generator's card (docs/DECISIONS.md, 2026-12-25, addendum 40): what decides over the whole base is done at the
 * generator. How it stands, how its power is shared out, its fuel, the lever and the way to drive, its next tier.
 */
import type { Board } from '../sim/battle/battle';
import { fuelRate, heldFuel, homeLine, readFuel } from '../sim/battle/devices';
import { fuelPlan } from '../sim/battle/era';
import { awaitsFuel } from '../sim/battle/travel';
import { escape, meter, powerBar } from './bits';
import { SIGNS } from './gizmos';
import { callsOff, fleesNow } from './drive';
import { t } from './i18n';
import { itemSign } from './looks';
import { upgradeHtml } from './generator';
import { pictureOf } from './research';
import type { Session } from './session';
import { fightShares, homeShares, inRows, isFought, type Kind, type Shares } from './shares';

/** Rows of the power at home before the smallest go together: so many fit into the card at 838 x 870. */
const MOST_ROWS = 8;

/** The card. */
export function heartCard(session: Session, board: Board): string {
  const { b, cfg } = board;
  const { store, elsewhere } = readFuel(board);
  const hours = Math.round(cfg.fuel.capacity / fuelRate(board));
  const home = homeShares(board);
  const fight = fightShares(board, session.world.state);
  const [text, bad] = stateOf(session, board, home);
  const head = `<div class="state"><b class="title" data-ask="heart:${hours}">${escape(t('thing.heart'))}</b><span class="held" data-ask="signal">${escape(t('bar.signal'))} ${Math.round(b.signal)}</span></div><div class="${bad ? 'bad' : 'dim'}">${escape(text)}</div>`;
  const fuel = `<div>${meter(t('fuel.store'), heldFuel(board), cfg.fuel.capacity, '#ff9a2e')}<div class="dim">${escape(t('fuel.hours', { n: Math.floor(store) }))} · ${escape(t('fuel.elsewhere', { n: Math.floor(elsewhere) }))}</div></div>`;
  // Both bars on one scale, so that what the generator gives is as long in the one as in the other.
  const scale = Math.max(home.output, home.asked, fight.asked);
  const fought = isFought(board);
  const block = (id: 'home' | 'fight', shares: Shares, now: boolean): string => {
    const over = shares.asked > shares.output;
    return `<div class="shares${now ? '' : ' dimmed'}"><div class="state"><b>${escape(t(id === 'fight' && !fought ? 'shares.ifAll' : `shares.${id}`))}</b><span class="${over ? 'bad' : ''}">${shares.asked} / ${shares.output}</span></div>${powerBar(shares.output, shares.pieces, scale, id)}${inRows(shares.kinds, MOST_ROWS).map((k) => rowHtml(id, k, shares.share)).join('')}</div>`;
  };
  const power = block('home', home, !b.leverDown) + block('fight', fight, b.leverDown);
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
  if (home.kinds.some((k) => k.means !== '')) return [t('heart.lacks'), true];
  return [t(b.travel.phase === 'moving' ? 'heart.drives' : 'heart.enough'), false];
}

function rowHtml(block: string, k: Kind, share: number): string {
  const sign = k.id === 'engine' ? `<svg viewBox="0 0 20 20">${SIGNS.move}</svg>` : itemSign(k.id) ? `<svg viewBox="0 0 20 20">${itemSign(k.id)}</svg>` : pictureOf(k.id) ? `<img src="${pictureOf(k.id)}" alt="">` : '<i></i>';
  const name = k.id === 'engine' || k.id === 'others' ? t(`shares.${k.id}`) : t(`thing.${k.id}`);
  const { fires = 0, off = 0, idle = 0 } = k.fight ?? {};
  const said = k.fight
    ? [fires > 0 ? escape(t('shares.fires', { n: fires })) : '', off > 0 ? `<span class="bad">${escape(t('shares.off', { n: off }))}</span>` : '', idle > 0 ? escape(t('shares.idle', { n: idle })) : ''].filter(Boolean).join(' · ')
    : k.means === '' ? '' : `<span class="bad">${escape(t(`shares.${k.means}`, { n: Math.floor(100 * share) }))}</span>`;
  return `<div class="kind ${k.tone}" data-ask="share.${block}.${k.id}">${sign}<span>${escape(name)}${k.id === 'engine' ? '' : ` <b>${k.count}</b>`}</span><em>${said}</em>${k.fight ? '' : `<b>${k.draw}</b>`}</div>`;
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
  const urgent = !leaving && !fights && (fuelPlan(board, session.sky).advice === 'leave' || session.sky.dark);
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

/** The things on the base a row or a piece speaks of: those with power, and those without. */
export function tilesOfShare(session: Session, board: Board, ask: string): { fed: number[]; without: number[] } | null {
  const [what, block, id] = ask.split('.');
  if (what !== 'share') return null;
  const shares = block === 'home' ? homeShares(board) : fightShares(board, session.world.state);
  const rows = block === 'home' ? inRows(shares.kinds, MOST_ROWS) : shares.kinds;
  // A small kind may stand among the others: its own piece in the bar still lights it up alone.
  const kind = rows.find((k) => k.id === id) ?? shares.kinds.find((k) => k.id === id);
  if (id === 'standby') return { fed: shares.kinds.flatMap((k) => k.tiles), without: [] };
  if (!kind) return null;
  const out = new Set(kind.without);
  return { fed: kind.tiles.filter((x) => !out.has(x)), without: kind.without };
}
