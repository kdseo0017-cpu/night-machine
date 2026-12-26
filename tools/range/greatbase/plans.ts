/**
 * Shapes of the great base, whole and fully armed (tools/range/greatbase/README.md): a battleship of 13 modules, and three of nine. Pictures only, but each
 * is one that a player could build: legal.ts asks the rules of the game. Tiles are counted from the corner of the module with
 * the generator; that one and the cargo deck to its left are the pair that is torn off later (src/config/battle.ts, `beginning`).
 * The modules stand in the order in which they can be joined.
 */
import type { Place } from '../pack';

export type Room = 'generator' | 'cargo' | 'fuel' | 'smelting' | 'racks' | 'workshop' | 'crops' | 'living' | 'bunks' | 'mess' | 'ward' | 'beam';
type Spot = readonly [number, number];
export interface Base {
  id: string;
  /** Korean, for the corner of the picture. */
  name: string;
  /** Tiles from top to bottom of the wide picture, and the best corner for the one from near: its middle x, y and tiles. */
  wide: number;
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
  beam: { at: Spot; prisms: readonly Spot[]; /** Towers the light does not go over in the picture. */ spare?: readonly Spot[]; mark: Spot };
  mortars: readonly Spot[];
  flames: readonly Spot[];
  /** Tiles between two basic turrets; without it they stand close. */
  basic?: number;
  /** Where the basic turrets stand; without it they are put along the wall. */
  turrets?: readonly (readonly [number, number])[];
  steps: readonly Spot[];
  otters: readonly Spot[];
  /** Where the crowd is thick: x, y, radius, how thick. */
  thick: readonly (readonly [number, number, number, number])[];
}
const N = -Math.PI / 2, S = Math.PI / 2, E = 0, W = Math.PI;
const p = (x: number, y: number, angle: number): Place => ({ x, y, angle });

/**
 * Long, tapering to both ends: every module sits a little aside from the one before, so the flank with the guns runs in steps like
 * a deck, and the other almost straight. Railguns in the bow, the beam gun amidships; its light jumps forward along the hull.
 * The pair is the lower quarter of the stern.
 */
const ship: Base = {
  id: 'ship', name: '전함 2', wide: 37, eye: [1, -1], near: [36, -1, 21],
  modules: [
    { at: [0, 0], room: 'generator' }, { at: [-9, 0], room: 'cargo' }, { at: [9, -1], room: 'beam', heavy: true },
    { at: [0, -9], room: 'fuel' }, { at: [9, -10], room: 'smelting' }, { at: [18, -8], room: 'living' }, { at: [18, 1], room: 'workshop' },
    { at: [27, -4], room: 'crops' }, { at: [36, -1], room: 'racks' },
  ],
  solid: [[42, -1, 3, 9], [36, -1, 6, 2], [27, -4, 9, 2], [18, -8, 9, 2], [9, -10, 9, 2], [0, -9, 9, 2], [18, 8, 9, 2], [-9, 0, 2, 9], [16, -1, 2, 2], [16, 6, 2, 2]],
  doors: [[4, 8], [-5, 0]],
  rockets: [p(1, -8, N), p(26, 9, S)], thermite: [p(13, -9, N), p(13, 7, S)],
  autocannon: [p(26, -7, N), p(30, 4, S), p(-8, 1, W), p(-8, 8, W)],
  pulse: [p(44.5, 3.5, E), p(31.5, -3.5, N)],
  rails: [{ of: [36, -1], guns: [p(44, 1, E), p(44, 6, E)] }],
  beam: { at: [13.5, 2.5], prisms: [[26.5, 0.5], [39.5, -0.5]], mark: [48, -10] },
  mortars: [[17, -1], [17, 6], [9, -1], [8, 8]], flames: [[35, -4], [41, 7], [-9, 4], [20, 9]],
  steps: [[25, -5], [1, -4], [33, 3], [28, 3], [38, 6], [2, 7]], otters: [[6, 6], [-6, 4], [22, -3], [22, 5], [40, 3]],
  thick: [[47, -10, 9, 1.1], [50, 9, 8, 0.8], [28, -13, 8, 0.8], [27, 17, 9, 0.9], [7, -17, 8, 0.7], [2, 16, 9, 0.8], [-17, 4, 6, 0.7]],
};

/**
 * Four bastions, each stepped out from its shoulder, round a waist with the beam gun. In every bay between two of them the fire
 * of both meets. The arm with the generator runs straight, for the pair must lie as it does in the game.
 */
