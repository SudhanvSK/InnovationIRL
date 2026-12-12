# KhataSetu: Checkpoint 1 Deck (CP1)

Target presentation time: 6:00 PM IST (due to Track A by 5:45 PM).
Build the slides and export to `docs/slides/CP1.pdf`, and export the Mermaid diagrams from `plan.md` section 4 via https://mermaid.live to `docs/slides/img/`:
- `docs/slides/img/architecture.png` (`plan.md` section 4.1)
- `docs/slides/img/data-model.png` (`plan.md` section 5.1)
- `docs/slides/img/sync-push-pull.png` (`plan.md` sections 4.3 and 4.4)

---

## Slide 1: Problem and Mission

**Title:** KhataSetu: Offline-First Merchant Credit Ledger and Inventory

**Subtitle / One-liner:**
"KhataSetu keeps every rupee, offline."

**The Reality in Kirana Stores:**
- Paper khatas get lost, damaged, or miscalculated during busy hours.
- Mobile networks drop inside shops, stalling cloud-only billing apps.
- Two counters (owner and staff) must share one ledger without double-counting or overwriting each other.

**PS05 Must-Have Features:**
1. **Offline local persistence:** Save customers, credit sales, payments, and stock in an on-device SQLite database with zero network dependency.
2. **Deterministic sync and idempotency:** Queue mutations with unique IDs and timestamps, replay safely without duplicates, and resolve offline conflicts cleanly.
3. **Inventory-linked billing:** Deduct sold quantities automatically during billing and trigger configurable low-stock alerts.
4. **Payment reminders and summaries:** Build editable, itemized customer reminders plus daily and monthly credit and cashflow summaries.
5. **Complete audit trail:** Record every sale, payment, stock change, edit, sync, and resolution with timestamps and before/after values offline and online.

**Speaker Notes:**
Neighborhood kirana merchants rely on informal credit (khata) and fast counter billing. When the network drops, cloud apps freeze; when two phones work offline, naive syncing loses entries or duplicates payments. KhataSetu treats the phone's local SQLite op log as the source of truth so every rupee is captured in under 10 seconds offline and converges deterministically when reconnected.

---

## Slide 2: Solution and Scoring Map

**Title:** How KhataSetu Meets Every Evaluation Criterion

| Criterion (Weight) | What We Build | Where Proven in Demo |
|---|---|---|
| Offline persistence and restart (20%) | SQLite op log + derived projections, atomic TX per write, SQLCipher in APK, PIN/biometric lock | Airplane mode on, record entries, kill app, reopen |
| Sync, idempotency, conflicts (25%) | Client UUIDv7 ops, server receipts, batch replay, HLC ordering, `knownSeq` concurrency, conflict inbox | Reconnect, replay last batch, 2-phone conflict |
| Ledger and inventory integrity (20%) | Append-only entries, derived balances and stock, integrity check and full rebuild, SHA-256 checksum | Integrity check button, oversell -1 flag |
| Activity history and audit (15%) | Audit row in same TX as every op, plus sync, conflict, and security events with before/after JSON | Activity tab, per-customer history |
| Usability (10%) | Large touch targets, recent customers, frequent items grid, Kannada UI toggle | Timed credit sale under 10 seconds |
| Data privacy (10%) | PIN + biometric lock, SecureStore secrets, SQLCipher, device tokens, HTTPS, PII-free logs, isolated reminders | Settings > Privacy, masked live console |

**Three High-Impact Differentiators:**
1. **Live sync console + matching checksums:** Server SSE feed shows every batch, duplicate, and conflict live; phone and server display the exact same SHA-256 state checksum.
2. **Scenario runner with virtual phones:** One command spins up 3 virtual phones running `@khata/core` against the server across 10 judge scenarios and 1,000 shuffled replays.
3. **Localized reminders + simulated UPI link:** Editable English, Kannada, and Hindi itemized reminders with a demo `upi://pay` link and Kannada UI toggle for Hubballi merchants.

**Speaker Notes:**
Every item in the rubric maps directly to verifiable behavior in our architecture. Instead of asking judges to trust that sync works, our live console and SHA-256 state checksums let anyone verify convergence in one glance, backed by a scenario runner that runs 1,000 random orderings.

