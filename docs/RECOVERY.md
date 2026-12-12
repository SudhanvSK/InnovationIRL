# Recovery: when an agent goes wrong or the quota runs out

Rule of thumb: **stop, look, then undo the smallest thing that fixes it.** Never let an agent "fix" its own mess in a loop.
Commands below run in `<drive>:\hackignite` (PowerShell or Git Bash). Commands marked **human only** are never run by an agent.

## 1. Warning signs
**The agent is going wrong when it:**
- edits a file the task does not list, or any file outside your track (the commit hook rejects it, or `npm run task -- status` lists "files outside ownership");
- wants to install, upgrade or remove a package, or edits a `package.json` or the lockfile;
- changes a contract: core types, the database schema, a function signature, a route, an i18n key used elsewhere;
- imports something that is not in your brief or docs/LIBRARY_NOTES.md (an invented API), or a forbidden library;
- hits the same error three times, undoes its own change, or rewrites a working file from scratch;
- says "done" while `npm run verify` or the task's "Done when" check fails;
- produces a huge diff for a small task (`git diff --stat` shows hundreds of lines or deleted files).

**The quota or the context is running out when:**
- you see "rate limit", "429", "quota exceeded", "usage limit reached", or the tool silently switches to a smaller model;
- answers get short, slow, or ignore instructions it followed before;
- a file is written only halfway (ends in the middle of a function);
- the session is very long. Start a fresh session per task.

## 2. Stop first
1. Press Stop (Antigravity, Cline) or Esc (Claude Code). Do not type "fix it".
2. If the agent still responds and the quota is low, send exactly:
```
Stop coding now. Write the handoff note for <TASKID> in progress/track-<X>.md
exactly as AGENTS.md section 8 describes (done / not done / next step / verify / gotchas).
Do not change any other file.
```
3. If it does not respond, write the handoff note yourself with the same headings.

## 3. Look at what changed
```
npm run task -- status        # branch, track, last good tag, changed files, files outside ownership
git status                    # changed, staged and new files
git diff --stat               # how much changed per file
git diff -- <file>            # the actual change in one file
git log --oneline -10         # recent commits on this branch
```
Decide per file: keep it, undo it, or roll the whole branch back (section 4).

## 4. Undo, from smallest to biggest
| Situation | Command | Notes |
|---|---|---|
| One file changed badly, not committed | `git restore <file>` | Back to the last commit. |
| A file was staged by mistake | `git restore --staged <file>` | Keeps your edits, just unstages. |
| A file was deleted by the agent | `git restore <file>` | |
| The agent created junk files | `git clean -n` to preview, then delete those files by hand | Ignored files such as `.env` are never touched by `git clean` without `-x`; still, preview first. |
| Park all uncommitted changes, keep them recoverable | `git stash push -u -m "bad agent <time>"` | Get them back: `git stash list`, then `git stash apply stash@{0}`. |
| Last commit is bad and **not pushed** (human only) | `git reset --soft HEAD~1` | Keeps the changes as uncommitted files so you can fix and re-commit. |
| A bad commit is already pushed to your track branch | `git revert --no-commit <sha>` then `npm run task -- done <TASKID> "revert <what>"` | No force push needed. |
| Everything since a good point is bad | `npm run task -- rollback` (lists your `good/<track>/*` tags), then `npm run task -- rollback good/<x>/<ID>` | Stashes uncommitted work first, resets your track branch to the tag and pushes it safely (`--force-with-lease`, done by the script only). On `main` it makes a revert commit instead. |
After any undo: `npm run verify` must print `verify: OK`, then mark the task in your progress file (`todo` again if it was rolled back) and write one line about what happened.
If Track A already merged the bad commits into `main`, tell Track A: your rollback does not remove them from `main` (see section 8).

## 5. Restart a fresh agent on the same task
Always a **new** session (old context is part of the problem). Paste one of these.

**Continue a half-done task:**
```
You are the Track <X> agent for the KhataSetu repo (<drive>:\hackignite, branch track/<x>).
A previous session stopped in the middle of task <TASKID>. Do not redo finished work.
1. Read AGENTS.md, then task <TASKID> in docs/tracks/track-<X>.md, then the latest
   handoff note in progress/track-<X>.md.
2. Run `npm run task -- status` and `git diff --stat`. Tell me in 3 lines what is
   already done for <TASKID>, what is missing, and which files you will touch.
3. Wait for my OK. Then continue from the handoff note's "Next step". Touch only the
   files <TASKID> lists.
4. Finish with `npm run verify`, then `npm run task -- done <TASKID> "<summary>"`,
   then update progress/track-<X>.md (status + handoff note). Keep answers short.
```

**Start a task again after a rollback:**
```
You are the Track <X> agent for the KhataSetu repo (<drive>:\hackignite, branch track/<x>).
The previous attempt at task <TASKID> was rolled back to tag <good/x/ID>. Start <TASKID>
from the beginning. Read AGENTS.md, then task <TASKID> in docs/tracks/track-<X>.md,
then progress/track-<X>.md (read "Questions" and the last handoff note: they say what
went wrong; do not repeat it). Restate the files and the Done-when check, wait for my
OK, then work in small steps. Touch only the files <TASKID> lists. Finish with
`npm run verify` and `npm run task -- done <TASKID> "<summary>"`, then update
progress/track-<X>.md. Keep answers short.
```

