// Wasteland ground: rock and gravel. Tileable, painted once.
// Albedo holds only colour (dust, stone tones, dark cracks). The lumps, pebbles and cracks are in the
// height map, so the sun, the searchlights and the blasts light them for real.
import { rng, fbm, hash2, clamp } from '../../core/rng.js';
import { Sheet, pixels, grey, rgb, crack, sheetTextures } from './paint.js';

export const GROUND_TEX_TILES = 16; // one copy of the texture covers 16 x 16 tiles

/** Call fn at every wrapped copy of (x, y) that can touch the image, so shapes tile. */
function wrapped(size, x, y, reach, fn) {
  for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) {
    const px = x + ox, py = y + oy;
    if (px > -reach && px < size + reach && py > -reach && py < size + reach) fn(px, py);
  }
}

export function groundTextures(size = 1024) {
  const s = new Sheet(size);
  const r = rng(4101);
  const { ga, gh, gr } = s;
  const P = size;

  // Base: two tones of grey-brown rock dust, mixed by large tileable noise.
  const lo = [78, 68, 60], hi = [118, 104, 92];
  ga.fillStyle = '#000';
  ga.fillRect(0, 0, P, P);
  pixels(ga, 0, 0, P, P, (x, y, d, i) => {
    const n = fbm(x / 160, y / 160, 11, 4, Math.round(P / 160));
    const m = fbm(x / 34, y / 34, 12, 3, Math.round(P / 34));
    const t = clamp((n - 0.3) * 1.6 + (m - 0.5) * 0.5, 0, 1);
    const j = (hash2(x, y, 13) - 0.5) * 14;
    d[i] = lo[0] + (hi[0] - lo[0]) * t + j;
    d[i + 1] = lo[1] + (hi[1] - lo[1]) * t + j;
    d[i + 2] = lo[2] + (hi[2] - lo[2]) * t + j * 0.9;
    d[i + 3] = 255;
  });
  // Height: lumpy rock at two scales plus grit.
  pixels(gh, 0, 0, P, P, (x, y, d, i) => {
    const a = fbm(x / 64, y / 64, 21, 4, Math.round(P / 64));
    const b = fbm(x / 16, y / 16, 22, 3, Math.round(P / 16));
    const v = 0.42 + (a - 0.5) * 0.5 + (b - 0.5) * 0.22 + (hash2(x, y, 23) - 0.5) * 0.06;
    d[i] = d[i + 1] = d[i + 2] = clamp(v, 0, 1) * 255;
    d[i + 3] = 255;
  });
  s.rough(0, 0, P, P, 0.96, 0);

  // Dark dust settled in patches (albedo only).
  for (let k = 0; k < 70; k++) {
    const x = r() * P, y = r() * P, rad = 20 + r() * 70;
    wrapped(P, x, y, rad, (px, py) => {
      const g2 = ga.createRadialGradient(px, py, 0, px, py, rad);
      const dark = r() < 0.6;
      g2.addColorStop(0, dark ? 'rgba(40,33,28,0.22)' : 'rgba(150,134,118,0.16)');
      g2.addColorStop(1, dark ? 'rgba(40,33,28,0)' : 'rgba(150,134,118,0)');
      ga.fillStyle = g2;
      ga.beginPath();
      ga.arc(px, py, rad, 0, 7);
      ga.fill();
    });
  }

  // Cracks in the rock.
  for (let k = 0; k < 46; k++) {
    const x = r() * P, y = r() * P, a = r() * 6.28, len = 40 + r() * 120;
    const seedState = r.int(1e9);
    wrapped(P, x, y, len, (px, py) => {
      for (const [g, kind] of [[ga, 'a'], [gh, 'h'], [gr, 'r']]) crack(g, kind, rng(seedState), px, py, a, len, 1 + (seedState % 3) * 0.4);
    });
  }

  // Gravel and pebbles: thousands of small stones. Colour varies; the shape is a dome in the height map.
  for (let k = 0; k < 5200; k++) {
    const x = r() * P, y = r() * P;
    const big = r() < 0.05;
    const rad = big ? 4 + r() * 7 : 1.2 + r() * 2.6;
    const tone = 0.7 + r() * 0.6;
    const warm = r();
    const col = rgb(96 * tone + warm * 10, 86 * tone + warm * 4, 76 * tone);
    const rot = r() * 3.14, sq = 0.65 + r() * 0.35;
    const hTop = big ? 0.78 + r() * 0.2 : 0.62 + r() * 0.2;
    wrapped(P, x, y, rad * 2, (px, py) => {
      ga.save();
      ga.translate(px, py);
      ga.rotate(rot);
      ga.scale(1, sq);
      // a darker ring of trapped dust around the stone, then the stone
      ga.fillStyle = 'rgba(34,28,24,0.4)';
      ga.beginPath();
      ga.arc(0, 0, rad * 1.25, 0, 7);
      ga.fill();
      ga.fillStyle = col;
      ga.beginPath();
      ga.arc(0, 0, rad, 0, 7);
      ga.fill();
      ga.restore();
      gh.save();
      gh.translate(px, py);
      gh.rotate(rot);
      gh.scale(1, sq);
      const g2 = gh.createRadialGradient(0, 0, 0, 0, 0, rad * 1.1);
      g2.addColorStop(0, grey(hTop));
      g2.addColorStop(0.7, grey(hTop, 0.8));
      g2.addColorStop(1, grey(hTop, 0));
      gh.fillStyle = g2;
      gh.beginPath();
      gh.arc(0, 0, rad * 1.1, 0, 7);
      gh.fill();
      gh.restore();
    });
  }
  // Small pits.
  for (let k = 0; k < 500; k++) {
    const x = r() * P, y = r() * P, rad = 2 + r() * 5;
    wrapped(P, x, y, rad * 2, (px, py) => {
      const g2 = gh.createRadialGradient(px, py, 0, px, py, rad);
      g2.addColorStop(0, 'rgba(0,0,0,0.55)');
      g2.addColorStop(1, 'rgba(0,0,0,0)');
      gh.fillStyle = g2;
      gh.beginPath();
      gh.arc(px, py, rad, 0, 7);
      gh.fill();
      ga.fillStyle = 'rgba(30,25,21,0.25)';
      ga.beginPath();
      ga.arc(px, py, rad * 0.7, 0, 7);
      ga.fill();
    });
  }
  return sheetTextures(s, { strength: 3.2, repeat: true });
}
