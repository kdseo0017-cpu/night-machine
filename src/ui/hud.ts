/** The panels over the picture. They show the state and turn clicks into commands. */
import { battleConfig, type GameConfig, type Goods, type Mark, type Skill } from '../config';
import { GuideList, guideLines } from './guide';
import type { Board } from '../sim/battle/battle';
import { objectDef } from '../sim/battle/derive';
import { firingNow } from '../sim/battle/outlook';
import { undoable } from '../sim/battle/commands';
import { awaitsFuel } from '../sim/battle/travel';
import { cropDraw } from '../sim/battle/crops';
import { fuelNobody, fuelRate, full, hasFuel, heldFuel, homeLine, homePower, paceHere, readFuel } from '../sim/battle/devices';
import { materials, total } from '../sim/battle/goods';
import { capReason, moduleCap, outputOf } from '../sim/battle/tier';
import { fuelGoal, fuelPlan, standLeft, type FuelPlan } from '../sim/battle/era';
import { demolishTarget, modulePrice, priceOf } from '../sim/battle/placement';
import type { Sky } from '../sim/battle/calendar';
import { careLacks } from '../sim/battle/care';
import { foodDays, foodGap } from '../sim/battle/food';
import { drawIcon } from './art';
import type { Controls, Tool } from './controls';
import { diaryHtml, killsOf } from './diary';
import { lang, t } from './i18n';
import { DRAWERS, healthColor, OTTER_SCARVES } from './looks';
import type { Chip, Notes } from './notes';
import type { Portrayed } from './painter';
import { aboard, cardOf, foodClass, lacksText, moodColor, moodStep, productHtml, roomHtml, tableHtml, type OtterTab } from './panels';
import { skillFacts } from './skills';
import { known, lockText, showAs } from './research';
import type { Session } from './session';
import type { Edges } from './show';
import { escape, face, gaugeHtml, goodsText, swatch } from './bits';
import { adviceText, clockText, doing, givesText, graceText, raidHtml, raidResultHtml, otterHtml, panelHtml, spanText, tileHtml } from './words';

/**
 * Below this many pixels the panels take their small arrangement (`small` in style.css): the bar in two rows, everything
 * at the bottom in one strip, the machine in the space between. `narrow` = the width alone asks for it.
 */
const ROOM = { width: 1280, height: 700 };

/** Milliseconds for which a word beside the mouse stands. */
const WORD = 1500;

/** Pixels of a picture on the build panel. */
const ICON = 80;

/** What the build panel offers, drawer by drawer. */
function drawers(config: GameConfig): { id: string; things: string[] }[] {
  const { structures, objects, day } = config.battle;
  const all = [...Object.keys(structures), ...Object.keys(objects).filter((id) => objects[id]?.buildable), ...Object.keys(day.crops), 'module'];
  const placed = DRAWERS.map(({ id, things }) => ({ id, things: things.filter((x) => all.includes(x)) }));
  placed[placed.length - 1]?.things.push(...all.filter((x) => !DRAWERS.some((g) => g.things.includes(x))));
  return placed;
}

/** The numbers that fixed texts mention. More modules burn more. */
export function numbers({ battle }: GameConfig, board?: Board): Record<string, number> {
  const { era, fuel, day } = battle;
  const perHour = board ? fuelRate(board) : fuel.perHour;
  return { size: battle.deck.size, module: fuel.perModule, food: day.food.greenDays, light: era.lightDays, days: era.darkDays, grace: era.graceSeconds, credit: era.creditSeconds, before: era.warningHours, perHour, chemfuel: battle.items.chemfuel?.fuel ?? 0, fuel: fuelGoal(battle) * perHour };
}

export function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const e = document.getElementById(id);
  if (!e) throw new Error(`missing #${id}`);
  return e as T;
}

function put(e: HTMLElement, text: string): void {
  if (e.textContent !== text) e.textContent = text;
}

function fill(e: HTMLElement, html: string): void {
  if (e.dataset.html === html) return;
  e.innerHTML = html;
  e.dataset.html = html;
}

function flag(e: HTMLElement, name: string, on: boolean): void {
  if (e.classList.contains(name) !== on) e.classList.toggle(name, on);
}

function show(e: HTMLElement, on: boolean): void {
  if (e.hidden === on) e.hidden = !on;
}

/** Is it dark, or about to be, so that a mere direction is enough to drive off? */
export function fleesNow({ sky, sim, hourTicks }: Session): boolean {
  return sky.dark || sky.toDark <= sim.config.battle.era.warningHours * hourTicks;
}

/** Waits the machine for fuel, so that the button calls its way off? Not in the dark: to stand there is the end. */
export function callsOff(session: Session): boolean {
  return awaitsFuel(session.board().b.travel) && !session.sky.dark;
}

const TOOLS = ['drive', 'dig', 'demolish', 'repair', 'rebuild', 'undo'] as const;

/** The windows over the base: the table of work and the log. */
export type WindowId = '' | 'table' | 'log';

/** The saves a lost run can go back to. */
export type SaveId = 'last' | 'warning';

export interface HudActions {
  /** Pictures of things from whoever draws the game. */
  portraits(things: readonly Portrayed[], size: number): Promise<Map<string, ImageData>>;
  /** Moves the view to what an alarm is about. */
  show(chip: Chip): void;
  /** Those that belong to this run, the newest first, and when they were made. */
  saves(): { id: SaveId; sky: Sky }[];
  load(id: SaveId): void;
  again(): void;
  same(): void;
  save(): void;
  goOn(): void;
  title(): void;
  /** Opens one of the windows over the base, which stop the clock while they are open; '' = closes it. */
  window(name: WindowId): void;
  /** Closes the options. */
  closeMenu(): void;
}

export class Hud {
  private readonly work = byId('work');
  private readonly crew = byId('crew');
  private readonly tip = byId('tip');
  private workButtons = new Map<string, HTMLButtonElement>();
  private tabs = new Map<string, HTMLButtonElement>();
  /** The open drawer of the build panel, or ''. */
  private drawer = '';
  /** Where the mouse is on the panels. */
  private at = { x: -1, y: -1 };
  window: WindowId = '';
  /** The page of an otter's window that is open. It stays while one otter after the other is looked at. */
  private page: OtterTab = 'state';
  /** Every panel and window that is open, in the order in which they were opened. */
  private opened: string[] = [];
  /** The build panel button under the mouse, for its explanation. */
  private explained = '';
  /** The element of the bars under the mouse that has an explanation. */
  private asked: HTMLElement | null = null;
  private builtFor: Session | null = null;
  private resultFor = '';
  private resultHidden = false;
  private scale = 1;
  private current: Session | null = null;
  guideOpen = true;
  readonly guideList = new GuideList();
  /** A small window shows only the lines there is room for; a click on them opens the whole list beside the column. */
  private guideWhole = false;
  /** The panel at the right folds up to its title in a small window, by a click on that; and what it was about then. */
  private folded = false;
  private foldedFor = '';
  /** What the list was last fitted to. */
  private guideKey = '';
  eraOpen = false;
  /** The first dark era is over, and the player has not yet gone on. */
  survived = false;

