/** Every effect is made here from noise and oscillators; there are no sound files. The music is in ./music. */
import { ceiling } from './ceiling';
import { ease, Music } from './music/player';
import { TIMES, type Facts } from './music/situation';
import type { Spot } from './session';

export type SoundName =
  | 'alarm'
  | 'leverDown'
  | 'leverUp'
  | 'relay'
  | 'lampOn'
  | 'wake'
  | 'turret'
  | 'stream'
  | 'otterGun'
  | 'mortar'
  | 'fall'
  | 'wave'
  | 'blast'
  | 'hit'
  | 'glance'
  | 'ignite'
  | 'dies'
  | 'death'
  | 'wallHit'
  | 'collapse'
  | 'otterHit'
  | 'otterDown'
  | 'gear'
  | 'work'
  | 'built'
  | 'power'
  | 'raised'
  | 'breaker'
  | 'win'
  | 'lose'
  | 'click'
  | 'refuse'
  | SilentName;

/**
 * Places kept for sounds that are not made yet: they may be asked for and are not heard. The game has no magazines and
 * no cases that lie about so far; a shot already asks for the case that falls.
 */
export type SilentName = 'lastRounds' | 'emptyBreech' | 'reload' | 'caseFalls' | 'caseTrod';
const SILENT: ReadonlySet<SoundName> = new Set<SilentName>(['lastRounds', 'emptyBreech', 'reload', 'caseFalls', 'caseTrod']);

/** How loud: all of it, the music and the effects, 0 to 1 each. */
export interface Volumes {
  volume: number;
  music: number;
  effects: number;
  muted: boolean;
}

/** The music at its loudest, before the player's volumes. [Claude, for testing] */
const TUNES = 0.8;
/** While the music holds back after a battle the hum sinks to this much of itself. [Claude, for testing] */
const HUSH = 0.3;

/** Shortest time between two sounds of a kind, in seconds, so that a crowd does not turn into a roar. */
const GAP: Partial<Record<SoundName, number>> = {
  turret: 0.05,
  stream: 0.03,
  otterGun: 0.06,
  mortar: 0.09,
  fall: 0.3,
  blast: 0.12,
  wave: 0.2,
  hit: 0.05,
  glance: 0.06,
  ignite: 0.12,
  dies: 0.12,
  death: 0.07,
  wallHit: 0.055,
  relay: 0.05,
  lampOn: 0.05,
  otterHit: 0.12,
  work: 0.11,
  gear: 0.2,
  built: 0.08,
};

/**
 * Guns: how many may sound within half a second. Each one more is softer than the one before, so that twelve of them are
 * a rhythm and not a rattle. [Claude, for testing]
 */
const CHOIR: Partial<Record<SoundName, number>> = { turret: 6, stream: 12, otterGun: 4, hit: 5, glance: 4, ignite: 3, dies: 2, death: 5 };

/** The roar of a jet: how loud, how much less each further one adds, and the bands of noise it is made of. [Claude, for testing] */
const ROAR = {
  loud: 0.44,
  less: 0.45,
  bands: [
    { type: 'lowpass', f: 150, q: 0.7, k: 1.2, heave: { rate: 0.6, slow: 0.05, f: 7, k: 9 } },
    { type: 'bandpass', f: 340, q: 0.8, k: 1.9, heave: { rate: 0.83, slow: 0.07, f: 11, k: 8 } },
    { type: 'highpass', f: 2600, q: 0.5, k: 0.05, heave: { rate: 1, slow: 0.05, f: 6, k: 0.25 } },
  ],
} as const;

/** Seconds the alarm sounds when nobody pulls the lever, one wail each. */
const WAILS = 12;

