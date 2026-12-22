/**
 * Turrets, the otters' guns and mortar shells.
 *
 * Line fire needs the shooter's own line of sight and takes the nearest monster in range. Arc fire takes what
 * any turret or otter sees, aims where a shell hits the most seen monsters, and never hurts the machine.
 */
import type { WeaponDef } from '../../config';
import type { TileIndex } from '../map/types';
import { at, record, standingOtters, ticks, type Battle, type Board } from './battle';
import { eyes, seen } from './derive';
import { removeMonster } from './monsters';
import { powerRatio } from './power';
import type { Monster, Otter } from './types';

function squared(ax: number, ay: number, bx: number, by: number): number {
  return (ax - bx) * (ax - bx) + (ay - by) * (ay - by);
}

function hurtMonster(g: Battle, m: Monster, damage: number, weapon: string): void {
  m.hp -= damage;
  if (m.hp > 1e-9) return;
  const r = record(g);
  if (r) r.kills[weapon] = (r.kills[weapon] ?? 0) + 1;
  g.ctx.emit({ type: 'monster.died', id: m.id, x: m.x, y: m.y, weapon });
  removeMonster(g, m);
}

/** The nearest monster in range that is seen from one of the given tiles; range counts from (x, y). */
function nearestTarget(g: Battle, x: number, y: number, weapon: WeaponDef, from: readonly TileIndex[]): Monster | null {
  let best: Monster | null = null;
  let bestD = 0;
  for (const m of g.b.monsters) {
    const d2 = squared(m.x, m.y, x, y);
    if (d2 > weapon.range * weapon.range || d2 < weapon.minRange * weapon.minRange || (best && d2 >= bestD)) continue;
    if (!from.some((t) => seen(g.d, t, at(g, m)))) continue;
    best = m;
    bestD = d2;
  }
  return best;
}

function fireLine(g: Battle, id: string, weapon: WeaponDef, shooter: number, x: number, y: number, target: Monster): void {
  const hit = g.ctx.rng('combat').chance(weapon.hitChance);
  g.ctx.emit({ type: 'shot', weapon: id, shooter, fromX: x, fromY: y, target: target.id, x: target.x, y: target.y, hit });
  if (hit) hurtMonster(g, target, weapon.damage, id);
}

/** Tiles from which the machine's side sees: every working turret and every otter on its feet. */
export function allEyes(g: Board): TileIndex[] {
  const out = new Set<TileIndex>();
  for (const key of Object.keys(g.map.mount)) if (!g.map.mount[key]?.wrecked) out.add(Number(key));
  for (const o of standingOtters(g.b)) for (const t of otterEyes(g, o)) out.add(t);
  return [...out];
}

/** An otter looks over the outer walls only while it stands on the step, not while it walks across. */
function otterEyes(g: Board, o: Otter): TileIndex[] {
  return o.cost > 0 ? [at(g, o)] : eyes(g.d, g.b, g.cfg, at(g, o));
}

