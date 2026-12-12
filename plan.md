# KhataSetu: master plan (PS05 Offline-First Merchant Credit Ledger and Inventory)

> plan.md is the single source of truth. Track briefs (docs/tracks/) copy from it. If they ever disagree, plan.md wins.
> Only Track A edits plan.md, the briefs, AGENTS.md, CLAUDE.md and every file listed as a contract.
> Written 12 Dec 2026, 3:00 PM IST. Timeline re-baselined from that time (section 12).

---

## 0. Read this first

**Right now (3:00 PM), before Phase 0 lands:**
- Everyone: install the prerequisites in docs/SETUP.md section 1 (Node 22.x LTS, Git, Expo Go on your Android phone, your AI tools). Create a free Expo account and send the username to Track A.
- Track B: create a Railway account (section 3.3), install cloudflared, read sections 4, 5.2, 6.
- Track C: on paper, sketch the 6 core screens from section 11.3 (Home, Customers, Customer detail, New sale, Payment, Products).
- Track D: start task D1 (seed data JSON) and D3 (Checkpoint 1 slides). Both need only this file.
- Track A: run Phase 0 (section 10). Target: skeleton pushed by 5:20 PM.

**Repo path:** a folder named `hackignite` at the root of a drive on every laptop: `C:\hackignite` or `D:\hackignite` (short, no spaces, outside OneDrive). Below, `<drive>:\hackignite` means that folder. Repo: https://github.com/SudhanvSK/InnovationIRL

**Names:** product `KhataSetu` ("khata" ledger + "setu" bridge). npm scope `@khata/*`.

---

## 1. Product vision

1. A kirana owner records credit sales, payments and stock in under 10 seconds, with or without internet.
2. Every phone in the shop keeps a complete, encrypted copy of the ledger and merges with the others deterministically when it reconnects: no duplicates, no lost entries, every conflict shown for review.
3. The merchant sends itemized, localized payment reminders and sees daily and monthly credit and cash flow at a glance.

**Must-haves come first.** Differentiators, ranked by impact against effort:

| Rank | Differentiator | Impact | Effort | Why judges remember it |
|---|---|---|---|---|
| 1 | **Live sync console + matching checksums.** A web page (SSE) shows each batch, op, duplicate and conflict as it arrives; phone and server both display the same SHA-256 state checksum after sync. | Very high | Low | Makes invisible correctness visible. "Same checksum on both screens" is a one-glance proof. |
| 2 | **Scenario runner with virtual phones.** One command (and a console button) spins up 3 virtual phones running the exact device sync code against the server, plays the 10 judge scenarios plus 1,000 shuffled replays, and prints PASS/FAIL. | High | Medium (reuses Track A test code) | Answers "what about unseen test scenarios?" before it is asked. |
| 3 | **Kannada / Hindi / English reminders with a simulated UPI pay link**, plus a Kannada UI toggle. | Medium-high | Low | Local relevance for Hubballi judges. |
| Stretch | Kannada voice entry | High | High, needs native module + dev build | Only if everything else is done (it will not be). |

---

## 2. Scoring map (what earns each point)

| Criterion (weight) | What we build | Where it is proven in the demo |
|---|---|---|
| Offline persistence and restart (20) | SQLite op log + projections, one transaction per write, SQLCipher in the APK, app lock | Airplane mode, record, kill app, reopen |
| Sync, idempotency, conflicts (25) | Op-based sync with client UUIDv7 IDs, server receipts, batch replay, HLC ordering, knownSeq concurrency detection, conflict inbox | Reconnect, replay packet, two-phone conflict |
| Ledger and inventory integrity (20) | Append-only entries, balances and stock derived, integrity check and rebuild, checksum | Integrity check button, oversell flag |
| Activity history and audit (15) | Audit log row in the same transaction as every op, plus sync, conflict and security events, before/after values | Activity tab, per-customer history |
| Usability (10) | Big targets, recent customers, frequent products, under-10-second sale, Kannada UI | Timed sale |
| Data privacy (10) | PIN + biometric lock, SecureStore secrets, SQLCipher, device tokens, HTTPS, PII-free logs, single-customer reminders | Settings > Privacy, console masking |

---

## 3. Stack (pinned)

Exact versions are frozen in `package-lock.json` after Phase 0. Agents never add, remove or upgrade packages (AGENTS.md rule 4).

### 3.1 Versions

| Area | Choice | Version | Why (one line) |
|---|---|---|---|
| Runtime | Node.js LTS | 22.x, min 22.13.0 | Expo SDK 58 requires 22.13+; ships `node:sqlite` with no install. |
| Package manager | npm workspaces | npm 10.9.x (bundled with Node 22) | No extra tool; hoisted node_modules work best with Metro. |
| Language | TypeScript | 6.0.3 | The version Expo SDK 58 templates pin. Strict types catch weak-model mistakes. |
| Mobile framework | Expo SDK 58 / React Native | expo 58.1.3, react-native 0.88.2, react 19.3.0 | Latest stable SDK, runs in Expo Go for instant phone testing. |
| Navigation | expo-router | 58.1.0 | File routes, default Expo choice, simple API that models know. |
| UI kit | **None. Our own kit on RN core components** + @expo/vector-icons 15.x | - | react-native-paper stable (5.15) is not verified on RN 0.88 and v6 is alpha. RN core components never break and every model knows them. |
| Local DB | expo-sqlite (sync API) | 58.0.19 | Official, in Expo Go, synchronous transactions (no interleaving bugs), SQLCipher via config plugin in the APK. |
| ORM | None, plain SQL behind typed functions | - | Same SQL runs on device (expo-sqlite) and in Node tests (node:sqlite). No codegen, no babel plugins. |
| Validation and contract | zod | 4.6.7 | One schema validates on device, on server and in tests. |
| Hashing | @noble/hashes | 1.8.2 (v1 line, CommonJS-friendly for Metro) | Pure JS SHA-256 and PBKDF2, identical on phone and server. |
| App state | zustand | 5.1.0 | Tiny, well known, no providers. Only for UI/session state, not ledger data. |
| Secrets | expo-secure-store | 58.0.4 | Android Keystore backed. |
| Biometric | expo-local-authentication | 58.0.3 | Fingerprint unlock with PIN fallback. |
| Random bytes | expo-crypto | 58.0.9 | `getRandomBytes` seeds UUIDv7 and keys. |
| Network state | expo-network | 58.0.6 | First-party; listener plus our own force-offline switch. |
| Feedback | expo-haptics 58.0.8, expo-clipboard 58.0.4 | - | Cheap usability wins. |
| Build config | expo-build-properties | 58.0.12 | Cleartext for LAN fallback, R8 switch. |
| Server | Express | 5.3.0 (+ @types/express 5.0.6) | The HTTP framework every model knows best; async errors handled in v5; SSE is 5 lines. |
| Server DB | `node:sqlite` (built into Node 22) | - | Zero native installs on 4 Windows laptops; same SQL dialect as the phone. |
| Server runtime | tsx | 4.23.15 | Runs TypeScript (including workspace packages) with no build step. |
| Tests | vitest | 4.1.12 | Fast, TS native, workspace projects. |
| Lint | eslint 9.39.5 + eslint-config-expo 58.0.4 | - | Flat config; we add import-boundary rules. |
| Hosting | Railway (Docker, volume at /data) | - | Always-on HTTPS service with persistent disk. Fallbacks in 3.3. |
| APK | EAS Build (cloud), local Gradle fallback | eas-cli 28.3.0 | Standalone APK with embedded JS bundle for true offline restart. |

**Not allowed** (do not import, do not install): react-native-paper, NativeWind, Tamagui, axios, moment, dayjs, lodash, uuid, AsyncStorage, WatermelonDB, Realm, Redux, react-hook-form, any sync SaaS (Supabase sync, PowerSync, Firebase).

### 3.2 Expo Go vs APK
- Development: everyone runs the app in **Expo Go for SDK 58** (Play Store). If the Play Store build is not SDK 58 yet, install the SDK 58 Expo Go APK from https://expo.dev/go (SETUP section 1).
- Expo Go loads JS from the laptop, so a true offline cold restart needs the **release APK** (bundle embedded). First APK smoke build at about 5:45 PM, real build at about 10:30 PM, final right after I4 (moved from I5 on 13 Dec).
- SQLCipher (`useSQLCipher: true`) only takes effect in the APK. In Expo Go `PRAGMA key` is a silent no-op, and the Privacy screen says "Encryption: not active (Expo Go)".
- SDK 58 enables R8 in release builds. If the APK crashes on start, set `enableMinifyInReleaseBuilds: false` via expo-build-properties (RECOVERY.md section 6).

### 3.3 Hosting plan (decision needed from team lead: see summary)
1. **Primary: Railway**, deployed from `track/b` until integration I2 (so registration and the console are live early), then from `main`, with `apps/server/Dockerfile`, volume mounted at `/data`, HTTPS URL `https://<name>.up.railway.app`. Hobby plan ($5/month) never sleeps. Free plan sleeps when idle; the console page sends a heartbeat every 20 s, which keeps it awake while open.
2. **Fallback 1: laptop + Cloudflare quick tunnel.** `npm run dev:server` then `cloudflared tunnel --url http://localhost:8787` prints an `https://*.trycloudflare.com` URL. Paste it in the app (Settings > Server URL). Free, no account, works through venue Wi-Fi isolation because both sides dial out.
3. **Fallback 2: phone hotspot LAN.** Laptop joins the presenting phone's hotspot; app uses `http://192.168.x.x:8787`. The app shows a red "Not encrypted (LAN)" badge for http URLs.
The demo shop is seeded identically on all three (same deterministic seed ops), so any fallback shows the same data.

---

## 4. Architecture

### 4.1 Components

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

Key idea: **all business logic lives in `packages/core` (pure TypeScript)**. It runs on the phone (via expo-sqlite), on the server (fold, validation, checksum) and in Node tests and the scenario runner (via node:sqlite). The phone, the server and the tests therefore cannot disagree about rules.

### 4.2 Local write (example: credit sale)

```mermaid
sequenceDiagram
  participant S as NewSaleScreen (C)
  participant D as domain.recordSale (A)
  participant C as core commands
  participant DB as SQLite
  S->>D: recordSale(input)
  D->>C: validate input (zod + rules), read current balance and stock
  C->>C: build op {opId UUIDv7, hlc = clock.tick(), knownSeq = cursor, payload}
  C->>DB: BEGIN
  C->>DB: INSERT ops (sync_status = pending)
  C->>DB: project: INSERT entries, entry_lines; refold customer + products
  C->>DB: INSERT audit_log (before/after)
  C->>DB: UPDATE meta hlc_last
  C->>DB: COMMIT (all or nothing)
  D-->>S: Result ok {entryId}
  D->>D: bump dataVersion (UI re-queries), schedule sync in 1.5 s
```

Kill the app at any point: before COMMIT nothing exists; after COMMIT everything exists, including the outbox row. Nothing is lost or duplicated.

### 4.3 Sync push

```mermaid
sequenceDiagram
  participant E as SyncEngine (phone)
  participant API as POST /v1/sync/push
  participant DB as server SQLite
  E->>E: single-flight lock; online and not forced offline?
  E->>API: {batchId, deviceId, sentAt, ops[<=100] in local_seq order}
  API->>DB: batchId seen with same body hash? return stored response (replayed=true)
  loop each op, in order, own transaction
    API->>DB: op_receipts has opId? return original result (status duplicate or rejected)
    API->>API: validate schema, author == token device, references exist, knownSeq <= maxSeq
    alt valid
      API->>DB: INSERT ops (gets serverSeq) + INSERT receipt(applied)
    else invalid
      API->>DB: INSERT receipt(rejected, code)
    end
  end
  API->>DB: INSERT batches(batchId, hash, response)
  API-->>E: {results[], serverTime, serverEpoch}
  E->>E: one local transaction: mark acked (serverSeq) / rejected, audit rows, clock offset
```

A lost response is harmless: the ops stay `pending`, the next push re-sends the same opIds and the server answers `duplicate` with the original serverSeq.

### 4.4 Sync pull

