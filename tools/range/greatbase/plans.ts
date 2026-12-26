/**
 * Four shapes of the great base: nine modules, whole and fully armed (tools/range/greatbase/README.md). Pictures only: no rule,
 * price or number of the game is in it. Tiles are counted from the corner of the module with the generator; that one and the
 * cargo deck to its left are the pair that is torn off later (src/config/battle.ts, `beginning`).
 */
import type { Place } from '../pack';

export type Room = 'generator' | 'cargo' | 'fuel' | 'smelting' | 'racks' | 'workshop' | 'crops' | 'living' | 'beam';
type Spot = readonly [number, number];
export interface Bridge { x: number; y: number; w: number; h: number }
export interface Base {
  id: string;
  /** Korean, for the corner of the picture. */
  name: string;
  modules: readonly { at: Spot; room: Room; heavy?: boolean }[];
  bridges?: readonly Bridge[];
  /** Solid blocks of the outer wall's material inside: x, y, across, down. */
  solid?: readonly (readonly [number, number, number, number])[];
  /** Doors in the outer wall. */
  doors: readonly Spot[];
  rockets: readonly Place[];
  thermite: readonly Place[];
  autocannon: readonly Place[];
  pulse: readonly Place[];
  /** Each entry fires at a target of its own, before the middle of the side of the module at `of`. */
  rails: readonly { of: Spot; guns: readonly Place[] }[];
  beam: { at: Spot; prisms: readonly Spot[]; mark: Spot };
  mortars: readonly Spot[];
  flames: readonly Spot[];
  steps: readonly Spot[];
  otters: readonly Spot[];
  /** Where the crowd is thick: x, y, radius, how thick. */
  thick: readonly (readonly [number, number, number, number])[];
}
const N = -Math.PI / 2, S = Math.PI / 2, E = 0, W = Math.PI;
const p = (x: number, y: number, angle: number): Place => ({ x, y, angle });

const keep: Base = {
  id: 'keep', name: '성채',
  modules: [
    { at: [0, 0], room: 'generator' }, { at: [-9, 0], room: 'cargo' }, { at: [-18, 0], room: 'smelting' },
    { at: [0, -9], room: 'workshop' }, { at: [-9, -9], room: 'beam', heavy: true }, { at: [-18, -9], room: 'racks' },
    { at: [0, -18], room: 'living' }, { at: [-9, -18], room: 'crops' }, { at: [-18, -18], room: 'fuel' },
  ],
  solid: [[-9, -9, 2, 2], [-2, -9, 2, 2], [-9, -2, 2, 2], [-2, -2, 2, 2], [-18, -18, 27, 2], [-18, -16, 2, 25], [7, -16, 2, 16], [-16, 7, 6, 2],
    [-18, -18, 3, 3], [6, -18, 3, 3], [-18, 6, 3, 3], [6, 6, 3, 3]],
  doors: [[-5, 8], [3, -18]],
  rockets: [p(-17, -17, N), p(8, -17, N)], thermite: [p(-17, 8, S), p(8, 8, S)],
  autocannon: [p(-9, -17, N), p(0, -17, N), p(-9, 8, S), p(0, 8, S)],
  pulse: [p(-17.5, 3.5, W), p(8.5, -12.5, E)],
  rails: [{ of: [0, -9], guns: [p(8, -4, E)] }, { of: [-18, -9], guns: [p(-17, -4, W)] }],
  beam: { at: [-4.5, -4.5], prisms: [[-4.5, -8.5], [-4.5, -17.5]], mark: [-3, -25] },
  mortars: [[-9, -9], [-1, -9], [-9, -1], [-1, -1]], flames: [[-13, -18], [4, 8], [-18, 0], [8, 1]],
  steps: [[-13, -16], [3, -16], [-13, 6], [7, 3], [-16, -8]], otters: [[2, 6], [-6, 4], [-13, 5], [4, -13], [-6, -13]],
  thick: [[-4, -26, 9, 1], [18, -5, 7, 0.9], [-27, -6, 7, 0.9], [-12, 15, 8, 0.7], [6, 15, 6, 0.6]],
};

const ship: Base = {
  id: 'ship', name: '전함',
  modules: [
    { at: [0, 0], room: 'generator' }, { at: [-9, 0], room: 'cargo' }, { at: [-18, 0], room: 'crops' },
    { at: [-18, -9], room: 'smelting' }, { at: [-9, -9], room: 'beam' }, { at: [0, -9], room: 'living' },
    { at: [-27, -5], room: 'fuel' }, { at: [9, -5], room: 'workshop' }, { at: [18, -5], room: 'racks' },
  ],
  solid: [[-18, -1, 27, 2], [12, -2, 3, 3], [-24, -2, 3, 3], [23, -5, 4, 9], [-27, -5, 2, 9], [-18, -9, 2, 2], [-18, 7, 2, 2], [7, -9, 2, 2]],
  doors: [[-14, 8], [4, -9]],
  rockets: [p(14, 0, E), p(-22, 0, W)], thermite: [p(-9, 0, N), p(1, 0, S)],
  autocannon: [p(-12, -8, N), p(5, -8, N), p(-12, 8, S), p(5, 8, S)],
  pulse: [p(26.5, -4.5, E), p(26.5, 3.5, E)],
  rails: [{ of: [18, -5], guns: [p(26, -2, E), p(26, 1, E)] }],
  beam: { at: [-4.5, -4.5], prisms: [[8.5, -0.5], [17.5, -4.5]], mark: [26, -13] },
  mortars: [[-17, -1], [-5, 0], [5, -1], [-2, -1]], flames: [[21, -5], [21, 3], [-27, -5], [-27, 3]],
  steps: [[-15, -8], [1, -8], [-15, 7], [11, -4], [21, 2]], otters: [[2, 6], [-6, 4], [-13, 4], [4, -4], [-24, -3]],
  thick: [[30, -10, 9, 1], [31, 8, 8, 0.8], [-8, -17, 9, 0.8], [-6, 16, 10, 0.8], [-34, 2, 6, 0.6]],
};

