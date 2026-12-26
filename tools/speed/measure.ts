/**
 * The speed check as a page of its own (`node tools/build.mjs speed`): the whole game, in which this file stands in the place of
 * src/ui/measure.ts. It opens with one button, plays the great battles in every quality and gives the result as text to copy. What the
 * game stores goes to a memory that ends with the page (storage.js), so the saves of the game file are not touched.
 * The page is for the director alone and speaks Korean.
 */
import { busyNight, cardName, greatBattle } from '../../src/ui/measure';
import type { Painter, PainterKind, Quality } from '../../src/ui/painter';
import type { SlotFile } from '../../src/ui/session';
import { at, lineOf, type Run } from './result';

export { busyNight, cardName };

interface Battle {
  slot: string;
  name: string;
  speed: number;
}
const BATTLES: readonly Battle[] = [
  { slot: 'great-four-500-driving', name: '모듈 4, 1배속', speed: 1 },
  { slot: 'great-nine-500-driving', name: '모듈 9, 1배속', speed: 1 },
  { slot: 'great-nine-500-driving', name: '모듈 9, 3배속', speed: 3 },
];
const QUALITIES: readonly { quality: Quality; name: string }[] = [
  { quality: 'high', name: '높은 품질' },
  { quality: 'low', name: '낮은 품질' },
  { quality: 'light', name: '가벼운 그림' },
];
const RUNS = QUALITIES.flatMap((q) => BATTLES.map((b) => ({ ...b, ...q, battle: b.name })));
/** Seconds measured, seconds of running-in before them, and tiles from the top to the bottom of the picture. */
const SECONDS = 12;
const REST = 2.5;
/** The first battle runs in longer: the pictures of fire and smoke may still be loading. */
const FIRST = 6;
const VIEW = 36;

/** As the page was built: the game writes its own name there later. */
const TITLE = document.title;
const el = (tag: string, text = '', id = ''): HTMLElement => Object.assign(document.createElement(tag), { textContent: text, id });
const game = (): { monsters(): unknown[]; tick: number } => {
  const g = (globalThis as unknown as { nightMachine: { monsters(): unknown[]; world(): { clock: { tick: number } } } }).nightMachine;
  return { monsters: g.monsters, tick: g.world().clock.tick };
};

const root = el('div', '', 'speed');
const box = el('div');
root.append(box);
document.body.append(root);
// The game under it hears no key: a press during the check would change what is measured.
for (const type of ['keydown', 'keyup', 'wheel'] as const) window.addEventListener(type, (e) => e.stopImmediatePropagation(), { capture: true });

export class Measure {
  on = false;
  speed = 1;
  private run = 0;
  private done: Run[] = [];
  private painter: Painter | null = null;
  private began = 0;
  private from = 0;
  private first = { tick: 0, monsters: 0 };
  private frames: number[] = [];
  private scripts: number[] = [];
  /** Times between two pictures while nothing but this page is shown: the fastest the screen goes. */
  private readonly idle: number[] = [];
  private hidden = false;

  constructor(
    private readonly set: (kind: PainterKind, quality: Quality, slot: SlotFile, view: number) => Painter,
    private readonly back: () => void,
  ) {
    document.addEventListener('visibilitychange', () => (this.hidden ||= document.hidden));
    let last = 0;
    const wait = (now: number): void => {
      if (this.on) return;
      if (last && !document.hidden) this.idle.push(now - last);
      last = now;
      requestAnimationFrame(wait);
    };
    requestAnimationFrame(wait);
    this.page();
  }

  private button(text: string, press: () => void): HTMLElement {
    const b = el('button', text);
    b.addEventListener('click', press);
    return b;
  }

  /** The first page. */
  private page(): void {
    root.className = 'page';
    box.replaceChildren(
      el('h1', TITLE),
      el('p', `괴이 500마리가 달리는 기지를 덮치는 전투를 세 가지 화면 품질로 돌립니다. ${Math.ceil((RUNS.length * (SECONDS + REST + 1)) / 60)}분쯤 걸리고 소리가 납니다.`),
      el('p', '게임할 때와 같은 창 크기로 두고, 다른 프로그램은 되도록 닫아 주세요. 재는 동안 이 창을 앞에 두세요.'),
      this.button('속도 재기 시작', () => this.start()),
    );
  }

