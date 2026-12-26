/**
 * "소리 확인": says why a computer stays silent. One button plays an ordinary audio file, a tone of Web Audio and the game's
 * own sound, one after another, and writes under each what the browser reports. `node tools/build.mjs hear`.
 */
import { Sound } from '../../src/ui/sound';

const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
type Part = 'a' | 'b' | 'c';
const PARTS: readonly Part[] = ['a', 'b', 'c'];
const wait = (seconds: number): Promise<void> => new Promise((go) => setTimeout(go, seconds * 1000));
const now = (): number => performance.now() / 1000;
const secs = (x: number): string => `${x.toFixed(x < 1 ? 2 : 1)}초`;
const why = (e: unknown): string => (e instanceof Error || e instanceof DOMException ? `${e.name}: ${e.message}` : String(e));

/** What each part found: did the browser play it, and what the listener says. */
const found: Record<Part, { ok: boolean; heard: boolean | null; lines: string[] }> = { a: { ok: false, heard: null, lines: [] }, b: { ok: false, heard: null, lines: [] }, c: { ok: false, heard: null, lines: [] } };
let device: boolean | null = null;
let late = 0;
let done = false;

/** Whatever goes wrong anywhere on the page is shown, also what the game only writes to the console. */
const errors: string[] = [];
let current: Part = 'a';
const fault = (text: string): void => {
  errors.push(text);
  // The first few say it.
  if (errors.length <= 4) tell(current, `오류: ${text}`);
};
addEventListener('error', (e) => fault(e.message));
addEventListener('unhandledrejection', (e) => fault(why(e.reason)));
for (const level of ['error', 'info'] as const) {
  const old = console[level].bind(console);
  console[level] = (...args: unknown[]) => {
    old(...args);
    fault(args.map(why).join(' '));
  };
}

function tell(part: Part, line: string): void {
  found[part].lines.push(line);
  (byId(part).querySelector('.said') as HTMLElement).textContent = found[part].lines.join('\n');
}

/** Two quiet notes of a soft organ, that come and go slowly. */
const NOTES = [196, 293.66] as const;
const LONG = 2.4;
const course = (t: number): number => Math.min(1, t / 0.4, (LONG - t) / 0.8);

/** The same as a WAV file inside the page. */
function file(): string {
  const rate = 44_100;
  const n = Math.round(LONG * rate);
  const bytes = new DataView(new ArrayBuffer(44 + n * 2));
  const text = (at: number, s: string): void => [...s].forEach((c, i) => bytes.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); bytes.setUint32(4, 36 + n * 2, true); text(8, 'WAVEfmt '); bytes.setUint32(16, 16, true); bytes.setUint16(20, 1, true); bytes.setUint16(22, 1, true);
  bytes.setUint32(24, rate, true); bytes.setUint32(28, rate * 2, true); bytes.setUint16(32, 2, true); bytes.setUint16(34, 16, true); text(36, 'data'); bytes.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    bytes.setInt16(44 + i * 2, 32767 * 0.1 * course(t) * NOTES.reduce((s, f) => s + Math.sin(2 * Math.PI * f * t) + 0.2 * Math.sin(4 * Math.PI * f * t), 0), true);
  }
  let s = '';
  for (const b of new Uint8Array(bytes.buffer)) s += String.fromCharCode(b);
  return `data:audio/wav;base64,${btoa(s)}`;
}

/** How long a promise takes; one that never answers counts as that. */
async function answer(p: Promise<unknown>, seconds: number): Promise<string> {
  const from = now();
  return Promise.race([p.then(() => `됨 (${secs(now() - from)})`, (e: unknown) => `거절됨 (${why(e)})`), wait(seconds).then(() => `${seconds}초 동안 대답 없음`)]);
}

