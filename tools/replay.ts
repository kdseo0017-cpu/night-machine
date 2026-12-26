/**
 * Plays a record saved in the game ("Save record") back without a screen:
 *   node dist/tools/replay.mjs <record.json> [untilTick]
 * Prints each raid as it went and says whether the replay ends in the very same world as the recorded battle.
 * A record that a fault broke off (src/ui/faults.ts) names its faults, and is played one tick further: does it come again?
 * Exits 1 when the replay ends in another world. To watch the battle, open the file in the game ("Open record").
 */
import { readFileSync } from 'node:fs';
import { START_CONFIGS } from '../src/config';
import { hashWorld, replay, type CommandLog } from '../src/core';
import { createGameSim } from '../src/sim';
import { total } from '../src/sim/battle/goods';
import type { RecordFile } from '../src/ui/session';

const file = process.argv[2];
if (!file) {
  console.error('usage: node dist/tools/replay.mjs <record.json> [untilTick]');
  process.exit(2);
}
const log = JSON.parse(readFileSync(file, 'utf8')) as CommandLog & Pick<RecordFile, 'faults'> & { endHash?: string };
for (const f of log.faults ?? []) console.log(`fault in the ${f.place}, seed ${f.seed}, tick ${f.tick}, ${f.count} times: ${f.text}`);
const until = process.argv[3] === undefined ? log.endTick : Number(process.argv[3]);
const sims = Object.values(START_CONFIGS).map(createGameSim);
const sim = sims.find((s) => s.configHash === log.configHash);
if (!sim) {
  console.error('This record was made by another version of the game.');
  process.exit(2);
}
const world = replay(sim, log, until);
const b = world.state.battle;
const rate = sim.config.tickRate;
const clock = (tick: number): string => (tick < 0 ? '-' : `${Math.floor(tick / rate / 60)}:${String(Math.floor(tick / rate) % 60).padStart(2, '0')}`);

console.log(`seed ${log.seed}, ${log.entries.reduce((n, e) => n + e.commands.length, 0)} commands, ${clock(until)} played, ${world.over ? world.over.result : 'not over'}`);
for (const [i, r] of (b?.records ?? []).entries()) {
  const kills = Object.entries(r.kills).map(([w, n]) => `${w} ${n}`).join(', ');
  console.log(
    `raid ${i + 1}, day ${r.day}: ${r.count} monsters; alarm ${clock(r.alarmTick)}, lever ${clock(r.leverTick)}, contact ${clock(r.contactTick)}, over ${clock(r.clearTick)}; ` +
      `kills ${kills || 'none'}; walls broken ${r.wallsWrecked}, turrets lost ${r.turretsWrecked}, otters down ${r.downed.length}`,
  );
}
if (b) console.log(`dug ${JSON.stringify(b.dug)}; aboard ${Object.keys(sim.config.battle.items).map((i) => `${i} ${total(b, i)}`).join(', ')}; dark eras survived ${b.era.survived}`);
const hash = hashWorld(world);
if (until === log.endTick && log.faults?.some((f) => f.place === 'rules' && f.seed === log.seed && f.tick === until)) {
  try {
    sim.step(structuredClone(world));
    console.log('the tick after it goes through here: the fault does not come again');
  } catch (e) {
    console.log(`the fault comes again: ${e instanceof Error ? (e.stack ?? e.message) : String(e)}`);
  }
}
if (until !== log.endTick || !log.endHash) console.log(`world ${hash}`);
else if (hash === log.endHash) console.log(`world ${hash}: same as recorded`);
else {
  console.log(`world ${hash}: DIFFERENT from the recorded ${log.endHash}`);
  process.exit(1);
}
