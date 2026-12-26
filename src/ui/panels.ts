/** The panels of the otters' day: an otter's state, the table of work, orders, food, crops and rooms. */
import { timesBed } from './layers';
import { COLUMNS, MARKS, type Activity, type DeviceDef, type Diet, type Mark, type Shift } from '../config';
import { nobodyMay, type Board } from '../sim/battle/battle';
import { calendarTick, hourTicks } from '../sim/battle/calendar';
import { careLacks, helperOf, recovery } from '../sim/battle/care';
import { footprint, objectDef, roomAt, roomLack } from '../sim/battle/derive';
import { cropGives, cropGoal, harvestFits } from '../sim/battle/crops';
import { asksNothing, foodDays, isDish, plainOnly, stockOf } from '../sim/battle/food';
import { amountOf, kindsIn, materials, rackAt, rackGroup, total, volumeOf } from '../sim/battle/goods';
import { homePower, inputsOf } from '../sim/battle/devices';
import { cropLeaves } from '../sim/battle/jobs';
import { plansTake } from '../sim/battle/turns';
import { isOpen } from '../sim/battle/research';
import { cureOver, moodGoal, moodReasons } from '../sim/battle/needs';
import type { Crop, DeckObject, Goods, Otter } from '../sim/battle/types';
import { healPerHour, injuryOf, painOf } from '../sim/battle/wounds';
import { amounts, escape, meter, otterFace, sender, swatch, toTable } from './bits';
import { cropBy, cropWayButtons, orderBy, orderNumber, wayButtons, type Step } from './making';
import { known } from './research';
import { shade, skillsHtml } from './skills';
import type { Gizmo } from './gizmos';
import type { GameCommand } from '../sim/types';
import { t } from './i18n';
import { BLEEDS, DOWN, healthColor, itemLook, MOOD_COLORS, OTTER_SCARVES } from './looks';
import { lockText } from './research';
import type { Session } from './session';

const SHIFTS: readonly Shift[] = ['day', 'night'];
const DIETS: readonly Diet[] = ['normal', 'sparing', 'luxury'];
/** The ways to eat there are by now. */
const dietsOf = ({ cfg, b }: Board): Diet[] => DIETS.filter((x) => b.research.done.includes(cfg.day.diets[x].needs ?? '') || !cfg.day.diets[x].needs);
const ACTIVITIES: readonly Activity[] = ['normal', 'overwork', 'cure'];
/** In which order work is taken; an empty cell is never done [director 2026-12-25]. */
export const MARK_SIGNS: Record<Mark, string> = { first: '1', normal: '2', helping: '3', never: '' };

/** The bed an otter lies in. It is seen with its head on the pillow, wherever it climbed in. */
export function bedUnder({ b, cfg, d }: Board, o: Otter): DeckObject | undefined {
  if (o.cost > 0 || !(o.asleep || (o.down && o.bed >= 0))) return undefined;
  return b.objects.find((x) => objectDef(cfg, x).bed && d.objectOn[o.y * d.width + o.x] === x.id);
}

/** The otters at a place of the flat map (in tiles), the nearest first, by id. One that lies in a bed is there with its whole body. */
export function ottersAt(session: Session, x: number, y: number): number[] {
  const board = session.board();
  const { width } = board.d;
  const found: { id: number; far: number }[] = [];
  for (const o of board.b.otters) {
    const bed = bedUnder(board, o);
    const at = session.spot('otter', o.id);
    if (bed) {
      const tiles = footprint(objectDef(board.cfg, bed), bed.tile, bed.turned, width);
      if (!tiles.includes(Math.floor(y) * width + Math.floor(x))) continue;
      found.push({ id: o.id, far: Math.min(...tiles.map((t) => Math.hypot((t % width) + 0.5 - x, Math.floor(t / width) + 0.5 - y))) });
    } else if (at) {
      const far = Math.hypot(at.x + 0.5 - x, at.y + 0.5 - y);
      if (far < 0.62) found.push({ id: o.id, far });
    }
  }
  return found.sort((p, q) => p.far - q.far).map(({ id }) => id);
}

/** Which step of the mood this is, 0 = the lowest. */
export function moodStep(board: Board, mood: number): number {
  return Math.max(0, board.cfg.day.mood.steps.filter((s) => mood >= s.from).length - 1);
}

/** The colour of a mood: one for each of its steps. */
export function moodColor(board: Board, mood: number): string {
  return MOOD_COLORS[moodStep(board, mood)] ?? '#ffffff';
}

export interface NeedMark {
  need: 'hunger' | 'rest';
  /** 0-1. */
  strength: number;
}

