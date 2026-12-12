# Setup (identical on all four laptops)

Follow the steps in order. Every laptop ends with the same path, the same Node version, the same commands and `verify: OK`.
Never commit secrets: `.env` files, admin keys, join secrets and AI keys stay on your laptop or in the team chat.

## 1. Prerequisites

| Tool | Version | Install | Check |
|---|---|---|---|
| Windows | 10 or 11 | - | - |
| Node.js | **22.x, at least 22.13.0** (not 23, not 24) | MSI from https://nodejs.org/dist/latest-v22.x/ (64-bit `.msi`) | `node -v` prints `v22.` |
| npm | 10.9.x (comes with Node 22; do not upgrade) | - | `npm -v` |
| Git for Windows | 2.45 or newer | https://git-scm.com/download/win | `git --version` |
| Editor + agent | Track A: VS Code + Claude Code. Tracks B, C, D: Google Antigravity | see section 7 | - |
| Android phone | Android 7 or newer | - | - |
| Expo Go | **SDK 58** | Play Store. If the Play Store version is not SDK 58 yet, install the SDK 58 APK from https://expo.dev/go | Expo Go > Settings shows SDK 58 |
| Expo account | free | https://expo.dev/signup, send your username to Track A | - |
| Android platform tools (adb), optional | latest | `winget install Google.PlatformTools` | `adb version` |
| Track B only: cloudflared | latest | `winget install --id Cloudflare.cloudflared` | `cloudflared --version` |
| Track B only: Railway account | - | https://railway.com (login with GitHub) | - |
| Presenting laptop only: scrcpy | latest | `winget install Genymobile.scrcpy` | `scrcpy --version` |

One-time Git settings (any terminal):
```
git config --global core.longpaths true
```

## 2. Get the repo (same path everywhere)
The repo lives in a folder named `hackignite` at the root of a drive: `C:\hackignite` or `D:\hackignite`. Short, no spaces, outside OneDrive (OneDrive sync and long paths break `node_modules`). Below, `<drive>:\hackignite` means that folder.
```
cd C:\                     # or D:\
git clone https://github.com/SudhanvSK/InnovationIRL.git hackignite
cd hackignite
git checkout track/b        # your branch: track/b, track/c or track/d. Track A stays on main.
git config khata.track B    # your letter: A, B, C or D
git config user.name "<your GitHub username>"     # the personal account you registered with the organisers
git config user.email "<that account's email>"   # the organisers check commit authors
npm ci
npm run verify
```
Set your git name and email (above) to the personal GitHub account you registered with the organisers, before the first commit. Push with that same account: if Git Credential Manager is signed in to another account, run `cmdkey /delete:LegacyGeneric:target=git:https://github.com` and push again to log in. Commits carry no AI attribution lines (no `Co-Authored-By`, no "Generated with"); turn attribution off in your agent tool if it adds them (Claude Code: `.claude/settings.local.json` with `"includeCoAuthoredBy": false` and `"attribution": { "commit": "", "pr": "" }`).
Expected: `verify: OK` at the end (1 to 2 minutes). `npm ci` also installs the commit hook: `git config core.hooksPath` must print `.githooks`.
The first `git push` opens a browser window to log in to GitHub (Git Credential Manager). Use the personal GitHub account you registered with the organisers; it must be a collaborator on the repo (accept the invite first).

## 3. Environment files
```
copy .env.example apps\server\.env
copy .env.example apps\mobile\.env
```
- `apps\server\.env`: set `ADMIN_KEY` to a long random string for your local server only:
  `node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"`
- `apps\mobile\.env`: set `EXPO_PUBLIC_API_URL` to the Railway URL from the team chat, keep `EXPO_PUBLIC_DEFAULT_SHOP_CODE=DEV`. Everything starting with `EXPO_PUBLIC_` is bundled into the app: never put a secret there.
- Shop join secrets are shared only in the team chat. Type them into the app; never write them in a file.

## 4. Run
| What | Command (from `<drive>:\hackignite`) | Expected |
|---|---|---|
| Server | `npm run dev:server` | `http://localhost:8787/health` returns `{"ok":true,...}` |
| App | `npm run dev:app` | QR code in the terminal |
| All checks | `npm run verify` | `verify: OK` |
| Scenarios | `npm run scenarios` | table of PASS/FAIL (after A6) |
| Start of a task | `npm run task -- sync` | main merged into your branch |
| Finish a task | `npm run task -- done <ID> "<summary>"` | `DONE <ID>` |
| Where am I | `npm run task -- status` | branch, track, last good tag, changed files |
| Undo to last good | `npm run task -- rollback` | see docs/RECOVERY.md |

