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
import { buildProblem, cropProblem, otterFloor } from '../../../src/sim/battle/placement';
import { seesTile } from '../../../src/sim/battle/sight';
import { greatGuns, planOf } from './build';
import type { Base } from './plans';

const B = battleConfig.battle;
type Fitted = ReturnType<typeof planOf>;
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
function site(modules: Base['modules']): Board {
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
        modules: modules.slice(1).map(({ at: [x, y] }) => ({ x: x - modules[0]!.at[0], y: y - modules[0]!.at[1], closed: true })),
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

export function legal(base: Base, crowd = 0, peace = true): Verdict {
  const problems: string[] = [], fields: Verdict['fields'] = [], left: string[] = [], plan = planOf(base, crowd, peace);
  // The modules, joined one after the other in the order of the list.
  if (base.modules[0]?.at.join() !== '0,0') problems.push('the first module has to lie at 0,0');
  // Any order will do, as long as there is one.
  const stand = base.modules.slice(0, 1), wait = base.modules.slice(1);
  while (wait.length > 0) {
    const g = site(stand), why = wait.map(({ at: [x, y] }) => moduleProblem(g, (g.b.deck.y + y) * g.d.width + g.b.deck.x + x));
    const next = why.indexOf(null);
    if (next < 0) {
      wait.forEach(({ at: [x, y] }, i) => problems.push(`module at ${x},${y}: ${why[i]}`));
      break;
    }
    stand.push(...wait.splice(next, 1));
  }
  if (problems.length > 0) return { yes: false, problems, fields, left, plan };

  const g = site(base.modules);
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
  const beam = guns.filter((x) => x.on === 'floor').flatMap(({ x, y, w, h }) => Array.from({ length: w * h }, (_, i) => at(x + (i % w), y + Math.floor(i / w))));
  // What does not fit is left out; a machine whose front would not be free is turned round.
  const room: NonNullable<Fitted['room']>[number][] = plan.room!.filter((o) => o.def === 'heart' || o.def === 'rig'), steps: (readonly [number, number])[] = [], crops: NonNullable<Fitted['crops']>[number][] = [];
  const fits = (def: string, x: number, y: number, turned: boolean): boolean => [false, true].some((flipped) => {
    if (buildProblem(g, def, at(x, y), turned, flipped)) return false;
    const o = makeObject(g.cfg, b.nextId++, def, at(x, y), turned, flipped);
    b.objects.push(o);
    anew();
    if (beam.some((t) => g.d.objectOn[t] === o.id || g.d.fronts.some((f) => f.id === o.id && f.tile === t))) {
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
    if (beam.includes(at(x, y)) || cropProblem(g, def, at(x, y))) { left.push(`${def} ${x},${y}`); continue; }
    b.crops[String(at(x, y))] = newCrop(def);
    crops.push({ def, x, y });
    anew();
  }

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
  for (const { id, x, y, w, h } of guns) if (w > 1 && ![...seen].some((t) => { const [tx, ty] = [(t % width) - b.deck.x, Math.floor(t / width) - b.deck.y]; return (tx >= x && tx < x + w && (ty === y - 1 || ty === y + h)) || (ty >= y && ty < y + h && (tx === x - 1 || tx === x + w)); })) problems.push(`${id} at ${x},${y}: no floor beside it to load it from`);

  // The guns that fire straight look over the outer walls that touch their block, along the whole straight line of each.
  for (const { id, x, y, w, h, angle, cx, cy } of guns) {
    if (id !== 'autocannon' && id !== 'rail') continue;
    const over = new Set<number>();
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) over.add(at(x + i, y + j));
    for (const t of [...over]) for (const [dx, dy] of [[0, 0], ...FOUR] as const) {
      const n = t + dy * width + dx;
      if (g.d.outer[n] !== 1) continue;
      over.add(n);
      for (const [ax, ay] of FOUR) for (const side of [ax * width + ay, -ax * width - ay]) {
        // The line goes on as long as there is outer wall with open ground on the same side.
        for (let m = n; g.d.outer[m] === 1 && g.d.deck[m + side] !== 1; m += ay * width + ax) over.add(m);
      }
    }
    const blocks = (tx: number, ty: number): boolean => g.d.sight[ty * width + tx] === 1 && !over.has(ty * width + tx);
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
  const chain = [base.beam.at, ...base.beam.prisms];
  if (base.beam.prisms.length > 2) problems.push('more than two prisms in a row');
  chain.slice(1).forEach(([x, y], i) => { const [px, py] = chain[i]!, far = Math.hypot(x - px, y - py); if (far > LEAP) problems.push(`prism ${i + 1}: ${far.toFixed(1)} tiles from the one before`); });
  return { yes: problems.length === 0, problems, fields, left, plan: { ...plan, room, steps, crops } };
}
