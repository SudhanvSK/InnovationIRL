# Fallback Hosting, Keep-Warm, and DEMO Seeding Guide

> **Secrets rule:** Never commit or paste `ADMIN_KEY`, shop join secrets, or device tokens in Git, docs, or progress files.

If the primary Railway deployment (`https://innovationirl-production.up.railway.app`) is unreachable or slow during the demo, KhataSetu supports two local fallback modes. Because the `DEMO` shop is seeded from the same deterministic `packages/seed/out/seed-ops.json` file, all three hosting options produce identical data and the same SHA-256 checksum (`d13912542d600b0c...`).

## 1. Fallback 1: Laptop + Cloudflare Quick Tunnel

Works through venue Wi-Fi client isolation because both the phone and laptop connect outbound.

1. Ensure Node 22 and `cloudflared` are on your session `PATH` (D-drive setup):
   ```powershell
   $env:Path = "D:\tools\node-v22.24.0-win-x64;D:\ks-drafts\track-B\tools\cloudflared;$env:Path"
   ```
2. Start the local server from the repo root (`D:\hackignite`):
   ```powershell
   npm run dev:server
   ```
   Confirm `curl.exe http://localhost:8787/health` returns `{"ok":true,...}`.
3. In a second PowerShell terminal, start the quick tunnel:
   ```powershell
   $env:Path = "D:\ks-drafts\track-B\tools\cloudflared;$env:Path"
   cloudflared tunnel --url http://localhost:8787
   ```
4. Copy the printed `https://<random>.trycloudflare.com` URL.
5. In the mobile app, go to **Settings > Server URL** and paste that HTTPS URL.
6. **DNS note:** Newly minted `*.trycloudflare.com` hostnames can take longer to appear on some local Wi-Fi/ISP DNS resolvers; mobile data or `1.1.1.1` resolves them within seconds.

## 2. Fallback 2: Phone Hotspot LAN

Use when external internet is unavailable or unstable on stage.

1. Turn on the mobile hotspot on the presenting phone and connect the laptop to it.
2. Find the laptop IPv4 address on the hotspot adapter:
   ```powershell
   ipconfig
   ```
3. Start the local server (`npm run dev:server`).
4. When Windows Firewall prompts for Node.js access, allow it on **private** networks so the phone can reach port `8787`.
5. In the mobile app, go to **Settings > Server URL** and enter:
   ```text
   http://<laptop-ipv4>:8787
   ```
6. **Security indicator:** Plain HTTP over LAN is unencrypted; the app displays the **"Not encrypted (LAN)"** badge for non-HTTPS URLs.

## 3. Keep-Warm (Primary Railway Hosting)

- **Console SSE heartbeat:** Keeping `https://innovationirl-production.up.railway.app/console` open in a browser maintains the `/console/events` SSE stream, which sends `: ping\n\n` every `20 s` while open.
- **External cron ping (alternative):** Configure a free cron check every `5 min` to `GET https://innovationirl-production.up.railway.app/health` (`200 OK`).

## 4. DEMO Shop Seeding (Local DB)

Create the `DEMO` shop if needed, then run the idempotent seed script from the repo root:

```powershell
npm run shop -- create DEMO "Demo Shop" <DEMO_JOIN_SECRET>
npx tsx apps/server/scripts/seedShop.ts --shop DEMO
```

- Reads `packages/seed/out/seed-ops.json` (`1976` ops).
- Ensures simulator device `dseed00001` (`Seed Generator`, `is_simulator = 1`) exists in the shop.
- Replays ops through `processOps` in chunks of `200` and prints `applied`, `duplicate`, `rejected`, `maxSeq`, and `checksum`.
- Running the command a second time reports `applied=0` (`duplicate=1976`, `rejected=0`).

## 5. Rehearsal Log

| Check / Fallback | Date & Time (IST) | Status | Observed Evidence / Notes |
|---|---|---|---|
| DEMO shop seeding run 1 (initial) | 2026-12-13 02:40 | PASS (automated CLI) | `seedShop: shop=DEMO total=1976 applied=1976 duplicate=0 rejected=0 maxSeq=1976 checksum=d13912542d600b0c` (scratch `DATA_DIR`) |
| DEMO shop seeding run 2 (idempotency) | 2026-12-13 02:40 | PASS (automated CLI) | `seedShop: shop=DEMO total=1976 applied=0 duplicate=1976 rejected=0 maxSeq=1976 checksum=d13912542d600b0c` |
| Fallback 1: `cloudflared` tunnel + local `/health` | 2026-12-13 02:42 | PASS (automated curl via 1.1.1.1) | Tunnel opened and served `{"ok":true,"version":"0.1.0"}` from local Express on `:8787`; local default DNS lagged on new `trycloudflare.com` host while `1.1.1.1` resolved immediately |
| Keep-warm: Railway `/health` | 2026-12-13 02:42 | PASS (automated curl) | `https://innovationirl-production.up.railway.app/health` returned `200 OK` (`{"ok":true,"version":"0.1.0"}`); console SSE `20 s` `: ping` active |
| Fallback 1: live phone `Settings > Server URL` + sync | Pending | NOT YET TESTED ON PHONE | Needs human rehearsal with an Android phone pasting the tunnel URL and syncing |
| Fallback 2: phone hotspot LAN + Windows Firewall | Pending | NOT YET TESTED ON PHONE | Needs human rehearsal with phone hotspot, `ipconfig`, and firewall private-network check |
