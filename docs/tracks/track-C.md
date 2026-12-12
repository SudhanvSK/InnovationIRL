# Track C brief: UI kit and core app screens

You are Track C. Your laptop works on branch `track/c`. Every task here is tagged [ANY]: you can do it from this file alone.
If this file and plan.md disagree, plan.md wins. If something looks wrong or unclear, STOP and write the question in progress/track-C.md under "Questions". Never redesign.

## Kickoff message (paste into your agent)

```
You are the Track C agent for the KhataSetu hackathon repo (<drive>:\hackignite, branch track/c).
First read AGENTS.md, then docs/tracks/track-C.md, then progress/track-C.md.
Do ONLY the next task whose status is "todo" in progress/track-C.md, exactly as
docs/tracks/track-C.md specifies. Touch only the files that task lists.
Use only React Native core components, our UI kit in src/components/ui, and the
hooks/functions listed in the brief. Never add packages, never import expo-sqlite
or anything from src/db or src/sync. Before finishing run `npm run verify`, then
`npm run task -- done <TASKID> "<summary>"`, then update progress/track-C.md
(status + handoff note). If unclear, stop and ask in progress/track-C.md.
Keep answers short.
```

## Context
KhataSetu is an offline-first credit ledger (khata) and inventory app for a kirana shop. The owner records credit sales, payments and stock on an Android phone, with or without internet. Track A has built the data layer: you never write SQL or sync code. You read data with hooks from `@/data` and write with functions from `@/domain`. Both are synchronous and safe. Your job: a clean, fast, one-handed UI. The New Sale screen is the most important screen of the whole product.

## Owned paths
- `apps/mobile/src/components/**` (UI kit in `components/ui/`, shared widgets in `components/`)
- `apps/mobile/src/theme/**`
- `apps/mobile/src/security/**`
- `apps/mobile/src/screens/**` EXCEPT `screens/judge/`, `screens/sync/`, `screens/conflicts/` (Track B)
- `progress/track-C.md`

## Never touch
`apps/mobile/app/**` (route files belong to A), `apps/mobile/src/{db,data,domain,sync,state,features,i18n}/**`, `apps/mobile/src/{config,routes,app-init}.ts`, any `package.json`, `package-lock.json`, `app.json`, `packages/**`, `apps/server/**`, `plan.md`, `AGENTS.md`, `docs/**`, other progress files.

## What you can import
- `react`, `react-native` core (View, Text, Pressable, TextInput, FlatList, ScrollView, Modal, Switch, ActivityIndicator, Alert, KeyboardAvoidingView, Linking, ToastAndroid), `react-native-safe-area-context`, `expo-router` (`router`, `useLocalSearchParams`, `Stack`), `@expo/vector-icons` (`MaterialCommunityIcons`), `expo-haptics`, `expo-secure-store` and `expo-local-authentication` and `expo-crypto` (only inside `src/security/`).
- `@khata/core`: `formatPaise`, `parseRupeesInput`, `formatQty`, `parseQtyInput`, `isDecimalUnit`, `lineTotalOf`, `formatDateTime`, `formatDay`, `dayKeyIST`, `normalizePhone`, `maskPhone`, `pbkdf2Hex`, `randomHex`, `WALKIN_CUSTOMER_ID`, `LIMITS`, and all types (`CustomerListItem`, `CustomerDetail`, `EntryListItem`, `EntryDetail`, `ProductListItem`, `ProductDetail`, `StockMoveItem`, `DashboardView`, `SyncInfo`, `SyncStatus`, `Unit`, `PayMethod`, `StockReason`, `Warning`, `AuditItem`).
- `@/data` hooks (plan.md 8.6): `useCustomers`, `useCustomer`, `useCustomerEntries`, `useEntry`, `useProducts`, `useProduct`, `useStockMoves`, `useRecentCustomers`, `useFrequentProducts`, `useAudit`, `useDashboard`, `useSyncInfo`, `useSettings`, `useConflicts`.
- `@/domain` functions (plan.md 8.5): `checkSale`, `recordSale`, `recordPayment`, `adjustBalance`, `voidEntry`, `correctEntry`, `createCustomer`, `updateCustomer`, `setCustomerArchived`, `createProduct`, `updateProduct`, `adjustStock`, `getSetupState`, `completeOnboarding`, `registerDevice`, `logSecurityEvent`. Every write returns `Result<T>`: `{ ok: true, value }` or `{ ok: false, error: { code, message, field? } }`. They never throw for user mistakes. Until Track A finishes A3 they return `{ ok: false, error: { code: 'INTERNAL', message: 'Not implemented yet (A3)' } }`: your screen must show that message in a toast and not crash.
- `@/state/appStore`: `useAppStore` with `locked`, `unlock()`, `lock()`.
- `@/i18n`: `useT()` -> `t(key, englishFallback, params?)`. Every visible string goes through `t`, e.g. `t('sale.save', 'Save sale')`, `t('sale.savedToast', 'Saved {amount} for {name}', { amount, name })`. Key format `<screen>.<name>`.
- `@/routes`: `routes.customer(id)` etc. (plan 8.9). Navigate with `router.push(routes.customer(id))`. Never hand-write paths, except tabs: `router.push('/products')`, `router.push('/customers')`.
- `@/theme`: `colors`, `spacing`, `radius`, `fontSize`, `minTouch`.

