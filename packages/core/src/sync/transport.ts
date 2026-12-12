// Transports for the sync client: fetch against the real server (phone, scenario runner, e2e test) and a chaos
// wrapper for the judge's "Flaky network" switch (plan 6.5). Platform-free: global fetch and AbortController exist in
// React Native and Node 22.
import { ApiError, PullResponse, PushResponse, type PushRequest } from '../model/api';
import { TransportError, type SyncErrorKind, type Transport } from './client';

export type FetchTransportOptions = {
  baseUrl: string;
  /** The device token, read before every request (it changes after a re-registration). null = not registered. */
  token: () => string | null;
  /** Per request, body included. Default 15 s (plan 6.5). */
  timeoutMs?: number;
  /** Injected for tests; defaults to the global fetch. */
  fetch?: typeof fetch;
};

type Schema<T> = { safeParse(v: unknown): { success: true; data: T } | { success: false } };

function kindOfStatus(status: number): SyncErrorKind {
  if (status === 400 || status === 413) return 'bad_request';
  if (status === 401) return 'unauthorized';
  if (status === 403) return 'forbidden';
  if (status === 429) return 'rate_limited';
  return 'server';
}

const STATUS_TEXT: Partial<Record<SyncErrorKind, string>> = {
  unauthorized: 'Server does not know this phone (server reset or token lost): reset this device',
  forbidden: 'This phone was removed from the shop',
  rate_limited: 'Server is busy: will retry',
};

export function createFetchTransport(o: FetchTransportOptions): Transport {
  const base = o.baseUrl.replace(/\/+$/, '');
  const timeoutMs = o.timeoutMs ?? 15_000;
  const doFetch = o.fetch ?? fetch;

  async function call<T>(path: string, init: { method: 'GET' | 'POST'; body?: string }, schema: Schema<T>): Promise<T> {
    const token = o.token();
    if (!token) throw new TransportError('unauthorized', 'This phone is not registered with a shop');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let status: number;
    let text: string;
    try {
      const headers: Record<string, string> = { authorization: `Bearer ${token}` };
      if (init.body !== undefined) headers['content-type'] = 'application/json';
      const res = await doFetch(`${base}${path}`, { method: init.method, headers, body: init.body, signal: controller.signal });
      status = res.status;
      text = await res.text();
    } catch (e) {
      const aborted = controller.signal.aborted || (e instanceof Error && e.name === 'AbortError');
      throw aborted ? new TransportError('timeout', `Server did not answer in ${Math.round(timeoutMs / 1000)} s`) : new TransportError('network', 'Cannot reach server');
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
      const kind = kindOfStatus(status);
      const err = ApiError.safeParse(body);
      const serverMsg = err.success ? err.data.error.message : `Server answered ${status}`;
      throw new TransportError(kind, STATUS_TEXT[kind] ?? serverMsg.slice(0, 200), status);
    }
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new TransportError('bad_response', 'Unexpected response from server', status);
    return parsed.data;
  }

  return {
    push: (req: PushRequest) => call('/v1/sync/push', { method: 'POST', body: JSON.stringify(req) }, PushResponse),
    pull: (after: number, limit: number) => call(`/v1/sync/pull?after=${after}&limit=${limit}`, { method: 'GET' }, PullResponse),
  };
}

export type ChaosOptions = {
  /** Read before every request: the judge's "Flaky network" switch. */
  flaky: () => boolean;
  /** Share of requests that fail while flaky, default 0.5; half of them fail before sending, half after. */
  failRate?: number;
  /** Injected for repeatable tests; defaults to Math.random. */
  random?: () => number;
};

/**
 * Flaky network (plan 6.5): while flaky() is true, a share of requests fail. "Before" = nothing reached the server;
 * "after" = the server processed the request and the answer was lost (the lost-ack case for pushes).
 */
export function chaosTransport(inner: Transport, o: ChaosOptions): Transport {
  const random = o.random ?? Math.random;
  const rate = o.failRate ?? 0.5;
  async function wrap<T>(send: () => Promise<T>): Promise<T> {
    if (!o.flaky()) return send();
    const roll = random();
    if (roll < rate / 2) throw new TransportError('network', 'Flaky network: request lost before reaching the server');
    const res = await send();
    if (roll < rate) throw new TransportError('network', 'Flaky network: answer lost on the way back');
    return res;
  }
  return {
    push: (req) => wrap(() => inner.push(req)),
    pull: (after, limit) => wrap(() => inner.pull(after, limit)),
  };
}
