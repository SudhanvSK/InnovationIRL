// @/domain: the write API (plan.md 8.5). Synchronous, never throws for user errors: returns Result.
// Each write calls the core engine, then bumps the data version so hooks re-run, then schedules a sync.
import {
  err,
  ok,
  type AdjustBalanceInput,
  type CorrectEntryInput,
  type CustomerInput,
  type MergeCustomersInput,
  type PaymentInput,
  type ProductInput,
  type ProductUpdateInput,
  type ResolveConflictInput,
  type Result,
  type SaleInput,
  type SettingsInput,
  type StockAdjustInput,
  type Warning,
} from '@khata/core';
import { getEngine } from '@/data/engine';
import { useDataStore } from '@/state/dataStore';
import { useAppStore } from '@/state/appStore';
import { scheduleSync } from '@/sync/engine';

function write<T>(fn: () => Result<T>): Result<T> {
  try {
    const r = fn();
    if (r.ok) {
      useDataStore.getState().bump();
      scheduleSync(1500);
    }
    return r;
  } catch (e) {
    return err('INTERNAL', e instanceof Error ? e.message : String(e));
  }
}

export function checkSale(input: SaleInput): Warning[] {
  return getEngine().cmd.checkSale(input);
}
export const recordSale = (input: SaleInput) => write(() => getEngine().cmd.recordSale(input));
export const recordPayment = (input: PaymentInput) => write(() => getEngine().cmd.recordPayment(input));
export const adjustBalance = (input: AdjustBalanceInput) => write(() => getEngine().cmd.adjustBalance(input));
export const voidEntry = (input: { entryId: string; reason: string }) => write(() => getEngine().cmd.voidEntry(input));
export const correctEntry = (input: CorrectEntryInput) => write(() => getEngine().cmd.correctEntry(input));
export const createCustomer = (input: CustomerInput) => write(() => getEngine().cmd.createCustomer(input));
export const updateCustomer = (customerId: string, set: Partial<CustomerInput>) => write(() => getEngine().cmd.updateCustomer(customerId, set));
export const setCustomerArchived = (customerId: string, archived: boolean) => write(() => getEngine().cmd.setCustomerArchived(customerId, archived));
export const mergeCustomers = (input: MergeCustomersInput) => write(() => getEngine().cmd.mergeCustomers(input));
export const createProduct = (input: ProductInput) => write(() => getEngine().cmd.createProduct(input));
export const updateProduct = (productId: string, set: ProductUpdateInput) => write(() => getEngine().cmd.updateProduct(productId, set));
export const adjustStock = (input: StockAdjustInput) => write(() => getEngine().cmd.adjustStock(input));
export const resolveConflict = (input: ResolveConflictInput) => write(() => getEngine().cmd.resolveConflict(input));
export const updateSettings = (set: SettingsInput) => write(() => getEngine().cmd.updateSettings(set));

// ---- device and session ----

export function getSetupState(): { onboarded: boolean; registered: boolean; deviceName: string | null; shopName: string | null } {
  const m = getEngine().meta;
  return { onboarded: m.get('onboarded') === '1', registered: m.get('registered') === '1', deviceName: m.get('device_name'), shopName: m.get('shop_name') };
}

export function completeOnboarding(deviceName: string): void {
  const m = getEngine().meta;
  const name = deviceName.trim() || 'Counter 1';
  m.set('device_name', name);
  m.set('onboarded', '1');
  useAppStore.getState().setOnboarded(true);
}

export async function registerDevice(input: { serverUrl: string; shopCode: string; joinSecret: string; deviceName: string }): Promise<Result<{ shopName: string }>> {
  void input;
  return err('INTERNAL', 'Not implemented yet (A5)'); // TODO(A5): POST /v1/devices/register, store token in SecureStore ks.token
}

export function setServerUrl(url: string): Result<{ ok: true }> {
  const u = url.trim().replace(/\/+$/, '');
  if (!/^https:\/\/\S+$/.test(u) && !/^http:\/\/(192\.168|10\.|172\.(1[6-9]|2\d|3[01]))\S*$/.test(u)) {
    return err('VALIDATION', 'Use https://... or http://192.168.x.x:8787', 'url');
  }
  getEngine().meta.set('server_url', u);
  return ok({ ok: true as const });
}

export function logSecurityEvent(action: 'unlock' | 'unlock_failed' | 'biometric_unlock' | 'pin_set' | 'pin_changed' | 'locked', detail?: string): void {
  try {
    const e = getEngine();
    e.db.run(
      `INSERT INTO audit_log (hlc, at, category, action, origin, device_id, summary) VALUES (?, ?, 'security', ?, 'local', ?, ?)`,
      [e.clock.next(), Date.now(), `security.${action}`, e.deviceId, detail ? `${action}: ${detail}` : action],
    );
    useDataStore.getState().bump();
  } catch {
    // never block the lock screen on logging
  }
}

export async function wipeLocalData(): Promise<void> {
  throw new Error('NOT_IMPLEMENTED: wipeLocalData (task A5)');
}

export function getPrivacyInfo(): { dbEncrypted: boolean; cipherVersion: string | null; tokenStored: boolean; serverHttps: boolean; pinSet: boolean } {
  const url = getEngine().meta.get('server_url') ?? '';
  return { dbEncrypted: false, cipherVersion: null, tokenStored: false, serverHttps: url.startsWith('https://'), pinSet: false }; // TODO(A5)
}
