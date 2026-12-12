# Track B brief: backend, live console, deployment, sync visibility screens

You are Track B. Your laptop works on branch `track/b`. Every task here is tagged [ANY]: you can do it from this file alone.
If this file and plan.md disagree, plan.md wins. If something here looks wrong or unclear, STOP and write the question in progress/track-B.md under "Questions". Never redesign.

## Kickoff message (paste into your agent: Antigravity, Claude Code CLI, Cline)

```
You are the Track B agent for the KhataSetu hackathon repo (<drive>:\hackignite, branch track/b).
First read AGENTS.md, then docs/tracks/track-B.md, then progress/track-B.md.
Do ONLY the next task whose status is "todo" in progress/track-B.md, exactly as
docs/tracks/track-B.md specifies. Touch only the files that task lists.
Never add or upgrade packages, never edit contracts, never use git directly
except through `npm run task -- ...`. Before finishing run `npm run verify`,
then `npm run task -- done <TASKID> "<summary>"`, then update progress/track-B.md
(status + handoff note). If anything is unclear, stop and write the question in
progress/track-B.md. Keep answers short.
```

## Context
KhataSetu is an offline-first ledger app for small shops (kirana). Phones record sales, payments and stock offline as immutable "ops" and sync them with our server. The server stores ops idempotently (replays never duplicate), validates them, and computes a checksum of the shop state. Your job: everything around the sync core: auth, registration, the live console that makes sync visible to judges, deployment, the "simulate another counter" endpoint, the scenario-runner button, and the app screens Judge panel, Sync status, Conflict inbox, plus (moved from Track C on 12 Dec) Receive payment, Balance adjustment and Products.
Track A owns the sync engine itself (`apps/server/src/sync/**`) and all contracts. You call A's functions; you never change them.

## Owned paths (you may create and edit only these)
- `apps/server/**` EXCEPT `apps/server/src/sync/**` and `apps/server/src/db/schema.ts`
- `apps/mobile/src/screens/judge/**`, `apps/mobile/src/screens/sync/**`, `apps/mobile/src/screens/conflicts/**`
- `apps/mobile/src/screens/payment/**`, `apps/mobile/src/screens/adjust/**`, `apps/mobile/src/screens/products/**` (B15 to B17, moved from Track C on 12 Dec)
- `docs/deploy/**`
- `progress/track-B.md`

## Never touch
`packages/**`, `apps/server/src/sync/**`, `apps/server/src/db/schema.ts`, `apps/server/package.json` (ask A for scripts), every `package.json`, `package-lock.json`, `apps/mobile/app/**`, any other `apps/mobile/src/**` folder, `plan.md`, `AGENTS.md`, `docs/tracks/**`, other tracks' progress files.

## Contracts you consume (read-only)
- `@khata/core` exports: `ConsoleEvent`, `StateSummary`, `SimulateRequest`, `SimulateResponse`, `RegisterRequest`, `RegisterResponse`, `ApiError`, `OpResult`, `sha256Hex`, `uuidv7`, `newDeviceId`, `maskName`, `maskPhone`, `formatPaise`, `buildOp`, `WALKIN_CUSTOMER_ID`, `LIMITS` (plan.md section 8).
- From Track A in `apps/server/src/sync/`: `getShopState(db, shopId)`, `buildStateSummary(db, shopId)`, `processOps(db, shopId, authorDeviceId, rawOps, batchId)`, `handlePush`, `handlePull` (signatures: docs/tracks/track-A.md A0.4).
- Server DB wrapper `apps/server/src/db/db.ts`: `db.run(sql, params)`, `db.get<T>(sql, params)`, `db.all<T>(sql, params)`, `db.tx(() => ...)`. Tables: plan.md section 5.2.
- App (for B9-B11): `@/sync/judge` (plan 8.7), `@/data` hooks `useSyncInfo`, `useOutbox`, `useConflicts`, `useConflict` (plan 8.6), `@/domain` `resolveConflict` (plan 8.5), `@/components/ui` kit, `@/i18n` `t()`, `@/routes` `routes`.
- App (for B15-B17): the `@/data` hooks and `@/domain` functions each task names (plan 8.5, 8.6), `@khata/core` helpers `formatPaise`, `parseRupeesInput`, `formatQty`, `parseQtyInput`, `isDecimalUnit`, `formatDateTime`, `WALKIN_CUSTOMER_ID` and the view types, `expo-router` (`router`, `useLocalSearchParams`), `expo-haptics`. Never import `expo-sqlite`, `@/db/*` or `@/sync/*` in these screens.

