/**
 * All that is heard. Every effect is one entry of ./sfx/table and is made in code there (./sfx/voices): it is worked out
 * once after the player's first click and only played from then on. The music is in ./music.
 */
import { ceiling } from './ceiling';
import { ease, Music } from './music/player';
import { TIMES, type Facts } from './music/situation';
import type { Spot } from './session';
import { Store } from './sfx/store';
import { overtones } from './sfx/middle';
import { EFFECTS, RANKS, RUNNING, STEP_BACK, type Effect, type EffectId, type Rank, type Running, type RunningId } from './sfx/table';

export type SoundName = EffectId | SilentName;

/**
 * Places kept for sounds that are not made yet: they may be asked for and are not heard. The game has no magazines and
 * no cases that lie about so far; a shot already asks for the case that falls.
 */
export type SilentName = 'lastRounds' | 'emptyBreech' | 'reload' | 'caseFalls' | 'caseTrod';
const SILENT: ReadonlySet<string> = new Set<SilentName>(['lastRounds', 'emptyBreech', 'reload', 'caseFalls', 'caseTrod']);

/** How loud: all of it, the music and the effects, 0 to 1 each. */
export interface Volumes {
  volume: number;
  music: number;
  effects: number;
  muted: boolean;
}

/** The music at its loudest, before the player's volumes. [Claude, for testing] */
const TUNES = 1.2;
/**
 * What a slider at 0-1 lets through. It is straight as far as the loudness the director chose (0.7) and rises gently
 * beyond, so that a setting that was turned up in an older file, when all was far softer, does not blare.
 */
export const slide = (x: number): number => (x <= 0.7 ? x : 0.7 + (x - 0.7) * 0.47);
/** What the music gets for small loudspeakers: the middle raised, and overtones of the deep: how hard they are made and how loud. */
export const LIFT = { f: 700, q: 0.4, db: 4, drive: 3, over: 1 };
/** While the music holds back after a battle the hum sinks to this much of itself. [Claude, for testing] */
const HUSH = 0.3;
/**
 * The generator's hum: how loud, how much of that with the lever up and down, how far it sinks with the lever (hundredths
 * of a half tone), and how it falls away for a moment as the lamps go out. [Claude, for testing]
 */
const HUM = { loud: 1.2, up: 0.045, down: 0.105, sinks: -500, over: 0.1, dip: { to: 0.2, at: 0.25, back: 2.1 } };
/** Fast time: from this game speed on whatever is marked in the table thins out or falls silent; before it, time beyond the first speed thins a little. */
const FAST = { from: 6, gap: 3, k: 0.6, some: 1.6 };
/** Zoom, in tiles from top to bottom: closer than the first everything near is heard, beyond the second nothing of it. */
const NEAR = { from: 18, to: 34 };
/** The most recordings that play at once; beyond it no shot and no work is added. */
const CROWD = 28;
/** A lone shot is this much louder than its recording, and each gives way as more sound at once: many do not add up to a wall. */
const LONE = { more: 1.25, per: 14 };
/** Seconds after which a sound that could not be played at once is not worth it any more. */
const LATE: Record<Rank, number> = { down: 0.6, break: 0.6, signal: 0.6, hand: 0.6, weapon: 0, work: 0 };
/** The horn: which one, how often, and the seconds from one blast to the next. */
const HORNS = { alarm: { times: 3, every: 2.5 }, warning: { times: 2, every: 3.8 } } as const;
type HornId = keyof typeof HORNS;
/** What the pause holds still. */
const WORLD: readonly Rank[] = ['weapon', 'work'];

/** One voice for all weapons of a kind that fire now. */
interface Run {
  gain: GainNode;
  pan: StereoPannerNode;
  layers: { gain: GainNode; source: AudioBufferSourceNode; level: number }[];
  level: number;
  /** Audio time from which nothing of it is heard. */
  ends: number;
}

const within = (x: number): number => Math.max(0, Math.min(1, x));