---

## Slide 3: System Architecture

**Title:** One Shared Pure TypeScript Core Across Phone, Server, and Tests

**Diagram:** Insert `docs/slides/img/architecture.png` (`plan.md` 4.1)

**One Line per Component:**
- **Screens and Lock gate (Expo / React Native):** Thin UI screens and PIN/biometric gate calling domain commands and read hooks.
- **Domain commands and Data hooks:** Synchronous write API returning typed `Result<T>` values and reactive hooks that re-query on every write or sync.
- **`@khata/core` local engine:** Pure TypeScript validation, HLC clock, fold rules, and SHA-256 checksum shared identically across phone, server, and tests.
- **SQLite + SQLCipher (`khata.db`):** WAL database storing the append-only `ops` log, projections, `audit_log`, and sync `meta`.
- **SecureStore and Sync engine:** Android Keystore secrets paired with a single-flight HTTPS push/pull loop.
- **Express 5 + `node:sqlite` server:** `/v1/sync/push` and `/v1/sync/pull` endpoints running core `validateOp` and `foldShop`.
- **Event bus and Live console (SSE):** Real-time masked event stream showing batches, duplicates, conflicts, and state checksums.
- **Scenario runner:** 3 virtual phones running the exact `@khata/core` device code over HTTP against the server.

**Speaker Notes:**
The key architectural choice is putting 100% of business rules in `@khata/core` as pure TypeScript. Because the Android phone, the Express server, and our automated scenario runner all execute the same fold and validation functions, the client and server cannot disagree on balances, stock, or conflict detection.

---

## Slide 4: Data Model (Append-Only Op Log)

**Title:** Append-Only Operations, Rebuildable Projections, Integer Money

**Diagram:** Insert `docs/slides/img/data-model.png`

**Core Design Principles:**
- **Immutable `ops` log:** Every change is an append-only op with client UUIDv7 `op_id`, Hybrid Logical Clock `hlc`, and `known_seq` cursor. Ops are never edited or deleted.
- **Rebuildable projections:** `customers`, `products`, `entries`, `entry_lines`, `stock_moves`, and `conflicts` are pure projections rebuilt from `ops` at any time.
- **Atomic local transaction:** Every write inserts into `ops`, updates projections, writes an `audit_log` row (with `before_json` and `after_json`), and advances `hlc_last` in one SQLite `BEGIN ... COMMIT` block.
- **Exact integer math:** Money is integer **paise** (`₹1 = 100 paise`) and quantities are **milli-units** (`1 kg = 1000`), eliminating floating-point drift.

**Core Tables:**
- `ops`: replicated operation log (`op_id`, `local_seq`, `hlc`, `known_seq`, `type`, `payload`, `sync_status`, `server_seq`)
- `entries`: active, voided, and corrected ledger entries (`amount_paise` signed, `root_id`, `day_key` in IST)
- `customers`: current balance, credit totals, limit, and merge target
- `products`: unit price, derived `stock_milli`, `low_stock_milli`, and `sold_count`
- `audit_log`: append-only activity trail keyed uniquely by `op_id` so replays never duplicate history

**Speaker Notes:**
Storing immutable operations instead of mutable balances makes offline edits and crash recovery simple. Killing the app mid-write rolls back cleanly; after commit, the op, the balance update, and the audit record all exist together. Any device or server can wipe projections and rebuild the exact same state from `ops`.

---

## Slide 5: Sync Protocol and 10 Conflict Scenarios

**Title:** Idempotent Push/Pull and Deterministic Conflict Resolution

**Diagram:** Insert `docs/slides/img/sync-push-pull.png`

