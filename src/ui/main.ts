/** Ties the run, the picture, the sound, the panels and the mouse together. */
import { Controls } from './controls';
import { WaySigns } from './fieldSign';
import { callsOff, fleesNow } from './drive';
import { byId, Hud, type SaveId, type WindowId } from './hud';
import { lang, setLang, t, why } from './i18n';
import { faults } from './faults';
import { loadOptions, saveOptions } from './options';
import { LookPainter } from './look/painter';
import { ASKED, Gatherer } from './howItRan';
import { busyNight, cardName, Measure } from './measure';
import { NO_LOAD, weigh } from './overload';
import { Overlay } from './overlay';
import type { Painter, PainterKind, Quality, Seen } from './painter';
import { START_CONFIGS, type StartId } from '../config';
import { hashWorld } from '../core';
import type { GameCommand, GameEvent } from '../sim/types';
import { landAt } from '../sim/battle/derive';
import { isBound } from '../sim/battle/travel';
import { calendarTick, type Sky } from '../sim/battle/calendar';
import { fuelRate, standingRate } from '../sim/battle/devices';
import { outputOf } from '../sim/battle/tier';
import { parseRecord, Session, type NewRun, type RecordFile, type SlotFile } from './session';
import { Show } from './show';
import { rackShown } from './racks';
import { LAYER_KEYS, LAYERS } from './layers';
import { signsOf } from './signs';
import { Sound } from './sound';
import { Stage } from './stage';
import { Notes } from './notes';
import { Saves, type SaveKind } from './saves';
import { StartScreen } from './startScreen';
import { escape } from './bits';
import { clockText } from './timeWords';

/** How far the mouse moves before a press becomes a drag, in pixels (docs/design/raids-screen.md, 1.12.2). */
const DRAG = 8;
/** How much one notch of the wheel zooms (1.12.1). */
const ZOOM = 1.2;
/** The four speeds, by number key. */
const SPEEDS = [1, 3, 6, 12];
/** Seconds between two looks of the panels at the state. */
const PANELS = 0.08;
/** What happens all the time in a fight: the panels do not have to follow it at once. */
const STEADY: ReadonlySet<string> = new Set(['shot', 'shell.fired', 'shell.landed', 'flame', 'wall.struck', 'monster.died', 'turrets.power', 'otter.notice']);

// What nobody catches, from here on.
faults.listen(window);
const options = loadOptions();
const sound = new Sound();
const view = byId('view');
const say = (key: string, values: Record<string, string | number> = {}, urgent = false): void => {
  const words = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, typeof v === 'string' ? t(v) : v]));
  hud.say(t(key, words), urgent);
};
const refuse = (reason: string): void => {
  hud.say(why(reason), false);
  sound.play('refuse');
};
const show = new Show((name, at, power) => sound.play(name, at, power), say);
/** The developer mode (`#dev` in the address): debug commands, and what the test tools need. */
const DEV = /[#&]dev(?:&|$)/.test(location.hash);
/** For the tests, and only in the developer mode: with `&blind` the page runs whole, but no picture is drawn until one is asked for. */
let blind = DEV && /[#&]blind(?:&|$)/.test(location.hash);
/** When the graphics card dropped the picture; after some quiet minutes it is forgotten. [Claude, for testing] */
let lostAt: number[] = [];
const FORGET = 5 * 60_000;
/** Dropped twice: the plain painter draws until the player asks for the full picture again. What the options say stays. */
let givenUp = false;
const chosen = (): PainterKind => (givenUp ? 'plain' : options.painter);
/** Keeps how the game runs, for the record file; a release build only in the developer mode. */
const ran = document.documentElement.dataset.release === undefined || DEV ? new Gatherer() : null;
let painter: Painter = makePainter();
const controls = new Controls(refuse, (what) => sound.play(what ?? 'click'), (reason) => {
  hud.beside(why(reason));
  sound.play('refuse');
});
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
    show: ({ otter, tile, spot }) => {
      const at = otter === undefined ? undefined : session.spot('otter', otter);
      const { width } = session.world.state.map;
      if (at) show.goTo(at.x + 0.5, at.y + 0.5, session);
      else if (spot) show.goTo(spot.x, spot.y, session);
      else if (tile !== undefined) show.goTo((tile % width) + 0.5, Math.floor(tile / width) + 0.5, session);
    },
    window: (name) => openWindow(name),
    closeMenu: () => closeMenu(),
    again: () => askFirst(() => choose(newSeed())),
    same: () => {
      const { seed, start, crew } = session;
      askFirst(() => begin({ seed, start, ...(crew && { crew }) }));
    },
    save: saveRecord,
    goOn: () => {
      hud.survived = false;
      session.paused = false;
    },
    title: () => showTitle(),
    portraits: (things, size) => painter.portraits(things, size),
    lever: () => pullLever(),
    drive: () => drive(),
    steer: (dx, dy) => session.send({ type: 'travel.steer', dx, dy }),
  },
  () => {
    sound.play('click');
    // The buttons carry what they send: with the next picture they must know of this press, or a second quick one repeats it.
    looked = -Infinity;
  },
);
const waySigns = new WaySigns(byId('hud'));
const mouse = { x: 0, y: 0, over: false };
/** While the start page is up the base is only looked at. */
let started = false;
let session = new Session({ seed: seedFromAddress() ?? newSeed(), start: 'beginning' });
faults.now = () => ({ seed: session.seed, tick: session.world.clock.tick });

