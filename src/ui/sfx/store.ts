/** Makes the recordings of the effects, a few at a time and those first that are heard first, and keeps them. */
import { Bench } from './bench';
import { MIDDLE, overtones } from './middle';
import { EFFECTS, RUNNING, type Effect, type EffectId, type Rank, type RunningId } from './table';
import { VOICES, type EffectVoice, type Recipe } from './voices';

/** Samples a second: nothing in this world is bright enough to need more. */
export const RATE = 32000;
/** No recording goes higher than this, however loud it is meant to be: from the knee on it is pressed, as steel under a blow is. */
const PEAK = 0.95;
const KNEE = 0.5;
/** The most that is pressed: so many times too high. */
const PRESS = 2.5;
/** Decibels that a sound may lose on a small loudspeaker, and the most that its overtones are raised for it. */
const MAY_LOSE = 6;
/** The quiet ones are brought nearer to the loudest. */
const EVEN = { top: 0.4, by: 0.3 };
const MOST = 6;
/** Seconds in which the end of a running voice passes into its beginning. */
export const SEAM = 0.12;
/** The window over which loudness is taken, and below what the ear counts less, in hertz. */
const WINDOW = 0.05;
const DEEP = 130;

/** The loudest twentieth of a second, the deep counted less; and the highest sample. */
export function loudness(data: Float32Array, rate: number, deep = DEEP): { loud: number; peak: number } {
  const n = Math.max(1, Math.round(rate * WINDOW));
  const part = 1 - Math.exp((-2 * Math.PI * deep) / rate);
  let low = 0;
  let lower = 0;
  let sum = 0;
  let most = 0;
  let peak = 0;
  for (let i = 0, count = 0; i < data.length; i++) {
    const x = data[i] ?? 0;
    low += (x - low) * part;
    lower += (x - low - lower) * part;
    sum += (x - low - lower) ** 2;
    peak = Math.max(peak, Math.abs(x));
    if (++count === n || i === data.length - 1) {
      most = Math.max(most, sum / n);
      sum = count = 0;
    }
  }
  return { loud: Math.sqrt(most), peak };
}

export type StoreId = EffectId | RunningId;

export class Store {
  /** What each took to make, in milliseconds. */
  readonly made = new Map<StoreId, number>();
  private readonly takes = new Map<StoreId, AudioBuffer[]>();
  private readonly kit = new Map<string, AudioBuffer>();
  private readonly rest: StoreId[];
  private making = 0;
  /** How much of the middle is added for small loudspeakers (0 = none): a sound may lose so many decibels without its deep, no more. */
  middle = 1;

  constructor() {
    const order = (id: EffectId): number => ['hand', 'signal', 'down', 'break', 'weapon', 'work'].indexOf(EFFECTS[id].rank);
    const singles = (Object.keys(EFFECTS) as EffectId[]).sort((a, b) => order(a) - order(b));
    const at = singles.findIndex((id) => EFFECTS[id].rank === 'work');
    this.rest = [...singles.slice(0, at), ...(Object.keys(RUNNING) as RunningId[]), ...singles.slice(at)];
  }

  get(id: StoreId): readonly AudioBuffer[] {
    return this.takes.get(id) ?? [];
  }
  get ready(): boolean {
    return this.rest.length === 0 && this.making === 0;
  }
  /** Some of this rank are still to be made. */
  waits(rank: Rank): boolean {
    return this.rest.some((id) => id in EFFECTS && EFFECTS[id as EffectId].rank === rank);
  }
  get bytes(): number {
    return [...this.takes.values()].flat().reduce((sum, b) => sum + b.length * 4, 0);
  }

  /** It is wanted now: it is made next. */
  hurry(id: StoreId): void {
    const at = this.rest.indexOf(id);
    if (at > 0) this.rest.unshift(...this.rest.splice(at, 1));
  }

  /** Makes everything; `made` is told when one is done with. */
  async make(audio: BaseAudioContext, made: (id: StoreId) => void): Promise<void> {
    for (;;) {
      const id = this.rest.shift();
      if (!id) return;
      const began = performance.now();
      this.making++;
      try {
        this.takes.set(id, await this.record(audio, id));
        this.made.set(id, performance.now() - began);
      } catch (e) {
        // One effect less; the game goes on.
        console.error(`sound: ${id}`, e);
      }
      this.making--;
      made(id);
      // The page draws its pictures in between.
      await new Promise((go) => setTimeout(go, 0));
    }
  }

