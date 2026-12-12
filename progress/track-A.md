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
| I1 | Integration 1 (5:45 PM) | CLAUDE | A0.8 | done | marked done 13 Dec |
| A1 | Core fold + conflict detectors + property tests | CLAUDE | A0.2 | done | commits A1 x4; decisions D1-D12 under Questions |
| A2 | Server sync: push, pull, shopState | CLAUDE | A1 | done | decisions D13-D22 under Questions; B5, B7 unblocked |
| A3 | Local engine: commands, projector, queries, integrity | CLAUDE | A1 | done | decisions D23-D36 under Questions; no plan 8 contract changed; A4 unblocked |
| I2 | Integration 2 (11:30 PM) | CLAUDE | A2, A3 | done | tags int/I2a, int/I2b; early round I2a done 12 Dec 10:35 PM: C0-C2, B1, B2, B4, B9-B11, B14, D0-D5, D8, D12 |
| A4 | Sync client + 2-device e2e test | CLAUDE | A2, A3 | done | decisions D37-D48 under Questions; additive API only, no plan 8 contract changed; A5, A6 unblocked |
| A5 | App wiring: DB, domain, hooks, SyncEngine, judge API | CLAUDE | A3, A4 | done | decisions D49-D62 under Questions; no plan 8 contract changed; phone check by a human (steps in handoff); A9, I3 unblocked |
| A6 | Scenario harness, S05 + S07, runner | CLAUDE | A4 | done | decisions D63-D71 under Questions; additive harness API only, no plan 8 contract changed; D11, B12 unblocked |
| I3 | Integration 3 (2:30 AM), two-phone e2e | CLAUDE | A5 | done | tags int/I3b, int/I3c; merges: track/b 312ac7f (int/I3b), track/c 427ea44, track/d 835f20a (int/I3c); 10/10 scenarios pass in-process; marked done 13 Dec |
| A9 | Performance: 5,000 seed ops under 15 s | CLAUDE | A5, D10 | todo | |
| A8 | Release APK troubleshooting | CLAUDE | B8 | todo | as needed |
| I4 | Integration 4 (5:00 AM), demo on APK | CLAUDE | all | doing | started 13 Dec; final APK build moved to right after I4 |
| I5 | Integration 5 (7:00 AM), feature freeze, final APK build | CLAUDE | all | todo | moved from 8:45 AM (plan 12, 13 Dec) |
| I6 | Integration 6: tag `release` after the final APK is verified | CLAUDE | all | todo | on the commit the verified APK was built from |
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
| `npm run verify` time | 63 s | 13 Dec, A5 |
| Server: processOps 3,000 ops in chunks of 200, file DB on Windows (one fsync per op transaction) | 7.5 s | 12 Dec, A2 |
| Server: pull 3,000 ops in pages of 1,000 | 43 ms | 12 Dec, A2 |
| Local engine (node:sqlite): pull + project 4,885 ops in pages of 500 | 1.2 s | 12 Dec, A3 |
| Local engine (node:sqlite), about 5,000 ops on the phone: walk-in sale / credit sale / payment | 2.1 / 0.4 / 0.3 ms | 12 Dec, A3 |
| Local engine (node:sqlite): integrity() over 4,885 ops | 97 ms | 12 Dec, A3 |
| APK size | | |
| Cold start (APK, offline) | | |
| Credit sale, regular customer (stopwatch) | | |
| Seed pull + project on phone | | |

## Bugs (AQ2 and integrations)
Format: `BUG: <case or task id> <what happened> -> <owner track>`
BUG: A6 createApp sets no `trust proxy`: behind Railway's proxy req.ip is the proxy's address, so every phone of every shop shares the per-IP register limit (10 per 10 minutes) -> B (noted in progress/track-B.md, not changed by A). FIXED 13 Dec by A: HOTFIX 8acfbd5.
Demo-path review (plan 15 vs main at a640060, code read, not run on a phone; 13 Dec 3:30 AM). Every step has a real screen and domain call; no stubs. Gaps:
BUG: demo 5:40 console "Run scenarios" button is B12, still todo; D11 is on main now (int/I3c). Railway must also run current main (admin key skips the register limit, trust proxy) -> B
BUG: demo 3:20 Phone B shows the resolution only after its next pull (30 s poll); DEMO_SCRIPT.md step 6 should say "tap Sync now on Phone B" -> D
BUG: demo 3:20 Ramesh is no longer at Rs 800 after the 0:20 credit sale, so "Make it Rs 1,000 (saw Rs 800)" will show other numbers; DEMO_SCRIPT.md step 1 is muddled: say "set his balance to what you see + Rs 200" -> D
BUG: demo 5:40 closing line says "HTTPS enforced": the app allows http on LAN addresses (fallback 2, usesCleartextTraffic true); say "HTTPS to Railway, http only on the LAN fallback" -> D
Note: conflict titles and action labels come from core in English (also in Kannada mode); fine for an English demo.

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

