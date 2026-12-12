// State checksum (plan.md 7.2): sha256 of a canonical text of the derived state. Implemented in task A1.
import type { ShopState } from './types';

export function stateChecksum(state: ShopState): string {
  void state;
  throw new Error('NOT_IMPLEMENTED: stateChecksum (task A1)');
}
