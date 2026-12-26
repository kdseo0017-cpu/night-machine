/** Plays one raid to its end, in the arena or in a world of the whole game, and tells what came of it. */
import type { BattleConfig } from '../../src/config';
import type { Sim, World } from '../../src/core/types';
import { shellForce } from '../../src/sim/battle/guns';
import { getsThrough, shellNow } from '../../src/sim/battle/heat';
import { turretDraw } from '../../src/sim/battle/power';
import type { Monster } from '../../src/sim/battle/types';
import type { GameCommand, GameEvent } from '../../src/sim/types';

/** What the turrets of one kind, or the otters' guns, did. */
export interface Arm {
  /** How many stood at the alarm. */
  count: number;
  kills: number;
  /** Health taken; what a hit would have taken beyond the last bit does not count. */
  damage: number;
  /** Of the damage of others, the part that only got through because fire had softened the shell. Counted for the flames. */
  opened: number;
  /** Turret-seconds with a target, and those of them with power. */
  asked: number;
  on: number;
  lost: number;
}

export interface RaidResult {
  held: boolean;
  /** Seconds from the alarm to the last kill, or to the end of the run. */
  seconds: number;
  monsters: number;
  killed: number;
  walls: number;
  turrets: number;
  downed: number;
  /** Seconds from the alarm to the lever and to the first strike at a wall; -1 = never. */
  lever: number;
  contact: number;
  /** Monsters that got in through a hole. */
  entered: number;
  arms: Record<string, Arm>;
  /** A fault of the game, or a raid without an end. */
  fault: string;
}

/** No raid lasts longer; one that does is reported as a fault. */
const MOST_SECONDS = 900;

const fresh = (count: number): Arm => ({ count, kills: 0, damage: 0, opened: 0, asked: 0, on: 0, lost: 0 });

/**
 * From a world with a raid on, or one in which `first` starts one, until no monster is left or nobody stands. `act` gives
 * further orders; without it the lever goes down `lever` seconds after the alarm and nothing else is done.
 */
