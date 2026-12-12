// npm run task -- <done|sync|rollback|status>   (AGENTS.md rule 5, docs/RECOVERY.md)
// Commits are made as the git user.name / user.email configured on this laptop, with the message exactly as given:
// this script never adds trailers (no Co-Authored-By, no "Generated with").
import { execFileSync, spawnSync } from 'node:child_process';
import { checkCommit, loadOwnership, parseMessage } from './lib/rules.mjs';
import { matchesAny } from './lib/glob.mjs';

const isWin = process.platform === 'win32';

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8' }).trim();
}
function gitTry(...args) {
  const r = spawnSync('git', args, { encoding: 'utf8' });
  return { ok: r.status === 0, out: (r.stdout ?? '').trim(), err: (r.stderr ?? '').trim() };
}
function gitLoud(...args) {
  const r = spawnSync('git', args, { stdio: 'inherit' });
  if (r.status !== 0) fail(`git ${args.join(' ')} failed`);
}
function fail(msg) {
  console.error(`\ntask: ${msg}`);
  process.exit(1);
}
function laptopTrack() {
  const t = gitTry('config', 'khata.track').out.toUpperCase();
  if (!['A', 'B', 'C', 'D'].includes(t)) fail('This laptop has no track. Run: git config khata.track <A|B|C|D>');
  return t;
}
function branch() {
  return git('branch', '--show-current');
}
function requireIdentity() {
  const name = gitTry('config', 'user.name').out;
  const email = gitTry('config', 'user.email').out;
  if (!name || !email) {
    fail('No git identity on this laptop. Set your own (docs/SETUP.md section 2):\n  git config user.name "<your name>"\n  git config user.email "<your GitHub email>"');
  }
}
function changedFiles() {
  const out = git('ls-files', '-m', '-o', '-d', '--exclude-standard');
  return [...new Set(out.split(/\r?\n/).filter(Boolean))];
}
function goodTags(track) {
  const out = gitTry('tag', '-l', `good/${track.toLowerCase()}/*`, '--sort=-creatordate', '--format=%(refname:short)  %(creatordate:iso)').out;
  return out.split(/\r?\n/).filter(Boolean);
}

function cmdDone(id, msg) {
  if (!id || !msg) fail('usage: npm run task -- done <TASKID> "<what you did>"');
  requireIdentity();
  const track = laptopTrack();
  const message = `${id}: ${msg}`;
  const parsed = parseMessage(message);
  if (!parsed) fail(`"${id}" is not a valid task ID (examples: C5, BQ1, D10a; Track A also P0.1, I2, HOTFIX).`);
  if (parsed.track !== track) fail(`Task ${id} belongs to track ${parsed.track}, this laptop is track ${track}.`);
  const br = branch();
  if (track !== 'A' && br === 'main') fail('Never commit to main. Run: git checkout track/<your letter>');

  console.log('task: running npm run verify ...');
  const v = spawnSync('npm', ['run', 'verify'], { stdio: 'inherit', shell: isWin });
  if (v.status !== 0) fail('verify failed. Fix your change (or STOP and ask if the failure is in files you do not own).');

  const ownership = loadOwnership();
  const all = changedFiles();
  const mine = all.filter((f) => matchesAny(f, ownership.tracks[track]) && !matchesAny(f, ownership.never));
  const skipped = all.filter((f) => !mine.includes(f));
  if (skipped.length > 0) {
    console.log('task: not staged (outside your track or never committed):');
    for (const f of skipped) console.log(`  - ${f}`);
  }
  if (mine.length === 0) fail('Nothing to commit in your track.');

  const errors = checkCommit(message, mine, ownership);
  if (errors.length > 0) fail(`commit would be rejected:\n  - ${errors.join('\n  - ')}`);

  for (let i = 0; i < mine.length; i += 50) gitLoud('add', '-A', '--', ...mine.slice(i, i + 50));
  gitLoud('commit', '-m', message);

  let tag = `good/${track.toLowerCase()}/${id}`;
  for (let n = 2; gitTry('rev-parse', '-q', '--verify', `refs/tags/${tag}`).ok; n++) {
    tag = `good/${track.toLowerCase()}/${id}-${n}`;
  }
  gitLoud('tag', tag);
  gitLoud('push', '-u', 'origin', 'HEAD');
  gitLoud('push', 'origin', tag);
  console.log(`\nDONE ${id} (tag ${tag})`);
}

