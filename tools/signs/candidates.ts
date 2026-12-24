/** Other shapes drawn for steel, stone and shale, offered to the director beside those in `looks.ts` (2026-12-24). For the sheet only, never for the game. */
import { pixels } from '../../src/ui/looks';

const lump = (points: string, top: string, side: string, [face, light, dark]: readonly [string, string, string]): string =>
  `<path d="${points}" fill="${face}"/><path d="${side}" fill="${dark}"/><path d="${top}" fill="${light}"/>`;
const GREY = ['#8e8f90', '#c4c5c4', '#5d5f61'] as const;
const COAL = ['#434a54', '#c0c9d3', '#2b3038'] as const;

export const OTHERS: Readonly<Record<string, readonly string[]>> = {
  steel: [
    pixels(`<path d="M9 10l8-6v5l-8 6z" fill="#46535f"/><path d="M1 8l8-6h8L9 8z" fill="#e3ecf3"/><path d="M9 8l8-6v2l-8 6zM9 15l8-6v2l-8 6z" fill="#7d8e9c"/><path d="M1 8h8v2H6v5h3v2H1v-2h3v-5H1z" fill="#a9b8c4"/>`),
    pixels(`<path d="M3 8l8 3v5L1 12z" fill="#8fa0ae"/><path d="M11 11l4-4 2 4-6 5z" fill="#566573"/><path d="M3 8l4-4 8 3-4 4z" fill="#e3ecf3"/>`),
  ],
  stone: [
    pixels(`${lump('M1 11l2-6 5-3 6 1 3 6-1 5-4 2H4z', 'M3 5l5-3 6 1-3 4-6 1z', 'M11 7l3-4 3 6-1 5-4 2z', GREY)}<path d="M8 7.5l-1.5 3 2 1.5-1 4" stroke="#33363a" fill="none"/>`),
    pixels(
      lump('M4 3l8-1 2 2v4l-9 1z', 'M4 3l8-1 2 2-9 1z', 'M12 4.5l2-.5v4l-2 .2z', GREY) + lump('M1 10l7-1 1 2v5l-7 .5z', 'M1 10l7-1 1 2-7 .7z', 'M7 11l2 0v5H7z', GREY) + lump('M10 10l6-1 1 2v5l-6 0z', 'M10 10l6-1 1 2-6 .5z', 'M15 11h2v5h-2z', GREY),
    ),
  ],
  shale: [
    pixels(
      lump('M6 7l1-3 4-1 2 3-1 3H7z', 'M7 4l4-1-1 3-3 1z', 'M10 6l1-3 2 3-1 3h-2z', COAL) +
        lump('M0 14l2-4 4-1 2 3-1 4H1z', 'M2 10l4-1-1 3-3 1z', 'M5 12l1-3 2 3-1 4H5z', COAL) +
        lump('M10 11l3-2 4 1 1 4-1 2h-6z', 'M10 11l3-2 1 3-3 1z', 'M14 12l3-2 1 4-1 2h-3z', COAL) +
        lump('M6 14l1-3 3-1 2 3-1 4H7z', 'M7 11l3-1-1 3-2 1z', 'M9 13l1-3 2 3-1 4H9z', COAL),
    ),
    pixels(
      `<path d="M1 12l1-6 5-4 5 1 5 5-1 5-4 3-7 0z" fill="#434a54"/><path d="M2 6l5-4 5 1-2 2-3 0-3 3z" fill="#c0c9d3"/><path d="M4 11l3-1 2 2 3-3 3 0M7 10l1-3M9 12l0 3" stroke="#ff8a2e" stroke-width="1.5" fill="none"/><path d="M7.5 10l2 2 2-2" stroke="#ffd97a" fill="none"/>`,
    ),
  ],
};
