# Test run A: final automated run (13 Dec, 04:48 to 05:05 IST)

App build under test: final APK from `main` ee83df4 (app code frozen). Server: https://innovationirl-production.up.railway.app.
Only throwaway shops were used: the runner's `SCN-*` shops and `QA-0458-TDR`, `QA-0459-9L2`, `QA-0500-890`. DEV and DEMO were not touched.

How each case was run:
- **Virtual phones:** the real `@khata/core` LocalEngine on node:sqlite (the scenario harness `createSimDevice`), syncing with the live server over HTTPS. Same code as the APK's engine, without the UI.
- **HTTP:** register, push, pull, replay, simulate, revoke, state summary, console login, console API, live feed (SSE) and the console's run-scenarios endpoint.
- **Scenario runner:** `npm run scenarios -- --url <server>` (live) and `npm run scenarios` (in-process).
- **Seed:** `packages/seed/out/seed-ops.json` projected in Node as a stand-in for A9.

Status meanings: **PASS** means the logic and server behaviour passed; the "Still needs a phone" column lists the UI parts nobody has checked yet. **NEEDS PHONE** means nothing in the case can run without a phone.

## Result

| Group | PASS | FAIL | NEEDS PHONE |
|---|---|---|---|
| TEST_CASES.md (42 cases) | 35 | 0 | 7 |
| Extra server and demo checks (10) | 9 | 1 | 0 |

The one FAIL (HTTP-PULL) is a server bug fixed in HOTFIX c7066ab. That fix was pushed at 04:52 but was still not live on Railway at 05:01.

## TEST_CASES.md

