/** The three overlays and their switch (docs/DECISIONS.md, 2026-12-25, addendum 39). */
import { describe, expect, it } from 'vitest';
import { battleConfig } from '../config';
import { footprint, objectDef } from '../sim/battle/derive';
import { buildProblem, objectMoveProblem } from '../sim/battle/placement';
import type { Tool } from './controls';
import { setLang, TEXTS } from './i18n';
import { LAYERS, layerFor, LayerSwitch, roomGives, shutKey, shutTiles, sightOf } from './layers';
import { Session } from './session';
import './testHouse';

const HAND: Tool = { kind: 'hand' };
const build = (def: string): Tool => ({ kind: 'build', def, turned: false });
const board = () => {
  setLang('en');
  return new Session({ seed: 8, start: 'lastDay' }).board();
};

describe('overlays', () => {
  it('a tool turns on the one that fits, and putting it down turns it off', () => {
    const is = board();
    const s = new LayerSwitch();
    expect([layerFor(is, build('turret')), layerFor(is, build('wall')), layerFor(is, build('workbench')), layerFor(is, HAND)]).toEqual(['power', 'rooms', 'place', null]);
    expect([s.shown(is, HAND), s.shown(is, build('turret')), s.shown(is, HAND)]).toEqual([null, 'power', null]);
    // What the player has switched on is there again afterwards.
    s.press('rooms', is, HAND);
    expect([s.shown(is, build('turret')), s.shown(is, HAND)]).toEqual(['power', 'rooms']);
    // Switched off with the tool in hand it stays off for this tool, not for the next.
    s.press('power', is, build('turret'));
    expect([s.shown(is, build('turret')), s.shown(is, build('workbench'))]).toEqual([null, 'place']);
  });

  it('marks as closed exactly what a thing of one tile cannot take', () => {
    const is = board();
    const shut = new Set(shutTiles(is, build('materialRack')));
    is.d.deck.forEach((on, tile) => on === 1 && expect(shut.has(tile)).toBe(buildProblem(is, 'materialRack', tile, false) !== null));
    // With empty hands there still are open and closed tiles, and everything that stands is closed.
    const plain = new Set(shutTiles(is, HAND));
    for (const o of is.b.objects) if (!objectDef(is.cfg, o).onHull) expect(plain.has(o.tile)).toBe(true);
    expect(is.d.deck.some((on, tile) => on === 1 && !plain.has(tile))).toBe(true);
  });

  it('a thing that is carried does not stand in its own way: closed is where it cannot be put down', () => {
    const is = new Session({ seed: 1, start: 'bigRaid' }).board();
    let own = 0;
    for (const o of is.b.objects) {
      const def = objectDef(is.cfg, o);
      if (!def.movable || def.onHull) continue;
      const carry: Tool = { kind: 'carry', what: 'object', from: o.id, def: o.def, turned: o.turned, flipped: o.flipped };
      const shut = new Set(shutTiles(is, carry));
      const free = [...is.d.deck.keys()].filter((tile) => is.d.deck[tile] === 1 && objectMoveProblem(is, o.id, tile, o.turned, o.flipped) === null);
      const covered = new Set(free.flatMap((tile) => footprint(def, tile, o.turned, is.d.width)));
      expect([...is.d.deck.keys()].filter((tile) => is.d.deck[tile] === 1 && !covered.has(tile))).toEqual([...shut]);
      if (free.includes(o.tile)) for (const tile of footprint(def, o.tile, o.turned, is.d.width)) expect([o.def, shut.has(tile)]).toEqual([o.def, false]);
      if (free.includes(o.tile)) own++;
      // Two of a kind are closed off differently.
      expect(shutKey(is, carry)).not.toBe(shutKey(is, { ...carry, from: -1 }));
    }
    expect(own).toBeGreaterThan(5);
  });

  it('goes by the way a machine looks: all four of them, one after the other', () => {
    setLang('en');
    const is = new Session({ seed: 1, start: 'beginning' }).board();
    const machines = Object.keys(is.cfg.objects).filter((id) => is.cfg.objects[id]!.front && is.cfg.objects[id]!.buildable);
    expect(machines).toContain('workbench');
    for (const def of machines) {
      const object = is.cfg.objects[def]!;
      const ways = [false, true].flatMap((turned) => [false, true].map((flipped): Tool => ({ kind: 'build', def, turned, flipped })));
      for (const way of ways) {
        if (way.kind !== 'build') continue;
        const shut = new Set(shutTiles(is, way));
        const open = [...is.d.deck.keys()].filter((tile) => is.d.deck[tile] === 1 && buildProblem(is, def, tile, way.turned, way.flipped) === null);
        const covered = new Set(open.flatMap((tile) => footprint(object, tile, way.turned, is.d.width)));
        is.d.deck.forEach((on, tile) => on === 1 && expect([def, way.turned, way.flipped, tile, shut.has(tile)]).toEqual([def, way.turned, way.flipped, tile, !covered.has(tile)]));
      }
      expect(new Set(ways.map((way) => shutKey(is, way))).size).toBe(ways.length);
    }
    // It does make a difference, or this would show nothing.
    const bench = [false, true].map((flipped) => shutTiles(is, { kind: 'build', def: 'workbench', turned: false, flipped }).join());
    expect(bench[0]).not.toBe(bench[1]);
  });

  it('counts the turrets that see a place outside, without those that only shoot at what others see', () => {
    const is = board();
    const seen = sightOf(is);
    expect(seen.size).toBeGreaterThan(0);
    for (const [tile, n] of seen) expect(is.d.deck[tile] !== 1 && n >= 1).toBe(true);
    for (const [key, m] of Object.entries(is.map.mount)) if (is.cfg.weapons[m.def]?.fire !== 'arc') delete is.map.mount[key];
    expect(sightOf(is).size).toBe(0);
  });

  it('says for every room of use what it gives', () => {
    const is = board();
    for (const use of Object.keys(battleConfig.battle.day.rooms)) expect(roomGives(is, use)).not.toBe('');
    expect(roomGives(is, '')).toBe('');
    for (const id of LAYERS) for (const texts of Object.values(TEXTS)) expect(`layer.${id}.about` in texts).toBe(true);
  });
});
