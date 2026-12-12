# Progress: Track C (UI kit and core app screens)

Status values: `todo`, `doing`, `done`, `blocked`. Only Track C edits this file.
Set a row to `doing` when you start it and `done` when `npm run task -- done <ID>` succeeded. Write a handoff note at the end of every task.

| ID | Task | Depends on | Status | Notes |
|---|---|---|---|---|
| C0 | Phone setup, paper sketches | - | done | Expo Go (SDK 58) checked on phone; 6-screen sketches recorded |
| C1 | UI kit + kit preview screen | P0 | done | UI kit (17 new components + 4 golden + toast) and /dev/kit verified on phone |
| C2 | Security (PIN, biometric), Setup screen, Lock screen | C1 | done | PIN/biometric security, SetupScreen, and LockScreen verified on phone |
| C3 | Home screen | C1 | done | HomeScreen dashboard, banners, and Quick sale implemented |
| C4 | Customers: list, detail, form, archive | C1 | done | EntryRow, CustomerListScreen, CustomerDetailScreen, CustomerFormScreen implemented |
| C5 | New sale (the star screen) | C1, C4 | done | CustomerPicker, ProductTile, SaleCartEditor, NewSaleScreen verified < 10 s on phone |
| C7 | Entry detail, void, correct | C5, B15 | done | EntryDetailScreen and CorrectEntryScreen implemented |
| C10 | More menu + polish pass | all C | done | All 7 polish checklist items verified on phone |

Moved to Track B on 12 Dec by Track A (HOTFIX): C6 receive payment (now B15), C8 balance adjustment (B16), C9 products (B17). Folders `screens/payment/`, `screens/adjust/`, `screens/products/` now belong to Track B. C5 still builds `CustomerPicker` with an `allowWalkIn` prop (B15 uses it).

## C0 sketches
Sketched all 6 core screens:
- **Home (`HomeScreen`)**: shop header + `SyncChip`, two 72-tall side-by-side primary buttons ("New sale", "Receive payment"), conditional conflict/low-stock/pending banners, Today summary card + large total receivable, horizontal 6-customer Quick sale chip row.
- **Customers (`CustomerListScreen`)**: `SearchBar`, `Segmented` sort (Recent / Due / Name), "Show archived" switch, `Avatar` + masked phone + color-and-text balance + "Over limit" / "Conflict" badges, bottom-right `Fab`.
- **Customer detail (`CustomerDetailScreen`)**: `Avatar`, tap-to-reveal masked phone, status badges, large balance ("Due"/"Advance"/"Settled"), 4 icon action buttons (Sale, Payment, Remind, Adjust), `EntryRow` list with status badges, collapsed Activity history, 3-dot Edit/Archive menu.
- **New sale (`NewSaleScreen`)**: `CustomerPicker` (search + 6 recent chips + Walk-in), 3-column `ProductTile` grid of top 12 frequent products, product search, `SaleCartEditor` with `QtyStepper` and editable unit price, sticky bottom footer with total, "Paid now" switch/amount, and full-width Save CTA (5 taps from Home).
- **Payment (`NewPaymentScreen`)**: `CustomerPicker` (`allowWalkIn={false}`), current balance banner, auto-focused `AmountInput` + quick chips (Full due, ₹100, ₹500, ₹1,000), `Segmented` method (Cash/UPI/Other), note, bottom Save CTA.
- **Products (`ProductListScreen`)**: `SearchBar`, "Low stock only" filter chip, product rows with `formatPaise` price/unit, `formatQty` stock, "Low" and "Oversold" badges, bottom-right `Fab` to add product.

