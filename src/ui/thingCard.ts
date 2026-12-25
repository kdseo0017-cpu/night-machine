/** The card of the thing that was clicked, and what can be done with it. */
import type { Board } from '../sim/battle/battle';
import { objectDef } from '../sim/battle/derive';
import { heartOf, homePower, paceHere, trayVolume } from '../sim/battle/devices';
import { strengthOf } from '../sim/battle/gate';
import { kindsIn, rackAt, volumeOf } from '../sim/battle/goods';
import { errandProblem } from '../sim/battle/errands';
import { demolishGives, needsRepair } from '../sim/battle/jobs';
import { cancelProblem, demolishTarget, jobTiles, yields } from '../sim/battle/placement';
import { isWaiting } from '../sim/battle/waiting';
import { leftIn, patchOf } from '../sim/battle/outside';
import { hungBefore } from '../sim/battle/rig';
import { digOrders, toolFor } from './controls';
import { t } from './i18n';
import { heartCard } from './heart';
import { timesBed } from './layers';
import { raiseHtml } from './raising';
import { lockText } from './research';
import { cropHtml, freshText, ordersHtml, rackHtml, roomHtml } from './panels';
import { escape, goodsText, meter, sender, swatch } from './bits';
import { gizmoHtml, type Gizmo } from './gizmos';
import type { Session } from './session';
import { betters, deviceLine, groundLine, planFor, planKey, planText, whoUses, whyOff, wordOf } from './stateLines';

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
    const values = { more: Math.round(100 * (timesBed(cfg, def.healPerHour) - 1)), n: device ? paceHere(board, device, o.makes, o) : def.rackVolume + def.tankVolume, draw: device?.draw ?? def.coolDraw, per, worth: cfg.items[o.makes]?.fuel ?? 0 };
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
  const { left, whole } = strengthOf(board, tile);
  const parts = [title(base.def)];
  if (base.wrecked) parts.push(`<div class="bad">${escape(t('thing.wrecked'))}</div>`);
  else parts.push(`<p>${escape(t(`about.${base.def}`))}</p>`, meter(t('thing.health'), left, whole, '#5dff9a'));
  parts.push(raiseHtml(board, tile));
  return parts.join('');
}

/** What cannot be taken down says why (docs/design/raids-screen.md, 1.9.6). */
function whyStays(board: Board, tile: number): string {
  // Nobody thinks of taking the generator down, and its card has enough to say.
  if (board.d.objectOn[tile] === heartOf(board)?.id) return '';
  const target = planFor(board, tile) ? 'empty' : demolishTarget(board, tile);
  return typeof target === 'string' && target !== 'empty' ? `<p>${escape(t(`reason.${target}`))}</p>` : '';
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

/** What taking down the thing on a tile gives back. */
export function givesText(board: Board, tile: number): string {
  const goods = goodsText(demolishGives(board, tile));
  return goods ? t('tool.gives', { goods }) : t('tool.givesNone');
}
