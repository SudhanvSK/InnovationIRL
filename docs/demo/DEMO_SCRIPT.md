# KhataSetu Demo Script (6 Minutes)

Target presentation length: 6 minutes (`0:00` to `6:00`), backed by a seeded `DEMO` shop (`1,976` ops across 60 days, 25 customers, 40 products, SHA-256 checksum `d13912542d600b0c`).

## Team Roles (Proposal, Track A Decides Final Assignments)

| Role | Default Owner | Responsibility on Stage |
|---|---|---|
| Narrator & Timing Lead | Track A | Speaks through all steps, calls transitions, watches the 6-minute stopwatch |
| Phone A Driver (Projector) | Track C | Mirrors Phone A via USB `scrcpy`, executes primary offline sales, replay, resolution, reminders, and integrity check |
| Phone B Driver (Hand) | Track D | Executes concurrent offline edits and sales on Counter 2, shows convergence on Phone B |
| Console & Backup Operator | Track B | Keeps the live Railway judge console (`DEMO`) visible, triggers **Run scenarios**, manages fallback tunnel/video if needed |

## Pre-Demo Checklist (Complete 10 Minutes Before Stage)

- [ ] **Phones charged:** Both Phone A and Phone B above 50% battery; battery saver **OFF**; screen timeout set to **10 minutes**.
- [ ] **Notifications clean:** Do Not Disturb **ON** on both Android phones.
- [ ] **Projection ready:** Phone A plugged in over USB and mirrored on the projector via `scrcpy --no-audio`; PINs known by drivers.
- [ ] **Network ready at start:** Airplane mode **OFF** on both phones; Wi-Fi or mobile data working.
- [ ] **Server and console open:** Railway URL (`https://innovationirl-production.up.railway.app/console`) logged in, shop `DEMO` selected, green `SSE connected` indicator visible.
- [ ] **Seeded & converged:** Both phones joined shop `DEMO` (`Counter 1` on Phone A, `Counter 2` on Phone B), synced, showing **Synced** and matching 8-char checksum `d1391254` (from full checksum `d13912542d600b0c...`).
- [ ] **Baseline values verified:** **Ramesh Kulkarni** shows due **₹800.00**, **Lakshmi Hiremath** shows due **₹2,756.50**, and **Sunflower Oil 1L** shows stock **1 pcs** (low-stock banner active).
- [ ] **Kannada font check:** Confirm Kannada script renders cleanly on Phone A (**Settings > Language > ಕನ್ನಡ**, then switch back to English before `0:00`).

---

## Step-by-Step Script (Exact Taps, Spoken Lines, and Proofs)

### 0:00 to 0:20 (20 s): Opening Pitch
- **Action:** Stand ready on Phone A **Home** screen (`Synced` chip green, `DEMO` shop open) alongside the live Console tab on laptop.
- **Say:** "Paper khatas get lost, and cloud billing apps freeze when network drops inside a shop. KhataSetu keeps every rupee, offline, and guarantees two counter phones and the server reach the exact same state down to a SHA-256 checksum."
- **Point at:** Phone A **Home** screen and the live Console checksum (`d1391254`).

### 0:20 to 1:20 (60 s): Offline Persistence & Sub-10-Second Billing
- **Action (Phone A, Track C):**
  1. Swipe down Android Quick Settings and turn **Airplane mode ON**. Point at the red/offline `SyncChip` turning **Offline**.
  2. Start stopwatch. Tap **New sale** (72 px button on **Home**).
  3. Tap **Ramesh Kulkarni** in Recent customer chips (`₹800.00` due).
  4. Tap 3 frequent product tiles in the 3-column grid (including **Sunflower Oil 1L** to drop stock to `0 pcs`), then tap **Save**. Stop stopwatch.
  5. Return to **Home** -> tap **Receive payment** -> select **Lakshmi Hiremath** (`₹2,756.50` due) -> tap **₹500** quick chip -> select **UPI** -> tap **Save**.
- **Say:** "With zero internet, the merchant completes a 3-item credit sale for Ramesh in under 10 seconds and records a ₹500 UPI payment from Lakshmi. Stock deducts in the same local SQLite transaction, and the low-stock banner updates immediately."
- **Point at:** Stopwatch time (`< 10 s`), updated balances, low-stock banner, and **Offline, pending** chip.

