/** The note about the tile under the mouse. */
import type { Board } from '../sim/battle/battle';
import { cropGives } from '../sim/battle/crops';
import { objectDef } from '../sim/battle/derive';
import { readGenerator } from '../sim/battle/generator';
import { strengthOf } from '../sim/battle/gate';
import { volumeOf } from '../sim/battle/goods';
import { mountAt } from '../sim/battle/mounts';
import { isMarked } from '../sim/battle/outside';
import { hungBefore } from '../sim/battle/rig';
import type { Controls } from './controls';
import { lastsText } from './heart';
import { silentHtml, storeOf } from './ammo';
import { t, why } from './i18n';
import { partDef } from './parts';
import { LEFT_BUTTON, RIGHT_BUTTON, escape, goodsText } from './bits';
import { bunkerAt } from './rescueCall';
import type { Session } from './session';
import { deviceLine, digLine, groundLine, planKey, planText, whyOff } from './stateLines';

/** The note about the tile under the mouse. Where a turret stands on a wall it ends with which of the two a click takes. */
export function tileHtml(session: Session, board: Board, controls: Controls): string {
  const html = noteHtml(session, board, controls);
  const next = html === '' || session.playback ? null : controls.nextPart(session);
  if (!next) return html;
  const def = partDef(board, controls.hover, next === 'wall');
  return `${html}<div class="dim">${LEFT_BUTTON}${escape(t('tip.next', { name: t(`thing.${def}`) }))}</div>`;
}

