/**
 * The multiple rocket launcher. The thermobaric gun was dropped as a weapon (2026-12-25): the page no longer offers it, its
 * code and sounds stay for whoever wants its blast.
 */
import { Rockets, type Harm } from '../../../src/ui/look/fx/rockets';
import { Thermobaric } from '../../../src/ui/look/fx/thermobaric';
import type { Tier } from '../../../src/ui/look/tiers.js';
import type { Guest, Stage } from '../../../src/ui/look/fx';
import type { GunForm } from '../../../src/ui/look/models/kit/thermobaric.js';
import type { Field, Pack, Place, Trial, Voice } from '../pack';

const tiles = [2, 3] as const;
/** The launcher turns about the middle of its front 2 x 2, half a tile further out than the middle of its block. */
const ringOf = (p: Place): Place => ({ ...p, x: p.x + 0.5 * Math.cos(p.angle), y: p.y + 0.5 * Math.sin(p.angle) });

// ---- the sounds

/** A filtered breath of noise: from one pitch to another, up and down again. */
function breath(audio: BaseAudioContext, out: AudioNode, noise: AudioBuffer, at: number, o: { type: BiquadFilterType; from: number; to: number; q?: number; up: number; hold?: number; down: number; gain: number; offset?: number }): void {
  const source = audio.createBufferSource();
  source.buffer = noise;
  source.loop = true;
  const filter = audio.createBiquadFilter();
  filter.type = o.type;
  filter.Q.value = o.q ?? 0.7;
  const end = at + o.up + (o.hold ?? 0) + o.down;
  filter.frequency.setValueAtTime(o.from, at);
  filter.frequency.exponentialRampToValueAtTime(o.to, end);
  const gain = audio.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(o.gain, at + o.up);
  gain.gain.setValueAtTime(o.gain, at + o.up + (o.hold ?? 0));
  gain.gain.exponentialRampToValueAtTime(0.0001, end);
  source.connect(filter).connect(gain).connect(out);
  source.start(at, o.offset ?? (at * 0.37) % 1.7);
  source.stop(end + 0.05);
}
function tone(audio: BaseAudioContext, out: AudioNode, at: number, o: { type?: OscillatorType; from: number; to: number; seconds: number; gain: number; up?: number }): void {
  const osc = audio.createOscillator();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.from, at);
  osc.frequency.exponentialRampToValueAtTime(o.to, at + o.seconds);
  const gain = audio.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(o.gain, at + (o.up ?? 0.006));
  gain.gain.exponentialRampToValueAtTime(0.0001, at + o.seconds);
  osc.connect(gain).connect(out);
  osc.start(at);
  osc.stop(at + o.seconds + 0.05);
}