/** The most urgent need of an otter, when it is urgent (docs/design/raids-screen.md, 2.4.3). */
export function needMark(o: Otter): NeedMark | null {
  if (o.down) return null;
  const hunger = 1 - o.hunger / 15;
  const rest = o.asleep ? 0 : 1 - o.rest / 10;
  if (hunger <= 0 && rest <= 0) return null;
  return hunger >= rest ? { need: 'hunger', strength: hunger } : { need: 'rest', strength: rest };
}

/** How much of an item the top of the screen counts. Fuel: what can still go into the generator; what is in it is told there. */
export function aboard({ b, cfg }: Board, item: string): number {
  return b.objects.reduce((sum, o) => sum - (objectDef(cfg, o).fuelStore ? amountOf(o.holds, item) : 0), total(b, item));
}

/** The face on its body, the first that fits (docs/design/raids-screen.md, 2.4.2). Sleepy is what its mood calls so (docs/design/otters-day.md, 13.6). */
export function faceOf(board: Board, o: Otter): 'warning' | 'tired' | 'happy' | 'calm' {
  const { day } = board.cfg;
  const lowest = day.mood.steps[1]?.from ?? 0;
  if (o.mood < lowest || o.hunger === 0 || painOf(board, o) !== 0) return 'warning';
  if (o.rest < day.rest.low || o.exhaustion >= day.exhaustion.noticeFrom) return 'tired';
  return o.mood > 50 ? 'happy' : 'calm';
}

const percent = (share: number): number => Math.round(100 * share);

/** Hours a worn-out otter still has to sleep. */
function sleepLeft(board: Board, o: Otter): number {
  const { exhaustion } = board.cfg.day;
  return Math.max(1, Math.ceil((o.exhaustion - exhaustion.restedBelow) * exhaustion.fadeHours));
}

function moodHtml(session: Session, board: Board, o: Otter): string {
  const now = calendarTick(board.b, session.world.clock);
  const goal = Math.round(moodGoal(board, o));
  const mood = Math.round(o.mood);
  const rows = moodReasons(board, o)
    .filter((r) => r.mood !== 0)
    .map((r) => {
      const hours = r.until < 0 ? '' : t('span.hours', { h: Math.max(1, Math.ceil((r.until - now) / hourTicks(board.config))) });
      return `<tr><td class="${r.mood > 0 ? 'fine' : 'bad'}">${r.mood > 0 ? '+' : '−'}${Math.abs(r.mood)}</td><td>${escape(t(`mood.${r.id}`))}</td><td class="dim">${escape(hours)}</td></tr>`;
    });
  const arrow = goal > mood ? '↗' : goal < mood ? '↘' : '';
  const color = moodColor(board, o.mood);
  return `<div class="meter" data-ask="mood"><span>${escape(t('otter.mood'))}</span><em style="color:${color}">${mood}${arrow === '' ? '' : ` ${arrow} ${goal}`}</em><div><u style="width:${mood}%;background:${color}"></u></div></div>
    ${rows.length > 0 ? `<table class="why">${rows.join('')}</table>` : ''}`;
}

/** The bar of its health, 0-1, and its colour: down comes before bleeding, that before the rest (docs/design/body-rooms-care.md, 18.2). */
export function healthBar(board: Board, o: Otter): { share: number; color: string } {
  if (o.down) return { share: recovery(board, o), color: DOWN };
  const share = Math.max(0, o.hp / board.cfg.otter.hp);
  return { share, color: o.bleeding > 0 ? BLEEDS : healthColor(share) };
}

/** Health as the screen tells it: never less than nothing. */
const healthOf = (o: Otter): number => Math.max(0, Math.ceil(o.hp));

/** What a hurt otter on its feet has, in a few words; '' = nothing. */
export function woundText(o: Otter): string {
  return [...(o.bleeding > 0 ? [t('health.bleeds')] : []), ...(o.injury !== '' ? [t(`injury.${o.injury}`)] : [])].join(' · ');
}

/** The bar of health on the card, and beneath it what is wrong. One that is down has it in the line beneath its name. */
export function healthHtml(board: Board, o: Otter): string {
  if (o.hp >= board.cfg.otter.hp && o.bleeding === 0) return '';
  const wound = woundText(o);
  return (o.down ? '' : meter(t('otter.health'), healthOf(o), board.cfg.otter.hp, healthBar(board, o).color)) + (wound ? `<div class="bad">${escape(wound)}</div>` : '');
}

const one = (n: number): number => Math.round(10 * n) / 10;

