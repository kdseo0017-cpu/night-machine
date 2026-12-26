/** The thermite gun: what it throws does not strike, it burns. */
import type { Guest, Stage } from '../../../src/ui/look/fx';
import { Thermite } from '../../../src/ui/look/fx/thermite';
import type { Field, Pack, Place, Trial, Voice } from '../pack';

// ---- the sounds

function breath(audio: BaseAudioContext, out: AudioNode, noise: AudioBuffer, at: number, o: { type: BiquadFilterType; from: number; to: number; q?: number; up: number; hold?: number; down: number; gain: number }): void {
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
  source.start(at, (at * 0.37) % 1.7);
  source.stop(end + 0.05);
}
function tone(audio: BaseAudioContext, out: AudioNode, at: number, o: { type?: OscillatorType; from: number; to: number; seconds: number; gain: number }): void {
  const osc = audio.createOscillator();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.from, at);
  osc.frequency.exponentialRampToValueAtTime(o.to, at + o.seconds);
  const gain = audio.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(o.gain, at + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + o.seconds);
  osc.connect(gain).connect(out);
  osc.start(at);
  osc.stop(at + o.seconds + 0.05);
}
const sounds: Record<string, Voice> = {
  /** A dull heavy throw: low pressure, much iron. */
  throw(audio, out, at, power, noise) {
    tone(audio, out, at, { from: 88, to: 30, seconds: 0.5, gain: 0.9 * power });
    breath(audio, out, noise, at, { type: 'lowpass', from: 900, to: 110, up: 0.006, down: 0.5, gain: 0.7 * power });
    tone(audio, out, at + 0.07, { type: 'triangle', from: 150, to: 62, seconds: 0.3, gain: 0.2 * power });
  },
  crack(audio, out, at, power, noise) {
    breath(audio, out, noise, at, { type: 'highpass', from: 2600, to: 900, up: 0.002, down: 0.09, gain: 0.5 * power });
    tone(audio, out, at, { type: 'triangle', from: 420, to: 120, seconds: 0.1, gain: 0.25 * power });
  },
  /** One lump strikes, and boils. */
  hiss(audio, out, at, power, noise) {
    breath(audio, out, noise, at, { type: 'highpass', from: 5200, to: 3000, up: 0.012, hold: 0.25, down: 1.5, gain: 0.1 * power });
    breath(audio, out, noise, at, { type: 'bandpass', from: 1800, to: 700, q: 1.5, up: 0.004, down: 0.16, gain: 0.16 * power });
    breath(audio, out, noise, at + 0.2, { type: 'bandpass', from: 7000, to: 4200, q: 2, up: 0.4, hold: 2.6, down: 2.2, gain: 0.03 * power });
  },
  block(audio, out, at, power, noise) {
    tone(audio, out, at, { type: 'triangle', from: 130, to: 48, seconds: 0.3, gain: 0.34 * power });
    breath(audio, out, noise, at, { type: 'bandpass', from: 1500, to: 420, q: 1.6, up: 0.004, down: 0.17, gain: 0.3 * power });
  },
  roll(audio, out, at, power, noise) {
    breath(audio, out, noise, at, { type: 'bandpass', from: 380, to: 620, q: 3, up: 0.1, hold: 0.9, down: 0.25, gain: 0.13 * power });
  },
};

type Rest = Parameters<Guest['update']> extends [number, ...infer R] ? R : never;

class Rain implements Trial {
  private on: Thermite | null = null;
  constructor(private readonly stage: Stage, private readonly field: Field) {}
  set(_weapon: string, _form: string, places: readonly Place[]): void {
    this.on?.dispose();
    this.on = new Thermite(this.stage, places, this.field);
  }
  fire(): void {
    this.on?.fire();
  }
  wind(seconds: number): void {
    this.on?.wind(seconds);
  }
  ready(): boolean {
    return this.on?.ready() ?? true;
  }
  hotAir(): number {
    return this.on?.hotAir() ?? 0;
  }
  over(): boolean {
    return this.on?.over() ?? false;
  }
  update(dt: number, ...rest: Rest): void {
    const parts = Math.max(1, Math.ceil(dt * 30 - 1e-6));
    for (let i = 0; i < parts; i++) this.on?.update(dt / parts, ...rest);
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
      id: 'thermite',
      name: '테르밋포',
      shells: 3,
      forms: [{ id: 'rain', name: '가', idea: '도가니에서 고급 연료를 태워 쇳물로 만들고, 압축 가스로 한 덩이를 높이 던집니다. 덩이는 공중에서 찢어지고, 타는 쇳덩이가 비스듬히 쏟아져 달라붙어 껍질을 달굽니다.', tiles: [2, 2] }],
    },
  ],
  sounds,
  make: (stage, field) => new Rain(stage, field),
};
