/**
 * Raids: the base signal that calls them, when they come and how many monsters, alarm and arrival, the lever, and the
 * end of a raid (docs/DECISIONS.md, 2026-12-22, addendum 2).
 */
import type { GameConfig, MonsterDef } from '../../config';
import type { Rng } from '../../core/rng';
import type { CommandResult } from '../../core/types';
import type { TileIndex } from '../map/types';
import { STRAIGHT_STEP, DIAGONAL_STEP } from '../pathfinding/types';
import { at, halt, monsterDef, paceOf, record, ticks, type Battle } from './battle';
import { openHoles } from './breach';
import { calendarTick, dayTicks, skyAt } from './calendar';
import { FOUR, footprint, hullField, objectDef } from './derive';
import { hasFuel } from './devices';
import { covers, costAt } from './field';
import { makeMonster, removeMonster } from './monsters';
import { repairDents } from './jobs';
import { interrupt, outfitFor, rethink } from './otters';
import { otterFloor } from './placement';
import { anchorNow, setTravel } from './travel';
import type { BattleState, Otter, RaidState } from './types';

const OK: CommandResult = { ok: true };
const no = (reason: string): CommandResult => ({ ok: false, reason });

/** Combat (director 2026-12-19): the lever is down and a raid is on. It freezes the colony clock. */
function updateCombat(g: Battle): void {
  const on = g.b.leverDown && g.b.raid !== null;
  if (g.ctx.state.combat === on) return;
  g.ctx.state.combat = on;
  g.ctx.emit({ type: 'combat.changed', on });
}

/** A side for the raid, every angle equally likely, as whole numbers (no trigonometry in the simulation). */
function drawDirection(g: Battle): { dirX: number; dirY: number } {
  const rng = g.ctx.rng('spawn');
  for (;;) {
    const dirX = rng.int(-1000, 1000);
    const dirY = rng.int(-1000, 1000);
    const d2 = dirX * dirX + dirY * dirY;
    if (d2 <= 1000 * 1000 && d2 >= 500 * 500) return { dirX, dirY };
  }
}

/** Tiles on the line from which the walk to the machine takes the alarm's time, on the raid's side. */
function startTiles(g: Battle, raid: RaidState, speed: number): TileIndex[] {
  const { alarm } = g.cfg;
  const { d } = g;
  const field = hullField(d);
  const from = Math.round(alarm.seconds * speed * STRAIGHT_STEP);
  // Doubled coordinates, so that the middle of the machine is a whole number for any deck size.
  const midX = 2 * g.b.deck.x + g.b.deck.size - 1;
  const midY = 2 * g.b.deck.y + g.b.deck.size - 1;
  const dir2 = raid.dirX * raid.dirX + raid.dirY * raid.dirY;
  const line: TileIndex[] = [];
  const side: TileIndex[] = [];
  for (let t = 0; t < d.outWalk.length; t++) {
    const cost = covers(field, t) ? costAt(field, t) : 0;
    if (cost < from || cost >= from + DIAGONAL_STEP) continue;
    const dx = 2 * (t % d.width) - midX;
    const dy = 2 * Math.floor(t / d.width) - midY;
    const dot = dx * raid.dirX + dy * raid.dirY;
    if (dot <= 0) continue;
    side.push(t);
    if (dot * dot >= alarm.halfArcCosSquared * (dx * dx + dy * dy) * dir2) line.push(t);
  }
  return line.length > 0 ? line : side;
}

// ------------------------------------------------------------------------------------------------
// When, and how many
// ------------------------------------------------------------------------------------------------

/** What the base signal gains in a day: full output, modules, otters on their feet. Stored goods and turrets never count. */
export function signalGain(config: GameConfig, b: BattleState): number {
  const { signal } = config.battle.raids;
  return config.battle.power.output / signal.outputPer + signal.perModule + signal.perOtter * b.otters.filter((o) => !o.down).length;
}

/** The signal builds up and fades a little every tick of the colony clock. */
export function runSignal(g: Battle): void {
  g.b.signal += (signalGain(g.config, g.b) - g.cfg.raids.signal.fades * g.b.signal) / dayTicks(g.config);
}

/** Monsters the next raid would bring. Draws from the raids' own stream. */
function raidSize(g: Battle): number {
  const { raids } = g.cfg;
  const luck = g.ctx.rng('raids').range(1 - raids.chance, 1 + raids.chance);
  return Math.max(1, Math.round((g.b.signal / raids.signal.perMonster) * g.b.adjust * luck));
}

