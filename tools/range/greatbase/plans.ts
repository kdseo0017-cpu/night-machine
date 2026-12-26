/**
 * Three shapes of the great base: nine modules, whole and fully armed (tools/range/greatbase/README.md). Pictures only, but each
 * is one that a player could build: legal.ts asks the rules of the game. Tiles are counted from the corner of the module with
 * the generator; that one and the cargo deck to its left are the pair that is torn off later (src/config/battle.ts, `beginning`).
 * The modules stand in the order in which they can be joined.
 */
import type { Place } from '../pack';

export type Room = 'generator' | 'cargo' | 'fuel' | 'smelting' | 'racks' | 'workshop' | 'crops' | 'living' | 'beam';
type Spot = readonly [number, number];
export interface Base {
  id: string;
  /** Korean, for the corner of the picture. */
  name: string;
  /** The best corner, for the picture from near: middle x, y and tiles from top to bottom. */
  near: readonly [number, number, number];
  /** Where the picture looks, beside the middle of it all. */
  eye?: Spot;
  modules: readonly { at: Spot; room: Room; heavy?: boolean; wall?: 'wall' | 'boundWall' }[];
  /** Solid blocks of the outer wall's material inside: x, y, across, down. */
  solid?: readonly (readonly [number, number, number, number])[];
  /** Doors in the outer wall. */
  doors: readonly Spot[];
  /** All by the middle of the 2 by 2 tiles that turn; railguns and rocket launchers have a deck of 2 by 1 behind them. */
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

/**
 * A spearhead: one module, then one a little aside, two, three; every step of the bow is another length, and the two flanks step
 * differently. Railguns at the point, rockets at the widest place, the beam gun amidships; its light jumps forward along the hull.
 * The shaft of the spear is the pair: its one seam runs straight across.
 */
const ship: Base = {
  id: 'ship', name: '전함 2', eye: [1, 0], near: [35, 0, 24],
  modules: [
    { at: [0, 0], room: 'generator' }, { at: [-9, 0], room: 'cargo' }, { at: [9, 0], room: 'beam', heavy: true },
    { at: [9, -9], room: 'fuel' }, { at: [9, 9], room: 'smelting' }, { at: [18, -6], room: 'living' }, { at: [18, 3], room: 'workshop' },
    { at: [27, -4], room: 'crops' }, { at: [36, -1], room: 'racks' },
  ],
  doors: [[4, 8], [-5, 0]],
  rockets: [p(10, -8, N), p(10, 17, S)], thermite: [p(17, -8, N), p(17, 17, S)],
  autocannon: [p(26, -5, N), p(26, 11, S), p(-8, 1, W), p(-8, 8, W)],
  pulse: [p(44.5, 3.5, E), p(31.5, -3.5, N)],
  rails: [{ of: [36, -1], guns: [p(44, 1, E), p(44, 6, E)] }],
  beam: { at: [13.5, 4.5], prisms: [[26.5, 2.5], [38.5, -0.5]], mark: [48, -10] },
  mortars: [[17, 1], [17, 8], [8, 0], [8, 8]], flames: [[35, -4], [41, 7], [0, 0], [20, 11]],
  steps: [[21, -5], [29, -3], [29, 3], [21, 10], [38, 6], [2, 7]], otters: [[6, 6], [-6, 4], [22, -2], [22, 7], [40, 3]],
  thick: [[47, -9, 9, 1.1], [50, 10, 8, 0.8], [28, -13, 8, 0.7], [27, 19, 9, 0.9], [2, -8, 7, 0.7], [-2, 16, 8, 0.7], [-17, 4, 6, 0.6]],
};

/**
 * Four bastions, each stepped out from its shoulder, round a waist with the beam gun. In every bay between two of them the fire
 * of both meets. The arm with the generator runs straight, for the pair must lie as it does in the game.
 */
const star: Base = {
  id: 'star', name: '별 요새 2', eye: [0, -1], near: [-13, -10, 24],
  modules: [
    { at: [0, 0], room: 'generator' }, { at: [-9, 0], room: 'cargo' }, { at: [-18, -5], room: 'beam', heavy: true },
    { at: [-9, -9], room: 'living' }, { at: [0, -15], room: 'crops' }, { at: [-27, -10], room: 'smelting' }, { at: [-36, -16], room: 'fuel' },
    { at: [-27, -1], room: 'workshop' }, { at: [-36, 5], room: 'racks' },
  ],
  doors: [[4, 8], [-14, 3]],
  rockets: [p(-35, -15, N), p(8, 8, S)], thermite: [p(-23, -9, N), p(-4, -8, N)],
  autocannon: [p(-35, -8, S), p(-35, 6, N), p(8, -7, S), p(8, 1, N)],
  pulse: [p(-13.5, -4.5, N), p(-26.5, 1.5, W)],
  rails: [{ of: [0, -15], guns: [p(8, -11, E)] }, { of: [-36, 5], guns: [p(-35, 11, W)] }],
  beam: { at: [-13.5, 0.5], prisms: [[-18.5, -9.5], [-8.5, -8.5]], mark: [-13, -18] },
  mortars: [[-18, -5], [-10, -5], [-18, 0], [-10, 2]], flames: [[-16, -5], [-11, -5], [-18, 3], [-24, 7]],
  steps: [[-30, -15], [2, -14], [-30, 12], [-21, 6], [-22, -9], [1, 1]], otters: [[2, 6], [-6, 4], [-22, 3], [4, -12], [-5, -5]],
  thick: [[-13, -15, 8, 1.2], [-41, -2, 8, 0.9], [13, -3, 7, 0.9], [-14, 13, 9, 1], [14, -18, 6, 0.6]],
};

/**
 * Grown piece by piece round the first two modules: a clump, then an arm that bends back over the open ground before it. In the
 * corner between them everything can fire at the same place. The late modules still have the walls of an earlier step.
 */
const grown: Base = {
  id: 'grown', name: '자라난 요새', eye: [0, 0], near: [-3, -8, 25],
  modules: [
    { at: [0, 0], room: 'generator' }, { at: [-9, 0], room: 'cargo' }, { at: [-18, -4], room: 'workshop' }, { at: [-20, -13], room: 'beam', heavy: true },
    { at: [-27, -4], room: 'smelting' }, { at: [-16, -22], room: 'crops' }, { at: [-7, -24], room: 'living' }, { at: [2, -21], room: 'racks', wall: 'boundWall' }, { at: [-36, -9], room: 'fuel', wall: 'boundWall' },
  ],
  doors: [[4, 8], [-14, 4]],
  rockets: [p(-35, -8, N), p(-15, -21, N)], thermite: [p(-19, -12, N), p(-26, 4, S)],
  autocannon: [p(-12, -7, E), p(-3, 1, N), p(-3, -16, S), p(10, -13, S)],
  pulse: [p(-7.5, 0.5, N), p(-9.5, -13.5, S)],
  rails: [{ of: [2, -21], guns: [p(10, -18, E)] }, { of: [0, 0], guns: [p(8, 2, E)] }],
  beam: { at: [-15.5, -8.5], prisms: [[-11.5, -12.5], [2.5, -12.5]], mark: [8, -6] },
  mortars: [[-9, 2], [-18, -4], [-18, 1], [-16, -14]], flames: [[-12, -10], [-11, -4], [3, 0], [-6, -16]],
  steps: [[4, -20], [-4, -23], [-33, -2], [-22, 3], [2, 7], [-11, -21]], otters: [[2, 6], [-6, 4], [-14, 0], [-4, -20], [5, -17]],
  thick: [[2, -7, 7, 1.6], [16, -8, 9, 1], [-28, -16, 8, 0.8], [-12, 14, 9, 0.8], [6, -28, 7, 0.6], [-42, -3, 6, 0.5]],
};
export const BASES: readonly Base[] = [ship, star, grown];
