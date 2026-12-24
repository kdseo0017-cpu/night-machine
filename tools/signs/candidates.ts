/** Other shapes drawn for steel, stone and shale, offered to the director beside those in `looks.ts` (2026-12-24). For the sheet only, never for the game. */
import { flat } from '../../src/ui/looks';

export const OTHERS: Readonly<Record<string, readonly string[]>> = {
  steel: [
    // the same beam, seen over its corner
    flat(
      ['#a3b4c1', 'M1 4l9-4 7 4v2l-2 1v2l2 2v3l-9 4-7-4v-3l1.75-1V7L1 6z'],
      ['#2f3a45', 'M6.25 9.5L8 10l9-4-2 1v2l-8.75 4z'],
      ['#c3d0da', 'M6.25 13L8 15.5l9-4L15 9z'],
      ['#7b8c9a', 'M8 8l9-4v2l-9 4zM8 15.5l9-4V14l-9 4z'],
      ['#e8f0f6', 'M1 4l9-4 7 4-9 4z'],
    ),
  ],
  stone: [
    // a roughly hewn block with a broken corner
    flat(['#939495', 'M1 7l2-3 8-3 6 4v8l-7 4-4-1-1-2-4-1z'], ['#cfd0cf', 'M1 7l2-3 8-3 6 4-7 4-3-1z'], ['#5a5c5f', 'M10 9l7-4v8l-7 4z'], ['#6f7174', 'M1 13l4-1 3 1 2 4-4-1-1-2z']),
  ],
  shale: [
    // the flame in front of the lump
    flat(
      ['#4d5562', 'M1 12l2-4 3-2h5l4 2 2 4-2 4-4 1H4l-3-2z'],
      ['#c6d0da', 'M1 12l2-4 3-2-1 5-2 2zM11 6l4 2-1 2-2-1z'],
      ['#262b33', 'M15 9l2 3-2 4-4 1 1-6z'],
      ['#ff8a2e', 'M9.5 0c.5 3 4 5 4 9.5 0 3-2 5-5 5S4 12.5 4 9.5c0-2 1.5-3 2-5.5l2 1.5C9 4 9.5 2 9.5 0z'],
      ['#ffd97a', 'M9.5 6.5c0 1.5 2 2.5 2 4.5 0 1.5-1.5 2.5-3 2.5S6 12.5 6 11c0-1 1-1.5 1-2.5l1 .5c1-.5 1.5-1.5 1.5-2.5z'],
    ),
    // split in layers
    flat(
      ['#ff8a2e', 'M9.5 0c.5 3 3.5 5 3.5 8H5c0-2 1.5-2.5 2-4l1 1C9 4 9.5 2 9.5 0z'],
      ['#ffd97a', 'M9.5 4c0 2 1.5 2.5 1.5 4H7c0-1 1-1.5 1-2l.5.5C9 6 9.5 5 9.5 4z'],
      ['#4d5562', 'M2 8l4-1 2 1h5l3 1 1 2-1 1 1 2-2 3H3l-2-2 1-2-1-2z'],
      ['#262b33', 'M13 10l3-1 1 2-1 1h-3zM13 13h4l-2 4h-3z'],
      ['#c6d0da', 'M2 8l4-1 2 1h5l3 1-3 1H4zM2 12h14v1H1z'],
    ),
  ],
};