function newSeed(): number {
  return Math.floor(Math.random() * 2 ** 31);
}

/** Whatever draws the game: see src/ui/painter.ts. */
function makePainter(kind: PainterKind = chosen(), quality: Quality = options.quality): Painter {
  let made: Painter | null = null;
  if (kind === 'look') {
    try {
      made = new LookPainter(view, show, quality, onLost, blind);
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
  if (ran) made.time(true, ASKED);
  return made;
}

/** Puts another painter in place of the present one, in the middle of a game. */
function changePainter(kind?: PainterKind, quality?: Quality): void {
  painter.dispose();
  painter = makePainter(kind, quality);
  fit();
  painter.settle(session);
  hud.drawIcons();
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
let aside: { session: Session; paused: boolean; started: boolean; guide: boolean; due: SaveKind | null; view: number; x: number; y: number } | null = null;
const measure = new Measure(
  (kind, quality, from, tiles) => {
    const { camera } = show;
    aside ??= { session, paused: session.paused, started, guide: hud.guideOpen, due, view: camera.view, x: camera.x, y: camera.y };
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
  () => ({ painter: chosen(), quality: options.quality }),
  () => {
    if (!aside) return;
    session.paused = aside.paused;
    due = aside.due;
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
  // Made first: if we fail, the run on the screen and the title stay as they are.
  const next = faults.during('opening', () => new Session(from));
  if (!next) {
    say('say.openFault', {}, true);
    if (!started) showTitle();
    return;
  }
  open();
  closeMenu();
  faults.during('page', () => ran?.close());
  tickWas = -1;
  session = next;
  byId('fault').hidden = true;
  // A saved game waits until the player has seen where it stands.
  session.paused = 'log' in from;
  hud.survived = false;
  hud.guideOpen = 'start' in from;
  hud.guideList.clear();
  hud.eraOpen = false;
  notes.clear();
  due = null;
  hud.window = '';
  held = null;
  controls.reset();
  show.settle(session);
  painter.settle(session);
  show.centre(session);
  if (session.playback) say('say.replay');
  if (session.paused && !measure.on) say('say.loaded');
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

function openWindow(name: WindowId): void {
  if (name === hud.window || (name !== '' && !(byId('menu').hidden && byId('loads').hidden))) return;
  hud.window = name;
  if (name !== '') hold();
  else letGo();
}

/** Opens a window, or closes it when it is open. */
const switchWindow = (name: WindowId): void => openWindow(hud.window === name ? '' : name);

// ---- saves

/** An automatic save that waits for the end of a raid or of the grace. */
let due: SaveKind | null = null;

/** Saves the run; a save that fails leaves a word on the screen until one works. */
function write(kind: SaveKind): boolean {
  const ok = saves.write(session, kind);
  notes.saved(ok);
  return ok;
}

function saveDue(): void {
  const { b } = session.board();
  if (!due || b.raid || b.era.grace >= 0 || session.ended) return;
  if (!write(due)) say('say.notSaved', {}, true);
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

// ---- a fault in the rules: the run is over here, and nothing of it is saved

/** The save that the window of the fault opens: the last one of this run. */
let lastSave: SlotFile | null = null;

/** In place of a picture, once the rules have broken off: what stands on the screen stays, for the world may be half changed. */
function standStill(real: number): void {
  faults.during('sound', () => {
    sound.follow(0, false, true, started);
    if (tune) sound.accompany(tune, false, true, false, real);
  });
  // The measurement has a run of its own; the player's waits beside it.
  if (!started || measure.on || !byId('fault').hidden) return;
  const kept = faults.during('page', () => ownSaves()[0]);
  lastSave = kept?.file ?? null;
  byId('faultLoad').hidden = !kept;
  byId('faultTitle').hidden = kept !== undefined;
  byId('faultAbout').textContent = kept ? t('intro.goOnAbout', { day: kept.sky.day, clock: clockText(kept.sky.hour) }) : '';
  byId('faultLine').textContent = t('fault.line', { what: session.broken?.text.split('\n')[0] ?? '', tick: session.broken?.tick ?? 0 });
  byId('fault').hidden = false;
  byId('hud').inert = true;
}

// ---- records

function saveRecord(): void {
  // It has to be had whatever else is at fault.
  faults.during('page', () => ran?.close());
  const record = session.record(faults.during('page', () => (session.ran.length > 0 ? cardName() : '')));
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
  begin(record);
}

// ---- options and panels

const VOLUMES = ['volume', 'music', 'effects'] as const;

function applyOptions(): void {
  setLang(options.lang);
  hud.translate();
  painter.options(options);
  sound.setVolume(options);
  byId('calmFlash').classList.toggle('on', options.calmFlash);
  byId('noShake').classList.toggle('on', options.noShake);
  for (const k of VOLUMES) byId<HTMLInputElement>(k).value = String(Math.round(options[k] * 100));
  byId('mute').classList.toggle('on', options.muted);
  byId('plain').classList.toggle('on', chosen() === 'plain');
  for (const b of byId('quality').children) b.classList.toggle('on', (b as HTMLElement).dataset.quality === options.quality);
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
function openMenu(): void {
  openWindow('');
  byId('menu').hidden = false;
  if (started) hold();
}
function closeMenu(): void {
  if (byId('menu').hidden) return;
  byId('menu').hidden = true;
  letGo();
}
/** The first otters of a new game are chosen before anything of it is there; until then the run under the screen stays as it is. */
const startScreen = new StartScreen(START_CONFIGS.beginning.battle, {
  begin: (seed, crew) => begin({ seed, start: 'beginning', crew }),
  back: () => {
    startScreen.close();
    letGo();
    if (!started) showTitle();
  },
  clicked: () => sound.play('click'),
});
function choose(seed: number): void {
  if (started) hold();
  byId('intro').hidden = true;
  startScreen.open(seed);
}
/** The ways to start, from the title. The starts for testing have their fixed otters. */
const startNew = (start: StartId): void =>
  askFirst(() => {
    const seed = seedFromAddress() ?? newSeed();
    if (start === 'beginning') return choose(seed);
    begin({ seed, start });
  });
const pullLever = (): void => {
  const b = session.board().b;
  if (session.playback) return say('say.replay');
  if (!b.raid && !b.leverDown) return refuse('leverLocked');
  session.send({ type: 'lever.set', down: !b.leverDown });
};
/** The button at the generator: off or to anchor. In the dark, and on the way it kept when the fuel ran out in a raid, it is off at once, else the player points at a place. */
const drive = (): void => {
  const { travel } = session.board().b;
  if (isBound(travel, true) || callsOff(session)) session.send({ type: 'travel.set', moving: false });
  else if (fleesNow(session) || travel.fueled) session.send({ type: 'travel.set', moving: true });
  else controls.take({ kind: 'drive' });
};
const togglePause = (): void => {
  if (!held && !session.world.over) sound.play('pause');
  // Whoever lets the game go on is done with the options.
  if (!byId('menu').hidden) {
    closeMenu();
    session.paused = false;
    return;
  }
  if (held || session.world.over) return;
  session.paused = !session.paused;
};
const setSpeed = (speed: number): void => {
  closeMenu();
  if (session.world.over) return;
  ran?.picked();
  // A pause stays a pause (docs/design/raids-screen.md, 1.7.1).
  session.speed = speed;
};

on('start', () => startNew('beginning'));
on('startLast', () => startNew('lastDay'));
on('startRaid', () => startNew('bigRaid'));
on('freshNo', () => (byId('fresh').hidden = true));
on('freshYes', () => {
  byId('fresh').hidden = true;
  fresh?.();
  fresh = null;
});
on('goOn', () => {
  if (slot) begin(slot);
});
on('saveNow', () => say(session.ended || session.playback ? 'say.notSaved' : write('own') ? 'say.saved' : 'say.notSaved'));
on('openLoads', showLoads);
on('introLoads', showLoads);
on('loadsBack', () => {
  byId('loads').hidden = true;
  letGo();
  if (!started) showTitle();
});
for (const [id, name] of [['openTable', 'table'], ['openResearch', 'research'], ['openLog', 'log']] as const) {
  on(id, () => {
    closeMenu();
    switchWindow(name);
  });
}
on('toTitle', () => {
  // Nothing is lost on the way to the title without a word. A run that is over is not saved, so its last save stays.
  const keeps = !session.playback && !session.ended && !sinking();
  if (keeps && !write('left') && !leaving) {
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
on('introLanguage', switchLanguage);
on('language', switchLanguage);
byId('pause').addEventListener('click', togglePause); // It has a sound of its own.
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
byId('quality').addEventListener('click', (e) => {
  const picked = (e.target as HTMLElement).dataset.quality as Quality | undefined;
  if (!picked || picked === options.quality) return;
  options.quality = picked;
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
for (const k of VOLUMES) {
  byId<HTMLInputElement>(k).addEventListener('input', () => {
    options[k] = Number(byId<HTMLInputElement>(k).value) / 100;
    options.muted = false;
    applyOptions();
  });
}
on('save', saveRecord);
on('open', () => byId('file').click());
byId<HTMLInputElement>('file').addEventListener('change', () => {
  const input = byId<HTMLInputElement>('file');
  const file = input.files?.[0];
  input.value = '';
  if (file) void openRecord(file);
});
on('faultRecord', saveRecord);
on('faultLoad', () => lastSave && begin(lastSave));
on('faultTitle', () => {
  byId('fault').hidden = true;
  // The title looks at a base that is whole.
  begin({ seed: newSeed(), start: 'beginning' });
  showTitle();
});
on('leaveReplay', () => showTitle());
on('nextRaid', () => {
  session.skipToNextRaid();
  show.settle(session);
  painter.settle(session);
});
on('inside', () => session.send({ type: 'crew.stance', stance: 'inside' }));
on('post', () => session.send({ type: 'crew.stance', stance: 'post' }));
for (const e of document.querySelectorAll<HTMLElement>('[data-speed]')) {
  e.addEventListener('click', () => {
    setSpeed(Number(e.dataset.speed));
    sound.play('speed');
  });
}

addEventListener('keydown', (e) => {
  if (measure.on || !byId('fault').hidden) return;
  if (startScreen.isOpen) {
    if (e.code === 'Escape' && !e.repeat) startScreen.back();
    return;
  }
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
  // Not the key beside it that changes the language or the third level of a keyboard.
  if (e.key === 'Alt') {
    // In a browser on Windows Alt alone would take the keyboard to the menu.
    e.preventDefault();
    overlay.hurt = !e.ctrlKey && !e.metaKey;
    return;
  }
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  switch (e.code) {
    case 'Space':
      // Held down it moves the view; the pause comes when it is let go without that.
      e.preventDefault();
      space = { held: true, used: false };
      break;
    case 'Digit1':
    case 'Digit2':
    case 'Digit3':
    case 'Digit4':
      setSpeed(SPEEDS[Number(e.code.slice(5)) - 1] ?? 1);
      sound.play('speed');
      break;
    case 'KeyL':
      pullLever();
      break;
    case 'KeyT':
      if (!session.playback) switchWindow('table');
      break;
    case 'KeyN':
      if (!session.playback) switchWindow('research');
      break;
    case 'KeyB':
      if (!session.playback && !held) hud.toggleBuild();
      break;
    case 'KeyZ':
    case 'KeyX':
    case 'KeyV': {
      const layer = LAYERS.find((id) => e.code === `Key${LAYER_KEYS[id]}`);
      if (layer && !session.playback) hud.layers.press(layer, session.board(), controls.tool);
      break;
    }
    case 'KeyJ':
      if (!session.playback) switchWindow('log');
      break;
    case 'KeyG':
      if (!session.playback) controls.dig(session);
      break;
    case 'KeyM':
      // In the dark every second counts: it is off at once, as with the button. A key never calls the way off.
      if (session.playback) break;
      if ((fleesNow(session) || session.board().b.travel.fueled) && !isBound(session.board().b.travel, true)) session.send({ type: 'travel.set', moving: true });
      else controls.take({ kind: 'drive' });
      break;
    case 'KeyC':
      show.back(session);
      break;
    case 'KeyR':
      controls.turnCarried(session.board());
      break;
    case 'Escape':
      // With nothing left to step back from, the menu opens.
      if (!hud.stepBack()) openMenu();
      break;
    default:
      return;
  }
});
addEventListener('keyup', (e) => {
  if (e.key === 'Alt') {
    e.preventDefault();
    overlay.hurt = false;
    return;
  }
  if (e.code !== 'Space') return;
  if (started && space.held && !space.used) togglePause();
  space.held = false;
});
addEventListener('blur', () => (space.held = overlay.hurt = false));
// A pressed button must not swallow the space bar afterwards.
addEventListener('pointerup', () => (document.activeElement as HTMLElement | null)?.blur?.());

// ---- the mouse on the picture

/** The space bar: `used` = the view was dragged while it was down. */
let space = { held: false, used: false };
/** `button` = the one that is down, `pan` = it can only move the view, `sent` = it has sent an otter somewhere and means nothing more. */
const press = { down: false, moved: false, button: 0, pan: false, sent: false, x: 0, y: 0, painting: false, marking: false, wipe: null as ReturnType<Controls['wipes']> };

/** Pixels of the picture per pixel of the page. */
function pixelRatio(): number {
  return show.camera.dots;
}

/** The right button has gone down: does it send an otter? With space held it moves the view. */
function sends(when: number): boolean {
  return !space.held && !session.playback && controls.send(session, when);
}

function point(e: { clientX: number; clientY: number; altKey?: boolean }): Seen {
  // Its key may have been let go where this page did not see it.
  if (!e.altKey) overlay.hurt = false;
  mouse.x = e.clientX;
  mouse.y = e.clientY;
  return aim();
}

/** Finds what is under the mouse, which may stand still while the picture moves. */
function aim(): Seen {
  const k = pixelRatio();
  const seen = painter.see(session, mouse.x * k, mouse.y * k);
  const { map, battle } = session.world.state;
  controls.point(seen, battle ? { x: battle.travel.x - session.ground.x, y: battle.travel.y - session.ground.y } : { x: 0, y: 0 }, map);
  controls.monster = seen.monster;
  controls.body = seen.body;
  return seen;
}

view.addEventListener('pointerdown', (e) => {
  const at = point(e);
  if (e.button > 2) return;
  if (e.button === 0) closeMenu();
  view.setPointerCapture(e.pointerId);
  const board = session.board();
  const sent = e.button === 2 && sends(e.timeStamp);
  // The middle button, the right one and any with space held move the view (docs/design/raids-screen.md, 1.12.1), but the
  // right one that goes down on a plan wipes.
  const pan = e.button !== 0 || space.held;
  const painting = !pan && controls.draws(board) && !session.playback;
  controls.startStroke(at.x, at.y);
  const marking = !pan && !painting && !session.playback && controls.startMarking(board);
  const wipe = !session.playback && !space.held && !sent && e.button !== 1 ? controls.wipes(board, e.button === 2) : null;
  if (painting) controls.use(session, at.x, at.y, at.otters, e.timeStamp);
  Object.assign(press, { painting, marking, wipe, pan, sent, button: e.button, down: true, moved: false, x: e.clientX, y: e.clientY });
});
view.addEventListener('pointermove', (e) => {
  mouse.over = true;
  if (press.down && !press.moved && Math.hypot(e.clientX - press.x, e.clientY - press.y) > DRAG) {
    press.moved = true;
    if (controls.marking) controls.marking.box = true;
    if (space.held) space.used = true;
    if (press.wipe) controls.startWiping(press.wipe);
  }
  // With a tool in hand the left button leaves the view where it is; with nothing in hand it moves it, whatever it went
  // down on: things are moved from their panel only [director 2026-12-25].
  if (press.down && press.moved && !press.painting && !press.marking && !press.wipe && !press.sent && (press.pan || controls.tool.kind === 'hand')) {
    const k = pixelRatio();
    show.pan((e.clientX - mouse.x) * k, (e.clientY - mouse.y) * k);
  }
  const to = point(e);
  // While another button is down, for one that drags the view, a press comes as a move.
  if (press.down && e.button === 2 && (e.buttons & 2) !== 0) sends(e.timeStamp);
  if (press.down && press.painting) controls.paint(session, to.x, to.y);
  if (press.down && press.moved && press.wipe) controls.wipe(session, to.x, to.y);
});
view.addEventListener('pointerup', (e) => {
  if (!press.down) return;
  press.down = false;
  // After the click itself is done with.
  queueMicrotask(() => controls.endStroke());
  const at = point(e);
  // Two buttons at once end here with the one let go last: that is no click, and nothing is put down.
  if (e.button !== press.button || press.sent) return;
  if (e.button === 2 && !press.moved) {
    hud.stepBack(() => !session.playback && (controls.order(session) || controls.callOff(session)));
    return;
  }
  if (session.playback || press.pan || press.painting) return;
  if (press.marking) controls.endMarking(session);
  else if (!press.moved) controls.use(session, at.x, at.y, at.otters, e.timeStamp);
});
view.addEventListener('pointercancel', () => {
  press.down = false;
  controls.endStroke();
});
view.addEventListener('pointerleave', () => {
  mouse.over = false;
  if (!press.down) controls.away();
});
// The browser's own menu never opens, wherever the button is let go.
addEventListener('contextmenu', (e) => e.preventDefault());
view.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    const k = pixelRatio();
    // A notch counts 100 here; a touchpad sends many small steps, which add up to the same.
    const notches = e.deltaMode === 0 ? Math.max(-1, Math.min(1, e.deltaY / 100)) : Math.sign(e.deltaY);
    show.zoom(ZOOM ** notches, e.clientX * k, e.clientY * k);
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
  show.camera.dots = ratio;
  painter.resize(w, h);
}

/** The page was out of sight: the next gap between two pictures says nothing. */
let away = false;
// The title has music too: a click or key anywhere wakes the sound, as browsers want it.
for (const type of ['pointerdown', 'pointerup', 'keydown'] as const) addEventListener(type, () => sound.start(), { capture: true });
document.addEventListener('visibilitychange', () => {
  sound.sleep(document.hidden);
  away = true;
});

/** What the run itself asks of the screen, beyond the picture. */
function react(type: GameEvent['type'], survived: number): void {
  if (session.playback || measure.on) return;
  if (type === 'day.dawn') due = 'dawn';
  if (type === 'era.warning') due = 'warning';
  if (type === 'era.light' && survived === 1) {
    hud.survived = true;
    session.paused = true;
  }
}

/** What the ticks of the last frame took, and of the stretch before it (milliseconds). */
let ticked = 0;
let load = NO_LOAD;
/** And telling the card what to draw, and all of our code together. */
let painted = 0;
let scripted = 0;
/** The tick before the last frame, or -1 when none of a game was shown. */
let tickWas = -1;
/** Ticks too heavy for this computer: one step of speed less, and a word about it (docs/design/raids-screen.md, 1.7.5). */
function guard(passed: number): void {
  const before = load;
  const next = weigh(before, passed, ticked);
  load = session.paused || measure.on ? NO_LOAD : next.load;
  const lower = SPEEDS.filter((x) => x < session.speed).pop();
  if (!next.over || session.paused || measure.on || lower === undefined) return;
  ran?.lowered(session.speed, lower, (before.ticks + ticked) / (before.passed + passed));
  session.speed = lower;
  say('say.tooFast', { n: lower });
}

/** Keeps how the last picture went, `gap` milliseconds before this one (src/ui/howItRan.ts). */
function gather(gap: number): void {
  const { tick } = session.world.clock;
  if (tickWas >= 0 && !away && !document.hidden) {
    ran?.picture(session.ran, { gap, rules: ticked, draw: painted, own: scripted, tick, ticks: tick - tickWas, paused: session.paused, speed: session.speed }, () => ({
      hour: calendarTick(session.board().b, session.world.clock) / session.hourTicks,
      tickRate: session.sim.config.tickRate,
      painter: painter.kind === 'look' ? `look ${options.quality}` : painter.kind,
      counts: painter.counts(),
      window: [innerWidth, innerHeight, Math.round(show.camera.dots * 100) / 100],
    }));
  }
  away = false;
  tickWas = started && !session.playback && !measure.on ? tick : -1;
}

/** With one of these a fight has begun. */
const FIRED: ReadonlySet<GameEvent['type']> = new Set<GameEvent['type']>(['shot', 'flame', 'shell.fired', 'wall.struck', 'raid.contact']);

/** What the player has to hear through the music. */
const NEEDED: ReadonlySet<GameEvent['type']> = new Set<GameEvent['type']>(['structure.wrecked', 'breach', 'otter.down']);

let last = performance.now();
/** How many turrets there were when the breaker clicked last. */
let broke = -1;
let looked = 0;
/** The test tools film the game picture by picture instead of letting it run. */
let filming = false;
/** For the tests: at the fastest speed each frame plays on for this many milliseconds more, so that hours pass in a moment. */
let hurry = 0;
/** A test without a graphics card draws the picture only this often (milliseconds); the game and the panels go on. Without a picture the marks over it are still work for the processor. */
let rare = blind ? 100 : 0;
let drawn = { count: 0, at: -1e9, unseen: 0 };

function frame(now: number): void {
  if (filming) return;
  // Asked for first: whatever goes wrong in this one, there is a next one.
  requestAnimationFrame(frame);
  const before = last;
  const real = Math.min(0.1, Math.max(0, (now - before) / 1000));
  last = now;
  if (!session.broken) {
    faults.during('page', () => {
      gather(now - before);
      guard(now - before);
    });
  }
  const began = performance.now();
  while (started && !session.paused && !session.broken && session.speed === SPEEDS.at(-1) && performance.now() - began < hurry) step(0.1, now, true);
  step(real, now);
  const script = (scripted = performance.now() - began);
  // The speed measurement compares pictures of one size.
  faults.during('page', () => {
    if (measure.on) {
      measure.frame(now, before, script);
      // After the last picture it is the player's own game again.
      if (measure.on) session.speed = measure.speed;
    } else painter.paced?.((now - before) / 1000, script / 1000);
  });
}

/**
 * One picture, `real` seconds after the last one. `unseen` = the game goes on, but nothing is drawn. Each part stands for
 * itself: when one fails, it is written down (./faults.ts) and the others go on.
 */
function step(real: number, now: number, unseen = false): void {
  if (session.broken) return standStill(real);
  faults.during('panels', () => {
    fit();
    hud.fit();
    show.cover(hud.covered, session);
  });
  const before = performance.now();
  const events = started ? session.frame(real) : [];
  // Hours that a test hurries through are no measure of this computer.
  if (!unseen) ticked = performance.now() - before;
  // It broke in this very moment.
  if (session.broken) return standStill(real);
  faults.during('picture', () => show.handle(events, session));
  for (const e of events) {
    faults.during('panels', () => {
      if (e.type === 'command.rejected' && !session.playback) refuse(e.reason);
      if (e.type === 'raid.stuck') console.error(`raid ${e.raid} got stuck and was ended`, JSON.stringify(e.monsters));
      if (!session.playback) notes.hear(e, session.board());
    });
    react(e.type, e.type === 'era.light' ? e.survived : 0);
  }
  if (started && !session.playback && !measure.on) faults.during('saving', saveDue);
  const gauge = faults.during('picture', () => follow(real)) ?? null;
  drawn.unseen += real;
  painted = 0;
  if (unseen) return;
  if (now - drawn.at >= rare) {
    const from = performance.now();
    faults.during('picture', () => draw(gauge));
    drawn = { count: drawn.count + 1, at: now, unseen: 0 };
    painted = performance.now() - from;
  }
  if (now - looked >= 1000 * PANELS || events.some((e) => !STEADY.has(e.type))) {
    looked = now;
    faults.during('panels', () => hud.update(session, mouse));
  }
  faults.during('sound', () => {
    hear();
    accompany(events, real);
  });
}

/** What is in the picture and under the mouse, moved on by `real` seconds. Gives what the thing in hand does to the power. */
function follow(real: number): ReturnType<Controls['gauge']> {
  show.empty = startScreen.isOpen;
  show.camera.keepOn(session.world.state.map.width, session.world.state.map.height);
  controls.follow(session.board());
  show.lids.clicked = rackShown(session.board(), controls.inspected, controls.floor);
  show.update(session, real);
  controls.slide(show.slid.x, show.slid.y);
  // Under a mouse that stands still the ground passes, and monsters run while turrets or an otter are to be sent at them.
  if (mouse.over && (show.passed.gone !== 0 || show.slid.x !== 0 || show.slid.y !== 0 || controls.guns(session.board()).length > 0 || controls.sends(session.board()))) aim();
  // The turret in hand pushes one out of the power: one click, and again only when there are more turrets or it was held where all fit.
  const gauge = controls.gauge(session);
  if (controls.tool.kind === 'hand' || gauge?.breaks === false) broke = -1;
  else if (gauge?.breaks && Object.keys(gauge.mounts).length !== broke && session.board().d.deck[controls.hover] === 1) {
    broke = Object.keys(gauge.mounts).length;
    sound.play('breaker');
  }
  return gauge;
}

/** The picture, and the marks over it. */
function draw(gauge: ReturnType<Controls['gauge']>): void {
  const signs = { ...signsOf(session.board(), controls, session.playback !== null), power: gauge, facing: mouse.over ? controls.facing(session, hud.layers.shown(session.board(), controls.tool)) : null, lit: hud.lit(session) };
  painter.draw(session, signs, drawn.unseen);
  if (!show.empty) overlay.draw(painter, show, session, signs, controls, hud.textBottom * pixelRatio(), session.playback ? null : hud.layers.shown(session.board(), controls.tool));
  hud.single(overlay.arrowBelowText);
  waySigns.update(session.board(), session.world.clock.tick, show, started, controls.tool.kind === 'drive');
}

function hear(): void {
  const { b } = session.board();
  const { camera } = show;
  sound.ear = { x: camera.x, y: camera.y, half: camera.width / camera.scale / 2, high: camera.view / 2 };
  sound.speed = session.speed;
  // The alarm wails for a raid until the lever is down, and before the dark until the machine leaves.
  const { sky } = session;
  const leaving = b.travel.phase === 'moving' || b.travel.phase === 'folding';
  const warned = !sky.dark && sky.toDark <= session.sim.config.battle.era.warningHours * session.hourTicks && !leaving;
  sound.follow(Math.max(show.scene.combat, leaving ? 0.45 : 0), (b.raid !== null && !b.leverDown) || (b.raid === null && warned), session.paused || !started, started);
  sound.run(show.running);
}

/** What the music knows of the fight that is on: the run it belongs to, whether anybody has fired yet, and whether fuel burned in it. */
const fight = { of: session, run: 0, fought: false, burnt: false };

/** What the music was told last. */
let tune: Parameters<Sound['accompany']>[0] | null = null;
/** The music goes with what is shown. */
function accompany(events: readonly GameEvent[], real: number): void {
  const { b } = session.board();
  if (fight.of !== session) Object.assign(fight, { of: session, run: fight.run + 1, fought: false, burnt: false });
  if (events.some((e) => e.type === 'raid.alarm')) fight.fought = fight.burnt = false;
  if (events.some((e) => e.type === 'flame')) fight.burnt = true;
  // A game opened in the middle of a raid knows from its record that the monsters have arrived.
  if (b.raid && ((b.records.at(-1)?.contactTick ?? -1) >= 0 || events.some((e) => FIRED.has(e.type)))) fight.fought = true;
  if (events.some((e) => NEEDED.has(e.type))) sound.music.makeWay();
  const { dark, toDark } = session.sky;
  const warned = !dark && toDark <= session.sim.config.battle.era.warningHours * session.hourTicks;
  const raid = b.raid !== null;
  const driving = b.travel.phase === 'moving';
  tune = { run: fight.run, started, ended: session.ended, dark, warned, raid, fought: raid && fight.fought };
  sound.accompany(tune, driving, session.paused, fight.burnt, real);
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
  /** The rectangle around the whole machine. */
  box: () => ({ ...session.board().d.box }),
  hash: () => hashWorld(session.world),
  /** The numbers of the calendar, of the fuel that an hour takes and of the power, so that a check need not know them. */
  calendar: () => {
    const board = session.board();
    const { era, time } = board.cfg;
    return structuredClone({ era, time, standing: standingRate(board), driving: fuelRate(board), output: outputOf(board), toDark: session.sky.toDark / session.hourTicks });
  },
  /** Where the monsters are seen, by id: they glide between their tiles. */
  monsters: () => [...show.monsters].map(([id, { x, y }]) => ({ id, x, y })),
  painter: () => ({ kind: painter.kind, ...painter.counts() }),
  /** Tiles of rocks and veins, which the state does not list: they come from the seed. */
  land: () => {
    const { d, cfg } = session.board();
    return [...d.land.keys()].flatMap((tile) => (d.land[tile] === 0 ? [] : [{ x: tile % d.width, y: Math.floor(tile / d.width), item: landAt(d, cfg, tile)?.item ?? '' }]));
  },
  /** What the music follows and which of its layers run; `audio` = what the browser says of the sound as a whole. */
  music: () => ({ situation: sound.music.follower.situation, hold: sound.music.follower.hold, ready: sound.music.ready, layers: sound.music.sounding(), audio: sound.state }),
  /** What the effects are made of and what was heard of them so far. */
  effects: () => ({ ready: sound.store.ready, bytes: sound.store.bytes, made: Object.fromEntries(sound.store.made), heard: Object.fromEntries(sound.heard), voices: sound.voices, runs: sound.sawing() }),
  /** Is the view still on its way to a place it was sent to? */
  gliding: () => show.motion.gliding,
  // Debug commands work only in the developer mode.
  ...(DEV
    ? {
        send: (command: GameCommand) => session.send(command),
        look: (view: number, x: number, y: number) => {
          show.motion.hold();
          Object.assign(show.camera, { view, x: session.board().b.deck.x + x, y: session.board().b.deck.y + y });
        },
        rare: (ms: number) => {
          rare = ms;
        },
        pictures: () => drawn.count,
        /** Where an otter is seen, on its way from tile to tile too. */
        otterAt: (id: number) => session.spot('otter', id),
        /** The tile that a turret burns at now, or null while it has no jet. */
        jetAt: (tile: number) => {
          const m = show.mounts.get(tile);
          return m?.aim && m.burns > 0 ? { x: m.aim.x - 0.5, y: m.aim.y - 0.5 } : null;
        },
        blind: (on: boolean) => {
          blind = on;
          painter.blind = on;
        },
        hurry: (ms: number) => {
          hurry = ms;
        },
        busyNight,
        /**
         * Throws on purpose so many times: the rules after a tick that the log knows nothing of, the panels, or the
         * painter (tools/fault-check.mjs).
         */
        fail: (place: 'rules' | 'panels' | 'picture', times: number) => {
          const [thing, name] = ({ rules: [session.sim, 'step'], panels: [hud, 'update'], picture: [painter, 'draw'] } as const)[place];
          const own = thing as unknown as Record<string, (...args: unknown[]) => unknown>;
          const real = own[name] as (...args: unknown[]) => unknown;
          let left = times;
          own[name] = (...args) => {
            if (left-- <= 0) return real.apply(thing, args);
            if (place === 'rules') real.apply(thing, args);
            throw new Error(`on purpose, ${left} left`);
          };
        },
        faults: () => structuredClone(faults.list),
        film: (real: number, unseen = false) => {
          filming = true;
          step(real, performance.now(), unseen);
        },
      }
    : {}),
};
