/**
 * The listening board: every effect of the game as a button, mixes as in a fight, and two other ways for each weapon.
 * `node tools/build.mjs board`; tools/sound-measure.mjs measures the sounds with the same page.
 */
import type { Facts } from '../../src/ui/music/situation';
import type { Spot } from '../../src/ui/session';
import { SEAM, loudness, type StoreId } from '../../src/ui/sfx/store';
import { EFFECTS, RUNNING, STEP_BACK, type Effect, type EffectId, type RunningId } from '../../src/ui/sfx/table';
import { Sound, type SoundName, type Volumes } from '../../src/ui/sound';
import { VERSIONS, type Version } from './versions';

const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

/** What is heard in the order of the work, in the director's words. */
const GROUPS: readonly [string, string, readonly (readonly [EffectId, string])[]][] = [
  ['클릭과 명령', '가장 자주 듣는 소리입니다. 여러 번 빠르게 눌러 보십시오.', [['click', '버튼 · 탭'], ['place', '건설 놓기'], ['cancel', '취소'], ['refuse', '안 됨'], ['speed', '배속'], ['pause', '일시정지'], ['breaker', '전기 부족 알림']]],
  ['레버와 신호', '레버를 내리면 발전기 울림도 함께 가라앉습니다.', [['leverDown', '전투 레버 내림'], ['leverUp', '전투 레버 올림'], ['alarm', '습격 경보'], ['warning', '어둠 예고 (멀리서)'], ['notice', '알림 (연구 끝 등)'], ['relay', '전등 꺼짐'], ['lampOn', '전등 켜짐'], ['wake', '포탑 깨어남'], ['powerOn', '발전기 켜짐'], ['powerOff', '발전기 꺼짐'], ['raised', '발전기 단계 올림'], ['darkFalls', '어둠이 옴'], ['lightReturns', '빛이 돌아옴'], ['lost', '패배']]],
  ['전투', '벽이 무너지는 소리와 수달이 쓰러지는 소리는 다른 소리를 누르고 들립니다.', [['wallHit', '벽 맞음'], ['collapse', '벽 무너짐'], ['death', '괴이 죽음'], ['hit', '총알 맞음'], ['glance', '총알 튕김'], ['otterHit', '수달 맞음'], ['otterDown', '수달 쓰러짐'], ['gear', '무장'], ['wave', '충격파']]],
  ['작업', '화면을 가까이 했을 때만 들립니다.', [['dig', '캐기'], ['dug', '캐기 끝 · 굴착기'], ['crush', '궤도에 깔린 돌'], ['build', '건설 중'], ['mend', '수리 중'], ['built', '건설 끝'], ['machine', '작업대'], ['smelt', '제련기'], ['cook', '조리대'], ['refine', '정제기'], ['anchorUp', '앵커 접기 (5초)'], ['anchorDown', '앵커 내리기 (5초)'], ['driveOff', '출발']]],
];

type WeaponId = keyof typeof VERSIONS;
/** For each weapon: its name, what each version is after, and how it is played alone. */
const WEAPONS: readonly { id: WeaponId; name: string; after: readonly [string, string, string]; alone: (f: Fight) => void }[] = [
  { id: 'turret', name: '기본 포탑', after: ['중간 구경, 딱딱한 단발', '묵직한 대포, 긴 울림', '못 박는 기계, 울림 없음'], alone: (f) => f.burst(6, 0.5, () => f.sound.play('turret')) },
  { id: 'otter', name: '수달 총', after: ['가볍고 빠른 소총', '천으로 감싼 듯 먹먹한 소리', '들판에 메아리치는 사냥총'], alone: (f) => f.burst(5, 0.625, () => f.sound.play('otterGun')) },
  { id: 'mortar', name: '박격포', after: ['둔한 발사, 낮은 폭발', '포신이 울리고 흙이 쏟아짐', '압축 공기로 쏘고 짧게 터짐'], alone: (f) => f.shell({ x: 0, y: 0 }) },
  { id: 'flame', name: '화염방사 포탑', after: ['압력으로 뿜는 불길', '꿀렁이며 튀는 액체 불', '좁고 센 절단 토치'], alone: (f) => f.jet({ x: 0, y: 0 }) },
  { id: 'guns', name: '기관포', after: ['낮게 긁는 빽빽한 소리', '한 발씩 들리는 두 망치', '천이 찢기듯 이어지는 톱'], alone: (f) => f.saw({ x: 0, y: 0 }, 2.5) },
];
const LETTERS = ['가', '나', '다'] as const;

