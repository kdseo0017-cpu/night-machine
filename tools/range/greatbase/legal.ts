/**
 * Could a player build this base? Asked of the game's own rules, piece by piece in an order a player could take: the modules
 * (`moduleProblem`), doors, walls, turrets, furniture (`buildProblem`) and crops (`cropProblem`). Lifted are only the cap on the
 * number of modules, research and goods. The great guns are no buildings of the game yet: their blocks of wall, the side
 * from which they are loaded and what they can fire at are looked at here as docs/DECISIONS.md has them (2026-12-26, addenda
 * 49 and 53), with the game's own sight.
 */
import { battleConfig, type GameConfig } from '../../../src/config';
import { createGameSim } from '../../../src/sim';
import { placeBuilding } from '../../../src/sim/map/edit';
import { readBattle, type Board } from '../../../src/sim/battle/battle';
import { newCrop } from '../../../src/sim/battle/crops';
import { refresh } from '../../../src/sim/battle/derive';
import { makeObject } from '../../../src/sim/battle/jobs';
import { moduleProblem } from '../../../src/sim/battle/modules';
import { buildProblem, coverage, cropProblem, otterFloor } from '../../../src/sim/battle/placement';
import { seesTile } from '../../../src/sim/battle/sight';
import { greatGuns, planOf } from './build';
import type { Base } from './plans';

const B = battleConfig.battle;
export type Fitted = ReturnType<typeof planOf>;
const FOUR = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;
/** Tiles between two prisms, or the gun and the first (DECISIONS, 2026-12-26: "about 18", for testing). */
const LEAP = 18;
/** How far around a gun its field is measured, as in ops' measurement for addendum 49, and what it has to see of the half before it. */
const FIELD = 15, LEAST = 0.5;

export interface Verdict {
  yes: boolean;
  problems: string[];
  /** The plan with the furniture and crops that the rules let in, each turned as it has to be. */
  plan: Fitted;
  /** Furniture that was wanted and found no place. */
  left: string[];
  /** What each gun that fires straight sees of the ground before it, 0-1. */
  fields: { id: string; x: number; y: number; sees: number }[];
}

/** A world with these modules, outer walls of the first step and the generator, and nothing else. */
function site(modules: readonly (readonly [number, number])[]): Board {
  const config: GameConfig = {
    ...battleConfig,
    battle: {
      ...B,
      era: { ...B.era, on: false },
      raids: { ...B.raids, on: false },
      land: { ...B.land, scatter: [] },
      growth: { ...B.growth, tiers: [{ ...B.growth.tiers[0]!, modules: 99 }] },
      start: {
        ...B.start,
        modules: modules.slice(1).map(([x, y]) => ({ x: x - modules[0]![0], y: y - modules[0]![1], closed: true })),
        outerWall: 'wall', gaps: [], wrecks: [], doors: [], turrets: [], crops: [], piles: [], goods: {}, fuel: 0,
        objects: [{ def: 'heart', x: 3, y: 3, turned: false }],
        otters: [{ name: 'otter.name.0', x: 2, y: 2 }],
        research: Object.keys(B.research),
      },
    },
  };
  const sim = createGameSim(config);
  return readBattle(sim, sim.createWorld(8)) as Board;
}

/** Can the modules be joined one after the other, in any order? `order` = the first one that works, trying them as they are listed. */
export function joined(modules: readonly (readonly [number, number])[]): { problems: string[]; order: (readonly [number, number])[] } {
  if (modules[0]?.join() !== '0,0') return { problems: ['the first module has to lie at 0,0'], order: [] };
  const stand = modules.slice(0, 1), wait = modules.slice(1);
  while (wait.length > 0) {
    const g = site(stand), why = wait.map(([x, y]) => moduleProblem(g, (g.b.deck.y + y) * g.d.width + g.b.deck.x + x));
    const next = why.indexOf(null);
    if (next < 0) return { problems: wait.map(([x, y], i) => `module at ${x},${y}: ${why[i]}`), order: stand };
    stand.push(...wait.splice(next, 1));
  }
  return { problems: [], order: stand };
}

