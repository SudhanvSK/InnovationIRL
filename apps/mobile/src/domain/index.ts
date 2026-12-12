// @/domain: the write API (plan.md 8.5). Synchronous, never throws for user errors: returns Result.
// Each write calls the core engine, then bumps the data version so hooks re-run, then schedules a sync.
import {
  err,
  ok,
  RegisterRequest,
  RegisterResponse,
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
import { getSecurityState, notePinSet, resetApp } from '@/app-init';
import { getEngine, logAppEvent, renameDevice } from '@/data/engine';
import { getToken, saveToken } from '@/db/secrets';
import { t } from '@/i18n';
import { useAppStore } from '@/state/appStore';
import { useDataStore } from '@/state/dataStore';
import { deviceNow, setOffsetMs } from '@/sync/clock';
import { noteLocalWrite, refreshSyncInfo, resetSyncState, scheduleSync, serverUrl } from '@/sync/engine';
import { requestJson } from '@/sync/transport';

function write<T>(fn: () => Result<T>): Result<T> {
  try {
    const r = fn();
    if (r.ok) {
      useDataStore.getState().bump();
      noteLocalWrite(); // SyncInfo pending count + sync in 1.5 s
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
  return { onboarded: m.get('onboarded') === '1', registered: m.get('registered') === '1' && getToken() !== null, deviceName: m.get('device_name'), shopName: m.get('shop_name') };
}

export function completeOnboarding(deviceName: string): void {
  const name = deviceName.trim().slice(0, 60) || 'Counter 1';
  renameDevice(name);
  const m = getEngine().meta;
  m.set('device_name', name);
  m.set('onboarded', '1');
  useAppStore.getState().setOnboarded(true);
  refreshSyncInfo();
}

/** https://... anywhere, http:// only on a private LAN (phone hotspot fallback, plan 3.3). null = not allowed. */
function normalizeServerUrl(url: string): string | null {
  const u = url.trim().replace(/\/+$/, '');
  if (/^https:\/\/[^\s/]+\S*$/.test(u)) return u;
  if (/^http:\/\/(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)\S*$/.test(u)) return u;
  return null;
}

const badUrlMessage = () => t('domain.badServerUrl', 'Use https://... or http://192.168.x.x:8787');

function registerError(res: { status: number | null; code: string | null; message: string }): Result<never> {
  switch (res.code) {
    case 'SHOP_NOT_FOUND':
      return err('NOT_FOUND', t('domain.shopNotFound', 'Shop code not found on this server'), 'shopCode');
    case 'BAD_JOIN_SECRET':
      return err('VALIDATION', t('domain.badJoinSecret', 'Wrong join secret'), 'joinSecret');
    case 'RATE_LIMITED':
      return err('NOT_ALLOWED', t('domain.tooManyTries', 'Too many tries: wait 10 minutes, then try again'));
    case 'FORBIDDEN':
      return err('NOT_ALLOWED', t('domain.otherShopDevice', 'This phone is registered with another shop: reset this device first'));
    case 'BAD_REQUEST':
      return err('VALIDATION', res.message);
    default:
      if (res.status === null) return err('INTERNAL', `${res.message}. ${t('domain.checkUrl', 'Check the server URL and the internet connection.')}`, 'serverUrl');
      return err('INTERNAL', res.message);
  }
}

/**
 * POST /v1/devices/register. On success: token in SecureStore (ks.token), shop and server epoch in meta, device
 * name, clock offset, then a sync. A phone that holds ops of another shop or another server (epoch) must be reset
 * first, or those ops would be pushed into the wrong shop.
 */
export async function registerDevice(input: { serverUrl: string; shopCode: string; joinSecret: string; deviceName: string }): Promise<Result<{ shopName: string }>> {
  try {
    const url = normalizeServerUrl(input.serverUrl);
    if (!url) return err('VALIDATION', badUrlMessage(), 'serverUrl');
    const e = getEngine();
    const parsed = RegisterRequest.safeParse({
      shopCode: input.shopCode.trim().toUpperCase(),
      joinSecret: input.joinSecret.trim(),
      deviceId: e.deviceId,
      deviceName: input.deviceName.trim() || 'Counter 1',
    });
    if (!parsed.success) {
      const field = String(parsed.error.issues[0]?.path[0] ?? '');
      if (field === 'shopCode') return err('VALIDATION', t('domain.badShopCode', 'Shop code: 3 to 20 capital letters, digits or -'), 'shopCode');
      if (field === 'joinSecret') return err('VALIDATION', t('domain.badJoinSecretFormat', 'Join secret: 4 to 64 characters'), 'joinSecret');
      return err('VALIDATION', t('domain.badDeviceName', 'Device name: 1 to 60 characters'), 'deviceName');
    }
    const req = parsed.data;
    const sentAt = deviceNow();
    const res = await requestJson(`${url}/v1/devices/register`, { method: 'POST', body: req }, RegisterResponse);
    const receivedAt = deviceNow();
    if (!res.ok) return registerError(res);
    const reg = res.data;

    const prevShop = e.meta.get('shop_id');
    const prevEpoch = e.meta.get('server_epoch');
    const switching = (prevShop !== null && prevShop !== reg.shop.id) || (prevEpoch !== null && prevEpoch !== reg.serverEpoch);
    if (switching) {
      const n = e.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM ops')?.n ?? 0;
      if (n > 0) return err('NOT_ALLOWED', t('domain.dataOfOtherShop', 'This phone holds data of another shop or server: reset this device first (Judge panel), then connect'));
    }

    await saveToken(reg.deviceToken);
    const offset = Math.round(reg.serverTime - (sentAt + (receivedAt - sentAt) / 2));
    e.db.tx(() => {
      e.meta.set('server_url', url);
      e.meta.set('shop_id', reg.shop.id);
      e.meta.set('shop_code', reg.shop.code);
      e.meta.set('shop_name', reg.shop.name);
      e.meta.set('server_epoch', reg.serverEpoch);
      e.meta.set('clock_offset_ms', String(offset));
      e.meta.set('registered', '1');
      if (switching) {
        e.meta.set('sync_cursor', '0');
        e.meta.set('last_batch_json', '');
      }
    });
    setOffsetMs(offset);
    renameDevice(req.deviceName);
    resetSyncState();
    logAppEvent({ category: 'sync', action: 'sync.registered', summary: `Connected to shop ${reg.shop.code} as ${req.deviceName}`, after: { shopCode: reg.shop.code, devices: reg.devices.length } });
    refreshSyncInfo();
    scheduleSync(0);
    return ok({ shopName: reg.shop.name });
  } catch (e) {
    return err('INTERNAL', e instanceof Error ? e.message : String(e));
  }
}

export function setServerUrl(url: string): Result<{ ok: true }> {
  const u = normalizeServerUrl(url);
  if (!u) return err('VALIDATION', badUrlMessage(), 'url');
  getEngine().meta.set('server_url', u);
  refreshSyncInfo();
  return ok({ ok: true as const });
}

export function logSecurityEvent(action: 'unlock' | 'unlock_failed' | 'biometric_unlock' | 'pin_set' | 'pin_changed' | 'locked', detail?: string): void {
  if (action === 'pin_set' || action === 'pin_changed') notePinSet();
  logAppEvent({ category: 'security', action: `security.${action}`, summary: detail ? `${action}: ${detail.slice(0, 100)}` : action });
}

export async function wipeLocalData(): Promise<void> {
  await resetApp();
}

export function getPrivacyInfo(): { dbEncrypted: boolean; cipherVersion: string | null; tokenStored: boolean; serverHttps: boolean; pinSet: boolean } {
  const url = serverUrl();
  const sec = getSecurityState();
  return { dbEncrypted: sec.cipherVersion !== null, cipherVersion: sec.cipherVersion, tokenStored: getToken() !== null, serverHttps: url.startsWith('https://'), pinSet: sec.pinSet };
}
