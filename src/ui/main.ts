/** Ties the run, the picture, the sound, the panels and the mouse together. */
import { Controls } from './controls';
import { byId, Hud, type SaveId } from './hud';
import { lang, setLang, t } from './i18n';
import { loadOptions, saveOptions } from './options';
import { Overlay } from './overlay';
import type { StartId } from '../config';
import { hashWorld } from '../core';
import type { GameCommand, GameEvent } from '../sim/types';
import type { Sky } from '../sim/battle/calendar';
import { parseRecord, Session, type NewRun, type RecordFile, type SlotFile } from './session';
import { Sound } from './sound';
import { Stage } from './stage';
import { Notes } from './notes';
import { Saves, type SaveKind } from './saves';
import { escape } from './bits';
import { clockText, reasonValues } from './words';

/** How far the mouse moves before a press becomes a drag, in pixels. */
const DRAG = 6;
/** The four speeds, by number key. */
const SPEEDS = [1, 3, 6, 12];
/** Seconds between two looks of the panels at the state. */
const PANELS = 0.08;
/** A frame whose ticks take longer than this, three times in a row, costs one step of speed (docs/design/raids-screen.md, 1.7.5) [for testing]. */
const SLOW_FRAME = { ms: 8, frames: 3 };

const options = loadOptions();
const sound = new Sound();
const canvas = byId<HTMLCanvasElement>('view');
const say = (key: string, values: Record<string, string | number> = {}, urgent = false): void => {
  const words = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, typeof v === 'string' ? t(v) : v]));
  hud.say(t(key, words), urgent);
};
const refuse = (reason: string): void => {
  hud.say(t(`reason.${reason}`, reasonValues(session.board())), false);
  sound.play('refuse');
};
const stage = new Stage(canvas, (name, at, power) => sound.play(name, at, power), say);
const controls = new Controls(refuse, () => sound.play('click'));
const overlay = new Overlay();
const notes = new Notes();
const saves = new Saves();
const hud = new Hud(
  controls,
  notes,
  {
    saves: () => ownSaves().map(({ id, sky }) => ({ id, sky })),
    load: (id) => {
      const kept = ownSaves().find((x) => x.id === id);
      if (kept) begin(kept.file);
    },
    show: ({ otter, tile }) => {
      const at = otter === undefined ? undefined : session.spot('otter', otter);
      const { width } = session.world.state.map;
      if (at) [stage.camera.x, stage.camera.y] = [at.x + 0.5, at.y + 0.5];
      else if (tile !== undefined) [stage.camera.x, stage.camera.y] = [(tile % width) + 0.5, Math.floor(tile / width) + 0.5];
    },
    table: (on) => openTable(on),
    again: () => askFirst(() => begin({ seed: newSeed(), start: 'beginning' })),
    same: () => askFirst(() => begin({ seed: session.seed, start: session.start })),
    save: saveRecord,
    goOn: () => {
      hud.survived = false;
      session.paused = false;
    },
    title: () => showTitle(),
  },
  () => sound.play('click'),
);
const mouse = { x: 0, y: 0, over: false };
/** While the start page is up the base is only looked at. */
let started = false;
let session = new Session({ seed: seedFromAddress() ?? newSeed(), start: 'beginning' });

function newSeed(): number {
  return Math.floor(Math.random() * 2 ** 31);
}

