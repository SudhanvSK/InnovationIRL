// A6: every registered scenario passes in-process; the harness reports failures clearly; live (--url) runs use
// throwaway SCN- shops and the admin key; the register limit is skipped only with the right admin key.
import { beforeAll, describe, expect, it } from 'vitest';
import { newDeviceId, randomHex, uuidv7 } from '@khata/core';
import { startInProcessServer } from '@khata/server/in-process';
import { must } from '../src/harness/helpers';
import { newRunId, shopCodeFor } from '../src/harness/server';
import type { Scenario, ScenarioEvent } from '../src/harness/types';
import { runScenarios, type RunSummary } from '../src/run';
import { scenarios } from '../src/scenarios';

describe('scenario registry', () => {
  it('has unique ids sorted ascending, S01 to S10 style, with titles', () => {
    const ids = scenarios.map((s) => s.id);
    expect(ids).toEqual([...new Set(ids)].sort());
    for (const s of scenarios) {
      expect(s.id).toMatch(/^S\d{2}$/);
      expect(s.title.length).toBeGreaterThan(5);
    }
    expect(ids).toEqual(expect.arrayContaining(['S05', 'S07']));
  });
});

describe('every registered scenario, in-process server', () => {
  let run: RunSummary;
  const events: ScenarioEvent[] = [];
  beforeAll(async () => {
    run = await runScenarios({ onEvent: (e) => events.push(e) });
  }, 120_000);

  it.each(scenarios.map((s) => [s.id, s.title]))('%s %s: PASS', (id) => {
    const r = run.results.find((x) => x.id === id);
    expect(r, 'ran').toBeDefined();
    expect({ status: r?.status, detail: r?.detail }).toEqual({ status: 'pass', detail: expect.stringMatching(/^converged at seq \d+, checksum [0-9a-f]{8}$/) });
  });

  it('emits running first and one final pass or fail per scenario', () => {
    expect(run.target).toBe('in-process');
    for (const s of scenarios) {
      const mine = events.filter((e) => e.scenarioId === s.id);
      expect(mine[0]).toEqual({ scenarioId: s.id, title: s.title, status: 'running', detail: 'started' });
      expect(mine.filter((e) => e.status !== 'running')).toHaveLength(1);
      expect(mine.at(-1)?.status).toBe('pass');
    }
  });
});

describe('harness failures are reported, not thrown', () => {
  const sc = (id: string, run: Scenario['run']): Scenario => ({ id, title: `Harness check ${id}`, run });
  const customer = (name: string) => ({ name, phone: null });
  let run: RunSummary;
  beforeAll(async () => {
    run = await runScenarios({
      scenarios: [
        sc('X01', async (h) => {
          const a = await h.newDevice('Counter 1');
          must(a.cmd.createCustomer(customer('One')), 'create');
          await h.syncAll([a]);
          await h.assertConverged([a]);
          h.expectEqual(a.q.customers().length, 99, 'customer count');
        }),
        sc('X02', async (h) => {
          const a = await h.newDevice('Counter 1');
          await h.syncAll([a]);
        }),
        sc('X03', async (h) => {
          const a = await h.newDevice('Counter 1');
          must(a.cmd.createCustomer(customer('Pending')), 'create');
          await h.assertConverged([a]);
        }),
        sc('X04', async (h) => {
          const a = await h.newDevice('Counter 1');
          const b = await h.newDevice('Counter 2');
          must(a.cmd.createCustomer(customer('Unseen')), 'create');
          await a.sync();
          await h.assertConverged([a, b]);
        }),
        sc('X05', async (h) => {
          const a = await h.newDevice('Counter 1');
          a.offline();
          await h.syncAll([a]);
        }),
        sc('X06', async (h) => {
          const a = await h.newDevice('Counter 1');
          must(a.cmd.updateCustomer(uuidv7(Date.now()), { name: 'Nobody' }), 'update unknown customer');
        }),
        sc('X07', async (h) => {
          // Many devices from one IP: the admin key skips the register limit (10 per 10 minutes per IP).
          const many = [];
          for (let i = 0; i < 12; i++) many.push(await h.newDevice(`Counter ${i + 1}`));
          must(many[0]!.cmd.createCustomer(customer('Shared')), 'create');
          await h.syncAll(many);
          await h.assertConverged(many);
          h.expectEqual((await h.serverSummary()).devices.length, 12, 'devices in the shop');
        }),
      ],
    });
  }, 120_000);

  const detail = (id: string) => run.results.find((r) => r.id === id);

  it('expectEqual shows both values', () => {
    expect(detail('X01')).toMatchObject({ status: 'fail', detail: 'customer count: expected 99, got 1' });
  });
  it('a scenario must call assertConverged', () => {
    expect(detail('X02')?.detail).toBe('X02 never called h.assertConverged (every scenario must end with it)');
  });
  it('assertConverged catches unsynced ops and a device that did not pull', () => {
    expect(detail('X03')?.detail).toBe('not converged: Counter 1 has 1 unsynced ops (call h.syncAll first)');
    // Server seqs are global across shops (one AUTOINCREMENT), so the number depends on the scenarios before it.
    expect(detail('X04')?.detail).toMatch(/^not converged: Counter 2 pulled up to seq 0, the server is at seq [1-9]\d*$/);
  });
  it('syncAll refuses an offline device; must() names the failed write', () => {
    expect(detail('X05')?.detail).toBe('syncAll: Counter 1 is offline (call Counter 1.online() first)');
    expect(detail('X06')?.detail).toMatch(/^update unknown customer failed: NOT_FOUND /);
  });
  it('registers 12 devices in one shop from one IP (admin key)', () => {
    expect(detail('X07')).toMatchObject({ status: 'pass' });
  });
  it('counts', () => {
    expect({ passed: run.passed, failed: run.failed }).toEqual({ passed: 1, failed: 6 });
  });
});

