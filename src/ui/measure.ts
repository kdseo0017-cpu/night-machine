/**
 * "Measure speed": plays ten seconds of a busy night raid several times, each time drawn another way, and lays the numbers
 * on the screen so that they can be photographed. Nothing is stored and nothing leaves the page.
 *
 *   average      pictures shown in a second
 *   slowest 1 %  the rate of the slowest hundredth of the pictures: what a stutter feels like
 *   script       the processor's time per picture, for the game and for telling the graphics card what to draw
 *   card         the graphics card's own time per picture, where the browser tells it. A screen that refreshes 60 times
 *                a second hides every difference above 60; this number does not.
 */
import type { SlotFile } from './session';
import { parseSlot, Session } from './session';
import { byId } from './hud';
import { t } from './i18n';
import type { Painter, PainterKind, Quality } from './painter';

interface Step {
  key: string;
  painter: PainterKind;
  quality: Quality;
  monsters: number;
  /** Tiles from the top to the bottom of the picture. */
  view: number;
  /** A great battle that travels inside the page and is played in place of a raid of today (tools/build.mjs puts it there), and how fast. */
  battle?: string;
  speed?: number;
}
const STEPS: readonly Step[] = [
  { key: 'measure.light', painter: 'look', quality: 'light', monsters: 60, view: 20 },
  { key: 'measure.plain', painter: 'plain', quality: 'high', monsters: 60, view: 20 },
  { key: 'measure.low', painter: 'look', quality: 'low', monsters: 60, view: 20 },
  { key: 'measure.high', painter: 'look', quality: 'high', monsters: 60, view: 20 },
  { key: 'measure.far', painter: 'look', quality: 'high', monsters: 60, view: 36 },
  { key: 'measure.crowd', painter: 'look', quality: 'high', monsters: 200, view: 20 },
  { key: 'measure.four', painter: 'look', quality: 'high', monsters: 500, view: 36, battle: 'great-four-500-driving', speed: 1 },
  { key: 'measure.nine', painter: 'look', quality: 'high', monsters: 500, view: 36, battle: 'great-nine-500-driving', speed: 1 },
  { key: 'measure.fast', painter: 'look', quality: 'high', monsters: 500, view: 36, battle: 'great-nine-500-driving', speed: 3 },
];
/** Seconds measured, and seconds of running-in before them. */
const SECONDS = 10;
const REST = 0.8;

interface Row {
  key: string;
  kind: PainterKind;
  fps: number;
  slow: number;
  script: number;
  card: number | null;
}

/**
 * A raid at the moment it reaches the walls, with all power on the turrets: by night, or at another hour. With `off` it is
 * still on its way: the first of them are so many tiles from the middle of the base.
 */
export function busyNight(monsters: number, hour = 21, off = 0): SlotFile {
  const s = new Session({ seed: 8, start: 'dayBefore' });
  const run = (seconds: number, until: () => boolean = () => false): void => {
    for (let i = 0; i < seconds * 10 && !until(); i++) {
      s.paused = false;
      s.speed = 1;
      const { b } = s.board();
      if ((b.raid !== null) !== b.leverDown) s.send({ type: 'lever.set', down: b.raid !== null });
      s.frame(0.1);
    }
  };
  run(30 * 24, () => s.sky.hour >= hour && s.sky.hour < hour + 1 && s.board().b.raid === null);
  s.send({ type: 'debug.raid', count: monsters });
  run(1);
  s.send({ type: 'crew.stance', stance: 'post' });
  run(90, () => {
    const { monsters: all, deck } = s.board().b;
    const [x, y] = [deck.x + deck.size / 2, deck.y + deck.size / 2];
    return all.some((m) => m.role === 'strike' || Math.hypot(m.x - x, m.y - y) < off);
  });
  return s.slot();
}

/** The great battle of that name, if this page carries it. */
export function greatBattle(name: string): SlotFile | null {
  return parseSlot(document.getElementById(`battle:${name}`)?.textContent ?? null);
}

export class Measure {
  on = false;
  /** How fast the game under way has to run, whatever happens in it. */
  speed = 1;
  private steps: readonly Step[] = STEPS;
  private step = 0;
  private rows: Row[] = [];
  private began = 0;
  private from = 0;
  private frames: number[] = [];
  private script = 0;
  private readonly slots = new Map<number | string, SlotFile>();

