/** The card of the thing that was clicked, and what can be done with it. */
import type { GameConfig } from '../config';
import type { Board } from '../sim/battle/battle';
import { objectDef } from '../sim/battle/derive';
import { heartOf, homePower, paceHere, trayVolume } from '../sim/battle/devices';
import { strengthOf } from '../sim/battle/gate';
import { amountOf, kindsIn, rackAt, trayNow, volumeOf } from '../sim/battle/goods';
import { demolishGives, needsRepair } from '../sim/battle/jobs';
import { mountAt } from '../sim/battle/mounts';
import { cancelProblem, demolishTarget, jobTiles, yields } from '../sim/battle/placement';
import { isSwap, isWaiting } from '../sim/battle/waiting';
import { hasSpot, leftIn, patchOf } from '../sim/battle/outside';
import { hungBefore } from '../sim/battle/rig';
import { digOrders, toolFor } from './controls';
import { silentText, storeHtml, storeOf } from './ammo';
import { t, why } from './i18n';
import { useless } from './fuelRoom';
import { heartCard } from './heart';
import { canFire } from './shares';
import { timesBed } from './layers';
import { hasTurret } from './parts';
import { raiseHtml } from './raising';
import { lockText } from './research';
import { cropHtml, freshText, ordersHtml, rackHtml, roomHtml } from './panels';
import { escape, goodsText, kw, meter, sender, swatch } from './bits';
import { gizmoHtml, type Gizmo } from './gizmos';
import type { Session } from './session';
import { accuracyLine, betters, deviceLine, digLine, groundLine, planFor, planKey, planText, whoUses, whyOff, wordOf } from './stateLines';

/** The card of the thing that was clicked: what it is, how it is doing, and what it is set to. `alone` = a rack is set by itself, `guns` = the turrets that are picked together, `under` = the wall below a turret. */
export function thingCard(session: Session, board: Board, tile: number, alone = false, guns: readonly number[] = [], under = false): string {
  const plan = planFor(board, tile, under);
  // What is to stand here comes before what stands here now.
  const coming = plan && !betters(board, plan) && (plan.kind === 'build' || plan.kind === 'move') && jobTiles(board, plan).includes(tile);
  const about = (coming ? `<b class="title">${escape(t(planKey(plan)))}</b>` : thingHtml(session, board, tile, alone, guns, under)) + (plan ? planText(session, board, plan, tile, true) : '')
    // A machine or rack is used until its place is taken, so what can be set at it stays within reach.
    + (coming && (((board.d.objectOn[tile] ?? -1) >= 0 && isWaiting(board, plan)) || isSwap(board, plan)) ? thingHtml(session, board, tile, alone, guns, under) : '');
  return about && about + whyStays(board, tile, under);
}

/** The card and its buttons in one. */
export function panelHtml(session: Session, board: Board, tile: number, movable: boolean, under = false): string {
  const card = thingCard(session, board, tile, false, [], under);
  return card && card + thingGizmos(board, tile, movable, under).map(gizmoHtml).join('');
}

/** The size of the block of walls that a turret stands on, for the words about it. */
export const sizeOf = ({ config }: { config: GameConfig }, def: string): { w: number; h: number } => ({ w: config.buildings[def]?.w ?? 1, h: config.buildings[def]?.h ?? 1 });