async function ordinary(audio: HTMLAudioElement, played: Promise<unknown>): Promise<void> {
  const from = now();
  tell('a', `재생 요청: ${await answer(played, 4)}`);
  while (audio.currentTime < 0.05 && now() - from < 4) await wait(0.02);
  const began = now() - from;
  if (audio.currentTime >= 0.05) tell('a', `소리가 흐르기까지: ${secs(began)}`);
  await wait(LONG + 0.3);
  tell('a', `재생된 길이: ${secs(audio.currentTime)} / ${secs(LONG)}, 음량 ${Math.round(audio.volume * 100)}%${audio.muted ? ', 음소거됨' : ''}`);
  if (audio.error) tell('a', `오류: 번호 ${audio.error.code} ${audio.error.message}`);
  found.a.ok = audio.currentTime > LONG / 2 && !audio.muted && !audio.error;
  tell('a', found.a.ok ? '→ 브라우저가 소리를 내보냈습니다.' : '→ 브라우저가 소리를 내보내지 못했습니다.');
}

/** Listens in on what goes to the loudspeakers: the highest sample until `until` says stop, and when the first came. */
async function listen(audio: AudioContext, node: AudioNode, seconds: number, enough: () => boolean = () => false): Promise<{ peak: number; first: number }> {
  const ear = audio.createAnalyser();
  ear.fftSize = 8192;
  node.connect(ear);
  const data = new Float32Array(ear.fftSize);
  const from = now();
  let [peak, first] = [0, Number.POSITIVE_INFINITY];
  while (now() - from < seconds && !enough()) {
    ear.getFloatTimeDomainData(data);
    const high = data.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
    if (high > 0.001 && first === Number.POSITIVE_INFINITY) first = now() - from;
    peak = Math.max(peak, high);
    await wait(0.03);
  }
  node.disconnect(ear);
  return { peak, first };
}

function describe(part: Part, audio: AudioContext): void {
  const more = audio as AudioContext & { sinkId?: string | { type: string } };
  tell(part, `상태: ${audio.state}, ${audio.sampleRate} Hz, 채널 ${audio.destination.channelCount} (최대 ${audio.destination.maxChannelCount})`);
  const sink = typeof more.sinkId === 'object' ? more.sinkId.type : more.sinkId;
  tell(part, `출력 장치: ${sink ? sink : '컴퓨터의 기본 장치'}, 지연 ${Math.round((audio.outputLatency || audio.baseLatency || 0) * 1000)} ms`);
}

async function tone(audio: AudioContext | null, woken: Promise<unknown>): Promise<void> {
  if (!audio) return tell('b', '→ 브라우저가 소리 기능을 열지 못했습니다.');
  tell('b', `깨우기: ${await answer(woken, 4)}`);
  const at = audio.currentTime + 0.05;
  const out = audio.createGain();
  out.connect(audio.destination);
  out.gain.setValueAtTime(0, at);
  out.gain.linearRampToValueAtTime(0.1, at + 0.4);
  out.gain.setValueAtTime(0.1, at + LONG - 0.8);
  out.gain.linearRampToValueAtTime(0, at + LONG);
  for (const f of NOTES) {
    const o = audio.createOscillator();
    o.frequency.value = f * 1.125;
    o.connect(out);
    o.start(at);
    o.stop(at + LONG);
  }
  const [clock, from] = [audio.currentTime, now()];
  const { peak, first } = await listen(audio, out, LONG + 0.3);
  const ran = (audio.currentTime - clock) / (now() - from);
  describe('b', audio);
  tell('b', `소리 시계: 실제 시간의 ${Math.round(ran * 100)}%`);
  tell('b', first < 10 ? `소리가 나오기까지: ${secs(first)}, 크기 ${Math.round(peak * 100)}%` : '만들어진 소리가 없음');
  found.b.ok = audio.state === 'running' && ran > 0.5 && peak > 0.01;
  tell('b', found.b.ok ? '→ 브라우저가 소리를 내보냈습니다.' : '→ 브라우저가 소리를 내보내지 못했습니다.');
}

