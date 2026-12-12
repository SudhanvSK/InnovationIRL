# KhataSetu: Final Presentation Deck (10 Slides)

Source Markdown for `docs/slides/final.pdf`. Architecture and sync diagrams reuse `docs/slides/img/architecture.png` and `docs/slides/img/sync-push-pull.png`.

---

## Slide 1: Problem
**Title:** KhataSetu: Offline-First Merchant Credit Ledger & Inventory  
**One-liner:** *"KhataSetu keeps every rupee, offline."*

- **Paper khatas fail at rush hour:** Lost pages, manual totaling mistakes, zero low-stock alerts, and awkward credit follow-ups.
- **Cloud apps stall inside shops:** When 4G drops indoors, billing freezes and customers walk out.
- **Multi-counter shops split state:** Owner and staff phones record concurrent sales, payments, and edits that naive sync overwrites or double-counts.
- **PS05 Goal:** Full offline credit, cash, inventory, localized reminders, summaries, and complete before/after audit that works offline and converges cleanly online.

---

## Slide 2: Our Solution
**Title:** Append-Only Operations + Shared Pure TypeScript Core

- **100% Offline-First Writes:** Every sale, payment, edit, and stock move commits to local SQLite (`SQLCipher` in APK) in a single atomic transaction with zero network call.
- **Sub-10-Second Counter Billing:** Large touch targets, Recent Customers row, and Frequent Products grid built cleanly on React Native core.
- **Deterministic Sync & Convergence:** Client UUIDv7 ops, Hybrid Logical Clocks (`HLC`), `knownSeq` concurrency detection, and plain-English conflict resolution.
- **Merchant-Ready Tools:** Itemized English, Kannada, and Hindi reminders with demo UPI link, daily/monthly bar-chart summaries, and full before/after audit log.

---

## Slide 3: Live Demo Cue (6 Minutes)
**Title:** Seeded `DEMO` Shop: 60 Days, 1,976 Ops, Matching Checksums

- **Setup:** Phone A (`Counter 1`, USB `scrcpy`), Phone B (`Counter 2`), and Railway Live Console watching shop `DEMO` (`checksum: d1391254...`).
- **Live Data Starting State:** Ramesh Kulkarni (`₹800.00` due), Lakshmi Hiremath (`₹2,756.50` due), Sunflower Oil 1L (`1 pc` left, low-stock alert active).
- **6-Minute Flow:**
  1. `0:20` **Airplane Mode ON:** Sub-10 s 3-item sale (Ramesh) + ₹500 UPI payment (Lakshmi).
  2. `1:20` **Kill App Offline:** Reopen -> PIN gate -> balances intact -> 3 queued ops in Outbox.
  3. `2:00` **Reconnect + Idempotency:** Auto-sync -> Console `3 applied` -> **Replay last batch** + **Drop next ack** -> zero duplicates.
  4. `3:20` **Two-Phone Conflicts:** Simultaneous offline phone edits, stale adjustment (`screen balance + ₹200` -> `Make it <target>`), resolve on A, then **Sync now** on Phone B, plus Sunflower Oil `-1` oversell.
  5. `5:10` **Merchant Value + Proof:** Kannada reminder share sheet, monthly bar chart, Console **Run scenarios** `10/10 PASS`, Phone **Integrity check** `0 mismatches`.

---

## Slide 4: Architecture
**Title:** Identical `@khata/core` Logic on Phone, Server, and Test Runner

**Diagram:** `docs/slides/img/architecture.png`

- **Android App (Expo SDK 58 / RN 0.88):** Thin screens calling `@/domain` commands and `@/data` hooks over synchronous `expo-sqlite` (`SQLCipher` in APK) + `SecureStore`.
- **Express 5 Server (Railway + `node:sqlite`):** `/v1/sync/push`, `/v1/sync/pull`, `op_receipts`, `batches`, and SSE **Live Console** event bus.
- **Single Source of Truth (`packages/core`):** Pure TypeScript validation (`zod`), `HLC`, `foldShop`, and `stateChecksum` shared verbatim across mobile, server, seed generator, and scenario runner.

---

## Slide 5: Sync Protocol & Conflicts
**Title:** Ordered Push, Cursor Pull, Clock-Free Concurrency, 10 Judge Scenarios

**Diagram:** `docs/slides/img/sync-push-pull.png`

- **Idempotent Push (`POST /v1/sync/push`):** Batches of `<= 100` ops processed per-op in separate transactions with `op_receipts(shop_id, op_id)` and cached batch responses (`replayed: true`).
- **Exact Causality (`knownSeq`):** Op `X` (device A) and `Y` (device B) are concurrent iff `X.serverSeq > Y.knownSeq && Y.serverSeq > X.knownSeq`, independent of device wall clocks.
- **All 8 Conflict Kinds Handled:** `field` (LWW by `(HLC, deviceId)`), `stale_adjustment` (delta commutes), `void_vs_correct` (void wins), `competing_correction`, `duplicate_payment`, `duplicate_customer` (union-find merge), `oversell` (`stock < 0` crossing), and `archived_with_balance`.

---

## Slide 6: Integrity, Audit & Verification Proof
**Title:** Rebuildable Projections, Transaction Audit, Zero-Mismatch Proof