export class Sound {
  readonly music = new Music();
  readonly store = new Store();
  private audio: BaseAudioContext | null = null;
  private live: AudioContext | null = null;
  /** There is no sound on this computer. */
  private dumb = false;
  /** The music's own way out. */
  private tunes: GainNode | null = null;
  /** What is heard in the quiet after a battle, until something else happens. */
  private embers: GainNode | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  /** One way out for each rank, so that what matters less can step back; and until when it does, how far. */
  private readonly ways = new Map<Rank, { gain: GainNode; to: number; until: number }>();
  /** What stands still with the game. */
  private world: GainNode | null = null;
  private held = false;
  private hum: { gain: GainNode; dip: GainNode; filter: BiquadFilterNode; parts: OscillatorNode[] } | null = null;
  private readonly runs = new Map<RunningId, Run>();
  /** The horn: blasts still to come, when the next one is due, and the gate that silences it. */
  private horn: { id: HornId; gate: GainNode; left: number; next: number; open: boolean } | null = null;
  /** What the hum was last set for. */
  private humAt = 0;
  private humShare = 0;
  /** When each was played of late, which recording of it was the last, and what plays now. */
  private readonly times = new Map<EffectId, number[]>();
  private readonly takes = new Map<EffectId, number>();
  private readonly playing = new Set<AudioBufferSourceNode>();
  /** How often each was heard, for the checks. */
  readonly heard = new Map<EffectId, number>();
  /** Asked for before it could sound. */
  private readonly wanted = new Map<EffectId, { until: number; at: Spot | undefined; power: number; seconds: number }>();
  /** The sound of the anchor, which ends when the anchor does something else. */
  private anchor: GainNode | null = null;
  private volumes: Volumes = { volume: 0.7, music: 0, effects: 1, muted: false };
  /** How fast the time runs that is seen: in slow motion a sound that has to end with the picture lasts longer. */
  pace = 1;
  /** How much of the middle is added for small loudspeakers: 0 = none, as it was; set before anything sounds. */
  middle = 1;
  /** The game speed. */
  speed = 1;
  /** Middle of the screen and half its width and height in tiles. */
  ear = { x: 0, y: 0, half: 20, high: 12 };

  /** Browsers allow sound only after the player's first click or key: before it nothing is asked of them, or they would complain. */
  start(): void {
    if (this.dumb) return;
    if (this.live) {
      if (!document.hidden && this.live.state !== 'running') this.wake(true);
      return;
    }
    // One click long ago is enough for a browser; `isActive` would be over after some seconds.
    if (navigator.userActivation?.hasBeenActive === false) return;
    try {
      this.live = new AudioContext();
      this.open(this.live);
    } catch (e) {
      // A computer or a browser without sound: the game goes on without it, and does not try again.
      this.dumb = true;
      this.live = this.audio = null;
      console.info('no sound:', e);
    }
  }

  private wake(on: boolean): void {
    // It may be refused, for want of a device or of a click: the next click asks again.
    (on ? this.live?.resume() : this.live?.suspend())?.catch(() => {});
  }

  /** What the browser says of it; nothing before the first click. */
  get state(): AudioContextState | null {
    return this.live?.state ?? null;
  }

  /** Everything is set up in `audio`; the checks hand in one that writes down instead of sounding. */
  open(audio: BaseAudioContext): void {
    const gain = (k: number, to: AudioNode): GainNode => {
      const g = audio.createGain();
      g.gain.value = k;
      g.connect(to);
      return g;
    };
    const end = ceiling(audio, audio.destination);
    const master = gain(0, end);
    const world = gain(1, master);
    for (const rank of RANKS) this.ways.set(rank, { gain: gain(1, WORLD.includes(rank) ? world : master), to: 1, until: 0 });
    const noise = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.audio = audio;
    this.master = master;
    this.world = world;
    this.noise = noise;
    const tunes = gain(0, end);
    const music = gain(1, this.middle === 0 ? tunes : this.lifted(audio, tunes));
    this.store.middle = this.middle;
    this.music.plain = this.middle === 0;
    this.tunes = tunes;
    this.setVolume(this.volumes);
    // The player's own clicks first, then the music and the rest side by side.
    void this.store.make(audio, () => {
      if (!this.store.waits('hand')) this.music.start(audio, music);
    });
    // Whatever holds them up, the music does not wait for ever.
    setTimeout(() => this.music.start(audio, music), 4000);

    // The generator's hum never stops; with the lever it sinks and grows heavier.
    const dip = gain(1, master);
    const level = gain(0, dip);
    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 130;
    filter.connect(level);
    if (this.middle > 0) overtones(audio, level, gain(HUM.over * this.middle, dip), 8);
    const parts = ([['sawtooth', 47], ['sawtooth', 47.6], ['sine', 94]] as const).map(([type, f]) => {
      const o = audio.createOscillator();
      o.type = type;
      o.frequency.value = f;
      o.connect(filter);
      o.start();
      return o;
    });
    // The air of the machine room: without it, it would be a bare tone.
    const air = audio.createBufferSource();
    air.buffer = noise;
    air.loop = true;
    air.playbackRate.value = 0.5;
    air.connect(gain(0.5, filter));
    air.start();
    this.hum = { gain: level, dip, filter, parts };
  }

