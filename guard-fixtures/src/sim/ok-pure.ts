import { SIM_VALUE } from './target';
import type { SimType } from './target';

export function double(input: SimType): number {
  return input.value * 2 * SIM_VALUE + Math.floor(Math.sqrt(4));
}
