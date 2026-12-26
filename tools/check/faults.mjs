// Proves the checks: builds the game with fifteen faults put in on purpose, one page each, and asks whether the check that is
// there for it finds it, and does not find it in the page as it is.
//   npm run build && node tools/check/faults.mjs [names=all]
// Nothing under src/ is touched: each page is built from a copy in dist/faults. Exits 1 when a fault stays unseen.
import { spawn } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { root, sideBySide } from './kit.mjs';

/** `file` gets `put` in the place of `old` (at its end without one); `check` has to say `says`, and to fail unless it only tells what has changed. */
const FAULTS = {
  pushedOff: {
    fault: 'the lever is pushed off the page at 838',
    file: 'src/ui/style.css', put: '\n@media (max-width: 900px) { #lever { translate: 90px 0; } }\n',
    check: ['tools/fit-check.mjs', 'peace', '838x870'], says: /#lever .*(outside|cut off|window)/,
  },
  overlapping: {
    fault: 'the box with the time lies over the row of buttons at the bottom',
    file: 'src/ui/style.css', put: '\n#corner { translate: -200px 0; }\n',
    check: ['tools/fit-check.mjs', 'peace', '960x870'], says: /lie over each other/,
  },
  wrongTile: {
    fault: 'a click means the tile to the right of it',
    file: 'src/ui/look/pick.ts', old: 'const x = camera.tileX(px);', put: 'const x = camera.tileX(px) + 1;',
    check: ['tools/behave.mjs', 'hand'], says: /FAIL|BROKE OFF/,
  },
  lostClick: {
    fault: 'a click on the map is lost',
    file: 'src/ui/main.ts', old: 'else if (!press.moved) controls.use(', put: 'else if (press.moved) controls.use(',
    check: ['tools/behave.mjs', 'hand'], says: /FAIL|BROKE OFF/,
  },
  underGlass: {
    fault: 'an unseen box lies over the buttons of a panel',
    file: 'src/ui/style.css', put: '\n#gizmos::after { content: ""; position: absolute; inset: 0; z-index: 9; pointer-events: auto; }\n',
    check: ['tools/behave.mjs', 'hand'], says: /FAIL|BROKE OFF/,
  },
  refusedOrder: {
    fault: 'the rules refuse what an otter is told to do first',
    file: 'src/sim/battle/commands.ts', old: "  'otter.do': (ctx, cmd) => (", put: "  'otter.do': (ctx, cmd) => (cmd.otter >= 0 ? BAD : ",
    check: ['tools/behave.mjs', 'hand'], says: /FAIL|BROKE OFF/,
  },
  refusedPost: {
    fault: 'the rules refuse to send a fighting otter to a tile',
    file: 'src/sim/battle/commands.ts', old: "  'otter.move': (ctx, cmd) => (", put: "  'otter.move': (ctx, cmd) => (cmd.otter >= 0 ? BAD : ",
    check: ['tools/behave.mjs', 'first'], says: /FAIL|BROKE OFF/,
  },
  blackLight: {
    fault: 'the light picture is black',
    file: 'src/ui/look/gl/post.ts', old: 'value = tier.exposure;', put: 'value = this.lean ? 0 : tier.exposure;',
    check: ['tools/look.mjs', 'raidLight', '--out=blackLight'], says: /FAIL raidLight: it is black/,
  },
  brokenShader: {
    fault: 'a shader of the light picture that the card refuses',
    file: 'src/ui/look/gl/lean.ts', old: 'float H(vec2 o) { return', put: 'float H(vec2 o) { retrun',
    check: ['tools/look.mjs', 'baseLight', '--alone', '--out=brokenShader'], says: /FAIL baseLight: .*the card refuses a shader/,
  },
  otherStone: {
    fault: 'the racks for materials are of darker stone',
    file: 'src/ui/look/models/kit/rack.js', old: 'lid: granite(1.04,', put: 'lid: granite(0.8,',
    check: ['tools/look.mjs', 'stand', '--out=otherStone'], says: /^stand: materialRack: .* differs/, fails: false,
  },
  missingModel: {
    fault: 'the racks for materials never come into the picture',
    file: 'src/ui/look/stamp.ts', old: '    this.scene.add(object);\n    object.begin();', put: '    if (!thing.lidded) this.scene.add(object);\n    object.begin();',
    check: ['tools/look.mjs', 'base', '--out=missingModel'], says: /FAIL base: something is missing/,
  },
  trembling: {
    fault: 'a fast game lays the ground of its last picture by the machine',
    file: 'src/ui/look/flow.ts', old: 'const gone = { x: was.x - ground.x, y: was.y - ground.y };', put: 'const gone = { x: 0, y: 0 };',
    check: ['tools/rest-check.mjs', 'light'], says: /FAIL light, the ground at 12x/,
  },
  smearing: {
    fault: 'a fast game lays the machine of its last picture by the ground',
    file: 'src/ui/look/painter.ts', old: 'post.parts = flow.went.x !== 0 || flow.went.y !== 0 ? this.rects.length : 0;', put: 'post.parts = 0;',
    check: ['tools/rest-check.mjs', 'light'], says: /FAIL light, machine and ground at 12x, the view going along/,
  },
  flashingMachine: {
    fault: 'a machine that races over a view at rest is not blurred, and flashes',
    file: 'src/ui/look/painter.ts', old: 'post.blurs.set(blur.x, 0, blur.y);', put: '',
    check: ['tools/rest-check.mjs', 'light'], says: /FAIL light, the ground beside the machine at 12x, by day/,
  },
  slidingShadows: {
    fault: 'the shadows of the light picture stay a picture behind while the machine drives',
    file: 'src/ui/look/lights.ts', old: ' || driven.x !== drawnAt.x || driven.y !== drawnAt.y', put: '',
    check: ['tools/rest-check.mjs', 'light'], says: /FAIL light, the ground at 1x/,
  },
};