  start(): void {
    if (this.on) return;
    this.on = true;
    this.run = 0;
    this.done = [];
    root.className = 'running';
    box.replaceChildren(el('p', '전투를 준비하는 중…'));
    // One picture for the line above, before the first battle is built.
    requestAnimationFrame(() => setTimeout(() => this.next(), 0));
  }

  private next(): void {
    const { slot, quality, speed } = RUNS[this.run]!;
    const battle = greatBattle(slot);
    if (!battle) throw new Error(`this page carries no ${slot}`);
    this.painter = this.set('look', quality, battle, VIEW);
    this.speed = speed;
    this.began = this.from = 0;
    this.frames = [];
    this.scripts = [];
    this.hidden = document.hidden;
  }

  /** After every picture: the time, the time of the last one, and how long the script took. */
  frame(now: number, last: number, script: number): void {
    if (!this.on || !this.painter) return;
    // A window that was out of sight was not drawn: this battle begins anew.
    if (this.hidden && !document.hidden) return this.next();
    this.began ||= now;
    if (!this.from) {
      if (now - this.began <= (this.run === 0 ? FIRST : REST) * 1000) return;
      this.from = now;
      const { monsters, tick } = game();
      this.first = { tick, monsters: monsters().length };
      this.painter.time(true);
      return;
    }
    // The first gap still holds the count above.
    if (last > this.from) {
      this.frames.push(now - last);
      this.scripts.push(script);
    }
    const gone = (now - this.from) / 1000;
    const { name, battle, speed } = RUNS[this.run]!;
    const text = `${this.run + 1}/${RUNS.length}  ${name}, ${battle}  ·  ${Math.max(0, Math.ceil(SECONDS - gone))}초`;
    const line = box.firstElementChild as HTMLElement;
    if (line.textContent !== text) line.textContent = text;
    if (gone < SECONDS || this.frames.length < 2) return;
    const { monsters, tick } = game();
    const { cardMs } = this.painter.counts();
    this.done.push({ quality: name, battle, plain: this.painter.kind !== 'look', frames: this.frames, scripts: this.scripts, card: cardMs, monsters: [this.first.monsters, monsters().length], ticks: tick - this.first.tick, wanted: gone * 30 * speed });
    this.painter.time(false);
    if (++this.run < RUNS.length) this.next();
    else this.finish();
  }

  private finish(): void {
    this.on = false;
    this.painter = null;
    const canvas = document.querySelector('#view canvas') as HTMLCanvasElement | null;
    const screen = this.idle.slice(10);
    // The game is drawn under the first page too: the quicker pictures tell the beat of the screen.
    const hz = 1000 / at(screen.length > 0 ? screen : this.idle, 0.2);
    const browser = /(Edg|Firefox|Chrome|Version)\/(\d+)/.exec(navigator.userAgent);
    document.title = TITLE;
    const text = [
      TITLE,
      `그래픽카드: ${cardName()}`,
      `창 ${innerWidth} x ${innerHeight}, 배율 ${devicePixelRatio.toFixed(2)}, 그림 ${canvas?.width ?? 0} x ${canvas?.height ?? 0}, 화면 ${hz.toFixed(0)} Hz, 프로세서 ${navigator.hardwareConcurrency}, ${browser ? `${browser[1]} ${browser[2]}` : '-'}`,
      '장면 = 한 장면이 화면에 머문 ms: 보통 / 느린 5% / 느린 1% / 가장 긴. 늦음 = 제때 못 나온 장면.',
      ...QUALITIES.flatMap(({ name }) => ['', `[${name}]`, ...this.done.filter((r) => r.quality === name).map((r) => lineOf(r, 1000 / hz))]),
    ].join('\n');
    this.back();
    const out = Object.assign(document.createElement('textarea'), { value: text, readOnly: true, rows: text.split('\n').length + 1, spellcheck: false });
    const copy = this.button('결과 복사', () => {
      out.select();
      const said = (ok: boolean): void => void (copy.textContent = ok ? '복사했습니다' : 'Ctrl+C를 눌러 주세요');
      if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => said(true), () => said(document.execCommand('copy')));
      else said(document.execCommand('copy'));
    });
    root.className = 'page';
    box.replaceChildren(el('h1', '다 쟀습니다'), el('p', '아래 글을 복사해서 보내 주세요.'), out, copy, this.button('다시 재기', () => this.start()));
  }
}
