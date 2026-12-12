# Track A brief: core engine, sync, integrity, integration

Owner: team lead, working with Claude Code (strong model) in bursts. Weak-model fallback allowed only for tasks tagged [ANY] (AQ1-AQ4).
plan.md wins over this file if they disagree. Read plan.md sections 5-9 before any [CLAUDE] task.

## Kickoff message (paste into a fresh Claude Code session)

```
You are Track A (core + sync + integration) for KhataSetu, repo <drive>:\hackignite.
Read AGENTS.md, then docs/tracks/track-A.md, then progress/track-A.md.
Read plan.md only at the sections the task names (do not read it whole).
Do task <ID> exactly as specified. Keep contracts in plan.md section 8 unchanged
unless the task says so. Run `npm run verify` before finishing, then
`npm run task -- done <ID> "<summary>"`, then update progress/track-A.md
(status + handoff note). Keep answers short.
```

## Context in five lines
- Offline-first khata app. All business logic lives in `packages/core` (pure TS) and runs on phone (expo-sqlite), server (node:sqlite) and tests.
- Ops are immutable, client-generated (UUIDv7, HLC, knownSeq). State = fold over the op set in (hlc, opId) order. Spec: plan.md section 7.2.
- Server = idempotent log + validator + fold for checksums. Spec: plan.md section 6.
- Phone keeps SQL projections refolded per affected customer/product with the same core functions. Integrity check compares them with a full in-memory fold.
- Tracks B, C, D code against the contracts in plan.md section 8 and the stubs created in Phase 0.

