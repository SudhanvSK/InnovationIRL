// `npm run scenarios` (task A6): runs every registered scenario against a real server and prints a table.
//   npm run scenarios                                  in-process server (fresh in-memory DB), what CI and tests use
//   npm run scenarios -- --url <base> --admin-key <k>  a live server; the key may also come from ADMIN_KEY
//   ... --json                                         one JSON line per event { scenarioId, title, status, detail }
//   ... --only S05,S07                                 a subset
// Each scenario gets its own throwaway shop "SCN-<run>-<id>" (never DEV or DEMO) and fresh virtual phones.
// Exit code 0 when all pass, 1 when any fails, 2 for bad arguments. Never prints the admin key.
import { randomHex } from '@khata/core';
import { createHarness } from './harness/harness';
import { shortSum } from './harness/helpers';
import { newRunId, ServerClient } from './harness/server';
import type { Scenario, ScenarioEvent } from './harness/types';
import { scenarios as registered } from './scenarios';

export type ScenarioResult = { id: string; title: string; status: 'pass' | 'fail'; ms: number; detail: string; logs: string[] };
export type RunSummary = { passed: number; failed: number; results: ScenarioResult[]; target: 'in-process' | 'live' };
export type RunOptions = {
  /** Live server base URL; omitted = start an in-process server. */
  baseUrl?: string;
  /** Required with baseUrl. */
  adminKey?: string;
  onEvent?: (e: ScenarioEvent) => void;
  /** Run only these scenario ids. */
  only?: string[];
  /** Run these instead of the registry (harness tests). */
  scenarios?: Scenario[];
  /** Per scenario, default 60 s. */
  timeoutMs?: number;
};

const SERVER_LOG_LINE = /^\{"t":\d+,"level":"(info|warn)"/;

/** The in-process server logs JSON lines with console.log; keep them out of the table and the --json stream. */
function muteServerInfoLogs(): () => void {
  const original = console.log;
  console.log = (...args: unknown[]) => {
    if (typeof args[0] === 'string' && SERVER_LOG_LINE.test(args[0])) return;
    original(...args);
  };
  return () => {
    console.log = original;
  };
}

async function withTimeout<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${what} did not finish in ${Math.round(ms / 1000)} s`)), ms);
  });
  try {
    return await Promise.race([p, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export async function runScenarios(opts: RunOptions = {}): Promise<RunSummary> {
  const all = [...(opts.scenarios ?? registered)].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const selected = opts.only?.length ? all.filter((s) => opts.only?.includes(s.id)) : all;
  const emit = (e: ScenarioEvent) => opts.onEvent?.(e);
  const results: ScenarioResult[] = [];
  const live = opts.baseUrl !== undefined;
  if (live && !opts.adminKey) throw new Error('An admin key is needed with --url (--admin-key <key> or ADMIN_KEY)');

  let close: () => Promise<void> = async () => {};
  let unmute = () => {};
  let server: ServerClient;
  try {
    if (live) {
      server = new ServerClient(opts.baseUrl as string, opts.adminKey as string);
    } else {
      // Loaded only here: a live run (the console button on Railway) needs no server code in this process.
      const { startInProcessServer } = await import('@khata/server/in-process');
      const adminKey = randomHex(24);
      unmute = muteServerInfoLogs();
      const srv = await startInProcessServer({ adminKey });
      close = srv.close;
      server = new ServerClient(srv.baseUrl, adminKey);
    }
    await server.health();
  } catch (e) {
    // No server: every selected scenario fails with the reason, so the console table still says why.
    unmute();
    await close();
    const detail = messageOf(e);
    for (const s of selected) {
      emit({ scenarioId: s.id, title: s.title, status: 'fail', detail });
      results.push({ id: s.id, title: s.title, status: 'fail', ms: 0, detail, logs: [] });
    }
    return { passed: 0, failed: results.length, results, target: live ? 'live' : 'in-process' };
  }

  const runId = newRunId();
  try {
    for (const scenario of selected) {
      const logs: string[] = [];
      const base = { scenarioId: scenario.id, title: scenario.title };
      emit({ ...base, status: 'running', detail: 'started' });
      const run = createHarness({
        server,
        runId,
        scenario,
        onLog: (message) => {
          logs.push(message);
          emit({ ...base, status: 'running', detail: message });
        },
      });
      const t0 = Date.now();
      let status: 'pass' | 'fail' = 'pass';
      let detail: string;
      try {
        await withTimeout(scenario.run(run.harness), opts.timeoutMs ?? 60_000, scenario.id);
        const c = run.converged();
        if (!c) throw new Error(`${scenario.id} never called h.assertConverged (every scenario must end with it)`);
        detail = `converged at seq ${c.atSeq}, checksum ${shortSum(c.checksum)}`;
      } catch (e) {
        status = 'fail';
        detail = messageOf(e);
      } finally {
        run.dispose();
      }
      const ms = Date.now() - t0;
      emit({ ...base, status, detail });
      results.push({ id: scenario.id, title: scenario.title, status, ms, detail, logs });
    }
  } finally {
    unmute();
    await close();
  }
  const passed = results.filter((r) => r.status === 'pass').length;
  return { passed, failed: results.length - passed, results, target: live ? 'live' : 'in-process' };
}

// ---------------------------------------------------------------------------------------------
// CLI

type CliArgs = { url?: string; adminKey?: string; json: boolean; only?: string[] };

function parseArgs(argv: string[]): CliArgs {
  const out: CliArgs = { json: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const value = () => {
      const v = argv[++i];
      if (v === undefined || v.startsWith('--')) throw new Error(`${a} needs a value`);
      return v;
    };
    if (a === '--url') out.url = value();
    else if (a === '--admin-key') out.adminKey = value();
    else if (a === '--json') out.json = true;
    else if (a === '--only') out.only = value().split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
    else throw new Error(`Unknown argument ${a}. Use --url <base> --admin-key <key> --json --only S05,S07`);
  }
  if (out.url && !/^https?:\/\/[^\s/]+/.test(out.url)) throw new Error(`--url must look like https://host or http://host:port, got ${out.url}`);
  if (out.url && !out.adminKey) out.adminKey = process.env.ADMIN_KEY || undefined;
  if (out.url && !out.adminKey) throw new Error('--url needs --admin-key <key> (or ADMIN_KEY in the environment)');
  return out;
}

