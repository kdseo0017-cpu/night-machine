// What rests on the screen must not tremble: films the machine under way, picture by picture and in uneven pictures as a
// real computer makes them, and asks how much a place at rest changes from one picture to the next.
//   npm run build && npm run rest [-- light,low,high=light,high]
// By day the view rests on the ground: it is filmed ahead of the machine at 12 times the speed, where every picture is
// blended with the ones before (src/ui/look/flow.ts), and at normal speed, where only its shadows could move. After C the
// view goes along with the machine: then its walls must rest. That the machine really drives meanwhile is asked too.
// Not seen here: whether what moves looks good. Under a minute. Exits 1 on any failure.
import { AT, browser, built, Game, PAGE, saves, sideBySide } from './check/kit.mjs';

/** Milliseconds from picture to picture. */
const UNEVEN = [33, 50, 40, 67];
const DRAWN = 5;
/** Pictures before those that count: what the change of speed has left is gone by then. */
const BEFORE = 10;
/** So much of 255 a pixel may change, and all of them in the mean. Lamps that come up slowly are in it. With the faults of 2026-12-26 it was 21 to 79, and 2.3 in the mean at 12x. */
const MOST = 12;
const MEAN = 0.2;

/** `look` = tiles in the height of the picture and its middle, from the corner of the core; `rests` = the tiles that are looked at, else the whole picture. `before` = more pictures than BEFORE: the view takes up the machine's speed over half a second, and it needs as long again until nothing of it can be seen. */
const VIEWS = {
  'the ground at 12x': { speed: 12, look: [14, 48, 4.5] },
  'the ground at 1x': { speed: 1, look: [14, 48, 4.5] },
  // The wall in the north: nobody walks on it, and no lamp of it blinks.
  'the machine at 12x, the view going along': { speed: 12, look: [14, 4.5, 4.5], along: true, before: 25, rests: [1, 0, 3, 0.8] },
};

/** Runs in the page. */
const film = async ({ at, speed, look, along, rests, uneven, before, drawn }) => {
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
  let part = [0, 0, w, h];
  if (rests) {
    const [x, y, wide, high] = rests;
    const [a, b] = [n.screenOf(deck.x + x, deck.y + y), n.screenOf(deck.x + x + wide, deck.y + y + high)];
    const k = w / innerWidth;
    part = [a.x * k, h - b.y * k, (b.x - a.x) * k, (b.y - a.y) * k].map(Math.round);
  }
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
  return { most, mean, light, gone: (gone - from) / 1000, phase, speed: document.querySelector(`[data-speed="${speed}"]`).classList.contains('on') };
};

built();
const wanted = (process.argv[2] ?? 'light,high').split(',');
const { driving } = await saves(['driving']);
const began = Date.now();
let failed = 0;
const jobs = wanted.flatMap((quality) => Object.entries(VIEWS).map(([name, view]) => ({ quality, name, view })));
await sideBySide(jobs, async ({ quality, name, view }) => {
  const b = await browser();
  try {
    const game = await Game.open(b, { width: 480, height: 270, quality, picture: 'look', file: PAGE });
    await game.page.evaluate((text) => localStorage.setItem('night-machine-save', text), driving);
    await game.visit();
    const seen = await game.page.evaluate(film, { at: AT, before: BEFORE, ...view, uneven: UNEVEN, drawn: DRAWN });
    const way = (view.speed * 1.5 * ((view.before ?? BEFORE) + DRAWN) * UNEVEN.reduce((p, q) => p + q)) / UNEVEN.length / 1000;
    const wrong = [
      ...(seen.most > MOST || seen.mean > MEAN ? ['it trembles'] : []),
      ...(seen.phase !== 'moving' || !seen.speed || seen.gone < way / 2 ? [`the machine does not drive as it should (${seen.gone} tiles, ${seen.phase})`] : []),
      ...(seen.light < 60 ? ['the picture is dark'] : []),
      ...game.trouble,
    ];
    if (wrong.length > 0) failed++;
    console.log(`${wrong.length > 0 ? 'FAIL' : 'ok  '} ${quality}, ${name}: at most ${seen.most} of 255 from picture to picture, ${seen.mean.toFixed(3)} in the mean, over ${seen.gone.toFixed(1)} tiles${wrong.map((x) => `\n     ${x}`).join('')}`);
  } finally {
    await b.close();
  }
});
console.log(`\n${jobs.length} views in ${((Date.now() - began) / 1000).toFixed(0)} s, ${failed} failure(s)`);
process.exit(failed === 0 ? 0 : 1);