  constructor(
    private readonly controls: Controls,
    private readonly notes: Notes,
    private readonly actions: HudActions,
    private readonly clicked: () => void,
  ) {
    byId('showResult').addEventListener('click', () => {
      this.resultHidden = false;
    });
    // These panels are written anew while the mouse button is down, so they act on the press itself.
    for (const id of ['info', 'crew', 'eraBox', 'guide', 'table', 'chips', 'bar', 'raidResult']) {
      byId(id).addEventListener('pointerdown', (e) => {
        const button = (e.target as HTMLElement).closest<HTMLElement>('[data-send], [data-tab], [data-table], [data-otter], [data-close], [data-move], [data-aim], [data-product], [data-chip]');
        if (!button || !this.current || (button as HTMLButtonElement).disabled) return;
        const { send, otter, close, move, aim, product, chip, back } = button.dataset;
        if (e.button === 2) {
          if (back) this.current.send(JSON.parse(back));
          return back ? this.clicked() : undefined;
        }
        if (e.button !== 0) return;
        e.preventDefault();
        if (close?.startsWith('note.')) this.notes.close(close.slice(5));
        else if (chip) this.follow(this.current, chip);
        else if (product) this.controls.look(product);
        else if (close === 'info') {
          if (this.controls.panel) this.controls.back(this.current.board());
          else this.controls.reset();
        }
        else if (close === 'guide') {
          // The whole list beside the column folds up first.
          if (this.small && this.guideWhole) this.guideWhole = false;
          else this.guideOpen = false;
        }
        else if (close === 'eraBox') this.eraOpen = false;
        else if (close === 'table') this.actions.window('');
        else if (close === 'raidResult') this.notes.result = -1;
        else if (aim) this.controls.aim(this.current.board(), Number(aim));
        else if (move) this.controls.lift(this.current.board(), Number(move));
        else if (button.dataset.tab) this.page = button.dataset.tab as OtterTab;
        else if (button.dataset.table) this.actions.window('table');
        else if (send) this.current.send(JSON.parse(send));
        else if (otter && !this.current.playback) return this.controls.choose(this.current, Number(otter));
        this.clicked();
      });
    }
    byId('guide').addEventListener('click', (e) => {
      const { classList } = byId('guide');
      if ((e.target as HTMLElement).closest('[data-close]') || !(classList.contains('cut') || classList.contains('whole'))) return;
      this.guideWhole = !this.guideWhole;
      this.clicked();
    });
    byId('info').addEventListener('pointerdown', (e) => {
      if (this.small && e.button === 0 && (e.target as HTMLElement).closest('.title')) this.folded = !this.folded;
    });
    // The strip and the lines change their height with the language, a raid, an open drawer and the window.
    const watch = new ResizeObserver(() => this.edges());
    for (const id of ['bar', 'era', 'banner', 'work', 'orders', 'replay', 'right', 'course']) watch.observe(byId(id));
    // The sign of a material in the price of a card tells about the material, and the card stays where it is.
    let onSign = false;
    this.work.addEventListener('pointerdown', (e) => {
      const product = e.button === 0 ? (e.target as HTMLElement).closest<HTMLElement>('[data-product]')?.dataset.product : undefined;
      onSign = product !== undefined;
      if (!product) return;
      this.controls.look(product);
      this.clicked();
    });
    this.work.addEventListener(
      'click',
      (e) => {
        if (onSign) e.stopPropagation();
        onSign = false;
      },
      true,
    );
    byId('hud').addEventListener('contextmenu', (e) => e.preventDefault());
    byId('hud').addEventListener('pointermove', (e) => (this.at = { x: e.clientX, y: e.clientY }));
    byId('hud').addEventListener('pointerover', (e) => (this.asked = (e.target as HTMLElement).closest<HTMLElement>('[data-ask]')));
    byId('hud').addEventListener('pointerleave', () => (this.asked = null));
  }

  /** A click on an alarm shows the place and opens what it is about. */
  private follow(session: Session, id: string): void {
    const chip = this.notes.chips(session, session.board()).find((c) => c.id === id);
    if (!chip) return;
    this.controls.reset();
    if (chip.otter !== undefined) this.controls.selected = chip.otter;
    else if (chip.tile !== undefined) this.controls.inspected = chip.tile;
    else if (chip.product) this.controls.product = chip.product;
    else if (chip.raid) this.controls.raid = true;
    this.actions.show(chip);
  }

  /** Keeps the order in which panels and windows were opened. */
  private lookAround(): void {
    const open = [
      ['menu', !byId('menu').hidden],
      ['window', this.window !== ''],
      ['era', this.eraOpen],
      ['info', this.controls.panel],
      ['drawer', this.drawer !== ''],
      ['guide', this.small && this.guideWhole && this.guideOpen],
    ].flatMap(([name, is]) => (is ? [name as string] : []));
    this.opened = [...this.opened.filter((x) => open.includes(x)), ...open.filter((x) => !this.opened.includes(x))];
  }

  /**
   * One step back (docs/design/raids-screen.md, 1.7.4): the tool in hand, then the panel or window opened last, then the
   * selected otter. `first` = what comes right after the tool; it says whether there was something to do.
   */
  stepBack(first: () => boolean = () => false): void {
    if (this.controls.putAway() || first()) return;
    this.lookAround();
    switch (this.opened.pop()) {
      case 'menu':
        return this.actions.closeMenu();
      case 'window':
        return this.actions.window('');
      case 'era':
        this.eraOpen = false;
        return;
      case 'info':
        return this.current ? this.controls.back(this.current.board()) : this.controls.closePanel();
      case 'drawer':
        this.drawer = '';
        return;
      case 'guide':
        this.guideWhole = false;
        return;
      default:
        this.controls.leave();
    }
  }

  /** Panels keep their share of the screen on large windows, and get their own arrangement in small ones. */
  fit(): void {
    if (this.fitted.w === innerWidth && this.fitted.h === innerHeight) return;
    this.fitted = { w: innerWidth, h: innerHeight };
    const root = document.documentElement;
    this.small = innerWidth < ROOM.width || innerHeight < ROOM.height;
    flag(root, 'small', this.small);
    flag(root, 'narrow', innerWidth < ROOM.width);
    flag(root, 'low', innerHeight < ROOM.height);
    this.edges();
    const scale = Math.max(1, Math.min(2, Math.min(innerHeight / 800, innerWidth / 1300)));
    if (scale === this.scale) return;
    this.scale = scale;
    for (const id of ['hud', 'intro', 'result', 'fresh']) byId(id).style.zoom = String(scale);
  }

  private fitted = { w: 0, h: 0 };
  /** Is the window too small for the usual arrangement? */
  private small = false;
  /** What the panels take at the edges of a small window, for the camera. */
  covered: Edges | null = null;
  /** Where the lines at the top end, in a small window. */
  private linesEnd = 0;

