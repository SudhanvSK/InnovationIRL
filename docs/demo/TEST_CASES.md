# Manual Test Cases (I4 and I5)

Run on the release APK across two phones (Phone A = Counter 1, Phone B = Counter 2) and the live web console.
Record `PASS` or `FAIL (<reason>)` in the `I4 result` and `I5 result` columns. Log any failure in the owning track's progress file as `BUG: <ID> <what happened>`.

## Offline persistence (`OF`)

| ID | Area | Steps | Expected | I4 result | I5 result | Notes |
|---|---|---|---|---|---|---|
| OF1 | Offline writes | Turn Airplane mode ON on Phone A. Create a new customer, record a credit sale with 2 items, and record a partial payment. | All 3 mutations save immediately without network. Customer balance and product stock update right away. | | | |
| OF2 | App restart offline | Keep Airplane mode ON on the APK. Swipe KhataSetu away from recent apps, reopen it, and unlock with PIN. Open More > Sync status. | All created customer, sale, payment, and stock data are intact. Sync status shows pending op count N. | | | |
| OF3 | Phone reboot offline | Keep Airplane mode ON on the APK. Reboot Phone A, reopen KhataSetu, and unlock with PIN. | All offline records, balances, stock, and pending outbox ops remain intact. | | | |
| OF4 | Offline batch sync | Record 50 entries offline on Phone A. Turn Airplane mode OFF and wait for sync (or tap Sync now). | All 50 ops apply on the server. Phone totals and op counts match the live web console. | | | |

## Sync and convergence (`SY`)

| ID | Area | Steps | Expected | I4 result | I5 result | Notes |
|---|---|---|---|---|---|---|
| SY1 | Auto sync & checksum | Turn network ON on Phone A with pending ops. Wait 10 s and check Sync status vs live console. | Auto sync runs within 10 s. Pending count drops to 0, status reads "Verified", and phone SHA-256 checksum matches console checksum. | | | |
| SY2 | Multi-device pull | Open Phone B online and let it sync (or tap Sync now). Compare customers, balances, stock, and checksum with Phone A. | Phone B pulls all updates and displays identical balances, stock, and SHA-256 checksum as Phone A. | | | |
| SY3 | Simultaneous sync | Queue offline entries on both Phone A and Phone B, reconnect both at the same time, and sync concurrently. | Both devices sync cleanly without errors and converge to the same checksum. | | | |

## Idempotency and retries (`ID`)

| ID | Area | Steps | Expected | I4 result | I5 result | Notes |
|---|---|---|---|---|---|---|
| ID1 | Replay same batch | On Phone A, open More > Judge panel and tap "Replay same batch". Watch the live web console and Phone A balances. | Console logs batch REPLAY (0 new, N duplicate). Phone A balances, stock, and checksum do not change. | | | |
| ID2 | Replay as new batch | On Phone A, open More > Judge panel and tap "Replay new batch". Watch the live console and Phone A state. | Every op in the packet returns duplicate status. No balances, stock, or checksums change. | | | |
| ID3 | Lost acknowledgement | In Judge panel tap "Drop next ack", record a new sale, and tap Sync now. After the sync error, tap Sync now again. | First sync reports lost ack error and keeps op pending. Second sync reports "1 duplicate", acks the op, and counts the sale once. | | | |
| ID4 | Mid-sync disconnect | Record several entries offline, turn network ON, trigger Sync now, and turn Airplane mode ON immediately mid-request. Reconnect and sync again. | Later sync completes cleanly with zero duplicate entries and matching checksums. | | | |

## Conflicts and ordering (`CF`)

