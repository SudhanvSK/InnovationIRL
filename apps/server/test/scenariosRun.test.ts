import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ConsoleEvent } from '@khata/core';
import { createApp } from '../src/app';
import { loadConfig } from '../src/config';
import { openServerDb, type ServerDb } from '../src/db/db';
import { subscribe } from '../src/events';

const ADMIN_KEY = 'scenario-run-test-key';

async function waitForTerminalScenario(
  seen: ConsoleEvent[],
  runId: string,
  scenarioId: string,
  timeoutMs = 20_000,
): Promise<Extract<ConsoleEvent, { kind: 'scenario' }>> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const runnerErr = seen.find(
      (e): e is Extract<ConsoleEvent, { kind: 'scenario' }> =>
        e.kind === 'scenario' && e.runId === runId && e.scenarioId === 'RUNNER' && e.status === 'fail',
    );
    if (runnerErr) {
      throw new Error(`Runner failed (${runId}): ${runnerErr.detail}`);
    }
    const hit = seen.find(
      (e): e is Extract<ConsoleEvent, { kind: 'scenario' }> =>
        e.kind === 'scenario' &&
        e.runId === runId &&
        e.scenarioId === scenarioId &&
        (e.status === 'pass' || e.status === 'fail'),
    );
    if (hit) return hit;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`Timed out waiting for scenario ${scenarioId} (${runId}); seen=${JSON.stringify(seen)}`);
}

describe('POST /admin/scenarios/run', () => {
  let db: ServerDb;
  let server: Server;
  let base: string;

  beforeAll(async () => {
    db = openServerDb(':memory:');
    db.run("INSERT INTO shops (id, code, name, join_secret_hash, allow_simulation, created_at) VALUES ('s1', 'DEV', 'Dev Shop', 'x', 1, 0)");
    const app = createApp({ db, config: loadConfig({ NODE_ENV: 'test', ADMIN_KEY }) });
    await new Promise<void>((resolve) => {
      server = app.listen(0, () => resolve());
    });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    db.close();
  });

  it('requires admin auth and validates input', async () => {
    const unauth = await fetch(`${base}/admin/scenarios/run`, { method: 'POST' });
    expect(unauth.status).toBe(401);

    const emptyOnly = await fetch(`${base}/admin/scenarios/run`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-admin-key': ADMIN_KEY },
      body: JSON.stringify({ only: [] }),
    });
    expect(emptyOnly.status).toBe(400);

    const unknownId = await fetch(`${base}/admin/scenarios/run`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-admin-key': ADMIN_KEY },
      body: JSON.stringify({ only: ['S99'] }),
    });
    expect(unknownId.status).toBe(400);
  });

  it('returns 202, streams scenario events via SSE, enforces single-run 409 lock, and releases lock on finish', async () => {
    const loginRes = await fetch(`${base}/console/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ adminKey: ADMIN_KEY }),
    });
    expect(loginRes.status).toBe(200);
    const cookie = (loginRes.headers.get('set-cookie') ?? '').split(';')[0] ?? '';

    const ac = new AbortController();
    const sseRes = await fetch(`${base}/console/events?shop=DEV`, {
      headers: { cookie },
      signal: ac.signal,
    });
    expect(sseRes.status).toBe(200);

    const busEvents: ConsoleEvent[] = [];
    const unsub = subscribe('scenarios', (e) => busEvents.push(e));

    const runRes = await fetch(`${base}/admin/scenarios/run`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ only: ['S05'] }),
    });
    expect(runRes.status).toBe(202);
    const { runId } = (await runRes.json()) as { runId: string };
    expect(typeof runId).toBe('string');

    const conflictRes = await fetch(`${base}/admin/scenarios/run`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ only: ['S07'] }),
    });
    expect(conflictRes.status).toBe(409);
    const conflictBody = (await conflictRes.json()) as { error: { code: string; message: string } };
    expect(conflictBody.error.code).toBe('BAD_REQUEST');
    expect(conflictBody.error.message).toContain('already running');

    const terminal = await waitForTerminalScenario(busEvents, runId, 'S05', 25_000);
    expect(terminal.status).toBe('pass');

    const reader = sseRes.body?.getReader();
    let sseText = '';
    if (reader) {
      const dec = new TextDecoder();
      while (!sseText.includes(`"runId":"${runId}"`) || !sseText.includes('"status":"pass"')) {
        const chunk = await reader.read();
        if (chunk.done) break;
        sseText += dec.decode(chunk.value);
      }
      ac.abort();
    }
    expect(sseText).toContain(`"runId":"${runId}"`);
    expect(sseText).toContain('"scenarioId":"S05"');
    expect(sseText).toContain('"status":"pass"');

    // Wait briefly for child 'close' cleanup before checking lock release
    let rerunRes: Response | null = null;
    for (let i = 0; i < 20; i++) {
      rerunRes = await fetch(`${base}/admin/scenarios/run`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-admin-key': ADMIN_KEY },
        body: JSON.stringify({ only: ['S07'] }),
      });
      if (rerunRes.status === 202) break;
      await new Promise((r) => setTimeout(r, 50));
    }
    expect(rerunRes?.status).toBe(202);
    const { runId: runId2 } = (await rerunRes!.json()) as { runId: string };
    const terminal2 = await waitForTerminalScenario(busEvents, runId2, 'S07', 25_000);
    expect(terminal2.status).toBe('pass');
    unsub();
    // Allow child process stdout flush/exit before afterAll closes server & DB
    await new Promise((r) => setTimeout(r, 300));
  }, 30_000);

  it('runs all 10 registered scenarios (S01-S10) when no filter is given and all pass', async () => {
    const busEvents: ConsoleEvent[] = [];
    const unsub = subscribe('scenarios', (e) => busEvents.push(e));

    const runRes = await fetch(`${base}/admin/scenarios/run`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-admin-key': ADMIN_KEY },
      body: JSON.stringify({}),
    });
    expect(runRes.status).toBe(202);
    const { runId } = (await runRes.json()) as { runId: string };

    const expectedIds = ['S01', 'S02', 'S03', 'S04', 'S05', 'S06', 'S07', 'S08', 'S09', 'S10'];
    const results = await Promise.all(expectedIds.map((id) => waitForTerminalScenario(busEvents, runId, id, 45_000)));
    for (const r of results) {
      expect(r.status).toBe('pass');
    }

    unsub();
    await new Promise((r) => setTimeout(r, 300));
  }, 50_000);
});
