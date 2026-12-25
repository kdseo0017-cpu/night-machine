/** Reads what a record file says about how the game ran on the player's computer (src/ui/howItRan.ts). */
import { readStretches, type HowItRan, type Stretch } from '../../src/ui/howItRan';

/** Milliseconds between two pictures from which on they are far apart: all the time, and once. [Claude, for testing] */
export const FAR = { mean: 25, worst: 100 };
/** Our own code, or the card, is the cause when it fills this share of the gap. */
const OURS = 0.5;
/** The game is behind when it runs at less than this share of the speed that was asked for. */
const BEHIND = 0.9;

/** With a question mark it is a guess, for the browser did not tell the card's time. */
export type Side = 'fine' | 'our rules' | 'our drawing code' | 'our panels and the rest' | 'the graphics card' | 'the graphics card?' | 'neither we nor the card';

function side(card: number | null, gap: number, rules: number, draw: number, own: number): Side {
  if (own < OURS * gap) return card === null ? 'the graphics card?' : card < OURS * gap ? 'neither we nor the card' : 'the graphics card';
  const rest = own - rules - draw;
  if (rules >= draw && rules >= rest) return 'our rules';
  return draw >= rest ? 'our drawing code' : 'our panels and the rest';
}

/** Who is to blame for the pictures of a stretch: all the time, and for the one that came latest. */
export function blame(s: Stretch): { always: Side; once: Side } {
  return {
    always: s.gap[0] > FAR.mean ? side(s.card, s.gap[0], s.rules[0], s.draw[0], s.own[0]) : 'fine',
    once: s.gap[1] > FAR.worst ? side(null, s.gap[1], ...s.at) : 'fine',
  };
}

const isBehind = (s: Stretch): boolean => s.lowered.length > 0 || (s.asked > 0 && s.ran < BEHIND * s.asked);

/** The worst first: pictures far apart all the time count most, then the latest one, then a game that lags behind its speed. */
export const badness = (s: Stretch): number => s.gap[0] + s.gap[1] / 20 + (isBehind(s) ? 10 : 0);

const clock = (hour: number): string => {
  const minutes = Math.floor((hour % 24) * 60 + 1e-6);
  return `${Math.floor(hour / 24) + 1} ${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
};

export const CARD = "Our clock cannot see the graphics card's own work: when pictures are far apart while both our times are short, that points to the card.";

/** The whole answer, line by line. `most` = stretches in the table. */
export function report(record: { ran?: Partial<HowItRan> }, most = 12): string[] {
  const list = readStretches(record.ran?.stretches);
  if (list.length === 0) return ['This record does not say how the game ran: it is from an older version or from a release build without the developer mode.'];
  const seconds = list.reduce((sum, s) => sum + s.seconds, 0);
  // Whatever the file calls the card, it prints as one plain line.
  const card = String(record.ran?.card ?? '').replace(/[^\x20-\x7e]/g, '?').slice(0, 200);
  const out = [`graphics card: ${card || 'not named by the browser'}`, `${Math.round(seconds / 60)} minutes in ${list.length} stretches; the worst ones, times in ms as mean/worst:`, ''];
  const worst = [...list].sort((a, b) => badness(b) - badness(a)).slice(0, most);
  const both = ([mean, top]: readonly [number, number]): string => `${mean}/${Math.round(top)}`;
  const rows = worst.map((s) => {
    const { always, once } = blame(s);
    const says = always !== 'fine' ? always : once !== 'fine' ? `${once} (single pictures)` : isBehind(s) ? 'our rules (speed)' : 'fine';
    const lowered = s.lowered.map(([to, share]) => `to ${to}x, rules took ${Math.round(100 * share)}%`).join('; ');
    return [
      clock(s.hour), `${s.from}-${s.to}`, String(Math.round(s.seconds)), both(s.gap), both(s.rules), both(s.draw), both(s.own), s.card === null ? 'not told' : String(s.card), String(s.calls), String(Math.round(s.triangles / 1000)),
      s.paused >= 0.99 ? 'paused' : `${s.asked}/${s.ran}`, s.painter.replace(/[^a-z ]/g, ''), `${s.window[0]}x${s.window[1]}x${s.window[2]}`, says, lowered,
    ];
  });
  const table = [['day', 'ticks', 's', 'apart', 'rules', 'drawing', 'all ours', 'card', 'calls', '1000 tri', 'speed asked/ran', 'painter', 'window', 'likely side', 'the guard'], ...rows];
  const wide = (table[0] as string[]).map((_, i) => Math.max(...table.map((r) => (r[i] as string).length)));
  out.push(...table.map((r) => r.map((c, i) => c.padEnd(wide[i] as number)).join('  ').trimEnd()), '');
  const share = new Map<Side, number>();
  for (const s of list) share.set(blame(s).always, (share.get(blame(s).always) ?? 0) + s.seconds);
  out.push(`of all the time: ${[...share].sort((a, b) => b[1] - a[1]).map(([name, t]) => `${name} ${Math.round((100 * t) / seconds)}%`).join(', ')}`);
  // Said only where it had to be guessed.
  if (list.some((s) => s.card === null)) out.push(CARD);
  return out;
}