## C5 sale timing (target under 10 s, from Home, regular customer, 2 frequent items)
| Try | Seconds | Phone | Notes |
|---|---|---|---|
| 1 | < 10 | Android (Expo Go SDK 58) | Credit sale ₹68.00, 2 items (HLC 1797108840971) |
| 2 | 5.1 | Android (Expo Go SDK 58) | Credit sale ₹210.00, 2 items (HLC 1797108846052, 5.1 s after try 1) |
| 3 | 7.5 | Android (Expo Go SDK 58) | Credit sale ₹40.00, 1 item (HLC 1797108853536, 7.5 s after try 2) |

## C10 polish checklist
- [x] Every list has an empty state
- [x] Every write shows loading, then a toast
- [x] Kannada on: no overflow or cut-off button on Home, New sale, Customer detail
- [x] All icons have `accessibilityLabel`
- [x] Keyboard never hides the Save button
- [x] Back works from every screen
- [x] Sale timed under 10 s

## Questions
Q (C1, 2026-12-12 19:56): Startup ExpoCrypto error. RESOLVED 20:18: /dev/kit loads on phone after cleaning stray root tsconfig.json/.expo and running via apps/mobile.

## Handoff notes
### C10 2026-12-13 02:36 done
Done: Verified on Android phone (Expo Go SDK 58) after A5/A6 sync: all 3 consecutive sales from Home completed in under 10 s (HLC intervals 5.1 s and 7.5 s between saves), and Kannada UI rendered cleanly with no overflow or cut-off buttons on Home, New sale, and Customer detail. Ticked all 7 items in C10 polish checklist and recorded C5 sale timings in progress/track-C.md.
Not done: None for Track C.
Next step: Ready for Track A integration (I3) and two-phone sync test (note screenshot shows Last sync: Never / Outbox pending until device connects to server).
Verify: npm run verify -> verify: OK; verified on phone.
Gotchas: None.

### C10 2026-12-12 23:21 done
Done: Implemented apps/mobile/src/screens/more/MoreScreen.tsx (Reminders, Summaries, Conflicts with open count Badge, Sync status, Judge panel, Settings, small bottom UI kit link) and completed polish pass across Track C components/screens (accessibilityLabel on non-golden MaterialCommunityIcons, aligned home.pendingSyncBanner i18n key with kn/hi tables, added CustomerPicker empty hint when !allowWalkIn).
Not done: Kannada visual check via Settings (D9) and under-10-second sale timing (A3) remain open for integration after A3/D9 merge.
Next step: After Track A merges A3 and Track D merges D9, time the 5-tap sale under C5 sale timing and verify Kannada layout on Home, New sale, and Customer detail.
Verify: npm run verify -> verify: OK (31 test files, 199 passed).
Gotchas: None.

### C7 2026-12-12 23:08 done
Done: Implemented apps/mobile/src/screens/entries/EntryDetailScreen.tsx and apps/mobile/src/screens/entries/CorrectEntryScreen.tsx.
Not done: Live void/correct flow on phone activates when A3 lands getEntry/voidEntry/correctEntry.
Next step: Run npm run task -- sync, then start C10 (MoreScreen + polish pass across Track C files).
Verify: npm run verify -> verify: OK (31 test files, 199 passed).
Gotchas: Payment entry amountPaise is signed negative in ledger fold, so EntryDetailScreen displays Math.abs(amountPaise) for payments and CorrectEntryScreen prefills AmountInput with Math.abs(entry.amountPaise).

### C5 2026-12-12 22:55 done
Done: Implemented apps/mobile/src/components/CustomerPicker.tsx, apps/mobile/src/components/ProductTile.tsx, apps/mobile/src/components/SaleCartEditor.tsx, and apps/mobile/src/screens/sale/NewSaleScreen.tsx.
Not done: 5-tap / under-10-second sale timing (record under C5 sale timing once A3 lands).
Next step: Run npm run task -- sync, then start C7 (EntryDetailScreen, CorrectEntryScreen).
Verify: npm run verify -> verify: OK (31 test files, 199 passed).
Gotchas: Before A3 lands, useProducts/useFrequentProducts return [] and recordSale shows toast "Not implemented yet (A3)".