/** Where a shell hits the most monsters somebody sees; ties go to the tile nearest the middle of the machine. */
function aimShell(g: Battle, weapon: WeaponDef, x: number, y: number): { x: number; y: number } | null {
  const reach = weapon.range + 2 * weapon.blast;
  const near = g.b.monsters.filter((m) => squared(m.x, m.y, x, y) <= reach * reach);
  if (near.length === 0) return null;
  const from = allEyes(g);
  const targets = near.filter((m) => from.some((t) => seen(g.d, t, at(g, m))));
  const inRange = (d2: number): boolean => d2 >= weapon.minRange * weapon.minRange && d2 <= weapon.range * weapon.range;
  // Doubled coordinates of the middle, so that it stays a whole number for any deck size.
  const midX = 2 * g.b.deck.x + g.b.deck.size - 1;
  const midY = 2 * g.b.deck.y + g.b.deck.size - 1;
  const tried = new Set<TileIndex>();
  let best: { x: number; y: number; hits: number; middle: number; tile: TileIndex } | null = null;
  for (const m of targets) {
    if (!inRange(squared(m.x, m.y, x, y))) continue;
    for (let cy = m.y - weapon.blast; cy <= m.y + weapon.blast; cy++) {
      for (let cx = m.x - weapon.blast; cx <= m.x + weapon.blast; cx++) {
        const tile = cy * g.d.width + cx;
        if (tried.has(tile)) continue;
        tried.add(tile);
        if (!inRange(squared(cx, cy, x, y))) continue;
        let hits = 0;
        for (const o of targets) if (Math.abs(o.x - cx) <= weapon.blast && Math.abs(o.y - cy) <= weapon.blast) hits++;
        const middle = squared(2 * cx, 2 * cy, midX, midY);
        if (!best || hits > best.hits || (hits === best.hits && (middle < best.middle || (middle === best.middle && tile < best.tile)))) {
          best = { x: cx, y: cy, hits, middle, tile };
        }
      }
    }
  }
  return best;
}

export function landShells(g: Battle): void {
  const { b } = g;
  const landing = b.shells.filter((s) => s.land <= g.tick);
  if (landing.length === 0) return;
  b.shells = b.shells.filter((s) => s.land > g.tick);
  for (const s of landing) {
    const weapon = g.cfg.weapons[s.weapon];
    if (!weapon) continue;
    const hit = b.monsters.filter((m) => Math.abs(m.x - s.x) <= weapon.blast && Math.abs(m.y - s.y) <= weapon.blast);
    g.ctx.emit({ type: 'shell.landed', x: s.x, y: s.y, hits: hit.length });
    for (const m of hit) hurtMonster(g, m, weapon.damage, s.weapon);
  }
}

/** Every turret with power, in tile order. Reloads run in thousandths of a tick, slowed by the power ratio. */
export function runTurrets(g: Battle): void {
  const { b, cfg, ctx, map } = g;
  if (!b.leverDown) return;
  const { ratio } = powerRatio(ctx.state, g.config);
  for (const key of Object.keys(map.mount)) {
    const mount = map.mount[key];
    const weapon = mount && !mount.wrecked ? cfg.weapons[mount.def] : undefined;
    if (!mount || !weapon) continue;
    const left = (b.reload[key] ?? 0) - (b.reload[key] === undefined ? 0 : ratio);
    if (left > 0) {
      b.reload[key] = left;
      continue;
    }
    // What the last tick of the reload had to spare counts for the next one.
    const next = ticks(g.config, weapon.shotSeconds) * 1000 + left;
    const tile = Number(key);
    const x = tile % g.d.width;
    const y = Math.floor(tile / g.d.width);
    if (weapon.fire === 'arc') {
      const spot = aimShell(g, weapon, x, y);
      if (spot) {
        const land = g.tick + ticks(g.config, weapon.flightSeconds);
        b.shells.push({ weapon: mount.def, land, x: spot.x, y: spot.y });
        ctx.emit({ type: 'shell.fired', tile, x: spot.x, y: spot.y, land });
        b.reload[key] = next;
      } else delete b.reload[key];
      continue;
    }
    const target = nearestTarget(g, x, y, weapon, [tile]);
    if (target) {
      fireLine(g, mount.def, weapon, tile, x, y, target);
      b.reload[key] = next;
    } else delete b.reload[key];
  }
}

/** An otter in combat gear, standing still, with its gun ready. */
export function fireOtterGun(g: Battle, o: Otter): void {
  const id = g.cfg.otter.weapon;
  const weapon = g.cfg.weapons[id];
  if (!weapon || g.b.monsters.length === 0) return;
  const target = nearestTarget(g, o.x, o.y, weapon, otterEyes(g, o));
  if (!target) return;
  o.reload = ticks(g.config, weapon.shotSeconds);
  fireLine(g, id, weapon, o.id, o.x, o.y, target);
}