/** The game's own sound just as the game starts it: a click, and the music of the title. */
async function game(sound: Sound): Promise<void> {
  const inside = sound as unknown as { live: AudioContext | null; tunes: GainNode | null; master: GainNode | null };
  const from = now();
  const run = setInterval(() => {
    sound.accompany({ run: 0, started: false, ended: false, dark: false, warned: false, raid: false, fought: false }, false, false, false, 0.05);
    sound.follow(0, false, false, false);
  }, 50);
  // As loud as a new player has it.
  sound.setVolume({ volume: 0.7, music: 0.7, effects: 1, muted: false });
  sound.start();
  sound.play('place');
  const { live, tunes, master } = inside;
  if (!live || !tunes || !master) {
    clearInterval(run);
    return tell('c', '→ 게임이 소리를 열지 못했습니다.');
  }
  const effect = listen(live, master, 20, () => (sound.heard.get('place') ?? 0) > 0 && now() - from > 1.5);
  let since = 0;
  const music = await listen(live, tunes, 45, () => {
    // Once it sounds it is heard for some seconds.
    if (since === 0 && Object.values(sound.music.sounding()).some((k) => k > 0.05)) since = now();
    return since > 0 && now() - since > 8;
  });
  const click = await effect;
  describe('c', live);
  tell('c', click.first < 45 ? `효과음이 나오기까지: ${secs(click.first)}, 크기 ${Math.round(click.peak * 100)}%` : '효과음이 나오지 않음');
  tell('c', music.first < 45 ? `음악이 나오기까지: ${secs(music.first)}, 크기 ${Math.round(music.peak * 100)}%` : '45초 동안 음악이 나오지 않음');
  const made = [...sound.music.made.values()];
  tell('c', `만든 음악 층: ${made.length}, 층마다 가장 길게 ${secs(Math.max(0, ...made) / 1000)}`);
  if (errors.length > 4) tell('c', `오류 모두 ${errors.length}개`);
  late = music.first;
  found.c.ok = live.state === 'running' && music.peak > 0.005;
  tell('c', found.c.ok ? '→ 게임이 소리를 내보냈습니다.' : '→ 게임이 소리를 내보내지 못했습니다.');
  sound.setVolume({ volume: 0.7, music: 0, effects: 0, muted: true });
  await wait(0.5);
  clearInterval(run);
  sound.sleep(true);
}

/** One sentence of what is wrong, and where to look. */
function judge(): void {
  if (!done) return;
  const { a, b, c } = found;
  const said = PARTS.map((p) => found[p].heard);
  const OUTSIDE = ['작업 표시줄의 스피커 그림: 음량이 0이거나 음소거인지, 다른 장치(모니터, HDMI)가 골라져 있는지', '크롬 탭에 마우스 오른쪽 버튼: "사이트 음소거 해제"가 보이면 누르기', '윈도 설정 > 시스템 > 소리 > 볼륨 믹서: 크롬이 0이거나 다른 장치로 나가는지', '스피커 전원과 선, 이어폰 단자'];
  let text = '';
  let hints: string[] = [];
  if (said.every((h) => h === true)) text = '이 컴퓨터에서 소리가 모두 납니다: 게임도 들려야 합니다.';
  else if (device === false && !a.ok && !b.ok) [text, hints] = ['이 컴퓨터에 소리를 낼 장치가 없습니다: 스피커나 이어폰을 연결하고 크롬을 다시 켜세요.', OUTSIDE];
  else if (!a.ok && !b.ok) [text, hints] = ['크롬이 소리 장치를 쓰지 못하고 있습니다: 크롬을 완전히 껐다 켜고, 안 되면 컴퓨터를 다시 시작하세요.', OUTSIDE];
  else if (a.ok && b.ok && !c.ok) text = '컴퓨터의 소리는 괜찮고 게임의 소리에 문제가 있습니다: 이 화면을 사진으로 보내 주세요.';
  else if (!b.ok) text = '보통 소리 파일은 되는데 웹 페이지가 만드는 소리가 막혀 있습니다: 이 화면을 사진으로 보내 주세요.';
  else if (!a.ok) text = '게임이 쓰는 소리는 나가고 있고 보통 소리 파일만 막혀 있습니다: 이 화면을 사진으로 보내 주세요.';
  else if (said[0] === true && (said[1] === false || said[2] === false)) text = '브라우저는 모두 내보냈다고 하는데 일부만 들립니다: 이 화면을 사진으로 보내 주세요.';
  else {
    text = '브라우저는 소리를 내고 있습니다: 안 들렸다면 컴퓨터의 음량이나 스피커를 보세요.';
    hints = OUTSIDE;
  }
  if (c.ok && late > 5) text += `\n게임의 음악은 이 컴퓨터에서 ${Math.round(late)}초 뒤에야 시작합니다.`;
  byId('verdict').textContent = text;
  byId('hints').innerHTML = hints.map((h) => `<li>${h}</li>`).join('');
  byId('hints').hidden = hints.length === 0;
}

