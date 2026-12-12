// Shared commit rules for the commit-msg hook (check-commit.mjs), CI (ci-ownership.mjs) and task.mjs.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { matchesAny } from './glob.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

export const MSG_RE = /^(?<id>(P0(\.\d)?|I\d|HOTFIX|[ABCD]Q?\d{1,2}[a-z]?)): .{3,}/;

// AGENTS.md rule 5: no AI attribution lines in commit messages.
const ATTRIBUTION_RE = /^\s*(co-authored-by:|.*generated (with|by) .*(claude|gemini|copilot|antigravity|cursor|chatgpt))/im;

export function loadOwnership() {
  return JSON.parse(readFileSync(join(ROOT, 'ownership.json'), 'utf8'));
}

/** Returns { id, track } or null when the message does not start with a valid task ID. */
export function parseMessage(message) {
  const firstLine = message.split(/\r?\n/)[0] ?? '';
  const m = MSG_RE.exec(firstLine);
  if (!m?.groups) return null;
  const id = m.groups.id;
  const track = /^(P0|I\d|HOTFIX)/.test(id) ? 'A' : id[0];
  return { id, track };
}

export function hasAttribution(message) {
  return ATTRIBUTION_RE.test(message);
}

/** Files the track may not commit: outside its globs, or matching `never`. */
export function offendingFiles(files, track, ownership = loadOwnership()) {
  const globs = ownership.tracks[track];
  if (!globs) return files.map((f) => ({ file: f, reason: `unknown track ${track}` }));
  const bad = [];
  for (const f of files) {
    if (matchesAny(f, ownership.never)) bad.push({ file: f, reason: 'never committed (secret or build output)' });
    else if (!matchesAny(f, globs)) bad.push({ file: f, reason: `not owned by track ${track}` });
  }
  return bad;
}

/** Full check of one commit. Returns a list of error strings (empty = OK). */
export function checkCommit(message, files, ownership = loadOwnership()) {
  const errors = [];
  const parsed = parseMessage(message);
  if (!parsed) {
    errors.push('Commit message must start with a task ID, for example "C5: new sale screen with cart" (A: also P0.1, I2, HOTFIX).');
    return errors;
  }
  if (hasAttribution(message)) {
    errors.push('Commit message contains an AI attribution line (Co-Authored-By or "Generated with"). Remove it (AGENTS.md rule 5).');
  }
  for (const { file, reason } of offendingFiles(files, parsed.track, ownership)) {
    errors.push(`${file}: ${reason}`);
  }
  return errors;
}
