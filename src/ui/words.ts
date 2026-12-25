/** What the panels say about a thing, an otter or a time: pure functions from the state to text and HTML. */
import { nobodyMay, type Board } from '../sim/battle/battle';
import { calendarTick, dutyOf, workHour } from '../sim/battle/calendar';
import { landAt, objectDef } from '../sim/battle/derive';
import { deviceStatus, hasFuel, heartOf, homePower, inputsOf, lackOf, nextPiece, paceHere, readFuel, tanksOf, trayVolume } from '../sim/battle/devices';
import { isCalled, recovery } from '../sim/battle/care';
import { departLeft, standLeft, type FuelPlan } from '../sim/battle/era';
import { atHand, kindsIn, missing, rackAt, rackGroup, rackLack, room, volumeOf } from '../sim/battle/goods';
import { commandable } from '../sim/battle/commands';
import { errandProblem } from '../sim/battle/errands';
import { builders, demolishGives, jobWaits, needsRepair, openRepairs } from '../sim/battle/jobs';
import { cancelProblem, demolishTarget, jobTiles, yields } from '../sim/battle/placement';
import { isWaiting, planOnTile } from '../sim/battle/waiting';
import { leftIn, patchOf } from '../sim/battle/outside';
import { isThere } from '../sim/battle/pastime';
import { isRaise, sameKind } from '../sim/battle/raise';
import { projectNow } from '../sim/battle/research';
import { powerUse, turretDraw } from '../sim/battle/power';
import { turnsOf } from '../sim/battle/turns';
import type { DeckObject, Job, Otter } from '../sim/battle/types';
import type { Goods } from '../config';
import { digOrders, toolFor, type Controls } from './controls';
import { hungBefore, overField } from '../sim/battle/rig';
import { killsOf } from './diary';
import { t } from './i18n';
import { OTTER_SCARVES } from './looks';
import { heartCard } from './heart';
import { raiseHtml, raisePlan } from './raising';
import { lockText, restText } from './research';
import { cropHtml, freshText, moodColor, moodStep, ordersHtml, pageHtml, tabsHtml, patientHtml, rackHtml, roomHtml, switches, type OtterTab } from './panels';
import { RIGHT_BUTTON, escape, goodsText, meter, otterFace, sender, swatch, toTable } from './bits';
import { gizmoHtml, type Gizmo } from './gizmos';
import { bunkerAt } from './rescueCall';
import type { Session } from './session';