/** The page of its wounds: how well it is, how fast it bleeds or heals, and what an injury does to it. */
export function woundsHtml(board: Board, o: Otter): string {
  const { cfg, b } = board;
  const { wounds, day } = cfg;
  const { color } = healthBar(board, o);
  const rows: string[] = [];
  const row = (name: string, value: string, share: number, tint: string): void => void rows.push(`<div class="meter"><span>${escape(name)}</span><em>${escape(value)}</em><div><u style="width:${Math.round(100 * Math.min(1, share))}%;background:${tint}"></u></div></div>`);
  const line = (text: string, bad = false): void => void rows.push(`<div class="${bad ? 'bad' : 'dim'}">${escape(text)}</div>`);
  if (o.down) row(t('health.recovery'), `${Math.floor(100 * recovery(board, o))}%`, recovery(board, o), color);
  else row(t('otter.health'), `${healthOf(o)} / ${cfg.otter.hp}`, o.hp / cfg.otter.hp, color);
  const most = Math.max(...Object.values(day.rooms).map((r) => r.patients?.healPerHour ?? 0), ...Object.values(cfg.objects).map((x) => x.healPerHour));
  if (o.bleeding > 0) {
    row(t('health.bleeding'), t('health.perSecond', { n: Math.max(0.1, one(o.bleeding)) }), o.bleeding / wounds.bleed.most, BLEEDS);
    if (!o.down) line(t('health.fallsIn', { n: Math.ceil(o.hp / o.bleeding) }), true);
    line(t('health.whileBleeding'));
  } else if (o.hp < cfg.otter.hp) {
    const heals = healPerHour(board, o);
    row(t('health.healing'), t('health.perHour', { n: one(heals) }), heals / most, '#5dff9a');
    if (heals === 0) line(t('health.lieDown'));
    else if (o.down && o.hp < wounds.upFrom && o.malnutrition < day.malnutrition.upBelow && o.exhaustion < day.exhaustion.restedBelow) line(t('health.upIn', { n: Math.max(1, Math.ceil((wounds.upFrom - o.hp) / heals)) }));
  } else line(t('health.fine'));
  const injury = injuryOf(board, o);
  if (injury) {
    const less = (share: number): number => percent(1 - share);
    rows.push(`<div class="bad">${escape(t(`injury.${o.injury}`))}</div>`);
    line(`${t(`injury.${o.injury}.about`, { walk: less(injury.walk), work: less(injury.work), shots: less(injury.fireRate), taken: percent(injury.taken - 1), hit: percent(-injury.hit), mood: -injury.mood })} ${t('injury.over', { n: wounds.injuryOver })}`);
  }
  return `<div class="needs wounds">${rows.join('')}</div>`;
}

/** Why an otter is down or bleeds still, and who sees to it. '' = it needs nobody. */
export function patientHtml(board: Board, o: Otter): string {
  if (!o.down && o.bleeding === 0) return '';
  const { malnutrition, exhaustion } = board.cfg.day;
  const lines: string[] = [];
  if (o.malnutrition >= malnutrition.upBelow) lines.push(t('patient.malnourished', { n: percent(o.malnutrition), below: percent(malnutrition.upBelow) }));
  if (o.exhaustion >= exhaustion.restedBelow) lines.push(t('patient.exhausted', { n: percent(o.exhaustion), below: percent(exhaustion.restedBelow) }));
  const helper = helperOf(board, o);
  if (helper?.care) lines.push(t(`patient.${helper.care.kind}`, { name: t(helper.name) }));
  lines.push(...careLacks(board, o).map((why) => t(`patient.${why}`)));
  const send = helper || (o.bed >= 0 && o.bleeding === 0) ? '' : board.b.otters.filter((x) => !x.down && x !== o).map((x) => sender({ type: 'otter.help', otter: x.id, patient: o.id }, escape(t('patient.send', { name: t(x.name) })))).join('');
  return `${lines.length > 0 ? `<div class="bad">${lines.map((line) => `<div>${escape(line)}</div>`).join('')}</div>` : ''}${send ? `<div class="row">${send}</div>` : ''}`;
}

/** The pages of an otter's card: what it feels and why, how its wounds are, and what it can do. '' = none is open. */
export const OTTER_TABS = ['state', 'health', 'skills'] as const;
export type OtterTab = (typeof OTTER_TABS)[number] | '';

/** The row to choose a page. A second click closes it. */
export function tabsHtml(open: OtterTab): string {
  return `<div class="tabs">${OTTER_TABS.map((tab) => `<button class="${tab === open ? 'on' : ''}" data-tab="${tab}">${escape(t(`tab.${tab}`))}</button>`).join('')}</div>`;
}

export function pageHtml(session: Session, board: Board, o: Otter, open: OtterTab): string {
  return open === '' ? '' : `<div class="page">${open === 'state' ? needsHtml(session, board, o) : open === 'health' ? woundsHtml(board, o) : skillsHtml(board, o)}</div>`;
}

