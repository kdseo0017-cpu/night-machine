/** What the speed check says of one battle, as one line of text (tools/speed/measure.ts). */
export interface Run {
  quality: string;
  battle: string;
  /** The look did not come up: the plain picture was measured. */
  plain: boolean;
  /** Milliseconds from each picture to the next, and what our own script took of them. */
  frames: readonly number[];
  scripts: readonly number[];
  /** The graphics card's own time per picture, where the browser tells it. */
  card: number | null;
  /** Monsters at the start and at the end. */
  monsters: readonly [number, number];
  /** Ticks the game went, and how many it should have gone. */
  ticks: number;
  wanted: number;
}

export const at = (list: readonly number[], share: number): number => {
  const sorted = [...list].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))] ?? 0;
};
export const median = (list: readonly number[]): number => at(list, 0.5);
const mean = (list: readonly number[]): number => list.reduce((a, b) => a + b, 0) / Math.max(1, list.length);

/** `beat` = milliseconds between two pictures of the screen: whatever stays half a beat longer has missed one. */
export function lineOf({ battle, plain, frames, scripts, card, monsters, ticks, wanted }: Run, beat: number): string {
  const late = frames.filter((f) => f > beat * 1.5).length / Math.max(1, frames.length);
  const parts = [
    `초당 ${(1000 / mean(frames)).toFixed(0)}`,
    `장면 ${[0.5, 0.95, 0.99, 1].map((s) => at(frames, s).toFixed(1)).join(' / ')}`,
    `늦음 ${(100 * late).toFixed(1)}%`,
    `계산 ${mean(scripts).toFixed(1)}, 느린 5% ${at(scripts, 0.95).toFixed(1)}`,
    `그래픽 ${card === null ? '모름' : card.toFixed(1)}`,
    `괴이 ${monsters[0]}→${monsters[1]}`,
    ...(ticks < wanted * 0.97 ? [`게임이 ${((100 * ticks) / wanted).toFixed(0)}% 속도로 감`] : []),
    ...(plain ? ['단순한 화면으로 대신함'] : []),
  ];
  return `${battle}: ${parts.join(' · ')}`;
}
