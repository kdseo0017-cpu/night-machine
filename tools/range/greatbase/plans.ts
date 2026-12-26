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
  /** Where the picture looks, beside the middle of it all. */
  eye?: Spot;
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

/** Four corner towers stand three tiles out, so the outline has notches like a castle; below, a wide one is the gate. */
const keep: Base = {
  id: 'keep', name: '성채', eye: [0, -2],
  modules: [
    { at: [0, 0], room: 'generator' }, { at: [-9, 0], room: 'cargo' }, { at: [-24, 0], room: 'smelting' },
    { at: [-3, -9], room: 'workshop' }, { at: [-12, -9], room: 'beam', heavy: true }, { at: [-21, -9], room: 'racks' },
    { at: [0, -18], room: 'living' }, { at: [-12, -18], room: 'crops' }, { at: [-24, -18], room: 'fuel' },
  ],
  solid: [[-12, -9, 2, 2], [-5, -9, 2, 2], [-12, -2, 2, 2], [-5, -2, 2, 2], [-24, -18, 9, 2], [-24, -18, 2, 9], [-12, -18, 9, 2], [0, -18, 9, 2], [7, -18, 2, 9],
    [-24, 7, 9, 2], [-24, 0, 2, 9], [-24, -18, 3, 3], [6, -18, 3, 3], [-24, 6, 3, 3], [6, 6, 3, 3]],
  doors: [[-4, 8], [-9, -9]],
  rockets: [p(-23, -17, N), p(8, -17, N)], thermite: [p(-23, 8, S), p(8, 8, S)],
  autocannon: [p(-11, -17, N), p(-4, -17, N), p(-16, 8, S), p(-8, 8, S)],
  pulse: [p(-23.5, 4.5, W), p(8.5, -12.5, E)],
  rails: [{ of: [-3, -9], guns: [p(5, -4, E)] }, { of: [-21, -9], guns: [p(-20, -4, W)] }],
  beam: { at: [-7.5, -4.5], prisms: [[-7.5, -8.5], [-7.5, -17.5]], mark: [-6, -25] },
  mortars: [[-12, -9], [-4, -9], [-12, -1], [-4, -1]], flames: [[-16, -18], [0, -18], [-24, 1], [8, 1]],
  steps: [[-19, -15], [3, -15], [-19, 5], [7, 3], [-17, -8]], otters: [[2, 6], [-6, 4], [-18, 5], [4, -13], [-8, -13]],
  thick: [[-7, -26, 9, 1], [18, -5, 7, 0.9], [-33, -6, 7, 0.9], [-12, 14, 8, 0.9], [8, 15, 6, 0.6]],
};

/** Long and narrow, all the great guns on its axis: rockets astern, the beam gun before the bridge, its light runs forward over the bow. */
const ship: Base = {
  id: 'ship', name: '전함', eye: [4, 0],
  modules: [
    { at: [0, 0], room: 'generator' }, { at: [-9, 0], room: 'cargo' }, { at: [-9, -9], room: 'crops' }, { at: [0, -9], room: 'living' },
    { at: [-18, -5], room: 'smelting' }, { at: [-27, -5], room: 'fuel' },
    { at: [9, -5], room: 'beam', heavy: true }, { at: [18, -5], room: 'workshop' }, { at: [27, -5], room: 'racks' },
  ],
  solid: [[-9, -1, 18, 2], [32, -5, 4, 9], [-27, -5, 2, 9], [-9, -9, 2, 2], [-9, 7, 2, 2], [7, -9, 2, 2], [7, 7, 2, 2]],
  doors: [[-5, 8], [4, -9], [-9, -3], [-9, 2], [9, -3], [9, 2]],
  rockets: [p(-13, 0, N), p(-22, 0, W)], thermite: [p(5, -8, N), p(5, 8, S)],
  autocannon: [p(-7, -8, N), p(-7, 8, S), p(-4, 0, N), p(3, 0, S)],
  pulse: [p(35.5, -4.5, E), p(35.5, 3.5, E)],
  rails: [{ of: [27, -5], guns: [p(35, -2, E), p(35, 1, E)] }],
  beam: { at: [13.5, -0.5], prisms: [[22.5, -0.5], [31.5, -4.5]], mark: [38, -14] },
  mortars: [[-9, -1], [8, 0], [-1, -1], [0, 0]], flames: [[30, -5], [30, 3], [-27, -5], [-27, 3]],
  steps: [[-6, -7], [2, -7], [-17, 2], [20, -3], [30, 2]], otters: [[2, 6], [-6, 4], [-12, 3], [4, -4], [24, 2]],
  thick: [[38, -12, 9, 1], [38, 9, 8, 0.8], [2, -17, 9, 0.8], [0, 16, 10, 0.9], [-34, 1, 6, 0.6], [18, 8, 6, 0.7]],
};

/**
 * Four bastions round a core, each a step further out, so that every side has a bay where fire from two of them meets. The arm
 * with the generator runs straight, for the pair must lie as it does in the game. A plain cross and a star of three arms came before.
 */
const star: Base = {
  id: 'star', name: '별 요새', eye: [0, -2],
  modules: [
    { at: [0, 0], room: 'generator' }, { at: [-9, 0], room: 'cargo' }, { at: [-18, -6], room: 'beam', heavy: true },
    { at: [-9, -12], room: 'living' }, { at: [0, -18], room: 'crops' }, { at: [-27, -12], room: 'smelting' }, { at: [-36, -18], room: 'fuel' },
    { at: [-27, 0], room: 'workshop' }, { at: [-36, 6], room: 'racks' },
  ],
  solid: [[-36, -18, 9, 2], [-36, -18, 2, 9], [0, -18, 9, 2], [7, -18, 2, 9], [-36, 13, 9, 2], [-36, 6, 2, 9], [7, 0, 2, 2], [7, 7, 2, 2]],
  doors: [[-18, -5], [-10, -5], [-18, 1], [-10, 1], [-1, -11], [-27, -11], [-27, 7], [4, 8]],
  rockets: [p(-35, -17, N), p(8, 8, S)], thermite: [p(-19, 8, Math.PI / 3), p(-8, 8, 2 * Math.PI / 3)],
  autocannon: [p(-35, -10, S), p(-35, 7, N), p(8, -10, S), p(8, 1, N)],
  pulse: [p(-17.5, -1.5, W), p(-9.5, -1.5, E)],
  rails: [{ of: [0, -18], guns: [p(8, -14, E)] }, { of: [-36, 6], guns: [p(-35, 11, W)] }],
  beam: { at: [-13.5, -1.5], prisms: [[-20.5, -11.5], [-6.5, -11.5]], mark: [-13, -21] },
  mortars: [[-18, -6], [-10, -6], [-18, 2], [-10, 2]], flames: [[-14, -6], [-14, 2], [-27, -12], [-1, -12]],
  steps: [[-32, -13], [3, -14], [-32, 11], [-22, -5], [-4, -4]], otters: [[2, 6], [-6, 4], [-22, 4], [4, -12], [-14, 1]],
  thick: [[-13, -18, 9, 1.2], [-41, -1, 8, 0.9], [15, -4, 8, 0.9], [-13, 16, 9, 1]],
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
