/**
 * The soft ceiling at the very end of all sound: what would go past the limit and crackle is bent down below it. What it
 * adds is a correction beside the straight way, and that is exactly nothing below the knee: everything quieter passes
 * sample for sample as it was, and nothing comes later. [ops 2026-12-26; the numbers Claude, for testing]
 */
export const CEILING = { knee: 0.8, top: 0.98 };
/** The loudest that is thought of, and points of the curve in one unit of loudness. */
const REACH = 8;
const FINE = 1280;

/** What is added to a sample of this height. */
export function correction(x: number): number {
  const { knee, top } = CEILING;
  const over = Math.abs(x) - knee;
  if (over <= 0) return 0;
  return Math.sign(x) * (knee + (top - knee) * Math.tanh(over / (top - knee)) - Math.abs(x));
}

/** The way out: whatever is connected to it goes to `out` under the ceiling. */
export function ceiling(audio: BaseAudioContext, out: AudioNode): AudioNode {
  const input = audio.createGain();
  input.connect(out);
  const small = audio.createGain();
  small.gain.value = 1 / REACH;
  const shaper = audio.createWaveShaper();
  shaper.curve = Float32Array.from({ length: 2 * REACH * FINE + 1 }, (_, i) => correction(i / FINE - REACH));
  input.connect(small).connect(shaper).connect(out);
  return input;
}
