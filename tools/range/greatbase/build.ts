/** From a shape of the great base (plans.ts) to what the arena is told: walls, doors, furniture, guns of the game, crowd. */
import type { Plan } from '../arena';
import type { Base, Room } from './plans';

export const SIZE = 9;
/** The outer wall and the heavy core: reinforced concrete; between two rooms: stone. */
const OUTER = 'concreteWall', INNER = 'boundWall';
type Thing = readonly [string, number, number, boolean?];

const row = (def: string, y: number, xs: readonly number[], turned = false): Thing[] => xs.map((x) => [def, x, y, turned]);
const ROOMS: Record<Room, { things: readonly Thing[]; crops?: readonly Thing[] }> = {
  generator: { things: [['heart', 3, 3], ['fuelTank', 1, 1], ['fuelTank', 1, 7], ['materialRack', 1, 3], ['materialRack', 1, 5], ['materialRack', 6, 1], ['materialRack', 7, 1]] },
  cargo: { things: [] },
  fuel: { things: [...row('fuelTank', 1, [1, 3, 6]), ...row('fuelTank', 2, [1, 3, 6]), ...row('fuelTank', 4, [1, 3]), ...row('fuelTank', 6, [1, 3, 6]), ...row('fuelTank', 7, [1, 3, 6]), ['freezerRack', 7, 4]] },
  smelting: { things: [...row('smelter', 1, [1, 3, 5, 7]), ...row('refinery', 6, [2, 4, 6]), ...row('materialRack', 4, [1, 2, 6, 7])] },
  racks: { things: [1, 2, 3, 5, 6, 7].flatMap((y) => row('materialRack', y, [1, 2, 4, 6, 7])) },
  workshop: { things: [...row('workbench', 1, [1, 4]), ...row('researchBench', 7, [1, 4]), ['gearRack', 2, 4], ...[1, 2, 3, 5, 6].flatMap((y) => row('materialRack', y, [7]))] },
  crops: { things: [], crops: [...[1, 2, 6, 7].flatMap((y) => row(y < 4 ? 'mushroom' : 'potato', y, [1, 2, 3, 5, 6, 7])), ...row('mushroom', 4, [1, 2, 6, 7])] },
  living: { things: [...row('bed', 1, [1, 2, 4, 6, 7]), ...row('bed', 6, [1, 2]), ['stove', 7, 6], ['freezerRack', 6, 7], ['freezerRack', 5, 7], ['pebbleBoard', 4, 5]] },
  bunks: { things: [...row('bed', 1, [1, 2, 6, 7]), ...row('bed', 6, [1, 2, 6, 7]), ['pebbleBoard', 4, 4]] },
  mess: { things: [['stove', 1, 1], ['stove', 1, 6], ...row('freezerRack', 1, [3, 4, 5]), ['pebbleBoard', 3, 4], ['pebbleBoard', 6, 4], ...row('freezerRack', 7, [4, 5, 6])] },
  ward: { things: [...row('hospital', 1, [1, 3, 5, 7]), ...row('hospital', 6, [1, 3]), ['freezerRack', 7, 7], ['researchBench', 5, 5]] },
  beam: { things: [...row('freezerRack', 7, [3, 5])] },
};
const PILES: readonly [string, number, number, number, number][] = [['stone', 250, 1, 1, 3], ['steel', 200, 5, 1, 3], ['ore', 60, 1, 5, 3], ['steel', 100, 5, 6, 2]];

/** Tiles to the nearest module; 0 = on the deck. */
export function away({ modules }: Base, x: number, y: number): number {
  return Math.min(...modules.map(({ at: [mx, my] }) => Math.hypot(Math.max(mx - x, 0, x - mx - SIZE), Math.max(my - y, 0, y - my - SIZE))));
}
export function boxOf({ modules }: Base): { x: number; y: number; w: number; h: number } {
  const xs = modules.map((m) => m.at[0]), ys = modules.map((m) => m.at[1]), x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) + SIZE - x, h: Math.max(...ys) + SIZE - y };
}

