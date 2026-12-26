/**
 * The rescue of the fourth otter (docs/design/raids-screen.md, 6): when it calls and from where, the fight at its bunker,
 * and how it comes aboard. Where things are on the ground: ./bunker.ts.
 */
import type { CommandResult } from '../../core/types';
import { STRAIGHT_STEP } from '../pathfinding/types';
import type { TileIndex } from '../map/types';
import { at, halt, monsterDef, ticks, type Battle } from './battle';
import { bunkerBox, doorOf, guardBox, hullGap2, inBox, isGuarded } from './bunker';
import { calendarTick, dayTicks, hourTicks, skyAt, type Sky } from './calendar';
import { become, drawRescued, newOtter } from './crew';
import { boxOf, eachDeckTile, hullField, layGround } from './derive';
import { UNREACHABLE, costAt, type FlowField } from './field';
import { dropOrders, homeSpot, inDigReach, isOutside, markedTiles } from './outside';
import { otterFloor } from './placement';
import { attack, lastRaid, makeUp, ordinaryRaids, sizeBySignal } from './raid';
import { startSkills } from './skills';
import { groundKey } from './terrain';
import { awaitsFuel } from './travel';
import type { Ground, Otter, Rescue } from './types';
import { claimed, nearest } from './ways';

type Signal = NonNullable<Rescue['signal']>;

/** When, where, how many: nothing of it changes what the raids or the ground draw. */
const STREAM = 'rescue';
/** Who it is, and what it looks like. */
const WHO = 'crew.rescue';
const LOOKS = 'crew.rescue.looks';

const nowOf = (g: Battle): number => calendarTick(g.b, g.ctx.world.clock);
const stands = ({ b: { travel } }: Battle): boolean => travel.phase === 'anchored' && !travel.leaving && !awaitsFuel(travel);

/** A place on the ground as a map tile, where the ground lies now. Only for what is on the map. */
function tileAt({ b, d }: Battle, { x, y }: Ground): TileIndex {
  return (y - b.travel.y) * d.width + x - b.travel.x;
}

function groundOf({ b, d }: Battle, tile: TileIndex): Ground {
  return { x: (tile % d.width) + b.travel.x, y: Math.floor(tile / d.width) + b.travel.y };
}

/** How far it is to the machine from everywhere on the map. */
function wayField({ d }: Battle): FlowField {
  return hullField(d, d.width * d.height * STRAIGHT_STEP);
}

/** Is there a way to the machine from this tile? */
function leads(field: FlowField, tile: TileIndex): boolean {
  return costAt(field, tile) < UNREACHABLE;
}

/** On the colony clock: the machine that stands near enough wakes the monsters, a call goes out, the next one comes. */
export function runRescue(g: Battle): void {
  const { b, cfg } = g;
  const { rescue } = b;
  if (!cfg.rescue.on) return;
  const now = nowOf(g);
  const { signal } = rescue;
  if (signal) {
    if (signal.phase !== 'calls') return;
    if (now >= signal.until) return miss(g, signal);
    if (!b.raid && now >= signal.calm && stands(g) && hullGap2(b, guardBox(cfg, signal)) <= cfg.rescue.guards.far ** 2) startFight(g, signal);
    return;
  }
  if (rescue.joined || rescue.comes >= 0) return;
  if (rescue.next < 0) {
    const { waitHours, afterRaid } = cfg.rescue;
    if (!b.raid && ordinaryRaids(b) >= afterRaid) rescue.next = now + Math.round(g.ctx.rng(STREAM).range(waitHours.from, waitHours.to) * hourTicks(g.config));
    return;
  }
  const sky = skyAt(g.config, now);
  if (now < rescue.next || callProblem(g, sky) || sky.toDark <= cfg.rescue.clearHours * hourTicks(g.config)) return;
  call(g, sky);
}

/** Why nobody can call now, or null. */
function callProblem(g: Battle, sky: Sky): string | null {
  if (g.b.otters.length >= g.cfg.rescue.crewMost) return 'crewFull';
  if (g.b.raid) return 'raidActive';
  if (!stands(g)) return 'notAnchored';
  return sky.quiet ? 'quietTime' : null;
}