  /** Small windows: what opens over the base stands between the lines at the top and whatever stands at the bottom. */
  private edges(): void {
    if (!this.small) {
      this.covered = null;
      return;
    }
    const box = (id: string): DOMRect => byId(id).getBoundingClientRect();
    const lines = ['era', 'banner'].map((id) => box(id).bottom);
    const bar = box('bar').bottom;
    this.linesEnd = Math.max(bar, ...lines);
    const strip = box('right').top;
    const foot = Math.min(strip, ...['work', 'orders', 'replay', 'course'].map(box).filter((q) => q.height > 0).map((q) => q.top));
    const { style } = byId('hud');
    style.setProperty('--head', `${Math.round(this.linesEnd)}px`);
    style.setProperty('--foot', `${Math.round(innerHeight - foot)}px`);
    // One line under the bar counts; what comes and goes below it, or above the strip, does not move the view.
    this.covered = { left: Math.round(box('left').right) + 8, right: 8, top: Math.round(bar) + 40, bottom: Math.round(innerHeight - strip) + 8 };
  }

  /** Puts every fixed text on screen in the current language. */
  translate(): void {
    document.documentElement.lang = lang();
    document.title = t('app.title');
    for (const e of document.querySelectorAll<HTMLElement>('[data-t]')) e.textContent = t(e.dataset.t ?? '', numbers(battleConfig));
    this.builtFor = null;
    this.resultFor = '';
  }

  say(text: string, urgent: boolean): void {
    const box = byId('say');
    const line = document.createElement('div');
    line.textContent = text;
    line.className = urgent ? 'urgent' : '';
    line.addEventListener('animationend', () => line.remove());
    box.append(line);
    while (box.children.length > 2) box.firstElementChild?.remove();
  }

  /** Says why not right beside the mouse, for a moment. */
  beside(text: string): void {
    this.word = { text, until: performance.now() + WORD };
  }

  private word = { text: '', until: 0 };

  /** Where the first line of the messages ends, in pixels of the window. */
  get textBottom(): number {
    if (this.small) return this.linesEnd + 40;
    return byId('banner').hidden ? 130 * this.scale : 166 * this.scale;
  }

  /** Room for only one line of messages, the newest. */
  single(on: boolean): void {
    flag(byId('say'), 'single', on || !byId('banner').hidden);
  }

  private readonly icons = new Map<string, { canvas: HTMLCanvasElement; thing: Portrayed }>();
  /** Counts how often the icons were asked for: an answer that comes late must not cover a newer one. */
  private iconsAsked = 0;

  /** The build buttons show the things as whoever draws the game draws them. */
  drawIcons(): void {
    const icons = [...this.icons.values()];
    if (icons.length === 0) return;
    const asked = ++this.iconsAsked;
    const show = (drawn: Map<string, ImageData>): void => {
      if (asked !== this.iconsAsked) return;
      for (const { canvas, thing: { def, w, h } } of icons) {
        const picture = drawn.get(def);
        if (picture) canvas.getContext('2d')?.putImageData(picture, 0, 0);
        else drawIcon(canvas, def, w, h);
        showAs(def, canvas.toDataURL());
      }
    };
    // The graphics card may be lost meanwhile: then the flat drawings do, until the next painter is there.
    this.actions.portraits(icons.map((x) => x.thing), ICON).then(show, () => show(new Map()));
  }

  private buildPanel(session: Session): void {
    const { config } = session.sim;
    this.work.textContent = '';
    this.workButtons.clear();
    this.icons.clear();
    this.tabs.clear();
    this.drawer = '';
    const shelf = document.createElement('div');
    shelf.className = 'shelf';
    const tabs = document.createElement('div');
    tabs.className = 'tabs';
    this.work.append(shelf, tabs);
    const add = (into: HTMLElement, id: string, label: string, icon: HTMLElement, act: () => void): HTMLButtonElement => {
      const button = document.createElement('button');
      button.dataset.id = id;
      const name = document.createElement('span');
      name.textContent = label;
      button.append(icon, name, document.createElement('em'));
      button.addEventListener('click', act);
      button.addEventListener('pointerenter', () => (this.explained = id));
      button.addEventListener('pointerleave', () => (this.explained = this.explained === id ? '' : this.explained));
      into.append(button);
      this.workButtons.set(id, button);
      return button;
    };
    const sign = (text: string): HTMLElement => {
      const e = document.createElement('span');
      e.className = 'sign';
      e.textContent = text;
      return e;
    };
    for (const { id, things } of drawers(config)) {
      const tab = document.createElement('button');
      tab.dataset.drawer = id;
      tab.textContent = t(`drawer.${id}`);
      tab.addEventListener('click', () => {
        const back = this.shelfAside && this.drawer === id;
        this.controls.reset();
        this.drawer = this.drawer === id && !back ? '' : id;
        this.explained = '';
        this.clicked();
      });
      tabs.append(tab);
      this.tabs.set(id, tab);
      for (const def of things) {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = ICON;
        const { w = 1, h = 1 } = config.battle.objects[def] ?? {};
        this.icons.set(def, { canvas, thing: { def, w, h, gun: config.buildings[def]?.layer === 'mount' } });
        const tool: Tool = def === 'module' ? { kind: 'module' } : config.battle.day.crops[def] ? { kind: 'crop', def } : { kind: 'build', def, turned: false };
        add(shelf, def, t(`thing.${def}`), canvas, () => {
          // What is not found out yet says so under the mouse.
          if (lockText(session.board(), def) === '') this.controls.take(tool);
        }).dataset.in = id;
      }
    }
    // No button builds the generator; the project of its next tier shows it.
    for (const [def, { w, h, fuelStore }] of Object.entries(config.battle.objects)) {
      if (!fuelStore) continue;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = ICON;
      this.icons.set(def, { canvas, thing: { def, w, h, gun: false } });
    }
    this.drawIcons();
    const split = document.createElement('div');
    split.className = 'split';
    tabs.append(split);
    add(tabs, 'drive', t('tool.drive'), sign('✥'), () => this.controls.take({ kind: 'drive' }));
    add(tabs, 'dig', t('tool.dig'), sign('⛏'), () => this.controls.take({ kind: 'dig' }));
    add(tabs, 'demolish', t('tool.demolish'), sign('✕'), () => this.controls.take({ kind: 'demolish' }));
    add(tabs, 'repair', t('tool.repair'), sign('✚'), () => this.controls.take({ kind: 'repair' }));
    add(tabs, 'rebuild', t('tool.rebuild'), sign('↻'), () => session.send({ type: 'rebuild.set', on: !session.board().b.rebuild }));
    add(tabs, 'undo', t('tool.undo'), sign('↶'), () => session.send({ type: 'order.undo' }));
    this.explained = '';
    fill(
      byId('goods'),
      Object.keys(config.battle.items)
        .filter((item) => !config.battle.day.items[item] && !config.battle.items[item]?.piece)
        .map((item) => `<span class="good opens" data-ask="item.${item}" data-product="${item}">${swatch(item)}<span class="label">${escape(t(`item.${item}`))}</span><b data-item="${item}"></b></span>`)
        .join(''),
    );
    fill(
      byId('foods'),
      `<span class="good opens" data-ask="food" data-product="${config.battle.day.food.plain}"><span class="label">${escape(t('food.title'))}</span><b id="foodDays"></b></span>${Object.keys(config.battle.items)
        .filter((item) => config.battle.day.items[item])
        .map((item) => `<span class="good opens" data-ask="item.${item}" data-product="${item}">${swatch(item)}<b data-item="${item}"></b></span>`)
        .join('')}`,
    );
  }