Decisions (A2, 12 Dec 8:00 PM). No contract in plan 8 changed. handlePull's query values widened from string to unknown (Express may pass arrays; strings still compile).
- D13: shop runtime = one per (db object, shop) in a WeakMap, built lazily from `ops` and caught up from the table on every call and inside every op transaction, so ops written by another process (seed script) are seen without a restart. After an unexpected push error the shop's runtime is dropped and rebuilt on the next call.
- D14: batch replay = same (shop, batchId), same device and same hash of `ops` (sentAt may change on a retry): the stored response with replayed true and a fresh serverTime (the phone derives its clock offset from it). Same batchId with another body or device: processed op by op, `batch_hash_mismatch` logged, the first batch row is kept (INSERT OR IGNORE).
- D15: receipts are keyed by opId only (plan 5.2 key). An op without a usable opId (not a string, or over 100 chars) is rejected INVALID_SCHEMA with no receipt and result opId ''.
- D16: envelope deviceId different from the token's device = 400 BAD_REQUEST (the per-op check WRONG_DEVICE still covers ops inside a valid envelope).
- D17: handlePush answers the 500 itself (INTERNAL) and keeps the committed ops; no batch row is stored for a failed request, so the retry (same batchId) is processed op by op: duplicates, then the rest applied.
- D18: processOps publishes the op events and, if anything was applied, conflict events for conflict ids that are new and a checksum event; handlePush adds the batch event. So Track B's simulate (B7) shows on the console with no extra code. Summaries carry amounts, counts, methods and field names only (no names, phones, notes, reasons). A clock_skew event is published when |sentAt - server time| > 5 min.
- D19: pull caps limit at 1000 instead of rejecting it; malformed after/limit (not digits, negative, arrays, limit 0) = 400. The pull devices list includes revoked devices (their ops still need a name), unlike GET /v1/devices. The last page's checksum is the fold cache at the shop's max seq.
- D20: StateSummary counts: customers excludes walk-in and merged-away customers (archived included); entries counts every entry version; openConflicts = conflicts without a resolution; duplicatesSeen = sum(seen_count - 1); rejected = rejected receipts.
- D21: `PRAGMA busy_timeout = 5000` in migrateServer (connection setting, DDL unchanged): node:sqlite defaults to 0, so the seed script or shop CLI writing at the same time made pushes fail with "database is locked".
- D22: sync_events rows: batch, batch_replay, batch_hash_mismatch, op_rejected, push_error (none for pulls, which run every 30 s per phone). Durability kept at SQLite defaults (synchronous FULL); see the 7.5 s measurement if A9 needs speed.

