// `npm run scenarios`: runs every registered scenario (task A6). Flags: --url <base> --admin-key <key> --json.
import type { ScenarioEvent } from './harness/types';
import { scenarios } from './scenarios';

export async function runScenarios(opts: { baseUrl?: string; adminKey?: string; onEvent?: (e: ScenarioEvent) => void } = {}): Promise<{ passed: number; failed: number }> {
  void opts;
  if (scenarios.length > 0) throw new Error('NOT_IMPLEMENTED: runScenarios (task A6)');
  return { passed: 0, failed: 0 };
}

const isMain = process.argv[1]?.replace(/\\/g, '/').endsWith('packages/scenarios/src/run.ts');
if (isMain) {
  runScenarios()
    .then((r) => {
      console.log(`Scenarios: ${r.passed} passed, ${r.failed} failed (${scenarios.length} registered; runner lands in A6)`);
      process.exit(r.failed > 0 ? 1 : 0);
    })
    .catch((e: unknown) => {
      console.error(e);
      process.exit(1);
    });
}
