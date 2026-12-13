# KhataSetu

**Offline-first merchant credit ledger and inventory app that keeps every rupee, offline.**  
HackIgnite 1.0, Problem Statement PS05, Android app, by **Team InnovationIRL** (KLE Technological University, Hubballi).

## Problem and Solution

Small neighbourhood shops keep customer credit (*khata*) in paper notebooks. Paper gets lost, manual totals slip, and cloud-only billing apps freeze whenever mobile data drops inside a shop. Shops with two counters also need both phones to agree on every balance and stock count even when offline.

- **Offline-first writes:** Every sale, payment, customer edit, and stock move saves first in an on-device SQLite (SQLCipher in APK) database with zero network dependency.
- **Deterministic multi-counter sync:** Shared pure TypeScript rules in `@khata/core` replay an append-only operation log so every phone and the server converge to the exact same state and SHA-256 checksum.
- **Merchant tools built in:** Itemized payment reminders in English, Kannada, and Hindi with a demo UPI link, daily and monthly summaries, and a full before/after activity audit trail.

## Links

[Download the Android APK](https://github.com/SudhanvSK/InnovationIRL/releases/tag/v1.0)

| Resource | Link / Status |
|---|---|
| Repository | https://github.com/SudhanvSK/InnovationIRL |
| Sync server | https://innovationirl-production.up.railway.app |
| Live judge console | https://innovationirl-production.up.railway.app/console |
| Final presentation PDF | [docs/slides/final.pdf](docs/slides/final.pdf) |
| Demo video | Pending (recorded after final APK verification) |

## Features Mapped to Judging Criteria

| Criterion (weight) | What we built | Proven in demo |
|---|---|---|
| **Offline persistence and restart (20%)** | SQLite op log + projections, atomic single-TX writes, SQLCipher in APK, PIN/biometric lock | Airplane mode on, record sale/payment, kill app, reopen |
| **Sync, idempotency, conflicts (25%)** | Client UUIDv7 ops, server `op_receipts`, batch replay, HLC order, `knownSeq` concurrency, conflict inbox | Reconnect, replay last batch, two-phone conflict |
| **Ledger and inventory integrity (20%)** | Append-only entries, derived balances and stock, integrity check + rebuild, SHA-256 checksum | Integrity check button, red `-1` oversell flag |
| **Activity history and audit (15%)** | Audit row written in the same TX as every op, plus sync, conflict, and security events with before/after JSON | Activity tab, detail modal |
| **Usability (10%)** | Large touch targets, recent customers, frequent products grid, Kannada UI toggle | Timed regular credit sale under 10 seconds |
| **Data privacy (10%)** | PIN + fingerprint lock, SecureStore keys, SQLCipher, device tokens, HTTPS, PII-free logs, single-customer reminders | Settings > Privacy screen, masked live console |

### Feature checklist (PS05)

Ticked only after each item works on a phone and passes its tests.

- [ ] Offline customer creation, credit sales, cash sales, payments, and partial payments
- [ ] Balances and stock intact after closing and reopening the APK offline
- [ ] Multi-item cart billing with automatic stock deduction and low-stock alerts
- [ ] Push and pull sync with idempotent retries, batch replay, and matching SHA-256 checksums
- [ ] Conflict detection and resolution across all 10 judge scenarios
- [ ] Itemized reminders in English, Kannada, and Hindi with demo UPI link
- [ ] Daily and monthly summaries with interactive bar chart
- [ ] Full activity audit log with before/after diff view
- [ ] PIN and fingerprint lock with encrypted APK storage

## How Sync Works

- **Operations, not balances:** Every mutation is an immutable operation (`opId` UUIDv7, `hlc`, `knownSeq`) appended on the phone.
- **Idempotent push:** The server keeps `op_receipts` per `(shop, opId)` and stored batch responses so retries and replays never duplicate entries.
- **Canonical replay:** Every device sorts ops by `(hlc, opId)` and runs the pure `foldShop` function to derive balances, stock, and conflicts.
- **Clock-free concurrency:** Concurrent edits are detected from `knownSeq` and `serverSeq`, never raw device wall clocks.
- **Merchant-visible conflicts:** Competing edits, oversells, duplicate payments, and stale adjustments surface as review cards; resolutions emit new ops that sync everywhere.

### Why Two Devices Always Converge

1. Replicas only add immutable operations to a set; set union is commutative, associative, and idempotent, so syncing in any order produces the exact same op set.
2. Projections are a pure function over that op set sorted by `(hlc, opId)`: same set plus same order yields identical state.
3. Conflict detection depends only on replicated sequence numbers (`knownSeq`, `serverSeq`), not local wall clocks.
4. Merchant conflict resolutions are operations too, so they replicate and fold identically everywhere.
5. Phone and server verify convergence live by comparing SHA-256 state checksums, backed by 10 scripted scenarios and 1,000 shuffled replays. *(Assumption: devices of a shop sync through one shop server; peer-to-peer sync is future work.)*

## Architecture

```mermaid
flowchart LR
  subgraph Phone["Android phone (Expo / APK)"]
    UI["Screens (C, B, D)"] --> DOM["domain commands (A)"]
    UI --> HOOKS["data hooks (A)"]
    DOM --> CORE["@khata/core local engine"]
    HOOKS --> CORE
    CORE --> SQL[("SQLite + SQLCipher<br/>ops | projections | audit_log | meta")]
    SYNC["sync engine (A)"] --> CORE
    SYNC -->|"HTTPS push / pull"| API
    LOCK["PIN / biometric gate (C)"] --> UI
    KEYS["SecureStore: token, DB key, PIN hash"] --- SYNC
  end
  subgraph Server["Server (Railway, Node 22, Express)"]
    API["/v1/sync/push, /v1/sync/pull (A)"] --> VAL["core validateOp (A)"]
    VAL --> SDB[("node:sqlite<br/>ops | op_receipts | batches | devices | sync_events")]
    API --> FOLD["core foldShop + checksum (A)"]
    API --> BUS["event bus (B)"]
    BUS -->|SSE| CONSOLE["Live console page (B)"]
    ADMIN["register, summary, simulate, scenarios (B)"] --> SDB
  end
  RUNNER["Scenario runner: 3 virtual phones running the same @khata/core code"] -->|HTTP| API
```

## Tech Stack

| Layer | Choice |
|---|---|
| Mobile app | Expo SDK 58 (`58.1.3`), React Native `0.88.2`, React `19.3.0`, TypeScript `6.0.3` |
| Navigation & state | `expo-router` `58.1.0`, `zustand` `5.1.0` (UI and lock state only) |
| Local DB & security | `expo-sqlite` `58.0.19` (SQLCipher in APK), `expo-secure-store`, `expo-local-authentication`, `expo-crypto` |
| Shared core | `@khata/core` (pure TypeScript, `zod` `4.6.7`, `@noble/hashes` `1.8.2`) |
| Server | Express `5.3.0` on Node.js 22 LTS with built-in `node:sqlite`, `tsx` `4.23.15` |
| Testing & lint | `vitest` `4.1.12`, ESLint `9.39.5` (`eslint-config-expo` `58.0.4`) |
| Hosting & builds | Railway (Docker) with Cloudflare quick tunnel fallback; Expo EAS Build (APK) |

## Repository Layout

```text
hackignite/
├── packages/
│   ├── core/        # contracts, money/qty/time helpers, fold, local engine, sync client
│   ├── reports/     # daily/monthly summaries and localized reminder text
│   ├── seed/        # synthetic Hubballi customers/products and deterministic op generator
│   └── scenarios/   # multi-device scenario harness and S01-S10 scripts
├── apps/
│   ├── mobile/      # Expo SDK 58 Android app (app/ routes, src/ features & screens)
│   └── server/      # Express 5 sync server, admin routes, live SSE console
├── docs/            # setup, recovery, library notes, slides, QA test cases, track briefs
├── progress/        # per-track progress and handoff logs
├── scripts/         # commit ownership checks and task CLI
└── plan.md          # master design and contracts
```

## Run It

Prerequisites: Node.js 22 (`>= 22.13.0`), Git, and Expo Go for SDK 58. Full setup: [docs/SETUP.md](docs/SETUP.md).

```bash
git clone https://github.com/SudhanvSK/InnovationIRL.git hackignite
cd hackignite
npm ci
npm run verify        # typecheck + lint + tests, ends with "verify: OK"
npm run dev:server    # http://localhost:8787/health
npm run dev:app       # scan QR code with Expo Go SDK 58
```

## Testing

- **Full automated check:** `npm run verify` runs `typecheck`, `eslint .`, and `vitest run` across all workspaces (`39` test files, `269` tests passing, plus `1` manual performance test skipped).
- **10 judge scenarios:** `npm run scenarios` passes `10/10` (`S01` to `S10`) both in-process and live against the Railway server (`https://innovationirl-production.up.railway.app`).
- **Manual APK test suite:** [docs/demo/TEST_CASES.md](docs/demo/TEST_CASES.md) (42 cases covering offline persistence, sync, idempotency, conflicts, integrity, inventory, audit, reminders, summaries, privacy, and usability).
- **Demo and Q&A docs:** [docs/demo/DEMO_SCRIPT.md](docs/demo/DEMO_SCRIPT.md), [docs/demo/BACKUP.md](docs/demo/BACKUP.md), [docs/qa/JUDGE_QA.md](docs/qa/JUDGE_QA.md), and [docs/slides/final.pdf](docs/slides/final.pdf).

## Privacy and Security

- Synthetic seed data only: all 25 customers, 40 products, 1,976 60-day ops, and fake `9000000001` to `9000000099` phone numbers were made by the team (`packages/seed`).
- No secrets in git: `.env` files, admin keys, join secrets, and device tokens are never committed (`.env.example` holds placeholders only).
- Server logs and the live console store and stream opaque IDs only, never customer names or phone numbers.
- Customer reminders contain only that single customer's active entries, with no phone numbers or internal notes.
- Device secrets (PIN hash, SQLCipher DB key, device bearer token) stay in Android Keystore via `expo-secure-store`.

## Team and AI Disclosure

**Team InnovationIRL**, KLE Technological University, Hubballi:

| Member | Track & Role |
|---|---|
| **Aniruddh Naik** | Track A: core sync engine, conflict resolution, data integrity, integration |
| **Sudhanv Kulkarni** | Team lead; Track B: backend, deployment, live console, sync and judge screens |
| **Abhishek Kuri** | Track C: app screens, UI kit, PIN and fingerprint lock |
| **Sagar Narasannavar** | Track D: summaries, reminders, activity, settings, seed data, test scenarios, docs |

AI disclosure: Claude Code (Anthropic) was used on Track A, and Google Antigravity on Tracks B, C, and D. Every team member reviewed the output and can explain the code and architecture. Full library versions, licenses, synthetic data notes, and AI attributions are in [CREDITS.md](CREDITS.md).

## License

MIT
