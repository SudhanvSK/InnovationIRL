# Track D brief: money features, seed data, scenarios, story

You are Track D. Your laptop works on branch `track/d`. Every task here is tagged [ANY]: you can do it from this file alone.
If this file and plan.md disagree, plan.md wins. If something looks wrong or unclear, STOP and write the question in progress/track-D.md under "Questions". Never redesign.

## Kickoff message (paste into your agent)

```
You are the Track D agent for the KhataSetu hackathon repo (<drive>:\hackignite, branch track/d).
First read AGENTS.md, then docs/tracks/track-D.md, then progress/track-D.md.
Do ONLY the next task whose status is "todo" in progress/track-D.md, exactly as
docs/tracks/track-D.md specifies. Touch only the files that task lists.
packages/reports, packages/seed and the scenario scripts are pure TypeScript:
no react, no expo. App screens use only React Native core, our UI kit and the
hooks/functions listed in the brief. Never add packages, never import expo-sqlite
or anything from src/db or src/sync. Never use real people's data. Before
finishing run `npm run verify`, then `npm run task -- done <TASKID> "<summary>"`,
then update progress/track-D.md (status + handoff note). If unclear, stop and
ask in progress/track-D.md. Keep answers short.
```

## Context
KhataSetu is an offline-first credit ledger (khata) and inventory app for a kirana shop in Hubballi. Track A built the data layer and the sync engine. You build what the merchant and the judges see around it: daily and monthly summaries, payment reminders in English, Kannada and Hindi with a demo UPI link, the activity (audit) screen, the settings screen, 60 days of realistic synthetic history, 8 of the 10 judge scenario scripts, and the story (slides, README, credits, demo script, Q&A). You never write sync code and never write to the database directly: the app gives you hooks (`@/data`) and functions (`@/domain`); the packages give you a read-only `ReadDb`.