export interface Great { id: 'rockets' | 'thermite' | 'autocannon' | 'rail' | 'pulse' | 'prism' | 'light'; x: number; y: number; w: number; h: number; on: 'wall' | 'floor'; angle: number; cx: number; cy: number }
/** Every great gun with the tiles it takes: 2 by 2 around its middle, and behind it a deck of 2 by 1 for the railgun and the rocket launcher. */
export function greatGuns(base: Base): Great[] {
  const out: Great[] = [];
  const add = (id: Great['id'], g: { x: number; y: number; angle: number }, deck: boolean): void => {
    const [bx, by] = deck ? [-Math.round(Math.cos(g.angle)), -Math.round(Math.sin(g.angle))] : [0, 0];
    out.push({ id, x: g.x - 1 + Math.min(0, bx), y: g.y - 1 + Math.min(0, by), w: 2 + Math.abs(bx), h: 2 + Math.abs(by), on: 'wall', angle: g.angle, cx: g.x, cy: g.y });
  };
  for (const g of base.rockets) add('rockets', g, true);
  for (const g of base.thermite) add('thermite', g, false);
  for (const g of base.autocannon) add('autocannon', g, false);
  for (const { guns } of base.rails) for (const g of guns) add('rail', g, true);
  for (const g of base.pulse) out.push({ id: 'pulse', x: Math.floor(g.x), y: Math.floor(g.y), w: 1, h: 1, on: 'wall', angle: g.angle, cx: g.x, cy: g.y });
  for (const [x, y] of [...base.beam.prisms, ...base.beam.spare ?? []]) out.push({ id: 'prism', x: Math.floor(x), y: Math.floor(y), w: 1, h: 1, on: 'wall', angle: 0, cx: x, cy: y });
  const [x, y] = base.beam.at;
  out.push({ id: 'light', x: x - 1.5, y: y - 1.5, w: 3, h: 3, on: 'floor', angle: 0, cx: x, cy: y });
  return out;
}