/** Debug: a call now. */
export function callRescue(g: Battle): CommandResult {
  const { signal, comes, joined } = g.b.rescue;
  const sky = skyAt(g.config, nowOf(g));
  const reason = signal || comes >= 0 || joined ? 'unchanged' : callProblem(g, sky);
  if (reason) return { ok: false, reason };
  call(g, sky);
  return { ok: true };
}

// ------------------------------------------------------------------------------------------------
// The call
// ------------------------------------------------------------------------------------------------

function call(g: Battle, sky: Sky): void {
  const { b, cfg, config } = g;
  const { lastsHours, guards } = cfg.rescue;
  const hour = hourTicks(config);
  const field = wayField(g);
  const place = drawPlace(g, field);
  // Nowhere on the map: it is asked again an hour later.
  if (!place) {
    b.rescue.next = nowOf(g) + hour;
    return;
  }
  const rng = g.ctx.rng(STREAM);
  const size = (lastRaid(b)?.size ?? sizeBySignal(g)) * rng.range(guards.size.from, guards.size.to);
  const kinds = makeUp(Math.max(1, Math.round(size)), cfg.raids.monster, guards.kinds);
  const spots = rng.shuffled(guardSpots(g, field, place));
  b.rescue.next = -1;
  b.rescue.signal = {
    ...groundOf(g, place),
    phase: 'calls',
    calm: 0,
    until: Math.min(nowOf(g) + lastsHours * hour, nowOf(g) + sky.toDark - cfg.era.warningHours * hour),
    guards: kinds.map((def, i) => ({ def, ...groundOf(g, spots[i % spots.length] as TileIndex) })),
  };
  layGround(g.d, b, config);
  // What was marked for digging there is no place to go to any more.
  for (const tile of markedTiles(g)) if (isGuarded(g, tile)) delete b.land.marked[groundKey(b, tile, g.d.width)];
  dropOrders(g);
  g.ctx.emit({ type: 'rescue.called' });
}

/** Ground around a bunker from which the monsters can walk to the machine. */
function guardSpots(g: Battle, field: FlowField, place: TileIndex): TileIndex[] {
  const { d, cfg } = g;
  const corner = { x: place % d.width, y: Math.floor(place / d.width) };
  const own = bunkerBox(cfg, corner);
  const box = guardBox(cfg, corner);
  const out: TileIndex[] = [];
  for (let y = box.y; y < box.y + box.h; y++) for (let x = box.x; x < box.x + box.w; x++) if (!inBox(own, x, y) && leads(field, y * d.width + x)) out.push(y * d.width + x);
  return out;
}

/** The first map tile of the bunker: a place at the right distance by lot, else the one that comes nearest to that; null = there is none at all. */
function drawPlace(g: Battle, field: FlowField): TileIndex | null {
  const { b, cfg, d } = g;
  const { bunker } = cfg.rescue;
  const rng = g.ctx.rng(STREAM);
  const box = boxOf(b);
  const far = (x: number, y: number): number => Math.sqrt(hullGap2({ ...b, travel: { x: 0, y: 0 } }, bunkerBox(cfg, { x, y })));
  for (let i = 0; i < bunker.tries; i++) {
    const x = rng.int(box.x - bunker.to - bunker.w, box.x + box.w + bunker.to);
    const y = rng.int(box.y - bunker.to - bunker.h, box.y + box.h + bunker.to);
    const off = far(x, y);
    if (off >= bunker.from && off <= bunker.to && isFree(g, field, x, y)) return y * d.width + x;
  }
  let best: { tile: TileIndex; off: number } | null = null;
  for (let y = 0; y < d.height; y++) {
    for (let x = 0; x < d.width; x++) {
      const by = far(x, y);
      const off = Math.max(bunker.from - by, by - bunker.to, 0);
      if (off < (best?.off ?? Infinity) && isFree(g, field, x, y)) best = { tile: y * d.width + x, off };
    }
  }
  return best && best.tile;
}

