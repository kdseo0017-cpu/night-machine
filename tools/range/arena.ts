/**
 * A base with the guns one wants to see and a crowd that never ends. The simulation is the game's own, with the game's
 * own numbers for every gun; only what would end the show is changed: the walls hold, no other raid comes, the
 * generator gives what is asked of it. The shockwave launcher has no rules yet, so its push is made here; so are the fire
 * of the flame projector and the heat of the monsters in it, until the game has rules for them.
 */
import { battleConfig, type GameConfig, type StartId } from '../../src/config';
import type { FlameEvent, ShockWave } from '../../src/ui/show';
import { SIMS, Session } from '../../src/ui/session';
import { createGameSim } from '../../src/sim';
import { makeMonster } from '../../src/sim/battle/monsters';
import type { MonsterDef } from '../../src/config/battle';
import type { Monster } from '../../src/sim/battle/types';
import type { GameEvent } from '../../src/sim/types';
import type { Sim } from '../../src/core/types';

export type Weapon = 'turret' | 'mortar' | 'rifle' | 'wave' | 'flame' | 'all';
export interface Order {
  weapon: Weapon;
  count: 1 | 4 | 12;
}
type Side = 'n' | 'e' | 'w';
type Spot = readonly [number, number];
interface Plan {
  turrets: readonly Spot[];
  /** Turrets that only shine: in a real raid no weapon stands in the dark by itself. */
  lamps: readonly Spot[];
  mortars: readonly Spot[];
  flames: readonly Spot[];
  /** Every so many-th monster has a shell; 0 = none. */
  shells: number;
  /** Firing steps with an otter each; the first `waves` of them hold a launcher instead of a rifle. */
  steps: readonly Spot[];
  waves: number;
  crowd: number;
  from: readonly Side[];
}

const GUNS: readonly Spot[] = [[4, 0], [0, 0], [8, 0], [8, 4], [2, 0], [6, 0], [0, 4], [8, 2], [0, 2], [8, 6], [0, 6], [8, 8]];
const STEPS: readonly Spot[] = [[4, 1], [6, 1], [2, 1], [7, 4], [5, 1], [3, 1], [1, 4], [7, 2], [1, 2], [7, 6], [1, 6], [7, 3]];
const LAMPS: readonly Spot[] = [[0, 0], [8, 0]];
const FIRES: readonly Spot[] = [[4, 0], [1, 0], [7, 0], [8, 3], [0, 3], [8, 7], [0, 6], [5, 0]];
const AT: readonly Spot[] = [[3, 0], [7, 0], [8, 5]];

function planOf({ weapon, count }: Order): Plan {
  const from: readonly Side[] = count === 1 ? ['n'] : count === 4 ? ['n', 'n', 'e'] : ['n', 'n', 'e', 'w'];
  const crowd = { 1: 14, 4: 30, 12: 64 }[count];
  const none = { turrets: [], lamps: LAMPS, mortars: [], flames: [], shells: 0, steps: [], waves: 0, from };
  if (weapon === 'turret') return { ...none, lamps: [], turrets: GUNS.slice(0, count), crowd };
  if (weapon === 'mortar') return { ...none, lamps: [[1, 0], [7, 0]], mortars: GUNS.slice(0, count), crowd: crowd + 10 };
  if (weapon === 'rifle') return { ...none, steps: STEPS.slice(0, count), crowd };
  if (weapon === 'wave') return { ...none, steps: STEPS.slice(0, count), waves: count, crowd: crowd + 14 };
  if (weapon === 'flame') return { ...none, lamps: [], flames: FIRES.slice(0, count === 12 ? 8 : count), turrets: count === 1 ? [[2, 0]] : [[2, 0], [6, 0], [8, 5]], shells: 2, crowd: { 1: 16, 4: 40, 12: 70 }[count] };
  const share = { 1: 1, 4: 2, 12: 3 }[count];
  return { ...none, lamps: [], turrets: GUNS.slice(0, count), mortars: AT.slice(0, { 1: 1, 4: 1, 12: 3 }[count]), steps: STEPS.slice(0, share + 1), waves: 1, crowd: crowd + 6 };
}

/** The room of the game's own late base, as far as the firing steps leave place for it. */
const ROOM = [
  { def: 'heart', x: 3, y: 3, turned: false },
  { def: 'gearRack', x: 2, y: 7, turned: false },
  { def: 'fuelTank', x: 6, y: 4, turned: true },
  { def: 'smelter', x: 6, y: 6, turned: false },
  // On their two tiles beside the generator.
  { def: 'bed', x: 2, y: 2, turned: false },
  { def: 'bed', x: 2, y: 5, turned: false },
  { def: 'materialRack', x: 4, y: 2, turned: false },
  { def: 'materialRack', x: 5, y: 2, turned: false },
  { def: 'materialRack', x: 3, y: 6, turned: false },
];
const PLENTY = 100_000;
/** With the switch for too little power on: a third of what the turrets ask for. */
const SCARCE = 0.4;

