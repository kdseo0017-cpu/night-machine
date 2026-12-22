/** The first playable: ties the battle, the picture, the sound, the panels and the mouse together. */
import { Controls } from './controls';
import { byId, Hud } from './hud';
import { lang, setLang, t } from './i18n';
import { loadOptions, saveOptions } from './options';
import { Overlay } from './overlay';
import { parseRecord, Session, type RecordFile } from './session';
import { Sound } from './sound';
import { Stage } from './stage';

/** How far the mouse moves before a press becomes a drag, in pixels. */
const DRAG = 6;

const options = loadOptions();
const sound = new Sound();
const canvas = byId<HTMLCanvasElement>('view');
const say = (key: string, values: Record<string, string | number> = {}, urgent = false): void => {
  const words = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, typeof v === 'string' ? t(v) : v]));
  hud.say(t(key, words), urgent);
};
const refuse = (reason: string): void => {
  say(`reason.${reason}`);
  sound.play('refuse');
};
const stage = new Stage(canvas, (name, at, power) => sound.play(name, at, power), say);
const controls = new Controls(refuse, () => sound.play('click'));
const overlay = new Overlay();
const hud = new Hud(controls, { again: () => begin(newSeed()), same: () => begin(session.seed), save: saveRecord });
const mouse = { x: 0, y: 0, over: false };
/** While the start page is up the base is only looked at. */
let started = false;
let session = new Session(seedFromAddress() ?? newSeed());

function newSeed(): number {
  return Math.floor(Math.random() * 2 ** 31);
}