| ID | Area | Steps | Expected | I4 result | I5 result | Notes |
|---|---|---|---|---|---|---|
| CF1 | Same customer field edit | Put A and B offline. On A change Ramesh's phone to 9000000002; on B change Ramesh's phone to 9000000003. Bring both online and sync. Resolve the conflict on A. | Both converge on one phone value and show a conflict card with both values. After resolution and sync, both phones match and conflict is resolved. | | | |
| CF2 | Different field edits | Put A and B offline. On A update customer phone; on B update the same customer's note. Bring both online and sync. | Both the new phone and the new note are kept on both devices with no conflict card raised. | | | |
| CF3 | Correct vs void | Put A and B offline. On A correct a synced sale's quantity; on B void the same sale. Bring both online and sync. Resolve on B. | Sale is voided on both (balance excludes it) and a void-vs-correct conflict card appears. After resolution and sync, conflict is resolved. | | | |
| CF4 | Last unit oversell | Pick a product with stock = 1. Put A and B offline. Sell 1 unit on A and 1 unit on B. Reconnect and sync. Restock and acknowledge. | Both sales stay active, stock becomes -1 on both phones, and an oversell card appears. Restock + acknowledge clears the conflict. | | | |
| CF5 | Duplicate payment | Put A and B offline. Record a ₹500 payment for Lakshmi on A and another ₹500 payment for Lakshmi on B. Reconnect and sync. Void the second one. | Both payments appear at first and a "Possible duplicate payment" card shows. Choosing void removes the duplicate and updates both phones. | | | |
| CF6 | Stale balance adjustment | Customer balance is ₹800 (or read screen balance B). Put A and B offline. On A adjust balance to ₹1,000 (or B + ₹200); on B record a ₹300 credit sale. Reconnect and sync, then tap "Make it ₹1,000" (or "Make it <target>"). | Both show ₹1,300 (B + ₹500) and a stale adjustment conflict card. Resolving "Make it ..." sets balance to ₹1,000 (B + ₹200) on both phones. | | | |
| CF7 | Wrong device clock | In Phone B Android settings, turn off automatic time and set clock back 1 day. Record entries on A and B, then sync. | Entries order correctly by HLC with no false conflicts. Clock offset shows as off in UI / Judge panel. | | | |
| CF8 | Duplicate customer create | Put A and B offline. Create "Ramesh K" (9000000011) + sale on A, and "Ramesh Kulkarni" (9000000011) + sale on B. Reconnect, sync, and tap Merge. | Duplicate customer conflict card appears. Merging combines both into one customer with combined balance and history on both phones. | | | |
| CF9 | Resolution replication | Resolve any open conflict on Phone A and sync Phone A and Phone B. | The conflict moves to Resolved on Phone B with the resolution device and action recorded. | | | |

## Ledger and inventory integrity (`LI`)

| ID | Area | Steps | Expected | I4 result | I5 result | Notes |
|---|---|---|---|---|---|---|
| LI1 | Void sale | Open an active credit sale and tap Void with a reason. | Customer balance and product stock restore to pre-sale values. Entry remains visible as Voided in history. | | | |
| LI2 | Correct sale | Open an active credit sale and tap Correct, change quantity or price, and save with a reason. | New corrected version is active, old entry shows "Corrected", and balance/stock match the new version. | | | |
| LI3 | Form validation | Try entering a negative amount, zero quantity, and letters in amount/qty fields across New sale and Receive payment. | Validation error messages appear and nothing is saved. | | | |
| LI4 | Archive customer guard | Try archiving a customer who still owes a balance. Then record payment to clear balance to ₹0.00 and archive again. | First attempt is blocked with a balance error. Once balance is ₹0.00, customer archives cleanly. | | | |
| LI5 | Integrity & rebuild | Open More > Judge panel. Tap "Check integrity", then tap "Rebuild from log". | Integrity check reports 0 mismatches. Rebuild produces the exact same SHA-256 checksum. | | | |

## Inventory (`IN`)

| ID | Area | Steps | Expected | I4 result | I5 result | Notes |
|---|---|---|---|---|---|---|
| IN1 | Low-stock warning | Record a sale that reduces a product's stock below its low-stock level. | Low-stock warning appears in sale flow and Home low-stock banner count updates. | | | |
| IN2 | Restock and count | Open a product detail screen > Adjust stock. Record a restock, then record a physical stock count. | Stock quantity updates accurately and both moves appear in the product's Stock moves list. | | | |
| IN3 | Threshold update | Edit a product and change its low-stock alert threshold, then save. | Low-stock badge on the product list and the Home banner update to reflect the new threshold. | | | |

