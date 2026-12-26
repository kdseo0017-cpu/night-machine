/**
 * Battle invariants: what must hold after every tick, whatever the player does. Written straight from the rules
 * and the state, without the derived data, so that they catch mistakes there too. One message per broken rule.
 */
import type { BattleConfig, DeckObjectDef, GameConfig } from '../../config';
import type { World } from '../../core/types';
import type { TileIndex } from '../map/types';
import type { GameEvent, TurretPower } from '../types';
import { eachBunkerTile } from './bunker';
import { inBounds, mountOn, spanOf } from '../map/tiles';
import { crowdTiles, enclosedBy, footprint, frontOf, isEdgeTile, isInside, isOuterTile, modulesOf, objectDef, onDeck } from './derive';
import { batchOf, inputsOf } from './devices';
import { supplied, trayRoom } from './goods';
import { shellNow } from './heat';
import { checkCrops, checkHospital, checkSkillStep, checkSkills, markSkills, type SkillMark } from './invariants.skills';
import { ammoUsed, checkAmmo, checkAmmoStep, markAmmo, type AmmoMark } from './invariants.ammo';
import { RescueWatch, checkRescue } from './invariants.rescue';
import { calendarTick, dutyOf, takesWork } from './calendar';
import type { Board } from './battle';
import { noPlaceFor } from './clearing';
import { jobOpen } from './jobs';
import { flood, jobTiles } from './placement';
import { sideOf } from './raid';
import { opens } from './research';
import { inMagazines } from './rounds';
import { crush, eachTooNear, fieldKey, fieldOfSquare, groundKey, leftInField, nothingKnown, standingAt, tileOfGround, type Known } from './terrain';
import { moduleCap, outputOf, tierOf } from './tier';
import { anchorMoves, awaitsFuel, isBound } from './travel';
import { FAR, canGoOut, reachOf } from './ways';
import { checkDefence, checkDefenceStep, markDefence, type DefenceMark } from './defenceRules';
import type { BattleState, DeckObject, Goods, Job, Place, Repair, Shell, Stride, Fire, TurretAim, Otter } from './types';

/**
 * `ticked` = right after a step. After an order without a tick the crew has not looked round yet for what else is broken.
 * `known` = what these checks have worked out about the ground so far. Whoever asks again and again about one game hands
 * in the same one (`StuckWatch.known`), and never that of the game itself.
 */
