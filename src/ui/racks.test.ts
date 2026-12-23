import { describe, expect, it } from 'vitest';
import { objectDef } from '../sim/battle/derive';
import { LID, Lids, racksTouching, rackShown } from './racks';
import { Session } from './session';
import './testHouse';

const STEP = 1 / 60;

function start() {
  const board = new Session({ seed: 8, start: 'beginning' }).board();
  const racks = board.b.objects.filter((o) => objectDef(board.cfg, o).rackVolume > 0);
  const lids = new Lids();
  const run = (seconds: number, each: () => void = () => {}): void => {
    for (let i = 0; i < Math.round(seconds / STEP); i++) {
      lids.update(board, STEP);
      each();
    }
  };
  /** An otter puts one piece into this rack. */
  const put = (tile: number): void => {
    const goods = (board.b.stock[String(tile)] ??= {});
    goods.stone = (goods.stone ?? 0) + 1;
    lids.moved.add(tile);
  };
  for (const o of board.b.otters) o.haul = null;
  return { board, racks, lids, run, put, open: () => racks.map((r) => lids.of(r.id).open) };
}

describe('racks with a lid', () => {
  it('a click opens the rack and all that touch it, one after the other, and a second click shuts them', () => {
    const { board, racks, lids, run, open } = start();
    const { width } = board.d;
    const beside = (p: number, q: number): boolean => Math.abs((p % width) - (q % width)) + Math.abs(Math.floor(p / width) - Math.floor(q / width)) === 1;
    // A row with an end, and one that stands apart and stays shut.
    const apart = racks.filter((r) => !racks.some((q) => beside(r.tile, q.tile)));
    const group = racks.filter((r) => !apart.includes(r));
    const last = group.find((r) => group.filter((q) => beside(r.tile, q.tile)).length === 1);
    if (!last || apart.length === 0 || group.length < 3) throw new Error('the base has too few racks');
    const touching = racksTouching(board, last.id);
    expect(touching[0]).toEqual({ rack: last, steps: 0 });
    expect(touching.map(({ rack }) => rack.id).sort()).toEqual(group.map((r) => r.id).sort());
    lids.clicked = last.id;
    run(LID.next * 1.5);
    const steps = new Map(touching.map(({ rack, steps }) => [rack.id, steps]));
    for (const r of group) expect(lids.of(r.id).open > 0, `${steps.get(r.id)}`).toBe((steps.get(r.id) ?? 9) <= 1);
    run(LID.opens + LID.next * racks.length);
    expect(open()).toEqual(racks.map((r) => (apart.includes(r) ? 0 : 1)));
    lids.clicked = -1;
    run(LID.shuts + LID.next * racks.length);
    expect(open()).toEqual(racks.map(() => 0));
  });

  it('an otter opens the one rack it uses, before it is there, and it shuts again', () => {
    const { board, racks, lids, run, open } = start();
    const [rack] = racks;
    const [o] = board.b.otters;
    if (!rack || !o) throw new Error('no rack or no otter');
    run(1);
    expect(open()).toEqual(racks.map(() => 0));
    const { width } = board.d;
    o.haul = { item: 'stone', amount: 1, picks: [], to: { at: 'tile', id: rack.tile } };
    o.post = rack.tile + width;
    o.x = rack.tile % width;
    o.y = Math.floor(rack.tile / width) + 4;
    run(1);
    expect(open()).toEqual(racks.map(() => 0));
    o.y -= 2;
    run(LID.opens + STEP);
    expect(open()).toEqual(racks.map((r) => (r === rack ? 1 : 0)));
    o.haul = null;
    run(LID.hold + LID.shuts + 2 * STEP);
    expect(open()).toEqual(racks.map(() => 0));
  });

  it('it stays open while otters use it one after the other, until half a second after the last', () => {
    const { racks, lids, run, put } = start();
    const [rack] = racks;
    if (!rack) throw new Error('no rack');
    run(STEP);
    // The first of them comes and goes while the lid still rises: it opens all the way.
    let most = 0;
    let turns = 0;
    let before = 0;
    let rose = true;
    const watch = (): void => {
      const { open } = lids.of(rack.id);
      if (open !== before && rose !== open > before) {
        rose = open > before;
        turns++;
      }
      before = open;
      most = Math.max(most, open);
    };
    for (let i = 0; i < 6; i++) {
      put(rack.tile);
      run(LID.hold * 0.9, watch);
    }
    expect(most).toBe(1);
    expect(turns).toBe(0);
    put(rack.tile);
    run(LID.hold - 2 * STEP, watch);
    expect(lids.of(rack.id).open).toBe(1);
    run(LID.shuts + 4 * STEP, watch);
    expect(lids.of(rack.id).open).toBe(0);
    expect(turns).toBe(1);
  });
});

describe('the rack whose panel is open', () => {
  it('is the one on the tile that was clicked, and none while the panel tells of the room', () => {
    const { board, racks } = start();
    const [rack] = racks;
    expect(rackShown(board, rack!.tile, false)).toBe(rack!.id);
    expect(rackShown(board, rack!.tile, true)).toBe(-1);
    expect(rackShown(board, -1, false)).toBe(-1);
    const bed = board.b.objects.find((o) => objectDef(board.cfg, o).bed);
    expect(rackShown(board, bed!.tile, false)).toBe(-1);
  });
});