/** The page of its needs: the mood, where it goes and why, and what wears it out. How full and how rested it is stands in the bars of the card. */
export function needsHtml(session: Session, board: Board, o: Otter): string {
  const parts: string[] = [moodHtml(session, board, o)];
  const { malnutrition } = board.cfg.day;
  if (o.exhaustion > 0.005) parts.push(meter(t('otter.exhaustion'), percent(o.exhaustion), 100, '#d8763a', '%'));
  if (o.malnutrition > 0.005) parts.push(meter(t('otter.malnutrition'), percent(o.malnutrition), 100, o.malnutrition >= malnutrition.critical ? '#ff5a4c' : '#d8763a', '%'));
  if (o.wornOut) parts.push(`<div class="bad">${escape(t('otter.wornOut', { n: sleepLeft(board, o) }))}</div>`);
  return `<div class="needs">${parts.join('')}</div>`;
}

/** Its switches: a click turns one on to its next setting, the other button back. What it stands on says what it costs under the mouse. */
export function switches(board: Board, o: Otter): Gizmo[] {
  const one = <K extends 'activity' | 'diet' | 'shift'>(kind: K, sign: Gizmo['sign'], all: readonly Otter[K][]): Gizmo => {
    const set = (by: number) => ({ type: `otter.${kind}`, otter: o.id, [kind]: step(all, o[kind], by) }) as never;
    return { sign, name: t(`${kind}.name`), is: t(`${kind}.${o[kind]}`), on: o[kind] !== all[0], ask: `${kind}.${o[kind]}${kind === 'activity' && !(all as readonly string[]).includes('cure') ? '.noCure' : ''}`, send: set(1), back: set(-1) };
  };
  return [one('activity', 'activity', cures(board, [o])), one('diet', 'diet', dietsOf(board)), one('shift', o.shift === 'night' ? 'night' : 'day', SHIFTS)];
}

// ------------------------------------------------------------------------------------------------
// The table of work
// ------------------------------------------------------------------------------------------------

function step<T>(all: readonly T[], is: T, by: number): T {
  return all[(all.indexOf(is) + by + all.length) % all.length] as T;
}

/** A switch that a click turns on to its next setting. `–` = the otters differ, and the click sets them all to the first. */
function swap<K extends 'shift' | 'diet' | 'activity'>(kind: K, all: readonly Otter[K][], crew: readonly Otter[], id: number): string {
  const is = crew[0]?.[kind] as Otter[K];
  const same = crew.every((o) => o[kind] === is);
  const set = (by: number) => ({ type: `otter.${kind}`, otter: id, [kind]: same ? step(all, is, by) : all[0] }) as never;
  return `<td>${sender(set(1), same ? escape(t(`${kind}.${is}`)) : '–', same && is !== all[0], { ...(same ? { ask: `${kind}.${is}${kind === 'activity' && !(all as readonly string[]).includes('cure') ? '.noCure' : ''}` } : {}), back: set(-1) })}</td>`;
}

/** Rest cure is offered while there is something to cure. */
function cures(board: Board, crew: readonly Otter[]): Otter['activity'][] {
  return ACTIVITIES.filter((a) => a !== 'cure' || crew.some((o) => o.activity === 'cure' || !cureOver(board, o)));
}

/** One window: who does what, and how readily. */
export function tableHtml(board: Board): string {
  const head = COLUMNS.map((c) => `<th data-ask="column.${c}">${escape(t(`column.${c}`))}</th>`).join('');
  const rows = board.b.otters.map((o, i) => {
    const cells = COLUMNS.map((column) => {
      const is = o.marks[column];
      const skill = board.cfg.skills.columns[column];
      const set = (by: number) => ({ type: 'otter.mark', otter: o.id, column, mark: step(MARKS, is, by) }) as const;
      // The wheel stops at both ends, a click goes round.
      const ends = `${is === MARKS[0] ? ' data-top="1"' : ''}${is === MARKS[MARKS.length - 1] ? ' data-end="1"' : ''}`;
      return `<td class="mark ${is} ${shade(skill ? o.skills[skill].level : null)}"${ends}>${sender(set(1), MARK_SIGNS[is], false, { ask: skill ? `skill.${o.id}.${skill}.${is}` : `mark.${is}`, back: set(-1) })}${skill ? `<i>${o.skills[skill].level}</i>` : ''}</td>`;
    });
    return `<tr><td class="who">${otterFace(OTTER_SCARVES[i % OTTER_SCARVES.length] as string, moodStep(board, o.mood), o.coat)}<span>${escape(t(o.name))}</span></td>${cells.join('')}${swap('shift', SHIFTS, [o], o.id)}${swap('activity', cures(board, [o]), [o], o.id)}${swap('diet', dietsOf(board), [o], o.id)}</tr>`;
  });
  // One row that sets the switches of everybody.
  const { otters } = board.b;
  const all = `<tr class="all"><td class="who" colspan="${COLUMNS.length + 1}">${escape(t('table.all'))}</td>${swap('shift', SHIFTS, otters, -1)}${swap('activity', cures(board, otters), otters, -1)}${swap('diet', dietsOf(board), otters, -1)}</tr>`;
  return `<b class="title" data-ask="table">${escape(t('table.title'))}</b>
    <table class="jobs"><tr><th></th>${head}<th>${escape(t('shift.name'))}</th><th>${escape(t('activity.name'))}</th><th>${escape(t('diet.name'))}</th></tr>${rows.join('')}${all}</table>`;
}