## Golden examples to copy
| Pattern | File |
|---|---|
| Express route with auth + DB + JSON errors | `apps/server/src/routes/devices.ts` (`GET /v1/devices`) |
| Public route | `apps/server/src/routes/health.ts` |
| Auth middleware | `apps/server/src/auth.ts` (`requireDevice`) |
| Route test (start app on port 0, fetch) | `apps/server/test/devices.test.ts` |
| App screen | `apps/mobile/src/screens/customers/CustomerListScreen.tsx` |
| App API call | `apps/mobile/src/sync/transport.ts` (`checkServerHealth`) |
Exact library APIs: docs/LIBRARY_NOTES.md (Express 5, node:sqlite, zod 4, vitest, expo-router, RN core).

## Rules specific to Track B
- Error JSON shape is always `{ "error": { "code": "<ApiErrorCode>", "message": "<text>" } }`. Codes: UNAUTHORIZED, FORBIDDEN, BAD_REQUEST, NOT_FOUND, RATE_LIMITED, SHOP_NOT_FOUND, BAD_JOIN_SECRET, INTERNAL.
- Validate every request body with zod `safeParse`; on failure respond 400 BAD_REQUEST with `z.prettifyError(result.error)`.
- Never log request bodies, names, phone numbers, tokens or secrets. Use `log.info(msg, fields)` from B1 (it redacts).
- No new npm packages. Use `node:crypto` for random bytes, scrypt, sha256 and `timingSafeEqual`.
- Times are `Date.now()` ms. IDs from `@khata/core` (`uuidv7(Date.now())`).

## How to run and verify
- `npm run dev:server` (port 8787). Health: `curl.exe http://localhost:8787/health`.
- Tests only for the server: `npm run test -- --project apps/server` (or `npx vitest run apps/server`).
- Before finishing any task: `npm run verify` must print `verify: OK`.
- Finish: `npm run task -- done B<N> "<summary>"`.

---

## B0 Accounts and tools (20 min)
Goal: be able to deploy and build. Steps: create Railway account (GitHub login); install cloudflared (`winget install --id Cloudflare.cloudflared`); log in to the team Expo account in the browser (credentials from team lead); `npx eas-cli@28.3.0 whoami` after `npx eas-cli@28.3.0 login`.
Done when: `cloudflared --version` and `npx eas-cli@28.3.0 whoami` both work. Note results in progress/track-B.md. No commit needed.

## B1 Config, logger, error middleware, request IDs (40 min)
Files: `apps/server/src/config.ts`, `apps/server/src/log.ts`, `apps/server/src/middleware/requestId.ts`, `apps/server/src/middleware/errors.ts`, `apps/server/src/app.ts` (only to mount the middleware), `apps/server/test/log.test.ts`.
Specs:
```ts
// config.ts
export type Config = { port: number; dataDir: string; adminKey: string; version: string; isProd: boolean; allowSimulation: boolean };
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config
// PORT default 8787; DATA_DIR default './data'; ADMIN_KEY required when NODE_ENV=production (throw Error('ADMIN_KEY missing')),
// default 'dev-admin-key' otherwise; version '0.1.0'; ALLOW_SIMULATION default true.
// log.ts
export const log: { info(msg: string, fields?: Record<string, unknown>): void; warn(...): void; error(...): void };
// prints one JSON line: {"t":<ms>,"level":"info","msg":"...", ...fields}. Any field whose key matches
// /name|phone|token|secret|key|authorization|cookie|password/i is replaced by "[redacted]". Values that are objects are not printed (replace with "[object]").
// middleware/requestId.ts: sets res.locals.requestId = randomUUID(); header 'x-request-id'.
// middleware/errors.ts: export function errorHandler(err, req, res, next) -> log.error('unhandled', { requestId, path: req.path, err: String(err) }); res.status(500).json({ error: { code: 'INTERNAL', message: 'Internal error' } }).
// Also export notFound(req, res) -> 404 { error: { code: 'NOT_FOUND', message: 'Not found' } }.
```
Test (`log.test.ts`): spy on `console.log`; `log.info('x', { phone: '9876543210', count: 2 })` prints `"phone":"[redacted]"` and `"count":2`.
Done when: `npm run verify` OK.

