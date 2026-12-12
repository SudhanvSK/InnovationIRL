import { describe, expect, it } from 'vitest';
import { uuidv7 } from '@khata/core';
import { hashSecret } from '../src/auth';
import { openServerDb } from '../src/db/db';
import { SEED_DEVICE_ID, seedShopOps } from '../scripts/seedShop';

describe('seedShopOps', () => {
  it('seeds DEMO idempotently with 0 applied on the second run', () => {
    const db = openServerDb(':memory:');
    try {
      const shopId = uuidv7(Date.now());
      db.run(
        'INSERT INTO shops (id, code, name, join_secret_hash, allow_simulation, created_at) VALUES (?, ?, ?, ?, 1, ?)',
        [shopId, 'DEMO', 'Demo Shop', hashSecret('secret123'), Date.now()],
      );

      const first = seedShopOps(db, 'DEMO');
      expect(first.total).toBe(1976);
      expect(first.applied).toBe(1976);
      expect(first.duplicate).toBe(0);
      expect(first.rejected).toBe(0);
      expect(first.maxSeq).toBe(1976);
      expect(first.checksum.startsWith('d13912542d600b0c')).toBe(true);

      const dev = db.get<{ is_simulator: number }>('SELECT is_simulator FROM devices WHERE id = ?', [SEED_DEVICE_ID]);
      expect(dev?.is_simulator).toBe(1);

      const second = seedShopOps(db, 'DEMO');
      expect(second.applied).toBe(0);
      expect(second.duplicate).toBe(1976);
      expect(second.rejected).toBe(0);
      expect(second.checksum).toBe(first.checksum);
    } finally {
      db.close();
    }
  });
});