// ------------------------------------------------------------------------------------------------
// Cards
// ------------------------------------------------------------------------------------------------

/** What a price asks for beyond what there is. */
export interface Lacks {
  /** The kinds of which there is less aboard than that. */
  missing: string[];
  /** The kinds of which there is enough aboard, but not beside what other plans take, themselves or through what is made for them [director 2026-12-25]. */
  claimed: string[];
  /** How much less there is aboard than that, of the kinds in `missing`. */
  less: Goods;
}

export function lacks(board: Board, cost: Goods): Lacks {
  const { b, cfg } = board;
  /** How much of each kind is lacking when so much is left, and so much of that goes elsewhere. */
  const short = (left: (item: string) => number, take: (item: string) => number): Goods => {
    const toMake = Object.fromEntries(Object.entries(cost).filter(([item, n]) => !cfg.items[item]?.piece || left(item) < n));
    const takes = Object.entries(materials(cfg, toMake)).map(([item, n]) => [item, n - left(item) + take(item)] as const);
    return Object.fromEntries(takes.filter(([, n]) => n > 0));
  };
  const less = short((item) => total(b, item), () => 0);
  const missing = Object.keys(less);
  const all = short((item) => total(b, item) - b.jobs.reduce((sum, j) => sum + (j.cost[item] ?? 0), 0), (item) => plansTake(board, item));
  return { missing, claimed: Object.keys(all).filter((item) => !missing.includes(item)), less };
}

/** What a card says of its thing: the price, with what is missing in red and what other plans take first in yellow, whether it can be had yet or not. */
export function cardOf(board: Board, id: string, cost: Goods): { price: string; shut: boolean; poor: boolean } {
  const shut = lockText(board, id) !== '';
  const short = lacks(board, cost);
  // A turret shows what the workbench makes it of.
  return { price: amounts(materials(board.cfg, cost), short), shut, poor: !shut && short.missing.length > 0 };
}

/** The same in words, for the help of a card; '' = there is enough. */
export function lacksText(board: Board, cost: Goods): string {
  const { missing, claimed } = lacks(board, cost);
  return missing.length > 0 ? t('about.poor') : claimed.length > 0 ? t('about.claimed') : '';
}

// ------------------------------------------------------------------------------------------------
// Orders and food
// ------------------------------------------------------------------------------------------------

/** Is there an order for a product? One that is laid aside is an order as well. */
function ordered(board: Board, item: string): boolean {
  return !asksNothing(board, item) || board.b.targets[item]?.paused === true;
}

/**
 * An order in two lines, the same wherever it is shown and for crops too: its sign and name, how much there is and what
 * can be done with it as a whole; below them the way, with the one that is on lit, and the number with less and more.
 * With Shift the buttons take the large step.
 */
function orderHtml(item: string, name: string, now: string, marks: string, ways: string, shown: string, [small, large]: readonly [number, number], by: (n: number) => Step, line = '', paused = false): string {
  const step = (sign: string, to: 1 | -1): string => sender(by(to * small).send, sign, false, { ask: `order.step:${large}`, off: by(to * small).off, large: by(to * large).send });
  return `<div class="order${paused ? ' paused' : ''}" data-target="${item}"><div>${swatch(item)}<span>${escape(name)}</span><em>${escape(now)}</em>${marks}</div><div>${ways}${step('−', -1)}<b>${shown}</b>${step('+', 1)}</div>${line ? `<p>${escape(line)}</p>` : ''}</div>`;
}

/** How a product is ordered. The base has one order for each product, so it is the same at every machine that makes it and behind its number at the top. */
export function targetHtml(board: Board, item: string): string {
  const target = board.b.targets[item];
  const def = board.cfg.day.targets[item];
  if (!target || !def || !isOpen(board, item)) return '';
  const { steps: [small, large] } = def;
  const { way, paused } = target;
  // A word only when something keeps it from being made that the numbers do not show.
  const line = isDish(board, item) && item !== board.cfg.day.food.plain && plainOnly(board) ? t('target.plainOnly') : '';
  // What is taken away counts as nothing ordered; the next one begins anew.
  const gone: GameCommand[] = [...(asksNothing(board, item) ? [] : [{ type: 'target.set', item, way: 'count', amount: 0 } as const]), ...(paused ? [{ type: 'target.pause', item, on: false } as const] : [])];
  const marks = ordered(board, item) ? sender({ type: 'target.pause', item, on: !paused }, 'Ⅱ', paused === true, { ask: 'order.pause' }) + sender(gone, '✕', false, { ask: 'order.gone' }) : '';
  // For so many more it says nothing how many there are.
  return orderHtml(item, t(`item.${item}`), way === 'count' ? '' : t('target.stock', { n: stockOf(board, item) }), marks, wayButtons(item, target), orderNumber(target), [small, large], (by) => orderBy(board, item, target, by), line, paused);
}

