// Helpers for textures painted by code. Every texture is made once at start-up and then reused.
//
// A "sheet" is three canvases of the same size painted side by side:
//   a = albedo   (surface colour only: no painted light, no painted shadow)
//   h = height   (white = high). It is turned into a normal map, so the 3D lights make the relief.
//   r = material (green = roughness, blue = metalness), the layout three.js expects.
import * as THREE from 'three';
import { hash2, fbm, clamp } from '../../core/rng.js';

export function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export class Sheet {
  constructor(w, h = w) {
    this.w = w;
    this.hgt = h;
    this.a = canvas(w, h);
    this.h = canvas(w, h);
    this.r = canvas(w, h);
    this.ga = this.a.getContext('2d');
    this.gh = this.h.getContext('2d', { willReadFrequently: true });
    this.gr = this.r.getContext('2d');
    this.gh.fillStyle = '#808080';
    this.gh.fillRect(0, 0, w, h);
    this.rough(0, 0, w, h, 0.9, 0);
  }
  /** Fill a rectangle of the material canvas with one roughness / metalness. */
  rough(x, y, w, h, roughness, metalness = 0, alpha = 1) {
    this.gr.fillStyle = `rgba(0,${Math.round(roughness * 255)},${Math.round(metalness * 255)},${alpha})`;
    this.gr.fillRect(x, y, w, h);
  }
  /** Run fn(g, kind) for all three canvases with the same clip and origin (a tile of an atlas). */
  cell(x, y, w, h, fn) {
    for (const [g, kind] of [[this.ga, 'a'], [this.gh, 'h'], [this.gr, 'r']]) {
      g.save();
      g.beginPath();
      g.rect(x, y, w, h);
      g.clip();
      g.translate(x, y);
      fn(g, kind);
      g.restore();
    }
  }
}

export const grey = (v, a = 1) => {
  const k = Math.round(clamp(v, 0, 1) * 255);
  return `rgba(${k},${k},${k},${a})`;
};
export const rgb = (r, g, b, a = 1) => `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a})`;
/** Roughness / metalness as a fill style for the material canvas. */
export const rm = (roughness, metalness = 0, a = 1) => `rgba(0,${Math.round(roughness * 255)},${Math.round(metalness * 255)},${a})`;

export function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const mixRgb = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/**
 * Per-pixel pass over a canvas region: fn(x, y, data, i) edits the RGBA bytes in place.
 * Used for noise, which canvas drawing calls cannot do well.
 */
export function pixels(g, x0, y0, w, h, fn) {
  const img = g.getImageData(x0, y0, w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) fn(x, y, d, (y * w + x) * 4);
  g.putImageData(img, x0, y0);
}

/** Multiply colour by tileable fractal noise (mottling) and add fine grain. */
export function mottle(g, x0, y0, w, h, { seed = 1, scale = 32, amount = 0.2, grain = 0.04, period = 0, octaves = 4 } = {}) {
  pixels(g, x0, y0, w, h, (x, y, d, i) => {
    const n = fbm(x / scale, y / scale, seed, octaves, period ? Math.round(period / scale) : 0);
    const k = 1 + (n - 0.5) * 2 * amount + (hash2(x, y, seed + 7) - 0.5) * 2 * grain;
    d[i] = clamp(d[i] * k, 0, 255);
    d[i + 1] = clamp(d[i + 1] * k, 0, 255);
    d[i + 2] = clamp(d[i + 2] * k, 0, 255);
  });
}

/** Add fractal noise to a height canvas (values are added, centred on 0). */
export function heightNoise(g, x0, y0, w, h, { seed = 1, scale = 16, amount = 0.1, grain = 0.02, period = 0, octaves = 3 } = {}) {
  pixels(g, x0, y0, w, h, (x, y, d, i) => {
    const n = fbm(x / scale, y / scale, seed, octaves, period ? Math.round(period / scale) : 0);
    const v = clamp(d[i] + ((n - 0.5) * 2 * amount + (hash2(x, y, seed + 3) - 0.5) * 2 * grain) * 255, 0, 255);
    d[i] = d[i + 1] = d[i + 2] = v;
  });
}

/**
 * Height canvas -> normal map canvas. `strength` is how steep a full black-to-white step reads.
 * wrap = true treats the image as tiling; cell > 0 treats it as an atlas of square cells that each wrap on their own.
 */
