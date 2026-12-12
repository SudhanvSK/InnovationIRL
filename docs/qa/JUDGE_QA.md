# KhataSetu Judge Q&A Prep

25 technical and product questions with concise 2 to 4 sentence answers grounded in `plan.md` sections 2, 3.1, and 4 to 7.

---

## Architecture, Operations, and Clocks

### 1. Why sync operations instead of syncing balances?
Syncing raw balances suffers from classic lost updates: if Counter 1 reads ₹800 and sets ₹1,000 while Counter 2 sells ₹300 offline, last-write-wins overwrites one counter's rupees. KhataSetu appends immutable operations (`sale.create`, `payment.create`, `balance.adjust`) with unique client UUIDv7 IDs. Two phones never overwrite each other's sales or payments, and every balance and stock count is derived deterministically from the union of all operations.

### 2. What is an HLC (Hybrid Logical Clock) and how is it formatted?
A Hybrid Logical Clock combines physical time (wall clock with learned server offset) and a logical counter (`PPPPPPPPPPPPP-CCCC-dXXXXXXXXX`: 13-digit ms timestamp, 4-char base36 counter, and 10-char `deviceId`). Because every segment is fixed-width, plain lexicographical string comparison gives a strict total order across all counters, using `deviceId` as the deterministic tie-breaker. Each op's HLC is persisted in `meta.hlc_last` inside the same SQLite transaction as the op so restarts never step backwards.

### 3. How do you detect concurrent edits if you do not trust phone clocks (`knownSeq`)?
Every operation records `knownSeq`, which is the phone's `sync_cursor` (highest `server_seq` pulled so far) when the op was created. Since a phone learns remote operations solely by pulling sequential batches from the server, its causal history is exact: two acknowledged ops `X` and `Y` from different devices are concurrent if and only if `X.serverSeq > Y.knownSeq && Y.serverSeq > X.knownSeq`. Concurrency therefore relies only on monotonic server sequence numbers, never device wall clocks or push arrival order.

### 4. What happens if the server applies a push batch but the acknowledgement is lost (or the app is killed mid-sync)?
Operations remain marked `pending` on the phone until the server response is committed locally in a single SQLite transaction. On retry, the client sends the exact same `opId`s; the server checks its `(shop_id, op_id)` primary key in `op_receipts` and returns `status: "duplicate"` along with the original `serverSeq` without applying anything twice. If the exact `batchId` and request hash are replayed, the server returns the stored `PushResponse` (`replayed: true`), and pull sync also back-fills `server_seq` on any own ops whose ack was lost.

### 5. What happens if the server is down or there is no internet in the shop for hours or days?
Every screen reads from local SQLite projections and writes directly to the local `ops` log in one atomic transaction, with zero network calls on the write path. Merchants can create customers, record credit or cash sales, log payments, adjust stock, view summaries, and compose reminders completely offline across app kills and phone reboots. When the network returns, `SyncEngine` pushes queued ops in ordered batches of 100 with exponential backoff (2 s to 60 s plus jitter).

### 6. What if two phones in the shop can never reach the central server (peer-to-peer sync)?
Our current design assumes phones of a shop sync through one shop sequencer server (`apps/server`) so sequence numbers assign a crisp causality boundary (`knownSeq`). However, because our entire business logic is a pure, commutative set fold sorted by `(hlc, opId)` in `@khata/core`, the op log already supports arbitrary delivery order. Adding direct peer-to-peer sync over Wi-Fi Direct, Bluetooth, or QR batch export is straightforward future work on top of `exportOps` and `applyRemote`.

### 7. How are duplicates prevented across retries, lost acks, and double taps?
Idempotency is enforced at four layers: on the device, `ops.op_id` and `audit_log.op_id` are unique so a pulled op never double-inserts; on the server, `op_receipts(shop_id, op_id)` is written atomically in the same transaction as `INSERT INTO ops` so retried `opId`s return `duplicate`; at batch level, `batches(shop_id, batch_id)` stores the request hash and cached response for packet replays; and at entity level, duplicate `customerId` or `entryId` creates under a new `opId` are rejected `DUPLICATE_ENTITY_ID`.