  /** The music's way out with its middle brought forward. */
  private lifted(audio: BaseAudioContext, out: AudioNode): AudioNode {
    const front = audio.createBiquadFilter();
    front.type = 'peaking';
    front.frequency.value = LIFT.f;
    front.Q.value = LIFT.q;
    front.gain.value = LIFT.db * this.middle;
    front.connect(out);
    const more = audio.createGain();
    more.gain.value = LIFT.over * this.middle;
    more.connect(out);
    const all = audio.createGain();
    all.connect(front);
    overtones(audio, all, more, LIFT.drive);
    return all;
  }

  setVolume(v: Volumes): void {
    this.volumes = { ...v };
    this.music.off = v.muted || v.volume === 0 || v.music === 0;
    const { audio } = this;
    if (!audio || !this.master || !this.tunes) return;
    const old = this.middle === 0;
    const level = (x: number): number => (old ? x * x : slide(x));
    const all = v.muted ? 0 : level(v.volume);
    this.master.gain.setTargetAtTime((all * level(v.effects)) / level(1), audio.currentTime, 0.03);
    this.tunes.gain.setTargetAtTime(all * level(v.music) * (old ? 0.8 : TUNES), audio.currentTime, 0.03);
  }

  /** The music goes with what the game shows. `real` = seconds since the last picture; `burnt` = fuel burned in the battle that is over. */
  accompany(facts: Facts, driving: boolean, paused: boolean, burnt: boolean, real: number): void {
    const { follower } = this.music;
    const before = follower.hold;
    const { horn } = this;
    this.music.siren = horn !== null && horn.open && (horn.left > 0 || (this.audio?.currentTime ?? 0) < horn.next);
    this.music.follow(facts, driving, paused, real);
    if (follower.hold > before) this.quiet(burnt);
    // Something happens before it is over.
    else if (this.embers && follower.hold === 0) {
      if (before > real + 0.05 && this.audio) ease(this.embers.gain, 0, this.audio.currentTime, 0.1);
      this.embers = null;
    }
  }

  /**
   * After the last monster: mostly silence. Steel ticks three or four times as it cools, dry and without any pitch, and
   * embers crackle, barely there; more of them where fuel burned [director and ops 2026-12-26].
   */
  private quiet(burnt: boolean): void {
    const { audio, master } = this;
    if (!audio || !master) return;
    const now = audio.currentTime;
    const out = audio.createGain();
    out.connect(master);
    this.embers = out;
    const between = (a: number, b: number): number => a + Math.random() * (b - a);
    // Each a little later than the one before was.
    for (let t = between(0.12, 0.25), wait = between(0.2, 0.3); t < TIMES.hold - 0.1; t += wait, wait *= between(1.5, 2)) {
      this.burst(out, now + t, between(0.002, 0.005), between(0.16, 0.34), 'bandpass', between(1100, 2600), 0.5);
    }
    for (let i = 0; i < (burnt ? 18 : 5); i++) this.burst(out, now + between(0, TIMES.hold), between(0.005, 0.014), between(0.03, burnt ? 0.14 : 0.07), 'bandpass', between(350, 1100), 0.6);
    // A breath of heat under them, which dies away as the music comes back.
    if (burnt) this.burst(out, now, TIMES.hold + 1, 0.09, 'lowpass', 380, 0.5, 160);
  }