/** The number a new order begins with. One up to a stock begins above what there is, or the click would order nothing. */
function firstOrder(board: Board, item: string): number {
  const def = board.cfg.day.targets[item];
  if (!def) return 1;
  const [step] = def.steps;
  return def.amount || (def.way === 'stock' ? Math.min(def.most, step * (Math.floor(stockOf(board, item) / step) + 1)) : step);
}

/** The orders of a machine, two lines each, and below them what else it can make: a click orders it. */
export function ordersHtml(board: Board, device: DeviceDef): string {
  const items = device.makes.filter((item) => board.b.targets[item] && board.cfg.day.targets[item] && isOpen(board, item));
  const more = items.filter((item) => !ordered(board, item)).map((item) => {
    const def = board.cfg.day.targets[item];
    const recipe = device.recipes?.[item];
    const first = Object.fromEntries(inputsOf(device, item).map((x) => [x.item, x.per]));
    // The other fuel is told only where it is what would be used.
    const needs = recipe?.or && lacks(board, first).missing.length > 0 && lacks(board, recipe.or).missing.length === 0 ? recipe.or : first;
    const gives = (recipe?.gives ?? 1) > 1 ? ` → ${recipe?.gives}` : '';
    return `<div class="more" data-more="${item}">${sender({ type: 'target.set', item, way: def?.way ?? 'count', amount: firstOrder(board, item) }, `<i>＋</i>${swatch(item)}<span>${escape(t(`item.${item}`))}</span>`)}<span class="price">${amounts(needs, lacks(board, needs))}${gives}</span><em>${escape(t('target.stock', { n: stockOf(board, item) }))}</em></div>`;
  });
  return `${items.filter((item) => ordered(board, item)).map((item) => targetHtml(board, item)).join('')}${more.length > 0 ? `<div class="mores"><div class="label">${escape(t('order.add'))}</div>${more.join('')}</div>` : ''}`;
}

/**
 * What lies in the racks that touch, and what may go in: a tick for each kind of goods. Racks are opened as one, whatever
 * their kind; what goes in is set for each kind of rack by itself, together or (`alone`) for the one that was clicked.
 */
export function rackHtml(board: Board, tile: number, alone: boolean): string {
  const { b, cfg } = board;
  const rack = rackAt(board, tile);
  if (!rack) return '';
  const block = rackGroup(board, tile);
  const goods: Goods = {};
  for (const x of block) for (const [item, n] of Object.entries(b.stock[String(x.tile)] ?? {})) goods[item] = (goods[item] ?? 0) + n;
  const holds = block.reduce((sum, x) => sum + objectDef(cfg, x).rackVolume, 0);
  const alike = rackGroup(board, tile, true);
  const group = alone ? [rack] : alike;
  const items = Object.keys(cfg.items).filter((item) => !cfg.items[item]?.fuel);
  const set = (item: string, on: boolean): GameCommand => ({ type: 'rack.accept', tile, item, on, ...(alone ? { alone } : {}) });
  const ticks = items
    .filter((item) => known(board, item) || goods[item])
    .map((item) => {
      const by = group.filter((x) => x.accepts.includes(item)).length;
      // The racks differ: a click makes them all take it.
      const tick = by === group.length ? '✓' : by > 0 ? '–' : '';
      return sender(set(item, by < group.length), `<i class="tick">${tick}</i>${swatch(item)}${escape(t(`item.${item}`))}${goods[item] ? `<b>${goods[item]}</b>` : ''}`, by > 0);
    });
  const all = (on: boolean): GameCommand[] => items.filter((item) => group.some((x) => x.accepts.includes(item) !== on)).map((item) => set(item, on));
  const every = (['rack.all', 'rack.none'] as const).map((key, i) => sender(all(i === 0), escape(t(key)), false, { off: all(i === 0).length === 0 })).join('');
  const which = alike.length > 1 ? `<div class="row which"><button class="${alone ? '' : 'on'}" data-alone="">${escape(t('rack.together', { n: alike.length }))}</button><button class="${alone ? 'on' : ''}" data-alone="1">${escape(t('rack.alone'))}</button></div>` : '';
  return `${meter(t('rack.used'), volumeOf(cfg, goods), holds, '#c9a066')}<div class="state"><span class="label">${escape(t('rack.accepts'))}</span><span class="every">${every}</span></div>${which}<div class="accepts">${ticks.join('')}</div>`;
}

