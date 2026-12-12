import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// plan.md 9.4: one vitest project per package, named after its package.json name
// (so `npm run test -w @khata/core` runs `vitest run --root ../.. --project @khata/core`).
// Folders that do not exist yet are skipped.
const PROJECTS = ['packages/core', 'packages/reports', 'packages/seed', 'packages/scenarios', 'apps/server'];

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const existing = PROJECTS.filter((p) => existsSync(join(ROOT, p, 'package.json')));
const nameOf = (p: string): string => (JSON.parse(readFileSync(join(ROOT, p, 'package.json'), 'utf8')) as { name: string }).name;

export default defineConfig({
  test: {
    environment: 'node',
    passWithNoTests: true,
    ...(existing.length > 0
      ? { projects: existing.map((p) => ({ extends: true as const, test: { name: nameOf(p), root: join(ROOT, p), include: ['src/**/*.test.ts', 'test/**/*.test.ts'] } })) }
      : { include: ['scripts/**/*.test.mjs'] }),
  },
});
