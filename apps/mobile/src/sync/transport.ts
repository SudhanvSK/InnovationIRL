// GOLDEN network call: timeout with AbortController, parse the response with the zod contract, never throw.
import { HealthResponse } from '@khata/core';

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