### 8. What if a phone's clock is wrong by hours or days?
On every push or pull response, the phone learns `clockOffsetMs` from `serverTime` (`serverTime - (sentAt + rtt / 2)`) and applies it to `now`, while HLC `receive()` always advances past remote HLCs (`max(localPt, remotePt, now)`). Even before its first sync, causality still holds because `knownSeq` checks do not use timestamps, and HLC maintains monotonic causal ordering. If a remote HLC is more than 5 minutes ahead of local `now`, the engine still accepts the op, logs a `sync.clock_skew` audit row, and surfaces the offset in Judge panel.

---

## Conflicts, Fold Rules, and Integrity

### 9. How are conflicts shown to the merchant and resolved cleanly?
No data is ever silently dropped: concurrent incompatible edits produce deterministic conflict records (`field`, `stale_adjustment`, `void_vs_correct`, `competing_correction`, `duplicate_payment`, `duplicate_customer`, `oversell`, `archived_with_balance`) stored in SQLite projections. The Conflicts inbox shows plain-English descriptions naming which counters made each change, side-by-side versions, and one-tap actions (`Keep`, `Use other value`, `Make it ₹1,000`, `Void the second one`, `Merge`, or `Acknowledge`). Every resolution emits a `conflict.resolve` op (plus any follow-up op like a compensating adjustment or void) that syncs to all counters so every device converges.

### 10. How are customer balances and product stock computed without drift?
Balances and stock are never stored as mutable counters that drift under concurrent edits: they are pure fold outputs over active entries and moves. A customer's balance is the integer sum of `amount_paise` across their `active` entries (`sale` positive, `payment` negative, `adjustment` signed), grouped under the union-find representative if merged. Product stock is `openingStockMilli + sum(stock.adjust deltas) - sum(qtyMilli across active sale lines)`.

### 11. Why store money in integer paise and quantities in milli-units instead of floats?
JavaScript IEEE-754 floats accumulate rounding errors (such as `0.1 + 0.2 !== 0.3`), and `Intl.NumberFormat` behaves differently across Hermes on Android and Node on the server. By storing all money in integer **paise** (`₹1 = 100 paise`) and all quantities in **milli-units** (`1 kg = 1,000`), every line total (`Math.round((qtyMilli * unitPricePaise) / 1000)`), balance, and stock calculation uses exact integer math. Custom formatting helpers in `@khata/core` (`formatPaise`, `formatQty`) guarantee identical Indian rupee formatting on every runtime.

### 12. How does the audit log stay complete across offline writes, syncs, edits, and restarts?
In `LocalEngine`, every command runs inside a single SQLite `BEGIN ... COMMIT` transaction that inserts the op, updates projections, and writes the `audit_log` row containing `before_json`, `after_json`, device name, origin (`local` or `remote`), and `op_id`. Remote ops arriving during pull generate their own deterministic `audit_log` rows using `describeOp` in `@khata/core`, keyed uniquely on `op_id` so replays never duplicate history. Sync failures, conflict detections, clock skews, and security events (PIN changes, lock events) also append directly to `audit_log`.

### 13. What does the SHA-256 state checksum prove?
`stateChecksum` runs SHA-256 over a sorted canonical serialization of derived state (`customers`: id, balance, archived, mergedIntoId, name, phone; `products`: id, stock, price, archived; `entries`: id, status; `conflicts`: id, open/resolved) after running `foldShop`. If Phone A, Phone B, and the Express server display the exact same 8-character prefix (`d1391254`), it mathematically verifies that all replicas hold the identical balances, inventory, entry statuses, and conflict states without missing or corrupted rows. Furthermore, our on-device **Integrity check** folds all raw `ops` in memory and asserts zero mismatches against every SQL projection table.

### 14. How did you test unseen edge cases and judge scenarios?
We built two layers of verification directly over the real `@khata/core` engine: a 1,000-seed property-based test (`fold.property.test.ts`) where 3 virtual counters perform randomized edits, offline windows, dropped acks, and invalid ops and verify identical checksums under shuffled and duplicated replays, plus a scenario runner (`npm run scenarios`) that spins up virtual phones over real HTTP against our Express server (both in-process and live Railway) to prove all 10 judge scenarios (`S01` to `S10`) pass end-to-end.

