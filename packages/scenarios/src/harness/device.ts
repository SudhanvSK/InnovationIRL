// A virtual phone: the real core LocalEngine on an in-memory node:sqlite DB, the real sync client and fetch transport
// (with the judge's chaos switches), registered with the scenario's shop over HTTP. Same wiring as A5's SyncEngine
// and the A4 e2e test: engine clock = device clock (Date.now() + skew) + the offset learned from the server.
import {
  chaosTransport,
  createFetchTransport,
  createLocalEngine,
  newDeviceId,
  replayLastBatch,
  runSyncCycle,
  TransportError,
  uuidv7,
  type LocalEngine,
  type PushResponse,
  type SyncChaos,
} from '@khata/core';
import { createTestDb, seededRandom } from '@khata/core/testing';
import type { ServerClient, ShopHandle } from './server';
import type { SimDevice } from './types';

/** Switches and clock of one phone, as A5's SyncEngine holds them. */
export type DeviceState = { offline: boolean; flaky: boolean; skewMs: number; offsetMs: number; chaos: SyncChaos; token: string };

/** The SimDevice handed to the scenario plus what only the harness needs. */
export type InternalDevice = { device: SimDevice; engine: LocalEngine; st: DeviceState; close(): void };

export async function createSimDevice(server: ServerClient, shop: ShopHandle, name: string, seed: number): Promise<InternalDevice> {
  const deviceId = newDeviceId();
  const reg = await server.register(shop, deviceId, name);
  const db = createTestDb();
  const st: DeviceState = { offline: false, flaky: false, skewMs: 0, offsetMs: 0, chaos: {}, token: reg.deviceToken };
  const deviceNow = () => Date.now() + st.skewMs;
  const engine = createLocalEngine({ db, deviceId, deviceName: name, now: () => deviceNow() + st.offsetMs });
  engine.meta.set('server_epoch', reg.serverEpoch);
  engine.meta.set('shop_id', reg.shop.id);
  engine.meta.set('shop_code', reg.shop.code);
  engine.meta.set('shop_name', reg.shop.name);
  engine.meta.set('registered', '1');

  const http = createFetchTransport({ baseUrl: server.baseUrl, token: () => st.token });
  // Seeded per device, so a flaky scenario fails the same requests on every run.
  const transport = chaosTransport(http, { flaky: () => st.flaky, random: seededRandom(seed) });
  const cycleOpts = { now: deviceNow, isOffline: () => st.offline, chaos: st.chaos };

  const device: SimDevice = {
    name,
    deviceId,
    cmd: engine.cmd,
    q: engine.q,
    offline: () => void (st.offline = true),
    online: () => void (st.offline = false),
    dropNextAck: () => void (st.chaos.dropNextAck = true),
    setFlaky: (on) => void (st.flaky = on),
    setClockSkew: (ms) => void (st.skewMs = ms),
    async sync() {
      const r = await runSyncCycle(engine, transport, cycleOpts);
      if (r.clockOffsetMs !== null) st.offsetMs = r.clockOffsetMs;
      return r;
    },
    async pushRaw(ops: unknown[]): Promise<PushResponse> {
      const sentAt = deviceNow();
      try {
        return await http.push({ batchId: uuidv7(sentAt), deviceId, sentAt, ops });
      } catch (e) {
        const kind = e instanceof TransportError ? ` (${e.kind})` : '';
        throw new Error(`${name}: pushRaw failed${kind}: ${e instanceof Error ? e.message : String(e)}`);
      }
    },
    pendingOps: () => engine.pendingOps(100_000),
    exportOps: () => engine.exportOps(),
    async replayLastBatch(mode) {
      const r = await replayLastBatch(engine, transport, mode, cycleOpts);
      if (!r.ok || !r.response) throw new Error(`${name}: replayLastBatch(${mode}) failed (${r.error ?? 'error'}): ${r.message}`);
      return r.response;
    },
    checksum: () => engine.checksum(),
    integrity: () => engine.integrity(),
  };
  return { device, engine, st, close: () => db.close() };
}
