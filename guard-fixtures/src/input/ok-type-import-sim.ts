import type { SimType } from '../sim/target';
import { INPUT_VALUE } from './target';

export function read(): SimType {
  return { value: INPUT_VALUE };
}