/** Calendar tick of the alarm after the one at `from`. One that would fall into the quiet time comes in the day after it. */
export function nextAlarm(config: GameConfig, rng: Rng, from: number): number {
  const { gapDays } = config.battle.raids;
  const day = dayTicks(config);
  const at = from + Math.round(rng.range(gapDays.from, gapDays.to) * day);
  const { quietLeft } = skyAt(config, at);
  return quietLeft > 0 ? at + quietLeft + Math.round(rng.range(0, 1) * day) : at;
}

/** Ordinary raids come by themselves, on the colony clock. */
export function runRaidClock(g: Battle): void {
  const now = calendarTick(g.b, g.ctx.world.clock);
  if (!g.cfg.raids.on || g.b.raid || now < g.b.nextRaid || skyAt(g.config, now).quiet) return;
  if (!startRaid(g, raidSize(g))) g.b.nextRaid = nextAlarm(g.config, g.ctx.rng('raids'), now);
}

/** Debug: a raid now. */
export function callRaid(g: Battle, count: number): CommandResult {
  if (g.b.raid) return no('raidActive');
  if (g.b.leverDown) return no('leverDown');
  if (skyAt(g.config, calendarTick(g.b, g.ctx.world.clock)).quiet) return no('quietTime');
  return startRaid(g, count > 0 ? count : raidSize(g)) ? OK : no('unreachable');
}

/**
 * Sounds the alarm: monsters set out from where the walk to the machine takes the alarm's time. When there is no
 * ground for them on the side drawn, they come from another; false = there is none on any.
 */
function startRaid(g: Battle, count: number): boolean {
  const { b, cfg, config, ctx } = g;
  const kind = cfg.monsters[cfg.raids.monster] as MonsterDef;
  const index = b.records.length;
  const raid: RaidState = { index, ...drawDirection(g), oldHoles: openHoles(g), lively: g.tick };
  let tiles = startTiles(g, raid, kind.speed);
  for (let turn = 0; turn < 3 && tiles.length === 0; turn++) {
    [raid.dirX, raid.dirY] = [-raid.dirY, raid.dirX];
    tiles = startTiles(g, raid, kind.speed);
  }
  if (tiles.length === 0) return false;
  b.raid = raid;
  b.stance = 'post';
  for (const o of b.otters) o.order = -1;
  b.records.push({
    day: skyAt(config, calendarTick(b, ctx.world.clock)).day,
    count,
    kills: {},
    wallsWrecked: 0,
    turretsWrecked: 0,
    downed: [],
    alarmTick: g.tick,
    leverTick: b.leverDown ? g.tick : -1,
    contactTick: -1,
    clearTick: -1,
  });
  const rng = ctx.rng('spawn');
  const starts = rng.shuffled(tiles);
  for (let i = 0; i < count; i++) {
    const t = starts[i % starts.length] as TileIndex;
    const m = makeMonster(config, b.nextId++, cfg.raids.monster, t % g.d.width, Math.floor(t / g.d.width));
    m.wake = g.tick + rng.int(0, ticks(config, cfg.alarm.startDelayMaxSeconds));
    m.pace = paceOf(config, monsterDef(cfg, m).speed * (1 - rng.range(0, kind.slowMax)));
    m.rollOnArrival = raid.oldHoles.length > 0;
    b.monsters.push(m);
  }
  rethink(g);
  ctx.emit({ type: 'raid.alarm', raid: index, dirX: raid.dirX, dirY: raid.dirY });
  updateCombat(g);
  return true;
}

/** Pulls the lever. Down only while a raid is on, anchoring first if need be; up at any time (docs/DECISIONS.md, "Lever"). */
export function setLever(g: Battle, down: boolean): CommandResult {
  const { b } = g;
  if (b.leverDown === down) return no('unchanged');
  if (down && !b.raid) return no('leverLocked');
  b.leverDown = down;
  const r = record(g);
  if (down && r && r.leverTick < 0) r.leverTick = g.tick;
  if (down) anchorNow(g);
  if (!down) {
    b.aiming = {};
    // Whoever holds a tile is free again; whoever is still on its way there goes on.
    for (const o of b.otters) if (o.order === at(g, o)) o.order = -1;
  }
  for (const o of b.otters) if (!o.down && !(o.asleep && o.outfit === outfitFor(o, down))) interrupt(g, o);
  g.ctx.emit({ type: 'lever.changed', down });
  updateCombat(g);
  return OK;
}

/**
 * The player departs or anchors. With the lever still down after a raid, departing raises it in the same press; during a
 * raid it does not (docs/design/raids-screen.md, 1.5.4).
 */
