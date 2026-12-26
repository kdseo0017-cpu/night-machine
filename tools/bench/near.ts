/** What a player sees of a raid that comes near. */
import type { GameConfig } from '../../src/config';
import type { World } from '../../src/core/types';
import { modulesOf } from '../../src/sim/battle/derive';

/** Tiles from the nearest monster to the machine, and whether one is in range of a turret that stands. */
export function nearest({ state: { map, battle: b } }: World, { battle: { weapons }, buildings }: GameConfig): { near: number; inRange: boolean } {
  if (!b) return { near: Infinity, inRange: false };
  const { size } = b.deck;
  const parts = modulesOf(b);
  const mounts = Object.entries(map.mount).filter(([, m]) => !m.wrecked).map(([key, m]) => ({ x: (Number(key) % map.width) + ((buildings[m.def]?.w ?? 1) - 1) / 2, y: Math.floor(Number(key) / map.width) + ((buildings[m.def]?.h ?? 1) - 1) / 2, weapon: weapons[m.def] }));
  let near = Infinity;
  let inRange = false;
  for (const m of b.monsters) {
    for (const p of parts) near = Math.min(near, Math.max(p.x - m.x, m.x - p.x - size + 1, p.y - m.y, m.y - p.y - size + 1, 0));
    inRange ||= mounts.some(({ x, y, weapon }) => {
      const far = Math.hypot(m.x - x, m.y - y);
      return weapon !== undefined && far <= weapon.range && far >= weapon.minRange;
    });
  }
  return { near, inRange };
}
