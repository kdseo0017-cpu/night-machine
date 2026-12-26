/** How a thing or a plan is doing, in a line or two: the same under the mouse and in a card. */
import { MARKS } from '../config';
import { nobodyMay, type Board } from '../sim/battle/battle';
import { calendarTick, workHour } from '../sim/battle/calendar';
import { objectDef } from '../sim/battle/derive';
import { deviceStatus, inputsNow, lackOf, nextPiece, paceHere, stockFor, tanksOf } from '../sim/battle/devices';
import { kindsIn, missing, rackLack } from '../sim/battle/goods';
import { builders, jobWaits } from '../sim/battle/jobs';
import { workSpeed } from '../sim/battle/needs';
import { digAt, patchOf } from '../sim/battle/outside';
import { jobTiles } from '../sim/battle/placement';
import { isSwap, isWaiting, planOnTile } from '../sim/battle/waiting';
import { isRaise, sameKind } from '../sim/battle/raise';
import { powerUse, turretDraw } from '../sim/battle/power';
import { turnsOf } from '../sim/battle/turns';
import type { DeckObject, Job, Otter } from '../sim/battle/types';
import { overField } from '../sim/battle/rig';
import { t } from './i18n';
import { hasTurret, planOfPart } from './parts';
import { raisePlan } from './raising';
import { restText } from './research';
import { escape, toTable } from './bits';
import type { Session } from './session';
import { LONG_WAIT, waitsLong } from './waits';

/** Does this plan make a better wall of a wall, or a better door of a door? */
export const betters = (board: Board, j: Job): boolean => isRaise(board.map, j) && sameKind(board.cfg, board.map.base[String(j.tile)]?.def ?? '', j.def);

/** The name of what is planned: a module is no thing of its own in the tables. */
export const planKey = (j: Job): string => `thing.${j.layer === 'deck' ? 'module' : j.def}`;

/** The word for what a plan does: that is no building of one. */
export const wordOf = (board: Board, j: Job): string => (betters(board, j) ? 'upgrade' : j.kind);

/** What a plan is going to be. */
function planName(board: Board, id: number): string {
  const j = board.b.jobs.find((x) => x.id === id);
  return j ? t(planKey(j)) : '';
}

/** Why a plan is not worked on, or how far it is. `button` = with the way to the table of work. */
export function planText(session: Session, board: Board, j: Job, tile: number, button = false): string {
  const { clock } = session.world;
  const wait = jobWaits(board, j, clock);
  const hour = workHour(board.config, calendarTick(board.b, clock), builders(board));
  // What is not aboard, or goes to a plan further ahead in the line first.
  const { lacks, behind } = turnsOf(board);
  const lack = lacks.get(j.id) ?? {};
  const ahead = behind.get(j.id) ?? {};
  const short = kindsIn(board.cfg, lack).filter((item) => ahead[item] === undefined).map((item) => `${t(`item.${item}`)} ${lack[item]}`).join(', ');
  const toCome = kindsIn(board.cfg, j.cost)
    .filter((item) => missing(j, item) > 0)
    .map((item) => `${t(`item.${item}`)} ${j.got[item] ?? 0}/${j.cost[item]}`)
    .join(', ');
  const parts = [t(jobTiles(board, j).includes(tile) ? `plan.${wordOf(board, j)}` : 'plan.away')];
  const old = isSwap(board, j) ? board.b.crops[String(j.tile)] : undefined;
  if (old) parts.push(escape(t('plan.instead', { name: t(`thing.${old.def}`) })));
  // When work starts, or its turn comes, is no fault, only something to know.
  if (wait === 'noGoods') {
    if (short) parts.push(`<span class="bad">${escape(t('wait.noGoods', { goods: short }))}</span>`);
    for (const id of new Set(Object.values(ahead))) {
      const goods = kindsIn(board.cfg, lack).filter((item) => ahead[item] === id).map((item) => t(`item.${item}`)).join(', ');
      parts.push(`<span class="warn">${escape(t('wait.behind', { name: planName(board, id), goods }))}</span>`);
    }
  } else if (wait) parts.push(`<span class="${wait === 'hours' || wait === 'bench' || (wait !== 'raid' && isWaiting(board, j)) ? 'dim' : 'bad'}">${escape(t(wait === 'hours' && hour < 0 ? 'wait.cure' : `wait.${wait}`, { h: hour }))}</span>${wait === 'nobody' && button ? toTable() : ''}`);
  if (toCome) parts.push(escape(t('plan.goods', { goods: toCome })));
  return parts.map((p) => `<div>${p}</div>`).join('');
}

/** What is planned for a tile, or for the object on it; for a turret only its own plans, and with `under` those of its wall. */
export function planFor(board: Board, tile: number, under = false): Job | undefined {
  if (hasTurret(board, tile)) return planOfPart(board, tile, under);
  const object = board.d.objectOn[tile] ?? -1;
  // The plan to raise a wall comes before that to mend it.
  return raisePlan(board, tile) ?? planOnTile(board, tile) ?? board.b.jobs.find((j) => j.from >= 0 && j.from === (j.layer === 'object' ? object : tile));
}

/** Why a turret that has a target is off: what it would take, and what is left. */
export function whyOff(board: Board, def: string): string {
  return `<div class="bad">${escape(t('off.lacks', { need: turretDraw(board.config, def), left: powerUse(board).left }))}</div>`;
}

/** While the machine drives: what is left of the aim of a gun that fires straight, at the wall and at the ground. */
export function accuracyLine({ b, cfg }: Board): string {
  if (b.travel.phase !== 'moving') return '';
  const { held, ground } = cfg.travel.accuracy;
  return `<div class="dim">${escape(t('aim.drives', { wall: Math.round(100 * held), ground: Math.round(100 * ground) }))}</div>`;
}