**Switching tools because the quota ran out:** handoff note first (section 2), then open the next tool in the backup chain (docs/SETUP.md section 8) on `<drive>:\hackignite`, check it reads the rules (ask "What does rule 4 of AGENTS.md say?"), then paste the "continue" message.
Track A (Claude Pro): when a 5-hour window ends early, follow plan.md section 13 for spending a reset; meanwhile run AQ tasks with the backup chain.

## 6. APK problems (release build)
**6.1 The APK crashes on start but Expo Go works.** Get the error: connect USB, `adb logcat -c`, open the app, then `adb logcat -d *:E > crash.txt` and search `crash.txt` for `FATAL EXCEPTION` or `ReactNativeJS`.
- **R8 / minify** (class not found, `NoSuchMethodError`, crash before any JS runs): in `apps/mobile/app.json`, in the `expo-build-properties` plugin, set `"android": { "enableMinifyInReleaseBuilds": false, ... }` keeping the existing keys. Rebuild. (Track A edits app.json.)
- **SQLCipher** (errors mentioning sqlite, sqlcipher, `net.zetetic`, or "file is not a database"): first check that `PRAGMA key` is the first statement after opening the database (A5). If it still fails, remove `"useSQLCipher": true` from the `expo-sqlite` plugin options (keep the plugin), rebuild, and say honestly in the demo that encryption at rest is off in this build; the Privacy screen then shows "Encryption: not active".
- **JS error** (a JavaScript stack trace in the log): fix the code like any bug, rebuild.
**6.2 The EAS build fails.** Open the build log link and find the failing phase.
- "projectId" missing: `npx eas-cli@28.3.0 init` in `apps/mobile` with the team Expo account (Track A), commit app.json.
- Metro cannot resolve `@khata/core`: metro.config.js fallback with `watchFolders` and `resolver.nodeModulesPaths` (track-A A0.5 step 5).
- `npm ci` fails because the lockfile is out of date: only Track A runs `npm install` at the root and commits the lockfile.
- Gradle out of memory or a network timeout: retry once.
**6.3 EAS queue too slow (more than 40 minutes), human only, Track A laptop.** Local build: install JDK 17 (`winget install EclipseAdoptium.Temurin.17.JDK`, set `JAVA_HOME` to it) and Android Studio (for the Android SDK), then in `apps/mobile`: `npx expo prebuild -p android`, `cd android`, `.\gradlew assembleRelease`. The APK is in `android\app\build\outputs\apk\release\`. The generated `android/` folder is gitignored: never commit it.
**6.4 "App not installed" when updating.** EAS and local builds are signed differently. Sync first (pending changes would be lost), then uninstall the old app and install the new one.
**6.5 The APK cannot reach the server.** Open `<server URL>/health` in the phone browser. Check Settings > Server URL (https for Railway). For a LAN `http://` URL the red "Not encrypted (LAN)" badge is expected; if requests still fail, `usesCleartextTraffic` is missing from the build properties.

## 7. Server, sync and data problems
- **Railway down or sleeping:** open `/health` once to wake it; if it stays down, switch to the fallback in docs/deploy/FALLBACK.md (laptop + `cloudflared tunnel --url http://localhost:8787`, or phone hotspot LAN) and change the Server URL in the app.
- **Never delete the Railway volume or the server database during the event.** A new database gets a new `serverEpoch`; every phone then refuses to sync until it is reset (Judge panel > Reset device) and registered again, and unsynced changes on those phones are lost.
- **Phone and server checksums differ:** Judge panel > Integrity check. If it reports mismatches, press Rebuild, then sync again. If the checksums still differ, write a bug for Track A with both checksum values, the op counts and what happened just before.
- **A phone shows "Not connected" or 401:** the device token is missing or revoked: register again from Settings with the shop code and join secret.

## 8. Integration went wrong on main (Track A only)
- Merge not pushed yet: `git merge --abort` (during the merge) or `git reset --hard HEAD~1` right after it (human only), then tell the track what failed in their progress file.
- Merge already pushed: `git revert -m 1 --no-commit <merge sha>`, then `git commit -m "I<n>: revert merge of track/<x>"`, push, and announce "merge main now".
- Need the last integration exactly: `git checkout -b hotfix int/I<n>` to inspect; fix forward on `main` with `HOTFIX:` commits.

## 9. Known-good points
| Tag | Made by | Meaning |
|---|---|---|
| `good/<track>/<TASKID>` | `npm run task -- done` | That task passed verify and was pushed. |
| `int/I<n>` | Track A | Integration n passed its end-to-end check. |
| `release` | Track A at I6 | The submitted version. |
List tags: `git tag -l "good/c/*" --sort=-creatordate`. See what a tag contains: `git show --stat <tag>`.