/** A fight as the game would sound it, without the game: guns that fire by their own clocks, and what comes back. */
class Fight {
  /** 'swarm' is only for the measurements: more than any base has. */
  kind: '' | 'small' | 'big' | 'guns' | 'swarm' = '';
  speed = 1;
  private readonly guns: { name: EffectId; at: Spot; every: number; left: number }[] = [];
  private readonly due: { left: number; what: () => void }[] = [];
  private readonly jets = new Map<Spot, number>();
  private readonly saws = new Map<Spot, number>();
  private flames: { at: Spot; left: number }[] = [];
  private cannons: { at: Spot; left: number }[] = [];
  private lose = { wall: 4, otter: 9 };

  constructor(readonly sound: Sound) {}

  go(kind: Fight['kind'], speed: number): void {
    this.stop();
    this.kind = kind;
    this.speed = speed;
    if (!kind) return;
    const place = (): Spot => ({ x: Math.random() * 24 - 12, y: Math.random() * 12 - 6 });
    const [turrets, otters, mortars, flames] = kind === 'small' ? [3, 2, 0, 0] : kind === 'swarm' ? [40, 9, 10, 12] : [10, 4, 2, 3];
    const add = (n: number, name: EffectId, every: number): void => {
      for (let i = 0; i < n; i++) this.guns.push({ name, at: place(), every, left: Math.random() * every });
    };
    add(turrets, 'turret', 0.5);
    add(otters, 'otterGun', 0.625);
    add(mortars, 'mortar', 4);
    this.flames = Array.from({ length: flames }, (_, i) => ({ at: place(), left: i * 1.4 }));
    this.cannons = kind === 'guns' ? [{ at: { x: -5, y: 0 }, left: 0.5 }, { at: { x: 6, y: 2 }, left: 2 }] : kind === 'swarm' ? Array.from({ length: 8 }, (_, i) => ({ at: place(), left: i * 0.3 })) : [];
    this.lose = { wall: 4, otter: 9 };
  }

  stop(): void {
    this.kind = '';
    this.speed = 1;
    this.guns.length = this.due.length = this.flames.length = this.cannons.length = 0;
    this.jets.clear();
    this.saws.clear();
  }

  later(seconds: number, what: () => void): void {
    this.due.push({ left: seconds, what });
  }
  burst(times: number, every: number, what: () => void): void {
    for (let i = 0; i < times; i++) this.later(i * every, what);
  }
  /** Out of the tube, a second in the air, down among them. */
  shell(at: Spot): void {
    this.sound.play('mortar', at);
    const to = { x: at.x + 3, y: at.y - 6 };
    this.later(0.45, () => this.sound.play('fall', to, 1, 0.55 / this.speed));
    this.later(1, () => this.sound.play('blast', to));
  }
  jet(at: Spot): void {
    this.sound.play('ignite', at);
    this.jets.set(at, 3);
  }
  saw(at: Spot, seconds: number): void {
    this.sound.play('gunsUp', at);
    this.saws.set(at, seconds);
  }

