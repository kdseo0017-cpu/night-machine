/**
 * Signs of the items that are decided but not in the game yet (docs/DECISIONS.md, 2026-12-22), in the manner of those in
 * looks.ts. Only the sheet of signs shows them (tools/signs.ts), so the game's page does not carry them. When an item
 * comes, its colours move to ITEM_LOOKS and its drawing to ITEM_SIGNS.
 */
import { pixels } from './looks';

export const LATER_SIGNS: Readonly<Record<string, string>> = {
  polymer: pixels(`<path d="M3 6L13 1l4 7-3 1.5 2 3.5L6 17z" fill="#5f7680"/><path d="M4 5.5L13 1l1.5 2.5-9 4.5z" fill="#8ba1a3"/><circle cx="6" cy="11" r="5" fill="#a9bab4"/><path d="M6 11.5a1 1 0 0 1 1-1.5 2 2 0 0 1 0 3.5 3 3 0 0 1-3.5-3.5 3.5 3.5 0 0 1 4-2.5" stroke="#33454e" fill="none"/>`),
  fiberwood: pixels(`<path d="M3 2l2-1 2 1 2-1 2 1 2-1 2 1c0 3-3 4-3 7s3 4 3 7l-2 1-2-1-2 1-2-1-2 1-2-1c0-3 3-4 3-7S3 5 3 2z" fill="#d9bd77"/><path d="M7 3v13M11 3v13" stroke="#a2823f"/><path d="M5 8h8v2H5z" fill="#6b4a26"/>`),
};
