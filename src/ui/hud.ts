/** The panels over the picture. They show the state and turn clicks into commands. */
import { battleConfig, type GameConfig, type Goods, type Mark, type Skill } from '../config';
import { GuideList, guideLines } from './guide';
import type { Board } from '../sim/battle/battle';
import { objectDef } from '../sim/battle/derive';
import { undoable } from '../sim/battle/commands';
import { cropDraw } from '../sim/battle/crops';
import { engineRate, fuelNobody, fuelRate, hasFuel, homeLine, homePower, paceHere, readFuel, standingRate } from '../sim/battle/devices';
import { needsText } from './ammo';
import { firstText } from './bench';
import { capReason, moduleCap, outputOf, tierOf } from '../sim/battle/tier';
import { fuelGoal, fuelPlan, standLeft, type FuelPlan } from '../sim/battle/era';
import { demolishTarget, modulePrice, priceOf } from '../sim/battle/placement';
import type { Sky } from '../sim/battle/calendar';
import { feedOf, rawKinds } from '../sim/battle/feed';
import { foodDays, foodGap } from '../sim/battle/food';
import { drawIcon } from './art';
import { atOnceHtml, shareTip, tilesOfShare } from './heart';
import { fightShares, isFought, outlookShares } from './shares';
import { fuelRoom, useless } from './fuelRoom';
import { gathering, gatherText } from './gather';
import type { Signs } from './signs';
import { toolFor, type Controls, type Tool } from './controls';
import { diaryHtml, killsOf } from './diary';
import { lang, t, why } from './i18n';
import { DRAWERS, OTTER_SCARVES } from './looks';
import { heartTile, type Chip, type Notes } from './notes';
import type { Portrayed } from './painter';
import { gizmoHtml, SIGNS, type Gizmo } from './gizmos';
import { aboard, cardOf, foodClass, healthBar, lacksText, moodColor, moodStep, productHtml, roomHtml, tableHtml, woundText, type OtterTab } from './panels';
import { LAYER_KEYS, LayerSwitch, timesBed, type Layer } from './layers';
import { skillFacts } from './skills';
import { callHtml } from './rescueCall';
import { known, lockText, researchHtml, showAs } from './research';
import type { Session } from './session';
import type { Edges } from './show';
import { escape, kw, loneBar, otterFace, swatch } from './bits';
import { doing, otterGizmos, otterHtml } from './otterCard';
import { raidHtml, raidResultHtml } from './raidNotes';
import { givesText, thingCard, thingGizmos, sizeOf } from './thingCard';
import { tileHtml } from './tileNote';
import { adviceText, against, clockText, graceText, spanText } from './timeWords';

/**
 * Below this many pixels the panels take their small arrangement (`small` in style.css): the bar in two rows, everything
 * at the bottom in one strip, the machine in the space between. `narrow` = the width alone asks for it.
 */
const ROOM = { width: 1280, height: 700 };
/** Up to this width the list of goods starts folded. */
const FOLDS = 1000;
/** Milliseconds within which a second click on a portrait goes to the otter. */
const TWICE = 350;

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
  const { era, fuel, day, growth } = battle;
  const burns = board ? standingRate(board) : (growth.tiers[0]?.burns ?? 0);
  const perHour = board ? engineRate(board) : fuel.perHour;
  return { size: battle.deck.size, module: fuel.perModule, food: day.food.greenDays, light: era.lightDays, days: era.darkDays, grace: era.graceSeconds, credit: era.creditSeconds, before: era.warningHours, burns, perHour, chemfuel: battle.items.chemfuel?.fuel ?? 0, fuel: fuelGoal(battle) * (burns + perHour) };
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
  // A list that was scrolled stays where it was.
  const kept = [...e.querySelectorAll<HTMLElement>('[data-keep]')].filter((x) => x.scrollTop > 0).map((x) => [x.dataset.keep, x.scrollTop] as const);
  e.innerHTML = html;
  for (const [name, top] of kept) for (const x of e.querySelectorAll(`[data-keep="${name}"]`)) x.scrollTop = top;
  e.dataset.html = html;
}

function flag(e: HTMLElement, name: string, on: boolean): void {
  if (e.classList.contains(name) !== on) e.classList.toggle(name, on);
}

function show(e: HTMLElement, on: boolean): void {
  if (e.hidden === on) e.hidden = !on;
}

/** From more letters than this on, one click closes them all. */
const MANY_LETTERS = 5;
/** The bar beside a turret in hand, in pixels (style.css). */
const GAUGE_WIDTH = 240;

const TOOLS = ['dig', 'demolish', 'repair', 'rebuild', 'undo'] as const;

/** The windows over the base: the table of work, what can be researched, and the log. */
export type WindowId = '' | 'table' | 'research' | 'log';

/** The saves a lost run can go back to. */
export type SaveId = 'last' | 'warning';

export interface HudActions {
  /** Pictures of things from whoever draws the game. */
  portraits(things: readonly Portrayed[], size: number): Promise<Map<string, ImageData>>;
  /** Moves the view to what an alarm is about. */
  show(what: Pick<Chip, 'otter' | 'tile' | 'spot'>): void;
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
  /** What decides over the whole base, at the generator: its lever, driving off or anchoring, and a direction in the dark. */
  lever(): void;
  drive(): void;
  steer(dx: number, dy: number): void;
}

