# KhataSetu

**Offline-first merchant credit ledger and inventory app**
HackIgnite 1.0 · Problem Statement PS05 · Android app

> **Status (12 Dec, 5:30 PM): Phase 0 done.** The repo, tooling, contracts and skeletons of every part are in place and tested. Feature work starts now on four parallel tracks. Nothing in the feature checklist below is claimed as done until it is ticked.

KhataSetu is an Android app for neighbourhood shops. It keeps the customer credit book (*khata*), sales, payments and stock in one place, and it works with no internet. Every change is saved on the phone first. When the network comes back, the phone syncs with a small server, and two counters (two phones in the same shop) end up with exactly the same balances and stock.

---

## The problem

Small shops keep credit in paper notebooks. Paper gets lost, totals are added by hand, and apps that need a steady internet connection fail exactly where the network is weak. Shops with two counters also need both phones to agree on every customer's balance, even when both were offline.

## How it works

- **Operations, not balances.** Every change (a sale, a payment, a stock count) is an immutable operation with a unique ID made on the phone. Phones and server only ever add operations; they never edit one.
- **Same operations, same result.** Balances, stock, entry status and conflicts are computed from the set of operations, sorted in one fixed order (a hybrid logical clock plus the operation ID). Any device with the same operations shows the same numbers, down to a SHA-256 checksum.
- **Safe retries.** The server stores a receipt for every operation ID, so a retried or replayed upload never creates a duplicate.
- **Conflicts are shown, not hidden.** Two counters editing the same customer, overselling the last unit, a duplicate payment and similar cases are detected the same way on every device, and the shopkeeper resolves them on a conflict card.
- **Money is integer paise.** Quantities are integer thousandths of a unit. No floating point in stored amounts.

```mermaid
flowchart LR
    A[Phone: Expo app] -->|write| B[(SQLite on phone: ops + projections)]
    B -->|push pending ops| C[Server: Express + node:sqlite]
    C -->|per-op results + server seq| B
    C -->|pull new ops + checksum| B
    C --> D[Live console for judges]
```

Full design: [plan.md](plan.md) (sections 4 to 7).

## Tech stack (pinned)

| Layer | Choice |
|---|---|
| App | Expo SDK 58, React Native 0.88, React 19.3, TypeScript 6 |
| Navigation | expo-router 58 |
| Local database | expo-sqlite 58 (sync API, SQLCipher in the APK) |
| Shared logic | `@khata/core`: pure TypeScript, zod 4 contracts, @noble/hashes |
| App state | zustand 5 (UI and session state only) |
| Server | Express 5 on Node 22 with the built-in `node:sqlite` |
| Tests | vitest 4 |
| Hosting and build | Railway (Docker), EAS Build for the APK |

Exact versions are frozen in `package-lock.json`. Details and snippets: [docs/LIBRARY_NOTES.md](docs/LIBRARY_NOTES.md).

## Repository layout

```text
hackignite/
├── packages/
│   ├── core/        # contracts, money/qty/time helpers, fold, local engine, sync client (shared by app, server, tests)
│   ├── reports/     # daily and monthly summaries, reminder text
│   ├── seed/        # synthetic demo data and generator
│   └── scenarios/   # scripted sync scenarios and runner
├── apps/
│   ├── mobile/      # Expo app (routes in app/, code in src/)
│   └── server/      # Express server, sync endpoints, console page
├── docs/            # setup, recovery, library notes, track briefs
├── progress/        # one progress file per track
├── scripts/         # commit checks and the task helper
└── plan.md          # master plan (single source of truth)
```

## What is done (Phase 0)

- [x] npm workspaces, TypeScript, ESLint with import-boundary rules, vitest, `npm run verify`.
- [x] Commit hook and CI: task-ID commit messages, per-track file ownership, no AI attribution lines.
- [x] `@khata/core` contracts: operations, API, view models, write and read API types (zod 4).
- [x] Core helpers, fully tested: money formatting and parsing, quantities, hybrid logical clock, UUIDv7 IDs, IST dates, hashing, phone and name helpers.
- [x] Device database schema and migrations; golden customer list query with tests; dev fixtures.
- [x] Server skeleton: database, device auth, `/health` and `/v1/devices` with tests, Dockerfile.
- [x] App skeleton: all routes, tab layout, UI kit basics, customer list screen, data hooks, write API stubs. Bundles for Android.
- [x] Report, seed and scenario package skeletons.

## Feature checklist (PS05)

Ticked only after it works on a phone and its tests pass.

**Offline ledger and inventory**
- [ ] Customers, credit sales, cash sales, payments, partial payments, offline.
- [ ] Balances and stock correct after closing and reopening the app offline.
- [ ] Bills with several products; stock deducted in the same transaction.
- [ ] Manual stock adjustments with history; low-stock alerts.

**Sync, idempotency, conflicts**
- [ ] Push and pull with per-operation results; retries never duplicate.
- [ ] Same checksum on both phones and the server after sync.
- [ ] Conflict detection and resolution cards (10 scenarios in plan.md 7.3).

**Reminders, summaries, history**
- [ ] Itemised payment reminders in English, Kannada and Hindi; share or copy; demo UPI link.
- [ ] Daily and monthly summaries.
- [ ] Full activity history, including sync events and conflict resolutions.

**Security**
- [ ] PIN and fingerprint lock, auto-lock, encrypted database in the APK.

## Run it

Prerequisites: Node.js 22 (at least 22.13), Git, an Android phone with Expo Go for SDK 58. Full steps: [docs/SETUP.md](docs/SETUP.md).

```
git clone https://github.com/SudhanvSK/InnovationIRL.git hackignite
cd hackignite
npm ci
npm run verify        # typecheck + lint + tests, ends with "verify: OK"
npm run dev:server    # http://localhost:8787/health
npm run dev:app       # scan the QR code with Expo Go
```

In the app (before the real setup screen lands): tap "Skip setup (dev)", then More > Judge panel > Insert dev fixtures to see sample customers.

## Team workflow

Four tracks work in parallel: A (core, sync, integration) on `main`, and B (server, console, deployment), C (app screens), D (reports, seed data, tests, demo) on `track/b`, `track/c`, `track/d`. Rules for people and AI agents: [AGENTS.md](AGENTS.md). Recovery steps: [docs/RECOVERY.md](docs/RECOVERY.md).

## Privacy

- Only synthetic data: phone numbers 9000000001 to 9000000099, made-up names.
- No secrets in the repo: `.env` files, admin keys, join secrets and tokens stay out of git. `.env.example` has placeholders only.
- The server stores only hashes of device tokens and join secrets. Logs and the console mask names and phone numbers.

## Acknowledgement

Built for **HackIgnite 1.0, PS05: Offline-First Merchant Credit Ledger and Inventory App**.
