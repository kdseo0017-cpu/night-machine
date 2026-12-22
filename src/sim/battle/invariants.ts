/**
 * Battle invariants: what must hold after every tick, whatever the player does. Written straight from the rules
 * and the state, without the derived data, so that they catch mistakes there too. One message per broken rule.
 */
import type { GameConfig } from '../../config';
import type { World } from '../../core/types';
import type { TileIndex } from '../map/types';
import type { GameEvent, TurretPower } from '../types';
import { crowdTiles, footprint, isOuterTile, objectDef } from './derive';
import type { BattleState, Stride, TurretAim } from './types';

export function checkBattle(world: World, config: GameConfig): string[] {
  const { state } = world;
  const b = state.battle;
  if (!b) return [];
  const out: string[] = [];
  const { map } = state;
  const cfg = config.battle;
  const width = map.width;
  const tileOf = (s: Stride): TileIndex => s.y * width + s.x;
  const closed = new Set<TileIndex>();
  for (const key of Object.keys(map.base)) {
    const base = map.base[key];
    if (base && !base.wrecked && (config.buildings[base.def]?.blocksMove || (base.door && !base.door.open))) closed.add(Number(key));
  }
  const furniture = new Map<TileIndex, number>();
  for (const o of b.objects) {
    const def = objectDef(cfg, o);
    for (const t of footprint(def, o.tile, o.turned, width)) {
      if (furniture.has(t)) out.push(`objects ${furniture.get(t)} and ${o.id} share tile ${t}`);
      furniture.set(t, o.id);
      if (map.base[String(t)] || isOuterTile(b, width, t)) out.push(`object ${o.id} stands on a wall tile ${t}`);
      if (def.blocksMove) closed.add(t);
    }
  }
  const rock = (t: TileIndex): boolean => cfg.terrain[b.terrain[String(t)] ?? '']?.blocksMove === true;

  // Monsters: one standing per tile, always on ground.
  const standing = new Map<TileIndex, number>();
  const byId = new Map(b.monsters.map((m) => [m.id, m]));
  if (byId.size !== b.monsters.length) out.push('two monsters share an id');
  for (const m of b.monsters) {
    const t = tileOf(m);
    if (closed.has(t) || rock(t)) out.push(`monster ${m.id} is inside a wall, rock or furniture at ${t}`);
    if (!(m.hp > 0)) out.push(`monster ${m.id} lives with ${m.hp} health`);
    const holds = m.role === 'toCrowd' ? m.crowdTile : m.role === 'strike' || m.role === 'push' || m.role === 'otter' ? t : -1;
    if (holds >= 0) {
      if (standing.has(holds)) out.push(`monsters ${standing.get(holds)} and ${m.id} stand on tile ${holds}`);
      standing.set(holds, m.id);
    }
    const inPlace = m.role === 'strike' || m.role === 'stepUp' || m.role === 'push' || m.role === 'toCrowd';
    if (inPlace !== (m.place !== '')) out.push(`monster ${m.id} is ${m.role} with place '${m.place}'`);
    if (m.role === 'otter' && b.otters.find((o) => o.id === m.target)?.down !== false) out.push(`monster ${m.id} strikes an otter that is down`);
  }

  // Strike places: one striker, facing an intact wall straight on, with a crowd that fits behind it.
  const placeIds = new Set<string>();
  const crowdMax = 1 + cfg.push.rows.reduce((sum, n) => sum + n, 0);
  for (const p of b.places) {
    if (placeIds.has(p.id)) out.push(`strike place ${p.id} is held twice`);
    placeIds.add(p.id);
    if (Math.abs(p.tile - p.wall) !== 1 && Math.abs(p.tile - p.wall) !== width) out.push(`strike place ${p.id} is not face to face`);
    if (!closed.has(p.wall) || !map.base[String(p.wall)]) out.push(`strike place ${p.id} has no wall or door to strike`);
    const striker = byId.get(p.striker);
    if (!striker || striker.place !== p.id || (striker.role !== 'strike' && striker.role !== 'stepUp')) out.push(`strike place ${p.id} has no striker`);
    if (striker?.role === 'strike' && tileOf(striker) !== p.tile) out.push(`the striker of ${p.id} stands elsewhere`);
    const fan = crowdTiles(cfg.push.rows, p.tile, p.wall, width, () => true);
    for (const id of p.pushers) {
      const m = byId.get(id);
      if (!m || m.place !== p.id || (m.role !== 'push' && m.role !== 'toCrowd')) out.push(`${p.id} counts ${id} as a pusher`);
      else if (m.role === 'push' && !fan.includes(tileOf(m))) out.push(`pusher ${id} stands outside the crowd of ${p.id}`);
    }
    const crowd = 1 + p.pushers.length;
    if (crowd > crowdMax) out.push(`a crowd of ${crowd} at ${p.id}`);
  }

  // Power, materials, lever. The turrets together never get more than the generator gives, unless standing by alone
  // takes more; then none of them fires.
  const given = generatorOutput(b, config);
  const standby = Object.values(map.mount).reduce((sum, m) => sum + (m.wrecked ? 0 : (cfg.weapons[m.def]?.draw ?? 0) * cfg.power.standbyShare), 0);
  let firing = 0;
  for (const key of Object.keys(b.aiming)) {
    const aim = b.aiming[key] as TurretAim;
    const mount = map.mount[key];
    const weapon = mount && !mount.wrecked ? cfg.weapons[mount.def] : undefined;
    if (!weapon) {
      out.push(`tile ${key} aims without a working turret`);
      continue;
    }
    if (!state.combat) out.push(`turret ${key} aims outside combat`);
    if (!(aim.reload >= 1 && aim.reload <= weapon.shotSeconds * config.tickRate + 1)) out.push(`turret ${key} has ${aim.reload} ticks to its shot`);
    if (aim.onSince >= world.clock.tick) out.push(`turret ${key} is switched on in the future`);
    if (aim.onSince >= 0) firing += weapon.draw * (1 - cfg.power.standbyShare);
  }
  if (firing > 0 && standby + firing > given + 1e-6) out.push(`turrets get ${standby + firing} of ${given}`);
  if (b.powerLevel < 0 || b.powerLevel > cfg.power.maxLevel) out.push(`generator level ${b.powerLevel}`);
  if (!Number.isInteger(b.materials) || b.materials < 0) out.push(`materials ${b.materials}`);
  if (state.combat !== (b.leverDown && b.raid !== null)) out.push(`combat is ${state.combat} with the lever ${b.leverDown ? 'down' : 'up'}`);
  if (!b.raid && b.monsters.length > 0) out.push('monsters without a raid');

  // Work only with the lever up.
  for (const j of b.jobs) {
    const o = b.otters.find((x) => x.id === j.otter);
    if (j.otter >= 0 && o?.job !== j.id) out.push(`job ${j.id} and its otter disagree`);
    if (j.otter >= 0 && b.leverDown) out.push(`job ${j.id} is worked with the lever down`);
    if (j.paid < 0 || j.done > j.needed) out.push(`job ${j.id} is out of range`);
  }
  for (const key of Object.keys(b.damage)) {
    const base = map.base[key];
    const hp = base ? (cfg.structures[base.def]?.hp ?? 0) : 0;
    const taken = b.damage[key] as number;
    if (!base || base.wrecked || !(taken > 0) || taken >= hp) out.push(`tile ${key} carries ${taken} damage`);
  }

  // A door that stands open is about to close.
  for (const key of Object.keys(map.base)) {
    const base = map.base[key];
    if (base?.door && !base.wrecked && base.door.open !== key in b.doors) out.push(`door ${key} is ${base.door.open ? 'open for good' : 'closing while closed'}`);
  }

  // Otters stay on the deck and never lose more than their health.
  for (const o of b.otters) {
    const x = o.x - b.deck.x;
    const y = o.y - b.deck.y;
    if (x < 0 || y < 0 || x >= b.deck.size || y >= b.deck.size) out.push(`otter ${o.id} is off the machine`);
    if (!(o.hp >= 0 && o.hp <= cfg.otter.hp) || o.down !== (o.hp === 0)) out.push(`otter ${o.id} has ${o.hp} health, down ${o.down}`);
    if (o.job >= 0 && !b.jobs.some((j) => j.id === o.job && j.otter === o.id)) out.push(`otter ${o.id} works on nothing`);
    if (o.job >= 0 && o.outfit !== 'work') out.push(`otter ${o.id} works in combat gear`);
    const under = b.objects.find((x) => x.id === furniture.get(tileOf(o)));
    if (under && objectDef(cfg, under).blocksMove && !objectDef(cfg, under).bed) out.push(`otter ${o.id} is inside furniture`);
  }
  if (b.otters.every((o) => o.down) && !world.over) out.push('all otters are down and the battle goes on');
  return out;
}