/** `#seed=123` after the file name starts that run; `#dev` opens the developer mode (debug commands from the console). */
function seedFromAddress(): number | null {
  const found = /[#&]seed=(\d{1,10})(?:&|$)/.exec(location.hash);
  const seed = found ? Number(found[1]) : -1;
  return seed >= 0 && seed < 2 ** 32 ? seed : null;
}

function begin(from: NewRun | RecordFile | SlotFile): void {
  closeMenu();
  session = new Session(from);
  // A saved game waits until the player has seen where it stands.
  session.paused = 'log' in from;
  hud.survived = false;
  hud.guideOpen = 'start' in from;
  hud.eraOpen = false;
  notes.clear();
  due = null;
  hud.tableOpen = false;
  held = null;
  controls.reset();
  stage.settle(session);
  stage.centre(session);
  if (session.playback) say('say.replay');
  if (session.paused) say('say.loaded');
}

// ---- windows that cover the base stop the clock, and give it back as it was

let held: { paused: boolean } | null = null;

function hold(): void {
  held ??= { paused: session.paused };
  session.paused = true;
}

function letGo(): void {
  if (held) session.paused = held.paused;
  held = null;
}

function openTable(on: boolean): void {
  if (on === hud.tableOpen || (on && !(byId('menu').hidden && byId('loads').hidden))) return;
  hud.tableOpen = on;
  if (on) hold();
  else letGo();
}

// ---- saves

/** An automatic save that waits for the end of a raid or of the grace. */
let due: SaveKind | null = null;

function saveDue(): void {
  const { b } = session.board();
  if (!due || b.raid || b.era.grace >= 0 || session.ended) return;
  if (!saves.write(session, due)) say('say.notSaved', {}, true);
  else if (due === 'dawn') say('say.savedDawn');
  due = null;
}

/** The list of saves: over the title or over a run. */
function showLoads(): void {
  closeMenu();
  if (started) hold();
  const rows = saves.list().filter((k) => k.state !== 'empty');
  byId('loadList').innerHTML = rows
    .map((k) => {
      const when = k.sky ? t('intro.goOnAbout', { day: k.sky.day, clock: clockText(k.sky.hour) }) : t(`loads.${k.state}`);
      const button = k.file ? `<button class="go" data-load="${k.key}">${escape(t('loads.open'))}</button>` : k.state === 'closed' ? '' : `<button data-drop="${k.key}">${escape(t('loads.drop'))}</button>`;
      return `<div class="save"><span>${escape(t(`loads.${k.kind}`))}</span><b>${escape(when)}</b>${button}</div>`;
    })
    .join('') || `<p>${escape(t('loads.none'))}</p>`;
  byId('loads').hidden = false;
}

byId('loadList').addEventListener('click', (e) => {
  const { load, drop } = (e.target as HTMLElement).closest<HTMLElement>('[data-load], [data-drop]')?.dataset ?? {};
  if (drop) {
    saves.remove(drop);
    showLoads();
  }
  const kept = saves.list().find((k) => k.key === load);
  if (!kept?.file) return;
  sound.play('click');
  byId('loads').hidden = true;
  open();
  begin(kept.file);
});

/** What a lost run can go back to: its last save, and the one from before the dark, the newer first. */
function ownSaves(): { id: SaveId; sky: Sky; file: SlotFile }[] {
  const own = saves.list().flatMap(({ file, sky, kind }) => (file && sky && session.cameFrom(file) ? [{ file, sky, id: kind === 'warning' ? ('warning' as const) : ('last' as const) }] : []));
  return own.filter((x, i) => own.findIndex((y) => y.id === x.id) === i);
}

/**
 * A machine that stands in the dark is swallowed within seconds, so the save on the way to the title does not keep that
 * moment when there is an older one of the same run.
 */
function sinking(): boolean {
  return session.sky.dark && session.board().b.travel.phase !== 'moving' && ownSaves().length > 0;
}

/** The save on the way to the title has failed: the next press leaves all the same. */
let leaving = false;

/** What to do once the player has agreed to lose the saved game. */
let fresh: (() => void) | null = null;

/** A new game takes the place of the saved one at its first save, so it asks once before it starts. */
function askFirst(start: () => void): void {
  const { sky } = saves.newest() ?? {};
  if (!sky) return start();
  byId('freshAbout').textContent = t('fresh.about', { day: sky.day, clock: clockText(sky.hour) });
  fresh = start;
  byId('fresh').hidden = false;
}

/** What "continue" would open. */
let slot: SlotFile | null = null;

function showTitle(): void {
  started = false;
  closeMenu();
  const kept = saves.newest();
  slot = kept?.file ?? null;
  byId('goOn').hidden = slot === null;
  byId('introLoads').hidden = saves.list().every((k) => k.state === 'empty');
  if (kept?.sky) {
    const { sky } = kept;
    byId('goOnAbout').textContent = t('intro.goOnAbout', { day: sky.day, clock: clockText(sky.hour) });
  }
  byId('intro').hidden = false;
  byId('hud').inert = true;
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
  const record = parseRecord(await file.text());
  if (!record) return say('say.badRecord', {}, true);
  open();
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
  byId('mute').classList.toggle('on', options.muted);
  saveOptions(options);
}

function open(): void {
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
  if (!started) showTitle();
};
/** The game waits while the options are open: they lie over the button to depart. */
function openMenu(): void {
  openTable(false);
  byId('menu').hidden = false;
  if (started) hold();
}
function closeMenu(): void {
  if (byId('menu').hidden) return;
  byId('menu').hidden = true;
  letGo();
}
/** The two ways to start, from the title. */
const startNew = (start: StartId): void =>
  askFirst(() => {
    open();
    begin({ seed: seedFromAddress() ?? newSeed(), start });
  });
const pullLever = (): void => {
  const b = session.board().b;
  if (session.playback) return say('say.replay');
  if (!b.raid && !b.leverDown) return refuse('leverLocked');
  session.send({ type: 'lever.set', down: !b.leverDown });
};
const togglePause = (): void => {
  // Whoever lets the game go on is done with the options.
  if (!byId('menu').hidden) {
    closeMenu();
    session.paused = false;
    return;
  }
  if (held) return;
  session.paused = !session.paused;
};
const setSpeed = (speed: number): void => {
  closeMenu();
  session.speed = speed;
  if (!held) session.paused = false;
};

on('start', () => startNew('beginning'));
on('startLast', () => startNew('lastDay'));
on('freshNo', () => (byId('fresh').hidden = true));
on('freshYes', () => {
  byId('fresh').hidden = true;
  fresh?.();
  fresh = null;
});
on('goOn', () => {
  if (!slot) return;
  open();
  begin(slot);
});
on('saveNow', () => say(saves.write(session, 'own') ? 'say.saved' : 'say.notSaved'));
on('openLoads', showLoads);
on('introLoads', showLoads);
on('loadsBack', () => {
  byId('loads').hidden = true;
  letGo();
  if (!started) showTitle();
});
on('openTable', () => openTable(!hud.tableOpen));
on('toTitle', () => {
  // Nothing is lost on the way to the title without a word. A run that is over is not saved, so its last save stays.
  const keeps = !session.playback && !session.ended && !sinking();
  if (keeps && !saves.write(session, 'left') && !leaving) {
    leaving = true;
    return say('say.notLeft', {}, true);
  }
  leaving = false;
  showTitle();
});
on('showGuide', () => {
  hud.guideOpen = true;
  closeMenu();
});
on('era', () => (hud.eraOpen = !hud.eraOpen));
on('drive', () => {
  const { phase } = session.board().b.travel;
  session.send({ type: 'travel.set', moving: phase === 'anchored' || phase === 'lowering' });
});
on('fillUp', () => session.send({ type: 'fuel.fill', on: !session.board().b.fuel.ordered }));
on('introLanguage', switchLanguage);
on('language', switchLanguage);
on('pause', togglePause);
on('options', () => (byId('menu').hidden ? openMenu() : closeMenu()));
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
on('leaveReplay', () => showTitle());
on('nextRaid', () => {
  session.skipToNextRaid();
  stage.settle(session);
});
on('inside', () => session.send({ type: 'crew.stance', stance: 'inside' }));
on('post', () => session.send({ type: 'crew.stance', stance: 'post' }));
byId('lever').addEventListener('click', pullLever);
for (const e of document.querySelectorAll<HTMLElement>('[data-speed]')) {
  e.addEventListener('click', () => {
    setSpeed(Number(e.dataset.speed));
    sound.play('click');
  });
}

addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && !e.repeat) {
    // The windows over the title close with it too.
    if (!byId('fresh').hidden) return byId('freshNo').click();
    if (!byId('loads').hidden) return byId('loadsBack').click();
  }
  if (!started) return;
  if (e.code === 'KeyZ' && (e.ctrlKey || e.metaKey) && !e.repeat && !e.shiftKey) {
    e.preventDefault();
    session.send({ type: 'order.undo' });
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
    case 'Digit4':
      setSpeed(SPEEDS[Number(e.code.slice(5)) - 1] ?? 1);
      break;
    case 'KeyL':
      pullLever();
      break;
    case 'KeyT':
      if (!session.playback) openTable(!hud.tableOpen);
      break;
    case 'KeyR':
      controls.turnCarried();
      break;
    case 'Escape':
      if (!byId('menu').hidden) closeMenu();
      else if (hud.tableOpen) openTable(false);
      else if (!controls.drop()) hud.shut();
      break;
    default:
      return;
  }
});
// A pressed button must not swallow the space bar afterwards.
addEventListener('pointerup', () => (document.activeElement as HTMLElement | null)?.blur?.());

