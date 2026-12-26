// What rests on the screen must not tremble: films the machine under way, picture by picture and in uneven pictures as a
// real computer makes them, and asks how much a place at rest changes from one picture to the next.
//   npm run build && npm run rest [-- light,low,high=light,high]
// By day the view rests on the ground: it is filmed ahead of the machine at 12 times the speed, where every picture is
// blended with the ones before (src/ui/look/flow.ts), and at normal speed, where only its shadows could move. After C the
// view goes along with the machine: then its walls must rest. That the machine really drives meanwhile is asked too.
// And nothing may smear: the machine and the ground go different ways, and a fast picture has to show both as the pause
// does that follows on it, where nothing is blended: after C, in the dark, and at the inner corner of a base like an L.
// Only where the machine races over a view at rest it is blurred along its way, or it would flash; the ground is not. Not seen here: whether what moves looks good. About a minute. Exits 1 on any failure.
import { AT, browser, built, Game, PAGE, saves, sideBySide } from './check/kit.mjs';

/** Milliseconds from picture to picture. */
const UNEVEN = [33, 50, 40, 67];
const DRAWN = 5;
/** Pictures before those that count: what the change of speed has left is gone by then. */
const BEFORE = 10;
/** So much of 255 a pixel may change, and all of them in the mean. Lamps that come up slowly are in it. With the faults of 2026-12-26 it was 21 to 79, and 2.3 in the mean at 12x. */
const MOST = 12;
const MEAN = 0.2;

/** So many of a hundred pixels may be off when nothing smears: otters, dust and tracks go their own way. */
const SMEARS = 4;
/** What a blurred machine keeps at most of the edges across its way, as a share of those in the pause. */
const SOFT = 0.5;

/** `look` = tiles in the height of the picture and its middle, from the corner of the core; `rests` = the tiles that are looked at, else the whole picture; `before` = more pictures than BEFORE: the view takes up the machine's speed over half a second, and it needs as long again until nothing of it can be seen; `save` = the game, `sharp` = it is held against the pause, and off is what differs by more than this; `blurred` = the tiles of the machine that has to be blurred: there and close by nothing is held against the pause. */
const VIEWS = {
  'the ground at 12x': { speed: 12, look: [14, 48, 4.5] },
  'the ground at 1x': { speed: 1, look: [14, 48, 4.5] },
  // The wall in the north: nobody walks on it, and no lamp of it blinks.
  'the machine at 12x, the view going along': { speed: 12, look: [14, 4.5, 4.5], along: true, before: 25, rests: [1, 0, 3, 0.8] },
  'the ground beside the machine at 12x, by day': { speed: 12, look: [22, 4.5, 4.5], sharp: 12, blurred: [-9, 0, 18, 9] },
  'machine and ground at 12x, the view going along': { speed: 12, look: [16, 4.5, 4.5], along: true, before: 25, sharp: 12 },
  'machine and ground at 12x, in the dark': { speed: 12, look: [12, 13, 4.5], before: 25, sharp: 3, save: 'dark' },
  'the corner of an L at 12x, the view going along': { speed: 12, look: [14, -3, 11], along: true, before: 25, sharp: 12, save: 'corner' },
};