  update(session: Session, mouse: { x: number; y: number; over: boolean }): void {
    this.current = session;
    this.lookAround();
    const board = session.board();
    const { b, cfg } = board;
    const watching = session.playback !== null;
    const over = session.ended;
    // The buttons act on the run they were made for, so a new one gets new buttons.
    if (this.builtFor !== session) {
      this.buildPanel(session);
      this.builtFor = session;
    }

    this.barUpdate(session, board);
    this.eraUpdate(session, board, fuelPlan(board, session.sky));
    this.crewUpdate(session, board);
    this.chipsUpdate(session, board, watching || over);
    const table = byId('table');
    show(table, this.window !== '' && !watching);
    flag(table, 'work', this.window === 'table');
    if (!table.hidden) fill(table, `<button class="close" data-close="table">✕</button>${this.window === 'table' ? tableHtml(board) : diaryHtml(board, session.diary, session.world.clock.colonyTick, clockText)}`);
    flag(byId('openTable'), 'on', this.window === 'table');
    flag(byId('openLog'), 'on', this.window === 'log');
    show(byId('windows'), !watching);
    const note = byId('raidResult');
    const result = watching || over || this.notes.result < 0 ? '' : raidResultHtml(board, this.notes.result);
    show(note, result !== '');
    if (result !== '') fill(note, result);
    this.guideUpdate(session, board, watching || over);

    // Plans can be made at any time; in a fight the orders to the crew stand above them. Watching a record: neither.
    show(this.work, !watching && !over);
    show(byId('orders'), b.raid !== null && b.leverDown && !watching && !over);
    show(byId('replay'), watching);
    if (watching) put(byId('replayText'), over ? t('say.replayEnd') : t('say.replay'));
    byId<HTMLButtonElement>('nextRaid').disabled = over;
    flag(byId('inside'), 'on', b.stance === 'inside');
    flag(byId('post'), 'on', b.stance === 'post');
    if (!this.work.hidden) this.workUpdate(board);

    const lever = byId<HTMLButtonElement>('lever');
    const locked = !b.raid && !b.leverDown;
    flag(lever, 'locked', locked);
    flag(lever, 'ready', b.raid !== null && !b.leverDown && !over);
    flag(lever, 'down', b.leverDown);
    flag(lever, 'raise', !b.raid && b.leverDown && !over);
    lever.setAttribute('aria-pressed', String(b.leverDown));
    const waits = b.leverDown && b.travel.phase !== 'anchored';
    put(byId('leverHint'), t(locked ? 'lever.locked' : !b.leverDown ? 'lever.pull' : waits ? 'lever.anchoring' : b.raid || over ? 'lever.on' : 'lever.raise'));

    this.load(session, board);

    // Driving, and the generator's store.
    const drive = byId<HTMLButtonElement>('drive');
    const { phase, left } = b.travel;
    const called = b.travel.leaving;
    const sky = session.sky;
    const plan = fuelPlan(board, sky);
    const flees = fleesNow(session);
    const thirsty = awaitsFuel(b.travel);
    const leaving = called || phase === 'moving' || phase === 'folding' || callsOff(session);
    show(drive, !watching && !over);
    // In the dark every second counts: one press, and it is off. Else the player points at a place.
    put(byId('driveName'), t(leaving ? 'drive.anchor' : flees ? 'drive.go' : 'tool.drive'));
    flag(drive, 'on', !leaving && !flees && this.controls.tool.kind === 'drive');
    show(byId('course'), !watching && !over && flees && !(b.raid && b.leverDown));
    const { way } = b.travel;
    for (const e of byId('course').querySelectorAll<HTMLElement>('[data-course]')) flag(e, 'on', way !== null && way.on && e.dataset.course === [Math.sign(way.dx), Math.sign(way.dy)].join());
    const wait = Math.ceil(left / board.config.tickRate);
    put(byId('driveHint'), t(called ? 'drive.leaving' : thirsty ? 'drive.thirsty' : `drive.${phase}`, { n: wait, fold: cfg.travel.foldSeconds, lower: cfg.travel.lowerSeconds }));
    flag(drive, 'urgent', !leaving && !(b.raid && b.leverDown) && (plan.advice === 'leave' || sky.dark));
    flag(drive, 'moving', leaving);
    flag(drive, 'locked', b.raid !== null && b.leverDown && !leaving);
    const store = heldFuel(board);
    put(byId('storeText'), `${store} / ${cfg.fuel.capacity}`);
    const width = `${Math.round((100 * store) / cfg.fuel.capacity)}%`;
    if (byId('storeBar').style.width !== width) byId('storeBar').style.width = width;
    flag(byId('fuel'), 'low', store < cfg.fuel.capacity * cfg.fuel.refillBelow);
    const fillUp = byId<HTMLButtonElement>('fillUp');
    put(fillUp, t(b.fuel.ordered ? 'fuel.filling' : full(board) ? 'fuel.full' : 'fuel.fill'));
    flag(fillUp, 'on', b.fuel.ordered);
    fillUp.disabled = watching || over || (full(board) && !b.fuel.ordered);

    // The otter or the thing that was clicked.
    const info = byId('info');
    const { inspected, selected } = this.controls;
    const otter = b.otters.find((o) => o.id === selected);
    let html = '';
    if (!watching && this.controls.raid) html = raidHtml(session, board);
    else if (!watching && this.controls.product) html = productHtml(board, this.controls.product, t(`item.${this.controls.product}.about`, numbers(board.config, board)));
    else if (!watching && otter) html = otterHtml(session, board, otter, this.page);
    else if (!watching && inspected >= 0 && this.controls.floor) html = roomHtml(board, inspected) || panelHtml(session, board, inspected, false);
    else if (!watching && inspected >= 0) html = panelHtml(session, board, inspected, this.controls.liftable(board, inspected) !== null, this.controls.asker);
    show(info, html !== '');
    // Whoever is about to be sent somewhere needs the base in sight: a small window then shows the title alone.
    const sends = this.small && !watching && !this.controls.raid && !this.controls.product && selected >= 0 && this.controls.sends(board);
    const about = `${selected} ${inspected} ${this.controls.raid} ${this.controls.product} ${sends}`;
    if (about !== this.foldedFor) {
      this.foldedFor = about;
      this.folded = sends;
    }
    flag(info, 'folded', this.small && this.folded);
    flag(info, 'sends', sends);
    if (html !== '') fill(info, `<button class="close" data-close="info">✕</button>${html}`);

    this.tipUpdate(session, board, mouse);
    this.result(session, board);
  }

  // ---- the bars