const sounds: Record<string, Voice> = {
  /** A rocket falls into its place. */
  seat(audio, out, at, power, noise) {
    tone(audio, out, at, { type: 'triangle', from: 190, to: 74, seconds: 0.16, gain: 0.28 * power });
    breath(audio, out, noise, at, { type: 'bandpass', from: 1900, to: 700, q: 2.4, up: 0.003, down: 0.09, gain: 0.3 * power });
  },
  /** Heavy iron is moved by oil pressure. */
  hoist(audio, out, at, power, noise) {
    tone(audio, out, at, { type: 'sawtooth', from: 58, to: 86, seconds: 0.9, gain: 0.05 * power, up: 0.15 });
    breath(audio, out, noise, at, { type: 'bandpass', from: 420, to: 760, q: 3, up: 0.12, hold: 0.45, down: 0.3, gain: 0.12 * power });
  },
  ram(audio, out, at, power, noise) {
    tone(audio, out, at, { type: 'triangle', from: 120, to: 44, seconds: 0.34, gain: 0.42 * power });
    breath(audio, out, noise, at, { type: 'bandpass', from: 1300, to: 380, q: 1.6, up: 0.004, down: 0.2, gain: 0.4 * power });
  },
  /** What lies under all twelve: one long roar. */
  salvo(audio, out, at, power, noise) {
    breath(audio, out, noise, at, { type: 'lowpass', from: 420, to: 170, up: 0.12, hold: 2.1, down: 1.5, gain: 0.55 * power });
    breath(audio, out, noise, at + 0.05, { type: 'bandpass', from: 1500, to: 600, q: 0.5, up: 0.2, hold: 1.9, down: 1.3, gain: 0.13 * power });
  },
  /** One rocket tears away. */
  launch(audio, out, at, power, noise) {
    breath(audio, out, noise, at, { type: 'bandpass', from: 2600, to: 340, q: 0.9, up: 0.018, hold: 0.05, down: 0.85, gain: 0.62 * power });
    breath(audio, out, noise, at, { type: 'highpass', from: 3200, to: 1800, up: 0.008, down: 0.24, gain: 0.16 * power });
    tone(audio, out, at, { from: 112, to: 46, seconds: 0.32, gain: 0.4 * power });
  },
  /** One strikes. */
  crump(audio, out, at, power, noise) {
    tone(audio, out, at, { from: 96, to: 30, seconds: 0.55, gain: 0.72 * power });
    breath(audio, out, noise, at, { type: 'lowpass', from: 2400, to: 130, up: 0.004, down: 0.75, gain: 0.8 * power });
    breath(audio, out, noise, at + 0.14, { type: 'bandpass', from: 1500, to: 500, q: 0.8, up: 0.1, down: 0.8, gain: 0.07 * power });
  },
  cannon(audio, out, at, power, noise) {
    tone(audio, out, at, { from: 104, to: 27, seconds: 0.95, gain: 0.95 * power });
    breath(audio, out, noise, at, { type: 'lowpass', from: 3800, to: 110, up: 0.003, down: 1.15, gain: 0.95 * power });
    breath(audio, out, noise, at + 0.05, { type: 'bandpass', from: 700, to: 180, q: 0.6, up: 0.1, down: 1.9, gain: 0.22 * power });
  },
  /** The great rocket takes its time. */
  rise(audio, out, at, power, noise) {
    breath(audio, out, noise, at, { type: 'lowpass', from: 300, to: 900, up: 0.18, hold: 0.7, down: 1.4, gain: 0.8 * power });
    breath(audio, out, noise, at, { type: 'bandpass', from: 900, to: 2400, q: 0.7, up: 0.25, hold: 0.5, down: 1.2, gain: 0.26 * power });
    tone(audio, out, at, { from: 62, to: 40, seconds: 1.5, gain: 0.4 * power, up: 0.1 });
  },
  /** The shell opens: a dull crack, and the mist hisses out. */
  burst(audio, out, at, power, noise) {
    tone(audio, out, at, { type: 'triangle', from: 240, to: 70, seconds: 0.18, gain: 0.4 * power });
    breath(audio, out, noise, at, { type: 'bandpass', from: 1700, to: 500, q: 1.2, up: 0.003, down: 0.16, gain: 0.5 * power });
    breath(audio, out, noise, at + 0.04, { type: 'highpass', from: 5200, to: 2600, up: 0.12, hold: 0.45, down: 0.3, gain: 0.075 * power });
  },
  /** The fire runs through it. */
  inferno(audio, out, at, power, noise) {
    // First the air is drawn in, for a blink; then all at once.
    tone(audio, out, at + 0.02, { from: 74, to: 19, seconds: 2.4, gain: 1.15 * power, up: 0.02 });
    tone(audio, out, at + 0.02, { from: 128, to: 34, seconds: 0.8, gain: 0.7 * power, up: 0.01 });
    breath(audio, out, noise, at, { type: 'lowpass', from: 3000, to: 70, up: 0.03, hold: 0.12, down: 3.2, gain: 1.15 * power });
    breath(audio, out, noise, at + 0.25, { type: 'bandpass', from: 420, to: 120, q: 0.5, up: 0.4, hold: 0.5, down: 2.8, gain: 0.4 * power });
    // The ring goes by.
    breath(audio, out, noise, at + 0.42, { type: 'bandpass', from: 2300, to: 300, q: 0.7, up: 0.07, down: 0.6, gain: 0.32 * power });
  },
};

type Rest = Parameters<Guest['update']> extends [number, ...infer R] ? R : never;

class Fire implements Trial {
  private on: (Guest & { ready(): boolean; fire(): void; wind(seconds: number): void }) | null = null;
  constructor(private readonly stage: Stage, private readonly field: Field) {}

  set(weapon: string, form: string, places: readonly Place[]): void {
    this.on?.dispose();
    const harm: Harm = this.field;
    this.on = weapon === 'rockets' ? new Rockets(this.stage, places.map((p) => ({ ...ringOf(p), plate: form !== 'front' })), harm) : new Thermobaric(this.stage, form as GunForm, places, harm);
  }
  fire(): void {
    this.on?.fire();
  }
  aimFor(x: number, y: number): void {
    if (this.on instanceof Rockets) this.on.aimFor(x, y);
  }
  wind(seconds: number): void {
    this.on?.wind(seconds);
  }
  ready(): boolean {
    return this.on?.ready() ?? true;
  }
  over(): boolean {
    return this.on?.over() ?? false;
  }
  update(dt: number, ...rest: Rest): void {
    // A slow picture may stand for a long time: what happens in it happens in its order.
    const parts = Math.max(1, Math.ceil(dt * 30 - 1e-6));
    for (let i = 0; i < parts; i++) this.on?.update(dt / parts, ...rest);
  }
  adapt(tier: Tier): void {
    this.on?.adapt?.(tier);
  }
  sweep(x: number, y: number): { x: number; y: number; k: number } | null {
    return this.on instanceof Rockets ? this.on.sweep(x, y) : null;
  }
  light(...a: Parameters<Guest['light']>): void {
    this.on?.light(...a);
  }
  draw(...a: Parameters<Guest['draw']>): void {
    this.on?.draw(...a);
  }
  dispose(): void {
    this.on?.dispose();
    this.on = null;
  }
}

export const pack: Pack = {
  weapons: [
    {
      id: 'rockets',
      name: '다연장 로켓',
      forms: [
        { id: 'tubes', name: '후폭풍 뒤로', idea: '관 뒤의 경사 철판이 불을 받아 뒤쪽 위로 가파르게 쳐 올립니다. 앞쪽 불꽃과 연기도 함께 나옵니다. 0.15초마다 한 발.', tiles },
        { id: 'front', name: '앞쪽만', idea: '철판도 후폭풍도 없습니다. 관마다 앞으로 뿜는 짧은 불꽃과 연기만 있습니다. 0.15초마다 한 발.', tiles },
      ],
    },
  ],
  sounds,
  make: (stage, field) => new Fire(stage, field),
};