/** What stops the shot of a great gun that fires straight: walls, but not its block nor the outer walls that touch it, along the whole straight line of each. */
export function overWalls(g: Board, block: readonly number[]): (tx: number, ty: number) => boolean {
  const { width } = g.d, over = new Set(block);
  for (const t of [...over]) for (const [dx, dy] of [[0, 0], ...FOUR] as const) {
    const n = t + dy * width + dx;
    if (g.d.outer[n] !== 1) continue;
    over.add(n);
    for (const [ax, ay] of FOUR) for (const side of [ax * width + ay, -ax * width - ay]) {
      // The line goes on as long as there is outer wall with open ground on the same side.
      for (let m = n; g.d.outer[m] === 1 && g.d.deck[m + side] !== 1; m += ay * width + ax) over.add(m);
    }
  }
  return (tx, ty) => g.d.sight[ty * width + tx] === 1 && !over.has(ty * width + tx);
}

/** `look` is shown the world with everything built in it. */
export function legal(base: Base, crowd = 0, peace = true, look?: (g: Board) => void): Verdict {
  const problems: string[] = [], fields: Verdict['fields'] = [], left: string[] = [], plan = planOf(base, crowd, peace);
  problems.push(...joined(base.modules.map((m) => m.at)).problems);
  if (problems.length > 0) return { yes: false, problems, fields, left, plan };

  const g = site(base.modules.map((m) => m.at));
  const { map, b } = g, { width } = g.d;
  const at = (x: number, y: number): number => (b.deck.y + y) * width + b.deck.x + x;
  const ask = (what: string, x: number, y: number, why: string | null): boolean => {
    if (why) problems.push(`${what} at ${x},${y}: ${why}`);
    return why === null;
  };
  /** Reads the world anew after something has been put into it. */
  const anew = (): void => {
    map.rev++;
    b.objectsRev++;
    refresh(g.d, map, b, g.config);
  };
  // Doors first, then the walls; what would cut a tile off for the moment is tried again after the others.
  let due = [...plan.built ?? []].sort((p, q) => Number(/door/i.test(q.def)) - Number(/door/i.test(p.def))).filter(({ x, y, def }) => map.base[String(at(x, y))]?.def !== def);
  for (let before = -1; due.length > 0 && due.length !== before;) {
    before = due.length;
    due = due.filter(({ x, y, def }) => {
      const t = at(x, y);
      if (buildProblem(g, def, t, false)) return true;
      delete map.base[String(t)];
      placeBuilding(map, g.config, null, t, def);
      anew();
      return false;
    });
  }
  for (const { x, y, def } of due) ask(def, x, y, buildProblem(g, def, at(x, y), false));
  for (const [def, list] of Object.entries({ turret: plan.turrets, mortar: plan.mortars, flame: plan.flames })) for (const [x, y] of list) {
    if (ask(def, x, y, buildProblem(g, def, at(x, y), false))) placeBuilding(map, g.config, null, at(x, y), def);
    anew();
  }
  // What the game has no rules for yet.
  const wall = (x: number, y: number): boolean => { const w = map.base[String(at(x, y))]; return w !== undefined && !w.wrecked && g.config.buildings[w.def]?.mountable === true; };
  const used = new Set<number>();
  const guns = greatGuns(base);
  for (const { id, x, y, w, h, on } of guns) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const t = at(x + i, y + j);
    if (on === 'wall' && !wall(x + i, y + j)) problems.push(`${id} at ${x},${y}: no wall under ${x + i},${y + j}`);
    if (on === 'floor' && (!otterFloor(g, t, 'ordered') || g.d.outer[t] === 1)) problems.push(`${id} at ${x},${y}: no floor under ${x + i},${y + j}`);
    if (used.has(t) || map.mount[String(t)]) problems.push(`${id} at ${x},${y}: something else stands on ${x + i},${y + j}`);
    used.add(t);
  }
  // Large guns that fire straight stand in the second row: the outer wall runs on before them and touches their block (director, 2026-12-26).
  if (base.draft) for (const { id, x, y, w, h } of guns) if (id === 'rail' || id === 'autocannon') {
    const block = Array.from({ length: w * h }, (_, i) => at(x + (i % w), y + Math.floor(i / w)));
    if (block.some((t) => g.d.outer[t] === 1)) problems.push(`${id} at ${x},${y}: it stands on the outer wall itself`);
    if (!block.some((t) => FOUR.some(([dx, dy]) => g.d.outer[t + dy * width + dx] === 1))) problems.push(`${id} at ${x},${y}: no outer wall touches its block`);
  }
  const beam = guns.filter((x) => x.on === 'floor').flatMap(({ x, y, w, h }) => Array.from({ length: w * h }, (_, i) => at(x + (i % w), y + Math.floor(i / w))));
  // The launcher's pods reach a tile out over the floor: nothing is put under their mouths.
  const mouths = guns.filter((x) => x.id === 'rockets').flatMap(({ cx, cy, angle }) => { const [c, d] = [Math.round(Math.cos(angle)), Math.round(Math.sin(angle))]; return [-1, 0].map((n) => at(cx + (c > 0 ? 1 : c < 0 ? -2 : n), cy + (d > 0 ? 1 : d < 0 ? -2 : n))); });
  /** The tiles beside a block of wall, or beside the beam gun, from which an otter could load the gun on it. */
  const beside = ({ x, y, w, h }: (typeof guns)[number]): number[] => [
    ...Array.from({ length: w }, (_, i) => [at(x + i, y - 1), at(x + i, y + h)]), ...Array.from({ length: h }, (_, j) => [at(x - 1, y + j), at(x + w, y + j)]),
  ].flat().filter((t) => otterFloor(g, t, 'ordered') && !beam.includes(t));
  const great = guns.filter(({ w }) => w > 1), could = great.filter((x) => beside(x).length > 0);
  const loaded = (): boolean => could.every((x) => beside(x).length > 0);
  // What does not fit is left out; a machine whose front would not be free is turned round.
  const room: NonNullable<Fitted['room']>[number][] = plan.room!.filter((o) => o.def === 'heart' || o.def === 'rig'), steps: (readonly [number, number])[] = [], crops: NonNullable<Fitted['crops']>[number][] = [];
  const fits = (def: string, x: number, y: number, turned: boolean): boolean => [false, true].some((flipped) => {
    if (buildProblem(g, def, at(x, y), turned, flipped)) return false;
    const o = makeObject(g.cfg, b.nextId++, def, at(x, y), turned, flipped);
    b.objects.push(o);
    anew();
    if (mouths.some((t) => g.d.objectOn[t] === o.id) || beam.some((t) => g.d.objectOn[t] === o.id || g.d.fronts.some((f) => f.id === o.id && f.tile === t)) || !loaded()) {
      b.objects.pop();
      anew();
      return false;
    }
    if (def === 'firingStep') steps.push([x, y]);
    else room.push({ def, x, y, turned, flipped });
    return true;
  });
  for (const [x, y] of plan.steps) if (!fits('firingStep', x, y, false)) left.push(`firingStep ${x},${y}`);
  for (const { def, x, y, turned } of plan.room!) if (def !== 'heart' && def !== 'rig' && !fits(def, x, y, turned)) left.push(`${def} ${x},${y}`);
  for (const { def, x, y } of plan.crops!) {
    if (beam.includes(at(x, y)) || mouths.includes(at(x, y)) || cropProblem(g, def, at(x, y))) { left.push(`${def} ${x},${y}`); continue; }
    b.crops[String(at(x, y))] = newCrop(def);
    crops.push({ def, x, y });
    anew();
  }

  // Goods lie on the racks that found a place, and in heaps on the cargo deck.
  const wanted = new Set(plan.room!.map(({ x, y }) => `${x},${y}`)), stands = new Set(room.map(({ x, y }) => `${x},${y}`));
  const stock = new Map([...plan.stock].filter(([k]) => stands.has(k) || !wanted.has(k)));

  // One can walk from the generator to every free tile, and out.
  const open = (t: number): boolean => otterFloor(g, t, 'ordered') && !beam.includes(t);
  const from = [at(2, 2), at(6, 6), at(6, 2), at(2, 6)].find(open) ?? -1;
  const seen = new Set([from]), queue = [from];
  let out = false;
  for (let t = queue.pop(); t !== undefined; t = queue.pop()) for (const [dx, dy] of FOUR) {
    const n = t + dy * width + dx;
    if (g.d.deck[n] !== 1) out ||= g.d.ground[n] === 1;
    else if (!seen.has(n) && open(n)) { seen.add(n); queue.push(n); }
  }
  if (!out) problems.push('no way out');
  let lost = 0;
  for (let t = 0; t < g.d.deck.length; t++) if (g.d.deck[t] === 1 && open(t) && !seen.has(t)) lost++;
  if (lost > 0) problems.push(`${lost} tiles of floor nobody can reach`);
  // The game keeps its own rules for the furniture in a base that stands; a great gun is loaded from a tile beside its block (addendum 49).
  for (const x of great) if (!beside(x).some((t) => seen.has(t))) problems.push(`${x.id} at ${x.x},${x.y}: no floor beside it to load it from`);

  // The guns that fire straight look over the outer walls that touch their block, along the whole straight line of each.
  for (const { id, x, y, w, h, angle, cx, cy } of guns) {
    if (id !== 'autocannon' && id !== 'rail') continue;
    const blocks = overWalls(g, Array.from({ length: w * h }, (_, i) => at(x + (i % w), y + Math.floor(i / w))));
    let all = 0, hit = 0;
    const [mx, my] = [b.deck.x + cx - 0.5, b.deck.y + cy - 0.5], own = [Math.floor(mx), Math.ceil(mx)].flatMap((ex) => [Math.floor(my), Math.ceil(my)].map((ey) => [ex, ey] as const));
    for (let ty = Math.floor(my - FIELD); ty <= my + FIELD; ty++) for (let tx = Math.floor(mx - FIELD); tx <= mx + FIELD; tx++) {
      const [dx, dy] = [tx - mx, ty - my], ahead = dx * Math.cos(angle) + dy * Math.sin(angle);
      if (Math.hypot(dx, dy) > FIELD || ahead < 0.7 * Math.hypot(dx, dy) || g.d.ground[ty * width + tx] !== 1) continue;
      all++;
      if (own.some(([ex, ey]) => seesTile(blocks, ex, ey, tx, ty))) hit++;
    }
    const sees = hit / Math.max(1, all);
    fields.push({ id, x, y, sees });
    if (all < 80 || sees < LEAST) problems.push(`${id} at ${x},${y}: it sees ${Math.round(sees * 100)} % of the ${all} tiles of ground before it`);
  }
  // Small turrets: the game's own preview of what they reach. A mortar fires over walls.
  for (const [def, list] of Object.entries({ turret: plan.turrets, mortar: plan.mortars, flame: plan.flames })) for (const [x, y] of list) if (coverage(g, def, at(x, y)).filter((t) => g.d.deck[t] !== 1).length < 20) problems.push(`${def} at ${x},${y}: next to nothing to fire at`);
  // The light goes from the gun to any prism, and on from that to one more.
  const [bx, by] = base.beam.at, towers = [...base.beam.prisms, ...base.beam.spare ?? []], first = towers.filter(([x, y]) => Math.hypot(x - bx, y - by) <= LEAP);
  for (const [x, y] of towers) if (!first.some(([px, py]) => Math.hypot(x - px, y - py) <= LEAP)) problems.push(`prism at ${x},${y}: more than ${LEAP} tiles from the gun and from every prism the gun reaches`);
  look?.(g);
  return { yes: problems.length === 0, problems, fields, left, plan: { ...plan, room, steps, crops, stock } };
}