/** Runs in the page. */
const film = async ({ at, speed, look, along, rests, sharp, blurred, uneven, before, drawn }) => {
  const n = globalThis.nightMachine;
  const press = (what) => document.querySelector(what).click();
  n.film(0);
  press(at.goOn);
  n.film(0);
  if (document.querySelector(at.pause).classList.contains('on')) press(at.pause);
  press(`[data-speed="${speed}"]`);
  if (along) dispatchEvent(new KeyboardEvent('keydown', { key: 'c', code: 'KeyC' }));
  n.film(0.03);
  n.look(...look);
  // Only up to the one that has it: every canvas that is asked gets one, and with too many the game loses its own.
  const gl = [...document.querySelectorAll('canvas')].find((c) => c.getContext('webgl2')).getContext('webgl2');
  const [w, h] = [gl.drawingBufferWidth, gl.drawingBufferHeight];
  const { deck } = n.world().state.battle;
  const pixels = ([x, y, wide, high]) => {
    const [a, b] = [n.screenOf(deck.x + x, deck.y + y), n.screenOf(deck.x + x + wide, deck.y + y + high)];
    const k = w / innerWidth;
    return [a.x * k, h - b.y * k, (b.x - a.x) * k, (b.y - a.y) * k].map(Math.round);
  };
  const part = rests ? pixels(rests) : [0, 0, w, h];
  const read = () => {
    const px = new Uint8Array(part[2] * part[3] * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    gl.readPixels(...part, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return px;
  };
  const from = n.world().state.battle.travel.gone;
  let [last, most, mean, light] = [null, 0, 0, 0];
  for (let i = 0; i < before + drawn; i++) {
    n.film(uneven[i % uneven.length] / 1000);
    if (i < before - 1) continue;
    const px = read();
    if (last) {
      let sum = 0;
      for (let p = 0; p < px.length; p++) {
        if (p % 4 === 3) continue;
        const d = Math.abs(px[p] - last[p]);
        sum += d;
        if (d > most) most = d;
      }
      mean = Math.max(mean, sum / (px.length * 0.75));
    } else for (let p = 0; p < px.length; p += 4) light = Math.max(light, px[p]);
    last = px;
  }
  const { gone, phase } = n.world().state.battle.travel;
  let [smears, held, soft] = [0, 0, 0];
  if (sharp) {
    press(at.pause);
    n.film(0);
    const px = read();
    // Around a blurred machine: half the way it is blurred over, its tracks and its shadow.
    const [x, y, wide, high] = blurred ?? [0, 0, 0, 0];
    const inside = ([x0, y0, a, b], p) => blurred && p % w >= x0 && p % w < x0 + a && Math.floor(p / w) >= y0 && Math.floor(p / w) < y0 + b;
    const [machine, close] = [pixels([x, y, wide, high]), pixels([x - 3, y - 1, wide + 6, high + 2.5])];
    const off = (p, a, q, b) => Math.max(Math.abs(a[p] - b[q]), Math.abs(a[p + 1] - b[q + 1]), Math.abs(a[p + 2] - b[q + 2]));
    let [now, then] = [0, 0];
    for (let p = 0; p < px.length; p += 4) {
      if (inside(machine, p / 4) && inside(machine, p / 4 + 1)) {
        now += off(p, last, p + 4, last);
        then += off(p, px, p + 4, px);
      }
      if (inside(close, p / 4)) continue;
      held++;
      if (off(p, px, p, last) > sharp) smears++;
    }
    smears *= 100 / held;
    soft = now / Math.max(1, then);
  }
  return { smears, soft, most, mean, light, gone: (gone - from) / 1000, phase, speed: document.querySelector(`[data-speed="${speed}"]`).classList.contains('on') };
};

built();
const wanted = (process.argv[2] ?? 'light,high').split(',');
const kept = await saves(['driving', 'dark', 'corner']);
const began = Date.now();
let failed = 0;
const jobs = wanted.flatMap((quality) => Object.entries(VIEWS).map(([name, view]) => ({ quality, name, view })));
await sideBySide(jobs, async ({ quality, name, view }) => {
  const b = await browser();
  try {
    const game = await Game.open(b, { width: 480, height: 270, quality, picture: 'look', file: PAGE });
    await game.page.evaluate((text) => localStorage.setItem('night-machine-save', text), kept[view.save ?? 'driving']);
    await game.visit();
    const seen = await game.page.evaluate(film, { at: AT, before: BEFORE, ...view, uneven: UNEVEN, drawn: DRAWN });
    const way = (view.speed * 1.5 * ((view.before ?? BEFORE) + DRAWN) * UNEVEN.reduce((p, q) => p + q)) / UNEVEN.length / 1000;
    const wrong = [
      ...(view.sharp ? (seen.smears > SMEARS ? ['it smears'] : []) : seen.most > MOST || seen.mean > MEAN ? ['it trembles'] : []),
      ...(view.blurred && !(seen.soft > 0 && seen.soft < SOFT) ? [`the machine is not blurred: it keeps ${seen.soft.toFixed(2)} of its edges`] : []),
      ...(seen.phase !== 'moving' || !seen.speed || seen.gone < way / 2 ? [`the machine does not drive as it should (${seen.gone} tiles, ${seen.phase})`] : []),
      ...(seen.light < 60 ? ['the picture is dark'] : []),
      ...game.trouble,
    ];
    if (wrong.length > 0) failed++;
    console.log(`${wrong.length > 0 ? 'FAIL' : 'ok  '} ${quality}, ${name}: ${view.sharp ? `${seen.smears.toFixed(2)} of 100 pixels are not as in the pause${view.blurred ? `, ${seen.soft.toFixed(2)} of the edges of the machine are left` : ''}` : `at most ${seen.most} of 255 from picture to picture, ${seen.mean.toFixed(3)} in the mean`}, over ${seen.gone.toFixed(1)} tiles${wrong.map((x) => `\n     ${x}`).join('')}`);
  } finally {
    await b.close();
  }
});
console.log(`\n${jobs.length} views in ${((Date.now() - began) / 1000).toFixed(0)} s, ${failed} failure(s)`);
process.exit(failed === 0 ? 0 : 1);