function generatorOutput(b: BattleState, config: GameConfig): number {
  return config.battle.power.output + b.powerLevel * config.battle.power.perLevel;
}

/**
 * What a tick did with the power, from its events: only a turret that is on fires, and none is freshly switched on
 * while one with a target nearer the walls stays off although its power was there when its turn came.
 */
export function checkPower(events: readonly GameEvent[], world: World, config: GameConfig): string[] {
  const b = world.state.battle;
  if (!b) return [];
  const { mount } = world.state.map;
  const { weapons, power, otter } = config.battle;
  const out: string[] = [];
  const draw = (tile: TileIndex): number => weapons[mount[String(tile)]?.def ?? '']?.draw ?? 0;
  for (const e of events) {
    const shooter = e.type === 'shot' && e.weapon !== otter.weapon ? e.shooter : e.type === 'shell.fired' ? e.tile : -1;
    if (shooter >= 0 && (b.aiming[String(shooter)]?.onSince ?? 0) < 0) out.push(`turret ${shooter} fired without power`);
    if (e.type !== 'turrets.power') continue;
    const standby = Object.keys(mount).reduce((sum, key) => sum + (mount[key]?.wrecked ? 0 : draw(Number(key)) * power.standbyShare), 0);
    const more = (p: TurretPower, q: TurretPower): boolean => p.away < q.away || (p.away === q.away && p.tile < q.tile);
    const need = (list: TurretPower[]): number => list.reduce((sum, x) => sum + draw(x.tile) * (1 - power.standbyShare), 0);
    for (const off of e.turrets.filter((x) => x.power === 'off')) {
      if (!e.turrets.some((x) => x.power === 'fresh' && more(off, x))) continue;
      const before = e.turrets.filter((x) => x.power === 'held' || (x.power !== 'off' && more(x, off)));
      if (standby + need(before) + need([off]) <= generatorOutput(b, config) + 1e-6) out.push(`turret ${off.tile} was passed over`);
    }
  }
  return out;
}