Decisions (A3, 12 Dec 11:25 PM). No contract in plan 8 changed (LocalEngine, LocalCommands, LocalQueries, inputs and views as written).
- D23: the projector writes a customer's ledger as a diff (insert new entries, update changed statuses, delete vanished ones) instead of delete + rewrite; touched products come from the active sale-line keys before and after. Same rows as foldShop, fewer writes.
- D24: fast path for a local command that only adds sales and payments (projectLocalAppend): exact, because such ops sort after every op on the phone and are concurrent with none (checked per customer and product with the HLC indexes and the pull cursor); any failed check falls back to the full refold. A tap no longer costs more as history grows (walk-in sale 22 ms -> 2 ms at about 5,000 ops in node).
- D25: an ack (pending -> acked) refolds nothing unless an op of another device on this phone has a server seq above the acked op's knownSeq: a seq changes the fold only through concurrency (and the "acked adjustment" check, which then finds nothing unseen). Push of 5,000 ops: 2.3 s -> 0.24 s.
- D26: walk-in sale = sale.create + payment.create (same wall time, adjacent HLCs). Voiding either one voids its pair (same device, same wall time, amount negated). Correcting a walk-in sale also corrects the paired payment when the total changes; correcting a walk-in payment alone is NOT_ALLOWED; paying or adjusting walk-in is NOT_ALLOWED.
- D27: dashboard: creditSales = non-walk-in sales of the day, cashSales = walk-in sales, collected = non-walk-in payments, receivable = net SUM(balance) over customers with merged_into_id NULL except walk-in (equals Track D's "due at end of day"). isLow = stock <= low-stock level. totalCredit/totalPaid count adjustments by sign. lastActivityAt = latest entry wall time.
- D28: history rows for "Conflict found" and "Rejected by server" have op_id NULL, this phone's device and a fresh HLC tick; remote ops get one row each (the unique op_id index stops repeats).
- D29: adjustBalance expectedBalance = the displayed balance (group sum for a merge representative). updateProduct ignores openingStockMilli (use adjustStock). resolveConflict on a resolved conflict = NOT_ALLOWED; apply_alternative on oversell = VALIDATION (there is no alternative; accept or dismiss).
- D30: after apply_alternative, a conflict whose cause is gone (second payment voided, customers merged, customer unarchived) is no longer detected by the fold, so q.conflict(id) returns null instead of a resolved view. UI tracks: after resolving, go back to the list; do not reload the conflict.
- D31: the engine writes its own device row and the walk-in row when created. local_seq = MAX(local_seq) + 1 (meta local_seq_next is not used).
- D32: each command runs in its own db.tx. Inside an outer db.tx the command joins it, so a command that fails after writing would not roll back: do not wrap commands in your own transaction.
- D33: devFixtures go through the commands (8 products, 5 customers, 10 entries), so they are real ops that sync; Sunflower Oil opening stock 5,000 so the fixtures raise no oversell. Phones that inserted the old projection-only fixture rows: Judge > Rebuild clears them (they have no ops).
- D34: the node test adapter caches prepared statements by SQL text (all core SQL is constant strings). The expo adapter (apps/mobile/src/db/open.ts) still prepares on every call: A9 should cache prepareSync statements the same way (executeSync, then getAllSync or getFirstSync; finalizeSync on close), per the expo-sqlite docs via Context7. Not tested on a phone.
- D35: getCustomerStatement for a merge representative shows its merged duplicates' entries and the group balance; for any other customer only its own entries. No other customer's data appears.
- D36: testkit.ts (MemoryServer with the real server validator, pushAll, pullAll, syncEveryone) is test support for A4 and A6, not exported from the package index.

Decisions (A4, 12 Dec 11:55 PM). No contract in plan 8 changed; every API change below is additive.
- D37: sync.e2e.test.ts lives in apps/server/src/sync/ (Track A path), not packages/core/src/sync: core must not import the server (the server depends on core). Client guards and transports have unit tests in packages/core/src/sync/client.test.ts (MemoryServer, fake fetch).
- D38: additions: LocalEngine.logEvent(e) (history row with a fresh HLC tick); SyncCycleResult gains applied, localChecksum, checksumAtSeq, clockOffsetMs, newConflictIds, error (SyncErrorKind); SyncCycleOptions gains batchSize, pageSize; new exports TransportError, SyncErrorKind, SyncChaos, replayLastBatch, ReplayResult, ReplayMode, createFetchTransport, chaosTransport (packages/core/src/sync/transport.ts).
- D39: opts.now is the DEVICE clock (Date.now() + simulated skew), not corrected: sentAt and RTT use it. offset = serverTime - (sentAt + rtt/2) from the shortest round trip of the cycle, written to meta.clock_offset_ms and returned as clockOffsetMs. A5: engine now = Date.now() + skew + offset (offset kept in memory, updated from the result).
- D40: chaos is a mutable object: the cycle sets chaos.dropNextAck = false once used. The hook fires after the push answer arrives and before anything is committed (no offset sample either).
- D41: epoch: the first server answer sets meta.server_epoch if empty (A5 should store RegisterResponse.serverEpoch at registration). Any push or pull answer with another epoch stops the cycle: epochChanged true, no results marked, cursor unchanged, no history row; it stays stopped on every later cycle. The push that discovers it was applied by the server if the token still works; after "Reset this device" those ops come back with the pull. A truly recreated server answers 401 first: error 'unauthorized', message "... reset this device".
- D42: runSyncCycle and replayLastBatch never throw. Error kinds: offline (nothing sent, no history row), busy (single flight per engine, also covers replay), timeout, network, unauthorized (401 or no token), forbidden (403, revoked), rate_limited, bad_request, server (5xx), bad_response, ack_lost, epoch_changed, internal. Suggested A5 policy: back off on all but offline and busy; stop on unauthorized, forbidden, epoch_changed.
- D43: guards: push results must answer the batch op for op (same batchId, same length, same opIds in order) or nothing is marked; a pull page must continue the log (seqs in (after, nextAfter], nextAfter >= after, no empty page with hasMore) or the cycle stops with the cursor unchanged. Loop guards: 1,000 batches, 10,000 pages.
- D44: sync history rows: sync.push only when something was sent ("Sent 12 changes: 10 saved, 1 already on server, 1 rejected"), sync.pull only when new ops arrived ("Received 5 changes from Counter B"), sync.verified only when the cycle moved data, sync.checksum_mismatch every time, sync.error for failures except offline, sync.replay. A quiet 30 s cycle writes nothing. No customer data in any row. Per-op "Rejected by server" rows still come from markPushResults (A3).
- D45: checksum compared only when the outbox is empty and cursor == checksum.atSeq; otherwise checksumMatch null ("Not verified yet"). The local checksum is computed only then.
- D46: replayLastBatch(engine, transport, mode, opts): same_batch resends the stored request (same batchId, fresh sentAt) and gets the stored answer (replayed true, original statuses); new_batch uses a new batchId and gets duplicates. Results are committed (heals a lost ack). A replay does not change meta.last_batch_json. Nothing stored yet = error bad_request "Nothing to replay yet".
- D47: chaosTransport: while flaky(), roll < rate/2 fails before sending, roll < rate fails after the server answered (lost answer), else passes; rate default 0.5 (plan 6.5).
- D48: a pull page with no ops and no cursor move skips applyRemote (no write transaction every 30 s).

Decisions (A5, 13 Dec 1:00 AM). No plan 8 contract changed (8.5 domain, 8.6 hooks, 8.7 judge as written). Internal A-only signatures: openDeviceDb(name, keyHex), refreshSyncInfo() returns the pending count.
- D49: expo adapter caches prepared statements by SQL text (cap 300, oldest finalized); get() calls resetSync() after getFirstSync() so no cursor stays open; close() finalizes all. Resolves D34. Node smoke run: 63 prepares for 1,050 executes.
- D50: journal_mode WAL after the key; synchronous left at FULL (ledger writes stay durable on power loss).
- D51: open order: PRAGMA cipher_version (a row only with SQLCipher, per expo docs), PRAGMA key "x'<64 hex>'" only when SQLCipher is present, then a first read that fails on a wrong key. A SecureStore read error is not treated as "no key" (a new key would lock the old data away). Any open failure shows the init error screen with "Try again" and "Reset this device".
- D52: Force offline is persisted (meta 'app.force_offline', raw SQL, not a core MetaKey) so a restart stays offline; Flaky, Drop next ack and clock skew are in memory.
- D53: offline = Force offline or expo-network isConnected false. isInternetReachable false does not block sending (venue Wi-Fi false negatives) but shows a network or timeout failure as 'offline' instead of 'error'.
- D54: backoff 2-60 s +/- 20% after failures except offline and busy, with an automatic retry; unauthorized, forbidden and epoch_changed stop automatic sync until a manual sync, a registration or a reset; manual "Sync now" ignores backoff; after epoch_changed it answers at once without contacting the server. Network back, Flaky off and Force offline off reset the backoff.
- D55: SyncInfo.status 'syncing' only for a manual sync, a cycle with pending ops or the first cycle after start or registration (the quiet 30 s poll keeps the current status, no flicker). 'verified' needs the last compared checksum to match and no pending ops; 'mismatch' stays until a match. localChecksum comes only from compared cycles (never computed for display).
- D56: registerDevice validates the URL like setServerUrl (https anywhere, http only on 192.168/10/172.16-31), uppercases the shop code, trims the secret; stores the token in ks.token and shop, server epoch, clock offset (from serverTime) in meta; refuses NOT_ALLOWED when the phone holds ops and the shop or server epoch differs (they would be pushed into the wrong shop); with no ops it resets the cursor.
- D57: a device name change (registration, completeOnboarding) makes a new engine over the same DB, because engine.deviceName is fixed per engine (own device row, names in pulled lists).
- D58: "Reset this device" (Judge reset, Settings wipe, init error screen): stop sync, wait for the running cycle, close and delete khata.db (+ wal/shm), delete ks.dbkey, ks.token and Track C's ks.pin, ks.pin.fail, ks.bio, then init again: new device id, new key, setup screen. Data already on the server stays.
- D59: auto-lock after more than 60 s in the background, only when onboarded and a PIN exists (checked on every background). Release builds (APK, !__DEV__) also open locked after a cold start; Expo Go reloads do not.
- D60: security events go through engine.logEvent (origin 'system', fresh HLC); pin_set and pin_changed also update getPrivacyInfo().pinSet.
- D61: simulateOtherCounter bypasses Force offline (plan 8.7) and asks for a pull 300 ms later; fetchServerSummary returns null when offline or not registered. Track B's Judge screen showed "Not implemented yet" for null: HOTFIX commit c8bfaa1 (new key judge.serverUnavailable), noted in progress/track-B.md.
- D62: insertDevFixtures uses the corrected clock and counts as a local write (pending count, sync in 1.5 s).

Decisions (A6, 13 Dec 2:05 AM). No plan 8 contract changed; the harness API in docs/tracks/track-A.md only gained methods.
- D63: the harness talks to the server over HTTP only, in both modes. In-process = the real createApp on an in-memory DB at 127.0.0.1:<free port>, from the new apps/server/src/sync/inProcessServer.ts, exported as '@khata/server/in-process' (new "exports" entry in apps/server/package.json; no dependency change). run.ts imports it dynamically, only without --url, so a live run (the console button) loads no server code.
- D64: one server per run, one shop per scenario: code SCN-<6 char run id>-<scenario id>, random 32-hex join secret (never printed), made on the first newDevice. DEV and DEMO are refused in code. No delete route: SCN- shops pile up on a live server (B told: console list can hide them).
- D65: a run registers about 25 devices from one IP, over the server's register limit (10 per 10 minutes per IP). devices.ts now skips the limit for a request with the right x-admin-key (app.ts passes config); the runner sends it. Announced in progress/track-B.md. An older server answers 429 and the runner says "deploy main first".
- D66: additive API: SimDevice.setFlaky(on) (chaos rolls seeded by scenario id + device index, repeatable), SimDevice.exportOps(); runScenarios takes only, scenarios, timeoutMs and returns { passed, failed, results, target } (the old { passed, failed } still there). ScenarioEvent unchanged. helpers.ts: must(result, what), openConflicts(d, kind), ScenarioFailure: Track D's util.ts (D11) can re-export these instead of copying them.
- D67: assertConverged checks per device: nothing pending, cursor = the shop's max seq from GET /v1/state/summary, checksum = the server's, zero integrity mismatches; it logs "Converged ..." as a running event. A scenario that never calls assertConverged fails. syncAll refuses offline or flaky devices and needs every cycle to end with error null (rejected ops are fine).
- D68: server seqs are global across shops (ops.server_seq AUTOINCREMENT), so a shop's seqs have gaps on a busy live server: scenarios compare counts.ops, never seq arithmetic (S07 does this).
- D69: device clock = Date.now() + skew; engine now = device clock + the offset learned at each sync (as A5). pushRaw goes straight to the server (ignores offline, flaky, dropNextAck) and throws if the request fails; replayLastBatch throws unless ok.
- D70: CLI flags --url, --admin-key (or ADMIN_KEY in the environment, used only with --url), --json, --only S05,S07; exit 0 all pass, 1 any fail, 2 bad arguments; 60 s timeout per scenario. No server reachable: every selected scenario gets a fail event with the reason. In-process runs drop the server's info/warn JSON log lines from console.log (error lines kept), so the table and the --json stream stay clean. The process exits only after stdout is flushed (pipe readers get every line).
- D71: run.ts never prints the admin key or join secrets; scenario log lines go to the console as events, so they carry no real names or phones (scenario data is synthetic anyway).

## Handoff notes
(newest first)

### I5 13 Dec 5:05 AM half done (automated part of the final test run)
Done: docs/TEST_RUN_A.md: every TEST_CASES.md case and demo step that runs without a phone, run on the live server with throwaway SCN-* and QA-* shops (never DEV or DEMO). 35 PASS, 0 FAIL, 7 NEEDS PHONE; extra checks 9 PASS, 1 FAIL (malformed JSON got 500). c7066ab HOTFIX: body that is not JSON answers 400 and the parser message is no longer logged.
Not done: c7066ab was not live on Railway at 05:01 (still 500): redeploy may be needed. Phone cases OF2, OF3, RM2, PR1, PR2, US1, US2 and the UI parts listed in TEST_RUN_A.md. Decision pending: revoked device can re-register itself (devices.ts upsert clears revoked_at).
Next step: after the redeploy, `curl -X POST -H "content-type: application/json" --data "{bad" <server>/v1/devices/register` must answer 400; then the team runs the NEEDS PHONE cases.
Verify: npm run verify: OK (40 files, 273 tests, 1 skipped).
Gotchas: QA scripts live in gitignored dist/qa/ (run-a.ts, seed-time.ts) on this laptop. Payment entries carry negative amountPaise in customerEntries; q.customers() hides archived customers unless includeArchived.

### I4 13 Dec 3:55 AM half done (waiting for the final APK)
Done: cdb4eec merged origin/track/b (B12 console scenario runner, B8 smoke APK verified); 0989b9c merged origin/track/d (D14 demo script fixes, slides); a1ff666 merged origin/track/d again (D13 README and CREDITS, pushed during I4); track/c had nothing new. All --no-ff, no conflicts; pushed, tag int/I4 on a1ff666. 432774e HOTFIX: final APK builds after I4 (plan.md 3, 9.5 I4/I5, 11 B8, 12 timeline; docs/tracks/track-B.md B8). The final APK is built from the main commit right after this note.
Not done: final APK build and check on both phones (B8 final, human); tag `release`; I4, I5, I6 rows still open. progress/track-B.md still lists "B8 final ... depends on I5" (Track B's file, not edited).
Next step: when the human sends "APK verified: <commit id> <build link>": `git tag release <commit id>`, `git push origin release`, then mark I4, I5, I6 done here and commit with `npm run task -- done I6 "..."`.
Verify: npm run verify after each merge and the HOTFIX -> verify: OK (272 passed, 1 skipped). gh CLI is not installed on this laptop, so CI status was not read; local verify was the gate.
Gotchas: none new.

### I3 13 Dec 3:15 AM merges done (two-phone e2e pending)
Done: 427ea44 merged origin/track/c (C10 progress only); 835f20a merged origin/track/d (D11 scenarios S01-S10 + util.ts, D14 docs/demo, docs/qa, docs/slides, D2 i18n en/hi/kn); tag int/I3c on 835f20a. D11 is on main, so B12 is unblocked. plan.md: section 12 re-timed (feature freeze, I5 and final APK build at 7:00 AM; I6 tags `release` once the final APK is verified, on the commit it was built from); same times updated in 3 (line 91), 9.5 (I5, I6), 11 (B8) and 16 (cut list).
Not done: two-phone e2e on the APK; demo-path review; docs/tracks/track-B.md B8 heading still says final 9:00 AM and track-D.md says I5 at 9:00 (plan.md wins).
Next step: demo-path review (plan 15 against the screens on main), then the human's APK bug list, one HOTFIX commit each.
Verify: npm run verify after each merge -> verify: OK (track/d merge: 269 passed, 1 skipped); npm run scenarios -> 10 passed, 0 failed (in-process).
Gotchas: none new.

### I3 13 Dec 3:00 AM half done
Done: 312ac7f `git merge --no-ff origin/track/b` (B17 product screens; B13 seedShop.ts, its test, docs/deploy/FALLBACK.md), no conflicts, pushed, tag int/I3b. Track B's B13 commit replaced Track A's A6 note in progress/track-B.md (B12 notes are still in docs/tracks/track-B.md).
Not done: merge track/c and track/d; two-phone e2e on the APK.
Next step: human APK bug list first (one HOTFIX commit each), then `git merge --no-ff origin/track/c`, verify, push; same for track/d.
Verify: npm run verify on the merged tree -> verify: OK (261 passed, 1 skipped).
Gotchas: tag int/I3 already pointed at 3e517d2 on origin; moving it needs a forced tag push (forbidden), so integration tags for this round are int/I3b and up.

### HOTFIX 13 Dec 2:45 AM done
Done: 8acfbd5 apps/server/src/app.ts `app.set('trust proxy', 1)` (Railway = one proxy hop; req.ip = right-most X-Forwarded-For entry, so per-IP limits are per phone) + test in apps/server/test/register.test.ts (two client IPs, spoofed left-most entry still limited). 5608940 apps/mobile/app.json expo-build-properties android.buildArchs ["arm64-v8a"] (checked with Context7 and the installed plugin types; `npx expo config --type prebuild` resolves).
Not done: Railway redeploy check; APK built with arm64 only (32-bit armeabi-v7a phones and x86 emulators will not install it).
Next step: wait for the human's APK bug list; one HOTFIX commit per bug. I3 still todo: an unfinished local merge of origin/track/b (B17, conflict only in progress/track-B.md: keep the HEAD side) was found and aborted at session start; redo with `git merge origin/track/b` during I3.
Verify: npm run verify -> verify: OK (260 passed, 1 skipped).
Gotchas: with trust proxy on, a server run directly on a LAN (no proxy) trusts a client-sent X-Forwarded-For for its limits; fine for the demo.

### A6 13 Dec 2:05 AM done
Done: packages/scenarios/src/harness/{types,server,device,harness,helpers}.ts (HTTP client for health, admin shop, register, summary; virtual phone = core LocalEngine on node:sqlite + runSyncCycle + fetch/chaos transports; per-scenario harness with the assertions), src/run.ts (runScenarios + CLI: table, --json, --only, --url with --admin-key or ADMIN_KEY), golden scenarios src/scenarios/s05-stale-adjustment.ts (template comments for D11) and s07-lost-ack.ts, registered in src/scenarios/index.ts, test/scenarios.test.ts (14 tests: registry, every scenario in-process, harness failure messages, 12 devices in one shop, live mode with the right and a wrong admin key and a dead URL, shop codes, the register limit without the key). Server: apps/server/src/sync/inProcessServer.ts + package.json export "./in-process"; routes/devices.ts and app.ts (admin key skips the register limit, D65). HOTFIX 72d7b12 earlier this session: owner and EAS projectId in apps/mobile/app.json (B8 unblocked).
Not done: a run against Railway (needs this push deployed: an older server refuses the 11th registration). D11 scenarios (Track D) and the B12 button (Track B).
Next step: after Railway redeploys main, in PowerShell: `$env:ADMIN_KEY = '<key>'; npm run scenarios -- --url https://innovationirl-production.up.railway.app` (key never in a file) -> S05 PASS, S07 PASS. Then I3, or A9. To add a scenario: copy s05-stale-adjustment.ts, rename the export, add it to src/scenarios/index.ts.
Verify: npm run verify -> verify: OK (39 files, 259 tests passed, 1 skipped). npm run scenarios -> S05 PASS 440 ms, S07 PASS 300 ms. A separate server process (node --import tsx apps/server/src/index.ts, temp DATA_DIR) + CLI --url --json with the key from ADMIN_KEY -> 2 PASS, only SCN- shops created, no secret in the server log. Mutation: dropNextAck as a no-op -> S07 FAIL "first push: answer lost".
Gotchas: server seqs are global across shops (D68). The register limit is per IP (D65; and on Railway every phone shares one IP, see Bugs). LIB GOTCHA: vitest 4 prints a Vite "configLoader native" warning for vitest.config.ts; set VITE_CONFIG_NATIVE_IGNORE_WARNING=true to hide it (harmless). Windows PowerShell 5.1 Set-Content -Encoding utf8 adds a BOM (restore files with git checkout, not Set-Content).

### A5 13 Dec 1:00 AM done
Done: apps/mobile/src/db/open.ts (expo adapter: statement cache, SQLCipher key, WAL, close, deleteDeviceDb, app meta helpers), db/secrets.ts (ks.dbkey, ks.token with an in-memory token, clearAllSecrets), sync/clock.ts (skew + server offset; engine uses correctedNow), sync/engine.ts (SyncEngine: triggers start, network back, app active, 30 s, 1.5 s after writes; single flight across cycles and replays; backoff; stop kinds; judge switches; SyncInfo), sync/judge.ts (all of plan 8.7 real), sync/transport.ts (requestJson for register, simulate, summary), data/engine.ts (openEngine, renameDevice, logAppEvent), domain/index.ts (writes refresh SyncInfo and schedule a sync; registerDevice, setServerUrl, wipeLocalData, getPrivacyInfo, logSecurityEvent real), app-init.ts (init order, auto-lock, resetApp), state/appStore.ts (reset), app/_layout.tsx (init error: Try again, Reset this device). HOTFIX c8bfaa1 in screens/judge/JudgeScreen.tsx. npm run typecheck found no broken screen.
Checked without a phone: a Node smoke run of the real app modules (expo-sqlite faked over node:sqlite with expo's cursor rules, SecureStore, expo-network, AppState faked) against a real local server: register (wrong secret, bad URL, unknown shop), offline writes, back online with local checksum = server checksum, simulate + pull, lost ack then duplicate, replay same and new batch, clock skew learned, network listener, flaky convergence, auto-lock, epoch stop, reset and re-pull: all passed. The harness is in the session scratchpad only (not committed). npx expo export --platform android bundles (4.4 MB hbc). Railway /health answers.
Not done: run on a real phone (needs a human, steps below); SQLCipher only verifiable in an APK (B8 is blocked on eas init, see progress/track-B.md Questions: A must add extra.eas.projectId to app.json).
Next step: human phone check: (1) laptop: `npm run dev:app` (restart it so it reads apps/mobile/.env; created locally from .env.example, gitignored), scan the QR in Expo Go; (2) if the app opens on Home with old data: More > Judge panel > Reset this device; (3) Setup: name, server URL prefilled, shop DEV, join secret from the team chat, Connect, PIN, Start; (4) More > Sync shows Verified; (5) Judge > Force offline on, record a sale, Sync screen shows pending; reload Expo Go, data and Force offline still there; (6) Force offline off: Sync shows 0 pending and Verified, Judge > Fetch server summary checksum = local. Then A6 or A9 (A9: measure 5,000 ops pulled on the phone with the D49 cache).
Verify: npm run verify -> verify: OK (38 files, 246 tests, 1 skipped, 63 s); npx tsc -p apps/mobile and eslint apps/mobile clean.
Gotchas: LIB GOTCHA: expo-sqlite deleteDatabaseSync throws while the database is open (connections are refcounted per name): closeSync first. LIB GOTCHA: an expo-sqlite prepared statement has ONE cursor; getFirstSync leaves it open (call resetSync), and a second executeSync makes older results unreadable. LIB GOTCHA: Expo Go reads EXPO_PUBLIC_* from apps/mobile/.env at Metro start; eas.json env only applies to EAS builds. An APK installed over an older unencrypted APK build fails with "file is not a database": tap Reset this device on the error screen (or uninstall first). In Expo Go "Encryption: not active" is expected.

### A4 12 Dec 11:55 PM done
Done: packages/core/src/sync/client.ts: runSyncCycle (push batches of 100 in local_seq order, each answer committed with meta.last_batch_json in one tx; pull pages of 500 until hasMore false; clock offset; checksum compare; epoch stop; sync history rows; single flight; never throws) and replayLastBatch(mode). packages/core/src/sync/transport.ts: createFetchTransport (Bearer token, 15 s AbortController timeout incl. body, zod-parsed answers, HTTP status to error kind) and chaosTransport (flaky network). engine.ts: logEvent. Tests: apps/server/src/sync/sync.e2e.test.ts (6 tests, real createApp on port 0, shop via /admin/shops, devices via /v1/devices/register, two node:sqlite engines): offline edits on both phones converge with field + duplicate_payment + oversell conflicts on both and the server; lost ack (ops stay pending, next cycle gets duplicates with the same seqs, single flight); batch replay same and new batch id (nothing applied twice, replay_count 1); flaky network with seeded rolls (failures before and after the server, converges, every op stored once); server epoch change (cycle stops, phone unchanged, also via pull and replay; a recreated server gives 401 'unauthorized'); wrong phone clock (+10 min) learns the offset. packages/core/src/sync/client.test.ts (9 tests): paging, checksum only when cursor == atSeq and outbox empty, mismatch alarm, results that do not match the batch, a page that does not continue the log, offline mid-cycle, fetch error kinds and timeout, chaos rolls. Mutation check: epoch check off, results committed before the lost-ack hook, same_batch sent with a new id, cursor check dropped: each caught.
Not done: nothing in A4. Not run on a phone (A5).
Next step: A5 (apps/mobile/src/sync/engine.ts): transport = chaosTransport(createFetchTransport({ baseUrl, token: () => tokenFromSecureStore }), { flaky: () => store.flaky }); run runSyncCycle(engine, transport, { now: () => Date.now() + skewMs, isOffline: () => forceOffline || !networkUp, chaos }) with chaos a module-level mutable object (judge dropNextAck sets chaos.dropNextAck = true); engine now = Date.now() + skewMs + offsetMs; on epochChanged show "Server was reset"; judge replayLastBatch -> core replayLastBatch; registerDevice stores server_epoch. A6 harness can reuse the e2e test's startServer/phone helpers (createApp on port 0 or --url) and these transports.
Verify: npm run verify -> verify: OK (38 files, 246 tests, 1 skipped, 59 s). sync.e2e.test.ts 4 extra runs: 6/6 each, about 2 s.
Gotchas: the server's push rate limit is 120 requests per minute per device: tests that loop over many sync cycles should use fresh devices or a fresh server (the e2e test starts one server per test). The epoch test changes server meta.server_epoch with SQL (a real reset recreates the DB, which gives 401 first).

### A3 12 Dec 11:25 PM done
Done: packages/core/src/local: commands.ts (every 8.5 command, error codes, walk-in pairing, resolveConflict per conflict kind), projector.ts (incremental refold with the A1 per-aggregate functions, append fast path), opsStore.ts, describe.ts (history text from payloads only), integrity.ts (integrity report, projection checksum), queries.ts (every 8.6 hook), engine.ts (commitLocal, applyRemote, markPushResults, integrity, rebuild, cached checksum), devFixtures.ts through commands, testkit.ts. testing/index.ts caches statements. Tests: local.equivalence.test.ts (3 engines, random commands, lost acks, server rejections, random page sizes; zero integrity mismatches after every round; after sync every checksum = server foldShop = projection checksum, also after rebuild), commands.test.ts (15 cases, each conflict kind made by two offline phones and resolved), engine.perf.test.ts (opt-in timing).
Not done: statement cache in the expo adapter (D34, A9). Nothing run on a phone yet.
Next step: A4, packages/core/src/sync/client.ts runSyncCycle against createApp on port 0. testkit.ts pushAll and pullAll show the call order: pendingOps(100) -> push -> markPushResults(results); then pull pages -> applyRemote(ops, { nextAfter, devices }) until hasMore is false.
Verify: npm run verify -> verify: OK (33 files, 221 tests, 1 skipped). KHATA_EQ_SEEDS=60 on the equivalence test: 67 passed in 34 s. KHATA_PERF=1 on engine.perf.test.ts prints timings.
Gotchas: some conflicts vanish after apply_alternative instead of showing resolved (D30). Phones with the old fixture rows need Judge > Rebuild (D33). Run vitest from D:\hackignite, not /d/hackignite (lowercase drive breaks vitest projects).

### HOTFIX 12 Dec 10:45 PM done
Done: EXPO_PUBLIC_API_URL = https://innovationirl-production.up.railway.app in apps/mobile/eas.json (preview env) and .env.example. scripts/task.mjs sync: when git refuses to start the merge (no MERGE_HEAD) it now prints "SYNC BLOCKED", the files git names (local changes and untracked files that would be overwritten; falls back to all uncommitted files) and how to commit or stash them; a real conflict still prints "MERGE CONFLICT" with the conflicted files. Tested in a scratch clone: tracked + untracked blocking, untracked only, clean sync, real conflict.
Not done: plan.md 9.6 still shows the placeholder URL as an example (left as is).
Next step: A3.
Verify: npm run verify -> verify: OK.
Gotchas: Windows PowerShell 5.1 Set-Content -Encoding utf8 writes a BOM; strip it for JSON and .env files.

### I2a 12 Dec 10:35 PM done
Done: early integration because D6, D7, D9, B16, B17 need C1 (UI kit) and C2 (security). `git merge --no-ff` of origin/track/c (f288116), origin/track/b (a728720), origin/track/d (83da59e) into main, in that order; ci-ownership dry run on each range OK before merging; npm run verify green after each merge (final: 31 files, 199 tests). No merge failed or was undone. Tag int/I2a.
Not done: the 11:30 PM I2 round (end to end check: offline sale on phone, sync to Railway, console shows it) needs A3 and later track work.
Next step: teammates run `npm run task -- sync`. Then HOTFIX (API URL, sync message), then A3.
Verify: npm run verify -> verify: OK after each of the three merges.
Gotchas: no gh CLI on this laptop: CI status was not read; the local ci-ownership.mjs run stands in for it.

### A2 12 Dec 8:00 PM done
Done: apps/server/src/sync/shopState.ts (getShopState + runtime: known sets, maxSeq, fold cache, catch-up; buildStateSummary; shopDevices), push.ts (handlePush: envelope 400, batch replay, processOps loop with one transaction per op: receipt lookup, validateRawOpForServer, insert of the PARSED op with RETURNING server_seq, receipt; events; 500 path), pull.ts (handlePull: paging with limit+1, checksum on the last page, devices, pull event), summaries.ts (masked console text), routes.ts (no more 501 wrapper), testkit.ts (shop/device rows, per-device op maker). apps/server/src/db/schema.ts: busy_timeout. Tests: push.test.ts (13), pull.test.ts (6), shopState.test.ts (5), routes.test.ts (3, real app on port 0). Mutation check: no receipt lookup, raw payload stored, no batch replay, hasMore off by one, checksum on every page, no catch-up, walk-in counted are each caught. Server tests also pass on a scratch merge with origin/track/b (48 tests).
Not done: nothing in A2.
Next step: A3 (packages/core/src/local/**): projector with the A1 per-aggregate functions, then commands (8.5), applyRemote, markPushResults, queries (8.6), integrity/rebuild, local.equivalence.test.ts. A4 then talks to this server through createApp on port 0 (see routes.test.ts for the setup).
Verify: npm run test -w @khata/server -> 32 passed (5 files). npm run verify -> verify: OK.
Gotchas: LIB GOTCHA: node:sqlite's busy timeout is 0, so a second connection's write fails at once with "database is locked"; set PRAGMA busy_timeout per connection. LIB GOTCHA: on Windows run vitest/verify/task from D:\hackignite (PowerShell) or D:/hackignite: from Git Bash /d/hackignite the drive letter is lowercase and every test file fails with "Vitest failed to find the runner". Server sync tests mock ../events with vi.mock, because B4 changes subscribe() (publish is unchanged). Tell B: B5 and B7 can start (buildStateSummary, getShopState(...).fold().state, processOps); processOps already publishes op/conflict/checksum events, so B7 must not publish them again.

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
