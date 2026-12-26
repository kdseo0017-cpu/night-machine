/**
 * The listening page: the game's own sound and music without the game, to hear every situation and the change from one to
 * the next. `node tools/build.mjs listen`; tools/music-render.mjs writes the pieces down as files with the same page.
 */
import { PIECES, SOURCES, type SourceId } from '../../src/ui/music/pieces';
import { SITUATIONS, TIMES, type Facts, type Situation } from '../../src/ui/music/situation';
import { LIFT, Sound, type Volumes } from '../../src/ui/sound';

const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

const NAMES: Record<Situation, string> = { title: '첫 화면', quiet: '조용한 날', before: '습격 전 · 어둠 직전', raid: '습격', after: '전투 뒤', dark: '암흑기', chase: '암흑기 추격', light: '빛이 돌아옴' };
const LAYERS: Record<SourceId, string> = { floor: '바닥 울림', wind: '바람', metal: '먼 쇳소리', breath: '차가운 숨', warm: '따뜻한 숨', glass: '얼음 빛', strain: '긴장', heart: '심장 박동', drive: '기계 박자', anvil: '쇠 두드림', engine: '엔진', tracks: '궤도', rumble: '낮은 땅울림' };

/** What the game would show, and with it the way there: the time after a battle needs a battle before it. */
class Stage {
  readonly sound = new Sound();
  private facts: Facts = { run: 0, started: false, ended: false, dark: false, warned: false, raid: false, fought: false };
  driving = true;
  paused = false;
  burnt = true;
  guns = false;
  private shots = 0;
  /** The siren sounds with the alarm until the first shot, as with the lever up. */
  private alarm = false;

  show(to: Situation): void {
    const plain = { ...this.facts, started: to !== 'title', dark: false, warned: false, raid: false, fought: false };
    const set = (f: Partial<Facts>): void => {
      this.facts = { ...plain, ...f };
      this.step(0);
    };
    // Another run: the page does not wait out the shortest time between two changes.
    const fresh = { run: this.facts.run + 1 };
    if (to === 'title') set({});
    else if (to === 'quiet') set(fresh);
    else if (to === 'before') set({ raid: true });
    else if (to === 'raid') set({ raid: true, fought: true });
    else if (to === 'dark') set({ dark: true });
    else if (to === 'chase') set({ dark: true, raid: true });
    else if (to === 'after') {
      if (this.sound.music.follower.situation !== 'raid') set({ raid: true, fought: true });
      set({});
    } else {
      if (!this.facts.dark) set({ dark: true });
      set({});
    }
  }

  /** A wall falls or an otter goes down: the music makes way. */
  cue(name: 'collapse' | 'otterDown'): void {
    this.sound.play(name);
    this.sound.music.makeWay();
  }

  step(real: number): void {
    const { sound, facts } = this;
    const { situation } = sound.music.follower;
    sound.accompany(facts, this.driving, this.paused, this.burnt, real);
    const fights = facts.raid && facts.fought;
    const alarm = facts.raid && !facts.fought && !facts.dark;
    if (alarm && !this.alarm) sound.play('alarm');
    this.alarm = alarm;
    sound.follow(fights ? 1 : facts.dark && this.driving ? 0.45 : 0, alarm, this.paused, facts.started);
    if (!this.guns || !fights || this.paused || situation !== 'raid') return;
    // About what a middling base fires.
    this.shots += real;
    if (Math.random() < real / 6) this.cue(Math.random() < 0.6 ? 'collapse' : 'otterDown');
    while (this.shots > 0.11) {
      this.shots -= 0.11;
      const at = { x: Math.random() * 24 - 12, y: 0 };
      sound.play(Math.random() < 0.72 ? 'turret' : 'otterGun', at);
      if (Math.random() < 0.5) sound.play('hit', at);
      if (Math.random() < 0.14) sound.play('death', at);
      if (Math.random() < 0.12) sound.play('wallHit', at, Math.random());
      if (Math.random() < 0.05) sound.play('mortar', at);
      if (Math.random() < 0.05) sound.play('blast', at);
    }
  }
}

const stage = new Stage();
const volumes: Volumes = { volume: 0.7, music: 0.7, effects: 1, muted: false };
let tour: { at: number; left: number } | null = null;
/** The order in which a run goes through them, and how many seconds each is heard. */
const TOUR: readonly [Situation, number][] = [['title', 16], ['quiet', 24], ['before', 14], ['raid', 30], ['after', 22], ['quiet', 14], ['before', 14], ['dark', 24], ['chase', 22], ['dark', 14], ['light', 24]];

function apply(): void {
  for (const k of ['volume', 'music', 'effects'] as const) {
    byId<HTMLInputElement>(k).value = String(volumes[k] * 100);
    byId(`${k}Now`).textContent = String(Math.round(volumes[k] * 100));
  }
  stage.sound.setVolume(volumes);
}

function go(to: Situation): void {
  stage.sound.start();
  stage.show(to);
}

