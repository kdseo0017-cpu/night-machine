/**
 * The stand-in layers, made in code [Claude, for testing]. Each is worked out once, away from the page's own work, into
 * a loop that is then only played. What drones is not an oscillator left running but air: noise through narrow
 * resonances, which never sounds twice the same, in a large room of steel. Struck things are sums of the uneven tones
 * of plates and bars.
 *
 * Everything in a voice comes round after exactly one loop (tones, slow movements, noise, blows), and it runs for a while
 * before the loop is cut out of it: so the end runs into the beginning without a seam.
 */
import { BAR, BEAT, ROOT, type VoiceId } from './pieces';

/** Seconds that run before the loop is cut out: longer than the room rings. */
const LEAD = 9;
/** Loudness every voice is brought to (root mean square), and the highest peak it may have. */
const LOUD = 0.12;
const PEAK = 0.7;
/** Milliseconds of the page's own time that are taken in one go. */
const SLICE = 1.5;

/** Does `each` for 0 to `n`, and lets the page draw its pictures in between. */
async function sliced(n: number, each: (i: number) => void): Promise<void> {
  let until = performance.now() + SLICE;
  for (let i = 0; i < n; i++) {
    each(i);
    if (i % 1024 === 0 && performance.now() > until) {
      await new Promise((go) => setTimeout(go, 12));
      until = performance.now() + SLICE;
    }
  }
}

/** What a voice is made with. */
class Loom {
  readonly out: GainNode;
  readonly room: GainNode;
  private readonly noises = new Map<string, AudioBuffer>();
  private seed: number;

  constructor(readonly audio: OfflineAudioContext, readonly seconds: number, seed: number) {
    this.seed = seed;
    this.out = audio.createGain();
    this.out.connect(audio.destination);
    this.room = audio.createGain();
  }

  /** The long work before a voice can be set up, in slices: the game runs meanwhile. */
  async prepare(): Promise<void> {
    const echo = this.audio.createConvolver();
    echo.buffer = await this.hall(5.5);
    this.room.connect(echo).connect(this.out);
    for (const kind of ['white', 'brown'] as const) this.noises.set(kind, await this.air(kind));
  }

