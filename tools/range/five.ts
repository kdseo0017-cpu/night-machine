/**
 * The five scenes in which the weapons are looked at and counted together (tools/range/five.mjs). Same seed, same steps: the
 * same pictures. Places are in tiles from the corner of the base; the base is two closed modules side by side.
 */
import type { Id } from './mounts';
import type { Place } from './pack';

type Spot = readonly [number, number];
export interface Scene {
  name: string;
  /** Which weapons, how many of each, and after how many seconds the first shot of each falls. `aim` = where to, if it is not to choose for itself. */
  weapons: Partial<Record<Id, { count?: number; at: number; places?: readonly Place[]; aim?: Spot }>>;
  /** Seconds until all of it has been seen once. */
  long: number;
  /** Seen from as near as the game allows. */
  near?: boolean;
  /** The game's own guns; without them no weapon of the game fires. */
  guns?: { turrets: readonly Spot[]; mortars: readonly Spot[]; flames: readonly Spot[] };
  /** The crowd in heaps: middle, how wide, and its share. */
  heaps?: readonly { x: number; y: number; r: number; share: number }[];
  /** The moments that are shown: seconds, and what happens. */
  moments?: readonly (readonly [number, string])[];
  /** Tiles across at 1680x1050, and the middle of the picture. */
  look?: readonly [number, number, number];
}

const N = -Math.PI / 2;
/** Around this place the crowd is thickest in A and B, and there the thermite falls. */
const P: Spot = [9, -5.5];
const thick = (x: number, y: number): Scene['heaps'] => [{ x, y, r: 3.6, share: 110 }, { x: x + 9, y: y - 2, r: 3.5, share: 45 }, { x: x - 9, y, r: 3, share: 45 }];

export const FIVE: Record<string, Scene> = {
  a: {
    name: 'A 테르밋 뒤에 로켓 12발', long: 13, heaps: thick(...P), look: [28, 7, -3],
    weapons: { thermite: { at: 1 }, rockets: { at: 4.25, aim: P } },
    moments: [[4.5, '테르밋이 탄다'], [6.6, '로켓이 떨어지기 시작한다'], [7.75, '마지막 세 발이 함께 터진다'], [10, '연기가 남는다']],
  },
  b: {
    name: 'B 로켓 연기를 뚫는 빛줄기', long: 13, heaps: thick(...P), look: [28, 7, -3],
    weapons: { rockets: { at: 2.25, aim: P }, light: { at: 6, aim: P } },
    moments: [[5.7, '로켓이 떨어진다'], [6.1, '빛이 내리친다'], [8, '연기 속의 빛'], [11.6, '빛이 꺼진 뒤']],
  },
  c: {
    name: 'C 펄스와 빛줄기와 레일건', long: 13, heaps: [{ x: 33, y: 3, r: 4, share: 130 }, { x: 14, y: -9, r: 4, share: 70 }], look: [32, 17, 2],
    weapons: { pulse: { at: 4.5, places: [{ x: 17.5, y: 1.5, angle: 0 }] }, light: { at: 6, aim: [23.8, 1.5] }, rail: { at: 5.2 } },
    moments: [[5.2, '펄스가 멈춰 세운다'], [5.85, '레일건이 꿰뚫는다'], [6.1, '빛이 내리친다'], [8, '모두 함께']],
  },
  d: {
    name: 'D 여섯 모두', long: 13, look: [40, 10, -2],
    weapons: { autocannon: { count: 2, at: 1 }, thermite: { at: 2 }, rockets: { at: 1.65 }, rail: { at: 3 }, pulse: { at: 3.6 }, light: { at: 6 } },
    moments: [[3.9, '테르밋과 레일건'], [5.1, '로켓과 펄스'], [6.1, '빛이 내리친다'], [8, '모두 함께']],
  },
  e: {
    name: 'E 가장 자주 볼 싸움', long: 13, look: [30, 9, -2],
    guns: { turrets: [[0, 0], [4, 0], [10, 0], [16, 0]], mortars: [[2, 0], [13, 0]], flames: [[8, 0]] },
    weapons: { autocannon: { at: 1, places: [{ x: 7, y: 1, angle: N }] } },
    moments: [[2.5, '총이 열린다'], [5.1, '박격포탄이 터진다'], [8, '벽 앞'], [12, '벽 앞, 나중']],
  },
};