| ID | Status | Evidence | Still needs a phone |
|---|---|---|---|
| OF1 | PASS | Offline: customer, 2-item credit sale and part payment saved at once. Balance 0 to 240.00 to 140.00, rice -2, dal -1, 3 ops pending, sync refused while offline. | SQLCipher storage on the APK |
| OF2 | NEEDS PHONE | Kill and reopen the APK offline, PIN unlock. | All |
| OF3 | NEEDS PHONE | Phone reboot offline. | All |
| OF4 | PASS | 53 offline ops (50 entries + 3 from OF1) applied in 2 sync cycles (1.6 s). Server ops 9 to 62, checksum matches. | Console totals on screen |
| SY1 | PASS | After reconnect: 0 pending, phone checksum = server checksum, integrity 0 mismatches. | 10 s auto-sync timer, "Verified" label |
| SY2 | PASS | Counter 2 pulled everything: same balance, stock and checksum on A, B and server. | Screens |
| SY3 | PASS | 5 + 5 offline ops on two phones, both synced at the same moment without errors (5 applied each), converged. | Real network timing |
| ID1 | PASS | Same packet: `replayed=true`, 5 stored results returned, server ops 72 to 72, checksum unchanged. The live feed showed the replay event. | Judge panel button |
| ID2 | PASS | New batch id: all 5 ops `duplicate`, server ops unchanged, duplicatesSeen 0 to 5, checksum unchanged. | Judge panel button |
| ID3 | PASS | Ack dropped: error `ack_lost`, 1 pending. Retry: 1 duplicate, 0 applied, history says "1 already on server", balance counted once. Also S07 PASS. | Judge panel button |
| ID4 | PASS | S10 (flapping network and dropped acks) PASS live. My own flaky loop stored exactly 8 new ops, but its seeded rolls dropped no request. | Airplane mode mid-request |
| CF1 | PASS | S01 PASS live. Own run (CF9): card "Phone changed on 2 counters" on both phones, both values shown, one phone value on both. | Card screens |
| CF2 | PASS | Phone (A) and note (B) both kept on both phones, 0 conflict cards, converged. | Screens |
| CF3 | PASS | S02 PASS live (correct vs void). | Card screens |
| CF4 | PASS | S03 PASS live (last unit sold twice: stock -1, oversell card). | Red -1 badge |
| CF5 | PASS | S04 PASS live (duplicate payment card). | Card screens |
| CF6 | PASS | S05 PASS live (stale adjustment). The title "Balance set without seeing other entries" is in core conflicts.ts. | "Make it ..." button |
| CF7 | PASS | S06 PASS live (clock behind still orders by HLC, no false conflicts). | Android clock setting, offset shown in the Judge panel |
| CF8 | PASS | S09 PASS live (duplicate customer, merge). | Merge button |
| CF9 | PASS | Resolved on A (`accept`). B shows the conflict resolved by "Counter 1" with the action. Converged. | Resolved tab |
| LI1 | PASS | Void restored balance and dal stock. Entry still listed as `voided`. | Screens |
| LI2 | PASS | 2 to 3 units: new version active, old one `superseded`. Balance and stock follow the new version only. | Screens |
| LI3 | PASS | Negative payment, zero payment, zero qty, negative price and fractional paise all refused (`VALIDATION`). Nothing saved. | Letters in fields, error text |
| LI4 | PASS | Archive with 60.00 due refused (`HAS_BALANCE`). After payment to 0.00 it archives. | Screens |
| LI5 | PASS | Integrity: 94 ops, 0 mismatches. Rebuild from log gives the same checksum. | Judge panel buttons |
| IN1 | PASS | Sale 5 to 2 (low at 3): checkSale warns `LOW_STOCK`, product is low, Home low-stock count 0 to 1. | Warning in sale flow, Home banner |
| IN2 | PASS | Restock +10 to 12, count to 11. Stock moves list shows count, restock, sale, opening. | Screens |
| IN3 | PASS | Threshold 3 to 20 with stock 11: list badge low, Home low-stock count 0 to 1. | Screens |
| AU1 | PASS | 126 history rows, all with summary, time and device. The edit row has HLC, op id and phone before/after. | Detail modal |
| AU2 | PASS | On Counter 2: 92 rows with origin `remote` and device "Counter 1". | "Synced from Counter 1" label |
| AU3 | PASS | Sync filter: 26 rows, all sync. Conflict filter: 2 rows, all conflict (detected + resolved). | Filter chips |
| RM1 | PASS | en, kn and hi texts differ (Kannada and Devanagari script present), itemized. UPI link `am=437.00` = balance 437.00. | Toggle on screen |
| RM2 | NEEDS PHONE | Edit text and Android share sheet. | All |
| RM3 | PASS | 3 customers x 3 languages, with phones, customer notes and entry notes saved: no phone number, no note and no other customer name in any text. | None |
| SU1 | PASS | Today: credit 1,290.00, collected 223.00 (cash 190.00 + UPI 33.00), due at end 1,067.00, 5 new customers, top product: all match hand sums. | Screen |
| SU2 | PASS | December: 31 day bars, totals = today's, opening 0.00, closing 1,067.00, top debtors sorted. Previous month empty. | Bar taps, "View day" |
| PR1 | NEEDS PHONE | Auto-lock after 60 s, 5 wrong PINs, 30 s lockout. | All |
| PR2 | NEEDS PHONE | Settings > Privacy screen. | All |
| PR3 | PASS | Live feed: 357 events (scenario, device, op, checksum, batch, pull, conflict) with 0 customer names, 0 phone numbers and 0 notes. Code review: the logger redacts name, phone, token, secret and key fields, and every log call carries ids only. One leak found and fixed: see HOTFIX below. | Railway log screen |
| PR4 | PASS | Revoke 200. The revoked phone's sync fails with "This phone was removed from the shop". Pull, push and summary all return 403 FORBIDDEN. Open finding: see "Server decisions" below. | Error on the APK |
| US1 | NEEDS PHONE | 3 timed credit sales. | All |
| US2 | NEEDS PHONE | Kannada layout. | All |

## Extra server and demo checks