/** The panel behind a number at the top of the screen, or the sign of a material in a price. `about` = its short description. */
export function productHtml(board: Board, item: string, about: string): string {
  if (!board.cfg.day.items[item]) return `<b class="title">${swatch(item)}${escape(t(`item.${item}`))}</b><p>${escape(about)}</p>${targetHtml(board, item)}`;
  const { b, cfg } = board;
  const foods = kindsIn(cfg, Object.fromEntries(Object.keys(cfg.day.items).map((x) => [x, 1]))).filter((x) => known(board, x));
  const rows = foods.map((x) => `<tr><td>${swatch(x)}${escape(t(`item.${x}`))}</td><td>${total(b, x)}</td></tr>`);
  return `<b class="title">${escape(t('food.days', { n: foodDays(board).toFixed(1) }))}</b>
    <table class="why">${rows.join('')}</table><div class="label">${escape(t(`item.${item}`))}</div><p>${escape(about)}</p>${b.targets[item] ? targetHtml(board, item) : cropLimitHtml(board, item)}`;
}

/** Colour of the days of food: green, yellow, red. */
export function foodClass(board: Board): string {
  const { greenDays, crisisDays } = board.cfg.day.food;
  const days = foodDays(board);
  return days >= greenDays ? 'fine' : days >= crisisDays ? 'warn' : 'bad';
}

// ------------------------------------------------------------------------------------------------
// Crops and rooms
// ------------------------------------------------------------------------------------------------

function cropLimitHtml(board: Board, item: string): string {
  const { crops } = board.cfg.day;
  const def = Object.keys(crops).find((id) => crops[id]?.item === item);
  if (!def || !isOpen(board, def)) return '';
  const goal = cropGoal(board, def);
  return orderHtml(item, t('crop.limit', { item: t(`item.${item}`) }), t('target.stock', { n: total(board.b, item) }), '', cropWayButtons(board, def), goal === Infinity ? '∞' : String(goal), [1, 10], (by) => cropBy(board, def, by));
}

export function cropHtml(board: Board, tile: number): string {
  const crop = board.b.crops[String(tile)];
  const def = board.cfg.day.crops[crop?.def ?? ''];
  if (!crop || !def) return '';
  const item = t(`item.${def.item}`);
  const left = def.hours - crop.grown;
  const ripe = crop.sown && left <= 0;
  const full = total(board.b, def.item) >= cropGoal(board, crop.def);
  const withers = def.draw > 0 && !board.b.leverDown && crop.grown > 0 && !homePower(board).lit.has(tile);
  const line = !crop.sown ? t('crop.bare') : withers && !ripe ? t('crop.withers') : !ripe ? t('crop.grows', { n: Math.ceil(left) }) : t(full ? 'crop.enough' : 'crop.ripe', { n: def.yield });
  const parts = [`<b class="title">${escape(t(`thing.${crop.def}`))}</b><p>${escape(t('about.crop', { item, hours: def.hours, n: def.yield }))}</p>`];
  parts.push(crop.sown ? meter(line, percent(Math.min(1, crop.grown / def.hours)), 100, itemLook(def.item).light, '%') : `<div>${escape(line)}</div>`);
  if (def.draw > 0) {
    const dark = crop.on && !board.b.leverDown && !homePower(board).lit.has(tile);
    const same = Object.keys(board.b.crops).filter((key) => board.b.crops[key]?.def === crop.def).map(Number);
    const to = (tiles: number[], text: string): string => sender({ type: 'crop.power', tiles, on: !crop.on }, escape(text), !crop.on);
    const all = same.some((x) => x !== tile && board.b.crops[String(x)]?.on === crop.on) ? to(same, t('crop.all')) : '';
    parts.push(`<div class="state"><div class="bad">${dark ? escape(t('device.noPower')) : ''}</div>${to([tile], t(crop.on ? 'device.turnOff' : 'device.turnOn'))}${all}</div>`);
  }
  parts.push(harvestHtml(board, tile, crop, withers));
  if (nobodyMay(board, 'growing')) parts.push(`<div class="state"><div class="bad">${escape(t('crop.nobody'))}</div>${toTable()}</div>`);
  parts.push(cropLimitHtml(board, def.item));
  return parts.join('');
}

/** Hours of growing until a crop gives its first piece. */
function firstPiece(board: Board, crop: Crop): number {
  const hours = board.cfg.day.crops[crop.def]?.hours ?? 0;
  let n = Math.floor(crop.grown);
  while (n < hours && cropGives(board.cfg, { ...crop, grown: n }) === 0) n++;
  return n - crop.grown;
}

