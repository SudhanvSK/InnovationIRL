# Progress: Track A (core, sync, integrity, integration)

Status values: `todo`, `doing`, `done`, `blocked`. Only Track A edits this file (other tracks write to their own).
Set a row to `doing` when you start it and `done` when `npm run task -- done <ID>` succeeded. Write a handoff note at the end of every task.

| ID | Task | Tag | Depends on | Status | Notes |
|---|---|---|---|---|---|
| A0.1 | Repo and tooling (workspaces, hooks, CI, ownership, task script) | CLAUDE | - | done | commit P0.1 |
| A0.2 | Core contracts + lib, fully tested | CLAUDE | A0.1 | done | commit P0.2 |
| A0.3 | Core engine skeleton, golden query + test, dev fixtures | CLAUDE | A0.2 | done | commit P0.3 |
| A0.4 | Server skeleton, golden routes + test, Dockerfile | CLAUDE | A0.2 | done | commit P0.4 |
| A0.5 | Mobile skeleton, routes, stubs, golden kit + screen | CLAUDE | A0.3 | todo | |
| A0.6 | reports, seed, scenarios skeletons | CLAUDE | A0.3 | todo | |
| A0.7 | docs/LIBRARY_NOTES.md | CLAUDE | A0.5 | todo | |
| A0.8 | Publish main, track branches, tag good/a/P0, announce | CLAUDE | A0.1-A0.7 | todo | |
| I1 | Integration 1 (5:45 PM) | CLAUDE | A0.8 | todo | |
| A1 | Core fold + conflict detectors + property tests | CLAUDE | A0.2 | todo | |
| A2 | Server sync: push, pull, shopState | CLAUDE | A1 | todo | |
| A3 | Local engine: commands, projector, queries, integrity | CLAUDE | A1 | todo | |
| I2 | Integration 2 (11:30 PM) | CLAUDE | A2, A3 | todo | |
| A4 | Sync client + 2-device e2e test | CLAUDE | A2, A3 | todo | |
| A5 | App wiring: DB, domain, hooks, SyncEngine, judge API | CLAUDE | A3, A4 | todo | |
| A6 | Scenario harness, S05 + S07, runner | CLAUDE | A4 | todo | |
| I3 | Integration 3 (2:30 AM), two-phone e2e | CLAUDE | A5 | todo | |
| A9 | Performance: 5,000 seed ops under 15 s | CLAUDE | A5, D10 | todo | |
| A8 | Release APK troubleshooting | CLAUDE | B8 | todo | as needed |
| I4 | Integration 4 (5:00 AM), demo on APK | CLAUDE | all | todo | |
| I5 | Integration 5 (8:45 AM), feature freeze | CLAUDE | all | todo | |
| I6 | Integration 6 (11:00 AM), tag `release` | CLAUDE | all | todo | |
| AQ1 | Pure-fold tests, one per scenario row | ANY | A1 | todo | |
| AQ2 | Manual two-phone run of TEST_CASES.md | ANY | I3 | todo | |
| AQ3 | LIBRARY_NOTES gotchas from all progress files | ANY | - | todo | |
| AQ4 | Measurements (below) | ANY | A5 | todo | |

## Claude usage log
| Burst | Started | Window ends | Tasks | Reset used? |
|---|---|---|---|---|
| 1 | 4:30 PM | | Planning docs, Phase 0 | |
Reset #1: unused. Reset #2: reserved for 3:00 AM to 11:00 AM integration and debugging.

## Measurements (AQ4)
| What | Value | When |
|---|---|---|
| `npm run verify` time | | |
| APK size | | |
| Cold start (APK, offline) | | |
| Credit sale, regular customer (stopwatch) | | |
| Seed pull + project on phone | | |

## Bugs (AQ2 and integrations)
Format: `BUG: <case or task id> <what happened> -> <owner track>`

## Questions
(none yet)

## Handoff notes
(newest first)

