// Contract: plan.md section 8.2. Frozen after Phase 0; only Track A changes it.
import { z } from 'zod';
import { OpSchema } from './ops';
import { AmountPaise, DeviceId, Id, Int, LIMITS, Name, Phone } from './primitives';

export const DeviceInfo = z.object({ id: DeviceId, name: z.string(), isSimulator: z.boolean() });
export const RegisterRequest = z.object({
  shopCode: z.string().regex(/^[A-Z0-9-]{3,20}$/),
  joinSecret: z.string().min(4).max(64),
  deviceId: DeviceId,
  deviceName: Name,
});
export const RegisterResponse = z.object({
  deviceToken: z.string(),
  shop: z.object({ id: z.string(), code: z.string(), name: z.string() }),
  serverEpoch: z.string(),
  serverTime: Int,
  devices: z.array(DeviceInfo),
});
export const PushRequest = z.object({ batchId: Id, deviceId: DeviceId, sentAt: Int, ops: z.array(z.unknown()).min(1).max(LIMITS.maxOpsPerPush) }); // ops validated one by one
export const RejectCode = z.enum(['INVALID_SCHEMA', 'WRONG_DEVICE', 'UNKNOWN_REFERENCE', 'DUPLICATE_ENTITY_ID', 'NOT_ALLOWED', 'INVALID_VALUE']);
export const OpResult = z.object({
  opId: z.string(),
  status: z.enum(['applied', 'duplicate', 'rejected']),
  serverSeq: Int.nullable(),
  error: z.object({ code: RejectCode, message: z.string() }).nullable(),
});
export const PushResponse = z.object({ batchId: Id, replayed: z.boolean(), results: z.array(OpResult), serverTime: Int, serverEpoch: z.string() });
export const ServerOp = z.object({ op: OpSchema, serverSeq: Int.min(1), receivedAt: Int });
export const Checksum = z.object({ atSeq: Int.min(0), value: z.string() });
export const PullResponse = z.object({
  ops: z.array(ServerOp),
  nextAfter: Int.min(0),
  hasMore: z.boolean(),
  serverTime: Int,
  serverEpoch: z.string(),
  checksum: Checksum.nullable(),
  devices: z.array(DeviceInfo),
});
export const StateSummary = z.object({
  shopId: z.string(),
  shopName: z.string(),
  maxSeq: Int,
  checksum: Checksum,
  counts: z.object({ ops: Int, customers: Int, products: Int, entries: Int, openConflicts: Int, duplicatesSeen: Int, rejected: Int }),
  devices: z.array(DeviceInfo.extend({ lastSeenAt: Int.nullable() })),
});
export const SimulateKind = z.enum(['edit_customer_phone', 'add_sale', 'duplicate_payment', 'sell_product', 'void_last_entry']);
export const SimulateRequest = z.object({
  kind: SimulateKind,
  customerId: Id.optional(),
  productId: Id.optional(),
  amountPaise: AmountPaise.optional(),
  phone: Phone.optional(),
});
export const SimulateResponse = z.object({ opIds: z.array(Id), message: z.string() });
export const HealthResponse = z.object({ ok: z.literal(true), serverTime: Int, version: z.string() });
export const ApiErrorCode = z.enum(['UNAUTHORIZED', 'FORBIDDEN', 'BAD_REQUEST', 'NOT_FOUND', 'RATE_LIMITED', 'SHOP_NOT_FOUND', 'BAD_JOIN_SECRET', 'INTERNAL']);
export const ApiError = z.object({ error: z.object({ code: ApiErrorCode, message: z.string() }) });

export type DeviceInfo = z.infer<typeof DeviceInfo>;
export type RegisterRequest = z.infer<typeof RegisterRequest>;
export type RegisterResponse = z.infer<typeof RegisterResponse>;
export type PushRequest = z.infer<typeof PushRequest>;
export type RejectCode = z.infer<typeof RejectCode>;
export type OpResult = z.infer<typeof OpResult>;
export type PushResponse = z.infer<typeof PushResponse>;
export type ServerOp = z.infer<typeof ServerOp>;
export type Checksum = z.infer<typeof Checksum>;
export type PullResponse = z.infer<typeof PullResponse>;
export type StateSummary = z.infer<typeof StateSummary>;
export type SimulateKind = z.infer<typeof SimulateKind>;
export type SimulateRequest = z.infer<typeof SimulateRequest>;
export type SimulateResponse = z.infer<typeof SimulateResponse>;
export type HealthResponse = z.infer<typeof HealthResponse>;
export type ApiErrorCode = z.infer<typeof ApiErrorCode>;
export type ApiError = z.infer<typeof ApiError>;

/** Build the JSON body of an API error response. */
export function apiError(code: ApiErrorCode, message: string): ApiError {
  return { error: { code, message } };
}