  /**
   * Follows the state on every picture: the hum with the lever, the horn until the lever is down (a pause only holds it),
   * and what the pause holds still.
   */
  follow(combat: number, alarmOn: boolean, paused: boolean, running = true): void {
    const { audio, hum, world } = this;
    if (!audio || !hum || !world) return;
    const now = audio.currentTime;
    this.catchUp();
    if (paused !== this.held) {
      this.held = paused;
      ease(world.gain, paused ? 0 : 1, now, paused ? 0.3 : 0.1);
    }
    // Only real changes reach the audio graph. Over the title there is no machine to be heard. From far above the base is its hum.
    const far = Math.round(5 * within((this.ear.high * 2 - 11) / 25)) / 5;
    const share = !running ? 0 : (this.music.follower.hold > 0 ? HUSH : 1) * (0.8 + 0.5 * far);
    if (Math.abs(combat - this.humAt) > 0.01 || share !== this.humShare) {
      const hushed = this.music.follower.hold > 0;
      this.humAt = combat;
      this.humShare = share;
      hum.gain.gain.setTargetAtTime((HUM.up + (HUM.down - HUM.up) * combat) * share * HUM.loud, now, hushed ? 0.12 : 0.4);
      hum.filter.frequency.setTargetAtTime(120 + 260 * combat, now, 0.6);
      for (const o of hum.parts) o.detune.setTargetAtTime(combat > 0.5 ? HUM.sinks : 0, now, 0.5);
    }
    const { horn } = this;
    if (!horn) return;
    const open = alarmOn && !paused;
    if (open !== horn.open) {
      horn.open = open;
      horn.gate.gain.cancelScheduledValues(now);
      horn.gate.gain.setTargetAtTime(open ? 1 : 0, now, open ? 0.01 : 0.1);
      // The blasts wait out a pause, however long it is, and go on where they stopped.
      if (open) horn.next = now;
    }
    const [blast] = this.store.get(horn.id);
    if (open && horn.left > 0 && blast && now > horn.next - 0.1) {
      const at = Math.max(now, horn.next);
      this.source(blast, 1, horn.gate).start(at);
      this.stepBack('signal', at, HORNS[horn.id].every - 1);
      horn.left--;
      this.heard.set(horn.id, (this.heard.get(horn.id) ?? 0) + 1);
      horn.next = at + HORNS[horn.id].every;
    }
    if (!alarmOn || (horn.left === 0 && now > horn.next)) this.horn = null;
  }

  /** What was asked for a moment ago and can sound now. */
  private catchUp(): void {
    const now = performance.now() / 1000;
    for (const [id, w] of this.wanted) {
      const ready = this.live?.state !== 'suspended' && this.store.get(id).length > 0;
      if (!ready && now < w.until) continue;
      this.wanted.delete(id);
      if (ready) this.play(id, w.at, w.power, w.seconds);
    }
  }

  /** How loud a thing is that sounds at `at`, 0-1, and how far to the side. */
  private from(at: Spot | undefined, reach: Effect['reach']): { k: number; side: number } {
    if (!at) return { k: 1, side: 0 };
    const { ear } = this;
    const side = (at.x - ear.x) / ear.half;
    const off = Math.max(Math.abs(side), Math.abs(at.y - ear.y) / ear.high);
    const above = within((ear.high * 2 - NEAR.from) / (NEAR.to - NEAR.from));
    if (reach === 'near') return { k: within(1 - 1.5 * (off - 0.8)) * (1 - above), side };
    const k = 1 / (1 + 1.5 * Math.max(0, off - 0.6));
    return { k: reach === 'far' ? Math.max(0.65, k) : k * (1 - 0.3 * above), side };
  }