/** Bare ground on which a bunker can stand, with a way to its door, and all of its monsters on the map. */
function isFree(g: Battle, field: FlowField, x: number, y: number): boolean {
  const { cfg, d } = g;
  const { bunker } = cfg.rescue;
  const all = guardBox(cfg, { x, y });
  if (all.x < 1 || all.y < 1 || all.x + all.w >= d.width || all.y + all.h >= d.height) return false;
  for (let ty = y - bunker.margin; ty < y + bunker.h + bunker.margin; ty++) {
    for (let tx = x - bunker.margin; tx < x + bunker.w + bunker.margin; tx++) {
      const t = ty * d.width + tx;
      if (d.outWalk[t] !== 1 || d.deck[t] === 1 || d.land[t] !== 0 || d.field[t] === 1 || d.lode[t] === 1) return false;
    }
  }
  const door = doorOf(cfg, { x, y });
  return leads(field, door.y * d.width + door.x);
}

/** Nobody came: the otter goes on, and calls again from elsewhere. */
function miss(g: Battle, { x, y }: Signal): void {
  const { againDays } = g.cfg.rescue;
  const { rescue } = g.b;
  rescue.signal = null;
  rescue.empty.push({ x, y });
  rescue.next = nowOf(g) + Math.round(g.ctx.rng(STREAM).range(againDays.from, againDays.to) * dayTicks(g.config));
  g.ctx.emit({ type: 'rescue.missed' });
}

// ------------------------------------------------------------------------------------------------
// The fight
// ------------------------------------------------------------------------------------------------

/** The monsters turn to the machine: from here on it is a raid. They reach it when the alarm's time is over, as in any other. */
function startFight(g: Battle, signal: Signal): void {
  const { cfg, config, d } = g;
  const { alarm } = cfg;
  const field = wayField(g);
  const site = bunkerBox(cfg, { x: signal.x - g.b.travel.x, y: signal.y - g.b.travel.y });
  // Doubled coordinates, so that both middles are whole numbers.
  const dirX = 2 * site.x + site.w - 2 * d.box.x - d.box.w;
  const dirY = 2 * site.y + site.h - 2 * d.box.y - d.box.h;
  const spots = guardSpots(g, field, site.y * d.width + site.x);
  const starts = signal.guards.map((m) => {
    const tile = tileAt(g, m);
    return { def: m.def, tile: spots.includes(tile) ? tile : (spots[0] ?? tile) };
  });
  signal.phase = 'fight';
  signal.guards = [];
  const rng = g.ctx.rng(STREAM);
  attack(g, { dirX, dirY, rescue: true }, starts, rng, (m) => {
    const walk = costAt(field, at(g, m)) / STRAIGHT_STEP / monsterDef(cfg, m).speed;
    return ticks(config, Math.max(0, alarm.seconds - walk)) + rng.int(0, ticks(config, alarm.startDelayMaxSeconds));
  });
}

/** On the real clock, at the end of every tick: the monsters wake, the door opens, and the otter comes aboard. */
export function runBunker(g: Battle): void {
  const { b, d } = g;
  const { signal } = b.rescue;
  if (signal?.phase === 'fight') {
    if (b.raid) wakeAll(g);
    else {
      signal.phase = 'open';
      g.ctx.emit({ type: 'rescue.opened' });
    }
  }
  // One fight right after the other would leave no time to mend anything.
  if (signal?.phase === 'calls' && b.raid) signal.calm = nowOf(g) + Math.round(g.cfg.rescue.restHours * hourTicks(g.config));
  if (signal?.phase === 'open') {
    // In the dark the machine does not stop for it: it jumps on when it would be run over.
    if (hullGap2(b, bunkerBox(g.cfg, signal)) <= g.cfg.land.clearance ** 2) climb(g, comeOut(g, signal, d.box.y * d.width + d.box.x));
    else letOut(g, signal);
  }
  if (b.rescue.comes >= 0) comeAboard(g);
}

/** One of them has been hurt: the others wait no longer. */
function wakeAll(g: Battle): void {
  const { monsters, raid, records } = g.b;
  const asleep = monsters.filter((m) => m.wake > g.tick + 1);
  if (asleep.length === 0 || !raid) return;
  if (monsters.length < (records[raid.index]?.count ?? 0) || monsters.some((m) => m.hp < monsterDef(g.cfg, m).hp || m.heat > 0)) for (const m of asleep) m.wake = g.tick + 1;
}