if (document.getElementById('situations')) {
  byId('situations').innerHTML = SITUATIONS.map((s, i) => `<button data-to="${s}"><b>${i + 1}</b>${NAMES[s]}</button>`).join('');
  byId('layers').innerHTML = (Object.keys(SOURCES) as SourceId[]).map((s) => `<div class="layer" data-layer="${s}"><span>${LAYERS[s]}</span><i><u></u></i></div>`).join('');
  byId('situations').addEventListener('click', (e) => {
    const to = (e.target as HTMLElement).closest<HTMLElement>('[data-to]')?.dataset.to as Situation | undefined;
    if (!to) return;
    tour = null;
    go(to);
  });
  byId('tour').addEventListener('click', () => {
    tour = tour ? null : { at: 0, left: TOUR[0]?.[1] ?? 0 };
    if (tour) go(TOUR[0]?.[0] ?? 'title');
  });
  for (const k of ['volume', 'music', 'effects'] as const) {
    byId<HTMLInputElement>(k).addEventListener('input', () => {
      volumes[k] = Number(byId<HTMLInputElement>(k).value) / 100;
      apply();
    });
  }
  for (const k of ['guns', 'driving', 'burnt', 'paused'] as const) byId(k).addEventListener('click', () => { stage[k] = !stage[k]; });
  for (const k of ['collapse', 'otterDown'] as const) byId(k).addEventListener('click', () => { stage.sound.start(); stage.cue(k); });
  byId('mute').addEventListener('click', () => { volumes.muted = !volumes.muted; apply(); });
  document.addEventListener('visibilitychange', () => stage.sound.sleep(document.hidden));
  apply();
  let last = performance.now();
  const frame = (now: number): void => {
    const real = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (tour && (tour.left -= real) <= 0) {
      const next: [Situation, number] | undefined = TOUR[++tour.at];
      if (next) {
        tour.left = next[1];
        go(next[0]);
      } else tour = null;
    }
    stage.step(real);
    const { follower, ready } = stage.sound.music;
    for (const b of byId('situations').children) b.classList.toggle('on', (b as HTMLElement).dataset.to === follower.situation);
    byId('tour').classList.toggle('on', tour !== null);
    for (const k of ['guns', 'driving', 'burnt', 'paused'] as const) byId(k).classList.toggle('on', stage[k]);
    byId('mute').classList.toggle('on', volumes.muted);
    const sounding = stage.sound.music.sounding();
    for (const el of byId('layers').children as unknown as HTMLElement[]) {
      const level = sounding[el.dataset.layer as SourceId] ?? 0;
      el.classList.toggle('on', level > 0.01);
      (el.querySelector('u') as HTMLElement).style.width = `${Math.round(level * 100)}%`;
    }
    byId('state').textContent = !stage.sound.music.making ? '버튼을 누르면 소리가 시작됩니다.' : follower.hold > 0 ? `음악이 멈춘 ${TIMES.hold}초` : ready ? '' : '소리를 만드는 중입니다. 몇 초 걸립니다.';
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/**
 * For tools/music-render.mjs: plays a list of situations into a buffer. `skip` = seconds at the beginning that are not
 * wanted. Everything runs as in the game, picture by picture.
 */
async function render(parts: readonly [Situation, number][], skip: number, how: { middle?: number; guns?: boolean; volumes?: Partial<Volumes>; every?: number } = {}): Promise<{ left: Float32Array; right: Float32Array; ms: number }> {
  const seconds = parts.reduce((sum, [, s]) => sum + s, 0);
  const audio = new OfflineAudioContext(2, Math.round(seconds * 48_000), 48_000);
  const own = new Stage();
  own.guns = how.guns ?? false;
  own.sound.middle = how.middle ?? 1;
  own.sound.setVolume({ ...volumes, volume: 1, music: 1, ...how.volumes });
  own.sound.open(audio);
  if (parts[0]) own.show(parts[0][0]);
  while (!own.sound.music.ready || !own.sound.store.ready) {
    own.step(0);
    await new Promise((r) => setTimeout(r, 20));
  }
  // The game's pictures are closer to each other; for the load of the sound itself they are put far apart.
  const every = how.every ?? 0.032;
  let part = 0;
  let ends = parts[0]?.[1] ?? 0;
  own.step(0);
  for (let i = 1; i * every < seconds; i++) {
    void audio.suspend(i * every).then(() => {
      if (i * every >= ends && parts[part + 1]) {
        part++;
        ends += parts[part]?.[1] ?? 0;
        own.show(parts[part]?.[0] ?? 'quiet');
      }
      own.step(every);
      void audio.resume();
    });
  }
  const began = performance.now();
  const out = await audio.startRendering();
  const from = Math.round(skip * 48_000);
  return { left: out.getChannelData(0).slice(from), right: out.getChannelData(1).slice(from), ms: performance.now() - began };
}

(globalThis as Record<string, unknown>).listening = { LIFT, render, stage, SITUATIONS, NAMES, PIECES, SOURCES, TOUR };
