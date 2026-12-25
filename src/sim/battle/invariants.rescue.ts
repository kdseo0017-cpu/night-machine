/** Invariants of the rescue (docs/design/raids-screen.md, 6): from the rules and the state alone, as in ./invariants.ts. */
import type { GameConfig } from '../../config';
import type { World } from '../../core/types';
import { bunkerBox, bunkersOf, guardBox, hullGap2, inBox } from './bunker';
import { calendarTick, hourTicks, skyAt } from './calendar';
import { isInside } from './derive';
import { fieldOfSquare, inField, standingAt, tileOfGround } from './terrain';
import { awaitsFuel } from './travel';

/** What must hold after every tick; `called` = somebody has begun to call in this one. */
export function checkRescue(world: World, config: GameConfig, called = false): string[] {
  const b = world.state.battle;
  if (!b) return [];
  const cfg = config.battle;
  const { signal, next, comes, joined } = b.rescue;
  const out: string[] = [];
  if (b.otters.length > Math.max(cfg.start.otters.length, cfg.rescue.crewMost)) out.push(`${b.otters.length} otters in the crew`);
  if ((next >= 0 ? 1 : 0) + (signal ? 1 : 0) + (comes >= 0 ? 1 : 0) + (joined ? 1 : 0) > 1) out.push(`the rescue is at two points at once: ${JSON.stringify(b.rescue)}`);
  for (const id of [comes, joined?.otter ?? -1]) if (id >= 0 && !b.otters.some((o) => o.id === id)) out.push(`otter ${id} was rescued and is not there`);
  // The fight at the bunker is the raid that is on, and no other.
  if ((signal?.phase === 'fight') !== (b.raid?.rescue === true)) out.push(`the bunker is at ${signal?.phase} and the raid ${b.raid ? (b.raid.rescue ? 'the one there' : 'an ordinary one') : 'over'}`);
  if (b.raid && b.records[b.raid.index]?.rescue !== b.raid.rescue) out.push('the raid and its record are not of one kind');
  if (!signal) return out;
  if ((signal.phase === 'calls') !== signal.guards.length > 0) out.push(`${signal.guards.length} monsters around a bunker at ${signal.phase}`);
  const all = guardBox(cfg, signal);
  for (const m of signal.guards) if (!inBox(all, m.x, m.y) || bunkersOf(b).some((at) => inBox(bunkerBox(cfg, at), m.x, m.y))) out.push(`a monster of the bunker stands at ${m.x}, ${m.y}`);
  // The machine keeps its distance.
  if (signal.phase === 'calls' && hullGap2(b, all) < Math.min(cfg.rescue.guards.near, cfg.rescue.bunker.from - cfg.rescue.guards.around) ** 2) out.push(`the machine is ${Math.sqrt(hullGap2(b, all))} tiles from monsters that wait`);
  if (!called) return out;
  // Where it stands nothing else is.
  const { width, height } = world.state.map;
  const { square } = cfg.land.fields;
  const box = bunkerBox(cfg, signal);
  for (let y = box.y; y < box.y + box.h; y++) {
    for (let x = box.x; x < box.x + box.w; x++) {
      const tile = tileOfGround(b, `${x},${y}`, width, height);
      const f = fieldOfSquare(cfg, world.meta.seed, Math.floor(x / square), Math.floor(y / square));
      if (tile < 0 || standingAt(cfg, world.meta.seed, b, tile, width) !== '' || (f && inField(f, x, y))) out.push(`the bunker lies on something at ${x}, ${y}`);
    }
  }
  return out;
}

/** The otter always arrives: feed it every world in turn. It complains when the door or the way aboard takes longer than `limit` seconds. */
export class RescueWatch {
  private since = -1;

  constructor(
    private readonly config: GameConfig,
    private readonly limit = 60,
  ) {}

  check(world: World): string[] {
    const b = world.state.battle;
    if (!b) return [];
    const { signal, comes } = b.rescue;
    const sky = skyAt(this.config, calendarTick(b, world.clock));
    const { travel, raid } = b;
    // It may come out: the machine stands in the light, and no raid is on.
    const may = travel.phase === 'anchored' && !travel.leaving && !awaitsFuel(travel) && !raid && !sky.dark && sky.toDark > (this.config.battle.rescue.boardHours + 0.1) * hourTicks(this.config);
    const o = b.otters.find((x) => x.id === comes);
    // One that is down waits for the others, and in a raid monsters may stand in the way.
    const waits = o ? !o.down && !raid : signal?.phase === 'open' && may;
    const outside = o && !isInside(b, world.state.map.width, o.y * world.state.map.width + o.x);
    if (!waits || (o && !outside)) this.since = -1;
    else if (this.since < 0) this.since = world.clock.tick;
    else if (world.clock.tick - this.since > this.limit * this.config.tickRate) return [o ? `otter ${comes} has not got aboard for ${this.limit} s` : `the bunker is open and nobody has come out for ${this.limit} s`];
    return [];
  }
}