  constructor(
    /** Puts a painter and a game on the screen. */
    private readonly set: (kind: PainterKind, quality: Quality, slot: SlotFile, view: number) => Painter,
    /** Gives the player's own game back, still held. */
    private readonly done: () => void,
    /** What the player has chosen: its line says so. */
    private readonly now: () => { painter: PainterKind; quality: Quality },
    /** The result has been read: the game may go on. */
    private readonly closed: () => void,
  ) {
    byId('measure').addEventListener('click', () => {
      if (this.on) return;
      byId('measure').hidden = true;
      this.closed();
    });
  }

  start(): void {
    this.on = true;
    this.steps = STEPS.filter((s) => !s.battle || greatBattle(s.battle));
    this.step = 0;
    this.rows = [];
    byId('measure').hidden = false;
    this.say(t('measure.ready'));
    this.next();
  }

  private painter: Painter | null = null;
  private next(): void {
    const s = this.steps[this.step] as Step;
    const name = s.battle ?? s.monsters;
    let slot = this.slots.get(name);
    if (!slot) this.slots.set(name, (slot = (s.battle ? greatBattle(s.battle) : null) ?? busyNight(s.monsters)));
    this.speed = s.speed ?? 1;
    this.painter = this.set(s.painter, s.quality, slot, s.view);
    this.began = this.from = 0;
    this.frames = [];
    this.script = 0;
  }

  /** After every picture: the time, the time of the last one, and how long the script took. */
  frame(now: number, last: number, script: number): void {
    if (!this.on || !this.painter) return;
    this.began ||= now;
    if (!this.from) {
      if (now - this.began <= REST * 1000) return;
      this.from = now;
      this.painter.time(true);
      return;
    }
    this.frames.push(now - last);
    this.script += script;
    const gone = (now - this.from) / 1000;
    const s = this.steps[this.step] as Step;
    this.say(t('measure.running', { n: this.step + 1, of: this.steps.length, what: t(s.key), left: Math.max(0, Math.ceil(SECONDS - gone)) }));
    if (gone < SECONDS) return;
    const slowest = this.frames.slice().sort((a, b) => b - a).slice(0, Math.max(1, Math.round(this.frames.length / 100)));
    const mean = (list: readonly number[]): number => list.reduce((a, b) => a + b, 0) / list.length;
    this.rows.push({ key: s.key, kind: this.painter.kind, fps: 1000 / mean(this.frames), slow: 1000 / mean(slowest), script: this.script / this.frames.length, card: this.painter.counts().cardMs });
    this.painter.time(false);
    if (++this.step < this.steps.length) this.next();
    else this.finish();
  }

  private finish(): void {
    this.on = false;
    this.painter = null;
    const { devicePixelRatio: ratio, innerWidth: w, innerHeight: h } = window;
    const box = byId('measure').firstElementChild as HTMLElement;
    const cell = (text: string, tag = 'td'): HTMLElement => {
      const e = document.createElement(tag);
      e.textContent = text;
      return e;
    };
    const line = (cells: HTMLElement[]): HTMLElement => {
      const e = document.createElement('tr');
      e.append(...cells);
      return e;
    };
    const table = document.createElement('table');
    table.append(line(['', 'measure.fps', 'measure.slow', 'measure.script', 'measure.card'].map((key) => cell(key && t(key), 'th'))));
    const now = this.now();
    const mine = STEPS.find((s) => s.painter === now.painter && (s.painter === 'plain' || s.quality === now.quality));
    for (const r of this.rows) {
      const name = r.kind === STEPS.find((s) => s.key === r.key)?.painter ? (r.key === mine?.key ? t('measure.now', { what: t(r.key) }) : t(r.key)) : `${t(r.key)} · ${t('measure.fellBack')}`;
      table.append(line([cell(name, 'th'), cell(r.fps.toFixed(0)), cell(r.slow.toFixed(0)), cell(`${r.script.toFixed(1)} ms`), cell(r.card === null ? '-' : `${r.card.toFixed(1)} ms`)]));
    }
    box.replaceChildren(cell(t('measure.result'), 'h2'), cell(t('measure.screen', { w, h, ratio: ratio.toFixed(2), card: cardName() }), 'p'), table, cell(t('measure.close'), 'p'));
    this.done();
  }

  private say(text: string): void {
    const p = document.createElement('p');
    p.textContent = text;
    (byId('measure').firstElementChild as HTMLElement).replaceChildren(p);
  }
}

/** The name of the graphics card, where the browser tells it. */
export function cardName(): string {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return '-';
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return name;
}