### 1:20 to 2:00 (40 s): Offline Cold Restart Resilience
- **Action (Phone A, Track C):**
  1. Open Android Recents and swipe KhataSetu completely closed while Airplane mode is still **ON**.
  2. Reopen KhataSetu from the Android home screen.
  3. Enter the 4-digit PIN (or fingerprint) on **LockScreen**.
  4. Navigate to **Home** -> **More > Sync status**.
- **Say:** "Even if Android kills the app completely while offline, the PIN gate protects the SQLCipher-encrypted database and every rupee is intact. On the Sync screen, you see our 3 pending operations queued with client UUIDv7 IDs and Hybrid Logical Clock timestamps."
- **Point at:** Preserved balances on **Home**, then the 3 `pending` rows in the **Outbox** list on **Sync status**.

### 2:00 to 2:40 (40 s): Reconnect Sync & Live Console Proof
- **Action (Phone A + Console, Track C & Track B):**
  1. Swipe down Quick Settings on Phone A and turn **Airplane mode OFF**.
  2. Wait 2 to 5 seconds on **Sync status** (or tap **Sync now**) as auto-sync triggers.
  3. Point to the laptop Console as live SSE events arrive.
- **Say:** "As soon as connectivity returns, KhataSetu pushes the pending batch automatically. On the live console, you see the masked operations arrive, 3 applied, zero PII in any log, and Phone A's local checksum matching the server checksum with status Synced."
- **Point at:** Console batch feed (`3 applied`), Phone A status **Synced**, and identical 8-char checksums on Phone A and Console.

### 2:40 to 3:20 (40 s): Idempotency & Lost-Ack Recovery
- **Action (Phone A, Track C):**
  1. Navigate to **More > Judge panel**.
  2. Under **3. Idempotency**, tap **Replay last batch (same packet)**.
  3. Next, under **1. Network**, tap **Drop next ack**.
  4. Return to **Home**, record one quick sale (or payment) for **Ramesh**, wait/tap **Sync now** (sync reports ack lost while Console shows the op applied), then tap **Sync now** once more on **Sync status** / **Judge panel**.
- **Say:** "To prove network crashes never double-bill a customer: replaying the exact packet returns the stored response (`replayed=true`, 0 new ops). Next, dropping an acknowledgement leaves the op pending on the phone; retrying gets `duplicate` back with the original server sequence number, so the balance counts it once."
- **Point at:** Console showing green/yellow replay/duplicate status with unchanged checksum, and the phone's Sync log showing `1 already on server`.

### 3:20 to 4:30 (70 s): Concurrent Two-Phone Conflicts & Resolution
- **Action (Phone A + Phone B, Track C & Track D):**
  1. Note **Ramesh Kulkarni**'s current synced balance shown on screen (after the `0:20` credit sale and `2:40` sale, he is no longer at `₹800.00`). On both phones go to **More > Judge panel** -> toggle **Force offline** ON (both Phone A and Phone B).
  2. **Phone A (Track C):** Go to **Customers > Ramesh Kulkarni** -> tap **Edit** -> change phone number to `9000000012` -> **Save**. Tap **Adjust** -> set target balance to **what you see on screen + ₹200** (storing a `+₹200` delta) -> reason `Counted with customer` -> **Save**. Read the seen balance and the new target balance off the screen.
  3. **Phone B (Track D):** Go to **Customers > Ramesh Kulkarni** -> tap **Edit** -> change phone number to `9000000013` -> **Save**. Tap **Sale** -> sell ₹300 of goods (`₹300.00`) to Ramesh -> **Save**.
  4. Toggle **Force offline** OFF on both phones (**Judge panel**), and tap **Sync now** on both phones.
  5. On Phone A, open **More > Conflicts** (or tap the **Home** conflict banner): inspect both conflict cards (**Phone changed on 2 counters** and **Balance set without seeing other entries** showing the concurrent `+₹300` sale kept on top of the `+₹200` delta, i.e., `screen balance + ₹500`). Read the exact balance numbers off the screen.
  6. Tap the stale adjustment card -> tap **Make it <target>** (`apply_alternative`, reading the exact amount off the screen), and tap **Keep** or **Use other value** on the phone field card. Wait/tap **Sync now** on Phone A, then **tap "Sync now" on Phone B** (otherwise Phone B only pulls updates up to 30 seconds later) -> return to **Home** after both converge.