export class Sound {
  readonly music = new Music();
  private audio: BaseAudioContext | null = null;
  private live: AudioContext | null = null;
  /** There is no sound on this computer. */
  private dumb = false;
  /** The music's own way out: the effects' squeezing does not reach it. */
  private tunes: GainNode | null = null;
  /** What is heard in the quiet after a battle, until something else happens. */
  private embers: GainNode | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private hum: { gain: GainNode; filter: BiquadFilterNode } | null = null;
  /** The roar of burning fuel: it swells and dies with the jets. */
  private fire: { gain: GainNode; pan: StereoPannerNode; level: number } | null = null;
  /** The alarm: wails still to come, when the next one is due, and the gate that silences it. */
  private alarm: { gate: GainNode; left: number; next: number; open: boolean } | null = null;
  /** The lever scene's strength the hum was last set for. */
  private humAt = 0;
  private humShare = 0;
  private readonly last = new Map<SoundName, number>();
  private readonly choir = new Map<SoundName, number[]>();
  private volumes: Volumes = { volume: 0.7, music: 0, effects: 1, muted: false };
  /** How fast the time runs that is seen: in slow motion a sound that has to end with the picture lasts longer. */
  pace = 1;
  /** Middle of the screen and half its width in tiles, for left and right. */
  ear = { x: 0, half: 20 };

  /** Browsers allow sound only after the player's first click or key: before it nothing is asked of them, or they would complain. */
  start(): void {
    if (this.dumb) return;
    if (this.live) {
      if (!document.hidden && this.live.state !== 'running') this.wake(true);
      return;
    }
    if (navigator.userActivation?.isActive === false) return;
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
    const master = audio.createGain();
    const squeeze = audio.createDynamicsCompressor();
    squeeze.threshold.value = -16;
    squeeze.ratio.value = 5;
    squeeze.attack.value = 0.003;
    squeeze.release.value = 0.16;
    const end = ceiling(audio, audio.destination);
    master.connect(squeeze).connect(end);
    const noise = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.audio = audio;
    this.master = master;
    this.noise = noise;
    this.tunes = audio.createGain();
    this.tunes.connect(end);
    for (const g of [master, this.tunes]) g.gain.value = 0;
    this.setVolume(this.volumes);
    this.music.start(audio, this.tunes);

    // The generator's hum never stops; it deepens with the lever down.
    const gain = audio.createGain();
    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 130;
    gain.gain.value = 0;
    for (const [type, f] of [['sawtooth', 47], ['sawtooth', 47.6], ['sine', 94]] as const) {
      const o = audio.createOscillator();
      o.type = type;
      o.frequency.value = f;
      o.connect(filter);
      o.start();
    }
    filter.connect(gain).connect(master);
    this.hum = { gain, filter };
    this.fire = this.furnace(audio, master, noise);
  }

  setVolume(v: Volumes): void {
    this.volumes = { ...v };
    this.music.off = v.muted || v.volume === 0 || v.music === 0;
    const { audio } = this;
    if (!audio || !this.master || !this.tunes) return;
    const all = v.muted ? 0 : v.volume * v.volume;
    this.master.gain.setTargetAtTime(all * v.effects * v.effects * 1.1, audio.currentTime, 0.03);
    this.tunes.gain.setTargetAtTime(all * v.music * v.music * TUNES, audio.currentTime, 0.03);
  }

  /** The music goes with what the game shows. `real` = seconds since the last picture; `burnt` = fuel burned in the battle that is over. */
  accompany(facts: Facts, driving: boolean, paused: boolean, burnt: boolean, real: number): void {
    const { follower } = this.music;
    const before = follower.hold;
    this.music.siren = this.alarm !== null && this.alarm.open && this.alarm.left > 0;
    this.music.follow(facts, driving, paused, real);
    if (follower.hold > before) this.quiet(burnt);
    // Something happens before it is over.
    else if (this.embers && follower.hold === 0) {
      if (before > real + 0.05 && this.audio) ease(this.embers.gain, 0, this.audio.currentTime, 0.1);
      this.embers = null;
    }
  }