When Windows Firewall asks about Node.js, allow it on **private** networks (otherwise the phone cannot reach the laptop).

## 5. Test on your phone
1. Phone and laptop on the same Wi-Fi: open Expo Go, scan the QR code from `npm run dev:app`.
2. If the venue Wi-Fi blocks phone-to-laptop traffic, use one of these:
   - **Tunnel:** `cd apps\mobile` then `npx expo start --tunnel` (the first time it asks to install `@expo/ngrok` globally: answer yes; this is a dev tool, not a project package).
   - **USB:** enable Developer options and USB debugging on the phone, connect the cable, `cd apps\mobile`, `npx expo start --localhost`, then press `a` (Expo forwards the port with adb).
   - **Hotspot:** connect the laptop to your phone's hotspot and scan again.
3. To use a server running on your laptop from the phone: in the app, Settings > Server URL = `http://<laptop IP>:8787` (find the IP with `ipconfig`), or run `cloudflared tunnel --url http://localhost:8787` and use the printed `https://...trycloudflare.com` URL.
4. Expo Go loads the JavaScript from your laptop, so a real offline restart needs the release APK (Track B builds it; link in progress/track-B.md). Install it by opening the link on the phone and allowing "install unknown apps" for the browser.
Checklist: app opens, tabs show, (before A3) More > Judge panel > "Insert dev fixtures" fills the Customers tab.

## 6. Daily rhythm (every track)
1. `npm run task -- sync`
2. Paste the kickoff message from your brief into a fresh agent session (or say "continue with the next todo task").
3. When the agent says it is done: look at `git status` and `git diff`, run the task's "Done when" check yourself on the phone or in the terminal.
4. `npm run task -- done <ID> "<summary>"`, then make sure the progress file has the status and a handoff note.

## 7. AI tools and how each one reads AGENTS.md
| Tool | Who | Reads rules from | How to check |
|---|---|---|---|
| Google Antigravity | B, C, D (and A as backup) | `AGENTS.md` at the workspace root (also `GEMINI.md`, `.agents/rules/`; we use only AGENTS.md) | Open the folder `<drive>:\hackignite` as the workspace, ask "What does rule 4 of AGENTS.md say?" |
| Claude Code | A (anyone as backup) | `CLAUDE.md` at the repo root (identical copy of AGENTS.md) | Run `claude` inside `<drive>:\hackignite`, ask "What does rule 4 of CLAUDE.md say?" |
| Cline (VS Code extension) | backup for anyone | `AGENTS.md` at the repo root (Cline 3 or newer) | Ask the same question in a new Cline task |

Antigravity: open `<drive>:\hackignite` as the workspace (not a parent folder). In the agent settings, choose the option that asks you before running terminal commands (no auto-run). Use the strongest model you have for code; switch to a faster one only for docs and small edits.
Claude Code install (PowerShell): `irm https://claude.ai/install.ps1 | iex` (or `npm install -g @anthropic-ai/claude-code@latest`). Start with `claude` inside `<drive>:\hackignite`; `/status` shows the account and model in use.

## 8. Backup chain (when your main AI quota runs out)
Order: (1) your main tool and model, (2) the same tool with another model, (3) Claude Code CLI or Cline pointed at a local free-model proxy (FreeLLMAPI or OmniRoute) with **your own** free provider keys (free limits are per account), (4) write the code by hand from your brief.
Keys stay on your laptop: inside the proxy, in a terminal variable, or in your user-level settings file. Never in the repo, never in progress files, never in chat with the agent.

### 8.1 Free provider keys (make 2 or 3)
- Google AI Studio (Gemini): https://aistudio.google.com/apikey
- Groq: https://console.groq.com/keys
- Cerebras: https://cloud.cerebras.ai
- OpenRouter (models ending in `:free`): https://openrouter.ai/keys
- GitHub Models: uses a GitHub token

### 8.2 Option A: FreeLLMAPI (open source, MIT, meant for personal experimentation)
- Easiest: the Windows app from the Microsoft Store; it serves on `http://127.0.0.1:31415`.
- From source (serves on `http://localhost:3001`):
```
git clone https://github.com/tashfeenahmed/freellmapi C:\tools\freellmapi
cd C:\tools\freellmapi
npm install
```
  Create `.env` with `ENCRYPTION_KEY=<any random string of 32+ characters>` (see its README), then `npm run dev`.
