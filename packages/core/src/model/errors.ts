// Contract: plan.md section 8.5 (results of every write). Never throw for user errors: return a Result.
export type DomainErrorCode = 'VALIDATION' | 'NOT_FOUND' | 'ARCHIVED' | 'HAS_BALANCE' | 'NOT_ALLOWED' | 'INTERNAL';
export type DomainError = { code: DomainErrorCode; message: string; field?: string };
export type Result<T> = { ok: true; value: T } | { ok: false; error: DomainError };

export function ok<T>(value: T): Result<T> {
  return { ok: true, value };
}

export function err<T = never>(code: DomainErrorCode, message: string, field?: string): Result<T> {
  return { ok: false, error: field === undefined ? { code, message } : { code, message, field } };
}

/** Result used by Phase 0 write stubs until A3 lands. */
export function notImplemented<T = never>(task = 'A3'): Result<T> {
  return err('INTERNAL', `Not implemented yet (${task})`);
}