export class Hud {
  /** How wide the bar of the turrets' power is drawn; 0 while it is hidden. */
  private loadWidth = 0;
  private readonly work = byId('work');
  private readonly crew = byId('crew');
  private readonly tip = byId('tip');
  private workButtons = new Map<string, HTMLButtonElement>();
  private tabs = new Map<string, HTMLButtonElement>();
  /** Is the build panel open, and which of its drawers? The drawer stays until the next time. */
  private building = false;
  private drawer = 'orders';
  /** Has the player folded the list of goods, or opened it? null = the width of the window decides. */
  private folds: boolean | null = null;
  /** The same while a card is open, which needs the room: null = folded. Forgotten when the card goes. */
  private foldsBesideCard: boolean | null = null;
  /** The rack whose card is open is set by itself, not with those it touches. */
  private alone = false;
  /** The portrait that was clicked last, and when. */
  private picked = { id: -1, at: 0 };
  /** Where the mouse is on the panels. */
  private at = { x: -1, y: -1 };
  window: WindowId = '';
  /** The page of an otter's window that is open. It stays while one otter after the other is looked at. */
  private page: OtterTab = '';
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
  readonly layers = new LayerSwitch();
  /** Only the next step is shown; a click opens the whole list. */
  private guideWhole = false;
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
    for (const id of ['left', 'crew', 'news', 'info', 'gizmos', 'eraBox', 'table']) {
      byId(id).addEventListener('pointerdown', (e) => {
        const button = (e.target as HTMLElement).closest<HTMLElement>('[data-send], [data-tab], [data-table], [data-window], [data-otter], [data-close], [data-move], [data-build], [data-alone], [data-product], [data-chip], [data-does], [data-course]');
        if (!button || !this.current || (button as HTMLButtonElement).disabled) return;
        const { send, large, otter, close, move, build, alone, product, chip, back } = button.dataset;
        if (e.button === 2) {
          // A letter is put away with it too.
          const letter = button.closest('#letters') ? button.dataset.chip : undefined;
          if (letter) this.notes.close(letter);
          else if (back) this.current.send(JSON.parse(back));
          return back || letter ? this.clicked() : undefined;
        }
        if (e.button !== 0) return;
        e.preventDefault();
        if (button.dataset.does === 'lever') return this.actions.lever();
        if (button.dataset.does === 'drive') this.actions.drive();
        else if (button.dataset.course) this.actions.steer(...(button.dataset.course.split(',').map(Number) as [number, number]));
        else if (close?.startsWith('note.')) this.notes.close(close.slice(5));
        else if (chip === 'result') this.notes.open = !this.notes.open;
        else if (chip) this.follow(this.current, chip);
        else if (product) this.controls.look(product);
        else if (close === 'info') {
          if (this.controls.panel) this.controls.closePanel();
          else this.controls.reset();
        } else if (close === 'guide') this.guideOpen = false;
        else if (close === 'eraBox') this.eraOpen = false;
        else if (close === 'table') this.actions.window('');
        else if (close === 'raidResult') this.notes.open = false;
        else if (move) this.controls.lift(this.current.board(), Number(move));
        else if (build) {
          const tool = toolFor(this.current.board(), build);
          if (tool) this.controls.take(tool);
        } else if (alone !== undefined) this.alone = alone !== '';
        else if (button.dataset.tab) this.page = this.page === button.dataset.tab ? '' : (button.dataset.tab as OtterTab);
        else if (button.dataset.table) this.actions.window('table');
        else if (button.dataset.window) this.actions.window(button.dataset.window as WindowId);
        else if (send) for (const command of [JSON.parse((e.shiftKey && large) || send)].flat()) this.current.send(command);
        else if (otter && !this.current.playback) return this.pick(this.current, Number(otter), e.timeStamp);
        this.clicked();
      });
    }
    byId('guide').addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('[data-close]')) return;
      this.guideWhole = !this.guideWhole;
      this.clicked();
    });
    // What it asks for is done at the generator.
    byId('banner').addEventListener('click', () => {
      const tile = this.current && !this.current.playback ? heartTile(this.current.board()) : undefined;
      if (tile === undefined) return;
      this.actions.window('');
      this.controls.reset();
      this.controls.inspected = tile;
      this.actions.show({ tile });
      this.clicked();
    });
    byId('stockFold').addEventListener('click', () => {
      if (this.cardOpen) this.foldsBesideCard = !this.stockFolded;
      else this.folds = !this.stockFolded;
      this.clicked();
    });
    byId('openBuild').addEventListener('click', () => {
      this.toggleBuild();
      this.clicked();
    });
    for (const e of document.querySelectorAll<HTMLElement>('[data-layer]')) {
      e.addEventListener('click', () => {
        if (this.current && !this.current.playback) this.layers.press(e.dataset.layer as Layer, this.current.board(), this.controls.tool);
        this.clicked();
      });
    }
    this.tableHandling();
    // The corner, the portraits and the news change their size with a raid, the crew and the window.
    const watch = new ResizeObserver(() => this.edges());
    // Asked for in the middle of an update it would have the whole page laid out twice.
    new ResizeObserver(() => (this.loadWidth = byId('load').clientWidth)).observe(byId('load'));
    for (const id of ['crew', 'banner', 'tabs', 'corner', 'stock', 'raidResult', 'letters', 'chips']) watch.observe(byId(id));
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

  /** The build panel opens and closes; the tool in hand goes with it. */
  toggleBuild(): void {
    if (!this.current || this.current.playback) return;
    const open = this.buildShown;
    this.controls.reset();
    this.building = !open;
    this.explained = '';
  }

  /** Is the build panel on the screen? The card of what is selected takes its place. */
  private get buildShown(): boolean {
    return this.building && !this.controls.panel && this.controls.selected < 0;
  }

  /** What on the base is outlined: the things the row under the mouse speaks of. */
  lit(session: Session): Signs['lit'] {
    const ask = this.asked?.isConnected ? this.asked.dataset.ask : undefined;
    return ask?.startsWith('share.') ? tilesOfShare(session, session.board(), ask) : null;
  }

  private get stockFolded(): boolean {
    return this.cardOpen ? this.foldsBesideCard ?? true : this.folds ?? innerWidth <= FOLDS;
  }

  private get cardOpen(): boolean {
    return this.controls.inspected >= 0 || this.controls.selected >= 0;
  }

  /** A click on a portrait selects the otter, a second one right after it goes there. */
  private pick(session: Session, id: number, at: number): void {
    const twice = this.picked.id === id && at - this.picked.at < TWICE;
    this.picked = { id, at };
    if (!twice) return this.controls.choose(session, id);
    if (this.controls.selected !== id) this.controls.choose(session, id);
    this.actions.show({ otter: id });
  }

  /** In the table of work the wheel changes a cell, up to 1 and down to none, and Shift shows how good everybody is. */
  private tableHandling(): void {
    let turned = 0;
    byId('table').addEventListener(
      'wheel',
      (e) => {
        const button = (e.target as HTMLElement).closest('td')?.querySelector<HTMLButtonElement>('button[data-back]');
        if (this.window !== 'table' || !button || !this.current) return;
        e.preventDefault();
        // A notch counts 100; a touchpad sends many small steps, which add up to the same.
        turned += e.deltaMode === 0 ? e.deltaY : 100 * Math.sign(e.deltaY);
        if (Math.abs(turned) < 60) return;
        const up = turned < 0;
        turned = 0;
        const { top, end } = (button.closest('td') as HTMLElement).dataset;
        if (up ? top : end) return;
        this.current.send(JSON.parse((up ? button.dataset.back : button.dataset.send) ?? ''));
        this.clicked();
      },
      { passive: false },
    );
    const figures = (on: boolean): void => flag(byId('table'), 'figures', on);
    addEventListener('keydown', (e) => void (e.key === 'Shift' && figures(true)));
    addEventListener('keyup', (e) => void (e.key === 'Shift' && figures(false)));
    addEventListener('blur', () => figures(false));
  }

  /** The product on the open card of a machine that an alarm was about. */
  private sought: { tile: number; item: string; seen: boolean } | null = null;

  /** Lights up the line of that product as long as its card is open, and brings it into sight once. */
  private seek(info: HTMLElement): void {
    if (this.sought && this.controls.inspected !== this.sought.tile) this.sought = null;
    if (!this.sought) return;
    const line = info.querySelector(`[data-target="${this.sought.item}"], [data-more="${this.sought.item}"]`);
    line?.classList.add('sought');
    if (line && !this.sought.seen) line.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    this.sought.seen = true;
  }

  /** A click on an alarm shows the place and opens what it is about. */
  private follow(session: Session, id: string): void {
    const chip = this.notes.chips(session, session.board()).find((c) => c.id === id);
    if (!chip) return;
    // Every second counts then: nothing may lie over the generator's card.
    if (chip.urgent) this.actions.window('');
    this.controls.reset();
    if (chip.window) return this.actions.window(chip.window);
    if (chip.otter !== undefined) this.controls.selected = chip.otter;
    else if (chip.tile !== undefined) {
      this.controls.inspected = chip.tile;
      this.sought = chip.item ? { tile: chip.tile, item: chip.item, seen: false } : null;
    }
    else if (chip.product) this.controls.product = chip.product;
    else if (chip.call) this.controls.call = true;
    this.actions.show(chip);
  }

  /** Keeps the order in which panels and windows were opened. */
  private lookAround(): void {
    const open = [
      ['menu', !byId('menu').hidden],
      ['window', this.window !== ''],
      ['era', this.eraOpen],
      ['info', this.controls.panel],
      ['build', this.buildShown],
      ['guide', this.guideWhole && this.guideOpen],
    ].flatMap(([name, is]) => (is ? [name as string] : []));
    this.opened = [...this.opened.filter((x) => open.includes(x)), ...open.filter((x) => !this.opened.includes(x))];
  }

  /**
   * One step back (docs/design/raids-screen.md, 1.7.4): the tool in hand, then the panel or window opened last, then the
   * selected otter. `first` = what comes right after the tool; it says whether there was something to do. False = there
   * was nothing to step back from.
   */
  stepBack(first: () => boolean = () => false): boolean {
    if (this.controls.putAway() || first()) return true;
    this.lookAround();
    switch (this.opened.pop()) {
      case 'menu':
        this.actions.closeMenu();
        return true;
      case 'window':
        this.actions.window('');
        return true;
      case 'era':
        this.eraOpen = false;
        return true;
      case 'info':
        this.controls.closePanel();
        return true;
      case 'build':
        this.building = false;
        return true;
      case 'guide':
        this.guideWhole = false;
        return true;
      default:
        return this.controls.leave();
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
    for (const id of ['hud', 'intro', 'result', 'fresh', 'fault']) byId(id).style.zoom = String(scale);
  }

  private fitted = { w: 0, h: 0 };
  /** Is the window too small for the usual arrangement? */
  private small = false;
  /** What the standing display takes at the edges, for the camera: the bar at the bottom and the portraits. The corners lie over the ground. */
  covered: Edges | null = null;
  /** Where the lines at the top end. */
  private linesEnd = 0;

  private edges(): void {
    const box = (id: string): DOMRect => byId(id).getBoundingClientRect();
    const k = this.scale;
    this.linesEnd = Math.max(box('crew').bottom, box('banner').bottom);
    const { style } = byId('hud');
    // In the panels' own pixels, which grow with the window.
    style.setProperty('--corner', `${Math.round((innerHeight - box('corner').top) / k)}px`);
    style.setProperty('--stock', `${Math.round(box('stock').bottom / k)}px`);
    style.setProperty('--lines', `${Math.round(Math.max(this.linesEnd, box('raidResult').bottom, box('letters').bottom, box('chips').bottom) / k)}px`);
    style.setProperty('--beside', `${Math.ceil(box('stock').right / k) + 4}px`);
    this.covered = { left: 8, right: 8, top: Math.round(box('crew').bottom) + 8, bottom: Math.round(innerHeight - box('tabs').top) };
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
    return this.linesEnd + 40 * this.scale;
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
    const shelf = document.createElement('div');
    shelf.className = 'shelf';
    const tabs = document.createElement('div');
    tabs.className = 'tabs';
    this.work.append(tabs, shelf);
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
        this.controls.reset();
        this.drawer = id;
        this.explained = '';
        this.clicked();
      });
      tabs.append(tab);
      this.tabs.set(id, tab);
      for (const def of things) {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = ICON;
        const { w = 1, h = 1 } = config.battle.objects[def] ?? config.buildings[def] ?? {};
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
    const tool = (id: (typeof TOOLS)[number], text: string, act: () => void): void => void (add(shelf, id, t(`tool.${id}`), sign(text), act).dataset.in = 'orders');
    tool('dig', '⛏', () => this.controls.take({ kind: 'dig' }));
    tool('demolish', '✕', () => this.controls.take({ kind: 'demolish' }));
    tool('repair', '✚', () => this.controls.take({ kind: 'repair' }));
    tool('rebuild', '↻', () => session.send({ type: 'rebuild.set', on: !session.board().b.rebuild }));
    tool('undo', '↶', () => session.send({ type: 'order.undo' }));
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
      Object.keys(config.battle.items)
        .filter((item) => config.battle.day.items[item])
        .map((item) => `<span class="good opens" data-ask="item.${item}" data-product="${item}">${swatch(item)}<span class="label">${escape(t(`item.${item}`))}</span><b data-item="${item}"></b></span>`)
        .join(''),
    );
    byId('foodHead').dataset.product = config.battle.day.food.plain;
    fill(byId('foodHead'), `<span class="label">${escape(t('food.title'))}</span><b id="foodDays"></b>`);
  }

  update(session: Session, mouse: { x: number; y: number; over: boolean }): void {
    this.current = session;
    this.lookAround();
    const board = session.board();
    const { b } = board;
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
    if (!table.hidden) fill(table, `<button class="close" data-close="table">✕</button>${this.window === 'table' ? tableHtml(board) : this.window === 'research' ? `<b class="title">${escape(t('research.title'))}</b>${researchHtml(board)}` : diaryHtml(board, session.diary, session.world.clock.tick, clockText)}`);
    flag(byId('openTable'), 'on', this.window === 'table');
    flag(byId('openResearch'), 'on', this.window === 'research');
    flag(byId('openBuild'), 'on', this.buildShown);
    show(byId('tabs'), !watching);
    const note = byId('raidResult');
    const result = watching || over || this.notes.result < 0 || !this.notes.open ? '' : raidResultHtml(board, this.notes.result);
    show(note, result !== '');
    if (result !== '') fill(note, result);
    this.guideUpdate(session, board, watching || over);

    // Plans can be made at any time. Whoever selects something is done with building.
    if (this.controls.tool.kind === 'hand' && !this.buildShown && (this.controls.panel || this.controls.selected >= 0)) this.building = false;
    show(this.work, this.buildShown && !watching && !over);
    const raided = b.raid !== null && !watching && !over;
    flag(byId('tabs'), 'raided', raided);
    for (const id of ['post', 'inside']) show(byId(id), raided);
    show(byId('replay'), watching);
    if (watching) put(byId('replayText'), over ? t('say.replayEnd') : t('say.replay'));
    byId<HTMLButtonElement>('nextRaid').disabled = over;
    flag(byId('inside'), 'on', b.stance === 'inside');
    flag(byId('post'), 'on', b.stance === 'post');
    if (!this.work.hidden) this.workUpdate(board);

    // The slim bar of the turrets' power stands by the clock for as long as they fight, whatever card is open.
    const fought = raided && isFought(board);
    show(byId('load'), fought);
    if (fought) {
      fill(byId('load'), loneBar(fightShares(board), this.loadWidth || byId('load').clientWidth || 200));
    }
    // The otter or the thing that was clicked.
    const info = byId('info');
    const { inspected, selected } = this.controls;
    const otter = b.otters.find((o) => o.id === selected);
    let html = '';
    let gizmos: Gizmo[] = [];
    if (watching) html = '';
    else if (this.controls.product) html = productHtml(board, this.controls.product, t(`item.${this.controls.product}.about`, numbers(board.config, board)));
    else if (this.controls.call) html = callHtml(session, board, spanText);
    else if (otter) {
      html = otterHtml(session, board, otter, this.page);
      gizmos = otterGizmos(session, board, otter);
    } else if (inspected >= 0) {
      const under = this.controls.under(board);
      html = (this.controls.floor && roomHtml(board, inspected)) || thingCard(session, board, inspected, this.alone, this.controls.guns(board), under);
      // Bare floor has nothing to be done with.
      if (html !== '' && !(this.controls.floor && roomHtml(board, inspected))) gizmos = thingGizmos(board, inspected, this.controls.liftable(board, inspected) !== null, under);
    }
    if (inspected < 0) this.alone = false;
    show(info, html !== '');
    if (html !== '') fill(info, `<button class="close" data-close="info">✕</button>${html}`);
    this.seek(info);
    show(byId('gizmos'), gizmos.length > 0);
    fill(byId('gizmos'), gizmos.map(gizmoHtml).join(''));

    this.tipUpdate(session, board, mouse);
    this.result(session, board);
  }

  // ---- the bars

  private barUpdate(session: Session, board: Board): void {
    const { cfg } = board;
    const { sky } = session;
    put(byId('day'), t('bar.day', { n: sky.day }));
    put(byId('clock'), clockText(sky.hour));
    put(byId('skyName'), t(sky.dark ? 'bar.dark' : sky.hour >= cfg.time.wake && sky.hour < cfg.time.bed - 2 ? 'bar.daylight' : 'bar.night'));
    if (!this.cardOpen) this.foldsBesideCard = null;
    flag(byId('stock'), 'folded', this.stockFolded);
    put(byId('stockFold'), this.stockFolded ? '▾' : '▴');
    const left = foodDays(board);
    put(byId('foodDays'), t('food.short', { n: Math.floor(left) }));
    byId('foodDays').className = foodClass(board);
    for (const e of document.querySelectorAll<HTMLElement>('#goods .good, #foods .good')) e.hidden = !known(board, e.dataset.ask?.slice(5) ?? '');
    for (const e of document.querySelectorAll<HTMLElement>('#stock [data-item]')) put(e, String(aboard(board, e.dataset.item ?? '')));
    const layer = this.layers.shown(board, this.controls.tool);
    for (const e of document.querySelectorAll<HTMLElement>('[data-layer]')) flag(e, 'on', e.dataset.layer === layer);
    flag(byId('pause'), 'on', session.paused);
    byId('pause').title = t(session.paused ? 'bar.resume' : 'bar.pause');
    put(byId('pause'), session.paused ? '▶' : '❚❚');
    for (const e of document.querySelectorAll<HTMLElement>('[data-speed]')) flag(e, 'on', Number(e.dataset.speed) === session.speed);
  }

  // ---- alarms

  private chipsUpdate(session: Session, board: Board, off: boolean): void {
    const all = off ? [] : this.notes.chips(session, board);
    const line = (c: Chip): string => {
      const opens = c.otter !== undefined || c.tile !== undefined || c.product !== undefined || c.call === true || c.id === 'result';
      return `<span class="chip ${c.colour}${c.urgent ? ' urgent' : ''}"${opens ? ` data-chip="${c.id}"` : ''}${c.ask ? ` data-ask="${c.ask}"` : ''}><span>${escape(c.text).replace(/[←-↙]/, '<b class="arrow">$&</b>')}</span>${c.closable ? `<button data-close="note.${c.id}">✕</button>` : ''}</span>`;
    };
    // What has happened, to be closed by hand; below it what is so now, and goes by itself.
    const letters = all.filter((c) => c.closable);
    fill(byId('letters'), letters.map(line).join('') + (letters.length > MANY_LETTERS ? `<button class="allClosed" data-close="note.all">${escape(t('note.closeAll'))}</button>` : ''));
    fill(byId('chips'), all.filter((c) => !c.closable).map(line).join(''));
  }

  // ---- the dark era

  private eraUpdate(session: Session, board: Board, plan: FuelPlan): void {
    const { b } = board;
    const { sky } = session;
    const perHour = session.hourTicks;
    const { have, need } = plan;
    const strip = byId('era');
    put(byId('eraWhen'), sky.dark ? t('era.untilLight', { left: spanText(sky.toLight / perHour) }) : t('era.untilDark', { left: spanText(sky.toDark / perHour) }));
    put(byId('eraFuel'), t('era.fuel', against(have, need)));
    const stuck = fuelNobody(board);
    show(byId('eraParts'), stuck);
    if (stuck) put(byId('eraParts'), t('era.nobody'));
    flag(byId('eraParts'), 'bad', stuck);
    const rate = board.config.tickRate;
    const seconds = (left: number): number => Math.ceil(left / rate);
    show(byId('eraCredit'), sky.dark);
    if (sky.dark) put(byId('eraCredit'), b.era.grace >= 0 ? t('era.standing', { now: seconds(standLeft(board)), credit: seconds(b.era.credit) }) : t('era.credit', { credit: seconds(b.era.credit) }));
    const short = have < need;
    flag(strip, 'short', short);
    flag(strip, 'dark', sky.dark);
    // Red with the alarm about it, which lasts a little longer than the fuel is short, and with the line that says what to do about it.
    const alarm = this.notes.fuelShort(session, board);
    flag(strip, 'soon', (alarm && short) || plan.advice === 'short' || plan.advice === 'anchor' || plan.advice === 'anchorDig');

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
    const { time, era } = board.cfg;
    const perHour = fuelRate(board);
    // Whole pieces, as the bar counts them.
    const { have: aboard, need: needed } = against(have * perHour, need * perHour);
    const pieces = Math.max(0, needed - aboard);
    // Room runs out before the pumping does.
    const { room, tanks, planned } = fuelRoom(board, needed, aboard);
    const gap = foodGap(board, session.sky);
    const { days } = gathering(board, needFor, pieces);
    const late = pieces > 0 && (session.sky.dark || days === null || days * time.hoursPerDay * session.hourTicks > session.sky.toDark);
    // Too little of it is no fault: it is said without a colour, and never in red.
    const raw = rawKinds(board.cfg).map((item): [string, string, boolean | null] => {
      const { aboard: n, days } = feedOf(board, item);
      return [t('eraBox.raw', { item: t(`item.${item}`) }), days === null ? t('eraBox.pieces', { n }) : t('eraBox.rawDays', { n, days: days.toFixed(1), dark: era.darkDays }), days !== null && days >= era.darkDays ? false : null];
    });
    const rows: [string, string, boolean | null][] = [
      [t('eraBox.fuel'), t('eraBox.fuelLine', { need: needed, have: aboard, room }), pieces > 0],
      ...(tanks > 0 ? [[t('eraBox.room'), t(planned > 0 ? 'eraBox.tanksPlanned' : 'eraBox.tanks', { n: tanks, planned }), planned < tanks ? true : null] as [string, string, boolean | null]] : []),
      [t('eraBox.missing'), pieces > 0 ? t('eraBox.pieces', { n: pieces }) : t('eraBox.enough'), pieces > 0],
      [t('eraBox.when'), gatherText(board, needFor, pieces, session.sky.dark), late],
      [t('eraBox.food'), t('eraBox.days', { have: foodDays(board, true).toFixed(1), need: gap.days.toFixed(1) }), gap.missing > 0],
      ...raw,
      [t('eraBox.walls'), String(brokenWalls(board)), brokenWalls(board) > 0],
    ];
    return `<b>${escape(t('eraBox.title'))}</b>
      <table>${rows.map(([name, value, bad]) => `<tr><td>${escape(name)}</td><td${bad === null ? '' : ` class="${bad ? 'bad' : 'fine'}"`}>${escape(value)}</td></tr>`).join('')}</table>
      <p>${escape(`${t(`eraBox.${needFor}`, { fuel: needed, before: era.warningHours })} ${t('eraBox.about', { ...numbers(board.config, board), hours: era.darkDays * time.hoursPerDay })}`)}</p>`;
  }

  // ---- the first steps

  private guideUpdate(session: Session, board: Board, off: boolean): void {
    const guide = byId('guide');
    show(guide, this.guideOpen && !off && !board.b.leverDown);
    if (guide.hidden) return;
    const { lines: all, more } = guideLines(board, session.start !== 'beginning', session.sky);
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
        .map(({ text, done, left = [text] }, i) => `<li class="${done ? 'done' : i === next ? 'next' : ''}">${escape(left.map((x) => t(x, values)).join(' '))}</li>`)
        .join('')}</ol>`,
    );
    flag(guide, 'whole', this.guideWhole);
  }

  // ---- work between raids

  /** In a low window the cards of the build panel lie over the machine: they step aside while one of their things is in hand. */
  private get shelfAside(): boolean {
    return innerHeight < ROOM.height && ['build', 'crop', 'module'].includes(this.controls.tool.kind);
  }

  private workUpdate(board: Board): void {
    const { b } = board;
    const { tool } = this.controls;
    for (const [id, tab] of this.tabs) flag(tab, 'on', this.drawer === id);
    const aside = this.shelfAside;
    show(this.work.querySelector('.shelf') as HTMLElement, !aside);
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
        if (1 + board.b.joined.length >= moduleCap(board)) return why(capReason(board));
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
        const text = t(`about.${id}`, weapon ? { range: weapon.range, heat: weapon.heatRange, min: weapon.minRange, draw: weapon.draw, burn: weapon.burnSeconds, rest: weapon.restSeconds, ...sizeOf(board, id) } : { more: Math.round(100 * (timesBed(cfg, cfg.objects[id]?.healPerHour ?? 0) - 1)), worth: cfg.items[device?.makes[0] ?? '']?.fuel ?? 0, n: device ? paceHere(board, device, device.makes[0] ?? '') : (cfg.objects[id]?.rackVolume || (cfg.objects[id]?.tankVolume ?? 0)), draw: device?.draw ?? cfg.objects[id]?.coolDraw ?? 0, per: device?.takes?.per ?? 0 }) + (device?.makes.some((item) => useless(board, item)) ? ` ${t('device.cannotBurn', { n: board.b.tier })}` : '');
        const lock = lockText(board, id);
        if (lock !== '') return `${text} ${lock}`;
        return [text, firstText(board, this.cost(board, id)), lacksText(board, this.cost(board, id)), needsText(board, id)].filter((x) => x !== '').join(' ');
      }
    }
  }

  // ---- the otters

  private crewUpdate(session: Session, board: Board): void {
    const { b, cfg } = board;
    const cards = b.otters.map((o, i) => {
      const step = moodStep(board, o.mood);
      const { share, color } = healthBar(board, o);
      const bleeds = o.bleeding > 0;
      const gun = o.outfit === 'gear' || o.armed;
      // Its health shows while it matters: hurt, or in a raid.
      const hp = share < 1 || o.down || b.raid ? `<div class="track hp"><u style="width:${Math.round(share * 100)}%;background:${color}"></u></div>` : '';
      return `<div class="mate${this.controls.selected === o.id ? ' picked' : ''}${o.down ? ' down' : ''}${bleeds ? ' bleeds' : ''}${step === 0 ? ' worst' : ''}" data-otter="${o.id}" data-ask="mate:${o.id}">
        ${otterFace(OTTER_SCARVES[i % OTTER_SCARVES.length] as string, step, o.coat)}<svg class="gun${gun ? ' on' : ''}" viewBox="0 0 20 20">${SIGNS.arm}</svg>${bleeds ? '<svg class="drop" viewBox="0 0 20 20"><path d="M10 1c4 6 6 8.500 6 12a6 6 0 0 1-12 0c0-3.500 2-6 6-12z"/></svg>' : ''}<b>${escape(t(o.name))}</b>
        <div class="track"><u style="width:${Math.round(o.mood)}%;background:${moodColor(board, o.mood)}"></u></div>${hp}</div>`;
    });
    flag(this.crew, 'many', b.otters.length > 6);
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
    const panel = !above && this.asked?.isConnected ? this.asked.closest<HTMLElement>('#info, #left, #news, #table') : null;
    if (panel && at) {
      const box = panel.getBoundingClientRect();
      if (panel.id === 'table') {
        // Under the table, or above it when that has more room.
        const under = box.bottom / k + 8;
        y = under + h < innerHeight / k - 6 ? under : box.top / k - h - 8;
      } else {
        x = panel.id === 'news' ? box.left / k - w - 8 : box.right / k + 8;
        y = at.top / k;
      }
    }
    // What a button at the lower right does stands above all of them, and beside the card.
    const row = this.asked?.closest('#gizmos');
    if (row && at) {
      x = Math.max(x, byId('info').getBoundingClientRect().right / k + 8);
      y = Math.min(...[...row.children].map((e) => e.getBoundingClientRect().top)) / k - h - 8;
    }
    x = Math.max(6, Math.min(innerWidth / k - w - 6, x));
    y = Math.max(6, Math.min(innerHeight / k - h - 6, y));
    // The lines about the dark and about what to do now stay readable.
    for (const id of ['banner']) {
      const line = byId(id).getBoundingClientRect();
      if (line.height > 0 && x < line.right / k && x + w > line.left / k && y < line.bottom / k && y + h > line.top / k) y = line.bottom / k + 6;
    }
    const era = byId('era').getBoundingClientRect();
    if (era.height > 0 && x < era.right / k && x + w > era.left / k && y < era.bottom / k && y + h > era.top / k) y = Math.max(6, byId('corner').getBoundingClientRect().top / k - h - 6);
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
    if (what === 'raid') return raidHtml(session, board);
    if (what.startsWith('share.')) return shareTip(session, board, what);
    if (what === 'lever') {
      if (b.leverDown) return '';
      // What pulling it costs, before the click (docs/design/raids-screen.md, 1.9.3).
      const off = new Set(b.objects.filter((o) => objectDef(cfg, o).device || objectDef(cfg, o).coolDraw > 0).map((o) => t(`thing.${o.def}`)));
      return `<b>${escape(t('lever.name'))}</b>${escape(t('lever.about', { things: [...off].join(', ') }))}`;
    }
    if (what.startsWith('project.')) return escape(t(`ask.${what}`));
    if (what.startsWith('price.')) return `<b>${escape(t(`thing.${what.slice(6)}`))}</b><span class="price">${cardOf(board, what.slice(6), this.cost(board, what.slice(6))).price}</span>`;
    if (what.startsWith('about.')) return escape(this.about(board, what.slice(6)));
    if (what.startsWith('layer.')) return `<b>${escape(`${t(what)} (${LAYER_KEYS[what.slice(6) as Layer]})`)}</b>${escape(t(`${what}.about`))}`;
    if (what === 'signal') {
      const log = [...b.signalLog.slice(-9), Math.round(b.signal)];
      const most = Math.max(...log, 1);
      return `<b>${escape(t('bar.signal'))}</b>${escape(t('signal.about'))}
        <ul>${['output', 'modules', 'otters'].map((what) => `<li>${escape(t(`signal.${what}`))}</li>`).join('')}</ul>
        <div class="course">${log.map((n) => `<i style="height:${Math.max(2, Math.round((34 * n) / most))}px"></i>`).join('')}</div><span class="dim">${escape(t('signal.course'))}</span>`;
    }
    if (what === 'power') {
      const { cooling, growing } = homePower(board);
      const { share, draw } = homeLine(board);
      const row = (key: string, n: number): string => `<tr><td>${escape(t(key))}</td><td>${escape(kw(n))}</td></tr>`;
      return `<b>${escape(t('bar.power'))}</b><table class="list">${row('power.output', outputOf(board))}${row('power.cooling', cooling)}${cropDraw(board) > 0 ? row('power.growing', growing) : ''}${row('power.devices', draw)}</table>${share < 1 ? `<div class="bad">${escape(t('bar.powerShort', { share: Math.floor(share * 100) }))}</div>` : ''}<span class="dim">${escape(t('power.order'))}</span>`;
    }
    if (what === 'food') {
      const { days, missing } = foodGap(board, session.sky);
      const has = `<b>${escape(t('food.days', { n: foodDays(board).toFixed(1) }))}</b>`;
      // Weeks before the dark nobody counts the days to the light.
      if (!session.sky.dark && session.sky.toDark > cfg.era.noticeHours * session.hourTicks) return has;
      return `${has}${escape(t(missing > 0 ? 'food.gap' : 'food.lasts', { days: days.toFixed(1), n: missing.toFixed(1) }))}`;
    }
    const { day } = cfg;
    const [ask = '', of = ''] = what.split(':');
    if (ask === 'heart') return escape(t('about.heart', { hours: of, output: tierOf(board).output, burns: standingRate(board) }));
    if (ask === 'mate') {
      const o = b.otters.find((x) => x.id === Number(of));
      return o ? `<b>${escape(t(o.name))}</b>${escape(doing(session, board, o))}${woundText(o) && !o.down ? `<div class="bad">${escape(woundText(o))}</div>` : ''}<div class="dim">${escape(`${t('otter.mood')} ${Math.round(o.mood)}`)}</div>` : '';
    }
    if (ask === 'held.input' || ask === 'held.tray') return escape(t(ask === 'held.input' ? 'device.input' : 'device.tray', { item: t(`item.${of}`) }));
    const values = { n: of, own: day.crops[of]?.perOtter ?? 0, times: Math.round(day.exhaustion.fadeHours / day.exhaustion.cureHours), worn: Math.round(100 * day.exhaustion.wornOutFrom), bed: day.overwork.bed, wake: day.overwork.wake, gap: day.diets.sparing.gapHours + 1, from: (cfg.time.bed + day.nightShift) % 24, to: (cfg.time.wake + day.nightShift) % 24 };
    return what === 'era' && this.eraOpen ? '' : escape(t(`ask.${ask}`, values));
  }

  private previewHtml(session: Session, board: Board): string | null {
    const { tool, hover } = this.controls;
    // The outline says it all, and nothing may lie over its rig; only a refusal needs words.
    const course = this.controls.course(session);
    if (course) return course.problem && course.problem !== 'unchanged' ? `<span class="bad">${escape(why(course.problem))}</span>` : '';
    if (tool.kind === 'demolish') {
      const target = hover < 0 || this.controls.planToGo(board, hover) ? 'empty' : demolishTarget(board, hover);
      if (target === 'empty') return null;
      return typeof target === 'string' ? `<span class="bad">${escape(why(target))}</span>` : `<b>${escape(t(`thing.${target.def}`))}</b>${escape(givesText(board, hover))}`;
    }
    const preview = this.controls.preview(board);
    if (!preview) return null;
    const gauge = this.controls.gauge(session);
    const def = board.cfg.objects[preview.def];
    if (tool.kind === 'module') return (preview.problem ? `<span class="bad">${escape(why(preview.problem))}</span>` : escape(this.about(board, 'module')));
    const turns = def && def.w !== def.h ? `<div class="dim">${escape(t('tool.turn'))}</div>` : '';
    // A stroke passes over what is as good already without a word; a single click still says why.
    const said = preview.problem === 'noBetter' ? null : preview.problem;
    const down = preview.down ? `<b>${escape(t('tool.instead', { name: t(`thing.${preview.down}`) }))}</b>${escape(givesText(board, preview.tile))}` : '';
    return (said ? `<span class="bad">${escape(why(said))}</span>` : '') + down + (gauge ? loneBar(outlookShares(board.config, gauge, gauge.mounts), GAUGE_WIDTH) + atOnceHtml(gauge.atOnce) : '') + turns;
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
      ['result.days', Math.ceil(session.world.clock.tick / (session.hourTicks * cfg.time.hoursPerDay))],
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