## Golden examples to copy
| Pattern | File |
|---|---|
| Finished screen (hook + list + search + navigation + i18n) | `apps/mobile/src/screens/customers/CustomerListScreen.tsx` |
| Kit components | `apps/mobile/src/components/ui/{Screen,Button,MoneyText,ListRow}.tsx` |
| Toast | `apps/mobile/src/components/ui/toast.ts` (`showToast(message, tone?)`) |
Library APIs at our versions: docs/LIBRARY_NOTES.md. If an API is not in that file, do not guess: ask.

## Usability rules (apply to every screen)
1. Touch targets at least `minTouch` (56). Primary action at the bottom of the screen (thumb reach), full width.
2. Body text at least 16, amounts large and bold. Due (positive balance) in `colors.danger`, advance (negative) in `colors.success`. Always show text with color (never color alone).
3. Numbers use numeric keyboards (`decimal-pad` for money and kg/l, `number-pad` for pieces, `phone-pad` for phones).
4. Prefer taps over typing: recent customers and frequent products first, search second.
5. Every list has an empty state. Every async or write action shows a loading state and then a toast (success or the error message).
6. No fixed widths on text: Kannada strings are about 30% longer. Use `flexWrap`, `numberOfLines` with ellipsis where needed.
7. Haptic `impactAsync(Light)` on successful save.
8. Destructive actions (void, archive) need a confirm dialog.
9. Screens must work with dev fixture data now and real data later; never assume a list is non-empty.

## How to run and verify
- `npm run dev:app`, scan the QR code with Expo Go (SDK 58). If the phone cannot reach the laptop, use `npx expo start --tunnel` inside `apps/mobile` (see docs/SETUP.md 5).
- Test data before A3 lands: More > Judge panel > "Insert dev fixtures".
- `npm run verify` must print `verify: OK` before finishing. Finish: `npm run task -- done C<N> "<summary>"`.

---

## C0 Phone setup and sketches (30 min)
Install Expo Go (SDK 58) and run the app once after Phase 0. Sketch on paper: Home, Customers, Customer detail, New sale, Payment, Products, following the specs below. Photo or short description into progress/track-C.md. No commit needed except the progress file.