- **Atomic Transaction Boundary:** Local `BEGIN ... COMMIT` writes the op, updates projections, appends `audit_log` (`before_json` / `after_json`), and updates `hlc_last` together.
- **Exact Integer Math:** Money in integer **paise**, quantities in **milli-units** (`1 kg = 1000`), eliminating JS float drift between Hermes and Node.
- **Live Verification:** `Integrity check` runs `foldShop` over raw `ops` in memory (`0 mismatches`); Phone and Console verify matching SHA-256 `stateChecksum` (`d1391254...`).
- **Automated Test Proof (`verify: OK`):** **38 test files, 268 tests passing** (`1` manual perf test skipped), **1,000-seed property suite** (shuffled + duplicated replays), and **10/10 judge scenarios passing** both in-process and live on Railway.

---

## Slide 7: Privacy & Security
**Title:** Layered Protection at Rest, in Transit, and in Logs

- **Device Lock & Keys:** Mandatory 4 to 6 digit PIN (PBKDF2 hash, 5-attempt 30 s lockout, 60 s background lock) + optional fingerprint; secrets (`ks.dbkey`, `ks.token`, `ks.pin`) kept in hardware-backed Android Keystore (`SecureStore`).
- **Encrypted Storage (APK):** `expo-sqlite` with `useSQLCipher: true` encrypts `khata.db` on disk; Settings > Privacy displays live encryption, token, PIN, and HTTPS status.
- **Token Auth & Revocation:** Devices authenticate via Bearer tokens hashed (`sha256`) on the server; lost phones can be instantly revoked via `/admin/devices/:id/revoke`.
- **Zero-PII Logging, Transport & Isolation:** HTTPS to Railway (plain `http` only on the LAN fallback); redacting logger and SSE console never log customer names, phone numbers, or secrets; reminders export strictly one customer's entries.

---

## Slide 8: Judging Criteria & Proof Map
**Title:** Every Rubric Weight Mapped to Verifiable Engineering

| Criterion (Weight) | KhataSetu Implementation | Demo / Test Proof |
|---|---|---|
| **Offline Persistence (20%)** | SQLite op log, single-TX writes, SQLCipher (APK), PIN lock | Airplane mode billing, force-kill reopen, data intact |
| **Sync, Idempotency, Conflicts (25%)** | UUIDv7 ops, `op_receipts`, batch replay, HLC, `knownSeq` | Auto-sync, replay + drop ack, 2-phone conflict + `10/10` scenarios |
| **Ledger & Stock Integrity (20%)** | Append-only ops, derived totals, `foldShop`, SHA-256 checksum | Matching phone/console checksums, `Integrity check` `0 mismatches`, `-1` oversell |
| **Activity History & Audit (15%)** | Same-TX `audit_log`, origin badges, before/after JSON table | **Activity** category filters + modal diff (`Synced from Counter 2`) |
| **Usability (10%)** | Large touch UI kit, Recent Customers, Frequent Grid, Kannada UI | Timed 3-item credit sale under 10 s + Kannada share reminder |
| **Data Privacy (10%)** | Keystore secrets, SQLCipher, token hashing, HTTPS, PII-free logs | **Settings > Privacy** indicators + masked Railway live console |

---

## Slide 9: AI Usage Disclosure & Credits
**Title:** Transparent Multi-Agent Engineering With Strict Guardrails

- **AI Tools Used:**
  - **Claude Code (Anthropic):** System architecture, `plan.md`, `@khata/core` engine & sync protocol, integration (`A0` to `A6`).
  - **Google Antigravity (Gemini models):** Server endpoints, live console, React Native screens, reports, deterministic seeding, scenario scripts, i18n, and documentation.
  - **Open-Source Proxies (Backup):** FreeLLMAPI and OmniRoute used strictly as backup quota providers.
- **Engineering Guardrails:** Automated file-ownership hooks (`ownership.json`), zero-PII rules (`AGENTS.md`), frozen Zod contracts, ESLint boundary rules, and mandatory `npm run verify` on every task.
- **Open-Source & Synthetic Data:** Built with Expo 58, React Native 0.88, Express 5, Zod 4, `@noble/hashes`, Vitest, and `node:sqlite` (full license table in `CREDITS.md`). HLC grounded in Kulkarni et al. (2014). All customers, products, and phone numbers (`9000000001` to `9000000099`) are synthetic.

---

## Slide 10: Team & 4-Track Delivery
**Title:** Built in 24 Hours by 4 Parallel Tracks

| Track | Team Member | Core Ownership Delivered |
|---|---|---|
| **Track A** | Team Lead (`[Name]`) | `@khata/core` contracts, HLC, pure fold, sync client & push/pull server routes, local engine, scenario harness, integration |
| **Track B** | Backend & DevOps (`[Name]`) | Express server hardening, Railway deploy + SSE live console, `cloudflared`/LAN fallbacks, EAS APK build, Sync/Judge/Conflict/Payment/Adjust screens |
| **Track C** | Mobile UI & Security (`[Name]`) | Custom React Native UI kit (17+ components), PIN/biometric security, Setup & Lock gates, Home, Customers, `< 10 s` New Sale, Entry lifecycle, More menu |
| **Track D** | Ledger Features, Data & QA (`[Name]`) | Daily/monthly reports + charts, trilingual reminders + UPI links, Settings & Activity screens, 519-key i18n (`en`/`kn`/`hi`), 60-day seed (`1,976` ops), scenarios `S01` to `S10`, test/demo/QA docs |

**"KhataSetu keeps every rupee, offline."**  
Repository: `https://github.com/SudhanvSK/InnovationIRL`
