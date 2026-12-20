// Shared detail textures: worn paint / metal for props, soft sprites for particles, the hatch for hidden tiles,
// and the masks ("cookies") that shape two of the lights.
import * as THREE from 'three';
import { rng, fbm, hash2, clamp } from '../../core/rng.js';
import { Sheet, canvas, pixels, grey, rm, texture, sheetTextures } from './paint.js';

/**
 * Tileable "used surface" detail for every prop: the model's colour comes from its vertex colours,
 * this multiplies in stains and scratches and adds pitting to the normal, so nothing looks like clean plastic.
 */
export function grungeTextures(size = 512) {
  const s = new Sheet(size);
  const r = rng(5501);
  const P = size;
  pixels(s.ga, 0, 0, P, P, (x, y, d, i) => {
    const n = fbm(x / 90, y / 90, 31, 4, Math.round(P / 90));
    const m = fbm(x / 18, y / 18, 32, 3, Math.round(P / 18));
    const v = clamp(0.86 + (n - 0.5) * 0.36 + (m - 0.5) * 0.16 + (hash2(x, y, 33) - 0.5) * 0.07, 0, 1) * 255;
    d[i] = v;
    d[i + 1] = v * 0.99;
    d[i + 2] = v * 0.97;
    d[i + 3] = 255;
  });
  pixels(s.gh, 0, 0, P, P, (x, y, d, i) => {
    const n = fbm(x / 30, y / 30, 41, 3, Math.round(P / 30));
    const m = fbm(x / 6, y / 6, 42, 2, Math.round(P / 6));
    const v = clamp(0.5 + (n - 0.5) * 0.18 + (m - 0.5) * 0.12 + (hash2(x, y, 43) - 0.5) * 0.05, 0, 1) * 255;
    d[i] = d[i + 1] = d[i + 2] = v;
    d[i + 3] = 255;
  });
  pixels(s.gr.canvas.getContext('2d'), 0, 0, P, P, (x, y, d, i) => {
    const n = fbm(x / 40, y / 40, 51, 3, Math.round(P / 40));
    d[i] = 0;
    d[i + 1] = clamp(0.82 + (n - 0.5) * 0.5, 0, 1) * 255; // roughness multiplier
    d[i + 2] = 255; // metalness multiplier
    d[i + 3] = 255;
  });
  const wrap = (x, y, reach, fn) => {
    for (const ox of [-P, 0, P]) for (const oy of [-P, 0, P]) {
      const px = x + ox, py = y + oy;
      if (px > -reach && px < P + reach && py > -reach && py < P + reach) fn(px, py);
    }
  };
  // scratches: pale in colour, shallow grooves, shinier
  for (let k = 0; k < 260; k++) {
    const x = r() * P, y = r() * P, a = r() * 6.28, l = 10 + r() * 70, w = 0.6 + r() * 1.2;
    wrap(x, y, l, (px, py) => {
      for (const [g, kind] of [[s.ga, 'a'], [s.gh, 'h'], [s.gr, 'r']]) {
        g.beginPath();
        g.moveTo(px, py);
        g.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l);
        g.lineWidth = w;
        g.strokeStyle = kind === 'a' ? `rgba(255,255,255,${0.1 + (k % 5) * 0.03})` : kind === 'h' ? 'rgba(0,0,0,0.3)' : rm(0.45, 1, 0.5);
        g.stroke();
      }
    });
  }
  // stains and chipped patches
  for (let k = 0; k < 110; k++) {
    const x = r() * P, y = r() * P, rad = 8 + r() * 40, dark = r() < 0.7;
    wrap(x, y, rad, (px, py) => {
      const g2 = s.ga.createRadialGradient(px, py, 0, px, py, rad);
      g2.addColorStop(0, dark ? 'rgba(60,52,44,0.3)' : 'rgba(255,250,240,0.16)');
      g2.addColorStop(1, dark ? 'rgba(60,52,44,0)' : 'rgba(255,250,240,0)');
      s.ga.fillStyle = g2;
      s.ga.beginPath();
      s.ga.arc(px, py, rad, 0, 7);
      s.ga.fill();
    });
  }
  // pits
  for (let k = 0; k < 500; k++) {
    const x = r() * P, y = r() * P, rad = 1 + r() * 2.5;
    s.gh.fillStyle = 'rgba(0,0,0,0.4)';
    s.gh.beginPath();
    s.gh.arc(x, y, rad, 0, 7);
    s.gh.fill();
    s.ga.fillStyle = 'rgba(40,34,30,0.25)';
    s.ga.beginPath();
    s.ga.arc(x, y, rad, 0, 7);
    s.ga.fill();
  }
  return sheetTextures(s, { strength: 1.6, repeat: true });
}