  private barUpdate(session: Session, board: Board): void {
    const { b, cfg } = board;
    const { sky } = session;
    put(byId('day'), t('bar.day', { n: sky.day }));
    put(byId('clock'), clockText(sky.hour));
    put(byId('skyName'), t(sky.dark ? 'bar.dark' : sky.hour >= cfg.time.wake && sky.hour < cfg.time.bed - 2 ? 'bar.daylight' : 'bar.night'));
    const left = foodDays(board);
    put(byId('foodDays'), t('food.short', { n: Math.floor(left) }));
    byId('foodDays').className = foodClass(board);
    for (const e of document.querySelectorAll<HTMLElement>('#goods .good, #foods .good')) e.hidden = !known(board, e.dataset.ask?.slice(5) ?? '');
    for (const e of document.querySelectorAll<HTMLElement>('#bar [data-item]')) put(e, String(aboard(board, e.dataset.item ?? '')));
    put(byId('signal'), String(Math.round(b.signal)));

    const output = outputOf(board);
    const home = homePower(board);
    const drawn = home.engine + home.cooling + Math.min(home.demand, Math.max(0, output - home.engine - home.cooling));
    // In a fight the turrets tell it themselves; the bar beside the mouse does while one is placed (docs/DECISIONS.md, 2026-12-23, addendum 12).
    show(byId('powerBox'), !b.leverDown);
    put(byId('power'), `${drawn} / ${output}`);
    flag(byId('powerBox'), 'short', homeLine(board).share < 1);
    flag(byId('bar'), 'fight', b.raid !== null && b.leverDown);

    flag(byId('pause'), 'on', session.paused);
    byId('pause').title = t(session.paused ? 'bar.resume' : 'bar.pause');
    put(byId('pause'), session.paused ? '▶' : '❚❚');
    for (const e of document.querySelectorAll<HTMLElement>('[data-speed]')) flag(e, 'on', Number(e.dataset.speed) === session.speed);
    this.barFits();
  }

  /** What the bar was last fitted to: its texts with every digit alike, for these are equally wide. */
  private barKey = '';

  /** Larger numbers and longer words never push the buttons at its end out of the window: names give way, step by step. */
  private barFits(): void {
    const bar = byId('bar');
    const shown = [...bar.children].map((e) => ((e as HTMLElement).hidden ? '-' : [...e.querySelectorAll<HTMLElement>('.good')].map((g) => (g.hidden ? '-' : '+')).join('')));
    const key = `${innerWidth} ${innerHeight} ${lang()} ${bar.classList.contains('fight')} ${shown.join()} ${bar.textContent?.replace(/\d/g, '0')}`;
    if (key === this.barKey) return;
    this.barKey = key;
    const steps = ['tight', 'tighter', 'tightest'];
    for (const step of steps) flag(bar, step, false);
    for (const step of steps) {
      if (bar.scrollWidth <= bar.clientWidth && bar.scrollHeight <= bar.clientHeight) return;
      flag(bar, step, true);
    }
  }

  // ---- alarms

  private chipsUpdate(session: Session, board: Board, off: boolean): void {
    const chips = off ? [] : this.notes.chips(session, board);
    fill(
      byId('chips'),
      chips
        .map((c) => {
          const opens = c.otter !== undefined || c.tile !== undefined || c.product !== undefined || c.raid;
          const raise = c.act === 'raise' ? `<button class="act" data-send="${escape(JSON.stringify({ type: 'lever.set', down: false }))}">${escape(t('chip.raise'))}</button>` : '';
          return `<span class="chip ${c.colour}"${opens ? ` data-chip="${c.id}"` : ''}${c.ask ? ` data-ask="${c.ask}"` : ''}><span>${escape(c.text).replace(/[←-↙]/, '<b class="arrow">$&</b>')}</span>${raise}${c.closable ? `<button data-close="note.${c.id}">✕</button>` : ''}</span>`;
        })
        .join(''),
    );
  }

  // ---- the dark era

  private eraUpdate(session: Session, board: Board, plan: FuelPlan): void {
    const { b, cfg } = board;
    const { sky } = session;
    const perHour = session.hourTicks;
    const { store, elsewhere } = readFuel(board);
    const { have, need } = plan;
    const strip = byId('era');
    put(byId('eraWhen'), sky.dark ? t('era.untilLight', { left: spanText(sky.toLight / perHour) }) : t('era.untilDark', { left: spanText(sky.toDark / perHour) }));
    // Rounded so that what is there never looks like more than it is.
    put(byId('eraFuel'), t('era.fuel', { have: Math.floor(have), need: Math.ceil(need) }));
    const stuck = fuelNobody(board);
    put(byId('eraParts'), stuck ? t('era.nobody') : t('era.parts', { store: Math.floor(store), elsewhere: Math.max(0, Math.floor(have) - Math.floor(store)) }));
    flag(byId('eraParts'), 'bad', stuck);
    const rate = board.config.tickRate;
    const seconds = (left: number): number => Math.ceil(left / rate);
    show(byId('eraCredit'), sky.dark);
    if (sky.dark) put(byId('eraCredit'), b.era.grace >= 0 ? t('era.standing', { now: seconds(standLeft(board)), credit: seconds(b.era.credit) }) : t('era.credit', { credit: seconds(b.era.credit) }));
    const short = have < need;
    flag(strip, 'short', short);
    flag(strip, 'dark', sky.dark);
    // Red with the alarm about it, and with the line that says what to do about it.
    flag(strip, 'soon', this.notes.fuelShort(session, board) || plan.advice === 'short' || plan.advice === 'anchor' || plan.advice === 'anchorDig');

    const box = byId('eraBox');
    show(box, this.eraOpen);
    if (this.eraOpen) fill(box, `<button class="close" data-close="eraBox">✕</button>${this.eraWindow(session, board, plan)}`);

    // One line that stays while something must be done now.
    let line = '';
    if (session.world.over || session.playback) line = '';
    else if (b.era.grace >= 0) line = graceText(board, session.paused);
    else if (plan.advice) line = adviceText(board, plan, sky.toDark / rate);
    else if (sky.dark && short) line = t('banner.short', { n: Math.max(1, Math.ceil(need - have)) });
    const banner = byId('banner');
    show(banner, line !== '');
    put(banner, line);
  }

  /** What is missing for the dark era, and when it will be there at the present rate. */
  private eraWindow(session: Session, board: Board, { have, need, needFor }: FuelPlan): string {
    const { b, cfg } = board;
    const { fuel, time, era } = cfg;
    const perHour = fuelRate(board);
    // Whole pieces, as the bar counts them. The tiny slack takes back what dividing by the hour may have lost.
    const aboard = Math.floor(have * perHour + 1e-6);
    const needed = Math.ceil(need * perHour - 1e-6);
    const pieces = Math.max(0, needed - aboard);
    const gap = foodGap(board, session.sky);
    const pumping = b.objects.filter((o) => o.on && o.makes === fuel.item);
    const aDay = pumping.reduce((sum, o) => {
      const { device } = objectDef(cfg, o);
      return sum + (device ? paceHere(board, device, o.makes, o) * (device.crewed ? time.workTo - time.workFrom : time.hoursPerDay) : 0);
    }, 0) * homePower(board).share;
    const rows: [string, string, boolean][] = [
      [t('eraBox.have'), `${aboard} / ${needed}`, pieces > 0],
      [t('eraBox.missing'), pieces > 0 ? t('eraBox.pieces', { n: pieces }) : t('eraBox.enough'), pieces > 0],
      [t('eraBox.when'), pieces === 0 ? '–' : aDay > 0 && !session.sky.dark ? t('eraBox.inDays', { n: Math.max(0.1, pieces / aDay).toFixed(1) }) : t('eraBox.notPumping'), pieces > 0 && (aDay <= 0 || (pieces / aDay) * time.hoursPerDay * session.hourTicks > session.sky.toDark)],
      [t('eraBox.food'), t('eraBox.days', { have: foodDays(board, true).toFixed(1), need: gap.days.toFixed(1) }), gap.missing > 0],
      [t('eraBox.walls'), String(brokenWalls(board)), brokenWalls(board) > 0],
    ];
    return `<b>${escape(t('eraBox.title'))}</b>
      <table>${rows.map(([name, value, bad]) => `<tr><td>${escape(name)}</td><td class="${bad ? 'bad' : 'fine'}">${escape(value)}</td></tr>`).join('')}</table>
      <p>${escape(`${t(`eraBox.${needFor}`, { fuel: needed, before: era.warningHours })} ${t('eraBox.about', { ...numbers(board.config, board), hours: era.darkDays * time.hoursPerDay })}`)}</p>`;
  }

