/** The paints of what the settlers built that is not in ../models: the deck and the track pods. */
import { paint } from '../gl/geo';

export const P = {
  hull: paint('#3b4048', 0.5, 0.3), steelD: paint('#454b55', 0.45, 0.35), steel: paint('#747c87', 0.4, 0.4), steelL: paint('#aab1ba', 0.34, 0.45),
  iron: paint('#3b3a3c', 0.5, 0.4), black: paint('#1a1b1e', 0.75), yellow: paint('#e6aa1f', 0.5), orange: paint('#e37b29', 0.5), glass: paint('#3a444c', 0.25),
} as const;
