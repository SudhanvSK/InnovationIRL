// One Harness per scenario run: its own throwaway shop (created on the first newDevice), its own virtual phones,
// and the assertions. Every failure is a ScenarioFailure whose message names the device and the values.
import { isDeepStrictEqual } from 'node:util';
import type { StateSummary } from '@khata/core';
import { createSimDevice, type InternalDevice } from './device';
import { ScenarioFailure, shortSum } from './helpers';
import { shopCodeFor, type ServerClient, type ShopHandle } from './server';
import type { Harness, Scenario, SimDevice } from './types';

export type HarnessContext = { server: ServerClient; runId: string; scenario: Scenario; onLog: (message: string) => void };

export type HarnessRun = {
  harness: Harness;
  /** Set by assertConverged: the last converged checksum and server seq (null if never called). */
  converged(): { checksum: string; atSeq: number } | null;
  /** Closes every device DB. */
  dispose(): void;
};

const show = (v: unknown): string => {
  const s = v === undefined ? 'undefined' : JSON.stringify(v);
  return s.length > 300 ? `${s.slice(0, 300)}...` : s;
};

/** Stable per scenario and device index, so flaky rolls repeat run after run. */
function seedFor(scenarioId: string, index: number): number {
  let h = 2166136261;
  for (const ch of `${scenarioId}#${index}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
}

export function createHarness(ctx: HarnessContext): HarnessRun {
  const { server, scenario } = ctx;
  const devices = new Map<SimDevice, InternalDevice>();
  let shop: Promise<ShopHandle> | null = null;
  let last: { checksum: string; atSeq: number } | null = null;

  const fail = (message: string): never => {
    throw new ScenarioFailure(message);
  };
  const internal = (d: SimDevice): InternalDevice => devices.get(d) ?? fail(`${d.name} is not a device of this scenario (make it with h.newDevice)`);

  const shopOnce = (): Promise<ShopHandle> => {
    shop ??= server.createShop(shopCodeFor(ctx.runId, scenario.id), `Scenario ${scenario.id} (test run)`);
    return shop;
  };

  async function serverSummary(): Promise<StateSummary> {
    const first = devices.values().next().value;
    if (!first) fail('serverSummary needs a device first (call h.newDevice)');
    return server.summary((first as InternalDevice).st.token);
  }

  const harness: Harness = {
    async newDevice(name) {
      const s = await shopOnce();
      const d = await createSimDevice(server, s, name, seedFor(scenario.id, devices.size));
      devices.set(d.device, d);
      return d.device;
    },

    async syncAll(list) {
      for (const d of list) {
        const { st } = internal(d);
        if (st.offline) fail(`syncAll: ${d.name} is offline (call ${d.name}.online() first)`);
        if (st.flaky) fail(`syncAll: ${d.name} has a flaky network (call setFlaky(false) first, or loop over sync())`);
      }
      for (let round = 1; round <= 2; round++) {
        for (const d of list) {
          const r = await d.sync();
          if (r.error) fail(`syncAll round ${round}: ${d.name} sync failed (${r.error}): ${r.message}`);
        }
      }
    },

    async assertConverged(list) {
      if (list.length === 0) fail('assertConverged needs at least one device');
      const summary = await serverSummary();
      const expected = summary.checksum.value;
      for (const d of list) {
        const { engine } = internal(d);
        const pending = engine.pendingOps(100_000).length;
        if (pending > 0) fail(`not converged: ${d.name} has ${pending} unsynced ops (call h.syncAll first)`);
        const cursor = Number(engine.meta.get('sync_cursor') ?? '0');
        if (cursor !== summary.maxSeq) fail(`not converged: ${d.name} pulled up to seq ${cursor}, the server is at seq ${summary.maxSeq}`);
        const actual = engine.checksum();
        if (actual !== expected) fail(`not converged: ${d.name} checksum ${shortSum(actual)} differs from the server's ${shortSum(expected)} at seq ${summary.checksum.atSeq}`);
        const report = engine.integrity();
        const m = report.mismatches[0];
        if (m) fail(`integrity: ${d.name} has ${report.mismatches.length} projection mismatches (first: ${m.kind} ${m.id} expected ${m.expected}, found ${m.actual})`);
      }
      last = { checksum: expected, atSeq: summary.checksum.atSeq };
      ctx.onLog(`Converged: ${list.map((d) => d.name).join(', ')} and server at seq ${summary.checksum.atSeq}, checksum ${shortSum(expected)}`);
      return expected;
    },

    expect(cond, message) {
      if (!cond) fail(message);
    },

    expectEqual(actual, expected, message) {
      if (!isDeepStrictEqual(actual, expected)) fail(`${message}: expected ${show(expected)}, got ${show(actual)}`);
    },

    serverSummary,

    log(message) {
      ctx.onLog(message);
    },
  };

  return {
    harness,
    converged: () => last,
    dispose() {
      for (const d of devices.values()) {
        try {
          d.close();
        } catch {
          // already closed
        }
      }
      devices.clear();
    },
  };
}