function thingHtml(session: Session, board: Board, tile: number, alone: boolean, guns: readonly number[], under: boolean): string {
  const { b, cfg, d, map } = board;
  const key = String(tile);
  const mount = under ? undefined : mountAt(board, tile);
  const base = map.base[key];
  const o = b.objects.find((x) => x.id === d.objectOn[tile]) ?? hungBefore(board, tile);
  const title = (def: string): string => `<b class="title">${escape(t(`thing.${def}`))}</b>`;
  if (mount) {
    const weapon = cfg.weapons[mount.def];
    const picked = guns.length > 1 ? guns : [mount.tile];
    const store = storeOf(board, picked);
    const silent = store ? silentText(store) : '';
    const off = (b.aiming[String(mount.tile)]?.onSince ?? 0) < 0 ? whyOff(board, mount.def) + whoUses(board) : '';
    const state = mount.wrecked ? `<div class="bad">${escape(t('thing.wrecked'))}</div>` : silent ? `<div class="bad">${escape(silent)}</div>` : off || `<div class="dim">${escape(t(!canFire(board) ? 'turret.silent' : b.raid ? 'turret.awake' : 'turret.asleep'))}</div>`;
    const aim = !mount.wrecked && weapon?.fire === 'line' ? accuracyLine(board) : '';
    const many = guns.length > 1 ? `<b class="title">${escape(t('turret.many', { name: t(`thing.${mount.def}`), n: guns.length }))}</b>` : title(mount.def);
    const hand = weapon?.byHand && !mount.wrecked ? `<div class="dim">${escape(t(weapon.fire === 'flame' ? 'turret.byPlace' : 'turret.byHand'))}</div>` : '';
    return `${many}<p>${escape(t(`about.${mount.def}`, { range: weapon?.range ?? 0, heat: weapon?.heatRange ?? 0, min: weapon?.minRange ?? 0, draw: weapon?.draw ?? 0, burn: weapon?.burnSeconds ?? 0, rest: weapon?.restSeconds ?? 0, ...sizeOf(board, mount.def) }))}</p>${state}${store ? storeHtml(store) : ''}${aim}${hand}`;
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
      const input = device.takes ? `<span class="held" data-ask="held.input:${device.takes.item}">${swatch(device.takes.item)}${amountOf(o.holds, device.takes.item)}/${Math.max(amountOf(o.holds, device.takes.item), trayNow(board, o, device.takes.item))}</span>` : '';
      const ready = !device.researches && !device.picks && trayVolume(cfg, device, o) > 0 ? `<span class="held" data-ask="held.tray:${o.makes}">▸${swatch(o.makes)}${trayVolume(cfg, device, o)}</span>` : '';
      const draw = device.draw > 0 ? `<span class="held" data-ask="power">⚡${escape(kw(device.draw))}</span>` : '';
      parts.push(`<div class="state"><b class="title" data-ask="about.${o.def}">${escape(t(`thing.${o.def}`))}</b>${input}${ready}${draw}</div><div class="state">${deviceLine(board, o, true)}</div>`, groundLine(board, o), useless(board, o.makes) ? `<div class="dim">${escape(t('device.cannotBurn', { n: b.tier }))}</div>` : '');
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
  if (d.deck[tile] !== 1 && hasSpot(board, tile)) return `<b class="title">${escape(t(`item.${cfg.land.bare.item}`))}</b>${digLine(board, tile)}`;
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
function whyStays(board: Board, tile: number, under: boolean): string {
  // Nobody thinks of taking the generator down, and its card has enough to say.
  if (board.d.objectOn[tile] === heartOf(board)?.id) return '';
  const turret = under && board.d.outer[tile] !== 1 ? mountAt(board, tile) : null;
  const target = planFor(board, tile, under) ? 'empty' : !under ? demolishTarget(board, tile) : turret ? `stands:${turret.def}` : board.d.outer[tile] === 1 ? 'outerWall' : 'jobHere';
  return typeof target === 'string' && target !== 'empty' ? `<p>${escape(why(target))}</p>` : '';
}

/** What can be done with the thing on a tile: switch it, move it, take it down, repair it, build another, or call off what is planned for it. */
export function thingGizmos(board: Board, tile: number, movable: boolean, under = false): Gizmo[] {
  const { b, cfg, d, map } = board;
  const out: Gizmo[] = [];
  const plan = planFor(board, tile, under);
  const turret = !under && hasTurret(board, tile);
  const o = b.objects.find((x) => x.id === d.objectOn[tile]) ?? hungBefore(board, tile);
  const mount = turret ? mountAt(board, tile) : null;
  const base = turret ? undefined : map.base[String(tile)];
  const def = mount ? undefined : o && objectDef(cfg, o);
  if (o && def?.device && def.device.draw > 0) out.push({ sign: 'power', name: t(o.on ? 'device.turnOff' : 'device.turnOn'), on: !o.on, send: { type: 'device.power', object: o.id, on: !o.on } });
  if (!mount && !o && base?.door && !base.wrecked) out.push({ sign: 'lock', name: t(base.door.locked ? 'door.unlock' : 'door.lock'), on: base.door.locked, send: { type: 'door.lock', tile, locked: !base.door.locked } });
  if (d.deck[tile] !== 1 && !o && hasSpot(board, tile)) {
    // All that hangs together is one thing here.
    const { dig, off } = digOrders(board, patchOf(board, tile));
    if (dig.length > 0) out.push({ sign: 'dig', name: t('tool.dig'), send: { type: 'dig.mark', tiles: dig, on: true } });
    if (off.length > 0) out.push({ sign: 'cancel', name: t('cancel.dig'), send: { type: 'dig.mark', tiles: off, on: false } });
  }
  // A wall goes only after what stands on it.
  const target = under || (turret && !mount) ? 'empty' : demolishTarget(board, tile);
  const demolish: Gizmo[] = typeof target === 'string' ? [] : [{ sign: 'demolish', name: t('tool.demolish'), ask: `gives.${tile}`, send: { type: 'demolish.order', tile } }];
  if (plan) {
    if (!cancelProblem(board, plan)) out.push({ sign: 'cancel', name: t(`cancel.${wordOf(board, plan)}`), send: { type: 'job.cancel', job: plan.id } });
    if (yields(plan)) out.push(...demolish);
  } else {
    if (movable && !under) out.push({ sign: 'move', name: t('tool.move'), ask: 'move', does: { move: tile } });
    out.push(...demolish);
    // Each of the two is mended by itself.
    const part = turret ? 'mount' : under ? 'base' : undefined;
    if (needsRepair(board, tile, part)) out.push({ sign: 'repair', name: t('tool.repair'), send: { type: 'repair.order', tile, ...(part ? { part } : {}) } });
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