  /** After the last monster: steel that cools and ticks, one last case that rolls, and embers where fuel burned [director 2026-12-26]. */
  private quiet(burnt: boolean): void {
    const { audio, master } = this;
    if (!audio || !master) return;
    const now = audio.currentTime;
    const out = audio.createGain();
    out.connect(master);
    this.embers = out;
    // Cooling steel ticks fast at first and then ever more slowly.
    for (let t = 0.12, wait = 0.1; t < TIMES.hold - 0.1; t += wait * (0.6 + Math.random() * 0.8), wait *= 1.28) {
      const f = 1500 + Math.random() * 1700;
      this.ring(out, now + t, [f, f * 1.83], 0.035, 0.05 + Math.random() * 0.05);
      this.burst(out, now + t, 0.006, 0.09, 'bandpass', f * 1.4, 3);
    }
    // The case: it lands, hops twice and rolls out, a rattle that slows down.
    const brass = 2350 + Math.random() * 350;
    for (const [t, k] of [[0.42, 1], [0.6, 0.5], [0.7, 0.28]] as const) this.ring(out, now + t, [brass, brass * 1.62, brass * 2.41], 0.14 * k + 0.04, 0.1 * k);
    for (let t = 0.76, wait = 0.036, k = 0.05; t < 1.55; t += wait, wait *= 1.09, k *= 0.86) this.ring(out, now + t, [brass * (0.92 + Math.random() * 0.05)], 0.03, k);
    if (!burnt) return;
    // Embers: small dry cracks over a breath of heat, which dies away as the music comes back.
    for (let i = 0; i < 16; i++) this.burst(out, now + Math.random() * TIMES.hold, 0.004 + Math.random() * 0.01, 0.06 + Math.random() * 0.16, 'bandpass', 900 + Math.random() * 2600, 1.2);
    this.burst(out, now, TIMES.hold + 1, 0.12, 'lowpass', 420, 0.6, 160);
  }

  /** Follows the state: the hum with the lever, and the alarm until the lever is down; a pause only holds it. */
  follow(combat: number, alarmOn: boolean, paused: boolean, running = true): void {
    const { audio, hum } = this;
    if (!audio || !hum) return;
    // Called on every frame: only real changes reach the audio graph. Over the title there is no machine to be heard.
    const share = !running ? 0 : this.music.follower.hold > 0 ? HUSH : 1;
    if (Math.abs(combat - this.humAt) > 0.01 || share !== this.humShare) {
      this.humAt = combat;
      this.humShare = share;
      hum.gain.gain.setTargetAtTime((0.045 + 0.07 * combat) * share, audio.currentTime, share === HUSH ? 0.12 : 0.4);
      hum.filter.frequency.setTargetAtTime(120 + 260 * combat, audio.currentTime, 0.6);
    }
    const { alarm } = this;
    if (!alarm) return;
    const open = alarmOn && !paused;
    const now = audio.currentTime;
    if (open !== alarm.open) {
      alarm.open = open;
      alarm.gate.gain.cancelScheduledValues(now);
      alarm.gate.gain.setTargetAtTime(open ? 1 : 0, now, open ? 0.01 : 0.1);
      // The wails wait out a pause, however long it is, and go on where they stopped.
      if (open) alarm.next = now;
    }
    if (open && alarm.left > 0 && now > alarm.next - 0.1) {
      const at = Math.max(now, alarm.next);
      this.wail(alarm.gate, at);
      alarm.left--;
      alarm.next = at + 1;
    }
    if (!alarmOn || (alarm.left === 0 && now > alarm.next + 0.5)) this.alarm = null;
  }

