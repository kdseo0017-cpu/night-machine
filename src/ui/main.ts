/** Build 1: ties the run, the picture, the sound, the panels and the mouse together. */
import { Controls } from './controls';
import { byId, Hud, type SaveId } from './hud';
import { lang, setLang, t } from './i18n';
import { loadOptions, saveOptions } from './options';
import { LookPainter } from './look/painter';
import { busyNight, Measure } from './measure';
import { Overlay } from './overlay';
import type { Painter, PainterKind, Quality, Seen } from './painter';
import type { StartId } from '../config';
import { hashWorld } from '../core';
import type { GameCommand, GameEvent } from '../sim/types';
import { parseRecord, parseSlot, Session, type NewRun, type RecordFile, type SlotFile } from './session';
import { Show } from './show';
import { signsOf } from './signs';
import { Sound } from './sound';
import { Stage } from './stage';
import { clockText, reasonValues } from './words';

/** How far the mouse moves before a press becomes a drag, in pixels. */
const DRAG = 6;
const SLOT = 'night-machine-save';
/** One more save, made at the warning before the dark: the dawns in the dark may keep only a run that is already lost. */
const WARNING_SLOT = 'night-machine-save-warning';
const SLOTS: Record<SaveId, string> = { last: SLOT, warning: WARNING_SLOT };
/** The four speeds, by number key. */
const SPEEDS = [1, 3, 6, 12];
/** Seconds between two looks of the panels at the state. */
const PANELS = 0.08;

