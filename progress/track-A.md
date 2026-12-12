# Progress: Track A (core, sync, integrity, integration)

Status values: `todo`, `doing`, `done`, `blocked`. Only Track A edits this file (other tracks write to their own).
Set a row to `doing` when you start it and `done` when `npm run task -- done <ID>` succeeded. Write a handoff note at the end of every task.

| ID | Task | Tag | Depends on | Status | Notes |
|---|---|---|---|---|---|
| A0.1 | Repo and tooling (workspaces, hooks, CI, ownership, task script) | CLAUDE | - | done | commit P0.1 |
| A0.2 | Core contracts + lib, fully tested | CLAUDE | A0.1 | done | commit P0.2 |
| A0.3 | Core engine skeleton, golden query + test, dev fixtures | CLAUDE | A0.2 | done | commit P0.3 |
| A0.4 | Server skeleton, golden routes + test, Dockerfile | CLAUDE | A0.2 | done | commit P0.4 |
| A0.5 | Mobile skeleton, routes, stubs, golden kit + screen | CLAUDE | A0.3 | done | commit P0.5; phone check in Expo Go still to do by a human |
| A0.6 | reports, seed, scenarios skeletons | CLAUDE | A0.3 | done | commit P0.6 |
| A0.7 | docs/LIBRARY_NOTES.md | CLAUDE | A0.5 | done | commit P0.7 |
| A0.8 | Publish main, track branches, tag good/a/P0, announce | CLAUDE | A0.1-A0.7 | done | pushed main, track/b, track/c, track/d and tags at 5:30 PM |
| I1 | Integration 1 (5:45 PM) | CLAUDE | A0.8 | todo | |
| A1 | Core fold + conflict detectors + property tests | CLAUDE | A0.2 | done | commits A1 x4; decisions D1-D12 under Questions |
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
| AQ1 | Pure-fold tests, one per scenario row | ANY | A1 | todo | mostly covered by A1: packages/core/src/fold/foldShop.test.ts has one test per 7.3 row |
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
Q (A0.8, 5:20 PM): push access. RESOLVED 5:30 PM: pushed with the alderido46 account.

Decisions (A1, 12 Dec 7:15 PM). Plan 7.2 left these open; no contract in plan 8 changed.
- D1: concurrent(): ops of one device are never concurrent; an op not yet acked (serverSeq null) counts as seq +infinity (the answer every replica gets after the ack).
- D2: dedupe keeps the acked copy of an opId (lowest serverSeq). Callers pass non-rejected ops; an op object carrying `rejected: true` is also dropped (all copies).
- D3: duplicate_payment needs both payments to be ACTIVE root payments (payment.create), not only "not voided", so "Void the second one" always targets an active entry. Walk-in is skipped (cash sales on two counters are normal).
- D4: void of a superseded entry raises void_vs_correct only if it cancels at least one correction below it; every non-voided descendant (also competing losers) becomes conflict_voided.
- D5: correct(T) with T conflict_superseded is treated like superseded (R conflict_superseded, competing_correction with kept = null).
- D6: ledger ops of a customer with no create (walk-in excepted), product ops and sale lines of a product never created, and updates ordered before their create are ignored (the server rejects such ops anyway).
- D7: walk-in is a virtual customer in every ShopState (name "Walk-in / cash", createdHlc 0000000000000-0000-d000000000) and is part of the checksum.
- D8: merge members keep their own balance; the representative holds the group sum. Receivable totals must sum only customers with merged_into_id NULL.
- D9: archived_with_balance uses the balance of the customer's merge group; U = last writer of the archived field.
- D10: stale_adjustment detectedHlc = max(adjustment hlc, first concurrent op hlc); detail keeps the first 10 unseen ops plus a count; balanceNowPaise = the customer's own balance.
- D11: validateOpShape returns INVALID_VALUE when only refine rules fail (sale totals, adjust target, delta 0, merge self), INVALID_SCHEMA otherwise. Correction kind mismatch = UNKNOWN_REFERENCE (as the brief lists). Creating the walk-in id = DUPLICATE_ENTITY_ID.
- D12: oversell has no concurrency condition (as plan 7.2): only the sale line that takes stock from >= 0 to < 0 raises it.

