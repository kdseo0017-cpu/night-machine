/**
 * The screen before a new game: three otters side by side, each can be locked, one button draws the others anew
 * (docs/DECISIONS.md, 2026-12-22, addendum 4, and 2026-12-25, addendum 39; docs/design/power-research-craft-skills.md, 12).
 * It holds nothing but the draw: the run begins when the player says so, with the otters shown.
 */
import { JOBS, SKILLS, type BattleConfig } from '../config';
import { drawAgain, firstDraw, type Draw, type Newcomer } from '../sim/battle/crew';
import { escape, otterFace } from './bits';
import { t } from './i18n';
import { flat, OTTER_SCARVES } from './looks';
import { FLAMES, skillList, talentText } from './skills';

const LOCK = {
  open: flat(['#98a5ae', 'M4 8V5a4 4 0 0 1 8 0h-2a2 2 0 0 0-4 0v3z'], ['#66737d', 'M2 8h14v9H2z'], ['#2a343c', 'M8 11h2v3H8z']),
  shut: flat(['#ffd9a8', 'M4 8V5a5 5 0 0 1 10 0v3h-2V5a3 3 0 0 0-6 0v3z'], ['#ff9a2e', 'M2 8h14v9H2z'], ['#3a2c1b', 'M8 11h2v3H8z']),
};

/** One line about what the mouse is on: `job.<id>`, `talent.<id>`, `lock`, or `limit.<talent>` for a bar with a gold mark. */
export function lineAbout(cfg: BattleConfig, what: string): string {
  const [kind, id = ''] = what.split('.');
  if (kind === 'lock') return t('start.lock');
  if (kind === 'talent') return talentText(cfg, id);
  if (kind === 'limit') {
    const { talents, talent } = cfg.skills;
    const most = (x: string): number => talents[x]?.most ?? 0;
    const [one = '', two = ''] = Object.keys(FLAMES).sort((p, q) => (FLAMES[p] ?? 0) - (FLAMES[q] ?? 0));
    // Without a mark the bar has no limit to speak of: the flames say it all.
    return most(id) < cfg.skills.speed.length - 1 ? t(id === talent ? 'start.limit' : 'start.limit.raised', { most: most(id), one: most(one), two: most(two) }) : talentText(cfg, id);
  }
  const trade = JOBS[id as keyof typeof JOBS];
  return trade ? t('job.about', { main: t(`skill.${trade[0]}`), second: t(`skill.${trade[1]}`) }) : t(`${what}.about`);
}

/** One otter: `i` = its place, which gives it its scarf, as in the game. */
export function otterCard(cfg: BattleConfig, { job, age, levels, talents, name, coat }: Newcomer, i: number, locked: boolean): string {
  const { skills, day, start } = cfg;
  const mood = Math.max(0, day.mood.steps.filter((s) => day.mood.start >= s.from).length - 1);
  const rows = SKILLS.map((skill) => {
    const talent = talents[skill] ?? skills.talent;
    return { skill, level: levels[skill], way: 0, limit: skills.talents[talent]?.most ?? 0, talent };
  });
  return `<div class="who">${otterFace(OTTER_SCARVES[i % OTTER_SCARVES.length] as string, mood, coat)}<div><b>${escape(t(name ?? start.otters[i]?.name ?? ''))}</b><div><span class="job" data-tell="job.${job}">${escape(t(`job.${job}`))}</span> <span class="age">${escape(t('start.age', { n: age }))}</span></div></div>
    <button class="lock${locked ? ' on' : ''}" data-lock="${i}" data-tell="lock" aria-pressed="${locked}" aria-label="${escape(t('start.lock'))}"><svg viewBox="0 0 20 20">${locked ? LOCK.shut : LOCK.open}</svg></button></div>
    ${skillList(rows, skills.speed.length - 1, true)}`;
}

export interface StartActions {
  /** The run may begin. */
  begin(seed: number, crew: Newcomer[]): void;
  /** Away from here without a new run. */
  back(): void;
  clicked(): void;
}

export class StartScreen {
  private readonly cover = document.createElement('div');
  private readonly tip = document.createElement('div');
  private readonly cards: HTMLElement[] = [];
  private draw: Draw | null = null;
  private locked: boolean[] = [];
  /** What lies under it and answers to nobody while it is open. */
  private stilled: HTMLElement[] = [];

