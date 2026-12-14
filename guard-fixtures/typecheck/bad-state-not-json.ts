// A GameState with a Map inside is not JSON. The Json type (used by serialize) must reject it.
import type { Json } from '../../src/sim/serialize';
import type { GameState } from '../../src/sim/types';

declare const withMap: GameState & { lookup: Map<string, number> };
export const asJson: Json = withMap;
