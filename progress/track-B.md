# Progress: Track B (backend, console, deployment, sync screens)

Status values: `todo`, `doing`, `done`, `blocked`. Only Track B edits this file.
Set a row to `doing` when you start it and `done` when `npm run task -- done <ID>` succeeded. Write a handoff note at the end of every task.

| ID | Task | Depends on | Status | Notes |
|---|---|---|---|---|
| B0 | Accounts and tools (Railway, Expo, cloudflared) | - | todo | |
| B1 | Config, redacting logger, error middleware, request IDs | P0 | todo | |
| B8 | EAS smoke build (about 5:45 PM) | P0 | todo | |
| B2 | Device registration, shop admin CLI, rate limit | B1 | todo | |
| B3 | Deploy to Railway, docs/deploy/RAILWAY.md | B2 | todo | |
| B4 | Event bus, SSE, console login, console page v1 | B1 | todo | |
| B5 | GET /v1/state/summary | A2 | todo | |
| B8 | EAS real build (after I2, about 11:30 PM) | I2 | todo | |
| B6 | Console v2: devices, counters, checksum, conflicts, masking | B4, B5 | todo | |
| B10 | App: Sync screen | P0 | todo | |
| B9 | App: Judge panel | P0, A5 | todo | |
| B11 | App: Conflict inbox + detail | P0 | todo | |
| B7 | Admin revoke + POST /v1/dev/simulate | A2 | todo | |
| B15 | App: Receive payment (was C6) | P0 | todo | moved from Track C on 12 Dec; spec in docs/tracks/track-B.md |
| B16 | App: Balance adjustment (was C8) | P0 | todo | moved from Track C on 12 Dec |
| B17 | App: Products, detail, form, stock adjust (was C9) | P0 | todo | moved from Track C on 12 Dec |
| B12 | Console "Run scenarios" button | A6, D11 | todo | |
| B13 | Fallbacks (tunnel, LAN), keep-warm, DEMO seeding | D10 | todo | |
| B14 | Hardening: body limit, headers, push rate limit | B1 | todo | |
| B8 | EAS final build (about 9:00 AM) | I5 | todo | |

## Links (no secrets here)
| What | Value |
|---|---|
| Railway URL | |
| Console URL | |
| APK smoke build | |
| APK real build | |
| APK final build | |
| EAS queue time observed | |

## Questions
(none yet)

## Handoff notes
(newest first)