/** What fire does here, for the picture only: tiles it reaches, half the angle of its cone, degrees a second, what is left of the heat after one, harm a second to stone that is soft, and to a cold shell. */
const FIRE = { reach: 4, half: 0.33, heats: 420, cools: 0.72, harm: 26, shell: 0.12, every: 0.25 };
const SHELL = { hp: 4, speed: 0.6 };

export const WAVE = { reach: 3, wide: 5, push: 2, still: 2 };
/** Seconds between two waves of one launcher. In the game the charges set the pace; here one wants to see it again. */
const WAVE_PAUSE = 6;

/** What the look from before asks for, and the rules have since named another way: every stone outside was a rock. */
const OLD_WORDS = { rocks: { def: 'rock' } };

let made = 0;

export class Arena {
  readonly session: Session;
  /** Waves let off since the last frame. */
  waves: ShockWave[] = [];
  /** Off in the picture from before: it has no launcher. */
  launching = true;
  /** The lever is about to go down. */
  starting = false;
  private readonly plan: Plan;
  private readonly config: GameConfig;
  private readonly launchers: number[];
  private readonly ready: number[];
  private short = false;
  private spawned = 0;
  private random = 12345;

  constructor(order: Order, hour: () => number) {
    const plan = (this.plan = planOf(order));
    const { battle } = battleConfig;
    const shard = battle.monsters[battle.raids.monster] as MonsterDef;
    this.config = {
      ...battleConfig,
      buildings: { flame: battleConfig.buildings.turret, ...battleConfig.buildings } as typeof battleConfig.buildings,
      battle: {
        ...battle,
        ...OLD_WORDS,
        era: { ...battle.era, on: false },
        raids: { ...battle.raids, on: false, stuckSeconds: PLENTY },
        structures: { ...battle.structures, wall: { ...battle.structures.wall, hp: 1e9 }, door: { ...battle.structures.door, hp: 1e9 }, flame: battle.structures.turret } as typeof battle.structures,
        weapons: { flame: { ...battle.weapons.turret, fire: 'flame', range: FIRE.reach, draw: 150 }, ...battle.weapons } as unknown as typeof battle.weapons,
        monsters: { shelled: { ...shard, hp: shard.hp * SHELL.hp, speed: shard.speed * SHELL.speed }, ...battle.monsters },
        power: { ...battle.power, output: PLENTY },
        start: {
          ...battle.start,
          // One closed module.
          modules: [],
          gaps: [],
          wrecks: [],
          doors: [{ def: 'door', x: 6, y: 8 }],
          crops: [],
          piles: [],
          turrets: [...[...plan.turrets, ...plan.lamps].map(([x, y]) => ({ def: 'turret', x, y })), ...plan.mortars.map(([x, y]) => ({ def: 'mortar', x, y })), ...plan.flames.map(([x, y]) => ({ def: 'flame', x, y }))],
          objects: [...ROOM, ...plan.steps.map(([x, y]) => ({ def: 'firingStep', x, y, turned: false }))],
          otters: (plan.steps.length > 0 ? plan.steps : ([[2, 4], [6, 3], [4, 6]] as const)).map(([x, y], i) => ({ name: `otter.name.${i}`, x, y })),
          goods: { stone: 60, steel: 90, ore: 20 },
          fuel: 200,
        },
      },
    };
    const id = `range${made++}` as StartId;
    (SIMS as Record<string, Sim>)[id] = createGameSim(this.config);
    this.session = new Session({ seed: 8, start: id });
    // The hour of the day is the visitor's choice.
    const real = this.session.sky;
    Object.defineProperty(this.session, 'sky', { get: () => ({ ...real, hour: hour() }) });

    const { session } = this;
    session.send({ type: 'debug.raid', count: 1 });
    session.frame(0.04);
    const { b, d } = session.board();
    b.monsters.length = 0;
    if (b.raid) Object.assign(b.raid, { dirX: 0, dirY: -1000 });
    b.otters.forEach((o, i) => {
      if (i >= plan.steps.length) return;
      o.outfit = 'gear';
      o.swapping = 0;
      o.order = o.post = o.y * d.width + o.x;
    });
    this.launchers = b.otters.slice(0, plan.waves).map((o) => o.id);
    this.ready = this.launchers.map((_, i) => 1.2 + i * (WAVE_PAUSE / Math.max(1, plan.waves)));
    // The first ones are close enough not to be waited for, and far enough for the guns to be seen waking.
    for (let i = 0; i < plan.crowd; i++) this.spawn(11 + this.chance() * 6);
  }

