/**
 * The bench on which the effects are made, before they are ever heard: each is worked out once, away from the page's own
 * work, into a short recording, and only played from then on. One world: matt steel, relays, hydraulics, stone, sand,
 * air. So there is no plain tone here that stands by itself: noise through filters, steel that is struck and rings
 * unevenly and shortly, and a low body under it.
 */

/** Uneven tones of a thick plate, a hollow box, a bar and a loose chain. */
export const METAL = {
  plate: [1, 1.52, 2.13, 2.78, 3.61, 4.73],
  box: [1, 1.31, 1.79, 2.44, 2.97, 3.9],
  bar: [1, 2.71, 5.15, 8.43],
  link: [1, 1.44, 2.2, 3.08, 4.4, 6.1],
} as const;

/** The low body against all else: enough to be felt, never so much that small speakers have nothing left to play. */
const WEIGHT = 0.42;
/** Below this no loudspeaker of a player gives anything back, and it would only take room from the rest. */
const FLOOR = 38;

export interface Blow {
  /** Loudness of its first moment, seconds until it is a thousandth of that, seconds in which it comes. */
  k: number;
  long: number;
  soft?: number;
}

export class Bench {
  readonly out: GainNode;
  private seed: number;
  private readonly air: AudioBuffer;
  private readonly rooms = new Map<string, AudioNode>();

  /** `kit` = what all benches share: the air and the rooms are worked out once. */
  constructor(readonly audio: OfflineAudioContext, seed: number, private readonly kit: Map<string, AudioBuffer> = new Map(), to: AudioNode = audio.destination) {
    this.seed = 1;
    this.out = audio.createGain();
    this.out.connect(this.filter('highpass', FLOOR, 0.7, to));
    this.air = this.kept('air', 1.7, () => this.chance() * 2 - 1);
    this.seed = seed;
  }