export function checkBattle(world: World, config: GameConfig, ticked = true, known: Known = nothingKnown()): string[] {
  const { state } = world;
  const b = state.battle;
  if (!b) return [];
  const out = [...checkSkills(world, config), ...checkCrops(world, config), ...checkHospital(world, config)];
  out.push(...checkRescue(world, config), ...checkAmmo(world, config));
  const { map } = state;
  const cfg = config.battle;
  const width = map.width;
  const tileOf = (s: Stride): TileIndex => s.y * width + s.x;
  const closed = new Set<TileIndex>();
  // Taken out once: to look every tile up again by its name takes longer than all that is asked of it.
  const walls = Object.entries(map.base);
  for (const [key, base] of walls) if (!base.wrecked && (config.buildings[base.def]?.blocksMove || (base.door && !base.door.open))) closed.add(Number(key));
  const furniture = new Map<TileIndex, number>();
  for (const o of b.objects) {
    const def = objectDef(cfg, o);
    for (const t of footprint(def, o.tile, o.turned, width)) {
      if (furniture.has(t)) out.push(`objects ${furniture.get(t)} and ${o.id} share tile ${t}`);
      furniture.set(t, o.id);
      if (map.base[String(t)] || !isFloor(b, width, t)) out.push(`object ${o.id} stands on a wall tile ${t}`);
      if (def.blocksMove) closed.add(t);
    }
  }
  // The place before a machine is free floor, and its own; nothing is planned there either.
  const before = new Map<TileIndex, number>();
  for (const o of b.objects) {
    const front = frontOf(objectDef(cfg, o), o, width)?.tile;
    if (front === undefined) {
      if (o.flipped) out.push(`object ${o.id} has no front and is flipped`);
      continue;
    }
    if (before.has(front)) out.push(`machines ${before.get(front)} and ${o.id} share the place ${front}`);
    before.set(front, o.id);
    if (furniture.has(front) || map.base[String(front)] || b.crops[String(front)] || !isFloor(b, width, front)) out.push(`something stands before machine ${o.id}`);
    // Only what waits until it has left is planned there (checkPlans).
    const leaves = b.jobs.some((j) => j.layer === 'object' && ((j.kind === 'move' && j.from === o.id) || (j.kind === 'demolish' && j.tile === o.tile)));
    if (!leaves && b.jobs.some((j) => (j.layer === 'object' ? footprint(cfg.objects[j.def] as DeckObjectDef, j.tile, j.turned, width).includes(front) && j.from !== o.id : j.layer !== 'deck' && j.tile === front))) out.push(`something is planned before machine ${o.id}`);
    const worker = b.otters.find((x) => x.device === o.id && x.since >= 0 && x.cost === 0 && !x.haul);
    if (worker && tileOf(worker) !== front) out.push(`otter ${worker.id} works at machine ${o.id}, but not before its front`);
  }
  const bunkers = new Set<TileIndex>();
  eachBunkerTile(cfg, b, width, map.height, (t) => bunkers.add(t));
  const rock = (t: TileIndex): boolean => bunkers.has(t) || cfg.terrain[standingAt(cfg, world.meta.seed, b, t, width, known)]?.blocksMove === true;
  for (const t of bunkers) if (onDeck(b, width, t)) out.push(`a bunker stands at ${t}, under the machine`);

  // Nobody is on ground that the deck closes in all around.
  const enclosed = new Set(enclosedBy(b, width));
  const shutOut = (who: Stride): boolean => enclosed.has(tileOf(who)) || (who.cost > 0 && enclosed.has(who.toY * width + who.toX));
  for (const o of b.otters) if (shutOut(o)) out.push(`otter ${o.id} is on ground that is closed in at ${tileOf(o)}`);
  for (const m of b.monsters) if (shutOut(m)) out.push(`monster ${m.id} is on ground that is closed in at ${tileOf(m)}`);

  // Monsters: one standing per tile, always on ground.
  const standing = new Map<TileIndex, number>();
  const byId = new Map(b.monsters.map((m) => [m.id, m]));
  if (byId.size !== b.monsters.length) out.push('two monsters share an id');
  for (const m of b.monsters) {
    const t = tileOf(m);
    if (closed.has(t) || rock(t)) out.push(`monster ${m.id} is inside a wall, rock or furniture at ${t}`);
    if (!(m.hp > 0)) out.push(`monster ${m.id} lives with ${m.hp} health`);
    if (!(m.heat >= 0 && m.heat <= cfg.heat.most)) out.push(`monster ${m.id} is ${m.heat} degrees hot`);
    const hard = shellNow(cfg, m);
    const whole = cfg.monsters[m.def]?.shell ?? 0;
    if (!(hard >= whole * (1 - cfg.heat.softens.by) - 1e-9 && hard <= whole)) out.push(`the shell of monster ${m.id} is ${hard} of ${whole}`);
    const holds = m.role === 'toCrowd' ? m.crowdTile : m.role === 'strike' || m.role === 'push' || m.role === 'otter' ? t : -1;
    if (holds >= 0) {
      if (standing.has(holds)) out.push(`monsters ${standing.get(holds)} and ${m.id} stand on tile ${holds}`);
      standing.set(holds, m.id);
    }
    const inPlace = m.role === 'strike' || m.role === 'stepUp' || m.role === 'push' || m.role === 'toCrowd';
    if (m.aim !== '' && m.aim !== '-' && (cfg.gate.window === 0 || inPlace)) out.push(`monster ${m.id} is ${m.role} and on its way to ${m.aim}`);
    if (inPlace !== (m.place !== '')) out.push(`monster ${m.id} is ${m.role} with place '${m.place}'`);
    if (m.role === 'otter' && !world.over && b.otters.find((o) => o.id === m.target)?.down !== false) out.push(`monster ${m.id} strikes an otter that is down`);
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

  // Power and lever. The turrets together never get more than the generator gives, and a stopped one gives nothing.
  const given = outputOf({ b, cfg });
  let firing = 0;
  if (b.loading && !b.raid) out.push('turrets reload without a raid');
  if (ticked && b.loading && !anchorMoves(b.travel)) out.push(`turrets reload apart from aiming while the machine is ${b.travel.phase}`);
  for (const [key, left] of Object.entries(b.loading ?? {})) if (!(left >= 1)) out.push(`turret ${key} has ${left} ticks to its shot`);
  if (ticked && b.travel.fueled && !awaitsFuel(b.travel)) out.push('the machine has fuel to go on, and does not wait');
  for (const key of Object.keys(b.aiming)) {
    const aim = b.aiming[key] as TurretAim;
    const mount = map.mount[key];
    const weapon = mount && !mount.wrecked ? cfg.weapons[mount.def] : undefined;
    if (!weapon) {
      out.push(`tile ${key} aims without a working turret`);
      continue;
    }
    if (!b.raid) out.push(`turret ${key} aims without a raid`);
    // An order given while the game is paused is felt in the next tick.
    if (ticked && anchorMoves(b.travel)) out.push(`turret ${key} aims while the anchor is ${b.travel.phase}`);
    if (!(aim.reload > 0 && aim.reload <= weapon.shotSeconds * config.tickRate + 1)) out.push(`turret ${key} has ${aim.reload} ticks to its shot`);
    if (aim.onSince >= world.clock.tick) out.push(`turret ${key} is switched on in the future`);
    if (aim.onSince >= 0) firing += weapon.draw;
  }
  // Orders by hand: only in a raid, for a turret that takes them, and for a monster that lives and is in its range.
  if (b.byHand) {
    if (!b.raid || Object.keys(b.byHand).length === 0) out.push('orders by hand outside a raid, or none at all');
    for (const [key, id] of Object.entries(b.byHand)) {
      const mount = map.mount[key];
      const weapon = mount && !mount.wrecked ? cfg.weapons[mount.def] : undefined;
      const m = b.monsters.find((x) => x.id === id);
      if (!weapon?.byHand) out.push(`tile ${key} is aimed by hand and cannot be`);
      else if (!m) out.push(`turret ${key} is sent to ${id}, which does not live`);
      else {
        const [x, y] = middle(config, mount?.def ?? '', Number(key), map.width);
        const far2 = (m.x - x) ** 2 + (m.y - y) ** 2;
        if (far2 > weapon.range ** 2 || far2 < weapon.minRange ** 2) out.push(`turret ${key} is sent to ${id} out of its range`);
      }
    }
  }
  // And at places: only for flame turrets, on the ground outside, and never beside an order at a monster.
  if (b.byPlace) {
    if (!b.raid || Object.keys(b.byPlace).length === 0) out.push('turrets pointed at places outside a raid, or none at all');
    for (const [key, place] of Object.entries(b.byPlace)) {
      const mount = map.mount[key];
      const weapon = mount && !mount.wrecked ? cfg.weapons[mount.def] : undefined;
      if (!weapon?.byHand || weapon.fire !== 'flame') out.push(`tile ${key} is pointed at a place and cannot be`);
      if (b.byHand?.[key] !== undefined) out.push(`turret ${key} is sent to a monster and pointed at a place`);
      if (!inBounds(map, place) || onDeck(b, map.width, place)) out.push(`turret ${key} is pointed at ${place}, which is no ground outside`);
    }
  }
  if (firing > given) out.push(`turrets get ${firing} of ${given}`);
  if (!b.raid && b.monsters.length > 0) out.push('monsters without a raid');

  // Work only with the lever up.
  for (const j of b.jobs) {
    const o = b.otters.find((x) => x.id === j.otter);
    if (j.otter >= 0 && o?.job !== j.id) out.push(`job ${j.id} and its otter disagree`);
    if (j.otter >= 0 && b.leverDown) out.push(`job ${j.id} is worked with the lever down`);
    if (j.done > j.needed) out.push(`job ${j.id} is out of range`);
  }
  out.push(...checkPlans(world, config));
  for (const key of Object.keys(b.damage)) {
    const base = map.base[key];
    const hp = base ? (cfg.structures[base.def]?.hp ?? 0) : 0;
    const taken = b.damage[key] as number;
    if (!base || base.wrecked || !(taken > 0) || taken >= hp) out.push(`tile ${key} carries ${taken} damage`);
  }

  // Nothing broken waits for a word while the lever is up, but for what the player has set aside.
  if (ticked && !b.leverDown && !world.over) {
    const planned = new Set(b.jobs.flatMap((j) => (j.layer === 'object' ? footprint(cfg.objects[j.def] as DeckObjectDef, j.tile, j.turned, width) : j.layer === 'mount' ? spanOf(map, config, j.def, j.tile) : [j.tile])));
    const fallen = (def: string, key: string): boolean => spanOf(map, config, def, Number(key)).some((t) => map.base[String(t)]?.wrecked);
    const waits = (key: string, part: Repair): boolean =>
      !(part === 'mount' ? spanOf(map, config, map.mount[key]?.def ?? '', Number(key)) : [Number(key)]).some((t) => planned.has(t)) && !b.spared.some((x) => x.tile === Number(key) && x.part === part);
    for (const key of Object.keys(b.damage)) if (waits(key, 'dents')) out.push(`nobody is to mend tile ${key}`);
    // A fallen door that nothing stands or is planned beside waits for the walls.
    const alone = (t: TileIndex): boolean => config.buildings[map.base[String(t)]?.def ?? '']?.blocksMove === false && [1, -1, width, -width].every((by) => !map.base[String(t + by)] && !b.jobs.some((j) => j.layer === 'base' && j.tile === t + by));
    if (b.rebuild) {
      for (const [key, base] of walls) if (base.wrecked && waits(key, 'base') && !alone(Number(key))) out.push(`nobody is to raise the wreck at ${key}`);
      // A turret waits for its walls.
      for (const [key, m] of Object.entries(map.mount)) if (m.wrecked && !fallen(m.def, key) && waits(key, 'mount')) out.push(`nobody is to raise the turret at ${key}`);
    }
  }

  out.push(...checkGoods(world, config), ...checkTravel(world, config), ...checkResearch(world, config), ...checkDefence(world, config));

  // A door that stands open is about to close.
  for (const [key, base] of walls) {
    if (base.door && !base.wrecked && base.door.open !== key in b.doors) out.push(`door ${key} is ${base.door.open ? 'open for good' : 'closing while closed'}`);
  }

  // Dug ground: what is left in a rock or vein is less than there was, and nothing dug out is marked.
  const mostThere = Math.max(...Object.values(cfg.terrain).map((x) => x.amount));
  for (const [key, n] of Object.entries(b.land.left)) {
    if (!Number.isInteger(n) || n < 0 || n >= mostThere) out.push(`${n} pieces are left in the ground at ${key}`);
  }
  if (b.travel.phase === 'anchored') {
    for (const key of Object.keys(b.land.heaps)) {
      const tile = tileOfGround(b, key, width, map.height);
      if (tile >= 0 && !onDeck(b, width, tile) && !enclosed.has(tile)) out.push(`the goods on the ground at ${key} are not there for the otters`);
    }
  }
  if (b.travel.phase === 'moving' && Object.keys(b.land.marked).length > 0) out.push('something is marked for digging while the machine drives');
  for (const key of Object.keys(b.land.marked)) if (onDeck(b, width, tileOfGround(b, key, width, map.height))) out.push(`the ground at ${key} is marked under the machine`);
  // No rock stands where the machine is or within its clearance: it has crushed them all.
  let near = false;
  eachTooNear(cfg, world.meta.seed, b, width, () => (near = true), known);
  if (near) for (const tile of crush(cfg, world.meta.seed, { ...b, land: { ...b.land, left: { ...b.land.left } } }, width)) out.push(`a rock stands at ${tile}, too near to the machine`);

  // The generator: a tier that there is, not more modules than it carries, one upgrade at a time and none beyond the last.
  const { tiers, fieldHolds } = cfg.growth;
  if (!tiers[b.tier - 1]) return [...out, `the generator is at tier ${b.tier}`];
  const upgrades = b.jobs.filter((j) => j.kind === 'upgrade').length;
  if (upgrades > (b.tier < tiers.length ? 1 : 0)) out.push(`${upgrades} upgrades are ordered at tier ${b.tier}`);
  // Fields give what they hold and no more, and all of it is shale that was brought up.
  let pumped = 0;
  for (const [key, n] of Object.entries(b.land.pumped)) {
    pumped += n;
    const [sx, sy] = key.split(',').map(Number) as [number, number];
    if (!Number.isInteger(n) || n < 1 || n > fieldHolds) out.push(`${n} pieces were pumped out of the field at ${key}`);
    if (!fieldOfSquare(cfg, world.meta.seed, sx, sy)) out.push(`there is no field at ${key}, and ${n} pieces came out of it`);
  }
  if (pumped > (b.dug[cfg.fuel.item] ?? 0)) out.push(`${pumped} pieces came out of fields, and only ${b.dug[cfg.fuel.item] ?? 0} were dug`);

  // Rigs, planned ones too, hang on the hull with nothing but the ground before them, one for each module at most, no two
  // before the same ground and none on a door.
  const modulesWith = new Map<number, string>();
  const groundOf = new Map<TileIndex, string>();
  const hung = [
    ...b.objects.filter((o) => objectDef(cfg, o).onHull).map((o) => ({ what: `object ${o.id}`, tile: o.tile })),
    ...b.jobs.filter((j) => j.kind === 'build' && j.layer === 'object' && cfg.objects[j.def]?.onHull).map((j) => ({ what: `plan ${j.id}`, tile: j.tile })),
  ];
  for (const { what, tile } of hung) {
    const [by, ...more] = [1, -1, width, -width].filter((x) => !onDeck(b, width, tile + x));
    if (!isEdgeTile(b, width, tile) || by === undefined || more.length > 0) out.push(`${what} hangs at ${tile}, which is no outer wall`);
    const before = tile + (by ?? 0);
    if (enclosed.has(before)) out.push(`${what} hangs into ground that is closed in at ${before}`);
    if (config.buildings[map.base[String(tile)]?.def ?? '']?.blocksMove === false) out.push(`${what} hangs on the door ${tile}`);
    if (b.jobs.some((j) => j.kind === 'build' && j.layer === 'base' && j.tile === tile && config.buildings[j.def]?.blocksMove === false)) out.push(`${what} hangs where a door is planned at ${tile}`);
    if (groundOf.has(before)) out.push(`${groundOf.get(before)} and ${what} hang before the same ground ${before}`);
    groundOf.set(before, what);
    const [x, y] = [tile % width, Math.floor(tile / width)];
    const at = modulesOf(b).findIndex((m) => x >= m.x && y >= m.y && x < m.x + b.deck.size && y < m.y + b.deck.size);
    if (modulesWith.has(at)) out.push(`${modulesWith.get(at)} and ${what} hang on the same module`);
    modulesWith.set(at, what);
  }

  // Otters leave the machine only while it stands on its anchors, and never lose more than their health.
  for (const o of b.otters) {
    const { malnutrition, exhaustion, hunger, rest, mood } = o;
    const there = o.cost > 0 ? [tileOf(o), o.toY * width + o.toX] : [tileOf(o)];
    if (b.travel.phase !== 'anchored' && there.some((t) => !onDeck(b, width, t))) out.push(`otter ${o.id} is outside while the machine is ${b.travel.phase}`);
    if (!onDeck(b, width, tileOf(o)) && rock(tileOf(o))) out.push(`otter ${o.id} is inside a rock`);
    if (!onDeck(b, width, tileOf(o)) && (o.asleep || ((o.device >= 0 || o.plot >= 0) && !o.haul && !onDeck(b, width, o.post)))) out.push(`otter ${o.id} is outside and sleeps or works a machine`);
    if (o.dig) {
      if (b.leverDown || o.outfit !== 'work' || o.down) out.push(`otter ${o.id} digs in combat gear`);
      if (b.otters.some((x) => x !== o && x.dig?.tile === o.dig?.tile)) out.push(`two otters dig at ${o.dig.tile}`);
      if (o.carry && (cfg.terrain[standingAt(cfg, world.meta.seed, b, o.dig.tile, width, known)]?.item ?? cfg.land.bare.item) !== o.carry.item && b.land.marked[groundKey(b, o.dig.tile, width)]) out.push(`otter ${o.id} digs for something else than it carries`);
    }
    const { wounds } = cfg;
    if (!(o.hp >= wounds.least && o.hp <= cfg.otter.hp) || (o.hp <= 0 && !o.down)) out.push(`otter ${o.id} has ${o.hp} health, down ${o.down}`);
    if ([hunger, rest, mood].some((n) => !(n >= 0 && n <= 100)) || [malnutrition, exhaustion].some((n) => !(n >= 0 && n <= 1))) out.push(`otter ${o.id} has a gauge past its end: ${[hunger, rest, mood, malnutrition, exhaustion].join()}`);
    // Down as long as anything that fells it holds, and not a tick longer, unless that very tick ended the run.
    if (!o.down && (malnutrition >= 1 || exhaustion >= 1)) out.push(`otter ${o.id} stands with malnutrition ${malnutrition} and exhaustion ${exhaustion}`);
    if (!(o.bleeding >= 0 && o.bleeding <= wounds.bleed.most)) out.push(`otter ${o.id} bleeds ${o.bleeding}`);
    if (!Number.isInteger(o.stopping) || o.stopping < 0 || (o.stopping > 0 && (o.down || o.bleeding === 0))) out.push(`otter ${o.id} stops its own bleeding for ${o.stopping} ticks: bleeds ${o.bleeding}, down ${o.down}`);
    if (o.injury !== '' && (!wounds.injuries[o.injury] || o.hp >= wounds.injuryOver)) out.push(`otter ${o.id} has the injury ${o.injury} with ${o.hp} health`);
    // An order without a tick has let nobody get up yet.
    if (ticked && !world.over && o.down && o.hp >= wounds.upFrom && o.bleeding === 0 && malnutrition < cfg.day.malnutrition.upBelow && exhaustion < cfg.day.exhaustion.restedBelow) out.push(`otter ${o.id} is down for nothing`);
    if (o.down && (o.asleep || o.haul || o.carry || o.job >= 0 || o.device >= 0 || o.dig || o.plot >= 0 || o.meal || o.care || o.order >= 0)) out.push(`otter ${o.id} is down and busy`);
    if (o.job >= 0 && !b.jobs.some((j) => j.id === o.job && j.otter === o.id)) out.push(`otter ${o.id} works on nothing`);
    // What follows a raid begins with taking the gear off, where the otter stands.
    const mends = b.jobs.some((j) => (j.id === o.job || (o.haul?.to.at === 'job' && j.id === o.haul.to.id)) && j.kind === 'repair');
    if (o.job >= 0 && o.outfit !== 'work' && !(mends && o.swapping > 0)) out.push(`otter ${o.id} works in combat gear`);
    if (o.errand) {
      const { at, id } = o.errand;
      if (at === 'dig' ? !b.land.marked[groundKey(b, id, width)] : at === 'mount' ? !b.magazines[String(id)] : !(at === 'job' ? b.jobs : b.objects).some((x) => x.id === id)) out.push(`otter ${o.id} is to do ${at} ${id}, which is gone`);
      if (b.otters.some((x) => x !== o && x.errand?.at === at && x.errand.id === id)) out.push(`two otters are to do ${at} ${id}`);
      if (o.down || ((o.armed || b.leverDown) && at !== 'mount') || o.activity === 'cure') out.push(`otter ${o.id} is to do ${at} ${id} and cannot`);
    }
    if (o.device >= 0 && (b.leverDown || o.outfit !== 'work')) out.push(`otter ${o.id} works a machine in combat gear`);
    // One that was released and is sent for urgent fuel takes its gear off first, where it stands.
    if (o.haul && o.haul.to.at !== 'mount' && (b.leverDown || (o.outfit !== 'work' && !(((cfg.items[o.haul.item]?.fuel ?? 0) > 0 || mends) && o.swapping > 0)))) out.push(`otter ${o.id} carries goods in combat gear`);
    if ([o.job >= 0, o.dig !== null, o.haul !== null || o.device >= 0, o.plot >= 0, o.meal !== null && !o.care, o.care !== null, o.asleep].filter(Boolean).length > 1) out.push(`otter ${o.id} does two things at once`);
    if (o.job >= 0 && o.haul) out.push(`otter ${o.id} works and carries`);
    if (o.idle) {
      const { act, spot, mate } = o.idle;
      const def = cfg.day.idle.pastimes[act];
      if (!def && !cfg.day.idle.posts.some((x) => x.id === act)) out.push(`otter ${o.id} passes its time with ${act}`);
      if (o.down || o.asleep || o.bed >= 0 || o.job >= 0 || o.device >= 0 || o.plot >= 0 || o.dig || o.haul || o.carry || o.meal || o.care || o.order >= 0 || b.leverDown || o.armed) out.push(`otter ${o.id} is busy and passes its time`);
      if (b.otters.some((x) => x !== o && x.idle?.spot === spot)) out.push(`two otters pass their time at ${spot}`);
      if (mate >= 0 && b.otters.find((x) => x.id === mate)?.idle?.mate !== o.id) out.push(`otter ${o.id} keeps company with ${mate}, which does not know`);
      // In a pause it keeps its seat; it gets up with the first tick.
      if (def?.sits && b.raid && ticked) out.push(`otter ${o.id} sits in a raid`);
    }
    if ((o.meal || o.asleep || o.care?.kind === 'feed') && (b.leverDown || o.armed)) out.push(`otter ${o.id} is called to fight and eats, sleeps or feeds`);
    if (o.bed >= 0 && !b.objects.some((x) => x.id === o.bed && objectDef(cfg, x).bed)) out.push(`otter ${o.id} lies in a bed that is gone`);
    if (o.bed >= 0 && b.otters.some((x) => x !== o && x.bed === o.bed)) out.push(`two otters share bed ${o.bed}`);
    if (o.care && b.otters.some((x) => x !== o && x.care?.patient === o.care?.patient)) out.push(`two otters help otter ${o.care.patient}`);
    if (o.plot >= 0 && (!b.crops[String(o.plot)] || b.otters.some((x) => x !== o && x.plot === o.plot))) out.push(`otter ${o.id} works a tile that is no crop, or not its own`);
    if (o.wornOut && o.activity !== 'overwork') out.push(`otter ${o.id} is worn out without overwork`);
    if (o.asleep && o.outfit !== 'work') out.push(`otter ${o.id} sleeps in combat gear`);
    if (o.device >= 0 && b.otters.some((x) => x !== o && x.device === o.device)) out.push(`two otters work device ${o.device}`);
    const under = b.objects.find((x) => x.id === furniture.get(tileOf(o)));
    if (under && objectDef(cfg, under).blocksMove && !objectDef(cfg, under).bed) out.push(`otter ${o.id} is inside furniture`);
  }
  // Whoever works a device makes one of its products there.
  for (const o of b.objects) {
    const device = objectDef(cfg, o).device;
    if (device && !device.researches && !device.makes.includes(o.makes) && (o.progress > 0 || b.otters.some((x) => x.device === o.id))) out.push(`device ${o.id} works on nothing`);
  }
  if (b.otters.every((o) => o.down) && !world.over) out.push('all otters are down and the battle goes on');
  return out;
}

/** The middle of a turret whose top-left tile this is. */
function middle(config: GameConfig, def: string, tile: TileIndex, width: number): [number, number] {
  const { w = 1, h = 1 } = config.buildings[def] ?? {};
  return [(tile % width) + (w - 1) / 2, Math.floor(tile / width) + (h - 1) / 2];
}

/**
 * Plans that wait for each other (docs/design/work-goods-building.md, 8.22): what is in the way of a plan is always about to
 * go, and the wall it needs about to come; until then nobody works on it or brings anything. No two plans want one place.
 */
function checkPlans(world: World, config: GameConfig): string[] {
  const { map } = world.state;
  const b = world.state.battle as BattleState;
  const cfg = config.battle;
  const { width } = map;
  const out: string[] = [];
  if (b.jobs.length === 0) return out;
  const claims = new Map<string, number>();
  /** The places before the machines that are planned. */
  const fronts: [TileIndex, number][] = [];
  const goes = (layer: Job['layer'], tile: TileIndex): boolean => b.jobs.some((j) => j.kind === 'demolish' && j.layer === layer && (layer === 'mount' ? spanOf(map, config, j.def, j.tile).includes(tile) : j.tile === tile));
  const leaves = (o: DeckObject): boolean => goes('object', o.tile) || b.jobs.some((x) => x.kind === 'move' && x.layer === 'object' && x.from === o.id);
  const before = (x: { def: string; tile: TileIndex; turned: boolean; flipped: boolean }): TileIndex | undefined => frontOf(cfg.objects[x.def] as DeckObjectDef, x, width)?.tile;
  const objectOn = new Map(b.objects.filter((o) => !objectDef(cfg, o).onHull).flatMap((o) => footprint(objectDef(cfg, o), o.tile, o.turned, width).map((t) => [t, o] as const)));
  for (const j of b.jobs) {
    if (j.kind === 'demolish' || j.layer === 'deck' || (j.layer === 'object' && cfg.objects[j.def]?.onHull)) continue;
    // Dents are mended while a better wall is on its way.
    if (j.kind === 'repair' && j.layer === 'base' && map.base[String(j.tile)]?.wrecked === false) continue;
    const tiles = j.layer === 'object' ? footprint(cfg.objects[j.def] as DeckObjectDef, j.tile, j.turned, width) : j.layer === 'mount' ? spanOf(map, config, j.def, j.tile) : [j.tile];
    if (tiles.length === 0) out.push(`plan ${j.id} sticks out of the map`);
    for (const t of tiles) {
      const place = `${j.layer === 'mount' ? 'wall' : 'floor'} ${t}`;
      if (claims.has(place)) out.push(`plans ${claims.get(place)} and ${j.id} both want ${place}`);
      claims.set(place, j.id);
    }
    if (j.kind !== 'build' && j.kind !== 'move') continue;
    // A wall that stands is raised in its place, whatever becomes of its turret.
    if (j.layer === 'base' && map.base[String(j.tile)]?.wrecked === false) continue;
    // Everything it is not its turn for yet, and whether that will be seen to.
    const awaits: boolean[] = [];
    for (const t of tiles) {
      const on = mountOn(map, config, t);
      // One that is shifted by less than its own size is not in its own way.
      const mount = j.kind === 'move' && j.layer === 'mount' && j.from === on ? undefined : map.mount[String(on)];
      const [base, o] = [map.base[String(t)], objectOn.get(t)];
      const mountGoes = goes('mount', t) || b.jobs.some((x) => x.kind === 'move' && x.layer === 'mount' && x.from === on);
      if (mount && (mountGoes || (j.layer === 'mount' && !mount.wrecked))) awaits.push(mountGoes);
      if (j.layer === 'mount') {
        if (base?.wrecked === false && config.buildings[base.def]?.mountable) continue;
        const wall = b.jobs.find((x) => x.layer === 'base' && x.tile === t && x.kind !== 'demolish')?.def ?? (b.rebuild && base?.wrecked && !goes('base', t) && !b.spared.some((x) => x.tile === t && x.part === 'base') ? base.def : '');
        awaits.push(config.buildings[wall]?.mountable === true);
        continue;
      }
      if (o && !(j.kind === 'move' && j.from === o.id)) awaits.push(leaves(o));
      const crop = b.crops[String(t)];
      // A rack for another crop is changed in place, but not before all is there.
      const swap = crop !== undefined && j.layer === 'crop' && crop.def !== j.def && !goes('crop', t);
      if (crop && !swap) awaits.push(goes('crop', t));
      if (swap && j.done > 0 && !supplied(j)) out.push(`plan ${j.id} takes the crop on ${t} down before all it needs is there`);
      if (base && (goes('base', t) || j.layer === 'crop' || (j.layer === 'object' && !base.wrecked))) awaits.push(goes('base', t));
    }
    if (j.layer !== 'mount') {
      // The place before a machine is its own as well: nothing else is planned there, and what stands there is about to go.
      const front = j.layer === 'object' ? before(j) : undefined;
      if (front !== undefined) {
        const o = objectOn.get(front);
        if (o && !(j.kind === 'move' && j.from === o.id)) awaits.push(leaves(o));
        if (b.crops[String(front)]) awaits.push(goes('crop', front));
        if (map.base[String(front)]) awaits.push(goes('base', front));
        fronts.push([front, j.id]);
      }
      for (const o of b.objects) {
        const at = j.kind === 'move' && j.from === o.id ? undefined : before(o);
        if (at !== undefined && (at === front || tiles.includes(at))) awaits.push(leaves(o));
      }
    }
    if (awaits.includes(false)) out.push(`plan ${j.id} waits for nothing that comes`);
    if (awaits.length > 0 && (j.otter >= 0 || b.otters.some((o) => o.haul?.to.at === 'job' && o.haul.to.id === j.id))) out.push(`somebody is at plan ${j.id} before its turn`);
  }
  for (const [t, id] of fronts) {
    if (claims.has(`floor ${t}`)) out.push(`plan ${claims.get(`floor ${t}`)} is before the machine of plan ${id}`);
    if (fronts.some(([x, other]) => x === t && other !== id)) out.push(`two plans share the place ${t}`);
  }
  return out;
}

/** Goods: the books balance, nothing holds more than fits, and nothing is promised twice. */
function checkGoods(world: World, config: GameConfig): string[] {
  const b = world.state.battle as BattleState;
  const cfg = config.battle;
  const { width } = world.state.map;
  const out: string[] = [];
  const items = Object.keys(cfg.items);
  const volume = (item: string): number => cfg.items[item]?.volume ?? Number.NaN;
  const sum = (goods: Goods | undefined): number => Object.keys(goods ?? {}).reduce((n, item) => n + ((goods as Goods)[item] ?? 0) * volume(item), 0);
  const holders = (): Goods[] => [
    ...Object.values(b.stock),
    ...b.objects.map((o) => o.holds),
    ...Object.values(b.magazines).map((m) => m.holds),
    ...b.jobs.map((j) => j.got),
    ...b.otters.flatMap((o) => (o.carry ? [{ [o.carry.item]: o.carry.amount }] : [])),
    ...b.otters.flatMap((o) => (o.meal && o.meal.from < 0 ? [{ [o.meal.item]: 1 }] : [])),
  ];
  const seen: Goods = {};
  for (const goods of holders()) {
    for (const item of Object.keys(goods)) {
      const n = goods[item] as number;
      if (!Number.isInteger(n) || n <= 0 || !cfg.items[item]) out.push(`${n} pieces of ${item} lie somewhere`);
      seen[item] = (seen[item] ?? 0) + n;
    }
  }
  for (const item of items) {
    const books = (b.made[item] ?? 0) - (b.used[item] ?? 0);
    if ((seen[item] ?? 0) !== books) out.push(`${seen[item] ?? 0} ${item} on the machine, ${books} in the books`);
  }

  const racks = rackVolumes(b, cfg);
  const built = new Set(b.objects.flatMap((o) => (racks.get(o.tile) ? [] : footprint(objectDef(cfg, o), o.tile, o.turned, width))));
  for (const o of b.otters) if (o.haul?.clears !== undefined && !b.jobs.some((j) => j.id === o.haul?.clears)) out.push(`otter ${o.id} clears the place of a plan that is gone`);
  const trips = b.otters.flatMap((o) => (o.haul ? [o.haul] : []));
  const under = new Map<string, number>();
  for (const { to, item, amount } of trips) under.set(`${to.at} ${to.id} ${item}`, (under.get(`${to.at} ${to.id} ${item}`) ?? 0) + amount);
  const coming = (at: Place['at'], id: number, item: string): number => (under.size === 0 ? 0 : (under.get(`${at} ${id} ${item}`) ?? 0));
  const tiles = new Set([...Object.keys(b.stock), ...trips.flatMap((h) => (h.to.at === 'tile' ? [String(h.to.id)] : []))]);
  for (const key of tiles) {
    const tile = Number(key);
    const ground = !onDeck(b, width, tile);
    if (ground && b.travel.phase === 'moving') out.push(`goods lie outside at ${key} while the machine drives`);
    if (!ground && (!isFloor(b, width, tile) || world.state.map.base[key])) out.push(`goods lie at ${key}, which is no floor`);
    // Never goods and a building on the same tile, but for what is a store [director 2026-12-26].
    if (!ground && b.stock[key] && (b.crops[key] || built.has(tile))) out.push(`goods lie at ${key}, where something stands that is no store`);
    // A rack never holds more than fits; the floor only in need (`checkBattleStep`).
    const most = racks.get(tile) || 0;
    if (most > 0 && sum(b.stock[key]) > most) out.push(`the rack at ${key} holds ${sum(b.stock[key])} of ${most}`);
  }
  const worth = (item: string): number => cfg.items[item]?.fuel ?? 0;
  for (const o of b.objects) {
    const def = cfg.objects[o.def];
    if (def?.fuelStore) {
      const fuel = items.reduce((n, item) => n + ((o.holds[item] ?? 0) + coming('object', o.id, item)) * worth(item), 0);
      if (fuel > cfg.fuel.capacity) out.push(`the generator holds or expects fuel for ${fuel} of ${cfg.fuel.capacity}`);
    }
    for (const item of items) {
      const n = (o.holds[item] ?? 0) + coming('object', o.id, item);
      // There is room for nothing everywhere.
      if (n === 0) continue;
      const most = def?.fuelStore ? (worth(item) > 0 ? cfg.fuel.capacity : 0) : def?.tankVolume ? (cfg.items[item]?.fuel ? Math.floor(def.tankVolume / volume(item)) : 0) : def?.device ? Math.max(trayRoom(def.device, item), def.device.makes.includes(item) && def.device.takes?.item !== item ? Math.floor(def.device.outVolume / volume(item)) : 0) : 0;
      if (n > most) out.push(`object ${o.id} holds or expects ${n} ${item} of ${most}`);
    }
  }
  // A piece that is begun has by it what only its own bench can make: else the bench would wait for itself.
  for (const o of b.objects) {
    const device = cfg.objects[o.def]?.device;
    if (device && o.progress > 0) for (const input of inputsOf(device, o.makes)) if (device.makes.includes(input.item) && (o.holds[input.item] ?? 0) < input.per) out.push(`object ${o.id} has begun a ${o.makes} without its ${input.item}`);
  }
  // Fuel is for tanks, not for racks.
  for (const o of b.objects) for (const item of o.accepts) if (cfg.items[item]?.fuel) out.push(`the rack ${o.id} takes ${item}`);
  for (const [tile, most] of racks) if (most > 0) for (const item of Object.keys(b.stock[String(tile)] ?? {})) if (cfg.items[item]?.fuel) out.push(`${item} lies in the rack at ${tile}`);
  for (const j of b.jobs) for (const item of items) if ((j.got[item] ?? 0) + coming('job', j.id, item) > (j.cost[item] ?? 0)) out.push(`job ${j.id} gets too much ${item}`);
  for (const o of b.otters) {
    if (o.carry && o.carry.amount * volume(o.carry.item) > cfg.goods.carryVolume) out.push(`otter ${o.id} carries ${o.carry.amount} ${o.carry.item}`);
    const still = (o.haul?.picks ?? []).reduce((n, p) => n + p.amount, 0);
    if (o.haul && (o.carry && o.carry.item !== o.haul.item ? 0 : (o.carry?.amount ?? 0)) + still < o.haul.amount) out.push(`otter ${o.id} brings what it does not carry`);
  }
  // Food: what lies there has a freshness, above 0 and at most 1, and nothing else has one.
  const keeps = (item: string): boolean => (cfg.day.items[item]?.keeps ?? null) !== null;
  const checkFresh = (key: string, ages: Goods | undefined, there: Goods | undefined): void => {
    const check = (item: string): void => {
      const fresh = ages?.[item];
      const lies = (there?.[item] ?? 0) > 0 && keeps(item);
      if (lies !== (fresh !== undefined) || (fresh !== undefined && !(fresh > 0 && fresh <= 1 + 1e-9))) out.push(`${item} at ${key} has the freshness ${fresh}`);
    };
    for (const item of Object.keys(ages ?? {})) check(item);
    for (const item of Object.keys(there ?? {})) if (ages?.[item] === undefined) check(item);
  };
  for (const [key, ages] of Object.entries(b.fresh)) checkFresh(key, ages, b.stock[key]);
  for (const [key, there] of Object.entries(b.stock)) if (!b.fresh[key]) checkFresh(key, undefined, there);
  const eaten: Record<string, number> = {};
  for (const o of b.otters) if (o.meal && o.meal.from >= 0) eaten[`${o.meal.from}:${o.meal.item}`] = (eaten[`${o.meal.from}:${o.meal.item}`] ?? 0) + 1;
  const picks = trips.flatMap((h) => h.picks.map((p) => ({ ...p, item: h.item })));
  for (const { from, item } of picks) {
    const there = from.at === 'tile' ? b.stock[String(from.id)] : from.at === 'job' ? b.jobs.find((j) => j.id === from.id)?.got : b.objects.find((o) => o.id === from.id)?.holds;
    const promised = picks.reduce((n, q) => n + (q.from.at === from.at && q.from.id === from.id && q.item === item ? q.amount : 0), from.at === 'tile' ? (eaten[`${from.id}:${item}`] ?? 0) : 0);
    if (promised > (there?.[item] ?? 0)) out.push(`${promised} ${item} promised from ${from.at} ${from.id}, which has ${there?.[item] ?? 0}`);
  }
  return out;
}

/** Floor on which goods and furniture can stand: no part of the hull, nor the rim of a module that is still open. */
function isFloor(b: BattleState, width: number, tile: TileIndex): boolean {
  return onDeck(b, width, tile) && !isOuterTile(b, width, tile) && !isEdgeTile(b, width, tile);
}

function rackVolumes(b: BattleState, cfg: BattleConfig): Map<TileIndex, number> {
  return new Map(b.objects.map((o) => [o.tile, cfg.objects[o.def]?.rackVolume ?? 0]));
}

type Loads = Record<string, Record<string, number>>;

/** The volume of each item that lies on a tile or is promised to it. */
function tileLoads(b: BattleState, cfg: BattleConfig): Loads {
  const out: Loads = {};
  const add = (tile: string, item: string, n: number): void => {
    const there = (out[tile] ??= {});
    there[item] = (there[item] ?? 0) + n * (cfg.items[item]?.volume ?? 0);
  };
  for (const key of Object.keys(b.stock)) for (const item of Object.keys(b.stock[key] ?? {})) add(key, item, b.stock[key]?.[item] ?? 0);
  for (const o of b.otters) if (o.haul?.to.at === 'tile') add(String(o.haul.to.id), o.haul.item, o.haul.amount);
  return out;
}

/** How many pieces otters are still to take from each tile, for a trip or a meal. */
function pickedFrom(b: BattleState): Record<string, number> {
  const out: Record<string, number> = {};
  for (const o of b.otters) {
    for (const p of o.haul?.picks ?? []) if (p.from.at === 'tile') out[p.from.id] = (out[p.from.id] ?? 0) + p.amount;
    if (o.meal && o.meal.from >= 0) out[o.meal.from] = (out[o.meal.from] ?? 0) + 1;
  }
  return out;
}

/** Goods never vanish, so the floor may take more than fits: but only once every other tile is full. */
function checkHeaps(before: Loads, planned: readonly TileIndex[], picked: Record<string, number>, world: World, config: GameConfig): string[] {
  const b = world.state.battle as BattleState;
  const cfg = config.battle;
  const now = tileLoads(b, cfg);
  const sum = (load: Record<string, number> = {}): number => Object.values(load).reduce((n, x) => n + x, 0);
  // What somebody carried away in this very tick was still in the way when the goods came down.
  const fullest = (key: string): number => sum(Object.fromEntries([...Object.entries(before[key] ?? {}), ...Object.entries(now[key] ?? {})].map(([item]) => [item, Math.max(before[key]?.[item] ?? 0, now[key]?.[item] ?? 0)])));
  // Where something was taken in this tick more may have come down before that than can be seen now.
  const left = pickedFrom(b);
  const taken = (key: string): boolean => (left[key] ?? 0) < (picked[key] ?? 0);
  const racks = rackVolumes(b, cfg);
  const most = (key: string): number => racks.get(Number(key)) || cfg.goods.floorVolume;
  const out: string[] = [];
  for (const key of Object.keys(now)) {
    // Outside a load lies as it fell.
    if (!onDeck(b, world.state.map.width, Number(key)) || sum(now[key]) <= most(key) || sum(now[key]) <= sum(before[key])) continue;
    const { width, base } = world.state.map;
    const roomFor = (item: string): boolean => {
      for (const m of [b.deck, ...b.joined]) {
        for (let i = 0; i < b.deck.size * b.deck.size; i++) {
          const t = (m.y + Math.floor(i / b.deck.size)) * width + m.x + (i % b.deck.size);
          // A plan given up in this very tick may have freed its tile after the goods were put down.
          if (!isFloor(b, width, t) || planned.includes(t) || taken(String(t))) continue;
          const rack = b.objects.find((o) => o.tile === t && (racks.get(t) ?? 0) > 0);
          const covered = b.objects.some((o) => o !== rack && footprint(objectDef(cfg, o), o.tile, o.turned, width).includes(t));
          if (base[String(t)] || b.crops[String(t)] || covered || b.jobs.some((j) => j.tile === t || j.layer === 'object') || (rack && !rack.accepts.includes(item))) continue;
          if (fullest(String(t)) + (cfg.items[item]?.volume ?? 0) <= most(String(t))) return true;
        }
      }
      return false;
    };
    if (Object.keys(b.stock[key] ?? {}).every(roomFor)) out.push(`tile ${key} holds or expects ${sum(now[key])} of ${most(key)} while there is room elsewhere`);
  }
  return out;
}

/** Driving, fuel, home power, the calendar. */
function checkTravel(world: World, config: GameConfig): string[] {
  const b = world.state.battle as BattleState;
  const cfg = config.battle;
  const out: string[] = [];
  const { phase, left, gone } = b.travel;
  if ((phase === 'anchored' || phase === 'moving') !== (left === 0) || left < 0) out.push(`the machine is ${phase} with ${left} ticks left`);
  if (!Number.isInteger(gone) || gone < 0) out.push(`${gone} travelled`);
  const { step, way } = b.travel;
  if (phase === 'anchored' && step.done !== 0) out.push('the machine stands on its anchors and is still on its way');
  // It keeps a way while it stands only to go on when somebody has brought fuel.
  if (way && !isBound(b.travel, true) && !way.on && way.made >= Math.max(Math.abs(way.dx), Math.abs(way.dy))) out.push('the machine stands and still has a way');
  if (Math.abs(step.dx) > 1 || Math.abs(step.dy) > 1 || (step.dx === 0 && step.dy === 0) || !(step.done >= 0)) out.push(`a step of ${step.dx}, ${step.dy} with ${step.done} done`);
  if (!way && (phase === 'moving' || phase === 'folding' || b.travel.leaving)) out.push(`the machine is ${phase} and has nowhere to go`);
  if (b.travel.leaving && phase !== 'anchored') out.push(`everybody is called in while the machine is ${phase}`);
  // The store never falls below nothing, and the generator stops in the tick in which the last of it is burnt.
  const { fire, running, choice } = b.fuel;
  if (!Number.isInteger(fire) || fire < 0 || fire >= Math.max(...Object.values(cfg.items).map((x) => x.fuel)) * cfg.time.hourSeconds * config.tickRate) out.push(`${fire} on the fire`);
  const inside = b.objects.filter((o) => cfg.objects[o.def]?.fuelStore).reduce((sum, o) => sum + Object.values(o.holds).reduce((n, x) => n + x, 0), 0);
  if (inside < 0) out.push(`the generator holds ${inside}`);
  if (running && inside === 0 && fire === 0) out.push('the generator runs on nothing');
  if (!running && outputOf({ b, cfg }) > 0) out.push('a stopped generator gives power');
  if (tierOf({ b, cfg }).fuels.length < 2 && choice !== 'refinedFirst') out.push(`a generator that takes one fuel is set to ${choice}`);

  // Modules: no more than the generator carries, side by side and never one on the other.
  if (1 + b.joined.length > moduleCap({ b, cfg })) out.push(`${1 + b.joined.length} modules`);
  for (const [i, m] of b.joined.entries()) {
    const apart = [b.deck, ...b.joined.slice(0, i)].map((p) => [Math.abs(p.x - m.x), Math.abs(p.y - m.y)] as const);
    if (apart.some(([x, y]) => x < b.deck.size && y < b.deck.size)) out.push(`module ${i} lies on another`);
    if (!apart.some(([x, y]) => (x === b.deck.size && y < b.deck.size) || (y === b.deck.size && x < b.deck.size))) out.push(`module ${i} touches nothing`);
  }
  for (const key of Object.keys(b.crops)) if (!isFloor(b, world.state.map.width, Number(key))) out.push(`a crop at ${key}, which is no floor`);
  for (const item of Object.keys(b.targets)) {
    const { way, amount, count, turn, resting } = b.targets[item]!;
    const { most } = cfg.day.targets[item] ?? { most: 0 };
    if (!['count', 'stock', 'endless'].includes(way) || ![amount, count].every((n) => Number.isInteger(n) && n >= 0 && n <= most)) out.push(`${item} is ordered by ${way}, ${amount} aboard, ${count} to make`);
    if (!Number.isInteger(turn) || turn < 0) out.push(`the order of ${item} stands at ${turn}`);
    if (resting && way !== 'stock' && world.clock.tick === 0) out.push(`${item} rests without a target`);
  }

  const hour = cfg.time.hourSeconds * config.tickRate;
  const cycle = (cfg.era.lightDays + cfg.era.darkDays) * cfg.time.hoursPerDay * hour;
  const into = (b.startTick + world.clock.tick - 1) % cycle;
  const dark = cfg.era.on && into >= cfg.era.lightDays * cfg.time.hoursPerDay * hour;
  if (world.clock.tick > 0 && b.era.dark !== dark) out.push(`the dark era is ${b.era.dark ? 'on' : 'off'} at the wrong time`);
  if (b.era.dark && (b.raid || b.monsters.length > 0)) out.push('monsters in the dark era');
  if (b.era.grace >= 0 && !b.era.dark) out.push('a grace in the light');
  if ((b.era.grace === 0 || (b.era.dark && b.era.credit <= 0)) && !world.over) out.push('the grace is over and the machine still stands');
  if (!b.era.dark && b.era.credit !== 0) out.push(`${b.era.credit} ticks of credit in the light`);
  if (b.sides.some((s, i) => ![0, 1, 2, 3].includes(s) || b.sides.indexOf(s) !== i)) out.push(`the sides of raids are ${b.sides.join(', ')}`);
  // The fight at a bunker comes from where the bunker lies, and no side has had its turn by it.
  if (b.raid && !b.raid.rescue && b.sides.includes(sideOf(b.raid))) out.push(`the raid comes from side ${sideOf(b.raid)}, which is still to have its turn`);
  if (!(b.signal > 0) || b.adjust < cfg.raids.adjust.min || b.adjust > cfg.raids.adjust.max) out.push(`signal ${b.signal}, adjustment ${b.adjust}`);
  return out;
}

/**
 * What a tick did with the power, from its events: only a turret that is on fires, and never while the anchor folds or is
 * lowered, when the otters alone go on [director 2026-12-26]; and none is freshly switched on while one with a target nearer
 * the walls stays off although its power was there when its turn came.
 */
export function checkPower(events: readonly GameEvent[], world: World, config: GameConfig): string[] {
  const b = world.state.battle;
  if (!b) return [];
  const { mount } = world.state.map;
  const { weapons, otter } = config.battle;
  const out: string[] = [];
  const draw = (tile: TileIndex): number => weapons[mount[String(tile)]?.def ?? '']?.draw ?? 0;
  for (const e of events) {
    const shooter = (e.type === 'shot' && e.weapon !== otter.weapon) || e.type === 'flame' ? e.shooter : e.type === 'shell.fired' ? e.tile : -1;
    if (shooter >= 0 && anchorMoves(b.travel)) out.push(`turret ${shooter} fired while the anchor is ${b.travel.phase}`);
    if (shooter >= 0 && !b.fuel.running) out.push(`turret ${shooter} fired beside a stopped generator`);
    if (shooter >= 0 && (b.aiming[String(shooter)]?.onSince ?? 0) < 0) out.push(`turret ${shooter} fired without power`);
    // With the lever up they have what the home leaves over, which may have changed since.
    if (e.type !== 'turrets.power' || !b.leverDown) continue;
    const more = (p: TurretPower, q: TurretPower): boolean => p.away < q.away || (p.away === q.away && (p.worth > q.worth || (p.worth === q.worth && p.tile < q.tile)));
    const need = (list: TurretPower[]): number => list.reduce((sum, x) => sum + draw(x.tile), 0);
    for (const off of e.turrets.filter((x) => x.power === 'off')) {
      if (!e.turrets.some((x) => x.power === 'fresh' && more(off, x))) continue;
      const before = e.turrets.filter((x) => x.power === 'held' || (x.power !== 'off' && more(x, off)));
      if (need(before) + need([off]) <= outputOf({ b, cfg: config.battle }) + 1e-6) out.push(`turret ${off.tile} was passed over`);
    }
  }
  return out;
}

/** Is everything found out that this thing needs, and are the books of research in order? */
function checkResearch(world: World, config: GameConfig): string[] {
  const b = world.state.battle as BattleState;
  const cfg = config.battle;
  const { line, progress, done } = b.research;
  const { base, mount } = world.state.map;
  const out: string[] = [];
  const need = (def: string): string => cfg.structures[def]?.needs ?? cfg.objects[def]?.needs ?? '';
  for (const things of [Object.values(base), Object.values(mount), b.objects, b.jobs]) {
    for (const { def } of things) {
      const project = need(def);
      if (project !== '' && !done.includes(project)) out.push(`${def} stands or is planned without ${project}`);
    }
  }
  if (new Set(line).size !== line.length || new Set(done).size !== done.length) out.push(`a project twice in ${line.join()} or ${done.join()}`);
  for (const id of line) {
    const def = cfg.research[id];
    if (!def || opens({ cfg }, id).length === 0 || done.includes(id) || !def.after.every((x) => done.includes(x))) out.push(`${id} is in line and cannot be`);
  }
  for (const id of Object.keys(progress)) {
    const most = (cfg.research[id]?.hours ?? 0) * cfg.time.hourSeconds * config.tickRate * 1000;
    const work = progress[id] as number;
    if (!Number.isInteger(work) || work <= 0 || work >= most || done.includes(id)) out.push(`${work} of ${most} done for ${id}`);
  }
  return out;
}

/** All the work put into research, in thousandths of a tick. */
function studied(b: BattleState, config: GameConfig): number {
  const { time, research } = config.battle;
  const whole = b.research.done.reduce((sum, id) => sum + (research[id]?.hours ?? 0), 0) * time.hourSeconds * config.tickRate * 1000;
  return Object.values(b.research.progress).reduce((sum, n) => sum + n, whole);
}

/** The engine runs while the machine drives, and until it has finished its last step. */
function rolls(b: BattleState): boolean {
  return b.travel.phase === 'moving' || b.travel.step.done > 0;
}

/** What lies on the ground where the machine stood before. */
function leftOutside(b: BattleState): Goods {
  const out: Goods = {};
  for (const { goods } of Object.values(b.land.heaps)) for (const item of Object.keys(goods)) out[item] = (out[item] ?? 0) + (goods[item] ?? 0);
  return out;
}

/** Pieces of a product, finished and begun, without what lies at plans and in turrets. */
function inStock(b: BattleState, cfg: BattleConfig, item: string): number {
  return batchOf(cfg, item) * b.objects.filter((o) => o.makes === item && o.progress > 0).length - inMagazines(b, item) + (b.made[item] ?? 0) - (b.used[item] ?? 0) - b.jobs.reduce((sum, j) => sum + (j.got[item] ?? 0), 0);
}

/** What is on the walls, by its kind, wrecks as well. */
function mountsOf(mount: World['state']['map']['mount']): Goods {
  const out: Goods = {};
  for (const x of Object.values(mount)) out[x.def] = (out[x.def] ?? 0) + 1;
  return out;
}

/** Tells how many pieces of an item plans have not got yet, with those that go into what has to be made for plans first. */
function owing(b: BattleState, cfg: BattleConfig): (item: string) => number {
  if (b.jobs.length === 0) return () => 0;
  const open: Goods = {};
  const got: Goods = {};
  for (const j of b.jobs) {
    for (const item of Object.keys(j.cost)) open[item] = (open[item] ?? 0) + Math.max(0, (j.cost[item] ?? 0) - (j.got[item] ?? 0));
    for (const item of Object.keys(j.got)) got[item] = (got[item] ?? 0) + (j.got[item] ?? 0);
  }
  const recipes = Object.values(cfg.objects).flatMap((def) => Object.entries(def.device?.recipes ?? {}));
  const owed = (item: string): number => {
    let sum = open[item] ?? 0;
    for (const [product, { takes }] of recipes) {
      if (!takes[item]) continue;
      const lies = (b.made[product] ?? 0) - (b.used[product] ?? 0) - (got[product] ?? 0);
      sum += Math.max(0, owed(product) - lies) * takes[item];
    }
    return sum;
  };
  return owed;
}

/**
 * What the devices did in a tick: nothing is made without what goes into it, no target is passed however many work for
 * it, refining and burning neither lose nor find any fuel, and research never goes back.
 */
export function checkMaking(before: BattleMark, events: readonly GameEvent[], world: World, config: GameConfig): string[] {
  const b = world.state.battle;
  if (!b) return [];
  const cfg = config.battle;
  const out: string[] = [];
  const spent: Goods = {};
  for (const e of events) {
    if (e.type !== 'device.made') continue;
    const def = b.objects.find((o) => o.id === e.object)?.def ?? '';
    const device = cfg.objects[def]?.device;
    const other = e.second ? device?.recipes?.[e.item]?.or : undefined;
    for (const input of other ? Object.entries(other).map(([item, per]) => ({ item, per })) : device ? inputsOf(device, e.item) : []) spent[input.item] = (spent[input.item] ?? 0) + input.per;
  }
  // What stays behind on the ground is out of the books, and in them again when the machine comes back to it.
  const heaps = leftOutside(b);
  const gone = (item: string): number => (b.used[item] ?? 0) - (before.used[item] ?? 0) - (heaps[item] ?? 0) + (before.heaps[item] ?? 0);
  for (const item of Object.keys(spent)) if (gone(item) < (spent[item] as number)) out.push(`${spent[item]} ${item} went into what was made, ${gone(item)} left the books`);
  // A piece that is begun counts, and is finished even when the target is lowered meanwhile: so nothing is begun past it,
  // or past what plans still need if that is more; for them a piece in a machine that is off does not count.
  for (const o of b.objects) {
    const target = b.targets[o.makes];
    const begun = o.progress > 0 && (!before.begun.includes(o.id) || events.some((e) => e.type === 'device.made' && e.object === o.id));
    if (!begun || !target || (target.way === 'endless' && !target.paused) || cfg.day.items[o.makes]) continue;
    const forPlans = Math.max(before.owed[o.makes] ?? 0, owing(b, cfg)(o.makes));
    // An order that is laid aside asks for nothing.
    if (target.paused) {
      if (forPlans === 0) out.push(`a ${o.makes} is begun, and its order is laid aside`);
      continue;
    }
    const running = b.objects.filter((x) => x.makes === o.makes && x.progress > 0);
    const gives = batchOf(cfg, o.makes);
    const stuck = running.filter((x) => !x.on || b.jobs.some((j) => j.layer === 'object' && j.tile === x.tile)).length;
    if (target.way === 'count') {
      // Those that plans need and that do not lie there already are made beside the order.
      const free = inStock(b, cfg, o.makes) - running.length * gives;
      const beside = Math.max(0, forPlans - free);
      if ((running.length - stuck) * gives > beside && (running.length - 1) * gives >= target.count + beside) out.push(`${running.length} ${o.makes} begun of an order for ${target.count}, with ${free} aboard and ${forPlans} for plans`);
      continue;
    }
    const aboard = inStock(b, cfg, o.makes);
    if (aboard < target.amount + gives || aboard - stuck * gives < forPlans + gives) continue;
    out.push(`a ${o.makes} is begun with ${aboard} aboard or begun and a target of ${target.amount}`);
  }
  // A turret goes up only for a finished part that leaves the books with it.
  const mounts = mountsOf(world.state.map.mount);
  for (const item of Object.keys(mounts)) {
    const more = (mounts[item] ?? 0) - (before.mounts[item] ?? 0);
    if (cfg.structures[item]?.cost[item] && more > 0 && more > gone(item)) out.push(`${more} more ${item} on the walls, ${gone(item)} left the books`);
  }
  // What the fire took is on it, but for what burnt in this tick: all that a running generator takes, and the engine's while the machine drives.
  const hourly = cfg.time.hourSeconds * config.tickRate;
  // Refined fuel that turrets burn, or that is lost with them, is not on it.
  const { sure, maybe } = ammoUsed(before.ammo.stores, events, cfg, b);
  const worthOf = (goods: Goods): number => Object.keys(goods).reduce((sum, item) => sum + (goods[item] ?? 0) * (cfg.items[item]?.fuel ?? 0), 0);
  const all = Object.keys(cfg.items).reduce((sum, item) => sum + (gone(item) - (spent[item] ?? 0)) * (cfg.items[item]?.fuel ?? 0), 0) - worthOf(sure);
  const ran = before.burns > 0 || b.fuel.running || events.some((e) => e.type === 'generator.started');
  const most = (ran ? tierOf({ b, cfg }).burns : 0) + (rolls(b) || before.rolls ? cfg.fuel.perHour + cfg.fuel.perModule * Math.max(0, b.joined.length - cfg.start.modules.length) : 0);
  const fits = (taken: number): boolean => {
    const burnt = before.fire + taken * hourly - b.fuel.fire;
    return burnt >= (b.fuel.running ? before.burns : 0) && burnt <= most;
  };
  if (!fits(all) && !fits(all - worthOf(maybe))) out.push(`${all} worth of fuel went on the fire, which went from ${before.fire} to ${b.fuel.fire}`);
  if (studied(b, config) < before.studied || before.found.some((id, i) => b.research.done[i] !== id)) out.push('research went back');
  out.push(...checkDefenceStep(before.defence, events, world, config), ...checkAmmoStep(before.ammo, events, world, config));
  return out;
}

export interface BattleMark {
  /** Shots left in the store of each turret. */
  ammo: AmmoMark;
  used: Goods;
  heaps: Goods;
  /** The devices with a piece begun. */
  begun: number[];
  /** What plans had not got yet, of all that machines make. */
  owed: Goods;
  /** Turrets of each kind on the walls, wrecks as well. */
  mounts: Goods;
  fire: number;
  /** What the generator burns an hour, 0 while it is stopped. */
  burns: number;
  rolls: boolean;
  studied: number;
  found: string[];
  leverDown: boolean;
  raid: boolean;
  /** Did somebody call for help? */
  calls: boolean;
  /** Work done on each repair of a wreck, by job id. */
  repairs: Record<string, number>;
  damage: Record<string, number>;
  /** Temperature of each monster, by id. */
  heat: Record<string, number>;
  /** How long each flame turret has burned in its go, and when last. */
  fires: Record<string, Fire>;
  /** What lies broken and what stands where; only while the lever is down, for only then must it stay so. */
  wrecks: string[];
  mountWrecks: string[];
  buildings: string;
  aiming: Record<string, TurretAim>;
  loading: Record<string, number>;
  shells: Shell[];
  /** Where the machine is. */
  place: { x: number; y: number };
  /** Fuel in the generator and pieces dug, both of which only change on certain ticks. */
  phase: BattleState['travel']['phase'];
  records: number;
  loads: Loads;
  /** Those that have the evening off, and those of them with nothing on their hands. */
  offDuty: number[];
  resting: number[];
  /** Those on the open part of the deck. */
  onOpen: number[];
  /** Those on the machine, and whether anybody may leave it now. */
  aboard: number[];
  /** Where those lie that are down. */
  lying: Record<string, { x: number; y: number }>;
  /** How well each was, and whether it lay. */
  health: Record<string, { hp: number; lies: boolean }>;
  /** Those that are being carried. */
  carried: number[];
  /** Tiles that plans are for. */
  planned: TileIndex[];
  /** What was dug so far, and what each of those at a rock or vein has in its paws. */
  dug: Goods;
  digging: Record<string, Goods>;
  /** Pieces left in what each of those is at, by ground; the last one has not been counted there before. */
  seam: Record<string, number>;
  /** Tiles on which somebody builds or raises a wall. */
  walling: TileIndex[];
  /** Pieces otters were still to take from each tile. */
  picked: Record<string, number>;
  /** Which joined modules are closed. */
  closed: boolean[];
  /** What is left for standing in this dark era; -1 in the light. */
  credit: number;
  skills: SkillMark;
  defence: DefenceMark;
  /** The rigs over a field from which everything is pumped, by id, and how far the piece is that each is at. */
  plain: Record<string, number>;
}

/** The rigs over a field from which everything is pumped, and how far the piece is that each is at. */
function overDry(b: BattleState, cfg: BattleConfig, width: number): Record<string, number> {
  return Object.fromEntries(b.objects.flatMap((o) => {
    if (!objectDef(cfg, o).onHull) return [];
    const out = [1, -1, width, -width].find((x) => !onDeck(b, width, o.tile + x)) ?? 0;
    const before = o.tile + out;
    const key = fieldKey(cfg, (before % width) + b.travel.x, Math.floor(before / width) + b.travel.y);
    return leftInField(cfg, b, key) <= 0 ? [[String(o.id), o.progress]] : [];
  }));
}

/** Has it a job, a place at a machine, a plot or a trip? */
function atWork(o: Otter): boolean {
  return o.job >= 0 || o.device >= 0 || o.dig !== null || o.plot >= 0 || o.haul !== null || o.carry !== null;
}

/** Progress of a device in one tick at full power, with nothing that makes it faster. */
const PLAIN_PACE = 1000;

/** Everything that only passing time may change: where everybody is, how far the machine has driven, how far the work on each plan is. */
function markTime(b: BattleState): { movers: Map<string, string>; driven: string; work: Map<number, string> } {
  const place = ({ x, y, toX, toY, cost, progress }: Stride): string => [x, y, toX, toY, cost, progress].join(' ');
  const { x, y, step, gone } = b.travel;
  return {
    movers: new Map([...b.otters.map((o): [string, string] => [`otter ${o.id}`, place(o)]), ...b.monsters.map((m): [string, string] => [`monster ${m.id}`, `${place(m)} ${m.hp} ${m.heat}`])]),
    driven: JSON.stringify([x, y, step, gone]),
    work: new Map(b.jobs.map((j) => [j.id, `${j.done} ${JSON.stringify(j.got)}`])),
  };
}

/**
 * Carries out `give`, orders without a tick (`Sim.order`), and says what moved although no time has passed. What an order
 * takes away or adds is no movement.
 */
export function checkBattleOrder(world: World, give: () => void): string[] {
  const { battle: b } = world.state;
  if (!b) return [];
  const before = markTime(b);
  give();
  const after = markTime(b);
  const out: string[] = [];
  for (const [who, was] of before.movers) if (after.movers.get(who) !== was) out.push(`an order moved ${who}: ${was} -> ${after.movers.get(who)}`);
  for (const [id, was] of before.work) if ((after.work.get(id) ?? was) !== was) out.push(`an order worked on plan ${id}: ${was} -> ${after.work.get(id)}`);
  if (after.driven !== before.driven) out.push(`an order drove the machine: ${before.driven} -> ${after.driven}`);
  return out;
}

/** What `checkBattleStep` looks at before a tick and after it. */
type StepMark = Pick<BattleMark, 'raid' | 'plain' | 'phase' | 'aboard' | 'offDuty' | 'credit' | 'damage' | 'repairs' | 'wrecks' | 'mountWrecks' | 'buildings'>;

function markStep(b: BattleState, world: World, config: GameConfig): StepMark {
  const { base, mount, width } = world.state.map;
  // Only what stands while the lever is down is compared.
  const wrecks = (layer: Record<string, { wrecked: boolean }>): string[] => (b.leverDown ? Object.entries(layer).flatMap(([key, x]) => (x.wrecked ? [key] : [])) : []);
  return {
    raid: b.raid !== null,
    plain: overDry(b, config.battle, width),
    phase: b.travel.phase,
    aboard: b.otters.filter((o) => onDeck(b, width, o.y * width + o.x) && (o.cost === 0 || onDeck(b, width, o.toY * width + o.toX))).map((o) => o.id),
    offDuty: b.otters.filter((o) => dutyOf(config, calendarTick(b, world.clock), o) === 'free' && !takesWork(config, b, world.clock, o)).map((o) => o.id),
    credit: b.era.dark ? b.era.credit : -1,
    damage: { ...b.damage },
    repairs: Object.fromEntries(b.jobs.filter((j) => j.kind === 'repair' && j.needed > 0).map((j) => [String(j.id), j.done])),
    wrecks: wrecks(base),
    mountWrecks: wrecks(mount),
    buildings: b.leverDown ? JSON.stringify([Object.keys(base), Object.keys(mount), b.objects.map((o) => [o.id, o.tile, o.turned])]) : '',
  };
}

/** What the next tick is compared with (`checkBattleStep`). */
export function markBattle(b: BattleState, world: World, config: GameConfig): BattleMark {
  const { base, mount, width } = world.state.map;
  const step = markStep(b, world, config);
  const owed = owing(b, config.battle);
  return {
    ...step,
    skills: markSkills(b),
    ammo: markAmmo(b, world, config),
    used: { ...b.used },
    heaps: leftOutside(b),
    begun: b.objects.flatMap((o) => (o.progress > 0 ? [o.id] : [])),
    owed: Object.fromEntries(Object.keys(b.targets).map((item) => [item, owed(item)])),
    fire: b.fuel.fire,
    burns: b.fuel.running ? tierOf({ b, cfg: config.battle }).burns : 0,
    rolls: rolls(b),
    studied: studied(b, config),
    found: [...b.research.done],
    leverDown: b.leverDown,
    calls: b.rescue.signal !== null,
    heat: Object.fromEntries(b.monsters.map((m) => [String(m.id), m.heat])),
    fires: Object.fromEntries(Object.entries(b.fires ?? {}).map(([k, v]) => [k, { ...v }])),
    mounts: mountsOf(mount),
    closed: b.joined.map((m) => m.closed),
    aiming: Object.fromEntries(Object.entries(b.aiming).map(([k, v]) => [k, { ...v }])),
    loading: { ...b.loading },
    shells: b.shells.map((s) => ({ ...s })),
    place: { x: b.travel.x, y: b.travel.y },
    records: b.records.length,
    loads: tileLoads(b, config.battle),
    planned: b.jobs.map((j) => j.tile),
    defence: markDefence(world),
    dug: { ...b.dug },
    digging: Object.fromEntries(b.otters.filter((o) => o.dig).map((o) => [String(o.id), o.carry ? { [o.carry.item]: o.carry.amount } : {}])),
    seam: Object.fromEntries(b.otters.flatMap((o) => {
      const key = o.dig ? groundKey(b, o.dig.tile, width) : '';
      return key in b.land.left ? [[key, b.land.left[key] as number]] : [];
    })),
    walling: b.jobs.filter((j) => j.layer === 'base' && j.kind !== 'demolish' && config.buildings[j.def]?.blocksMove === true && (base[String(j.tile)]?.wrecked ?? true)).map((j) => j.tile),
    picked: pickedFrom(b),
    resting: b.otters.filter((o) => step.offDuty.includes(o.id) && !atWork(o)).map((o) => o.id),
    carried: b.otters.flatMap((o) => (o.care?.kind === 'carry' && o.care.holding ? [o.care.patient] : [])),
    onOpen: b.otters.filter((o) => onDeck(b, width, o.y * width + o.x) && !isInside(b, width, o.y * width + o.x)).map((o) => o.id),
    lying: Object.fromEntries(b.otters.filter((o) => o.down).map((o) => [String(o.id), { x: o.x, y: o.y }])),
    health: Object.fromEntries(b.otters.map((o) => [String(o.id), { hp: o.hp, lies: o.down || o.asleep }])),
  };
}

/**
 * No wall that is finished takes the way to the generator from an otter: over the deck, or while the machine stands over
 * the ground, which counts as one place here.
 */
function checkWays(walling: readonly TileIndex[], world: World, config: GameConfig): string[] {
  const b = world.state.battle as BattleState;
  const { base } = world.state.map;
  const raised = walling.filter((t) => base[String(t)]?.wrecked === false && config.buildings[base[String(t)]?.def ?? '']?.blocksMove === true);
  if (raised.length === 0) return [];
  const [then, now] = [homeFloor(raised, true, world, config), homeFloor([], true, world, config)];
  return b.otters.filter((o) => then(o) && !now(o)).map((o) => `otter ${o.id} is cut off by the wall raised at ${raised.join(', ')}`);
}

/** Who has a way to the generator, as if nothing stood on the tiles `without`: over the deck alone, or while the machine stands over the ground as well. */
function homeFloor(without: readonly TileIndex[], ground: boolean, world: World, config: GameConfig): (o: Otter) => boolean {
  const b = world.state.battle as BattleState;
  const { width, base } = world.state.map;
  const cfg = config.battle;
  const heart = b.objects.find((o) => objectDef(cfg, o).fuelStore);
  if (!heart) return () => true;
  const solid = new Set(b.objects.filter((o) => objectDef(cfg, o).blocksMove).flatMap((o) => footprint(objectDef(cfg, o), o.tile, o.turned, width)));
  const beside = footprint(objectDef(cfg, heart), heart.tile, heart.turned, width).flatMap((t) => [t + 1, t - 1, t + width, t - width]);
  const open = (t: TileIndex): boolean => {
    const what = base[String(t)];
    return onDeck(b, width, t) && !solid.has(t) && (without.includes(t) || !what || what.wrecked || what.door !== null);
  };
  let floor = flood(width, beside.filter(open), open);
  const shut = new Set(ground ? enclosedBy(b, width) : []);
  const rim = ground && b.travel.phase === 'anchored' ? [b.deck, ...b.joined].flatMap((m) => Array.from({ length: b.deck.size ** 2 }, (_, i) => (m.y + Math.floor(i / b.deck.size)) * width + m.x + (i % b.deck.size))).filter((t) => open(t) && [1, -1, width, -width].some((by) => !onDeck(b, width, t + by) && !shut.has(t + by))) : [];
  const out = rim.some((t) => floor.has(t));
  if (out) floor = flood(width, [...floor, ...rim], open);
  // A bed is no floor, but it is beside some.
  return (o) => {
    const t = o.y * width + o.x;
    return onDeck(b, width, t) ? floor.has(t) || (solid.has(t) && [1, -1, width, -width].some((by) => floor.has(t + by))) : out;
  };
}

/**
 * What a tick did to the monsters. Some of every hit gets through, so nothing is hurt less than that and nothing more than
 * by all that was fired; fire heats and never hurts at once; nothing gets hotter without a flame, which never burns while
 * the anchor folds or is lowered, never farther than it reaches, never longer than its time in one go, and never in its rest.
 */
export function checkHeat(before: BattleMark, events: readonly GameEvent[], world: World, config: GameConfig): string[] {
  const b = world.state.battle;
  if (!b) return [];
  const { weapons } = config.battle;
  const out = checkSkillStep(before.skills, events, world, config);
  const flames = events.flatMap((e) => (e.type === 'flame' ? [e] : []));
  for (const e of flames) {
    const weapon = weapons[e.weapon];
    const mount = world.state.map.mount[String(e.shooter)];
    if (anchorMoves(b.travel) || weapon?.fire !== 'flame' || mount?.def !== e.weapon || mount.wrecked) out.push(`a flame from tile ${e.shooter} that cannot burn`);
    // By itself it looks for nobody beyond its range; pointed at a place it may heat further, and the place may be anywhere.
    else if (b.raid && b.byPlace?.[String(e.shooter)] !== e.y * world.state.map.width + e.x && (e.x - e.fromX) ** 2 + (e.y - e.fromY) ** 2 > weapon.range ** 2) out.push(`the flame on tile ${e.shooter} aims too far`);
    if (!weapon) continue;
    const { tickRate } = config;
    const [was, is] = [before.fires[String(e.shooter)], b.fires?.[String(e.shooter)]];
    if (!is || is.burnt > weapon.burnSeconds * tickRate) out.push(`the flame on tile ${e.shooter} has burned for ${is?.burnt} ticks in one go`);
    // Less than another burst was left to it, and the rest is not over.
    if (was && was.burnt > (weapon.burnSeconds - weapon.shotSeconds) * tickRate && world.clock.tick - 1 - was.last < weapon.restSeconds * tickRate) out.push(`the flame on tile ${e.shooter} burns in its rest`);
  }
  for (const m of b.monsters) {
    if (m.heat > (before.heat[String(m.id)] ?? 0) && !flames.some((e) => (m.x - e.fromX) ** 2 + (m.y - e.fromY) ** 2 <= (weapons[e.weapon]?.heatRange ?? 0) ** 2)) out.push(`monster ${m.id} got hotter without a flame`);
  }
  return out;
}

/** Damage of one strike on a wall: never more than the decided most a crowd can add, and what a door of the hull lacks. */
export function checkStrikes(events: readonly GameEvent[], config: GameConfig): string[] {
  const { monsters, push, gate } = config.battle;
  const most = (Math.max(...Object.values(monsters).map((m) => m.wallDamage)) * push.cap) / gate.doorHealth;
  return events.flatMap((e) => (e.type === 'wall.struck' && !(e.damage > 0 && e.damage <= most + 1e-9) ? [`a strike of ${e.damage} on tile ${e.tile}`] : []));
}

/**
 * In a tick that starts and ends in a raid, repairs go no faster than one otter's decided speed. In one that starts
 * and ends with the lever down, nothing is repaired, built or moved. A turret that has power keeps it for its hold time
 * while it has a target, and one that had no target aims for its whole reload time. No raid starts in the quiet time.
 */
export function checkBattleStep(before: BattleMark, world: World, config: GameConfig): string[] {
  const b = world.state.battle;
  if (!b) return [];
  const after = markStep(b, world, config);
  const out = checkHeaps(before.loads, before.planned, before.picked, world, config);
  out.push(...checkWays(before.walling, world, config));
  // What is dug out is counted. One that was called to a trip in this tick may have taken something up elsewhere.
  const diggers = b.otters.filter((o) => before.digging[String(o.id)] && !o.haul);
  if (diggers.every((o) => o.carry || !Object.keys(before.digging[String(o.id)] ?? {}).length)) {
    const got: Goods = {};
    for (const o of diggers) if (o.carry) got[o.carry.item] = (got[o.carry.item] ?? 0) + o.carry.amount - (before.digging[String(o.id)]?.[o.carry.item] ?? 0);
    for (const item of Object.keys(got)) {
      // The rig counts what it brings in as well.
      const counted = (b.dug[item] ?? 0) - (before.dug[item] ?? 0);
      if (counted < (got[item] as number)) out.push(`${got[item]} ${item} dug, ${counted} counted`);
    }
  }
  // What is dug out is marked no more: the bare ground under it is another order.
  for (const [key, left] of Object.entries(before.seam)) if (left > 0 && b.land.left[key] === 0 && b.land.marked[key]) out.push(`the ground at ${key} is dug out and still marked`);
  // A field from which everything is pumped makes no rig faster.
  for (const [id, was] of Object.entries(before.plain)) {
    const now = after.plain[id];
    if (now !== undefined && now - was > PLAIN_PACE) out.push(`object ${id} pumps faster over a field that is dry`);
  }
  // Health comes back only to one that lies and does not bleed (docs/design/body-rooms-care.md, 19.2).
  for (const o of b.otters) {
    const was = before.health[String(o.id)];
    if (!was || o.hp <= was.hp) continue;
    if (o.bleeding > 0 || !(was.lies || o.down || o.asleep)) out.push(`otter ${o.id} gets better from ${was.hp} to ${o.hp}: bleeds ${o.bleeding}, lay ${was.lies}`);
  }
  // One that is down moves only in the arms of another.
  for (const o of b.otters) {
    const lay = before.lying[String(o.id)];
    if (lay && o.down && (o.cost > 0 || o.x !== lay.x || o.y !== lay.y) && !b.otters.some((x) => x.care?.patient === o.id && x.care.kind === 'carry') && !before.carried.includes(o.id) && o.bed < 0) out.push(`otter ${o.id} is down and moves by itself`);
  }
  // Nobody steps off the machine in a raid, when it is about to leave, nor from the last hours before the dark on; only for one that lies there.
  const hours = config.battle.time.hourSeconds * config.tickRate;
  const { lightDays, darkDays, warningHours } = config.battle.era;
  const since = (b.startTick + world.clock.tick - 1) % ((lightDays + darkDays) * config.battle.time.hoursPerDay * hours);
  const late = config.battle.era.on && since >= (lightDays * config.battle.time.hoursPerDay - warningHours) * hours;
  for (const o of b.otters) {
    if (!before.aboard.includes(o.id) || after.aboard.includes(o.id) || o.down) continue;
    const helps = o.care !== null && !before.raid;
    if (b.travel.phase === 'anchored' && (before.onOpen.includes(o.id) || !((before.raid && b.raid) || ((late || b.travel.leaving) && !helps)))) continue;
    // From the open part, and from one that no way over the deck joins to the generator, the way inside may lead over the ground.
    if (b.travel.phase !== 'anchored' || !onDeck(b, world.state.map.width, o.y * world.state.map.width + o.x) || homeFloor([], false, world, config)(o)) out.push(`otter ${o.id} goes out at the wrong time`);
  }
  // The machine never sets out while somebody could still come in over the ground who will be cut off on the road.
  if (before.phase === 'anchored' && after.phase === 'folding' && !b.raid) {
    // (The check of the ground asks as if it still stood.)
    const standing = { ...world, state: { ...world.state, battle: { ...b, travel: { ...b.travel, phase: 'anchored' as const } } } };
    const [deck, round] = [homeFloor([], false, world, config), homeFloor([], true, standing, config)];
    for (const o of b.otters) if (round(o) && !deck(o)) out.push(`the machine leaves with otter ${o.id} cut off`);
  }
  // The watch is kept by one that is up, and by nobody who is too tired for it.
  const keeper = b.otters.find((o) => o.id === b.era.keeper);
  if (b.era.keeper >= 0 && !(keeper && b.era.dark && !keeper.down && keeper.rest >= config.battle.era.watch.keep - 1)) out.push(`otter ${b.era.keeper} keeps the watch and should not: rest ${keeper?.rest}, down ${keeper?.down}`);
  // The evening is free: only urgent fuel, care, what a raid has damaged, rounds for a turret in a raid and an order by hand begin something then.
  for (const o of b.otters) {
    if (!before.resting.includes(o.id) || !after.offDuty.includes(o.id) || !atWork(o) || o.care || o.errand || (b.raid && o.haul?.to.at === 'mount')) continue;
    const id = o.job >= 0 ? o.job : o.haul?.to.at === 'job' ? o.haul.to.id : -1;
    const job = b.jobs.find((j) => j.id === id);
    const mends = job && job.kind === 'repair' && (job.layer === 'mount' || isOuterTile(b, world.state.map.width, job.tile));
    const to = o.haul?.to.at === 'object' ? b.objects.find((x) => x.id === o.haul?.to.id) : undefined;
    if (!mends && !(to && objectDef(config.battle, to).fuelStore)) out.push(`otter ${o.id} has the evening off and begins ${o.job >= 0 ? `job ${o.job}` : o.device >= 0 ? `at device ${o.device}` : o.dig ? 'to dig' : o.plot >= 0 ? `plot ${o.plot}` : `a trip with ${o.haul?.item}`}`);
  }
  if (before.closed.some((closed, i) => closed && b.joined[i]?.closed !== true)) out.push('a closed module is open again');
  // Standing in the dark uses the credit up tick by tick; nothing gives any back.
  if (before.credit >= 0 && after.credit >= 0 && (after.credit > before.credit || after.credit < before.credit - 1)) out.push(`the credit went from ${before.credit} to ${after.credit}`);
  if (after.phase === 'moving' && before.phase === 'moving' && before.credit >= 0 && after.credit >= 0 && after.credit !== before.credit) out.push('driving used the credit');
  if (before.raid && after.raid) {
    const { monsters, raids, work } = config.battle;
    const blow = monsters[raids.monster];
    const most = blow ? (work.repairRatio * blow.wallDamage) / blow.strikeSeconds / config.tickRate + 1e-9 : 0;
    for (const key of Object.keys(before.damage)) {
      if (world.state.map.base[key]?.wrecked !== false) continue;
      const mended = (before.damage[key] as number) - (after.damage[key] ?? 0);
      if (mended > most) out.push(`tile ${key} got ${mended} health back in one tick of a raid`);
    }
    for (const id of Object.keys(after.repairs)) {
      const done = (after.repairs[id] as number) - (before.repairs[id] ?? 0);
      if (done > 1 + 1e-6) out.push(`repair ${id} went ${done} ticks ahead in one tick of a raid`);
    }
  }
  if (!before.calls && b.rescue.signal) out.push(...checkRescue(world, config, true));
  // One raid at a time, whatever it is about.
  if (before.raid && before.records < b.records.length) out.push('a raid came while another one was on');
  const { weapons, power, era, raids, time } = config.battle;
  // The tick that this step was.
  const tick = world.clock.tick - 1;
  const hold = Math.round(power.holdSeconds * config.tickRate);
  // What the home leaves over comes and goes, so this holds only while all of it is theirs.
  for (const key of before.leverDown && b.leverDown && b.fuel.running ? Object.keys(before.aiming) : []) {
    const was = before.aiming[key] as TurretAim;
    const is = b.aiming[key];
    if (is && was.onSince >= 0 && tick - was.onSince < hold && is.onSince < 0 && is.reload === was.reload) out.push(`turret ${key} lost its power after ${tick - was.onSince} ticks`);
  }
  // A shell in the air stays with the hull, or with the ground, which passes by what is driven.
  const [east, south] = [b.travel.x - before.place.x, b.travel.y - before.place.y];
  const flying = before.shells.filter((s) => s.land > tick);
  for (const [i, s] of flying.entries()) {
    const now = b.shells[i];
    const [x, y] = s.ground ? [s.x - east, s.y - south] : [s.x, s.y];
    if (b.raid && !(now && now.land === s.land && now.ground === s.ground && now.x === x && now.y === y)) out.push(`a shell for ${x},${y} is ${now ? `on its way to ${now.x},${now.y}` : 'gone'}`);
  }
  /** Ticks from shot to shot of the turret there; a flame burns in whole ones. */
  const between = (key: string): number => {
    const weapon = weapons[world.state.map.mount[key]?.def ?? ''];
    const exact = (weapon?.shotSeconds ?? 0) * config.tickRate;
    return weapon?.fire === 'flame' ? Math.round(exact) : exact;
  };
  for (const [key, left] of Object.entries(b.loading ?? {})) {
    const full = between(key);
    if (left < (before.loading[key] ?? before.aiming[key]?.reload ?? full) - 1) out.push(`turret ${key} reloads faster than time passes`);
  }
  for (const key of Object.keys(b.aiming)) {
    const full = between(key);
    if (!before.aiming[key] && (b.aiming[key] as TurretAim).reload < (before.loading[key] ?? full)) out.push(`turret ${key} had no target and is half ready to fire`);
  }
  if (before.records < b.records.length && era.on) {
    const hour = time.hourSeconds * config.tickRate;
    const cycle = (era.lightDays + era.darkDays) * time.hoursPerDay * hour;
    const now = b.startTick + tick;
    const into = now % cycle;
    if (into >= era.lightDays * time.hoursPerDay * hour - raids.quietBeforeHours * hour || (now >= cycle && into < raids.quietHours * hour)) out.push('a raid started in the quiet time');
  }
  if (!before.leverDown || !b.leverDown) return out;
  for (const key of Object.keys(before.damage)) {
    const wrecked = world.state.map.base[key]?.wrecked === true;
    if (!wrecked && (after.damage[key] ?? 0) < (before.damage[key] as number)) out.push(`tile ${key} was repaired in combat`);
  }
  for (const key of before.wrecks) if (!after.wrecks.includes(key)) out.push(`wreck ${key} was fixed in combat`);
  for (const key of before.mountWrecks) if (!after.mountWrecks.includes(key)) out.push(`turret ${key} was fixed in combat`);
  if (after.buildings !== before.buildings) out.push('something was built or moved in combat');
  return out;
}

/** Faults that the game mends by itself, and that no test run may show. */
export function checkFaults(events: readonly GameEvent[]): string[] {
  return events.flatMap((e) => (e.type === 'raid.stuck' ? [`raid ${e.raid} got stuck with ${JSON.stringify(e.monsters)}`] : []));
}

/** Worn-out otters walk slower, and there are corners on the way. */
const WALK_SLACK = 2;

const EIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

/** No place at a wall stays free for longer while somebody of a crowd could step up to it. */
export const HOLE_SECONDS = 2;

/**
 * Can this plan be finished with what is aboard, all of it for this one plan alone? Goods in the places of other plans and
 * in the trays of benches count, those in a piece that is begun do not, but the piece does.
 */
function couldStand(b: BattleState, cfg: BattleConfig, config: GameConfig, cost: Goods): boolean {
  const left: Goods = {};
  for (const item of Object.keys(cfg.items)) left[item] = (b.made[item] ?? 0) - (b.used[item] ?? 0);
  const benches = b.objects.filter((o) => cfg.objects[o.def]?.device?.recipes && !cfg.objects[o.def]?.device?.dishes);
  for (const o of b.objects) {
    const def = cfg.objects[o.def];
    if (!benches.includes(o) && (def?.device || def?.fuelStore)) for (const item of Object.keys(o.holds)) left[item] = (left[item] ?? 0) - (o.holds[item] ?? 0);
    const takes = benches.includes(o) && o.progress > 0 ? (def?.device?.recipes?.[o.makes]?.takes ?? {}) : {};
    if (Object.keys(takes).length === 0 || Object.keys(takes).some((item) => (o.holds[item] ?? 0) < (takes[item] ?? 0))) continue;
    for (const item of Object.keys(takes)) left[item] = (left[item] ?? 0) - (takes[item] ?? 0);
    if (o.on) left[o.makes] = (left[o.makes] ?? 0) + 1;
  }
  const draw = (item: string, amount: number): boolean => {
    const have = Math.min(amount, Math.max(0, left[item] ?? 0));
    left[item] = (left[item] ?? 0) - have;
    if (have === amount) return true;
    const maker = benches.find((o) => o.on && cfg.objects[o.def]?.device?.makes.includes(item));
    const need = config.buildings[item] ? (cfg.structures[item]?.needs ?? '') : '';
    const takes = maker && (need === '' || b.research.done.includes(need)) ? (cfg.objects[maker.def]?.device?.recipes?.[item]?.takes ?? {}) : {};
    return Object.keys(takes).length > 0 && Object.keys(takes).every((x) => draw(x, (amount - have) * (takes[x] ?? 0)));
  };
  return Object.keys(cost).every((item) => draw(item, cost[item] ?? 0));
}

/**
 * Nobody stands about while there is something to do that the player has asked for: with an idle otter whose working hours
 * these are, a plan that all goods aboard would do for and that is next in the line gets on within `HOURS`, and what is marked for digging is dug when
 * there is a way to it and room for a load. Feed it the open battle every now and then.
 */
export class IdleWatch {
  private static readonly HOURS = 1;
  private plans = { tick: -1, mark: '' };
  private digs = -1;

  check(g: Board): string[] {
    const { b, cfg, config, clock } = g;
    const now = clock.tick;
    const long = IdleWatch.HOURS * cfg.time.hourSeconds * config.tickRate;
    const out: string[] = [];
    const idle = b.raid || b.leverDown ? [] : b.otters.filter((o) => o.idle && !o.down && !o.asleep && o.outfit === 'work' && takesWork(config, b, clock, o) && o.exhaustion < cfg.day.exhaustion.wornOutFrom);
    const works = idle.some((o) => o.marks.construction !== 'never' && o.marks.crafting !== 'never');
    const open = (j: BattleState['jobs'][number]): boolean => j.otter < 0 && j.layer !== 'deck' && j.kind === 'build' && jobOpen(g, j) && !noPlaceFor(g, j);
    const waits = works ? this.next(g).filter((j) => open(j) && couldStand(b, cfg, config, j.cost)) : [];
    const benches = b.objects.filter((o) => cfg.objects[o.def]?.device?.recipes);
    const mark = JSON.stringify([b.jobs.map((j) => [j.id, j.got, j.done]), benches.map((o) => [o.holds, o.progress]), b.otters.map((o) => (o.haul?.to.at === 'job' || o.haul?.clears !== undefined || o.device >= 0 ? [o.x, o.y, o.carry] : 0))]);
    if (waits.length === 0 || mark !== this.plans.mark) this.plans = { tick: now, mark };
    else if (now - this.plans.tick > long) out.push(`nothing gets on although there is enough for ${waits.map((j) => `${j.def} ${j.id}`).join(', ')} and ${idle.map((o) => o.id).join(', ')} stand about`);

    const digs = idle.some((o) => {
      if (o.marks.mining === 'never' || !canGoOut(g)) return false;
      const reach = reachOf(g, o);
      return Object.keys(b.land.marked).some((key) => {
        const tile = tileOfGround(b, key, g.d.width, g.d.height);
        if (b.otters.some((x) => x.dig?.tile === tile || (x.errand?.at === 'dig' && x.errand.id === tile))) return false;
        return EIGHT.some(([dx, dy]) => !onDeck(b, g.d.width, tile + dy * g.d.width + dx) && reach.of(tile + dy * g.d.width + dx) < FAR) && this.roomFor(g) >= (1 + b.otters.filter((x) => x.dig || x.carry).length) * cfg.goods.carryVolume;
      });
    });
    if (!digs) this.digs = now;
    else if (now - this.digs > long) out.push(`nobody digs what is marked, and ${idle.map((o) => o.id).join(', ')} stand about`);
    return out;
  }

  /** The plans that nobody stands before in the line: none ahead of them takes any of the kinds that they need. */
  private next({ b, cfg }: Board): BattleState['jobs'] {
    const rank = (j: BattleState['jobs'][number]): number => (b.otters.some((o) => o.errand?.at === 'job' && o.errand.id === j.id) ? 0 : j.kind === 'repair' ? 1 : 2);
    const recipes: Record<string, { takes: Goods }> = Object.assign({}, ...Object.values(cfg.objects).map((o) => o.device?.recipes ?? {}));
    const kinds = (goods: Goods): string[] => Object.keys(goods).flatMap((item) => [item, ...kinds(recipes[item]?.takes ?? {})]);
    const taken = new Set<string>();
    return [...b.jobs]
      .sort((p, q) => rank(p) - rank(q) || (p.stroke ?? p.id) - (q.stroke ?? q.id) || p.id - q.id)
      .filter((j) => {
        const own = kinds(j.cost);
        const free = !own.some((item) => taken.has(item));
        for (const item of own) taken.add(item);
        return free;
      });
  }

  /** Volume that is free on the bare floor, on tiles that nothing lies on yet. */
  private roomFor(g: Board): number {
    const { b, cfg } = g;
    const { width } = g.d;
    const taken = new Set(b.objects.flatMap((o) => footprint(objectDef(cfg, o), o.tile, o.turned, width)));
    let sum = 0;
    for (let tile = 0; tile < g.d.deck.length; tile++) if (g.d.deck[tile] === 1 && isFloor(b, width, tile) && !taken.has(tile) && !g.map.base[String(tile)] && !b.crops[String(tile)] && !b.stock[String(tile)] && !b.jobs.some((j) => j.layer !== 'deck' && jobTiles(g, j).includes(tile))) sum += cfg.goods.floorVolume;
    return sum;
  }
}

/**
 * Nobody is stuck: an otter that has a job, a trip or a machine gets somewhere with it. Feed it every world in turn; it
 * complains once an otter has gone on for `limit` seconds without moving, carrying, or getting on with its work.
 */
export class StuckWatch {
  /** What the checks have worked out about the ground of this game (`checkBattle`). */
  readonly known: Known = nothingKnown();
  private readonly since = new Map<number, { tick: number; mark: string }>();
  /** What each otter was told to do first, as of the last tick. */
  private errands = new Map<number, string>();
  /** What an otter was after last, when it dropped what, and when it took something up again too soon. */
  private readonly habits = new Map<number, { doing: string; dropped: Map<string, number>; again: number[]; starts: number[] }>();
  /** What an otter began in the last hour and gave up again with nothing done, oldest first. */
  private readonly vain = new Map<number, { what: string; tick: number; from: string; done: boolean; list: { what: string; tick: number }[] }>();
  /** Free places of crowds with a pusher right behind them, by place and tile: since when. */
  private readonly gaps = new Map<string, number>();
  /** Since when everybody is called aboard, and who has been there meanwhile. */
  private called: { tick: number; home: Set<number> } | null = null;
  /** Seconds an otter has been down although somebody could help it. */
  private readonly helpless = new Map<number, number>();
  private last = -1;
  private readonly rescue: RescueWatch;
  /** The device each otter has its place at, and the places it took in the last hour without finishing anything. */
  private readonly seated = new Map<number, { device: number; lever: boolean; progress: number; made: boolean; vain: { device: number; tick: number }[] }>();
  /** Whether the game gives a device its power, and when that changed last. */
  private readonly switched = new Map<number, { on: boolean; by: string; was: string; cold: number; ticks: number[] }>();

  constructor(
    private readonly config: GameConfig,
    private readonly limit = 60,
  ) {
    this.rescue = new RescueWatch(config);
  }

  /** A crowd closes up: nobody pushes for long with a free place of its crowd right in front of it. */
  private openGaps(world: World): string[] {
    const b = world.state.battle;
    if (!b) return [];
    if (b.places.length === 0) {
      this.gaps.clear();
      return [];
    }
    const { meta, state: { map } } = world;
    const cfg = this.config.battle;
    const { width } = map;
    const taken = new Set(b.monsters.flatMap((m) => (m.role === 'toCrowd' ? [m.crowdTile] : m.role === 'walk' || m.role === 'stepUp' ? [] : [m.y * width + m.x])));
    const enclosed = new Set(enclosedBy(b, width));
    const furniture = new Set(b.objects.flatMap((o) => (objectDef(cfg, o).blocksMove ? footprint(objectDef(cfg, o), o.tile, o.turned, width) : [])));
    const blocked = (t: TileIndex): boolean => {
      if (enclosed.has(t) || furniture.has(t)) return true;
      const base = map.base[String(t)];
      if (base && !base.wrecked && !base.door?.open) return true;
      return b.otters.some((o) => !o.down && o.y * width + o.x === t) || (!onDeck(b, width, t) && cfg.terrain[standingAt(cfg, meta.seed, b, t, width, this.known)]?.blocksMove === true);
    };
    const stepped = new Set(b.places.map((p) => p.tile));
    /** Ground outside the hull that a monster can stand on, or the open part of the deck. */
    const clear = (t: TileIndex): boolean => !isInside(b, width, t) && !blocked(t);
    const isWall = (t: TileIndex): boolean => {
      const base = onDeck(b, width, t) ? map.base[String(t)] : undefined;
      return base !== undefined && !base.wrecked && !base.door?.open;
    };
    const open = new Set<string>();
    const out: string[] = [];
    for (const p of b.places) {
      const back = p.tile - p.wall;
      const fan = crowdTiles(cfg.push.rows, p.tile, p.wall, width, () => true);
      for (const id of p.pushers) {
        const m = b.monsters.find((x) => x.id === id);
        const front = m ? m.y * width + m.x - back : -1;
        if (m?.role !== 'push') continue;
        // A free place at any wall within one step of a pusher outside.
        for (const [dx, dy] of isInside(b, width, m.y * width + m.x) ? [] : EIGHT) {
          const t = (m.y + dy) * width + m.x + dx;
          if (taken.has(t) || stepped.has(t) || !clear(t) || (dx !== 0 && dy !== 0 && (!clear(m.y * width + m.x + dx) || !clear((m.y + dy) * width + m.x)))) continue;
          if (![1, -1, width, -width].some((o) => isWall(t + o))) continue;
          const key = `hole ${t}`;
          open.add(key);
          const since = this.gaps.get(key) ?? world.clock.tick;
          this.gaps.set(key, since);
          if (world.clock.tick - since > HOLE_SECONDS * this.config.tickRate) out.push(`the place ${t} at a wall stays free beside ${id}, which pushes at ${p.id}`);
        }
        // One outside never stands on the deck to push, not even where the wall of another module has fallen.
        if (!fan.includes(front) || taken.has(front) || blocked(front) || (!m.inside && isInside(b, width, front))) continue;
        const key = `${p.id} ${front}`;
        open.add(key);
        const since = this.gaps.get(key) ?? world.clock.tick;
        this.gaps.set(key, since);
        if (world.clock.tick - since > (cfg.push.closeUpSeconds + 0.5) * this.config.tickRate) out.push(`${id} pushes at ${p.id} behind the free place ${front}`);
      }
    }
    for (const key of this.gaps.keys()) if (!open.has(key)) this.gaps.delete(key);
    return out;
  }

  /** How far the work at a device is: at a bench, that of all research. */
  private far(b: BattleState, device: BattleState['objects'][number]): number {
    return objectDef(this.config.battle, device).device?.researches ? studied(b, this.config) : device.progress;
  }

  check(world: World): string[] {
    const b = world.state.battle;
    if (!b) return [];
    const out: string[] = [];
    for (const o of b.otters) {
      const busy = !o.down && !o.asleep && !b.leverDown && (o.job >= 0 || o.haul !== null || o.dig !== null || o.device >= 0 || o.plot >= 0 || o.meal !== null || o.care !== null || o.bed >= 0);
      const j = b.jobs.find((x) => x.id === o.job);
      const device = b.objects.find((x) => x.id === o.device);
      const mark = busy
        ? [o.x, o.y, o.job, o.device, o.haul?.item, o.haul?.picks.length, o.haul?.to.id, o.carry?.amount, j?.done, b.damage[String(j?.tile)], device && this.far(b, device), JSON.stringify(device?.holds), o.swapping, o.dig?.tile, o.dig?.progress, o.plot, b.crops[String(o.plot)]?.work, o.meal?.left, o.care?.patient, o.care?.holding, o.bed].join()
        : 'free';
      const last = this.since.get(o.id);
      if (!last || last.mark !== mark || !busy) this.since.set(o.id, { tick: world.clock.tick, mark });
      else if (world.clock.tick - last.tick > this.limit * this.config.tickRate) out.push(`otter ${o.id} is stuck: ${mark}`);
    }
    this.ordered(b);
    if (!b.leverDown) for (const o of b.otters) out.push(...this.flutter(o, world.clock.tick, b), ...this.toAndFro(o, world));
    out.push(...this.flicker(world), ...this.seats(world), ...this.leftLying(world));
    out.push(...this.openGaps(world), ...this.departure(world), ...this.rescue.check(world));
    // A monster that has nothing to do chooses again after a while, and then has something a moment later.
    const { idleSeconds } = this.config.battle.raids;
    for (const m of b.monsters) {
      // Late starters and those that stand by because every place is taken are not idle.
      const idle = m.role === 'walk' && m.cost === 0 && (m.did > 0 || world.clock.tick > m.wake) && !(m.waiting && m.did === world.clock.tick - 1);
      const mark = idle ? `${m.x},${m.y}` : 'busy';
      const last = this.since.get(m.id);
      if (!last || last.mark !== mark || !idle) this.since.set(m.id, { tick: world.clock.tick, mark });
      else if (world.clock.tick - last.tick > (idleSeconds + 1) * this.config.tickRate) out.push(`monster ${m.id} has had nothing to do for more than ${idleSeconds} s at ${mark}`);
    }
    return out;
  }

  /**
   * Once ordered, the machine leaves: whoever has come aboard stays there, and nobody takes longer than the longest way
   * home. One that is down has to be fetched first, and in a raid monsters may stand in the way.
   */
  private departure(world: World): string[] {
    const b = world.state.battle;
    if (!b?.travel.leaving || b.raid || b.otters.some((o) => o.down || o.care)) {
      this.called = null;
      return [];
    }
    const { width } = world.state.map;
    const tick = world.clock.tick;
    const near = homeFloor([], false, world, this.config);
    const home = b.otters.filter((o) => o.cost === 0 && near(o)).map((o) => o.id);
    const { called } = this;
    if (!called) {
      this.called = { tick, home: new Set(home) };
      return [];
    }
    const out = b.otters.filter((o) => called.home.has(o.id) && !onDeck(b, width, o.y * width + o.x)).map((o) => `otter ${o.id} was aboard and goes off again while the machine waits to leave`);
    for (const id of home) called.home.add(id);
    // As far out as anybody goes, and once round the machine.
    const { land, otter, deck } = this.config.battle;
    const tiles = 2 * (land.digTiles + land.detourTiles) + 4 * deck.size * (1 + b.joined.length);
    const most = (tiles / otter.speed + otter.swapSeconds) * this.config.tickRate * WALK_SLACK;
    if (tick - called.tick > most) out.push(`the machine waits to leave for ${Math.round((tick - called.tick) / this.config.tickRate)} s: ${b.otters.filter((o) => !near(o)).map((o) => o.id).join(', ')} not aboard`);
    return out;
  }

  /**
   * With food, an open way and somebody to help, everybody is up again in time (docs/design/body-rooms-care.md, 19.6).
   * The way is looked at once a second for each patient: only what a wall or a locked door parts from it is no help.
   */
  private leftLying(world: World): string[] {
    const b = world.state.battle as BattleState;
    const { day, time } = this.config.battle;
    const { tickRate } = this.config;
    for (const id of [...this.helpless.keys()]) if (!b.otters.some((o) => o.id === id && o.down)) this.helpless.delete(id);
    if (world.clock.tick % tickRate !== 0 || b.leverDown || !b.otters.some((o) => o.down)) return [];
    const { width } = world.state.map;
    const shut = closedTiles(world, this.config);
    // Outside there is a way for a helper as well, as long as there is no raid.
    const { map } = world.state;
    const reach = this.config.battle.land.digTiles;
    const ground = (t: TileIndex): boolean => {
      const x = t % width;
      const y = Math.floor(t / width);
      const far = Math.min(...[b.deck, ...b.joined].map((m) => Math.max(m.x - x, x - m.x - b.deck.size, m.y - y, y - m.y - b.deck.size)));
      return b.raid === null && far <= reach && this.config.battle.terrain[standingAt(this.config.battle, world.meta.seed, b, t, width, this.known)]?.blocksMove !== true;
    };
    const helpers = b.otters.filter((o) => !o.down && o.outfit === 'work' && !o.armed && o.marks.care !== 'never');
    const food = Object.keys(b.stock).filter((key) => Object.keys(b.stock[key] ?? {}).some((item) => day.items[item])).map(Number);
    const out: string[] = [];
    for (const o of b.otters) {
      if (!o.down) continue;
      const near = flood(width, [o.y * width + o.x], (t) => (onDeck(b, width, t) ? !shut.has(t) : !onDeck(b, width, o.y * width + o.x) && ground(t)));
      const fed = food.some((t) => [t, t - 1, t + 1, t - width, t + width].some((n) => near.has(n)));
      if (!fed || !helpers.some((x) => near.has(x.y * width + x.x))) continue;
      const seconds = (this.helpless.get(o.id) ?? 0) + 1;
      this.helpless.set(o.id, seconds);
      if (seconds > day.flutter.upHours * time.hourSeconds) out.push(`otter ${o.id} has been down for more than ${day.flutter.upHours} hours`);
    }
    return out;
  }

  /** An order by hand makes a new beginning for the one that gets it, and for the one that has to make room for it. */
  private ordered(b: BattleState): void {
    const all = new Map(b.otters.map((o) => [o.id, o.errand ? `${o.errand.at === 'object' ? 'device' : o.errand.at} ${o.errand.id}` : '']));
    for (const o of b.otters) {
      const doing = this.habits.get(o.id)?.doing;
      const moved = [...all].some(([id, what]) => id !== o.id && what !== '' && what === doing);
      if (!moved && all.get(o.id) === (this.errands.get(o.id) ?? '')) continue;
      for (const kept of [this.habits, this.vain, this.seated]) kept.delete(o.id);
    }
    this.errands = all;
  }

  /** The same two things begun in turn, again and again within an hour, and neither of them ever done (docs/design/raids-screen.md, 2.6.3). */
  private toAndFro(o: Otter, world: World): string[] {
    const b = world.state.battle as BattleState;
    const { time, day } = this.config.battle;
    const what = [o.meal ? `meal at ${o.meal.from}` : '', o.care ? `care of ${o.care.patient}` : '', o.swapping > 0 ? 'gear' : '', o.haul && o.device < 0 ? `${o.haul.item} to ${o.haul.to.at} ${o.haul.to.id}` : '', o.job >= 0 ? `job ${o.job}` : '', o.device >= 0 ? `device ${o.device}` : '', o.dig ? `digging at ${o.dig.tile}` : '', o.plot >= 0 ? `plot ${o.plot}` : '', o.bed >= 0 || o.asleep ? 'sleep' : ''].find((x) => x !== '') ?? '';
    // Whatever changes while it is at it was worth beginning.
    const device = b.objects.find((x) => x.id === o.device);
    const got = [o.outfit, o.asleep, o.carry?.item, o.carry?.amount, b.jobs.find((x) => x.id === o.job)?.done, device && this.far(b, device), JSON.stringify(device?.holds), b.crops[String(o.plot)]?.work, o.care?.holding, (o.meal?.left ?? 0) > 0].join();
    const now = world.clock.tick;
    const is = this.vain.get(o.id) ?? { what: '', tick: now, from: '', done: false, list: [] };
    this.vain.set(o.id, is);
    if (what === is.what) {
      if (got !== is.from) is.done = true;
      return [];
    }
    if (is.what !== '') {
      if (is.done) is.list = [];
      else is.list.push({ what: is.what, tick: is.tick });
    }
    is.list = is.list.filter((x) => x.tick > now - time.hourSeconds * this.config.tickRate);
    Object.assign(is, { what, tick: now, from: got, done: false });
    const last = is.list.slice(-2 * day.flutter.turns);
    const turns = last.length === 2 * day.flutter.turns && last[0]?.what !== last[1]?.what && last.every((x, i) => x.what === last[i % 2]?.what);
    return turns ? [`otter ${o.id} goes to and fro between ${last[0]?.what} and ${last[1]?.what}`] : [];
  }

  /**
   * The game does not switch a device on and off again and again (docs/design/raids-screen.md, 2.6.2). A change that comes
   * with one of the lever, the engine or the racks themselves is the player's; the rack feels it one tick of the
   * clock later.
   */
  private flicker(world: World): string[] {
    const b = world.state.battle as BattleState;
    const { battle, tickRate } = this.config;
    const racks = b.objects.filter((o) => objectDef(battle, o).coolDraw > 0);
    const by = `${b.leverDown} ${b.travel.phase === 'moving'} ${racks.map((o) => `${o.id}@${o.tile}`).join()}`;
    const { clock } = world;
    if (clock.tick === this.last) return [];
    this.last = clock.tick;
    const out: string[] = [];
    for (const o of racks) {
      const before = this.switched.get(o.id) ?? { on: false, by: '', was: '', cold: o.cold, ticks: [] };
      // A freezer rack shows it by getting colder.
      const on = o.cold >= before.cold && o.cold > 0;
      const now = { on, by, was: before.by, cold: o.cold, ticks: before.ticks.filter((x) => x > clock.tick - battle.time.hourSeconds * tickRate) };
      this.switched.set(o.id, now);
      if (before.by !== by || before.was !== by || before.on === on) continue;
      now.ticks.push(clock.tick);
      if (now.ticks.length >= battle.day.flutter.switches) out.push(`${o.def} ${o.id} was switched ${now.ticks.length} times in an hour`);
    }
    return out;
  }

  /**
   * The same for a device that is worked by an otter: the same one takes its place there again and again within an hour
   * and gets up each time without one piece finished. Another one taking over is no fault, nor is a change of the lever.
   */
  private seats(world: World): string[] {
    const b = world.state.battle as BattleState;
    const { battle, tickRate } = this.config;
    const now = world.clock.tick;
    const out: string[] = [];
    for (const o of b.otters) {
      const seat = this.seated.get(o.id) ?? { device: -1, lever: b.leverDown, progress: 0, made: false, vain: [] };
      this.seated.set(o.id, seat);
      // A finished piece takes the progress back to the start; its worker may get up in the same moment.
      const held = b.objects.find((x) => x.id === seat.device);
      // Research has no pieces: every bit of it counts.
      const researches = held && objectDef(battle, held).device?.researches === true;
      if (held && (researches ? this.far(b, held) > seat.progress : held.progress < seat.progress)) seat.made = true;
      if (o.device === seat.device) {
        if (held) seat.progress = this.far(b, held);
        continue;
      }
      const device = b.objects.find((x) => x.id === o.device);
      const taken = b.otters.some((x) => x !== o && x.device === seat.device);
      if (seat.made) seat.vain = [];
      else if (seat.device >= 0 && !taken && seat.lever === b.leverDown) seat.vain.push({ device: seat.device, tick: now });
      seat.vain = seat.vain.filter((x) => x.tick > now - battle.time.hourSeconds * tickRate);
      const times = seat.vain.filter((x) => x.device === seat.device).length;
      if (times >= battle.day.flutter.switches) out.push(`otter ${o.id} took its place at device ${seat.device} ${times} times in an hour and finished nothing`);
      Object.assign(seat, { device: o.device, lever: b.leverDown, progress: device ? this.far(b, device) : 0, made: false });
    }
    return out;
  }

  /** Going to and fro: the same thing taken up again a moment after it was dropped, or one new thing after the other. */
  private flutter(o: Otter, tick: number, b: BattleState): string[] {
    const { tickRate, battle } = this.config;
    const { againSeconds, seconds, most, starts } = battle.day.flutter;
    const habit = this.habits.get(o.id) ?? { doing: '', dropped: new Map<string, number>(), again: [], starts: [] };
    this.habits.set(o.id, habit);
    const doing = [o.job >= 0 && `job ${o.job}`, o.device >= 0 && `device ${o.device}`, o.dig && `digging at ${o.dig.tile}`, o.plot >= 0 && `plot ${o.plot}`, o.care && `care of ${o.care.patient}`, o.meal && `meal at ${o.meal.from}`, o.bed >= 0 && `bed ${o.bed}`, o.haul && o.device < 0 && `${o.haul.item} to ${o.haul.to.at} ${o.haul.to.id}`].filter(Boolean).join();
    if (doing === habit.doing) return [];
    if (habit.doing !== '') habit.dropped.set(habit.doing, tick);
    // With a piece finished it was worth sitting down: the last fuel is carried piece by piece.
    const seat = this.seated.get(o.id);
    if (b.era.dark && seat && (seat.made || (b.objects.find((x) => x.id === seat.device)?.progress ?? seat.progress) < seat.progress)) habit.dropped.delete(`device ${seat.device}`);
    // Nor is it in vain to leave something for the generator, which may ask for one piece after the other.
    if (b.era.dark && b.objects.some((x) => objectDef(battle, x).fuelStore && habit.doing.endsWith(` to object ${x.id}`))) habit.dropped.clear();
    habit.doing = doing;
    if (doing === '') return [];
    const recent = (list: number[]): number[] => [...list.filter((x) => x > tick - seconds * tickRate), tick];
    habit.starts = recent(habit.starts);
    // Trips follow each other quickly when things lie close together.
    if (!o.haul && tick - (habit.dropped.get(doing) ?? -1e9) < againSeconds * tickRate) habit.again = recent(habit.again);
    const out: string[] = [];
    if (habit.again.length > most) out.push(`otter ${o.id} takes up ${doing} again and again`);
    if (habit.starts.length > starts) out.push(`otter ${o.id} began ${habit.starts.length} things in ${seconds} s, now ${doing}`);
    return out;
  }
}

/** Tiles nobody walks on by itself: walls, locked doors, and furniture that is in the way. */
function closedTiles(world: World, config: GameConfig): Set<TileIndex> {
  const { map, battle } = world.state;
  const out = new Set<TileIndex>();
  for (const [key, base] of Object.entries(map.base)) if (!base.wrecked && (config.buildings[base.def]?.blocksMove || base.door?.locked)) out.add(Number(key));
  for (const o of battle?.objects ?? []) {
    const def = objectDef(config.battle, o);
    if (def.blocksMove) for (const t of footprint(def, o.tile, o.turned, map.width)) out.add(t);
  }
  return out;
}