- Open the dashboard, page **Keys**: add your provider keys, copy your unified key (`freellmapi-...`).
- Claude Code (PowerShell, this terminal only):
```
$env:ANTHROPIC_BASE_URL = "http://127.0.0.1:31415"      # or http://localhost:3001 when run from source
$env:ANTHROPIC_AUTH_TOKEN = "<your freellmapi unified key>"
$env:CLAUDE_CODE_AUTO_MODE_SERVER = "0"
claude
```
  Shortcut from its README: `npx freellmapi setup-claude --url http://localhost:3001`.
- Cline: provider **OpenAI Compatible**, Base URL `http://localhost:3001/v1` (or `http://127.0.0.1:31415/v1`), API key = unified key, Model ID `auto`. Shortcut: `npx freellmapi setup-cline`.

### 8.3 Option B: OmniRoute (open source, MIT)
```
npm install -g omniroute
omniroute
```
- Dashboard `http://localhost:20128`: **Providers > + Add Provider** (Gemini, Groq, Cerebras, OpenRouter, ...). Skip any provider the dashboard flags as against terms of service.
- **Dashboard > API Keys**: create a key (shown once; keep it in a password manager).
- Claude Code (PowerShell, this terminal only):
```
$env:ANTHROPIC_BASE_URL = "http://localhost:20128"
$env:ANTHROPIC_AUTH_TOKEN = "<your omniroute key>"
$env:ANTHROPIC_MODEL = "<a model id shown in the OmniRoute dashboard>"
$env:CLAUDE_CODE_ENABLE_GATEWAY_MODEL_DISCOVERY = "1"
claude
```
  Shortcuts: `omniroute setup-claude` or `omniroute launch`.
- Cline: **OpenAI Compatible**, Base URL `http://localhost:20128/v1`, your OmniRoute key, a model id from the dashboard.

### 8.4 Make it permanent (optional) and switch back
Put the same variables in your **user** settings file `%USERPROFILE%\.claude\settings.json`, never in the repo:
```json
{ "env": { "ANTHROPIC_BASE_URL": "http://localhost:20128", "ANTHROPIC_AUTH_TOKEN": "<key>", "ANTHROPIC_MODEL": "<model id>" } }
```
While these are set, Claude Code uses the proxy, not your Claude subscription. To switch back, delete the `env` lines (or close the terminal if you used `$env:`), restart `claude` and check `/status`.

### 8.5 Test the proxy before relying on it
Save this as `C:\tools\body.json` (outside the repo):
```json
{ "model": "auto", "max_tokens": 20, "messages": [{ "role": "user", "content": "Say OK" }] }
```
Then (use the model id from your proxy instead of `auto` for OmniRoute):
```
curl.exe -s "$env:ANTHROPIC_BASE_URL/v1/messages" -H "content-type: application/json" -H "anthropic-version: 2023-06-01" -H "authorization: Bearer $env:ANTHROPIC_AUTH_TOKEN" -d "@C:\tools\body.json"
```
A JSON answer containing "OK" means it works.

### 8.6 Working with a weak model
- Paste the kickoff message from your brief. One task per session.
- Ask it first: "Restate the task's files and its Done-when check." Correct it before it writes code.
- Stop it as soon as it touches a file the task does not list, installs a package, or repeats the same failing fix (AGENTS.md section 9).
- Review `git diff` yourself before `npm run task -- done`.
- When it misbehaves, follow docs/RECOVERY.md.

## 9. Troubleshooting
| Problem | Fix |
|---|---|
| `npm ci` fails with EPERM or EBUSY | Stop Metro and the server (Ctrl+C), close extra terminals, retry. Add `<drive>:\hackignite` to antivirus exclusions if it repeats. |
| Path too long errors | `git config --global core.longpaths true`; enable Windows long paths (admin PowerShell): `New-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem" -Name LongPathsEnabled -Value 1 -PropertyType DWORD -Force` |
| Expo Go says the project is incompatible | Install the SDK 58 Expo Go from https://expo.dev/go |
| Phone cannot load the app | Same Wi-Fi? Firewall allowed Node on private networks? Otherwise tunnel, USB or hotspot (section 5) |
| Port 8081 or 8787 already in use | `netstat -ano \| findstr :8081`, then `taskkill /PID <pid> /F` |
| Commit rejected by the hook | Read the message: wrong task ID, wrong `khata.track`, or a file outside your track. Unstage it with `git restore --staged <file>` |
| `verify` fails in files of another track after `sync` | Do not fix their files. Write it in your progress file and tell Track A. |
| Anything else odd | docs/RECOVERY.md |