const run = (args, cwd, env = {}) => new Promise((done) => {
  const child = spawn(process.execPath, args, { cwd, env: { ...process.env, ...env } });
  let said = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (data) => (said += data));
  child.on('close', (status) => done({ said, status }));
});

const names = process.argv[2] ? process.argv[2].split(',') : Object.keys(FAULTS);
let unseen = 0;
await sideBySide(names, async (name) => {
  const { fault, file, old, put, check, says, fails = true } = FAULTS[name];
  const at = join(root, 'dist', 'faults', name);
  rmSync(at, { recursive: true, force: true });
  mkdirSync(join(at, 'tools'), { recursive: true });
  cpSync(join(root, 'src'), join(at, 'src'), { recursive: true });
  cpSync(join(root, 'tools', 'build.mjs'), join(at, 'tools', 'build.mjs'));
  symlinkSync(join(root, 'node_modules'), join(at, 'node_modules'));
  const text = readFileSync(join(at, file), 'utf8');
  if (old && text.split(old).length !== 2) throw new Error(`${name}: the place in ${file} is not there any more`);
  writeFileSync(join(at, file), old ? text.replace(old, () => put) : text + put);
  const built = await run([join(at, 'tools', 'build.mjs'), 'game'], at);
  if (built.status !== 0) throw new Error(`${name}: ${built.said}`);
  const [bad, good] = await Promise.all([run(check, root, { CHECK_PAGE: join(at, 'dist', 'night-machine.html') }), run([...check.slice(0, 2), ...check.slice(2).map((x) => (x.startsWith('--out') ? `${x}-not` : x))], root)]);
  const found = bad.said.split('\n').find((line) => says.test(line));
  const anyway = good.said.split('\n').find((line) => says.test(line));
  const ok = found && (bad.status !== 0 || !fails) && !anyway;
  if (!ok) unseen++;
  console.log(`${ok ? 'found ' : 'UNSEEN'} ${fault}\n       ${check.join(' ')}\n       ${ok ? found.trim().slice(0, 200) : `${anyway ? `also without the fault: ${anyway.slice(0, 200)}` : bad.said.split('\n').slice(-12).join('\n       ')}`}`);
}, 2);
// Whole copies of the game: only those that are still to be looked into stay.
if (unseen === 0) rmSync(join(root, 'dist', 'faults'), { recursive: true, force: true });
process.exit(unseen === 0 ? 0 : 1);
