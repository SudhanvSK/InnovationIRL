// Build a fully formed op (envelope + payload). The caller supplies the clock values.
import { uuidv7 } from '../lib/ids';
import type { OpOf, OpType, PayloadOf } from '../model/ops';

export type OpEnv = { deviceId: string; hlc: string; wallTime: number; knownSeq: number };

export function buildOp<T extends OpType>(type: T, payload: PayloadOf<T>, env: OpEnv): OpOf<T> {
  return {
    opId: uuidv7(env.wallTime),
    deviceId: env.deviceId,
    hlc: env.hlc,
    wallTime: env.wallTime,
    knownSeq: env.knownSeq,
    v: 1,
    type,
    payload,
  } as OpOf<T>;
}
