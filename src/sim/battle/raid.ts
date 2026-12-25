/**
 * Raids: the base signal that calls them, when they come and how many monsters, alarm and arrival, the lever, and the
 * end of a raid (docs/DECISIONS.md, 2026-12-22, addendum 2).
 */
import type { BattleConfig, GameConfig, MonsterDef } from '../../config';
import type { Rng } from '../../core/rng';
import type { CommandResult } from '../../core/types';
import type { TileIndex } from '../map/types';
import { STRAIGHT_STEP, DIAGONAL_STEP } from '../pathfinding/types';
import { at, halt, monsterDef, paceOf, record, ticks, type Battle } from './battle';
import { openHoles } from './breach';
import { calendarTick, dayTicks, skyAt } from './calendar';
import { addedModules, hullField } from './derive';
import { covers, costAt } from './field';
import { makeMonster, removeMonster } from './monsters';
import { orderRepairs } from './jobs';
import { remember, shareMood, wake } from './needs';
import { interrupt, outfitFor } from './otters';
import { isOutside } from './outside';
import { outputOf } from './tier';
import { mendTicks } from './care';
import { anchorNow, orderProblem, setGoal, setTravel, steer } from './travel';
import type { BattleState, Monster, RaidRecord, RaidState } from './types';

const OK: CommandResult = { ok: true };
const no = (reason: string): CommandResult => ({ ok: false, reason });

/** Combat (director 2026-12-19): the lever is down and a raid is on. It freezes the colony clock. */
function updateCombat(g: Battle): void {
  const on = g.b.leverDown && g.b.raid !== null;
  if (g.ctx.state.combat === on) return;
  g.ctx.state.combat = on;
  g.ctx.emit({ type: 'combat.changed', on });
}

type Direction = { dirX: number; dirY: number };

/** The side of the machine a direction lies on: 0 east, 1 south, 2 west, 3 north, a quarter of all angles each. */
export function sideOf({ dirX, dirY }: Direction): number {
  if (dirX > 0 && -dirX <= dirY && dirY < dirX) return 0;
  if (dirY > 0 && -dirY < dirX && dirX <= dirY) return 1;
  return dirX < 0 && dirX < dirY && dirY <= -dirX ? 2 : 3;
}

/** The same angle, on another side. */
function onSide(from: Direction, side: number): Direction {
  let { dirX, dirY } = from;
  while (sideOf({ dirX, dirY }) !== side) [dirX, dirY] = [-dirY, dirX];
  return { dirX, dirY };
}

/** A direction for the raid, every angle equally likely, as whole numbers (no trigonometry in the simulation). */
function drawDirection(g: Battle): Direction {
  const rng = g.ctx.rng('spawn');
  for (;;) {
    const dirX = rng.int(-1000, 1000);
    const dirY = rng.int(-1000, 1000);
    const d2 = dirX * dirX + dirY * dirY;
    if (d2 <= 1000 * 1000 && d2 >= 500 * 500) return { dirX, dirY };
  }
}