## C1 UI kit (75 min)
Files: `apps/mobile/src/components/ui/*.tsx`, `apps/mobile/src/components/ui/index.ts` (add exports), `apps/mobile/src/screens/dev/KitPreviewScreen.tsx`.
Keep the 4 golden components; add these (all use `StyleSheet.create` and theme tokens):
```ts
TextField(props: { label: string; value: string; onChangeText: (s: string) => void; placeholder?: string; error?: string | null;
  keyboardType?: 'default' | 'number-pad' | 'decimal-pad' | 'phone-pad'; autoFocus?: boolean; maxLength?: number; multiline?: boolean; secureTextEntry?: boolean })
AmountInput(props: { label: string; valuePaise: number | null; onChangePaise: (p: number | null) => void; error?: string | null; autoFocus?: boolean })
  // keeps its own text state; shows a "₹" prefix; parses with parseRupeesInput on every change; shows error text "Enter a valid amount" when text is non-empty but parse returns null
QtyInput(props: { label: string; qtyMilli: number | null; unit: Unit; onChangeQty: (q: number | null) => void; error?: string | null })
  // like AmountInput but with parseQtyInput(text, unit); keyboard decimal-pad if isDecimalUnit(unit) else number-pad; shows unit suffix
QtyStepper(props: { qtyMilli: number; unit: Unit; onChange: (q: number) => void; minMilli?: number })
  // [-] value [+]; step 1000 (one unit); minus disabled at minMilli (default 1000); tapping the value opens a small Modal with QtyInput for decimals
Card(props: { children: React.ReactNode; onPress?: () => void; style?: StyleProp<ViewStyle> })
Badge(props: { label: string; tone: 'neutral' | 'success' | 'warning' | 'danger' | 'info' })
Chip(props: { label: string; selected?: boolean; onPress: () => void; icon?: keyof typeof MaterialCommunityIcons.glyphMap })
Segmented<T extends string>(props: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void })
SearchBar(props: { value: string; onChangeText: (s: string) => void; placeholder?: string; autoFocus?: boolean })   // magnifier icon + clear (x) button
EmptyState(props: { icon?: keyof typeof MaterialCommunityIcons.glyphMap; title: string; message?: string; actionLabel?: string; onAction?: () => void })
ConfirmDialog(props: { visible: boolean; title: string; message: string; confirmLabel: string; cancelLabel?: string; tone?: 'primary' | 'danger'; onConfirm: () => void; onCancel: () => void })   // RN Modal, transparent backdrop
SectionHeader(props: { title: string; right?: React.ReactNode })
Fab(props: { icon: keyof typeof MaterialCommunityIcons.glyphMap; label?: string; onPress: () => void })   // absolute bottom-right, 64 tall, primary color
ErrorBanner(props: { message: string; tone?: 'warning' | 'danger' | 'info'; onPress?: () => void })
KeyValueRow(props: { label: string; value: React.ReactNode })
Avatar(props: { name: string; size?: number })   // initials (max 2 letters), background color picked from 6 theme-safe colors by name hash
SyncChip(props: { status: SyncStatus; pendingCount: number; onPress?: () => void })
  // offline: "Offline, N pending" (warning); syncing: "Syncing" (info); verified: "Synced" with check icon (success); idle: "Online" (neutral);
  // mismatch: "Check sync" (danger); error: "Sync error" (danger); unregistered: "Not connected" (neutral)
```
KitPreviewScreen: a ScrollView showing every component with sample props (route `/dev/kit`).
Done when: `/dev/kit` renders every component on the phone; verify OK.

## C2 Security, Setup, Lock (75 min)
Files: `apps/mobile/src/security/pin.ts`, `apps/mobile/src/security/biometric.ts`, `apps/mobile/src/screens/onboarding/SetupScreen.tsx`, `apps/mobile/src/screens/lock/LockScreen.tsx`.
```ts
// pin.ts  (SecureStore keys: 'ks.pin', 'ks.pin.fail')
export async function hasPin(): Promise<boolean>
export async function setPin(pin: string): Promise<void>
  // pin must match /^\d{4,6}$/ else throw Error('PIN must be 4 to 6 digits').
  // saltHex = randomHex(16); hash = pbkdf2Hex(pin, saltHex, 5000); store JSON { v: 1, len: pin.length, salt: saltHex, iter: 5000, hash }
export async function getPinLength(): Promise<number | null>
export async function verifyPin(pin: string): Promise<{ ok: boolean; attemptsLeft: number; lockedForMs: number }>
  // if locked (fail.until > Date.now()) return { ok: false, attemptsLeft: 0, lockedForMs: until - now } without checking.
  // compare pbkdf2Hex(pin, salt, iter) === hash. On success clear 'ks.pin.fail'.
  // On failure count += 1; when count >= 5 set until = now + 30_000 and count = 0. attemptsLeft = 5 - count.
export async function changePin(oldPin: string, newPin: string): Promise<boolean>   // verify old, then setPin(new)
// biometric.ts  (SecureStore key 'ks.bio')
export async function biometricAvailable(): Promise<boolean>        // hasHardwareAsync() && isEnrolledAsync()
export async function authenticateBiometric(prompt: string): Promise<boolean>   // authenticateAsync({ promptMessage: prompt, cancelLabel: 'Use PIN' }).success
export async function getBiometricEnabled(): Promise<boolean>
export async function setBiometricEnabled(on: boolean): Promise<void>
```
SetupScreen (shown by the root layout when `getSetupState().onboarded` is false), 3 steps in one screen with a step indicator:
1. Welcome: language chips (English / ಕನ್ನಡ / हिन्दी, call `setLanguage` from `@/i18n`), device name TextField (default "Counter 1"), Next.
2. Connect: server URL (default `process.env.EXPO_PUBLIC_API_URL`), shop code (default `process.env.EXPO_PUBLIC_DEFAULT_SHOP_CODE`, uppercase), join secret (secureTextEntry). Button "Connect" -> `await registerDevice({ serverUrl, shopCode, joinSecret, deviceName })`; ok -> toast "Connected to <shopName>" and next; error -> show message under the form. Secondary button "Skip, work offline" -> next.
3. PIN: enter PIN (number-pad, 4 to 6 digits, secure), confirm PIN; mismatch error; then `setPin`, `logSecurityEvent('pin_set')`; if `biometricAvailable()` show Switch "Unlock with fingerprint" -> `setBiometricEnabled`. Button "Start" -> `completeOnboarding(deviceName)`, `useAppStore.getState().unlock()`, `router.replace('/')`.
LockScreen (rendered as a full-screen overlay by the root layout when `locked`): shop name, 4-6 dots, big 3x4 keypad (1-9, fingerprint key if enabled, 0, backspace), keys at least 72 tall. When entered length equals `getPinLength()`, call `verifyPin`: ok -> `logSecurityEvent('unlock')`, `unlock()`; fail -> clear, vibrate (`Haptics.notificationAsync(Error)`), text "Wrong PIN. N tries left", `logSecurityEvent('unlock_failed')`; locked -> countdown "Try again in 27 s". On mount, if biometric enabled, prompt once automatically; success -> `logSecurityEvent('biometric_unlock')`, `unlock()`.
Done when: fresh install shows Setup; after Start the app opens; backgrounding over 60 s (A handles the timer) shows the lock; wrong PIN 5 times locks for 30 s.