export function clockText(hour: number): string {
  // In steps of ten minutes, so that it does not flicker at high speed.
  const minutes = Math.floor((hour % 1) * 6) * 10;
  return `${String(Math.floor(hour)).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/** A stretch of game time: days and hours, or minutes at the end. */
export function spanText(hours: number): string {
  if (!Number.isFinite(hours)) return '–';
  const whole = hours >= 1 ? Math.round(hours) : 0;
  if (whole >= 24) return t('span.days', { d: Math.floor(whole / 24), h: whole % 24 });
  if (whole >= 1) return t('span.hours', { h: whole });
  return t('span.minutes', { m: Math.max(0, Math.ceil(hours * 60)) });
}

/** What an otter does right now. */
export function doing(session: Session, board: Board, o: Otter): string {
  const { b } = board;
  const ordered = (): string => t(o.y * board.d.width + o.x === o.order ? 'otter.ordered' : 'otter.walk');
  if (o.down) return t('otter.recovers', { n: Math.floor(100 * recovery(board, o)) });
  if (o.swapping > 0) return t('otter.swap');
  if (o.asleep) return t(o.activity === 'cure' ? 'otter.cure' : 'otter.sleep');
  if (o.care) {
    const patient = b.otters.find((x) => x.id === o.care?.patient);
    return t(`otter.care.${o.care.kind}`, { name: t(patient?.name ?? '') });
  }
  if (o.outfit === 'work' && isCalled(board, o)) return t('otter.toGear');
  if (o.meal) return t(o.meal.left > 0 ? 'otter.eat' : 'otter.toMeal', { item: t(`item.${o.meal.item}`) });
  if (o.bed >= 0) return t('otter.toBed');
  if (o.outfit === 'gear') {
    if (o.order >= 0) return ordered();
    return t(!b.leverDown ? 'otter.guard' : b.stance === 'inside' ? 'otter.shelter' : 'otter.fight');
  }
  if (o.haul) {
    const item = t(`item.${o.haul.item}`);
    const { to } = o.haul;
    const target = to.at === 'object' ? b.objects.find((x) => x.id === to.id) : undefined;
    if (to.at === 'job') return t('otter.supply', { item });
    if (!target) return t('otter.haul', { item });
    return objectDef(board.cfg, target).fuelStore ? t('otter.refuel', { item }) : t('otter.feed', { item, thing: t(`thing.${target.def}`) });
  }
  if (o.job >= 0) {
    const j = b.jobs.find((x) => x.id === o.job);
    return t(`otter.${j?.kind ?? 'build'}`);
  }
  if (o.device >= 0) {
    const at = b.objects.find((x) => x.id === o.device);
    const column = at && objectDef(board.cfg, at).device?.column;
    if (at && objectDef(board.cfg, at).device?.researches) return projectNow(board) ? t('otter.research', { project: t(`project.${projectNow(board)}`) }) : t('otter.nothing');
    return t(column === 'cooking' ? 'otter.cook' : column === 'crafting' ? (objectDef(board.cfg, at as DeckObject).device?.recipes ? 'otter.make' : 'otter.craft') : 'otter.dig', { item: t(`item.${at?.makes ?? ''}`) });
  }
  if (o.dig) return t('otter.dig', { item: t(`item.${landAt(board.d, board.cfg, o.dig.tile)?.item ?? ''}`) });
  if (o.plot >= 0) return t(b.crops[String(o.plot)]?.sown ? 'otter.harvest' : 'otter.sow');
  if (o.carry) return t('otter.haul', { item: t(`item.${o.carry.item}`) });
  if (o.order >= 0) return ordered();
  if (b.era.keeper === o.id) return t('otter.watch');
  // A post is held on the way, too: whoever goes the round is hardly ever anywhere else.
  if (o.idle && (isThere(board, o) || board.cfg.day.idle.posts.some((p) => p.id === o.idle?.act))) return t(`idle.${o.idle.act}`);
  const duty = dutyOf(board.config, calendarTick(b, session.world.clock), o);
  if (duty === 'work') return t(o.activity === 'cure' ? 'otter.idle' : 'otter.nothing');
  return t(duty === 'sleep' ? 'otter.toBed' : 'otter.idle');
}

/** The machine stands in the dark: the last moment to press Depart, not the end (docs/design/raids-screen.md, 1.6.6). */
export function graceText(board: Board, paused: boolean): string {
  const { travel } = board.b;
  const end = standLeft(board);
  if (travel.leaving) return t('drive.leaving');
  const seconds = (left: number): { n: number } => ({ n: Math.ceil(left / board.config.tickRate) });
  if ((travel.phase === 'folding' && travel.left < end) || travel.phase === 'moving') return t('banner.leaving', seconds(travel.left));
  if (travel.phase === 'folding') return t('banner.tooLate', seconds(end));
  if (!hasFuel(board)) return t('banner.noFuel', seconds(end));
  const left = departLeft(board);
  if (left <= 0) return t('banner.tooLate', seconds(end));
  return t(paused ? 'banner.paused' : 'banner.grace', seconds(left));
}

/** What to do about the coming dark, in one line; '' = nothing. `toDark` in seconds. */
export function adviceText(board: Board, plan: FuelPlan, toDark: number): string {
  const n = Math.ceil(plan.ticks / board.config.tickRate);
  const { raid, leverDown } = board.b;
  // With the lever down the clock stands still, so there is no hurry.
  if (raid && leverDown) return '';
  switch (plan.advice) {
    case 'leave':
      if (raid) return t('banner.warningRaid', { n: Math.ceil(toDark) });
      return n > 0 ? t('banner.warning', { n }) : t('banner.warningLast');
    case 'wait':
      return t('banner.wait', { n });
    case 'short':
      return t('banner.digOn', { h: Math.max(1, Math.ceil(plan.need - plan.have)), n });
    case 'anchor':
      return t('banner.anchor');
    case 'anchorDig':
      return t('banner.anchorDig');
    default:
      return '';
  }
}

/** Does this plan make a better wall of a wall, or a better door of a door? */
const betters = (board: Board, j: Job): boolean => isRaise(board.map, j) && sameKind(board.cfg, board.map.base[String(j.tile)]?.def ?? '', j.def);

/** The word for what a plan does: that is no building of one. */
const wordOf = (board: Board, j: Job): string => (betters(board, j) ? 'upgrade' : j.kind);

/** The name of what is planned: a module is no thing of its own in the tables. */
const planKey = (j: Job): string => `thing.${j.layer === 'deck' ? 'module' : j.def}`;

/** What a plan is going to be. */
function planName(board: Board, id: number): string {
  const j = board.b.jobs.find((x) => x.id === id);
  return j ? t(planKey(j)) : '';
}

/** Why a plan is not worked on, or how far it is. `button` = with the way to the table of work. */
function planText(session: Session, board: Board, j: Job, tile: number, button = false): string {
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

/** Why a turret that has a target is off: what it would take, and what is left. */
function whyOff(session: Session, board: Board, def: string): string {
  return `<div class="bad">${escape(t('off.lacks', { need: turretDraw(board.config, def).firing, left: powerUse(session.world.state, board.config).left }))}</div>`;
}

/** Where the power goes meanwhile: the turrets that are on, by kind, and what all of them draw while they wait. */
function whoUses(session: Session, board: Board): string {
  const { on, standby } = powerUse(session.world.state, board.config);
  const kinds = Object.keys(board.cfg.weapons).flatMap((def) => {
    const those = on.filter((x) => x.def === def);
    return those.length > 0 ? [t('off.kind', { name: t(`thing.${def}`), n: those.length, power: those.reduce((sum, x) => sum + x.firing, 0) })] : [];
  });
  return `<div class="dim">${escape(t('off.uses', { list: [...kinds, t('off.standby', { power: standby })].join(' · ') }))}</div>`;
}

/** Why nothing more goes into a device or beside it: what fills the racks, or that nobody carries (docs/design/work-goods-building.md, 18.3). */
function noRoomText(board: Board, item: string): string {
  if (board.cfg.items[item]?.fuel) return t(tanksOf(board).length > 0 ? 'device.noRoom.tanks' : 'device.noRoom.noTank');
  const lack = rackLack(board, item);
  if (lack) return t(`device.noRoom.${lack.why}`, { item: t(`item.${item}`), filler: t(`item.${lack.filler}`) });
  return t(nobodyMay(board, 'hauling') ? 'device.noRoom.nobody' : 'device.noRoom', { item: t(`item.${item}`) });
}

/** How a device is doing. `button` = with the way to the table of work, when that is where it is mended. */
function deviceLine(board: Board, o: DeckObject, button = false): string {
  const status = deviceStatus(board, o);
  const { cfg } = board;
  const { device } = objectDef(cfg, o);
  const makes = (device && !device.researches && nextPiece(board, o).for) || o.makes || (device?.makes[0] ?? '');
  const input = (makes && lackOf(board, o, makes)) || (device && inputsOf(device, makes)[0]?.item) || makes;
  const values = { item: input ? t(`item.${input}`) : '', n: board.b.targets[makes]?.way === 'stock' ? board.b.targets[makes].amount : 0 };
  const kind = status === 'working' ? 'fine' : ['enough', 'plansFirst', 'noProject'].includes(status) ? 'dim' : 'bad';
  const text = status === 'noRoom' ? noRoomText(board, makes) : status === 'noProject' ? restText(board, o) : status === 'working' && device?.picks && !device.dishes ? t('device.making', { item: t(`item.${makes}`) }) : t(status === 'enough' && (values.n === 0 || (device?.picks && !device.dishes)) ? 'device.nothing' : `device.${status}`, values);
  const table = button && (status === 'nobody' || (status === 'noRoom' && !cfg.items[makes]?.fuel && !rackLack(board, makes) && nobodyMay(board, 'hauling')));
  // One line of state, but that nobody may do the work is told as well: goods alone would not get it going.
  const also = device && device.column !== '' && !['nobody', 'working', 'leverDown', 'off'].includes(status) && nobodyMay(board, device.column);
  const nobody = also ? `<div class="bad">${escape(t('device.nobodyAlso'))}</div>` : '';
  return `<div><div class="${kind}">${escape(text)}</div>${nobody}</div>${table || (button && also) ? toTable() : ''}`;
}

/** What a rig stands before, and what it brings up there. */
function groundLine(board: Board, o: DeckObject): string {
  const { device, onHull } = objectDef(board.cfg, o);
  if (!device || !onHull || board.b.travel.phase === 'moving') return '';
  const field = overField(board, o);
  return `<div class="${field ? 'fine' : 'dim'}">${escape(t(field ? 'rig.field' : 'rig.bare', { n: paceHere(board, device, o.makes, o) }))}</div>`;
}

/** The note about the tile under the mouse. */
export function tileHtml(session: Session, board: Board, controls: Controls): string {
  const { hover, tool } = controls;
  if (hover < 0 || session.playback) return '';
  const { b, cfg, d, map } = board;
  const aim = controls.monster >= 0 ? controls.aimed(board) : null;
  if (aim && 'turrets' in aim.by) {
    const { order, why } = aim;
    if (order?.type === 'turret.aim') return `${RIGHT_BUTTON}${escape(t(order.monster < 0 ? 'turret.let' : 'turret.send'))}`;
    if (why) return `<span class="bad">${escape(t(`reason.${why}`))}</span>`;
  }
  const plan = controls.planAt(board, hover);
  if (!plan && d.deck[hover] !== 1) return tool.kind === 'hand' ? outsideHtml(board, hover) : `<span class="dim">${escape(t('tool.cancel'))}</span>`;
  const chosen = b.otters.find((o) => o.id === controls.sent(board));
  if (chosen) {
    const problem = controls.sendProblem(board);
    return problem ? `<span class="bad">${escape(t(`reason.${problem}`))}</span>` : `${RIGHT_BUTTON}${escape(t('otter.sendTo', { name: t(chosen.name) }))}`;
  }
  if (plan) return `<b>${escape(t(planKey(plan)))}</b>${planText(session, board, plan, hover)}${controls.orders(board) ? '' : `<span class="dim">${escape(t('plan.cancel'))}</span>`}`;
  const key = String(hover);
  const mount = map.mount[key];
  const base = map.base[key];
  const object = b.objects.find((o) => o.id === d.objectOn[hover]);
  const names = [mount?.def, object?.def, base?.def].filter((x): x is string => x !== undefined).map((x) => t(`thing.${x}`));
  const goods = goodsText(b.stock[key]);
  const crop = b.crops[key];
  if (names.length === 0) {
    const grown = cfg.day.crops[crop?.def ?? ''];
    const about = crop && grown ? `<b>${escape(t(`thing.${crop.def}`))}</b><div>${escape(!crop.sown ? t('crop.bare') : crop.grown >= grown.hours ? t('crop.ripe', { n: grown.yield }) : t('crop.grows', { n: Math.ceil(grown.hours - crop.grown) }))}</div>` : '';
    return about + (goods ? `<b>${escape(t('thing.floor'))}</b>${escape(goods)}` : '');
  }
  const hp = base && !base.wrecked ? (cfg.structures[base.def]?.hp ?? 0) : object ? objectDef(cfg, object).hp : 0;
  const lines: string[] = [];
  if (base?.wrecked || mount?.wrecked) lines.push(`<div class="bad">${escape(t('thing.wrecked'))}</div>`);
  if (mount && (b.aiming[key]?.onSince ?? 0) < 0) lines.push(whyOff(session, board, mount.def));
  if (object && objectDef(cfg, object).device) lines.push(deviceLine(board, object));
  if (object && objectDef(cfg, object).rackVolume > 0) lines.push(`<div>${escape(goods || t('rack.empty'))}</div><span class="dim">${escape(t('rack.click'))}</span>`);
  if (object && objectDef(cfg, object).tankVolume > 0) lines.push(`<div>${volumeOf(cfg, object.holds)} / ${objectDef(cfg, object).tankVolume}</div>`);
  if (object && objectDef(cfg, object).fuelStore) lines.push(`<div>${escape(t('fuel.hours', { n: Math.floor(readFuel(board).store) }))}</div>`);
  if (hp > 0) lines.push(`<span class="dim">${Math.ceil(hp - (b.damage[key] ?? 0))} / ${hp}</span>`);
  return `<b>${escape(names.join(' · '))}</b>${lines.join('')}`;
}

/** The note about a tile before the hull: the rig, a rock or a vein, or goods that lie there. */
function outsideHtml(board: Board, tile: number): string {
  const { b, cfg, d } = board;
  const rig = hungBefore(board, tile);
  if (rig) return `<b>${escape(t(`thing.${rig.def}`))}</b>${deviceLine(board, rig)}${groundLine(board, rig)}`;
  const old = bunkerAt(board, tile);
  if (old) return `<b>${escape(t('thing.bunker'))}</b>${escape(t(old === 'calls' ? 'call.title' : `bunker.${old}`))}`;
  const kind = Object.keys(cfg.terrain)[(d.land[tile] ?? 0) - 1];
  if (kind !== undefined) return `<b>${escape(t(`thing.${kind}`))}</b>`;
  const goods = goodsText(b.stock[String(tile)]);
  return goods && `<b>${escape(t('thing.floor'))}</b>${escape(goods)}`;
}

/** The card of an otter: its pages over its name, what it does and its three bars. The pages open upward, so that the name stays where it is. */
export function otterHtml(session: Session, board: Board, o: Otter, tab: OtterTab = ''): string {
  const { cfg, b } = board;
  const { hunger, rest } = cfg.day;
  const bar = (key: string, value: number, color: string, ask = ''): string => `<div class="thin"${ask ? ` data-ask="${ask}"` : ''}><span>${escape(t(key))} <b>${Math.round(value)}</b></span><div><u style="width:${Math.round(value)}%;background:${color}"></u></div></div>`;
  const scarf = OTTER_SCARVES[b.otters.indexOf(o) % OTTER_SCARVES.length] ?? OTTER_SCARVES[0];
  const hint = commandable(board, o) ? `<p>${escape(t('otter.clickTile'))}</p>` : '';
  const hurt = o.hp < cfg.otter.hp ? meter(t('otter.health'), Math.max(0, Math.ceil(o.hp)), cfg.otter.hp, '#5dff9a') : '';
  const bars = bar('otter.mood', o.mood, moodColor(board, o.mood), 'mood') + bar('otter.hunger', o.hunger, o.hunger < hunger.low ? '#ff5a4c' : '#9fc4d8') + bar('otter.rest', o.rest, o.rest < rest.low ? '#ff5a4c' : '#9fc4d8');
  return `<div class="who">${otterFace(scarf, moodStep(board, o.mood), o.coat)}<div><b class="title">${escape(t(o.name))}</b><div class="doing">${o.carry ? swatch(o.carry.item) : ''}${escape(doing(session, board, o))}</div></div></div>
    ${o.down ? patientHtml(board, o) : ''}${hurt}${hint}${tabsHtml(tab)}<div class="thins">${bars}</div>${pageHtml(session, board, o, tab)}`;
}

/** What can be set for an otter, and its call to arms. */
export function otterGizmos(session: Session, board: Board, o: Otter): Gizmo[] {
  if (session.playback) return [];
  const out: Gizmo[] = [];
  if (!o.down) out.push({ sign: 'arm', name: t('otter.arm'), on: o.armed, ask: 'arm', send: { type: 'otter.arm', otter: o.id, on: !o.armed } });
  // Its shockwave launcher, to be aimed. For another charge it is sent to the rack with the other mouse button.
  if (!o.down && o.outfit === 'gear' && o.charge !== '') out.push({ sign: 'shock', name: t('otter.shock'), does: { aim: o.id } });
  return [...out, ...switches(board, o)];
}

/** What is planned for a tile, or for the object on it. */
function planFor(board: Board, tile: number): Job | undefined {
  const object = board.d.objectOn[tile] ?? -1;
  // The plan to raise a wall comes before that to mend it.
  return raisePlan(board, tile) ?? planOnTile(board, tile) ?? board.b.jobs.find((j) => j.from >= 0 && j.from === (j.layer === 'object' ? object : tile));
}

/** What can be done with the thing on a tile: switch it, move it, take it down, repair it, build another, or call off what is planned for it. */
export function thingGizmos(board: Board, tile: number, movable: boolean, asker = -1): Gizmo[] {
  const { b, cfg, d, map } = board;
  const out: Gizmo[] = [];
  const plan = planFor(board, tile);
  const otter = b.otters.find((o) => o.id === asker);
  if (otter && errandProblem(board, asker, tile) === null) out.push({ sign: 'first', name: t('otter.first', { name: t(otter.name) }), send: { type: 'otter.do', otter: asker, tile } });
  const o = b.objects.find((x) => x.id === d.objectOn[tile]) ?? hungBefore(board, tile);
  const mount = map.mount[String(tile)];
  const base = map.base[String(tile)];
  const def = mount ? undefined : o && objectDef(cfg, o);
  if (o && def?.device && def.device.draw > 0) out.push({ sign: 'power', name: t(o.on ? 'device.turnOff' : 'device.turnOn'), on: !o.on, send: { type: 'device.power', object: o.id, on: !o.on } });
  if (!mount && !o && base?.door && !base.wrecked) out.push({ sign: 'lock', name: t(base.door.locked ? 'door.unlock' : 'door.lock'), on: base.door.locked, send: { type: 'door.lock', tile, locked: !base.door.locked } });
  if ((d.land[tile] ?? 0) > 0) {
    // All that hangs together is one thing here.
    const { dig, off } = digOrders(board, patchOf(board, tile));
    if (dig.length > 0) out.push({ sign: 'dig', name: t('tool.dig'), send: { type: 'dig.mark', tiles: dig, on: true } });
    if (off.length > 0) out.push({ sign: 'cancel', name: t('cancel.dig'), send: { type: 'dig.mark', tiles: off, on: false } });
  }
  const target = demolishTarget(board, tile);
  const demolish: Gizmo[] = typeof target === 'string' ? [] : [{ sign: 'demolish', name: t('tool.demolish'), ask: `gives.${tile}`, send: { type: 'demolish.order', tile } }];
  if (plan) {
    if (!cancelProblem(board, plan)) out.push({ sign: 'cancel', name: t(`cancel.${wordOf(board, plan)}`), send: { type: 'job.cancel', job: plan.id } });
    if (yields(plan)) out.push(...demolish);
  } else {
    if (movable) out.push({ sign: 'move', name: t('tool.move'), ask: 'move', does: { move: tile } });
    out.push(...demolish);
    if (needsRepair(board, tile)) out.push({ sign: 'repair', name: t('tool.repair'), send: { type: 'repair.order', tile } });
  }
  const again = mount?.def ?? o?.def ?? base?.def ?? b.crops[String(tile)]?.def ?? plan?.def ?? '';
  if (toolFor(board, again) && lockText(board, again) === '') out.push({ sign: 'another', name: t('tool.another'), ask: `price.${again}`, does: { build: again } });
  return out;
}

/** What cannot be taken down says why (docs/design/raids-screen.md, 1.9.6). */
function whyStays(board: Board, tile: number): string {
  // Nobody thinks of taking the generator down, and its card has enough to say.
  if (board.d.objectOn[tile] === heartOf(board)?.id) return '';
  const target = planFor(board, tile) ? 'empty' : demolishTarget(board, tile);
  return typeof target === 'string' && target !== 'empty' ? `<p>${escape(t(`reason.${target}`))}</p>` : '';
}

/** What taking down the thing on a tile gives back. */
export function givesText(board: Board, tile: number): string {
  const goods = goodsText(demolishGives(board, tile));
  return goods ? t('tool.gives', { goods }) : t('tool.givesNone');
}

/** The panel of the raid that is on: where it comes from, and from the first strike how many are left and how long it lasts. */
export function raidHtml(session: Session, board: Board): string {
  const { raid, records, monsters } = board.b;
  const r = records[raid?.index ?? -1];
  if (!r) return '';
  const since = Math.floor((session.world.clock.tick - r.contactTick) / board.config.tickRate);
  const body =
    r.contactTick < 0
      ? `<p>${escape(t('raid.coming'))}</p>`
      : `<div>${escape(t('raid.left', { left: monsters.length, count: r.count }))}</div><div>${escape(t('raid.since', { m: Math.floor(since / 60), s: String(since % 60).padStart(2, '0') }))}</div>`;
  return `<b class="title">${escape(t('result.raid'))}</b>${body}`;
}

/** The note after a raid: what it cost (docs/design/raids-screen.md, 1.10.5). */
export function raidResultHtml(board: Board, raid: number): string {
  const r = board.b.records[raid];
  if (!r) return '';
  const rows: [string, number][] = [['result.killed', killsOf(r)], ['result.walls', r.wallsWrecked], ['result.turrets', r.turretsWrecked], ['result.downed', r.downed.length]];
  return `<button class="close" data-close="raidResult">✕</button><b>${escape(t('raid.result'))}</b><table>${rows.map(([key, n], i) => `<tr><td>${escape(t(key))}</td><td class="${i > 0 && n > 0 ? 'bad' : ''}">${n}</td></tr>`).join('')}</table>`;
}

/** The card of the thing that was clicked: what it is, how it is doing, and what it is set to. `alone` = a rack is set by itself. */
export function thingCard(session: Session, board: Board, tile: number, alone = false, together = 1): string {
  const plan = planFor(board, tile);
  // What is to stand here comes before what stands here now.
  const coming = plan && !betters(board, plan) && (plan.kind === 'build' || plan.kind === 'move') && jobTiles(board, plan).includes(tile);
  const about = (coming ? `<b class="title">${escape(t(planKey(plan)))}</b>` : thingHtml(session, board, tile, alone, together)) + (plan ? planText(session, board, plan, tile, true) : '')
    // A machine or rack is used until its place is taken, so what can be set at it stays within reach.
    + (coming && (board.d.objectOn[tile] ?? -1) >= 0 && isWaiting(board, plan) ? thingHtml(session, board, tile, alone, together) : '');
  return about && about + whyStays(board, tile);
}

/** The card and its buttons in one. */
export function panelHtml(session: Session, board: Board, tile: number, movable: boolean, asker = -1): string {
  const card = thingCard(session, board, tile);
  return card && card + thingGizmos(board, tile, movable, asker).map(gizmoHtml).join('');
}

function thingHtml(session: Session, board: Board, tile: number, alone: boolean, together: number): string {
  const { b, cfg, d, map } = board;
  const key = String(tile);
  const mount = map.mount[key];
  const base = map.base[key];
  const o = b.objects.find((x) => x.id === d.objectOn[tile]) ?? hungBefore(board, tile);
  const title = (def: string): string => `<b class="title">${escape(t(`thing.${def}`))}</b>`;
  if (mount) {
    const weapon = cfg.weapons[mount.def];
    const off = (b.aiming[key]?.onSince ?? 0) < 0 ? whyOff(session, board, mount.def) + whoUses(session, board) : '';
    const state = mount.wrecked ? `<div class="bad">${escape(t('thing.wrecked'))}</div>` : off || `<div class="dim">${escape(t(b.leverDown && b.travel.phase === 'anchored' ? 'turret.awake' : 'turret.asleep'))}</div>`;
    const many = together > 1 ? `<b class="title">${escape(t('turret.many', { name: t(`thing.${mount.def}`), n: together }))}</b>` : title(mount.def);
    const hand = weapon?.byHand && !mount.wrecked ? `<div class="dim">${escape(t('turret.byHand'))}</div>` : '';
    return `${many}<p>${escape(t(`about.${mount.def}`, { range: weapon?.range ?? 0, min: weapon?.minRange ?? 0, draw: weapon?.draw ?? 0, burn: weapon?.burnSeconds ?? 0, rest: weapon?.restSeconds ?? 0 }))}</p>${state}${hand}`;
  }
  if (o) {
    const def = objectDef(cfg, o);
    const { device } = def;
    if (def.fuelStore) return heartCard(session, board);
    const per = device?.takes?.per ?? 0;
    const values = { more: Math.round(100 * (def.patientPace - 1)), n: device ? paceHere(board, device, o.makes, o) : def.rackVolume + def.tankVolume, draw: device?.draw ?? def.coolDraw, per, worth: cfg.items[o.makes]?.fuel ?? 0 };
    // Machines and racks have much to set, so what it is for stands under the mouse on its name.
    const parts: string[] = [];
    if (device) {
      // What waits in it and what it has ready stand beside its name, and what it draws.
      const input = device.takes ? `<span class="held" data-ask="held.input:${device.takes.item}">${swatch(device.takes.item)}${o.holds[device.takes.item] ?? 0}/${device.takes.room}</span>` : '';
      const ready = !device.researches && !device.picks && trayVolume(cfg, device, o) > 0 ? `<span class="held" data-ask="held.tray:${o.makes}">▸${swatch(o.makes)}${trayVolume(cfg, device, o)}</span>` : '';
      const draw = device.draw > 0 ? `<span class="held" data-ask="power">⚡${device.draw}</span>` : '';
      parts.push(`<div class="state"><b class="title" data-ask="about.${o.def}">${escape(t(`thing.${o.def}`))}</b>${input}${ready}${draw}</div><div class="state">${deviceLine(board, o, true)}</div>`, groundLine(board, o));
      if (device.makes.length > 1 && !device.picks) {
        parts.push(`<div class="label">${escape(t('device.makes'))}</div><div class="row">${device.makes.map((item) => sender({ type: 'device.make', object: o.id, item }, `${swatch(item)}${escape(t(`item.${item}`))}`, o.makes === item)).join('')}</div>`);
      }
      if (device.researches) parts.push(`<div class="row"><button data-window="research">${escape(t('research.open'))}</button></div>`);
      parts.push(ordersHtml(board, device));
    } else if (def.rackVolume > 0) parts.push(`<b class="title" data-ask="about.${o.def}">${escape(t(`thing.${o.def}`))}</b>`);
    else parts.push(title(o.def), `<p>${escape(t(`about.${o.def}`, values))}</p>`);
    if (def.coolDraw > 0) {
      const cooled = homePower(board).cooled.has(o.id);
      const left = o.cold * cfg.day.freezer.warmHours;
      const fresh = freshText(board, tile);
      parts.push(`<div class="${cooled ? 'fine' : 'bad'}">${escape(cooled ? t('freezer.cold') : o.cold > 0 ? t('freezer.left', { n: left.toFixed(1) }) : t('freezer.warm'))}</div>`);
      if (o.cold === 0 && fresh) parts.push(`<div class="dim">${escape(t('rack.fresh', { goods: fresh }))}</div>`);
    }
    if (def.rackVolume > 0 && rackAt(board, tile)) parts.push(rackHtml(board, tile, alone));
    if (def.tankVolume > 0) {
      parts.push(meter(t('rack.used'), volumeOf(cfg, o.holds), def.tankVolume, '#ff9a2e'));
      parts.push(`<div class="goods">${kindsIn(cfg, o.holds).map((item) => `<div>${swatch(item)}${escape(t(`item.${item}`))}<b>${o.holds[item]}</b></div>`).join('')}</div>`);
    }
    return parts.join('');
  }
  const kind = Object.keys(cfg.terrain)[(d.land[tile] ?? 0) - 1];
  if (kind !== undefined) {
    // All that hangs together is one thing here: what is left in it, and the word to dig.
    const patch = patchOf(board, tile);
    const item = cfg.terrain[kind]?.item ?? '';
    const { dig, off } = digOrders(board, patch);
    return `${title(kind)}<div>${swatch(item)} ${escape(t(`item.${item}`))} ${patch.reduce((sum, x) => sum + leftIn(board, x), 0)}</div>${dig.length + off.length > 0 ? '' : `<div class="bad">${escape(t('reason.tooFar'))}</div>`}`;
  }
  if (!base) {
    const goods = goodsText(b.stock[key]);
    const fresh = freshText(board, tile);
    const lying = goods ? `<div class="label">${escape(t('thing.floor'))}</div><div>${escape(goods)}</div>${fresh ? `<div class="dim">${escape(t('rack.fresh', { goods: fresh }))}</div>` : ''}` : '';
    return (cropHtml(board, tile) || roomHtml(board, tile)) + lying;
  }
  const hp = cfg.structures[base.def]?.hp ?? 0;
  const parts = [title(base.def)];
  if (base.wrecked) parts.push(`<div class="bad">${escape(t('thing.wrecked'))}</div>`);
  else parts.push(`<p>${escape(t(`about.${base.def}`))}</p>`, meter(t('thing.health'), Math.ceil(hp - (b.damage[key] ?? 0)), hp, '#5dff9a'));
  parts.push(raiseHtml(board, tile));
  return parts.join('');
}
