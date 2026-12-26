/** The autocannon: a rotary gun of six barrels in an angular armoured turret, 2 x 2. What a round does to a monster follows the game's own numbers. */
import { battleConfig } from '../../../src/config';
import { Autocannon, EVERY, type Harm, type Outcome } from '../../../src/ui/look/fx/autocannon';
import type { Guest, Stage } from '../../../src/ui/look/fx';
import type { Tier } from '../../../src/ui/look/tiers.js';
import type { Field, Pack, Place, Trial, Voice } from '../pack';

const tiles = [2, 2] as const;
/** What the gun is to have when it comes into the game: see docs/DECISIONS.md, 2026-12-22 (late night). [for testing] */
const GUN = { second: 100, penetration: 50 };
const DAMAGE = GUN.second * EVERY;
const { monsters, shell: rule, weapons } = battleConfig.battle;
const HITS = weapons.turret?.hitChance ?? 1;
/** The share of the damage that gets through a shell of that value. */
const through = (shell: number): number => rule.least + (1 - rule.least) / (1 + (shell / GUN.penetration) ** 3);

// ---- the sounds: rough, for the rhythm

function noise(audio: BaseAudioContext, out: AudioNode, hiss: AudioBuffer, at: number, type: BiquadFilterType, from: number, to: number, seconds: number, gain: number, q = 0.8): void {
  const source = audio.createBufferSource();
  source.buffer = hiss;
  source.loop = true;
  const filter = audio.createBiquadFilter();
  filter.type = type;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(from, at);
  filter.frequency.exponentialRampToValueAtTime(to, at + seconds);
  const g = audio.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  source.connect(filter).connect(g).connect(out);
  source.start(at, (at * 0.61) % 1.6);
  source.stop(at + seconds + 0.03);
}
function thump(audio: BaseAudioContext, out: AudioNode, at: number, from: number, to: number, seconds: number, gain: number, type: OscillatorType = 'sine'): void {
  const osc = audio.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + seconds);
  const g = audio.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  osc.connect(g).connect(out);
  osc.start(at);
  osc.stop(at + seconds + 0.03);
}
const sounds: Record<string, Voice> = {
  // A low tearing: every shot is torn into five beats, sixty a second, so that twelve shots run into one.
  burst(audio, out, at, power, hiss) {
    for (let i = 0; i < 5; i++) {
      const t = at + i / 60 + 0.0016 * Math.sin(at * 311 + i * 2.4);
      const k = power * (i === 0 ? 1 : 0.72 + 0.16 * Math.sin(at * 97 + i));
      thump(audio, out, t, 104, 52, 0.034, 0.3 * k, 'triangle');
      noise(audio, out, hiss, t, 'lowpass', 1500, 260, 0.024, 0.42 * k);
      noise(audio, out, hiss, t, 'bandpass', 720, 420, 0.018, 0.2 * k, 1.6);
    }
    thump(audio, out, at, 62, 40, 0.13, 0.3 * power);
  },
  bite(audio, out, at, power, hiss) {
    noise(audio, out, hiss, at, 'bandpass', 1500, 500, 0.07, 0.2 * power, 1);
  },
  skip(audio, out, at, power, hiss) {
    thump(audio, out, at, 1900, 1100, 0.16, 0.05 * power, 'triangle');
    noise(audio, out, hiss, at, 'highpass', 4200, 2600, 0.05, 0.08 * power);
  },
  earth(audio, out, at, power, hiss) {
    noise(audio, out, hiss, at, 'lowpass', 700, 180, 0.12, 0.2 * power);
  },
};

type Rest = Parameters<Guest['update']> extends [number, ...infer R] ? R : never;

class Range implements Trial, Harm {
  private guns: Autocannon | null = null;
  /** What each monster has left. */
  private readonly health = new Map<number, number>();
  private random = 4711;
  constructor(private readonly stage: Stage, private readonly field: Field) {}

  /** Not `Math.random`: two films must show the same fight. */
  private chance(): number {
    this.random = (Math.imul(this.random, 1664525) + 1013904223) >>> 0;
    return this.random / 2 ** 32;
  }
  private kind(id: number): { hp: number; share: number } {
    const def = monsters[this.field.kind?.(id) ?? ''];
    return { hp: this.health.get(id) ?? def?.hp ?? 50, share: through(def?.shell ?? 0) };
  }
  hits(): boolean {
    return this.chance() < HITS;
  }
  left(id: number): number {
    const { hp, share } = this.kind(id);
    return Math.ceil(hp / (DAMAGE * share * HITS));
  }
  worn(id: number): number {
    const { hp } = this.kind(id);
    return 1 - hp / (monsters[this.field.kind?.(id) ?? '']?.hp ?? 50);
  }
  /** On average as much gets through as the rule says: a round either bites with all it has, or it skips off and only scratches. */
  strikes(id: number, angle: number, thrown: number): Outcome {
    const { hp, share } = this.kind(id);
    const bites = this.chance() < (share - rule.least) / (1 - rule.least);
    const left = hp - DAMAGE * (bites ? 1 : rule.least);
    if (left > 0) {
      this.health.set(id, left);
      return bites ? 'bites' : 'skips';
    }
    this.health.delete(id);
    this.field.strike([{ id, angle, thrown: 0.12 + thrown, heat: 0 }]);
    return 'kills';
  }
  play(sound: string, at: { x: number; y: number }, power?: number): void {
    this.field.play(sound, at, power);
  }

  set(_weapon: string, _form: string, places: readonly Place[]): void {
    this.guns?.dispose();
    this.health.clear();
    this.random = 4711;
    this.guns = new Autocannon(this.stage, places, this);
  }
  get on(): unknown {
    return this.guns?.on;
  }
  fire(): void {
    this.guns?.fire();
  }
  wind(seconds: number): void {
    this.guns?.wind(seconds);
  }
  ready(): boolean {
    return true;
  }
  over(): boolean {
    return false;
  }
  update(dt: number, ...rest: Rest): void {
    const parts = Math.max(1, Math.ceil(dt * 60 - 1e-6));
    for (let i = 0; i < parts; i++) this.guns?.update(dt / parts, ...rest);
  }
  adapt(tier: Tier): void {
    this.guns?.adapt(tier);
  }
  light(...a: Parameters<Guest['light']>): void {
    this.guns?.light(...a);
  }
  draw(...a: Parameters<Guest['draw']>): void {
    this.guns?.draw(...a);
  }
  dispose(): void {
    this.guns?.dispose();
    this.guns = null;
  }
}

export const pack: Pack = {
  weapons: [
    {
      id: 'autocannon',
      name: '기관포',
      row: true,
      forms: [
        { id: 'rotary', name: '회전식', idea: '각진 장갑 상자 둘 사이에 짧고 굵은 여섯 총열이 걸려 있습니다. 뒤의 큰 드럼에서 포탄이 위의 열린 홈을 지나 총으로 들어가고, 안쪽 모서리의 장전함으로 수달이 채웁니다.', tiles },
      ],
    },
  ],
  sounds,
  make: (stage, field) => new Range(stage, field),
};
