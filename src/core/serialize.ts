import { hashString } from './rng';
import type { World } from './types';

/**
 * Canonical JSON: object keys sorted, no whitespace. Two equal worlds always give the same string,
 * whatever order their keys were created in. Throws on values JSON cannot represent faithfully.
 */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(normalize(value, '$'));
}

function normalize(value: unknown, path: string): unknown {
  if (value === null) return null;
  switch (typeof value) {
    case 'number':
      if (!Number.isFinite(value)) throw new Error(`Non-finite number at ${path}: ${value}`);
      return Object.is(value, -0) ? 0 : value;
    case 'string':
    case 'boolean':
      return value;
    case 'object': {
      if (Array.isArray(value)) return value.map((v, i) => normalize(v, `${path}[${i}]`));
      const proto = Object.getPrototypeOf(value) as unknown;
      if (proto !== Object.prototype && proto !== null) {
        throw new Error(`Non-plain object at ${path} (state must be plain data)`);
      }
      const out: Record<string, unknown> = {};
      for (const key of Object.keys(value as Record<string, unknown>).sort()) {
        const v = (value as Record<string, unknown>)[key];
        if (v === undefined) throw new Error(`undefined at ${path}.${key} (use null or omit the key)`);
        out[key] = normalize(v, `${path}.${key}`);
      }
      return out;
    }
    default:
      throw new Error(`Unsupported value at ${path}: ${typeof value}`);
  }
}

/** Stable hash of a whole world, as 8 hex digits. Used by determinism checks and replays. */
export function hashWorld(world: World): string {
  return hashString(canonicalJson(world)).toString(16).padStart(8, '0');
}

export interface SaveFile {
  format: 'night-machine-save';
  version: number;
  world: World;
}

export function saveWorld(world: World): string {
  const file: SaveFile = { format: 'night-machine-save', version: world.meta.version, world };
  return canonicalJson(file);
}

/** Parses a save. Refuses files from another format or version (no silent migration). */
export function loadWorld(json: string, expectedVersion: number): World {
  const file = JSON.parse(json) as Partial<SaveFile>;
  if (file.format !== 'night-machine-save') throw new Error('Not a Night Machine save file');
  if (file.version !== expectedVersion) {
    throw new Error(`Save version ${String(file.version)} does not match game version ${expectedVersion}`);
  }
  if (!file.world) throw new Error('Save file has no world');
  return file.world;
}
