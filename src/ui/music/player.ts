/**
 * Plays the piece that fits the situation: every layer is a loop of its own that comes and goes, and all of them run by
 * one clock, so that a beat that comes back is in time with what sounds. What is not heard does not run.
 */
import { apart, PIECES, SOURCES, WIDE, type Source, type SourceId } from './pieces';
import { Follower, type Facts, type Situation } from './situation';
import { weave } from './voices';

/** A long pause: after so many real seconds the music goes down to this much of itself, in so many seconds [Claude, for testing]. */
export const REST = { after: 20, to: 0.25, in: 6 };
/** The music steps back: how far under the siren, and for how long and how far when something is heard that the player needs. [Claude, for testing] */
export const YIELD = { siren: 0.4, cue: 0.45, seconds: 0.9, down: 0.12, up: 1.5, fire: { to: 0.4, seconds: 0.7, down: 0.5 } };
/** Nothing above this passes of what is made in code: loops of few samples leave a trace of themselves up there, and the music stays dark. */
const TOP = 5200;
/** How far to the side the two of a wide layer sound. */
const SIDE = 0.65;

/** How loud each source is to be, and how fast it changes. While the music holds back there is nothing. */
export function mix(situation: Situation, holding: boolean, driving: boolean, plain = false): Partial<Record<SourceId, number>> {
  const out: Partial<Record<SourceId, number>> = {};
  if (!holding) for (const l of PIECES[situation].layers) if (!l.drives || driving) out[l.source] = l.level * (plain ? 1 : PIECES[situation].all);
  return out;
}

/** A layer can stop after so many times the seconds it takes to go. */
const GONE = 2.5;

interface Voice {
  gain: GainNode;
  playing: AudioBufferSourceNode[];
  level: number;
  /** Audio time at which it has died away and can stop. */
  ends: number;
}

export class Music {
  readonly follower = new Follower();
  /** What each source took to make, in milliseconds, for the measurements. */
  readonly made = new Map<SourceId, number>();
  private audio: BaseAudioContext | null = null;
  private bus: GainNode | null = null;
  /** Before the bus: what the voices made in code pass through. A file goes straight to the bus, as it was made. */
  private dull: BiquadFilterNode | null = null;
  /** After the bus: how far the music steps back for what the player needs to hear. */
  private front: GainNode | null = null;
  private back = 1;
  /** Seconds for which it still makes way, and whether the siren sounds. */
  private way = 0;
  private fire = 0;
  siren = false;
  private epoch = 0;
  private readonly buffers = new Map<SourceId, AudioBuffer>();
  private readonly voices = new Map<SourceId, Voice>();
  /** What the voices were last set for. */
  private set = '';
  private still = 0;
  private resting = false;
  private driving = false;
  /** The layers are being made, or done. */
  making = false;
  /** The player hears no music: nothing is made and nothing runs. */
  off = false;
  /** Without what is done for small loudspeakers. */
  plain = false;

  /** After the player's first click. */
  start(audio: BaseAudioContext, out: AudioNode): void {
    if (this.audio) return;
    this.audio = audio;
    this.epoch = audio.currentTime;
    this.bus = audio.createGain();
    this.front = audio.createGain();
    this.bus.connect(this.front).connect(out);
    this.dull = audio.createBiquadFilter();
    this.dull.type = 'lowpass';
    this.dull.frequency.value = TOP;
    this.dull.connect(this.bus);
  }

  /** A wall falls, an otter goes down: nothing in the music may hide it [ops 2026-12-26]. */
  makeWay(): void {
    this.way = YIELD.seconds;
  }

  /** Shots are heard: the music goes under them for as long as they last. */
  underFire(): void {
    this.fire = YIELD.fire.seconds;
  }

  /** Makes the layers one after another, those of the moment first and then those that must not be late. */
  private async make(): Promise<void> {
    const rest = new Set(Object.keys(SOURCES) as SourceId[]);
    while (rest.size > 0) {
      const wanted = [this.follower.situation, 'before', 'raid', 'dark', 'chase', 'quiet'] as const;
      const id = wanted.flatMap((s) => PIECES[s].layers.map((l) => l.source)).find((s) => rest.has(s)) ?? [...rest][0];
      if (!id) return;
      rest.delete(id);
      const began = performance.now();
      try {
        this.buffers.set(id, await this.load(SOURCES[id]));
      } catch (e) {
        // One layer less; the game goes on.
        console.error(`music: ${id}`, e);
        continue;
      }
      this.made.set(id, performance.now() - began);
      this.set = '';
    }
  }

  private async load(source: Source): Promise<AudioBuffer> {
    if ('voice' in source) return weave(source.voice, source.seconds, source.rate);
    const bytes = await (await fetch(source.file)).arrayBuffer();
    if (!this.audio) throw new Error('no sound yet');
    return this.audio.decodeAudioData(bytes);
  }