export interface BattleMark {
  leverDown: boolean;
  raid: boolean;
  /** Work done on each repair of a wreck, by job id. */
  repairs: Record<string, number>;
  damage: Record<string, number>;
  wrecks: string[];
  mountWrecks: string[];
  buildings: string;
  powerLevel: number;
}

/** What the next tick is compared with (`checkBattleStep`). */
export function markBattle(b: BattleState, world: World): BattleMark {
  const { base, mount } = world.state.map;
  const wrecks = Object.keys(base).filter((k) => base[k]?.wrecked);
  return {
    leverDown: b.leverDown,
    raid: b.raid !== null,
    repairs: Object.fromEntries(b.jobs.filter((j) => j.kind === 'repair' && j.needed > 0).map((j) => [String(j.id), j.done])),
    damage: { ...b.damage },
    wrecks,
    mountWrecks: Object.keys(mount).filter((k) => mount[k]?.wrecked),
    powerLevel: b.powerLevel,
    buildings: JSON.stringify([Object.keys(base), Object.keys(mount), b.objects.map((o) => [o.id, o.tile, o.turned])]),
  };
}

/** Damage of one strike on a wall: never more than the decided most a crowd can add. */
export function checkStrikes(events: readonly GameEvent[], config: GameConfig): string[] {
  const { monsters, push } = config.battle;
  const most = Math.max(...Object.values(monsters).map((m) => m.wallDamage)) * push.cap;
  return events.flatMap((e) => (e.type === 'wall.struck' && !(e.damage > 0 && e.damage <= most + 1e-9) ? [`a strike of ${e.damage} on tile ${e.tile}`] : []));
}

/**
 * In a tick that starts and ends in a raid, repairs go no faster than one otter's decided speed. In one that starts
 * and ends with the lever down, nothing is repaired, built, moved or upgraded.
 */
export function checkBattleStep(before: BattleMark, world: World, config: GameConfig): string[] {
  const b = world.state.battle;
  if (!b) return [];
  const after = markBattle(b, world);
  const out: string[] = [];
  if (before.raid && after.raid) {
    const { monsters, raids, work } = config.battle;
    const blow = monsters[raids[0]?.monster ?? ''];
    const most = blow ? (work.repairRatio * blow.wallDamage) / blow.strikeSeconds / config.tickRate + 1e-9 : 0;
    for (const key of Object.keys(before.damage)) {
      if (world.state.map.base[key]?.wrecked !== false) continue;
      const mended = (before.damage[key] as number) - (after.damage[key] ?? 0);
      if (mended > most) out.push(`tile ${key} got ${mended} health back in one tick of a raid`);
    }
    for (const id of Object.keys(after.repairs)) {
      const done = (after.repairs[id] as number) - (before.repairs[id] ?? 0);
      if (done > 1) out.push(`repair ${id} went ${done} ticks ahead in one tick of a raid`);
    }
  }
  if (!before.leverDown || !b.leverDown) return out;
  for (const key of Object.keys(before.damage)) {
    const wrecked = world.state.map.base[key]?.wrecked === true;
    if (!wrecked && (after.damage[key] ?? 0) < (before.damage[key] as number)) out.push(`tile ${key} was repaired in combat`);
  }
  for (const key of before.wrecks) if (!after.wrecks.includes(key)) out.push(`wreck ${key} was fixed in combat`);
  for (const key of before.mountWrecks) if (!after.mountWrecks.includes(key)) out.push(`turret ${key} was fixed in combat`);
  if (after.buildings !== before.buildings) out.push('something was built or moved in combat');
  if (after.powerLevel !== before.powerLevel) out.push('the generator was upgraded in combat');
  return out;
}