| # | Scenario | Deterministic Rule | What the Merchant Sees |
|---|---|---|---|
| 1 | Same customer edited on 2 phones offline | Per-field LWW by `(HLC, deviceId)`; same-field concurrent edit raises `field` conflict | Different fields merge; same field shows card with both values to keep or swap |
| 2 | Entry corrected on 1 phone, voided on another | Void wins (tombstone); correction becomes `conflict_voided` | Sale shown voided, balance 0, card to keep void or restore corrected sale |
| 3 | Last unit sold on 2 phones offline | Both sales kept; stock sums to `-1`; `oversell` flagged at crossing op | Red `-1` stock and oversell card with "Record restock" and "Acknowledge" |
| 4 | Same payment entered on 2 counters | Both kept; concurrent same-customer same-amount pair flagged | Card "Possible duplicate payment" with "Void the second one" or "Both are real" |
| 5 | Stale balance adjustment offline | Stored and applied as delta (`target - seen`); concurrent entry raises `stale_adjustment` | Both changes reflected (`₹1,300`); card offers "Keep ₹1,300" or "Make it ₹1,000" |
| 6 | Device clock wrong by hours or days | Ordered by HLC (corrected time + last seen HLC); concurrency uses `knownSeq` | Correct entry order, "clock was off" badge, corrected vs device time in Judge panel |
| 7 | App killed mid-sync or ack lost | Ops stay `pending`; retry sends same `opId`; server `op_receipts` returns `duplicate` + seq | No duplicates; sync log shows "already applied (duplicate)"; console shows yellow row |
| 8 | Partial batch failure | Per-op validation; invalid op rejected, valid ops kept, dependents rejected | Sync screen lists rejected op and reason; audit row logs rejection |
| 9 | Same customer created on 2 phones offline | Both kept; concurrent matching phone/name flagged; merge uses union-find (earliest ID) | Card "Possible duplicate" with "Merge" or "Different people"; balances combine |
| 10 | Network flapping or airplane mode toggled | Single-flight cycle, 15s timeout, backoff, atomic pull cursor inside local TX | "Offline, 3 pending" -> "Syncing" -> "Verified", zero duplicates |

**Speaker Notes:**
Notice how every conflict is detected using `knownSeq` and `serverSeq`, never raw device wall clocks. When two counters make conflicting edits offline, neither edit is silently lost: deterministic rules compute one consistent state everywhere while surfacing clear, plain-language cards for the merchant to review.

---

## Slide 6: Why It Converges and Checkpoint 1 Status

**Title:** Mathematical Convergence Proof and Current Progress

**Why Two Replicas Always Converge:**
1. **Growing op set:** Every change is an immutable op with a unique ID. Set union is commutative, associative, and idempotent, so syncing in any order yields the **exact same op set**.
2. **Pure canonical fold:** Every replica sorts ops by `(hlc, opId)` and applies pure fold rules. **Same set, same order, same state.**
3. **Clock-independent conflict detection:** Concurrency depends only on `knownSeq` and `serverSeq` carried with the ops, never local wall clocks.
4. **Resolutions are ops too:** Resolving a conflict emits a new op that replicates and folds identically everywhere.
5. **Continuous verification:** Phone and server compute a SHA-256 state checksum that must match after sync, tested across 10 scenarios and 1,000 random shuffles.

**Checkpoint 1 Status (6:00 PM Target, verify live details before presenting):**
- **Running today:** App skeleton opening on team phones (Expo Go SDK 58), server `/health` endpoint on Railway, and `@khata/core` library and contract tests passing.
- **Parallel 4-Track Execution:**
  - **Track A (Lead):** `@khata/core` contracts, fold engine, sync protocol, local engine, scenario harness, integration.
  - **Track B:** Express server, Railway deploy, SSE live console, simulation endpoint, Judge/Sync/Conflict screens.
  - **Track C:** UI kit on React Native core, PIN/biometric security, Home, Customers, New Sale, Payment, Products.
  - **Track D:** Seed data (25 Hubballi customers, 40 products, 60-day generator), daily/monthly summaries, localized reminders + UPI link, audit log, settings, scenarios, docs.

**AI Disclosure:**
`AI tools used: Claude Code, Google Antigravity (disclosed in README).` All architecture, code, and tests are reviewed and understood by team members.

**Speaker Notes:**
Because all replicas share the same pure fold function and op set, convergence is guaranteed by design and proven continuously by comparing SHA-256 checksums on the phone and the server console. Next up after Checkpoint 1: completing the core fold and server sync (Tracks A and B), core billing screens (Track C), and localized reports and seed generation (Track D).