export function playRaid(sim: Sim, world: World, lever: number, first: readonly GameCommand[] = [], act?: (world: World, events: readonly GameEvent[]) => GameCommand[]): RaidResult {
  const { config } = sim;
  const { tickRate } = config;
  const cfg: BattleConfig = config.battle;
  const b = world.state.battle;
  if (!b) throw new Error('no battle');
  const { map } = world.state;
  const arms: Record<string, Arm> = {};
  const arm = (id: string): Arm => (arms[id] ??= fresh(0));
  const inside = new Set<number>();
  let fault = '';
  let events: readonly GameEvent[] = [];
  const step = (commands: readonly GameCommand[]): void => {
    const before = new Map<number, { hp: number; m: Monster }>(b.monsters.map((m) => [m.id, { hp: m.hp, m }]));
    const landing = b.shells.filter((s) => s.land <= world.clock.tick);
    const shells = new Map(b.monsters.map((m) => [m.id, m.def]));
    const out = sim.step(world, commands);
    events = out.events;
    // An otter that monsters stand around cannot be called away: the game says no, as it does to a player.
    const wrong = out.rejected.filter((r) => r.command.type !== 'otter.move');
    if (wrong.length > 0) fault ||= `rejected: ${wrong.map((r) => `${r.command.type} ${r.reason}`).join(', ')}`;
    credit(before, landing, shells);
    for (const [key, aim] of Object.entries(b.aiming)) {
      const kind = arm(map.mount[key]?.def ?? '');
      kind.asked += 1 / tickRate;
      if (aim.onSince >= 0) kind.on += 1 / tickRate;
    }
    for (const m of b.monsters) if (m.inside) inside.add(m.id);
    for (const e of events) {
      if (e.type === 'structure.wrecked' && e.mount !== '') arm(e.mount).lost++;
      else if (e.type === 'raid.stuck') fault ||= `stuck with ${e.monsters.length} monsters left`;
    }
  };
  /** Shares out what each monster has lost in this tick among what touched it, by what each would have taken alone. */
  const credit = (before: ReadonlyMap<number, { hp: number; m: Monster }>, landing: readonly { weapon: string; x: number; y: number }[], defs: ReadonlyMap<number, string>): void => {
    const left = new Map(b.monsters.map((m) => [m.id, m.hp]));
    const touched = new Map<number, { id: string; force: number; cold: number }[]>();
    const touch = (m: Monster, id: string, spot?: { x: number; y: number }): void => {
      const weapon = cfg.weapons[id];
      const shell = cfg.monsters[defs.get(m.id) ?? '']?.shell ?? 0;
      if (!weapon) return;
      const penetration = spot ? shellForce(weapon, spot, m) : weapon.penetration;
      const list = touched.get(m.id) ?? [];
      // A monster is the same object before and after the tick; its heat has hardly changed in it.
      list.push({ id, force: weapon.damage * getsThrough(cfg, shellNow(cfg, m), penetration), cold: weapon.damage * getsThrough(cfg, shell, penetration) });
      touched.set(m.id, list);
    };
    for (const e of events) if (e.type === 'shot' && e.hit) {
      const m = before.get(e.target)?.m;
      if (m) touch(m, e.weapon);
    }
    for (const s of landing) {
      const blast = cfg.weapons[s.weapon]?.blast ?? 0;
      const at = events.find((e) => e.type === 'shell.landed' && e.x === s.x && e.y === s.y);
      if (at) for (const { m } of before.values()) if (Math.abs(m.x - s.x) <= blast && Math.abs(m.y - s.y) <= blast) touch(m, s.weapon, s);
    }
    const { burns } = cfg.heat;
    const dead = new Map(events.flatMap((e) => (e.type === 'monster.died' ? [[e.id, e.weapon] as const] : [])));
    for (const [id, { hp, m }] of before) {
      const lost = hp - Math.max(0, left.get(id) ?? 0);
      if (lost <= 0 || (!left.has(id) && !dead.has(id))) continue;
      const list = touched.get(id) ?? [];
      const hits = list.reduce((n, x) => n + x.force, 0);
      // What no hit explains is the fire.
      const fire = Math.min(lost, Math.max(0, hits === 0 ? lost : m.heat >= burns.from ? burns.damage / tickRate : 0));
      if (fire > 0) arm(burns.weapon).damage += fire;
      for (const x of list) {
        const part = ((lost - fire) * x.force) / hits;
        arm(x.id).damage += part;
        if (x.force > x.cold) arm(burns.weapon).opened += part * (1 - x.cold / x.force);
      }
      const killer = dead.get(id);
      if (killer) arm(killer).kills++;
    }
  };

  if (first.length > 0) step(first);
  const index = b.records.length - 1;
  const r = b.records[index];
  if (!r || !b.raid) throw new Error(fault || 'no raid is on');
  for (const mount of Object.values(map.mount)) if (!mount.wrecked) arm(mount.def).count++;
  arm(cfg.otter.weapon).count = b.otters.filter((o) => !o.down).length;
  const monsters = r.count;
  while (b.raid && !world.over) {
    if (world.clock.tick - r.alarmTick > MOST_SECONDS * tickRate) {
      fault ||= `not over after ${MOST_SECONDS} s`;
      break;
    }
    const wait = world.clock.tick - r.alarmTick;
    step(act ? act(world, events) : !b.leverDown && wait >= lever * tickRate ? [{ type: 'lever.set', down: true }] : []);
  }
  const at = (tick: number): number => (tick < 0 ? -1 : (tick - r.alarmTick) / tickRate);
  return {
    held: !world.over && fault === '',
    seconds: (world.clock.tick - r.alarmTick) / tickRate,
    monsters,
    killed: Object.values(r.kills).reduce((n, k) => n + k, 0),
    walls: r.wallsWrecked,
    turrets: r.turretsWrecked,
    downed: r.downed.length,
    lever: at(r.leverTick),
    contact: at(r.contactTick),
    entered: inside.size,
    arms,
    fault,
  };
}

/** Full draw of the turrets of a list. */
export function drawOf(sim: Sim, counts: Record<string, number>): number {
  return Object.entries(counts).reduce((n, [def, k]) => {
    const { standby, firing } = turretDraw(sim.config, def);
    return n + k * (standby + firing);
  }, 0);
}
