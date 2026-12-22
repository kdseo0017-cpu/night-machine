/** The panels over the picture. They show the state and turn clicks into commands. */
import type { GameConfig } from '../config';
import type { Board } from '../sim/battle/battle';
import { needsRepair, wreckPrice } from '../sim/battle/jobs';
import { readPower, turretDraw, upgradeCost } from '../sim/battle/power';
import { priceOf } from '../sim/battle/placement';
import type { Otter } from '../sim/battle/types';
import { drawIcon } from './art';
import type { Controls } from './controls';
import { lang, t } from './i18n';
import { OTTER_SCARVES } from './looks';
import type { Session } from './session';

/** What the build panel offers: walls and doors, then things for the floor, then what goes on a wall. */
function buildable(config: GameConfig): string[] {
  const { structures, objects } = config.battle;
  const mounts = (on: boolean): string[] => Object.keys(structures).filter((id) => (config.buildings[id]?.layer === 'mount') === on);
  return [...mounts(false), ...Object.keys(objects).filter((id) => objects[id]?.buildable), ...mounts(true)];
}

export function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const e = document.getElementById(id);
  if (!e) throw new Error(`missing #${id}`);
  return e as T;
}

function put(e: HTMLElement, text: string): void {
  if (e.textContent !== text) e.textContent = text;
}

function flag(e: HTMLElement, name: string, on: boolean): void {
  if (e.classList.contains(name) !== on) e.classList.toggle(name, on);
}

function show(e: HTMLElement, on: boolean): void {
  if (e.hidden === on) e.hidden = !on;
}

function escape(text: string): string {
  return text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
}

export class Hud {
  private readonly work = byId('work');
  private readonly crew = byId('crew');
  private readonly tip = byId('tip');
  private workButtons = new Map<string, HTMLButtonElement>();
  /** The build panel button under the mouse, for its explanation. */
  private explained = '';
  private builtFor: Session | null = null;
  private resultFor: Session | null = null;
  private resultHidden = false;
  private scale = 1;

  constructor(
    private readonly controls: Controls,
    private readonly actions: { again(): void; same(): void; save(): void },
  ) {
    byId('showResult').addEventListener('click', () => {
      this.resultHidden = false;
    });
  }

  /** Panels keep their share of the screen on large windows. */
  fit(): void {
    const scale = Math.max(1, Math.min(2, Math.min(innerHeight / 800, innerWidth / 1300)));
    if (scale === this.scale) return;
    this.scale = scale;
    for (const id of ['hud', 'intro', 'result']) byId(id).style.zoom = String(scale);
  }

  /** Puts every fixed text on screen in the current language. */
  translate(): void {
    document.documentElement.lang = lang();
    document.title = t('app.title');
    for (const e of document.querySelectorAll<HTMLElement>('[data-t]')) e.textContent = t(e.dataset.t ?? '');
    this.builtFor = null;
    this.resultFor = null;
  }

  say(text: string, urgent: boolean): void {
    const box = byId('say');
    const line = document.createElement('div');
    line.textContent = text;
    line.className = urgent ? 'urgent' : '';
    line.addEventListener('animationend', () => line.remove());
    box.append(line);
    while (box.children.length > 3) box.firstElementChild?.remove();
  }

  /** Where the first line of the messages ends, in pixels of the window. */
  get textBottom(): number {
    return 98 * this.scale;
  }

  /** Room for only one line of messages, the newest. */
  single(on: boolean): void {
    flag(byId('say'), 'single', on);
  }

