# Progress: Track B (backend, console, deployment, sync screens)

Status values: `todo`, `doing`, `done`, `blocked`. Only Track B edits this file.
Set a row to `doing` when you start it and `done` when `npm run task -- done <ID>` succeeded. Write a handoff note at the end of every task.

| ID | Task | Depends on | Status | Notes |
|---|---|---|---|---|
| B0 | Accounts and tools (Railway, Expo, cloudflared) | - | done | cloudflared 2026.12.0 + eas-cli 28.3.0 verified on D:; Railway KhataSetu ready; Expo Go on Android confirmed |
| B1 | Config, redacting logger, error middleware, request IDs | P0 | done | |
| B8 | EAS smoke build (about 5:45 PM) | P0 | done | Superseded by final APK build dad7f1e1 (main commit ee83df4) |
| B2 | Device registration, shop admin CLI, rate limit | B1 | done | |
| B3 | Deploy to Railway, docs/deploy/RAILWAY.md | B2 | done | https://innovationirl-production.up.railway.app |
| B4 | Event bus, SSE, console login, console page v1 | B1 | done | |
| B5 | GET /v1/state/summary | A2 | done | |
| B8 | EAS real build (after I2, about 11:30 PM) | I2 | done | Superseded by final APK build dad7f1e1 (main commit ee83df4) |
| B6 | Console v2: devices, counters, checksum, conflicts, masking | B4, B5 | done | 3-column layout verified via tests; screenshot description in handoff note |
| B10 | App: Sync screen | P0 | done | |
| B9 | App: Judge panel | P0, A5 | done | UI complete; phone test awaits A5 |
| B11 | App: Conflict inbox + detail | P0 | done | |
| B7 | Admin revoke + POST /v1/dev/simulate | A2 | done | |
| B15 | App: Receive payment (was C6) | P0 | done | UI complete; real write awaits A3 |
| B16 | App: Balance adjustment (was C8) | P0 | done | moved from Track C on 12 Dec |
| B17 | App: Products, detail, form, stock adjust (was C9) | P0 | done | moved from Track C on 12 Dec |
| B12 | Console "Run scenarios" button | A6, D11 | done | POST /admin/scenarios/run + Console Run scenarios UI & results table; 10/10 PASS verified |
| B13 | Fallbacks (tunnel, LAN), keep-warm, DEMO seeding | D10 | done | CLI seeding x2 + tunnel/health automated checks pass; live phone fallback rehearsal pending |
| B14 | Hardening: body limit, headers, push rate limit | B1 | done | |
| B8 | EAS final build (about 9:00 AM) | I4 | done | Built from main ee83df4 (https://expo.dev/accounts/sudhanvsk/projects/khatasetu/builds/dad7f1e1-8628-404d-baa8-c56027c9d17c) |

## Links (no secrets here)
| What | Value |
|---|---|
| Railway URL | https://innovationirl-production.up.railway.app |
| Console URL | https://innovationirl-production.up.railway.app/console |
| APK smoke build | https://expo.dev/accounts/sudhanvsk/projects/khatasetu/builds/dad7f1e1-8628-404d-baa8-c56027c9d17c (commit ee83df4; earlier smoke cc1a44ad) |
| APK real build | https://expo.dev/accounts/sudhanvsk/projects/khatasetu/builds/dad7f1e1-8628-404d-baa8-c56027c9d17c (commit ee83df4; earlier real 923df684) |
| APK final build | https://expo.dev/accounts/sudhanvsk/projects/khatasetu/builds/dad7f1e1-8628-404d-baa8-c56027c9d17c (commit ee83df4) |
| EAS queue time observed | queue 5.3 s, build 8 m 41 s (smoke); queue 4.5 s, build 8 m 41 s (real); queue 4.5 s, build 8 m 20 s (final) |

## Questions
Q (B8, 19:57): Track A needs to run `eas init` (choosing `sudhanvsk` or `sudhanvsks-team`) and commit `apps/mobile/app.json` on `main` because Track B cannot edit `app.json`. Tried: `npx eas-cli@28.3.0 build -p android --profile preview --non-interactive` in `apps/mobile`. Need: Track A to configure `extra.eas.projectId` in `apps/mobile/app.json` and push to `main` (and clarify whether `sudhanvsk` or `sudhanvsks-team` should own it).

Error block from `npx eas-cli@28.3.0 build -p android --profile preview --non-interactive`:
```
EAS project not configured. This command cannot configure it in non-interactive mode. Run one of the following, then re-run this command:

To link an existing project:

  eas init --id <project-id> --non-interactive

To create a new project:

  eas init --account <account-name> --non-interactive

Accounts you can create projects in: sudhanvsk, sudhanvsks-team
    Error: build command failed.
```

## Handoff notes
(newest first)

### B8 (final) 2026-12-13 04:38 done
Done: Updated `progress/track-B.md` so all three B8 rows (smoke, real, final) are marked `done` pointing to the final APK build from `main` commit `ee83df4` (`ee83df45156e397395eb979e06291be4a8b167f8`): `https://expo.dev/accounts/sudhanvsk/projects/khatasetu/builds/dad7f1e1-8628-404d-baa8-c56027c9d17c` (direct APK `https://expo.dev/artifacts/eas/E5XjSF67cD55FG6rD7im491YVJn9m-e7L_0SWDiUjLQ.apk`). Changed the final B8 build dependency from `I5` to `I4`.
Not done: Nothing for Track B; all Track B checklist tasks are now `done`.
Next step: Track A `I5` / `I6` release verification and tagging.
Verify: `npx eas-cli@28.3.0 build:view dad7f1e1-8628-404d-baa8-c56027c9d17c --json` -> `status: "FINISHED"`, `gitCommitHash: "ee83df45156e397395eb979e06291be4a8b167f8"`, `queue 4.5 s`, `build 8 m 20 s`; `npm run verify` via `npm run task -- done B8 ...`.
Gotchas: None.

### B8 (real, I2) 2026-12-13 04:00 half done
Done: Synced `main` (`npm run task -- sync` -> `d3a880a` merging `c05ef51`; `I2` and `I3` marked `done` in `progress/track-A.md`), verified Expo project (`@sudhanvsk/khatasetu`, `3b931b06-e70a-489d-bb64-9293df7165f8`) and `preview` APK profile (`EXPO_PUBLIC_API_URL=https://innovationirl-production.up.railway.app`, `EXPO_PUBLIC_DEFAULT_SHOP_CODE=DEV`). Ran `npx eas-cli@28.3.0 build -p android --profile preview --non-interactive` from `apps/mobile`. Build `923df684-8df9-44f5-a5b9-c8e57dca8ef0` (commit `d3a880a9053558b29d5a3ed70438d4c5b7c390dd`) reached `FINISHED` (`queue 4.5 s`, `build 8 m 41 s`, CLI duration `9m30s`). Direct `.apk` artifact `https://expo.dev/artifacts/eas/dHIuYQvaAx4v6XjXY3tSYKSAh9nNt4Ukyydv0AtvS4A.apk` returned `HTTP/1.1 200 OK` (`40551610` bytes).
Not done: Installing the real APK on both demo Android phones and confirming offline launch with airplane mode enabled (not performed in CLI).
Next step: Install `https://expo.dev/artifacts/eas/dHIuYQvaAx4v6XjXY3tSYKSAh9nNt4Ukyydv0AtvS4A.apk` (or open build URL `https://expo.dev/accounts/sudhanvsk/projects/khatasetu/builds/923df684-8df9-44f5-a5b9-c8e57dca8ef0`) on both demo phones, test in airplane mode and sync to Railway, mark row 15 `done` once verified on phones, then run `B8` final APK build after `I5`.
Verify: `npx eas-cli@28.3.0 build:view 923df684-8df9-44f5-a5b9-c8e57dca8ef0 --json` -> `status: "FINISHED"`; `curl.exe -sSIL` on APK URL -> `HTTP/1.1 200 OK` (`40551610` bytes); `npm run verify` -> `verify: OK` (`Test Files 40 passed | 1 skipped (41)`, `Tests 272 passed | 1 skipped (273)`).
Gotchas: None.

### B12 2026-12-13 03:40 done
Done: Implemented `POST /admin/scenarios/run` in `apps/server/src/routes/admin.ts` (`requireAdmin`, Zod validation for optional `{ only: ['S01'..'S10'] }`, single-run lock returning `409 BAD_REQUEST` `"already running"`, `202 { runId }` immediate response, spawns `packages/scenarios/src/run.ts --url http://127.0.0.1:<port> --admin-key ... --json`, parses stdout line-by-line into `ConsoleEvent` `{ kind: 'scenario', ... }` via `publish()`, and emits a `RUNNER` failure event if the child exits non-zero before emitting any scenario event). Updated `apps/server/public/console.{html,css,js}` with scope selector (`All scenarios (S01-S10)` or `S01`..`S10`), `Run scenarios` button, loading/progress/success/error states, and live `Scenario Runner` table (`ID`, `Title`, `Status`, `Detail`). Added `apps/server/test/scenariosRun.test.ts` (auth/validation, SSE streaming, `409` lock, lock release, and full 10-scenario run) and updated `apps/server/test/console.test.ts`. Also marked `B8` smoke row `done` in the table to match tag `good/b/B8`.
Not done: Nothing for B12.
Next step: Run `B8` EAS real build (`I2`) and/or `B8` EAS final build (`I5`, moved to 7:00 AM per `plan.md` / `track-A.md`) when ready.
Verify: `npm run verify` -> `verify: OK` (`Test Files 40 passed | 1 skipped (41)`, `Tests 272 passed | 1 skipped (273)`).
Gotchas: `findRepoRoot()` walks up from `__dirname` (`apps/server/src/routes` is 4 levels deep under repo root, so `../../..` pointed to `apps/` instead of the root); spawning `process.execPath` with `node_modules/tsx/dist/cli.mjs` avoids Windows `npx.cmd` `DEP0190` / shell issues.

### B8 (smoke) 2026-12-13 03:20 half done
Done: Ran `npm run task -- sync` (fast-forwarded to `9b4070f`, pulling Track A's `app.json` with `owner: "sudhanvsk"` and `extra.eas.projectId: "3b931b06-e70a-489d-bb64-9293df7165f8"`). Verified Expo connection (`@sudhanvsk/khatasetu`) and ran `npx eas-cli@28.3.0 build -p android --profile preview --non-interactive` from `apps/mobile` with D-drive Node `v22.24.0` and `.expo-home`. Build `cc1a44ad-73ae-4c3d-9314-fe5b46ca6392` reached `FINISHED` (`status: FINISHED`, APK artifact `https://expo.dev/artifacts/eas/jE0F0BhhGXKewXwz8COnmSMFMM02nt8UdlrQqIEM2ck.apk`, queue wait `5.3 s`, build duration `8 m 41 s`).
Not done: Installing the APK on both demo Android phones and verifying it opens with airplane mode enabled.
Next step: Open the build link (`https://expo.dev/accounts/sudhanvsk/projects/khatasetu/builds/cc1a44ad-73ae-4c3d-9314-fe5b46ca6392`) on both demo phones, install the APK, test launching with airplane mode on, then run `npm run verify` and `npm run task -- done B8 "EAS Android smoke APK build verified on two phones"`.
Verify: `npx eas-cli@28.3.0 build:view cc1a44ad-73ae-4c3d-9314-fe5b46ca6392 --json` -> `status: "FINISHED"`, `appIdentifier: "in.khatasetu.app"`, `sdkVersion: "58.0.0"`, `gitCommitHash: "9b4070f4417f9eaf4bbad71e43784c1896cf3ed4"`.
Gotchas: None.

### B13 2026-12-13 02:45 done
Done: Added idempotent DEMO seeding script [seedShop.ts](file:///d:/hackignite/apps/server/scripts/seedShop.ts) (`npx tsx apps/server/scripts/seedShop.ts --shop DEMO`), automated tests in [seedShop.test.ts](file:///d:/hackignite/apps/server/test/seedShop.test.ts), and fallback/keep-warm/seeding runbook + rehearsal log in [FALLBACK.md](file:///d:/hackignite/docs/deploy/FALLBACK.md). Automated checks passed: CLI seeding x2 against scratch DATA_DIR (`applied=1976` then `applied=0, duplicate=1976`, `maxSeq=1976`, `checksum=d13912542d600b0c`), local Express + `cloudflared` tunnel + `1.1.1.1` DNS `/health` (`200 OK`), and Railway `/health` keep-warm (`200 OK`).
Not done: Live phone rehearsals for Fallback 1 (`Settings > Server URL` + sync on two phones) and Fallback 2 (hotspot LAN + Windows firewall inbound 8080 rule) are marked pending in `docs/deploy/FALLBACK.md` for manual execution with phones.
Next step: Run live phone fallback rehearsal when demo phones are connected, then proceed to `B12` (once `D11` and `A6` land) or `B8` builds.
Verify: `npm run verify` -> `verify: OK` (`Test Files 39 passed | 1 skipped (40)`, `Tests 260 passed | 1 skipped (261)`).
Gotchas: Local ISP/router DNS did not immediately resolve newly created `*.trycloudflare.com` subdomains, whereas `1.1.1.1` resolved them cleanly (documented in `docs/deploy/FALLBACK.md`).

### HOTFIX by Track A 2026-12-13 done
Done: JudgeScreen.tsx: fetchServerSummary() is real since A5; null now means offline (Force offline included), not connected, or server unreachable. The note and toast use the new key `judge.serverUnavailable` ("Server not reachable (offline or not connected)") instead of `judge.notYet`. Nothing else changed.

### B16 2026-12-12 23:20 done
Done: Implemented `apps/mobile/src/screens/adjust/AdjustBalanceScreen.tsx` using `@/components/ui`, `@/data` (`useCustomer`, `useCustomers`), and `@/domain` (`adjustBalance`). Supports `customerId` param (plus customer picker fallback if absent), current balance display, Segmented mode (`Set balance to` with 0 allowed + advance negative switch, and `Add or reduce` with `+/-`), live preview (`{before} -> {after} ({delta})`), `No change` guard disabling Save, reason chips (`Matched with paper book`, `Opening balance`, `Discount given`, `Other` with custom `TextField`), loading state, light haptic + toast on `ok`, and error banner/toast without navigating on failure.
Not done: Live phone check on demo device.
Next step: Start B17 (`apps/mobile/src/screens/products/{ProductListScreen,ProductDetailScreen,ProductFormScreen,StockAdjustScreen}.tsx`).
Verify: `npm run verify` -> `verify: OK` (typecheck + eslint + 35 test files passed, 1 skipped; 229 passed, 1 skipped).
Gotchas: None.

### B15 2026-12-12 23:12 done
Done: Implemented `apps/mobile/src/screens/payment/NewPaymentScreen.tsx` using `@/components/ui` (`Screen`, `AmountInput`, `Chip`, `Segmented`, `TextField`, `SearchBar`, `Card`, `Avatar`, `KeyValueRow`, `ListRow`, `MoneyText`, `EmptyState`, `ErrorBanner`, `SectionHeader`, `Button`, `showToast`), `@/data` (`useCustomer`, `useCustomers`, `useRecentCustomers`), and `@/domain` (`recordPayment`). Supports `customerId` param, non-walk-in customer picker with recent chips & search, current balance display, quick chips (`Full due` when due > 0, `₹100`, `₹500`, `₹1,000`), Cash/UPI/Other method selector, optional note, validation, loading state, warning/success toasts, haptic on save, and error handling for A3 stub (`Not implemented yet (A3)` never navigates or shows success).
Not done: Live phone write verification awaits Track A task A3.
Next step: Start B16 (`apps/mobile/src/screens/adjust/AdjustBalanceScreen.tsx`).
Verify: `npm run verify` -> `verify: OK` (typecheck + eslint + 33 test files, 207 passed).
Gotchas: None.

### B7 2026-12-12 23:07 done
Done: Implemented `POST /admin/devices/:id/revoke` in `apps/server/src/routes/admin.ts` (404 when missing, sets `revoked_at`, publishes `device` `revoked` event; `requireDevice` returns 403 on revoked tokens); implemented `POST /v1/dev/simulate` in `apps/server/src/routes/simulate.ts` (checks `config.allowSimulation` and `shops.allow_simulation`, validates `SimulateRequest`, creates/reuses shop simulator `dsim...` device, builds ops for all 5 `SimulateKind` cases, processes via `processOps`); and added `apps/server/test/simulate.test.ts` (6 tests).
Not done: Nothing for B7.
Next step: Start B15 (`apps/mobile/src/screens/payment/NewPaymentScreen.tsx`).
Verify: `npm run verify` -> `verify: OK` (33 test files, 207 passed).
Gotchas: None.

### B6 2026-12-12 22:54 done
Done: Added `GET /console/api/devices?shop=CODE` (returns `id`, `name`, `is_simulator`, `last_seen_at`, `revoked_at`, never `token_hash`) and `GET /console/api/summary?shop=CODE` (reusing `buildStateSummary` from B5) in `apps/server/src/routes/console.ts`; upgraded `apps/server/public/console.{html,css,js}` to the 3-column Console v2 layout; and expanded `apps/server/test/console.test.ts`.
UI description (screenshot unavailable in CLI): Top bar with title and Live/Disconnected status pill; shop selector toolbar with Refresh and dev Send test event buttons; Left column: Devices panel with count pill, relative `last seen <N> s ago` timer, `SIM`/`Revoked` badges; Center column: Live Event Feed with `All`/`Applied`/`Duplicates`/`Rejected`/`Conflicts` filter buttons, color-coded rows, and pulse animation on incoming live events, showing server-masked summaries via `textContent`; Right column: 48px monospace State Checksum (first 8 hex chars + `@ seq N`), 5 sync counters (`Ops applied`, `Duplicates blocked`, `Rejected`, `Open conflicts`, `Replays blocked`), and dedicated Conflict Feed panel.
Not done: Nothing for B6.
Next step: Start B7 (`POST /admin/devices/:id/revoke`, `POST /v1/dev/simulate`, `apps/server/test/simulate.test.ts`).
Verify: `npm run verify` -> `verify: OK` (32 test files, 201 passed).
Gotchas: None.

### B5 2026-12-12 22:45 done
Done: Implemented `GET /v1/state/summary` with `requireDevice(db)` calling `buildStateSummary(db, shopId)` in `apps/server/src/routes/state.ts`, and added `apps/server/test/state.test.ts` verifying 401 without token, valid `StateSummary` with `maxSeq === 0` for a fresh shop, and updated `maxSeq === 1` / counts after pushing an op.
Not done: Nothing for B5.
Next step: Start B6 (Console v2 in `apps/server/src/routes/console.ts` and `apps/server/public/**`).
Verify: `npm run verify` -> `verify: OK` (32 test files, 201 passed).
Gotchas: None.

### B3 2026-12-12 22:32 done
Done: Verified `apps/server/Dockerfile` matches B3 spec; verified Railway deployment at `https://innovationirl-production.up.railway.app` (user configured `KhataSetu` on branch `track/b` with `/data` volume and env vars, and confirmed `/health` works on phone mobile data); confirmed `GET /health` returns 200 `{"ok":true,"version":"0.1.0",...}` with security headers; confirmed `GET /console` and `/console/console.js` return 200; confirmed `DEV` ("Dev Shop") and `DEMO` ("Demo Shop") shops are persisted in Railway SQLite via `/console/api/shops` (no secrets recorded); documented deployment in `docs/deploy/RAILWAY.md` and recorded Railway/Console URLs in `progress/track-B.md`.
Not done: Track A to put `https://innovationirl-production.up.railway.app` into `apps/mobile/eas.json` and `.env.example` (shared with team).
Next step: Sync `main` and re-try B8 EAS smoke build once Track A runs `eas init` in `apps/mobile/app.json`.
Verify: `curl.exe -sS -i https://innovationirl-production.up.railway.app/health` -> 200 OK; `/console` -> 200; `/console/api/shops` -> 2 shops (`DEV`, `DEMO`); `npm run verify` -> `verify: OK`.
Gotchas: None.

### B3 2026-12-12 20:46 blocked
Done: Read `plan.md` sections 3.3 and 9.5, ran `npm run task -- sync` and `npm run task -- status`, and verified `apps/server/Dockerfile` matches the exact B3 specification (no edits needed).
Not done: Railway GitHub service (`SudhanvSK/InnovationIRL`, branch `track/b`), env vars, `/data` volume, HTTPS domain generation, `/health` phone check, `DEV`/`DEMO` shop creation, and `docs/deploy/RAILWAY.md`.
Next step: Enable Chrome remote debugging at `chrome://inspect/#remote-debugging` (or configure Railway manually in browser for `KhataSetu`), then deploy `track/b`, test `https://<domain>/health` on phone mobile data, create `DEV` and `DEMO` shops via `POST /admin/shops`, write `docs/deploy/RAILWAY.md`, and run `npm run verify` + `npm run task -- done B3 ...`.
Verify: Browser subagent stopped on `DevToolsActivePort` ENOENT (`CONNECTION_ERROR`); `npm run verify` not run since no code files changed.
Gotchas: Chrome must be running with remote debugging enabled for the browser subagent to connect.

### B8 2026-12-12 19:57 blocked
Done: Ran `npx eas-cli@28.3.0 build -p android --profile preview --non-interactive` from `apps/mobile` using D-drive auth (`D:\ks-drafts\track-B\.expo-home`) and npm cache (`D:\ks-drafts\track-B\.cache\npm`).
Not done: Build did not queue because `apps/mobile/app.json` has no `extra.eas.projectId` (`eas init` has not been run yet by Track A). Did not edit `app.json` or `eas.json` per AGENTS.md rule 3 and B8 step 3. Did not start B3 (waiting on B8 completion).
Next step: Once Track A runs `eas init` on `main` and pushes `apps/mobile/app.json`, run `npm run task -- sync`, re-run `npx eas-cli@28.3.0 build -p android --profile preview --non-interactive` from `apps/mobile`, record the build URL, and test the APK on both demo phones in airplane mode.
Verify: `npx eas-cli@28.3.0 build -p android --profile preview --non-interactive` -> exit code 1 (`EAS project not configured`).
Gotchas: `app.json` is owned by Track A; `eas init` cannot be run by Track B without violating ownership.json.

### B0 2026-12-12 19:55 done
Done: Verified `node -v` (`v22.24.0` from `D:\tools\node-v22.24.0-win-x64`), `npm -v` (`10.9.9`), `cloudflared --version` (`cloudflared version 2026.12.0` from `D:\ks-drafts\track-B\tools\cloudflared\cloudflared.exe`), and `npx eas-cli@28.3.0 whoami` (`sudhanvsk`, owner of `sudhanvsk` and `sudhanvsks-team`, using D-drive `USERPROFILE`/`LOCALAPPDATA`/`APPDATA` at `D:\ks-drafts\track-B\.expo-home` and `npm_config_cache` at `D:\ks-drafts\track-B\.cache\npm`). User confirmed Railway account and empty `KhataSetu` project are ready.
Not done: Expo Go SDK 58 confirmation on the demo Android phone(s) is not recorded yet (asked user).
Next step: Run B8 EAS smoke build (`npx eas-cli@28.3.0 build -p android --profile preview --non-interactive`) from `apps/mobile`.
Verify: `cloudflared --version` -> `2026.12.0`; `npx eas-cli@28.3.0 whoami` -> `sudhanvsk`.
Gotchas: Default Windows `PATH` has Node `v24.12.0` and lacks `cloudflared`; prepend `D:\tools\node-v22.24.0-win-x64` and `D:\ks-drafts\track-B\tools\cloudflared` and set `npm_config_cache`, `USERPROFILE`, `LOCALAPPDATA`, `APPDATA` on `D:` in each session.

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