## B2 Device registration, shop admin (60 min)
Files: `apps/server/src/routes/devices.ts` (add register), `apps/server/src/routes/admin.ts`, `apps/server/src/auth.ts` (add `requireAdmin`, `hashSecret`, `verifySecret`), `apps/server/src/rateLimit.ts`, `apps/server/scripts/shop.ts`, `apps/server/test/register.test.ts`.
Specs:
```ts
// auth.ts additions
export function hashSecret(secret: string): string            // 'scrypt$' + saltHex(16 bytes) + '$' + scryptSync(secret, salt, 32).toString('hex')
export function verifySecret(secret: string, stored: string): boolean   // timingSafeEqual on the derived bytes
export function requireAdmin(req, res, next)                   // header 'x-admin-key' equals config.adminKey (timingSafeEqual on equal-length buffers) OR valid console cookie (B4); else 401
// rateLimit.ts
export function rateLimit(opts: { windowMs: number; max: number; key: (req) => string }): RequestHandler   // in-memory Map; 429 RATE_LIMITED
```
POST `/v1/devices/register` (no device auth; `rateLimit({ windowMs: 600_000, max: 10, key: req => req.ip ?? 'x' })`):
1. Parse `RegisterRequest`. 400 on failure.
2. `SELECT * FROM shops WHERE code = ?` -> 404 SHOP_NOT_FOUND.
3. `verifySecret(joinSecret, shop.join_secret_hash)` false -> 401 BAD_JOIN_SECRET.
4. If a device row with this id exists in a different shop -> 403 FORBIDDEN.
5. Token = `randomBytes(32).toString('base64url')`; `tokenHash = sha256Hex(token)`. Upsert device: `INSERT INTO devices (id, shop_id, name, token_hash, is_simulator, created_at) VALUES (?,?,?,?,0,?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, token_hash = excluded.token_hash, revoked_at = NULL`.
6. Insert `sync_events` row `kind='device_registered'`. Publish `{ kind: 'device', event: 'registered', ... }` (after B4; before B4 skip).
7. Respond `RegisterResponse`: `{ deviceToken, shop: { id, code, name }, serverEpoch: <meta.server_epoch>, serverTime: Date.now(), devices: [...non-revoked devices in shop as DeviceInfo] }`.
POST `/admin/shops` (`requireAdmin`): body `{ code: /^[A-Z0-9-]{3,20}$/, name: 1-60 chars, joinSecret: 4-64 chars, allowSimulation?: boolean }` -> insert shop `{ id: uuidv7(now), join_secret_hash: hashSecret(joinSecret) }` -> 201 `{ id, code, name }`; duplicate code -> 400 BAD_REQUEST "code exists".
`scripts/shop.ts` (CLI, run as `npm run shop -- create DEV "Dev Shop" mysecret` and `npm run shop -- list`): opens the DB with `openServerDb(join(dataDir, 'khata-server.db'))` using `loadConfig()`, creates or lists shops (never prints secrets).
Test `register.test.ts`: create shop via helper; good register returns token and `GET /v1/devices` with that token returns 200; wrong secret 401; unknown shop 404; 11th attempt within window 429.
Done when: verify OK; `npm run shop -- create DEV "Dev Shop" <secret>` then registering from the phone (after A5) works.

