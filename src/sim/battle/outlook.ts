/**
 * Which turrets fire, and which have a target but get no power (director 2026-12-25): now, in a raid, and as it would be
 * with monsters before one stretch of wall while a turret is in hand. For reading only. The second case is worked out by
 * the turrets' own rule (guns.ts), run once on a copy of the board, so that the order of power is never written down twice.
 */
import type { GameConfig } from '../../config';
import type { StepContext } from '../../core/types';
import type { Building, TileIndex } from '../map/types';
import type { GameState } from '../types';
import type { Battle, Board } from './battle';
import { runTurrets } from './guns';
import { makeMonster } from './monsters';
import { readPower, turretDraw } from './power';
import type { Job, Monster, TurretAim } from './types';

/** A turret with a target. */
export interface Claimant {
  tile: TileIndex;
  /** What it draws to fire, on top of its standby. */
  firing: number;
  /** False = the power does not reach it. */
  on: boolean;
}

export interface Outlook {
  output: number;
  /** What all turrets draw standing by. */
  standby: number;
  /** Those that fire first, then those that would. */
  claims: Claimant[];
}

type Mounts = GameState['map']['mount'];

function lay(state: GameState, config: GameConfig, aiming: Readonly<Record<string, TurretAim>>): Outlook {
  const { output, standby } = readPower(state, config);
  const claims = Object.entries(aiming).map(([key, aim]) => ({ tile: Number(key), firing: turretDraw(config, state.map.mount[key]?.def ?? '').firing, on: aim.onSince >= 0 }));
  return { output, standby, claims: claims.sort((p, q) => Number(q.on) - Number(p.on) || p.tile - q.tile) };
}

/** As it is in this tick. */
export function firingNow(g: Board, state: GameState): Outlook {
  return lay(state, g.config, g.b.travel.phase === 'anchored' ? g.b.aiming : {});
}

/** A turret as it stands when it is done. */
export const standing = (def: string): Building => ({ def, wrecked: false, door: null });

/** All turrets as they will stand once every plan is done, but for those that `gone` names. */
export function plannedMounts(g: Board, gone: (j: Job) => boolean = () => false): Mounts {
  const out: Mounts = { ...g.map.mount };
  const jobs = g.b.jobs.filter((j) => j.layer === 'mount' && (j.kind === 'build' || j.kind === 'move') && !gone(j));
  for (const j of jobs) if (j.kind === 'move') delete out[String(j.from)];
  for (const j of jobs) out[String(j.tile)] = standing(j.kind === 'move' ? (g.map.mount[String(j.from)]?.def ?? j.def) : j.def);
  return out;
}

/** Monsters as they stand before a wall: one that strikes it and its crowd. Where nothing can stand they are before the nearest wall that can be struck. */
function before(g: Board, wall: TileIndex): Monster[] {
  const { d } = g;
  const away = (t: TileIndex): number => ((t % d.width) - (wall % d.width)) ** 2 + (Math.floor(t / d.width) - Math.floor(wall / d.width)) ** 2;
  const near = Math.min(...d.outerPlaces.map((p) => away(p.wall)));
  const tiles = new Set(d.outerPlaces.filter((p) => away(p.wall) === near).flatMap((p) => [p.tile, ...p.fan]));
  return [...tiles].map((t, i) => makeMonster(g.config, i, g.cfg.raids.monster, t % d.width, Math.floor(t / d.width)));
}

/** Who would fire at monsters before `wall`, with the lever down and these turrets. */
export function firingBefore(g: Board, state: GameState, mount: Mounts, wall: TileIndex): Outlook {
  const map = { ...g.map, mount };
  // What the turrets have done and whom they were sent to stays with those of now.
  const { fires: _fires, byHand: _byHand, byPlace: _byPlace, ...rest } = g.b;
  const b = { ...rest, monsters: before(g, wall), aiming: {}, shells: [], leverDown: true, travel: { ...g.b.travel, phase: 'anchored' as const } };
  const then: GameState = { ...state, map, battle: b };
  // In the first tick with a target every turret still aims: nothing is fired and no chance is asked for.
  const ctx = {
    config: g.config,
    state: then,
    emit: () => undefined,
    rng: () => {
      throw new Error('an outlook leaves nothing to chance');
    },
  } as unknown as StepContext;
  const ahead: Battle = { ...g, map, b, ctx, tick: g.clock.tick };
  runTurrets(ahead);
  return lay(then, g.config, b.aiming);
}
