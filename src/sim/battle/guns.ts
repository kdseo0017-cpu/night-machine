/**
 * Turrets, the otters' guns and mortar shells.
 *
 * Line fire needs the shooter's own line of sight and takes the nearest monster in range. Arc fire takes what
 * any turret or otter sees, aims where a shell hits the most seen monsters, and never hurts the machine. Whom the player has
 * sent a turret or an otter to goes before all that (byHand.ts). A flame burns at
 * the nearest monster in range and heats all it sees in a cone around it, further than it looks for targets (heat.ts); it
 * touches nothing else, and rests after some seconds.
 *
 * On the move all of them go on [director 2026-12-26]. What fires straight hits less often then, turrets and otters alike: a
 * little at monsters that come along with the machine, much at those on the ground. A shell always lands where it was aimed, on
 * the hull or, if most of its targets stand there, on the ground, which passes. A flame is as it is at the anchor. While the
 * anchor folds or is lowered the turrets are silent, and the otters shoot as well as ever.
 */
import type { GameConfig, WeaponDef } from '../../config';
import type { TileIndex } from '../map/types';
import type { TurretPower } from '../types';
import { at, monsterDef, record, ticks, type Battle, type Board } from './battle';
import { aimedAt, forgetFar, inRange, placeOf } from './byHand';
import { modulesOf, seen } from './derive';
import { gunPlace } from './mounts';
import { getsThrough, shellNow, warm } from './heat';
import { removeMonster } from './monsters';
import { anchorMoves, onGround } from './travel';
import { givePower, readPower, turretDraw, worthOf, type PowerClaim } from './power';
import { moodStep, remember, shareMood } from './needs';
import { hasShot, spendShot } from './rounds';
import { evenChance, hitBonus, learn, shotRate } from './skills';
import { allEyes, otterEyes } from './eyes';
import type { Monster, Otter, RaidRecord } from './types';
import { injuryOf } from './wounds';

function squared(ax: number, ay: number, bx: number, by: number): number {
  return (ax - bx) * (ax - bx) + (ay - by) * (ay - by);
}

/** Health goes, whatever took it: a shell has been reckoned with before. */
export function hurtMonster(g: Battle, m: Monster, damage: number, weapon: string): void {
  m.hp -= damage;
  if (g.b.raid) g.b.raid.lively = g.tick;
  if (m.hp > 1e-9) return;
  const r = record(g);
  if (r) r.kills[weapon] = (r.kills[weapon] ?? 0) + 1;
  g.ctx.emit({ type: 'monster.died', id: m.id, x: m.x, y: m.y, weapon });
  removeMonster(g, m);
  if (r && g.b.raid && g.b.monsters.length > 0) cheer(g, r);
}

/** Everybody is glad each time another share of the raid is dead, whoever killed. The last kill belongs to the victory. */
function cheer(g: Battle, r: RaidRecord): void {
  const { killShare, killMost, memories } = g.cfg.day.mood;
  const dead = Object.values(r.kills).reduce((sum, n) => sum + n, 0);
  const parts = (n: number): number => Math.min(killMost, Math.floor(n / (killShare * r.count) + 1e-9));
  const more = parts(dead) - parts(dead - 1);
  if (more <= 0) return;
  shareMood(g, more * (memories.kills?.mood ?? 0));
  for (const o of g.b.otters) for (let i = 0; i < more; i++) remember(g, o, 'kills', true, killMost);
}

