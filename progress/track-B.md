# Progress: Track B (backend, console, deployment, sync screens)

Status values: `todo`, `doing`, `done`, `blocked`. Only Track B edits this file.
Set a row to `doing` when you start it and `done` when `npm run task -- done <ID>` succeeded. Write a handoff note at the end of every task.

| ID | Task | Depends on | Status | Notes |
|---|---|---|---|---|
| B0 | Accounts and tools (Railway, Expo, cloudflared) | - | todo | |
| B1 | Config, redacting logger, error middleware, request IDs | P0 | done | |
| B8 | EAS smoke build (about 5:45 PM) | P0 | todo | |
| B2 | Device registration, shop admin CLI, rate limit | B1 | done | |
| B3 | Deploy to Railway, docs/deploy/RAILWAY.md | B2 | todo | |
| B4 | Event bus, SSE, console login, console page v1 | B1 | done | |
| B5 | GET /v1/state/summary | A2 | todo | |
| B8 | EAS real build (after I2, about 11:30 PM) | I2 | todo | |
| B6 | Console v2: devices, counters, checksum, conflicts, masking | B4, B5 | todo | |
| B10 | App: Sync screen | P0 | done | |
| B9 | App: Judge panel | P0, A5 | done | UI complete; phone test awaits A5 |
| B11 | App: Conflict inbox + detail | P0 | done | |
| B7 | Admin revoke + POST /v1/dev/simulate | A2 | todo | |
| B15 | App: Receive payment (was C6) | P0 | todo | moved from Track C on 12 Dec; spec in docs/tracks/track-B.md |
| B16 | App: Balance adjustment (was C8) | P0 | todo | moved from Track C on 12 Dec |
| B17 | App: Products, detail, form, stock adjust (was C9) | P0 | todo | moved from Track C on 12 Dec |
| B12 | Console "Run scenarios" button | A6, D11 | todo | |
| B13 | Fallbacks (tunnel, LAN), keep-warm, DEMO seeding | D10 | todo | |
| B14 | Hardening: body limit, headers, push rate limit | B1 | done | |
| B8 | EAS final build (about 9:00 AM) | I5 | todo | |

## Links (no secrets here)
| What | Value |
|---|---|
| Railway URL | |
| Console URL | |
| APK smoke build | |
| APK real build | |
| APK final build | |
| EAS queue time observed | |

## Questions
(none yet)

## Handoff notes
(newest first)

### B9 2026-12-12 18:04 done
Done: Implemented `apps/mobile/src/screens/judge/JudgeScreen.tsx` and `apps/mobile/src/screens/judge/JudgeParts.tsx` covering all 7 sections (Network, Sync, Idempotency, Other counter with customer/product pickers + 5 simulator triggers, Integrity with 8-char monospace checksum + server match badge + rebuild confirm, Clock skew controls, Device info + Insert dev fixtures + double-confirm Reset this device). Async buttons show spinners and handle A5 stub responses/errors gracefully without crashing.
Not done: End-to-end phone test awaits Track A task A5.
Next step: Wait for Track A A2/A5/A6 or Track B human B0/B3/B8 actions, then implement B5 (`GET /v1/state/summary`), B6 (Console v2), B7 (`POST /v1/dev/simulate` + revoke), B12 (Scenario runner), B13 (`seedShop.ts` + `FALLBACK.md`).
Verify: `npm run verify` -> `verify: OK` (typecheck + eslint + 17 test files).
Gotchas: None.

### B11 2026-12-12 18:01 done
Done: Implemented `apps/mobile/src/screens/conflicts/ConflictListScreen.tsx` (Open/Resolved segmented filter, kind badge, 2-line description, detected time, empty state) and `apps/mobile/src/screens/conflicts/ConflictDetailScreen.tsx` (side-by-side/stacked version comparison cards, confirm dialog + `resolveConflict` actions, resolved summary card).
Not done: Two-phone conflict test awaits A5 sync wiring.
Next step: Implement B9 (`apps/mobile/src/screens/judge/JudgeScreen.tsx`).
Verify: `npm run verify` -> `verify: OK` (typecheck + eslint + 17 test files).
Gotchas: None.