/** `#seed=123` after the file name starts that battle. */
function seedFromAddress(): number | null {
  const found = /[#&]seed=(\d{1,10})(?:&|$)/.exec(location.hash);
  const seed = found ? Number(found[1]) : -1;
  return seed >= 0 && seed < 2 ** 32 ? seed : null;
}

function begin(from: number | RecordFile): void {
  session = new Session(from);
  controls.reset();
  stage.settle(session);
  stage.centre(session);
  closeMenu();
  if (session.playback) say('say.replay');
}

// ---- records

function saveRecord(): void {
  const record = session.record();
  const link = document.createElement('a');
  const url = URL.createObjectURL(new Blob([JSON.stringify(record)], { type: 'application/json' }));
  link.href = url;
  link.download = `night-machine-record-${record.seed}-${record.endTick}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

async function openRecord(file: File): Promise<void> {
  const record = parseRecord(await file.text(), session.sim);
  if (!record) return say('say.badRecord', {}, true);
  start();
  begin(record);
}

// ---- options and panels

function applyOptions(): void {
  setLang(options.lang);
  hud.translate();
  stage.fx.calmFlash = options.calmFlash;
  stage.fx.noShake = options.noShake;
  sound.setVolume(options.volume, options.muted);
  byId('calmFlash').classList.toggle('on', options.calmFlash);
  byId('noShake').classList.toggle('on', options.noShake);
  byId<HTMLInputElement>('volume').value = String(Math.round(options.volume * 100));
  byId('mute').textContent = t(options.muted ? 'bar.unmute' : 'bar.mute');
  byId('mute').classList.toggle('on', options.muted);
  saveOptions(options);
}

function start(): void {
  started = true;
  byId('intro').hidden = true;
  byId('hud').inert = false;
  sound.start();
}

function on(id: string, act: () => void): void {
  byId(id).addEventListener('click', () => {
    sound.play('click');
    act();
  });
}

const switchLanguage = (): void => {
  options.lang = lang() === 'ko' ? 'en' : 'ko';
  applyOptions();
  forgetRestart();
};
/** The first click on "New battle" only asks. */
let sure = false;
const forgetRestart = (): void => {
  sure = false;
  byId('restart').textContent = t('menu.restart');
  byId('restart').classList.remove('on');
};
const closeMenu = (): void => {
  byId('menu').hidden = true;
  forgetRestart();
};
const pullLever = (): void => {
  const b = session.board().b;
  if (session.playback) return say('say.replay');
  if (!b.raid && !b.leverDown) return refuse('leverLocked');
  session.send({ type: 'lever.set', down: !b.leverDown });
};
const togglePause = (): void => {
  session.paused = !session.paused;
};

on('start', start);
on('introLanguage', switchLanguage);
on('language', switchLanguage);
on('pause', togglePause);
on('options', () => (byId('menu').hidden ? (byId('menu').hidden = false) : closeMenu()));
on('mute', () => {
  options.muted = !options.muted;
  applyOptions();
});
on('calmFlash', () => {
  options.calmFlash = !options.calmFlash;
  applyOptions();
});
on('noShake', () => {
  options.noShake = !options.noShake;
  applyOptions();
});
byId<HTMLInputElement>('volume').addEventListener('input', () => {
  options.volume = Number(byId<HTMLInputElement>('volume').value) / 100;
  options.muted = false;
  applyOptions();
});
on('save', saveRecord);
on('open', () => byId('file').click());
byId<HTMLInputElement>('file').addEventListener('change', () => {
  const input = byId<HTMLInputElement>('file');
  const file = input.files?.[0];
  input.value = '';
  if (file) void openRecord(file);
});
on('restart', () => {
  // A battle that is going on is not thrown away by one stray click.
  const running = !session.playback && !session.ended && session.world.clock.tick > 0;
  if (running && !sure) {
    sure = true;
    byId('restart').textContent = t('menu.restartSure');
    byId('restart').classList.add('on');
  } else begin(newSeed());
});
on('leaveReplay', () => begin(newSeed()));
on('nextRaid', () => {
  session.skipToNextRaid();
  stage.settle(session);
});
on('callRaid', () => session.send({ type: 'raid.call' }));
on('inside', () => session.send({ type: 'crew.stance', stance: 'inside' }));
on('post', () => session.send({ type: 'crew.stance', stance: 'post' }));
byId('lever').addEventListener('click', pullLever);
for (const e of document.querySelectorAll<HTMLElement>('[data-speed]')) {
  e.addEventListener('click', () => {
    session.speed = Number(e.dataset.speed);
    session.paused = false;
    sound.play('click');
  });
}

addEventListener('keydown', (e) => {
  if (!started) {
    if (e.key === 'Enter' && !(document.activeElement instanceof HTMLButtonElement)) start();
    return;
  }
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  switch (e.code) {
    case 'Space':
      e.preventDefault();
      togglePause();
      break;
    case 'Digit1':
    case 'Digit2':
    case 'Digit3':
      session.speed = Number(e.code.slice(5));
      session.paused = false;
      break;
    case 'KeyL':
      pullLever();
      break;
    case 'KeyR':
      controls.turnCarried();
      break;
    case 'Escape':
      if (!byId('menu').hidden) closeMenu();
      else controls.drop();
      break;
    default:
      return;
  }
});
// A pressed button must not swallow the space bar afterwards.
addEventListener('pointerup', () => (document.activeElement as HTMLElement | null)?.blur?.());

// ---- the mouse on the picture

const press = { down: false, moved: false, x: 0, y: 0, lift: null as ReturnType<Controls['liftable']>, dragging: false };

function pixelRatio(): number {
  return canvas.width / Math.max(1, canvas.clientWidth);
}

function point(e: { clientX: number; clientY: number }): { x: number; y: number } {
  const k = pixelRatio();
  mouse.x = e.clientX;
  mouse.y = e.clientY;
  const x = stage.camera.tileX(e.clientX * k);
  const y = stage.camera.tileY(e.clientY * k);
  const { width, height } = session.world.state.map;
  controls.hover = x >= 0 && y >= 0 && x < width && y < height ? Math.floor(y) * width + Math.floor(x) : -1;
  return { x, y };
}

canvas.addEventListener('pointerdown', (e) => {
  closeMenu();
  const at = point(e);
  if (e.button !== 0 && e.button !== 1) return;
  canvas.setPointerCapture(e.pointerId);
  const free = e.button === 0 && controls.tool.kind === 'hand' && !session.playback && !controls.otterAt(session, at.x, at.y);
  Object.assign(press, { down: true, moved: false, x: e.clientX, y: e.clientY, dragging: false, lift: free ? controls.liftable(session.board(), controls.hover) : null });
});
canvas.addEventListener('pointermove', (e) => {
  mouse.over = true;
  if (press.down && !press.moved && Math.hypot(e.clientX - press.x, e.clientY - press.y) > DRAG) {
    press.moved = true;
    if (press.lift) {
      controls.reset();
      controls.tool = press.lift;
      press.dragging = true;
    }
  }
  if (press.down && press.moved && !press.dragging) {
    const k = pixelRatio() / stage.camera.scale;
    stage.camera.x -= (e.clientX - mouse.x) * k;
    stage.camera.y -= (e.clientY - mouse.y) * k;
  }
  point(e);
});
canvas.addEventListener('pointerup', (e) => {
  if (!press.down) return;
  press.down = false;
  const at = point(e);
  if (session.playback || e.button !== 0) return;
  if (press.dragging) {
    controls.use(session, at.x, at.y);
    controls.reset();
  } else if (!press.moved) controls.use(session, at.x, at.y);
});
canvas.addEventListener('pointercancel', () => {
  press.down = false;
  if (press.dragging) controls.reset();
});
canvas.addEventListener('pointerleave', () => {
  mouse.over = false;
  if (!press.down) controls.hover = -1;
});
canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  point(e);
  if (!session.playback) controls.back(session);
});
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    const k = pixelRatio();
    stage.camera.zoom(Math.exp(Math.sign(e.deltaY) * Math.min(0.2, Math.abs(e.deltaY) * 0.0015)), e.clientX * k, e.clientY * k);
  },
  { passive: false },
);

// ---- frames

function fit(): void {
  // Beyond this many pixels a picture this soft gains nothing.
  const ratio = Math.min(devicePixelRatio || 1, Math.sqrt(3_700_000 / Math.max(1, innerWidth * innerHeight)));
  const w = Math.round(innerWidth * ratio);
  const h = Math.round(innerHeight * ratio);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
}

document.addEventListener('visibilitychange', () => sound.sleep(document.hidden));

let last = performance.now();
function frame(now: number): void {
  const real = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  fit();
  hud.fit();
  const events = started ? session.frame(real) : [];
  stage.handle(events, session);
  for (const e of events) if (e.type === 'command.rejected' && !session.playback) refuse(e.reason);
  const { b } = session.board();
  stage.camera.keepNear(b.deck.x + b.deck.size / 2, b.deck.y + b.deck.size / 2, 26);
  controls.follow(session.board());
  stage.update(session, real);
  stage.draw(session);
  overlay.draw(stage, session, controls, hud.textBottom * pixelRatio());
  hud.single(overlay.arrowBelowText);
  hud.update(session, mouse);
  sound.ear = { x: stage.camera.x, half: canvas.width / stage.camera.scale / 2 };
  sound.follow(stage.scene.combat, b.raid !== null && !b.leverDown, session.paused);
  requestAnimationFrame(frame);
}

fit();
applyOptions();
stage.settle(session);
stage.centre(session);
requestAnimationFrame(frame);

/** Read-only window for the browser test (tools/browser-check.mjs): where a tile is on screen, and the state. */
(globalThis as Record<string, unknown>).nightMachine = {
  screenOf: (x: number, y: number) => {
    const k = pixelRatio();
    return { x: stage.camera.screenX(x) / k, y: stage.camera.screenY(y) / k };
  },
  world: () => structuredClone(session.world),
};