  /** Called on every frame; `real` = seconds since the last one. */
  follow(facts: Facts, driving: boolean, paused: boolean, real: number): void {
    const { follower, audio, bus, front } = this;
    const was = follower.situation;
    follower.follow(facts, real);
    this.driving = driving;
    this.still = paused && facts.started ? this.still + real : 0;
    this.way = Math.max(0, this.way - real);
    this.fire = Math.max(0, this.fire - real);
    if (!audio || !bus || !front) return;
    if (!this.making && !this.off) {
      this.making = true;
      void this.make();
    }
    const now = audio.currentTime;
    const resting = this.still > REST.after;
    if (resting !== this.resting) {
      this.resting = resting;
      ease(bus.gain, resting ? REST.to : 1, now, resting ? REST.in : 1.5);
    }
    const back = Math.min(this.siren ? YIELD.siren : 1, this.way > 0 ? YIELD.cue : 1, this.fire > 0 && !this.plain ? YIELD.fire.to : 1);
    if (back !== this.back) {
      ease(front.gain, back, now, back > this.back ? YIELD.up : back === YIELD.fire.to ? YIELD.fire.down : YIELD.down);
      this.back = back;
    }
    const holding = follower.hold > 0;
    const set = `${follower.situation} ${holding} ${driving} ${this.off}`;
    if (set !== this.set || was !== follower.situation) {
      this.set = set;
      this.turn(audio, now, holding);
    }
    for (const v of this.voices.values()) if (v.playing.length > 0 && now > v.ends) this.stop(v);
  }

  private turn(audio: BaseAudioContext, now: number, holding: boolean): void {
    const { situation } = this.follower;
    const piece = PIECES[situation];
    const levels = this.off ? {} : mix(situation, holding, this.driving, this.plain);
    for (const id of Object.keys(SOURCES) as SourceId[]) {
      const level = levels[id] ?? 0;
      const buffer = this.buffers.get(id);
      let v = this.voices.get(id);
      // One that still dies away slowly goes sooner when the piece that comes now asks for it.
      const lingers = v !== undefined && level === 0 && v.playing.length > 0 && v.ends > now + piece.out * GONE;
      if (!buffer || (level === (v?.level ?? 0) && !lingers)) continue;
      if (!v) {
        const gain = audio.createGain();
        gain.gain.value = 0;
        const way = 'voice' in (SOURCES[id] as Source) ? this.dull : this.bus;
        if (way) gain.connect(way);
        this.voices.set(id, (v = { gain, playing: [], level: 0, ends: 0 }));
      }
      if (level > 0 && v.playing.length === 0) this.run(audio, v, id, buffer, now);
      const seconds = level > 0 ? piece.in : piece.out;
      ease(v.gain.gain, level, now, seconds);
      v.level = level;
      v.ends = level > 0 ? Number.POSITIVE_INFINITY : now + seconds * GONE;
    }
  }

  private run(audio: BaseAudioContext, v: Voice, id: SourceId, buffer: AudioBuffer, now: number): void {
    for (const side of WIDE.has(id) && 'voice' in (SOURCES[id] as Source) ? [-1, 1] : [0]) {
      const s = audio.createBufferSource();
      s.buffer = buffer;
      s.loop = true;
      if (side === 0) s.connect(v.gain);
      else {
        const pan = audio.createStereoPanner();
        pan.pan.value = side * SIDE;
        s.connect(pan).connect(v.gain);
      }
      s.start(now, (now - this.epoch + (side > 0 ? apart(buffer.duration, id) : 0)) % buffer.duration);
      v.playing.push(s);
    }
  }

  private stop(v: Voice): void {
    for (const s of v.playing) {
      s.stop();
      s.disconnect();
    }
    v.playing = [];
  }

  /** For the listening page and the checks: every layer is made. */
  get ready(): boolean {
    return this.buffers.size === Object.keys(SOURCES).length;
  }
  /** Bytes that the finished layers take. */
  get bytes(): number {
    return [...this.buffers.values()].reduce((sum, b) => sum + b.length * b.numberOfChannels * 4, 0);
  }
  /** The sources that sound now, and how loud. */
  sounding(): Partial<Record<SourceId, number>> {
    return Object.fromEntries([...this.voices].filter(([, v]) => v.playing.length > 0).map(([id, v]) => [id, v.gain.gain.value]));
  }
}

/** Leads a level to a new one from wherever it is: after `seconds` it is there but for a twentieth. */
export function ease(param: AudioParam, to: number, now: number, seconds: number): void {
  param.cancelScheduledValues(now);
  param.setTargetAtTime(to, now, seconds / 3);
}