  private buildPanel(session: Session): void {
    const { config } = session.sim;
    this.work.textContent = '';
    this.workButtons.clear();
    const add = (id: string, label: string, icon: HTMLElement, act: () => void): void => {
      const button = document.createElement('button');
      button.dataset.id = id;
      const name = document.createElement('span');
      name.textContent = label;
      button.append(icon, name, document.createElement('em'));
      button.addEventListener('click', act);
      button.addEventListener('pointerenter', () => (this.explained = id));
      button.addEventListener('pointerleave', () => (this.explained = this.explained === id ? '' : this.explained));
      this.work.append(button);
      this.workButtons.set(id, button);
    };
    const sign = (text: string): HTMLElement => {
      const e = document.createElement('span');
      e.className = 'sign';
      e.textContent = text;
      return e;
    };
    for (const def of buildable(config)) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 80;
      const object = config.battle.objects[def];
      drawIcon(canvas, def, object?.w ?? 1, object?.h ?? 1);
      add(def, t(`thing.${def}`), canvas, () => this.controls.take({ kind: 'build', def }));
    }
    const split = document.createElement('div');
    split.className = 'split';
    this.work.append(split);
    add('move', t('tool.move'), sign('⇄'), () => this.controls.take({ kind: 'move' }));
    add('demolish', t('tool.demolish'), sign('✕'), () => this.controls.take({ kind: 'demolish' }));
    add('repair', t('tool.repair'), sign('✚'), () => this.controls.take({ kind: 'repair' }));
    add('repairAll', t('tool.repairAll'), sign('✚✚'), () => session.send({ type: 'repair.all' }));
    add('generator', t('tool.generator', { n: config.battle.power.perLevel }), sign('⚡'), () => session.send({ type: 'generator.upgrade' }));
    this.explained = '';
  }

  update(session: Session, mouse: { x: number; y: number; over: boolean }): void {
    const board = session.board();
    const { b, cfg } = board;
    const watching = session.playback !== null;
    const over = session.ended;

    // The buttons act on the battle they were made for, so a new one gets new buttons.
    if (this.builtFor !== session) {
      this.buildPanel(session);
      this.crewPanel(session);
      this.builtFor = session;
    }

    // Raids: beaten, running, still to come.
    const raids = byId('raids');
    if (raids.children.length !== cfg.raids.length) raids.innerHTML = '<i></i>'.repeat(cfg.raids.length);
    for (let i = 0; i < cfg.raids.length; i++) {
      const e = raids.children[i] as HTMLElement;
      flag(e, 'done', (b.records[i]?.clearTick ?? -1) >= 0);
      flag(e, 'now', b.raid?.index === i);
    }
    put(byId('materials'), String(b.materials));

    const { output, standby } = readPower(session.world.state, session.sim.config);
    put(byId('standby'), tenths(standby));
    put(byId('output'), tenths(output));
    const powerBox = byId('powerBox');
    const about = t('bar.powerAbout', { share: Math.round(cfg.power.standbyShare * 100) });
    if (powerBox.title !== about) powerBox.title = byId('firingBox').title = about;
    flag(powerBox, 'on', b.leverDown);
    flag(powerBox, 'short', standby >= output);
    const aiming = Object.values(b.aiming);
    const firing = aiming.filter((a) => a.onSince >= 0).length;
    show(byId('firingBox'), b.raid !== null && b.leverDown);
    put(byId('turretsOn'), `${firing} / ${aiming.length}`);
    flag(byId('firingBox'), 'short', firing < aiming.length);

    const pause = byId('pause');
    put(pause, session.paused ? t('bar.resume') : t('bar.pause'));
    flag(pause, 'on', session.paused);
    for (const e of document.querySelectorAll<HTMLElement>('[data-speed]')) flag(e, 'on', Number(e.dataset.speed) === session.speed);

    this.crewUpdate(board);

    // Between raids: work. During one: orders. Watching a record: neither.
    const mending = b.raid !== null && !b.leverDown && anyBroken(board);
    show(this.work, (!b.raid || mending) && !watching && !over);
    show(byId('orders'), b.raid !== null && b.leverDown && !watching && !over);
    show(byId('replay'), watching);
    if (watching) put(byId('replayText'), over ? t('say.replayEnd') : t('say.replay'));
    byId<HTMLButtonElement>('nextRaid').disabled = over;
    flag(byId('inside'), 'on', b.stance === 'inside');
    flag(byId('post'), 'on', b.stance === 'post');
    if (!this.work.hidden) this.workUpdate(board);

    const next = b.records.length;
    show(byId('call'), !b.raid && !watching && !over);
    const call = byId<HTMLButtonElement>('callRaid');
    put(call, t('raid.call', { n: next + 1 }));
    call.disabled = b.leverDown;
    const busy = b.jobs.length > 0 || b.otters.some((o) => o.resting > 0);
    put(byId('callNote'), b.leverDown ? t('reason.leverDown') : busy ? t('raid.busy') : '');
    call.title = t('raid.callAbout', { seconds: cfg.alarm.seconds });

    const lever = byId<HTMLButtonElement>('lever');
    const locked = !b.raid && !b.leverDown;
    flag(lever, 'locked', locked);
    flag(lever, 'ready', b.raid !== null && !b.leverDown && !over);
    flag(lever, 'down', b.leverDown);
    flag(lever, 'raise', !b.raid && b.leverDown && !over);
    lever.setAttribute('aria-pressed', String(b.leverDown));
    put(byId('leverHint'), t(locked ? 'lever.locked' : !b.leverDown ? 'lever.pull' : b.raid || over ? 'lever.on' : 'lever.raise'));

    this.tipUpdate(session, board, mouse);
    this.result(session, board);
  }

  // ---- work between raids

  /** Materials to raise every wreck. */
  private wreckCost(board: Board): number {
    const { map, b } = board;
    let cost = 0;
    for (const layer of ['base', 'mount'] as const) {
      for (const [key, x] of Object.entries(map[layer])) {
        if (x.wrecked && !b.jobs.some((j) => j.kind === 'repair' && j.layer === layer && j.tile === Number(key))) cost += wreckPrice(board, x.def);
      }
    }
    return cost;
  }

  private workUpdate(board: Board): void {
    const { b, config } = board;
    const { tool } = this.controls;
    // With the lever up in a raid, otters in work clothes still repair, and do nothing else.
    flag(this.work, 'mending', b.raid !== null);
    for (const [id, button] of this.workButtons) {
      show(button, b.raid === null || id === 'repair' || id === 'repairAll');
      let cost = 0;
      let on = tool.kind === id || (tool.kind === 'carry' && tool.back === 'move' && id === 'move');
      let usable = !b.leverDown;
      if (id === 'repairAll') {
        cost = this.wreckCost(board);
        usable = usable && anyBroken(board);
      } else if (id === 'generator') {
        const price = upgradeCost(config, b.powerLevel);
        cost = price ?? 0;
        usable = usable && price !== null;
      } else if (id !== 'move' && id !== 'demolish' && id !== 'repair') {
        cost = priceOf(board, id);
        on = tool.kind === 'build' && tool.def === id;
      }
      put(button.querySelector('em') as HTMLElement, cost > 0 ? String(cost) : '');
      flag(button, 'on', on);
      flag(button, 'poor', id !== 'repairAll' && cost > b.materials);
      button.disabled = !usable || (id === 'generator' && cost > b.materials);
    }
  }

  private about(board: Board, id: string): string {
    const { cfg } = board;
    const weapon = cfg.weapons[id];
    const times = cfg.work.calmRepairFactor;
    switch (id) {
      case 'repair':
        return t('about.repair', { times });
      case 'repairAll':
        if (!anyBroken(board)) return t('reason.notDamaged');
        return t('about.repairAll', { cost: this.wreckCost(board), times });
      case 'generator':
        return upgradeCost(board.config, board.b.powerLevel) === null ? t('about.generatorMax') : t('about.generator', { n: cfg.power.perLevel });
      case 'demolish':
        return t('about.demolish', { share: Math.round(cfg.work.demolishRefund * 100), rubble: Math.round(cfg.work.rubbleRefund * 100) });
      default:
        return t(`about.${id}`, weapon ? { range: weapon.range, min: weapon.minRange, draw: weapon.draw } : {});
    }
  }

  // ---- the otters

  private crewPanel(session: Session): void {
    this.crew.textContent = '';
    session.board().b.otters.forEach(({ id, name }, i) => {
      const button = document.createElement('button');
      button.title = t('otter.select');
      button.innerHTML = `<i style="background:${OTTER_SCARVES[i % OTTER_SCARVES.length]}"></i><b>${escape(t(name))}</b><span></span><div class="hp"><u></u></div>`;
      button.addEventListener('click', () => {
        if (session.playback) return;
        this.controls.choose(session, id);
      });
      this.crew.append(button);
    });
  }

  private crewUpdate(board: Board): void {
    const { b, cfg } = board;
    b.otters.forEach((o, i) => {
      const card = this.crew.children[i] as HTMLElement | undefined;
      if (!card) return;
      put(card.querySelector('span') as HTMLElement, t(doing(o, b.raid !== null, b.stance)));
      const share = o.down ? 0 : o.hp / cfg.otter.hp;
      const fill = card.querySelector('u') as HTMLElement;
      const width = `${Math.round(share * 100)}%`;
      if (fill.style.width !== width) fill.style.width = width;
      const color = share > 0.5 ? 'var(--green)' : share > 0.25 ? '#ffd23e' : 'var(--red)';
      if (fill.style.background !== color) fill.style.background = color;
      flag(card, 'picked', this.controls.selected === o.id);
      flag(card, 'down', o.down);
    });
  }

  // ---- the note at the mouse

  private tipUpdate(session: Session, board: Board, mouse: { x: number; y: number; over: boolean }): void {
    const html = this.explained !== '' && !this.work.hidden ? `<b>${escape(this.workButtons.get(this.explained)?.querySelector('span:not(.sign)')?.textContent ?? '')}</b>${escape(this.about(board, this.explained))}` : mouse.over ? this.tileTip(session, board) : '';
    show(this.tip, html !== '');
    if (html === '') return;
    if (this.tip.dataset.html !== html) {
      this.tip.innerHTML = html;
      this.tip.dataset.html = html;
    }
    const w = this.tip.offsetWidth;
    const h = this.tip.offsetHeight;
    // Screen pixels to the panels' own, which grow with the window.
    const k = this.scale;
    let x = mouse.x / k + 18;
    let y = mouse.y / k + 20;
    if (this.explained !== '') {
      const r = this.workButtons.get(this.explained)?.getBoundingClientRect();
      if (r) [x, y] = [(r.left + r.width / 2) / k - w / 2, r.top / k - h - 14];
    }
    x = Math.max(6, Math.min(innerWidth / k - w - 6, x));
    y = Math.max(6, Math.min(innerHeight / k - h - 6, y));
    this.tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }

  private tileTip(session: Session, board: Board): string {
    const { controls } = this;
    const { hover, tool } = controls;
    if (hover < 0 || session.playback) return '';
    const bad = (reason: string): string => `<span class="bad">${escape(t(`reason.${reason}`))}</span>`;
    const preview = controls.preview(board);
    if (preview) {
      const power = tool.kind === 'build' && board.cfg.weapons[preview.def] ? `<div>${escape(this.standbyWith(session, board, preview.def))}</div>` : '';
      return (preview.problem ? bad(preview.problem) : '') + power;
    }
    if (board.d.deck[hover] !== 1) return tool.kind === 'hand' ? '' : `<span class="dim">${escape(t('tool.cancel'))}</span>`;
    const plan = controls.planAt(board, hover);
    if (plan) return `<b>${escape(t(`thing.${plan.def}`))}</b><span class="dim">${escape(t('plan.cancel'))}</span>`;
    const chosen = board.b.otters.find((o) => o.id === controls.selected);
    if (chosen) {
      const problem = controls.sendProblem(board);
      return problem ? bad(problem) : escape(t('otter.sendTo', { name: t(chosen.name) }));
    }
    const key = String(hover);
    const mount = board.map.mount[key];
    const base = board.map.base[key];
    const object = board.b.objects.find((o) => o.id === board.d.objectOn[hover]);
    const names = [mount?.def, object?.def, base?.def].filter((x): x is string => x !== undefined).map((x) => t(`thing.${x}`));
    if (names.length === 0) return '';
    const hp = base && !base.wrecked ? (board.cfg.structures[base.def]?.hp ?? 0) : 0;
    const left = hp - (board.b.damage[key] ?? 0);
    const off = mount && (board.b.aiming[key]?.onSince ?? 0) < 0 ? `<div class="bad">${escape(this.whyOff(session, board, mount.def))}</div>` : '';
    return `<b>${escape(names.join(' · '))}</b>${off}${hp > 0 ? `<span class="dim">${Math.ceil(left)} / ${hp}</span>` : ''}`;
  }

  /** The standby draw before and after building one more turret; the ones already planned count as built. */
  private standbyWith(session: Session, board: Board, def: string): string {
    const { output, standby } = readPower(session.world.state, board.config);
    const one = (id: string): number => turretDraw(board.config, id).standby / 1000;
    const from = board.b.jobs.reduce((sum, j) => sum + (j.kind === 'build' ? one(j.def) : 0), standby);
    return t('tool.standby', { from: tenths(from), to: tenths(from + one(def)), output: tenths(output) });
  }

  /** Why a turret that has a target is off. */
  private whyOff(session: Session, board: Board, def: string): string {
    const never = turretDraw(board.config, def).firing > readPower(session.world.state, board.config).spare;
    return t(never ? 'off.standby' : 'off.later');
  }

  // ---- the end

  private result(session: Session, board: Board): void {
    const cover = byId('result');
    const over = session.world.over;
    if (!over) {
      show(cover, false);
      show(byId('showResult'), false);
      this.resultHidden = false;
      this.resultFor = null;
      return;
    }
    show(cover, !this.resultHidden);
    show(byId('showResult'), this.resultHidden);
    if (this.resultFor === session) return;
    this.resultFor = session;
    const { b, cfg, config } = board;
    const panel = cover.firstElementChild as HTMLElement;
    panel.className = `panel ${over.result}`;
    const weapons = Object.keys(cfg.weapons);
    const seconds = (from: number, to: number): string => (from >= 0 && to >= from ? t('result.seconds', { n: Math.round((to - from) / config.tickRate) }) : '–');
    const cells = (list: (string | number)[], tag = 'td'): string => list.map((x) => `<${tag}>${escape(String(x))}</${tag}>`).join('');
    const end = session.world.clock.tick;
    const rows = b.records.map((r, i) =>
      cells([i + 1, r.count, ...weapons.map((w) => r.kills[w] ?? 0), r.wallsWrecked, r.turretsWrecked, r.downed.length, seconds(r.alarmTick, r.leverTick), seconds(r.contactTick, r.clearTick >= 0 ? r.clearTick : end)]),
    );
    const sum = (of: (r: (typeof b.records)[number]) => number): number => b.records.reduce((a, r) => a + of(r), 0);
    const total = cells([t('result.total'), sum((r) => r.count), ...weapons.map((w) => sum((r) => r.kills[w] ?? 0)), sum((r) => r.wallsWrecked), sum((r) => r.turretsWrecked), sum((r) => r.downed.length), '', '']);
    const time = Math.round(session.world.clock.time);
    panel.innerHTML = `<h1>${escape(t(`result.${over.result}`))}</h1>
      <h2>${escape(t('result.time', { m: Math.floor(time / 60), s: time % 60 }))}</h2>
      <table><tr>${cells([t('result.raid'), t('result.monsters'), ...weapons.map((w) => `${t(`result.${w}`)} ${t('result.kills')}`), t('result.walls'), t('result.turrets'), t('result.downed'), t('result.lever'), t('result.fight')], 'th')}</tr>
      ${rows.map((r) => `<tr>${r}</tr>`).join('')}<tr class="sum">${total}</tr></table>
      <div class="row"><button class="go" data-act="again">${escape(t('result.again'))}</button><button data-act="same">${escape(t('result.same'))}</button><button data-act="save">${escape(t('menu.save'))}</button><button data-act="look">${escape(t('result.look'))}</button></div>`;
    for (const e of panel.querySelectorAll<HTMLElement>('[data-act]')) {
      e.addEventListener('click', () => {
        if (e.dataset.act === 'again') this.actions.again();
        else if (e.dataset.act === 'same') this.actions.same();
        else if (e.dataset.act === 'save') this.actions.save();
        else this.resultHidden = true;
      });
    }
  }
}

/** An amount of power with at most one digit after the point. */
function tenths(x: number): string {
  return String(Math.round(x * 10) / 10);
}

/** Is anything on the base damaged or wrecked? */
function anyBroken(board: Board): boolean {
  const { deck } = board.b;
  for (let y = 0; y < deck.size; y++) {
    for (let x = 0; x < deck.size; x++) if (needsRepair(board, (deck.y + y) * board.d.width + deck.x + x)) return true;
  }
  return false;
}

function doing(o: Otter, raid: boolean, stance: 'post' | 'inside'): string {
  if (o.down) return 'otter.down';
  if (o.resting > 0) return 'otter.bed';
  if (o.swapping > 0) return 'otter.swap';
  if (o.cost > 0) return 'otter.walk';
  if (o.job >= 0) return 'otter.work';
  if (raid && o.outfit === 'gear') return o.order >= 0 ? 'otter.ordered' : stance === 'inside' ? 'otter.shelter' : 'otter.fight';
  return 'otter.idle';
}
