import { WORLD_IDS } from '../sim';
import type { WorldId } from '../sim';

/**
 * Optional URL parameters, for tests, bug reports and trying worlds that are not open yet:
 *   ?seed=123      same world and NPC moves every time (with the same inputs)
 *   ?world=city    nature | underwater | city: opens that world's card in the world picker,
 *                  even if it is still locked ("בקרוב") for everyone else
 */
export type LaunchOptions = { seed: number | null; worldId: WorldId | null };

export function readLaunchOptions(search: string): LaunchOptions {
  const params = new URLSearchParams(search);
  const seedText = params.get('seed');
  const seed = seedText !== null && /^-?\d+$/.test(seedText) ? Number(seedText) : null;
  const worldText = params.get('world');
  const worldId = WORLD_IDS.find((id) => id === worldText) ?? null;
  return { seed, worldId };
}