- **Say:** "Now both counters work offline at the same time on Ramesh: Counter 1 sets his balance to what we saw on screen plus ₹200 and edits his phone number, while Counter 2 sells ₹300 more and edits his phone differently. On reconnect, neither change is overwritten: reading the screen balances, the ₹300 sale survives alongside the ₹200 adjustment, both counters surface clear review cards naming which counter changed what, and after resolving on Phone A we tap Sync now on Phone B so both phones and the server converge immediately to one checksum."
- **Point at:** Conflict cards on **Phone A**, identical resolution status on **Phone B** after tapping **Sync now**, and matching checksum on **Phone A**, **Phone B**, and **Console**.

### 4:30 to 5:10 (40 s): Oversell Integrity & Full Audit Trail
- **Action (Phone A + Phone B, Track C & Track D):**
  1. Confirm **Sunflower Oil 1L** has `1 pc` left (or `1 pc` restocked before this step if consumed earlier, otherwise note **Tea Powder 250g** or **Sunflower Oil 1L**). With both counters offline (**Force offline** ON), sell `1 pc` of **Sunflower Oil 1L** on Phone A (walk-in cash sale) and sell `1 pc` on Phone B (walk-in cash sale).
  2. Toggle **Force offline** OFF on both phones and sync.
  3. Open **Products > Sunflower Oil 1L** (red `-1 pcs` stock) and **More > Conflicts** (`Oversold Sunflower Oil 1L`).
  4. Switch to the **Activity** tab -> tap filter chips (`Sales`, `Conflicts`, `Sync`) -> tap an entry synced from Counter 2 showing `Synced from Counter 2` and before/after values.
- **Say:** "When both counters sell the last bottle of Sunflower Oil offline, stock sums to minus one instead of silently failing, and an oversell card prompts a restock check. Meanwhile, the Activity tab records every sale, payment, sync, and conflict resolution in the same transaction with before/after values and which device made it."
- **Point at:** `-1` stock badge, **Oversell** conflict card, and **Activity** detail modal showing `Synced from Counter 2` and before/after table.

### 5:10 to 5:40 (30 s): Kannada Reminders & Monthly Summaries
- **Action (Phone A, Track C):**
  1. Go to **Customers > Ramesh Kulkarni > Remind** (or **More > Reminders > Ramesh Kulkarni**).
  2. Tap the **ಕನ್ನಡ** language chip, keep **Include UPI link (demo)** ON, edit one line in the text box, and tap **Share** to open the Android share sheet with the itemized Kannada message and demo `upi://pay` link. Dismiss the share sheet.
  3. Open **More > Summaries** -> show **Today** totals matching **Home**, switch to **Monthly**, scroll the day bar chart, and tap a peak day bar.
- **Say:** "For daily collections, merchants generate itemized Kannada, Hindi, or English reminders with a demo UPI link containing only that customer's ledger, never leaking anyone else's phone number or data. Daily and monthly summaries track cash, UPI, credit, and top debtors."
- **Point at:** Kannada itemized reminder in the Android share sheet, and the interactive monthly bar chart.

### 5:40 to 6:00 (20 s): Automated Scenario Proof, Integrity Check & Closing
- **Action (Console + Phone A, Track B & Track C):**
  1. On Console (**Track B**), click **Run scenarios** -> show all **10/10 scenarios PASS** (`S01` to `S10`) streaming live via SSE.
  2. On Phone A (**More > Judge panel > 5. Integrity**, **Track C**), tap **Run integrity check** (`0 mismatches`) and briefly open **Settings > Privacy** (PIN set, SQLCipher active in APK, token in Android Keystore, HTTPS to Railway; plain http only on the LAN fallback, zero-PII server logs).
- **Say:** "Our automated scenario runner tests 10 unseen judge failure modes live against this server and passes 10 out of 10, alongside 1,000 randomized fold seeds and an on-device Integrity Check showing zero mismatches against our append-only op log. All customer data is synthetic, traffic uses HTTPS to Railway with plain http only on the LAN fallback, all security checks live under Settings > Privacy, and AI usage plus open-source credits are disclosed in our repository. Thank you."
- **Point at:** `10/10 PASS` in Console, `0 mismatches` on Phone A, and **Settings > Privacy** badges.
