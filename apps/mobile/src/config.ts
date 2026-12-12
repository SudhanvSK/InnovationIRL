// App configuration from EXPO_PUBLIC_* env vars (bundled into the app: never put secrets here).
export const config = {
  defaultServerUrl: process.env.EXPO_PUBLIC_API_URL ?? '',
  defaultShopCode: process.env.EXPO_PUBLIC_DEFAULT_SHOP_CODE ?? 'DEV',
  dbName: 'khata.db',
  autoLockMs: 60_000,
  syncIntervalMs: 30_000,
  requestTimeoutMs: 15_000,
} as const;
