import { existsSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

// plan.md 9.4: one vitest project per package. Folders that do not exist yet are skipped.
const PROJECTS = ['packages/core', 'packages/reports', 'packages/seed', 'packages/scenarios', 'apps/server'];

const existing = PROJECTS.filter((p) => existsSync(`${p}/package.json`));

export default defineConfig({
  test: {
    environment: 'node',
    passWithNoTests: true,
    ...(existing.length > 0 ? { projects: existing } : { include: ['scripts/**/*.test.mjs'] }),
  },
});