  // ---- the first steps

  private guideUpdate(session: Session, board: Board, off: boolean): void {
    const guide = byId('guide');
    show(guide, this.guideOpen && !off && !board.b.leverDown);
    if (guide.hidden) return;
    const { lines: all, more } = guideLines(board, session.start !== 'beginning');
    const lines = this.guideList.standing(all, performance.now());
    const next = lines.findIndex(({ done }) => !done);
    if (lines.length === 0) {
      this.guideOpen = more;
      show(guide, false);
      return;
    }
    const values = numbers(board.config, board);
    fill(
      guide,
      `<button class="close" data-close="guide">✕</button><b>${escape(t('guide.title'))}</b><ol>${lines
        .map(({ text, done }, i) => `<li class="${done ? 'done' : i === next ? 'next' : ''}">${escape(t(text, values))}</li>`)
        .join('')}</ol>`,
    );
    this.guideFits(guide);
  }

  /** The column at the left never runs out of the window: the last lines wait until there is room for them. */
  private guideFits(guide: HTMLElement): void {
    const left = byId('left');
    const whole = this.small && this.guideWhole;
    const key = `${innerWidth} ${innerHeight} ${whole} ${byId('crew').childElementCount} ${byId('chips').childElementCount} ${byId('chips').textContent} ${guide.textContent}`;
    if (key === this.guideKey) return;
    this.guideKey = key;
    const lines = [...guide.querySelectorAll('li')];
    for (const line of lines) show(line, true);
    flag(guide, 'cut', false);
    flag(guide, 'whole', whole);
    if (whole) return;
    // Its title alone still opens it in a small window.
    const least = this.small ? 0 : 1;
    while (lines.length > least && left.scrollHeight > left.clientHeight) {
      show(lines.pop() as HTMLElement, false);
      flag(guide, 'cut', this.small);
    }
  }

  // ---- work between raids

  /** In a low window the cards lie over the machine: they step aside while one of their things is in hand. */
  private get shelfAside(): boolean {
    return innerHeight < ROOM.height && ['build', 'crop', 'module'].includes(this.controls.tool.kind);
  }

  private workUpdate(board: Board): void {
    const { b } = board;
    const { tool } = this.controls;
    for (const [id, tab] of this.tabs) flag(tab, 'on', this.drawer === id);
    const aside = this.shelfAside;
    show(this.work.querySelector('.shelf') as HTMLElement, this.drawer !== '' && !aside);
    // Their explanation goes with them.
    if (aside && this.workButtons.get(this.explained)?.dataset.in) this.explained = '';
    for (const [id, button] of this.workButtons) {
      show(button, !button.dataset.in || this.drawer === button.dataset.in);
      let cost: Goods = {};
      let on = tool.kind === id;
      let usable = true;
      if (id === 'undo') {
        usable = undoable(board);
      } else if (id === 'rebuild') {
        on = b.rebuild;
      } else if (!(TOOLS as readonly string[]).includes(id)) {
        cost = this.cost(board, id);
        on = (tool.kind === 'build' || tool.kind === 'crop') && tool.def === id;
        if (id === 'module') {
          on = tool.kind === 'module';
          usable = 1 + b.joined.length < moduleCap(board);
        }
      }
      const { price, shut, poor } = cardOf(board, id, cost);
      fill(button.querySelector('em') as HTMLElement, price);
      flag(button, 'on', on);
      flag(button, 'shut', shut);
      flag(button, 'poor', poor);
      button.disabled = !usable;
    }
  }

  /** What a card costs: a module with it in hand, at the place where it would go. */
  private cost(board: Board, id: string): Goods {
    if (id !== 'module') return priceOf(board, id);
    return modulePrice(board, this.controls.tool.kind === 'module' ? this.controls.preview(board)?.tile : undefined);
  }

  private about(board: Board, id: string): string {
    const { cfg } = board;
    const weapon = cfg.weapons[id];
    const times = cfg.work.calmRepairFactor;
    switch (id) {
      case 'repair':
        return t('about.repair', { times });
      case 'drive':
        return t('about.drive');
      case 'dig':
        return t('about.dig');
      // Its name says it.
      case 'rebuild':
        return '';
      case 'undo':
        return t('about.undo');
      case 'demolish':
        return t('about.demolish');
      case 'module': {
        // At the cap it says what would lift it (docs/DECISIONS.md, "Modules and the heart generator").
        if (1 + board.b.joined.length >= moduleCap(board)) return t(`reason.${capReason(board)}`);
        const { store } = readFuel(board);
        const rate = fuelRate(board);
        const text = t('about.module', { ...numbers(board.config), before: Math.floor(store), after: Math.floor((store * rate) / (rate + cfg.fuel.perModule)) });
        return `${text} ${lacksText(board, this.cost(board, id))}`.trim();
      }
      default: {
        const crop = cfg.day.crops[id];
        if (crop) {
          const text = `${t('about.crop', { item: t(`item.${crop.item}`), hours: crop.hours, n: crop.yield })}${crop.draw > 0 ? ` ${t('about.cropPower', { draw: crop.draw })}` : ''}`;
          const lock = lockText(board, id);
          return lock === '' ? text : `${text} ${lock}`;
        }
        const device = cfg.objects[id]?.device;
        const text = t(`about.${id}`, weapon ? { range: weapon.range, min: weapon.minRange, draw: weapon.draw, burn: weapon.burnSeconds, rest: weapon.restSeconds } : { more: Math.round(100 * ((cfg.objects[id]?.patientPace ?? 1) - 1)), worth: cfg.items[device?.makes[0] ?? '']?.fuel ?? 0, n: device ? paceHere(board, device, device.makes[0] ?? '') : (cfg.objects[id]?.rackVolume || (cfg.objects[id]?.tankVolume ?? 0)), draw: device?.draw ?? cfg.objects[id]?.coolDraw ?? 0, per: device?.takes?.per ?? 0 });
        const lock = lockText(board, id);
        if (lock !== '') return `${text} ${lock}`;
        return `${text} ${lacksText(board, this.cost(board, id))}`.trim();
      }
    }
  }

