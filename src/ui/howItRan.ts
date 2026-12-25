/**
 * How the game ran on the computer it was played on, for the record file: when the director says that it stutters, the
 * file says why. About every half minute of real time one line is kept: how far the pictures were apart, and what our own
 * code took of that. It stands beside the orders and never in the world, so the hash and the replay know nothing of it.
 * It is kept in memory and goes into a record that is written to a file, never into the saves. Nothing in it tells who
 * played: no name, no path, no address. `npm run howitran -- <record>` reads it.
 *
 * Some browsers tell what the graphics card took. Where they do not, our clock cannot see the card's own work: when
 * pictures are far apart while both our times are short, that points to the card.
 */
import type { PainterCounts, PainterKind, Quality } from './painter';

/** Milliseconds: the mean of the stretch, and the worst picture in it. */
export type Times = [mean: number, worst: number];

export interface Stretch {
  /** Ticks. */
  from: number;
  to: number;
  /** The calendar when it began, in hours since midnight before day 1. */
  hour: number;
  /** Real seconds, and the share of them in which the game was paused. */
  seconds: number;
  paused: number;
  pictures: number;
  /** Between two pictures. */
  gap: Times;
  /** Of that, the ticks; */
  rules: Times;
  /** telling the card what to draw, and the marks over it; */
  draw: Times;
  /** and all our code together, with the panels and the sound. */
  own: Times;
  /** What the graphics card took for a picture, on the average of those it was asked about; null = the browser does not tell. */
  card: number | null;
  /** What the picture with the worst gap took: rules, draw, own. */
  at: [rules: number, draw: number, own: number];
  calls: number;
  triangles: number;
  /** While the clock went, on the average: the speed that was asked for, and the speed the game had. */
  asked: number;
  ran: number;
  /** Each time the guard took the speed down: to what, and the share of the time the rules took (src/ui/overload.ts). */
  lowered: [to: number, share: number][];
  painter: PainterKind | `look ${Quality}`;
  /** The window in pixels of the page, and pixels of the picture for each of them. */
  window: [width: number, height: number, dots: number];
}

/** What a record file has beside its orders. */
export interface HowItRan {
  /** The graphics card, where the browser names it. */
  card: string;
  stretches: Stretch[];
}

/** One picture. Milliseconds. */
export interface Picture {
  gap: number;
  rules: number;
  draw: number;
  own: number;
  /** The tick after it. */
  tick: number;
  ticks: number;
  paused: boolean;
  speed: number;
}

/** What stands around the pictures; asked only now and then. */
export interface Around {
  hour: number;
  tickRate: number;
  painter: Stretch['painter'];
  counts: Pick<PainterCounts, 'drawCalls' | 'triangles' | 'cardSum'>;
  window: Stretch['window'];
}

/** The graphics card is asked about one picture in so many: often enough for a mean, and too seldom to cost anything. */
export const ASKED = 30;
/** Seconds of a stretch, and between two looks around. */
export const STRETCH = 30;
const LOOK = 1;
/** Stretches kept: a few hours of them stay well under 100 KB. */
export const MOST = 240;
/** The last ones stay as they are. */
const FRESH = 20;
/** Milliseconds after which a gap that our code did not fill was no picture that came late: the computer slept. */
const ASLEEP = 5000;

const round = (n: number, by = 10): number => Math.round(n * by) / by;

interface Sum extends Omit<Stretch, 'gap' | 'rules' | 'draw' | 'own' | 'calls' | 'triangles' | 'asked' | 'ran' | 'paused' | 'card'> {
  list: Stretch[];
  rate: number;
  ms: Record<'gap' | 'rules' | 'draw' | 'own', Times>;
  looks: number;
  card: PainterCounts['cardSum'];
  calls: number;
  triangles: number;
  /** Seconds in which the clock went, those seconds times the speed asked for, and the ticks. */
  went: number;
  asked: number;
  ticks: number;
}

