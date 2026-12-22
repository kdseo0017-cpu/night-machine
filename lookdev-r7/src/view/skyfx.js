// What a background event (stage/events.js) puts into the air. Its light is in lights.js, its shadow mask in lit.js.
//
//   grandA   the shock front of a far explosion: a line that crosses the picture and lifts the dust off the
//            ground where it passes. The dust is ordinary puffs, so it shows only where light falls on it: in the
//            afterglow of the far fireball, in a searchlight, in a muzzle flash.
//
// Like every effect here it keeps no state: each puff is a function of where the front is now.
import { GROUND_Y } from './dims.js';
import { SKY_EVENT } from './look.js';
import { hash2 } from '../core/rng.js';

const CELL = 2.3; // one puff column per this many tiles of ground

export function eventFx(fx, list, info, half) {
  const E = list.event;
  if ((E.kind !== 'grandA' && E.kind !== 'blast') || E.front.level <= 0) return;
  if (E.kind === 'blast' && list.stages && list.stages.fire) return; // round 7 draws a baked front instead
  const F = E.front, cam = list.camera, B = info.bounds, LIFE = F.life, SPEED = F.speed; // seconds a lifted puff hangs, tiles per second
  // only the band the front has crossed in the last LIFE seconds holds dust: walk the cells of that band
  const reach = Math.hypot(half.x, half.y) + 4, band = LIFE * SPEED;
  const x0 = Math.floor((cam.x - half.x - 4) / CELL), x1 = Math.ceil((cam.x + half.x + 4) / CELL);
  const y0 = Math.floor((cam.y - half.y - 5) / CELL), y1 = Math.ceil((cam.y + half.y + 5) / CELL);
  for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
    const px = (cx + hash2(cx, cy, 301)) * CELL, py = (cy + hash2(cx, cy, 302)) * CELL;
    const along = (px - cam.x) * F.x + (py - cam.y) * F.y, behind = F.pos - along;
    if (behind <= 0 || behind >= band || along < -reach) continue;
    // the base stands in the way: nothing is lifted on the deck
    if (px > B.x0 - 0.4 && px < B.x1 + 0.4 && py > B.z0 - 0.4 && py < B.z1 + 0.4) continue;
    const age = behind / SPEED, k = age / LIFE, h = hash2(cx, cy, 303);
    // thrown forward hard at first, then it only drifts; young dust is a dense low wall, old dust a thin veil
    const push = 3.2 * (1 - Math.exp(-age / 0.5)) + 0.5 * age;
    const young = Math.exp(-age / 0.35);
    const a = (0.26 + 0.34 * young) * Math.min(1, age / 0.08) * (1 - k) ** 1.4 * (0.6 + 0.4 * h);
    const D = SKY_EVENT.dust;
    fx.smoke(px + F.x * push, GROUND_Y + 0.35 + age * 0.42 + young * 0.2, py + F.y * push, 2.6 + age * 1.5 + h * 1.0, D, 0.85 + h * 0.3, a, h * 6.28 + k, cx * 7 + cy * 13, 0.5);
    if (h > 0.45) fx.smoke(px + F.x * (push * 1.25 + 0.6), GROUND_Y + 0.9 + age * 0.75, py + F.y * (push * 1.25 + 0.6), 3.2 + age * 1.7, D, 0.75, a * 0.55, h * 9 + k, cx * 5 + cy * 3, 0.5);
  }
}