const star: Base = {
  id: 'star', name: '별 요새 2', wide: 41, eye: [0, -1], near: [-13, -10, 24],
  modules: [
    { at: [0, 0], room: 'generator' }, { at: [-9, 0], room: 'cargo' }, { at: [-18, -5], room: 'beam', heavy: true },
    { at: [-9, -9], room: 'living' }, { at: [0, -15], room: 'crops' }, { at: [-27, -10], room: 'smelting' }, { at: [-36, -16], room: 'fuel' },
    { at: [-27, -1], room: 'workshop' }, { at: [-36, 5], room: 'racks' },
  ],
  solid: [[-36, -16, 9, 2], [-36, -16, 2, 9], [0, -15, 9, 2], [6, -15, 3, 6], [-36, 5, 2, 9], [-36, 12, 9, 2], [7, 0, 2, 9],
    [-18, -5, 2, 2], [-11, -5, 2, 2], [-18, 2, 2, 2], [-11, 2, 2, 2]],
  doors: [[4, 8], [-14, 3]],
  rockets: [p(-35, -15, N), p(8, 8, S)], thermite: [p(-23, -9, N), p(-4, -8, N)],
  autocannon: [p(-28, -13, E), p(1, -12, W), p(8, -7, S), p(-35, 6, N)],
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
  id: 'grown', name: '자라난 요새', wide: 43, eye: [0, 0], near: [-3, -8, 25],
  modules: [
    { at: [0, 0], room: 'generator' }, { at: [-9, 0], room: 'cargo' }, { at: [-18, -4], room: 'workshop' }, { at: [-20, -13], room: 'beam', heavy: true },
    { at: [-27, -4], room: 'smelting' }, { at: [-16, -22], room: 'crops' }, { at: [-7, -24], room: 'living' }, { at: [2, -21], room: 'racks', wall: 'boundWall' }, { at: [-36, -9], room: 'fuel', wall: 'boundWall' },
  ],
  solid: [[-13, -12, 2, 8], [-9, 0, 9, 2], [-7, -17, 9, 2], [-12, -4, 3, 2], [-16, -22, 9, 2], [-16, -22, 2, 9], [6, 0, 3, 3], [-27, 3, 9, 2]],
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

/**
 * The battleship of 13 modules the director chose (outline 3 of "전함 윤곽 2": 63 by 28 tiles): a thick superstructure, short and heavy.
 * A little unlike on its two flanks, the stern has a step. Where its guns stand is worked out with cover.ts.
 */
const TOPS = [-9, -16, -17, -11, -7, -6], ENDS = [8, 10, 9, 6, 1, 2];
const port = (x: number): Place => p(x, TOPS[Math.floor((x - 0.5) / 9)]! + 1, N);
const starboard = (x: number): Place => p(x, ENDS[Math.floor((x - 0.5) / 9)] ?? 8, S);
const battleship: Base = {
  id: 'battleship', name: '전함 3', wide: 45, eye: [1, -1], near: [38, -4, 28],
  modules: [
    { at: [0, 0], room: 'generator' }, { at: [-9, 0], room: 'cargo' }, { at: [0, -9], room: 'smelting' }, { at: [9, 2], room: 'fuel' }, { at: [9, -7], room: 'workshop' },
    { at: [18, -8], room: 'beam', heavy: true }, { at: [9, -16], room: 'bunks' }, { at: [18, 1], room: 'mess' }, { at: [18, -17], room: 'ward' }, { at: [27, -2], room: 'crops' },
    { at: [27, -11], room: 'workshop' }, { at: [36, -7], room: 'racks' }, { at: [45, -6], room: 'racks' },
  ],
  solid: [[35, -4, 1, 1]],
  doors: [[4, 8], [16, 10]],
  rockets: [p(53, -3, E), port(21), starboard(26), p(1, -1, W)],
  thermite: [starboard(48), port(16), starboard(10), port(35), port(1), starboard(30)],
  autocannon: [starboard(-7), starboard(35), port(44), p(10, -13, W)],
  pulse: [p(53.5, -5.5, N), p(9.5, -15.5, N)],
  rails: [{ of: [45, -6], guns: [p(53, 2, E)] }, { of: [18, -17], guns: [port(26)] }],
  // Two ways for the light: forward, where it goes in the picture, or over the tower aft; between them they reach all round.
  beam: { at: [22.5, -3.5], prisms: [[35.5, -3.5]], spare: [[5.5, 0.5]], mark: [60, -18] },
  mortars: [[18, -8], [26, -8], [18, 0], [26, 0]],
  flames: [[-9, 0], [45, 2], [0, 8], [18, -17], [42, -7], [17, 10], [5, -9], [53, -2], [31, 6]],
  turrets: [[22, -17], [14, 10], [11, 10], [53, 0], [14, -16], [0, -7], [26, -14], [0, -4], [53, -5], [50, 2], [32, -11], [19, 9], [11, -16]],
  steps: [],
  otters: [[6, 6], [-5, 4], [22, 5], [12, -3], [31, 1], [29, -6], [40, -4], [23, -12]],
  thick: [[60, -14, 9, 1.1], [62, 0, 8, 1], [45, 10, 10, 0.9], [38, -15, 10, 1], [28, 14, 10, 0.8], [18, -24, 10, 1], [12, 18, 9, 0.8], [2, -17, 9, 0.9], [-16, 2, 9, 1]],
};
export const BASES: readonly Base[] = [battleship, ship, star, grown];
