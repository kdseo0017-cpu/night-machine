// What is counted in one picture of the firing range, from its pixels as WebGL hands them over (RGBA, bytes, the lowest
// row first). Each function stands alone, so that it can be handed into a page.

/** Mean luminance of the picture, 0-1 in linear light, and the share of its pixels that are white: all three colours at 90 % or more. */
export function light(px) {
  const lin = Float32Array.from({ length: 256 }, (_, i) => (i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));
  let sum = 0;
  let white = 0;
  for (let i = 0; i < px.length; i += 4) {
    sum += 0.2126 * lin[px[i]] + 0.7152 * lin[px[i + 1]] + 0.0722 * lin[px[i + 2]];
    if (px[i] >= 230 && px[i + 1] >= 230 && px[i + 2] >= 230) white++;
  }
  return { bright: sum / (px.length / 4), white: white / (px.length / 4) };
}

/**
 * How many monsters can be told by their eyes. `on` and `off` = the same moment drawn with the eyes and without: what differs
 * is the eyes and nothing else, whatever red fire is about. `spots` = where the monsters are, in pixels from the upper left;
 * `reach` = pixels around it that are looked at; `step` = of 255, how much redder a pixel must be to count.
 */
export function eyes(on, off, width, height, spots, reach, step = 24) {
  let seen = 0;
  let there = 0;
  for (const { x, y } of spots) {
    if (x < 0 || y < 0 || x >= width || y >= height) continue;
    there++;
    let best = 0;
    for (let v = Math.max(0, Math.round(y - reach)); v <= Math.min(height - 1, Math.round(y + reach)); v++) {
      for (let u = Math.max(0, Math.round(x - reach)); u <= Math.min(width - 1, Math.round(x + reach)); u++) {
        const i = ((height - 1 - v) * width + u) * 4;
        best = Math.max(best, on[i] - off[i]);
      }
    }
    if (best >= step) seen++;
  }
  return { seen, there };
}

/** The middle one and the worst of many numbers. */
export function spread(numbers) {
  const sorted = [...numbers].sort((a, b) => a - b);
  return { middle: sorted[Math.floor(sorted.length / 2)] ?? 0, worst: sorted.at(-1) ?? 0 };
}

/**
 * In the page: the same moment under another sky. The guard against flashes (src/ui/look/gl/guard.ts) remembers the pictures
 * of the last second: each sky gets a memory of its own. A page from before the guard has none.
 */
export function under(sky) {
  const { post } = range.paint(), { guard } = post;
  const S = (globalThis.__skies ??= { now: sky });
  if (guard && S.now !== sky) {
    const { was, now, letWas, letNow, fresh } = guard;
    S[S.now] = [{ was, now, letWas, letNow, fresh }, post.seen];
    const [own, seen] = S[sky] ?? [{ was: null, now: null, letWas: null, letNow: null, fresh: true }, post.seen];
    Object.assign(guard, own);
    post.seen = seen;
    if (!own.now) guard.resize(post.w / post.h);
  }
  S.now = sky;
  range.under(sky);
}
