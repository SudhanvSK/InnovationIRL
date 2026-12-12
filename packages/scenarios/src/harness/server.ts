// The runner's view of the server, over HTTP only, so in-process and live (--url) runs take the same path:
// GET /health, POST /admin/shops (x-admin-key), POST /v1/devices/register, GET /v1/state/summary.
// Live runs use one throwaway shop per scenario ("SCN-<run>-<scenario>"), never DEV or DEMO.
import { HealthResponse, randomHex, RegisterResponse, StateSummary } from '@khata/core';

export type ShopHandle = { code: string; joinSecret: string };

/** Shop codes the runner must never touch (the team's dev shop and the demo shop). */
const PROTECTED_SHOPS = new Set(['DEV', 'DEMO']);

/** A run id: 6 random characters [0-9A-Z]. */
export function newRunId(): string {
  return BigInt(`0x${randomHex(8)}`).toString(36).toUpperCase().padStart(6, '0').slice(-6);
}

/** "SCN-<run>-<scenario>", fits the shop code rule ^[A-Z0-9-]{3,20}$ for any scenario id. */
export function shopCodeFor(runId: string, scenarioId: string): string {
  const id = scenarioId.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5) || 'X';
  const code = `SCN-${runId.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)}-${id}`;
  if (PROTECTED_SHOPS.has(code) || !code.startsWith('SCN-')) throw new Error(`Refusing to use shop ${code}`);
  return code;
}

export class ServerClient {
  readonly baseUrl: string;
  readonly #adminKey: string;

  constructor(baseUrl: string, adminKey: string) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.#adminKey = adminKey;
  }

  async #request(path: string, init: { method: 'GET' | 'POST'; body?: unknown; headers?: Record<string, string> }): Promise<{ status: number; body: unknown }> {
    const headers: Record<string, string> = { ...init.headers };
    if (init.body !== undefined) headers['content-type'] = 'application/json';
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}${path}`, {
        method: init.method,
        headers,
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
        signal: AbortSignal.timeout(15_000),
      });
    } catch (e) {
      throw new Error(`Cannot reach ${this.baseUrl}${path}: ${e instanceof Error ? e.message : String(e)}`);
    }
    const text = await res.text();
    let body: unknown = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = null;
    }
    return { status: res.status, body };
  }

  static #errorText(status: number, body: unknown): string {
    const err = (body as { error?: { code?: string; message?: string } } | null)?.error;
    return err ? `${status} ${err.code ?? ''} ${err.message ?? ''}`.trim() : `HTTP ${status}`;
  }

  async health(): Promise<void> {
    const r = await this.#request('/health', { method: 'GET' });
    if (r.status !== 200 || !HealthResponse.safeParse(r.body).success) throw new Error(`Server at ${this.baseUrl} is not healthy (${ServerClient.#errorText(r.status, r.body)})`);
  }

  async createShop(code: string, name: string): Promise<ShopHandle> {
    if (PROTECTED_SHOPS.has(code)) throw new Error(`Refusing to use shop ${code}`);
    const joinSecret = randomHex(16);
    const r = await this.#request('/admin/shops', {
      method: 'POST',
      headers: { 'x-admin-key': this.#adminKey },
      body: { code, name, joinSecret },
    });
    if (r.status === 401) throw new Error('Server refused the admin key (check --admin-key)');
    if (r.status !== 201) throw new Error(`Creating shop ${code} failed: ${ServerClient.#errorText(r.status, r.body)}`);
    return { code, joinSecret };
  }

  /** Registers a device with the admin key header, which skips the per-IP register limit (10 per 10 minutes). */
  async register(shop: ShopHandle, deviceId: string, deviceName: string): Promise<RegisterResponse> {
    const r = await this.#request('/v1/devices/register', {
      method: 'POST',
      headers: { 'x-admin-key': this.#adminKey },
      body: { shopCode: shop.code, joinSecret: shop.joinSecret, deviceId, deviceName },
    });
    if (r.status === 429) throw new Error('Device registration refused: RATE_LIMITED. This server is older than A6 (no admin bypass of the register limit): deploy main first');
    if (r.status !== 200) throw new Error(`Registering ${deviceName} failed: ${ServerClient.#errorText(r.status, r.body)}`);
    const parsed = RegisterResponse.safeParse(r.body);
    if (!parsed.success) throw new Error(`Registering ${deviceName}: unexpected answer from server`);
    return parsed.data;
  }

  async summary(deviceToken: string): Promise<StateSummary> {
    const r = await this.#request('/v1/state/summary', { method: 'GET', headers: { authorization: `Bearer ${deviceToken}` } });
    if (r.status !== 200) throw new Error(`Server summary failed: ${ServerClient.#errorText(r.status, r.body)}`);
    const parsed = StateSummary.safeParse(r.body);
    if (!parsed.success) throw new Error('Server summary: unexpected answer from server');
    return parsed.data;
  }
}