  step(real: number): void {
    const { sound } = this;
    sound.speed = this.speed;
    const passed = real * this.speed;
    for (const d of [...this.due]) {
      d.left -= passed;
      if (d.left > 0) continue;
      this.due.splice(this.due.indexOf(d), 1);
      d.what();
    }
    for (const [map, name] of [[this.jets, 'dies'], [this.saws, 'gunsDown']] as const) {
      for (const [at, left] of map) {
        if (left > passed) map.set(at, left - passed);
        else {
          map.delete(at);
          sound.play(name, at);
        }
      }
    }
    sound.run({ flame: [...this.jets.keys()], guns: [...this.saws.keys()] });
    if (!this.kind) return;
    const often = (perSecond: number): boolean => Math.random() < perSecond * passed;
    const near = (): Spot => ({ x: Math.random() * 28 - 14, y: Math.random() * 14 - 7 });
    for (const g of this.guns) {
      g.left -= passed;
      if (g.left > 0) continue;
      g.left += g.every;
      if (g.name === 'mortar') this.shell(g.at);
      else {
        sound.play(g.name, g.at);
        if (Math.random() < 0.8) this.later(0.1, () => sound.play(Math.random() < 0.3 ? 'glance' : 'hit', near()));
      }
    }
    for (const f of this.flames) if ((f.left -= passed) <= 0) (f.left = 6), this.jet(f.at);
    for (const c of this.cannons) if ((c.left -= passed) <= 0) (c.left = 5 + Math.random() * 2), this.saw(c.at, 2.5 + Math.random() * 2);
    const big = this.kind !== 'small';
    // Two hundred at the walls strike and fall in every picture.
    for (let i = 0; i < (this.kind === 'swarm' ? 6 : 1); i++) {
      if (often(big ? 3 : 0.6)) sound.play('death', near());
      if (often(big ? 5 : 0.8)) sound.play('wallHit', near(), Math.random());
    }
    if (!big) return;
    if ((this.lose.wall -= passed) <= 0) {
      this.lose.wall = 7;
      this.needed('collapse', near());
    }
    if ((this.lose.otter -= passed) <= 0) {
      this.lose.otter = 13;
      this.needed('otterDown', near());
    }
  }
  /** A wall falls or an otter goes down: the music makes way too, as in the game. */
  needed(id: 'collapse' | 'otterDown', at?: Spot): void {
    this.sound.play(id, at);
    this.sound.music.makeWay();
  }
}

/** The sound of the game with a fight, and the music under it when it is wanted. */
class Desk {
  readonly sound = new Sound();
  readonly fight = new Fight(this.sound);
  lever = false;
  /** Seconds for which the horn may sound. */
  horn = 0;
  humming = false;
  private combat = 0;

  constructor() {
    this.sound.ear = { x: 0, y: 0, half: 16, high: 9 };
  }

  step(real: number): void {
    const { sound, fight } = this;
    fight.step(real);
    this.horn = Math.max(0, this.horn - real);
    const want = this.lever || fight.kind !== '' ? 1 : 0;
    this.combat += Math.max(-real / 1.5, Math.min(real / 1.5, want - this.combat));
    const fights = fight.kind !== '';
    const facts: Facts = { run: 0, started: true, ended: false, dark: false, warned: false, raid: fights, fought: fights };
    sound.accompany(facts, false, false, false, real);
    sound.follow(this.combat, this.horn > 0, false, this.humming || fights);
  }

  press(id: SoundName): void {
    if (id === 'alarm' || id === 'warning') {
      // Pressed again, it begins again.
      this.sound.follow(this.combat, false, false, this.humming);
      this.horn = 9;
    }
    if (id === 'leverDown' || id === 'leverUp') {
      this.humming = true;
      this.lever = id === 'leverDown';
      this.horn = 0;
    }
    if (id === 'collapse' || id === 'otterDown') this.fight.needed(id);
    else this.sound.play(id, undefined, 1, id === 'anchorUp' || id === 'anchorDown' ? 5 : 0);
    if (id === 'anchorDown') this.fight.later(5, () => this.sound.play('anchorHome'));
  }

  /** Takes one of the versions of a weapon into the hand; the mixes use it too. */
  async choose(weapon: WeaponId, which: 0 | 1 | 2): Promise<void> {
    const { store } = this.sound;
    const { b, c } = VERSIONS[weapon];
    for (const id of new Set([...Object.keys(b), ...Object.keys(c)]) as Set<StoreId>) store.put(id, await recordings(this.sound, id, which === 0 ? undefined : (which === 1 ? b : c)));
  }
}