const options = loadOptions();
const sound = new Sound();
const view = byId('view');
const say = (key: string, values: Record<string, string | number> = {}, urgent = false): void => {
  const words = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, typeof v === 'string' ? t(v) : v]));
  hud.say(t(key, words), urgent);
};
const refuse = (reason: string): void => {
  hud.say(t(`reason.${reason}`, reasonValues(session.board())), false);
  sound.play('refuse');
};
const show = new Show((name, at, power) => sound.play(name, at, power), say);
/** When the graphics card dropped the picture; after some quiet minutes it is forgotten. [Claude, for testing] */
let lostAt: number[] = [];
const FORGET = 5 * 60_000;
/** Dropped twice: the plain painter draws until the player asks for the full picture again. What the options say stays. */
let givenUp = false;
const chosen = (): PainterKind => (givenUp ? 'plain' : options.painter);
let painter: Painter = makePainter();
const controls = new Controls(refuse, () => sound.play('click'));
const overlay = new Overlay();
const hud = new Hud(
  controls,
  {
    saves: () => {
      const own = (['last', 'warning'] as const).flatMap((id) => {
        const kept = loadRun(id);
        return kept && session.cameFrom(kept) ? [{ id, sky: new Session(kept).sky, tick: kept.log.endTick }] : [];
      });
      return own.filter((x, i) => own.findIndex((y) => y.tick === x.tick) === i).sort((x, y) => y.tick - x.tick);
    },
    load: (id) => {
      const kept = loadRun(id);
      if (kept) begin(kept);
    },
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

/** Whatever draws the game: see src/ui/painter.ts. */
function makePainter(kind: PainterKind = chosen(), quality: Quality = options.quality): Painter {
  let made: Painter | null = null;
  if (kind === 'look') {
    try {
      made = new LookPainter(view, show, quality, onLost);
    } catch (e) {
      // No WebGL2 here: the plain painter takes over.
      console.warn('The look cannot be drawn here', e);
      view.replaceChildren();
    }
  }
  byId('noLook').hidden = kind === 'plain' || made !== null;
  byId('lookLost').hidden = !givenUp;
  made ??= new Stage(view, show);
  show.cues = made.cues;
  made.options(options);
  return made;
}

/** Puts another painter in place of the present one, in the middle of a game. */
function changePainter(kind?: PainterKind, quality?: Quality): void {
  painter.dispose();
  painter = makePainter(kind, quality);
  fit();
  painter.settle(session);
}

/** The graphics card has dropped the picture: it is built once more, then the plain painter takes over. */
function onLost(): void {
  const now = performance.now();
  lostAt = [...lostAt.filter((at) => now - at < FORGET), now];
  givenUp ||= lostAt.length > 1;
  setTimeout(() => {
    changePainter();
    applyOptions();
    if (givenUp) say('say.lookLost', {}, true);
  }, 200);
}

/** The player's own game waits aside while the speed is measured. */
let aside: { session: Session; paused: boolean; started: boolean; guide: boolean; view: number; x: number; y: number } | null = null;
const measure = new Measure(
  (kind, quality, from, tiles) => {
    const { camera } = show;
    aside ??= { session, paused: session.paused, started, guide: hud.guideOpen, view: camera.view, x: camera.x, y: camera.y };
    open();
    begin(from);
    session.paused = false;
    hud.guideOpen = false;
    camera.view = tiles;
    changePainter(kind, quality);
    return painter;
  },
  () => {
    if (!aside) return;
    session = aside.session;
    session.paused = true;
    hud.guideOpen = aside.guide;
    controls.reset();
    show.settle(session);
    changePainter();
    Object.assign(show.camera, { view: aside.view, x: aside.x, y: aside.y });
  },
  () => {
    if (!aside) return;
    session.paused = aside.paused;
    if (!aside.started) showTitle();
    aside = null;
  },
);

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
  controls.reset();
  show.settle(session);
  painter.settle(session);
  show.centre(session);
  if (session.playback) say('say.replay');
  if (session.paused && !measure.on) say('say.loaded');
}

// ---- the save slot

/** Keeps the run in the browser. False when the browser refuses. */
function saveRun(id: SaveId = 'last', what: SlotFile | null = null): boolean {
  if (session.playback || session.ended) return false;
  try {
    localStorage.setItem(SLOTS[id], JSON.stringify(what ?? session.slot()));
    return true;
  } catch {
    return false;
  }
}

function loadRun(id: SaveId = 'last'): SlotFile | null {
  try {
    return parseSlot(localStorage.getItem(SLOTS[id]));
  } catch {
    return null;
  }
}

/**
 * A machine that stands in the dark is swallowed within seconds, so no save that the player did not ask for keeps that
 * moment in the place of an older one.
 */
function sinking(): boolean {
  return session.sky.dark && session.board().b.travel.phase !== 'moving' && loadRun() !== null;
}

/** What to do once the player has agreed to lose the saved game. */
let fresh: (() => void) | null = null;

/** A new game takes the place of the saved one at its first save, so it asks once before it starts. */
function askFirst(start: () => void): void {
  const kept = loadRun();
  if (!kept) return start();
  const { sky } = new Session(kept);
  byId('freshAbout').textContent = t('fresh.about', { day: sky.day, clock: clockText(sky.hour) });
  fresh = start;
  byId('fresh').hidden = false;
}

/** What "continue" would open. */
let slot: SlotFile | null = null;

/** Nothing is lost on the way to the title. A run that is over is not saved, so its last save stays. */
function saveOnLeaving(): void {
  if (!sinking()) return void saveRun();
  // The save of the warning serves instead, when it is this run's and newer than what is there.
  const [last, warning] = [loadRun('last'), loadRun('warning')];
  if (warning && session.cameFrom(warning) && !(last && session.cameFrom(last) && last.log.endTick >= warning.log.endTick)) saveRun('last', warning);
}

function showTitle(): void {
  started = false;
  closeMenu();
  slot = loadRun();
  byId('goOn').hidden = slot === null;
  if (slot) {
    const { sky } = new Session(slot);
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
  painter.options(options);
  sound.setVolume(options.volume, options.muted);
  byId('calmFlash').classList.toggle('on', options.calmFlash);
  byId('noShake').classList.toggle('on', options.noShake);
  byId<HTMLInputElement>('volume').value = String(Math.round(options.volume * 100));
  byId('mute').classList.toggle('on', options.muted);
  byId('plain').classList.toggle('on', chosen() === 'plain');
  byId('lowQuality').classList.toggle('on', options.quality === 'low');
  byId('joinSteps').classList.toggle('on', options.joinSteps);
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
let menuPaused = false;
function openMenu(): void {
  byId('menu').hidden = false;
  menuPaused = !session.paused;
  session.paused = true;
}
function closeMenu(): void {
  byId('menu').hidden = true;
  if (menuPaused) session.paused = false;
  menuPaused = false;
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
  session.paused = !session.paused;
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
on('saveNow', () => say(saveRun() ? 'say.saved' : 'say.notSaved'));
on('toTitle', () => {
  saveOnLeaving();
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
on('plain', () => {
  options.painter = chosen() === 'plain' ? 'look' : 'plain';
  givenUp = false;
  lostAt = [];
  applyOptions();
  changePainter();
});
on('lowQuality', () => {
  options.quality = options.quality === 'low' ? 'high' : 'low';
  applyOptions();
  if (chosen() === 'look') changePainter();
});
on('joinSteps', () => {
  options.joinSteps = !options.joinSteps;
  applyOptions();
});
on('measureSpeed', () => {
  closeMenu();
  measure.start();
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
  show.settle(session);
  painter.settle(session);
});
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
  if (!started || measure.on) return;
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
      session.speed = SPEEDS[Number(e.code.slice(5)) - 1] ?? 1;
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

/** Pixels of the picture per pixel of the page. */
function pixelRatio(): number {
  return show.camera.width / Math.max(1, innerWidth);
}

function point(e: { clientX: number; clientY: number }): Seen {
  const k = pixelRatio();
  mouse.x = e.clientX;
  mouse.y = e.clientY;
  const seen = painter.see(session, e.clientX * k, e.clientY * k);
  const { width, height } = session.world.state.map;
  controls.hover = seen.x >= 0 && seen.y >= 0 && seen.x < width && seen.y < height ? Math.floor(seen.y) * width + Math.floor(seen.x) : -1;
  return seen;
}

view.addEventListener('pointerdown', (e) => {
  closeMenu();
  const at = point(e);
  if (e.button !== 0 && e.button !== 1) return;
  view.setPointerCapture(e.pointerId);
  const free = e.button === 0 && controls.tool.kind === 'hand' && !session.playback && at.otter < 0;
  Object.assign(press, { down: true, moved: false, x: e.clientX, y: e.clientY, dragging: false, lift: free ? controls.liftable(session.board(), controls.hover) : null });
});
view.addEventListener('pointermove', (e) => {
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
    const k = pixelRatio();
    show.camera.pan((e.clientX - mouse.x) * k, (e.clientY - mouse.y) * k);
  }
  point(e);
});
view.addEventListener('pointerup', (e) => {
  if (!press.down) return;
  press.down = false;
  const at = point(e);
  if (session.playback || e.button !== 0) return;
  if (press.dragging) {
    controls.use(session, at);
    controls.reset();
  } else if (!press.moved) controls.use(session, at);
});
view.addEventListener('pointercancel', () => {
  press.down = false;
  if (press.dragging) controls.reset();
});
view.addEventListener('pointerleave', () => {
  mouse.over = false;
  if (!press.down) controls.hover = -1;
});
view.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  point(e);
  if (!session.playback) controls.back(session);
});
view.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    const k = pixelRatio();
    show.camera.zoom(Math.exp(Math.sign(e.deltaY) * Math.min(0.2, Math.abs(e.deltaY) * 0.0015)), e.clientX * k, e.clientY * k);
  },
  { passive: false },
);

// ---- frames

function fit(): void {
  // Beyond this many pixels a picture this soft gains nothing.
  const ratio = Math.min(devicePixelRatio || 1, Math.sqrt(3_700_000 / Math.max(1, innerWidth * innerHeight)));
  const w = Math.round(innerWidth * ratio);
  const h = Math.round(innerHeight * ratio);
  show.camera.width = w;
  show.camera.height = h;
  painter.resize(w, h);
}

document.addEventListener('visibilitychange', () => sound.sleep(document.hidden));

/** What the run itself asks of the screen, beyond the picture. */
function react(type: GameEvent['type'], survived: number): void {
  if (session.playback || measure.on) return;
  if (type === 'day.dawn' && !sinking()) say(saveRun() ? 'say.savedDawn' : 'say.notSaved');
  if (type === 'era.warning') saveRun('warning');
  if (type === 'era.light' && survived === 1) {
    hud.survived = true;
    session.paused = true;
  }
}

let last = performance.now();
let looked = 0;
/** The test tools film the game picture by picture instead of letting it run. */
let filming = false;
/** A test without a graphics card draws the picture only this often (milliseconds); the game and the panels go on. */
let rare = 0;
let drawn = { count: 0, at: -1e9, unseen: 0 };

function frame(now: number): void {
  if (filming) return;
  const before = last;
  const real = Math.min(0.1, Math.max(0, (now - before) / 1000));
  last = now;
  const began = performance.now();
  step(real, now);
  measure.frame(now, before, performance.now() - began);
  requestAnimationFrame(frame);
}

/** One picture, `real` seconds after the last one. `blind` = the game goes on, but nothing is drawn. */
function step(real: number, now: number, blind = false): void {
  fit();
  hud.fit();
  // Whoever lets the game go on is done with the options.
  if (!byId('menu').hidden && !session.paused) closeMenu();
  const events = started ? session.frame(real) : [];
  show.handle(events, session);
  for (const e of events) {
    if (e.type === 'command.rejected' && !session.playback) refuse(e.reason);
    if (e.type === 'raid.stuck') console.error(`raid ${e.raid} got stuck and was ended`, JSON.stringify(e.monsters));
    react(e.type, e.type === 'era.light' ? e.survived : 0);
  }
  const { b } = session.board();
  show.camera.keepNear(b.deck.x + b.deck.size / 2, b.deck.y + b.deck.size / 2, 26);
  controls.follow(session.board());
  show.update(session, real);
  drawn.unseen += real;
  if (blind) return;
  if (now - drawn.at >= rare) {
    const signs = signsOf(session.board(), controls);
    painter.draw(session, signs, drawn.unseen);
    overlay.draw(painter, show, session, signs, controls, hud.textBottom * pixelRatio());
    hud.single(overlay.arrowBelowText);
    drawn = { count: drawn.count + 1, at: now, unseen: 0 };
  }
  if (now - looked >= 1000 * PANELS || events.length > 0) {
    looked = now;
    hud.update(session, mouse);
  }
  sound.ear = { x: show.camera.x, half: show.camera.width / show.camera.scale / 2 };
  // The alarm wails for a raid until the lever is down, and before the dark until the machine leaves.
  const { sky } = session;
  const leaving = b.travel.phase === 'moving' || b.travel.phase === 'folding';
  const warned = !sky.dark && sky.toDark <= session.sim.config.battle.era.warningHours * session.hourTicks && !leaving;
  sound.follow(Math.max(show.scene.combat, leaving ? 0.45 : 0), (b.raid !== null && !b.leverDown) || (b.raid === null && warned), session.paused || !started);
}

fit();
applyOptions();
show.settle(session);
show.centre(session);
showTitle();
requestAnimationFrame(frame);

/** Read-only window for the browser test (tools/browser-check.mjs): where a tile is on screen, and the state. */
(globalThis as Record<string, unknown>).nightMachine = {
  screenOf: (x: number, y: number) => {
    const k = pixelRatio();
    return { x: show.camera.screenX(x) / k, y: show.camera.screenY(y) / k };
  },
  world: () => structuredClone(session.world),
  hash: () => hashWorld(session.world),
  painter: () => ({ kind: painter.kind, ...painter.counts() }),
  // Debug commands work only in the developer mode.
  ...(/[#&]dev(?:&|$)/.test(location.hash)
    ? {
        send: (command: GameCommand) => session.send(command),
        look: (view: number, x: number, y: number) => {
          Object.assign(show.camera, { view, x: session.board().b.deck.x + x, y: session.board().b.deck.y + y });
        },
        rare: (ms: number) => {
          rare = ms;
        },
        pictures: () => drawn.count,
        busyNight,
        film: (real: number, blind = false) => {
          filming = true;
          step(real, performance.now(), blind);
        },
      }
    : {}),
};