export class Gatherer {
  private sum: Sum | null = null;
  private looked = 0;
  /** What the card had told at the last look. */
  private told: PainterCounts['cardSum'] = { ms: 0, pictures: 0 };
  private lower: { from: number; to: number } | null = null;
  /** What the guard did between two stretches. */
  private waiting: Stretch['lowered'] = [];

  /** One picture of a run, whose stretches stand in `list`. */
  picture(list: Stretch[], p: Picture, around: () => Around): void {
    if (p.gap > ASLEEP && p.own < p.gap / 2) return this.close();
    if (this.sum && this.sum.list !== list) this.close();
    let sum = this.sum;
    if (!sum || sum.seconds - this.looked >= LOOK) {
      const a = around();
      // One line speaks of one painter.
      if (sum && sum.painter !== a.painter) {
        this.close();
        sum = null;
      }
      sum ??= this.sum = {
        list, from: p.tick - p.ticks, to: p.tick, hour: round(a.hour), seconds: 0, pictures: 0, rate: a.tickRate, painter: a.painter, window: a.window, lowered: this.waiting, at: [0, 0, 0],
        ms: { gap: [0, 0], rules: [0, 0], draw: [0, 0], own: [0, 0] }, looks: 0, card: { ms: 0, pictures: 0 }, calls: 0, triangles: 0, went: 0, asked: 0, ticks: 0,
      };
      if (sum.pictures === 0) this.waiting = [];
      this.looked = sum.seconds;
      sum.window = a.window;
      sum.looks++;
      // A sum that has shrunk was begun anew.
      const { cardSum } = a.counts;
      const { ms, pictures } = cardSum.pictures < this.told.pictures ? { ms: 0, pictures: 0 } : this.told;
      sum.card = { ms: sum.card.ms + cardSum.ms - ms, pictures: sum.card.pictures + cardSum.pictures - pictures };
      this.told = { ...cardSum };
      sum.calls += a.counts.drawCalls;
      sum.triangles += a.counts.triangles;
    }
    if (p.gap > sum.ms.gap[1]) sum.at = [p.rules, p.draw, p.own];
    for (const k of ['gap', 'rules', 'draw', 'own'] as const) sum.ms[k] = [sum.ms[k][0] + p[k], Math.max(sum.ms[k][1], p[k])];
    sum.pictures++;
    sum.seconds += p.gap / 1000;
    sum.to = p.tick;
    if (this.lower && p.speed !== this.lower.to) this.lower = null;
    if (!p.paused) {
      sum.went += p.gap / 1000;
      sum.asked += (p.gap / 1000) * (this.lower?.from ?? p.speed);
      sum.ticks += p.ticks;
    }
    if (sum.seconds >= STRETCH) this.close();
  }

  /** The guard takes the speed down, because the ticks took this share of the time. */
  lowered(from: number, to: number, share: number): void {
    this.lower = { from: this.lower?.from ?? from, to };
    (this.sum?.lowered ?? this.waiting).push([to, round(share, 100)]);
  }

  /** The player picks a speed: that is the one asked for, whatever the guard did before. */
  picked(): void {
    this.lower = null;
  }

  /** Ends the stretch under way, so that it stands in the list. */
  close(): void {
    const { sum } = this;
    this.sum = null;
    this.looked = 0;
    if (!sum || sum.pictures === 0) return;
    const { pictures, seconds, went } = sum;
    const times = ([all, worst]: Times): Times => [round(all / pictures), round(worst)];
    sum.list.push({
      from: sum.from,
      to: sum.to,
      hour: sum.hour,
      seconds: round(seconds),
      paused: round(seconds > 0 ? 1 - went / seconds : 0, 100),
      pictures,
      gap: times(sum.ms.gap),
      rules: times(sum.ms.rules),
      draw: times(sum.ms.draw),
      own: times(sum.ms.own),
      card: sum.card.pictures > 0 ? round(sum.card.ms / sum.card.pictures) : null,
      at: sum.at.map((x) => round(x)) as Stretch['at'],
      calls: Math.round(sum.calls / sum.looks),
      triangles: Math.round(sum.triangles / sum.looks),
      asked: round(went > 0 ? sum.asked / went : 0),
      ran: round(went > 0 ? sum.ticks / sum.rate / went : 0),
      lowered: sum.lowered,
      painter: sum.painter,
      window: sum.window,
    });
    thin(sum.list);
  }
}

