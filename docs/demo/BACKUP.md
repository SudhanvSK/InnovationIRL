# KhataSetu Demo Backup & Decision Plan

Follow this decision tree if anything fails on stage. Do not improvise CLI installs or live code edits on stage. See [`docs/deploy/FALLBACK.md`](../deploy/FALLBACK.md) and [`docs/RECOVERY.md`](../RECOVERY.md) for full commands.

## Stage Decision Matrix ("If X fails, do Y")

| If This Fails on Stage | Immediate Action (Do This Right Away) | Recovery Owner |
|---|---|---|
| **1. Railway server unreachable, slow, or asleep (`502` / timeout)** | Switch phones to **Fallback 1: Laptop + Cloudflare Quick Tunnel**. On laptop: start `npm run dev:server`, run `cloudflared tunnel --url http://localhost:8787`, copy the `https://<random>.trycloudflare.com` URL, and paste it in **Settings > Server and sync > Server URL** on both phones (mobile data or DNS `1.1.1.1` resolves `*.trycloudflare.com` fastest). | Track B |
| **2. Venue Wi-Fi blocks tunnel / client isolation / zero internet on stage** | Switch to **Fallback 2: Phone Hotspot LAN**. Turn on Hotspot on the presenting phone, connect the laptop to it, find laptop IPv4 with `ipconfig`, run `npm run dev:server` (allow Node.js on Private network in Windows Firewall), and enter `http://<laptop-ipv4>:8787` in **Settings > Server URL** (red `Not encrypted (LAN)` badge is expected over HTTP). Both fallbacks run the same deterministic `seed-ops.json` (`1,976` ops, checksum `d13912542d600b0c`). | Track B |
| **3. Second phone (Phone B) dies, disconnects, or fails to sync** | Run the conflict demo from **Phone A alone** using **More > Judge panel > 4. Other counter** (`Simulate other counter` via `POST /v1/dev/simulate`): tap **Edit phone on Counter SIM**, **Add Rs 300 sale on Counter SIM**, or **Sell 1 unit on Counter SIM**, then tap **Sync now** on Phone A to surface the exact same conflict cards and resolution flow. | Track C |
| **4. `scrcpy` projector mirror drops or freezes** | Replug USB cable and run `scrcpy --no-audio` in terminal. If USB port fails completely, hold Phone A to the laptop camera / webcam while Track B drives the live Railway Console (`DEMO`) on the projector so judges still see every live op, duplicate, conflict, and matching checksum. | Track C / B |
| **5. Release APK fails to open or crashes on SQLCipher upgrade** | On the app startup error screen, tap **Reset this device** (wipes mismatched local DB, keeps server data intact) and reconnect to shop `DEMO` (or keep a second pre-installed backup Android phone ready at `0:00`). If Metro dev mode is used instead of APK: run `npm run dev:app` + `adb reverse tcp:8081 tcp:8081` over USB. | Track A / C |
| **6. Console "Run scenarios" button stalls or fails** | Switch to a pre-opened PowerShell terminal on the laptop and run `npm run scenarios -- --url <server-url>` (using the session `$env:ADMIN_KEY`), or run `npm run scenarios` in-process (all 10 scenarios `S01` to `S10` pass in ~2 s locally). | Track D / B |
| **7. Both phones and laptop lose all connectivity on stage** | Play the **10:00 AM pre-recorded backup demo video** showing live sync, replay, two-phone conflicts, and console scenarios, then perform all **network-free live proofs directly on Phone A** (Airplane mode sale under 10 s, force-kill + PIN reopen, oversell math, **Integrity check** `0 mismatches`, Kannada reminder share sheet, Monthly bar chart, and **Activity** audit detail modal). | Track D / A |

---

## Pre-Stage Backup Recording Checklist (10:00 AM IST)

Record one clean uninterrupted backup video at **10:00 AM** after **I5** so it covers the final release APK and Railway deployment:

- [ ] Show `Phone A` (`scrcpy`), `Phone B`, and Railway Console side-by-side (`DEMO` shop synced, checksum matching).
- [ ] Record the full 6-minute script (`0:00` to `6:00`): offline write (`< 10 s`), kill app + PIN unlock, auto-sync, replay batch + drop next ack, two-phone conflict resolution, oversell `-1` + activity audit, Kannada reminder + monthly chart, and Console **Run scenarios** `10/10 PASS`.
- [ ] Keep the MP4 saved locally on the presenting laptop desktop (`KhataSetu_Backup_Demo.mp4`) AND uploaded to the submission drive link (for `README.md`).
- [ ] Verify audio volume and font readability on projector resolution before stage call.
