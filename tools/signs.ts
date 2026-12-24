/**
 * The sheet of signs: every item sign large, at its real 18 pixels, in grey and as a bare outline, those for later too; last, shapes that were not taken.
 *   npm run build && node dist/tools/signs.mjs [out=dist/signs.html]
 */
import { writeFileSync } from 'node:fs';
import { defaultConfig } from '../src/config';
import { LATER_SIGNS } from '../src/ui/laterSigns';
import { itemSign } from '../src/ui/looks';
import { OTHERS } from './signs/candidates';

const out = process.argv[2] ?? 'dist/signs.html';
const signs = [...Object.keys(defaultConfig.battle.items).map((id) => [id, itemSign(id)] as const), ...Object.entries(LATER_SIGNS)];
const others = Object.entries(OTHERS).flatMap(([id, all]) => all.map((sign, i) => [`${id}${i}`, sign] as const));
const row = (size: number, look = '', shown = signs): string => `<p style="${look}">${shown.map(([id, sign]) => `<svg data-id="${id}" width="${size}" height="${size}" viewBox="0 0 20 20">${sign}</svg>`).join('')}</p>`;
writeFileSync(
  out,
  `<!DOCTYPE html><meta charset="utf-8"><title>Signs</title><style>body { background: #10151a; } p { margin: 12px; } svg { margin-right: 18px; }</style>
${[row(90), row(90, 'filter: grayscale(1)'), row(90, 'filter: brightness(0) invert(1)'), row(18), row(18, 'filter: grayscale(1)'), row(18, 'filter: brightness(0) invert(1)'), row(90, '', others), row(18, '', others)].join('\n')}
`,
);
console.log(`wrote ${out}`);
