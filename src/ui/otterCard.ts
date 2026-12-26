/** An otter that is chosen: what it does, its card and what can be set for it. */
import type { Board } from '../sim/battle/battle';
import { calendarTick, dutyOf } from '../sim/battle/calendar';
import { objectDef } from '../sim/battle/derive';
import { isCalled, recovery } from '../sim/battle/care';
import { commandable } from '../sim/battle/commands';
import { digAt } from '../sim/battle/outside';
import { isThere } from '../sim/battle/pastime';
import { projectNow } from '../sim/battle/research';
import type { DeckObject, Otter } from '../sim/battle/types';
import { stopTicks } from '../sim/battle/wounds';
import { t } from './i18n';
import { OTTER_SCARVES } from './looks';
import { moodColor, moodStep, pageHtml, tabsHtml, healthHtml, patientHtml, type OtterTab, switches } from './panels';
import { escape, otterFace, swatch } from './bits';
import type { Gizmo } from './gizmos';
import type { Session } from './session';
import { accuracyLine } from './stateLines';

/** What an otter does right now. */
export function doing(session: Session, board: Board, o: Otter): string {
  const { b } = board;
  const ordered = (): string => t(o.y * board.d.width + o.x === o.order ? 'otter.ordered' : 'otter.walk');
  if (o.down) return o.bleeding > 0 ? t('otter.worsens') : t('otter.recovers', { n: Math.floor(100 * recovery(board, o)) });
  if (o.stopping > 0) return t('otter.stopping');
  if (o.swapping > 0) return t('otter.swap');
  if (o.asleep) return t(o.activity === 'cure' ? 'otter.cure' : 'otter.sleep');
  if (o.care) {
    const patient = b.otters.find((x) => x.id === o.care?.patient);
    return t(`otter.care.${o.care.kind}`, { name: t(patient?.name ?? '') });
  }
  if (o.outfit === 'work' && isCalled(board, o)) return t('otter.toGear');
  if (o.meal) return t(o.meal.left > 0 ? 'otter.eat' : 'otter.toMeal', { item: t(`item.${o.meal.item}`) });
  if (o.bed >= 0) return t('otter.toBed');
  // Also one that is called to fight brings rounds in between.
  if (o.haul?.to.at === 'mount') return t(o.haul.loading ? 'otter.load' : 'otter.toLoad', { item: t(`item.${o.haul.item}`), thing: t(`thing.${board.map.mount[String(o.haul.to.id)]?.def ?? ''}`) });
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
  if (o.dig) return t('otter.dig', { item: t(`item.${digAt(board, o.dig.tile)?.item ?? ''}`) });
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

/** The card of an otter: its pages over its name, what it does and its three bars. The pages open upward, so that the name stays where it is. */
export function otterHtml(session: Session, board: Board, o: Otter, tab: OtterTab = ''): string {
  const { cfg, b } = board;
  const { hunger, rest } = cfg.day;
  const bar = (key: string, value: number, color: string, ask = ''): string => `<div class="thin"${ask ? ` data-ask="${ask}"` : ''}><span>${escape(t(key))} <b>${Math.round(value)}</b></span><div><u style="width:${Math.round(value)}%;background:${color}"></u></div></div>`;
  const scarf = OTTER_SCARVES[b.otters.indexOf(o) % OTTER_SCARVES.length] ?? OTTER_SCARVES[0];
  const hint = commandable(board, o) ? `<p>${escape(t('otter.clickTile'))}</p>` : '';
  const bars = bar('otter.mood', o.mood, moodColor(board, o.mood), 'mood') + bar('otter.hunger', o.hunger, o.hunger < hunger.low ? '#ff5a4c' : '#9fc4d8') + bar('otter.rest', o.rest, o.rest < rest.low ? '#ff5a4c' : '#9fc4d8');
  return `<div class="who">${otterFace(scarf, moodStep(board, o.mood), o.coat)}<div><b class="title">${escape(t(o.name))}</b><div class="doing">${o.carry ? swatch(o.carry.item) : ''}${escape(doing(session, board, o))}</div></div></div>${o.outfit === 'gear' && !o.down ? accuracyLine(board) : ''}
    ${tab === 'health' ? '' : healthHtml(board, o)}${patientHtml(board, o)}${hint}${tabsHtml(tab)}<div class="thins">${bars}</div>${pageHtml(session, board, o, tab)}`;
}

/** What can be set for an otter, and its call to arms. */
export function otterGizmos(session: Session, board: Board, o: Otter): Gizmo[] {
  if (session.playback) return [];
  const out: Gizmo[] = [];
  // First of all: it cannot wait (docs/design/body-rooms-care.md, 12.4).
  if (!o.down && o.bleeding > 0) out.push({ sign: 'bandage', name: t('otter.stop'), on: o.stopping > 0, off: o.stopping > 0, ask: `stop:${Math.round((10 * stopTicks(board, o)) / board.config.tickRate) / 10}`, send: { type: 'otter.stop', otter: o.id } });
  if (!o.down) out.push({ sign: 'arm', name: t('otter.arm'), on: o.armed, ask: 'arm', send: { type: 'otter.arm', otter: o.id, on: !o.armed } });
  return [...out, ...switches(board, o)];
}