  /**
   * The weapons that fire for as long as they fire, by the voice they have in common: `at` = where they stand. One more
   * makes it thicker, not twice as loud. Called on every picture.
   */
  run(firing: Readonly<Record<RunningId, readonly Spot[]>>): void {
    const { audio } = this;
    if (!audio) return;
    const now = audio.currentTime;
    for (const id of Object.keys(RUNNING) as RunningId[]) {
      const def: Running = RUNNING[id];
      let sum = 0;
      let side = 0;
      for (const at of firing[id]) {
        const f = this.from(at, undefined);
        sum += f.k;
        side += f.side * f.k;
      }
      let run = this.runs.get(id);
      const [buffer] = this.store.get(id);
      if (!buffer) {
        if (sum > 0) this.store.hurry(id);
        continue;
      }
      if (!run) {
        if (sum === 0) continue;
        const pan = audio.createStereoPanner();
        const gain = audio.createGain();
        gain.gain.value = 0;
        gain.connect(pan).connect(this.ways.get('weapon')?.gain ?? pan);
        this.runs.set(id, (run = { gain, pan, layers: [], level: 0, ends: 0 }));
      }
      const level = Math.min(1, sum) * (this.speed >= FAST.from ? FAST.k : 1);
      if (Math.abs(level - run.level) > 0.01 || level > 0 !== run.level > 0) {
        ease(run.gain.gain, level, now, 3 * (level > run.level ? def.up : def.down));
        run.level = level;
        run.ends = level > 0 ? Number.POSITIVE_INFINITY : now + 8 * def.down;
      }
      if (sum > 0) this.music.underFire();
      if (sum > 0) run.pan.pan.setTargetAtTime(Math.max(-0.6, Math.min(0.6, (side / sum) * 0.7)), now, 0.2);
      def.layers.forEach((l, i) => {
        const want = i === 0 ? 1 : l.k * within(sum - i);
        const there = run.layers[i];
        if (there) {
          if (sum > 0 && Math.abs(want - there.level) > 0.02) ease(there.gain.gain, (there.level = want), now, 0.4);
        } else if (sum > 0 && want > 0 && run.layers.length === i) {
          const gain = audio.createGain();
          gain.gain.value = i === 0 ? want : 0;
          if (i > 0) ease(gain.gain, want, now, 0.4);
          gain.connect(run.gain);
          const source = this.source(buffer, l.rate, gain);
          source.loop = true;
          source.start(now, i === 0 ? 0 : Math.random() * buffer.duration);
          run.layers.push({ gain, source, level: want });
        }
      });
      if (now > run.ends) {
        for (const l of run.layers) {
          l.source.stop();
          l.gain.disconnect();
        }
        run.pan.disconnect();
        this.runs.delete(id);
      }
    }
  }

  /** The weapons that sound as one, and how loud each voice is. */
  sawing(): Partial<Record<RunningId, number>> {
    return Object.fromEntries([...this.runs].map(([id, r]) => [id, r.level]));
  }
  /** How many recordings play now. */
  get voices(): number {
    return this.playing.size;
  }

  /** Nothing sounds while the page is out of sight. */
  sleep(asleep: boolean): void {
    this.wake(!asleep);
  }

  private source(buffer: AudioBuffer, rate: number, to: AudioNode): AudioBufferSourceNode {
    const s = (this.audio as BaseAudioContext).createBufferSource();
    s.buffer = buffer;
    s.playbackRate.value = rate;
    s.connect(to);
    this.playing.add(s);
    s.onended = () => {
      this.playing.delete(s);
      s.disconnect();
    };
    return s;
  }

  /** What matters less than this steps back for as long as it is heard, and then comes back slowly. */
  private stepBack(rank: Rank, at: number, seconds?: number): void {
    const back = STEP_BACK[rank];
    if (!back) return;
    const until = at + (seconds ?? back.seconds);
    for (const r of RANKS.slice(RANKS.indexOf(rank) + 1)) {
      const w = this.ways.get(r);
      if (!w) continue;
      const on = w.until > at;
      if (on && w.to <= back.to && w.until >= until) continue;
      w.to = on ? Math.min(w.to, back.to) : back.to;
      w.until = on ? Math.max(w.until, until) : until;
      w.gain.gain.cancelScheduledValues(at);
      w.gain.gain.setTargetAtTime(w.to, at, 0.02);
      w.gain.gain.setTargetAtTime(1, w.until, 0.25);
    }
  }

