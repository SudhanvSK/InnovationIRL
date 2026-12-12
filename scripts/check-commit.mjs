// commit-msg hook: node scripts/check-commit.mjs <msgFile>  (plan.md 9.3 guard 1)
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { checkCommit, parseMessage } from './lib/rules.mjs';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();

const msgFile = process.argv[2];
if (!msgFile) {
  console.error('usage: node scripts/check-commit.mjs <msgFile>');
  process.exit(1);
}

// Merge commits (task sync, integration) are always allowed.
if (existsSync(git('rev-parse', '--git-path', 'MERGE_HEAD'))) process.exit(0);

// Drop comment lines git adds to the message template.
const message = readFileSync(msgFile, 'utf8')
  .split(/\r?\n/)
  .filter((l) => !l.startsWith('#'))
  .join('\n')
  .trim();

const parsed = parseMessage(message);
let laptopTrack = '';
try {
  laptopTrack = git('config', 'khata.track').toUpperCase();
} catch {
  laptopTrack = '';
}

const errors = [];
if (!laptopTrack) {
  errors.push('This laptop has no track. Run: git config khata.track <A|B|C|D>');
} else if (parsed && parsed.track !== laptopTrack) {
  errors.push(`Task ${parsed.id} belongs to track ${parsed.track}, but this laptop is track ${laptopTrack} (git config khata.track).`);
}

const staged = git('diff', '--cached', '--name-only').split(/\r?\n/).filter(Boolean);
errors.push(...checkCommit(message, staged));

if (errors.length > 0) {
  console.error('\nCommit rejected (AGENTS.md rules 3 and 5):');
  for (const e of errors) console.error(`  - ${e}`);
  console.error('\nUnstage a file with: git restore --staged <file>\n');
  process.exit(1);
}
