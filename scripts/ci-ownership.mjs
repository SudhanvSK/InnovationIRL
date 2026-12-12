// CI check (plan.md 9.3 guard 2): every non-merge commit in the push must follow the message and ownership rules.
// Env: BEFORE, AFTER (set by .github/workflows/ci.yml), GITHUB_REF (set by GitHub Actions; locally the current branch).
// Pushes to main check every new commit. Pushes to other branches skip commits that are already on origin/main:
// a track branch that merged main (npm run task -- sync) must not be blamed for main's own history.
import { execFileSync } from 'node:child_process';
import { checkCommit } from './lib/rules.mjs';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const ZERO = /^0+$/;

const after = process.env.AFTER || 'HEAD';
let before = process.env.BEFORE || '';
const ref = process.env.GITHUB_REF || `refs/heads/${git('branch', '--show-current')}`;
const toMain = ref === 'refs/heads/main';

function gitOk(...args) {
  try {
    execFileSync('git', args, { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

if (!before || ZERO.test(before) || !gitOk('merge-base', '--is-ancestor', before, after)) {
  // New branch, or the branch was rolled back: check what is not on main yet.
  before = 'origin/main';
}

const range = `${before}..${after}`;
const skipMain = !toMain && gitOk('rev-parse', '--verify', '--quiet', 'origin/main^{commit}');
const revArgs = ['rev-list', '--no-merges', range, ...(skipMain ? ['^origin/main'] : [])];
const shas = git(...revArgs).split(/\r?\n/).filter(Boolean);
console.log(`ci-ownership: checking ${shas.length} commit(s) in ${range}${skipMain ? ' not on origin/main' : ''} (${ref})`);

let failed = false;
for (const sha of shas) {
  const message = git('log', '-1', '--format=%B', sha);
  const files = git('diff-tree', '--no-commit-id', '--name-only', '-r', '--root', sha).split(/\r?\n/).filter(Boolean);
  const errors = checkCommit(message, files);
  if (errors.length > 0) {
    failed = true;
    console.error(`\n${sha.slice(0, 9)} ${message.split('\n')[0]}`);
    for (const e of errors) console.error(`  - ${e}`);
  }
}

if (failed) {
  console.error('\nci-ownership: FAILED');
  process.exit(1);
}
console.log('ci-ownership: OK');
