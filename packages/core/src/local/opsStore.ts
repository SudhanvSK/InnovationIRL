// The device op log (plan.md 5.1 table `ops`): row mapping, derived index columns, inserts and loads.
// Every SQL string here is a constant, so adapters that cache prepared statements by SQL text reuse them.
import type { Op, OpType, SeqOp } from '../model/ops';
import type { SqlDb } from './sqlDb';

/** Columns the fold needs. */
export type FoldRow = {
  op_id: string;
  hlc: string;
  device_id: string;
  wall_time: number;
  known_seq: number;
  type: string;
  payload: string;
  server_seq: number | null;
};

export type StatusRow = FoldRow & {
  local_seq: number;
  origin: 'local' | 'remote';
  sync_status: 'pending' | 'acked' | 'rejected';
  reject_code: string | null;
  reject_message: string | null;
};

const FOLD_COLS = 'op_id, hlc, device_id, wall_time, known_seq, type, payload, server_seq';
const STATUS_COLS = `${FOLD_COLS}, local_seq, origin, sync_status, reject_code, reject_message`;

export const SQL_OPS = {
  nextLocalSeq: 'SELECT COALESCE(MAX(local_seq), 0) + 1 AS n FROM ops',
  insert: `INSERT OR IGNORE INTO ops (op_id, local_seq, hlc, device_id, wall_time, known_seq, type, customer_id, product_id, payload, v, origin,
    sync_status, server_seq, reject_code, reject_message, inserted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, NULL, NULL, ?)`,
  byId: `SELECT ${STATUS_COLS} FROM ops WHERE op_id = ?`,
  byCustomer: `SELECT ${FOLD_COLS} FROM ops WHERE customer_id = ? AND sync_status != 'rejected'`,
  profileOfCustomer: `SELECT ${FOLD_COLS} FROM ops WHERE customer_id = ? AND type IN ('customer.create', 'customer.update') AND sync_status != 'rejected'`,
  /** Ops of a customer at or after an HLC (index ops_customer). */
  customerFrom: 'SELECT COUNT(*) AS n FROM ops WHERE customer_id = ? AND hlc >= ?',
  productFrom: 'SELECT COUNT(*) AS n FROM ops WHERE product_id = ? AND hlc >= ?',
  /** An op of another device that a local op with this knownSeq has not seen (it would be concurrent with it). */
  unseenByCustomer: `SELECT 1 AS x FROM ops WHERE customer_id = ? AND device_id != ? AND sync_status != 'rejected'
    AND (server_seq IS NULL OR server_seq > ?) LIMIT 1`,
  maxOtherSeq: "SELECT MAX(server_seq) AS m FROM ops WHERE device_id != ? AND sync_status != 'rejected'",
  byProduct: `SELECT ${FOLD_COLS} FROM ops WHERE product_id = ? AND sync_status != 'rejected'`,
  byType: `SELECT ${FOLD_COLS} FROM ops WHERE type = ? AND sync_status != 'rejected'`,
  allForFold: `SELECT ${FOLD_COLS} FROM ops WHERE sync_status != 'rejected'`,
  allInOrder: `SELECT ${FOLD_COLS} FROM ops ORDER BY local_seq`,
  pending: `SELECT ${FOLD_COLS} FROM ops WHERE sync_status = 'pending' ORDER BY local_seq LIMIT ?`,
  setAcked: "UPDATE ops SET sync_status = 'acked', server_seq = ?, reject_code = NULL, reject_message = NULL WHERE op_id = ?",
  setRejected: "UPDATE ops SET sync_status = 'rejected', reject_code = ?, reject_message = ? WHERE op_id = ?",
  stateKey: "SELECT COUNT(*) AS n, COUNT(server_seq) AS s, COALESCE(SUM(sync_status = 'rejected'), 0) AS r FROM ops",
  distinctCustomers: 'SELECT DISTINCT customer_id AS id FROM ops WHERE customer_id IS NOT NULL',
  distinctProducts: 'SELECT DISTINCT product_id AS id FROM ops WHERE product_id IS NOT NULL',
} as const;

export function rowToOp(r: FoldRow): Op {
  return {
    opId: r.op_id,
    deviceId: r.device_id,
    hlc: r.hlc,
    wallTime: r.wall_time,
    knownSeq: r.known_seq,
    v: 1,
    type: r.type,
    payload: JSON.parse(r.payload) as unknown,
  } as Op;
}

export function rowToSeqOp(r: FoldRow): SeqOp {
  return { ...rowToOp(r), serverSeq: r.server_seq } as SeqOp;
}

/** Derived `ops.customer_id`: the customer an op belongs to (merge: its source). Null for product, settings and conflict ops. */
export function opCustomerId(op: Op): string | null {
  switch (op.type) {
    case 'customer.create':
    case 'customer.update':
    case 'sale.create':
    case 'payment.create':
    case 'balance.adjust':
    case 'entry.void':
    case 'entry.correct':
      return op.payload.customerId;
    case 'customer.merge':
      return op.payload.sourceId;
    default:
      return null;
  }
}

/** Derived `ops.product_id`: product.create, product.update and stock.adjust. */
export function opProductId(op: Op): string | null {
  switch (op.type) {
    case 'product.create':
    case 'product.update':
    case 'stock.adjust':
      return op.payload.productId;
    default:
      return null;
  }
}

export type InsertOpOptions = { origin: 'local' | 'remote'; status: 'pending' | 'acked'; serverSeq: number | null; insertedAt: number };

/** Insert one op (INSERT OR IGNORE on op_id). Returns true when the row is new. */
export function insertOp(db: SqlDb, op: Op, o: InsertOpOptions): boolean {
  const n = db.get<{ n: number }>(SQL_OPS.nextLocalSeq)?.n ?? 1;
  const r = db.run(SQL_OPS.insert, [
    op.opId,
    n,
    op.hlc,
    op.deviceId,
    op.wallTime,
    op.knownSeq,
    op.type,
    opCustomerId(op),
    opProductId(op),
    JSON.stringify(op.payload),
    o.origin,
    o.status,
    o.serverSeq,
    o.insertedAt,
  ]);
  return r.changes > 0;
}

export function loadOpsOfCustomer(db: SqlDb, customerId: string, types?: ReadonlySet<string>): SeqOp[] {
  const rows = db.all<FoldRow>(SQL_OPS.byCustomer, [customerId]);
  return (types ? rows.filter((r) => types.has(r.type)) : rows).map(rowToSeqOp);
}

/** customer.create and customer.update ops of one customer (its profile). */
export function loadProfileOps(db: SqlDb, customerId: string): SeqOp[] {
  return db.all<FoldRow>(SQL_OPS.profileOfCustomer, [customerId]).map(rowToSeqOp);
}

export function loadOpsOfProduct(db: SqlDb, productId: string): SeqOp[] {
  return db.all<FoldRow>(SQL_OPS.byProduct, [productId]).map(rowToSeqOp);
}

export function loadOpsOfType(db: SqlDb, type: OpType): SeqOp[] {
  return db.all<FoldRow>(SQL_OPS.byType, [type]).map(rowToSeqOp);
}

/** Every op the fold sees on this device: pending and acked, never rejected. */
export function loadFoldOps(db: SqlDb): SeqOp[] {
  return db.all<FoldRow>(SQL_OPS.allForFold).map(rowToSeqOp);
}