## B3 Deploy to Railway (45 min)
Files: `apps/server/Dockerfile` (replace placeholder), `docs/deploy/RAILWAY.md`.
Dockerfile (use exactly; workspace package.json files must all be copied for `npm ci`):
```dockerfile
FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/core/package.json packages/core/
COPY packages/reports/package.json packages/reports/
COPY packages/seed/package.json packages/seed/
COPY packages/scenarios/package.json packages/scenarios/
COPY apps/server/package.json apps/server/
COPY apps/mobile/package.json apps/mobile/
RUN npm ci --workspace @khata/server --workspace @khata/core --workspace @khata/scenarios --workspace @khata/seed --include-workspace-root --ignore-scripts
COPY packages packages
COPY apps/server apps/server
ENV NODE_ENV=production DATA_DIR=/data PORT=8080
EXPOSE 8080
CMD ["npm", "run", "start", "-w", "@khata/server"]
```
Railway steps (write them into RAILWAY.md as you do them): New Project -> Deploy from GitHub repo `SudhanvSK/InnovationIRL` -> service settings: Branch `track/b` until integration I2, then `main`; Variables: `RAILWAY_DOCKERFILE_PATH=apps/server/Dockerfile`, `ADMIN_KEY=<long random>`, `DATA_DIR=/data`, `NODE_ENV=production`; add a Volume mounted at `/data`; Networking -> Generate Domain. Create shops with curl (PowerShell: use `curl.exe`):
`curl.exe -X POST https://<domain>/admin/shops -H "x-admin-key: <ADMIN_KEY>" -H "content-type: application/json" -d "{\"code\":\"DEV\",\"name\":\"Dev Shop\",\"joinSecret\":\"<secret>\"}"` (repeat for `DEMO`).
Post the domain in team chat; ask A to put it into `apps/mobile/eas.json` and `.env.example`.
Done when: `https://<domain>/health` opens in a phone browser on mobile data and returns `{"ok":true,...}`. Record the URL in progress/track-B.md (never the admin key).