  // ---- the otters

  private crewUpdate(session: Session, board: Board): void {
    const { b, cfg } = board;
    const cards = b.otters.map((o, i) => {
      const step = moodStep(board, o.mood);
      const lack = o.down ? careLacks(board, o)[0] : undefined;
      const share = o.down ? 0 : o.hp / cfg.otter.hp;
      const color = healthColor(share);
      const arm = session.playback ? '' : `<button class="arm${o.armed ? ' on' : ''}" title="${escape(t('otter.armAbout'))}" data-send='${JSON.stringify({ type: 'otter.arm', otter: o.id, on: !o.armed })}'>${escape(t('otter.arm'))}</button>`;
      return `<div class="card${this.controls.selected === o.id ? ' picked' : ''}${o.down ? ' down' : ''}" data-otter="${o.id}" title="${escape(t('otter.select'))}">
        <i style="background:${OTTER_SCARVES[i % OTTER_SCARVES.length]}"></i><b>${escape(t(o.name))}<em class="mood${step === 0 ? ' worst' : ''}" data-ask="mood" style="color:${moodColor(board, o.mood)}">${face(step)}${Math.round(o.mood)}</em></b>${arm}
        <span>${o.carry ? swatch(o.carry.item) : ''}${escape(doing(session, board, o))}</span>${lack ? `<span class="lack">${escape(t(`patient.${lack}`))}</span>` : ''}
        <div class="hp"><u style="width:${Math.round(share * 100)}%;background:${color}"></u></div></div>`;
    });
    fill(this.crew, cards.join(''));
  }

  // ---- the note at the mouse

  private tipUpdate(session: Session, board: Board, mouse: { x: number; y: number; over: boolean }): void {
    // A panel that was written anew under a resting mouse keeps its explanation.
    if (this.asked && !this.asked.isConnected) this.asked = document.elementFromPoint(this.at.x, this.at.y)?.closest<HTMLElement>('[data-ask]') ?? null;
    let html = '';
    let above: DOMRect | undefined;
    if (this.explained !== '' && !this.work.hidden) {
      const button = this.workButtons.get(this.explained);
      html = `<b>${escape(button?.querySelector('span:not(.sign)')?.textContent ?? '')}</b>${escape(this.about(board, this.explained))}`;
      above = button?.getBoundingClientRect();
    } else if (this.asked?.isConnected) html = this.askedHtml(session, board, this.asked.dataset.ask ?? '');
    else if (mouse.over && performance.now() < this.word.until) html = `<span class="bad">${escape(this.word.text)}</span>`;
    else if (mouse.over) html = this.previewHtml(session, board) ?? tileHtml(session, board, this.controls);
    show(this.tip, html !== '');
    if (html === '') return;
    fill(this.tip, html);
    const w = this.tip.offsetWidth;
    const h = this.tip.offsetHeight;
    // Screen pixels to the panels' own, which grow with the window.
    const k = this.scale;
    let x = mouse.x / k + 18;
    let y = mouse.y / k + 20;
    const at = above ?? (this.asked?.isConnected ? this.asked.getBoundingClientRect() : undefined);
    if (at) {
      x = (at.left + at.width / 2) / k - w / 2;
      y = at.top > innerHeight / 2 ? at.top / k - h - 14 : at.bottom / k + 8;
    }
    x = Math.max(6, Math.min(innerWidth / k - w - 6, x));
    y = Math.max(6, Math.min(innerHeight / k - h - 6, y));
    // Beside the panel it belongs to, not over its other rows.
    const panel = !above && this.asked?.isConnected ? this.asked.closest<HTMLElement>('#info, #left, #table') : null;
    if (panel && at) {
      const box = panel.getBoundingClientRect();
      if (panel.id === 'table') {
        // Under the table, or above it when that has more room.
        const under = box.bottom / k + 8;
        y = under + h < innerHeight / k - 6 ? under : box.top / k - h - 8;
      } else {
        x = panel.id === 'info' ? box.left / k - w - 8 : box.right / k + 8;
        y = at.top / k;
      }
    }
    x = Math.max(6, Math.min(innerWidth / k - w - 6, x));
    y = Math.max(6, Math.min(innerHeight / k - h - 6, y));
    // The lines about the dark and about what to do now stay readable.
    for (const id of ['era', 'banner']) {
      const line = byId(id).getBoundingClientRect();
      if (line.height > 0 && x < line.right / k && x + w > line.left / k && y < line.bottom / k && y + h > line.top / k) y = line.bottom / k + 6;
    }
    // Nor does it lie over the open options: it steps aside.
    const menu = byId('menu').getBoundingClientRect();
    if (menu.height > 0 && x + w > menu.left / k && y + h > menu.top / k && y < menu.bottom / k) x = Math.max(6, menu.left / k - w - 8);
    this.tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }

  /** The bars explain themselves. */
  private askedHtml(session: Session, board: Board, what: string): string {
    const { b, cfg } = board;
    if (what.startsWith('item.')) return `<b>${escape(t(what))}</b>${escape(t(`${what}.about`, numbers(board.config, board)))}`;
    if (what.startsWith('skill.')) {
      const [, id, skill, mark] = what.split('.');
      const o = b.otters.find((x) => x.id === Number(id));
      return o ? skillFacts(board, o, skill as Skill, mark as Mark | undefined) : '';
    }
    if (what.startsWith('gives.')) return escape(givesText(board, Number(what.slice(6))));
    if (what === 'lever') {
      if (b.leverDown) return '';
      // What pulling it costs, before the click (docs/design/raids-screen.md, 1.9.3).
      const off = new Set(b.objects.filter((o) => objectDef(cfg, o).device || objectDef(cfg, o).coolDraw > 0).map((o) => t(`thing.${o.def}`)));
      return `<b>${escape(t('lever.name'))}</b>${escape(t('lever.about', { things: [...off].join(', ') }))}`;
    }
    if (what.startsWith('project.')) return escape(t(`ask.${what}`));
    if (what.startsWith('about.')) return escape(this.about(board, what.slice(6)));
    if (what === 'signal') {
      const log = [...b.signalLog.slice(-9), Math.round(b.signal)];
      const most = Math.max(...log, 1);
      return `<b>${escape(t('bar.signal'))}</b>${escape(t('signal.about'))}
        <ul>${['output', 'modules', 'otters'].map((what) => `<li>${escape(t(`signal.${what}`))}</li>`).join('')}</ul>
        <div class="course">${log.map((n) => `<i style="height:${Math.max(2, Math.round((34 * n) / most))}px"></i>`).join('')}</div><span class="dim">${escape(t('signal.course'))}</span>`;
    }
    if (what === 'power') {
      const { engine, cooling, growing } = homePower(board);
      const { share, draw, driving } = homeLine(board);
      const row = (key: string, n: number): string => `<tr><td>${escape(t(key))}</td><td>${n}</td></tr>`;
      // What is left once the machine drives says before the start what will slow down (docs/design/power-research-craft-skills.md, 2.12).
      return `<b>${escape(t('bar.power'))}</b><table class="list">${row('power.output', outputOf(board))}${row('power.engine', engine)}${row('power.cooling', cooling)}${cropDraw(board) > 0 ? row('power.growing', growing) : ''}${row('power.devices', draw)}${row('power.driving', driving)}</table>${share < 1 ? `<div class="bad">${escape(t('bar.powerShort', { share: Math.floor(share * 100) }))}</div>` : ''}<span class="dim">${escape(t('power.order'))}</span>`;
    }
    if (what === 'food') {
      const { days, missing } = foodGap(board, session.sky);
      return `<b>${escape(t('food.days', { n: foodDays(board).toFixed(1) }))}</b>${escape(t(missing > 0 ? 'food.gap' : 'food.lasts', { days: days.toFixed(1), n: missing.toFixed(1) }))}`;
    }
    const { day } = cfg;
    const [ask = '', of = ''] = what.split(':');
    const values = { own: day.crops[of]?.perOtter ?? 0, times: Math.round(day.exhaustion.fadeHours / day.exhaustion.cureHours), worn: Math.round(100 * day.exhaustion.wornOutFrom), bed: day.overwork.bed, wake: day.overwork.wake, gap: day.diets.sparing.gapHours + 1, from: (cfg.time.bed + day.nightShift) % 24, to: (cfg.time.wake + day.nightShift) % 24 };
    return what === 'era' && this.eraOpen ? '' : escape(t(`ask.${ask}`, values));
  }