// Files git names (tab-indented) when it refuses to start a merge because of local changes.
function blockingFiles(gitOutput) {
  return gitOutput
    .split(/\r?\n/)
    .filter((line) => line.startsWith('\t'))
    .map((line) => line.trim())
    .filter(Boolean);
}

function cmdSync() {
  gitLoud('fetch', 'origin');
  const r = spawnSync('git', ['merge', '--no-edit', 'origin/main'], { encoding: 'utf8' });
  if (r.stdout) process.stdout.write(r.stdout);
  if (r.stderr) process.stderr.write(r.stderr);
  if (r.status === 0) {
    console.log('task: sync OK (main merged)');
    return;
  }
  if (gitTry('rev-parse', '-q', '--verify', 'MERGE_HEAD').ok) {
    const conflicts = gitTry('diff', '--name-only', '--diff-filter=U').out;
    console.error('\ntask: MERGE CONFLICT. Do not resolve it yourself. STOP and ask Track A. Files:');
    console.error(conflicts || '(none listed)');
    console.error('To cancel the merge: git merge --abort');
    process.exit(1);
  }
  // No merge started: git refused because uncommitted changes would be overwritten.
  const named = blockingFiles(`${r.stderr ?? ''}\n${r.stdout ?? ''}`);
  const files = named.length > 0 ? named : changedFiles();
  console.error('\ntask: SYNC BLOCKED: no merge was started, because these uncommitted files would be overwritten:');
  console.error(files.length > 0 ? files.map((f) => `  - ${f}`).join('\n') : '  (git named no files: run git status)');
  console.error('Commit or stash them first, then run npm run task -- sync again:');
  console.error('  commit: npm run task -- done <TASKID> "<what you did>"');
  console.error('  stash:  git stash push -u -m before-sync   (after the sync: git stash pop)');
  process.exit(1);
}

function cmdRollback(tag) {
  const track = laptopTrack();
  if (!tag) {
    const tags = goodTags(track).slice(0, 10);
    console.log(tags.length ? `Last good tags for track ${track}:\n  ${tags.join('\n  ')}` : 'No good tags yet.');
    console.log('\nRoll back with: npm run task -- rollback <tag>');
    return;
  }
  if (!gitTry('rev-parse', '-q', '--verify', `refs/tags/${tag}`).ok) fail(`Tag ${tag} not found.`);
  requireIdentity();
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const dirty = changedFiles().length > 0;
  if (dirty) gitLoud('stash', 'push', '-u', '-m', `rollback-${stamp}`);
  const br = branch();
  if (br === 'main') {
    gitLoud('revert', '--no-commit', `${tag}..HEAD`);
    gitLoud('commit', '-m', `HOTFIX: rollback to ${tag}`);
    gitLoud('push', 'origin', 'HEAD');
  } else {
    gitLoud('reset', '--hard', tag);
    // The only force push in the project: done by this script, never on main.
    gitLoud('push', '--force-with-lease', 'origin', 'HEAD');
  }
  console.log(`\ntask: rolled back to ${tag}.`);
  if (dirty) console.log(`Your uncommitted work is stashed as rollback-${stamp}. See it: git stash list. Restore: git stash apply stash@{N}`);
}

function cmdStatus() {
  const track = gitTry('config', 'khata.track').out.toUpperCase() || '(not set)';
  console.log(`branch: ${branch()}`);
  console.log(`track:  ${track}`);
  if (['A', 'B', 'C', 'D'].includes(track)) {
    console.log(`last good tag: ${goodTags(track)[0] ?? '(none)'}`);
    const ownership = loadOwnership();
    const files = changedFiles();
    console.log(`uncommitted files: ${files.length}`);
    for (const f of files) {
      const ok = matchesAny(f, ownership.tracks[track]) && !matchesAny(f, ownership.never);
      console.log(`  ${ok ? '   ' : 'OUT'} ${f}`);
    }
    if (files.some((f) => !matchesAny(f, ownership.tracks[track]))) {
      console.log('Files marked OUT are outside your track: do not commit them (git restore <file> to undo).');
    }
  }
}

const [cmd, ...args] = process.argv.slice(2);
switch (cmd) {
  case 'done':
    cmdDone(args[0], args.slice(1).join(' '));
    break;
  case 'sync':
    cmdSync();
    break;
  case 'rollback':
    cmdRollback(args[0]);
    break;
  case 'status':
    cmdStatus();
    break;
  default:
    console.log('usage: npm run task -- <done <ID> "<msg>" | sync | rollback [tag] | status>');
    process.exit(cmd ? 1 : 0);
}