describe('live mode (--url): an already running server', () => {
  it('runs against the URL with the admin key, one SCN- shop per scenario', async () => {
    const adminKey = randomHex(16);
    const srv = await startInProcessServer({ adminKey });
    try {
      const events: ScenarioEvent[] = [];
      const ok = await runScenarios({ baseUrl: srv.baseUrl, adminKey, onEvent: (e) => events.push(e), only: ['S05', 'S07'] });
      expect({ target: ok.target, passed: ok.passed, failed: ok.failed }).toEqual({ target: 'live', passed: 2, failed: 0 });
      expect(JSON.stringify(events)).not.toContain(adminKey);

      // The runner's shops are SCN-<run>-<id>; registering into DEV is impossible (it does not exist on this server
      // and the runner never asks for it).
      const shops = await fetch(`${srv.baseUrl}/admin/shops`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-key': adminKey }, body: JSON.stringify({ code: 'DEV', name: 'Dev', joinSecret: 'dev-secret' }) });
      expect(shops.status).toBe(201); // DEV was free: no scenario touched it

      const bad = await runScenarios({ baseUrl: srv.baseUrl, adminKey: 'wrong-key', only: ['S05'] });
      expect(bad.results[0]).toMatchObject({ status: 'fail', detail: 'Server refused the admin key (check --admin-key)' });
    } finally {
      await srv.close();
    }
    const down = await runScenarios({ baseUrl: srv.baseUrl, adminKey, only: ['S05', 'S07'] });
    expect(down.results.map((r) => r.status)).toEqual(['fail', 'fail']);
    expect(down.results[0]?.detail).toMatch(/^Cannot reach http:\/\/127\.0\.0\.1:\d+\/health/);
  }, 60_000);

  it('needs an admin key with a URL', async () => {
    await expect(runScenarios({ baseUrl: 'http://127.0.0.1:9' })).rejects.toThrow(/admin key is needed/);
  });

  it('shop codes are SCN-<run>-<id>, valid shop codes, never DEV or DEMO', () => {
    const runId = newRunId();
    expect(runId).toMatch(/^[0-9A-Z]{6}$/);
    for (const id of ['S05', 'S10', 's07', 'X-1', 'LONGSCENARIO', '']) {
      const code = shopCodeFor(runId, id);
      expect(code).toMatch(/^SCN-[0-9A-Z]{6}-[0-9A-Z]{1,5}$/);
      expect(code).toMatch(/^[A-Z0-9-]{3,20}$/);
    }
    expect(shopCodeFor(runId, 'S05')).toBe(`SCN-${runId}-S05`);
  });
});

describe('register limit without the admin key', () => {
  it('still refuses the 11th registration from one IP within 10 minutes', async () => {
    const adminKey = randomHex(16);
    const srv = await startInProcessServer({ adminKey });
    try {
      const shop = await fetch(`${srv.baseUrl}/admin/shops`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-key': adminKey }, body: JSON.stringify({ code: 'LIMIT', name: 'Limit', joinSecret: 'limit-secret' }) });
      expect(shop.status).toBe(201);
      const register = (headers: Record<string, string>) =>
        fetch(`${srv.baseUrl}/v1/devices/register`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', ...headers },
          body: JSON.stringify({ shopCode: 'LIMIT', joinSecret: 'limit-secret', deviceId: newDeviceId(), deviceName: 'Phone' }),
        }).then((r) => r.status);
      const statuses: number[] = [];
      for (let i = 0; i < 11; i++) statuses.push(await register(i % 2 === 0 ? {} : { 'x-admin-key': 'not-the-key' }));
      expect(statuses).toEqual([...Array(10).fill(200), 429]);
      expect(await register({ 'x-admin-key': adminKey })).toBe(200);
    } finally {
      await srv.close();
    }
  });
});