  /** The slim power bar of a raid: what fires and what lacks the power for it. It fills whatever `#load` stands in. */
  private load(session: Session, board: Board): void {
    const fought = board.b.raid !== null && board.b.leverDown && !session.world.over;
    show(byId('load'), fought);
    if (fought) fill(byId('load'), gaugeHtml(firingNow(board, session.world.state)));
  }

  private previewHtml(session: Session, board: Board): string | null {
    const { tool, hover } = this.controls;
    // The outline says it all, and nothing may lie over its rig; only a refusal needs words.
    const course = this.controls.course(session);
    if (course) return course.problem && course.problem !== 'unchanged' ? `<span class="bad">${escape(t(`reason.${course.problem}`))}</span>` : '';
    // The lit ground says it; nobody is being sent there.
    if (tool.kind === 'shock') return '';
    if (tool.kind === 'demolish') {
      const target = hover < 0 || this.controls.planAt(board, hover) ? 'empty' : demolishTarget(board, hover);
      if (target === 'empty') return null;
      return typeof target === 'string' ? `<span class="bad">${escape(t(`reason.${target}`))}</span>` : `<b>${escape(t(`thing.${target.def}`))}</b>${escape(givesText(board, hover))}`;
    }
    const preview = this.controls.preview(board);
    if (!preview) return null;
    const gauge = this.controls.gauge(session);
    const def = board.cfg.objects[preview.def];
    if (tool.kind === 'module') return (preview.problem ? `<span class="bad">${escape(t(`reason.${preview.problem}`))}</span>` : escape(this.about(board, 'module')));
    const turns = def && def.w !== def.h ? `<div class="dim">${escape(t('tool.turn'))}</div>` : '';
    // A stroke passes over what is as good already without a word; a single click still says why.
    const said = preview.problem === 'noBetter' ? null : preview.problem;
    return (said ? `<span class="bad">${escape(t(`reason.${said}`))}</span>` : '') + (gauge ? gaugeHtml(gauge) : '') + turns;
  }

  // ---- the end

  private result(session: Session, board: Board): void {
    const cover = byId('result');
    const over = session.world.over;
    const kind = over ? over.reason : this.survived ? 'survived' : '';
    if (kind === '') {
      show(cover, false);
      show(byId('showResult'), false);
      this.resultHidden = false;
      this.resultFor = '';
      return;
    }
    show(cover, !this.resultHidden);
    show(byId('showResult'), this.resultHidden);
    if (this.resultFor === kind) return;
    this.resultFor = kind;
    const { b, cfg } = board;
    const panel = cover.firstElementChild as HTMLElement;
    panel.className = `panel ${over ? over.result : 'win'}`;
    const cells = (list: (string | number)[], tag = 'td'): string => list.map((x) => `<${tag}>${escape(String(x))}</${tag}>`).join('');
    const sum = (of: (r: (typeof b.records)[number]) => number): number => b.records.reduce((a, r) => a + of(r), 0);
    const facts: [string, string | number][] = [
      ['result.days', Math.ceil(session.world.clock.colonyTick / (session.hourTicks * cfg.time.hoursPerDay))],
      ['result.raids', b.records.length],
      ['result.killed', sum(killsOf)],
      ['result.shale', b.dug[cfg.fuel.item] ?? 0],
      ['result.walls', sum((r) => r.wallsWrecked)],
    ];
    const rows = b.records.slice(-8).map((r) => cells([t('bar.day', { n: r.day }), r.count, killsOf(r), r.wallsWrecked, r.turretsWrecked, r.downed.length]));
    const saves = over ? this.actions.saves() : [];
    // What stopped the machine, when it was not the player.
    const cause = kind === 'battle.lose.swallowed' && !hasFuel(board) ? `${kind}.fuel` : kind;
    const button = (act: string, key: string, go = false): string => `<button${go ? ' class="go"' : ''} data-act="${act}">${escape(t(key))}</button>`;
    panel.innerHTML = `<h1>${escape(t(over ? `result.${kind}` : 'result.survived'))}</h1>
      <h2>${escape(t(`result.${cause}.about`))}</h2>
      <div class="facts">${facts.map(([key, n]) => `<div><b>${escape(String(n))}</b><span>${escape(t(key))}</span></div>`).join('')}</div>
      ${rows.length > 0 ? `<table><tr>${cells(['result.raid', 'result.monsters', 'result.killed', 'result.walls', 'result.turrets', 'result.downed'].map((key) => t(key)), 'th')}</tr>${rows.map((r) => `<tr>${r}</tr>`).join('')}</table>` : ''}
      ${saves.length > 0 ? `<div class="starts">${saves.map(({ id, sky }) => `<button class="go" data-act="load" data-save="${id}"><b>${escape(t(`result.load.${id}`, numbers(board.config)))}</b><span>${escape(t('intro.goOnAbout', { day: sky.day, clock: clockText(sky.hour) }))}</span></button>`).join('')}</div>` : ''}
      <div class="row">${over ? button('same', 'result.same') + button('again', 'result.again', saves.length === 0) : button('goOn', 'result.goOn', true) + button('again', 'result.again')}${button('save', 'menu.saveRecord')}${button('look', 'result.look')}</div>`;
    for (const e of panel.querySelectorAll<HTMLElement>('[data-act]')) {
      e.addEventListener('click', () => {
        this.clicked();
        if (e.dataset.act === 'look') this.resultHidden = true;
        else if (e.dataset.act === 'load') this.actions.load(e.dataset.save as SaveId);
        else this.actions[e.dataset.act as 'again' | 'same' | 'save' | 'goOn']();
      });
    }
  }
}

function brokenWalls(board: Board): number {
  return Object.values(board.map.base).filter((x) => x.wrecked).length;
}

