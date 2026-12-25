/** The bar shown while a turret is placed (director, docs/DECISIONS.md, 2026-12-23, addendum 12). */
import { describe, expect, it } from 'vitest';
import { battleConfig } from '../../config';
import { gaugeHtml } from '../../ui/bits';
import { powerGauge, turretDraw, type PowerGauge } from './power';
import { bench } from './testHelpers';

const { block } = battleConfig.battle.power;
const { output } = battleConfig.battle.growth.tiers[0]!;
const BASIC = turretDraw(battleConfig, block);

/** The bar with `n` turrets standing and one of `def` in hand; the last `planned` of them are only plans. */
function holding(n: number, def = block, planned = 0): PowerGauge {
  const t = bench();
  const { state } = t.world;
  state.map.mount = Object.fromEntries(Array.from({ length: n - planned }, (_, i) => [String(i), { def: block, wrecked: false }])) as typeof state.map.mount;
  for (let i = 0; i < planned; i++) t.b.jobs.push({ kind: 'build', def: block } as (typeof t.b.jobs)[number]);
  return powerGauge(state, t.config, def);
}
const count = (html: string, what: string): number => html.split(`class="${what}"`).length - 1;

describe('the power bar beside a turret in hand', () => {
  it('counts the basic turrets that could still fire, the one in hand included', () => {
    for (const n of [0, 13, 14]) {
      const g = holding(n);
      expect(g.standby).toBe((n + 1) * BASIC.standby);
      expect(g.blocks).toBe(Math.floor((output - g.standby) / BASIC.firing));
    }
    // The count of the decision: 14 leave 4 blocks, the 15th breaks one.
    expect([holding(13), holding(14)].map((g) => [g.blocks, g.breaks])).toEqual([[4, false], [3, true]]);
  });

  it('plans count like turrets that stand, and wrecks do not', () => {
    expect(holding(14, block, 6)).toEqual(holding(14));
    const t = bench();
    for (const m of Object.values(t.world.state.map.mount)) m.wrecked = true;
    expect(powerGauge(t.world.state, t.config, block).standby).toBe(BASIC.standby);
  });

  it('a mortar takes more standby; the blocks stay those of a basic turret', () => {
    const g = holding(0, 'mortar');
    expect(g.standby).toBe(turretDraw(battleConfig, 'mortar').standby);
    expect(g.block).toBe(BASIC.firing);
  });

  it('with more standby than output there are no blocks and nothing is wider than the bar', () => {
    const g = holding(Math.ceil(output / BASIC.standby) + 5);
    expect([g.blocks, g.breaks]).toEqual([0, false]);
    expect(gaugeHtml(g)).toContain('width:100.00%');
  });

  it('draws one shape for each block, the lost one broken, and no words', () => {
    const [whole, broken] = [gaugeHtml(holding(13)), gaugeHtml(holding(14))];
    expect([count(whole, 'block'), count(whole, 'broken'), count(broken, 'block'), count(broken, 'broken')]).toEqual([4, 0, 3, 1]);
    expect(broken.replace(/<[^>]*>/g, '')).toBe('');
  });
});
