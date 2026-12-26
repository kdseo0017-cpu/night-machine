/**
 * Does the ship's loadout find legal places on an outline? Puts the guns onto the outer wall by a simple rule (as far from each
 * other as the wall allows, the ones that fire straight where the ground is most open) and asks legal.ts. No rooms and no furniture:
 * it is about walls, fields and places to load from.
 */
import { boxOf, SIZE } from './build';
import type { Hull } from './hulls';
import type { Base } from './plans';
import { legal, type Verdict } from './legal';

/** What the ship carries (ops, 2026-12-26); a thought experiment for the picture, no rule. */
export const LOAD = { rails: 2, rockets: 4, thermite: 6, autocannon: 4, pulse: 2, mortars: 4, flames: 4 } as const;
interface Slot { x: number; y: number; angle: number; open: number; mid: number }
const WAYS = [[0, -1], [0, 1], [-1, 0]] as const;

/** `gap` = tiles between the middles of two great guns that are found at last; `wall` = tiles of outer wall. */
export function arm(hull: Hull): { base: Base; verdict: Verdict; gap: number; wall: number } {
  const mods = hull.modules, has = (x: number, y: number): boolean => mods.some(([mx, my]) => x >= mx && y >= my && x < mx + SIZE && y < my + SIZE);
  const box = boxOf({ modules: mods.map((at) => ({ at })) } as unknown as Base);
  const right = box.x + box.w, bow = mods.reduce((a, b) => (b[0] > a[0] ? b : a));
  const slots: Slot[] = [];
  let wall = 0;
  for (let y = box.y; y < box.y + box.h; y++) for (let x = box.x; x < right; x++) {
    if (!has(x, y)) continue;
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx = 0, dy = 0]) => !has(x + dx, y + dy))) wall++;
    for (const [dx, dy] of WAYS) {
      // The block is 2 along the wall and 2 deep, or 3 with the deck behind the gun.
      const [ax, ay] = [Math.abs(dy), Math.abs(dx)];
      const deep = [0, 1, 2, 3].every((k) => [0, 1].every((i) => has(x + ax * i - dx * k, y + ay * i - dy * k)));
      if (!deep || has(x + dx, y + dy) || has(x + ax + dx, y + ay + dy)) continue;
      const [cx, cy] = [dx ? (dx < 0 ? x + 1 : x) : x + 1, dy ? (dy < 0 ? y + 1 : y) : y + 1];
      let open = 0, all = 0;
      for (let a = -40; a <= 40; a += 10) for (let r = 3; r <= 15; r += 2) {
        const w = Math.atan2(dy, dx) + (a * Math.PI) / 180;
        all++;
        if (!has(Math.floor(cx + Math.cos(w) * r), Math.floor(cy + Math.sin(w) * r))) open++;
      }
      slots.push({ x: cx, y: cy, angle: Math.atan2(dy, dx), open: open / all, mid: 0 });
    }
  }
  const rails = [2, 7].map((k) => ({ x: bow[0] + 8, y: bow[1] + k, angle: 0 }));
  // Doors out on the side of the generator that is free; the beam gun in a room behind the middle that lies inside.
  const door = ([[4, 8, 0, 1], [4, 0, 0, -1]] as const).find(([x, y, dx, dy]) => !has(x + dx, y + dy));
  const inner = mods.slice(2).filter(([x]) => right - x - 4.5 <= 45).map((m) => ({ m, d: Math.abs(m[0] + 4.5 - (box.x + box.w * 0.5)) + 0.4 * Math.abs(m[1] + 4.5 - (box.y + box.h / 2)) })).sort((a, b) => a.d - b.d)[0]!.m;
  const at: [number, number] = [inner[0] + 4.5, inner[1] + 4.5];
  // Forward along the ship: a wall between two rooms near the line, as far as the light carries.
  const prisms: [number, number][] = [];
  for (let from = at; prisms.length < 2;) {
    let best: [number, number] | null = null;
    for (const [mx, my] of mods) for (const y of [3, 4, 5]) {
      const p: [number, number] = [mx + 8.5, my + y + 0.5];
      if (has(mx + 9, my + y) && p[0] > from[0] + 5 && Math.hypot(p[0] - from[0], p[1] - from[1]) <= 18 && (!best || p[0] - Math.abs(p[1] - from[1]) > best[0] - Math.abs(best[1] - from[1]))) best = p;
    }
    if (!best) break;
    prisms.push(best);
    from = best;
  }
  const doors: [number, number][] = door ? [[door[0], door[1]]] : [];
  const need = LOAD.rockets + LOAD.thermite + LOAD.autocannon;
  // What tears off later carries no great gun; before a door none either.
  const could = slots.filter((s) => !(s.x > -10 && s.x < 10 && s.y >= 0 && s.y < 10) && doors.every(([x, y]) => Math.hypot(s.x - x, s.y - y) > 3.5) && prisms.every(([x, y]) => Math.hypot(s.x - x, s.y - y) > 3));
  let picked: Slot[] = [], gap = 0;
  for (let g = 12; g >= 2.5 && picked.length < need; g -= 0.25) {
    // Along the wall from the stern on, one after the other as close as `g` allows.
    picked = [];
    for (const s of [...could].sort((a, b) => a.x - b.x || a.y - b.y)) if (s.open > 0.45 && [...picked, ...rails].every((q) => Math.hypot(q.x - s.x, q.y - s.y) >= g)) picked.push(s);
    gap = g;
  }
  const free = [...picked].sort((a, b) => b.open - a.open).slice(0, need);
  const autocannon: Slot[] = [], rockets: Slot[] = [], thermite: Slot[] = [];
  // The most open ones for those that fire straight, spread over the length; rockets amidships.
  const line = [...free].sort((a, b) => a.x - b.x), clear = line.filter((s) => s.open > 0.8), step = clear.length / LOAD.autocannon;
  for (let i = 0; i < LOAD.autocannon && clear.length > 0; i++) { const s = clear[Math.floor(i * step)]!; if (!autocannon.includes(s)) autocannon.push(s); }
  const rest = line.filter((s) => !autocannon.includes(s)).sort((a, b) => Math.abs(a.x - at[0]) - Math.abs(b.x - at[0]));
  rockets.push(...rest.slice(0, LOAD.rockets));
  thermite.push(...rest.slice(LOAD.rockets, LOAD.rockets + LOAD.thermite));
  const great = [...free, ...rails], near = (x: number, y: number, list: readonly { x: number; y: number }[], d: number): boolean => list.some((q) => Math.hypot(q.x - x, q.y - y) < d);
  const small = slots.map((s) => ({ x: s.x - (s.angle === Math.PI ? 1 : 0), y: s.y - (s.angle < 0 ? 1 : 0), angle: s.angle })).filter((s) => !near(s.x + 0.5, s.y + 0.5, great, 2.2) && !near(s.x, s.y, doors.map(([x, y]) => ({ x, y })), 1.5));
  const some = (n: number, k: number): typeof small => Array.from({ length: n }, (_, i) => small[Math.floor(((i + k) / n) * small.length) % small.length]!);
  const pulse = some(LOAD.pulse, 0.4).map((s) => ({ x: s.x + 0.5, y: s.y + 0.5, angle: s.angle }));
  const mortars = some(LOAD.mortars, 0.6).map((s) => [s.x, s.y] as [number, number]), flames = some(LOAD.flames, 0.15).map((s) => [s.x, s.y] as [number, number]);
  const gun = ({ x, y, angle }: Slot) => ({ x, y, angle });
  const base = {
    id: hull.id, name: hull.name, wide: 60, near: [0, 0, 30],
    modules: mods.map((m, i) => ({ at: m, room: i === 0 ? 'generator' : m === inner ? 'beam' : 'cargo' })),
    solid: prisms.map(([x, y]) => [x - 0.5, y - 0.5, 1, 1]), doors,
    rockets: rockets.map(gun), thermite: thermite.map(gun), autocannon: autocannon.map(gun), pulse, rails: [{ of: bow, guns: rails }],
    beam: { at, prisms, mark: [right + 6, box.y - 6] }, mortars, flames, steps: [], otters: [], thick: [],
  } as unknown as Base;
  const verdict = legal(base);
  if (rockets.length + thermite.length + autocannon.length < need) { verdict.yes = false; verdict.problems.push(`places for only ${rockets.length + thermite.length + autocannon.length} of ${need} great guns`); }
  return { base, verdict, gap, wall };
}