### A0.4 12 Dec 5:05 PM done
Done: apps/server: config.ts, db/db.ts (golden node:sqlite wrapper), db/schema.ts (plan 5.2 + server_epoch), auth.ts (golden requireDevice), routes/health.ts + routes/devices.ts (golden; register = 501), stub routers state/console/admin/simulate (501), events.ts (in-memory bus), sync/{routes,push,pull,shopState}.ts stubs with the A2 signatures, public/console.html placeholder, Dockerfile (B3 version), scripts/shop.ts stub, test/devices.test.ts (golden).
Not done: push/pull/shopState bodies (A2); Track B routes.
Next step: A0.5 mobile skeleton.
Verify: npm run verify -> verify: OK (58 tests); npm run dev:server serves /health.
Gotchas: scripts use tsx --disable-warning=ExperimentalWarning and --env-file-if-exists=.env (works with tsx 4.23 on Node 22.14). Sync routes live in apps/server/src/sync/routes.ts (Track A) and return 501 until A2.

### A0.3 12 Dec 4:55 PM done
Done: packages/core/src/local (sqlDb, schema = plan 5.1 DDL + migrateDevice, engine.ts LocalEngine interface + createLocalEngine with real meta/clock, real read queries, write stubs returning INTERNAL Not implemented yet (A3)), golden queries.ts listCustomers + queries.test.ts, devFixtures.ts; fold/{types,canonical,foldShop,checksum}, validate/validateOp.ts (validateOpShape and addToKnown done), sync/{builders (done), client (stub)}; testing/index.ts (node:sqlite SqlDb, createTestDb, seededRandom, seededRandomBytes, fakeClock).
Not done: fold bodies (A1), validateOpForServer (A1), engine writes/applyRemote/integrity (A3), runSyncCycle (A4).
Next step: A0.4 server skeleton.
Verify: npm run verify -> verify: OK (53 tests).
Gotchas: LIB GOTCHA: node:sqlite prints an ExperimentalWarning on Node 22; harmless. A VS Code extension creates .github/modernize/ locally: ignored in .gitignore and eslint.

### A0.2 12 Dec 4:45 PM done
Done: packages/core model (primitives, ops, api, events, views, errors, inputs: plan 8.1-8.5) and lib (money, qty, hlc, ids, time, hash, text) with tests; golden test src/lib/money.test.ts.
Not done: nothing for A0.2.
Next step: A0.3 engine skeleton.
Verify: npm run test -w @khata/core -> 44 passed; npm run verify -> verify: OK.
Gotchas: LIB GOTCHA: zod 4 refined object schemas cannot be .extend()ed, so the sale-total refine is applied on the final payload schemas in ops.ts, not on SaleBody. vitest projects are named after package.json names.

### A0.1 12 Dec 4:50 PM done
Done: root package.json (workspaces, scripts, pinned dev deps), tsconfig.base.json, eslint.config.mjs (expo flat + import boundaries), vitest.config.ts, ownership.json, scripts/{task,check-commit,ci-ownership,typecheck}.mjs + scripts/lib/{glob,rules}.mjs, .githooks/commit-msg, .github/workflows/ci.yml, .gitignore, .gitattributes, .nvmrc, .env.example. Paths in docs changed from C:\ks to <drive>:\hackignite. No-AI-attribution rule added to AGENTS.md/CLAUDE.md/SETUP.md and enforced by the hook and CI.
Not done: nothing for A0.1.
Next step: A0.2 packages/core contracts and lib.
Verify: npm run verify -> verify: OK. Hook test: track C committing packages/core/src/index.ts as C1 is rejected; a Co-Authored-By line is rejected.
Gotchas: LIB GOTCHA: npm 10.9.2 crashes (`Cannot read properties of null (reading edgesOut)`) building the tree for vitest 4 optional peers. Track A generates the lockfile with `npx npm@11 install`; `npm ci` on npm 10.9.2 works fine from that lockfile. Typecheck runs via scripts/typecheck.mjs, which skips projects that do not exist yet (same tsc commands as plan 9.4). vitest.config.ts skips missing project folders. Commit IDs for Phase 0 are P0.1 to P0.8 (A0.x does not match the hook regex).