// ---- the mouse on the picture

const press = { down: false, moved: false, x: 0, y: 0, lift: null as ReturnType<Controls['liftable']>, dragging: false, painting: false };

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
  const painting = e.button === 0 && controls.draws(session.board()) && !session.playback;
  controls.startStroke();
  if (painting) controls.use(session, at.x, at.y);
  Object.assign(press, { painting, down: true, moved: false, x: e.clientX, y: e.clientY, dragging: false, lift: free ? controls.liftable(session.board(), controls.hover) : null });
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
  if (press.down && press.moved && !press.dragging && !press.painting) {
    const k = pixelRatio() / stage.camera.scale;
    stage.camera.x -= (e.clientX - mouse.x) * k;
    stage.camera.y -= (e.clientY - mouse.y) * k;
  }
  const before = controls.hover;
  point(e);
  if (press.down && press.painting && controls.hover !== before) controls.paint(session);
});
canvas.addEventListener('pointerup', (e) => {
  if (!press.down) return;
  press.down = false;
  const at = point(e);
  if (session.playback || e.button !== 0 || press.painting) return;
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

/** What the run itself asks of the screen, beyond the picture. */
function react(type: GameEvent['type'], survived: number): void {
  if (session.playback) return;
  if (type === 'day.dawn') due = 'dawn';
  if (type === 'era.warning') due = 'warning';
  if (type === 'era.light' && survived === 1) {
    hud.survived = true;
    session.paused = true;
  }
}

/** Frames in a row whose ticks took too long. */
let slow = 0;
/** Too much for this computer: one step of speed less, and a word about it. */
function guard(ms: number): void {
  slow = ms > SLOW_FRAME.ms && !session.paused ? slow + 1 : 0;
  const lower = SPEEDS.filter((x) => x < session.speed).pop();
  if (slow < SLOW_FRAME.frames || lower === undefined) return;
  slow = 0;
  session.speed = lower;
  say('say.tooFast', { n: lower });
}

let last = performance.now();
let looked = 0;
function frame(now: number): void {
  const real = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  fit();
  hud.fit();
  const before = performance.now();
  const events = started ? session.frame(real) : [];
  guard(performance.now() - before);
  stage.handle(events, session);
  for (const e of events) {
    if (e.type === 'command.rejected' && !session.playback) refuse(e.reason);
    if (e.type === 'raid.stuck') console.error(`raid ${e.raid} got stuck and was ended`, JSON.stringify(e.monsters));
    if (!session.playback) notes.hear(e, session.board(), session.world.clock.colonyTick);
    react(e.type, e.type === 'era.light' ? e.survived : 0);
  }
  if (started && !session.playback) saveDue();
  const { b, d } = session.board();
  stage.camera.keepNear(d.box.x + d.box.w / 2, d.box.y + d.box.h / 2, 26);
  controls.follow(session.board());
  stage.update(session, real);
  stage.draw(session);
  overlay.draw(stage, session, controls, hud.textBottom * pixelRatio());
  hud.single(overlay.arrowBelowText);
  if (now - looked >= 1000 * PANELS || events.length > 0) {
    looked = now;
    hud.update(session, mouse);
  }
  sound.ear = { x: stage.camera.x, half: canvas.width / stage.camera.scale / 2 };
  // The alarm wails for a raid until the lever is down, and before the dark until the machine leaves.
  const { sky } = session;
  const leaving = b.travel.phase === 'moving' || b.travel.phase === 'folding';
  const warned = !sky.dark && sky.toDark <= session.sim.config.battle.era.warningHours * session.hourTicks && !leaving;
  sound.follow(Math.max(stage.scene.combat, leaving ? 0.45 : 0), (b.raid !== null && !b.leverDown) || (b.raid === null && warned), session.paused || !started);
  requestAnimationFrame(frame);
}

fit();
applyOptions();
stage.settle(session);
stage.centre(session);
showTitle();
requestAnimationFrame(frame);

/** Read-only window for the browser test (tools/browser-check.mjs): where a tile is on screen, and the state. */
(globalThis as Record<string, unknown>).nightMachine = {
  screenOf: (x: number, y: number) => {
    const k = pixelRatio();
    return { x: stage.camera.screenX(x) / k, y: stage.camera.screenY(y) / k };
  },
  world: () => structuredClone(session.world),
  hash: () => hashWorld(session.world),
  // Debug commands work only in the developer mode.
  ...(/[#&]dev(?:&|$)/.test(location.hash) ? { send: (command: GameCommand) => session.send(command) } : {}),
};