/** Joins old neighbours that ran alike until no more than `MOST` are left, so a bad stretch among good ones keeps its line. */
export function thin(list: Stretch[]): void {
  while (list.length > MOST) {
    let best = 0;
    let least = Infinity;
    for (let i = 0; i + 1 < list.length - FRESH; i++) {
      const [p, q] = [list[i], list[i + 1]] as [Stretch, Stretch];
      const unlike = Math.abs(Math.log((p.gap[0] + 1) / (q.gap[0] + 1))) + (p.painter === q.painter ? 0 : 1);
      const cost = unlike + (p.seconds + q.seconds) / (20 * STRETCH);
      if (cost < least) [best, least] = [i, cost];
    }
    list.splice(best, 2, join(list[best] as Stretch, list[best + 1] as Stretch));
  }
}

function join(p: Stretch, q: Stretch): Stretch {
  const worse = p.gap[0] > q.gap[0] ? p : q;
  const mean = (a: number, b: number, m: number, n: number, by = 10): number => round(m + n > 0 ? (a * m + b * n) / (m + n) : 0, by);
  const times = (k: 'gap' | 'rules' | 'draw' | 'own'): Times => [mean(p[k][0], q[k][0], p.pictures, q.pictures), Math.max(p[k][1], q[k][1])];
  const [m, n] = [p.seconds * (1 - p.paused), q.seconds * (1 - q.paused)];
  return {
    from: p.from,
    to: q.to,
    hour: p.hour,
    seconds: round(p.seconds + q.seconds),
    paused: mean(p.paused, q.paused, p.seconds, q.seconds, 100),
    pictures: p.pictures + q.pictures,
    gap: times('gap'),
    rules: times('rules'),
    draw: times('draw'),
    own: times('own'),
    card: p.card === null || q.card === null ? (p.card ?? q.card) : mean(p.card, q.card, p.pictures, q.pictures),
    at: p.gap[1] > q.gap[1] ? p.at : q.at,
    calls: mean(p.calls, q.calls, p.seconds, q.seconds, 1),
    triangles: mean(p.triangles, q.triangles, p.seconds, q.seconds, 1),
    asked: mean(p.asked, q.asked, m, n),
    ran: mean(p.ran, q.ran, m, n),
    // The hardest ones.
    lowered: [...p.lowered, ...q.lowered].sort((a, b) => b[1] - a[1]).slice(0, 4),
    painter: worse.painter,
    window: worse.window,
  };
}

const isNumber = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const numbers = (x: unknown, n: number): boolean => Array.isArray(x) && x.length === n && x.every(isNumber);

/** The stretches of a file, those that are whole; none in one from before they were kept. */
export function readStretches(input: unknown): Stretch[] {
  if (!Array.isArray(input)) return [];
  return (input as (Partial<Stretch> | null)[]).filter(
    (s): s is Stretch =>
      typeof s === 'object' && s !== null &&
      [s.from, s.to, s.hour, s.seconds, s.paused, s.pictures, s.calls, s.triangles, s.asked, s.ran].every(isNumber) &&
      [s.gap, s.rules, s.draw, s.own].every((x) => numbers(x, 2)) && numbers(s.at, 3) && (s.card === null || isNumber(s.card)) && numbers(s.window, 3) &&
      Array.isArray(s.lowered) && s.lowered.every((x) => numbers(x, 2)) && typeof s.painter === 'string',
  );
}