  constructor(private readonly cfg: BattleConfig, private readonly actions: StartActions) {
    this.cover.id = 'choose';
    this.cover.className = 'cover';
    this.cover.hidden = true;
    this.cover.innerHTML = `<div class="panel"><h1></h1><div class="otters">${cfg.start.otters.map(() => '<article></article>').join('')}</div>
      <div class="row"><button data-act="back"></button><button data-act="draw"></button><button class="go" data-act="begin"></button></div></div>`;
    this.cards = [...this.cover.querySelectorAll('article')];
    this.tip.id = 'chooseTip';
    this.tip.hidden = true;
    this.cover.append(this.tip);
    document.body.append(this.cover);
    this.cover.addEventListener('click', (e) => this.click(e.target as HTMLElement));
    this.cover.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      this.back();
    });
    for (const type of ['pointerover', 'focusin'] as const) this.cover.addEventListener(type, (e) => this.tell((e.target as HTMLElement).closest<HTMLElement>('[data-tell]')));
    for (const type of ['pointerleave', 'focusout'] as const) this.cover.addEventListener(type, () => this.tell(null));
  }

  back(): void {
    this.actions.clicked();
    this.actions.back();
  }

  get isOpen(): boolean {
    return this.draw !== null;
  }

  open(seed: number): void {
    this.close();
    this.draw = firstDraw(seed, this.cards.length);
    this.locked = this.cards.map(() => false);
    this.stilled = ([...document.body.children] as HTMLElement[]).filter((e) => e !== this.cover && !e.inert);
    for (const e of this.stilled) e.inert = true;
    document.body.classList.add('choosing');
    this.cover.hidden = false;
    this.write();
  }

  close(): void {
    for (const e of this.stilled) e.inert = false;
    this.stilled = [];
    document.body.classList.remove('choosing');
    this.draw = null;
    this.cover.hidden = true;
    this.tell(null);
  }

  /** Everything anew, also after a change of language. */
  private write(): void {
    (this.cover.querySelector('h1') as HTMLElement).textContent = t('start.title');
    for (const [act, key] of [['back', 'fresh.no'], ['draw', 'start.draw'], ['begin', 'start.begin']] as const) this.button(act).textContent = t(key);
    this.cards.forEach((_, i) => this.card(i));
    this.button('draw').disabled = !this.locked.includes(false);
  }

  private button(act: string): HTMLButtonElement {
    return this.cover.querySelector(`[data-act="${act}"]`) as HTMLButtonElement;
  }

  private card(i: number): void {
    const [card, otter] = [this.cards[i], this.draw?.crew[i]];
    if (!card || !otter) return;
    card.classList.toggle('on', this.locked[i] === true);
    card.innerHTML = otterCard(this.cfg, otter, i, this.locked[i] === true);
  }

  private click(target: HTMLElement): void {
    const button = target.closest<HTMLElement>('button');
    const { draw } = this;
    if (!button || !draw) return;
    this.actions.clicked();
    const { act, lock } = button.dataset;
    if (lock !== undefined) {
      const i = Number(lock);
      this.locked[i] = !this.locked[i];
      this.card(i);
      this.button('draw').disabled = !this.locked.includes(false);
      // The button was written anew: the keyboard stays on it.
      this.cards[i]?.querySelector<HTMLElement>('[data-lock]')?.focus();
    } else if (act === 'draw') {
      drawAgain(draw, this.locked);
      this.tell(null);
      this.cards.forEach((_, i) => this.locked[i] || this.card(i));
    } else if (act === 'begin') {
      this.close();
      this.actions.begin(draw.seed, draw.crew);
    } else if (act === 'back') this.actions.back();
  }

  /** The line under what is asked about, or over it at the lower edge of the window. */
  private tell(about: HTMLElement | null): void {
    this.tip.hidden = about === null;
    if (!about) return;
    this.tip.textContent = lineAbout(this.cfg, about.dataset.tell ?? '');
    const at = about.getBoundingClientRect();
    const { offsetWidth: w, offsetHeight: h } = this.tip;
    const { left, right } = this.cover.querySelector('.otters')?.getBoundingClientRect() ?? at;
    const x = Math.max(left, Math.min(right - w, (at.left + at.right - w) / 2));
    const y = at.bottom + h + 12 < innerHeight ? at.bottom + 6 : at.top - h - 6;
    this.tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }
}