## Handoff notes
(newest first)

### HOTFIX 12 Dec 7:50 PM done
Done: scripts/ci-ownership.mjs: pushes to branches other than main skip commits already on origin/main (branch from GITHUB_REF, locally the current branch); pushes to main are checked as before. Dry run BEFORE=6ffe946 AFTER=origin/track/c GITHUB_REF=refs/heads/track/c -> 1 commit checked, OK (was FAILED on 707d3d0); same range as a push to main still fails on 707d3d0. C6, C8, C9 moved to Track B as B15, B16, B17: ownership.json (screens/{payment,adjust,products}/** from C to B), specs from docs/tracks/track-C.md to track-B.md, rows in both progress files, plan.md 9.1 and 11 (change note). C5 now owns the `allowWalkIn` prop of CustomerPicker. Merge of this commit into track/b, track/c, track/d simulated with git merge-tree: clean.
Not done: nothing.
Next step: A2.
Verify: npm run verify -> verify: OK.
Gotchas: B and C must run `npm run task -- sync` before their next push, or CI still runs the old ci-ownership.mjs from their branch. Moved tasks need B IDs: a `C6:` commit is checked as Track C and rejected.

### A1 12 Dec 7:15 PM done
Done: packages/core/src/fold/{canonical,conflicts,customers,ledger,merges,products,settings,resolutions,checksum,foldShop}.ts, fold/testkit.ts (SimWorld/SimDevice/SimServer: deterministic devices + sequencing server, reusable by A2/A3/A4/A6 tests), validate/validateOp.ts (validateOpForServer, new validateRawOpForServer). Per-aggregate functions for the A3 projector: foldCustomerProfile, foldCustomerLedger, foldMerges + groupBalances, detectDuplicateCustomers, detectArchivedWithBalance, foldProduct + activeSaleLines, foldSettings, foldResolutions / applyResolutions, buildConflictView(record, names, resolution). Not exported from src/index.ts (A3 imports them by path; foldShop, stateChecksum and the validators were already exported).
Tests: foldShop.test.ts (one per plan 7.3 row, 12 tests), canonical, ledger, aggregates, checksum, conflicts (views), validate/validateOp.test.ts, fold.property.test.ts (1,000 seeds x 3 devices x 40 ops, offline windows, lost acks, injected bad ops; convergence, shuffle + duplicate invariance, 4 invariants, per-aggregate = foldShop, concurrent() = ground truth). Mutation check: an off-by-one in concurrent(), a wrong dedupe, a missing sort, a missing conflict_voided are each caught.
Not done: nothing in A1.
Next step: A2 (apps/server/src/sync): processOne = receipt lookup, then `validateRawOpForServer(raw, rt.known, { authDeviceId, maxSeq })`, insert JSON of the PARSED op (result.op), addToKnown. Then A3 projector with the per-aggregate functions above.
Verify: npm run test -w @khata/core -> 131 passed (17 files), ~10 s, property test ~8 s. FOLD_PROPERTY_SEEDS=5000 FOLD_PROPERTY_SEED_START=1001 -> 51 passed in 36 s. npm run verify -> verify: OK (141 passed, 2 skipped, 42 s). foldShop over 5,000 ops: 23 ms on Node, checksum 15 ms (scratch bench).
Gotchas: A2 must store the zod-parsed op, because zod trims names: device and server payloads must be byte-identical or checksums drift. A3 must build ops already trimmed/normalized (run OpSchema before insert), give voids and corrections the entry's own customerId (also after a merge), never archive the merge source (it would raise archived_with_balance), and keep the walk-in row in customers. Property test env: FOLD_PROPERTY_SEEDS, FOLD_PROPERTY_SEED_START (replay a failing seed), FOLD_PROPERTY_STATS=1 (conflict kind counts).

### A0.8 12 Dec 5:35 PM done
Done: main, track/b, track/c, track/d and tags good/a/P0, good/a/P0.1 to P0.9 on GitHub (checked with git ls-remote). P0.9 added the rule: commit and push only with the personal GitHub account registered with the organisers. README.md rewritten to the Phase 0 state (noted in progress/track-D.md).
Not done: phone check in Expo Go; eas init; team chat message (DEV join secret, Expo login).
Next step: I1 at 5:45 PM, then A1 core fold.
Verify: npm run verify -> verify: OK.
Gotchas: the repo git config sets user.name alderido46 and user.email for this clone.

### A0.8 12 Dec 5:20 PM blocked
Done: main has P0.1 to P0.8 locally; track/b, track/c, track/d point at main; tag good/a/P0 on main. Fresh clone + npm ci + npm run verify checked.
Not done: push (403).
Next step: once access works: git push -u origin main && git push origin track/b track/c track/d && git push origin --tags. Then post the team message (repo URL, branch per person, git config khata.track X, DEV shop secret, Expo login).
Verify: npm run verify -> verify: OK.
Gotchas: none new.

### A0.7 12 Dec 5:15 PM done
Done: docs/LIBRARY_NOTES.md: versions table, snippets and pitfalls for expo-router, RN core, vector icons, secure-store, local-auth, crypto, network, haptics, clipboard, expo-sqlite (A only), zod 4, zustand 5, Express 5, node:sqlite, vitest, noble; does-not-exist list; gotchas. APIs checked against installed .d.ts files.
Not done: nothing.
Next step: A0.8 publish (blocked on GitHub push access).
Verify: npm run verify -> verify: OK.
Gotchas: one verify run inside task done failed once and passed on rerun with no change; watch for a flaky test.

### A0.6 12 Dec 5:05 PM done
Done: packages/reports (golden getCreditTotalForDay + summaries.test.ts, testRows.ts with insertCustomerRow/insertEntryRow, D4/D5 types and stubs), packages/seed (schema.ts per D1, empty data/*.json, generate.ts stub, seed-data test that skips on empty data), packages/scenarios (harness/types.ts with the A6 API, empty registry, run.ts stub with runScenarios, registry test).
Not done: bodies belong to D4, D5, D10, D11, A6.
Next step: A0.7 docs/LIBRARY_NOTES.md.
Verify: npm run verify -> verify: OK (63 passed, 2 skipped); npm run scenarios prints 0 registered.
Gotchas: report tests import createTestDb from @khata/core/testing. Root typecheck stays on scripts/typecheck.mjs (same tsc commands as plan 9.4, now all six projects exist).

### A0.5 12 Dec 5:25 PM done (phone check pending)
Done: apps/mobile with pinned SDK 58 deps (exact versions from expo bundledNativeModules), app.json (expo-router, expo-sqlite useSQLCipher, expo-build-properties usesCleartextTraffic), eas.json (preview APK), metro.config.js, tsconfig (@/* paths), all 27 route files + tabs layout + root layout (init gate, onboarding redirect, lock overlay, ErrorBoundary), screen stubs per owner, golden UI kit (Screen, Button, MoneyText, ListRow, toast), golden CustomerListScreen, theme, i18n (t/useT/setLanguage + en/kn/hi 10 keys + check.ts), routes.ts, config.ts, stores, db/open.ts (expo-sqlite sync adapter), data hooks + readDb + useQuery, domain (writes bound to engine; register/wipe stubs), sync/transport.ts (golden checkServerHealth), sync/engine.ts + judge.ts stubs (insertDevFixtures works), security pin/biometric stubs (C2 signatures). SetupScreen stub has a "Skip setup (dev)" button.
Not done: running it on a phone in Expo Go (needs a human with a phone); eas init (needs the team Expo account); packages/reports|seed|scenarios have package.json only (A0.6).
Next step: A0.6 then A0.7. Human: npm run dev:app, scan QR in Expo Go SDK 58, Skip setup, More > Judge panel > Insert dev fixtures, Customers tab shows 5 customers.
Verify: npm run verify -> verify: OK; npx expo export --platform android bundles (3.9 MB hbc).
Gotchas: LIB GOTCHA: RN 0.88 has no StyleSheet.absoluteFillObject (use position absolute + 0 insets). LIB GOTCHA: eslint no-restricted-imports patterns are gitignore-style, so a bare "@/sync" pattern blocks "!@/sync/judge" re-inclusion. LIB GOTCHA: eslint-plugin-react-hooks wants a literal deps array (useQuery keys deps by JSON.stringify). import/no-unresolved is off for TS (tsc checks it). Tab icon color is ColorValue, not string.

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