### B10 2026-12-12 17:58 done
Done: Implemented `apps/mobile/src/screens/sync/SyncScreen.tsx` with sync status chip, pending/rejected counts, last sync time, cursor, local vs server 8-char monospace checksum with match/mismatch badge, Sync now button with loading spinner, outbox list (`useOutbox(100)` with status badges and rejectCode), and sync log (`getSyncLog(50)`).
Not done: Live phone check awaits A5 sync wiring.
Next step: Implement B11 (`apps/mobile/src/screens/conflicts/ConflictListScreen.tsx`, `ConflictDetailScreen.tsx`) and B9 (`apps/mobile/src/screens/judge/JudgeScreen.tsx`).
Verify: `npm run verify` -> `verify: OK` (typecheck + eslint + 17 test files).
Gotchas: None.

### B14 2026-12-12 17:57 done
Done: Added `apps/server/src/middleware/security.ts` (`securityHeaders`, `bodyLimitErrorHandler` for 413, `pushRateLimit` 120 req/min per device), updated `rateLimit.ts` to pass `(req, res)` to `key`, mounted them in `apps/server/src/app.ts` (with `requireDevice` + `pushRateLimit()` on `/v1/sync/push` before `syncRouter`), and added `apps/server/test/security.test.ts`.
Not done: Nothing for B14.
Next step: Implement B10 (`apps/mobile/src/screens/sync/SyncScreen.tsx`), B11 (`conflicts/`), and B9 (`judge/`).
Verify: `npm run verify` -> `verify: OK` (17 test files, 79 passed, 2 skipped).
Gotchas: None.

### B4 2026-12-12 17:54 done
Done: Implemented per-shop 200-event ring buffer and wildcard/scenario subscriber bus (`apps/server/src/events.ts`); `requireConsole`, cookie-based `POST /console/login`, `GET /console/api/shops`, `GET /console/events`, dev `POST /console/api/test-event`, and static `/console` serving (`apps/server/src/routes/console.ts`); updated `requireAdmin` in `apps/server/src/auth.ts` to accept console cookies; created `apps/server/public/console.{html,css,js}` (v1 live feed); and added `apps/server/test/console.test.ts`.
Not done: Nothing for B4.
Next step: Implement B14 (hardening) or B10/B11/B9 (mobile sync, conflict, and judge screens).
Verify: `npm run verify` -> `verify: OK` (16 test files, 76 passed, 2 skipped).
Gotchas: None.

### B2 2026-12-12 17:50 done
Done: Implemented `hashSecret`, `verifySecret`, `requireAdmin`, `safeEqualStrings` in `apps/server/src/auth.ts`; `rateLimit` in `apps/server/src/rateLimit.ts`; `POST /v1/devices/register` in `apps/server/src/routes/devices.ts`; `POST /admin/shops` in `apps/server/src/routes/admin.ts`; CLI `apps/server/scripts/shop.ts` (`create` / `list`); and `apps/server/test/register.test.ts`.
Not done: Nothing for B2 (`requireAdmin` console-cookie acceptance will be wired in B4).
Next step: Start B4 (`apps/server/src/events.ts`, `routes/console.ts`, `public/console.{html,js,css}`, `test/console.test.ts`). Note: B0/B3/B8 require human Railway/Expo accounts and `cloudflared` install.
Verify: `npm run verify` -> `verify: OK` (15 test files, 73 passed, 2 skipped); `npm run shop -- create` and `list` tested against temp `DATA_DIR`.
Gotchas: None.

### B1 2026-12-12 17:48 done
Done: Added redacting JSON logger (`apps/server/src/log.ts`), `requestId` middleware (`apps/server/src/middleware/requestId.ts`), `notFound` + `errorHandler` (`apps/server/src/middleware/errors.ts`), mounted them in `apps/server/src/app.ts`, and added `apps/server/test/log.test.ts` covering redaction, `loadConfig`, and middleware. (Checked `D:\HackIgnite-old`: it contained only outdated docs and empty progress files, no code drafts.)
Not done: Nothing for B1.
Next step: Start B2 (`apps/server/src/auth.ts`, `rateLimit.ts`, `routes/devices.ts`, `routes/admin.ts`, `scripts/shop.ts`, `test/register.test.ts`).
Verify: `npm run verify` -> `verify: OK` (14 test files, 67 passed, 2 skipped).
Gotchas: None.