  /**
   * The one door for every sound: which, where (nowhere = everywhere), how hard (0-1).
   * `seconds` = how long it lasts, for a sound that has to end with what is seen.
   */
  play(name: SoundName, at?: Spot, power = 1, seconds = 0): void {
    const { audio } = this;
    if (SILENT.has(name) || this.dumb) return;
    const id = name as EffectId;
    const e: Effect = EFFECTS[id];
    if (name === 'alarm' || name === 'warning') return this.sirens(name);
    const buffers = this.store.get(id);
    if (!audio || !this.master || (this.live && this.live.state !== 'running') || buffers.length === 0) {
      if (LATE[e.rank] > 0) {
        this.wanted.set(id, { until: performance.now() / 1000 + LATE[e.rank], at, power, seconds });
        this.store.hurry(id);
      }
      return;
    }
    const now = audio.currentTime;
    const fast = e.fast !== undefined && this.speed >= FAST.from;
    if (fast && e.fast === 'none') return;
    const gap = e.gap * (fast ? FAST.gap : e.fast !== undefined && this.speed > 1 ? FAST.some : 1);
    const most = fast ? Math.ceil(e.most / 2) : e.most;
    const times = (this.times.get(id) ?? []).filter((t) => now - t < Math.max(0.5, gap));
    if (now - (times.at(-1) ?? -9) < gap) return;
    const others = times.filter((t) => now - t < 0.5).length;
    if (others >= most || (this.playing.size >= CROWD && WORLD.includes(e.rank))) return;
    const { k, side } = this.from(at, e.reach);
    if (k < 0.02) return;
    this.times.set(id, [...times, now]);
    if (e.rank === 'weapon') this.music.underFire();

    const way = this.ways.get(e.rank)?.gain ?? this.master;
    const pan = audio.createStereoPanner();
    pan.pan.value = Math.max(-0.75, Math.min(0.75, side * 0.8));
    pan.connect(way);
    const out = audio.createGain();
    // In a loud fight the player's own click has to come through.
    const room = e.rank === 'weapon' && this.middle > 0 ? LONE.more / Math.sqrt(1 + this.playing.size / LONE.per) : 1;
    const loud = e.rank === 'hand' ? 1 + 0.8 * this.humAt : (fast ? FAST.k : 1) * room;
    out.gain.value = ((k * (0.35 + 0.65 * within(power))) / (1 + 0.3 * others)) * loud;
    out.connect(pan);
    // Never the same recording twice in a row.
    const last = this.takes.get(id) ?? -1;
    const take = buffers.length === 1 ? 0 : (last + 1 + Math.floor(Math.random() * (buffers.length - (last < 0 ? 0 : 1)))) % buffers.length;
    this.takes.set(id, take);
    this.heard.set(id, (this.heard.get(id) ?? 0) + 1);
    const buffer = buffers[take] as AudioBuffer;
    // The harder the blow, the deeper.
    const rate = (1 + (Math.random() * 2 - 1) * (e.wild ?? 0)) * (1.12 - 0.12 * within(power));
    const s = this.source(buffer, e.ends && seconds > 0 ? Math.min(rate, 1) : rate, out);
    const long = seconds / this.pace;
    if (e.ends && long > 0 && long < buffer.duration) {
      // It begins later in the recording, softly.
      out.gain.setValueAtTime(0, now);
      out.gain.linearRampToValueAtTime((k * loud) / (1 + 0.3 * others), now + 0.04);
      s.playbackRate.value = 1;
      s.start(now, buffer.duration - long);
    } else s.start(now);
    this.stepBack(e.rank, now);
    if (id === 'leverDown') this.dip(now);
    if (id.startsWith('anchor') || id === 'driveOff') {
      if (this.anchor) ease(this.anchor.gain, 0, now, 0.2);
      this.anchor = out;
    }
  }

  /** The lamps go out, and the hum falls away with them; it comes back deeper. */
  private dip(now: number): void {
    const { hum } = this;
    if (!hum) return;
    const { to, at, back } = HUM.dip;
    hum.dip.gain.cancelScheduledValues(now);
    hum.dip.gain.setTargetAtTime(to, now + at, 0.35);
    hum.dip.gain.setTargetAtTime(1, now + back, 0.7);
    for (const o of hum.parts) o.detune.setTargetAtTime(HUM.sinks * 1.6, now + at, 0.5);
  }

  /** The horn: `follow` sounds its blasts and closes the gate to silence it. */
  private sirens(id: HornId): void {
    const { audio } = this;
    const way = this.ways.get('signal');
    // A raid's horn takes over from the warning, never the other way round.
    if (!audio || !way || this.horn?.id === id || this.horn?.id === 'alarm') return;
    if (this.horn) ease(this.horn.gate.gain, 0, audio.currentTime, 0.2);
    this.store.hurry(id);
    const gate = audio.createGain();
    gate.connect(way.gain);
    this.horn = { id, gate, left: HORNS[id].times, next: audio.currentTime, open: true };
  }

  private burst(out: AudioNode, at: number, long: number, loud: number, type: BiquadFilterType, frequency: number, q: number, to = 0): void {
    const { audio, noise } = this;
    if (!audio || !noise) return;
    const source = audio.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const f = audio.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(frequency, at);
    if (to > 0) f.frequency.exponentialRampToValueAtTime(to, at + long);
    const g = audio.createGain();
    g.gain.setValueAtTime(loud, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + long);
    source.connect(f).connect(g).connect(out);
    source.start(at, Math.random() * 1.5);
    source.stop(at + long + 0.02);
  }
}
