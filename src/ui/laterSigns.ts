/**
 * Signs of the items that are decided but not in the game yet (docs/DECISIONS.md, 2026-12-22), in the manner of those in
 * looks.ts. Only the sheet of signs shows them (tools/signs.ts), so the game's page does not carry them. When an item
 * comes, its colours move to ITEM_LOOKS and its drawing to ITEM_SIGNS.
 */
import { flat, pixels } from './looks';

export const LATER_SIGNS: Readonly<Record<string, string>> = {
  // The guns as goods: the iron dome on its ring with the thick barrel, the steel box with the tube that leans out of it.
  turret: flat(['#4b545d', 'M1 13h1C2 8 4 5 7.5 5h1L15.5 2 17.5 6.5 13 8.5c.7 1.3 1 2.8 1 4.5h1v4H1z'], ['#a3aeb8', 'M3 12.5C3 8.5 5 6 8 6c3 0 5 2.5 5 6.5z'], ['#c9d3dc', 'M8.5 8L14.8 5.2l1 2.3L9.5 10.3z'], ['#efe6cf', 'M14 4l2-.9 1.6 3.7-2 .9z'], ['#6b7681', 'M2 14h12v2H2z']),
  mortar: flat(['#414950', 'M1 9h4L4 2l8-1.5L13.5 9H17v8.5H1z'], ['#a3aeb8', 'M6 9L5.3 5l6-1 .9 5z'], ['#dfe6ec', 'M4 2.2l8-1.5.6 3.3-8 1.5z'], ['#15181c', 'M6 2.7l4.2-.8.2 1.2-4.2.8z'], ['#7e8a95', 'M2 10h14v3H2z'], ['#59636d', 'M2 14h14v2.5H2z']),
  polymer: pixels(`<path d="M3 6L13 1l4 7-3 1.5 2 3.5L6 17z" fill="#5f7680"/><path d="M4 5.5L13 1l1.5 2.5-9 4.5z" fill="#8ba1a3"/><circle cx="6" cy="11" r="5" fill="#a9bab4"/><path d="M6 11.5a1 1 0 0 1 1-1.5 2 2 0 0 1 0 3.5 3 3 0 0 1-3.5-3.5 3.5 3.5 0 0 1 4-2.5" stroke="#33454e" fill="none"/>`),
  fiberwood: pixels(`<path d="M3 2l2-1 2 1 2-1 2 1 2-1 2 1c0 3-3 4-3 7s3 4 3 7l-2 1-2-1-2 1-2-1-2 1-2-1c0-3 3-4 3-7S3 5 3 2z" fill="#d9bd77"/><path d="M7 3v13M11 3v13" stroke="#a2823f"/><path d="M5 8h8v2H5z" fill="#6b4a26"/>`),
  potato: pixels(`<path d="M1 11C1 7 5 6 8 4s9-1 9 4-4 7-9 7-7-1-7-4z" fill="#c79a58"/><path d="M1 11c3 3 13 2 16-3 0 5-4 7-9 7s-7-1-7-4z" fill="#a0763c"/><path d="M6 8h2v1.5H6zM11 6.5h2V8h-2z" fill="#5f4120"/>`),
  luxuryMeal: pixels(`<path d="M2 11a4 5 0 0 1 8 0z" fill="#ffc04a"/><path d="M7 11a4.5 7 0 0 1 9 0z" fill="#e0772e"/><path d="M1 11h16v1c0 1.5-3 3-8 3s-8-1.5-8-3z" fill="#7d8994"/><path d="M1 11h16v1H1z" fill="#dfe8ed"/>`),
};
