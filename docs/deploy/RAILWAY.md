# Railway Deployment Guide

> **Secrets rule:** Never commit or paste actual `ADMIN_KEY` values, join secrets, or device tokens in Git, docs, or progress files.

## 1. Service Configuration

- **Railway Project:** `KhataSetu`
- **GitHub Repository:** `SudhanvSK/InnovationIRL`
- **Deployment Branch:** `track/b` until integration I2, then switch to `main`
- **Root / Build Context:** repository root (`/`)
- **Dockerfile Path:** `apps/server/Dockerfile`
- **Public URL:** `https://innovationirl-production.up.railway.app`
- **Live Console:** `https://innovationirl-production.up.railway.app/console`

## 2. Environment Variables

Configure these variables in the Railway service **Variables** tab:

- `RAILWAY_DOCKERFILE_PATH=apps/server/Dockerfile`
- `ADMIN_KEY=<long-random-secret>` (generate locally with `node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"`)
- `DATA_DIR=/data`
- `NODE_ENV=production`

Note: Railway injects `PORT` dynamically at runtime (`apps/server/Dockerfile` sets default `PORT=8080` and `DATA_DIR=/data`).

## 3. Persistent Volume

- Attach a Railway persistent **Volume** mounted at `/data`.
- The SQLite database is stored at `/data/khata-server.db`.

## 4. Verify Deployment

Check `/health` from PowerShell and from a phone browser on mobile data:

```powershell
curl.exe https://innovationirl-production.up.railway.app/health
```

Expected JSON response (`200 OK`):

```json
{"ok":true,"serverTime":1797094885904,"version":"0.1.0"}
```

Also verify the live console page loads:

```powershell
curl.exe -I https://innovationirl-production.up.railway.app/console
```

## 5. Create Initial Shops

Run from PowerShell using `curl.exe` (replace `<ADMIN_KEY>` and join secrets locally):

```powershell
curl.exe -X POST https://innovationirl-production.up.railway.app/admin/shops -H "x-admin-key: <ADMIN_KEY>" -H "content-type: application/json" -d "{\"code\":\"DEV\",\"name\":\"Dev Shop\",\"joinSecret\":\"<DEV_JOIN_SECRET>\"}"
curl.exe -X POST https://innovationirl-production.up.railway.app/admin/shops -H "x-admin-key: <ADMIN_KEY>" -H "content-type: application/json" -d "{\"code\":\"DEMO\",\"name\":\"Demo Shop\",\"joinSecret\":\"<DEMO_JOIN_SECRET>\"}"
```

## 6. Team Handoff

- Record the Railway URL and Console URL in `progress/track-B.md` under **Links**.
- Share `https://innovationirl-production.up.railway.app` in team chat so Track A can add it to `apps/mobile/eas.json` and `.env.example`.
- Share the `DEV` and `DEMO` join secrets only in private team chat.