## C3 Home (45 min)
File: `apps/mobile/src/screens/home/HomeScreen.tsx`.
Top: shop name (`useSettings().shopName`), `SyncChip` from `useSyncInfo()` (tap -> `routes.sync()`).
Two big buttons side by side (height 72): "New sale" (`routes.newSale()`), "Receive payment" (`routes.newPayment()`).
Today card (`useDashboard()`): Credit given, Cash sales, Collected, number of sales; below, "Total due from customers" with large MoneyText `receivablePaise`.
Banners (ErrorBanner, only if count > 0): "N conflicts need review" -> `routes.conflicts()`; "N items low on stock" -> `router.push('/products')`; "N changes waiting to sync" (info) -> `routes.sync()`.
"Quick sale" row: `useRecentCustomers(6)` as Avatar + first name chips; tap -> `routes.newSale(c.id)`; long press -> `routes.customer(c.id)`.
Done when: renders with fixtures, buttons navigate.

## C4 Customers: list, detail, form, archive (75 min)
Files: `apps/mobile/src/screens/customers/CustomerListScreen.tsx` (extend golden), `CustomerDetailScreen.tsx`, `CustomerFormScreen.tsx`, `apps/mobile/src/components/EntryRow.tsx`.
List: keep the golden behavior; add Segmented sort (Recent / Due / Name -> `sort: 'recent' | 'balance' | 'name'`), Switch "Show archived", Avatar on each row, Badge "Over limit" (warning) if `overLimit`, Badge "Conflict" (danger) if `hasOpenConflict`. Fab "Add customer" -> `routes.newCustomer()`.
Detail (`const { id } = useLocalSearchParams<{ id: string }>()`, `useCustomer(id)`; null -> EmptyState "Customer not found"):
- Header: Avatar, name, phone (masked with `maskPhone` until tapped; tapping the eye icon shows it), "Archived" badge, "Merged" badge.
- Big balance: label "Due" (danger) / "Advance" (success) / "Settled" (neutral) + MoneyText size 36.
- Action row (4 buttons with icons): Sale (`routes.newSale(id)`), Payment (`routes.newPayment(id)`), Remind (`routes.reminder(id)`), Adjust (`routes.adjust(id)`).
- Entries (`useCustomerEntries(id)`) rendered with `EntryRow`: icon by kind (sale cart, payment cash, adjustment scale-balance), `summary`, date (`formatDateTime(at)`), device name, MoneyText of `amountPaise`, status Badge for non-active (voided: "Voided" danger with strikethrough amount; superseded: "Corrected" neutral; conflict_*: "Conflict" danger). Tap -> `routes.entry(e.id)`.
- History (collapsed by default): `useAudit({ customerId: id, limit: 30 })` rows: time, summary, device.
- Header right menu (3 dots -> simple Modal list): Edit (`routes.customerEdit(id)`), Archive / Unarchive (`setCustomerArchived(id, !archived)`; on `HAS_BALANCE` show toast "Clear the balance before archiving").
Form (new when no id param, edit when `id` present): TextField name (required), phone (phone-pad; on save `normalizePhone`, if text present but invalid show "Enter a 10-digit mobile number"), AmountInput credit limit (optional), TextField note (multiline). Save button bottom: new -> `createCustomer({...})` then `router.replace(routes.customer(value.customerId))`; edit -> `updateCustomer(id, changedFieldsOnly)` then `router.back()`. Show `error.message` under the field named by `error.field`, else as toast.
Done when: create, edit, archive work (after A3); before A3 the toast shows "Not implemented yet (A3)".