export function heightToNormal(src, strength = 2, { wrap = true, cell = 0 } = {}) {
  const w = src.width, h = src.height;
  const sd = src.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const out = canvas(w, h);
  const g = out.getContext('2d');
  const img = g.createImageData(w, h);
  const d = img.data;
  const at = (x, y, cx0, cy0, cw, ch) => {
    if (cell) {
      x = cx0 + ((((x - cx0) % cw) + cw) % cw);
      y = cy0 + ((((y - cy0) % ch) + ch) % ch);
    } else if (wrap) {
      x = (x + w) % w;
      y = (y + h) % h;
    } else {
      x = clamp(x, 0, w - 1);
      y = clamp(y, 0, h - 1);
    }
    return sd[(y * w + x) * 4] / 255;
  };
  for (let y = 0; y < h; y++) {
    const cy0 = cell ? Math.floor(y / cell) * cell : 0;
    for (let x = 0; x < w; x++) {
      const cx0 = cell ? Math.floor(x / cell) * cell : 0;
      const A = (dx, dy) => at(x + dx, y + dy, cx0, cy0, cell, cell);
      // Sobel
      const gx = A(1, -1) + 2 * A(1, 0) + A(1, 1) - A(-1, -1) - 2 * A(-1, 0) - A(-1, 1);
      const gy = A(-1, 1) + 2 * A(0, 1) + A(1, 1) - A(-1, -1) - 2 * A(0, -1) - A(1, -1);
      let nx = -gx * strength, ny = -gy * strength, nz = 1;
      const l = Math.hypot(nx, ny, nz);
      nx /= l; ny /= l; nz /= l;
      const i = (y * w + x) * 4;
      d[i] = (nx * 0.5 + 0.5) * 255;
      // canvas y grows down while the texture's v grows up, so flip the green channel
      d[i + 1] = (-ny * 0.5 + 0.5) * 255;
      d[i + 2] = (nz * 0.5 + 0.5) * 255;
      d[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return out;
}

export function texture(cv, { srgb = false, repeat = false, aniso = 8, mip = true } = {}) {
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = mip;
  t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = aniso;
  return t;
}

/** Albedo + normal + material textures from one sheet. */
export function sheetTextures(sheet, { strength = 2, repeat = false, cell = 0 } = {}) {
  return {
    map: texture(sheet.a, { srgb: true, repeat }),
    normalMap: texture(heightToNormal(sheet.h, strength, { wrap: repeat, cell }), { repeat }),
    ormMap: texture(sheet.r, { repeat }),
  };
}

// ------------------------------------------------------------------ shapes shared by several textures

/** A jagged crack: a dark hairline in the albedo and a groove in the height. Returns nothing; draws on g. */
export function crack(g, kind, r, x, y, angle, len, width = 1) {
  g.beginPath();
  g.moveTo(x, y);
  let a = angle;
  const steps = Math.max(3, Math.round(len / 7));
  const pts = [[x, y]];
  for (let i = 0; i < steps; i++) {
    a += (r() - 0.5) * 1.1;
    x += Math.cos(a) * (len / steps) * (0.7 + r() * 0.6);
    y += Math.sin(a) * (len / steps) * (0.7 + r() * 0.6);
    g.lineTo(x, y);
    pts.push([x, y]);
  }
  g.lineCap = 'round';
  g.lineJoin = 'round';
  if (kind === 'a') {
    g.strokeStyle = 'rgba(20,18,16,0.55)';
    g.lineWidth = width;
    g.stroke();
  } else if (kind === 'h') {
    g.strokeStyle = 'rgba(0,0,0,0.35)';
    g.lineWidth = width + 2.5;
    g.stroke();
    g.strokeStyle = 'rgba(0,0,0,0.8)';
    g.lineWidth = width;
    g.stroke();
  } else {
    g.strokeStyle = rm(1, 0, 0.8);
    g.lineWidth = width + 1;
    g.stroke();
  }
  return pts;
}

/** Round bump (rivet, bolt head, pebble): flat colour in the albedo, a dome in the height. */
export function bump(g, kind, x, y, rad, { color = 'rgb(90,88,84)', height = 0.9, roughness = 0.5, metalness = 0.6, ring = null } = {}) {
  if (kind === 'a') {
    if (ring) {
      g.fillStyle = ring;
      g.beginPath();
      g.arc(x, y, rad * 1.7, 0, 7);
      g.fill();
    }
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, rad, 0, 7);
    g.fill();
  } else if (kind === 'h') {
    const gr = g.createRadialGradient(x, y, 0, x, y, rad * 1.15);
    gr.addColorStop(0, grey(height));
    gr.addColorStop(0.6, grey(height, 0.85));
    gr.addColorStop(1, grey(height, 0));
    g.fillStyle = gr;
    g.beginPath();
    g.arc(x, y, rad * 1.15, 0, 7);
    g.fill();
  } else {
    g.fillStyle = rm(roughness, metalness);
    g.beginPath();
    g.arc(x, y, rad, 0, 7);
    g.fill();
  }
}

/** Soft blotch (stain, dust, rust bloom). Albedo and material only. */
export function stain(g, kind, x, y, rx, ry, color, alpha, roughness = 1) {
  if (kind === 'h') return;
  g.save();
  g.translate(x, y);
  g.scale(1, ry / rx);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx);
  if (kind === 'a') {
    gr.addColorStop(0, color.replace('ALPHA', alpha));
    gr.addColorStop(1, color.replace('ALPHA', 0));
  } else {
    gr.addColorStop(0, rm(roughness, 0, alpha));
    gr.addColorStop(1, rm(roughness, 0, 0));
  }
  g.fillStyle = gr;
  g.beginPath();
  g.arc(0, 0, rx, 0, 7);
  g.fill();
  g.restore();
}

/** Yellow-and-black hazard band. Albedo; in the height it is flat paint. */
export function hazard(g, kind, x, y, w, h, step = 8, alpha = 0.92) {
  if (kind === 'h') return;
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  if (kind === 'r') {
    g.fillStyle = rm(0.7, 0);
    g.fillRect(x, y, w, h);
  } else {
    g.fillStyle = `rgba(196,150,34,${alpha})`;
    g.fillRect(x, y, w, h);
    g.fillStyle = `rgba(26,24,22,${alpha})`;
    const m = Math.max(w, h);
    for (let k = -m; k < m * 2; k += step * 2) {
      g.beginPath();
      g.moveTo(x + k, y + h);
      g.lineTo(x + k + step, y + h);
      g.lineTo(x + k + step + h, y);
      g.lineTo(x + k + h, y);
      g.closePath();
      g.fill();
    }
  }
  g.restore();
}