export function orderTravel(g: Battle, moving: boolean): CommandResult {
  if (moving && g.b.leverDown && !g.b.raid && hasFuel(g)) setLever(g, false);
  return setTravel(g, moving);
}

export function endRaidIfCleared(g: Battle): void {
  if (g.b.raid && g.b.monsters.length === 0 && !g.ctx.world.over) endRaid(g, true);
}

/**
 * Safety net: for a long time no monster has walked, struck, pushed or lost health. The raid ends, and the event is a
 * fault that no test run may show. Monsters that are still to set out are not stuck.
 */
export function endStuckRaid(g: Battle): void {
  const { b, cfg, config, ctx } = g;
  if (!b.raid || b.monsters.length === 0 || ctx.world.over) return;
  for (const m of b.monsters) {
    const moved = !m.waiting && m.did === g.tick;
    if (moved || g.tick + 1 < m.wake) b.raid.lively = g.tick;
  }
  if (g.tick - b.raid.lively < ticks(config, cfg.raids.stuckSeconds)) return;
  const left = b.monsters.slice();
  ctx.emit({ type: 'raid.stuck', raid: b.raid.index, monsters: left.map((m) => ({ id: m.id, x: m.x, y: m.y, role: m.role })) });
  for (const m of left) removeMonster(g, m);
  endRaid(g, false);
}

/**
 * The hidden adjustment follows how the base held out; harder raids only after one whose last monster was killed. The
 * screen never shows it [director].
 */
function adjustRaids(g: Battle, killed: boolean): void {
  const { adjust } = g.cfg.raids;
  const r = record(g);
  if (!r) return;
  const hurt = r.downed.length > 0 || r.turretsWrecked > 0;
  const factor = hurt ? adjust.weaker : killed && r.wallsWrecked === 0 ? adjust.stronger : 1;
  g.b.adjust = Math.min(adjust.max, Math.max(adjust.min, g.b.adjust * factor));
}

/** The last monster is gone, `killed` or not: the hidden adjustment moves, and the wounded are carried to bed. */
export function endRaid(g: Battle, killed: boolean): void {
  const { b, cfg, config, ctx } = g;
  if (!b.raid) return;
  const { index } = b.raid;
  const r = record(g);
  if (r) r.clearTick = g.tick;
  adjustRaids(g, killed);
  b.raid = null;
  b.places = [];
  b.shells = [];
  b.aiming = {};
  b.stance = 'post';
  for (const o of b.otters) {
    if (o.armed) {
      o.armed = false;
      if (!b.leverDown && !o.down) interrupt(g, o);
    }
    if (!o.down) {
      o.hp = cfg.otter.hp;
      continue;
    }
    o.down = false;
    o.hp = cfg.otter.hp * cfg.otter.recoveredShare;
    o.resting = ticks(config, cfg.otter.bedSeconds);
    carryToBed(g, o);
  }
  repairDents(g);
  // The next one is counted from the end of this one.
  b.nextRaid = nextAlarm(config, ctx.rng('raids'), calendarTick(b, ctx.world.clock));
  g.d.inStale = true;
  ctx.emit({ type: 'raid.cleared', raid: index });
  updateCombat(g);
}

/** Lays an otter on the first free bed it can get up from again; without one it rests where it fell. */
function carryToBed(g: Battle, o: Otter): void {
  const bed = freeBeds(g, o)[0];
  if (bed) lieDown(g, o, bed.tile);
}

/** Free beds: a tile of each to lie on, and the floor beside it to get in from. */
export function freeBeds(g: Battle, o: Otter): { tile: TileIndex; sides: TileIndex[] }[] {
  const { b, cfg, d } = g;
  const out: { tile: TileIndex; sides: TileIndex[] }[] = [];
  for (const bed of b.objects) {
    const def = objectDef(cfg, bed);
    if (!def.bed) continue;
    const tiles = footprint(def, bed.tile, bed.turned, d.width);
    if (b.otters.some((x) => x !== o && tiles.includes(at(g, x)))) continue;
    const sidesOf = (t: TileIndex): TileIndex[] => FOUR.map(([dx, dy]) => t + dy * d.width + dx).filter((n) => otterFloor(g, n, 'auto'));
    const tile = tiles.find((t) => sidesOf(t).length > 0);
    if (tile !== undefined) out.push({ tile, sides: sidesOf(tile) });
  }
  return out;
}

export function lieDown(g: Battle, o: Otter, tile: TileIndex): void {
  o.x = tile % g.d.width;
  o.y = Math.floor(tile / g.d.width);
  halt(o);
}
