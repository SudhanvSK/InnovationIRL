# Progress: Track D (money features, seed data, scenarios, story)

Status values: `todo`, `doing`, `done`, `blocked`. Only Track D edits this file.
Set a row to `doing` when you start it and `done` when `npm run task -- done <ID>` succeeded. Write a handoff note at the end of every task.

| ID | Task | Depends on | Status | Notes |
|---|---|---|---|---|
| D0 | Setup, read plan | - | done | verify: OK; phone check by human |
| D1 | Seed data JSON (25 customers, 40 products) | - | done | 25 customers, 40 products validated |
| D3 | Checkpoint 1 slides (due 5:45 PM) | - | done | CP1.md, CP1.pdf, img/*.png |
| D2 | i18n: en complete, kn, hi, check.ts | P0 | done | 415 keys in en/kn/hi; 0 missing, 0 mismatches; human phone check after C screens |
| D5 | Reports: reminders en/kn/hi + UPI link + privacy test | P0 | done | 6 tests passing |
| D4 | Reports: daily and monthly summaries | P0 | done | 16 reports tests passing |
| D8 | App: activity (audit) screen | P0 | done | ActivityScreen, AuditDetailModal, format.ts, Chip |
| D2 | i18n refresh after I2 | I2 | done | 575 keys in en/kn/hi; 0 missing, 0 mismatches |
| D6 | App: reminders list + composer | C1, D5 | done | ReminderListScreen, ReminderComposerScreen; verify OK |
| D7 | App: summaries screen + bar chart | C1, D4 | done | SummariesScreen, BarChart; verify OK |
| D10 | Seed generator, out/seed-ops.json | A3 | done | 1976 ops, checksum d13912542d600b0c, 1.5s |
| D9 | App: settings screen | C1, C2 | done | SettingsScreen + 3 section components; verify OK |
| D2 | i18n refresh after I3 | I3 | done | 648 keys in en/kn/hi; 0 missing, 0 mismatches |
| D11 | Scenario scripts S01-S04, S06, S08-S10 | A6 | done | 10 PASS in-process; 22 scenario tests passing (Railway run needs ADMIN_KEY) |
| D12 | docs/demo/TEST_CASES.md (run at I4 and I5) | - | doing | table committed; fill I4/I5 results at integration |
| D14 | Demo script, backup plan, Judge Q&A, final slides | - | doing | all 4 deliverables committed; 2 human dry runs pending before stage |
| D2 | i18n refresh after I4 | I4 | done | 662 keys in en/kn/hi; 0 missing, 0 mismatches |
| D13 | README.md, CREDITS.md | - | doing | live links, Team InnovationIRL names, AI disclosure, and library credits filled; final APK link & A OK pending |

## Seed generator results (D10)
| Run | Ops | Checksum (first 16) | Low stock | Time |
|---|---|---|---|---|
| 1 | 1976 | d13912542d600b0c | Instant Noodles, Sunflower Oil 1L, Tea Powder 250g, Toor Dal | 1.62 s |
| 2 | 1976 | d13912542d600b0c | Instant Noodles, Sunflower Oil 1L, Tea Powder 250g, Toor Dal | 1.45 s |

## Scenario results (D11)
| Run | Where (in-process / Railway) | PASS | FAIL (ids) |
|---|---|---|---|
| 1 | in-process | 10 | - |
| 2 | Railway | 10 | - |

## Dry runs (D14)
| Run | Time | Total minutes | Problems |
|---|---|---|---|
| 1 | | | |
| 2 | | | |

## Questions
(none yet)

## Handoff notes
(newest first)

### D2 13 Dec 3:53 AM done (I4 refresh)
Done: Synced origin/main (int/I4: B12 + B17 + HOTFIX-5), added all 14 missing `products.*` keys to apps/mobile/src/i18n/en.ts via --fix, and translated all 14 into apps/mobile/src/i18n/kn.ts and hi.ts (662 keys total per language).
Not done: Human Kannada layout check on Home, New sale, and Customer detail on phone (US2 at D12).
Next step: Run D12 manual APK test cases (docs/demo/TEST_CASES.md) once testers send results.
Verify: npm run i18n:check -> used 565 keys | en missing 0 | kn missing 0 | hi missing 0 | param mismatches 0; npm run verify -> running via task done.
Gotchas: None.

### D13 13 Dec 3:44 AM half done (live links, team names, credits, AI disclosure)
Done: Updated README.md and CREDITS.md per D13 and plan.md section 17: added Railway server (`https://innovationirl-production.up.railway.app`), console (`/console`), and repo links, exact line `APK download: added after the final build (about 4:15 AM)`, Team InnovationIRL (KLE Technological University, Hubballi: Aniruddh Naik, Sudhanv Kulkarni, Abhishek Kuri, Sagar Narasannavar), updated AI disclosure (Claude Code on Track A; Google Antigravity on Tracks B, C, and D), full plan.md section 3 library/tool credits, and synthetic team-made seed data statement.
Not done: Final APK download link (about 4:15 AM), checking phone feature boxes after APK test run, and Track A's OK.
Next step: Run D2 i18n check & translate missing Kannada/Hindi keys for apps/mobile/src/i18n.
Verify: 0 em dashes; npm run verify -> running via task done.
Gotchas: None.

### D14 13 Dec 3:35 AM half done (demo fixes + 7:00 AM I5 freeze alignment)
Done: Applied Track A's 3 review fixes to docs/demo/DEMO_SCRIPT.md (tap "Sync now" on Phone B after resolving conflicts at 3:20, set stale adjustment to on-screen balance + ₹200 and read numbers off screen, closing line "HTTPS to Railway; plain http only on the LAN fallback"), aligned docs/qa/JUDGE_QA.md, docs/slides/final.md, docs/slides/final.pdf, docs/demo/TEST_CASES.md (CF6), and README.md (I5 / feature freeze 7:00 AM per plan.md).
Not done: Running 2 timed dry runs (D14), filling I4/I5 APK results (D12), filling I5 live links/names (D13), and refreshing D2 i18n for B17's 14 new `products.*` keys (`npm run i18n:check`).
Next step: Run D2 I4 i18n refresh for `products.*` (plus any I4 additions), then run D12/D14/D13 checks on the APK.
Verify: PDF regenerated (10 pages); npm run verify -> running via task done.
Gotchas: None.

### D14 13 Dec 2:57 AM half done
Done: Created docs/demo/DEMO_SCRIPT.md (6-minute step-by-step script with exact taps, timings, team roles, pre-demo checklist, and verified D10 seed balances Ramesh Kulkarni ₹800.00, Lakshmi Hiremath ₹2,756.50, Sunflower Oil 1L 1 pc), docs/demo/BACKUP.md (7-case failure decision matrix + 10:00 AM video checklist), docs/qa/JUDGE_QA.md (25 judge Q&As grounded in plan.md 2, 3.1, 4-7 + team explanation checklist), docs/slides/final.md, and 10-slide PDF docs/slides/final.pdf (with embedded architecture.png and sync-push-pull.png).
Not done: Running two full live dry runs with a stopwatch across Phone A, Phone B, and Console and recording their durations under Dry runs above (plus filling team member names on Slide 10 / README at I5).
Next step: Complete D2 I4 i18n refresh after I4/B17 lands on main, then finalize D12, D13, and D14 dry-run rows with team on real APKs.
Verify: Visual PDF check confirmed 10/10 crisp slides (967,873 bytes), 0 em dashes in docs; npm run verify -> running via task done.
Gotchas: Chrome headless requires --user-data-dir on Windows when a main browser session is running.

### D2 13 Dec 2:52 AM done (I3 refresh)
Done: Synced origin/main (A4, A5, A6, HOTFIX-2/3/4, C3-C10, B15-B16), added all 73 new keys (`adjust.*`, `common.change`, `customers.*`, `domain.*`, `entry.*`, `error.*`, `home.*`, `judge.serverUnavailable`, `payment.*`, `sale.*`, `sync.*`) to apps/mobile/src/i18n/en.ts via --fix, and translated all 73 keys into apps/mobile/src/i18n/kn.ts and hi.ts. Also recorded the live Railway 10/10 D11 scenario run under Scenario results.
Not done: Human Kannada layout check on Home, New sale, and Customer detail on phone, plus final I4 i18n refresh after B17 lands on main.
Next step: Start D14 (`docs/demo/DEMO_SCRIPT.md`, `BACKUP.md`, `docs/qa/JUDGE_QA.md`, `docs/slides/final.md` and `final.pdf`).
Verify: npm run i18n:check -> used 519 keys | en missing 0 | kn missing 0 | hi missing 0 | param mismatches 0; npm run verify -> running via task done.
Gotchas: None.

### D11 13 Dec 2:39 AM done
Done: Implemented packages/scenarios/src/scenarios/util.ts (re-exports must, openConflicts, ScenarioFailure, shortSum from ../harness/helpers) and scenarios s01-customer-edit.ts, s02-void-vs-correct.ts, s03-oversell.ts, s04-duplicate-payment.ts, s06-clock-skew.ts, s08-partial-batch.ts, s09-duplicate-customer.ts, s10-network-flap.ts, registered in id order S01-S10 in packages/scenarios/src/scenarios/index.ts.
Not done: Live Railway scenario run (`$env:ADMIN_KEY = '<key>'; npm run scenarios -- --url https://innovationirl-production.up.railway.app`) awaits Track A's ADMIN_KEY in person.
Next step: Run D14 (`docs/demo/DEMO_SCRIPT.md`, `BACKUP.md`, `docs/qa/JUDGE_QA.md`, `docs/slides/final.{md,pdf}`) and D2 I3 i18n refresh once I3/B17 settles.
Verify: npm run scenarios -> 10 passed, 0 failed (in-process server); npx vitest run packages/scenarios -> 1 file, 22 passed.
Gotchas: Resolving duplicate_payment (S04) and duplicate_customer (S09) via apply_alternative clears the underlying conflict from foldShop, so q.conflict(conflictId) may return null instead of status 'resolved' (checked `c === null || c.status === 'resolved'` plus empty openConflicts and 0 server openConflicts).

### D9 12 Dec 11:42 PM done
Done: Implemented SettingsScreen.tsx with ProfileAndStockSection.tsx (shop profile field-level errors + changedFieldsOnly, language switcher, default low-stock units), SecuritySection.tsx (Change PIN modal with PIN_CHANGED audit log, conditional biometric toggle, manual lock), and ServerPrivacyDangerSection.tsx (HTTPS/LAN badge, URL save, registration form, privacy indicators, 2-step WIPE confirmation with pending warning).
Not done: Live phone check (registerDevice and wipeLocalData in domain/index.ts return A5 stubs until A5 lands).
Next step: Wait for I3 / A6 on origin/main, run npm run task -- sync, then run D2 I3 refresh and D11 scenario scripts.
Verify: npm run i18n:check -> 0 missing, 0 mismatches; npm run typecheck + npm run lint passed; npm run verify -> running via task done.
Gotchas: None.

### D10 12 Dec 11:36 PM done
Done: Implemented packages/seed/src/random.ts, generate.ts, exported generateSeed in index.ts, added packages/seed/test/generate.test.ts, and generated packages/seed/out/seed-ops.json (1976 ops, checksum d13912542d600b0c, low stock: Instant Noodles, Sunflower Oil 1L, Tea Powder 250g, Toor Dal, negativeStock: [], openConflicts: 0). Track B (B13) and Track A (A9) are now unblocked.
Not done: Nothing for D10.
Next step: D9 settings screen (apps/mobile/src/features/settings/SettingsScreen.tsx).
Verify: npm run seed:generate x2 -> identical checksum d13912542d600b0c (1.62s / 1.45s); npx vitest run packages/seed -> 5 passed; npm run verify -> running via task done.
Gotchas: None.

### D7 12 Dec 11:30 PM done
Done: Implemented SummariesScreen.tsx (Daily/Monthly Segmented, date navigation + Today chip, totals + cash/UPI/other split, top products, top debtors) and BarChart.tsx (View-based bars, metric Segmented, day tap + View day link, highest day a11y label).
Not done: Live phone check against seeded data and Home dashboard comparison.
Next step: D10 seed generator (packages/seed/src/generate.ts, random.ts, test/generate.test.ts, out/seed-ops.json).
Verify: npm run i18n:check -> 0 missing, 0 mismatches; npm run lint + typecheck passed; npm run verify -> running via task done.
Gotchas: LIB GOTCHA: eslint react-hooks/purity rejects Date.now() directly during render; initialize todayKey/todayMonthKey inside lazy useState(() => ...).

### D6 12 Dec 11:25 PM done
Done: Implemented ReminderListScreen.tsx (debtors sorted by balance due, total header, Avatar, MoneyText) and ReminderComposerScreen.tsx (en/kn/hi language chips, UPI switch with settings hint, Last 3/5/10 chips, editable TextInput with Reset text, demo UPI display, Share & Copy).
Not done: Live phone check on Expo Go / APK.
Next step: D7 summaries screen + bar chart (apps/mobile/src/features/summaries/SummariesScreen.tsx, BarChart.tsx).
Verify: npm run i18n:check -> 0 missing, 0 mismatches; npm run verify -> running via task done.
Gotchas: None.

### D2 12 Dec 11:20 PM done (I2 refresh)
Done: Synced origin/main (I2a + A3, 92a35fd) and translated all 160 new UI kit/C2/B keys into apps/mobile/src/i18n/en.ts, kn.ts, and hi.ts (575 keys total).
Not done: Nothing for I2 i18n refresh (next refresh is after I3).
Next step: D6 reminders list + composer (apps/mobile/src/features/reminders/ReminderListScreen.tsx, ReminderComposerScreen.tsx).
Verify: npm run i18n:check -> used 262 keys | en missing 0 | kn missing 0 | hi missing 0 | param mismatches 0; npm run verify -> running via task done.
Gotchas: None.

### D13 12 Dec 10:35 PM half done
Done: Created CREDITS.md (verified versions and licenses for all 30 direct packages from node_modules, services, icons, synthetic data note, Kulkarni et al. 2014 HLC reference, AI disclosure) and updated README.md with all 12 sections (scoring map, Mermaid diagram, convergence proof, tech stack, testing, privacy, AI link, MIT license).
Not done: Filling I5 live links (APK, Railway server, live console, demo video), team member names for Tracks A/B/C, ticking PS05 feature checklist items after phone checks, and getting Track A's OK.
Next step: Wait for I2 (A3 + C1 + C2) on origin/main, then sync and build D2 refresh, D6, D7, D10, D9.
Verify: npm run verify -> running via task done.
Gotchas: None.

### D12 12 Dec 8:10 PM half done
Done: Created docs/demo/TEST_CASES.md with all 42 manual test cases (OF1-4, SY1-3, ID1-4, CF1-9, LI1-5, IN1-3, AU1-3, RM1-3, SU1-2, PR1-4, US1-2) and synced A1+A2 from origin/main (d5b685c).
Not done: Running the cases on the release APK and filling I4 result and I5 result columns at I4 and I5.
Next step: Wait for I2 (A3 + C1 kit) on origin/main (or draft D14 JUDGE_QA.md).
Verify: npm run verify -> running via task done.
Gotchas: None.

### D8 12 Dec 6:25 PM done
Done: Implemented apps/mobile/src/features/activity/ActivityScreen.tsx, AuditDetailModal.tsx, format.ts, and local helper apps/mobile/src/features/common/Chip.tsx; added activity.action to i18n en/kn/hi.
Not done: Live phone check of filters and before/after table pending A3 audit query and C screens.
Next step: Wait for I2 (A3 + C1 kit) on origin/main, run npm run task -- sync, then do D2 refresh, D6, D7, D10, D9 in order (or D12 TEST_CASES.md if waiting on I2).
Verify: npm run i18n:check -> 0 missing, 0 mismatches; npm run verify -> verify: OK (78 passed).
Gotchas: None.

### D4 12 Dec 6:20 PM done
Done: Implemented getDailySummary and getMonthlySummary in packages/reports/src/summaries.ts, exported dates.ts in packages/reports/src/index.ts, added insertLineRow in testRows.ts, and added dates.test.ts and summaries.test.ts.
Not done: Nothing for D4 (cross-check against Track A's useDashboard once A3 lands).
Next step: D8 activity (audit) screen (apps/mobile/src/features/activity/ActivityScreen.tsx, AuditDetailModal.tsx, format.ts).
Verify: npx vitest run packages/reports -> 16 passed; npm run verify -> running via task done.
Gotchas: None.

### D5 12 Dec 6:15 PM done
Done: Implemented buildUpiLink and buildReminder (en, kn, hi) in packages/reports/src/reminders.ts using pure date helpers in packages/reports/src/dates.ts, and added unit and privacy tests in packages/reports/src/reminders.test.ts.
Not done: Nothing for D5 (dates.ts export and dates.test.ts are part of D4 next).
Next step: D4 daily and monthly summaries (packages/reports/src/summaries.ts, dates.test.ts, summaries.test.ts, index.ts).
Verify: npx vitest run packages/reports -> 9 passed; npm run verify -> running via task done.
Gotchas: None.

### D2 12 Dec 6:10 PM done
Done: Implemented apps/mobile/src/i18n/check.ts (with --fix and param-mismatch detection) and populated en.ts, kn.ts, and hi.ts (415 keys using named exports to match index.ts and glossary terms).
Not done: Human Kannada reader review of Home, New sale, and Customer detail on phone (pending Track C screens at I2).
Next step: D5 reports reminders (packages/reports/src/reminders.ts, reminders.test.ts).
Verify: npm run i18n:check -> used 55 keys | en missing 0 | kn missing 0 | hi missing 0 | param mismatches 0 (exit 0); npm run typecheck + npm run lint passed.
Gotchas: LIB GOTCHA: TypeScript 6.0 defaults compilerOptions.types to [] and apps/mobile/tsconfig.json does not set "types": ["node"], so apps/mobile/src/i18n/check.ts needs /// <reference types="node" /> to typecheck node:fs and node:path.

### D3 12 Dec 6:05 PM done
Done: Added docs/slides/CP1.md (slide text + speaker notes), docs/slides/CP1.pdf (6 slides), and docs/slides/img/{architecture,data-model,sync-push-pull}.png.
Not done: Nothing for D3.
Next step: D2 i18n (apps/mobile/src/i18n/en.ts, kn.ts, hi.ts, check.ts).
Verify: npm run verify -> verify: OK (65 passed).
Gotchas: None.

### D1 12 Dec 6:02 PM done
Done: Added packages/seed/data/customers.json (25 synthetic Hubballi customers) and packages/seed/data/products.json (40 retail products), and extended packages/seed/test/seed-data.test.ts with schema, uniqueness, and fixture assertions.
Not done: Nothing for D1.
Next step: D3 Checkpoint 1 slides (docs/slides/CP1.md, CP1.pdf, img/*.png).
Verify: npx vitest run packages/seed -> 3 passed; npm run verify -> verify: OK (65 passed).
Gotchas: None.

### D0 12 Dec 6:00 PM done
Done: Verified Node v22.24.0, git v2.52.0, khata.track=D, branch track/d, synced origin/main (b89604b), read AGENTS.md, docs/tracks/track-D.md, docs/LIBRARY_NOTES.md, and plan.md sections 1, 2, 5, 7.3, 8.4 to 8.9, 15.
Not done: Human confirmation that Expo Go opens on phone.
Next step: D1 seed data JSON (packages/seed/data/customers.json, products.json, test/seed-data.test.ts).
Verify: npm run verify -> verify: OK (13 test files, 63 passed, 2 skipped).
Gotchas: None.

### Note from Track A, 12 Dec 5:35 PM
Track A rewrote README.md (your file) at the team lead's request so it matches the Phase 0 state: name KhataSetu, real stack, repo layout, run commands, honest feature checklist. Take it over from here in D13; tick checklist items only when they work on a phone.