/** Tiles on the line from which the walk to the machine takes the alarm's time, on the raid's side. */
function startTiles(g: Battle, raid: Direction, speed: number): TileIndex[] {
  const { alarm } = g.cfg;
  const { d } = g;
  const from = Math.round(alarm.seconds * speed * STRAIGHT_STEP);
  // One step beyond the line as well: with that the monsters' own field is known (`refreshOutField`).
  const field = hullField(d, from + 2 * DIAGONAL_STEP);
  // Doubled coordinates, so that the middle of the machine is a whole number for any deck size.
  const midX = 2 * d.box.x + d.box.w - 1;
  const midY = 2 * d.box.y + d.box.h - 1;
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

/** What the base signal gains in a day: full output, modules (those of the start count as one), otters on their feet. Stored goods, turrets and walls never count [director]. */
export function signalGain(config: GameConfig, b: BattleState): number {
  const { signal } = config.battle.raids;
  return signal.pace * (outputOf({ b, cfg: config.battle }) / signal.outputPer + signal.perModule * (1 + addedModules(config.battle, b)) + signal.perOtter * b.otters.filter((o) => !o.down).length);
}

/** The signal builds up and fades a little every tick of the colony clock. */
export function runSignal(g: Battle): void {
  g.b.signal += (signalGain(g.config, g.b) - g.cfg.raids.signal.fades * g.b.signal) / dayTicks(g.config);
}

/** Monsters the next raid would bring, luck aside. */
export function sizeBySignal(g: Battle): number {
  return (g.b.signal / g.cfg.raids.signal.perMonster) * g.b.adjust;
}

/** The same with luck. Draws from the raids' own stream. */
function raidSize(g: Battle): number {
  const { chance } = g.cfg.raids;
  return Math.max(1, Math.round(sizeBySignal(g) * g.ctx.rng('raids').range(1 - chance, 1 + chance)));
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

/** The raids so far that came by themselves, the running one included: a fight at a bunker is none of them. */
export function ordinaryRaids(b: BattleState): number {
  return b.records.reduce((n, r) => n + (r.rescue ? 0 : 1), 0);
}

/** The last one of them that is over. */
export function lastRaid(b: BattleState): RaidRecord | undefined {
  return b.records.filter((r, i) => !r.rescue && i !== b.raid?.index).at(-1);
}

/** Kinds besides the ordinary one: each a share of the monsters, and each monster of it takes the room of so many ordinary ones. */
type Mix = readonly { monster: string; share: number; room: number }[];

/** What a raid of a size is made of, one entry for each monster. */
export function makeUp(size: number, ordinary: string, mix: Mix): string[] {
  const all = size / (1 + mix.reduce((sum, k) => sum + k.share * (k.room - 1), 0));
  const counts = mix.map((k) => ({ def: k.monster, n: Math.round(k.share * all), room: k.room }));
  const rest = Math.max(0, Math.round(size - counts.reduce((sum, k) => sum + k.n * k.room, 0)));
  return [...counts, { def: ordinary, n: rest }].flatMap(({ def, n }) => Array.from({ length: n }, () => def));
}

/** The kinds the next ordinary raid is made of when it has this size. */
function whoComes(g: Battle, size: number): string[] {
  const { raids, start } = g.cfg;
  const number = ordinaryRaids(g.b) + 1;
  const { monsters } = start.firstRaid;
  if (number === 1 && monsters) return Object.keys(monsters).flatMap((def) => Array.from({ length: monsters[def] ?? 0 }, () => def));
  return makeUp(size, raids.monster, number < raids.mix.fromRaid ? [] : [raids.mix]);
}

/**
 * Sounds the alarm: monsters set out from where the walk to the machine takes the alarm's time. Every side has its turn
 * once within four raids, in an order drawn anew for every four; the angle is chance [director 2026-12-25, for testing].
 * A side without ground for them is passed over and stays the next in line; false = there is none on any.
 */
function startRaid(g: Battle, size: number): boolean {
  const { b, cfg, config, ctx } = g;
  const kind = cfg.monsters[cfg.raids.monster] as MonsterDef;
  const raid = { ...drawDirection(g), rescue: false };
  let tiles: TileIndex[] = [];
  const next = (): number | undefined =>
    b.sides.find((s) => {
      Object.assign(raid, onSide(raid, s));
      tiles = startTiles(g, raid, kind.speed);
      return tiles.length > 0;
    });
  let side = next();
  if (side === undefined) {
    b.sides = ctx.rng('sides').shuffled([0, 1, 2, 3]);
    side = next();
  }
  if (side === undefined) return false;
  b.sides = b.sides.filter((s) => s !== side);
  const rng = ctx.rng('spawn');
  const starts = rng.shuffled(tiles);
  attack(
    g,
    raid,
    whoComes(g, size).map((def, i) => ({ def, tile: starts[i % starts.length] as TileIndex })),
    rng,
    () => rng.int(0, ticks(config, cfg.alarm.startDelayMaxSeconds)),
  );
  return true;
}

/** The alarm: these monsters are a raid from now on. `waits` = ticks until one of them sets out. */
export function attack(g: Battle, { dirX, dirY, rescue }: Pick<RaidState, 'dirX' | 'dirY' | 'rescue'>, starts: readonly { def: string; tile: TileIndex }[], rng: Rng, waits: (m: Monster) => number): void {
  const { b, cfg, config, ctx } = g;
  const index = b.records.length;
  const raid: RaidState = { index, dirX, dirY, oldHoles: openHoles(g), lively: g.tick, rescue };
  b.raid = raid;
  b.stance = 'post';
  // Whoever wears combat gear stays where it was sent, or goes on on its way there.
  for (const o of b.otters) if (outfitFor(o, b.leverDown) !== 'gear') o.order = -1;
  b.records.push({
    day: skyAt(config, calendarTick(b, ctx.world.clock)).day,
    count: starts.length,
    size: starts.reduce((sum, { def }) => sum + roomOf(cfg, def), 0),
    rescue,
    kills: {},
    wallsWrecked: 0,
    turretsWrecked: 0,
    downed: [],
    alarmTick: g.tick,
    leverTick: b.leverDown ? g.tick : -1,
    contactTick: -1,
    clearTick: -1,
  });
  for (const { def, tile } of starts) {
    const m = makeMonster(config, b.nextId++, def, tile % g.d.width, Math.floor(tile / g.d.width));
    m.wake = g.tick + waits(m);
    m.pace = paceOf(config, monsterDef(cfg, m).speed * (1 - rng.range(0, monsterDef(cfg, m).slowMax)));
    m.rollOnArrival = raid.oldHoles.length > 0;
    b.monsters.push(m);
  }
  // Everybody gets up but those on rest cure, who would lie down again at once. Work goes on until the lever goes down.
  for (const o of b.otters) if (!o.down && o.asleep && (o.activity !== 'cure' || b.leverDown)) wake(g, o, true);
  if (b.leverDown) for (const o of b.otters) if (!o.down) interrupt(g, o);
  // Whoever is outside runs in at once.
  for (const o of b.otters) if (isOutside(g, o)) o.lookAt = g.tick;
  ctx.emit({ type: 'raid.alarm', raid: index, dirX, dirY });
  updateCombat(g);
}

/** Ordinary monsters that one of a kind takes the room of. */
function roomOf(cfg: BattleConfig, def: string): number {
  return [cfg.raids.mix, ...cfg.rescue.guards.kinds].find((k) => k.monster === def)?.room ?? 1;
}

/** Whoever holds a tile is free again; whoever is still on its way there goes on [director]. */
function releasePosts(g: Battle): void {
  for (const o of g.b.otters) if (o.order === at(g, o)) o.order = -1;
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
    delete b.byHand;
    releasePosts(g);
  }
  for (const o of b.otters) if (!o.down && (down || !o.asleep)) interrupt(g, o);
  g.ctx.emit({ type: 'lever.changed', down });
  updateCombat(g);
  // What the fight broke is planned with the order, while the game is paused too.
  if (!down) orderRepairs(g);
  return OK;
}

/**
 * The player departs or anchors. With the lever still down after a raid, departing raises it in the same press; during a
 * raid it does not (docs/design/raids-screen.md, 1.5.4).
 */
export function orderTravel(g: Battle, order: Parameters<typeof orderProblem>[1]): CommandResult {
  const reason = orderProblem(g, order);
  if (reason) return { ok: false, reason };
  // An order that is refused leaves the lever where it is.
  if (g.b.leverDown && !('moving' in order && !order.moving)) setLever(g, false);
  return 'x' in order ? setGoal(g, order.x, order.y) : 'dx' in order ? steer(g, order.dx, order.dy) : setTravel(g, order.moving);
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
  // What waits at a bunker says nothing about the raids [director].
  if (!r || r.rescue) return;
  const hurt = r.downed.length > 0 || r.turretsWrecked > 0;
  const factor = hurt ? adjust.weaker : killed && r.wallsWrecked === 0 ? adjust.stronger : 1;
  g.b.adjust = Math.min(adjust.max, Math.max(adjust.min, g.b.adjust * factor));
}

/** The last monster is gone, `killed` or not: the hidden adjustment moves, everybody is proud, and the beaten begin to mend. */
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
  delete b.byHand;
  b.stance = 'post';
  releasePosts(g);
  for (const o of b.otters) {
    if (o.armed) {
      o.armed = false;
      if (!b.leverDown && !o.down) interrupt(g, o);
    }
    if (!o.down) {
      o.hp = cfg.otter.hp;
      continue;
    }
    if (o.hp <= 0) o.mending = mendTicks(g, o);
  }
  shareMood(g, cfg.day.mood.memories.victory?.mood ?? 0);
  for (const o of b.otters) remember(g, o, 'victory');
  orderRepairs(g);
  // The next one is counted from the end of this one.
  b.nextRaid = nextAlarm(config, ctx.rng('raids'), calendarTick(b, ctx.world.clock));
  g.d.inStale = true;
  ctx.emit({ type: 'raid.cleared', raid: index });
  updateCombat(g);
}