## B4 Event bus, SSE, console login, console page v1 (60 min)
Files: `apps/server/src/events.ts`, `apps/server/src/routes/console.ts`, `apps/server/public/console.html`, `apps/server/public/console.js`, `apps/server/public/console.css`, `apps/server/test/console.test.ts`.
```ts
// events.ts
export function publish(e: ConsoleEvent): void       // fan out to subscribers of e.shopId and of '*'; keep last 200 per shop (ring buffer)
export function subscribe(shopId: string, fn: (e: ConsoleEvent) => void): () => void   // returns unsubscribe
export function recent(shopId: string): ConsoleEvent[]
// scenario events use shopId 'scenarios'
```
Console routes:
- `GET /console` -> `public/console.html` (use `express.static(publicDir, { index: 'console.html' })` mounted at `/console`).
- `POST /console/login` body `{ adminKey }` -> if equal to config.adminKey: create session token `randomBytes(24).toString('base64url')`, store in a Map with expiry 12 h, `res.cookie('ks_console', token, { httpOnly: true, sameSite: 'strict', secure: req.secure || req.get('x-forwarded-proto') === 'https', maxAge: 12 * 3600_000 })` -> `{ ok: true }`; else 401. Parse cookies manually from `req.headers.cookie` (no cookie-parser).
- `requireConsole` middleware (export it; B2's `requireAdmin` accepts it too).
- `GET /console/api/shops` -> `[{ id, code, name, deviceCount, opCount }]`.
- `GET /console/events?shop=CODE` -> resolve shop id; headers `Content-Type: text/event-stream`, `Cache-Control: no-cache`, `Connection: keep-alive`, `X-Accel-Buffering: no`; `res.flushHeaders()`; write `retry: 3000\n\n`; write each `recent()` event then live ones as `data: <JSON>\n\n`; heartbeat `: ping\n\n` every 20 s; on `req.on('close')` unsubscribe and clear interval. Also subscribe to `'scenarios'`.
- Dev only (`!config.isProd`): `POST /console/api/test-event` publishes a sample `batch` event for UI testing.
Page v1 (plain HTML + vanilla JS, no frameworks, no CDN): login form (admin key) -> shop dropdown -> live feed list newest first. Row colors: applied green, duplicate amber, rejected red, conflict purple, checksum blue. Use `new EventSource('/console/events?shop=' + code)`.
Test: login wrong key 401; right key sets cookie; `/console/api/shops` without cookie 401, with cookie 200.
Done when: verify OK; page shows the test event live.

## B5 State summary endpoint (30 min)
Files: `apps/server/src/routes/state.ts`, `apps/server/test/state.test.ts`.
`GET /v1/state/summary` with `requireDevice` -> `res.json(buildStateSummary(db, res.locals.auth.shopId))`. Response must parse with `StateSummary` from `@khata/core`.
Test: register device in a fresh shop, call endpoint, `StateSummary.safeParse(body).success === true`, `maxSeq === 0`.
Done when: verify OK.

## B6 Console page v2 (60 min)
Files: `apps/server/public/**` only.
Layout (one page, 3 columns on a laptop): left: devices (name, last seen "12 s ago", simulator badge); center: live feed with filters (All, Applied, Duplicates, Rejected, Conflicts); right: big state checksum (first 8 hex chars, monospace, 48 px, updates on `checksum` events), counters (ops applied, duplicates blocked, rejected, conflicts), and a "Replays blocked" counter that increments on `batch` events with `replayed: true` or `duplicates > 0`. Show op summaries exactly as received (they are already masked). Pulse animation on new rows. Fetch `GET /console/api/shops` on load and `GET /console/api/devices?shop=CODE` (add this route in `console.ts`: devices with `last_seen_at`, `is_simulator`).
Done when: screenshot added to progress/track-B.md (describe it if you cannot attach).

## B7 Revoke, device list, simulate another counter (60 min)
Files: `apps/server/src/routes/admin.ts`, `apps/server/src/routes/simulate.ts`, `apps/server/test/simulate.test.ts`.
- `POST /admin/devices/:id/revoke` (`requireAdmin`): `UPDATE devices SET revoked_at = ? WHERE id = ?`; publish device revoked; 404 if missing. `requireDevice` (golden) already rejects revoked tokens with 403.
- `POST /v1/dev/simulate` (`requireDevice`; 403 FORBIDDEN if `shops.allow_simulation = 0` or `config.allowSimulation` false). Body `SimulateRequest`. Steps:
  1. Simulator device id for the shop: `'dsim' + sha256Hex(shopId).replace(/[^0-9a-z]/g, '').slice(0, 6)` (matches `/^d[0-9a-z]{9}$/`). Insert it once (`is_simulator = 1`, name "Counter SIM", token_hash = sha256Hex(randomBytes(32))).
  2. `const rt = getShopState(db, shopId)`; read `rt.maxSeq` and the folded state (`rt.fold().state`, see A's types for customers, products, entries maps).
  3. Build ONE op with `buildOp(type, payload, { deviceId: simId, hlc, wallTime: Date.now(), knownSeq: rt.maxSeq })` where `hlc = formatHlc(Date.now(), 0, simId)` (import `formatHlc` from core) and payload by kind:
     - `edit_customer_phone`: `customer.update` `{ customerId, set: { phone: req.phone ?? '9000099999' }, prev: { phone: <current phone or null> } }`
     - `add_sale`: `sale.create` for `customerId` with one line of the first non-archived product: qty 1000, price = product price, totals computed with `lineTotalOf`; `balanceBeforePaise` = current balance; `note: 'Simulated counter'`.
     - `duplicate_payment`: `payment.create` with `amountPaise` = `req.amountPaise` or the amount of that customer's latest active payment; method 'cash'.
     - `sell_product`: `sale.create` to `WALKIN_CUSTOMER_ID` with 1 unit (1000 milli) of `productId`, plus a second op `payment.create` of the same amount (two ops).
     - `void_last_entry`: `entry.void` of the customer's latest active entry, reason 'Simulated counter'.
     New entity IDs: `uuidv7(Date.now())`.
  4. `processOps(db, shopId, simId, ops, uuidv7(Date.now()))`; if any result is rejected respond 400 with its message; else 200 `SimulateResponse { opIds, message: 'Counter SIM: <what it did>' }`.
- Test: create shop + customer via `processOps` with a normal device, call simulate `edit_customer_phone`, expect 200 and a new op in `ops` authored by the sim device.
Done when: verify OK.

## B8 EAS builds (20 min each: 5:45 PM smoke, ~11:45 PM real, final right after I4)
The final build depends on I4 (moved from I5 on 13 Dec): build it from the main commit Track A names after I4.
No file changes. From `<drive>:\hackignite\apps\mobile`:
1. `npx eas-cli@28.3.0 build -p android --profile preview --non-interactive`
2. Copy the build page URL into progress/track-B.md, then wait (queue can take 10 to 60 min). When done, open the APK link on both demo phones, install (allow "install unknown apps").
3. If the build fails: copy the first error block (20 lines) into progress/track-B.md under "Questions" and tell A. Do not edit app.json or eas.json.
Done when: APK installed on both phones and opens with airplane mode on.

## B9 App: Judge panel (75 min)
Files: `apps/mobile/src/screens/judge/JudgeScreen.tsx` (+ small components in the same folder).
Imports allowed: `@/sync/judge`, `@/data` (`useSyncInfo`, `useOutbox`, `useCustomers`, `useProducts`), `@/components/ui`, `@/i18n`, react, react-native.
Sections (each a Card with a SectionHeader):
1. Network: Switch "Force offline" (`setForceOffline`), Switch "Flaky network" (`setFlaky`), Button "Drop next ack" (`dropNextAck`, toast "Next acknowledgement will be lost"). Show `syncInfo.status`.
2. Sync: pending count, last sync time, Button "Sync now" (`await syncNow()` -> show `message`), link to Sync screen (`routes.sync()`).
3. Idempotency: Buttons "Replay last batch (same packet)" and "Replay as new batch" -> show result text: `replayed`, applied, duplicates.
4. Other counter: customer picker (first 20 of `useCustomers({ sort: 'recent' })`) and product picker; Buttons: "Edit phone on Counter SIM", "Add Rs 300 sale on Counter SIM" (`amountPaise: 30000`), "Same payment on Counter SIM", "Sell 1 unit on Counter SIM", "Void last entry on Counter SIM" -> `simulateOtherCounter({ kind, customerId, productId, amountPaise })` -> show message.
5. Integrity: Button "Run integrity check" -> show ok/mismatch count, duration, local checksum (first 8 chars, large monospace); Button "Fetch server checksum" (`fetchServerSummary`) -> show server checksum and a green "MATCH" or red "DIFFERENT" badge; Button "Rebuild from log" (confirm dialog first).
6. Clock: `getClockInfo()` values; Buttons "Skew +3 h", "Skew -2 days", "Reset skew" (`setClockSkew(ms)`).
7. Device: device id, name, shop, server URL; Button "Reset this device" (double confirm) -> `resetDevice()`. Keep the Phase 0 Button "Insert dev fixtures" (`insertDevFixtures()`, then toast "Fixtures added"): Tracks C and D use it for test data.
Every async button shows a spinner (Button `loading`) and never crashes on error (catch and show the message).
Done when: every button works on a phone after A5 lands (before A5, buttons show "Not implemented yet" without crashing).

## B10 App: Sync screen (45 min)
Files: `apps/mobile/src/screens/sync/SyncScreen.tsx`.
Show: status chip (offline/idle/syncing/verified/mismatch/error/unregistered with colors from theme), pending and rejected counts, last sync, cursor, local vs server checksum (8 chars) with match badge, Button "Sync now". Outbox list (`useOutbox(100)`): rows with type, `summary`, short opId (first 8), HLC, status badge (pending amber, acked green, rejected red + `rejectCode`). Sync log (`getSyncLog(50)` from `@/sync/judge`): time + summary.
Done when: renders real data after A5.

## B11 App: Conflict inbox and detail (60 min)
Files: `apps/mobile/src/screens/conflicts/ConflictListScreen.tsx`, `ConflictDetailScreen.tsx`.
- List: segmented control Open / Resolved (`useConflicts('open' | 'resolved')`); each card: title, description (2 lines), kind badge, detected time, tap -> `routes.conflict(id)`. Empty state: "No conflicts. All counters agree."
- Detail (`useLocalSearchParams<{ id: string }>()`, `useConflict(id)`): title, description, versions side by side (or stacked on narrow screens): each version card shows label, device name, time, and `fields` as label/value rows. Action buttons from `conflict.actions` (tone primary/neutral/danger -> Button variant). On press: confirm dialog, then `resolveConflict({ conflictId: id, action })`; on `ok` show toast "Resolved" and go back; on error show `error.message`. If resolved: show resolution (action, device, time) and no buttons.
Done when: a conflict created with the Judge panel can be resolved on one phone and shows resolved on the other after sync.

## B12 Scenario runner endpoint and console button (45 min)
Files: `apps/server/src/routes/admin.ts`, `apps/server/public/**`.
`POST /admin/scenarios/run` (`requireAdmin`): respond 202 `{ runId: uuidv7(Date.now()) }` immediately, then spawn a child process (do NOT import `@khata/scenarios`, that would create a dependency cycle):
```ts
import { spawn } from 'node:child_process';
const child = spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx',
  ['tsx', 'packages/scenarios/src/run.ts', '--url', 'http://127.0.0.1:' + config.port, '--admin-key', config.adminKey, '--json'],
  { cwd: repoRoot, env: process.env });   // repoRoot = path.resolve(__dirname, '../../..') from src/routes
// read child.stdout line by line; each line is JSON { scenarioId, title, status, detail }:
// publish({ kind: 'scenario', runId, scenarioId, title, status, detail, at: Date.now() })
```
Ignore lines that are not valid JSON. Only one run at a time (409 BAD_REQUEST "already running" while a child is alive).
Console: "Run scenarios" button and a results table (ID, title, status, detail) filled from `scenario` events.
Done when: button shows the scenarios passing.

## B13 Fallbacks, keep-warm, demo seeding (40 min)
Files: `apps/server/scripts/seedShop.ts`, `docs/deploy/FALLBACK.md`.
- `seedShop.ts`: `npm run seed:demo` is not a root script; run as `npx tsx apps/server/scripts/seedShop.ts --shop DEMO`. Reads `packages/seed/out/seed-ops.json` (Op[]), ensures device `dseed00001` exists in the shop as simulator, then `processOps` in chunks of 200 with batch ids `seed-<n>` style UUIDv7. Prints applied/duplicate/rejected counts. Running it twice must report 0 applied the second time.
- FALLBACK.md: (1) tunnel: `npm run dev:server` then `cloudflared tunnel --url http://localhost:8787`, put the printed https URL into the app (Settings > Server URL); (2) hotspot LAN: laptop on the phone hotspot, `ipconfig` -> IPv4, URL `http://<ip>:8787`, Windows firewall prompt: allow private networks; (3) keep-warm: keep the console page open (20 s heartbeat) or add a free cron ping to `/health` every 5 min; (4) rehearsal log with times.
Done when: fallback 1 rehearsed once with a phone; seeding DEMO twice is idempotent.

## B14 Hardening (30 min)
Files: `apps/server/src/middleware/security.ts`, `apps/server/src/app.ts`, `apps/server/test/security.test.ts`.
`express.json({ limit: '2mb' })`; headers on every response: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store` for `/v1/*`; `app.disable('x-powered-by')`; push rate limit 120 requests/min per device (use `rateLimit` with key `res.locals.auth.deviceId`, mounted after auth on `/v1/sync/push`). Test: headers present; 3 MB body returns 413.
Done when: verify OK.

## Moved from Track C on 12 Dec: B15, B16, B17
Track C is behind, so these three screens moved to Track B (plan.md section 11). The specs below are the old C6, C8 and C9, unchanged except for the notes in this paragraph.
- Owned folders: `apps/mobile/src/screens/payment/**`, `apps/mobile/src/screens/adjust/**`, `apps/mobile/src/screens/products/**`. Never edit `apps/mobile/src/components/**` or `apps/mobile/src/theme/**` (Track C).
- UI kit: the spec names Track C's C1 components (TextField, AmountInput, QtyInput, Segmented, Chip, Badge, SearchBar, Fab, ConfirmDialog, EmptyState) and C5's `CustomerPicker`. Run `npm run task -- sync` first and use each one if it is already exported from `@/components/ui` (or `@/components/CustomerPicker`). If one is missing, write a small local version in the same screen folder (for example `screens/products/parts.tsx`, like `screens/judge/JudgeParts.tsx`) with the exact props of the C1 signature in docs/tracks/track-C.md, so it can be swapped later. Never wait for Track C.
- Usability rules: docs/tracks/track-C.md section "Usability rules" applies to these screens (56 touch targets, Save at the bottom, numeric keyboards, empty states, loading then toast, haptic on save, confirm before destructive actions, `t(key, fallback)` for every string, key format `<screen>.<name>`).
- Before A3 lands, every `@/domain` write returns `{ ok: false, error: { code: 'INTERNAL', message: 'Not implemented yet (A3)' } }`: show it in a toast, never crash. Test data: More > Judge panel > "Insert dev fixtures".
- Commit with the B IDs: `npm run task -- done B15 "..."` (a `C6:` message would be rejected on your laptop).

## B15 App: Receive payment (was C6, 40 min)
File: `apps/mobile/src/screens/payment/NewPaymentScreen.tsx`.
Params `customerId?`. CustomerPicker with `allowWalkIn={false}` (Track C adds that prop in C5; a local picker in `screens/payment/` must simply not offer walk-in: payments always need a real customer). When selected, show current balance (`useCustomer(id)`). AmountInput (autoFocus) and quick chips: "Full due" (balance, only if > 0), ₹100, ₹500, ₹1,000. Segmented method: Cash / UPI / Other. Note TextField. Save -> `recordPayment({ customerId, amountPaise, method, note })`; ok -> show any `value.warnings` messages as an info toast, else success toast "Received {amount} from {name}"; back.
Done when: payment recorded and balance updates on the customer screen.

## B16 App: Balance adjustment (was C8, 30 min)
File: `apps/mobile/src/screens/adjust/AdjustBalanceScreen.tsx`.
Params `customerId`. Show current balance. Segmented: "Set balance to" / "Add or reduce". Set mode: AmountInput (0 allowed: if parse gives null for "0", treat "0" as 0) + Switch "This is an advance (customer paid extra)" which makes the target negative. Add mode: Segmented +/- and AmountInput. Reason chips: "Matched with paper book", "Opening balance", "Discount given", "Other" (Other shows a TextField). Preview line: "₹800.00 -> ₹1,000.00 (+₹200.00)". Save -> `adjustBalance({ customerId, targetBalancePaise, reason })`; target equal to current -> disable Save with hint "No change".
Done when: adjustment recorded.

## B17 App: Products, stock (was C9, 75 min)
Files: `apps/mobile/src/screens/products/ProductListScreen.tsx`, `ProductDetailScreen.tsx`, `ProductFormScreen.tsx`, `StockAdjustScreen.tsx`.
List: SearchBar, Chip "Low stock only", rows: name, price per unit (`formatPaise(price)` + " / " + unit), stock (`formatQty(stockMilli, unit)`), Badge "Low" (warning) if `isLow`, Badge "Oversold" (danger) if `isNegative`. Fab "Add product" -> `routes.newProduct()`.
Detail (`useProduct(id)`, `useStockMoves(id)`): big stock (danger if negative), price, low-stock level, category; buttons "Add stock", "Count stock", "Edit" (`routes.productEdit(id)`), "Archive" (`updateProduct(id, { archived: true })`, confirm). Moves list: kind icon, `deltaMilli` with sign (+ green, - red) via `formatQty`, time, device, note; inactive moves (from voided sales) greyed with "Voided".
Form: name, unit chips (pcs, kg, g, l, ml, pack, dozen), price per unit (AmountInput), low-stock level (QtyInput), category chips (Grains, Pulses, Oil, Essentials, Spices, Dairy, Snacks, Household, Personal care, Vegetables, Other), opening stock (QtyInput, create only). Save -> `createProduct` / `updateProduct` (changed fields only).
StockAdjust (`routes.stock(productId)`): Segmented "Add stock" (mode delta, positive, reason restock) / "Set counted stock" (mode count, reason count) / "Remove" (mode delta, negative value, reason chips damage/return/other). QtyInput, note, preview "12 kg -> 22 kg". Save -> `adjustStock({ productId, mode, valueMilli, reason, note })`.
Done when: restock and count change stock on the phone (after A3).