```mermaid
sequenceDiagram
  participant E as SyncEngine
  participant API as GET /v1/sync/pull?after=cursor
  participant L as core applyOps
  loop until hasMore = false
    E->>API: after = cursor, limit = 500
    API-->>E: {ops[] with serverSeq, nextAfter, hasMore, checksum (last page), devices}
    E->>L: one local transaction: INSERT OR IGNORE ops, set server_seq on own ops, refold affected customers/products, conflicts, audit, HLC receive, cursor = nextAfter
  end
  E->>E: outbox empty and cursor == checksum.atSeq? compare local checksum with server checksum
  E->>E: equal: status "Verified" / different: integrity alarm + audit row
```

---

## 5. Data model

Money is integer **paise**. Quantities are integer **milli-units** (`qtyMilli`, 1 kg = 1000, 1 pc = 1000). Line total = `Math.round(qtyMilli * unitPricePaise / 1000)`. Times are ms epoch. Business day = IST date of `wallTime` (fixed +05:30). All IDs are client-generated UUIDv7 strings, except `deviceId` (`d` + 9 base32 chars) and conflict IDs (derived strings).

**The ledger is append-only.** Nothing is ever updated in `ops`. Balances, stock, entry status and conflicts are projections, rebuildable from `ops` at any time (Integrity > Rebuild).

### 5.1 Device schema (SQLite, file `khata.db`; owned by A, frozen after Phase 0)

```sql
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = OFF; -- projections are rebuilt wholesale; referential checks live in core

CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
-- keys: schema_version, device_id, device_name, hlc_last, sync_cursor, server_epoch, shop_id, shop_code,
--       shop_name, registered ('0'|'1'), last_batch_json, clock_offset_ms, local_seq_next

CREATE TABLE devices (id TEXT PRIMARY KEY, name TEXT NOT NULL, is_simulator INTEGER NOT NULL DEFAULT 0);

-- The replicated log: every op this device created or pulled. Never updated except sync columns.
CREATE TABLE ops (
  op_id        TEXT PRIMARY KEY,
  local_seq    INTEGER NOT NULL UNIQUE,          -- insertion order on this device (push order)
  hlc          TEXT NOT NULL,
  device_id    TEXT NOT NULL,
  wall_time    INTEGER NOT NULL,
  known_seq    INTEGER NOT NULL,
  type         TEXT NOT NULL,
  customer_id  TEXT,                             -- derived index column (null for product/settings/conflict ops)
  product_id   TEXT,                             -- derived for product.* and stock.adjust
  payload      TEXT NOT NULL,                    -- JSON, exactly as signed into the op
  v            INTEGER NOT NULL DEFAULT 1,
  origin       TEXT NOT NULL CHECK (origin IN ('local','remote')),
  sync_status  TEXT NOT NULL CHECK (sync_status IN ('pending','acked','rejected')),
  server_seq   INTEGER,
  reject_code  TEXT,
  reject_message TEXT,
  inserted_at  INTEGER NOT NULL
);
CREATE INDEX ops_pending  ON ops(sync_status, local_seq);
CREATE INDEX ops_customer ON ops(customer_id, hlc);
CREATE INDEX ops_product  ON ops(product_id, hlc);
CREATE INDEX ops_type     ON ops(type);

-- Projections (derived, rebuildable)
CREATE TABLE customers (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, name_norm TEXT NOT NULL, phone TEXT, note TEXT,
  credit_limit_paise INTEGER, archived INTEGER NOT NULL DEFAULT 0, merged_into_id TEXT,
  balance_paise INTEGER NOT NULL DEFAULT 0,            -- own active entries + merged members (if representative)
  total_credit_paise INTEGER NOT NULL DEFAULT 0, total_paid_paise INTEGER NOT NULL DEFAULT 0,
  last_activity_at INTEGER, created_at INTEGER NOT NULL, created_hlc TEXT NOT NULL,
  created_by_device TEXT NOT NULL, updated_hlc TEXT NOT NULL
);
CREATE INDEX customers_name ON customers(name_norm);

CREATE TABLE products (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, name_norm TEXT NOT NULL, unit TEXT NOT NULL,
  price_paise INTEGER NOT NULL, low_stock_milli INTEGER NOT NULL, category TEXT,
  archived INTEGER NOT NULL DEFAULT 0, stock_milli INTEGER NOT NULL DEFAULT 0,
  sold_count INTEGER NOT NULL DEFAULT 0,                 -- number of active sale lines (for "frequent")
  created_at INTEGER NOT NULL, created_hlc TEXT NOT NULL, updated_hlc TEXT NOT NULL
);
CREATE INDEX products_name ON products(name_norm);

CREATE TABLE entries (
  id TEXT PRIMARY KEY, customer_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('sale','payment','adjustment')),
  amount_paise INTEGER NOT NULL,                         -- signed effect on balance: sale +, payment -, adjustment +/-
  status TEXT NOT NULL CHECK (status IN ('active','voided','superseded','conflict_voided','conflict_superseded')),
  replaces_id TEXT, root_id TEXT NOT NULL, method TEXT, note TEXT, reason TEXT,
  hlc TEXT NOT NULL, wall_time INTEGER NOT NULL, day_key TEXT NOT NULL,   -- day_key: corrections inherit root's day
  device_id TEXT NOT NULL, op_id TEXT NOT NULL, item_count INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX entries_customer ON entries(customer_id, hlc);
CREATE INDEX entries_day ON entries(day_key, status);

CREATE TABLE entry_lines (
  entry_id TEXT NOT NULL, line_no INTEGER NOT NULL, product_id TEXT NOT NULL, name TEXT NOT NULL,
  unit TEXT NOT NULL, qty_milli INTEGER NOT NULL, unit_price_paise INTEGER NOT NULL, line_total_paise INTEGER NOT NULL,
  PRIMARY KEY (entry_id, line_no)
);
CREATE INDEX entry_lines_product ON entry_lines(product_id);

CREATE TABLE stock_moves (                               -- manual moves only; sale deductions come from entry_lines
  id TEXT PRIMARY KEY, product_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('opening','restock','count','damage','return','other')),
  delta_milli INTEGER NOT NULL, expected_milli INTEGER, note TEXT,
  hlc TEXT NOT NULL, wall_time INTEGER NOT NULL, day_key TEXT NOT NULL, device_id TEXT NOT NULL, op_id TEXT NOT NULL
);
CREATE INDEX stock_moves_product ON stock_moves(product_id, hlc);

CREATE TABLE conflicts (                                 -- derived detections; status comes from resolutions
  id TEXT PRIMARY KEY, kind TEXT NOT NULL, customer_id TEXT, product_id TEXT,
  detected_hlc TEXT NOT NULL, detected_at INTEGER NOT NULL, detail TEXT NOT NULL   -- JSON (both versions)
);
CREATE TABLE resolutions (conflict_id TEXT PRIMARY KEY, op_id TEXT NOT NULL, action TEXT NOT NULL, hlc TEXT NOT NULL, device_id TEXT NOT NULL, wall_time INTEGER NOT NULL);

CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, hlc TEXT NOT NULL);   -- synced shop settings (LWW)

-- Activity history. Append-only. One row per op (local or remote, same text on every device) plus local events.
CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hlc TEXT NOT NULL,                 -- sort key (op hlc, or a fresh tick for local events)
  at INTEGER NOT NULL,               -- wall time for display
  category TEXT NOT NULL CHECK (category IN ('sale','payment','adjustment','stock','customer','product','conflict','sync','security','settings','system')),
  action TEXT NOT NULL,              -- e.g. 'sale.create', 'sync.push', 'conflict.detected', 'security.unlock'
  origin TEXT NOT NULL CHECK (origin IN ('local','remote','system')),
  op_id TEXT, device_id TEXT, customer_id TEXT, product_id TEXT, entry_id TEXT,
  summary TEXT NOT NULL,             -- plain English, no other customer's data
  before_json TEXT, after_json TEXT
);
CREATE INDEX audit_hlc ON audit_log(hlc DESC);
CREATE INDEX audit_customer ON audit_log(customer_id, hlc DESC);
CREATE INDEX audit_product ON audit_log(product_id, hlc DESC);
CREATE UNIQUE INDEX audit_op ON audit_log(op_id) WHERE op_id IS NOT NULL;   -- re-applying an op never duplicates history
```

### 5.2 Server schema (node:sqlite, file `$DATA_DIR/khata-server.db`; owned by A, frozen)

```sql
PRAGMA journal_mode = WAL;
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);           -- server_epoch (random, set at DB creation), schema_version
CREATE TABLE shops (id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
  join_secret_hash TEXT NOT NULL, allow_simulation INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL);
CREATE TABLE devices (id TEXT PRIMARY KEY, shop_id TEXT NOT NULL REFERENCES shops(id), name TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE, is_simulator INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL, last_seen_at INTEGER, revoked_at INTEGER);
CREATE TABLE ops (                       -- accepted ops only: the replicated log
  server_seq INTEGER PRIMARY KEY AUTOINCREMENT, shop_id TEXT NOT NULL, op_id TEXT NOT NULL,
  device_id TEXT NOT NULL, hlc TEXT NOT NULL, wall_time INTEGER NOT NULL, known_seq INTEGER NOT NULL,
  type TEXT NOT NULL, payload TEXT NOT NULL, v INTEGER NOT NULL, batch_id TEXT NOT NULL, received_at INTEGER NOT NULL,
  UNIQUE (shop_id, op_id));
CREATE INDEX ops_shop_seq ON ops(shop_id, server_seq);
CREATE TABLE op_receipts (               -- every op ever received, accepted or not: idempotency store
  shop_id TEXT NOT NULL, op_id TEXT NOT NULL, device_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('applied','rejected')), server_seq INTEGER,
  error_code TEXT, error_message TEXT, first_batch_id TEXT NOT NULL,
  first_seen_at INTEGER NOT NULL, last_seen_at INTEGER NOT NULL, seen_count INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (shop_id, op_id));
CREATE TABLE batches (shop_id TEXT NOT NULL, batch_id TEXT NOT NULL, device_id TEXT NOT NULL,
  request_hash TEXT NOT NULL, response_json TEXT NOT NULL, op_count INTEGER NOT NULL,
  received_at INTEGER NOT NULL, replay_count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (shop_id, batch_id));
CREATE TABLE sync_events (id INTEGER PRIMARY KEY AUTOINCREMENT, shop_id TEXT NOT NULL, device_id TEXT,
  at INTEGER NOT NULL, kind TEXT NOT NULL, batch_id TEXT, op_id TEXT, detail TEXT);
CREATE INDEX sync_events_shop ON sync_events(shop_id, id);
```

The server has no projection tables. It keeps per-shop in-memory "known sets" (customer, product, entry, move IDs) for validation and a fold cache keyed by max serverSeq for checksums and the console. Both are rebuilt from `ops` at startup.

---

## 6. Sync protocol

