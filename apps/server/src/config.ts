// Server configuration from environment variables (Track B extends this in B1).
export type Config = { port: number; dataDir: string; adminKey: string; version: string; isProd: boolean; allowSimulation: boolean };

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const isProd = env.NODE_ENV === 'production';
  const adminKey = env.ADMIN_KEY ?? '';
  if (isProd && !adminKey) throw new Error('ADMIN_KEY missing');
  return {
    port: Number(env.PORT ?? 8787),
    dataDir: env.DATA_DIR ?? './data',
    adminKey: adminKey || 'dev-admin-key',
    version: '0.1.0',
    isProd,
    allowSimulation: env.ALLOW_SIMULATION !== 'false',
  };
}