  /** The same numbers every time: a voice sounds the same on every computer. */
  chance(): number {
    this.seed = (this.seed + 0x6d2b79f5) | 0;
    let t = Math.imul(this.seed ^ (this.seed >>> 15), 1 | this.seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  between(a: number, b: number): number {
    return a + (b - a) * this.chance();
  }

  /** A large room: noise that dies away, its height sooner than its depth. */
  private async hall(long: number): Promise<AudioBuffer> {
    const { audio } = this;
    const rate = audio.sampleRate;
    const buffer = audio.createBuffer(1, Math.round(long * rate), rate);
    const data = buffer.getChannelData(0);
    let low = 0;
    let k = 0;
    await sliced(data.length, (i) => {
      const t = i / rate;
      // The first echo comes after a moment; the walls swallow what is high.
      if (i % 64 === 0) k = 1 - Math.exp((-2 * Math.PI * (300 + 2600 * Math.exp(-t * 1.6))) / rate);
      low += k * (this.chance() * 2 - 1 - low);
      data[i] = low * Math.min(1, t / 0.03) * Math.exp((-6.2 * t) / long);
    });
    return buffer;
  }

  /** Noise as long as the loop, white or falling toward the height. */
  private async air(kind: 'white' | 'brown'): Promise<AudioBuffer> {
    const { audio, seconds } = this;
    const n = Math.round(seconds * audio.sampleRate);
    const buffer = audio.createBuffer(1, n, audio.sampleRate);
    const data = buffer.getChannelData(0);
    await sliced(n, (i) => {
      data[i] = this.chance() * 2 - 1;
    });
    if (kind === 'white') return buffer;
    const k = 1 - Math.exp((-2 * Math.PI * 60) / audio.sampleRate);
    let low = 0;
    // It has run through the end once before it begins.
    for (let i = Math.max(0, n - 4096); i < n; i++) low += k * ((data[i] ?? 0) - low);
    await sliced(n, (i) => {
      low += k * ((data[i] ?? 0) - low);
      data[i] = low * 9;
    });
    return buffer;
  }

  /** The nearest pitch that comes round with the loop. */
  round(f: number): number {
    return Math.max(1, Math.round(f * this.seconds)) / this.seconds;
  }

  noise(kind: 'white' | 'brown', at = 0, from = this.between(0, this.seconds)): AudioBufferSourceNode {
    const source = this.audio.createBufferSource();
    source.buffer = this.noises.get(kind) ?? null;
    source.loop = true;
    source.start(at, from);
    return source;
  }

  gain(level: number, to: AudioNode | AudioParam): GainNode {
    const g = this.audio.createGain();
    g.gain.value = level;
    if (to instanceof AudioNode) g.connect(to);
    else g.connect(to);
    return g;
  }
  filter(type: BiquadFilterType, f: number, q: number, to: AudioNode): BiquadFilterNode {
    const n = this.audio.createBiquadFilter();
    n.type = type;
    n.frequency.value = f;
    n.Q.value = q;
    n.connect(to);
    return n;
  }
  tone(type: OscillatorType, f: number, to: AudioNode): OscillatorNode {
    const o = this.audio.createOscillator();
    o.type = type;
    o.frequency.value = this.round(f);
    o.connect(to);
    o.start();
    return o;
  }

  /** Moves a value slowly and unevenly by up to `depth` either way: three waves that come round with the loop. */
  sway(param: AudioParam, depth: number, rounds: readonly number[] = [1, 2, 3]): void {
    for (const n of rounds) {
      const o = this.audio.createOscillator();
      o.frequency.value = n / this.seconds;
      // An oscillator cannot begin in the middle of its wave, but it can have begun that much earlier or later.
      const d = this.audio.createDelay(this.seconds);
      d.delayTime.value = this.between(0, Math.min(this.seconds, LEAD * 0.8));
      o.connect(d).connect(this.gain(depth / rounds.length, param));
      o.start();
    }
  }

  /** Air that sounds in a pipe: noise through a narrow resonance, twice over, that swells and sinks by itself. `over` = its overtones. */
  pipe(f: number, level: number, narrow: number, to: AudioNode, moves = 0.6, over: readonly number[] = [1]): void {
    const g = this.gain(level, to);
    this.sway(g.gain, level * moves, [1, 2, 3]);
    over.forEach((k, i) => {
      const second = this.filter('bandpass', f * (i + 1), narrow, this.gain(k, g));
      const first = this.filter('bandpass', f * (i + 1) * this.between(0.998, 1.002), narrow, second);
      // The narrower, the less gets through.
      this.noise('white').connect(this.gain(Math.sqrt(narrow) * 2.2, first));
    });
  }

  /** Overdriven a little, as a heavy thing is that is close: small speakers, which know no depth, hear its overtones. */
  grit(drive: number, to: AudioNode): GainNode {
    const shaper = this.audio.createWaveShaper();
    // Bent to one side a little: even overtones as well.
    shaper.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(drive * (i / 512 - 1) + 0.25) - Math.tanh(0.25));
    shaper.connect(this.filter('highpass', 28, 0.5, to));
    const g = this.audio.createGain();
    g.connect(shaper);
    return g;
  }

  /** `at` = seconds into the loop. What rings on past its end is heard at its beginning. */
  times(at: number): number[] {
    const { seconds } = this;
    const t = ((at % seconds) + seconds) % seconds;
    return [t, t + seconds].filter((x) => x < seconds + LEAD);
  }

  /** Something struck: its uneven tones, each with its own length. `soft` = seconds in which it comes. */
  struck(at: number, f: number, level: number, long: number, soft: number, to: AudioNode, ratios: readonly number[] = PLATE): void {
    const parts = ratios.map((r, i) => ({ f: f * r * this.between(0.995, 1.005), k: (level * this.between(0.6, 1)) / (1 + 0.55 * i), long: long / (1 + 0.5 * i) }));
    for (const t of this.times(at)) {
      for (const p of parts) {
        const g = this.gain(0, to);
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(p.k, t + soft);
        g.gain.setTargetAtTime(0, t + soft, p.long / 5);
        const o = this.audio.createOscillator();
        o.frequency.value = p.f;
        o.connect(g);
        o.start(t);
        o.stop(t + soft + p.long * 1.6);
      }
    }
  }

  /** A blow of dull air: noise below `cut`. */
  puff(at: number, cut: number, level: number, long: number, to: AudioNode, soft = 0.006): void {
    // The same noise at the end of the loop and at its beginning.
    const from = this.between(0, this.seconds);
    for (const t of this.times(at)) {
      const g = this.gain(0, this.filter('lowpass', cut, 0.6, to));
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(level, t + soft);
      g.gain.setTargetAtTime(0, t + soft, long / 4);
      const n = this.noise('white', t, from);
      n.stop(t + soft + long * 2);
      n.connect(g);
    }
  }

  /** A deep thump: a tone that falls. */
  thump(at: number, from: number, to: number, level: number, long: number, out: AudioNode): void {
    for (const t of this.times(at)) {
      const g = this.gain(0, out);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(level, t + 0.012);
      g.gain.setTargetAtTime(0, t + 0.03, long / 4);
      const o = this.audio.createOscillator();
      o.frequency.setValueAtTime(from, t);
      o.frequency.setTargetAtTime(to, t, 0.045);
      o.connect(g);
      o.start(t);
      o.stop(t + long * 2);
    }
  }
}

/** Tones of a free steel plate and of a long bar, to their lowest. */
const PLATE = [1, 1.47, 2.09, 2.56, 3.39, 4.08, 5.21];
const BEAM = [1, 2.76, 5.4, 8.93];
/** Overtones of wide pipes. */
const FULL = [1, 0.4, 0.22, 0.1];

const VOICES: Record<VoiceId, (l: Loom) => void> = {
  /** The ground everything stands on: the root with its fifth, almost still. */
  floor(l) {
    const soft = l.filter('lowpass', 210, 0.5, l.out);
    l.sway(soft.frequency, 90, [1, 3]);
    for (const [r, k] of [[1, 0.5], [2, 0.3], [3, 0.16]] as const) {
      const g = l.gain(k, soft);
      l.sway(g.gain, k * 0.5, [1, 2, 5]);
      for (const beside of [0, 3]) l.tone(r === 1 ? 'triangle' : 'sawtooth', ROOT * r + beside / l.seconds, l.gain(0.5, g));
    }
    for (const [r, k] of [[1, 0.5], [2, 0.55], [3, 0.35], [4, 0.16]] as const) l.pipe(ROOT * r, k, 16, l.out);
    l.noise('brown').connect(l.filter('lowpass', 90, 0.5, l.gain(0.25, l.out)));
  },
  /** Wind over an empty plain, from far: two bands that wander and gust. */
  wind(l) {
    for (const [f, q, k, wanders] of [[260, 1.1, 0.8, 130], [540, 2.6, 0.42, 230], [1150, 4, 0.1, 420]] as const) {
      const g = l.gain(k, l.out);
      l.sway(g.gain, k * 0.95, [2, 3, 5, 7]);
      const band = l.filter('bandpass', f, q, g);
      l.sway(band.frequency, wanders, [1, 3, 4]);
      l.noise('white').connect(band);
    }
  },
  /** Steel that works in the cold, far off: a few heavy things give, long apart. */
  metal(l) {
    const far = l.filter('lowpass', 900, 0.5, l.room);
    for (const [at, f, k, long] of [[3, 71, 1, 7], [14.5, 118, 0.55, 5], [16.2, 104, 0.4, 5], [29, 63, 0.9, 8], [41, 141, 0.4, 4.5]] as const) {
      l.struck(at, f, k * 0.5, long, 0.09, far);
      l.puff(at, 240, k * 0.6, 0.5, far, 0.03);
    }
    // Between them a girder groans under its load.
    for (const [r, k] of [[2.98, 0.2], [4.21, 0.09]] as const) l.pipe(ROOT * r, k, 55, l.room, 1);
  },
  /** A cold open chord, breathed. */
  breath(l) {
    for (const [r, k] of [[2, 0.7], [3, 0.6], [4, 0.45], [4.8, 0.2], [9, 0.05]] as const) {
      l.pipe(ROOT * r, k * 0.35, 80, l.out, 0.95, FULL);
      l.pipe(ROOT * r, k, 80, l.room, 0.95, FULL);
    }
  },
  /** The same with a third that is warm. */
  warm(l) {
    for (const [r, k] of [[2, 0.7], [3, 0.6], [4, 0.5], [5, 0.36], [8, 0.1]] as const) {
      l.pipe(ROOT * r, k * 0.4, 75, l.out, 0.75, FULL);
      l.pipe(ROOT * r, k, 75, l.room, 0.75, FULL);
    }
  },
  /** Light on ice: thin air high up. */
  glass(l) {
    for (const [r, k] of [[12, 0.6], [16, 0.5], [18, 0.4], [20, 0.3], [24, 0.22]] as const) l.pipe(ROOT * r, k, 120, l.room, 1);
  },
  /** Tension: tones too close to each other, which press for four bars and let go. */
  strain(l) {
    const swell = l.gain(0.55, l.out);
    const wave = l.audio.createOscillator();
    wave.frequency.value = 1 / (4 * BAR);
    wave.connect(l.gain(-0.4, swell.gain));
    wave.start();
    for (const [r, k] of [[3, 0.5], [4, 0.5], [4.24, 0.42], [6, 0.24], [6.36, 0.18], [8.5, 0.08]] as const) {
      l.pipe(ROOT * r, k * 0.6, 70, swell, 0.5, FULL);
      l.pipe(ROOT * r, k, 70, l.gain(0.7, l.room), 0.5);
    }
    // The hull shudders under it, eight times a bar.
    const shake = l.gain(0.5, swell);
    const beat = l.audio.createOscillator();
    beat.frequency.value = 2 / BEAT;
    beat.connect(l.gain(0.5, shake.gain));
    beat.start();
    l.pipe(ROOT * 2, 0.8, 20, shake, 0.4);
  },
  /** The heart: two deep blows and a long wait. */
  heart(l) {
    const close = l.grit(4, l.out);
    for (let bar = 0; bar * BAR < l.seconds - 0.01; bar++) {
      const t = bar * BAR;
      const k = bar % 4 === 3 ? 0.85 : 1;
      l.thump(t, 98, 43, 0.95 * k, 0.6, close);
      l.puff(t, 260, 0.5 * k, 0.16, l.out);
      l.thump(t + 1.5 * BEAT, 84, 41, 0.6 * k, 0.5, close);
      l.puff(t + 1.5 * BEAT, 200, 0.28 * k, 0.14, l.out);
      l.puff(t, 180, 0.5 * k, 0.5, l.room, 0.02);
      if (bar % 4 === 3) l.thump(t + 3 * BEAT, 84, 41, 0.45, 0.45, close);
    }
  },
  /** The drive: pistons on the eighths, uneven as a machine is, with weight on some of them. */
  drive(l) {
    const weight = [1, 0.35, 0.55, 0.8, 0.4, 0.75, 0.5, 0.6];
    const body = l.grit(1.8, l.filter('lowpass', 620, 0.6, l.out));
    const eighths = Math.round(l.seconds / (BEAT / 2));
    for (let i = 0; i < eighths; i++) {
      const k = (weight[i % 8] ?? 0.5) * l.between(0.85, 1.1);
      const at = i * (BEAT / 2) + l.between(0, 0.008);
      const low = ROOT * (i % 32 >= 24 ? 2.4 : 2);
      l.struck(at, low, 0.55 * k, 0.42, 0.008, body, [0.5, 1, 1.5, 2, 3.02]);
      l.puff(at, 700, 0.34 * k, 0.09, l.out);
      // The steam goes after it.
      if (i % 4 === 2) l.puff(at + 0.05, 2400, 0.05 * k, 0.22, l.out, 0.03);
      l.puff(at, 300, 0.1 * k, 0.3, l.room);
    }
  },
  /** Heavy steel struck far down in the hull, seldom and never on the first beat alone. */
  anvil(l) {
    const dull = l.filter('lowpass', 1500, 0.5, l.out);
    const far = l.filter('lowpass', 1100, 0.5, l.room);
    const blows: readonly [bar: number, beat: number, f: number, k: number][] = [[0, 2, 154, 0.8], [2, 2, 154, 0.7], [3, 3.5, 121, 0.5], [4, 2, 154, 0.8], [6, 2, 137, 0.75], [7, 2.5, 121, 0.5], [7, 3.5, 121, 0.6], [8, 2, 154, 0.8], [10, 2, 154, 0.7], [11, 3.5, 103, 0.6], [12, 2, 154, 0.8], [14, 2, 137, 0.75], [15, 1.5, 121, 0.45], [15, 2.5, 103, 0.6], [15, 3.5, 92, 0.7]];
    for (const [bar, beat, f, k] of blows) {
      const at = bar * BAR + beat * BEAT;
      l.struck(at, f, 0.4 * k, 0.9, 0.004, dull);
      l.struck(at, f, 0.5 * k, 2.6, 0.01, far);
      l.puff(at, 900, 0.5 * k, 0.07, dull);
    }
  },
  /** A large slow engine under load: every stroke is a push of air, no two alike. */
  engine(l) {
    const strokes = 8;
    const every = 1 / l.round(strokes);
    const body = l.grit(2, l.filter('lowpass', 420, 0.6, l.out));
    // A stroke of its own for each of four cylinders.
    for (let i = 0; i * every < l.seconds - 1e-6; i++) {
      const k = [1, 0.72, 0.9, 0.66][i % 4] ?? 1;
      l.thump(i * every + l.between(0, 0.006), 74, 46, 0.42 * k * l.between(0.8, 1.15), 0.13, body);
      l.puff(i * every, 300, 0.55 * k * l.between(0.7, 1.2), 0.1, body, 0.012);
    }
    l.pipe(ROOT, 0.4, 14, l.out, 0.3);
    l.pipe(ROOT * 2, 0.45, 18, l.out, 0.3);
    l.pipe(ROOT * 3.02, 0.14, 24, l.out, 0.5);
  },
  /** The tracks: links that fall onto the ground one after another, heard through the hull. */
  tracks(l) {
    const hull = l.filter('lowpass', 850, 0.6, l.out);
    const every = 0.4;
    for (let i = 0; i * every < l.seconds - 1e-6; i++) {
      const at = i * every + l.between(0, 0.05);
      const k = l.between(0.45, 1);
      l.struck(at, l.between(170, 215), 0.16 * k, 0.24, 0.004, hull);
      l.puff(at, 520, 0.6 * k, 0.14, hull, 0.008);
      if (l.chance() < 0.3) l.struck(at + 0.13, l.between(300, 380), 0.06 * k, 0.16, 0.004, hull, BEAM);
    }
    // Ground that is crushed under them.
    const g = l.gain(0.5, l.out);
    l.sway(g.gain, 0.3, [3, 5, 8]);
    l.noise('brown').connect(l.filter('bandpass', 210, 0.7, g));
  },
  /** What is left in the dark: weight, far below. */
  rumble(l) {
    const g = l.gain(1, l.out);
    l.sway(g.gain, 0.7, [2, 3, 5]);
    l.noise('brown').connect(l.filter('lowpass', 120, 0.7, g));
    l.pipe(ROOT * 0.75, 0.6, 9, l.out);
    l.pipe(ROOT * 1.5, 0.6, 12, l.out, 0.9);
    l.pipe(ROOT * 2.12, 0.35, 30, l.room, 1);
  },
};

/** Works a voice out: one loop of it, at an even loudness. */
export async function weave(id: VoiceId, seconds: number, rate: number): Promise<AudioBuffer> {
  const n = Math.round(seconds * rate);
  const lead = Math.round(LEAD * rate);
  const audio = new OfflineAudioContext(1, n + lead, rate);
  const loom = new Loom(audio, seconds, [...id].reduce((s, c) => s * 31 + c.charCodeAt(0), 7));
  await loom.prepare();
  VOICES[id](loom);
  const whole = (await audio.startRendering()).getChannelData(0);
  const out = new AudioBuffer({ length: n, sampleRate: rate, numberOfChannels: 1 });
  const data = out.getChannelData(0);
  // What lies `lead` into the work is that far into the loop.
  for (let i = 0; i < n; i++) data[(i + lead) % n] = whole[i + lead] ?? 0;
  let sum = 0;
  let peak = 0;
  for (const x of data) {
    sum += x * x;
    peak = Math.max(peak, Math.abs(x));
  }
  const k = Math.min(LOUD / Math.max(1e-9, Math.sqrt(sum / n)), PEAK / Math.max(1e-9, peak));
  for (let i = 0; i < n; i++) data[i] = (data[i] ?? 0) * k;
  return out;
}
