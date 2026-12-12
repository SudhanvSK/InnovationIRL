// Runs `tsc --noEmit -p <project>` for every workspace project (plan.md 9.4).
// A project folder that does not exist yet is skipped with a notice (Phase 0 builds them step by step).
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const PROJECTS = [
  'packages/core',
  'packages/reports',
  'packages/seed',
  'packages/scenarios',
  'apps/server',
  'apps/mobile',
];

const require = createRequire(import.meta.url);
const tsc = require.resolve('typescript/bin/tsc');

let failed = false;
for (const project of PROJECTS) {
  if (!existsSync(`${project}/tsconfig.json`)) {
    console.log(`typecheck: skip ${project} (no tsconfig.json yet)`);
    continue;
  }
  console.log(`typecheck: ${project}`);
  const r = spawnSync(process.execPath, [tsc, '--noEmit', '-p', project], { stdio: 'inherit' });
  if (r.status !== 0) failed = true;
}
process.exit(failed ? 1 : 0);
