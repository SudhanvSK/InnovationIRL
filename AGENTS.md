# AGENTS.md: rules for every AI agent in this repo

This repo is KhataSetu, an offline-first credit ledger and inventory app built in 24 hours by four people (Tracks A, B, C, D). Several AI agents work at the same time on different laptops. These rules stop them from breaking each other's work. They apply to every tool: Antigravity, Claude Code, Cline, or anything else. CLAUDE.md is an identical copy of this file.

## 1. Before you do anything
Repo path on every laptop: a folder named `hackignite` at the root of a drive (`C:\hackignite` or `D:\hackignite`).
1. Read, in this order: this file, your track brief `docs/tracks/track-<X>.md`, your progress file `progress/track-<X>.md`.
2. Find your track: `git config khata.track` prints A, B, C or D. If it prints nothing, STOP and ask the human to run `git config khata.track <X>`.
3. Check the branch: `git branch --show-current` must be `track/b`, `track/c` or `track/d` (Track A works on `main`). If not, STOP and ask.
4. Run `npm run task -- sync` at the start of every task (it merges the latest `main`). If it reports a merge conflict, STOP and ask.
5. Read plan.md only at the sections your task names. plan.md is the single source of truth: if your brief and plan.md disagree, plan.md wins; write the disagreement under "Questions" in your progress file.

## 2. One task at a time
- Do only the next task whose status is `todo` in your progress file, exactly as your brief describes it. Set its status to `doing` when you start.
- Do not start a second task. Do not "improve", refactor, rename or reformat anything you were not asked to touch.
- Work in small steps and run the task's check after each one.

## 3. Files you may touch
- Only the files your task lists, inside your track's owned paths (your brief, section "Owned paths", and `ownership.json`). The commit hook and CI reject everything else.
- Never touch (Track A excepted): `packages/core/**`, `apps/mobile/src/{db,data,domain,sync,state}/**`, `apps/mobile/src/i18n/index.ts`, `apps/mobile/src/{routes,config,app-init}.ts`, `apps/mobile/app/**`, `plan.md`, `AGENTS.md`, `CLAUDE.md`, `ownership.json`, `scripts/**`, `.githooks/**`, `.github/**`, any `package.json`, `package-lock.json`, `app.json`, `eas.json`, `tsconfig*.json`, `eslint.config.mjs`, `vitest.config.ts`, other tracks' progress files.
- Never create top-level folders. Never move or delete files you do not own.

## 4. Never change the stack or the contracts
- Never add, remove or upgrade a package. Never run `npm install <pkg>`, `npx expo install <pkg>`, `npm update` or `npm audit fix`. The only install command is `npm ci`.
- Use only the libraries and APIs listed in your brief and in docs/LIBRARY_NOTES.md. If you need something that is not there, set the task to `blocked` and ask. Never invent an API, never write a copy of a library.
- Forbidden imports: react-native-paper, NativeWind, Tamagui, axios, moment, dayjs, lodash, uuid, AsyncStorage, WatermelonDB, Realm, Redux, react-hook-form, any sync service. Screens, features and components never import `expo-sqlite`, `@/db/*` or `@/sync/*` (only Track B's judge and sync screens may import `@/sync/judge`).
- Never change a database schema, a zod contract, a function signature from plan.md section 8, a route path, or an i18n key that another file uses.

## 5. Verify and commit
- Before every commit `npm run verify` must print `verify: OK`. If it fails because of your change, fix your change. If it fails in files you do not own, STOP and ask: do not touch them.
- Commit only with `npm run task -- done <TASKID> "<what you did>"`. It runs verify, stages only your track's files, commits with the task ID, tags a known-good point and pushes.
- Never use `--no-verify`, `git push --force`, `git rebase`, or `git reset` yourself, and never commit to `main` (Track A excepted). To undo, use `npm run task -- rollback` (see docs/RECOVERY.md).
- Commit messages start with the task ID, for example `C5: new sale screen with cart`.
- No AI attribution: never add `Co-Authored-By`, "Generated with ..." or any other AI attribution line to commit messages or PR text. Commit and push only with the personal GitHub account you registered with the organisers: set `git config user.name` and `git config user.email` in your clone to that account's username and email (the organisers check commit authors). Agents never change the git identity config and never use `--author`. If no identity is set, STOP and ask the human.

## 6. Secrets and privacy
- Never commit secrets: `.env` files, admin keys, shop join secrets, device tokens, AI provider keys, keystores. Only `.env.example` with placeholder values is committed.
- Never log or print customer names, phone numbers, tokens or secrets. Never put them in URLs.
- Use only synthetic data (phone numbers 9000000001 to 9000000099). Never use a real person's data.
- Never paste keys into progress files, docs, commit messages or agent chats.

## 7. When unsure: stop and ask
If the brief is unclear, an API is missing, a test fails outside your files, or you would need a file you do not own: STOP. Set the task to `blocked` in your progress file and write under "Questions":
`Q (<TASKID>, <time>): <one sentence question>. Tried: <what>. Need: <which decision>.`
Then tell the human. Do not guess and do not work around it.

## 8. Handoff note (always)
Write a handoff note in your progress file at the end of every task, and immediately whenever the human says the quota is low or the session is ending:
```
### <TASKID> <date time> <done | half done | blocked>
Done: <what works now, which files>
Not done: <what is missing>
Next step: <the exact next action: file, function, command>
Verify: <command and its result>
Gotchas: <anything surprising; start library surprises with "LIB GOTCHA:">
```
A fresh agent must be able to continue from this note alone.

## 9. Warning signs: stop when you see one
- You changed a file your task does not list, or a file outside your owned paths.
- The same error came back three times. Write a handoff note with the error and ask.
- You want to install a package, change a contract, or fix another track's code.
- You are about to rewrite a working file from scratch.

## 10. Style
- Answers to the human are short: what you did, what to check, what comes next.
- Code: TypeScript strict, small functions, copy the golden examples named in your brief. Money is integer paise, shown with `formatPaise`. Every visible app string goes through `t('key', 'English fallback')`.
- Docs, README, slides and UI text: clean, plain words and short sentences. No em dashes: use a colon, a comma or "to".