  /**
   * The roar of the jets that burn. Each one more adds less: four are a fuller roar than one, not one four times as loud.
   * Called on every frame.
   */
  burn(jets: readonly Spot[], paused: boolean): void {
    const { audio, fire } = this;
    if (!audio || !fire) return;
    let sum = 0;
    let side = 0;
    for (const j of jets) {
      const off = (j.x - this.ear.x) / this.ear.half;
      const k = 1 / (1 + Math.max(0, Math.abs(off) - 0.6));
      sum += k;
      side += off * k;
    }
    const level = paused ? 0 : 1 - ROAR.less ** sum;
    if (Math.abs(level - fire.level) < 0.01 && level > 0 === fire.level > 0) return;
    // It takes over from the ignition, and sinks under the last flutter.
    fire.gain.gain.setTargetAtTime(ROAR.loud * level, audio.currentTime, level > fire.level ? 0.14 : 0.11);
    if (sum > 0) fire.pan.pan.setTargetAtTime(Math.max(-0.6, Math.min(0.6, (side / sum) * 0.7)), audio.currentTime, 0.2);
    fire.level = level;
  }

  /** Burning gas: a deep rumble, a body that heaves slowly, and a little of the hiss at the nozzle. */
  private furnace(audio: BaseAudioContext, master: GainNode, noise: AudioBuffer): NonNullable<Sound['fire']> {
    const gain = audio.createGain();
    gain.gain.value = 0;
    const pan = audio.createStereoPanner();
    gain.connect(pan).connect(master);
    for (const { type, f, q, k, heave } of ROAR.bands) {
      const source = audio.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      // Played slower the noise is deeper, and none of the bands repeats together with another.
      source.playbackRate.value = heave.rate;
      const filter = audio.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = f;
      filter.Q.value = q;
      const out = audio.createGain();
      out.gain.value = k;
      // Slow noise moves its strength: fire billows, a machine drones.
      const slow = audio.createBufferSource();
      slow.buffer = noise;
      slow.loop = true;
      slow.playbackRate.value = heave.slow;
      const calm = audio.createBiquadFilter();
      calm.type = 'lowpass';
      calm.frequency.value = heave.f;
      const depth = audio.createGain();
      depth.gain.value = heave.k;
      slow.connect(calm).connect(depth).connect(out.gain);
      source.connect(filter).connect(out).connect(gain);
      source.start(0, 0.3 * heave.rate);
      slow.start(0, heave.slow);
    }
    return { gain, pan, level: 0 };
  }

  /** Nothing sounds while the page is out of sight. */
  sleep(asleep: boolean): void {
    this.wake(!asleep);
  }

