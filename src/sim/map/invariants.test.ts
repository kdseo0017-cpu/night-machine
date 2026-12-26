import { describe, expect, it } from 'vitest';
import { defaultConfig } from '../../config';
import { buildMapDerived } from './derive';
import { wreckTile } from './edit';
import { checkMapDerived, checkMapState, checkTileRules, oracleRoomOf } from './invariants';
import { mapFrom } from './testHelpers';
import type { MapState } from './types';
import { ROOM_BOUNDARY as B, ROOM_OUTSIDE as O } from './types';

const cfg = defaultConfig;
const ALL = ['.#T t x', 'XDLOPdl', '.......'];

function broken(change: (map: MapState) => void): string[] {
  const map = mapFrom(['.#T', '.D.']);
  change(map);
  return checkMapState(map, cfg);
}

describe('map state invariant', () => {
  it('holds on a map with every tile kind', () => {
    expect(checkMapState(mapFrom(ALL), cfg)).toEqual([]);
  });

  it('flags a door and a turret sharing a tile', () => {
    expect(broken((m) => (m.mount['4'] = { def: 'turret', wrecked: false, door: null })).join()).toMatch(/share tile 4/);
  });

  it('flags an intact turret on a wrecked wall', () => {
    expect(broken((m) => ((m.base['2'] as { wrecked: boolean }).wrecked = true)).join()).toMatch(/intact on a wrecked base/);
  });

  it('flags a turret with no wall under it, or on a base that takes no turret', () => {
    expect(broken((m) => (m.mount['0'] = { def: 'turret', wrecked: false, door: null })).join()).toMatch(/no base building/);
    expect(
      broken((m) => {
        m.base['3'] = { def: 'door', wrecked: false, door: { open: false, locked: false } };
        m.mount['3'] = { def: 'turret', wrecked: false, door: null };
      }).join(),
    ).toMatch(/not mountable/);
  });

  it('flags buildings off the machine, unknown ids, wrong layers and bad keys', () => {
    expect(
      broken((m) => {
        m.buildable[1] = 0;
      }).join(),
    ).toMatch(/not buildable/);
    expect(broken((m) => (m.base['0'] = { def: 'nothing', wrecked: false, door: null })).join()).toMatch(/unknown def/);
    expect(broken((m) => (m.base['0'] = { def: 'turret', wrecked: false, door: null })).join()).toMatch(/mount building but sits in the base layer/);
    expect(broken((m) => (m.base['9'] = { def: 'wall', wrecked: false, door: null })).join()).toMatch(/not a tile index/);
    expect(broken((m) => (m.base['01'] = { def: 'wall', wrecked: false, door: null })).join()).toMatch(/not a tile index/);
  });

  it('flags door state on a non-door and a door without it', () => {
    expect(broken((m) => (m.base['1'] = { def: 'wall', wrecked: false, door: { open: false, locked: false } })).join()).toMatch(/carries door state/);
    expect(broken((m) => (m.base['4'] = { def: 'door', wrecked: false, door: null })).join()).toMatch(/no valid door state/);
  });

  it('flags a malformed buildable list', () => {
    expect(broken((m) => m.buildable.pop()).join()).toMatch(/entries/);
    expect(
      broken((m) => {
        m.buildable[0] = 2;
      }).join(),
    ).toMatch(/expected 0 or 1/);
  });
});

describe('tile rule invariant', () => {
  it('holds on every tile kind', () => {
    expect(checkTileRules(mapFrom(ALL), cfg)).toEqual([]);
  });
});

describe('derived data invariant', () => {
  it('holds after edits', () => {
    const map = mapFrom(['.....', '.###.', '.#.#.', '.###.', '.....']);
    const derived = buildMapDerived(map, cfg);
    expect(checkMapDerived(map, cfg, derived)).toEqual([]);
    expect(wreckTile(map, cfg, derived, 7)).toEqual({ ok: true });
    expect(checkMapDerived(map, cfg, derived)).toEqual([]);
  });

  it('flags derived data that went wrong without any pending change', () => {
    const map = mapFrom(['.....', '.###.', '.#.#.', '.###.', '.....']);
    const derived = buildMapDerived(map, cfg);
    derived.roomOf[12] = O;
    expect(checkMapDerived(map, cfg, derived).join()).toMatch(/roomOf\[12\]/);
    const derived2 = buildMapDerived(map, cfg);
    derived2.passableAuto[0] = 0;
    expect(checkMapDerived(map, cfg, derived2).join()).toMatch(/passableAuto\[0\]/);
  });

  it('the room oracle labels a small map as worked out by hand', () => {
    const map = mapFrom(['#####', '#.#.#', '#####', '..x..']);
    expect(Array.from(oracleRoomOf(map, cfg))).toEqual([B, B, B, B, B, B, 6, B, 8, B, B, B, B, B, B, O, O, O, O, O]);
  });
});