const star: Base = {
  id: 'star', name: '별 요새',
  modules: [
    { at: [0, 0], room: 'generator' }, { at: [-9, 0], room: 'cargo' }, { at: [-18, 0], room: 'beam', heavy: true },
    { at: [-27, 0], room: 'workshop' }, { at: [-36, 0], room: 'racks' }, { at: [-18, -9], room: 'living' },
    { at: [-18, -18], room: 'crops' }, { at: [-18, 9], room: 'smelting' }, { at: [-18, 18], room: 'fuel' },
  ],
  solid: [[-18, -18, 9, 2], [-18, -16, 2, 1], [-11, -16, 2, 1], [-18, 25, 9, 2], [-18, 24, 2, 1], [-11, 24, 2, 1], [-36, 0, 2, 9], [-34, 0, 1, 2], [-34, 7, 1, 2],
    [-18, 0, 2, 2], [-11, 0, 2, 2], [-18, 7, 2, 2], [-11, 7, 2, 2], [-18, -2, 2, 2], [-11, -2, 2, 2], [-18, 9, 2, 2], [-11, 9, 2, 2]],
  doors: [[4, 8], [-23, 0]],
  rockets: [p(-17, -17, N), p(-10, 26, S)], thermite: [p(-35, 1, W), p(-35, 8, W)],
  autocannon: [p(-17, -1, W), p(-10, -1, E), p(-17, 10, W), p(-10, 10, E)],
  pulse: [p(8.5, 0.5, E), p(8.5, 8.5, E)],
  rails: [{ of: [-18, -18], guns: [p(-10, -13, E)] }, { of: [-18, 18], guns: [p(-17, 23, W)] }],
  beam: { at: [-13.5, 4.5], prisms: [[-17.5, 0.5], [-22.5, 0.5]], mark: [-27, -8] },
  mortars: [[-18, 8], [-10, 0], [-10, 8], [-5, 0]], flames: [[-18, -6], [-10, -6], [-18, 15], [-10, 15]],
  steps: [[-34, 4], [-15, -16], [-13, 24], [7, 3], [-6, 7]], otters: [[2, 6], [-6, 4], [-14, -4], [-14, 13], [-22, 4]],
  thick: [[-25, -7, 8, 1], [-2, -7, 8, 1], [-25, 16, 8, 1], [-2, 16, 8, 1], [15, 4, 5, 0.5]],
};

const convoy: Base = {
  id: 'convoy', name: '대열',
  modules: [
    { at: [0, 0], room: 'generator' }, { at: [-9, 0], room: 'cargo' },
    { at: [-12, -12], room: 'crops' }, { at: [-3, -12], room: 'living' },
    { at: [12, -4], room: 'beam' }, { at: [21, -4], room: 'workshop' }, { at: [12, 5], room: 'smelting' }, { at: [21, 5], room: 'racks' },
    { at: [33, 1], room: 'fuel' },
  ],
  bridges: [{ x: 2, y: -3, w: 3, h: 3 }, { x: 9, y: 2, w: 3, h: 3 }, { x: 30, y: 2, w: 3, h: 3 }],
  doors: [[3, -4], [3, 0], [8, 3], [12, 3], [29, 3], [33, 3], [-5, 8], [25, 13]],
  rockets: [p(29, -3, N), p(13, 13, S)], thermite: [p(-11, -11, N), p(29, 13, S)],
  autocannon: [p(5, -11, N), p(-8, 8, S), p(13, -3, N), p(34, 9, S)],
  pulse: [p(41.5, 1.5, E), p(41.5, 9.5, E)],
  rails: [{ of: [33, 1], guns: [p(41, 4, E), p(41, 8, E)] }],
  beam: { at: [16.5, 0.5], prisms: [[20.5, -3.5], [25.5, -3.5]], mark: [23, -14] },
  mortars: [[-12, -4], [21, 13], [33, 1], [8, 8]], flames: [[-12, -8], [0, -12], [3, 8], [16, 13]],
  steps: [[-8, -11], [2, -11], [-3, 7], [23, -3], [18, 12]], otters: [[2, 6], [-6, 4], [-8, -8], [24, 1], [36, 6]],
  thick: [[18, -13, 9, 1], [46, 5, 8, 0.9], [-14, 13, 8, 0.8], [18, 21, 9, 0.8], [-19, -7, 6, 0.7]],
};
export const BASES: readonly Base[] = [keep, ship, star, convoy];
