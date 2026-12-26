/** From a shape of the great base (plans.ts) to what the arena is told: walls, doors, furniture, guns of the game, crowd. */
import type { Plan } from '../arena';
import type { Base, Room } from './plans';

export const SIZE = 9;
/** The outer wall and the heavy core: reinforced concrete; between two rooms: stone. */
const OUTER = 'concreteWall', INNER = 'wall';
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
  for (const g of [...base.rockets, ...base.thermite, ...base.autocannon]) block(g.x - 1, g.y - 1, 2, 2);
  for (const { guns } of base.rails) for (const g of guns) block(Math.cos(g.angle) > 0 ? g.x - 2 : g.x - 1, g.y - 1, 3, 2);
  for (const s of base.solid ?? []) block(...s, false);
  for (const g of base.pulse) taken.add(key(Math.floor(g.x), Math.floor(g.y)));
  for (const [x, y] of base.beam.prisms) {
    put(Math.floor(x), Math.floor(y), OUTER, true);
    taken.add(key(Math.floor(x), Math.floor(y)));
  }
  for (const [x, y] of [...base.mortars, ...base.flames, ...base.doors]) taken.add(key(x, y));
  // The outer walls, and one wall with a door between two rooms.
  const rim: [number, number][] = [];
  base.modules.forEach(({ at: [mx, my], heavy }, n) => {
    for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
      const [x, y] = [mx + i, my + j];
      const around = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
      const next = around.map(([dx, dy]) => owner(x + dx, y + dy));
      if (next.includes(-1)) {
        put(x, y, OUTER);
        if (next.slice(0, 4).includes(-1)) rim.push([x, y]);
        continue;
      }
      const own = (k: number): boolean => k !== n && (heavy === true || (base.modules[k]?.heavy !== true && k > n));
      const to = next.slice(0, 4).map((k) => own(k));
      const [across, down] = [to[0] || to[2], to[1] || to[3]];
      if (!across && !down) continue;
      const door = across && down ? false : across ? j === 4 : i === 4;
      if (door && !built.has(key(x, y))) put(x, y, heavy ? 'concreteDoor' : 'door');
      else put(x, y, heavy ? OUTER : INNER);
    }
  });
  // A way through what is two tiles thick.
  for (const [sx, sy, w, h] of base.solid ?? []) if (w > 6) for (const x of [sx + 5, sx + 13]) for (let j = 0; j < h; j++) if (x < sx + w && owner(x, sy - 1) >= 0 && owner(x, sy + h) >= 0 && !taken.has(key(x, sy + j))) put(x, sy + j, 'concreteDoor', true);

  // A door in a wall of two tiles goes through both.
  for (const [x, y] of base.doors) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const at = key(x + dx, y + dy), back = key(x + 2 * dx, y + 2 * dy);
    if (owner(x - dx, y - dy) < 0 && built.get(at)?.def === OUTER && !taken.has(at) && !built.has(back)) put(x + dx, y + dy, 'concreteDoor', true);
  }
  // Those between two rooms.
  for (const [x, y] of base.doors) if ([[1, 0], [0, 1]].some(([dx = 0, dy = 0]) => owner(x + dx, y + dy) >= 0 && owner(x - dx, y - dy) >= 0)) put(x, y, 'concreteDoor', true);
  const isDoor = (x: number, y: number): boolean => /door/i.test(built.get(key(x, y))?.def ?? '');

  // Turrets where nothing greater stands, not quite evenly.
  const turrets: [number, number][] = [];
  const far = (list: readonly (readonly [number, number])[], x: number, y: number, d: number): boolean => list.every(([a, b]) => Math.hypot(a - x, b - y) > d);
  const heavy = [...taken].map((k) => k.split(',').map(Number) as [number, number]);
  for (const [i, [x, y]] of rim.entries()) if (!taken.has(key(x, y)) && far(heavy, x, y, 1.5) && far(turrets, x, y, 3.2 + ((i * 7) % 3) * 0.6)) turrets.push([x, y]);

  const free = (x: number, y: number, w: number, h: number): boolean => {
    for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) if (built.has(key(x + i, y + j)) || [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]].some(([dx = 0, dy = 0]) => isDoor(x + i + dx, y + j + dy))) return false;
    return true;
  };
  const DIMS: Record<string, [number, number]> = { heart: [3, 3], fuelTank: [2, 1], bed: [1, 2], smelter: [1, 2], refinery: [1, 2], stove: [1, 2], workbench: [2, 1], researchBench: [2, 1], gearRack: [4, 1] };
  const room: { def: string; x: number; y: number; turned: boolean }[] = [], crops: { def: string; x: number; y: number }[] = [];
  const stock = new Map<string, Record<string, number>>();
  const GOODS: readonly Record<string, number>[] = [{ stone: 100 }, { steel: 100 }, { ore: 50 }, { component: 60 }, { steel: 60 }, { stone: 70 }];
  for (const { at: [mx, my], room: kind } of base.modules) {
    const { things, crops: grown = [] } = ROOMS[kind];
    for (const [i, [def, x, y, turned = false]] of things.entries()) {
      const [w, h] = DIMS[def] ?? [1, 1];
      if (!free(mx + x, my + y, w, h)) continue;
      room.push({ def, x: mx + x, y: my + y, turned });
      if (def === 'materialRack') stock.set(key(mx + x, my + y), GOODS[(Math.floor(i / 5) + (kind === 'smelting' ? 2 : 0)) % GOODS.length] as Record<string, number>);
      if (def === 'freezerRack') stock.set(key(mx + x, my + y), i % 2 ? { mushroom: 20 } : { fineMeal: 8 });
    }
    for (const [def, x, y] of grown) if (free(mx + x, my + y, 1, 1)) crops.push({ def, x: mx + x, y: my + y });
    if (kind === 'cargo') for (const [item, amount, x, y, wide] of PILES) for (let i = 0; i * 25 < amount; i++) {
      const [tx, ty] = [mx + x + (i % wide), my + y + Math.floor(i / wide)];
      if (free(tx, ty, 1, 1)) stock.set(key(tx, ty), { [item]: item === 'ore' ? 12 : 25 });
    }
  }
  const box = boxOf(base);
  return {
    turrets, mortars: base.mortars, flames: base.flames, lamps: [], shells: 7,
    steps: base.steps.filter(([x, y]) => free(x, y, 1, 1)), otters: base.otters.filter(([x, y]) => free(x, y, 1, 1)), waves: 0,
    crowd: peace ? 0 : crowd, peace, from: ['n'], shove: 1,
    modules: base.modules.slice(1).map(({ at: [x, y], room: kind }) => ({ x, y, closed: kind !== 'cargo' })),
    outer: OUTER, built: [...built.values()], doors: [...built.values()].filter(({ x, y }) => isDoor(x, y)).concat(base.doors.filter(([x, y]) => !isDoor(x, y)).map(([x, y]) => ({ def: 'concreteDoor', x, y }))),
    room: [...room, { def: 'rig', x: 8, y: 6, turned: false }], crops, stock,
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
