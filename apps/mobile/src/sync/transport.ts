// GOLDEN network call: timeout with AbortController, parse the response with the zod contract, never throw.
// Push and pull go through core's createFetchTransport (sync/engine.ts); requestJson covers the other endpoints.
import { ApiError, HealthResponse } from '@khata/core';
import { config } from '@/config';

export async function checkServerHealth(baseUrl: string): Promise<{ ok: boolean; serverTime?: number; error?: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(`${baseUrl.replace(/\/+$/, '')}/health`, { signal: controller.signal });
    if (!res.ok) return { ok: false, error: `Server answered ${res.status}` };
    const parsed = HealthResponse.safeParse(await res.json());
    if (!parsed.success) return { ok: false, error: 'Unexpected response from server' };
    return { ok: true, serverTime: parsed.data.serverTime };
  } catch (e) {
    const aborted = e instanceof Error && e.name === 'AbortError';
    return { ok: false, error: aborted ? 'Server did not answer in 10 s' : 'Cannot reach server' };
  } finally {
    clearTimeout(timer);
  }
}

type Schema<T> = { safeParse(v: unknown): { success: true; data: T } | { success: false } };

export type JsonResult<T> =
  | { ok: true; data: T }
  /** status null = no answer (network or timeout); code = the server's ApiError code when it sent one. */
  | { ok: false; status: number | null; code: string | null; message: string };

/** One JSON request with a timeout. Never throws; the token (if any) goes in the Authorization header only. */
export async function requestJson<T>(
  url: string,
  init: { method: 'GET' | 'POST'; token?: string | null; body?: unknown },
  schema: Schema<T>,
): Promise<JsonResult<T>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.requestTimeoutMs);
  let status: number;
  let text: string;
  try {
    const headers: Record<string, string> = {};
    if (init.token) headers.authorization = `Bearer ${init.token}`;
    if (init.body !== undefined) headers['content-type'] = 'application/json';
    const res = await fetch(url, {
      method: init.method,
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: controller.signal,
    });
    status = res.status;
    text = await res.text();
  } catch (e) {
    const aborted = controller.signal.aborted || (e instanceof Error && e.name === 'AbortError');
    const secs = Math.round(config.requestTimeoutMs / 1000);
    return { ok: false, status: null, code: null, message: aborted ? `Server did not answer in ${secs} s` : 'Cannot reach server' };
  } finally {
    clearTimeout(timer);
  }
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (status < 200 || status > 299) {
    const e = ApiError.safeParse(body);
    return e.success
      ? { ok: false, status, code: e.data.error.code, message: e.data.error.message.slice(0, 200) }
      : { ok: false, status, code: null, message: `Server answered ${status}` };
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return { ok: false, status, code: null, message: 'Unexpected response from server' };
  return { ok: true, data: parsed.data };
}