/** Where the power goes meanwhile: the home, which comes first while the lever is up, and the turrets that are on, by kind. */
export function whoUses(board: Board): string {
  const { on, home } = powerUse(board);
  const kinds = Object.keys(board.cfg.weapons).flatMap((def) => {
    const those = on.filter((x) => x.def === def);
    return those.length > 0 ? [t('off.kind', { name: t(`thing.${def}`), n: those.length, power: those.reduce((sum, x) => sum + x.draw, 0) })] : [];
  });
  return `<div class="dim">${escape(t('off.uses', { list: [...(home > 0 ? [t('off.home', { power: home })] : []), ...kinds].join(' · ') }))}</div>`;
}

/** Why nothing more goes into a device or beside it: what fills the racks, or that nobody carries (docs/design/work-goods-building.md, 18.3). */
function noRoomText(board: Board, item: string): string {
  if (board.cfg.items[item]?.fuel) return t(tanksOf(board).length > 0 ? 'device.noRoom.tanks' : 'device.noRoom.noTank');
  const lack = rackLack(board, item);
  if (lack) return t(`device.noRoom.${lack.why}`, { item: t(`item.${item}`), filler: t(`item.${lack.filler}`) });
  return t(nobodyMay(board, 'hauling') ? 'device.noRoom.nobody' : 'device.noRoom', { item: t(`item.${item}`) });
}

/** How a device is doing. `button` = with the way to the table of work, when that is where it is mended. */
export function deviceLine(session: Session, board: Board, o: DeckObject, button = false): string {
  const status = deviceStatus(board, o);
  const { cfg } = board;
  const { device } = objectDef(cfg, o);
  const makes = (device && !device.researches && nextPiece(board, o).for) || o.makes || (device?.makes[0] ?? '');
  const input = (makes && lackOf(board, o, makes)) || (device && inputsNow(board, o, makes)[0]?.item) || makes;
  const values = { item: input ? t(`item.${input}`) : '', n: board.b.targets[makes]?.way === 'stock' ? board.b.targets[makes].amount : 0 };
  // At a bench all that it lacks, with how much is there: it may gather one kind for days, and the other is not on its way.
  const short = status === 'noInput' && device?.picks && !device.dishes ? inputsNow(board, o, makes).map((x) => ({ ...x, have: stockFor(board, o, x.item) })).filter((x) => x.have < x.per) : [];
  const few = short.length > 1 || short.some((x) => x.have > 0);
  const list = short.map((x) => `${t(`item.${x.item}`)} ${x.have}/${x.per}`).join(', ');
  const long = status === 'noOtter' && waitsLong(session, o);
  const kind = status === 'working' ? 'fine' : long ? 'warn' : ['enough', 'plansFirst', 'noProject', 'noOtter'].includes(status) ? 'dim' : 'bad';
  const text = status === 'noRoom' ? noRoomText(board, makes) : status === 'noProject' ? restText(board, o) : status === 'working' && device?.picks && !device.dishes ? t('device.making', { item: t(`item.${makes}`) }) : t(status === 'enough' && (values.n === 0 || (device?.picks && !device.dishes)) ? 'device.nothing' : few ? 'device.fewInput' : long ? 'device.noOtterLong' : `device.${status}`, { ...values, list, h: LONG_WAIT });
  const table = button && (status === 'nobody' || (status === 'noRoom' && !cfg.items[makes]?.fuel && !rackLack(board, makes) && nobodyMay(board, 'hauling')));
  // One line of state, but that nobody may do the work is told as well: goods alone would not get it going.
  const also = device && device.column !== '' && !['nobody', 'working', 'leverDown', 'off'].includes(status) && nobodyMay(board, device.column);
  const nobody = also ? `<div class="bad">${escape(t('device.nobodyAlso'))}</div>` : '';
  return `<div><div class="${kind}">${escape(text)}</div>${nobody}</div>${table || (button && also) ? toTable() : ''}`;
}

/** What digging bare ground brings in an hour, for each otter that is at this spot, or for the one that would go: to be held against a rig. */
export function digLine(board: Board, tile: number): string {
  const ground = digAt(board, tile);
  if (!ground || ground.ends) return '';
  const { b, cfg } = board;
  const { mining } = cfg.skills.columns;
  const spot = patchOf(board, tile);
  const at = b.otters.filter((o) => o.dig && spot.includes(o.dig.tile));
  const pace = (o: Otter): number => workSpeed(board, o, mining);
  const next = b.otters.filter((o) => !o.down && o.marks.mining !== 'never').sort((p, q) => MARKS.indexOf(p.marks.mining) - MARKS.indexOf(q.marks.mining) || pace(q) - pace(p)).slice(0, 1);
  const line = (key: string, n: number, name = ''): string => `<div class="${ground.rich ? 'fine' : 'dim'}">${escape(t(`${key}.${ground.rich ? 'field' : 'bare'}`, { n: Math.round(n * 10) / 10, name }))}</div>`;
  const who = at.length > 0 ? at : next;
  return who.length > 0 ? who.map((o) => line('dig', ground.perHour * pace(o), t(o.name))).join('') : `${line('rig', ground.perHour)}<div class="bad">${escape(t('device.nobodyAlso'))}</div>`;
}

/** What a rig stands before, and what it brings up there. */
export function groundLine(board: Board, o: DeckObject): string {
  const { device, onHull } = objectDef(board.cfg, o);
  if (!device || !onHull || board.b.travel.phase === 'moving') return '';
  const field = overField(board, o);
  return `<div class="${field ? 'fine' : 'dim'}">${escape(t(field ? 'rig.field' : 'rig.bare', { n: paceHere(board, device, o.makes, o) }))}</div>`;
}
