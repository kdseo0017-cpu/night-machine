/** Every sound is made here from noise and oscillators; there are no sound files. */
import type { Spot } from './session';

export type SoundName =
  | 'alarm'
  | 'leverDown'
  | 'leverUp'
  | 'relay'
  | 'lampOn'
  | 'wake'
  | 'turret'
  | 'otterGun'
  | 'mortar'
  | 'flame'
  | 'blast'
  | 'hit'
  | 'death'
  | 'wallHit'
  | 'collapse'
  | 'otterHit'
  | 'otterDown'
  | 'gear'
  | 'work'
  | 'built'
  | 'power'
  | 'breaker'
  | 'cleared'
  | 'win'
  | 'lose'
  | 'click'
  | 'refuse';

/** Shortest time between two sounds of a kind, in seconds, so that a crowd does not turn into a roar. */
const GAP: Partial<Record<SoundName, number>> = {
  turret: 0.045,
  otterGun: 0.06,
  hit: 0.05,
  death: 0.07,
  wallHit: 0.055,
  relay: 0.05,
  lampOn: 0.05,
  otterHit: 0.12,
  work: 0.11,
  gear: 0.2,
  built: 0.08,
};

/** Seconds the alarm sounds when nobody pulls the lever, one wail each. */
const WAILS = 12;

export class Sound {
  private audio: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private hum: { gain: GainNode; filter: BiquadFilterNode } | null = null;
  /** The alarm: wails still to come, when the next one is due, and the gate that silences it. */
  private alarm: { gate: GainNode; left: number; next: number; open: boolean } | null = null;
  /** The lever scene's strength the hum was last set for. */
  private humAt = 0;
  private readonly last = new Map<SoundName, number>();
  private volume = 0.7;
  private muted = false;
  /** Middle of the screen and half its width in tiles, for left and right. */
  ear = { x: 0, half: 20 };

  /** Browsers allow sound only after the player's first click or key. */
  start(): void {
    if (this.audio) {
      void this.audio.resume();
      return;
    }
    if (typeof AudioContext === 'undefined') return;
    const audio = new AudioContext();
    const master = audio.createGain();
    const squeeze = audio.createDynamicsCompressor();
    squeeze.threshold.value = -16;
    squeeze.ratio.value = 5;
    squeeze.attack.value = 0.003;
    squeeze.release.value = 0.16;
    master.connect(squeeze).connect(audio.destination);
    const noise = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.audio = audio;
    this.master = master;
    this.noise = noise;
    this.setVolume(this.volume, this.muted);

    // The generator's hum never stops; it deepens with the lever down.
    const gain = audio.createGain();
    const filter = audio.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 130;
    gain.gain.value = 0.05;
    for (const [type, f] of [['sawtooth', 47], ['sawtooth', 47.6], ['sine', 94]] as const) {
      const o = audio.createOscillator();
      o.type = type;
      o.frequency.value = f;
      o.connect(filter);
      o.start();
    }
    filter.connect(gain).connect(master);
    this.hum = { gain, filter };
  }

  setVolume(volume: number, muted: boolean): void {
    this.volume = volume;
    this.muted = muted;
    if (this.audio && this.master) this.master.gain.setTargetAtTime(muted ? 0 : volume * volume * 1.1, this.audio.currentTime, 0.03);
  }

  /** Follows the state: the hum with the lever, and the alarm until the lever is down; a pause only holds it. */
  follow(combat: number, alarmOn: boolean, paused: boolean): void {
    const { audio, hum } = this;
    if (!audio || !hum) return;
    // Called on every frame: only real changes reach the audio graph.
    if (Math.abs(combat - this.humAt) > 0.01) {
      this.humAt = combat;
      hum.gain.gain.setTargetAtTime(0.045 + 0.07 * combat, audio.currentTime, 0.4);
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

  /** Nothing sounds while the page is out of sight. */
  sleep(asleep: boolean): void {
    if (asleep) void this.audio?.suspend();
    else void this.audio?.resume();
  }

  play(name: SoundName, at?: Spot, power = 1): void {
    const { audio } = this;
    if (!audio || !this.master || audio.state !== 'running') return;
    const now = audio.currentTime;
    if (now - (this.last.get(name) ?? -1) < (GAP[name] ?? 0.02)) return;
    this.last.set(name, now);
    const off = at ? (at.x - this.ear.x) / this.ear.half : 0;
    const out = audio.createGain();
    out.gain.value = at ? 1 / (1 + Math.max(0, Math.abs(off) - 0.6)) : 1;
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
      case 'turret':
        this.burst(out, now, 0.06, 0.6, 'bandpass', 1250 * wild(0.2), 0.8);
        this.burst(out, now, 0.012, 0.5, 'highpass', 3600, 1);
        this.tone(out, now, 'triangle', 190 * wild(0.12), 58, 0.1, 0.62);
        break;
      case 'otterGun':
        this.burst(out, now, 0.035, 0.42, 'highpass', 2100 * wild(0.2), 0.8);
        this.tone(out, now, 'triangle', 360 * wild(0.12), 120, 0.05, 0.28);
        break;
      case 'mortar':
        this.tone(out, now, 'sine', 150, 42, 0.34, 1);
        this.burst(out, now, 0.12, 0.55, 'lowpass', 900, 1);
        this.tone(out, now + 0.35, 'sine', 1500, 640, 0.62, 0.035);
        break;
      case 'flame':
        this.burst(out, now, 0.32, 0.2, 'lowpass', 700 * wild(0.2), 0.7);
        break;
      case 'blast':
        this.tone(out, now, 'sine', 105, 27, 0.75, 1.25);
        this.burst(out, now, 0.75, 1, 'lowpass', 620, 0.7, 90);
        this.burst(out, now, 0.05, 0.7, 'highpass', 1800, 1);
        this.burst(out, now + 0.12, 0.6, 0.18, 'bandpass', 2600, 0.6);
        break;
      case 'hit':
        this.burst(out, now, 0.025, 0.2, 'bandpass', 2500 * wild(0.4), 2);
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
      case 'cleared':
        [294, 370, 440].forEach((f, i) => this.tone(out, now + i * 0.13, 'triangle', f, f, 0.6, 0.15));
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
