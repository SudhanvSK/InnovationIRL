// Sync status shown by SyncChip and the Sync screen. Written by the SyncEngine (A5).
import { create } from 'zustand';
import type { SyncInfo } from '@khata/core';

export const initialSyncInfo: SyncInfo = {
  status: 'unregistered',
  pendingCount: 0,
  rejectedCount: 0,
  lastSyncAt: null,
  lastError: null,
  cursor: 0,
  localChecksum: '',
  serverChecksum: null,
  forceOffline: false,
  registered: false,
  shopName: null,
  deviceId: '',
  deviceName: '',
  serverUrl: '',
};

export const useSyncStore = create<{ info: SyncInfo; patch: (p: Partial<SyncInfo>) => void }>((set) => ({
  info: initialSyncInfo,
  patch: (p) => set((s) => ({ info: { ...s.info, ...p } })),
}));
