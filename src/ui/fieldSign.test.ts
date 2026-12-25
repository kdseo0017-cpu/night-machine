/** The signs toward the next field of shale and the next great lode: at the edge, under nothing, and none toward what is in view. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Field } from '../sim/battle/terrain';
import { COVERS, inView, placesIn, signSpot, spotBeside, type Box } from './fieldSign';

const [W, H] = [838, 870];
/** Much like the small arrangement: the bar, the crew and the strip at the bottom. */
const PANELS: Box[] = [
  { left: 0, top: 0, right: W, bottom: 70 },
  { left: 12, top: 80, right: 200, bottom: 420 },
  { left: 12, top: 700, right: W - 12, bottom: H - 12 },
];
const ways = Array.from({ length: 48 }, (_, i) => [Math.cos((i / 24) * Math.PI), Math.sin((i / 24) * Math.PI)] as const);

describe('the sign toward a field', () => {
  it('stands on the side of the field, inside the screen and clear of every panel', () => {
    for (const [dx, dy] of ways) {
      const at = signSpot(W, H, PANELS, dx, dy)!;
      expect(at).not.toBeNull();
      expect((at.x - W / 2) * dx + (at.y - H / 2) * dy).toBeGreaterThan(0);
      expect(Math.min(at.x, W - at.x, at.y, H - at.y)).toBeGreaterThanOrEqual(25);
      for (const p of PANELS) expect(at.x + 25 <= p.left || at.x - 25 >= p.right || at.y + 25 <= p.top || at.y - 25 >= p.bottom).toBe(true);
    }
  });

  it('is at the very edge where nothing is in the way, and nowhere when a window covers the middle', () => {
    expect(signSpot(W, H, PANELS, 1, 0)).toEqual({ x: W - 31, y: H / 2 });
    // The crew is in the way at the left: just below it, still at the edge. The strip at the bottom leaves no edge: above it.
    const left = signSpot(W, H, PANELS, -1, 0)!;
    expect([left.x, left.y >= 420 + 25 && left.y < 420 + 45]).toEqual([31, true]);
    const down = signSpot(W, H, PANELS, 0, 1)!;
    expect([down.x, down.y <= 700 - 25 && down.y > 700 - 45]).toEqual([W / 2, true]);
    expect(signSpot(W, H, [{ left: 0, top: 0, right: W, bottom: H }], 1, 0)).toBeNull();
    expect(signSpot(W, H, [], 0, 0)).toBeNull();
  });

  it('knows the panels of the page by their names', () => {
    const html = readFileSync(join(import.meta.dirname, 'index.html'), 'utf8');
    for (const [, id] of COVERS.matchAll(/#([\w-]+)/g)) expect(html, id).toContain(`id="${id}"`);
  });

  it('two that point the same way stand side by side, neither over the other', () => {
    for (const [dx, dy] of ways) {
      const first = signSpot(W, H, PANELS, dx, dy)!;
      for (const turn of [0, 0.05]) {
        const second = spotBeside(W, H, PANELS, first, dx - turn * dy, dy + turn * dx)!;
        expect(Math.max(Math.abs(second.x - first.x), Math.abs(second.y - first.y))).toBeGreaterThanOrEqual(50);
        if (turn === 0) expect(Math.hypot(second.x - first.x, second.y - first.y)).toBeLessThan(80);
        for (const p of PANELS) expect(second.x + 25 <= p.left || second.x - 25 >= p.right || second.y + 25 <= p.top || second.y - 25 >= p.bottom).toBe(true);
      }
      // The other way there is nothing to make room for.
      expect(spotBeside(W, H, [], first, -dx, -dy)).toEqual(signSpot(W, H, [], -dx, -dy));
    }
  });

  it('knows whether any of the field can be seen; under a panel it cannot', () => {
    const f: Field = { midX: 60, midY: 40, w: 25, h: 13, lobes: [48, 60, 72].map((x) => ({ x, y: 40, r: 13 })), bays: [] };
    const seen = (left: number, top: number, panels: Box[] = []): boolean => inView(placesIn(f), 400, 300, panels, (x, y) => ({ x: (x - left) * 20, y: (y - top) * 20 }));
    expect(seen(20, 12)).toBe(true);
    expect(seen(38, 12)).toBe(true); // its last tiles
    expect(seen(60, 12)).toBe(false);
    expect(seen(20, 12, [{ left: -1, top: -1, right: 401, bottom: 301 }])).toBe(false);
  });
});