## C5 New sale (90 min) - the star screen
Files: `apps/mobile/src/screens/sale/NewSaleScreen.tsx`, `apps/mobile/src/components/CustomerPicker.tsx`, `apps/mobile/src/components/SaleCartEditor.tsx`, `apps/mobile/src/components/ProductTile.tsx`.
Params: `customerId?` (`useLocalSearchParams<{ customerId?: string }>()`).
```ts
// CustomerPicker: shows the selected customer (Avatar, name, balance) with a "Change" link, or, when none:
//   SearchBar; row of recent customer chips (useRecentCustomers(6)); a "Walk-in (cash)" chip (value WALKIN_CUSTOMER_ID);
//   search results (useCustomers({ search })) when search is non-empty; "+ New customer" link -> routes.newCustomer()
type CustomerPickerProps = { value: string | null; onChange: (customerId: string | null) => void };
// SaleCartEditor: frequent products grid + product search + cart lines (also reused by CorrectEntryScreen)
type CartLine = { productId: string; name: string; unit: Unit; qtyMilli: number; unitPricePaise: number };
type SaleCartEditorProps = { lines: CartLine[]; onChange: (lines: CartLine[]) => void };
```
Layout (top to bottom): CustomerPicker; SaleCartEditor = grid of `useFrequentProducts(12)` as ProductTile (3 per row: name 2 lines, price per unit, stock in red if `isLow`), tap adds 1 unit (1000) or +1000 if already in cart; SearchBar for other products (`useProducts({ search })`, tap adds); cart list: name, QtyStepper, unit price (tap opens a Modal with AmountInput to change price for this sale only), line total (`lineTotalOf`), remove icon.
Sticky footer: Total (large MoneyText), Switch "Paid now" (hidden and forced on for walk-in), AmountInput "Paid now" (default total) when on, Save button (disabled when no customer or no lines).
Save flow:
1. `input = { customerId, lines: lines.map(l => ({ productId, qtyMilli, unitPricePaise })), note: null, paidNowPaise: paidNow ? amount : 0, paidMethod: 'cash' }`
2. `const warnings = checkSale(input)`; if any, show ConfirmDialog with the warning messages joined by newlines, confirm label "Sell anyway".
3. `const res = recordSale(input)`; ok -> haptic, `showToast(t('sale.saved', 'Saved {amount} for {name}', {...}), 'success')`, `router.back()`; error -> toast `res.error.message`.
Target: from Home, a regular customer with two frequent items is saved in 5 taps and under 10 seconds. Time it and write the result in progress/track-C.md.
Done when: works on phone after A3; before A3 the error toast appears.

## C6 Receive payment (40 min)
File: `apps/mobile/src/screens/payment/NewPaymentScreen.tsx`.
Params `customerId?`. CustomerPicker (hide the walk-in chip here: add prop `allowWalkIn?: boolean`, default true, pass false). When selected, show current balance (`useCustomer(id)`). AmountInput (autoFocus) and quick chips: "Full due" (balance, only if > 0), ₹100, ₹500, ₹1,000. Segmented method: Cash / UPI / Other. Note TextField. Save -> `recordPayment({ customerId, amountPaise, method, note })`; ok -> show any `value.warnings` messages as an info toast, else success toast "Received {amount} from {name}"; back.
Done when: payment recorded and balance updates on the customer screen.

