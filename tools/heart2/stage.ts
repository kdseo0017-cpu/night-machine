/**
 * A standing picture of the game's own base with one of the generator's designs in it. tools/heart2.mjs opens it, sets it
 * and takes the pictures for docs/art/heart2-four-designs. A page for looking, not a part of the game.
 */
import { battleConfig, type GameConfig, type StartId } from '../../src/config';
import { lastDay } from '../../src/config/battle';
import type { Sim } from '../../src/core/types';
import { createGameSim } from '../../src/sim';
import type { GameCommand } from '../../src/sim/types';
import { LookPainter } from '../../src/ui/look/painter';
import { HEART } from '../../src/ui/look/tiers';
import { Session, SIMS } from '../../src/ui/session';
import { Show } from '../../src/ui/show';
import { NO_SIGNS } from '../../src/ui/signs';

type Scene = 'day' | 'night' | 'raid' | 'drive';
interface Stage {
  design: string;
  fitting: boolean;
  fitted: number;
  hurt: boolean;
  burn: number;
  fuel: number;
  surge: number;
  triangles: Record<string, number>;
  /** Tiles from its middle to its farthest point sideways, and its height. */
  reach: Record<string, number[]>;
}
const model = (globalThis as unknown as { heart2: Stage }).heart2;
const DAYS = 24;
/** Hours since midnight before day 1. */
const HOURS: Record<Scene, number> = { day: 4 * DAYS + 12, night: 4 * DAYS + 22.6, raid: 4 * DAYS + 22.6, drive: 8 * DAYS + 12 };

function open(scene: Scene): Session {
  const { battle } = battleConfig;
  const config: GameConfig = {
    ...battleConfig,
    battle: {
      ...battle,
      raids: { ...battle.raids, on: false },
      start: { ...lastDay, hour: HOURS[scene], firstRaid: { from: 9e5, to: 9e5, monsters: null }, fuel: 300, goods: { stone: 60, steel: 25, fineMeal: 3, simpleMeal: 2 } },
    },
  };
  const id = `heart2-${scene}` as StartId;
  (SIMS as Record<string, Sim>)[id] = createGameSim(config);
  return new Session({ seed: 8, start: id });
}

const show = new Show(() => {}, () => {});
Object.defineProperty(show, 'surge', { get: () => model.surge });
const view = document.getElementById('view') as HTMLElement;
const painter = new LookPainter(view, show, /[#&]light(?:&|$)/.test(location.hash) ? 'light' : 'high', () => {});
show.cues = painter.cues;
let session = open('day');

function step(real: number, draw: boolean): void {
  show.camera.width = innerWidth;
  show.camera.height = innerHeight;
  painter.resize(innerWidth, innerHeight);
  show.handle(session.frame(real), session);
  show.update(session, real);
  if (draw) painter.draw(session, NO_SIGNS, real);
}
const run = (seconds: number): void => {
  for (let t = 0; t < seconds; t += 0.05) step(0.05, false);
};
const send = (c: GameCommand): void => session.send(c);

(globalThis as Record<string, unknown>).stage = {
  scene(scene: Scene) {
    session = open(scene);
    show.settle(session);
    painter.settle(session);
    model.surge = 1;
    if (scene === 'raid') {
      send({ type: 'debug.raid', count: 34 });
      run(1);
      send({ type: 'lever.set', down: true });
      // Until the first of them have reached the wall.
      for (let k = 0; k < 90 && (session.board().b.records[0]?.contactTick ?? -1) < 0; k++) run(1);
    } else if (scene === 'drive') {
      send({ type: 'travel.steer', dx: 0, dy: -1 });
      run(9);
    } else run(scene === 'day' ? 6 : 3);
  },
  /** `full` = it burns as hard as in battle, its light in the room with it. */
  set({ full, fitting = false, fitted = 1, hurt = false, fuel = 1, off = false }: { full: boolean; fitting?: boolean; fitted?: number; hurt?: boolean; fuel?: number; off?: boolean }) {
    const { glowRun, glowCombat } = HEART;
    const { combat } = show.scene;
    const want = off ? 0 : full ? glowCombat : glowRun;
    model.surge = Math.max(0.001, want / (glowRun + (glowCombat - glowRun) * combat));
    Object.assign(model, { burn: off ? 0 : full ? 1 : 0.7, fitting, fitted, hurt, fuel });
  },
  look(tiles: number, dx = 0, dy = 0) {
    const { heart } = show.scene;
    Object.assign(show.camera, { view: tiles, x: heart.x + dx, y: heart.y + dy });
  },
  /** Some pictures one after the other: light and post effects need a few to settle. */
  draw(n: number) {
    session.paused = true;
    for (let i = 0; i < n; i++) step(0.02, true);
    session.paused = false;
  },
  counts: () => ({ ...painter.counts(), model: model.triangles, reach: model.reach }),
  board: () => session.board(),
};