## Owned paths
- `packages/reports/**` (summaries + reminder text, pure TS)
- `packages/seed/**` (seed data + generator)
- `packages/scenarios/src/scenarios/**` (scenario scripts; the harness is Track A's)
- `apps/mobile/src/features/**` (reminders, summaries, activity, settings, and `features/common/` for small helpers)
- `apps/mobile/src/i18n/en.ts`, `kn.ts`, `hi.ts`, `check.ts`
- `docs/demo/**`, `docs/qa/**`, `docs/slides/**`, `README.md`, `CREDITS.md`
- `progress/track-D.md`

## Never touch
`apps/mobile/app/**`, `apps/mobile/src/{db,data,domain,sync,state,components,theme,security,screens}/**`, `apps/mobile/src/i18n/index.ts`, `apps/mobile/src/{config,routes,app-init}.ts`, any `package.json`, `package-lock.json`, `app.json`, `eas.json`, `packages/core/**`, `packages/scenarios/src/harness/**`, `packages/scenarios/src/run.ts`, `packages/scenarios/test/**`, `apps/server/**`, `plan.md`, `AGENTS.md`, `CLAUDE.md`, `docs/` outside demo/qa/slides, other progress files, any `.env`.

## What you can import
- **`packages/reports`**: `@khata/core` only (types `ReadDb`, `CustomerStatement`, `Unit`, `PayMethod`, `EntryKind`; helpers `formatPaise`, `formatQty`, `WALKIN_CUSTOMER_ID`). Tests also: `vitest`, `@khata/core/testing` (`createTestDb`).
- **`packages/seed`**: `@khata/core` (`createLocalEngine`, `setRandomSource`, `WALKIN_CUSTOMER_ID`, `dayKeyIST`, types), `@khata/core/testing` (`createTestDb`, `seededRandom`, `seededRandomBytes`), `zod`, `node:fs`, `node:path`.
- **`packages/scenarios/src/scenarios`**: `../harness/types` (`Scenario`, `Harness`, `SimDevice`), `@khata/core` (`WALKIN_CUSTOMER_ID`, `uuidv7`, types `Op`, `OpOf`, `Result`, `ConflictView`). No `node:*`, no server imports.
- **`apps/mobile/src/features`**:
  - `react`, `react-native` core (View, Text, Pressable, TextInput, FlatList, ScrollView, Modal, Switch, Share, Alert, ActivityIndicator, KeyboardAvoidingView), `expo-router` (`router`, `useLocalSearchParams`), `@expo/vector-icons` (`MaterialCommunityIcons`), `expo-haptics`, `expo-clipboard` (`setStringAsync`, reminders only).
  - `@khata/core`: `formatPaise`, `formatPaiseShort`, `formatQty`, `formatDateTime`, `formatDay`, `dayKeyIST`, `monthKeyIST`, `maskPhone`, `normalizePhone`, `WALKIN_CUSTOMER_ID`, types (`AuditItem`, `AuditCategory`, `CustomerListItem`, `CustomerStatement`, `ShopSettings`, `SyncInfo`, `Unit`).
  - `@khata/reports` (your package).
  - `@/data` (plan 8.6): `useCustomers`, `useCustomer`, `useCustomerStatement`, `useAudit`, `useSettings`, `useSyncInfo`, `useQuery`, `readDb`.
  - `@/domain` (plan 8.5): `updateSettings`, `setServerUrl`, `registerDevice`, `getSetupState`, `getPrivacyInfo`, `wipeLocalData`, `logSecurityEvent`. Writes return `Result<T>` (`{ ok: true, value }` or `{ ok: false, error: { code, message, field? } }`) and never throw for user mistakes. Before A3 lands they return `Not implemented yet (A3)`: show it in a toast, do not crash.
  - `@/security/pin` (`changePin`, `hasPin`) and `@/security/biometric` (`biometricAvailable`, `getBiometricEnabled`, `setBiometricEnabled`): Track C's, call only.
  - `@/state/appStore`: `useAppStore` (`lock()`).
  - `@/i18n`: `useT()` -> `t(key, englishFallback, params?)`, `setLanguage('en' | 'kn' | 'hi')`, `useLanguage()`.
  - `@/routes`: `routes.customer(id)`, `routes.reminder(customerId)`, `routes.summaries()`, ... (plan 8.9). Never hand-write paths, except `router.replace('/setup')` after a wipe.
  - `@/theme`: `colors`, `spacing`, `radius`, `fontSize`, `minTouch`.
  - `@/components/ui`: golden `Screen`, `Button`, `MoneyText`, `ListRow` now; after I2 (11:30 PM) also Track C's `TextField`, `AmountInput`, `QtyInput`, `Card`, `Badge`, `Chip`, `Segmented`, `SearchBar`, `EmptyState`, `ConfirmDialog`, `SectionHeader`, `KeyValueRow`, `Avatar`, `ErrorBanner`. `showToast(message, tone?)` from `@/components/ui/toast`. If a kit component is not on your branch yet, build a tiny local one in `apps/mobile/src/features/common/` with RN core + theme tokens. Never create files in `src/components/`.

## Golden examples to copy
| Pattern | File |
|---|---|
| Report query on `ReadDb` + its test with row-insert helpers | `packages/reports/src/summaries.ts` (`getCreditTotalForDay`) + `packages/reports/src/summaries.test.ts` |
| Pure function test style | `packages/core/src/lib/money.test.ts` |
| Finished screen (hook + list + navigation + i18n) | `apps/mobile/src/screens/customers/CustomerListScreen.tsx` |
| Kit components, toast | `apps/mobile/src/components/ui/*` |
| Seed schema + data test | `packages/seed/src/schema.ts`, `packages/seed/test/seed-data.test.ts` |
| Scenario script (arrives with A6, about 2:30 AM) | `packages/scenarios/src/scenarios/s05-stale-adjustment.ts`, `s07-lost-ack.ts` |
Library APIs at our versions: docs/LIBRARY_NOTES.md. If an API is not in that file, do not guess: ask.

## Track D rules
1. Money is integer **paise** everywhere (₹1 = 100 paise). Quantities are integer **milli-units** (1 kg = 1000, 1 pc = 1000). Never use floats for money.
2. Format only with core helpers (`formatPaise` gives `₹1,23,456.00`). Never `toLocaleString`, never `Intl`.
3. Report SQL: SELECT only, through `ReadDb` (`db.all`, `db.get`), values always as `?` parameters (never glue values into SQL strings), and only `status = 'active'` entries count.
4. Privacy: a reminder contains only that one customer's own entries, never any phone number, never entry notes (notes can mention other people). Seed data uses only synthetic phones `9000000001` to `9000000099`. Never put a real person's data in any file. Never commit the admin key, join secrets or tokens.
5. Every visible app string goes through `t('key', 'English fallback')`. Key format `<area>.<name>`, e.g. `reminders.share`.
6. Docs and slides: plain, short sentences, no em dashes (use a colon, a comma or "to").
7. Kannada and Hindi text must be read by a teammate who reads that language before the demo.

## How to run and verify
- Start of every task: `npm run task -- sync` (merges the latest `main` into your branch).
- Tests of one package: `npx vitest run packages/reports` (or `packages/seed`, `packages/scenarios`).
- App: `npm run dev:app`, scan the QR code with Expo Go (SDK 58). Test data before A3: More > Judge panel > "Insert dev fixtures".
- Other commands: `npm run i18n:check`, `npm run seed:generate`, `npm run scenarios`.
- Before finishing: `npm run verify` must print `verify: OK`. Then `npm run task -- done D<N> "<summary>"`.
- Before the repo exists (until about 5:20 PM): work in `<drive>:\hackignite-scratch\`. After cloning, copy the files into place and commit them with the task ID.

## Your order (IST, plan.md section 12)
| When | Tasks | Needs |
|---|---|---|
| 3:00 to 5:20 PM | D0, D1 (in scratch), D3 | nothing |
| 5:20 to 5:45 | clone, `npm ci`, verify; commit D1; D3 PDF committed | Phase 0 |
| 6:00 to 8:00 | D2, D5 | Phase 0 |
| 9:30 to 11:30 | D4, D8 (golden kit + local helpers) | Phase 0 |
| 11:30 PM to 1:00 AM | `npm run task -- sync` after I2; D6, D7; D2 refresh | I2 (kit, A3) |
| 1:30 AM | nap slot (plan 12); shift the rest by your nap length | |
| after nap | D10 first (B13 and A9 need it), then D9 | A3, C2 on main |
| from about 3:30 AM | D11 (A6 harness is on main after I3), D12 | I3 |
| 5:30 to 7:30 | Checkpoint 2 support, D14 draft, D2 refresh | I4 |
| 9:00 to 11:00 | TEST_CASES run with A at I5, D13, D14 final, rehearsal x2 | I5 |

---

## D0 Setup (20 min)
1. docs/SETUP.md sections 1 to 4 (Node 22, Git, Expo Go SDK 58, your AI tool).
2. After Phase 0: clone to `<drive>:\hackignite`, `git checkout track/d`, `git config khata.track D`, `npm ci`, `npm run verify`.
3. Read plan.md sections 1, 2, 5, 7.3, 8.4 to 8.9 and 15.
Done when: verify prints `verify: OK` on your laptop and the app opens on your phone.

## D1 Seed data JSON (60 min)
Files: `packages/seed/data/customers.json`, `packages/seed/data/products.json`, `packages/seed/test/seed-data.test.ts` (extend).
Schema (Phase 0 put it in `packages/seed/src/schema.ts`; if the file differs from this, follow the file and write a Question):
```ts
export const SeedCustomer = z.object({
  key: z.string().regex(/^c\d{2}$/),                        // c01 .. c25
  name: z.string().min(2).max(60),
  phone: z.string().regex(/^9000000\d{3}$/).nullable(),       // synthetic numbers only
  note: z.string().max(200).nullable(),
  creditLimitRupees: z.number().int().min(0).max(100000).nullable(),
  profile: z.enum(['regular', 'occasional', 'bulk', 'slow_payer']),
  area: z.string().min(2).max(40),
});
export const SeedProduct = z.object({
  key: z.string().regex(/^p\d{2}$/),                        // p01 .. p40
  name: z.string().min(2).max(60),
  unit: z.enum(['pcs', 'kg', 'g', 'l', 'ml', 'pack', 'dozen']),
  priceRupees: z.number().positive().max(100000),             // per unit (per kg for kg)
  openingStock: z.number().min(0),                            // in units
  lowStock: z.number().min(0),                                // in units
  category: z.enum(['Grains', 'Pulses', 'Oil', 'Essentials', 'Spices', 'Dairy', 'Snacks', 'Household', 'Personal care', 'Vegetables', 'Other']),
  popularity: z.number().int().min(1).max(5),                 // 5 = sold most often
});
```
Each file is a JSON array of objects with exactly these fields. Use exactly these rows (synthetic people; areas are real Hubballi localities; prices are typical local retail prices in rupees):

| key | name | phone | profile | area | creditLimitRupees | note |
|---|---|---|---|---|---|---|
| c01 | Ramesh Kulkarni | 9000000001 | regular | Vidyanagar | 5000 | null |
| c02 | Lakshmi Hiremath | 9000000002 | regular | Keshwapur | 3000 | Pays on Sundays |
| c03 | Basavaraj Patil | 9000000003 | bulk | Gokul Road | 20000 | Runs a mess near the bus stand |
| c04 | Shivaprasad Angadi | 9000000004 | occasional | Deshpande Nagar | 2000 | null |
| c05 | Savitri Desai | 9000000005 | regular | Old Hubli | 4000 | null |
| c06 | Mallikarjun Hosamani | 9000000006 | slow_payer | Unkal | 3000 | Pays after harvest |
| c07 | Fatima Shaikh | 9000000007 | regular | Old Hubli | 4000 | null |
| c08 | Imran Mulla | 9000000008 | occasional | Navanagar | 2000 | null |
| c09 | Geeta Hegde | 9000000009 | regular | Vidyanagar | 5000 | null |
| c10 | Prakash Kattimani | 9000000010 | slow_payer | Gopankoppa | 3000 | null |
| c11 | Vinayak Pawar | null | occasional | Keshwapur | null | null |
| c12 | Anil Shetty | 9000000012 | bulk | Deshpande Nagar | 25000 | Tiffin centre |
| c13 | Shobha Joshi | 9000000013 | regular | Vidyanagar | 4000 | null |
| c14 | Mahantesh Kori | 9000000014 | occasional | Unkal | 2000 | null |
| c15 | Renuka Badiger | 9000000015 | regular | Gokul Road | 4000 | null |
| c16 | Sunil Naik | 9000000016 | slow_payer | Navanagar | 2500 | null |
| c17 | Kavita Kamat | null | occasional | Keshwapur | null | null |
| c18 | Irappa Menasinakai | 9000000018 | regular | Old Hubli | 4000 | null |
| c19 | Nagaraj Gadag | 9000000019 | occasional | Gopankoppa | 2000 | null |
| c20 | Asha Kalburgi | 9000000020 | regular | Vidyanagar | 4000 | null |
| c21 | Abdul Rehman Nadaf | 9000000021 | bulk | Old Hubli | 20000 | Bakery owner |
| c22 | Sangeeta Malagi | 9000000022 | occasional | Deshpande Nagar | 2000 | null |
| c23 | Veeresh Hubli | null | slow_payer | Unkal | 2000 | null |
| c24 | Pooja Kalyani | 9000000024 | occasional | Navanagar | 2000 | null |
| c25 | Manjunath Uppin | 9000000025 | regular | Gokul Road | 5000 | null |

| key | name | unit | priceRupees | openingStock | lowStock | category | popularity |
|---|---|---|---|---|---|---|---|
| p01 | Sona Masoori Rice | kg | 62 | 100 | 20 | Grains | 5 |
| p02 | Toor Dal | kg | 165 | 30 | 5 | Pulses | 5 |
| p03 | Sugar | kg | 46 | 50 | 10 | Essentials | 5 |
| p04 | Sunflower Oil 1L | pcs | 155 | 24 | 3 | Oil | 4 |
| p05 | Groundnut Oil 1L | pcs | 190 | 12 | 3 | Oil | 3 |
| p06 | Wheat Atta 5kg | pcs | 285 | 15 | 3 | Grains | 3 |
| p07 | Jowar | kg | 48 | 40 | 8 | Grains | 4 |
| p08 | Ragi | kg | 55 | 25 | 5 | Grains | 3 |
| p09 | Moong Dal | kg | 130 | 15 | 3 | Pulses | 2 |
| p10 | Chana Dal | kg | 95 | 20 | 4 | Pulses | 3 |
| p11 | Urad Dal | kg | 140 | 15 | 3 | Pulses | 2 |
| p12 | Poha | kg | 60 | 20 | 4 | Grains | 4 |
| p13 | Bombay Rava | kg | 52 | 20 | 4 | Grains | 3 |
| p14 | Salt 1kg | pcs | 28 | 30 | 6 | Essentials | 4 |
| p15 | Turmeric Powder 100g | pcs | 35 | 20 | 5 | Spices | 2 |
| p16 | Chilli Powder 100g | pcs | 45 | 20 | 5 | Spices | 3 |
| p17 | Jaggery | kg | 70 | 20 | 4 | Essentials | 3 |
| p18 | Tea Powder 250g | pcs | 130 | 20 | 4 | Essentials | 4 |
| p19 | Coffee Powder 100g | pcs | 95 | 12 | 3 | Essentials | 2 |
| p20 | Milk 500ml | pcs | 28 | 40 | 10 | Dairy | 5 |
| p21 | Curd 500g | pcs | 30 | 20 | 5 | Dairy | 3 |
| p22 | Glucose Biscuits | pcs | 10 | 60 | 12 | Snacks | 5 |
| p23 | Cream Biscuits | pcs | 30 | 30 | 6 | Snacks | 3 |
| p24 | Instant Noodles | pcs | 14 | 60 | 12 | Snacks | 4 |
| p25 | Bread | pcs | 45 | 15 | 4 | Snacks | 4 |
| p26 | Eggs | pcs | 7 | 120 | 30 | Dairy | 4 |
| p27 | Onion | kg | 40 | 50 | 10 | Vegetables | 5 |
| p28 | Potato | kg | 35 | 40 | 8 | Vegetables | 4 |
| p29 | Coconut Oil 500ml | pcs | 130 | 12 | 3 | Oil | 2 |
| p30 | Detergent Powder 1kg | pcs | 140 | 15 | 3 | Household | 3 |
| p31 | Washing Bar Soap | pcs | 22 | 40 | 8 | Household | 3 |
| p32 | Bath Soap | pcs | 38 | 40 | 8 | Personal care | 3 |
| p33 | Toothpaste 100g | pcs | 60 | 20 | 4 | Personal care | 2 |
| p34 | Agarbatti Pack | pack | 30 | 30 | 5 | Household | 2 |
| p35 | Matchbox | pcs | 2 | 100 | 20 | Household | 3 |
| p36 | Candles Pack | pack | 20 | 20 | 4 | Household | 1 |
| p37 | Potato Chips | pcs | 20 | 40 | 8 | Snacks | 3 |
| p38 | Sabudana | kg | 90 | 10 | 2 | Grains | 1 |
| p39 | Groundnuts | kg | 140 | 15 | 3 | Essentials | 2 |
| p40 | Mustard Seeds 100g | pcs | 20 | 20 | 4 | Spices | 2 |

Test additions (`seed-data.test.ts`): both files parse with the schemas; exactly 25 customers and 40 products; keys unique; names unique (case-insensitive); non-null phones unique; c01 is "Ramesh Kulkarni", c02 is "Lakshmi Hiremath", p04 is "Sunflower Oil 1L".
Done when: `npx vitest run packages/seed` green.

## D2 i18n (60 min, plus a 15 min refresh after I2, I3 and I4)
Files: `apps/mobile/src/i18n/en.ts`, `kn.ts`, `hi.ts`, `check.ts`. (`index.ts` is Track A's: it provides `t`, `useT`, `setLanguage`, `useLanguage` and falls back kn/hi -> en -> code fallback.)
File format (one key per line, double quotes, so the checker can append lines):
```ts
// apps/mobile/src/i18n/kn.ts  (Kannada. Missing keys fall back to English.)
const kn: Record<string, string> = {
  "common.save": "ಉಳಿಸಿ",
  "sale.savedToast": "{name} ಅವರಿಗೆ {amount} ಉಳಿಸಲಾಗಿದೆ",
};
export default kn;
```
Rules: keep every `{param}` exactly as in English; do not translate product names, customer names or "UPI"; keep strings short (buttons max about 18 characters in English).
`check.ts` (runs in Node through `npm run i18n:check`, current folder = repo root; uses only `node:fs` and `node:path`):
1. Read every `.ts`/`.tsx` file under `apps/mobile/src` and `apps/mobile/app` (skip `src/i18n/`).
2. Find calls with `/\bt\(\s*(['"])([a-zA-Z0-9_.]+)\1\s*,\s*(['"])((?:\\.|(?!\3).)*)\3/g` -> key and English fallback. Keys must be string literals.
3. Import `./en`, `./kn`, `./hi`. Print: `used N keys | en missing X | kn missing Y | hi missing Z | param mismatches P`, then each en-missing key with its file, then each param mismatch (a kn/hi value whose `{params}` differ from en).
4. `--fix`: append each en-missing key to en.ts before the closing `};` line as `  "key": "fallback",` (use `JSON.stringify` for both), sorted by key.
5. Exit code 1 if en misses any key or a param mismatch exists, else 0.
Then: run `npm run i18n:check -- --fix`, translate en into kn and hi (Home, New sale, Customers, Customer detail, Payment, Lock, Setup and your own screens first). Use this glossary so every screen says the same word:

| English | Kannada | Hindi |
|---|---|---|
| Customer | ಗ್ರಾಹಕ | ग्राहक |
| Credit (udhaar) | ಸಾಲ | उधार |
| Due / balance due | ಬಾಕಿ | बकाया |
| Advance | ಮುಂಗಡ | अग्रिम |
| Payment / Paid | ಪಾವತಿ / ಪಾವತಿಸಲಾಗಿದೆ | भुगतान / भुगतान हुआ |
| Sale | ಮಾರಾಟ | बिक्री |
| Stock | ದಾಸ್ತಾನು | स्टॉक |
| Low stock | ಕಡಿಮೆ ದಾಸ್ತಾನು | कम स्टॉक |
| Product | ವಸ್ತು | सामान |
| Amount / Total | ಮೊತ್ತ / ಒಟ್ಟು | राशि / कुल |
| Quantity / Price | ಪ್ರಮಾಣ / ಬೆಲೆ | मात्रा / कीमत |
| Save / Cancel | ಉಳಿಸಿ / ರದ್ದುಮಾಡಿ | सहेजें / रद्द करें |
| Search | ಹುಡುಕಿ | खोजें |
| Void (cancel an entry) | ರದ್ದು | रद्द |
| Correct (fix an entry) | ತಿದ್ದುಪಡಿ | सुधार |
| Balance adjustment | ಬಾಕಿ ಹೊಂದಾಣಿಕೆ | बकाया समायोजन |
| Walk-in (cash) | ನಗದು ಗ್ರಾಹಕ | नकद ग्राहक |
| Reminder | ನೆನಪಿನ ಸಂದೇಶ | रिमाइंडर |
| Summary | ಸಾರಾಂಶ | सारांश |
| Activity | ಚಟುವಟಿಕೆ | गतिविधि |
| Needs review (conflict) | ಪರಿಶೀಲನೆ ಬೇಕು | जाँच ज़रूरी |
| Sync / Offline | ಸಿಂಕ್ / ಆಫ್‌ಲೈನ್ | सिंक / ऑफ़लाइन |
| Settings | ಸೆಟ್ಟಿಂಗ್‌ಗಳು | सेटिंग्स |
| Shop | ಅಂಗಡಿ | दुकान |
| Today / Month | ಇಂದು / ತಿಂಗಳು | आज / महीना |
Refresh (after I2, I3, I4): `npm run task -- sync`, `npm run i18n:check -- --fix`, translate the new keys, `npm run task -- done D2 "i18n refresh"`.
Done when: `npm run i18n:check` exits 0, kn and hi cover the screens listed above, and a Kannada reader checked Home, New sale and Customer detail on the phone.

## D3 Checkpoint 1 slides (60 min, due 5:45 PM, presented by A at 6:00 PM)
Files: `docs/slides/CP1.md` (slide text + speaker notes), `docs/slides/CP1.pdf`, `docs/slides/img/*.png`.
Make the deck in Google Slides (team account) and export PDF. Diagrams: paste the Mermaid blocks from plan.md section 4 into https://mermaid.live and export PNG.
1. **Problem**: kirana credit runs on paper khatas; network drops; 2 counters, 1 ledger. PS05 must-haves in 5 bullets. One line: "KhataSetu keeps every rupee, offline."
2. **Solution and scoring map**: plan section 2 table condensed (criterion -> what we build), plus the 3 differentiators from section 1.
3. **Architecture**: diagram 4.1 with one line per box.
4. **Data model**: the op log (immutable ops: UUIDv7 id, HLC time, knownSeq), projections rebuilt from ops, audit log in the same transaction, money in paise. Small table diagram of ops, entries, customers, products, audit_log.
5. **Sync and conflicts**: push, ack, pull, replay (sequence 4.3 simplified) and the 10 scenarios as "scenario -> rule -> what the merchant sees" (plan 7.3, one line each).
6. **Why it converges + status**: the 5 points of plan 7.4 in short words; what runs today (app skeleton on phones, server health on Railway, core tests); the four tracks; "AI tools used: Claude Code, Google Antigravity (disclosed in README)".
Done when: PDF committed (`npm run task -- done D3 "CP1 slides"`) and sent to A by 5:45 PM.

## D4 Reports: daily and monthly summaries (75 min)
Files: `packages/reports/src/summaries.ts`, `packages/reports/src/dates.ts`, `packages/reports/src/index.ts` (exports), `packages/reports/src/summaries.test.ts`, `packages/reports/src/dates.test.ts`.
Keep the golden `getCreditTotalForDay`. Add:
```ts
// dates.ts (pure string math on keys; use Date.UTC and toISOString, never local time)
export function shiftDay(dayKey: string, n: number): string        // ('2026-12-31', 1) -> '2027-01-01'
export function shiftMonth(monthKey: string, n: number): string    // ('2026-12', 1) -> '2027-01'
export function daysOfMonth(monthKey: string): string[]             // '2026-02' -> 28 day keys in order
export function dayLabel(dayKey: string, lang: 'en' | 'kn' | 'hi'): string   // '12 Dec' | '12 ಡಿಸೆಂಬರ್' | '12 दिसंबर'
// months en: Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec
// kn: ಜನವರಿ ಫೆಬ್ರವರಿ ಮಾರ್ಚ್ ಏಪ್ರಿಲ್ ಮೇ ಜೂನ್ ಜುಲೈ ಆಗಸ್ಟ್ ಸೆಪ್ಟೆಂಬರ್ ಅಕ್ಟೋಬರ್ ನವೆಂಬರ್ ಡಿಸೆಂಬರ್
// hi: जनवरी फ़रवरी मार्च अप्रैल मई जून जुलाई अगस्त सितंबर अक्टूबर नवंबर दिसंबर

// summaries.ts
export type ProductTotal = { productId: string; name: string; unit: Unit; qtyMilli: number; amountPaise: number };
export type CashIn = { cashPaise: number; upiPaise: number; otherPaise: number; totalPaise: number };
export type DailySummary = {
  dayKey: string;
  creditSalesPaise: number; creditSalesCount: number;   // active sales, customer is not walk-in
  cashSalesPaise: number; cashSalesCount: number;       // active sales of WALKIN_CUSTOMER_ID
  collectedPaise: number; collectedCount: number;       // active payments, customer is not walk-in (positive number)
  adjustmentsPaise: number; adjustmentsCount: number;   // active adjustments, signed
  cashIn: CashIn;                                       // every active payment incl. walk-in, by method
  netDueChangePaise: number;                            // creditSales - collected + adjustments
  dueAtEndPaise: number;                                // sum of active non-walk-in entries with day_key <= dayKey
  newCustomers: number;                                 // customers (not walk-in) created that IST day
  topProducts: ProductTotal[];                          // top 5 by amount over all active sales that day
};
export type MonthlySummary = Omit<DailySummary, 'dayKey' | 'dueAtEndPaise'> & {
  monthKey: string;
  dueAtStartPaise: number;                              // dueAtEnd of the day before the 1st
  dueAtEndPaise: number;                                // dueAtEnd of the last day of the month
  days: { dayKey: string; creditSalesPaise: number; cashSalesPaise: number; collectedPaise: number }[]; // every day, zeros included
  topDebtors: { customerId: string; name: string; balancePaise: number }[];   // current balances, top 5, > 0, not archived, not merged
};
export function getDailySummary(db: ReadDb, dayKey: string): DailySummary
export function getMonthlySummary(db: ReadDb, monthKey: string): MonthlySummary
```
Tables and columns: plan.md 5.1 (`entries.amount_paise` is signed: sale +, payment -, adjustment +/-; `day_key` is `YYYY-MM-DD` in IST; payments have `method`). Queries you need (monthly: replace `day_key = ?` with `day_key BETWEEN ? AND ?`):
```ts
const W = WALKIN_CUSTOMER_ID;
db.all<{ kind: string; walkin: number; total: number; n: number }>(
  `SELECT kind, CASE WHEN customer_id = ? THEN 1 ELSE 0 END AS walkin,
          COALESCE(SUM(amount_paise), 0) AS total, COUNT(*) AS n
     FROM entries WHERE status = 'active' AND day_key = ? GROUP BY kind, walkin`, [W, dayKey]);
db.all<{ method: string | null; total: number }>(
  `SELECT method, -SUM(amount_paise) AS total FROM entries
    WHERE status = 'active' AND kind = 'payment' AND day_key = ? GROUP BY method`, [dayKey]);
db.get<{ total: number }>(
  `SELECT COALESCE(SUM(amount_paise), 0) AS total FROM entries
    WHERE status = 'active' AND customer_id != ? AND day_key <= ?`, [W, dayKey]);
db.all<ProductTotal>(
  `SELECT l.product_id AS productId, MAX(l.name) AS name, MAX(l.unit) AS unit,
          SUM(l.qty_milli) AS qtyMilli, SUM(l.line_total_paise) AS amountPaise
     FROM entry_lines l JOIN entries e ON e.id = l.entry_id
    WHERE e.status = 'active' AND e.kind = 'sale' AND e.day_key = ?
    GROUP BY l.product_id ORDER BY amountPaise DESC, productId LIMIT 5`, [dayKey]);
db.get<{ n: number }>(   // created_at is ms; IST is +19,800,000 ms
  `SELECT COUNT(*) AS n FROM customers
    WHERE id != ? AND date((created_at + 19800000) / 1000, 'unixepoch') = ?`, [W, dayKey]);
```
These definitions must match the Home dashboard (`useDashboard`). If numbers differ for the same day on the phone, write a Question.
Tests (`summaries.test.ts`, use the golden row-insert helpers; add `insertLineRow` if missing). Fixture: customers c1 (created 2026-12-12 10:00 IST, balance 15000) and c2 (created 2026-11-30, balance 9000). Entries on 2026-12-12: c1 sale +25000 (lines: rice 2 kg x 6200 = 12400, dal 1 kg x 12600 = 12600), c1 payment -10000 upi, walk-in sale +5000 (sugar 5000), walk-in payment -5000 cash, c2 adjustment +2000, c2 sale +9999 status `voided`. On 2026-12-11: c2 sale +7000. Expect:
- daily 2026-12-12: creditSales 25000 (1), cashSales 5000 (1), collected 10000 (1), adjustments 2000 (1), cashIn { cash 5000, upi 10000, other 0, total 15000 }, netDueChange 17000, dueAtEnd 24000, newCustomers 1, topProducts dal 12600, rice 12400, sugar 5000.
- daily 2026-12-11: creditSales 7000, dueAtEnd 7000. A day with no rows: all zeros, empty topProducts.
- monthly 2026-12: days.length 31, days[10] creditSales 7000, days[11] creditSales 25000, dueAtStart 0, dueAtEnd 24000, newCustomers 1, topDebtors [c1 15000, c2 9000].
`dates.test.ts`: month and year rollover both ways, February 2028 has 29 days, labels in 3 languages.
Done when: `npx vitest run packages/reports` green.

## D5 Reports: reminders and UPI link (60 min)
Files: `packages/reports/src/reminders.ts`, `packages/reports/src/reminders.test.ts`, `packages/reports/src/index.ts` (exports).
```ts
export type ReminderLang = 'en' | 'kn' | 'hi';
export type ReminderOptions = { lang: ReminderLang; includeUpi: boolean; maxItems?: number };   // maxItems default 5
export type Reminder = { text: string; upiLink: string | null; lang: ReminderLang };
export function buildUpiLink(p: { upiId: string; payeeName: string; amountPaise: number; note: string }): string
export function buildReminder(s: CustomerStatement, opts: ReminderOptions): Reminder
```
`buildUpiLink`: `upi://pay?pa=<upiId as is>&pn=<encodeURIComponent(payeeName)>&am=<rupees>&cu=INR&tn=<encodeURIComponent(note)>`, where rupees uses integer math: `` `${Math.floor(p / 100)}.${String(p % 100).padStart(2, '0')}` ``.
Example: `{ upiId: 'ksdemo@upi', payeeName: 'Hubballi Demo Kirana', amountPaise: 123456, note: 'Khata payment' }` -> `upi://pay?pa=ksdemo@upi&pn=Hubballi%20Demo%20Kirana&am=1234.56&cu=INR&tn=Khata%20payment`.
`buildReminder` (`CustomerStatement` is plan 8.4; its entries are that customer's active entries):
- Lines, in order: greeting, intro, then `due` if balance > 0, `advance` if < 0, `noDue` if 0; if there are entries: `recent` and the last `maxItems` entries by `at` (newest first), one per line with a leading "- "; then the UPI line; then `thanks`; then `shop.name`; then `reminderFooter` is NOT available here, so the app appends it (D6).
- Entry lines: sale -> `sale` with `items` = first 3 lines as `<name> <formatQty(qtyMilli, unit)>` joined by ", " plus " " + `more` if there are more; payment -> `payment`; adjustment -> `adjustment` with a signed amount (`+₹200.00` / `-₹200.00`). Dates via `dayLabel(dayKey, lang)` from dates.ts; balance date via `dayLabel(dayKeyIST(s.asOf), lang)`. Amounts via `formatPaise`.
- UPI: only when `includeUpi`, `shop.upiId` is set and balance > 0: `upiLink = buildUpiLink({ upiId, payeeName: shop.name, amountPaise: balance, note: 'Khata payment' })` and the `upi` line; else `upiLink = null`.
- Never include any phone number, the customer id, or entry notes.
Templates (copy exactly; `{x}` are placeholders):
```ts
const TEMPLATES = {
  en: { greeting: 'Namaskara {name},', intro: 'This is a payment reminder from {shop}.',
        due: 'Amount due as of {date}: {amount}', advance: 'You have an advance of {amount} with us as of {date}.',
        noDue: 'You have no amount due as of {date}. Thank you!', recent: 'Recent entries:',
        sale: '{date}: {items} = {amount}', payment: '{date}: Paid {amount}', adjustment: '{date}: Balance adjusted {amount}',
        more: '+{n} more', upi: 'Pay by UPI (demo link): {link}', thanks: 'Thank you.' },
  kn: { greeting: 'ನಮಸ್ಕಾರ {name},', intro: 'ಇದು {shop} ಕಡೆಯಿಂದ ಬಾಕಿ ಪಾವತಿಯ ನೆನಪು.',
        due: '{date} ರಂತೆ ಬಾಕಿ ಮೊತ್ತ: {amount}', advance: '{date} ರಂತೆ ನಮ್ಮಲ್ಲಿ ನಿಮ್ಮ ಮುಂಗಡ ಮೊತ್ತ: {amount}',
        noDue: '{date} ರಂತೆ ನಿಮ್ಮ ಯಾವುದೇ ಬಾಕಿ ಇಲ್ಲ. ಧನ್ಯವಾದಗಳು!', recent: 'ಇತ್ತೀಚಿನ ವಹಿವಾಟುಗಳು:',
        sale: '{date}: {items} = {amount}', payment: '{date}: ಪಾವತಿಸಿದ್ದು {amount}', adjustment: '{date}: ಬಾಕಿ ಹೊಂದಾಣಿಕೆ {amount}',
        more: '+{n} ಇನ್ನಷ್ಟು', upi: 'UPI ಮೂಲಕ ಪಾವತಿಸಿ (ಡೆಮೊ ಲಿಂಕ್): {link}', thanks: 'ಧನ್ಯವಾದಗಳು.' },
  hi: { greeting: 'नमस्ते {name} जी,', intro: 'यह {shop} की ओर से बकाया भुगतान की याद है।',
        due: '{date} तक बकाया राशि: {amount}', advance: '{date} तक हमारे पास आपकी अग्रिम राशि: {amount}',
        noDue: '{date} तक आपका कोई बकाया नहीं है। धन्यवाद!', recent: 'हाल के लेन-देन:',
        sale: '{date}: {items} = {amount}', payment: '{date}: भुगतान मिला {amount}', adjustment: '{date}: बकाया समायोजन {amount}',
        more: '+{n} और', upi: 'UPI से भुगतान करें (डेमो लिंक): {link}', thanks: 'धन्यवाद।' },
} as const;
```
Tests: the UPI example above; 50 paise -> `am=0.50`; English reminder for a statement with 7 entries and maxItems 5 has exactly 5 "- " lines, newest first; kn and hi start with their greeting; balance 0 -> `noDue` and `upiLink` null; `includeUpi` false -> no link; entry notes never appear. **Privacy test:** 5 fixture customers including two that share a first name ("Ramesh Kulkarni", "Ramesh Joshi"); for each customer and each language, the text contains no other fixture customer's full name and no 10-digit phone number (`/\d{10}/` does not match).
Done when: `npx vitest run packages/reports` green.

## D6 App: reminders (60 min)
Files: `apps/mobile/src/features/reminders/ReminderListScreen.tsx`, `ReminderComposerScreen.tsx`.
List (`routes.reminders()`): `useCustomers({ sort: 'balance' })` filtered to `balancePaise > 0 && !archived`. Header: "N customers owe {total}". Rows: Avatar, name, `MoneyText` due, last activity (`formatDateTime`), tap -> `routes.reminder(c.id)`. Empty state: "No dues. Nothing to remind."
Composer (`routes.reminder(customerId)`, `useLocalSearchParams<{ customerId: string }>()`): `const s = useCustomerStatement(customerId)`; null -> EmptyState "Customer not found".
- Controls: language chips English / ಕನ್ನಡ / हिन्दी (default `useLanguage()`); Switch "Include UPI link (demo)" (disabled, with hint "Add your UPI ID in Settings", when `useSettings().upiId` is null); chips "Last 3 / 5 / 10 entries".
- Text: `buildReminder(s, { lang, includeUpi, maxItems })`, plus `"\n" + settings.reminderFooter` when set, shown in a multiline TextInput the merchant can edit. While the merchant has not edited, changing a control regenerates the text; after an edit, controls do not overwrite it and a "Reset text" button regenerates.
- Below: the UPI link in small text labelled "Demo UPI link (no real payment)".
- Buttons (bottom, full width): "Share" -> `await Share.share({ message: text })`; "Copy" -> `await Clipboard.setStringAsync(text)` then toast "Copied".
Done when: on the phone the share sheet opens with the edited text, in all 3 languages.

## D7 App: summaries (60 min)
File: `apps/mobile/src/features/summaries/SummariesScreen.tsx` (+ `BarChart.tsx` in the same folder).
Segmented Daily / Monthly. Data: `const d = useQuery(() => getDailySummary(readDb, dayKey), [dayKey])`, same for monthly with `monthKey`. Start at `dayKeyIST(Date.now())` / `monthKeyIST(Date.now())`.
- Daily: header with arrows (`shiftDay(dayKey, -1 / +1`), next disabled on today) and a "Today" chip. Cards: Credit given, Cash sales, Collected (with cash / UPI / other split), Adjustments, Change in dues (+/-), Total due at end of day, New customers. "Top products" list (name, `formatQty`, amount).
- Monthly: arrows with `shiftMonth`. Same totals plus "Due at start" and "Due at end". Bar chart: Segmented metric (Credit given / Collected / Cash sales), one bar per day built from Views only: container height 120, bar height `value / max * 120`, bar width 8, gap 2, inside a horizontal ScrollView, label under every 5th day; tap a bar -> show "12 Dec: ₹2,500.00" above the chart and a "View day" link that switches to Daily for that day. `accessibilityLabel` on the chart: "Highest day {date}: {amount}". Top debtors list (tap -> `routes.customer(id)`).
Done when: daily and monthly visible on the phone with seeded data, numbers match the Home dashboard for today.

## D8 App: activity (audit) screen (45 min)
Files: `apps/mobile/src/features/activity/ActivityScreen.tsx`, `AuditDetailModal.tsx`, `format.ts`.
- Category chips: All, Sales, Payments, Adjustments, Stock, Customers, Products, Conflicts, Sync, Security, Settings (map to `AuditCategory`; All = undefined). `useAudit({ category, limit })`, limit starts at 100, "Load more" adds 100.
- Row: icon per category (sale `cart`, payment `cash`, adjustment `scale-balance`, stock `package-variant`, customer `account`, product `tag`, conflict `alert`, sync `sync`, security `lock`, settings `cog`, system `information`), `summary`, `formatDateTime(at)`, device name, origin text ("This phone" / "Synced from {device}" / "System").
- Tap -> modal: action, time, device, origin, HLC and op ID (small grey text), and a before/after table over the union of keys of `before` and `after`; changed rows bold with "->". Link "Open customer" when `customerId` is set.
- `format.ts`: `formatAuditValue(key, value)`: key ends with `Paise` -> `formatPaise`; ends with `Milli` -> value / 1000 as text; boolean -> Yes/No; null or undefined -> "-"; object -> `JSON.stringify` cut to 200 characters; else `String(value)`.
Done when: filters work on the phone and an edited customer shows before/after values.

## D9 App: settings (60 min)
File: `apps/mobile/src/features/settings/SettingsScreen.tsx` (+ small section components in the same folder).
Sections (one ScrollView, SectionHeader per section):
1. **Shop profile** (`useSettings()`): shop name, owner phone, UPI ID, reminder footer. Save -> `updateSettings(changedFieldsOnly)`; show `error.message` under the field named in `error.field`.
2. **Language**: chips English / ಕನ್ನಡ / हिन्दी -> `setLanguage`.
3. **Stock alerts**: default low-stock level for new products (number of units, stored as `lowStockDefaultMilli = units * 1000`) -> `updateSettings`.
4. **Security**: "Change PIN" (modal: old, new, confirm; `changePin(old, new)`; true -> `logSecurityEvent('pin_changed')` + toast; false -> "Old PIN is wrong"); Switch "Unlock with fingerprint" shown only if `biometricAvailable()`; button "Lock now" -> `logSecurityEvent('locked', 'manual')` then `useAppStore.getState().lock()`.
5. **Server and sync** (`useSyncInfo()`): shop name, device name, device ID, server URL with a badge ("Encrypted (HTTPS)" green if it starts with `https://`, else "Not encrypted (LAN)" red). Change URL -> `setServerUrl(url)`. If not registered: shop code + join secret (secure) + "Connect" -> `registerDevice({ serverUrl, shopCode, joinSecret, deviceName })`.
6. **Privacy** (`getPrivacyInfo()`): database encryption ("Encrypted (SQLCipher {version})" or "Not active (Expo Go)"), device token in secure storage (yes/no), PIN set, HTTPS. Static lines: "Reminders include only that customer's entries." "The server log never stores names or phone numbers."
7. **Danger zone**: "Wipe this phone". If `pendingCount > 0` warn "{n} changes are not synced yet and will be lost." Dialog 1: "This deletes all shop data on this phone. Data already synced stays on the server." Dialog 2: type WIPE to confirm. Then `await wipeLocalData()` and `router.replace('/setup')`.
Done when: language switch, profile save and PIN change work on the phone (after A3 and C2 are on main).

## D10 Seed generator (75 min)
Files: `packages/seed/src/generate.ts`, `packages/seed/src/random.ts` (helpers), `packages/seed/test/generate.test.ts`, output `packages/seed/out/seed-ops.json` (commit it: Track B's `seedShop.ts` and the Docker image read it).
```ts
export function generateSeed(opts?: { days?: number; seed?: number }): {   // defaults: days 60, seed 20261212
  ops: Op[]; checksum: string;
  stats: { opCount: number; customers: number; products: number; entries: number; lowStock: string[]; negativeStock: string[]; openConflicts: number };
}
// CLI (npm run seed:generate): generateSeed(), write the file, print "seed: <opCount> ops, checksum <first 16 chars>, low stock: <names>"
```
Setup: `setRandomSource(seededRandomBytes(seed))`; `const rand = seededRandom(seed)`; `let nowMs = START; const now = () => nowMs;` with `START = Date.UTC(2026, 9, 13, 2, 30)` (13 Oct 2026, 08:00 IST); `const engine = createLocalEngine({ db: createTestDb(), deviceId: 'dseed00001', deviceName: 'Seed', now })`. Before every command set `nowMs` to the event time; time must always increase (when several commands share a time, add 1 second per command). Only `engine.cmd.*` writes and `engine.q.*` reads; every Result must be ok, otherwise throw with the error message. Day d starts at `Date.UTC(2026, 9, 13 + d) - 19800000` (IST midnight).
Steps:
1. Day 0, 08:00: `updateSettings({ shopName: 'Hubballi Demo Kirana', ownerPhone: '9000000099', upiId: 'ksdemo@upi', lowStockDefaultMilli: 5000, reminderFooter: 'Hubballi Demo Kirana, Vidyanagar. Thank you for shopping with us.' })`; create the 40 products (`pricePaise = priceRupees * 100`, stock and low stock `* 1000`); create customers c01 to c20 (`creditLimitPaise = rupees * 100`). Create c21 to c25 at 08:05 on days 10, 20, 30, 40, 50.
2. Every day at 08:30: for each product with stock below 2 x low stock, `adjustStock({ mode: 'delta', valueMilli: opening - stock, reason: 'restock', note: 'Morning restock' })` if that is > 0.
3. Every day, build intents: walk-in sales `6 + floor(rand() * 9)`, each 1 to 3 lines (method `upi` if `rand() < 0.35` else `cash`); for each existing customer a credit sale with probability regular 0.45, occasional 0.12, bulk 0.15, slow_payer 0.30 (lines: regular 1 to 4, occasional 1 to 3, bulk 4 to 8 with 3x quantity, slow_payer 1 to 3); one payment check per customer (below). Shuffle the intents (Fisher-Yates with `rand`) and give them evenly spaced times from 09:00 to 21:00 (last day: 09:00 to 20:00).
4. Lines: pick products weighted by popularity (no repeats in one sale); quantity for kg: 500, 1000 or 2000; for pcs/pack: 1000 to 3000 in steps of 1000; price = current `q.product(id).pricePaise`. Skip a line if current stock is too low; skip the sale if no line is left. Walk-in: `recordSale({ customerId: WALKIN_CUSTOMER_ID, lines, paidMethod })`.
5. Payment check at its time, using the current balance B (paise): regular: B >= 150000 and `rand() < 0.35` -> pay B rounded down to ₹100; occasional: B > 0 and `rand() < 0.2` -> pay B; bulk: `d % 7 === 4` and B > 0 -> pay 70 to 100% of B rounded down to ₹100; slow_payer: B > 0 and `rand() < 0.07` -> pay 20 to 40% rounded down to ₹50. Skip amounts below ₹50. Method: bulk `upi`; slow_payer `cash`; others `upi` if `rand() < 0.5`.
6. Special events: day 15 08:45 Toor Dal price -> ₹170 (`updateProduct`); day 45 08:45 Sugar -> ₹48; day 30 08:50: `updateCustomer(c08, { phone: '9000000030', note: 'New number' })`; day 20 at 21:05: void the last credit sale of that day (reason "Entered by mistake"); day 35 at 21:05: correct the last credit sale of that day with its first line +1000 qty (reason "Wrong quantity"); day 50 at 21:05: void the last customer payment of that day (reason "Duplicate").
7. Last day: 20:30 credit sale for c02 Lakshmi: rice 5 kg, sugar 2 kg, milk 2 pcs, tea 1 pc (same stock check as step 4); 20:45 `adjustBalance({ customerId: c01, targetBalancePaise: 80000, reason: 'Matched with paper book' })` if c01's balance is not already 80000; 21:00 restock (as step 2) every product except p02, p04, p18, p24; then stock counts (`mode: 'count'`, reason `count`, note "Evening stock count"): Sunflower Oil 1L -> 1000, Tea Powder 250g -> 2000, Toor Dal -> 3000, Instant Noodles -> 6000 (skip a count equal to the current stock).
8. Output: `ops = engine.exportOps()`, `checksum = engine.checksum()`, stats from `engine.q` (lowStock = names of products with `isLow`, sorted; negativeStock = names with `isNegative`; openConflicts = `q.conflicts('open').length`). File format: `'[\n' + ops.map(o => JSON.stringify(o)).join(',\n') + '\n]\n'`.
Expected for the full run: 1,500 to 3,000 ops; lowStock exactly `["Instant Noodles", "Sunflower Oil 1L", "Tea Powder 250g", "Toor Dal"]`; negativeStock empty; openConflicts 0; under 60 s on a laptop (if slower, write the time in progress and tell A: it is task A9's input).
Test (`generate.test.ts`): `generateSeed({ days: 5 })` twice gives the same checksum and identical `JSON.stringify(ops)`; negativeStock empty; openConflicts 0; every op has deviceId `dseed00001`.
Done when: `npm run seed:generate` twice prints the same checksum, `git diff --exit-code packages/seed/out/seed-ops.json` is clean after the second run, and the test is green.

## D11 Scenario scripts S01-S04, S06, S08-S10 (90 min)
Files: `packages/scenarios/src/scenarios/s01-customer-edit.ts`, `s02-void-vs-correct.ts`, `s03-oversell.ts`, `s04-duplicate-payment.ts`, `s06-clock-skew.ts`, `s08-partial-batch.ts`, `s09-duplicate-customer.ts`, `s10-network-flap.ts`, `util.ts`, and `index.ts` (add yours to the exported `scenarios` array, sorted by id).
Copy the shape of A's golden S05 and S07. Each file: `export const s01: Scenario = { id: 'S01', title: '...', async run(h) { ... } }`. Harness API (Track A, `../harness/types`): `h.newDevice(name)` (fresh shop per scenario), `h.syncAll(devices)` (each syncs in order, twice), `h.assertConverged(devices)` (same checksum on all devices and server), `h.expect(cond, msg)`, `h.expectEqual(actual, expected, msg)`, `h.serverSummary()`, `h.log(msg)`; device: `d.cmd.*` (plan 8.5 functions), `d.q.*` (plan 8.6 hooks as plain functions without `use`: `q.customer(id)`, `q.product(id)`, `q.entry(id)`, `q.customers(p)`, `q.conflicts('open')`, `q.conflict(id)`, `q.audit(p)`), `d.offline()`, `d.online()`, `d.dropNextAck()`, `d.setClockSkew(ms)`, `d.sync()`, `d.pushRaw(ops)`, `d.pendingOps()`, `d.deviceId`.
A6 note: the device also has `d.setFlaky(on)` and `d.exportOps()`, and `../harness/helpers` already exports `must` and `openConflicts` (S05 and S07 import them from there), so `util.ts` may simply re-export them. Server seqs are global across shops: compare `counts.ops`, never `maxSeq` arithmetic (see S07).
`util.ts`: `export function must<T>(r: Result<T>, what: string): T` (throws `${what} failed: ${code} ${message}` when not ok) and `export function openConflicts(d: SimDevice, kind: string): ConflictView[]` (`d.q.conflicts('open').filter(c => c.kind === kind)`).
Every scenario ends with `await h.assertConverged([...all devices])`. a = `h.newDevice('Counter 1')`, b = `h.newDevice('Counter 2')`.
- **S01 Same customer edited on two devices offline.** a creates customer (Ramesh, 9000000001); syncAll. Both offline. a: phone 9000000002. b: phone 9000000003 and note "Pays on Sundays". Both online; syncAll; converged. Expect on both: note "Pays on Sundays"; phone is 9000000002 or 9000000003 and equal on a and b; exactly 1 open `field` conflict for that customer with 2 versions. Then a resolves it with `apply_alternative`; syncAll; converged; the phone is now the other value; the conflict is `resolved` on b.
- **S02 Corrected on one device, voided on another.** a creates customer and product (Toor Dal, kg, 16500, opening 10000); a sale 2 kg; syncAll. Both offline. a: `correctEntry` to 3 kg (reason "Wrong quantity"). b: `voidEntry` (reason "Entered by mistake"). Online; syncAll; converged. Expect: original `voided`, replacement `conflict_voided`, balance 0, stock 10000, 1 open `void_vs_correct`. b resolves `accept`; syncAll; converged; resolved; balance still 0.
- **S03 Last unit sold on two devices.** a creates product (Sunflower Oil 1L, pcs, 15500, opening 1000) and customer; syncAll. Both offline. a: credit sale 1 pc. b: walk-in sale 1 pc (`paidMethod: 'cash'`). Online; syncAll; converged. Expect: stock -1000 and `isNegative` on both; both sale entries `active`; 1 open `oversell` for that product. a: `adjustStock` delta +5000 restock and resolves `accept`; syncAll; converged; stock 4000; resolved.
- **S04 Same payment on two counters.** a creates Lakshmi and a sale of ₹1,000 (100000); syncAll. Both offline. a: payment 50000 cash. b: payment 50000 upi. Online; syncAll; converged. Expect: balance 0 (both kept); 1 open `duplicate_payment`. a resolves `apply_alternative`; syncAll; converged; balance 50000; exactly one of the two payments `voided`; resolved.
- **S06 Device clock wrong.** a creates Imran; syncAll. b `setClockSkew(-172800000)` (2 days behind). b: sale 30000. Expect b's `sale.create` audit HLC > a's `customer.create` audit HLC (`q.audit({ customerId })`, compare `hlc` strings). syncAll. a: payment 10000; syncAll; converged. Expect a's payment HLC > b's sale HLC; balance 20000 on both; 0 open conflicts.
- **S08 Partial batch failure.** a creates Geeta; syncAll. a records a sale 30000 and a payment 10000 (not synced): `const [sale, pay] = a.pendingOps()`. Build `bad1 = { opId: uuidv7(Date.now()), type: 'sale.create', payload: {} }`; `badCreate` = sale's envelope (`deviceId`, `hlc`, `wallTime`, `knownSeq`, `v: 1`) with a new opId, `type: 'customer.create'`, payload `{ customerId: Y, name: '', phone: null, note: null, creditLimitPaise: null }` (Y = `uuidv7(Date.now())`); `orphan` = sale with a new opId and payload `{ ...sale.payload, entryId: uuidv7(Date.now()), customerId: Y }` (cast with `as OpOf<'sale.create'>`). `const res = await a.pushRaw([sale, bad1, pay, badCreate, orphan])`. Expect statuses applied, rejected `INVALID_SCHEMA`, applied, rejected `INVALID_SCHEMA`, rejected `UNKNOWN_REFERENCE`. Then `await a.sync()` (sale and payment come back as duplicates and get acked); syncAll([a, b]); converged; `a.pendingOps().length === 0`; balance 20000 on b; `(await h.serverSummary()).counts.rejected === 3`.
- **S09 Same customer created on two devices.** Both offline from the start. a: "Ramesh K", 9000000011, sale 20000. b: "Ramesh Kulkarni", 9000000011, sale 30000. Online; syncAll; converged. Expect 2 customers with that phone and 1 open `duplicate_customer`. a resolves `apply_alternative` (merge); syncAll; converged. Expect `a.q.customers({ search: 'Ramesh' })` has exactly 1 customer with balance 50000; resolved on b.
- **S10 Network flapping.** a creates a customer; syncAll. Repeat 5 times: a sale 10000; `a.dropNextAck()`; `try { await a.sync() } catch { /* lost ack is expected */ }`; `a.offline()`; `await a.sync()` (does nothing); `a.online()`. Then syncAll([a, b]); converged. Expect balance 50000 on both; `a.pendingOps().length === 0`; server summary `counts.entries === 5` and `counts.duplicatesSeen >= 5`.
If a scenario fails because the engine behaves differently from plan 7.3, do not change the expectation to make it pass: write `BUG: S0x <what happened>` under Questions in your progress file and tell A.
Done when: `npm run scenarios` prints 10 PASS (in-process) and `npx vitest run packages/scenarios` is green. Then once against Railway: `npm run scenarios -- --url <railway url> --admin-key <key>` (key from A in person; never write it in any file).

## D12 Manual test table (45 min, run at I4 and I5)
File: `docs/demo/TEST_CASES.md`. Columns: ID | Area | Steps | Expected | I4 result | I5 result | Notes. Run on the APK with two phones (A and B) and the console. Cases (expand the steps; keep IDs):
- **OF1** Airplane on: create customer, credit sale (2 items), payment -> saved instantly, balance and stock update. **OF2** Swipe app away offline, reopen (APK) -> PIN -> data intact, Sync screen shows N pending. **OF3** Reboot phone offline -> data intact. **OF4** 50 entries offline, then sync -> all applied, counts match console.
- **SY1** Network on -> auto sync within 10 s, 0 pending, "Verified", checksum equals console. **SY2** Phone B pulls -> same balances on both. **SY3** Both phones sync at the same time -> no errors.
- **ID1** Judge: Replay last batch (same) -> console shows REPLAY, nothing changes, checksum same. **ID2** Replay as new batch -> all duplicate. **ID3** Drop next ack + sale + sync -> error; next sync "1 duplicate"; counted once. **ID4** Airplane on in the middle of a sync -> later sync completes, no duplicates.
- **CF1** Same customer phone edited offline on A and B -> one value on both, conflict card with both values, resolve. **CF2** Phone on A, note on B -> both kept, no conflict. **CF3** Correct on A, void on B -> voided, card, resolve. **CF4** Last unit sold on both -> stock -1, oversell card, restock + acknowledge. **CF5** Same payment on both -> both kept, duplicate card, void second. **CF6** Stale adjustment (plan 7.3 row 5) -> ₹1,300 and card, "Make it ₹1,000" -> ₹1,000 on both. **CF7** Clock: set phone B time back 1 day (Android settings) -> entries ordered correctly, no false conflicts. **CF8** Same customer created on both -> duplicate card, merge -> one customer, combined balance and history. **CF9** Resolution on A shows resolved on B after sync.
- **LI1** Void sale -> balance and stock restored, history kept. **LI2** Correct sale -> new version active, old "Corrected". **LI3** Negative amount, zero qty, letters -> validation messages, nothing saved. **LI4** Archive with balance -> blocked; with zero -> archived. **LI5** Judge: Integrity check -> 0 mismatches; Rebuild -> same checksum.
- **IN1** Sale below the low-stock level -> warning and Home banner. **IN2** Restock and count -> stock and product moves updated. **IN3** Change a product's low-stock level -> alert updates.
- **AU1** Activity shows every action above with time, device and before/after. **AU2** Phone B shows A's actions as "Synced from Counter 1". **AU3** Sync and conflict events visible under their filters.
- **RM1** Reminder in English, Kannada, Hindi, itemized, UPI amount equals due. **RM2** Edited text reaches the share sheet. **RM3** No other customer's data in the text.
- **SU1** Daily summary equals a hand count of today's entries. **SU2** Monthly totals, chart, previous month.
- **PR1** Locks after 60 s in background; 5 wrong PINs -> 30 s lockout. **PR2** Settings > Privacy: encryption active (APK), token secure, HTTPS. **PR3** Console summaries masked; server log has no names or phones. **PR4** Revoked device cannot sync and shows an error.
- **US1** Credit sale, regular customer, 2 frequent items: under 10 s (3 tries, write the times). **US2** Kannada UI: no cut-off text on Home, New sale, Customer detail.
Done when: the table is committed, then filled at I4 and I5 (failures also go to the owner's progress file as `BUG: <ID> <what happened>`).

## D13 README and CREDITS (60 min)
Files: `README.md`, `CREDITS.md`.
README sections: 1. KhataSetu + one-line pitch. 2. Problem (PS05 in 3 lines) and our solution (3 bullets). 3. Links: APK, server, console, demo video (fill at 9 AM). 4. Features mapped to the judging criteria (plan section 2). 5. How sync works (5 bullets + the convergence argument from plan 7.4). 6. Architecture (paste the Mermaid diagram from plan 4.1; GitHub renders it). 7. Tech stack (plan 3.1, short). 8. Run it (link docs/SETUP.md; the 4 commands). 9. Testing (verify, scenarios, TEST_CASES). 10. Privacy and security. 11. Team and roles (fill names), AI usage summary with a link to CREDITS. 12. License MIT. No secrets, no admin key, no join secrets, no real phone numbers.
CREDITS sections: **Libraries** (name, version, license, what we use it for) for every direct dependency in the package.json files; read versions and licenses with `node -e "for (const p of ['expo','react-native','react','expo-router','expo-sqlite','zod','@noble/hashes','zustand','express','tsx','vitest','typescript']) { const j = require('./node_modules/' + p + '/package.json'); console.log(p, j.version, j.license) }"` (add the rest of the list; if a package is not in the root node_modules, look in `apps/mobile/node_modules`). **Services**: Expo EAS Build, Railway, Cloudflare quick tunnel, GitHub Actions. **Icons**: Material Design Icons through @expo/vector-icons. **Data**: "All customers, products and transactions are synthetic, created by the team (packages/seed). Phone numbers are fake 90000000xx numbers." **References**: PS05 statement; Kulkarni et al., "Logical Physical Clocks and Consistent Snapshots in Globally Distributed Databases" (2014) for HLC. **AI tools (disclosure)**: Claude Code (Anthropic): architecture, planning documents, core sync engine and integration; Google Antigravity with Gemini models: screens, server routes, tests and docs; free models through the open-source FreeLLMAPI and OmniRoute proxies as backup. All AI output was reviewed, tested and is explained by team members; agent rules are in AGENTS.md.
Done when: A has read both files and said OK.

## D14 Demo script, backup plan, Judge Q&A, final slides (75 min)
Files: `docs/demo/DEMO_SCRIPT.md`, `docs/demo/BACKUP.md`, `docs/qa/JUDGE_QA.md`, `docs/slides/final.pdf` (+ `final.md` source).
- **DEMO_SCRIPT.md**: plan section 15 expanded into exact taps per phone with timings, who does what (proposal: A narrates, C drives Phone A on the projector, D drives Phone B, B runs the console; A decides), the sentence to say at each step, and the proof to point at. Use names and amounts that exist after D10 (Ramesh balance ₹800, Lakshmi has a due over ₹500, Sunflower Oil 1L stock 1). Pre-demo checklist: phones charged, Do Not Disturb on, screen timeout 10 min, battery saver off, scrcpy running, console logged in, DEMO shop seeded, both phones synced and "Verified", PINs known, airplane mode off, Kannada font renders.
- **BACKUP.md**: plan 15 backup steps as a decision list: "if X fails, do Y", including the cloudflared and hotspot fallbacks (docs/deploy/FALLBACK.md), "Simulate other counter" for the conflict step, and the backup video recorded at 10:00 AM.
- **JUDGE_QA.md**: 25 likely questions with 2 to 4 sentence answers from plan sections 4 to 7, 3.1 and 2: why operations instead of syncing balances; what an HLC is; how we detect concurrent edits (knownSeq); what if the ack is lost; what if the server is down; what if two phones never meet the server; how duplicates are prevented; what if the phone clock is wrong; how conflicts are shown and resolved; how balances and stock are computed; why integer paise; how the audit log stays complete; what the checksum proves; how we tested unseen scenarios; what is encrypted and where; what if the phone is stolen; why Expo and why not Firebase; how big the data can get; Kannada and Hindi support; what AI did and what we did; future work (WhatsApp Business API, real UPI collect, voice entry, GST bills, peer-to-peer sync). End with a checklist: each member can explain their own track plus plan sections 4, 6 and 7.
- **final.pdf**: 10 slides: problem, solution, live demo cue, architecture, sync and conflicts, integrity and audit, privacy, scoring map with proof points, AI disclosure and credits, team.
Done when: two full dry runs done with a stopwatch (times in progress/track-D.md) and the files committed.