const pad = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 3)}...` : s.padEnd(n));

function printTable(r: RunSummary, where: string): void {
  const w = Math.min(60, Math.max(5, ...r.results.map((x) => x.title.length)));
  const lines = [`${pad('ID', 4)} | ${pad('Title', w)} | Result | ms`, `${'-'.repeat(4)}-+-${'-'.repeat(w)}-+--------+------`];
  for (const x of r.results) lines.push(`${pad(x.id, 4)} | ${pad(x.title, w)} | ${x.status === 'pass' ? 'PASS  ' : 'FAIL  '} | ${x.ms}`);
  for (const x of r.results.filter((y) => y.status === 'fail')) {
    lines.push('', `${x.id} FAILED: ${x.detail}`);
    for (const l of x.logs.slice(-8)) lines.push(`  log: ${l}`);
  }
  lines.push('', `Scenarios: ${r.passed} passed, ${r.failed} failed (${r.results.length} run, ${where})`);
  process.stdout.write(`${lines.join('\n')}\n`);
}

async function main(): Promise<number> {
  let args: CliArgs;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (e) {
    process.stderr.write(`${messageOf(e)}\n`);
    return 2;
  }
  const where = args.url ? `live server ${new URL(args.url).host}` : 'in-process server';
  if (!args.json) process.stdout.write(`Running scenarios against the ${where}...\n`);
  const r = await runScenarios({
    baseUrl: args.url,
    adminKey: args.adminKey,
    only: args.only,
    onEvent: args.json ? (e) => process.stdout.write(`${JSON.stringify(e)}\n`) : undefined,
  });
  if (!args.json) printTable(r, where);
  if (r.results.length === 0 && !args.json) process.stdout.write('No scenario matched.\n');
  return r.failed > 0 ? 1 : 0;
}

const isMain = process.argv[1]?.replace(/\\/g, '/').endsWith('packages/scenarios/src/run.ts');
if (isMain) {
  // Exit only after stdout is flushed: a parent process reading a pipe must get every line.
  const exitAfterFlush = (code: number) => process.stdout.write('', () => process.exit(code));
  main()
    .then(exitAfterFlush)
    .catch((e: unknown) => {
      process.stderr.write(`${messageOf(e)}\n`);
      exitAfterFlush(1);
    });
}
