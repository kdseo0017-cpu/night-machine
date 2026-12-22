/** The raid's frame: alarm and arrival, the lever, the end of a raid and of the battle. */
import type { CommandResult } from '../../core/types';
import type { TileIndex } from '../map/types';
import { STRAIGHT_STEP, DIAGONAL_STEP } from '../pathfinding/types';
import { at, halt, monsterDef, paceOf, record, ticks, type Battle } from './battle';
import { openHoles } from './breach';
import { FOUR, footprint, hullField, objectDef } from './derive';
import { covers, costAt } from './field';
import { makeMonster } from './monsters';
import { rethink } from './otters';
import { otterFloor } from './placement';
import type { Otter, RaidState } from './types';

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

/** The player sounds the alarm for the next raid. */
export function callRaid(g: Battle): CommandResult {
  const { b, cfg, config, ctx } = g;
  if (b.raid) return no('raidActive');
  if (b.leverDown) return no('leverDown');
  const index = b.records.length;
  const def = cfg.raids[index];
  const kind = def ? cfg.monsters[def.monster] : undefined;
  if (!def || !kind) return no('noMoreRaids');
  const raid: RaidState = { index, ...drawDirection(g), oldHoles: openHoles(g) };
  b.raid = raid;
  b.stance = 'post';
  for (const o of b.otters) o.order = -1;
  b.records.push({
    count: def.count,
    kills: {},
    wallsWrecked: 0,
    turretsWrecked: 0,
    downed: [],
    alarmTick: g.tick,
    leverTick: -1,
    contactTick: -1,
    clearTick: -1,
  });
  const rng = ctx.rng('spawn');
  const starts = rng.shuffled(startTiles(g, raid, kind.speed));
  for (let i = 0; i < def.count; i++) {
    const t = starts[i % starts.length] as TileIndex;
    const m = makeMonster(config, b.nextId++, def.monster, t % g.d.width, Math.floor(t / g.d.width));
    m.wake = g.tick + rng.int(0, ticks(config, cfg.alarm.startDelayMaxSeconds));
    m.pace = paceOf(config, monsterDef(cfg, m).speed * (1 - rng.range(0, kind.slowMax)));
    m.rollOnArrival = raid.oldHoles.length > 0;
    b.monsters.push(m);
  }
  ctx.emit({ type: 'raid.alarm', raid: index, dirX: raid.dirX, dirY: raid.dirY });
  updateCombat(g);
  return OK;
}

/** Pulls the lever. Down only while a raid is on; up at any time (docs/DECISIONS.md, "Lever"). */
export function setLever(g: Battle, down: boolean): CommandResult {
  const { b } = g;
  if (b.leverDown === down) return no('unchanged');
  if (down && !b.raid) return no('leverLocked');
  b.leverDown = down;
  const r = record(g);
  if (down && r && r.leverTick < 0) r.leverTick = g.tick;
  if (!down) {
    b.aiming = {};
    for (const o of b.otters) o.order = -1;
  }
  rethink(g);
  g.ctx.emit({ type: 'lever.changed', down });
  updateCombat(g);
  return OK;
}

/** The last monster is dead: pay out, carry the wounded to bed; after the last raid the battle is won. */
export function endRaidIfCleared(g: Battle): void {
  const { b, cfg, config, ctx } = g;
  if (!b.raid || b.monsters.length > 0 || ctx.world.over) return;
  const { index } = b.raid;
  const reward = cfg.raids[index]?.reward ?? 0;
  const r = record(g);
  if (r) r.clearTick = g.tick;
  b.materials += reward;
  b.raid = null;
  b.places = [];
  b.shells = [];
  b.aiming = {};
  b.stance = 'post';
  for (const o of b.otters) {
    if (!o.down) {
      o.hp = cfg.otter.hp;
      continue;
    }
    o.down = false;
    o.hp = cfg.otter.hp * cfg.otter.recoveredShare;
    o.resting = ticks(config, cfg.otter.bedSeconds);
    carryToBed(g, o);
  }
  g.d.inStale = true;
  ctx.emit({ type: 'raid.cleared', raid: index, reward });
  updateCombat(g);
  if (index === cfg.raids.length - 1) ctx.end('win', 'battle.win');
}

/** Lays an otter on the first free bed it can get up from again; without one it rests where it fell. */
function carryToBed(g: Battle, o: Otter): void {
  const { b, cfg, d } = g;
  for (const bed of b.objects) {
    const def = objectDef(cfg, bed);
    if (!def.bed) continue;
    const tiles = footprint(def, bed.tile, bed.turned, d.width);
    if (b.otters.some((x) => x !== o && tiles.includes(at(g, x)))) continue;
    const side = tiles.find((t) => FOUR.some(([dx, dy]) => otterFloor(g, t + dy * d.width + dx, 'auto')));
    if (side === undefined) continue;
    o.x = side % d.width;
    o.y = Math.floor(side / d.width);
    halt(o);
    return;
  }
}