### 6.1 Clocks and causality
- **HLC** (hybrid logical clock) string: `PPPPPPPPPPPPP-CCCC-dXXXXXXXXX` = 13-digit physical ms, 4-char base36 counter, deviceId. Fixed width, so string compare equals clock compare, and the deviceId suffix is the tie-break.
- `tick(now)`: `pt = max(last.pt, now)`; `c = (pt == last.pt) ? last.c + 1 : 0`.
- `receive(remote, now)`: `pt = max(last.pt, remote.pt, now)`; `c` = standard HLC rule (max of matching counters + 1, else 0).
- `now = Date.now() + clockOffsetMs + simulatedSkewMs`. `clockOffsetMs` is estimated from `serverTime` on every sync response (`offset = serverTime - (sentAt + rtt/2)`), so a phone with a wrong clock still produces sane HLCs and day keys after its first sync.
- The last HLC is persisted in `meta.hlc_last` inside the same transaction as the op, so restarts never reuse or go backwards.
- Remote HLC more than 5 minutes ahead of local `now`: accept it (never lose data), write a `sync.clock_skew` audit row, show a badge.
- **knownSeq**: every op records the device's pull cursor at creation (`meta.sync_cursor`). A device learns other devices' ops only by pulling the server log in order, so its knowledge is exactly "my own ops + server ops with seq <= knownSeq". Therefore, for ops X (device A) and Y (device B), A≠B, both acknowledged:
  `concurrent(X, Y) = X.serverSeq > Y.knownSeq && Y.serverSeq > X.knownSeq`.
  This is exact causality (neither device had seen the other's op), uses no wall clocks, and does not depend on push order.

### 6.2 Endpoints

| Method | Path | Auth | Owner | Purpose |
|---|---|---|---|---|
| GET | `/health` | none | B (golden by A) | `{ok, serverTime, version}` |
| POST | `/v1/devices/register` | shop code + join secret | B | Returns device token |
| GET | `/v1/devices` | device token | B (golden by A) | Devices in my shop |
| POST | `/v1/sync/push` | device token | **A** | Upload ops, per-op results |
| GET | `/v1/sync/pull?after=&limit=` | device token | **A** | Download ops after cursor |
| GET | `/v1/state/summary` | device token | B | Server checksum, counts, devices |
| POST | `/v1/dev/simulate` | device token + shop.allow_simulation | B | "Other counter" op for demos |
| GET | `/console` | none (static page) | B | Live console |
| POST | `/console/login` | ADMIN_KEY | B | Sets HttpOnly cookie |
| GET | `/console/events?shop=CODE` | console cookie | B | SSE stream of ConsoleEvent |
| GET | `/console/api/shops` | console cookie | B | Shop list + stats |
| POST | `/admin/shops` | console cookie or `x-admin-key` | B | Create shop |
| POST | `/admin/devices/:id/revoke` | admin | B | Revoke token |
| POST | `/admin/scenarios/run` | admin | B | Run scenario suite, stream to console |

Device auth header: `Authorization: Bearer <deviceToken>`. Server stores only `sha256(token)`. All bodies JSON, max 2 MB. Exact shapes: section 8.2.

### 6.3 Push rules
1. Client sends pending ops in `local_seq` order, at most 100 per batch, with a new `batchId` (UUIDv7). Next batch only after the previous response is committed locally.
2. Server: if `(shop, batchId)` exists and the body hash matches, return the stored response with `replayed: true` and log `batch_replay`. If the hash differs, process op by op (op-level idempotency still holds).
3. Each op is processed **in array order, each in its own transaction**: receipt lookup, then validation, then insert. Results: `applied` (new serverSeq), `duplicate` (already applied, original serverSeq), `rejected` (code; re-sending a rejected op returns the same rejection).
4. A bad op never blocks the rest: it is rejected and the loop continues. Ops that reference a rejected op are rejected too (`UNKNOWN_REFERENCE`), which is correct because that entity will never exist.
5. An unexpected server error aborts the request with HTTP 500. Ops committed so far are safe, and the retry gets `duplicate` for them.
6. The client commits all results in one local transaction: `acked` + serverSeq, or `rejected` + code. Rejected ops are excluded from every fold on every replica, shown in the Sync screen and written to the audit log.

### 6.4 Pull rules
- `after` = local cursor. Server returns ops with `server_seq > after` ordered by server_seq, `limit` default 500, max 1000.
- Each page is applied in one local transaction together with `meta.sync_cursor = nextAfter`. A crash re-pulls the same page; `INSERT OR IGNORE` on op_id makes it harmless.
- Own ops coming back fill in `server_seq` if a lost ack left it empty (self-healing).
- Last page (`hasMore=false`) carries `checksum = {atSeq, value}` computed by the server over all accepted ops with seq <= atSeq. The phone compares only when its outbox is empty and its cursor equals atSeq.
- `serverEpoch` changes only if the server DB is recreated. On mismatch the app shows "Server was reset" and offers "Reset this device" (wipe local data, re-register, pull).

### 6.5 Retries and flapping
- Single-flight: one sync cycle at a time (cycle = push all, then pull all, then checksum).
- Triggers: app start, network becomes reachable, 1.5 s after a local write, every 30 s in foreground, manual "Sync now".
- Request timeout 15 s (AbortController). Backoff on failure: 2, 4, 8, 16, 32, 60 s (+/- 20% jitter); reset on success.
- Airplane mode mid-request = unknown outcome = the ops stay pending and are re-sent; server dedupes.
- Judge switches (client side): **Force offline** (all requests fail fast), **Drop next ack** (send, let the server apply, then discard the response), **Flaky network** (50% of requests fail before or after sending).

### 6.6 Idempotency storage
- Op level: `op_receipts (shop_id, op_id)` primary key, written in the same transaction as the op insert.
- Batch level: `batches (shop_id, batch_id)` with request hash and stored response.
- Entity level: a create op whose entity ID already exists under a different opId is rejected `DUPLICATE_ENTITY_ID`.
- Device level: ops table primary key `op_id`; audit unique index on `op_id`.

---

## 7. Conflict rules, fold algorithm, scenarios, convergence

### 7.1 Principles
1. **Facts are never overwritten.** Sales, payments, adjustments and stock moves are immutable. Two counters adding entries for the same customer at the same time is not a conflict: both are kept and the balance is their sum. This removes the classic "lost update" by design.
2. **Edits are per field, last writer wins by HLC**, and every lost concurrent edit becomes a conflict record holding both values.
3. **Corrections and voids are new ops** that reference an earlier entry. A void is a tombstone and wins over a concurrent correction.
4. **Every edit carries what its author saw** (`prev` values, `balanceBeforePaise`, `expectedBalancePaise`), so history shows true before/after values on every device.
5. **Nothing is silently dropped.** Suspected duplicates (payments, customers) and oversells are flagged, never auto-deleted. The merchant resolves with one tap; the resolution is itself an op that syncs.

### 7.2 The fold (pure function in `packages/core/src/fold`, used by phone, server and tests)

```
foldShop(ops: SeqOp[]) -> ShopState
  ops := dedupe by opId, drop rejected, sort by (hlc, opId)        # canonical total order
  # customers (profile registers)
  customer.create  -> customers[id] = fields, createdHlc (first create wins; later creates of same id are ignored)
  customer.update  -> for each field in set:
                        prior := lastWriter[id][field]
                        if prior and concurrent(prior, op) and prior.value != op.value:
                           conflict field:customer:<id>:<field>:<prior.opId>  (winner op, loser prior)
                        value := op.value; lastWriter := op            # later in canonical order wins (LWW)
  # ledger, replayed per customer in canonical order
  sale.create / payment.create / balance.adjust -> entries[entryId] = active, root = self
  entry.void(T):
     T.active       -> T.voided
     T.superseded   -> T.voided; every correction descendant of T -> conflict_voided;
                       conflict void_vs_correct:<rootId>
     T.voided/conflict_* -> no-op (two devices voided the same entry: same intent, not a conflict)
  entry.correct(T, R):
     T.active       -> T.superseded; R active (replaces T, root = T.root, dayKey = root.dayKey)
     T.superseded   -> R conflict_superseded; conflict competing_correction:<T>:<R>   # first correction in HLC order wins
     T.voided/conflict_voided -> R conflict_voided; conflict void_vs_correct:<rootId>
  balance[c]      := sum(amount of entries of c with status active)    # sale +, payment -, adjustment +/-
  stale adjustment: adjustment entry A (active, acked) and any other ledger op X of the same customer
                    with concurrent(A, X) -> conflict stale_adjustment:<A.entryId>
  duplicate payment: payments P1, P2 of the same customer, same amount, both not voided, concurrent
                    -> conflict duplicate_payment:<minId>:<maxId>
  # merges (union-find, order independent)
  customer.merge(source, target) -> union; representative = customer with smallest (createdHlc, id)
  group balance(rep) := sum of member balances; members show merged_into_id = rep
  duplicate customer: two customer.create ops, concurrent, not in the same group,
                    same normalized phone (non-null) or same normalized name -> conflict duplicate_customer:<minId>:<maxId>
  archived with balance: customer archived by op U and group balance != 0 -> conflict archived_with_balance:<id>:<U.opId>
  # products
  product.create (openingStockMilli as an 'opening' move), product.update (LWW + field conflicts as customers)
  stock[p] := opening + sum(stock.adjust deltas) - sum(qtyMilli of lines of ACTIVE sale entries)
  oversell: replay stock events of p in canonical order; when a sale line takes running stock from >= 0 to < 0
            -> conflict oversell:<productId>:<entryId>
  # settings: LWW per field + field:settings:shop:<field>:<opId> conflicts
  # resolutions: conflict.resolve ops in canonical order; last one per conflictId wins -> status resolved
  checksum := sha256(canonical text of: customers (id, balance, archived, mergedInto, name, phone),
                     products (id, stock, price, archived), entries (id, status), conflicts (id, open|resolved))
```

`WALKIN_CUSTOMER_ID = 00000000-0000-7000-8000-000000000001` is a built-in virtual customer ("Walk-in / cash") known to every replica without a create op. A cash sale is `sale.create` + `payment.create` of the same amount in one transaction, so inventory and cash flow stay exact.

The phone keeps SQL projections for fast screens. After each applied batch it refolds only the affected customers and products using the same core functions, then refreshes global parts (merges, duplicate customers, resolutions). **Integrity check** = run `foldShop` over all ops in memory and compare every balance, stock level, entry status and conflict with the SQL projections; **Rebuild** = truncate projections and refold everything.

### 7.3 The 10 scenarios

| # | Scenario | Deterministic rule | Why it is deterministic | What the merchant sees |
|---|---|---|---|---|
| 1 | Same customer edited on two devices offline | Per-field LWW by HLC. Different fields merge cleanly. Same field, concurrent (knownSeq test): higher HLC wins, loser kept in a conflict. | Winner is the max of a total order (HLC, deviceId); concurrency uses replicated seq numbers only. | Both edits applied if different fields. Same field: card "Phone changed on 2 counters" with both values, "Keep" or "Use other value" (creates a new update op). |
| 2 | Same entry corrected on one device, voided on another | Void wins (tombstone). Correction replacement becomes `conflict_voided`. Replay handles both orders. | The rule is a pure function of the set of ops; either canonical order gives the same final statuses. | Sale shown voided, balance excludes both versions. Card "Corrected on Counter 1, voided on Counter 2" with "Keep void" or "Restore corrected sale" (creates a new sale op). |
| 3 | Last unit sold on two devices offline | Both sales kept. Stock is a sum, so it becomes -1. Oversell conflict at the sale that crossed zero. | Sum is order independent; the crossing point is found by replay in canonical order. | Red "-1" stock, card "Oversold Sunflower Oil 1L by 1 (Counter 1 and Counter 2 offline)", buttons "Record restock" and "Acknowledge". |
| 4 | Same real-world payment entered on two counters (different IDs) | Both kept. Flag pair if same customer, same amount, concurrent. | Predicate over the replicated op set. | Card "Possible duplicate payment Rs 500 from Lakshmi", "Void the second one" (void op on the later entry in canonical order) or "Both are real". |
| 5 | Balance adjustment made offline against a stale balance | Adjustment is stored as delta = target - seen balance and applied as a delta, so concurrent entries survive. Any concurrent ledger op on that customer raises stale_adjustment. | Deltas commute; concurrency test is exact. | Balance shows Rs 1,300 (800 seen + 200 adjust + 300 concurrent sale). Card "Counter 1 set balance to Rs 1,000 without seeing Counter 2's sale of Rs 300", "Keep Rs 1,300" or "Make it Rs 1,000" (new adjustment -300). |
| 6 | Device clock wrong by hours or days | Order by HLC (max of corrected physical time and last seen HLC), never by raw wall clock. Concurrency uses knownSeq, not time. Offset learned from server time at each sync. | HLC preserves causality and is a total order with deviceId tie-break. | Correct ordering. Entries show wall time with a "clock was off" badge; Judge panel shows device time vs corrected time. |
| 7 | App killed mid-sync, or server applied the batch but the ack was lost | Ops stay `pending` until the ack is committed locally. Retry re-sends same opIds; server returns `duplicate` + original seq. Same batchId returns stored response. Pull also back-fills seq. | Op receipts are keyed by (shop, opId) and written atomically with the op. | Nothing. Sync log shows "2 already applied (duplicate), 0 new". Console shows yellow DUPLICATE rows. |
| 8 | Partial batch failure | Per-op validation and results. Invalid op rejected, rest applied, dependents of a rejected op rejected. Transient server error aborts the request; retry is safe. | Validation is a function of the op and the server log prefix, both identical on every retry. | Sync screen lists the rejected op with its reason and its effect removed; audit row "Rejected by server: INVALID_VALUE". |
| 9 | Same customer created on two devices offline | Both exist. Concurrent creates with same normalized phone or name are flagged. Merge = union-find, representative = earliest created. | Union-find over a set of merge pairs gives the same partition in any order; representative is a fixed function. | Card "Possible duplicate: Ramesh K (Counter 1) and Ramesh Kulkarni (Counter 2)", "Merge" or "Different people". After merge, one customer with the combined balance and history. |
| 10 | Network flapping, airplane mode toggled mid-request | Single-flight cycle, 15 s timeout, backoff with jitter, idempotent push, cursor moves only inside the local transaction that applied the page. | Every step is either idempotent or atomic; replays cannot change the op set. | "Offline, 3 pending" then "Syncing" then "Verified". No duplicates. |

### 7.4 Convergence argument (for Checkpoint 1, in plain words)
1. Every change is an immutable operation with a globally unique ID made on the phone. Replicas only ever add operations to a set; they never edit or delete one. Adding to a set is commutative, associative and idempotent, so syncing in any order, any number of times, with retries and duplicate packets, leaves two replicas that have exchanged everything with **exactly the same set**.
2. Everything the merchant sees is a pure function of that set: we sort it by (HLC, operation ID), an order every replica computes identically, and replay it with fixed rules. **Same set, same order, same state**, down to the checksum.
3. Conflict detection uses only data that travels with the ops (knownSeq and the server sequence number), so every replica flags the same conflicts. Wall clocks are used only for display.
4. Merchant resolutions are operations too, so they converge the same way.
5. We verify this live: phone and server compute a SHA-256 checksum of the derived state; after sync they must match, and the scenario runner checks it for 10 scripted scenarios and 1,000 random shuffles.
Assumption: all phones of a shop sync through one server (the shop's sequencer); peer-to-peer sync is future work.

---

## 8. Contracts (frozen after Phase 0; only Track A changes them)

Files: `packages/core/src/model/*.ts`, `packages/core/src/index.ts`, device schema, server schema, `apps/mobile/src/{data,domain,sync,state,db}/` public signatures, `apps/mobile/src/i18n/index.ts`, `apps/mobile/src/routes.ts`.

### 8.1 Primitives and ops (zod 4, `packages/core/src/model/primitives.ts` and `ops.ts`)

```ts
import { z } from 'zod';

export const LIMITS = {
  maxAmountPaise: 100_000_000,   // Rs 10,00,000 per entry
  maxUnitPricePaise: 10_000_000, // Rs 1,00,000
  maxQtyMilli: 10_000_000,       // 10,000 units
  maxLinesPerSale: 50,
  maxOpsPerPush: 200,
  pushBatchSize: 100,
  maxPullLimit: 1000,
  nameMax: 60,
  noteMax: 200,
} as const;
export const WALKIN_CUSTOMER_ID = '00000000-0000-7000-8000-000000000001';

export const Id = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
export const DeviceId = z.string().regex(/^d[0-9a-z]{9}$/);
export const HlcStr = z.string().regex(/^\d{13}-[0-9a-z]{4}-d[0-9a-z]{9}$/);
export const Int = z.number().int();
export const AmountPaise = Int.min(1).max(LIMITS.maxAmountPaise);
export const SignedPaise = Int.min(-1_000_000_000_000).max(1_000_000_000_000);
export const UnitPricePaise = Int.min(1).max(LIMITS.maxUnitPricePaise);
export const QtyMilli = Int.min(1).max(LIMITS.maxQtyMilli);
export const StockMilli = Int.min(-1_000_000_000).max(1_000_000_000);
export const Unit = z.enum(['pcs', 'kg', 'g', 'l', 'ml', 'pack', 'dozen']);
export const PayMethod = z.enum(['cash', 'upi', 'other']);
export const StockReason = z.enum(['restock', 'count', 'damage', 'return', 'other']);
export const Name = z.string().trim().min(1).max(LIMITS.nameMax);
export const Phone = z.string().regex(/^[6-9]\d{9}$/);          // normalized Indian mobile, 10 digits
export const Note = z.string().trim().max(LIMITS.noteMax);
export const UpiId = z.string().regex(/^[a-zA-Z0-9._-]{2,64}@[a-zA-Z]{2,64}$/);

export const CustomerFields = z.object({
  name: Name, phone: Phone.nullable(), note: Note.nullable(),
  creditLimitPaise: AmountPaise.nullable(), archived: z.boolean(),
});
export const ProductFields = z.object({
  name: Name, unit: Unit, pricePaise: UnitPricePaise,
  lowStockMilli: Int.min(0).max(LIMITS.maxQtyMilli), category: z.string().trim().max(30).nullable(), archived: z.boolean(),
});
export const SettingsFields = z.object({
  shopName: Name, ownerPhone: Phone.nullable(), upiId: UpiId.nullable(),
  lowStockDefaultMilli: Int.min(0).max(LIMITS.maxQtyMilli), reminderFooter: Note.nullable(),
});
const nonEmpty = (o: object) => Object.keys(o).length > 0;

export const SaleLine = z.object({
  productId: Id, name: Name, unit: Unit, qtyMilli: QtyMilli,
  unitPricePaise: UnitPricePaise, lineTotalPaise: AmountPaise,
});
// refine: lineTotalPaise === lineTotalOf(qtyMilli, unitPricePaise); totalPaise === sum(lineTotalPaise)
export const SaleBody = z.object({
  lines: z.array(SaleLine).min(1).max(LIMITS.maxLinesPerSale), totalPaise: AmountPaise, note: Note.nullable(),
});
export const PaymentBody = z.object({ amountPaise: AmountPaise, method: PayMethod, note: Note.nullable() });

export const Payloads = {
  'customer.create': z.object({ customerId: Id, name: Name, phone: Phone.nullable(), note: Note.nullable(), creditLimitPaise: AmountPaise.nullable() }),
  'customer.update': z.object({ customerId: Id, set: CustomerFields.partial().refine(nonEmpty, 'empty set'), prev: CustomerFields.partial() }),
  'customer.merge':  z.object({ sourceId: Id, targetId: Id }),
  'product.create':  z.object({ productId: Id, name: Name, unit: Unit, pricePaise: UnitPricePaise, lowStockMilli: Int.min(0).max(LIMITS.maxQtyMilli), category: z.string().trim().max(30).nullable(), openingStockMilli: Int.min(0).max(LIMITS.maxQtyMilli) }),
  'product.update':  z.object({ productId: Id, set: ProductFields.partial().refine(nonEmpty, 'empty set'), prev: ProductFields.partial() }),
  'sale.create':     SaleBody.extend({ entryId: Id, customerId: Id, balanceBeforePaise: SignedPaise }),
  'payment.create':  PaymentBody.extend({ entryId: Id, customerId: Id, balanceBeforePaise: SignedPaise }),
  'balance.adjust':  z.object({ entryId: Id, customerId: Id, deltaPaise: Int.min(-LIMITS.maxAmountPaise).max(LIMITS.maxAmountPaise), expectedBalancePaise: SignedPaise, targetBalancePaise: SignedPaise, reason: Name }),
  'entry.void':      z.object({ targetEntryId: Id, customerId: Id, reason: Name }),
  'entry.correct':   z.object({ targetEntryId: Id, customerId: Id, reason: Name,
                       replacement: z.discriminatedUnion('kind', [
                         SaleBody.extend({ kind: z.literal('sale'), entryId: Id }),
                         PaymentBody.extend({ kind: z.literal('payment'), entryId: Id }),
                       ]) }),
  'stock.adjust':    z.object({ moveId: Id, productId: Id, deltaMilli: Int.min(-LIMITS.maxQtyMilli).max(LIMITS.maxQtyMilli), reason: StockReason, expectedStockMilli: StockMilli.nullable(), note: Note.nullable() }),
  'conflict.resolve': z.object({ conflictId: z.string().min(3).max(300), action: z.enum(['accept', 'apply_alternative', 'dismiss']), note: Note.nullable() }),
  'settings.update': z.object({ set: SettingsFields.partial().refine(nonEmpty, 'empty set'), prev: SettingsFields.partial() }),
} as const;
// extra refines (in ops.ts): balance.adjust deltaPaise != 0 and target === expected + delta;
// stock.adjust deltaMilli != 0; customer.merge sourceId != targetId and neither is WALKIN.

const envelope = {
  opId: Id, deviceId: DeviceId, hlc: HlcStr, wallTime: Int.min(0), knownSeq: Int.min(0), v: z.literal(1),
};
export const OpSchema = z.discriminatedUnion('type', [
  z.object({ ...envelope, type: z.literal('customer.create'), payload: Payloads['customer.create'] }),
  z.object({ ...envelope, type: z.literal('customer.update'), payload: Payloads['customer.update'] }),
  z.object({ ...envelope, type: z.literal('customer.merge'), payload: Payloads['customer.merge'] }),
  z.object({ ...envelope, type: z.literal('product.create'), payload: Payloads['product.create'] }),
  z.object({ ...envelope, type: z.literal('product.update'), payload: Payloads['product.update'] }),
  z.object({ ...envelope, type: z.literal('sale.create'), payload: Payloads['sale.create'] }),
  z.object({ ...envelope, type: z.literal('payment.create'), payload: Payloads['payment.create'] }),
  z.object({ ...envelope, type: z.literal('balance.adjust'), payload: Payloads['balance.adjust'] }),
  z.object({ ...envelope, type: z.literal('entry.void'), payload: Payloads['entry.void'] }),
  z.object({ ...envelope, type: z.literal('entry.correct'), payload: Payloads['entry.correct'] }),
  z.object({ ...envelope, type: z.literal('stock.adjust'), payload: Payloads['stock.adjust'] }),
  z.object({ ...envelope, type: z.literal('conflict.resolve'), payload: Payloads['conflict.resolve'] }),
  z.object({ ...envelope, type: z.literal('settings.update'), payload: Payloads['settings.update'] }),
]);
export type Op = z.infer<typeof OpSchema>;
export type OpType = Op['type'];
export type OpOf<T extends OpType> = Extract<Op, { type: T }>;
export type SeqOp = Op & { serverSeq: number | null };   // null = not yet acknowledged by the server
```

### 8.2 API (`packages/core/src/model/api.ts`)

```ts
export const DeviceInfo = z.object({ id: DeviceId, name: z.string(), isSimulator: z.boolean() });
export const RegisterRequest = z.object({ shopCode: z.string().regex(/^[A-Z0-9-]{3,20}$/), joinSecret: z.string().min(4).max(64), deviceId: DeviceId, deviceName: Name });
export const RegisterResponse = z.object({ deviceToken: z.string(), shop: z.object({ id: z.string(), code: z.string(), name: z.string() }), serverEpoch: z.string(), serverTime: Int, devices: z.array(DeviceInfo) });
export const PushRequest = z.object({ batchId: Id, deviceId: DeviceId, sentAt: Int, ops: z.array(z.unknown()).min(1).max(LIMITS.maxOpsPerPush) }); // ops validated one by one
export const RejectCode = z.enum(['INVALID_SCHEMA', 'WRONG_DEVICE', 'UNKNOWN_REFERENCE', 'DUPLICATE_ENTITY_ID', 'NOT_ALLOWED', 'INVALID_VALUE']);
export const OpResult = z.object({ opId: z.string(), status: z.enum(['applied', 'duplicate', 'rejected']), serverSeq: Int.nullable(), error: z.object({ code: RejectCode, message: z.string() }).nullable() });
export const PushResponse = z.object({ batchId: Id, replayed: z.boolean(), results: z.array(OpResult), serverTime: Int, serverEpoch: z.string() });
export const ServerOp = z.object({ op: OpSchema, serverSeq: Int.min(1), receivedAt: Int });
export const Checksum = z.object({ atSeq: Int.min(0), value: z.string() });
export const PullResponse = z.object({ ops: z.array(ServerOp), nextAfter: Int.min(0), hasMore: z.boolean(), serverTime: Int, serverEpoch: z.string(), checksum: Checksum.nullable(), devices: z.array(DeviceInfo) });
export const StateSummary = z.object({ shopId: z.string(), shopName: z.string(), maxSeq: Int, checksum: Checksum,
  counts: z.object({ ops: Int, customers: Int, products: Int, entries: Int, openConflicts: Int, duplicatesSeen: Int, rejected: Int }),
  devices: z.array(DeviceInfo.extend({ lastSeenAt: Int.nullable() })) });
export const SimulateKind = z.enum(['edit_customer_phone', 'add_sale', 'duplicate_payment', 'sell_product', 'void_last_entry']);
export const SimulateRequest = z.object({ kind: SimulateKind, customerId: Id.optional(), productId: Id.optional(), amountPaise: AmountPaise.optional(), phone: Phone.optional() });
export const SimulateResponse = z.object({ opIds: z.array(Id), message: z.string() });
export const HealthResponse = z.object({ ok: z.literal(true), serverTime: Int, version: z.string() });
export const ApiErrorCode = z.enum(['UNAUTHORIZED', 'FORBIDDEN', 'BAD_REQUEST', 'NOT_FOUND', 'RATE_LIMITED', 'SHOP_NOT_FOUND', 'BAD_JOIN_SECRET', 'INTERNAL']);
export const ApiError = z.object({ error: z.object({ code: ApiErrorCode, message: z.string() }) });
```

HTTP status: 200 ok, 400 BAD_REQUEST (request envelope invalid; per-op problems are 200 with `rejected` results), 401 UNAUTHORIZED, 403 FORBIDDEN (revoked, simulation disabled), 404, 429 RATE_LIMITED, 500 INTERNAL.

### 8.3 Console events (`model/events.ts`, server to console page)

```ts
export type ConsoleEvent =
  | { kind: 'batch'; shopId: string; deviceId: string; deviceName: string; batchId: string; opCount: number; applied: number; duplicates: number; rejected: number; replayed: boolean; at: number }
  | { kind: 'op'; shopId: string; deviceId: string; opId: string; type: string; status: 'applied' | 'duplicate' | 'rejected'; serverSeq: number | null; code: string | null; summary: string; at: number } // summary: masked, no names or phones
  | { kind: 'pull'; shopId: string; deviceId: string; after: number; count: number; at: number }
  | { kind: 'conflict'; shopId: string; conflictId: string; conflictKind: string; summary: string; at: number }
  | { kind: 'checksum'; shopId: string; atSeq: number; value: string; at: number }
  | { kind: 'device'; shopId: string; deviceId: string; deviceName: string; event: 'registered' | 'revoked' | 'seen'; at: number }
  | { kind: 'clock_skew'; shopId: string; deviceId: string; skewMs: number; at: number }
  | { kind: 'scenario'; runId: string; scenarioId: string; title: string; status: 'running' | 'pass' | 'fail'; detail: string; at: number };
```

### 8.4 View models for screens (`model/views.ts`)

```ts
export type EntryKind = 'sale' | 'payment' | 'adjustment';
export type EntryStatus = 'active' | 'voided' | 'superseded' | 'conflict_voided' | 'conflict_superseded';
export type CustomerListItem = { id: string; name: string; phone: string | null; balancePaise: number; lastActivityAt: number | null; archived: boolean; mergedIntoId: string | null; hasOpenConflict: boolean; overLimit: boolean };
export type CustomerDetail = CustomerListItem & { note: string | null; creditLimitPaise: number | null; createdAt: number; createdByDeviceName: string; totalCreditPaise: number; totalPaidPaise: number };
export type SaleLineView = { productId: string; name: string; unit: Unit; qtyMilli: number; unitPricePaise: number; lineTotalPaise: number };
export type EntryListItem = { id: string; customerId: string; kind: EntryKind; amountPaise: number; status: EntryStatus; at: number; dayKey: string; deviceName: string; method: PayMethod | null; note: string | null; itemCount: number; summary: string; isCorrection: boolean };
export type EntryDetail = EntryListItem & { lines: SaleLineView[]; reason: string | null; history: EntryListItem[]; canVoid: boolean; canCorrect: boolean; customerName: string };
export type ProductListItem = { id: string; name: string; unit: Unit; pricePaise: number; stockMilli: number; lowStockMilli: number; isLow: boolean; isNegative: boolean; category: string | null; archived: boolean };
export type ProductDetail = ProductListItem & { createdAt: number; soldCount: number };
export type StockMoveItem = { id: string; productId: string; kind: 'opening' | 'sale' | 'restock' | 'count' | 'damage' | 'return' | 'other'; deltaMilli: number; at: number; deviceName: string; note: string | null; entryId: string | null; active: boolean };
export type ConflictKind = 'field' | 'stale_adjustment' | 'void_vs_correct' | 'competing_correction' | 'duplicate_payment' | 'duplicate_customer' | 'oversell' | 'archived_with_balance';
export type ConflictAction = 'accept' | 'apply_alternative' | 'dismiss';
export type ConflictView = { id: string; kind: ConflictKind; status: 'open' | 'resolved'; title: string; description: string; customerId: string | null; productId: string | null; detectedAt: number;
  versions: { label: string; deviceName: string; at: number; fields: { label: string; value: string }[] }[];
  actions: { action: ConflictAction; label: string; tone: 'primary' | 'neutral' | 'danger' }[];
  resolution: { action: ConflictAction; at: number; deviceName: string } | null };
export type AuditCategory = 'sale' | 'payment' | 'adjustment' | 'stock' | 'customer' | 'product' | 'conflict' | 'sync' | 'security' | 'settings' | 'system';
export type AuditItem = { id: number; at: number; hlc: string; category: AuditCategory; action: string; summary: string; deviceName: string; origin: 'local' | 'remote' | 'system'; opId: string | null; customerId: string | null; productId: string | null; entryId: string | null; before: Record<string, unknown> | null; after: Record<string, unknown> | null };
export type DashboardView = { dayKey: string; creditSalesPaise: number; cashSalesPaise: number; collectedPaise: number; receivablePaise: number; salesCount: number; lowStockCount: number; openConflictCount: number; pendingOpCount: number };
export type OutboxItem = { opId: string; type: OpType; hlc: string; wallTime: number; status: 'pending' | 'acked' | 'rejected'; serverSeq: number | null; rejectCode: string | null; summary: string };
export type SyncStatus = 'offline' | 'idle' | 'syncing' | 'verified' | 'mismatch' | 'error' | 'unregistered';
export type SyncInfo = { status: SyncStatus; pendingCount: number; rejectedCount: number; lastSyncAt: number | null; lastError: string | null; cursor: number; localChecksum: string; serverChecksum: string | null; forceOffline: boolean; registered: boolean; shopName: string | null; deviceId: string; deviceName: string; serverUrl: string };
export type ShopSettings = { shopName: string; ownerPhone: string | null; upiId: string | null; lowStockDefaultMilli: number; reminderFooter: string | null };
export type CustomerStatement = { shop: { name: string; phone: string | null; upiId: string | null }; customer: { id: string; name: string; phone: string | null }; balancePaise: number; asOf: number; lastPaymentAt: number | null;
  entries: { at: number; dayKey: string; kind: EntryKind; amountPaise: number; method: PayMethod | null; note: string | null; lines: SaleLineView[] }[] };
export type IntegrityReport = { ok: boolean; checkedAt: number; durationMs: number; opCount: number; customersChecked: number; productsChecked: number; entriesChecked: number;
  mismatches: { kind: 'balance' | 'stock' | 'entry_status' | 'conflict'; id: string; expected: string; actual: string }[]; checksum: string };
export type Warning = { code: 'LOW_STOCK' | 'OUT_OF_STOCK' | 'OVER_CREDIT_LIMIT' | 'ADVANCE_PAYMENT'; message: string };
```

### 8.5 Write API (app: `@/domain`, all synchronous, never throw for user errors)

```ts
export type DomainErrorCode = 'VALIDATION' | 'NOT_FOUND' | 'ARCHIVED' | 'HAS_BALANCE' | 'NOT_ALLOWED' | 'INTERNAL';
export type Result<T> = { ok: true; value: T } | { ok: false; error: { code: DomainErrorCode; message: string; field?: string } };
export type SaleInput = { customerId: string; lines: { productId: string; qtyMilli: number; unitPricePaise: number }[]; note?: string | null; paidNowPaise?: number; paidMethod?: PayMethod };
export type PaymentInput = { customerId: string; amountPaise: number; method: PayMethod; note?: string | null };
export type CustomerInput = { name: string; phone?: string | null; note?: string | null; creditLimitPaise?: number | null };
export type ProductInput = { name: string; unit: Unit; pricePaise: number; lowStockMilli: number; category?: string | null; openingStockMilli?: number };
export type StockAdjustInput = { productId: string; mode: 'delta' | 'count'; valueMilli: number; reason: StockReason; note?: string | null };

checkSale(input: SaleInput): Warning[]                        // no write; call before recordSale to show confirm dialogs
recordSale(input: SaleInput): Result<{ entryId: string }>       // walk-in or paidNow also writes payment.create in the same transaction
recordPayment(input: PaymentInput): Result<{ entryId: string; warnings: Warning[] }>
adjustBalance(input: { customerId: string; targetBalancePaise: number; reason: string }): Result<{ entryId: string }>
voidEntry(input: { entryId: string; reason: string }): Result<{ entryId: string }>
correctEntry(input: { entryId: string; reason: string; sale?: Omit<SaleInput, 'customerId' | 'paidNowPaise' | 'paidMethod'>; payment?: Omit<PaymentInput, 'customerId'> }): Result<{ newEntryId: string }>
createCustomer(input: CustomerInput): Result<{ customerId: string }>
updateCustomer(customerId: string, set: Partial<CustomerInput>): Result<{ customerId: string }>
setCustomerArchived(customerId: string, archived: boolean): Result<{ customerId: string }>   // HAS_BALANCE if balance != 0
mergeCustomers(input: { sourceId: string; targetId: string }): Result<{ representativeId: string }>
createProduct(input: ProductInput): Result<{ productId: string }>
updateProduct(productId: string, set: Partial<ProductInput & { archived: boolean }>): Result<{ productId: string }>
adjustStock(input: StockAdjustInput): Result<{ moveId: string }>
resolveConflict(input: { conflictId: string; action: ConflictAction; note?: string | null }): Result<{ opIds: string[] }>
updateSettings(set: Partial<ShopSettings>): Result<{ ok: true }>
// device and session (A implements; C and D call)
getSetupState(): { onboarded: boolean; registered: boolean; deviceName: string | null; shopName: string | null }
completeOnboarding(deviceName: string): void
registerDevice(input: { serverUrl: string; shopCode: string; joinSecret: string; deviceName: string }): Promise<Result<{ shopName: string }>>
setServerUrl(url: string): Result<{ ok: true }>                     // https://... or http://192.168.x.x:8787
logSecurityEvent(action: 'unlock' | 'unlock_failed' | 'biometric_unlock' | 'pin_set' | 'pin_changed' | 'locked', detail?: string): void
wipeLocalData(): Promise<void>                                      // delete DB + secure keys; app returns to setup
getPrivacyInfo(): { dbEncrypted: boolean; cipherVersion: string | null; tokenStored: boolean; serverHttps: boolean; pinSet: boolean }
```

All of these are thin bindings over the core engine: `createLocalEngine({ db: SqlDb, deviceId, deviceName, now }): LocalEngine` with `engine.cmd.*` (the functions above that take data, same names), `engine.q.*` (the 8.6 hooks as plain functions, named without the `use` prefix: `useCustomers(p)` -> `q.customers(p)`, `useCustomer(id)` -> `q.customer(id)`, `useCustomerStatement(id)` -> `q.customerStatement(id)`, `useConflicts(s)` -> `q.conflicts(s)`, and so on; `useSyncInfo` has no q version), `engine.applyRemote(serverOps)`, `engine.exportOps(): Op[]` (every op in local order), `engine.checksum(): string`. The app, the scenario runner's virtual phones and the seed generator all use this same engine.

### 8.6 Read API (app: `@/data`, hooks re-run automatically after every write or sync)

```ts
useCustomers(p: { search?: string; sort?: 'name' | 'balance' | 'recent'; includeArchived?: boolean }): CustomerListItem[]
useCustomer(id: string): CustomerDetail | null
useCustomerEntries(customerId: string): EntryListItem[]
useEntry(id: string): EntryDetail | null
useProducts(p: { search?: string; lowOnly?: boolean; includeArchived?: boolean }): ProductListItem[]
useProduct(id: string): ProductDetail | null
useStockMoves(productId: string): StockMoveItem[]
useRecentCustomers(limit?: number): CustomerListItem[]          // default 6, excludes walk-in
useFrequentProducts(limit?: number): ProductListItem[]          // default 12, by sold_count
useConflicts(status?: 'open' | 'resolved' | 'all'): ConflictView[]
useConflict(id: string): ConflictView | null
useAudit(p: { category?: AuditCategory; customerId?: string; productId?: string; limit?: number }): AuditItem[]
useDashboard(dayKey?: string): DashboardView
useSyncInfo(): SyncInfo
useOutbox(limit?: number): OutboxItem[]
useSettings(): ShopSettings
useCustomerStatement(customerId: string): CustomerStatement | null
readDb: { all<T>(sql: string, params?: (string | number | null)[]): T[]; get<T>(sql: string, params?: (string | number | null)[]): T | undefined }  // SELECT only, for @khata/reports
useQuery<T>(fn: () => T, deps: unknown[]): T                      // re-runs fn after every write or sync; use with readDb + @khata/reports
```

### 8.7 Judge and sync API (app: `@/sync/judge`, for Track B screens)

```ts
setForceOffline(on: boolean): void
dropNextAck(): void
setFlaky(on: boolean): void
syncNow(): Promise<{ ok: boolean; pushed: number; pulled: number; duplicates: number; rejected: number; message: string }>
replayLastBatch(mode: 'same_batch' | 'new_batch'): Promise<{ ok: boolean; replayed: boolean; applied: number; duplicates: number; rejected: number; message: string }>
simulateOtherCounter(req: SimulateRequest): Promise<{ ok: boolean; message: string }>   // bypasses force-offline on purpose
runIntegrityCheck(): IntegrityReport
rebuildProjections(): IntegrityReport
fetchServerSummary(): Promise<StateSummary | null>
setClockSkew(ms: number): void
getClockInfo(): { deviceNow: number; correctedNow: number; offsetMs: number; skewMs: number; lastHlc: string }
getSyncLog(limit?: number): AuditItem[]                           // category 'sync'
resetDevice(): Promise<void>                                     // wipe local DB + secure keys, back to setup
insertDevFixtures(): void                                        // dev data: before A3 writes projection rows directly; from A3 on, the same data through real commands
```

### 8.8 Helpers everyone may import from `@khata/core`
`formatPaise(p)` ("Rs 1,23,456.00" style with the rupee sign: `₹1,23,456.00`), `formatPaiseShort(p)` (`₹1.2L`), `parseRupeesInput(s): number | null` (paise), `formatQty(qtyMilli, unit)`, `parseQtyInput(s, unit): number | null`, `lineTotalOf(qtyMilli, unitPricePaise)`, `formatDateTime(ms)`, `formatDay(dayKey)`, `dayKeyIST(ms)`, `monthKeyIST(ms)`, `maskPhone(p)`, `normalizePhone(s): string | null`, `WALKIN_CUSTOMER_ID`, `LIMITS`, all types above.

### 8.9 i18n and routes
- `@/i18n`: `t(key: string, fallback: string, params?: Record<string, string | number>): string`, `useT()` returns that `t`, `setLanguage('en' | 'kn' | 'hi')`, `useLanguage()`. Always pass the English fallback: `t('sale.save', 'Save sale')`. Missing keys never crash.
- `@/routes`: `routes.customer(id)`, `routes.customerEdit(id)`, `routes.newCustomer()`, `routes.newSale(customerId?)`, `routes.newPayment(customerId?)`, `routes.entry(id)`, `routes.correctEntry(id)`, `routes.adjust(customerId)`, `routes.product(id)`, `routes.productEdit(id)`, `routes.newProduct()`, `routes.stock(productId)`, `routes.conflicts()`, `routes.conflict(id)`, `routes.reminders()`, `routes.reminder(customerId)`, `routes.summaries()`, `routes.settings()`, `routes.judge()`, `routes.sync()`. Never hand-write paths.

---

## 9. Repository, ownership, git workflow

### 9.1 Folder tree and owners

```
hackignite\                             owner
  AGENTS.md  CLAUDE.md  plan.md          A
  README.md  CREDITS.md                  D
  package.json package-lock.json         A   (workspaces, scripts; only A changes dependencies)
  tsconfig.base.json eslint.config.mjs vitest.config.ts .nvmrc .gitignore .gitattributes .env.example ownership.json   A
  .githooks/commit-msg                   A
  .github/workflows/ci.yml               A
  scripts/                               A   (check-commit.mjs, task.mjs, ci-ownership.mjs)
  progress/track-A.md .. track-D.md      each track edits only its own file
  docs/  *.pdf SETUP.md RECOVERY.md LIBRARY_NOTES.md tracks/   A
  docs/deploy/                           B
  docs/demo/  docs/qa/  docs/slides/     D
  packages/core/                         A   (contracts + engine; frozen API)
  packages/reports/                      D   (summaries + reminder text, pure TS)
  packages/seed/                         D   (seed data + generator)
  packages/scenarios/src/harness/ src/run.ts test/   A
  packages/scenarios/src/scenarios/      D
  apps/server/                           B   (except below)
  apps/server/src/sync/  apps/server/src/db/schema.ts   A
  apps/mobile/app.json eas.json metro.config.js package.json tsconfig.json   A
  apps/mobile/app/                       A   (thin route files only)
  apps/mobile/src/{db,data,domain,sync,state}/ src/config.ts src/routes.ts src/app-init.ts src/i18n/index.ts   A
  apps/mobile/src/components/ src/theme/ src/security/   C
  apps/mobile/src/screens/               C   (except the 6 folders below)
  apps/mobile/src/screens/{judge,sync,conflicts}/   B
  apps/mobile/src/screens/{payment,adjust,products}/   B   (moved from C on 12 Dec, see section 11)
  apps/mobile/src/features/              D   (reminders, summaries, activity, settings)
  apps/mobile/src/i18n/{en,kn,hi}.ts     D
```

`ownership.json` encodes this table. Nobody but A creates top-level folders, moves files or adds packages.

### 9.2 Branch model: track branches, integrated by A (chosen)
- `main`: integration branch. Only A pushes. Always green. Railway deploys from `main` after I2 (from `track/b` before that).
- `track/b`, `track/c`, `track/d`: one per teammate. A works on `main` directly (A owns the contracts and integrates).
- **Why not everyone on main:** `npm run verify` typechecks the whole app, so one track's broken screen would block every other track's commits. Branches isolate a hallucinating agent to its own branch, while ownership rules still prevent overlapping edits, so merges are conflict free.
- Tracks pull A's latest work with `npm run task -- sync` (fetch + merge `origin/main`) at the start of every task.

### 9.3 Guards against a bad agent
1. **commit-msg hook** (`.githooks/commit-msg` -> `node scripts/check-commit.mjs`): message must start with a task ID (`B3: ...`, `CQ1: ...`; A also `P0.x:`, `I2:`, `HOTFIX:`); the task's track letter must equal `git config khata.track` on that laptop; every staged file must match that track's globs in `ownership.json`. Merge commits are allowed. Installed automatically by `npm install` (`prepare` script runs `git config core.hooksPath .githooks`).
2. **CI** (`.github/workflows/ci.yml`, every push to any branch): `npm ci`, `npm run verify`, and `node scripts/ci-ownership.mjs` which re-checks every non-merge commit in the push (message format + files vs track). A red CI on a track branch blocks integration of that branch.
3. **ESLint boundaries**: screens, features and components may not import `expo-sqlite`, `@/db/*` or `@/sync/*` (except Track B's judge/sync folders importing `@/sync/judge`); `packages/core` may not import react, react-native or expo.
4. **One finishing command**: `npm run task -- done <TASKID> "<message>"` runs verify, stages only the track's owned paths, commits, tags `good/<track>/<TASKID>` and pushes branch + tag. Agents use this instead of raw git.
5. **Rollback**: `npm run task -- rollback` lists recent `good/<track>/*` tags, stashes uncommitted changes (recoverable) and resets the branch to the chosen tag (track branches: reset plus a script-only `--force-with-lease` push; `main`: a revert commit, never a force push). Details: docs/RECOVERY.md.
6. **No `--no-verify`, no force push, no dependency changes** (AGENTS.md). CI catches what slips past the hook.

### 9.4 Verify
`npm run verify` = `npm run typecheck && npm run lint && npm run test`
- typecheck: `tsc --noEmit -p` for packages/core, packages/reports, packages/seed, packages/scenarios, apps/server, apps/mobile.
- lint: `eslint .`
- test: `vitest run` (projects: core, reports, seed, scenarios, server). The mobile app has no unit tests; its logic lives in core.
Expected: exits 0, prints "verify: OK". Takes about 1 to 2 minutes.

### 9.5 Integration points (A merges, runs end to end, tags `int/In`)
| ID | Time | Merges | E2E check |
|---|---|---|---|
| I1 | 5:45 PM | Phase 0 already on main; D1, D3 docs | App opens on 4 phones; server health on Railway |
| I2 | 11:30 PM | B1-B6, C1-C5, D2-D7 | Offline sale on phone, sync to Railway, console shows it |
| I3 | 2:30 AM | everything done so far | Two phones: scenarios 1, 3, 5, 7 by hand; scenario runner green |
| I4 | 5:00 AM | everything; final APK build right after I4 (moved from I5 on 13 Dec) | Full demo script on APK before Checkpoint 2 |
| I5 | 7:00 AM | feature freeze (final APK already built after I4) | Full manual test table on the final APK |
| I6 | after the final APK is verified | docs and fixes only | Tag `release` on the commit the verified APK was built from |

Procedure (A): `git fetch --all` then for each track branch with green CI: `git merge --no-ff origin/track/x`, `npm run verify`; if red, `git merge --abort` or `git reset --hard HEAD~1` (before pushing) and write the failure in that track's progress file "Handoff notes" via a short message to the teammate. Then push `main`, tag `int/In`, announce "merge main now".

### 9.6 Environment
`.env.example` (copy to `apps/server/.env` and `apps/mobile/.env`; never commit real `.env`):
```
# apps/server/.env
PORT=8787
DATA_DIR=./data
ADMIN_KEY=change-me-to-a-long-random-string
# apps/mobile/.env (EXPO_PUBLIC_* is bundled into the app: never put secrets here)
EXPO_PUBLIC_API_URL=https://your-app.up.railway.app
EXPO_PUBLIC_DEFAULT_SHOP_CODE=DEV
```
Shop join secrets are shared only in the team chat. Run commands (identical everywhere): `npm ci`, `npm run dev:server`, `npm run dev:app`, `npm run verify`, `npm run scenarios`, `npm run task -- <done|sync|rollback|status>`.

---

## 10. Phase 0 (Track A with Claude, 3:50 PM to 5:20 PM)

Goal: every file other tracks need exists, compiles and has a clear TODO, with one finished example per pattern. Push after each step so teammates can start early.

| Step | Output | Done when |
|---|---|---|
| A0.1 | Planning files already in `<drive>:\hackignite`; `git init` on top of the GitHub repo, root tooling: workspaces, tsconfig.base, eslint config, vitest config, ownership.json, scripts (check-commit, task, ci-ownership), hooks, CI, .gitignore, .env.example, .nvmrc | `npm ci && npm run verify` passes; a test commit touching another track's file is rejected |
| A0.2 | `packages/core/src/model/*` (all contracts in section 8), `src/lib/*` (money, qty, hlc, ids, time, hash, text) **fully implemented with tests** | `npm run test -w @khata/core` green |
| A0.3 | Core engine skeleton: SqlDb interface, device migrations (5.1), testing helpers (`@khata/core/testing`), fold/local/sync/validate files with exported signatures and `TODO(A1..A4)` bodies; **golden query `listCustomers` + its test**; dev fixtures inserter | typecheck green; golden test green |
| A0.4 | `apps/server` skeleton: config, `db.ts` (node:sqlite wrapper, golden), schema, auth middleware, **golden routes `/health` and `/v1/devices` + test**, stubs (register, push, pull, summary, simulate, console, admin), events bus stub, Dockerfile, `public/console.html` placeholder | `npm run dev:server` serves `/health`; server test green |
| A0.5 | `apps/mobile`: SDK 58 app, pinned deps, app.json (expo-router, expo-sqlite useSQLCipher, expo-build-properties), metro config, `@/*` paths, root layout (init gate, lock gate slot, error boundary), all route files, screen stubs per track, theme, **golden UI kit (Screen, Button, MoneyText, ListRow) and golden screen CustomerListScreen**, data hooks, domain stubs returning `NOT_IMPLEMENTED`, sync transport with **golden `checkServerHealth()`**, stores, i18n helper + en skeleton | App opens in Expo Go on a phone; Customers tab lists dev fixtures |
| A0.6 | `packages/reports`, `packages/seed`, `packages/scenarios` skeletons with stubs and one passing test each | verify green |
| A0.7 | `docs/LIBRARY_NOTES.md`: exact APIs and snippets at our versions (expo-router, RN core, expo-sqlite (A only), secure-store, local-auth, crypto, network, haptics, clipboard, Share, zod 4, zustand 5, Express 5, node:sqlite, vitest, noble) and a "does not exist here" list | file committed |
| A0.8 | Push `main`, create `track/b`, `track/c`, `track/d`, tag `good/a/P0`, announce | teammates can `git clone` and `npm ci` |

**While Phase 0 runs (until about 5:20 PM):**
- B: SETUP.md 1-3, Railway account and empty project, Expo account, `npm i -g eas-cli@28.3.0` not needed (use `npx`), cloudflared installed, read sections 4-7. Draft `docs/deploy/` notes offline (commit after P0).
- C: SETUP.md, Expo Go SDK 58 on phone, paper sketches of Home, Customers, Customer detail, New sale, Payment, Products following section 11.3 and the usability rules in track-C.md.
- D: D1 seed data JSON (needs only section 5 and track-D.md), D3 Checkpoint 1 slides, D2 English string list.

---

## 11. Tracks and task index

Tag meaning: **[CLAUDE]** needs a strong model (only Track A). **[ANY]** a weaker model can do it from the brief. Every task's full spec (inputs, outputs, signatures, sample data, steps) is in `docs/tracks/track-X.md` under the same ID. "Files not to touch" for every task = everything outside the track's ownership (section 9.1) plus all contract files (section 8). Every task's last step is `npm run task -- done <ID> "<msg>"`.

**Change, 12 Dec 7:45 PM:** Track C was behind (only C0 done), so C6 (receive payment), C8 (balance adjustment) and C9 (products) moved to Track B as B15, B16, B17. `ownership.json` moved `apps/mobile/src/screens/{payment,adjust,products}/**` from C to B; the specs moved from docs/tracks/track-C.md to docs/tracks/track-B.md unchanged. Track C keeps the UI kit and builds `CustomerPicker` with `allowWalkIn` (C5). B and C pick this up with `npm run task -- sync`.

### 11.1 Track A: core, sync, integrity, integration (Team lead + Claude)

| ID | Title | Tag | Files | Deps | Done when | Est |
|---|---|---|---|---|---|---|
| A0.1-A0.8 | Phase 0 (section 10) | CLAUDE | everything listed in section 10 | - | section 10 checks | 90m |
| A1 | Core fold: ledger statuses, LWW, merges, products, oversell, all conflict detectors, resolutions, checksum + property tests (1,000 shuffles, duplicates, invariants) | CLAUDE | packages/core/src/fold/**, src/validate/** | A0.2 | `npm run test -w @khata/core` green incl. `fold.property.test.ts` | 120m |
| A2 | Server sync: push (receipts, batches, per-op validation, events), pull (paging, checksum), shopState cache + tests (replay, partial failure, 500 path, paging) | CLAUDE | apps/server/src/sync/** | A1 | `npm run test -w @khata/server` green | 60m |
| A3 | Local engine: projector, commands (section 8.5), audit writer, queries (section 8.6), integrity check + rebuild; tests on node:sqlite proving projections == foldShop | CLAUDE | packages/core/src/local/** | A1 | core tests green incl. `local.equivalence.test.ts` | 120m |
| A4 | Sync client: runSyncCycle (push batches, results, pull pages, cursor, HLC receive, clock offset, checksum compare, epoch) + in-process 2-device convergence test | CLAUDE | packages/core/src/sync/** | A2, A3 | `sync.e2e.test.ts` green | 60m |
| A5 | App wiring: expo-sqlite adapter + SQLCipher key, init (random source, device id, clock), domain bindings, live hooks, SyncEngine (triggers, backoff, force offline, drop ack, flaky, skew), judge API, register flow | CLAUDE | apps/mobile/src/{db,data,domain,sync,state}/**, app-init.ts | A3, A4 | On phone: offline sale, restart, sync to Railway, checksum "Verified" | 90m |
| A6 | Scenario harness (SimDevice, test server, assertConverged), golden scenarios S05 and S07, runner CLI + vitest | CLAUDE | packages/scenarios/src/harness/**, src/run.ts, test/** | A4 | `npm run scenarios` prints S05, S07 PASS | 60m |
| A7 | Integrations I2-I6 | CLAUDE | merge commits; small fixes anywhere (announce) | all | section 9.5 checks | 30m each |
| A8 | Release APK troubleshooting (SQLCipher, R8, monorepo) | CLAUDE | apps/mobile config only | B8 | APK installs and opens offline | as needed |
| A9 | Performance: pull and project 5,000 seed ops in under 15 s on a mid-range phone | CLAUDE | packages/core/src/local/** | A5, D10 | timed on phone, logged in progress | 30m |
| AQ1 | Extra pure-fold unit tests, one per scenario row in 7.3 | ANY | packages/core/src/fold/*.test.ts (new files only) | A1 | tests green | 45m |
| AQ2 | Manual two-phone run of docs/demo/TEST_CASES.md, log bugs in progress/track-A.md | ANY | progress/track-A.md | I3 | table filled | 40m |
| AQ3 | Update LIBRARY_NOTES.md with gotchas found by teammates (from their progress files) | ANY | docs/LIBRARY_NOTES.md | - | committed | 20m |
| AQ4 | Measure and record verify time, APK size, cold-start time, sale time (stopwatch) | ANY | progress/track-A.md | A5 | numbers recorded | 20m |

### 11.2 Track B: backend, console, deployment, sync visibility screens

| ID | Title | Tag | Files | Deps | Done when | Est |
|---|---|---|---|---|---|---|
| B0 | Accounts and tools (Railway, Expo, cloudflared) | ANY | none | - | logged in | 20m |
| B1 | Config, redacting logger, error middleware, request IDs | ANY | apps/server/src/{config,log,app}.ts, src/middleware/** | P0 | tests in `log.test.ts` green | 40m |
| B2 | Device registration + shop admin CLI + POST /admin/shops + rate limit | ANY | src/routes/devices.ts, src/routes/admin.ts, src/auth.ts, scripts/shop.ts | B1 | `register.test.ts` green; `npm run shop -- create DEV "Dev Shop" <secret>` works | 60m |
| B3 | Deploy to Railway (Dockerfile, volume, env), docs/deploy/RAILWAY.md | ANY | apps/server/Dockerfile, docs/deploy/** | B2 | phone browser opens https://.../health | 45m |
| B4 | Event bus + SSE + console login + console page v1 (live feed) | ANY | src/events.ts, src/routes/console.ts, public/** | B1 | page shows events from `npm run demo:events` | 60m |
| B5 | GET /v1/state/summary using A's shopState | ANY | src/routes/state.ts | A2 | `state.test.ts` green | 30m |
| B6 | Console v2: devices panel, counters, big checksum, conflict feed, masking | ANY | public/** | B4, B5 | screenshot in progress file | 60m |
| B7 | Admin: revoke, list devices, POST /v1/dev/simulate (core builders + A's processOp) | ANY | src/routes/admin.ts, src/routes/simulate.ts | A2 | `simulate.test.ts` green | 60m |
| B8 | EAS builds: smoke (5:45 PM), real (10:30 PM), final (right after I4); record links | ANY | progress/track-B.md only | P0; final build: I4 | APK link recorded and installed | 20m each |
| B9 | App: Judge panel screen | ANY | apps/mobile/src/screens/judge/** | P0 (stubs), A5 (real) | all buttons work on phone | 75m |
| B10 | App: Sync screen (status, outbox, sync log, rejected ops) | ANY | apps/mobile/src/screens/sync/** | P0 | renders with real data after A5 | 45m |
| B11 | App: Conflict inbox + detail | ANY | apps/mobile/src/screens/conflicts/** | P0 | resolves a conflict on phone | 60m |
| B12 | POST /admin/scenarios/run + console button + live results | ANY | src/routes/admin.ts, public/** | A6, D11 | button shows 10/10 PASS | 45m |
| B13 | Tunnel and LAN fallbacks, keep-warm, docs/deploy/FALLBACK.md, seed DEMO shop script | ANY | apps/server/scripts/**, docs/deploy/** | D10 | fallback rehearsed once | 40m |
| B14 | Hardening: body limit, security headers, push rate limit, log redaction tests | ANY | src/middleware/** | B1 | tests green | 30m |
| B15 | App: Receive payment (was C6) | ANY | apps/mobile/src/screens/payment/** | P0 | payment recorded, balance updates | 40m |
| B16 | App: Balance adjustment (was C8) | ANY | apps/mobile/src/screens/adjust/** | P0 | adjustment recorded | 30m |
| B17 | App: Products: list, detail (moves), form, stock adjust (was C9) | ANY | apps/mobile/src/screens/products/** | P0 | restock and count work | 75m |

### 11.3 Track C: core app screens and UI kit

| ID | Title | Tag | Files | Deps | Done when | Est |
|---|---|---|---|---|---|---|
| C0 | Phone setup, paper sketches | ANY | none | - | sketches photographed into progress | 30m |
| C1 | UI kit: TextField, AmountInput, Card, Badge, Chip, SearchBar, EmptyState, ConfirmDialog, Toast, QtyStepper, SectionHeader, Fab, ErrorBanner + kit preview screen | ANY | src/components/ui/**, src/screens/dev/** | P0 | /dev/kit shows every component | 75m |
| C2 | Security: PIN hash/verify/lockout, biometric; Setup screen; Lock screen | ANY | src/security/**, src/screens/onboarding/**, src/screens/lock/** | C1 | fresh install: setup, PIN, lock after background | 75m |
| C3 | Home screen | ANY | src/screens/home/** | C1 | shows dashboard + quick actions | 45m |
| C4 | Customers: list (extend golden), detail, form, archive | ANY | src/screens/customers/** | C1 | create, edit, archive on phone | 75m |
| C5 | New sale (the star screen) | ANY | src/screens/sale/** | C1, C4 | regular customer sale in under 10 s | 90m |
| C7 | Entry detail, void, correct | ANY | src/screens/entries/** | C5, B15 | void and correct work, history shown | 60m |
| C10 | More menu screen + polish pass (empty states, haptics, a11y labels, Kannada overflow) | ANY | src/screens/more/**, any C file | all C | checklist in track-C.md ticked | 60m |

C6, C8, C9 moved to Track B as B15, B16, B17 (see the change note at the top of this section).

### 11.4 Track D: money features, data, tests, story

| ID | Title | Tag | Files | Deps | Done when | Est |
|---|---|---|---|---|---|---|
| D0 | Setup, read plan | ANY | none | - | - | 20m |
| D1 | Seed data JSON: 25 Hubballi customers, 40 products with real prices | ANY | packages/seed/data/** | - | `seed-data.test.ts` green | 60m |
| D2 | i18n: en complete, kn, hi | ANY | apps/mobile/src/i18n/{en,kn,hi}.ts | P0 | `npm run i18n:check` passes | 60m |
| D3 | Checkpoint 1 slides (6 slides) + diagrams | ANY | docs/slides/** | - | PDF in docs/slides/ by 5:45 PM | 60m |
| D4 | Reports: daily and monthly summaries | ANY | packages/reports/src/summaries.ts + test | P0 (A3 for real data) | tests green | 75m |
| D5 | Reports: reminder builder en/kn/hi + UPI link + privacy test | ANY | packages/reports/src/reminders.ts + test | P0 | tests green | 60m |
| D6 | App: reminders list + composer | ANY | src/features/reminders/** | C1, D5 | share sheet opens with edited text | 60m |
| D7 | App: summaries screen with bar chart (plain Views) | ANY | src/features/summaries/** | C1, D4 | daily + monthly visible | 60m |
| D8 | App: activity log screen with filters and before/after | ANY | src/features/activity/** | C1 | filters work | 45m |
| D9 | App: settings screen (shop profile, language, PIN, server, privacy, wipe) | ANY | src/features/settings/** | C1, C2 | language switch works | 60m |
| D10 | Seed generator: 60 days of realistic history via core commands -> out/seed-ops.json | ANY | packages/seed/src/** | A3 | `npm run seed:generate` deterministic (same checksum twice) | 75m |
| D11 | Scenario scripts S01-S04, S06, S08-S10 | ANY | packages/scenarios/src/scenarios/** | A6 | `npm run scenarios` 10/10 PASS | 90m |
| D12 | Manual test table docs/demo/TEST_CASES.md; run it at I4 and I5 | ANY | docs/demo/** | - | table filled with results | 45m |
| D13 | README.md, CREDITS.md (libraries + AI disclosure), submission text | ANY | README.md, CREDITS.md, docs/slides/** | - | reviewed by A | 60m |
| D14 | Demo script, backup plan, Judge Q&A sheet, final slides | ANY | docs/demo/**, docs/qa/**, docs/slides/** | - | dry run done twice | 75m |

---

## 12. Timeline (IST, re-baselined at 3:00 PM, 12 Dec)

| Time | A (lead + Claude) | B | C | D |
|---|---|---|---|---|
| 3:00-3:50 PM | Planning docs (this) | Setup, B0 | Setup, C0 | Setup, D1 |
| 3:50-5:20 | **Phase 0** (Claude burst 1) | B0, read plan | C0 sketches | D1, D3 |
| 5:20-5:45 | Push P0, help teammates clone | clone, verify, B1 | clone, verify, C1 | clone, verify, D2 |
| 5:45 | **I1**, EAS smoke build started (B8) | B8 smoke, B1 | C1 | D3 done |
| 6:00-8:00 | **Checkpoint 1** (A presents framing, schema, protocol, scenario table). Then A1 (Claude burst 2) | B2, B3 | C1, C2 | D2, D5 |
| 8:00-9:30 | Dinner. Claude continues A1 if running | dinner | dinner | dinner |
| 9:30-11:30 | A2, A3 (Claude) | B4, B5 | C3, C4 | D4, D8 |
| 11:30 PM | **I2** | B8 real build kicked off after I2 | | |
| 11:30-1:00 AM | A4, A5 (Claude) | B6, B10 | C5 | D6, D7 |
| 1:00-1:30 | Refreshments | | | |
| 1:30-2:30 | A5 finish, A6 | B9, B11 | C6, C8 | D9, D10 |
| 2:30 AM | **I3** two-phone e2e | | | |
| 2:30-5:00 | A9, fixes, A8 if APK issues | B7, B12 | C7, C9 | D11, D12 |
| 5:00 | **I4**, then final APK build (B8 final, moved from I5 on 13 Dec), APK on both phones | B8 final | | |
| 5:30-7:00 | **Checkpoint 2** (working integrated prototype, until 7:30); bug list | B13, B14 | C10 | D14 draft |
| 7:00 | **Feature freeze** (only bug fixes, docs, slides). **I5** (final APK already built after I4) | | | |
| 7:00-8:30 | Final APK on both phones: demo path (section 15) and manual test table; breakfast 7:30-8:30 | | | |
| After the final APK is verified | **I6**: tag `release` on the commit the verified APK was built from | | | |
| 8:30-11:00 | Rehearsal x2, backup video recorded at 10:00 | console polish | UI bug fixes | README, slides, Q&A |
| 11:00 | Submit form | | | |
| 11:30 AM | **Code freeze** | | | |

Rest: each person takes one 60 to 90 minute nap between 1:30 AM and 5:00 AM, staggered (D 1:30, C 2:30, B 3:30); A naps only if Claude is idle.

**Checkpoint 1 shows:** problem framing and scoring map (sections 1-2), architecture diagram (4.1), schema (5), protocol and conflict table (6-7), convergence argument (7.4), app skeleton on a phone, server /health on Railway, core lib tests passing (and A1 fold tests if done).
**Checkpoint 2 shows:** full demo script (section 15) on APK with two phones, console, scenario runner partial or full, reminders, summaries, audit log.

---

## 13. Claude usage plan (Pro, 5-hour windows, 2 manual resets)

| Burst | When | Work | Notes |
|---|---|---|---|
| 1 | now to 5:20 PM | Planning docs + Phase 0 | If the window dies before A0.5 is pushed, **spend reset #1 immediately**: Phase 0 unblocks three people. |
| 2 | 6:00 PM to ~11:30 PM (new window) | A1, A2, A3 | Hardest logic. Start A1 during Checkpoint 1 wait. |
| 3 | ~11:30 PM to ~4:30 AM (new window) | A4, A5, A6, I2, I3 | If burst 2 window dies before A3 is green, spend reset #1 here (if unused). |
| 4 | ~4:30 AM to ~9:30 AM | I4, A8 APK issues, CP2 fixes, I5 | |
| Reserve | **Reset #2 is kept for 3:00 AM to 11:00 AM integration and debugging.** | | Spend only on a blocker that weak models failed on twice. |

Token discipline: open a fresh Claude session per task with "Read AGENTS.md, docs/tracks/track-A.md section <ID>, progress/track-A.md. Do <ID>." Do not paste plan.md. Use `/compact` between tasks. While Claude is unavailable, Track A's human runs AQ tasks with Antigravity or the backup chain.

---

## 14. Test strategy

1. **Core unit tests** (A0.2, A1, A3, AQ1): money/qty rounding, HLC monotonicity and receive, UUIDv7 format, each fold rule, each conflict detector, checksum stability.
2. **Property tests** (A1, `fold.property.test.ts`): seeded PRNG generates 3 devices x 40 random ops with random offline windows and server interleavings. For 1,000 seeds: `foldShop(shuffle(ops))` and `foldShop(ops ++ duplicates)` give identical checksums; invariants hold (balance = sum of active entries; stock = opening + adjustments - active sale lines; each correction target has at most one active replacement; no entry both active and voided).
3. **Local equivalence** (A3): apply the same random op streams through the SQL projector in random batch sizes; `runIntegrityCheck()` reports zero mismatches and the same checksum as `foldShop`.
4. **Server tests** (A2, B-tasks): replay same batch (same response, no new rows), new batch with old ops (all duplicate), malformed op in the middle (rejected, rest applied), dependent op rejected, forced exception (500, retry safe), pull paging and checksum.
5. **Scenario runner** (A6, D11): 10 scenarios from section 7.3 with virtual phones running the real core engine against an in-process server (CI) or a live URL (`npm run scenarios -- --url https://...`). Each asserts its expected outcome and full convergence (all devices and server: same checksum).
6. **Manual test table** (D12, docs/demo/TEST_CASES.md): judge-style steps with expected results, run on APK at I4 and I5.

---

## 15. Demo script (6 minutes) and backup

Setup: Phone A mirrored to the projector (scrcpy over USB), Phone B in hand, laptop showing the live console. Both phones joined shop DEMO (seeded with 60 days of history) and synced.

| Time | Step | Proof shown |
|---|---|---|
| 0:00 | One line: "Paper khatas get lost and cloud apps die without network. KhataSetu keeps every rupee, offline." | |
| 0:20 | **Airplane mode ON** (Phone A). Credit sale for Ramesh: recent customer, 3 frequent products, Save (stopwatch: under 10 s). Payment Rs 500 from Lakshmi. Stock drops; low-stock banner. | Offline writes |
| 1:20 | Swipe app away, reopen offline, PIN. Data intact. Sync screen: 3 pending ops with IDs and HLC timestamps. | Restart resilience |
| 2:00 | **Airplane mode OFF.** Auto sync. Console shows batch, 3 applied. Phone shows "Verified", checksum equals console checksum. | Sync |
| 2:40 | Judge panel: **Replay last batch.** Console: "BATCH REPLAY, 0 new, 3 duplicate". Balances unchanged, checksum unchanged. Then **Drop next ack** + new sale: second sync shows "1 duplicate". | Idempotency |
| 3:20 | **Conflict.** Both phones force offline. A: adjust Ramesh to Rs 1,000 (saw Rs 800) and change his phone. B: Rs 300 sale for Ramesh, also change his phone. Both reconnect. Both show Rs 1,300, two conflict cards. Resolve on A ("Make it Rs 1,000"); B updates; checksums match on A, B and console. | Conflict resolution |
| 4:30 | Oversell: last Sunflower Oil sold on both phones offline, reconnect: stock -1 flag. Activity tab: every step with before/after and device. | Integrity + audit |
| 5:10 | Reminder for Ramesh in Kannada with UPI link, edit a line, share sheet. Summaries: today and this month. | Reminders, summaries |
| 5:40 | Console: **Run scenarios** -> 10/10 PASS. Integrity check on phone: 0 mismatches. Close: privacy (PIN, SQLCipher, token auth, HTTPS) and AI disclosure. | Unseen scenarios |

**Backup if the network fails on stage:** (1) switch phones to the laptop hotspot fallback (3.3) with the pre-seeded local server; (2) for the conflict step use one phone + "Simulate other counter" (server-side); (3) last resort: play the backup video recorded at 10:00 AM, then show the live offline parts (they need no network).

---

## 16. Risks, mitigations, cut list

| Risk | Mitigation |
|---|---|
| Expo Go on Play Store not on SDK 58 | Sideload SDK 58 Expo Go from expo.dev/go; or dev build via EAS |
| EAS free queue slow | Smoke build at 5:45 PM to learn queue time; local Gradle on A's laptop (Android Studio, JDK 17) as fallback |
| SQLCipher or R8 breaks the APK | Detected at the smoke build; switches in RECOVERY.md section 6; worst case ship without SQLCipher and say so |
| Metro does not resolve workspace TS packages | Verified in A0.5; fallback `watchFolders` + `extraNodeModules` in metro.config.js |
| node:sqlite missing on host | Dockerfile pins `node:22-slim`; fallback laptop + tunnel |
| Venue network | Three hosting fallbacks (3.3), USB `adb reverse` for Metro, backup video |
| Weak model breaks contracts or other tracks | Ownership hook + CI + lint boundaries + track branches + rollback tags |
| Claude quota runs out | Front-loaded [CLAUDE] work, pseudo-code in this plan, reset #2 reserved, AQ queue |
| Projection drift from fold | Same core functions, equivalence tests, integrity check + rebuild button |
| Time | Cut list below, feature freeze 7:00 AM |

**Cut list (drop first to last):** voice entry; Hindi strings (keep English + Kannada); console scenario button (keep CLI); flaky-network switch (keep drop-ack); biometric (keep PIN); summaries chart (keep numbers); customer merge action (keep detection + archive); simulate endpoint (use two phones); SQLCipher (keep lock + secure store).
**Never cut:** offline writes and restart, push/pull with idempotency and batch replay, conflict inbox with at least field, stale adjustment, void-vs-correct and oversell, audit log, integrity check + checksum, reminders, daily and monthly summaries, PIN lock.

---

## 17. Submission checklist (owner D, reviewed by A)
- Title and description, PS05 statement and our solution (README top).
- GitHub link (public or shared with judges), tag `release`.
- Working prototype: APK link + Railway URL + console URL.
- Presentation PDF in docs/slides/.
- Tech stack (section 3) and credits (CREDITS.md: every library, dataset note "synthetic seed data made by the team", AI tools used: Claude Code, Google Antigravity with Gemini models, free models via FreeLLMAPI/OmniRoute).
- Every member can explain sections 4, 6 and 7 (docs/qa/JUDGE_QA.md drill).