  private async record(audio: BaseAudioContext, id: StoreId): Promise<AudioBuffer[]> {
    if (id in RUNNING) {
      const { voice, seconds, loud } = RUNNING[id as RunningId];
      return [round(this.level(await this.take(voice, 0, seconds + SEAM), loud), seconds)];
    }
    const { from, seconds, loud: asked, rank } = EFFECTS[id as EffectId] as Effect;
    // The work of a quiet day stays in the background.
    const loud = this.middle > 0 && rank !== 'work' ? EVEN.top * (asked / EVEN.top) ** (1 - EVEN.by * this.middle) : asked;
    if ('file' in from) {
      const bytes = await (await fetch(from.file)).arrayBuffer();
      return [this.level(await audio.decodeAudioData(bytes), loud)];
    }
    const out: AudioBuffer[] = [];
    for (let i = 0; i < from.takes; i++) out.push(this.level(await this.take(from.voice, i, seconds), loud));
    return out;
  }

  /** One recording of a voice as it comes from the bench. */
  take(voice: EffectVoice, take: number, seconds: number): Promise<AudioBuffer> {
    return this.write(VOICES[voice], take, seconds, voice.length * 104729 + voice.charCodeAt(0));
  }
  /** What a recipe sounds like, written down. */
  write(recipe: Recipe, take: number, seconds: number, seed = 1): Promise<AudioBuffer> {
    const n = Math.ceil(seconds * RATE);
    // The sound itself on the first channel, the overtones of its deep on the second.
    const audio = new OfflineAudioContext(this.middle > 0 ? 2 : 1, n, RATE);
    const both = audio.createChannelMerger(2);
    both.connect(audio.destination);
    const out = audio.createGain();
    out.connect(both, 0, 0);
    if (this.middle > 0) {
      const more = audio.createGain();
      more.connect(both, 0, 1);
      overtones(audio, out, more, 1.5);
    }
    recipe(new Bench(audio, (take + 1) * 7919 + seed, this.kit, out), take);
    return audio.startRendering().then((b) => (this.middle > 0 ? this.fill(b) : b));
  }

  /** Other recordings in place of what the table says: for the listening board. */
  put(id: StoreId, buffers: readonly AudioBuffer[]): void {
    const { loud, seconds } = id in RUNNING ? RUNNING[id as RunningId] : EFFECTS[id as EffectId];
    this.takes.set(id, buffers.map((b) => (id in RUNNING ? round(this.level(b, loud), seconds) : this.level(b, loud))));
  }

  /** Adds as much of the overtones as the sound needs to be heard without its deep. */
  private fill(buffer: AudioBuffer): AudioBuffer {
    const own = buffer.getChannelData(0);
    const more = buffer.getChannelData(1);
    const all = loudness(own, RATE, 40).loud;
    const small = loudness(own, RATE, MIDDLE.from).loud;
    const extra = loudness(more, RATE, MIDDLE.from).loud;
    const want = all * 10 ** (-MAY_LOSE / this.middle / 20);
    const k = extra > 0 ? Math.min(MOST, Math.sqrt(Math.max(0, want ** 2 - small ** 2)) / extra) : 0;
    const out = new AudioBuffer({ length: own.length, sampleRate: RATE });
    const data = out.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (own[i] ?? 0) + k * (more[i] ?? 0);
    return out;
  }

  private level(buffer: AudioBuffer, want: number): AudioBuffer {
    const data = buffer.getChannelData(0);
    const { loud, peak } = loudness(data, buffer.sampleRate);
    if (loud === 0) return buffer;
    const k = Math.min(want / loud, (PRESS * PEAK) / peak);
    const under = (x: number): number => (Math.abs(x) <= KNEE ? x : Math.sign(x) * (KNEE + (PEAK - KNEE) * Math.tanh((Math.abs(x) - KNEE) / (PEAK - KNEE))));
    // The last hundredth of a second goes out, so that nothing ends in a click.
    const fade = buffer.sampleRate / 100;
    for (let i = 0; i < data.length; i++) data[i] = under((data[i] ?? 0) * k) * Math.min(1, (data.length - 1 - i) / fade);
    return buffer;
  }
}

/** A loop without a seam: what runs over the end is laid under the beginning. */
function round(buffer: AudioBuffer, seconds: number): AudioBuffer {
  const n = Math.round(seconds * buffer.sampleRate);
  const from = buffer.getChannelData(0);
  const out = new AudioBuffer({ length: n, sampleRate: buffer.sampleRate });
  const data = out.getChannelData(0);
  const seam = Math.min(from.length - n, Math.round((SEAM - 0.012) * buffer.sampleRate));
  for (let i = 0; i < n; i++) {
    const k = Math.min(1, i / seam);
    data[i] = (from[i] ?? 0) * Math.sqrt(k) + (i < seam ? (from[n + i] ?? 0) * Math.sqrt(1 - k) : 0);
  }
  return out;
}