  /** `seconds` = how long it lasts, for a sound that has to end with what is seen. */
  play(name: SoundName, at?: Spot, power = 1, seconds = 0.5): void {
    const { audio } = this;
    if (!audio || !this.master || (this.live && this.live.state !== 'running') || SILENT.has(name)) return;
    const now = audio.currentTime;
    if (now - (this.last.get(name) ?? -1) < (GAP[name] ?? 0.02)) return;
    const most = CHOIR[name];
    let others = 0;
    if (most !== undefined) {
      const sung = (this.choir.get(name) ?? []).filter((t) => now - t < 0.5);
      others = sung.length;
      if (others >= most) return;
      this.choir.set(name, [...sung, now]);
    }
    this.last.set(name, now);
    const off = at ? (at.x - this.ear.x) / this.ear.half : 0;
    const out = audio.createGain();
    out.gain.value = (at ? 1 / (1 + Math.max(0, Math.abs(off) - 0.6)) : 1) / (1 + 0.22 * others);
    const pan = audio.createStereoPanner();
    pan.pan.value = Math.max(-0.75, Math.min(0.75, off * 0.8));
    out.connect(pan).connect(this.master);
    const wild = (spread: number): number => 1 + (Math.random() - 0.5) * spread;
    switch (name) {
      case 'alarm':
        this.sirens();
        break;
      case 'leverDown':
        // A heavy throw: the latch, the bar hitting home, the relays, the current rising.
        this.burst(out, now, 0.035, 0.5, 'highpass', 2600, 1);
        this.tone(out, now + 0.07, 'sine', 92, 34, 0.5, 1.1);
        this.burst(out, now + 0.07, 0.16, 0.9, 'lowpass', 700, 1);
        this.ring(out, now + 0.075, [212, 341, 517, 803], 0.55, 0.16);
        this.burst(out, now + 0.13, 0.05, 0.45, 'bandpass', 1500, 2);
        this.tone(out, now + 0.2, 'sawtooth', 38, 118, 1.7, 0.2, 420);
        break;
      case 'leverUp':
        this.burst(out, now, 0.03, 0.35, 'highpass', 2400, 1);
        this.tone(out, now + 0.05, 'sine', 70, 48, 0.25, 0.6);
        this.ring(out, now + 0.05, [262, 415, 622], 0.35, 0.09);
        this.tone(out, now + 0.05, 'sawtooth', 110, 44, 0.8, 0.12, 380);
        break;
      case 'relay':
        this.burst(out, now, 0.018, 0.4, 'bandpass', 1900 * wild(0.3), 3);
        this.tone(out, now, 'sine', 130 * wild(0.1), 70, 0.09, 0.4);
        break;
      case 'breaker':
        // A circuit breaker falls: short and low.
        this.burst(out, now, 0.014, 0.35, 'lowpass', 900, 1);
        this.tone(out, now, 'sine', 105, 52, 0.08, 0.6);
        break;
      case 'lampOn':
        this.burst(out, now, 0.012, 0.18, 'bandpass', 3000 * wild(0.3), 4);
        this.tone(out, now, 'triangle', 620 * wild(0.05), 640, 0.07, 0.05);
        break;
      case 'wake':
        this.tone(out, now, 'sawtooth', 170, 460, 0.24, 0.11, 1500);
        this.burst(out, now + 0.23, 0.03, 0.5, 'bandpass', 1300, 2);
        this.ring(out, now + 0.23, [480, 760], 0.18, 0.09);
        break;
      case 'turret': {
        // One heavy, dry beat: a short crack on a deep knock.
        const f = wild(0.1);
        this.burst(out, now, 0.036, 0.4, 'bandpass', 900 * f, 0.7);
        this.tone(out, now, 'triangle', 150 * f, 46, 0.12, 0.66);
        break;
      }
      case 'stream':
        // A low tearing: every shot is torn into five beats, sixty a second, so that twelve shots run into one.
        for (let i = 0; i < 5; i++) {
          const at = now + i / 60 + 0.0016 * Math.random();
          const k = i === 0 ? 1 : 0.64 + 0.2 * Math.random();
          this.tone(out, at, 'triangle', 104, 52, 0.034, 0.24 * k);
          this.burst(out, at, 0.024, 0.34 * k, 'lowpass', 1500, 0.8, 260);
          this.burst(out, at, 0.018, 0.16 * k, 'bandpass', 720, 1.6, 420);
        }
        this.tone(out, now, 'sine', 62, 40, 0.13, 0.24);
        break;
      case 'otterGun':
        // A small crack, thin beside a turret.
        this.burst(out, now, 0.022, 0.42, 'highpass', 2400 * wild(0.2), 0.8);
        this.tone(out, now, 'triangle', 430 * wild(0.14), 170, 0.045, 0.3);
        break;
      case 'mortar':
        // The thump: air driven out of a wide tube, and the mount taking the blow.
        this.tone(out, now, 'sine', 128 * wild(0.08), 36, 0.36, 1.05);
        this.burst(out, now, 0.14, 0.5, 'lowpass', 720, 1, 160);
        this.burst(out, now + 0.09, 0.05, 0.2, 'bandpass', 420, 1.5);
        break;
      case 'fall':
        this.whistle(out, now, seconds / this.pace);
        break;
      case 'blast':
        this.tone(out, now, 'sine', 105 * wild(0.1), 27, 0.75, 1.25);
        this.burst(out, now, 0.75, 1, 'lowpass', 620, 0.7, 90);
        this.burst(out, now, 0.05, 0.45, 'highpass', 1800, 1);
        // The earth it threw up comes down again.
        for (let i = 0; i < 7; i++) this.burst(out, now + 0.45 + Math.random() * 0.6, 0.03, 0.1 * wild(1), 'lowpass', 800 * wild(0.6), 1);
        break;
      case 'wave':
        // A dull blow of air, all below the voice: the push first, then what it sweeps along.
        this.tone(out, now, 'sine', 70, 26, 0.55, 1.2);
        this.burst(out, now, 0.4, 0.8, 'lowpass', 240, 0.8, 60);
        this.burst(out, now + 0.05, 0.42, 0.26, 'lowpass', 620, 0.6, 150);
        break;
      case 'hit':
        this.burst(out, now, 0.025, 0.2, 'bandpass', 2500 * wild(0.4), 2);
        break;
      case 'glance':
        // It rings off stone as hard as iron and flies on.
        this.burst(out, now, 0.014, 0.16, 'highpass', 3600 * wild(0.3), 1);
        this.tone(out, now, 'sine', 2300 * wild(0.35), 1250 * wild(0.3), 0.09, 0.045);
        break;
      case 'ignite':
        // The fuel catches: a soft heavy breath, and the roar takes over from it (`burn`).
        this.burst(out, now, 0.03, 0.2, 'highpass', 2600, 1);
        this.tone(out, now + 0.03, 'sine', 48, 74, 0.34, 0.5);
        this.burst(out, now + 0.03, 0.42, 0.62, 'lowpass', 300, 0.7, 900);
        break;
      case 'dies':
        // The valve shuts; the last of it flutters out.
        this.burst(out, now, 0.03, 0.22, 'bandpass', 1500, 2);
        for (let i = 0; i < 5; i++) this.burst(out, now + 0.05 + i * 0.085 * wild(0.4), 0.09, 0.26 * (1 - i / 5.5), 'lowpass', 720 - 90 * i, 0.9, 200);
        break;
      case 'death':
        // Slate breaking.
        for (let i = 0; i < 4; i++) this.burst(out, now + i * 0.022 * wild(0.6), 0.028, 0.34, 'bandpass', 1500 * wild(0.9), 5);
        this.tone(out, now, 'triangle', 240 * wild(0.3), 80, 0.1, 0.22);
        break;
      case 'wallHit':
        // The harder the crowd pushes, the deeper and louder the steel.
        this.tone(out, now, 'sine', 150 - 62 * power, 44, 0.2 + 0.14 * power, 0.35 + 0.6 * power);
        this.ring(out, now, [310 * wild(0.08), 497, 731].map((f) => f * (1.15 - 0.4 * power)), 0.22 + 0.2 * power, 0.05 + 0.07 * power);
        this.burst(out, now, 0.05, 0.25 + 0.3 * power, 'lowpass', 1300, 1);
        break;
      case 'collapse':
        this.tone(out, now, 'sine', 74, 24, 1.1, 1.3);
        this.burst(out, now, 1.3, 0.95, 'lowpass', 850, 0.7, 110);
        for (let i = 0; i < 9; i++) this.ring(out, now + 0.06 + Math.random() * 0.7, [260 * wild(0.8), 590 * wild(0.5)], 0.2, 0.075);
        break;
      case 'otterHit':
        this.tone(out, now, 'triangle', 720 * wild(0.15), 520, 0.09, 0.16);
        this.burst(out, now, 0.03, 0.25, 'lowpass', 1000, 1);
        break;
      case 'otterDown':
        this.tone(out, now, 'triangle', 640, 200, 0.55, 0.3);
        this.tone(out, now + 0.12, 'sine', 90, 50, 0.4, 0.6);
        break;
      case 'gear':
        this.burst(out, now, 0.02, 0.25, 'bandpass', 2300, 3);
        this.burst(out, now + 0.09, 0.03, 0.3, 'bandpass', 1500, 3);
        break;
      case 'work':
        this.ring(out, now, [900 * wild(0.2), 1480 * wild(0.2)], 0.07, 0.045);
        this.burst(out, now, 0.014, 0.14, 'bandpass', 2600, 2);
        break;
      case 'built':
        this.tone(out, now, 'sine', 170, 90, 0.12, 0.45);
        this.ring(out, now, [520, 780], 0.16, 0.06);
        break;
      case 'power':
        this.tone(out, now, 'sawtooth', 60, 190, 0.7, 0.2, 700);
        this.tone(out, now + 0.5, 'triangle', 392, 392, 0.4, 0.12);
        this.tone(out, now + 0.6, 'triangle', 587, 587, 0.5, 0.12);
        break;
      case 'raised':
        // One deep note, as its light comes up again.
        this.tone(out, now + 1, 'sine', 55, 55, 2.6, 0.5);
        this.tone(out, now + 1, 'triangle', 110, 110, 1.8, 0.12);
        break;
      case 'win':
        [294, 370, 440, 587].forEach((f, i) => this.tone(out, now + 0.3 + i * 0.17, 'triangle', f, f, 1.3, 0.17));
        break;
      case 'lose':
        [294, 262, 220, 147].forEach((f, i) => this.tone(out, now + 0.2 + i * 0.32, 'triangle', f, f * 0.98, 1.1, 0.17));
        break;
      case 'click':
        this.burst(out, now, 0.012, 0.16, 'bandpass', 2200, 2);
        break;
      case 'refuse':
        this.tone(out, now, 'square', 150, 120, 0.12, 0.07, 700);
        break;
    }
  }