/** To harvest it as it is, what that gives and what waiting would give; and all of its kind at once. */
function harvestHtml(board: Board, tile: number, crop: Crop, withers: boolean): string {
  const def = board.cfg.day.crops[crop.def];
  if (!def || !crop.sown) return '';
  const n = cropGives(board.cfg, crop);
  const left = Math.ceil(def.hours - crop.grown);
  const leaves = cropLeaves(board, tile);
  const on = crop.now === true;
  const name = on ? t('crop.nowOff') : left <= 0 ? t('crop.now', { n }) : t(withers ? 'crop.nowDark' : 'crop.nowOr', { n, h: left, all: def.yield });
  const others = Object.keys(board.b.crops).map(Number).filter((x) => {
    const other = board.b.crops[String(x)];
    return other?.def === crop.def && (other.now === true) === on && cropGives(board.cfg, other) > 0 && !cropLeaves(board, x);
  });
  const all = others.some((x) => x !== tile) ? sender({ type: 'crop.harvest', tiles: others, on: !on }, escape(on ? t('crop.all') : t('crop.allNow', { n: others.reduce((sum, x) => sum + cropGives(board.cfg, board.b.crops[String(x)] as Crop), 0) }))) : '';
  const off = !on && (n === 0 || leaves);
  // Somebody would come for it, but there is nowhere to lay it down.
  const waits = (on || (left <= 0 && total(board.b, def.item) < cropGoal(board, crop.def))) && crop.work === 0 && !harvestFits(board, tile);
  const why = leaves ? t('reason.jobHere') : n === 0 ? t('crop.tooSoon', { n: Math.ceil(firstPiece(board, crop)) }) : waits ? t('crop.noRoom', { n }) : on ? t('crop.ordered', { n }) : '';
  return `<div class="row do">${sender({ type: 'crop.harvest', tiles: [tile], on: !on }, escape(name), on, { off })}${all}</div>${why ? `<div class="dim">${escape(why)}</div>` : ''}`;
}

/** On which side of a tile another one lies, as seen on the screen. */
function sideOf(board: Board, from: number, to: number): 'left' | 'right' | 'above' | 'below' {
  const { width } = board.d;
  const dx = (to % width) - (from % width);
  const dy = Math.floor(to / width) - Math.floor(from / width);
  return Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'above' : 'below';
}

/** What a room is used for, or what spoils it. */
export function roomHtml(board: Board, tile: number): string {
  const room = roomAt(board.d, tile);
  const lack = roomLack(board.d, board.map, board.config, tile);
  if (!room) return lack?.why === 'wreck' ? `<b class="title">${escape(t('room.open'))}</b><div class="bad">${escape(t(board.map.base[String(lack.tile)]?.door ? 'room.wreckDoor' : 'room.wreckWall', { side: t(`side.${sideOf(board, lack.from, lack.tile)}`) }))}</div><p>${escape(t('room.open.about'))}</p>` : '';
  const { rooms } = board.cfg.day;
  const def = rooms[room.use];
  const tags = [...new Set(room.has)].map((tag) => t(`tag.${tag}`)).join(', ');
  const parts = [`<b class="title">${escape(t(`room.${room.use || 'plain'}`))}</b>`];
  if (def) parts.push(`<p>${escape(t(`room.${room.use}.about`, { more: percent(def.workFactor - 1), mood: def.patients?.mood ?? board.cfg.day.mood.memories[def.sleepMemory]?.mood ?? 0, times: def.patients ? timesBed(board.cfg, def.patients.healPerHour) : 1 }))}</p>`);
  else {
    // The one thing that spoils it (docs/design/body-rooms-care.md, 9.12).
    if (lack?.why === 'beds') parts.push(`<div class="bad">${escape(t('room.beds', { n: lack.n }))}</div>`);
    else if (lack?.why === 'thing') parts.push(`<div class="bad">${escape(t('room.thing', { thing: t(`tag.${lack.tag}`), use: t(`room.${lack.use}`) }))}</div>`);
    else parts.push(`<p>${escape(t('room.plain.about'))}</p>`);
    if (tags) parts.push(`<div class="dim">${escape(t('room.has', { things: tags }))}</div>`);
  }
  return parts.join('');
}

/** Goods on a tile that spoil, with the hours they are still good for. */
export function freshText(board: Board, tile: number): string {
  const { b, cfg } = board;
  const key = String(tile);
  return kindsIn(cfg, b.stock[key])
    .filter((item) => cfg.day.items[item]?.keeps != null && amountOf(b.stock[key], item) > 0)
    .map((item) => `${t(`item.${item}`)} ${t('span.hours', { h: Math.max(1, Math.floor((b.fresh[key]?.[item] ?? 1) * (cfg.day.items[item]?.keeps ?? 0))) })}`)
    .join(', ');
}
