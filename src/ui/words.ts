/** What the panels say about a thing, an otter or a time: pure functions from the state to text and HTML. */
import type { Goods } from '../config';
import type { Board } from '../sim/battle/battle';
import { dutyAt } from '../sim/battle/calendar';
import { objectDef } from '../sim/battle/derive';
import { deviceStatus, hasFuel, readFuel, trayVolume } from '../sim/battle/devices';
import { departLeft, standLeft, type FuelPlan } from '../sim/battle/era';
import { atHand, kindsIn, lacking, missing, rackAt, rackGroup, room, volumeOf } from '../sim/battle/goods';
import { commandable } from '../sim/battle/commands';
import { jobWaits, needsRepair, openRepairs } from '../sim/battle/jobs';
import { cancelProblem, demolishTarget, jobTiles } from '../sim/battle/placement';
import { readPower, turretDraw } from '../sim/battle/power';
import type { DeckObject, Job, Otter } from '../sim/battle/types';
import type { GameCommand } from '../sim/types';
import type { Controls } from './controls';
import { t } from './i18n';
import { itemLook } from './looks';
import type { Session } from './session';

export function escape(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** A small square in the colour of an item. */
export function swatch(item: string): string {
  const { face, light, dark } = itemLook(item);
  return `<i class="swatch" style="background:${face};border-color:${light} ${dark} ${dark} ${light}"></i>`;
}

/** Goods as pictures and numbers, for buttons. */
export function amounts(goods: Goods): string {
  return Object.entries(goods)
    .filter(([, n]) => n > 0)
    .map(([item, n]) => `${swatch(item)}${n}`)
    .join(' ');
}

/** Goods in words: "steel 20, stone 5". */
export function goodsText(goods: Goods | undefined): string {
  return Object.entries(goods ?? {})
    .filter(([, n]) => n > 0)
    .map(([item, n]) => `${t(`item.${item}`)} ${n}`)
    .join(', ');
}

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
  if (o.down) return t('otter.down');
  if (o.resting > 0) return t('otter.bed');
  if (o.swapping > 0) return t('otter.swap');
  if (o.asleep) return t('otter.sleep');
  if (o.outfit === 'gear') {
    if (o.order >= 0) return ordered();
    return t(!b.leverDown ? 'otter.guard' : b.stance === 'inside' ? 'otter.shelter' : 'otter.fight');
  }
  if (o.haul) {
    const item = t(`item.${o.haul.item}`);
    const { to } = o.haul;
    const target = to.at === 'object' ? b.objects.find((x) => x.id === to.id) : undefined;
    if (to.at === 'job') return t('otter.supply', { item });
    return t(target ? (objectDef(board.cfg, target).fuelStore ? 'otter.refuel' : 'otter.feed') : 'otter.haul', { item });
  }
  if (o.job >= 0) {
    const j = b.jobs.find((x) => x.id === o.job);
    return t(`otter.${j?.kind ?? 'build'}`);
  }
  if (o.device >= 0) {
    const at = b.objects.find((x) => x.id === o.device);
    return t('otter.dig', { item: t(`item.${at?.makes ?? ''}`) });
  }
  if (o.carry) return t('otter.haul', { item: t(`item.${o.carry.item}`) });
  if (o.order >= 0) return ordered();
  const duty = dutyAt(board.config, b, session.world.clock);
  if (duty === 'work') return t('otter.nothing');
  return t(duty === 'sleep' ? 'otter.toBed' : 'otter.idle');
}