/** The recordings of a sound: of a version, or as the game has it. */
async function recordings(sound: Sound, id: StoreId, version?: Version): Promise<AudioBuffer[]> {
  const { store } = sound;
  const other = version?.[id];
  const run = id in RUNNING ? RUNNING[id as RunningId] : null;
  const more = run ? SEAM : 0;
  if (other) return Promise.all(Array.from({ length: other.takes }, (_, i) => store.write(other.recipe, i, other.seconds + more)));
  if (run) return [await store.take(run.voice, 0, run.seconds + more)];
  const { from, seconds } = EFFECTS[id as EffectId] as Effect;
  return 'voice' in from ? Promise.all(Array.from({ length: from.takes }, (_, i) => store.take(from.voice, i, seconds))) : [...store.get(id)];
}

const desk = new Desk();
const volumes: Volumes = { volume: 0.7, music: 0, effects: 1, muted: false };
const picked = new Map<WeaponId, 0 | 1 | 2>(WEAPONS.map((w) => [w.id, 0]));

if (document.getElementById('groups')) {
  const button = (data: string, text: string, small = ''): string => `<button ${data}><b>${text}</b>${small ? `<small>${small}</small>` : ''}</button>`;
  byId('groups').innerHTML = GROUPS.map(([name, about, list]) => `<h2>${name}</h2><p>${about}</p><div class="grid">${list.map(([id, text]) => button(`data-play="${id}"`, text)).join('')}</div>`).join('');
  byId('weapons').innerHTML = WEAPONS.map((w) => `<h3>${w.name}</h3><div class="three">${LETTERS.map((l, i) => button(`data-weapon="${w.id}" data-which="${i}"`, `${l}${i === 0 ? ' · 지금 게임' : ''}`, w.after[i])).join('')}</div>`).join('');
  const busy = byId('state');
  document.body.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    desk.sound.start();
    const { play, weapon, which, mix, speed } = b.dataset;
    if (play) desk.press(play as EffectId);
    if (weapon) {
      const w = WEAPONS.find((x) => x.id === weapon);
      const n = Number(which) as 0 | 1 | 2;
      if (!w) return;
      const ready = picked.get(w.id) === n && desk.sound.store.ready ? Promise.resolve() : whenReady().then(() => desk.choose(w.id, n));
      picked.set(w.id, n);
      void ready.then(() => desk.fight.kind === '' && w.alone(desk.fight));
    }
    if (mix !== undefined) desk.fight.go(desk.fight.kind === mix && desk.fight.speed === Number(speed) ? '' : (mix as Fight['kind']), Number(speed));
    if (b.id === 'stop') {
      desk.fight.stop();
      desk.humming = desk.lever = false;
      desk.horn = 0;
    }
    if (b.id === 'withMusic') volumes.music = volumes.music > 0 ? 0 : 0.7;
    apply();
  });
  for (const k of ['volume', 'effects'] as const) {
    byId<HTMLInputElement>(k).addEventListener('input', () => {
      volumes[k] = Number(byId<HTMLInputElement>(k).value) / 100;
      apply();
    });
  }
  const apply = (): void => {
    for (const k of ['volume', 'effects'] as const) byId(`${k}Now`).textContent = String(Math.round(volumes[k] * 100));
    desk.sound.setVolume(volumes);
  };
  const whenReady = async (): Promise<void> => {
    while (!desk.sound.store.ready) await new Promise((r) => setTimeout(r, 50));
  };
  apply();
  document.addEventListener('visibilitychange', () => desk.sound.sleep(document.hidden));
  let last = performance.now();
  const frame = (now: number): void => {
    desk.step(Math.min(0.1, (now - last) / 1000));
    last = now;
    const { fight, sound } = desk;
    for (const b of document.querySelectorAll<HTMLElement>('[data-mix]')) b.classList.toggle('on', fight.kind !== '' && fight.kind === b.dataset.mix && fight.speed === Number(b.dataset.speed));
    for (const b of document.querySelectorAll<HTMLElement>('[data-weapon]')) b.classList.toggle('on', picked.get(b.dataset.weapon as WeaponId) === Number(b.dataset.which));
    byId('withMusic').classList.toggle('on', volumes.music > 0);
    busy.textContent = sound.state === null ? '아무 버튼이나 누르면 소리가 시작됩니다.' : !sound.store.ready ? '소리를 만드는 중입니다. 몇 초 걸립니다.' : '';
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/** For tools/sound-measure.mjs: a fight, or one sound after another, written down as the player would hear it. */
async function render(kind: Fight['kind'], speed: number, seconds: number, how: { volumes?: Partial<Volumes>; middle?: number; press?: readonly [number, EffectId][]; weapon?: WeaponId; which?: 0 | 1 | 2; hum?: boolean } = {}): Promise<{ left: Float32Array; right: Float32Array; most: number; work: number; whole: number }> {
  const audio = new OfflineAudioContext(2, Math.round(seconds * 48_000), 48_000);
  const own = new Desk();
  own.sound.middle = how.middle ?? 1;
  own.sound.setVolume({ volume: 0.7, music: 0, effects: 1, muted: false, ...how.volumes });
  own.sound.open(audio);
  own.humming = how.hum ?? false;
  const music = (how.volumes?.music ?? 0) > 0;
  while (!own.sound.store.ready || (music && !own.sound.music.ready)) {
    own.step(0);
    await new Promise((r) => setTimeout(r, 20));
  }
  if (how.weapon) await own.choose(how.weapon, how.which ?? 0);
  own.fight.go(kind, speed);
  if (how.weapon) WEAPONS.find((w) => w.id === how.weapon)?.alone(own.fight);
  for (const [at, id] of how.press ?? []) own.fight.later(at, () => own.press(id));
  const every = 0.016;
  let most = 0;
  let work = 0;
  let pictures = 0;
  own.step(0);
  for (let i = 1; i * every < seconds; i++) {
    void audio.suspend(i * every).then(() => {
      const began = performance.now();
      own.step(every);
      work += performance.now() - began;
      pictures++;
      most = Math.max(most, own.sound.voices);
      void audio.resume();
    });
  }
  const began = performance.now();
  const out = await audio.startRendering();
  // `work` = milliseconds of the page's own time per picture, `whole` = of the sound's per second.
  return { left: out.getChannelData(0), right: out.getChannelData(1), most, work: work / pictures, whole: (performance.now() - began) / seconds };
}

/** Every recording as it is kept, with what it is and how loud. */
async function all(): Promise<{ id: string; take: number; data: Float32Array; rate: number; loud: number; peak: number }[]> {
  const sound = new Sound();
  sound.open(new OfflineAudioContext(2, 48_000, 48_000));
  while (!sound.store.ready) await new Promise((r) => setTimeout(r, 20));
  const out: { id: string; take: number; data: Float32Array; rate: number; loud: number; peak: number }[] = [];
  for (const id of [...Object.keys(EFFECTS), ...Object.keys(RUNNING)] as StoreId[]) {
    for (const [take, b] of sound.store.get(id).entries()) out.push({ id, take, data: b.getChannelData(0), rate: b.sampleRate, ...loudness(b.getChannelData(0), b.sampleRate) });
  }
  // The other ways for the weapons, brought to the same loudness.
  for (const w of WEAPONS) {
    for (const which of [1, 2] as const) {
      const own = new Desk();
      own.sound.open(new OfflineAudioContext(2, 48_000, 48_000));
      await own.choose(w.id, which);
      for (const id of Object.keys(which === 1 ? VERSIONS[w.id].b : VERSIONS[w.id].c) as StoreId[]) {
        for (const [take, b] of own.sound.store.get(id).entries()) out.push({ id: `${id}-${which + 1}`, take, data: b.getChannelData(0), rate: b.sampleRate, ...loudness(b.getChannelData(0), b.sampleRate) });
      }
    }
  }
  return out;
}

(globalThis as Record<string, unknown>).board = { render, all, desk, EFFECTS, RUNNING, STEP_BACK, WEAPONS: WEAPONS.map((w) => w.id) };
