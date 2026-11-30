import { defineConfig } from '@vscode/test-cli';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// The test host starts in a real zero-folder workspace. Tests add the real repositories below to
// exercise VS Code's 0 -> multi-root transition.
const fixtureRoot = mkdtempSync(join(tmpdir(), 'grbe-integration-'));
const workspaceFile = join(fixtureRoot, 'integration.code-workspace');
writeFileSync(workspaceFile, JSON.stringify({ folders: [] }), 'utf8');
for (const [name, branch] of [['repo-a', 'main'], ['repo-b', 'feature/integration']]) {
  const repo = join(fixtureRoot, name);
  mkdirSync(repo);
  const git = (...args) => execFileSync(
    'git',
    ['-c', 'user.name=Integration Test', '-c', 'user.email=integration@example.invalid', '-c', 'commit.gpgsign=false', ...args],
    { cwd: repo, encoding: 'utf8', windowsHide: true },
  );
  git('init', '-b', branch);
  writeFileSync(join(repo, 'README.md'), `# ${branch}\n`, 'utf8');
  git('add', 'README.md');
  git('commit', '-m', 'Initial commit');
}
const rootGit = (...args) => execFileSync(
  'git',
  ['-c', 'user.name=Integration Test', '-c', 'user.email=integration@example.invalid', '-c', 'commit.gpgsign=false', ...args],
  { cwd: fixtureRoot, encoding: 'utf8', windowsHide: true },
);
rootGit('init', '-b', 'main');
writeFileSync(join(fixtureRoot, 'README.md'), '# Integration fixture\n', 'utf8');
rootGit('add', 'README.md');
rootGit('commit', '-m', 'Initial commit');
// The test host has exited by now, so the (Windows-locked) workspace folder itself can be removed.
process.on('exit', () => {
  try {
    rmSync(fixtureRoot, { recursive: true, force: true });
  } catch {
    // Best effort: an OS temp-folder leftover must not turn a passing run into a failure.
  }
});

export default defineConfig({
  label: 'integration',
  files: 'out-test/**/*.integration.test.js',
  workspaceFolder: workspaceFile,
  mocha: {
    ui: 'tdd',
    timeout: 60_000,
  },
  env: {
    GRBE_TEST_FIXTURE_ROOT: fixtureRoot,
    GRBE_INTEGRATION_TEST: '1',
  },
  launchArgs: [
    '--new-window',
    `--user-data-dir=${join(fixtureRoot, 'user-data')}`,
    '--skip-add-to-recently-opened',
    '--disable-extensions',
    '--skip-welcome',
    '--skip-release-notes',
  ],
});