## C7 Entry detail, void, correct (60 min)
Files: `apps/mobile/src/screens/entries/EntryDetailScreen.tsx`, `CorrectEntryScreen.tsx`.
Detail (`useEntry(id)`): kind title ("Credit sale", "Payment", "Balance adjustment"), status Badge, big amount, `formatDateTime(at)`, device name, customer name (tap -> `routes.customer(customerId)`), lines table for sales (name, `formatQty`, unit price, line total), method for payments, note, reason. "Versions" section from `history` (each with status badge). Buttons when allowed: "Correct" (`canCorrect` -> `routes.correctEntry(id)`), "Void" (`canVoid` -> dialog with required reason TextField and quick chips "Entered by mistake", "Customer returned items", "Duplicate" -> `voidEntry({ entryId: id, reason })` -> toast, back).
Correct: load `useEntry(id)`; sale -> `SaleCartEditor` prefilled from `lines`; payment -> AmountInput + method Segmented prefilled. Reason TextField required (chips "Wrong quantity", "Wrong price", "Wrong amount"). Save -> `correctEntry({ entryId: id, reason, sale: { lines: [...], note } })` or `{ ..., payment: { amountPaise, method, note } }` -> toast "Corrected" -> `router.back()`.
Done when: void and correct work and the customer's entries show the correct badges.

## C8 Balance adjustment (30 min)
File: `apps/mobile/src/screens/adjust/AdjustBalanceScreen.tsx`.
Params `customerId`. Show current balance. Segmented: "Set balance to" / "Add or reduce". Set mode: AmountInput (0 allowed: if parse gives null for "0", treat "0" as 0) + Switch "This is an advance (customer paid extra)" which makes the target negative. Add mode: Segmented +/- and AmountInput. Reason chips: "Matched with paper book", "Opening balance", "Discount given", "Other" (Other shows a TextField). Preview line: "₹800.00 -> ₹1,000.00 (+₹200.00)". Save -> `adjustBalance({ customerId, targetBalancePaise, reason })`; target equal to current -> disable Save with hint "No change".
Done when: adjustment recorded.

## C9 Products, stock (75 min)
Files: `apps/mobile/src/screens/products/ProductListScreen.tsx`, `ProductDetailScreen.tsx`, `ProductFormScreen.tsx`, `StockAdjustScreen.tsx`.
List: SearchBar, Chip "Low stock only", rows: name, price per unit (`formatPaise(price)` + " / " + unit), stock (`formatQty(stockMilli, unit)`), Badge "Low" (warning) if `isLow`, Badge "Oversold" (danger) if `isNegative`. Fab "Add product" -> `routes.newProduct()`.
Detail (`useProduct(id)`, `useStockMoves(id)`): big stock (danger if negative), price, low-stock level, category; buttons "Add stock", "Count stock", "Edit" (`routes.productEdit(id)`), "Archive" (`updateProduct(id, { archived: true })`, confirm). Moves list: kind icon, `deltaMilli` with sign (+ green, - red) via `formatQty`, time, device, note; inactive moves (from voided sales) greyed with "Voided".
Form: name, unit chips (pcs, kg, g, l, ml, pack, dozen), price per unit (AmountInput), low-stock level (QtyInput), category chips (Grains, Pulses, Oil, Essentials, Spices, Dairy, Snacks, Household, Personal care, Vegetables, Other), opening stock (QtyInput, create only). Save -> `createProduct` / `updateProduct` (changed fields only).
StockAdjust (`routes.stock(productId)`): Segmented "Add stock" (mode delta, positive, reason restock) / "Set counted stock" (mode count, reason count) / "Remove" (mode delta, negative value, reason chips damage/return/other). QtyInput, note, preview "12 kg -> 22 kg". Save -> `adjustStock({ productId, mode, valueMilli, reason, note })`.
Done when: restock and count change stock on the phone (after A3).

## C10 More menu and polish (60 min)
Files: `apps/mobile/src/screens/more/MoreScreen.tsx`, any C-owned file for fixes.
More: ListRows with icons: Reminders (`routes.reminders()`), Summaries (`routes.summaries()`), Conflicts (`routes.conflicts()`, Badge with `useConflicts('open').length`), Sync status (`routes.sync()`), Judge panel (`routes.judge()`), Settings (`routes.settings()`), UI kit (`/dev/kit`, small, at the bottom).
Polish checklist (tick each in progress/track-C.md): every list has an empty state; every write shows loading + toast; Kannada language on (Settings) does not overflow or cut off any button on Home, New sale, Customer detail; all icons have `accessibilityLabel`; keyboard never hides the Save button (use KeyboardAvoidingView or footer outside ScrollView); back works from every screen; sale timed under 10 s.
Done when: checklist complete.