/** The machine stands in the dark: the last moment to press Depart, not the end (docs/design/raids-screen.md, 1.6.6). */
export function graceText(board: Board, paused: boolean): string {
  const { travel } = board.b;
  const end = standLeft(board);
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

/** The numbers and goods that some refusals mention. */
export function reasonValues(board: Board): Record<string, string | number> {
  const open = openRepairs(board);
  // All open repairs together: each of them alone may still find its goods.
  const goods = Object.keys(board.cfg.items).filter((item) => open.reduce((sum, j) => sum + room(board, { at: 'job', id: j.id }, item), 0) > atHand(board, item));
  return { n: open.length, goods: goods.map((item) => t(`item.${item}`)).join(', ') };
}

/** Why a plan is not worked on, or how far it is. */
function planText(board: Board, j: Job, tile: number): string {
  const wait = jobWaits(board, j);
  const names = lacking(board, j).map((item) => t(`item.${item}`)).join(', ');
  const toCome = kindsIn(board.cfg, j.cost)
    .filter((item) => missing(j, item) > 0)
    .map((item) => `${t(`item.${item}`)} ${j.got[item] ?? 0}/${j.cost[item]}`)
    .join(', ');
  const parts = [t(jobTiles(board, j).includes(tile) ? `plan.${j.kind}` : 'plan.away')];
  if (wait) parts.push(`<span class="bad">${escape(t(`wait.${wait}`, { goods: names }))}</span>`);
  if (toCome) parts.push(escape(t('plan.goods', { goods: toCome })));
  return parts.map((p) => `<div>${p}</div>`).join('');
}

/** Why a turret that has a target is off. */
function whyOff(session: Session, board: Board, def: string): string {
  const never = turretDraw(board.config, def).firing > readPower(session.world.state, board.config).spare;
  return t(never ? 'off.standby' : 'off.later');
}

function deviceLine(board: Board, o: DeckObject): string {
  const status = deviceStatus(board, o);
  const { device } = objectDef(board.cfg, o);
  const values = { item: t(`item.${device?.takes?.item ?? o.makes}`), n: o.limit };
  return `<div class="${status === 'working' ? 'fine' : 'bad'}">${escape(t(`device.${status}`, values))}</div>`;
}

/** The note about the tile under the mouse. */
export function tileHtml(session: Session, board: Board, controls: Controls): string {
  const { hover, tool } = controls;
  if (hover < 0 || session.playback) return '';
  const { b, cfg, d, map } = board;
  if (d.deck[hover] !== 1) return tool.kind === 'hand' ? '' : `<span class="dim">${escape(t('tool.cancel'))}</span>`;
  const chosen = b.otters.find((o) => o.id === controls.selected);
  if (chosen && commandable(board, chosen)) {
    const problem = controls.sendProblem(board);
    return problem ? `<span class="bad">${escape(t(`reason.${problem}`))}</span>` : escape(t('otter.sendTo', { name: t(chosen.name) }));
  }
  const plan = controls.planAt(board, hover);
  if (plan) return `<b>${escape(t(`thing.${plan.def}`))}</b>${planText(board, plan, hover)}<span class="dim">${escape(t('plan.cancel'))}</span>`;
  const key = String(hover);
  const mount = map.mount[key];
  const base = map.base[key];
  const object = b.objects.find((o) => o.id === d.objectOn[hover]);
  const names = [mount?.def, object?.def, base?.def].filter((x): x is string => x !== undefined).map((x) => t(`thing.${x}`));
  const goods = goodsText(b.stock[key]);
  if (names.length === 0) return goods ? `<b>${escape(t('thing.floor'))}</b>${escape(goods)}` : '';
  const hp = base && !base.wrecked ? (cfg.structures[base.def]?.hp ?? 0) : 0;
  const lines: string[] = [];
  if (base?.wrecked || mount?.wrecked) lines.push(`<div class="bad">${escape(t('thing.wrecked', { cost: '' }).trim())}</div>`);
  if (mount && (b.aiming[key]?.onSince ?? 0) < 0) lines.push(`<div class="bad">${escape(whyOff(session, board, mount.def))}</div>`);
  if (object && objectDef(cfg, object).device) lines.push(deviceLine(board, object));
  if (object && objectDef(cfg, object).rackVolume > 0) lines.push(`<div>${escape(goods || t('rack.empty'))}</div><span class="dim">${escape(t('rack.click'))}</span>`);
  if (object && objectDef(cfg, object).fuelStore) lines.push(`<div>${escape(t('fuel.hours', { n: Math.floor(readFuel(board).store) }))}</div>`);
  if (hp > 0) lines.push(`<span class="dim">${Math.ceil(hp - (b.damage[key] ?? 0))} / ${hp}</span>`);
  return `<b>${escape(names.join(' · '))}</b>${lines.join('')}`;
}

function sender(command: GameCommand, text: string, on = false): string {
  return `<button class="${on ? 'on' : ''}" data-send="${escape(JSON.stringify(command))}">${text}</button>`;
}

/** Steps for how much stone is enough. */
const LIMITS = [50, 100, 200, 300, 500];

/** The panel about an otter: what it does, how it is, what it wears, and its call to arms. */
export function otterHtml(session: Session, board: Board, o: Otter): string {
  const arm = o.down ? '' : `<div class="row">${sender({ type: 'otter.arm', otter: o.id, on: !o.armed }, escape(t('otter.arm')), o.armed)}</div>`;
  const hint = o.down ? '' : `<p>${escape(t(commandable(board, o) ? 'otter.clickTile' : 'otter.armFirst'))}</p>`;
  return `<b class="title">${escape(t(o.name))}</b><div>${escape(doing(session, board, o))}</div>${meter(t('otter.health'), o.down ? 0 : Math.ceil(o.hp), board.cfg.otter.hp, '#5dff9a')}
    <div>${escape(t(`otter.outfit.${o.outfit}`))}</div>${hint}${arm}`;
}

/** What is planned for a tile, or for the object on it. */
function planFor(board: Board, tile: number): Job | undefined {
  const object = board.d.objectOn[tile] ?? -1;
  return board.b.jobs.find((j) => jobTiles(board, j).includes(tile)) ?? board.b.jobs.find((j) => j.from >= 0 && j.from === (j.layer === 'object' ? object : tile));
}

/** What can be done with the thing on a tile: move it, take it down, repair it, or call off what is planned for it. */
function actions(board: Board, tile: number, movable: boolean): string {
  const plan = planFor(board, tile);
  if (plan) return cancelProblem(board, plan) ? '' : `<div class="row do">${sender({ type: 'job.cancel', job: plan.id }, escape(t(`cancel.${plan.kind}`)))}</div>`;
  if (board.b.raid) return '';
  const buttons: string[] = [];
  if (movable) buttons.push(`<button data-move="${tile}" title="${escape(t('about.move'))}">${escape(t('tool.move'))}</button>`);
  if (typeof demolishTarget(board, tile) !== 'string') buttons.push(sender({ type: 'demolish.order', tile }, escape(t('tool.demolish'))));
  if (needsRepair(board, tile)) buttons.push(sender({ type: 'repair.order', tile }, escape(t('tool.repair'))));
  return buttons.length > 0 ? `<div class="row do">${buttons.join('')}</div>` : '';
}

/** The panel about the thing that was clicked: what it does, how it is doing, what can be set and done. */
export function panelHtml(session: Session, board: Board, tile: number, movable: boolean): string {
  const plan = planFor(board, tile);
  // What is to stand here comes before what stands here now.
  const coming = plan && (plan.kind === 'build' || plan.kind === 'move') && jobTiles(board, plan).includes(tile);
  const about = (coming ? `<b class="title">${escape(t(`thing.${plan.def}`))}</b>` : thingHtml(session, board, tile)) + (plan ? planText(board, plan, tile) : '');
  return about && about + actions(board, tile, movable);
}

function thingHtml(session: Session, board: Board, tile: number): string {
  const { b, cfg, d, map } = board;
  const key = String(tile);
  const mount = map.mount[key];
  const base = map.base[key];
  const o = b.objects.find((x) => x.id === d.objectOn[tile]);
  const title = (def: string): string => `<b class="title">${escape(t(`thing.${def}`))}</b>`;
  if (mount) {
    const weapon = cfg.weapons[mount.def];
    const off = (b.aiming[key]?.onSince ?? 0) < 0 ? `<div class="bad">${escape(whyOff(session, board, mount.def))}</div>` : '';
    const state = mount.wrecked ? `<div class="bad">${escape(t('thing.wrecked'))}</div>` : off || `<div class="dim">${escape(t(b.leverDown && b.travel.phase === 'anchored' ? 'turret.awake' : 'turret.asleep'))}</div>`;
    return `${title(mount.def)}<p>${escape(t(`about.${mount.def}`, { range: weapon?.range ?? 0, min: weapon?.minRange ?? 0, draw: weapon?.draw ?? 0 }))}</p>${state}`;
  }
  if (o) {
    const def = objectDef(cfg, o);
    const { device } = def;
    const parts = [title(o.def), `<p>${escape(t(`about.${o.def}`, { n: device?.perHour ?? def.rackVolume, draw: device?.draw ?? 0, per: device?.takes?.per ?? 0, hours: Math.round(cfg.fuel.capacity / cfg.fuel.perHour) }))}</p>`];
    if (device) {
      parts.push(deviceLine(board, o));
      if (device.makes.length > 1) {
        parts.push(`<div class="label">${escape(t('device.makes'))}</div><div class="row">${device.makes.map((item) => sender({ type: 'device.make', object: o.id, item }, `${swatch(item)}${escape(t(`item.${item}`))}`, o.makes === item)).join('')}</div>`);
      }
      if (device.takes) parts.push(meter(t('device.input', { item: t(`item.${device.takes.item}`) }), o.holds[device.takes.item] ?? 0, device.takes.room, itemLook(device.takes.item).face));
      parts.push(meter(t('device.tray', { item: t(`item.${o.makes}`) }), trayVolume(cfg, device, o), device.outVolume, itemLook(o.makes).face));
      if (o.limit >= 0) {
        parts.push(`<div class="label">${escape(t('device.limit', { item: t(`item.${o.makes}`) }))}</div><div class="row">${LIMITS.map((n) => sender({ type: 'device.limit', object: o.id, amount: n }, String(n), o.limit === n)).join('')}</div>`);
      }
    }
    if (def.rackVolume > 0 && rackAt(board, tile)) {
      const goods = b.stock[key];
      const group = rackGroup(board, tile);
      parts.push(meter(t('rack.used'), volumeOf(cfg, goods), def.rackVolume, '#c9a066'), `<div>${escape(goodsText(goods) || t('rack.empty'))}</div>`);
      parts.push(`<div class="label">${escape(t(group.length > 1 ? 'rack.acceptsAll' : 'rack.accepts', { n: group.length }))}</div><div class="accepts">`);
      for (const item of Object.keys(cfg.items)) {
        const on = o.accepts.includes(item);
        parts.push(sender({ type: 'rack.accept', tile, item, on: !on }, `<i class="tick">${on ? '✓' : ''}</i>${swatch(item)}${escape(t(`item.${item}`))}`, on));
      }
      parts.push('</div>');
    }
    if (def.fuelStore) {
      const { store, elsewhere } = readFuel(board);
      parts.push(meter(t('fuel.store'), o.holds[cfg.fuel.item] ?? 0, cfg.fuel.capacity, '#ff9a2e'));
      parts.push(`<div>${escape(t('fuel.hours', { n: Math.floor(store) }))} · ${escape(t('fuel.elsewhere', { n: Math.floor(elsewhere) }))}</div>`);
    }
    return parts.join('');
  }
  if (!base) return '';
  const hp = cfg.structures[base.def]?.hp ?? 0;
  const parts = [title(base.def)];
  if (base.wrecked) parts.push(`<div class="bad">${escape(t('thing.wrecked'))}</div>`);
  else parts.push(`<p>${escape(t(`about.${base.def}`))}</p>`, meter(t('thing.health'), Math.ceil(hp - (b.damage[key] ?? 0)), hp, '#5dff9a'));
  if (base.door && !base.wrecked) parts.push(`<div class="row">${sender({ type: 'door.lock', tile, locked: !base.door.locked }, escape(t(base.door.locked ? 'door.unlock' : 'door.lock')), base.door.locked)}</div>`);
  return parts.join('');
}

function meter(name: string, is: number, most: number, color: string): string {
  return `<div class="meter"><span>${escape(name)}</span><em>${is} / ${most}</em><div><u style="width:${Math.min(100, Math.round((100 * is) / most))}%;background:${color}"></u></div></div>`;
}