function noteHtml(session: Session, board: Board, controls: Controls): string {
  const { hover, tool } = controls;
  if (hover < 0 || session.playback) return '';
  const { b, cfg, d, map } = board;
  const aim = controls.monster >= 0 || controls.guns(board).length > 0 ? controls.aimed(board) : null;
  if (aim && 'turrets' in aim.by) {
    const { order, why: no } = aim;
    if (order?.type === 'turret.hold') return `${RIGHT_BUTTON}${escape(t('turret.hold'))}`;
    if (order?.type === 'turret.aim') return `${RIGHT_BUTTON}${escape(t(order.monster < 0 ? 'turret.let' : 'turret.send'))}`;
    if (no) return `<span class="bad">${escape(why(no))}</span>`;
  }
  if (aim && 'guns' in aim.by) {
    const { by, order, why } = aim;
    const name = t(b.otters.find((o) => o.id === by.guns[0])?.name ?? '');
    if (order?.type === 'otter.aim') return `${RIGHT_BUTTON}${escape(t(order.monster < 0 ? 'otter.letAim' : 'otter.shootAt', { name }))}`;
    if (why) return `<span class="bad">${escape(t(`reason.${why}`))}</span>`;
  }
  const plan = controls.planAt(board, hover);
  if (!plan && d.deck[hover] !== 1) return tool.kind === 'hand' ? outsideHtml(session, board, hover, controls.ground) : `${tool.kind === 'dig' ? spotHtml(board, hover) : ''}<span class="dim">${escape(t('tool.cancel'))}</span>`;
  const chosen = b.otters.find((o) => o.id === controls.sent(board));
  const loads = controls.loads(board);
  if (chosen && !loads) {
    const problem = controls.sendProblem(board);
    return problem ? `<span class="bad">${escape(why(problem))}</span>` : `${RIGHT_BUTTON}${escape(t('otter.sendTo', { name: t(chosen.name) }))}`;
  }
  if (plan) return `<b>${escape(t(planKey(plan)))}</b>${planText(session, board, plan, hover)}${controls.orders(board) ? '' : `<span class="dim">${escape(t('plan.cancel'))}</span>`}`;
  const key = String(hover);
  const mount = mountAt(board, hover);
  const base = map.base[key];
  const object = b.objects.find((o) => o.id === d.objectOn[hover]);
  const names = [mount?.def, object?.def, base?.def].filter((x): x is string => x !== undefined).map((x) => t(`thing.${x}`));
  const goods = goodsText(b.stock[key]);
  const crop = b.crops[key];
  if (names.length === 0) {
    const grown = cfg.day.crops[crop?.def ?? ''];
    const about = crop && grown ? `<b>${escape(t(`thing.${crop.def}`))}</b><div>${escape(!crop.sown ? t('crop.bare') : crop.grown >= grown.hours ? t('crop.ripe', { n: grown.yield }) : t('crop.grows', { n: Math.ceil(grown.hours - crop.grown) }))}</div>${crop.now ? `<div class="dim">${escape(t('crop.ordered', { n: cropGives(cfg, crop) }))}</div>` : ''}` : '';
    return about + (goods ? `<b>${escape(t('thing.floor'))}</b>${escape(goods)}` : '');
  }
  const hp = object ? objectDef(cfg, object).hp : 0;
  const { left, whole } = base && !base.wrecked ? strengthOf(board, hover) : { left: Math.ceil(hp - (b.damage[key] ?? 0)), whole: hp };
  const lines: string[] = [];
  if (base?.wrecked || mount?.wrecked) lines.push(`<div class="bad">${escape(t('thing.wrecked'))}</div>`);
  const store = mount ? storeOf(board, [mount.tile]) : null;
  if (store) lines.push(store.silent ? silentHtml(store) : `<div>${escape(t(`item.${store.item}`))} ${store.held} / ${store.most}</div>`);
  if (mount && !store?.silent && (b.aiming[String(mount.tile)]?.onSince ?? 0) < 0) lines.push(whyOff(board, mount.def));
  if (object && objectDef(cfg, object).device) lines.push(deviceLine(session, board, object));
  if (object && objectDef(cfg, object).rackVolume > 0) lines.push(`<div>${escape(goods || t('rack.empty'))}</div><span class="dim">${escape(t('rack.click'))}</span>`);
  if (object && objectDef(cfg, object).tankVolume > 0) lines.push(`<div>${volumeOf(cfg, object.holds)} / ${objectDef(cfg, object).tankVolume}</div>`);
  if (object && objectDef(cfg, object).fuelStore) lines.push(b.fuel.running ? `<div>${escape(lastsText(readGenerator(board)))}</div>` : `<div class="bad">${escape(t('chip.stopped'))}</div>`);
  if (whole > 0) lines.push(`<span class="dim">${left} / ${whole}</span>`);
  // That it is full stands there in figures.
  const loader = loads && loads.problem !== 'turretFull' ? b.otters.find((o) => o.id === loads.otter) : undefined;
  if (loader && loads?.problem === 'unchanged') lines.push(`<div class="fine">${escape(t('otter.loadsIt', { name: t(loader.name) }))}</div>`);
  else if (loader) lines.push(loads?.problem ? `<div class="bad">${escape(why(loads.problem))}</div>` : `<div>${RIGHT_BUTTON}${escape(t('otter.loadIt', { name: t(loader.name) }))}</div>`);
  return `<b>${escape(names.join(' · '))}</b>${lines.join('')}`;
}

/** Bare ground as a place to dig: what is in it, and how fast it comes. */
function spotHtml(board: Board, tile: number): string {
  const line = digLine(board, tile);
  return line && `<b>${escape(t(`item.${board.cfg.land.bare.item}`))}</b>${line}`;
}

/** The note about a tile before the hull: the rig, a rock or a vein, or goods that lie there. `ground` = the tile of what belongs to the ground (`Controls.ground`). */
function outsideHtml(session: Session, board: Board, tile: number, ground: number): string {
  const { b, cfg, d } = board;
  const rig = hungBefore(board, tile);
  if (rig) return `<b>${escape(t(`thing.${rig.def}`))}</b>${deviceLine(session, board, rig)}${groundLine(board, rig)}`;
  const old = bunkerAt(board, ground);
  if (old) return `<b>${escape(t('thing.bunker'))}</b>${escape(t(old === 'calls' ? 'call.title' : `bunker.${old}`))}`;
  const kind = Object.keys(cfg.terrain)[(d.land[ground] ?? 0) - 1];
  if (kind !== undefined) return `<b>${escape(t(`thing.${kind}`))}</b>`;
  const goods = goodsText(b.stock[String(tile)]);
  const spot = isMarked(board, ground) ? spotHtml(board, ground) : '';
  return spot + (goods && `<b>${escape(t('thing.floor'))}</b>${escape(goods)}`);
}