  private kept(name: string, seconds: number, sample: (t: number) => number): AudioBuffer {
    const { audio, kit } = this;
    const there = kit.get(name);
    if (there) return there;
    const buffer = audio.createBuffer(1, Math.round(seconds * audio.sampleRate), audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = sample(i / audio.sampleRate);
    kit.set(name, buffer);
    return buffer;
  }

  /** The same numbers every time: an effect is the same on every computer. */
  chance(): number {
    this.seed = (this.seed + 0x6d2b79f5) | 0;
    let t = Math.imul(this.seed ^ (this.seed >>> 15), 1 | this.seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  between(a: number, b: number): number {
    return a + (b - a) * this.chance();
  }
  /** About `x`, by `part` of it more or less. */
  about(x: number, part = 0.06): number {
    return x * (1 + (this.chance() * 2 - 1) * part);
  }

  gain(k: number, to: AudioNode = this.out): GainNode {
    const g = this.audio.createGain();
    g.gain.value = k;
    g.connect(to);
    return g;
  }
  filter(type: BiquadFilterType, f: number, q: number, to: AudioNode = this.out): BiquadFilterNode {
    const n = this.audio.createBiquadFilter();
    n.type = type;
    n.frequency.value = Math.min(f, this.audio.sampleRate * 0.47);
    n.Q.value = q;
    n.connect(to);
    return n;
  }

  /** The course of a blow: it is there at once or comes softly, and dies away. */
  private course(at: number, { k, long, soft = 0.0015 }: Blow, to: AudioNode): GainNode {
    const g = this.audio.createGain();
    g.gain.setValueAtTime(0, 0);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(k, at + soft);
    g.gain.setTargetAtTime(0, at + soft, long / 6.9);
    g.connect(to);
    return g;
  }

  /** By how much noise in this band has to be raised, so that a narrow band is as strong as a wide one. */
  private even(type: BiquadFilterType, f: number, q: number): number {
    const most = this.audio.sampleRate / 2;
    const wide = type === 'bandpass' ? (1.57 * f) / q : type === 'lowpass' ? 1.1 * f : most - f;
    return 0.6 / Math.sqrt(Math.max(20, Math.min(most, wide)) / most);
  }

  private noise(at: number, long: number): AudioBufferSourceNode {
    const n = this.audio.createBufferSource();
    n.buffer = this.air;
    n.loop = true;
    n.start(at, this.between(0, 1.6));
    n.stop(at + long);
    return n;
  }

  /** Noise in a band that may move on to `into` while it dies away. */
  puff(at: number, type: BiquadFilterType, f: number, q: number, blow: Blow, to: AudioNode = this.out, into = f): void {
    const band = this.filter(type, f, q, this.course(at, { ...blow, k: blow.k * this.even(type, Math.sqrt(f * into), q) }, to));
    if (into !== f) {
      band.frequency.setValueAtTime(f, at);
      band.frequency.exponentialRampToValueAtTime(into, at + blow.long);
    }
    this.noise(at, (blow.soft ?? 0) + blow.long * 1.2 + 0.02).connect(band);
  }

  /** Noise that lasts: it comes in `up`, stays, and goes in `down`. */
  wash(at: number, long: number, type: BiquadFilterType, f: number, q: number, k: number, up: number, down: number, to: AudioNode = this.out, into = f): void {
    const g = this.gain(0, to);
    const high = k * this.even(type, Math.sqrt(f * into), q);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(high, at + up);
    g.gain.setValueAtTime(high, Math.max(at + up, at + long - down));
    g.gain.linearRampToValueAtTime(0, at + long);
    const band = this.filter(type, f, q, g);
    if (into !== f) {
      band.frequency.setValueAtTime(f, at);
      band.frequency.exponentialRampToValueAtTime(into, at + long);
    }
    this.noise(at, long + 0.02).connect(band);
  }

  /** The low body of a blow: weight that gives way, never a tone that stands. */
  body(at: number, from: number, to: number, blow: Blow, out: AudioNode = this.out): void {
    const o = this.audio.createOscillator();
    o.frequency.setValueAtTime(from, at);
    o.frequency.setTargetAtTime(to, at, blow.long / 9);
    o.connect(this.course(at, { soft: 0.003, ...blow, k: blow.k * WEIGHT }, out));
    o.start(at);
    o.stop(at + (blow.soft ?? 0) + blow.long * 1.2);
  }

  /** Steel struck by something `hard` (0 = wood, 1 = steel): the blow itself goes through the uneven resonances of the thing. */
  steel(at: number, f: number, of: readonly number[], blow: Blow, hard = 0.5, out: AudioNode = this.out): void {
    const { audio } = this;
    const rate = audio.sampleRate;
    const width = 0.0024 - 0.0021 * hard;
    const n = Math.max(3, Math.round(width * rate));
    const push = audio.createBuffer(1, n, rate);
    const data = push.getChannelData(0);
    let area = 0;
    // A push with a little grit in it.
    for (let i = 0; i < n; i++) {
      data[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / n) + 0.25 * hard * (this.chance() - 0.5);
      area += (data[i] ?? 0) / rate;
    }
    const s = audio.createBufferSource();
    s.buffer = push;
    of.forEach((r, i) => {
      const at0 = this.about(f * r, 0.012);
      if (at0 > rate * 0.45) return;
      const w = 2 * Math.PI * at0;
      const long = blow.long / (1 + 0.4 * i);
      const q = Math.max(0.8, (w * long) / 13.8);
      const loud = (blow.k * (i === 0 ? 0.6 : this.between(0.5, 1)) * q) / (w * area) / (1 + 0.12 * i);
      s.connect(this.gain(loud, this.filter('bandpass', at0, q, out)));
    });
    s.start(at);
  }

  /** Small hard things that fall about: sand, splinters, stone. `f` = from a deep to a high one. */
  crumbs(at: number, long: number, count: number, f: readonly [number, number], k: number, to: AudioNode = this.out): void {
    for (let i = 0; i < count; i++) {
      // Most of them early.
      const t = at + long * this.chance() ** 1.7;
      this.puff(t, 'bandpass', this.between(f[0], f[1]), 1.6, { k: k * this.between(0.25, 1), long: this.between(0.012, 0.05) }, to);
    }
  }

  /** Something small and hard, dry: steel that ticks, a case that lands, a pawl. Never a tone, least of all several in a row [director 2026-12-26: a modem]. */
  tick(at: number, f: number, k: number, to: AudioNode = this.out): void {
    this.puff(at, 'bandpass', f, 0.6, { k, long: this.between(0.004, 0.009), soft: 0.0004 }, to);
  }

  /** Overdriven: everything that goes in presses against everything else, as in the blow of a gun. */
  press(drive: number, to: AudioNode = this.out): GainNode {
    const shaper = this.audio.createWaveShaper();
    shaper.curve = Float32Array.from({ length: 2049 }, (_, i) => Math.tanh(drive * (i / 1024 - 1) + 0.12) - Math.tanh(0.12));
    shaper.connect(this.filter('highpass', 30, 0.5, to));
    const g = this.audio.createGain();
    g.connect(shaper);
    return g;
  }

  /** What the place gives back: the hull (short, of steel), the plain (one late dull roll) or a hall (long). */
  room(kind: 'hull' | 'plain' | 'hall'): AudioNode {
    const there = this.rooms.get(kind);
    if (there) return there;
    const { audio } = this;
    const { long, low, high, wait, k } = { hull: { long: 0.32, low: 180, high: 2600, wait: 0.004, k: 0.5 }, plain: { long: 1.5, low: 70, high: 900, wait: 0.05, k: 0.7 }, hall: { long: 2.6, low: 60, high: 1500, wait: 0.02, k: 0.7 } }[kind];
    const echo = audio.createConvolver();
    echo.buffer = this.kept(kind, long, (t) => (t < wait ? 0 : (this.chance() * 2 - 1) * Math.min(1, (t - wait) / 0.012) * Math.exp((-6.9 * t) / long)));
    echo.connect(this.filter('highpass', low, 0.5, this.filter('lowpass', high, 0.4, this.gain(k))));
    this.rooms.set(kind, echo);
    return echo;
  }

  /** Into the thing itself and, by `share`, into the place around it. */
  both(kind: 'hull' | 'plain' | 'hall', share: number): GainNode {
    const g = this.gain(1);
    g.connect(this.gain(share, this.room(kind)));
    return g;
  }

  /** The gear of a pipe under pressure: noise that a valve lets through, uneven. */
  hydraulic(at: number, long: number, k: number, to: AudioNode = this.out): void {
    this.wash(at, long, 'bandpass', 420, 1.4, k * 1.1, 0.12, 0.25, to, 290);
    this.wash(at, long, 'bandpass', 1500, 0.9, k * 0.3, 0.05, 0.3, to, 1050);
    this.wash(at, long, 'lowpass', 130, 0.8, k * 1.2, 0.2, 0.2, to);
    // The pump under it: strokes, a little uneven.
    for (let t = 0.1; t < long - 0.15; t += this.about(0.17, 0.08)) this.puff(at + t, 'lowpass', 330, 0.9, { k: k * 1.7, long: 0.12, soft: 0.03 }, to);
  }

  /** Chain that runs over a wheel: links, close to each other, none like the one before. */
  chain(at: number, long: number, every: number, k: number, to: AudioNode = this.out): void {
    for (let t = 0; t < long; t += every * this.between(0.8, 1.25)) {
      const strong = k * this.between(0.4, 1);
      this.steel(at + t, this.about(390, 0.14), METAL.link, { k: strong * 0.6, long: 0.09 }, 0.55, to);
      this.puff(at + t, 'lowpass', 600, 0.7, { k: strong * 0.7, long: 0.05 }, to);
    }
  }
}