### 15. What is encrypted and where are keys and tokens stored?
In the Android release APK (`expo-sqlite` with `useSQLCipher: true`), the local SQLite database (`khata.db`) is encrypted at rest using a 256-bit key stored in Android Keystore via `expo-secure-store` (`ks.dbkey`). Device bearer tokens (`ks.token`) and PBKDF2-hashed PIN records (`ks.pin`) also live in `SecureStore`, while the Express server only stores `sha256(deviceToken)` in SQLite and uses HTTPS to Railway (with plain `http` allowed only on the LAN fallback, flagged with a red `Not encrypted (LAN)` badge). Server logs and SSE console streams redact secrets and never print customer names or phone numbers.

### 16. What if a counter phone is stolen or lost?
Anyone picking up the phone hits the mandatory PIN/fingerprint `LockScreen` (locks after 60 seconds in background and enforces a 30-second lockout after 5 wrong attempts), while `khata.db` is SQLCipher-encrypted and credentials live in hardware-backed Android Keystore. From the shop server or console, the owner can immediately call `POST /admin/devices/:id/revoke` so any sync push or pull from that stolen device is rejected with `401` (`unauthorized`). Because all previously synced ops remain safely on the server and other counters, no shop history is lost.

---

## Stack, Scale, Usability, and Edge Cases

### 17. Why Expo + React Native + SQLite instead of Firebase or a sync SaaS like PowerSync?
Managed sync SaaS platforms hide conflict resolution behind black-box server rules and require custom native SDKs or network assumptions that judges explicitly ask us to build and explain. With Expo SDK 58, `expo-sqlite` (synchronous API + SQLCipher plugin), and Express 5 + Node 22 built-in `node:sqlite`, both phone and server execute identical SQL semantics and the exact same pure TypeScript `@khata/core` package. We built our own lightweight UI kit over core React Native primitives so builds are fast, dependency bloat is minimal, and zero black-box magic sits between writes and projections.

### 18. How big can the shop data get, and how does performance scale?
After each local write or sync batch, `projector.ts` performs an incremental refold: it only re-queries and refolds the affected customers and products touched by that batch (`projectLocalAppend` fast path for clean local writes), while only running a full `foldShop` checksum on demand or when cached op counts change. Our `D10` 60-day generator produces `1,976` ops (`1,677` entries) in ~1.5 s, and `A9` benchmarks pulling and projecting `5,000` ops on a device well within 15 s.

### 19. How are Kannada, Hindi, and real kirana usability supported?
Shopkeepers switch live between **English**, **ಕನ್ನಡ (Kannada)**, and **हिन्दी (Hindi)** in **Settings** (`519` used keys verified by `npm run i18n:check` with zero missing translations or `{param}` mismatches). **Home** puts large 72 px targets for **New sale** and **Receive payment**, plus one-tap **Quick sale** chips for recent customers and a 3-column grid of top 12 frequent products so a 2-item regular sale completes in under 10 seconds. Itemized customer payment reminders share directly in all three languages with a pre-filled demo `upi://pay` link and include only that single customer's entries.

### 20. What did AI tools do, and what did the engineering team own and verify?
Track A used Claude Code for architecture, `plan.md`, `@khata/core` engine/sync protocol, and integration; Tracks B, C, and D used Google Antigravity with Gemini models (and FreeLLMAPI/OmniRoute backup models) for server routes, console UI, mobile screens, reports, deterministic seeding, and docs. Every agent worked strictly inside ownership boundaries enforced by `ownership.json`, Git pre-commit hooks, ESLint import boundaries, and `npm run verify` (`typecheck`, `lint`, `268` automated tests, and `10/10` live scenarios). Every team member reviewed, tested on real Android phones, and can walk through the codebase and sync guarantees directly.