async function check(): Promise<void> {
  const go = byId<HTMLButtonElement>('go');
  go.disabled = true;
  go.textContent = '확인하는 중입니다';
  done = false;
  errors.length = 0;
  byId('verdict').textContent = '';
  byId('hints').hidden = true;
  for (const p of PARTS) {
    Object.assign(found[p], { ok: false, heard: null, lines: [] });
    byId(p).querySelector('.ask')?.remove();
    (byId(p).querySelector('.said') as HTMLElement).textContent = '차례를 기다리는 중';
  }
  // Both are asked for within the click itself, as a browser wants it.
  current = 'a';
  const audio = new Audio(file());
  const played = audio.play();
  let web: AudioContext | null = null;
  let woken: Promise<unknown> = Promise.resolve();
  try {
    web = new AudioContext();
    woken = web.resume();
    woken.catch(() => {});
  } catch (e) {
    tell('b', `열기: ${why(e)}`);
  }
  const outs = await Promise.race([navigator.mediaDevices?.enumerateDevices().catch(() => null) ?? Promise.resolve(null), wait(2).then(() => null)]);
  device = outs ? outs.some((d) => d.kind === 'audiooutput') : null;
  for (const [part, step] of [['a', () => ordinary(audio, played)], ['b', () => tone(web, woken)], ['c', () => game(new Sound())]] as const) {
    current = part;
    byId(part).classList.add('now');
    try {
      await step();
    } catch (e) {
      fault(why(e));
    }
    byId(part).classList.remove('now');
    ask(part);
  }
  void web?.close();
  tell('c', `컴퓨터: 출력 장치 ${device === null ? '알 수 없음' : device ? '있음' : '목록에 없음'}, 코어 ${navigator.hardwareConcurrency}, ${/Chrome\/[\d.]+|Firefox\/[\d.]+|Version\/[\d.]+/.exec(navigator.userAgent)?.[0] ?? ''}`);
  done = true;
  go.disabled = false;
  go.textContent = '다시 확인하기';
  byId('copy').hidden = false;
  judge();
}

function ask(part: Part): void {
  const row = document.createElement('div');
  row.className = 'ask';
  row.innerHTML = '<span>들렸습니까?</span><button data-heard="1">들렸음</button><button data-heard="">안 들렸음</button>';
  row.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-heard]');
    if (!b) return;
    found[part].heard = b.dataset.heard === '1';
    for (const x of row.querySelectorAll('button')) x.classList.toggle('on', x === b);
    judge();
  });
  byId(part).append(row);
}

byId('go').addEventListener('click', () => void check());
byId('copy').addEventListener('click', () => {
  const text = [byId('verdict').textContent, ...PARTS.flatMap((p) => ['', byId(p).querySelector('h2')?.textContent ?? '', ...found[p].lines, `들렸는가: ${found[p].heard === null ? '대답 없음' : found[p].heard ? '예' : '아니요'}`])].join('\n');
  void navigator.clipboard.writeText(text).then(() => (byId('copy').textContent = '복사했습니다'), () => (byId('copy').textContent = '복사가 막혀 있습니다. 화면을 사진으로 찍어 주세요.'));
});