// ------------------------------------------------------------------------------------------------
// Coming aboard
// ------------------------------------------------------------------------------------------------

/** The otter comes out once the machine stands with time enough before the dark: at its door, or if the machine is far off, from that side. */
function letOut(g: Battle, signal: Signal): void {
  const { b, cfg, d } = g;
  const sky = skyAt(g.config, nowOf(g));
  if (b.raid || !stands(g) || sky.dark || sky.toDark <= cfg.rescue.boardHours * hourTicks(g.config)) return;
  const door = doorOf(cfg, signal);
  const field = wayField(g);
  let from = { tile: -1, off: Infinity };
  for (let t = 0; t < d.outWalk.length; t++) {
    if (d.outWalk[t] !== 1 || d.deck[t] === 1) continue;
    const { x, y } = groundOf(g, t);
    const off = (x - door.x) ** 2 + (y - door.y) ** 2;
    if (off < from.off && inDigReach(g, t) && leads(field, t)) from = { tile: t, off };
  }
  if (from.tile < 0) return;
  comeOut(g, signal, from.tile);
}

/** Whoever called is one of the crew from now on, and stands on this tile. */
function comeOut(g: Battle, { x, y }: Signal, tile: TileIndex): Otter {
  const { b, cfg, d } = g;
  const who = drawRescued(g.ctx.rng(WHO), g.ctx.rng(LOOKS), b.otters, cfg.rescue.otter);
  const o = newOtter(cfg, b.nextId++, who.name, { x: tile % d.width, y: Math.floor(tile / d.width) }, startSkills(cfg, b.otters.length));
  become(cfg, o, who, who.trade);
  o.mood = cfg.rescue.otter.mood;
  b.otters.push(o);
  b.rescue.signal = null;
  b.rescue.empty.push({ x, y });
  b.rescue.comes = o.id;
  return o;
}

/**
 * It goes inside before it does anything else, over open parts of the deck as well; where nothing lets it in, it climbs
 * over the wall. It is never left outside.
 */
function comeAboard(g: Battle): void {
  const { b, d } = g;
  const o = b.otters.find((x) => x.id === b.rescue.comes) as Otter;
  if (d.inside[at(g, o)] === 1) {
    b.rescue.comes = -1;
    b.rescue.joined = { otter: o.id, tick: nowOf(g) };
    g.ctx.emit({ type: 'rescue.joined', otter: o.id });
    return;
  }
  // On the open deck a raid tells it where to go, as it tells everybody.
  if (o.down || o.cost > 0 || (b.raid && !isOutside(g, o)) || g.tick % g.cfg.otter.thinkTicks !== 0) return;
  o.lookAt = g.tick + 2 * g.cfg.otter.thinkTicks;
  const home = homeSpot(g, o);
  if (home >= 0) {
    o.post = home;
    return;
  }
  // To the wall first, if it can get there.
  const foot = [...new Set(d.outerPlaces.filter((p) => d.outer[p.wall] === 1).map((p) => p.tile))];
  o.post = foot.includes(at(g, o)) ? -1 : nearest(g, o, foot);
  if (o.post < 0) climb(g, o);
}

/** Over the wall, onto the nearest floor behind it. */
function climb(g: Battle, o: Otter): void {
  const { d } = g;
  const others = claimed(g, o);
  let to = { tile: -1, off: Infinity };
  eachDeckTile(d, (t) => {
    if (d.inside[t] !== 1 || d.outer[t] === 1 || !otterFloor(g, t, 'ordered')) return;
    // Any floor will do in need, but a free one is better.
    const off = (others.has(t) || (d.standing[t] as number) >= 0 ? 1e6 : 0) + ((t % d.width) - o.x) ** 2 + (Math.floor(t / d.width) - o.y) ** 2;
    if (off < to.off) to = { tile: t, off };
  });
  if (to.tile < 0) return;
  o.x = to.tile % d.width;
  o.y = Math.floor(to.tile / d.width);
  o.post = -1;
  o.lookAt = g.tick;
  halt(o);
}
