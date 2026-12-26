// Writes the game's own models as plain JSON for Blender: triangles in tiles, y up, with their colours, roughness,
// metal, light channel and moving part. Nothing is drawn; the geometry is read straight from the drawing code.
//   node tools/trailer/export-models.mjs <folder>
import { build } from 'esbuild';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const out = resolve(process.argv[2] ?? 'dist/trailer'), root = fileURLToPath(new URL('../..', import.meta.url));
mkdirSync(out, { recursive: true });
const entry = `
  import { buildGun, GUN, along } from './tools/range/rail/guns.js';
  import { build as monsters, pose as poseMonster, BODIES } from './src/ui/look/models/kit/monster.js';
  import { build as shelled, pose as poseShelled, BODIES as SHELLED } from './src/ui/look/models/kit/shelled.js';
  import { layTile } from './src/ui/look/models/kit/concrete.js';
  export { buildGun, GUN, along, monsters, poseMonster, BODIES, shelled, poseShelled, SHELLED, layTile };
`;
const file = join(out, 'models.tmp.mjs');
await build({ stdin: { contents: entry, resolveDir: root, loader: 'js' }, bundle: true, format: 'esm', platform: 'node', outfile: file, logLevel: 'error' });
const M = await import(pathToFileURL(file).href);
rmSync(file);

const round = (a) => Array.from(a, (v) => Math.round(v * 1e5) / 1e5);
/** The triangles of a rig at rest, and its parts with their pivots. */
function rest(rig) {
  const g = rig.geometry, at = Object.fromEntries(Object.entries(g.attributes).map(([k, a]) => [k, a]));
  return { attributes: Object.fromEntries(Object.entries(at).map(([k, a]) => [k, { size: a.itemSize, data: round(a.array) }])), index: Array.from(g.index.array), bones: rig.bones };
}
/** The matrices (3 x 4, rows) of all parts in one pose. */
const matrices = (rig) => round(rig.mat);

const save = (name, data) => { writeFileSync(join(out, name), JSON.stringify(data)); console.log(name); };
save('railgun.json', { ...rest(M.buildGun(1)), gun: M.GUN, ribs: Array.from({ length: M.GUN.ribs + 1 }, (_, i) => M.along(i / M.GUN.ribs)) });
for (const [name, make, pose, bodies] of [['monster', M.monsters, M.poseMonster, M.BODIES], ['shelled', M.shelled, M.poseShelled, M.SHELLED]]) {
  const set = make({ cap: 1 });
  bodies.forEach((_, kind) => {
    const poses = {};
    // How it moves, taken straight from the game: 4 s at 24 pictures a second, for every act, two of each kind. A picture is the
    // matrix of the whole body (4 x 4, columns), then those of its parts (3 x 4, rows). Tiles; it goes toward +x.
    for (const act of ['wait', 'walk', 'push']) for (let seed = 1; seed <= 2; seed++) {
      poses[`${act}${seed}`] = Array.from({ length: 98 }, (_, i) => {
        const t = 3 + 5.37 * seed + i / 24, speed = act === 'walk' ? 0.34 : 0;
        pose(set, { x: (speed * i) / 24, y: 0, z: 0, face: 0, act, kind, seed: seed * 7 + kind, speed }, t);
        const rig = set.rigs[kind];
        return [...round(rig.instanceMatrix.array.slice(0, 16)), ...matrices(rig)];
      });
    }
    save(`${name}${kind}.json`, { ...rest(set.rigs[kind]), poses });
  });
}