/** The nearest monster in range that is seen from one of the given tiles; range counts from (x, y). */
export function nearestTarget(g: Board, x: number, y: number, weapon: WeaponDef, from: readonly TileIndex[]): Monster | null {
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

/** A shot or a shell hits: the monster's shell takes what does not get through. */
function strike(g: Battle, m: Monster, id: string, weapon: WeaponDef, penetration: number): void {
  hurtMonster(g, m, weapon.damage * getsThrough(g.cfg, shellNow(g.cfg, m), penetration), id);
}

/** What a shell that lands on `spot` is worth against this shell: only whoever stands right there is hit by more than splinters. */
export function shellForce(weapon: WeaponDef, spot: { x: number; y: number }, m: { x: number; y: number }): number {
  return m.x === spot.x && m.y === spot.y ? weapon.penetration : weapon.splinters;
}

/** Whether a flame turret on `tile` that burns at `target` reaches a place, and sees it: in the cone around the target, as far as it heats. */
function cone(g: Board, weapon: WeaponDef, tile: TileIndex, target: { x: number; y: number }): (p: { x: number; y: number }) => boolean {
  const { x, y, eye } = gunPlace(g, tile);
  const [aimX, aimY] = [target.x - x, target.y - y];
  const aim2 = aimX * aimX + aimY * aimY;
  return (p) => {
    const [dx, dy] = [p.x - x, p.y - y];
    const d2 = dx * dx + dy * dy;
    const dot = dx * aimX + dy * aimY;
    return d2 <= weapon.heatRange * weapon.heatRange && dot > 0 && dot * dot >= weapon.coneCosSquared * d2 * aim2 && seen(g.d, eye, p.y * g.d.width + p.x);
  };
}

/** Every monster that a flame turret on `tile` sees in the cone around its target, as far as it heats. */
function inCone(g: Board, weapon: WeaponDef, tile: TileIndex, target: { x: number; y: number }): Monster[] {
  return g.b.monsters.filter(cone(g, weapon, tile, target));
}

/** The place that a flame turret was pointed at, as long as it would heat somebody there: it goes before whatever it would choose. */
export function heldAt(g: Board, weapon: WeaponDef, tile: TileIndex): { x: number; y: number } | null {
  const place = placeOf(g, tile);
  return place && g.b.monsters.some(cone(g, weapon, tile, place)) ? place : null;
}

/** The ground that a flame turret on `tile` heats while it burns at `target`: what the screen shows. */
export function coneTiles(g: Board, weapon: WeaponDef, tile: TileIndex, target: { x: number; y: number }): TileIndex[] {
  const { width, height, ground } = g.d;
  const reaches = cone(g, weapon, tile, target);
  const { x: cx, y: cy } = gunPlace(g, tile);
  const reach = weapon.heatRange;
  const out: TileIndex[] = [];
  for (let y = Math.max(0, Math.ceil(cy - reach)); y <= Math.min(height - 1, cy + reach); y++) {
    for (let x = Math.max(0, Math.ceil(cx - reach)); x <= Math.min(width - 1, cx + reach); x++) if (ground[y * width + x] === 1 && reaches({ x, y })) out.push(y * width + x);
  }
  return out;
}

/** Is there any ground outside that a flame turret on `tile` could heat while it burns at `target`? Toward the far side of the machine there is none. */
export function heatsGround(g: Board, weapon: WeaponDef, tile: TileIndex, target: { x: number; y: number }): boolean {
  return coneTiles(g, weapon, tile, target).some((t) => g.d.deck[t] !== 1);
}

/** Has a flame turret burned as long as it may in one go? Then it rests until `coolDown` forgets its fire. */
export function rests(g: Board, tile: TileIndex, weapon: WeaponDef): boolean {
  const fire = g.b.fires?.[String(tile)];
  return fire !== undefined && fire.burnt + ticks(g.config, weapon.shotSeconds) > ticks(g.config, weapon.burnSeconds);
}

/** Whoever has not burned for its rest time, for whatever reason, is fresh again [ops, for testing]. */
function coolDown(g: Battle): void {
  const { fires } = g.b;
  if (!fires) return;
  for (const key of Object.keys(fires)) {
    const weapon = g.cfg.weapons[g.map.mount[key]?.def ?? ''];
    if (g.tick - (fires[key]?.last ?? 0) >= ticks(g.config, weapon?.restSeconds ?? 0)) delete fires[key];
  }
  if (Object.keys(fires).length === 0) delete g.b.fires;
}

/** One burst of a flame turret on `tile`: everything it sees in the cone around its target gets hotter. */
function burn(g: Battle, id: string, weapon: WeaponDef, tile: TileIndex, target: { x: number; y: number }): void {
  const { x, y } = gunPlace(g, tile);
  const fire = ((g.b.fires ??= {})[String(tile)] ??= { burnt: 0, last: g.tick });
  fire.burnt += ticks(g.config, weapon.shotSeconds);
  fire.last = g.tick;
  g.ctx.emit({ type: 'flame', weapon: id, shooter: tile, fromX: x, fromY: y, x: target.x, y: target.y, last: rests(g, tile, weapon) });
  if (g.b.raid) g.b.raid.lively = g.tick;
  for (const m of inCone(g, weapon, tile, target)) warm(g.cfg, m, weapon, weapon.shotSeconds);
}

/** What the road leaves of the chance to hit this monster [director 2026-12-26]. */
function accuracyAt(g: Board, target: Monster): number {
  const { anchored, held, ground } = g.cfg.travel.accuracy;
  return g.b.travel.phase !== 'moving' ? anchored : onGround(g, target) ? ground : held;
}

/** How often a gun hits this target, `better` = what its shooter adds to it. */
function hitChance(g: Battle, weapon: WeaponDef, target: Monster, better: number): number {
  return Math.min(1, Math.max(0, (weapon.hitChance + better) * accuracyAt(g, target)));
}

function fireLine(g: Battle, id: string, weapon: WeaponDef, shooter: number, x: number, y: number, target: Monster, chance: number): boolean {
  const hit = g.ctx.rng('combat').chance(chance);
  g.ctx.emit({ type: 'shot', weapon: id, shooter, fromX: x, fromY: y, target: target.id, x: target.x, y: target.y, hit });
  if (hit) strike(g, target, id, weapon, weapon.penetration);
  return hit;
}

/** The monsters any turret or otter sees. */
function spotted(g: Battle): Monster[] {
  const from = allEyes(g);
  return g.b.monsters.filter((m) => from.some((t) => seen(g.d, t, at(g, m))));
}

/**
 * Where a shell hits the most of the monsters that are seen now. Among such tiles the one with a shelled monster on it goes first, since only a
 * direct hit breaks shells [director 2026-12-25], then the one nearest the middle of the machine.
 */
function aimShell(g: Battle, weapon: WeaponDef, x: number, y: number, seenNow: () => readonly Monster[]): { x: number; y: number } | null {
  const inRange = (d2: number): boolean => d2 >= weapon.minRange * weapon.minRange && d2 <= weapon.range * weapon.range;
  const reached = (m: Monster): boolean => inRange(squared(m.x, m.y, x, y));
  // Who is seen is dear to find out, most of all in the first tick of a raid, when nobody is near yet.
  if (!g.b.monsters.some(reached)) return null;
  const targets = seenNow();
  const near = targets.filter(reached);
  if (near.length === 0) return null;
  const { hits, shelled, first } = countHits(g, weapon.blast, targets);
  // Doubled coordinates of the middle, so that it stays a whole number for any deck size.
  const midX = 2 * g.d.box.x + g.d.box.w - 1;
  const midY = 2 * g.d.box.y + g.d.box.h - 1;
  let best: { x: number; y: number; hits: number; shelled: number; middle: number; tile: TileIndex } | null = null;
  for (const m of near) {
    for (let cy = m.y - weapon.blast; cy <= m.y + weapon.blast; cy++) {
      for (let cx = m.x - weapon.blast; cx <= m.x + weapon.blast; cx++) {
        const tile = cy * g.d.width + cx;
        const n = hits[first + tile] as number;
        if ((best && n < best.hits) || !inRange(squared(cx, cy, x, y))) continue;
        const hard = shelled[first + tile] as number;
        const middle = squared(2 * cx, 2 * cy, midX, midY);
        // The first in which the two differ decides.
        const better = !best ? 1 : n - best.hits || hard - best.shelled || best.middle - middle || best.tile - tile;
        if (better > 0) best = { x: cx, y: cy, hits: n, shelled: hard, middle, tile };
      }
    }
  }
  return best;
}

/**
 * How many of these monsters a shell on each tile would hit, and how many with a shell stand right there. It is the same for
 * every mortar that asks with the same list, so it is counted once for all. Tile t is at `first` + t: a blast may reach past the edge of the map.
 */
function countHits(g: Battle, blast: number, targets: readonly Monster[]): { hits: Int32Array; shelled: Int32Array; first: number } {
  const { aim, width, height } = g.d;
  const first = blast * (width + 1);
  if (aim.of === targets && aim.blast === blast) return { ...aim, first };
  const size = width * height + 2 * first;
  if (aim.hits.length === size) {
    aim.hits.fill(0);
    aim.shelled.fill(0);
  } else {
    aim.hits = new Int32Array(size);
    aim.shelled = new Int32Array(size);
  }
  aim.of = targets;
  aim.blast = blast;
  for (const m of targets) {
    for (let cy = m.y - blast; cy <= m.y + blast; cy++) for (let cx = m.x - blast; cx <= m.x + blast; cx++) (aim.hits[first + cy * width + cx] as number)++;
    if (monsterDef(g.cfg, m).shell > 0) (aim.shelled[first + at(g, m)] as number)++;
  }
  return { ...aim, first };
}

/** The ground that a shell sweeps which lands on `spot`: what the screen shows. */
export function blastTiles(g: Board, weapon: WeaponDef, spot: { x: number; y: number }): TileIndex[] {
  const { width, height, ground } = g.d;
  const out: TileIndex[] = [];
  for (let y = Math.max(0, spot.y - weapon.blast); y <= Math.min(height - 1, spot.y + weapon.blast); y++) {
    for (let x = Math.max(0, spot.x - weapon.blast); x <= Math.min(width - 1, spot.x + weapon.blast); x++) if (ground[y * width + x] === 1) out.push(y * width + x);
  }
  return out;
}

function inBlast(weapon: WeaponDef, at: { x: number; y: number }, m: Monster): boolean {
  return Math.abs(m.x - at.x) <= weapon.blast && Math.abs(m.y - at.y) <= weapon.blast;
}

/** Do most of those that a shell on this spot would hit now stand on the ground? Then it stays with the ground, which passes while the machine drives; else it belongs to the hull. */
export function fallsBehind(g: Board, weapon: WeaponDef, spot: { x: number; y: number }): boolean {
  const all = g.b.monsters.filter((m) => inBlast(weapon, spot, m));
  return 2 * all.filter((m) => onGround(g, m)).length > all.length;
}

export function landShells(g: Battle): void {
  const { b } = g;
  const landing = b.shells.filter((s) => s.land <= g.tick);
  if (landing.length === 0) return;
  b.shells = b.shells.filter((s) => s.land > g.tick);
  for (const s of landing) {
    const weapon = g.cfg.weapons[s.weapon];
    if (!weapon) continue;
    const hit = b.monsters.filter((m) => inBlast(weapon, s, m));
    g.ctx.emit({ type: 'shell.landed', x: s.x, y: s.y, hits: hit.length });
    for (const m of hit) strike(g, m, s.weapon, weapon, shellForce(weapon, s, m));
  }
}

/** Ticks from shot to shot. A gun may fire between two of them, so that its rate is right on average; a flame burns in whole ones. */
export function shotTicks(config: GameConfig, weapon: WeaponDef): number {
  return weapon.fire === 'flame' ? ticks(config, weapon.shotSeconds) : weapon.shotSeconds * config.tickRate;
}

/** Squared distance in whole tiles from a tile to the hull; 0 on it and inside. */
function toWalls(g: Board, x: number, y: number): number {
  const { size } = g.b.deck;
  let best = Number.POSITIVE_INFINITY;
  for (const m of modulesOf(g.b)) {
    if (!m.closed) continue;
    const dx = Math.max(m.x - x, 0, x - (m.x + size - 1));
    const dy = Math.max(m.y - y, 0, y - (m.y + size - 1));
    best = Math.min(best, dx * dx + dy * dy);
  }
  return best;
}

/** The seconds in which the anchor folds or is lowered: every working turret reloads, with a target or without, unless the generator stands still [ops, for testing]. */
function reload({ b, cfg, config, map }: Battle): void {
  const loading: Record<string, number> = {};
  if (b.raid) {
    for (const [key, mount] of Object.entries(map.mount)) {
      const weapon = mount.wrecked ? undefined : cfg.weapons[mount.def];
      if (!weapon) continue;
      const left = b.loading?.[key] ?? b.aiming[key]?.reload ?? shotTicks(config, weapon);
      loading[key] = Math.max(1, left - (b.fuel.running ? 1 : 0));
    }
    b.loading = loading;
  }
  b.aiming = {};
}

/**
 * Every working turret, at the anchor and on the road: each looks for a target, the power that they may have goes to the most
 * urgent ones, whatever the lever (power.ts), and those that are on aim and fire, in tile order. One without ammunition does nothing (rounds.ts). A turret that had no target aims for its whole
 * reload time first; losing all targets starts that over. A flame turret that rests keeps its aim and its power, so that
 * nothing else flickers on and off with it [ops, for testing]. While the anchor folds or is lowered none of them aims, fires
 * or draws power, but all reload, and fire at once when it is over.
 */
export function runTurrets(g: Battle): void {
  const { b, cfg, ctx, map } = g;
  coolDown(g);
  forgetFar(g);
  if (anchorMoves(b.travel)) return reload(g);
  const { loading = {} } = b;
  delete b.loading;
  if (b.monsters.length === 0) return;
  let common: Monster[] | null = null;
  /** The monster it was sent to if it sees it, or the place it was pointed at if it heats somebody there, else the nearest one it sees; for a mortar the tile where that one stands, or the one it finds best. */
  const look = (weapon: WeaponDef, tile: TileIndex): Monster | { x: number; y: number } | null => {
    const { x, y, eye } = gunPlace(g, tile);
    const sent = aimedAt(g, tile);
    if (weapon.fire === 'arc') return sent ? { x: sent.x, y: sent.y } : aimShell(g, weapon, x, y, () => (common ??= spotted(g)));
    return sent ?? heldAt(g, weapon, tile) ?? nearestTarget(g, x, y, weapon, [eye]);
  };

  /** How urgent it is that a turret hits this: how near to the walls it is, and what the power does there. */
  const urgency = (weapon: WeaponDef, tile: TileIndex, target: Monster | { x: number; y: number }, draw: number): Pick<PowerClaim, 'away' | 'worth'> => {
    const hits = weapon.fire === 'flame' ? inCone(g, weapon, tile, target) : 'id' in target ? [target] : (common ??= spotted(g)).filter((m) => inBlast(weapon, target, m));
    // A flame does its damage by the burning that it starts, whatever the shell; of the others' only what gets through counts.
    const shot = (weapon.damage * weapon.hitChance) / weapon.shotSeconds;
    const each = (m: Monster): number => (weapon.fire === 'flame' ? cfg.heat.burns.damage : shot * getsThrough(cfg, shellNow(cfg, m), weapon.fire === 'arc' ? shellForce(weapon, target, m) : weapon.penetration));
    // A mortar aims at a tile, which may be the wall itself, and a flame turret may be pointed at bare ground: what counts are those that are hit there.
    const away = 'id' in target ? toWalls(g, target.x, target.y) : Math.min(...hits.map((m) => toWalls(g, m.x, m.y)));
    return { away, worth: worthOf(hits.reduce((sum, m) => sum + each(m), 0), draw) };
  };

  const hold = ticks(g.config, cfg.power.holdSeconds);
  const claims: PowerClaim[] = [];
  for (const key of Object.keys(map.mount)) {
    const mount = map.mount[key];
    const weapon = mount && !mount.wrecked ? cfg.weapons[mount.def] : undefined;
    if (!mount || !weapon) continue;
    const tile = Number(key);
    // Without a round it does not even aim [director 2026-12-26].
    const target = hasShot(g, tile, mount.def) ? look(weapon, tile) : null;
    if (!target) {
      delete b.aiming[key];
      continue;
    }
    const since = b.aiming[key]?.onSince ?? -1;
    const draw = turretDraw(g.config, mount.def);
    claims.push({ tile, draw, held: since >= 0 && g.tick - since < hold, ...urgency(weapon, tile, target, draw) });
  }
  if (claims.length === 0) return;
  if (b.raid) b.raid.begun = true;

  const on = givePower(readPower(g).spare, claims);
  let changed = false;
  const report = claims.map(({ tile, held, away, worth }): TurretPower => {
    const key = String(tile);
    const weapon = cfg.weapons[map.mount[key]?.def ?? ''];
    const full = weapon ? shotTicks(g.config, weapon) : 0;
    const aim = (b.aiming[key] ??= { reload: loading[key] ?? full, onSince: -1 });
    const was = aim.onSince >= 0;
    const is = on.has(tile);
    if (was !== is) {
      changed = true;
      aim.onSince = is ? g.tick : -1;
    }
    return { tile, away, worth, power: !is ? 'off' : !was ? 'fresh' : held ? 'held' : 'kept' };
  });
  if (changed) ctx.emit({ type: 'turrets.power', turrets: report });

  for (const key of Object.keys(b.aiming)) {
    const aim = b.aiming[key];
    // Power that comes on now works from the next tick.
    if (!aim || aim.onSince < 0 || aim.onSince === g.tick) continue;
    const def = map.mount[key]?.def ?? '';
    const weapon = cfg.weapons[def];
    if (!weapon) continue;
    if (weapon.fire === 'flame' && rests(g, Number(key), weapon)) continue;
    if (--aim.reload > 0) continue;
    // Another turret may have killed its target in this very tick.
    common = null;
    const tile = Number(key);
    const target = look(weapon, tile);
    if (!target) {
      delete b.aiming[key];
      continue;
    }
    // What this shot came late, by less than a tick, comes off the next one.
    aim.reload += shotTicks(g.config, weapon);
    spendShot(g, tile, def);
    if (weapon.fire === 'flame') burn(g, def, weapon, tile, target);
    else if ('id' in target) {
      const { x, y } = gunPlace(g, tile);
      fireLine(g, def, weapon, tile, x, y, target, hitChance(g, weapon, target, 0));
    }
    else {
      const land = g.tick + ticks(g.config, weapon.flightSeconds);
      const ground = fallsBehind(g, weapon, target);
      b.shells.push({ weapon: def, land, x: target.x, y: target.y, ground });
      ctx.emit({ type: 'shell.fired', tile, x: target.x, y: target.y, land, ground });
    }
  }
}

/** How often an otter hits this target: the gun, its skill, its mood and its injury are added up, the running machine takes its share, and only then it is cut to 0 to 1. */
export function otterHit(g: Battle, o: Otter, weapon: WeaponDef, target: Monster): number {
  return hitChance(g, weapon, target, hitBonus(g, o) + moodStep(g, o).hit + (injuryOf(g, o)?.hit ?? 0));
}

/** An otter in combat gear, standing still, with its gun ready: at the monster it was told to shoot at if it can hit it now, else at the nearest. */
export function fireOtterGun(g: Battle, o: Otter): void {
  const id = g.cfg.otter.weapon;
  const weapon = g.cfg.weapons[id];
  if (!weapon || g.b.monsters.length === 0) return;
  const from = otterEyes(g, o);
  const sent = g.d.byId.get(o.sentAt);
  const target = sent && inRange(weapon, o, sent) && from.some((t) => seen(g.d, t, at(g, sent))) ? sent : nearestTarget(g, o.x, o.y, weapon, from);
  if (!target) return;
  const rate = shotRate(g, o);
  // What the last shot came late, by less than a tick, comes off this one: else a few percent would be lost in the rounding.
  o.reload = Math.max(1, o.reload + (weapon.shotSeconds * g.config.tickRate) / (rate * moodStep(g, o).fireRate * (injuryOf(g, o)?.fireRate ?? 1)));
  const chance = evenChance(otterHit(g, o, weapon, target), o.misses);
  o.misses = fireLine(g, id, weapon, o.id, o.x, o.y, target, chance) ? 0 : o.misses + 1;
  // Learnt from the shot, whether it hits or not, and by the gun's own rate, whatever the mood; who fires faster by skill learns less from each.
  learn(g, o, 'shooting', (g.cfg.skills.perShotSecond * weapon.shotSeconds) / rate);
}