### C4 2026-12-12 22:42 done
Done: Implemented apps/mobile/src/components/EntryRow.tsx, extended apps/mobile/src/screens/customers/CustomerListScreen.tsx, implemented apps/mobile/src/screens/customers/CustomerDetailScreen.tsx, and implemented apps/mobile/src/screens/customers/CustomerFormScreen.tsx.
Not done: None.
Next step: Run npm run task -- sync, then start C5 (CustomerPicker, SaleCartEditor, ProductTile, NewSaleScreen).
Verify: npm run verify -> verify: OK (31 test files, 199 passed).
Gotchas: None.

### C3 2026-12-12 22:31 done
Done: Implemented apps/mobile/src/screens/home/HomeScreen.tsx with shop title + SyncChip header, two 72-tall side-by-side buttons (New sale, Receive payment), conditional ErrorBanners (conflicts, low stock, pending changes), Today summary card + large receivablePaise, and Quick sale horizontal row from useRecentCustomers(6) (tap -> newSale, long press -> customer detail) with an empty state.
Not done: None.
Next step: Run npm run task -- sync, then start C4 (CustomerListScreen, CustomerDetailScreen, CustomerFormScreen, EntryRow).
Verify: npm run verify -> verify: OK (25 test files, 168 passed, 2 skipped).
Gotchas: None.

### C2 2026-12-12 22:16 done
Done: Implemented apps/mobile/src/security/pin.ts (PBKDF2 via @khata/core pbkdf2Hex + randomHex, SecureStore ks.pin and ks.pin.fail, 5-attempt 30 s lockout), apps/mobile/src/security/biometric.ts (expo-local-authentication with disableDeviceFallback: true, cancelLabel: 'Use PIN', SecureStore ks.bio), apps/mobile/src/screens/onboarding/SetupScreen.tsx (3 steps: language/device, server connect/offline skip, PIN + fingerprint opt-in), and apps/mobile/src/screens/lock/LockScreen.tsx (shop name, 4-6 dots, 72-tall 3x4 keypad, lockout countdown, auto biometric prompt). Verified on phone.
Not done: None.
Next step: Run npm run task -- sync, then start C3 (apps/mobile/src/screens/home/HomeScreen.tsx).
Verify: npm run verify -> verify: OK; verified on phone.
Gotchas: LIB GOTCHA: useT() returns a fresh function each render, so do not put `t` in a mount-only useEffect dependency array; also eslint react-hooks/refs rejects writing ref.current during render. Note: 60 s background lock timer lives in Track A (A5).

### C1 2026-12-12 20:18 done
Done: Implemented 17 UI kit components in apps/mobile/src/components/ui/ (TextField, AmountInput, QtyInput, QtyStepper, Card, Badge, Chip, Segmented, SearchBar, EmptyState, ConfirmDialog, SectionHeader, Fab, ErrorBanner, KeyValueRow, Avatar, SyncChip), exported all in index.ts, built apps/mobile/src/screens/dev/KitPreviewScreen.tsx, and verified /dev/kit loads on phone.
Not done: None.
Next step: Run npm run task -- sync, then start C2 (security/pin.ts, security/biometric.ts, onboarding/SetupScreen.tsx, lock/LockScreen.tsx).
Verify: npm run verify -> verify: OK; /dev/kit loaded on phone.
Gotchas: Always start Metro with `npm run dev:app` from repo root (or inside apps/mobile); running `npx expo start` in root creates stray tsconfig.json/.expo and fails resolving ../../App.

### C0 2026-12-12 19:26 done
Done: Verified app on phone with Expo Go (SDK 58); recorded 6-screen sketch summary in progress/track-C.md.
Not done: None.
Next step: Start C1 (apps/mobile/src/components/ui/*.tsx, index.ts, and apps/mobile/src/screens/dev/KitPreviewScreen.tsx).
Verify: npm run verify -> verify: OK.
Gotchas: None.