export function planOf(base: Base, crowd: number, peace: boolean): Plan & { stock: Map<string, Record<string, number>> } {
  const key = (x: number, y: number): string => `${x},${y}`;
  const owner = (x: number, y: number): number => base.modules.findIndex(({ at: [mx, my] }) => x >= mx && y >= my && x < mx + SIZE && y < my + SIZE);
  const built = new Map<string, { x: number; y: number; def: string }>();
  const put = (x: number, y: number, def: string, over = false): void => {
    if (owner(x, y) >= 0 && (over || !built.has(key(x, y)))) built.set(key(x, y), { x, y, def });
  };
  // Solid ground for the heavy guns first.
  const taken = new Set<string>();
  const block = (x: number, y: number, w: number, h: number, gun = true): void => {
    for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) {
      put(x + i, y + j, OUTER, true);
      if (gun) taken.add(key(x + i, y + j));
    }
  };
  for (const { x, y, w, h, on } of greatGuns(base)) if (on === 'wall') block(x, y, w, h);
  for (const s of base.solid ?? []) block(...s, false);
  const { draft } = base;
  for (const [x, y, w, h] of draft?.heavy ?? []) block(x, y, w, h, false);
  for (const [x, y] of [...base.mortars, ...base.flames, ...base.doors]) taken.add(key(x, y));
  // The outer walls, and one wall with a door between two rooms.
  const rim: [number, number][] = [];
  base.modules.forEach(({ at: [mx, my], heavy, wall = OUTER }, n) => {
    for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
      const [x, y] = [mx + i, my + j];
      const around = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
      const next = around.map(([dx, dy]) => owner(x + dx, y + dy));
      if (next.includes(-1)) {
        put(x, y, wall);
        if (next.slice(0, 4).includes(-1)) rim.push([x, y]);
        continue;
      }
      const own = (k: number): boolean => k !== n && (heavy === true || (base.modules[k]?.heavy !== true && k > n));
      const to = next.slice(0, 4).map((k) => own(k));
      if (!draft && to.includes(true)) put(x, y, heavy ? OUTER : INNER);
    }
  });
  for (const [x, y, w, h] of draft?.walls ?? []) for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) put(x + i, y + j, INNER);
  for (const [x, y] of draft?.doors ?? []) if (!taken.has(key(x, y))) put(x, y, built.get(key(x, y))?.def === OUTER ? 'concreteDoor' : 'boundDoor', true);
  // Between two rooms one door, in the middle of what they share.
  const floor = (x: number, y: number, n: number): boolean => owner(x, y) === n && !built.has(key(x, y));
  const ways = new Map<string, [number, number][]>();
  if (!draft) for (const { x, y, def } of built.values()) for (const [dx, dy] of [[1, 0], [0, 1]] as const) {
    const [one, two] = [owner(x - dx, y - dy), owner(x + dx, y + dy)];
    if (/door/i.test(def) || taken.has(key(x, y)) || one < 0 || two < 0 || one === two || !floor(x - dx, y - dy, one) || !floor(x + dx, y + dy, two)) continue;
    const both = `${Math.min(one, two)} ${Math.max(one, two)}`;
    ways.set(both, [...ways.get(both) ?? [], [x, y]]);
  }
  for (const [both, list] of ways) {
    const [x, y] = list.sort(([ax, ay], [bx, by]) => ax - bx || ay - by)[Math.floor(list.length / 2)] as [number, number];
    put(x, y, both.split(' ').some((n) => base.modules[+n]?.heavy) ? 'concreteDoor' : 'boundDoor', true);
  }
  for (const [x, y] of base.doors) put(x, y, 'concreteDoor', true);
  const isDoor = (x: number, y: number): boolean => /door/i.test(built.get(key(x, y))?.def ?? '');

  // Turrets where nothing greater stands, not quite evenly.
  const turrets: [number, number][] = [...base.turrets ?? []].map(([x, y]) => [x, y]);
  const far = (list: readonly (readonly [number, number])[], x: number, y: number, d: number): boolean => list.every(([a, b]) => Math.hypot(a - x, b - y) > d);
  const heavy = [...taken].map((k) => k.split(',').map(Number) as [number, number]);
  if (!base.turrets) for (const [i, [x, y]] of rim.entries()) if (!taken.has(key(x, y)) && far(heavy, x, y, 1.5) && far(turrets, x, y, (base.basic ?? 3.2) + ((i * 7) % 3) * 0.6)) turrets.push([x, y]);

  const free = (x: number, y: number, w: number, h: number): boolean => {
    for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) if (owner(x + i, y + j) < 0 || built.has(key(x + i, y + j)) || [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]].some(([dx = 0, dy = 0]) => isDoor(x + i + dx, y + j + dy))) return false;
    return true;
  };
  const DIMS: Record<string, [number, number]> = { heart: [3, 3], fuelTank: [2, 1], bed: [1, 2], smelter: [1, 2], refinery: [1, 2], stove: [1, 2], workbench: [2, 1], researchBench: [2, 1], hospital: [1, 2], gearRack: [4, 1] };
  const room: { def: string; x: number; y: number; turned: boolean }[] = [], crops: { def: string; x: number; y: number }[] = [];
  const stock = new Map<string, Record<string, number>>();
  const GOODS: readonly Record<string, number>[] = [{ stone: 100 }, { steel: 100 }, { ore: 50 }, { component: 60 }, { steel: 60 }, { stone: 70 }];
  for (const [def, x, y, turned = false] of draft?.things ?? []) room.push({ def, x, y, turned });
  for (const [def, x, y, w, h] of draft?.crops ?? []) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) crops.push({ def, x: x + i, y: y + j });
  for (const { def, x, y } of room) if (def === 'freezerRack') stock.set(key(x, y), (x + y) % 2 ? { mushroom: 20 } : { fineMeal: 8 });
  for (const [item, amount, at] of draft?.stock ?? []) for (const [x, y] of at) stock.set(key(x, y), { [item]: amount });
  if (!draft) for (const { at: [mx, my], room: kind } of base.modules) {
    const { things, crops: grown = [] } = ROOMS[kind];
    for (const [i, [def, x, y, turned = false]] of things.entries()) {
      const [w, h] = DIMS[def] ?? [1, 1];
      // Where the wall is thicker it moves a tile or two inward.
      const spot = [[0, 0], [0, 1], [0, -1], [1, 0], [-1, 0], [0, 2], [0, -2]].map(([dx = 0, dy = 0]) => [mx + x + dx, my + y + dy] as const).find(([sx, sy]) => free(sx, sy, w, h) && !room.some((o) => { const [ow, oh] = DIMS[o.def] ?? [1, 1]; return sx < o.x + ow && o.x < sx + w && sy < o.y + oh && o.y < sy + h; }));
      if (!spot) continue;
      const [px, py] = spot;
      room.push({ def, x: px, y: py, turned });
      if (def === 'materialRack') stock.set(key(px, py), GOODS[(Math.floor(i / 5) + (kind === 'smelting' ? 2 : 0)) % GOODS.length] as Record<string, number>);
      if (def === 'freezerRack') stock.set(key(px, py), i % 2 ? { mushroom: 20 } : { fineMeal: 8 });
    }
    for (const [def, x, y] of grown) if (free(mx + x, my + y, 1, 1)) crops.push({ def, x: mx + x, y: my + y });
    if (kind === 'cargo') for (const [item, amount, x, y, wide] of PILES) for (let i = 0; i * 25 < amount; i++) {
      const [tx, ty] = [mx + x + (i % wide), my + y + Math.floor(i / wide)];
      if (free(tx, ty, 1, 1)) stock.set(key(tx, ty), { [item]: item === 'ore' ? 12 : 25 });
    }
  }
  const box = boxOf(base);
  // Firing steps all along the inside of the outer wall, but not in the way of a door or of what stands there.
  const steps: [number, number][] = [...draft ? [] : base.steps].map(([x, y]) => [x, y]);
  if (draft) {
    const covered = new Set(room.flatMap((o) => { const [w, h] = DIMS[o.def] ?? [1, 1], [a, c] = o.turned ? [h, w] : [w, h]; return Array.from({ length: a * c }, (_, i) => key(o.x + (i % a), o.y + Math.floor(i / a))); }));
    for (const c of [...crops, ...(draft.bare ?? []).map(([x, y]) => ({ x, y }))]) covered.add(key(c.x, c.y));
    const edge = new Set(rim.map(([x, y]) => key(x, y)));
    base.modules.forEach(({ at: [mx, my] }) => { for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) { const [x, y] = [mx + i, my + j]; if (!built.has(key(x, y)) && !covered.has(key(x, y)) && [[1, 0], [0, 1], [-1, 0], [0, -1]].some(([dx = 0, dy = 0]) => edge.has(key(x + dx, y + dy)) && !isDoor(x + dx, y + dy))) steps.push([x, y]); } });
  }
  return {
    turrets, mortars: base.mortars, flames: base.flames, lamps: [], shells: 7,
    steps: steps.filter(([x, y]) => free(x, y, 1, 1)), otters: base.otters.filter(([x, y]) => free(x, y, 1, 1)), waves: 0,
    crowd: peace ? 0 : crowd, peace, from: ['n'], shove: 1,
    modules: base.modules.slice(1).map(({ at: [x, y], room: kind }) => ({ x, y, closed: draft !== undefined || kind !== 'cargo' })),
    outer: OUTER, built: [...built.values()], doors: [...built.values()].filter(({ x, y }) => isDoor(x, y)),
    room: [...draft ? [{ def: 'heart', x: 3, y: 3, turned: false }] : [], ...room, ...(draft?.rigs ?? [[8, 6]]).map(([x, y]) => ({ def: 'rig', x: x!, y: y!, turned: false }))], crops, stock,
    crowdAt(chance, first) {
      for (let i = 0; i < 400; i++) {
        const x = box.x - 24 + chance() * (box.w + 48), y = box.y - 16 + chance() * (box.h + 32), d = away(base, x + 0.5, y + 0.5);
        if (d < 1 || (!first && d < 12)) continue;
        const k = Math.max(0.05, ...base.thick.map(([tx, ty, r, much]) => much * Math.exp(-(((x - tx) ** 2 + (y - ty) ** 2) / (r * r)))));
        if (chance() < k * (d < 3 ? 1.6 : 1)) return [x, y];
      }
      return [box.x - 20, box.y - 12];
    },
  };
}