### 21. What happens during a partial batch failure where one op is invalid and another op depends on it?
On `POST /v1/sync/push`, the server processes each op sequentially inside its own transaction (`op_receipts` + validation + `ops` insert) so one malformed op never crashes or rolls back valid ops in the same batch. In Scenario `S08`, pushing `[validSale, malformedOp, validPayment, badCustomerY, saleForCustomerY]` applies the two valid ops, rejects `malformedOp` and `badCustomerY` with `INVALID_SCHEMA`, and rejects `saleForCustomerY` with `UNKNOWN_REFERENCE` because `customerY` was never admitted. Both phone and server stay identical: rejected ops are marked `rejected` in the phone's outbox, audited as `Rejected by server`, and excluded from all folds.

### 22. How do two devices handle selling the very last unit of stock offline at the same time?
Inventory deductions commute cleanly as sums over active sale lines rather than rejecting offline checkouts at a kirana counter when stock is `1`. When Counter 1 sells `1 pc` on credit and Counter 2 sells `1 pc` walk-in cash offline, both sales remain `active` so no money is lost; on sync, stock computes to `-1 pcs` (`isNegative: true`). Replaying product moves in canonical `(hlc, opId)` order detects the exact crossing sale and creates an `oversell:<productId>:<entryId>` conflict prompting the merchant to restock (`adjustStock`) and acknowledge.

### 23. What happens when one counter voids an entry while another counter corrects it offline?
In `@khata/core`, a void (`entry.void`) acts as a tombstone: regardless of whether the void or the `entry.correct` has the higher HLC or arrives first at the server, the original entry becomes `voided`, the replacement becomes `conflict_voided`, customer balance returns to pre-entry state (`0`), and stock is restored. Both devices surface a `void_vs_correct:<rootId>` card showing the void reason alongside the discarded correction, allowing the merchant either to keep the void (`accept`) or re-create the corrected entry as a new op (`apply_alternative`).

### 24. How do stale balance adjustments commute safely with unseen offline sales or payments?
Instead of overwriting a customer's ledger with a raw balance integer, `balance.adjust` computes and stores `deltaPaise = targetBalancePaise - expectedBalancePaise` alongside what the author saw (`expectedBalancePaise`). Applying `balance.adjust` as a delta means an unseen concurrent sale of ₹300 on Counter 2 survives (`₹800 seen + ₹200 delta + ₹300 sale = ₹1,300`). Any concurrent ledger op on that customer also raises `stale_adjustment:<entryId>`, offering one-tap buttons to either **Keep ₹1,300** or **Make it ₹1,000** (which writes a compensating `-₹300` adjustment op).

### 25. What is on the roadmap after the hackathon?
Because the append-only op log and `@khata/core` already separate domain rules from transport and rendering, future extensions plug in cleanly: (1) WhatsApp Business API delivery for one-tap automated credit reminders, (2) live UPI collect intents and webhook payment verification replacing the demo `upi://pay` link, (3) Kannada/Hindi voice entry parsed into draft `SaleInput` carts, (4) GST-ready thermal invoice printing, and (5) local peer-to-peer sync over Wi-Fi Direct / QR packet exchange when internet is completely absent for days.

---

## Team Explanation Readiness Checklist (Before Judging)

Every team member can explain **both** their own track implementation **and** `plan.md` **Section 4 (Architecture)**, **Section 6 (Sync Protocol: HLC, `knownSeq`, Push/Pull Idempotency)**, and **Section 7 (Fold Rules, 10 Scenarios, Convergence)**:

- [ ] **Track A:** Can explain `@khata/core` (`foldShop`, `LocalEngine`, `runSyncCycle`), `plan.md` 4, 6, 7, and SQLCipher + App wiring.
- [ ] **Track B:** Can explain Express 5 endpoints, `op_receipts` / `batches` push guarantees, SSE live console masking, Railway + fallback hosting, EAS APK build, and `plan.md` 4, 6, 7.
- [ ] **Track C:** Can explain the zero-bloat UI kit, `< 10 s` New Sale flow, PIN/biometric security (`SecureStore`), Customer/Entry lifecycle, and `plan.md` 4, 6, 7.
- [ ] **Track D:** Can explain integer-math Reports (`daily`/`monthly`), isolated multilingual Reminders + demo UPI, Activity before/after audit, 60-day `seed-ops.json`, all 10 scenarios (`npm run scenarios`), and `plan.md` 4, 6, 7.