## Audit trail (`AU`)

| ID | Area | Steps | Expected | I4 result | I5 result | Notes |
|---|---|---|---|---|---|---|
| AU1 | Action logging & diff | Open the Activity tab after recording sales, payments, edits, and voids. Tap an edited customer row. | Every action appears with summary, timestamp, and device. Detail modal shows action, HLC, op ID, and bold before -> after changes. | | | |
| AU2 | Remote origin label | Open the Activity tab on Phone B after syncing Phone A's mutations. | Actions created on Phone A display "Synced from Counter 1" (Phone A's device name). | | | |
| AU3 | Activity filters | Tap the Sync and Conflicts category filter chips on the Activity tab. | List filters cleanly to show sync events and conflict detection/resolution events. | | | |

## Reminders (`RM`)

| ID | Area | Steps | Expected | I4 result | I5 result | Notes |
|---|---|---|---|---|---|---|
| RM1 | Languages & UPI amount | Open More > Reminders for a customer with balance due. Toggle English, Kannada, and Hindi and enable the demo UPI link. | Message updates in each language with itemized entries, and the `am=` parameter in the UPI link equals the customer's exact balance due. | | | |
| RM2 | Edit & share | Edit a line of the reminder text in the composer and tap Share. | System share sheet opens containing the edited text. | | | |
| RM3 | Privacy isolation | Inspect generated reminders for 3 different customers who have entry notes and phone numbers saved. | Text includes only that customer's own entries and never exposes phone numbers, entry notes, or other customer names. | | | |

## Summaries (`SU`)

| ID | Area | Steps | Expected | I4 result | I5 result | Notes |
|---|---|---|---|---|---|---|
| SU1 | Daily summary | Open More > Summaries > Daily for today. Compare totals against a manual sum of today's active entries. | Credit given, cash sales, collected, cash/UPI split, net change, due at end, new customers, and top products match hand counts. | | | |
| SU2 | Monthly summary & chart | Switch to Summaries > Monthly. Tap a day bar, tap "View day", and navigate to the previous month. | Monthly totals, opening/closing dues, 31/30-day bar chart, top debtors, and month navigation all match active entries. | | | |

## Privacy and security (`PR`)

| ID | Area | Steps | Expected | I4 result | I5 result | Notes |
|---|---|---|---|---|---|---|
| PR1 | Auto-lock & PIN lockout | Send app to background for 60 s, then return. On Lock screen enter 5 wrong PINs. | App locks after 60 s in background. Five wrong PIN attempts trigger a 30 s lockout countdown. | | | |
| PR2 | Privacy indicators | Open More > Settings > Privacy on the APK. | Screen shows SQLCipher encryption active (with version), device token in secure storage, PIN set, and HTTPS status. | | | |
| PR3 | Server & console masking | Perform syncs for named customers and inspect the live web console and server logs. | Only opaque IDs and aggregate counts appear; no customer names or phone numbers are logged or streamed. | | | |
| PR4 | Device revocation | Revoke a device via server admin endpoint/console, then attempt to sync from that phone. | Server rejects the sync request and the phone surfaces a clear authorization error. | | | |

## Usability (`US`)

| ID | Area | Steps | Expected | I4 result | I5 result | Notes |
|---|---|---|---|---|---|---|
| US1 | Under-10s credit sale | Time 3 tries of recording a credit sale for a regular customer with 2 frequent products from Home > New sale. | All 3 tries complete in under 10 s. Record all 3 stopwatch times in Notes. | | | |
| US2 | Kannada UI layout | In Settings switch Language to Kannada. Open Home, New sale, and Customer detail. | All visible UI strings display in Kannada with no clipped text, overflow, or broken button layout. | | | |
