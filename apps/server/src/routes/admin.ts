// Admin routes: POST /admin/shops (B2), revoke (B7), scenario runner (B12).
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { resolve } from 'node:path';
import { Router } from 'express';
import { z } from 'zod';
import { apiError, uuidv7 } from '@khata/core';
import { hashSecret, requireAdmin } from '../auth';
import type { Config } from '../config';
import type { ServerDb } from '../db/db';
import { publish } from '../events';
import { log } from '../log';

const CreateShopBody = z.object({
  code: z.string().regex(/^[A-Z0-9-]{3,20}$/),
  name: z.string().trim().min(1).max(60),
  joinSecret: z.string().min(4).max(64),
  allowSimulation: z.boolean().optional(),
});

const RunScenariosBody = z
  .object({
    only: z.array(z.string().regex(/^S(0[1-9]|10)$/)).min(1).max(10).optional(),
  })
  .optional();

const RunnerEventLine = z.object({
  scenarioId: z.string().min(1),
  title: z.string(),
  status: z.enum(['running', 'pass', 'fail']),
  detail: z.string(),
});

type DeviceRow = { id: string; shop_id: string; name: string };

function findRepoRoot(startDir: string): string {
  let dir = startDir;
  for (let i = 0; i < 6; i++) {
    if (existsSync(resolve(dir, 'packages/scenarios/src/run.ts'))) return dir;
    const parent = resolve(dir, '..');
    if (parent === dir) break;
    dir = parent;
  }
  return resolve(startDir, '../../../..');
}

export function adminRouter(db: ServerDb, config: Config): Router {
  const r = Router();
  const adminGuard = requireAdmin(config);
  let activeScenarioRun: ChildProcess | null = null;

  r.post('/admin/shops', adminGuard, (req, res) => {
    const parsed = CreateShopBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(apiError('BAD_REQUEST', z.prettifyError(parsed.error)));
      return;
    }
    const { code, name, joinSecret, allowSimulation } = parsed.data;
    const existing = db.get<{ id: string }>('SELECT id FROM shops WHERE code = ?', [code]);
    if (existing) {
      res.status(400).json(apiError('BAD_REQUEST', 'code exists'));
      return;
    }
    const now = Date.now();
    const id = uuidv7(now);
    const joinSecretHash = hashSecret(joinSecret);
    db.run('INSERT INTO shops (id, code, name, join_secret_hash, allow_simulation, created_at) VALUES (?, ?, ?, ?, ?, ?)', [
      id,
      code,
      name,
      joinSecretHash,
      allowSimulation === false ? 0 : 1,
      now,
    ]);
    log.info('shop_created', { shopId: id, code });
    res.status(201).json({ id, code, name });
  });

  r.post('/admin/devices/:id/revoke', adminGuard, (req, res) => {
    const dev = db.get<DeviceRow>('SELECT id, shop_id, name FROM devices WHERE id = ?', [req.params.id]);
    if (!dev) {
      res.status(404).json(apiError('NOT_FOUND', 'Device not found'));
      return;
    }
    const now = Date.now();
    db.run('UPDATE devices SET revoked_at = ? WHERE id = ?', [now, dev.id]);
    publish({ kind: 'device', shopId: dev.shop_id, deviceId: dev.id, deviceName: dev.name, event: 'revoked', at: now });
    log.info('device_revoked', { shopId: dev.shop_id, deviceId: dev.id });
    res.json({ ok: true, id: dev.id, revokedAt: now });
  });

  r.post('/admin/scenarios/run', adminGuard, (req, res) => {
    const parsed = RunScenariosBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(apiError('BAD_REQUEST', z.prettifyError(parsed.error)));
      return;
    }
    if (activeScenarioRun !== null) {
      res.status(409).json(apiError('BAD_REQUEST', 'already running'));
      return;
    }

    const runId = uuidv7(Date.now());
    const repoRoot = findRepoRoot(__dirname);
    const port = req.socket?.localPort || config.port;
    const targetUrl = `http://127.0.0.1:${port}`;
    const only = parsed.data?.only;
    const scriptArgs = [
      'packages/scenarios/src/run.ts',
      '--url',
      targetUrl,
      '--admin-key',
      config.adminKey,
      '--json',
      ...(only ? ['--only', only.join(',')] : []),
    ];

    const tsxCli = resolve(repoRoot, 'node_modules/tsx/dist/cli.mjs');
    const child = existsSync(tsxCli)
      ? spawn(process.execPath, [tsxCli, ...scriptArgs], {
          cwd: repoRoot,
          env: process.env,
          stdio: ['ignore', 'pipe', 'pipe'],
        })
      : spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['tsx', ...scriptArgs], {
          cwd: repoRoot,
          env: process.env,
          shell: process.platform === 'win32',
          stdio: ['ignore', 'pipe', 'pipe'],
        });

    activeScenarioRun = child;
    let sawEvent = false;
    const stderrChunks: string[] = [];
    const rl = child.stdout ? createInterface({ input: child.stdout }) : null;

    rl?.on('line', (line) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      try {
        const raw = JSON.parse(trimmed) as unknown;
        const ev = RunnerEventLine.safeParse(raw);
        if (!ev.success) return;
        sawEvent = true;
        publish({
          kind: 'scenario',
          runId,
          scenarioId: ev.data.scenarioId,
          title: ev.data.title,
          status: ev.data.status,
          detail: ev.data.detail,
          at: Date.now(),
        });
      } catch {
        // Ignore lines that are not valid JSON
      }
    });

    child.stderr?.on('data', (chunk: Buffer) => {
      if (stderrChunks.length < 10) stderrChunks.push(chunk.toString('utf8'));
    });

    const cleanup = () => {
      if (activeScenarioRun === child) activeScenarioRun = null;
      rl?.close();
    };

    child.on('error', (err) => {
      cleanup();
      log.error('scenario_runner_spawn_error', { runId, err: String(err) });
      if (!sawEvent) {
        publish({
          kind: 'scenario',
          runId,
          scenarioId: 'RUNNER',
          title: 'Scenario runner',
          status: 'fail',
          detail: 'Failed to start scenario runner',
          at: Date.now(),
        });
      }
    });

    child.on('close', (code) => {
      cleanup();
      log.info('scenario_runner_finished', { runId, code: code ?? -1 });
      if (code !== 0 && !sawEvent) {
        const detail = stderrChunks.join('').trim().slice(0, 200) || `Scenario runner exited with code ${code ?? -1}`;
        publish({
          kind: 'scenario',
          runId,
          scenarioId: 'RUNNER',
          title: 'Scenario runner',
          status: 'fail',
          detail,
          at: Date.now(),
        });
      }
    });

    log.info('scenario_runner_started', { runId, only: only ? only.join(',') : 'all' });
    res.status(202).json({ runId });
  });
  return r;
}
