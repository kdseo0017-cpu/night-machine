/**
 * What a flame turret is for: it softens shells, and the other guns kill. Plays the start with a big raid over a few
 * seeds without a picture, once as it is and once with shells that heat does not soften, and says of the shelled monsters
 * that got hot how many the other guns killed, and how long after they were hot.
 *   npm run build && node dist/tools/flames.mjs [seeds=6]
 * Prints one line of JSON; tools/browser-check.mjs reads it. One seed says nothing: in one raid of five no monster dies by fire.
 */
import { START_CONFIGS } from '../src/config';
import { createGameSim } from '../src/sim';

const base = START_CONFIGS.bigRaid;
const { heat, raids, monsters } = base.battle;
const { tickRate } = base;
/** Far longer than any of these raids takes. */
const MOST = 300 * tickRate;

interface Sum {
  /** Raids that ended in this time. */
  ended: number;
  /** Shelled monsters that got hot enough to soften and died by another gun, and the seconds between the two on average. */
  killed: number;
  seconds: number;
  /** Monsters of all kinds that died by fire alone. */
  burnt: number;
}

function play(seeds: number, by: number): Sum {
  const sim = createGameSim({ ...base, battle: { ...base.battle, heat: { ...heat, softens: { ...heat.softens, by } } } });
  const sum: Sum = { ended: 0, killed: 0, seconds: 0, burnt: 0 };
  let ticks = 0;
  for (let seed = 1; seed <= seeds; seed++) {
    const world = sim.createWorld(seed);
    const b = world.state.battle;
    if (!b) throw new Error('no battle in this start');
    const hot = new Map<number, number>();
    for (let i = 0; i < MOST && !world.over && !(b.records.length > 0 && !b.raid); i++) {
      const { events } = sim.step(world, b.raid && !b.leverDown ? [{ type: 'lever.set', down: true }] : []);
      for (const m of b.monsters) if ((monsters[m.def]?.shell ?? 0) >= (monsters[raids.mix.monster]?.shell ?? 0) && m.heat >= heat.softens.from && !hot.has(m.id)) hot.set(m.id, i);
      for (const e of events) {
        if (e.type !== 'monster.died') continue;
        const since = hot.get(e.id);
        if (e.weapon === heat.burns.weapon) sum.burnt++;
        else if (since !== undefined) {
          sum.killed++;
          ticks += i - since;
        }
      }
    }
    if (b.records.length > 0 && !b.raid) sum.ended++;
  }
  return { ...sum, seconds: sum.killed > 0 ? ticks / sum.killed / tickRate : 0 };
}

const seeds = Number(process.argv[2] ?? 6);
console.log(JSON.stringify({ seeds, asItIs: play(seeds, heat.softens.by), neverSoft: play(seeds, 0) }));
