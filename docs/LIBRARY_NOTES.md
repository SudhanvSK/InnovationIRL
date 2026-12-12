# Library notes (our pinned versions)

Every library below is **already installed**. Never install, add, remove or upgrade a package (AGENTS.md rule 4).
If you need an API that is not on this page, do not guess: set your task to `blocked` and ask Track A.
APIs were checked against the type definitions installed in `node_modules` at these versions.

| Library | Version | Who uses it |
|---|---|---|
| expo / react-native / react | 58.1.3 / 0.88.2 / 19.3.0 | C, D (screens), B (judge, sync, conflicts screens) |
| expo-router | 58.1.0 | everyone in the app (navigation only; route files are Track A's) |
| @expo/vector-icons | 15.1.1 | app |
| expo-sqlite | 58.0.19 | **Track A only** (`src/db`) |
| expo-secure-store, expo-local-authentication | 58.0.4, 58.0.3 | Track C (`src/security`), Track A |
| expo-crypto, expo-network | 58.0.9, 58.0.6 | Track A (C: crypto in `src/security` only) |
| expo-haptics, expo-clipboard | 58.0.8, 58.0.4 | app |
| zod | 4.6.7 | everywhere |
| zustand | 5.1.0 | app (`src/state`, i18n) |
| express (+ @types/express) | 5.3.0 (5.0.6) | Track B, Track A (`apps/server`) |
| node:sqlite | built into Node 22 | server, tests |
| vitest | 4.1.12 | tests |
| @noble/hashes | 1.8.2 | `@khata/core` only (use `sha256Hex`, `pbkdf2Hex` from core) |
| tsx | 4.23.15 | server and scripts |

---

## expo-router

```tsx
import { router, useLocalSearchParams, Link, Stack, Tabs } from 'expo-router';
import { routes } from '@/routes';

router.push(routes.customer(id));        // go forward
router.replace(routes.home());           // replace (no back)
router.back();                           // go back
if (router.canGoBack()) router.back();

const { id } = useLocalSearchParams<{ id: string }>();                 // app/customer/[id]/index.tsx
const { customerId } = useLocalSearchParams<{ customerId?: string }>(); // query param: /sale/new?customerId=...

<Link href={routes.summaries()}>Summaries</Link>
```
- Never hand-write paths: use `routes.*` (plan 8.9). Tabs: `'/'`, `'/customers'`, `'/products'`, `'/activity'`, `'/more'`.
- Params are always strings (or undefined). Convert numbers yourself.
- Screens never add route files. `apps/mobile/app/**` belongs to Track A and only re-exports screens.
- Headers are off (`headerShown: false`); every screen draws its own header with `<Screen title>`.

## React Native core (0.88)

```tsx
import { FlatList, TextInput, Pressable, Modal, Alert, Share, KeyboardAvoidingView, Platform, Switch, ActivityIndicator, StyleSheet } from 'react-native';

<FlatList data={items} keyExtractor={(x) => x.id} renderItem={({ item }) => <Row item={item} />}
  ListEmptyComponent={<Text>{t('x.empty', 'Nothing yet')}</Text>} keyboardShouldPersistTaps="handled" />

<TextInput value={text} onChangeText={setText} keyboardType="decimal-pad" />   // money, kg, l
<TextInput keyboardType="number-pad" />   // pieces, PIN
<TextInput keyboardType="phone-pad" />    // phone

<Pressable onPress={go} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">...</Pressable>

<Modal visible={open} transparent animationType="fade" onRequestClose={close}>...</Modal>

Alert.alert('Void this sale?', 'This cannot be undone.', [
  { text: 'Cancel', style: 'cancel' },
  { text: 'Void', style: 'destructive', onPress: doVoid },
]);

await Share.share({ message: text });     // opens the share sheet (WhatsApp, SMS, ...)

<KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>...</KeyboardAvoidingView>
```
- `StyleSheet.absoluteFillObject` **does not exist** in RN 0.88. Use `{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }`.
- Toasts: use `showToast(message, tone)` from `@/components/ui` (wraps `ToastAndroid.show`).
- Safe area: `<Screen>` already wraps `SafeAreaView` from `react-native-safe-area-context`. Do not use the RN core `SafeAreaView`.
- Colors in props typed `ColorValue` (tab bar icons) are not plain strings.

## @expo/vector-icons

```tsx
import { MaterialCommunityIcons } from '@expo/vector-icons';
<MaterialCommunityIcons name="account-plus" size={24} color={colors.primary} />
type IconName = keyof typeof MaterialCommunityIcons.glyphMap;
```
Names we use: `home`, `account-group`, `package-variant`, `history`, `dots-horizontal`, `account-plus`, `cart-plus`, `cash`, `cash-plus`, `arrow-left`, `chevron-right`, `magnify`, `close`, `plus`, `minus`, `pencil`, `delete`, `check`, `check-circle`, `alert`, `alert-circle`, `sync`, `cloud-off-outline`, `cloud-check`, `gavel`, `cog`, `palette`, `database-plus`, `fingerprint`, `backspace-outline`, `whatsapp`, `share-variant`, `content-copy`, `bell-ring`, `chart-bar`, `swap-horizontal`, `lock`.

## expo-secure-store (Track C in `src/security`, Track A)

```ts
import * as SecureStore from 'expo-secure-store';
await SecureStore.setItemAsync('ks.pin', JSON.stringify(record));
const raw = await SecureStore.getItemAsync('ks.pin');   // string | null
await SecureStore.deleteItemAsync('ks.pin');
```
- Keys must match `[A-Za-z0-9._-]+`. Ours: `ks.pin`, `ks.pin.fail`, `ks.bio` (C), `ks.dbkey`, `ks.token` (A).
- Values are strings: store JSON.

## expo-local-authentication (Track C)

```ts
import * as LocalAuthentication from 'expo-local-authentication';
const ok = (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync());
const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'Unlock KhataSetu', cancelLabel: 'Use PIN' });
if (r.success) unlock();
```
- In Expo Go the system prompt works for fingerprint. Face unlock may not be offered.

## expo-crypto (Track A; Track C only inside `src/security`)

```ts
import * as Crypto from 'expo-crypto';
const bytes = Crypto.getRandomBytes(16);   // Uint8Array, synchronous
```
- Do not call `Crypto.randomUUID()` or `crypto.randomUUID()` in the app: IDs come from `@khata/core` (`uuidv7`, `randomHex`), which `initApp()` wires to `getRandomBytes`.

## expo-network (Track A)

```ts
import * as Network from 'expo-network';
const s = await Network.getNetworkStateAsync();      // { isConnected, isInternetReachable, type }
const sub = Network.addNetworkStateListener((s) => { if (s.isConnected) scheduleSync(0); });
sub.remove();
```
- `isInternetReachable` can be `null` at first. Treat `null` as "try anyway". Keep the 30 s polling fallback.

## expo-haptics

```ts
import * as Haptics from 'expo-haptics';
void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);                 // successful save (Button does this)
void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);      // wrong PIN
```

## expo-clipboard

```ts
import * as Clipboard from 'expo-clipboard';
await Clipboard.setStringAsync(text);
```

## expo-sqlite (Track A only)

```ts
import { openDatabaseSync } from 'expo-sqlite';
const db = openDatabaseSync('khata.db');
db.execSync('PRAGMA journal_mode = WAL;');
db.runSync('INSERT INTO meta (key, value) VALUES (?, ?)', ['k', 'v']);   // { changes, lastInsertRowId }
db.getFirstSync<{ value: string }>('SELECT value FROM meta WHERE key = ?', ['k']);   // T | null
db.getAllSync<Row>('SELECT * FROM customers', []);
```
- Everyone else reads with `@/data` hooks and writes with `@/domain`. Screens importing `expo-sqlite`, `@/db/*` or `@/sync/*` fail lint.
- SQLCipher (`useSQLCipher: true`) only works in the APK; in Expo Go `PRAGMA key` is a silent no-op.

## zod 4

```ts
import { z } from 'zod';
const Form = z.object({ name: z.string().trim().min(1, 'Enter a name'), phone: z.string().nullable() });
type Form = z.infer<typeof Form>;
const r = Form.safeParse(input);
if (!r.success) showToast(z.prettifyError(r.error), 'error');
const Positive = z.number().refine((n) => n > 0, 'Must be more than 0');
```
- A schema with `.refine()` cannot be `.extend()`ed. Extend first, refine last.
- Use the contracts from `@khata/core` (`OpSchema`, `PushRequest`, ...). Never redefine them.

## zustand 5

```ts
import { create } from 'zustand';
import { useShallow } from 'zustand/react/shallow';
const useStore = create<{ n: number; inc: () => void }>((set) => ({ n: 0, inc: () => set((s) => ({ n: s.n + 1 })) }));
const n = useStore((s) => s.n);                                   // select one value
const { a, b } = useStore(useShallow((s) => ({ a: s.a, b: s.b }))); // select several without re-render loops
useStore.getState().inc();                                         // outside React
```
- Ledger data never lives in zustand: only UI and session state (`@/state/*`).

## Express 5 (Track B, Track A)

```ts
import { Router, type Request, type Response, type NextFunction } from 'express';
export function fooRouter(db: ServerDb): Router {
  const r = Router();
  r.get('/v1/foo', requireDevice(db), (req, res) => {
    const { shopId } = getAuth(res);            // set by requireDevice in res.locals.auth
    res.json({ ok: true });
  });
  r.post('/admin/x', async (req, res) => { /* thrown or rejected errors reach the error middleware in v5 */ });
  return r;
}
app.use((err: unknown, req: Request, res: Response, next: NextFunction) => { ... });   // error middleware has 4 args
```
- No bare `*` routes in Express 5 (path-to-regexp 8). A catch-all is `'/*splat'`, or use `app.use((req, res) => ...)` at the end.
- `req.query` is read-only in Express 5: copy it, do not assign to it.
- `req.body` is `undefined` without `express.json()` (mounted in `createApp`).
- SSE: `res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' }); res.flushHeaders(); res.write(`data: ${JSON.stringify(e)}\n\n`); req.on('close', unsubscribe);`
- Error bodies use `apiError(code, message)` from `@khata/core` (`{ error: { code, message } }`).

## node:sqlite (server and tests)

```ts
import { DatabaseSync } from 'node:sqlite';
const db = new DatabaseSync(':memory:');
db.prepare('INSERT INTO shops (id, code) VALUES (?, ?)').run('s1', 'DEV');   // { changes, lastInsertRowid }
db.prepare('SELECT * FROM shops WHERE code = ?').get('DEV');                 // row object | undefined
db.prepare('SELECT * FROM shops').all();
```
- On the server use `openServerDb(path)` from `apps/server/src/db/db.ts` (same `run/get/all/exec/tx` as the phone). In tests use `createTestDb()` from `@khata/core/testing` (device schema) or `openServerDb(':memory:')` (server schema).
- `changes` may be a bigint: our wrapper converts it with `Number()`.
- Node 22 prints `ExperimentalWarning: SQLite is an experimental feature`. Harmless. Server scripts pass `--disable-warning=ExperimentalWarning`.

## vitest 4

```ts
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
describe('formatPaise', () => {
  it('uses Indian grouping', () => {
    expect(formatPaise(12_345_600)).toBe('₹1,23,456.00');
  });
});
it.skipIf(rows.length === 0)('validates rows', () => { ... });
```
- Tests live next to the code (`src/**/*.test.ts`) or in `test/**/*.test.ts`. Golden example: `packages/core/src/lib/money.test.ts`.
- Run one package: `npm run test -w @khata/core` (also `@khata/reports`, `@khata/seed`, `@khata/scenarios`, `@khata/server`). The mobile app has no unit tests.

## @noble/hashes 1.x (core only)

```ts
import { sha256 } from '@noble/hashes/sha256';
import { pbkdf2 } from '@noble/hashes/pbkdf2';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils';
```
- Outside core, call `sha256Hex(text)` and `pbkdf2Hex(pin, saltHex, iterations)` from `@khata/core`.

---

## Does not exist here (never use)
- Packages: react-native-paper, NativeWind, Tamagui, axios, moment, dayjs, lodash, uuid, AsyncStorage (`@react-native-async-storage/async-storage`), WatermelonDB, Realm, Redux, react-hook-form, any sync service (Supabase sync, PowerSync, Firebase). Lint rejects them.
- `Intl.NumberFormat` / `toLocaleString` for money or dates: output differs between Hermes and Node. Use `formatPaise`, `formatPaiseShort`, `formatQty`, `formatDateTime`, `formatDay`, `dayKeyIST` from `@khata/core`.
- `crypto.randomUUID()` / `Crypto.randomUUID()` on the device: use `uuidv7` / `randomHex` from `@khata/core`.
- `Date.now()` inside `packages/core/src/fold/**`: the fold is pure.
- `StyleSheet.absoluteFillObject` (removed in RN 0.88).
- Floats for money: money is integer paise, quantities integer milli-units.

## Gotchas
(Track A collects `LIB GOTCHA:` lines from all progress files here, task AQ3.)
- npm 10.9.2 crashes building the dependency tree for vitest 4 optional peers. Only Track A changes dependencies (lockfile made with `npx npm@11 install`); everyone else runs `npm ci`, which works on npm 10.9.2.
- eslint `no-restricted-imports` patterns are gitignore-style: an excluded parent folder cannot be re-included by a `!` pattern.
- `eslint-plugin-react-hooks` wants a literal dependency array in `useMemo` / `useEffect`.