/** Soft round blob for smoke, dust and glows. */
export function softSprite() {
  const cv = canvas(128);
  const g = cv.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.3, 'rgba(255,255,255,0.6)');
  gr.addColorStop(0.65, 'rgba(255,255,255,0.16)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  return texture(cv, { srgb: false, aniso: 1 });
}

/** Lumpy puff for smoke: several overlapping blobs, so plumes do not look like stacked discs. */
export function smokeSprite() {
  const cv = canvas(128);
  const g = cv.getContext('2d');
  const r = rng(77);
  for (let i = 0; i < 9; i++) {
    const x = 64 + (r() - 0.5) * 56, y = 64 + (r() - 0.5) * 56, rad = 22 + r() * 26;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, 'rgba(255,255,255,0.5)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
  }
  // fade to nothing at the border
  const img = g.getImageData(0, 0, 128, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
    const d = Math.hypot(x - 63.5, y - 63.5) / 64;
    img.data[(y * 128 + x) * 4 + 3] *= clamp(1 - d * d * d, 0, 1);
  }
  g.putImageData(img, 0, 0);
  return texture(cv, { srgb: false, aniso: 1 });
}

/** Muzzle flash: a hot core with a long forward tongue and two short side tongues. Points along +x of the quad. */
export function flashSprite() {
  const cv = canvas(128);
  const g = cv.getContext('2d');
  g.translate(40, 64);
  const tongue = (angle, len, wid) => {
    g.save();
    g.rotate(angle);
    const gr = g.createLinearGradient(0, 0, len, 0);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.35, 'rgba(255,255,255,0.7)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(0, -wid);
    g.quadraticCurveTo(len * 0.4, -wid * 0.8, len, 0);
    g.quadraticCurveTo(len * 0.4, wid * 0.8, 0, wid);
    g.closePath();
    g.fill();
    g.restore();
  };
  tongue(0, 84, 11);
  tongue(0.95, 40, 7);
  tongue(-0.95, 40, 7);
  tongue(2.2, 24, 6);
  tongue(-2.2, 24, 6);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, 30);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.beginPath();
  g.arc(0, 0, 30, 0, 7);
  g.fill();
  return texture(cv, { srgb: false, aniso: 1 });
}

/** Diagonal hatch for tiles a turret cannot see. Tiles seamlessly. */
export function hatchTexture() {
  const cv = canvas(64);
  const g = cv.getContext('2d');
  g.strokeStyle = 'rgba(255,255,255,1)';
  g.lineWidth = 4.5;
  for (let k = -64; k < 128; k += 16) {
    g.beginPath();
    g.moveTo(k, 64);
    g.lineTo(k + 64, 0);
    g.stroke();
  }
  const t = texture(cv, { srgb: false, repeat: true, aniso: 4 });
  return t;
}

/** Round mask with a soft edge and faint lens rings: shapes the searchlight spots. */
export function searchCookie() {
  const cv = canvas(128);
  const g = cv.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, 128, 128);
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 62);
  gr.addColorStop(0, '#fff');
  gr.addColorStop(0.45, '#e8e8e8');
  gr.addColorStop(0.8, '#7a7a7a');
  gr.addColorStop(1, '#000');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  const t = texture(cv, { srgb: false, aniso: 1, mip: false });
  return t;
}

/**
 * Mask in the shape of the machine's deck, for the "ceiling" fill light of lit rooms:
 * white over the deck, black outside, so that light never touches the ground around the machine.
 * Redrawn only when the map changes. `rect` = [x0, z0, x1, z1] in tiles is the square the light covers.
 */
export function deckCookie(map, rect, size = 256) {
  const cv = canvas(size);
  const g = cv.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, size, size);
  const sx = size / (rect[2] - rect[0]), sy = size / (rect[3] - rect[1]);
  g.fillStyle = '#fff';
  g.filter = 'blur(1.2px)';
  const pad = 0.08;
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    if (map.rows[y][x] === ' ') continue;
    g.fillRect((x - pad - rect[0]) * sx, (y - pad - rect[1]) * sy, (1 + 2 * pad) * sx, (1 + 2 * pad) * sy);
  }
  // a weak spill onto the tracks beside the deck, so the running gear is not lost in the dark era
  g.fillStyle = '#3c3c3c';
  for (const tr of map.tracks || []) g.fillRect((tr.x0 - rect[0]) * sx, (tr.y0 - rect[1]) * sy, (tr.x1 - tr.x0) * sx, (tr.y1 - tr.y0) * sy);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.NoColorSpace;
  t.generateMipmaps = false;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  return t;
}

/** 1x1 textures. */
export function flatTexture(r, g, b) {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1, THREE.RGBAFormat);
  t.needsUpdate = true;
  return t;
}

export { grey };
