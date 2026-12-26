/** The autocannon: four bodies to choose from, one way of firing. What a round does to a monster follows the game's own numbers. */
import { battleConfig } from '../../../src/config';
import { Autocannon, type Harm, type Outcome } from '../../../src/ui/look/fx/autocannon';
import type { Guest, Stage } from '../../../src/ui/look/fx';
import type { Tier } from '../../../src/ui/look/tiers.js';
import type { CannonForm } from '../../../src/ui/look/models/kit/autocannon.js';
import type { Field, Pack, Place, Trial, Voice } from '../pack';

const tiles = [1, 1] as const;
/** What the gun is to have when it comes into the game: see docs/DECISIONS.md, 2026-12-22 (late night). [for testing] */
const GUN = { damage: 25, penetration: 50 };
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
/** A blow, the crack of the muzzle over it, and the iron of the breech that slams shut behind. */
const hammer = (low: number, crack: number, iron: number): Voice => (audio, out, at, power, hiss) => {
  thump(audio, out, at, low * 1.9, low * 0.62, 0.15, 0.62 * power);
  noise(audio, out, hiss, at, 'lowpass', 3400, 260, 0.13, 0.55 * power);
  noise(audio, out, hiss, at, 'bandpass', crack, crack * 0.4, 0.05, 0.4 * power, 1.1);
  thump(audio, out, at + 0.105, iron, iron * 0.8, 0.045, 0.07 * power, 'square');
  noise(audio, out, hiss, at + 0.105, 'bandpass', 2600, 1700, 0.04, 0.12 * power, 3);
};
const sounds: Record<string, Voice> = {
  naval: hammer(74, 2100, 330),
  twin: hammer(84, 2500, 390),
  casemate: hammer(80, 1900, 300),
  revolver: hammer(64, 1700, 260),
  flanked: hammer(76, 2200, 340),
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
    return Math.ceil(hp / (GUN.damage * share * HITS));
  }
  /** On average as much gets through as the rule says: a round either bites with all it has, or it skips off and only scratches. */
  strikes(id: number, angle: number): Outcome {
    const { hp, share } = this.kind(id);
    const bites = this.chance() < (share - rule.least) / (1 - rule.least);
    const left = hp - GUN.damage * (bites ? 1 : rule.least);
    if (left > 0) {
      this.health.set(id, left);
      return bites ? 'bites' : 'skips';
    }
    this.health.delete(id);
    this.field.strike([{ id, angle, thrown: 0.12, heat: 0 }]);
    return 'kills';
  }
  play(sound: string, at: { x: number; y: number }, power?: number): void {
    this.field.play(sound, at, power);
  }

  set(_weapon: string, form: string, places: readonly Place[]): void {
    this.guns?.dispose();
    this.health.clear();
    this.random = 4711;
    this.guns = new Autocannon(this.stage, form as CannonForm, places, this);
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
        { id: 'naval', name: '가', idea: '열린 함포. 긴 포신 하나가 굵은 통 안에서 물러나고, 양옆으로 젖혀진 방패 두 장이 섭니다. 포탄은 왼쪽 쟁반에 나란히 누워 한 발씩 들어갑니다.', tiles },
        { id: 'twin', name: '나', idea: '좁은 몸통 양쪽 바깥에 포가 하나씩. 왼쪽, 오른쪽이 번갈아 쏩니다. 포탄은 가운데 열린 상자에 놓입니다.', tiles },
        { id: 'casemate', name: '다', idea: '비스듬한 철판으로 덮인 낮은 포탑에 가는 포신 하나. 포탄 상자는 오른쪽 옆구리에 붙어 있습니다.', tiles },
        { id: 'revolver', name: '라', idea: '열린 틀 안에서 홈이 파인 약실 여섯 개짜리 원통이 한 발마다 한 칸씩 돕니다. 앞에는 굵은 포신 하나, 탄띠는 왼쪽에서 올라옵니다.', tiles },
        { id: 'flanked', name: '마', idea: '각진 장갑 상자 둘 사이에 여섯 총열이 걸려 있고, 뒤의 큰 드럼에서 포탄이 위로 넘어 들어갑니다.', tiles },
      ],
    },
  ],
  sounds,
  make: (stage, field) => new Range(stage, field),
};