  /** Not `Math.random`: two measurements must see the same crowd. */
  private chance(): number {
    this.random = (Math.imul(this.random, 1664525) + 1013904223) >>> 0;
    return this.random / 2 ** 32;
  }

  private spawn(far: number): void {
    const { b, d } = this.session.board();
    const { deck } = b;
    for (let i = 0; i < 20; i++) {
      const side = this.plan.from[this.spawned % this.plan.from.length] as Side;
      const along = Math.round((this.chance() - 0.5) * (deck.size + 5));
      const mid = (deck.size - 1) / 2;
      const away = Math.round(mid + far);
      const x = deck.x + mid + (side === 'n' ? along : side === 'e' ? away : -away);
      const y = deck.y + mid + (side === 'n' ? -away : along);
      const tile = y * d.width + x;
      if (d.land[tile] !== 0 || d.deck[tile] === 1) continue;
      this.spawned++;
      const m = makeMonster(this.config, b.nextId++, this.plan.shells > 0 && this.spawned % this.plan.shells === 0 ? 'shelled' : this.config.battle.raids.monster, x, y);
      m.pace = Math.round(m.pace * (0.85 + this.chance() * 0.15));
      b.monsters.push(m);
      return;
    }
  }

  setShort(on: boolean): void {
    this.short = on;
    const { weapons, power } = this.config.battle;
    const asked = [...this.plan.turrets.map(() => 'turret'), ...this.plan.mortars.map(() => 'mortar'), ...this.plan.flames.map(() => 'flame')].reduce((n, def) => n + (weapons[def]?.draw ?? 0), 0);
    power.output = on ? Math.max(100, Math.round(asked * SCARCE)) : PLENTY;
  }
  get scarce(): boolean {
    return this.short;
  }

  pull(down: boolean): void {
    this.session.send({ type: 'lever.set', down });
    this.starting = down;
  }

  /** `seconds` = of the visitor's time, already slowed down. */
  frame(seconds: number): (GameEvent | FlameEvent)[] {
    const { session } = this;
    const { b } = session.board();
    for (let n = 0; n < 2 && b.monsters.length < this.plan.crowd; n++) this.spawn(11 + this.chance() * 4);
    // Nobody tires of it.
    for (const o of b.otters) {
      Object.assign(o, { hp: this.config.battle.otter.hp, hunger: 100, rest: 100, mood: 50 });
      if (this.launchers.includes(o.id)) o.reload = 1000;
    }
    const { deck } = b;
    const { d } = session.board();
    if (!this.launching) Object.assign(d, { rock: d.land.map((kind) => (kind > 0 ? 1 : 0)) });
    for (const [x, y] of this.plan.lamps) {
      const aim = b.aiming[String((deck.y + y) * d.width + deck.x + x)];
      if (aim) aim.reload = 1000;
    }
    const events = session.frame(seconds).filter((e) => e.type !== 'raid.alarm');
    const burnt = this.burn(seconds * session.speed);
    this.waves = [];
    if (b.leverDown) this.starting = false;
    if (b.leverDown && this.launching) this.launchers.forEach((id, i) => {
      this.ready[i] = (this.ready[i] as number) - seconds * session.speed;
      if ((this.ready[i] as number) > 0) return;
      const wave = this.push(id);
      this.ready[i] = wave ? WAVE_PAUSE : 0.3;
      if (wave) this.waves.push(wave);
    });
    return [...events, ...burnt];
  }