  /** The alarm: a two-tone horn that sounds until the lever is down, or for at most twelve seconds. */
  private sirens(): void {
    const { audio, master } = this;
    if (!audio || !master || this.alarm) return;
    // `follow` sounds the wails and closes this one to silence the horn.
    const gate = audio.createGain();
    gate.connect(master);
    this.alarm = { gate, left: WAILS, next: audio.currentTime, open: true };
  }

  /** One rise of the horn, a second long. */
  private wail(out: AudioNode, at: number): void {
    const { audio } = this;
    if (!audio) return;
    const gain = audio.createGain();
    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1500;
    gain.gain.value = 0;
    for (const detune of [0, 9]) {
      const o = audio.createOscillator();
      o.type = 'sawtooth';
      o.detune.value = detune;
      o.frequency.setValueAtTime(311, at);
      o.frequency.linearRampToValueAtTime(440, at + 0.5);
      o.connect(filter);
      o.start(at);
      o.stop(at + 1.2);
    }
    gain.gain.setTargetAtTime(0.13, at, 0.03);
    gain.gain.setTargetAtTime(0, at + 0.62, 0.08);
    filter.connect(gain).connect(out);
  }

  /** A shell comes down: a thin tone that sinks and swells, and ends where the blast begins. */
  private whistle(out: AudioNode, at: number, long: number): void {
    const { audio } = this;
    if (!audio) return;
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(1180, at);
    o.frequency.exponentialRampToValueAtTime(520, at + long);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(0.04, at + long * 0.9);
    g.gain.linearRampToValueAtTime(0, at + long);
    o.connect(g).connect(out);
    o.start(at);
    o.stop(at + long + 0.02);
  }

  private tone(out: AudioNode, at: number, type: OscillatorType, from: number, to: number, long: number, loud: number, cut = 0): void {
    const { audio } = this;
    if (!audio) return;
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.type = type;
    o.frequency.setValueAtTime(from, at);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, to), at + long);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(loud, at + Math.min(0.006, long / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, at + long);
    if (cut > 0) {
      const f = audio.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = cut;
      o.connect(f).connect(g);
    } else o.connect(g);
    g.connect(out);
    o.start(at);
    o.stop(at + long + 0.02);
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

  /** Struck steel: a few partials that die away. */
  private ring(out: AudioNode, at: number, partials: readonly number[], long: number, loud: number): void {
    partials.forEach((f, i) => this.tone(out, at, 'sine', f, f * 0.995, long / (1 + i * 0.35), loud / (1 + i * 0.4)));
  }
}
