// Per-shop runtime: known ID sets for validation and a fold cache for checksums. Implemented in task A2.
import type { KnownSets, ShopState, StateSummary } from '@khata/core';
import type { ServerDb } from '../db/db';

export type ShopRuntime = {
  known: KnownSets;
  maxSeq: number;
  /** Folded state at maxSeq (cached; Track B's simulate route calls rt.fold().state). */
  fold(): { atSeq: number; state: ShopState; checksum: string };
};

export function getShopState(db: ServerDb, shopId: string): ShopRuntime {
  void db;
  void shopId;
  throw new Error('NOT_IMPLEMENTED: getShopState (task A2)');
}

export function buildStateSummary(db: ServerDb, shopId: string): StateSummary {
  void db;
  void shopId;
  throw new Error('NOT_IMPLEMENTED: buildStateSummary (task A2)');
}
