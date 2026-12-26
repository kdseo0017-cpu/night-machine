/**
 * Puts a clock round chosen calls while a bench is built, so that each part of a tick or of a picture is timed on its own.
 * Nothing of it is in the game. A line that is no longer there stops the build: then this list has to follow the code.
 */
import { readFileSync } from 'node:fs';

/** By file: the call as it stands in the source, and the name of its part. */
const CALLS = {
  'src/ui/main.ts': [
    ['session.frame(real)', 'rules'],
    ['show.handle(events, session)', 'show: events'],
    ['show.update(session, real)', 'show'],
    ['painter.draw(session, signs, drawn.unseen)', 'painter'],
    ['overlay.draw(painter, show, session, signs, controls, hud.textBottom * pixelRatio(), session.playback ? null : hud.layers.shown(session.board(), controls.tool))', 'marks over it'],
    ['hud.update(session, mouse)', 'panels'],
    ['accompany(events, real)', 'music'],
  ],
  'src/ui/look/painter.ts': [
    ['this.goOn(slow)', 'painter: the deck anew'],
    ['this.rebuild(board)', 'painter: a wall is gone'],
    ['this.maps.go(slow ? Infinity : BAKE_MS)', 'painter: light of the rooms'],
    ['this.fx.update(board, show, dt)', 'painter: effects go on'],
    ['this.fx.light(rig, show, tick)', 'painter: light of the effects'],
    ['rig.apply(tier, look, half, this.zones, combat > 0.5 ? 1 : this.home, heart, now, show.ground, rest)', 'painter: lamps'],
    ['this.signs.update(board, show, signs, now, tick)', 'painter: signs'],
    ['this.fx.draw(show, tick, tier, view, lift, { exhausts: base.exhausts, pods: this.pods.pods, heart: show.scene.heart, burning: show.burning, eye, aboard: this.world.aboard, airs: this.world.airs }, rig)', 'painter: effects'],
    ['this.render(tier, session, real, now, course)', 'painter: to the card'],
  ],
};
const world = { file: 'src/ui/look/world.ts', part: 'painter: ' };
const systems = { file: 'src/sim/battle/system.ts' };

const plugin = (name, edit) => ({
  name,
  setup(b) {
    b.onLoad({ filter: /src[\\/].*\.ts$/ }, ({ path }) => {
      const at = path.replaceAll('\\', '/');
      const text = edit(at, () => readFileSync(path, 'utf8'));
      return text === undefined ? undefined : { loader: 'ts', contents: text };
    });
  },
});
const clocked = (name, call) => `globalThis.clocked('${name}', () => ${call})`;

/** The systems of the world's step. */
export const systemClocks = () => plugin('system clocks', (at, read) =>
  at.endsWith(systems.file) ? read().replace(/^( +(?:if \(.*\) )?)(\w+)\(g\);$/gm, (_, before, name) => `${before}${clocked(name, `${name}(g)`)};`).replace('openBattle(ctx);', `${clocked('openBattle', 'openBattle(ctx)')};`) : undefined);

/** The parts of a picture. */
export const pictureClocks = () => plugin('picture clocks', (at, read) => {
  const [file, calls] = Object.entries(CALLS).find(([f]) => at.endsWith(f)) ?? [];
  if (file) {
    let text = `${file.endsWith('main.ts') ? 'globalThis.clocked ??= (_, run) => run();\n' : ''}${read()}`;
    for (const [call, name] of calls) {
      if (text.split(call).length !== 2) throw new Error(`clocks: ${file} has '${call}' ${text.split(call).length - 1} times`);
      text = text.replace(call, () => clocked(name, call));
    }
    return text;
  }
  if (!at.endsWith(world.file)) return undefined;
  // Each part of the scene that its `draw` calls.
  const text = read(), from = text.indexOf('  draw(session: Session'), to = text.indexOf('\n  }\n', from);
  return text.slice(0, from) + text.slice(from, to).replace(/^    this\.(\w+)\((.*)\);$/gm, (_, name, args) => `    ${clocked(`${world.part}${name}`, `this.${name}(${args})`)};`) + text.slice(to);
});