## Owned paths (Track A)
Everything in plan.md 9.1 marked A: root config files, `scripts/`, `.githooks/`, `.github/`, `docs/` (except deploy/demo/qa/slides), `packages/core/`, `packages/scenarios/src/harness/`, `packages/scenarios/src/run.ts`, `packages/scenarios/test/`, `apps/server/src/sync/`, `apps/server/src/db/schema.ts`, `apps/mobile/app/`, `apps/mobile/src/{db,data,domain,sync,state}/`, `apps/mobile/src/{config,routes,app-init}.ts`, `apps/mobile/src/i18n/index.ts`, `apps/mobile/{app.json,eas.json,metro.config.js,package.json,tsconfig.json}`. Track A may edit any file during integration (announce it in the owner's progress file).

---

## Phase 0 (A0.1 to A0.8) [CLAUDE], target 3:50 PM to 5:20 PM

Push after every step (`git push origin main`). Keep stubs compiling: a stub body is `throw new Error('NOT_IMPLEMENTED: <fn> (task <ID>)')` for engine internals, but **domain write stubs return `{ ok: false, error: { code: 'INTERNAL', message: 'Not implemented yet (A3)' } }`** and **read hooks run real SQL** against the Phase 0 schema so screens can be built.

### A0.1 Repo and tooling
1. Planning files already live in `<drive>:\hackignite` (D:\hackignite on the team lead's laptop). `git init -b main`, add remote `https://github.com/SudhanvSK/InnovationIRL.git`, fetch it and build on top of its first commit (never force-push `main`).
2. Root `package.json`:
```json
{
  "name": "khatasetu", "private": true, "packageManager": "npm@10.9.2",
  "engines": { "node": ">=22.13.0 <23" },
  "workspaces": ["packages/*", "apps/*"],
  "scripts": {
    "prepare": "git config core.hooksPath .githooks || exit 0",
    "typecheck": "tsc --noEmit -p packages/core && tsc --noEmit -p packages/reports && tsc --noEmit -p packages/seed && tsc --noEmit -p packages/scenarios && tsc --noEmit -p apps/server && tsc --noEmit -p apps/mobile",
    "lint": "eslint .",
    "test": "vitest run",
    "verify": "npm run typecheck && npm run lint && npm run test && node -e \"console.log('verify: OK')\"",
    "dev:server": "npm run dev -w @khata/server",
    "dev:app": "npm run start -w @khata/mobile",
    "scenarios": "tsx packages/scenarios/src/run.ts",
    "seed:generate": "tsx packages/seed/src/generate.ts",
    "i18n:check": "tsx apps/mobile/src/i18n/check.ts",
    "shop": "npm run shop -w @khata/server --",
    "task": "node scripts/task.mjs"
  }
}
```
3. `tsconfig.base.json`: `strict`, `target ES2022`, `module preserve`, `moduleResolution bundler`, `noUncheckedIndexedAccess` true (core, server, scenarios, reports, seed), `skipLibCheck` true, `resolveJsonModule`, `isolatedModules`. Mobile extends `expo/tsconfig.base` with `strict` true, `noUncheckedIndexedAccess` false, `paths: { "@/*": ["./src/*"] }`.
4. `eslint.config.mjs` (flat): `eslint-config-expo/flat` for everything; ignores `**/node_modules`, `**/.expo`, `apps/mobile/android`, `**/dist`, `packages/seed/out`. Boundary rules via `no-restricted-imports`:
   - `apps/mobile/src/{screens,features,components,security,theme}/**`: forbid `expo-sqlite`, `@/db/*`, `@/sync/*`; override allows `@/sync/judge` in `src/screens/{judge,sync}/**`.
   - `packages/core/**`: forbid `react`, `react-native`, `expo*`, `node:*` (except `packages/core/src/testing/**`).
   - everywhere: forbid `react-native-paper`, `axios`, `moment`, `dayjs`, `lodash`, `uuid`, `@react-native-async-storage/async-storage`.
5. `vitest.config.ts`: `test.projects: ['packages/core', 'packages/reports', 'packages/seed', 'packages/scenarios', 'apps/server']`, environment node.
6. `ownership.json`:
```json
{
  "tracks": {
    "A": ["**"],
    "B": ["apps/server/**", "!apps/server/src/sync/**", "!apps/server/src/db/schema.ts", "apps/mobile/src/screens/judge/**", "apps/mobile/src/screens/sync/**", "apps/mobile/src/screens/conflicts/**", "docs/deploy/**", "progress/track-B.md"],
    "C": ["apps/mobile/src/components/**", "apps/mobile/src/theme/**", "apps/mobile/src/security/**", "apps/mobile/src/screens/**", "!apps/mobile/src/screens/judge/**", "!apps/mobile/src/screens/sync/**", "!apps/mobile/src/screens/conflicts/**", "progress/track-C.md"],
    "D": ["packages/reports/**", "packages/seed/**", "packages/scenarios/src/scenarios/**", "apps/mobile/src/features/**", "apps/mobile/src/i18n/en.ts", "apps/mobile/src/i18n/kn.ts", "apps/mobile/src/i18n/hi.ts", "apps/mobile/src/i18n/check.ts", "docs/demo/**", "docs/qa/**", "docs/slides/**", "README.md", "CREDITS.md", "progress/track-D.md"]
  },
  "never": ["**/.env", "**/*.keystore", "**/*.jks", "apps/mobile/android/**", "apps/mobile/ios/**", "**/data/*.db"]
}
```
   Glob matching: write a tiny matcher in `scripts/lib/glob.mjs` (`**`, `*`, leading `!` excludes). No new dependency.
7. `scripts/check-commit.mjs <msgFile>`: allow if `.git/MERGE_HEAD` exists. Message regex `^(?<id>(P0(\.\d)?|I\d|HOTFIX|[ABCD]Q?\d{1,2}[a-z]?)): .{3,}`; track = `A` for P0/I/HOTFIX else first letter. Require `git config khata.track` == track (print how to set it). Staged files (`git diff --cached --name-only`) must match the track's globs and none may match `never`. Print each offending file and exit 1.
8. `scripts/task.mjs` commands:
   - `done <ID> "<msg>"`: run `npm run verify` (abort on failure), `git add` only paths matching the laptop track's globs (`git ls-files -mo --exclude-standard` filtered), commit `<ID>: <msg>`, tag `good/<track>/<ID>` (lowercase track; if the tag exists append `-2`, `-3`), `git push origin HEAD` and push the tag. Print "DONE <ID>".
   - `sync`: `git fetch origin`, `git merge --no-edit origin/main`; on conflict print the files and stop (do not resolve).
   - `rollback [tag]`: list last 10 `good/<track>/*` tags with dates; with a tag argument: `git stash push -u -m "rollback-<time>"`, then on a track branch `git reset --hard <tag>` followed by `git push --force-with-lease origin HEAD` (the only force push in the project, done by the script, never on `main`); on `main` instead `git revert --no-commit <tag>..HEAD` and commit `HOTFIX: rollback to <tag>`. Print how to recover the stash (`git stash list`, `git stash apply stash@{N}`).
   - `status`: branch, track, last good tag, uncommitted files, files outside ownership.
9. `scripts/ci-ownership.mjs`: for each non-merge commit in `${BEFORE}..${AFTER}` (env from the workflow; for new branches, all-zero BEFORE, or BEFORE not an ancestor of AFTER after a rollback, use `origin/main..AFTER`), apply the same message and ownership rules (track from message; no laptop config in CI).
10. `.githooks/commit-msg`: `#!/bin/sh` + `node scripts/check-commit.mjs "$1"`.
11. `.github/workflows/ci.yml`: on push (all branches) and pull_request: checkout (fetch-depth 0), setup-node 22 with npm cache, `npm ci`, `npm run verify`, `node scripts/ci-ownership.mjs`.
12. `.gitignore`: node_modules, .expo, dist, apps/mobile/android, apps/mobile/ios, *.db, *.db-*, .env, apps/server/data, *.apk, *.aab, .DS_Store. `.gitattributes`: `* text=auto eol=lf`, `*.pdf binary`. `.nvmrc`: `22`.
Done when: `npm ci && npm run verify` prints `verify: OK`; with `git config khata.track C`, committing a change to `packages/core/src/index.ts` as `C1: test` is rejected.

### A0.2 Core contracts and lib (fully implemented, tested)
`packages/core/package.json`: name `@khata/core`, `main`/`types` `src/index.ts`, `exports: { ".": "./src/index.ts", "./testing": "./src/testing/index.ts" }`, deps `zod 4.6.7`, `@noble/hashes 1.8.2`.
Files:
- `src/model/primitives.ts`, `ops.ts`, `api.ts`, `events.ts`, `views.ts`, `errors.ts`, `inputs.ts` (SaleInput etc. from plan 8.5): exactly plan.md section 8.
- `src/lib/money.ts`: `formatPaise(p)` -> `₹1,23,456.00` (Indian grouping, minus sign before rupee sign), `formatPaiseShort`, `parseRupeesInput(s)` (accepts `1,234.5`, `₹ 12`, rejects >2 decimals, negatives, NaN) -> paise or null, `lineTotalOf(qtyMilli, unitPricePaise) = Math.round(qtyMilli * unitPricePaise / 1000)`, `sumPaise`.
- `src/lib/qty.ts`: `isDecimalUnit(u)` (kg, l), `formatQty(qtyMilli, unit)` (`1.5 kg`, `3 pcs`, `500 g`), `parseQtyInput(s, unit)` (pcs/pack/dozen/g/ml integers only, kg/l up to 3 decimals) -> qtyMilli or null.
- `src/lib/hlc.ts`: `HlcState {pt, c}`, `formatHlc(pt, c, deviceId)`, `parseHlc`, `tick(state, now)`, `receive(state, remoteHlc, now)`, counter overflow guard (c > 1,679,615 -> pt+1, c=0).
- `src/lib/ids.ts`: `setRandomSource(fn: (n: number) => Uint8Array)`, `uuidv7(nowMs)`, `newDeviceId()` (`d` + 9 chars of `0-9a-z`), `randomHex(n)`. Default source uses `globalThis.crypto.getRandomValues` when present.
- `src/lib/time.ts`: `dayKeyIST(ms)`, `monthKeyIST(ms)`, `formatDateTime(ms)` (`12 Dec, 3:05 PM`), `formatDay(dayKey)` (`12 Dec 2026`). IST = UTC+05:30 fixed, no Intl dependency.
- `src/lib/hash.ts`: `sha256Hex(text)` via `@noble/hashes/sha256` + `utils.bytesToHex`/`utf8ToBytes`; `pbkdf2Hex(pin, saltHex, iterations)` via `@noble/hashes/pbkdf2`.
- `src/lib/text.ts`: `normalizeName`, `normalizePhone` (strip non-digits, drop leading 91/0, must match Phone), `maskPhone` (`98xxxxx210`), `maskName` (`R*** K.`).
- `src/index.ts`: barrel exporting model, lib, and later fold/local/sync/validate.
Tests next to each file. Golden test = `src/lib/money.test.ts` (keep it readable; it is the example for other tracks).

### A0.3 Core engine skeleton
- `src/local/sqlDb.ts`: `type SqlParams = (string | number | null)[]`; `interface SqlDb { run(sql, params?): { changes: number }; get<T>(sql, params?): T | undefined; all<T>(sql, params?): T[]; exec(sql): void; tx<T>(fn: () => T): T }`; `type ReadDb = Pick<SqlDb, 'get' | 'all'>`.
- `src/local/schema.ts`: `DEVICE_SCHEMA_VERSION = 1`, `migrateDevice(db: SqlDb)` using `PRAGMA user_version` and the DDL of plan 5.1.
- `src/local/engine.ts`: `createLocalEngine(opts: { db: SqlDb; deviceId: string; deviceName: string; now: () => number }): LocalEngine` with `cmd` (8.5 data functions), `q` (8.6 as plain functions), `applyRemote(ops: ServerOp[], meta)`, `markPushResults(results)`, `pendingOps(limit)`, `exportOps()`, `integrity()`, `rebuild()`, `checksum()`, `clock` accessors, `meta` get/set. Stub bodies with TODO(A3).
- `src/local/queries.ts`: **golden** `listCustomers(db: ReadDb, p)` (search on `name_norm LIKE ?` and phone, sort name/balance/recent, excludes walk-in and merged, maps rows to `CustomerListItem`), plus stubs for every other query. Test `queries.test.ts` uses `createTestDb()` and inserts rows directly.
- `src/local/devFixtures.ts`: `insertDevFixtures(db)` writes 5 customers, 8 products, 10 entries directly into projection tables (used only before A3; Judge panel button "Insert dev fixtures").
- `src/fold/*.ts`, `src/validate/validateOp.ts`, `src/sync/client.ts`, `src/sync/builders.ts`: exported signatures only:
  - `foldShop(ops: SeqOp[]): ShopState` and `ShopState` type (customers, products, entries, conflicts, resolutions, settings, balances, stock maps).
  - `concurrent(a: SeqOp, b: SeqOp): boolean`, `sortCanonical(ops)`.
  - `stateChecksum(state: ShopState): string`.
  - `validateOpShape(raw: unknown): { ok: true; op: Op } | { ok: false; code: RejectCode; message: string }`.
  - `validateOpForServer(op: Op, known: KnownSets, ctx: { authDeviceId: string; maxSeq: number }): { ok: true } | { ok: false; code: RejectCode; message: string }` and `KnownSets` + `addToKnown(known, op)`.
  - `runSyncCycle(engine: LocalEngine, transport: Transport, opts): Promise<SyncCycleResult>`, `interface Transport { push(req: PushRequest): Promise<PushResponse>; pull(after: number, limit: number): Promise<PullResponse> }`.
  - `buildOp(type, payload, env: { deviceId; hlc; wallTime; knownSeq }): Op` (+ typed overloads).
- `src/testing/index.ts` (node only): `createNodeSqlDb(path = ':memory:'): SqlDb` over `node:sqlite` (`tx` = `BEGIN IMMEDIATE` / `COMMIT` / `ROLLBACK`), `createTestDb()` (node db + migrateDevice), `seededRandom(seed)` (mulberry32, returns `() => number` in [0,1)), `seededRandomBytes(seed): (n: number) => Uint8Array` (pass to `setRandomSource` for deterministic IDs), `fakeClock(startMs, stepMs)`.

### A0.4 Server skeleton
`apps/server/package.json`: name `@khata/server`, `exports: { ".": "./src/app.ts" }`, scripts `dev: tsx watch --env-file-if-exists=.env src/index.ts` (if the flag is unsupported use `process.loadEnvFile` guarded by `existsSync`), `start: tsx src/index.ts`, `shop: tsx scripts/shop.ts`; deps express 5.3.0, zod 4.6.7, tsx 4.23.15, `@khata/core`; dev `@types/express` 5.0.6. Run node with `--disable-warning=ExperimentalWarning` (`NODE_OPTIONS` in scripts).
Files: `src/index.ts` (listen), `src/app.ts` (`createApp(deps: { db: ServerDb; config: Config }): express.Express`, mounts routers), `src/config.ts` (minimal: port, dataDir, adminKey, version), `src/db/db.ts` (**golden** wrapper: `openServerDb(path)` returns `{ run, get, all, exec, tx }` over `node:sqlite`, runs `migrateServer`), `src/db/schema.ts` (plan 5.2 DDL + `server_epoch` creation), `src/auth.ts` (**golden** `requireDevice` middleware: Bearer token -> `sha256Hex` -> devices row, not revoked -> `res.locals.auth = { deviceId, shopId }`, updates `last_seen_at`; 401/403 JSON errors), `src/routes/health.ts` (**golden**), `src/routes/devices.ts` (**golden** `GET /v1/devices` + stub `POST /v1/devices/register` returning 501), `src/routes/state.ts`, `src/routes/console.ts`, `src/routes/admin.ts`, `src/routes/simulate.ts` (stubs, 501), `src/events.ts` (stub `publish`/`subscribe` with in-memory array), `src/sync/push.ts`, `src/sync/pull.ts`, `src/sync/shopState.ts` (stubs with signatures below), `public/console.html` (placeholder "Console coming in B4"), `Dockerfile` (see track-B B3), `test/devices.test.ts` (**golden**: start app on port 0 with a temp DB, create shop + device rows, call `/health` and `/v1/devices` with fetch).
Signatures Track B will call (implemented in A2):
```ts
// apps/server/src/sync/shopState.ts
export function getShopState(db: ServerDb, shopId: string): ShopRuntime   // known sets, maxSeq, cached fold
export function buildStateSummary(db: ServerDb, shopId: string): StateSummary
// apps/server/src/sync/push.ts
export function handlePush(db: ServerDb, auth: { deviceId: string; shopId: string }, body: unknown): { status: number; json: unknown }
export function processOps(db: ServerDb, shopId: string, authorDeviceId: string, rawOps: unknown[], batchId: string): OpResult[]  // used by simulate + seed scripts
// apps/server/src/sync/pull.ts
export function handlePull(db: ServerDb, auth: { deviceId: string; shopId: string }, query: { after?: string; limit?: string }): { status: number; json: unknown }
```

### A0.5 Mobile app skeleton
1. `npx create-expo-app@latest apps/mobile --template blank-typescript` (SDK 58), then `npx expo install expo-router react-native-safe-area-context react-native-screens expo-linking expo-constants expo-status-bar expo-sqlite expo-secure-store expo-local-authentication expo-crypto expo-network expo-haptics expo-clipboard expo-build-properties @expo/vector-icons`, `npm i zustand@5.1.0 -w @khata/mobile`, add `@khata/core` and `@khata/reports` (`"*"`). Freeze exact versions (remove `~`/`^`) and commit the lockfile.
2. `package.json` name `@khata/mobile`, `main: expo-router/entry`, scripts `start: expo start`, `android: expo start --android`.
3. `app.json`: name KhataSetu, slug khatasetu, scheme khatasetu, android package `in.khatasetu.app`, `plugins: ["expo-router", ["expo-sqlite", { "useSQLCipher": true }], ["expo-build-properties", { "android": { "usesCleartextTraffic": true } }]]` (check the expo-build-properties schema; if the key differs, use the documented one), `experiments.typedRoutes: false`. Run `npx eas-cli@28.3.0 init` with the team Expo account to add `extra.eas.projectId`.
4. `eas.json`: `build.preview = { android: { buildType: "apk" }, distribution: "internal", env: { EXPO_PUBLIC_API_URL: "<railway url>" } }`.
5. `metro.config.js`: `getDefaultConfig(__dirname)` from `expo/metro-config` (SDK 58 auto-detects workspaces). If `@khata/core` fails to resolve, add `watchFolders: [repoRoot]` and `resolver.nodeModulesPaths: [app/node_modules, root/node_modules]`.
6. Routes (`app/`): every file in plan 11 route table re-exports a screen, e.g. `export { default } from '@/screens/customers/CustomerListScreen';`. `app/_layout.tsx`: `ErrorBoundary`, init gate (`initApp()` then render), onboarding redirect to `/setup`, lock overlay `<LockScreen />` from `@/screens/lock/LockScreen` when `useAppStore().locked`, `<Stack screenOptions={{ headerShown: false }} />`. `app/(tabs)/_layout.tsx`: tabs Home, Customers, Products, Activity, More with @expo/vector-icons MaterialCommunityIcons.
   Route list: `(tabs)/index`, `(tabs)/customers`, `(tabs)/products`, `(tabs)/activity`, `(tabs)/more`, `setup`, `customer/new`, `customer/[id]/index`, `customer/[id]/edit`, `sale/new`, `payment/new`, `entry/[id]/index`, `entry/[id]/correct`, `adjust/[customerId]`, `product/new`, `product/[id]/index`, `product/[id]/edit`, `stock/[productId]`, `conflicts/index`, `conflicts/[id]`, `sync`, `judge`, `reminders/index`, `reminders/[customerId]`, `summaries`, `settings`, `dev/kit`.
7. Screen stubs (owner folder per plan 9.1), each renders `<Screen title="..."><Text>TODO <TaskID></Text></Screen>`. Two stubs do a little more, because everyone needs them from the start: `more/MoreScreen` lists ListRows to Judge panel (`routes.judge()`), Sync, Settings and UI kit; `judge/JudgeScreen` has Buttons "Insert dev fixtures" (`insertDevFixtures()` from `@/sync/judge`) and "Reset this device". Names: home/HomeScreen, customers/{CustomerListScreen (golden, finished), CustomerDetailScreen, CustomerFormScreen}, sale/NewSaleScreen, payment/NewPaymentScreen, entries/{EntryDetailScreen, CorrectEntryScreen}, adjust/AdjustBalanceScreen, products/{ProductListScreen, ProductDetailScreen, ProductFormScreen, StockAdjustScreen}, more/MoreScreen, onboarding/SetupScreen, lock/LockScreen, dev/KitPreviewScreen, judge/JudgeScreen, sync/SyncScreen, conflicts/{ConflictListScreen, ConflictDetailScreen}, features/reminders/{ReminderListScreen, ReminderComposerScreen}, features/summaries/SummariesScreen, features/activity/ActivityScreen, features/settings/SettingsScreen. Also stub `src/security/pin.ts` and `src/security/biometric.ts` with the exact C2 signatures from track-C.md (bodies: `hasPin` false, others throw `NOT_IMPLEMENTED (C2)`), so Track D's Settings screen compiles before C2 is merged.
8. `src/theme/index.ts`: colors (primary `#0F766E`, danger `#B91C1C`, warning `#B45309`, success `#15803D`, text `#111827`, muted `#6B7280`, bg `#F9FAFB`, card `#FFFFFF`, border `#E5E7EB`), spacing scale 4/8/12/16/24/32, radius 12, font sizes 14/16/18/22/28/36, `minTouch: 56`.
9. Golden UI kit `src/components/ui/`: `Screen` (SafeAreaView, header with title, back button, optional right action, ScrollView or plain), `Button` (variants primary/secondary/danger/ghost, `loading`, `disabled`, min height 56, haptic on press), `MoneyText` (formatPaise, color by sign: due red, advance green, size prop), `ListRow` (title, subtitle, right node, onPress, chevron), `toast.ts` (`showToast(message: string, tone?: 'success' | 'error' | 'info')` via `ToastAndroid.show(message, ToastAndroid.SHORT)`). `src/components/ui/index.ts` barrel.
10. Golden screen `src/screens/customers/CustomerListScreen.tsx`: search, `useCustomers`, FlatList of ListRow with MoneyText, EmptyState text, FAB-like Button to `routes.newCustomer()`, uses `t()`.
11. `src/db/open.ts` (expo adapter), `src/data/useQuery.ts` (`useQuery(fn, deps)` = useMemo keyed on `useDataStore(s => s.version)`), `src/data/hooks.ts` (all 8.6 hooks calling `engine.q.*`; real SQL where queries exist, empty arrays otherwise), `src/domain/index.ts` (all 8.5 functions; stubs return NOT_IMPLEMENTED result), `src/sync/transport.ts` (**golden** `checkServerHealth(baseUrl): Promise<{ ok: boolean; serverTime?: number; error?: string }>` with 10 s AbortController + zod parse of `HealthResponse`), `src/sync/engine.ts` and `src/sync/judge.ts` (stubs with 8.7 signatures), `src/state/{appStore,syncStore,dataStore}.ts`, `src/i18n/index.ts` + `en.ts`/`kn.ts`/`hi.ts` with 10 common keys and `check.ts` stub, `src/config.ts`, `src/routes.ts` (plan 8.9), `src/app-init.ts`.
Done when: `npm run dev:app`, phone scans QR in Expo Go SDK 58, tabs render, More > Judge > "Insert dev fixtures" fills the Customers tab.

### A0.6 Other packages
- `packages/reports`: `src/summaries.ts` with **golden** `getCreditTotalForDay(db: ReadDb, dayKey): number` (SQL sum of active credit sales, excluding walk-in) + golden test `src/summaries.test.ts` using `createTestDb()` with small row-insert helpers `insertCustomerRow(db, p)` and `insertEntryRow(db, p)` (all NOT NULL columns filled with defaults); stubs `getDailySummary`, `getMonthlySummary`; `src/reminders.ts` stubs `buildReminder`, `buildUpiLink`; `src/index.ts` barrel; types exactly as track-D D4 and D5.
- `packages/seed`: `data/` empty arrays, `src/schema.ts` (zod for customers.json/products.json, see track-D D1), `src/generate.ts` stub, `test/seed-data.test.ts` (validates JSON against schema; passes on empty arrays only if `ALLOW_EMPTY_SEED=1`... simpler: test skips with `it.skipIf(data.length === 0)`).
- `packages/scenarios`: `src/harness/types.ts` (Harness, SimDevice, Scenario: see A6), `src/scenarios/index.ts` (exports array), `src/run.ts` stub, `test/scenarios.test.ts` (runs registered scenarios; zero for now).

### A0.7 docs/LIBRARY_NOTES.md
For each library at our pinned version: install status (already installed, never install), the exact imports and 3-10 line snippets we use, and pitfalls. Must include: expo-router (`Stack`, `Tabs`, `router.push/replace/back`, `useLocalSearchParams<{ id: string }>()`, `Link`), RN core (`FlatList` with `keyExtractor`, `TextInput` `keyboardType="decimal-pad"`, `Pressable` with `hitSlop`, `Modal`, `Alert.alert`, `Share.share({ message })`, `KeyboardAvoidingView`), @expo/vector-icons (`MaterialCommunityIcons` names we use), expo-secure-store (`getItemAsync`, `setItemAsync`, `deleteItemAsync`, keys must match `[A-Za-z0-9._-]`), expo-local-authentication (`hasHardwareAsync`, `isEnrolledAsync`, `authenticateAsync({ promptMessage })`), expo-crypto (`getRandomBytes(n)`), expo-network (`getNetworkStateAsync`, listener or polling fallback), expo-haptics (`impactAsync(ImpactFeedbackStyle.Light)`), expo-clipboard (`setStringAsync`), zod 4 (`safeParse`, `z.infer`, `.refine(fn, 'msg')`, `z.prettifyError`), zustand 5 (`create`, selector usage, `useShallow` from `zustand/react/shallow`), Express 5 (Router, async handlers, `res.locals`, error middleware with 4 args, no `*` wildcard routes, SSE headers), node:sqlite (`DatabaseSync`, `prepare().run/get/all`, `$name` params, `changes`), vitest (`describe/it/expect`, `beforeEach`), @noble/hashes v1 import paths. "Does not exist here" list: plan.md 3.1 "Not allowed" + `Intl` number formatting (use core helpers) + `crypto.randomUUID` on device (use core ids).

### A0.8 Publish
Push `main`; `git branch track/b track/c track/d && git push origin --all`; tag `good/a/P0`; post in team chat: repo URL, branch per person, `git config khata.track <X>`, shop join secret for DEV, Expo account login.

---

## A1 Core fold [CLAUDE] (120 min)
Spec: plan.md 7.2 (algorithm), 7.3 (expected outcomes), 6.1 (concurrency).
Files: `packages/core/src/fold/{canonical,customers,ledger,products,merges,settings,conflicts,resolutions,checksum,foldShop}.ts`, `src/validate/validateOp.ts`, tests.
Requirements:
- Pure, deterministic, no Date.now, no Math.random. Output collections sorted by id.
- Expose per-aggregate functions the projector reuses: `foldCustomerLedger(customerOps: SeqOp[]): { entries: EntryState[]; balancePaise: number; conflicts: ConflictRecord[] }`, `foldCustomerProfile(ops)`, `foldProduct(productOps, activeSaleLines)`, `foldMerges(customerCreates, mergeOps)`, `detectDuplicateCustomers(...)`, `foldSettings(ops)`, `applyResolutions(conflicts, resolveOps)`.
- `ConflictRecord = { id: string; kind: ConflictKind; customerId: string | null; productId: string | null; detectedHlc: string; detail: object }` with ids exactly as plan 7.2.
- `buildConflictView(record, names, resolution): ConflictView` with plain English titles/descriptions and actions per kind (field: accept/apply_alternative; stale_adjustment: accept "Keep ₹X" / apply_alternative "Make it ₹Y"; void_vs_correct: accept "Keep void" / apply_alternative "Restore corrected"; competing_correction: accept / apply_alternative "Use other correction"; duplicate_payment: apply_alternative "Void the second one" / accept "Both are real"; duplicate_customer: apply_alternative "Merge" / accept "Different people"; oversell: accept "Acknowledge"; archived_with_balance: apply_alternative "Unarchive" / accept).
- `validateOpForServer` rules: schema (via `validateOpShape`), `op.deviceId === authDeviceId` else WRONG_DEVICE, `knownSeq <= maxSeq` else INVALID_VALUE, references exist (customer incl. WALKIN, product, entry with matching customer, correction kind matches target kind) else UNKNOWN_REFERENCE, create IDs unused else DUPLICATE_ENTITY_ID, WALKIN cannot be updated/merged/adjusted (NOT_ALLOWED), sale totals refine else INVALID_VALUE.
- Tests: one per 7.3 row (pure ops), plus `fold.property.test.ts` (1,000 seeds, 3 devices, 40 ops each, random offline windows; simulate server seq assignment by interleaving pushes; assert shuffle and duplicate invariance and the 4 invariants in plan 14.2). Keep under 20 s.
Done when: `npm run test -w @khata/core` green.

## A2 Server sync [CLAUDE] (60 min)
Spec: plan 6.2-6.6. Files: `apps/server/src/sync/**`, tests `apps/server/src/sync/*.test.ts`.
- `handlePush`: parse `PushRequest` (400 on failure); batch lookup by `(shopId, batchId)` + `sha256Hex(JSON.stringify(body.ops))`; per op `processOne` in its own `db.tx`: receipt lookup (duplicate: bump seen_count/last_seen_at, return original), `validateOpShape`, `validateOpForServer`, insert ops + receipt, `addToKnown`. Then insert batch row, publish events (`batch`, `op` with masked summary, and `conflict`/`checksum` after refolding if any op applied). Return `PushResponse`.
- `processOps` = the loop without batch storage (simulate/seed reuse it; seed registers device `dseed00001` as simulator).
- `handlePull`: validate `after`/`limit` (defaults 0/500, max 1000), select by `(shop_id, server_seq > after)`, map to `ServerOp` (parse payload JSON), `hasMore` = count > limit (fetch limit+1), checksum on last page = fold cache at `atSeq = nextAfter`, devices list. Publish `pull` event.
- `shopState.ts`: `ShopRuntime = { known: KnownSets; maxSeq: number; fold(): { atSeq: number; state: ShopState; checksum: string } }` (Track B's simulate route calls `rt.fold().state`), lazy build from `ops`, fold cached by maxSeq and invalidated on apply. `buildStateSummary` counts from fold + receipts (`duplicatesSeen = sum(seen_count - 1)`, `rejected = count(status='rejected')`).
- Tests: same batch twice (identical response, `replayed: true`, row counts unchanged); old ops in a new batch (all duplicate, original seqs); malformed op in the middle (rejected INVALID_SCHEMA, others applied); dependent op of rejected create (UNKNOWN_REFERENCE); wrong device (WRONG_DEVICE); thrown error mid-batch (500, retry gives duplicates + rest applied); pull paging (3 pages, cursors, checksum only on last page equals `stateChecksum(foldShop(...))`).
Done when: `npm run test -w @khata/server` green.

## A3 Local engine [CLAUDE] (120 min)
Files: `packages/core/src/local/**`. Spec: plan 4.2, 5.1, 7.2, 8.4-8.6.
- Every command: validate input (zod + rules: archived customer -> ARCHIVED, unknown -> NOT_FOUND, archive with balance -> HAS_BALANCE, walk-in sale auto-adds payment, paidNowPaise > 0 adds payment), build op(s) via builders with `hlc = clock.tick(now())`, `knownSeq = meta.sync_cursor`, then ONE `db.tx`: insert ops (`local_seq` from meta counter, `origin local`, `pending`), project, audit rows (`describeOp`), persist `hlc_last`. Return Result. Never throw for user errors.
- Projector `project(db, ops)`: affected customers (payload customerId(s), merge source/target), products (product ops, stock.adjust, sale lines of affected customers before and after), then `refoldCustomer` (delete + rewrite entries/entry_lines rows, balance, totals, last activity, customer conflicts), `refoldProduct` (profile, stock, sold_count, product conflicts), `refoldGlobal` (merges, duplicate customers, archived alerts, settings, resolutions). Use the A1 per-aggregate functions only.
- `applyRemote(serverOps)`: one tx per page: insert-or-ignore ops (origin remote, acked, server_seq), set server_seq/acked on own ops, `clock.receive(maxRemoteHlc)`, project, audit rows for new remote ops (unique index prevents duplicates), devices table upsert, `sync_cursor = nextAfter`, conflict-detected audit rows for newly appearing conflict ids.
- `markPushResults(results)`: one tx; applied/duplicate -> acked + server_seq; rejected -> rejected + code + message, then reproject affected aggregates (rejected ops excluded) and audit "Rejected by server".
- Queries for every 8.6 hook (pure SQL + mapping). `getCustomerStatement` returns only that customer's data.
- `integrity()`: load all non-rejected ops, `foldShop`, compare with SQL projections, return `IntegrityReport`; `rebuild()`: truncate projections in one tx, project all ops, return report. `checksum()` = `stateChecksum(foldShop(...))` cached by op count.
- Tests (`local.equivalence.test.ts`): random op streams from 3 engines applied in random page sizes; integrity reports zero mismatches and checksums equal `foldShop`.
Done when: core tests green.

## A4 Sync client [CLAUDE] (60 min)
File: `packages/core/src/sync/client.ts`. `runSyncCycle(engine, transport, { now, onEvent, isOffline, chaos })`: push pending in batches of 100 (store last request in `meta.last_batch_json` after success), commit results, pull pages until `hasMore=false`, update clock offset from `serverTime`, compare checksum, write sync audit rows (push ok/fail, duplicates, rejected, pulled N from device names, checksum verified/mismatch), detect `serverEpoch` change (return `epochChanged: true`, do nothing else). `replayLastBatch(mode)`. Chaos hooks: `dropNextAck` (await push, then throw `LostAckError` before marking results).
Test `sync.e2e.test.ts`: in-process server (`createApp` on port 0) + 2 engines on node:sqlite + fetch transport; offline edits on both, sync both twice, equal checksums, conflict present.
Done when: test green.

## A5 App wiring [CLAUDE] (90 min)
Files: `apps/mobile/src/{db,data,domain,sync,state}/**`, `app-init.ts`.
- `initApp()`: `setRandomSource(n => Crypto.getRandomBytes(n))`; DB key from SecureStore `ks.dbkey` (create 32 random bytes hex if missing); `openDatabaseSync('khata.db')`, `execSync("PRAGMA key = \"x'<hex>'\"")` first, then `PRAGMA cipher_version` to report encryption status; migrate; device id/name in meta; `createLocalEngine`; start SyncEngine.
- Domain bindings: call `engine.cmd.*`, then `useDataStore.getState().bump()`, then `syncEngine.schedule(1500)`. `registerDevice`: POST register, store token in SecureStore `ks.token`, shop meta, then sync.
- SyncEngine: triggers (start, network up via expo-network, AppState active, 30 s interval, schedule), single flight, backoff, `forceOffline`, `flaky`, `dropNextAck`, `skewMs`, updates `useSyncStore`, bumps data version after applying pulls. Fetch transport with token header and 15 s timeout.
- Auto-lock: AppState background > 60 s sets `locked = true`; `logSecurityEvent('locked')`.
- Judge API (plan 8.7) fully working.
Done when: on a phone (Expo Go): offline sale, force offline, restart Expo Go (not a true cold offline start), data intact; online sync to Railway; Sync screen "Verified" with checksum equal to console.

## A6 Scenario harness [CLAUDE] (60 min)
Files: `packages/scenarios/src/harness/**`, `src/run.ts`, `test/scenarios.test.ts`, scenarios S05 and S07 as golden examples: `src/scenarios/s05-stale-adjustment.ts` (`export const s05: Scenario`), `src/scenarios/s07-lost-ack.ts`, registered in `src/scenarios/index.ts` (`export const scenarios: Scenario[]`, sorted by id). Track D adds the other 8 files there (track-D D11).
API (Track D codes against it):
```ts
export type Scenario = { id: string; title: string; run(h: Harness): Promise<void> };
export interface Harness {
  newDevice(name: string): Promise<SimDevice>;        // fresh shop per scenario, device registered
  syncAll(devices: SimDevice[]): Promise<void>;        // sync each device in order, twice
  assertConverged(devices: SimDevice[]): Promise<string>; // all devices + server same checksum; returns it
  expect(cond: boolean, message: string): void;
  expectEqual<T>(actual: T, expected: T, message: string): void;
  serverSummary(): Promise<StateSummary>;
  log(message: string): void;
}
export interface SimDevice {
  name: string; deviceId: string;
  cmd: LocalEngine['cmd']; q: LocalEngine['q'];
  offline(): void; online(): void; dropNextAck(): void; setClockSkew(ms: number): void;
  setFlaky(on: boolean): void; exportOps(): Op[];      // added in A6 (seeded flaky network; every op on the device)
  sync(): Promise<SyncCycleResult>;                    // returns { ok: false } when offline
  pushRaw(ops: unknown[]): Promise<PushResponse>;      // for malformed-op scenarios (does not mark local ops)
  pendingOps(): Op[];                                  // this device's unsynced ops, in local order
  replayLastBatch(mode: 'same_batch' | 'new_batch'): Promise<PushResponse>;
  checksum(): string; integrity(): IntegrityReport;
}
```
`run.ts`: `--url <base>` (live server, needs `--admin-key`) or in-process; prints a table `ID | title | PASS/FAIL | ms`; exit code 1 on any failure; with `--json` prints one JSON line per event `{ scenarioId, title, status: 'running'|'pass'|'fail', detail }` (Track B's console button spawns `npx tsx packages/scenarios/src/run.ts --url ... --admin-key ... --json` as a child process, so the server never imports the scenarios package and there is no dependency cycle). Also export `runScenarios({ baseUrl?, adminKey?, onEvent? })` for tests.
Done when: `npm run scenarios` shows S05 and S07 PASS.

## A7 Integrations, A8 APK, A9 performance
See plan 9.5 for I2-I6. A8: read the EAS build log Track B posts; typical fixes: `useSQLCipher` plugin options, R8 (`enableMinifyInReleaseBuilds: false`), Metro workspace resolution, missing `projectId`. A9: batch inserts in `applyRemote` with one prepared statement per table; refold each affected aggregate once per page.

## Queue for gaps without Claude [ANY]
- AQ1: write one pure-fold test per plan 7.3 row in new files `packages/core/src/fold/scenarios.*.test.ts` using `buildOp` and `foldShop`; copy the style of `money.test.ts`. Verify: `npm run test -w @khata/core`.
- AQ2: run docs/demo/TEST_CASES.md on two phones; log failures in progress/track-A.md as `BUG: <case id> <what happened>`.
- AQ3: collect "LIB GOTCHA" lines from all progress files into docs/LIBRARY_NOTES.md section "Gotchas".
- AQ4: record measurements in progress/track-A.md: verify time, APK size, cold start, sale time.
