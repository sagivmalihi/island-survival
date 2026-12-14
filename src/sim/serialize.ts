import { SCHEMA_VERSION } from './constants';
import type { GameState } from './types';

/** Any value JSON can carry. GameState must be assignable to it (checked in serialize). */
export type Json = null | boolean | number | string | readonly Json[] | { readonly [key: string]: Json };

/**
 * GameState as a JSON string. The assignment below is a compile-time guard: if anyone adds
 * a Map, class, function or `undefined` field to GameState, this line stops typechecking.
 */
export function serialize(state: GameState): string {
  const json: Json = state;
  return JSON.stringify(json);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Parses a string made by serialize(). Throws if it is not a GameState of this schema
 * version. Only the top level is checked: input from an untrusted peer needs a full
 * validator before it is fed to step().
 */
export function deserialize(text: string): GameState {
  const value: unknown = JSON.parse(text);
  if (!isRecord(value)) throw new Error('deserialize: not an object');
  if (value.schemaVersion !== SCHEMA_VERSION) {
    throw new Error(
      `deserialize: schemaVersion ${String(value.schemaVersion)}, expected ${String(SCHEMA_VERSION)}`,
    );
  }
  for (const key of ['tick', 'rng', 'nextEntityId'] as const) {
    if (typeof value[key] !== 'number') throw new Error(`deserialize: ${key} must be a number`);
  }
  for (const key of ['characters', 'pickups', 'projectiles'] as const) {
    if (!Array.isArray(value[key])) throw new Error(`deserialize: ${key} must be an array`);
  }
  for (const key of ['world', 'spawner'] as const) {
    if (!isRecord(value[key])) throw new Error(`deserialize: ${key} must be an object`);
  }
  return value as GameState;
}

/** A deep copy of the state, via the same path a save or a network snapshot takes. */
export function cloneState(state: GameState): GameState {
  return deserialize(serialize(state));
}