| ID | Status | Evidence |
|---|---|---|
| SCN-LIVE | PASS | `npm run scenarios -- --url` against Railway: 10/10 PASS (S01 to S10, 5 to 7 s each). |
| SCN-LOCAL | PASS | `npm run scenarios` in-process: 10/10 PASS. |
| CONSOLE-RUN | PASS | `POST /admin/scenarios/run` with a console session: 202. The feed streamed 46 scenario events, 10/10 PASS (demo step 5:40). |
| CONSOLE-API | PASS | Login 200, cookie httpOnly, SameSite strict and Secure. Wrong key 401, no cookie 401. Console checksum = phone checksums. |
| HTTP-SIM | PASS | `POST /v1/dev/simulate` edit_customer_phone: 200. Both phones pulled it and converged. |
| HTTP-PULL | FAIL | Pull page 200, bad cursor 400, no token 401 all as expected. A body that is not JSON got **500** (should be 400) and the error log quoted part of the body. Fixed in HOTFIX c7066ab; not live at 05:01. |
| SEED (A9 stand-in) | PASS | 1,976 ops: JSON parse 8 ms, projection 344 ms in four 500-op pages (63 to 117 ms each), integrity 73 ms, 0 mismatches. Desktop Node; expect a few times slower on a phone. |
| DEMO-BASELINE | PASS | Seed projection: checksum `d13912542d600b0c` (matches DEMO_SCRIPT), 25 customers, 40 products, Ramesh Kulkarni 800.00, Lakshmi Hiremath 2,756.50, Sunflower Oil 1L 1 pc, low-stock count 4. |
| SEC-REVIEW | PASS | Tenant isolation (shop comes from the token only), revoked devices rejected on every device route, timing-safe key checks, zod on every body, console renders with textContent only (no XSS). Findings below. |
| DEMO-STEPS | PASS | Demo steps checked through the cases above: 0:20 (OF1), 2:00 (OF4, SY1), 2:40 ("replayed=true" and "1 already on server", ID1 and ID3), 3:20 (S01, S05, CF9), 4:30 (S03, AU1 to AU3), 5:10 (RM1, SU1, SU2), 5:40 (CONSOLE-RUN, LI5). Steps 0:00 and 1:20, stopwatch times and all screens need the phones. |

## Server fixes pushed

- **HOTFIX c7066ab:** a request body that is not JSON now gets 400 "Invalid request body" instead of 500. The parser's message, which quotes the body and could carry customer data, is no longer logged. Regression test in `apps/server/src/sync/routes.test.ts`. verify: OK (40 files, 273 tests).

## Server decisions (not changed)

- **A revoked device can undo its own revocation** (`apps/server/src/routes/devices.ts`, register upsert sets `revoked_at = NULL`). Checked live: re-register with the join secret returned 200 and the new token could pull. The fix is a few lines, but the app keeps one device id per install (`app-init.ts`). After the fix, a revoked team phone could only rejoin after clearing app data. Needs a decision.
- Low risk, not changed: no rate limit on `/console/login` (the 64-character key makes guessing impractical; a limit could lock out the team behind one venue IP). The admin key falls back to a dev default if NODE_ENV is not production. The scenario runner gets the key in argv. No HSTS or CSP.

## App code (needs a new APK)

No bugs found in `apps/mobile`, `packages/core` or `packages/reports` by these checks.

## README.md and CREDITS.md (report only, Track D owns them)

- README "APK download: added after the final build" still has no link; the final build is ready.
- README test counts are stale: it says 39 files and 269 tests. `npm run verify` now runs 40 files (+1 skipped) and 273 tests (+1 skipped).
- README demo video still "Pending", and the PS05 feature checklist is all unticked.
- Checked and correct: all linked files exist, repo URL, port 8787, `apps/server/Dockerfile`, CI workflow, 42 test cases, 10/10 scenarios, and every CREDITS version matches the pinned `package.json` (react 19.3.0 in apps/mobile).

## Reproduce

The scripts are on the Track A laptop only, in the gitignored `dist/qa/` folder (`run-a.ts`, `seed-time.ts`). Load `ADMIN_KEY` from `apps/server/.env` into the environment, then run `npx tsx dist/qa/run-a.ts <server URL>` from `D:\hackignite`.