  private readonly heat = new Map<number, number>();
  private readonly jets = new Map<number, { next: number; angle: number }>();
  /** The projectors burn whoever comes near. No rule of the game: it only feeds the picture what the rules will. */
  private burn(seconds: number): (GameEvent | FlameEvent)[] {
    const out: (GameEvent | FlameEvent)[] = [];
    if (this.plan.flames.length === 0 || seconds <= 0) return out;
    const { b, d } = this.session.board();
    const inFire = new Set<number>();
    for (const [px, py] of this.plan.flames) {
      const x = b.deck.x + px;
      const y = b.deck.y + py;
      const tile = y * d.width + x;
      const aim = b.aiming[String(tile)];
      if (aim) aim.reload = 1000;
      const near = !b.leverDown || !aim || aim.onSince < 0 ? undefined : b.monsters.map((m) => ({ m, far: Math.hypot(m.x - x, m.y - y) })).filter((q) => q.far <= FIRE.reach).sort((p, q) => p.far - q.far)[0]?.m;
      if (!near) {
        this.jets.delete(tile);
        continue;
      }
      const jet = this.jets.get(tile) ?? { next: 0, angle: 0 };
      this.jets.set(tile, jet);
      jet.angle = Math.atan2(near.y - y, near.x - x);
      for (const m of b.monsters) {
        const off = Math.atan2(m.y - y, m.x - x) - jet.angle;
        if (Math.hypot(m.x - x, m.y - y) <= FIRE.reach && Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < FIRE.half) inFire.add(m.id);
      }
      jet.next -= seconds;
      if (jet.next > 0) continue;
      jet.next = FIRE.every;
      out.push({ type: 'flame', weapon: 'flame', shooter: tile, fromX: x, fromY: y, x: near.x, y: near.y });
    }
    for (const m of [...b.monsters]) {
      let heat = this.heat.get(m.id) ?? 0;
      heat = inFire.has(m.id) ? Math.min(1000, heat + FIRE.heats * seconds) : heat * FIRE.cools ** seconds;
      this.heat.set(m.id, heat);
      Object.assign(m, { heat });
      if (!inFire.has(m.id)) continue;
      const soft = m.def === 'shelled' ? Math.max(FIRE.shell, Math.min(1, (heat - 400) / 400)) : 1;
      m.hp -= FIRE.harm * soft * seconds;
      if (m.hp > 0) continue;
      this.free(m);
      d.standing[m.y * d.width + m.x] = -1;
      b.monsters.splice(b.monsters.indexOf(m), 1);
      this.heat.delete(m.id);
      d.outStale = true;
      out.push({ type: 'monster.died', id: m.id, x: m.x, y: m.y, weapon: 'flame' } as GameEvent);
    }
    return out;
  }

  /** Out over the nearest wall. */
  private outward(o: { x: number; y: number }): readonly [number, number] {
    const { deck } = this.session.board().b;
    const x = o.x - deck.x;
    const y = o.y - deck.y;
    const last = deck.size - 1;
    const [dx, dy] = ([[0, -1, y], [1, 0, last - x], [-1, 0, x], [0, 1, last - y]] as const).reduce((p, q) => (q[2] < p[2] ? q : p));
    return [dx, dy];
  }

  /** Who holds a launcher, and which way. */
  holds(): [number, number][] {
    return this.session.board().b.otters.filter((o) => this.launchers.includes(o.id)).map((o) => {
      const [dx, dy] = this.outward(o);
      return [o.id, Math.atan2(dy, dx)];
    });
  }

  /** The rule as it is decided (docs/DECISIONS.md): a cone; all in it go back together and stand still. */
  private push(id: number): ShockWave | null {
    const board = this.session.board();
    const { b, d } = board;
    const o = b.otters.find((x) => x.id === id);
    if (!o || o.cost > 0) return null;
    const [dx, dy] = this.outward(o);
    const from = { x: o.x + 0.5, y: o.y + 0.5 };
    const pushed: ShockWave['pushed'] = [];
    const hit = b.monsters.filter((m) => {
      const ahead = (m.x - o.x) * dx + (m.y - o.y) * dy - 1;
      const side = Math.abs((m.x - o.x) * dy + (m.y - o.y) * dx);
      return ahead > 0 && ahead <= WAVE.reach + 0.5 && side <= 0.6 + ((WAVE.wide / 2 - 0.6) * ahead) / WAVE.reach;
    });
    if (hit.length < 3) return null;
    for (const m of hit) {
      this.free(m);
      let far = WAVE.push;
      while (far > 0 && d.land[(m.y + dy * far) * d.width + m.x + dx * far] !== 0) far--;
      m.x = m.toX = m.x + dx * far;
      m.y = m.toY = m.y + dy * far;
      m.wake = this.session.world.clock.tick + Math.round(WAVE.still * this.config.tickRate);
      pushed.push({ id: m.id, dx: dx * far, dy: dy * far });
    }
    d.outStale = true;
    return { otter: id, from, angle: Math.atan2(dy, dx), reach: WAVE.reach + 1.5, wide: WAVE.wide, still: WAVE.still, pushed };
  }

  /** Takes a monster out of the crowd at the wall. */
  private free(m: Monster): void {
    const { b, d } = this.session.board();
    const loose = (one: Monster): void => {
      d.standing[one.y * d.width + one.x] = -1;
      Object.assign(one, { role: 'walk', place: '', slot: -1, crowdTile: -1, target: -1, waiting: false, cost: 0, progress: 0, toX: one.x, toY: one.y });
    };
    const place = b.places.find((p) => p.id === m.place);
    loose(m);
    if (!place) return;
    if (place.striker !== m.id) {
      place.pushers = place.pushers.filter((id) => id !== m.id);
      return;
    }
    b.places.splice(b.places.indexOf(place), 1);
    for (const id of place.pushers) {
      const one = b.monsters.find((x) => x.id === id);
      if (one) loose(one);
    }
  }
}
