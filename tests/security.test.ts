import * as fs from 'fs';
import * as path from 'path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { validateGitRef } from '../src/git/gitExecutor';
import { buildRemoteFileUrl, parseRemoteHostInfo, validateCloneUrl } from '../src/git/remoteUrlBuilder';
import { buildGitHubCommitUrl, buildRefMap, GitService, isValidCommitHash, parseForEachRefOutput, parseGitLogOutput } from '../src/git/gitService';
import {
  isExtensionToWebviewMessage,
  isRepoSnapshotShape,
  isValidWebviewMessage,
  isWebviewToExtensionMessage,
} from '../src/types/messages';
import { buildCspHeader, getNonce } from '../src/webview/security';
import { GitShowContentProvider } from '../src/git/gitDiffProvider';

vi.mock('vscode', () => ({
  workspace: { isTrusted: true },
  Uri: { from: (value: unknown) => value, file: (fsPath: string) => ({ scheme: 'file', fsPath }) },
  commands: { executeCommand: vi.fn(async () => undefined) },
  window: { showTextDocument: vi.fn(async () => undefined) },
}));

const FS = '\x1f';
const RS = '\x1e';
const SHA_A = 'a'.repeat(40);
const SHA_B = 'b'.repeat(40);

const HOSTILE_STRINGS = [
  '<script>alert(1)</script>',
  '<img src=x onerror="globalThis.__pwned = true">',
  '$(whoami)',
  '`rm -rf /`',
  '"; DROP TABLE users; --',
  "'; exec xp_cmdshell 'dir' --",
  '${process.exit(1)}',
  '{{constructor.constructor("return process")()}}',
] as const;

describe('validateGitRef rejects hostile refs', () => {
  it.each([
    ['option injection', '--upload-pack=evil'],
    ['option injection', '--exec=/bin/sh'],
    ['config option', '-c'],
    ['force flag', '-f'],
    ['path traversal', '../../HEAD'],
    ['embedded traversal', 'refs/heads/../secret'],
    ['null byte', 'main\x00--evil'],
    ['newline', 'main\nrm -rf /'],
    ['carriage return', 'main\r'],
    ['DEL character', 'main\x7f'],
    ['refspec glob', 'refs/heads/*'],
    ['full refspec', '+refs/heads/*:refs/remotes/origin/*'],
    ['glob ?', 'feature?'],
    ['glob class', 'feat[0-9]'],
    ['reflog syntax', 'HEAD@{1}'],
    ['ancestry ~', 'main~1'],
    ['ancestry ^', 'main^'],
    ['remote path', 'origin:main'],
    ['backslash', 'feature\\evil'],
    ['empty', ''],
    ['whitespace only', '   '],
  ])('rejects %s: %j', (_label, ref) => {
    expect(() => validateGitRef(ref)).toThrow();
  });

  it('still accepts ordinary branch names', () => {
    expect(validateGitRef('feature/branch-6')).toBe('feature/branch-6');
    expect(validateGitRef('release/v1.0.0')).toBe('release/v1.0.0');
  });

  it('passes shell metacharacters through verbatim because git is spawned without a shell', () => {
    // `$(whoami)` is a legal ref name; execGit uses spawn() with an argv array, so it is never interpreted.
    expect(validateGitRef('$(whoami)')).toBe('$(whoami)');
  });
});

describe('Phase 20 file history and revision security', () => {
  it('rejects adversarial paths and colon injection before Git or diff execution', async () => {
    const runGit = vi.fn(async () => '');
    const service = new GitService(runGit);
    for (const bad of ['../secret', '/etc/passwd', 'C:\\secret', 'a:b', '-option', 'bad\u0000path', 'a/../../b']) {
      await expect(service.getFileHistory('/repo', bad)).rejects.toThrow();
      await expect(service.getLineHistory('/repo', bad, 1, 2)).rejects.toThrow();
    }
    expect(runGit).not.toHaveBeenCalled();

    const provider = new GitShowContentProvider(service);
    await expect(provider.openRevisionVsWorkingTreeDiff(
      '/repo',
      { hash: SHA_A, shortHash: 'aaaaaaa', pathAtCommit: 'src/file.ts' },
      '../outside.ts',
    )).rejects.toThrow(/inside the repository/);
  });

  it('keeps HistoryPane banner and OLER/NEWER badges out of dangerous DOM sinks', () => {
    const file = path.resolve('src/webview/ui/HistoryPane.ts');
    const source = fs.readFileSync(file, 'utf8');
    expect(source).not.toMatch(/\.(innerHTML|outerHTML)\b|insertAdjacentHTML|document\.write|eval\s*\(/);
    expect(source).toContain('file-history-banner');
    expect(source).toMatch(/OLDER|NEWER/);
  });
});

describe('Phase 20 reference comparison security', () => {
  it.each(['--all', '-bad'])('rejects compare option-injection ref %j before spawning Git', async (ref) => {
    const runGit = vi.fn(async () => '');
    await expect(new GitService(runGit).compareReferences('/repo', ref, 'main')).rejects.toThrow();
    expect(runGit).not.toHaveBeenCalled();
  });

  describe('Phase 20 Slice 3 convenience-action security', () => {
    const github = parseRemoteHostInfo('https://github.com/owner/repo')!;

    it('rejects adversarial remote file URL inputs', () => {
      for (const relativePath of ['../secret', 'src/../../secret', 'src/\0bad', 'src/\nbad', '']) {
        expect(buildRemoteFileUrl(
          github,
          { kind: 'branch', value: 'main' },
          relativePath,
        )).toBeNull();
      }
      for (const ref of ['main\n--upload-pack=evil', '../main']) {
        expect(buildRemoteFileUrl(github, { kind: 'branch', value: ref }, 'src/file.ts')).toBeNull();
        expect(buildRemoteFileUrl(github, { kind: 'commit', value: ref }, 'src/file.ts')).toBeNull();
      }
      for (const ref of ['HEAD', 'g'.repeat(40)]) {
        expect(buildRemoteFileUrl(github, { kind: 'commit', value: ref }, 'src/file.ts')).toBeNull();
      }
      expect(buildRemoteFileUrl(
        { ...github, webBaseUrl: 'https://user:pass@github.com/owner/repo' },
        { kind: 'branch', value: 'main' },
        'src/file.ts',
      )).toBeNull();
    });

    it('rejects hostile amend messages and patch paths before Git starts', async () => {
      const runGit = vi.fn(async () => '');
      const service = new GitService(runGit);
      for (const message of [' ', 'message\0--amend', 'message\r--exec=evil', 'message\u007f']) {
        await expect(service.amendLastCommit('/repo', message)).rejects.toThrow();
      }
      for (const patchPath of ['', ' ', '--apply', 'patch\0file', 'patch\nfile']) {
        await expect(service.applyPatchFile('/repo', patchPath)).rejects.toThrow();
      }
      expect(runGit).not.toHaveBeenCalled();
    });

    it('keeps file diff stats out of dangerous DOM sinks across the UI', () => {
      const uiDir = path.resolve('src/webview/ui');
      for (const name of fs.readdirSync(uiDir).filter((entry) => entry.endsWith('.ts'))) {
        const source = fs.readFileSync(path.join(uiDir, name), 'utf8');
        expect(source, name).not.toMatch(/\.(innerHTML|outerHTML)\b|insertAdjacentHTML|document\.write|eval\s*\(/);
      }
      const historyPane = fs.readFileSync(path.join(uiDir, 'HistoryPane.ts'), 'utf8');
      expect(historyPane).toContain('file-diff-stat');
    });
  });

  it('keeps the compare banner and changed-file list out of static DOM sinks', () => {
    const uiDir = path.resolve('src/webview/ui');
    const sources = fs.readdirSync(uiDir)
      .filter((name) => name.endsWith('.ts'))
      .map((name) => fs.readFileSync(path.join(uiDir, name), 'utf8'));
    for (const source of sources) {
      expect(source).not.toMatch(/\.(innerHTML|outerHTML)\b|insertAdjacentHTML|document\.write|eval\s*\(/);
    }
    const historyPane = fs.readFileSync(path.join(uiDir, 'HistoryPane.ts'), 'utf8');
    expect(historyPane).toContain('compare-refs-banner');
    expect(historyPane).toContain('changed-file-list');
  });
});

describe('Phase 21 in-progress operation security', () => {
  it.each(['continueOperation', 'abortOperation', 'skipOperation'] as const)(
    'accepts the targetless %s git action',
    (action) => {
      expect(isWebviewToExtensionMessage({
        type: 'gitAction',
        payload: { action },
      })).toBe(true);
    },
  );

  it.each(['continueOperation', 'abortOperation', 'skipOperation'] as const)(
    'rejects targets and prototype-pollution keys for %s',
    (action) => {
      for (const target of ['merge', '--exec=calc', '']) {
        expect(isWebviewToExtensionMessage({
          type: 'gitAction',
          payload: { action, target },
        })).toBe(false);
      }
      for (const key of ['__proto__', 'constructor', 'prototype']) {
        const payload = JSON.parse(`{"action":"${action}","${key}":{}}`) as unknown;
        expect(isWebviewToExtensionMessage({ type: 'gitAction', payload })).toBe(false);
      }
    },
  );

  const snapshot = (inProgressOperation: unknown): Record<string, unknown> => ({
    repoName: 'repo',
    repoRoot: '/repo',
    currentBranch: 'main',
    isDetachedHead: false,
    localBranches: [],
    remoteGroups: [],
    worktrees: [],
    tags: [],
    commits: [],
    hasMoreCommits: false,
    inProgressOperation,
  });

  it('accepts valid in-progress operation snapshot shapes', () => {
    expect(isRepoSnapshotShape(snapshot({ kind: 'merge', canSkip: false }))).toBe(true);
    expect(isRepoSnapshotShape(snapshot({
      kind: 'rebase',
      canSkip: true,
      currentStep: 2,
      totalSteps: 4,
      targetLabel: 'main',
    }))).toBe(true);
    expect(isRepoSnapshotShape(snapshot({ kind: 'cherryPick', canSkip: true }))).toBe(true);
    expect(isRepoSnapshotShape(snapshot({ kind: 'revert', canSkip: true }))).toBe(true);
  });

  it('rejects malformed in-progress operation snapshot shapes', () => {
    for (const operation of [
      { kind: 'unknown', canSkip: false },
      { kind: 'merge', canSkip: 'false' },
      { kind: 'rebase', canSkip: true, currentStep: 0 },
      { kind: 'rebase', canSkip: true, currentStep: -1 },
      { kind: 'rebase', canSkip: true, currentStep: 1.5 },
      { kind: 'rebase', canSkip: true, totalSteps: 0 },
      { kind: 'rebase', canSkip: true, totalSteps: -1 },
      { kind: 'rebase', canSkip: true, totalSteps: 2.5 },
      { kind: 'rebase', canSkip: true, targetLabel: 123 },
      JSON.parse('{"kind":"merge","canSkip":false,"__proto__":{}}'),
      JSON.parse('{"kind":"merge","canSkip":false,"constructor":{}}'),
      JSON.parse('{"kind":"merge","canSkip":false,"prototype":{}}'),
    ]) {
      expect(isRepoSnapshotShape(snapshot(operation))).toBe(false);
    }
  });
});

describe('tag and file-search injection guards', () => {
  it.each(['--delete', '-a', 'v1..v2'])('rejects adversarial tag name %j at both boundaries', async (tag) => {
    expect(isWebviewToExtensionMessage({
      type: 'gitAction',
      payload: { action: 'deleteTag', target: tag },
    })).toBe(false);
    const runGit = vi.fn(async () => '');
    await expect(new GitService(runGit).deleteLocalTag('/repo', tag)).rejects.toThrow();
    expect(runGit).not.toHaveBeenCalled();
  });

  it.each([':(exclude)src', '--all', '../secret', '\u0000'])(
    'rejects adversarial file search %j before Git is spawned',
    async (query) => {
      expect(isWebviewToExtensionMessage({
        type: 'searchCommitsByFile',
        payload: { query, requestId: 1 },
      })).toBe(false);
      const runGit = vi.fn(async () => '');
      await expect(new GitService(runGit).searchCommitsByFile('/repo', query)).rejects.toThrow();
      expect(runGit).not.toHaveBeenCalled();
    },
  );
});

describe('buildCspHeader', () => {
  const cspSource = 'https://file+.vscode-resource.vscode-cdn.net';
  const nonce = getNonce();
  const csp = buildCspHeader(cspSource, nonce);
  const directives = new Map(
    csp.split(';').map((d) => {
      const [name, ...values] = d.trim().split(/\s+/);
      return [name, values] as const;
    }),
  );

  it("denies everything by default with default-src 'none'", () => {
    expect(directives.get('default-src')).toEqual(["'none'"]);
  });

  it('only allows scripts carrying the per-render nonce', () => {
    expect(directives.get('script-src')).toEqual([`'nonce-${nonce}'`]);
  });

  it("never allows 'unsafe-inline', 'unsafe-eval' or wildcard sources", () => {
    expect(csp).not.toContain('unsafe-inline');
    expect(csp).not.toContain('unsafe-eval');
    expect(csp).not.toMatch(/(^|\s)\*(\s|;|$)/);
    expect(directives.get('script-src')?.some((source) => /^(https?:|data:|blob:)/.test(source))).toBe(false);
  });

  it('restricts styles, images and fonts to the webview resource origin', () => {
    expect(directives.get('style-src')).toEqual([cspSource]);
    expect(directives.get('font-src')).toEqual([cspSource]);
    expect(directives.get('img-src')).toEqual([cspSource, 'data:']);
  });

  it("disables navigation, embedding, objects and connections", () => {
    for (const directive of ['base-uri', 'form-action', 'frame-ancestors', 'object-src', 'connect-src']) {
      expect(directives.get(directive)).toEqual(["'none'"]);
    }
  });

  it('generates a fresh 128-bit hex nonce for every render', () => {
    const nonces = new Set(Array.from({ length: 50 }, () => getNonce()));
    expect(nonces.size).toBe(50);
    for (const n of nonces) {
      expect(n).toMatch(/^[0-9a-f]{32}$/);
    }
  });
});

describe('adversarial external navigation guards', () => {
  const validHash = 'a'.repeat(40);

  it.each([
    'javascript:alert(1)',
    'file:///etc/passwd',
    'vscode://file/C:/Windows/System32/calc.exe',
    'https://github.com@evil.com/owner/repo.git',
    'https://evil.com/github.com/owner/repo.git',
    'https://user:pass@github.com/owner/repo.git',
    'https://acme.ghe.com@evil.com/owner/repo',
    'https://evil.sub.ghe.com/owner/repo',
    'https://ghe.com/owner/repo',
    'https://acme.ghe.com.evil.com/owner/repo',
    'https://user:pass@acme.ghe.com/owner/repo',
    'https://evil.com/acme.ghe.com/owner/repo',
  ])('rejects spoofed GitHub remote URL %s', (remoteUrl) => {
    expect(buildGitHubCommitUrl(remoteUrl, validHash)).toBeNull();
    expect(parseRemoteHostInfo(remoteUrl)).toBeNull();
  });

  it.each(['abc123', '../../issues', 'g'.repeat(40), 'a'.repeat(39), 'a'.repeat(41), 'a'.repeat(64).replace(/a/g, 'g')])(
    'rejects invalid commit identifier %s',
    (hash) => {
      expect(buildGitHubCommitUrl('https://github.com/owner/repo', hash)).toBeNull();
    },
  );
});

describe('static hover trust regression guard', () => {
  it('keeps symbolInsights pure and independent of vscode and Node built-ins', () => {
    const source = fs.readFileSync(path.resolve('src/blame/symbolInsights.ts'), 'utf8');
    expect(source).not.toMatch(/(?:from\s+['"](vscode|fs|path|child_process|os)['"]|require\s*\(\s*['"](vscode|fs|path|child_process|os)['"]\s*\))/);
  });

  it('keeps the remote URL builder pure and independent of VS Code and Node', () => {
    const source = fs.readFileSync(path.resolve('src/git/remoteUrlBuilder.ts'), 'utf8');
    expect(source).not.toMatch(/(?:from\s+['"](?:vscode|fs|path|child_process)['"]|require\s*\()/);
  });

  it('uses a scoped enabledCommands allowlist instead of blanket-trusting Markdown', () => {
    const source = fs.readFileSync(path.resolve('src/blame/BlameController.ts'), 'utf8');
    expect(source).not.toMatch(/\.isTrusted\s*=\s*true\b/);
    expect(source).toMatch(/hover\.isTrusted\s*=\s*\{\s*enabledCommands:\s*\[\s*\.\.\.BLAME_HOVER_ALLOWED_COMMANDS\s*\]\s*\}/);
  });

  it('keeps blame hover rendering independent of vscode', () => {
    const source = fs.readFileSync(path.resolve('src/blame/blameHover.ts'), 'utf8');
    expect(source).not.toMatch(/(?:from\s+['"]vscode['"]|require\s*\(\s*['"]vscode['"]\s*\)|import\s*\*\s+as\s+vscode\b)/);
  });

  it('keeps blame gutter rendering independent of vscode', () => {
    const source = fs.readFileSync(path.resolve('src/blame/blameGutter.ts'), 'utf8');
    expect(source).not.toMatch(/(?:from\s+['"]vscode['"]|require\s*\(\s*['"]vscode['"]\s*\)|import\s*\*\s+as\s+vscode\b)/);
  });
});

describe('static webview sink and Git spawning audit', () => {
  it('accepts local clone filesystem paths with spaces and rejects unsafe clone prefixes', () => {
    expect(validateCloneUrl('F:\\Syncthing\\TestRepos\\origin.git')).toEqual({
      valid: true,
      normalized: 'F:\\Syncthing\\TestRepos\\origin.git',
    });
    for (const source of ['-c', '--upload-pack=evil', 'ext::sh -c id', 'bad\u0000path']) {
      expect(validateCloneUrl(source).valid, source).toBe(false);
    }
  });

  it('rejects clone URL command-injection forms', () => {
    for (const url of [
      'ext::sh -c id',
      '-c',
      '--upload-pack=sh -c id',
      'https://example.com/repo.git\x00bad',
      'https://example.com/repo.git\nbad',
    ]) {
      expect(validateCloneUrl(url).valid, url).toBe(false);
    }
  });

  it('contains no dangerous DOM/execution sinks under src/webview/ui', () => {
    const uiRoot = path.resolve('src/webview/ui');
    const files = fs.readdirSync(uiRoot, { recursive: true })
      .filter((entry): entry is string => typeof entry === 'string')
      .filter((entry) => entry.endsWith('.ts'))
      .map((entry) => path.join(uiRoot, entry));
    for (const file of files) {
      const source = fs.readFileSync(file, 'utf8');
      expect(source, file).not.toMatch(/\.(innerHTML|outerHTML)\b/);
      expect(source, file).not.toContain('insertAdjacentHTML');
      expect(source, file).not.toContain('document.write');
      expect(source, file).not.toMatch(/\beval\s*\(/);
      expect(source, file).not.toContain('new Function');
    }
  });

  it('contains no innerHTML or inline style= attributes in the new layout and history files', () => {
    const files = [
      'dom.ts',
      'pillLayout.ts',
      'columnResize.ts',
      'BranchTree.ts',
      'HistoryPane.ts',
      'sidebar.ts',
      'CreateWorktreeModal.ts',
      'worktreeCreateModel.ts',
    ];
    for (const name of files) {
      const file = path.resolve('src/webview/ui', name);
      const source = fs.readFileSync(file, 'utf8');
      expect(source, file).not.toMatch(/\.(innerHTML|outerHTML)\b/);
      expect(source, file).not.toMatch(/\bstyle\s*=/i);
    }
  });

  it('strictly validates stash messages against injection and schema pollution', () => {
    const messages = [
      { type: 'stashChanges' },
      { type: 'inspectStash', ref: 'stash@{0}', hash: SHA_A },
      { type: 'applyStash', ref: 'stash@{0}' },
      { type: 'popStash', ref: 'stash@{0}' },
      { type: 'dropStash', ref: 'stash@{0}' },
    ];
    for (const message of messages) {
      expect(isWebviewToExtensionMessage(message)).toBe(true);
      expect(isWebviewToExtensionMessage({ ...message, extra: true })).toBe(false);
      expect(isWebviewToExtensionMessage(JSON.parse(
        `${JSON.stringify(message).slice(0, -1)},"constructor":{"prototype":{"polluted":true}}}`,
      ))).toBe(false);
    }
    expect(isWebviewToExtensionMessage({ type: 'applyStash', ref: '--all' })).toBe(false);
    expect(isWebviewToExtensionMessage({ type: 'inspectStash', ref: 'stash@{0}', hash: 'HEAD' })).toBe(false);
  });

  it('prepends color and ext protocol hardening to every Git spawn argv', () => {
    const source = fs.readFileSync(path.resolve('src/git/gitExecutor.ts'), 'utf8');
    expect(source).toContain("['-c', 'color.ui=false', '-c', 'protocol.ext.allow=never', ...args]");
  });
});

describe('Phase 23 force-with-lease IPC security', () => {
  it('accepts targetless and targeted force-with-lease git actions', () => {
    expect(isWebviewToExtensionMessage({
      type: 'gitAction',
      payload: { action: 'forcePushWithLease' },
    })).toBe(true);
    expect(isWebviewToExtensionMessage({
      type: 'gitAction',
      payload: { action: 'forcePushWithLease', target: 'feature/my-branch' },
    })).toBe(true);
  });

  it('rejects option injection, unsafe ref syntax and unknown payload fields', () => {
    for (const target of [
      '--force',
      '-f',
      'main..HEAD',
      'feature@{0}',
      '../secret',
      'feature\\evil',
    ]) {
      expect(isWebviewToExtensionMessage({
        type: 'gitAction',
        payload: { action: 'forcePushWithLease', target },
      }), target).toBe(false);
    }
    expect(isWebviewToExtensionMessage({
      type: 'gitAction',
      payload: { action: 'forcePushWithLease', target: 'feature/my-branch', extra: true },
    })).toBe(false);
  });
});

describe('isValidWebviewMessage rejects hostile payloads', () => {
  afterEach(() => {
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('rejects prototype-pollution keys at the message and payload level', () => {
    expect(isValidWebviewMessage(JSON.parse('{"type":"webviewReady","__proto__":{"polluted":true}}'))).toBe(false);
    expect(isValidWebviewMessage(JSON.parse('{"type":"gitAction","payload":{"__proto__":{"action":"push"}}}'))).toBe(false);
    expect(isValidWebviewMessage(JSON.parse('{"type":"gitAction","payload":{"action":"push","constructor":{"prototype":{}}}}'))).toBe(false);
    expect(isValidWebviewMessage({ type: 'requestRefresh', prototype: {} })).toBe(false);
  });

  it('rejects prototype keys and option-injection refs in inbound messages', () => {
    expect(isWebviewToExtensionMessage(JSON.parse('{"type":"checkoutBranch","payload":{"branchName":"main","__proto__":{"polluted":true}}}'))).toBe(false);
    expect(isWebviewToExtensionMessage({ type: 'checkoutBranch', payload: { branchName: '--upload-pack=calc' } })).toBe(false);
    expect(isWebviewToExtensionMessage({ type: 'checkoutBranch', payload: { branchName: '-c' } })).toBe(false);
    expect(isWebviewToExtensionMessage({ type: 'gitAction', payload: { action: 'merge', target: '--exec=sh' } })).toBe(false);
    expect(isWebviewToExtensionMessage({ type: 'gitAction', payload: { action: 'merge', target: 'main', constructor: true } })).toBe(false);
  });

  it('ignores inherited properties', () => {
    expect(isValidWebviewMessage(Object.create({ type: 'webviewReady' }))).toBe(false);
    const payload = Object.create({ action: 'push' }) as object;
    expect(isValidWebviewMessage({ type: 'gitAction', payload })).toBe(false);
  });

  it('rejects message types and git actions that only exist on Object.prototype', () => {
    for (const name of ['__proto__', 'constructor', 'toString', 'hasOwnProperty', 'valueOf']) {
      expect(isValidWebviewMessage({ type: name })).toBe(false);
      expect(isValidWebviewMessage({ type: 'gitAction', payload: { action: name } })).toBe(false);
    }
  });

  it('rejects invalid git action names', () => {
    for (const action of ['reset --hard', 'push --force', 'PUSH', 'fetch;rm', '', 42, null]) {
      expect(isValidWebviewMessage({ type: 'gitAction', payload: { action } })).toBe(false);
    }
  });

  it('enforces branch name length limits', () => {
    expect(isValidWebviewMessage({ type: 'checkoutBranch', payload: { branchName: 'a'.repeat(255) } })).toBe(true);
    expect(isValidWebviewMessage({ type: 'checkoutBranch', payload: { branchName: 'a'.repeat(256) } })).toBe(false);
    expect(isValidWebviewMessage({ type: 'checkoutBranch', payload: { branchName: 'x'.repeat(1_000_000) } })).toBe(false);
  });

  it('accepts SHA-1 or SHA-256 hex commit hashes in either case and nothing else', () => {
    expect(isValidWebviewMessage({ type: 'copyCommitHash', payload: { hash: SHA_A } })).toBe(true);
    expect(isValidWebviewMessage({ type: 'copyCommitHash', payload: { hash: 'c'.repeat(64) } })).toBe(true);
    expect(isValidWebviewMessage({ type: 'copyCommitHash', payload: { hash: 'A'.repeat(40) } })).toBe(true);
    for (const hash of ['g'.repeat(40), 'a'.repeat(39), 'a'.repeat(41), 'a'.repeat(63), 'a'.repeat(65), `${SHA_A}\n`, `${'a'.repeat(39)};`, '<script>', 'a'.repeat(10_000)]) {
      expect(isValidWebviewMessage({ type: 'copyCommitHash', payload: { hash } })).toBe(false);
    }
  });

  it('rejects malformed envelopes and payloads', () => {
    const malformed: unknown[] = [
      undefined,
      null,
      42,
      'webviewReady',
      [],
      ['webviewReady'],
      { type: 42 },
      { type: ['webviewReady'] },
      { type: 'webviewReady', payload: 'not-an-object' },
      { type: 'webviewReady', payload: [] },
      { type: 'checkoutBranch' },
      { type: 'checkoutBranch', payload: null },
      { type: 'checkoutBranch', payload: { branchName: 42 } },
      { type: 'checkoutBranch', payload: { branchName: ['main'] } },
      { type: 'gitAction', payload: ['push'] },
      { type: 'copyCommitHash', payload: { hash: { toString: () => SHA_A } } },
    ];
    for (const value of malformed) {
      expect(isValidWebviewMessage(value)).toBe(false);
    }
  });
});

describe('Phase 5 webview message validators', () => {
  const diff = (overrides: Record<string, unknown>): unknown => ({
    type: 'openFileDiff',
    payload: { hash: SHA_A, filePath: 'src/a.ts', status: 'M', ...overrides },
  });

  it('accepts well-formed commit detail, diff, Git Graph and GitHub messages', () => {
    expect(isValidWebviewMessage({ type: 'requestCommitDetails', payload: { hash: SHA_A } })).toBe(true);
    expect(isValidWebviewMessage({ type: 'openCommitOnGitHub', payload: { hash: SHA_B } })).toBe(true);
    expect(isValidWebviewMessage({ type: 'openInGitGraph' })).toBe(true);
    expect(isValidWebviewMessage({ type: 'signInGitHub' })).toBe(true);
    expect(isValidWebviewMessage(diff({}))).toBe(true);
    expect(isValidWebviewMessage(diff({ status: 'R', filePath: 'new name.md', oldPath: 'docs/old name.md' }))).toBe(true);
    expect(isValidWebviewMessage(diff({ filePath: 'caf\u00e9/\u65e5\u672c.md' }))).toBe(true);
  });

  it('rejects non-hex or missing hashes on hash-bearing messages', () => {
    for (const type of ['requestCommitDetails', 'openCommitOnGitHub']) {
      for (const hash of ['HEAD', 'main', 'g'.repeat(40), `${SHA_A}^`, `--upload-pack=evil`, undefined, 42]) {
        expect(isValidWebviewMessage({ type, payload: { hash } })).toBe(false);
      }
      expect(isValidWebviewMessage({ type })).toBe(false);
    }
    expect(isValidWebviewMessage(diff({ hash: 'HEAD~1' }))).toBe(false);
  });

  it('agrees with GitService on SHA-1/SHA-256 hash lengths for every hash-bearing message', () => {
    const samples = ['a'.repeat(39), SHA_A, 'a'.repeat(41), 'e'.repeat(63), 'e'.repeat(64), 'e'.repeat(65), `${'e'.repeat(63)}z`];
    for (const hash of samples) {
      const expected = isValidCommitHash(hash);
      expect(expected).toBe(hash.length === 40 || hash === 'e'.repeat(64));
      expect(isValidWebviewMessage({ type: 'requestCommitDetails', payload: { hash } })).toBe(expected);
      expect(isValidWebviewMessage({ type: 'openCommitOnGitHub', payload: { hash } })).toBe(expected);
      expect(isValidWebviewMessage(diff({ hash }))).toBe(expected);
    }
  });

  it.each([
    '../secret',
    'src/../../etc/passwd',
    '..\\..\\Windows\\win.ini',
    '/etc/passwd',
    '\\\\server\\share\\x',
    'C:/Windows/win.ini',
    'a\0b',
    'a\nb',
    './a.ts',
    'a//b',
    '',
    'x'.repeat(4097),
  ])('rejects unsafe file path %j', (filePath) => {
    expect(isValidWebviewMessage(diff({ filePath }))).toBe(false);
    expect(isValidWebviewMessage(diff({ status: 'R', oldPath: filePath }))).toBe(false);
  });

  it('rejects invalid status letters and malformed diff payloads', () => {
    for (const status of ['X', 'm', 'R100', 'AM', '', 42, null, undefined, 'toString']) {
      expect(isValidWebviewMessage(diff({ status }))).toBe(false);
    }
    expect(isValidWebviewMessage(diff({ filePath: ['src/a.ts'] }))).toBe(false);
    expect(isValidWebviewMessage(diff({ oldPath: 42 }))).toBe(false);
    expect(isValidWebviewMessage({ type: 'openFileDiff' })).toBe(false);
    expect(isValidWebviewMessage({ type: 'openFileDiff', payload: [SHA_A, 'a.ts', 'M'] })).toBe(false);
    expect(isValidWebviewMessage(JSON.parse(`{"type":"openFileDiff","payload":{"hash":"${SHA_A}","filePath":"a","status":"M","__proto__":{"x":1}}}`))).toBe(false);
  });
});

describe('Phase 5 extension-to-webview message guards', () => {
  it('accepts valid commitDetails, integrationsInfo and actionStatus messages', () => {
    expect(
      isExtensionToWebviewMessage({
        type: 'commitDetails',
        payload: { hash: SHA_A, body: 'msg', files: [{ status: 'R', path: 'b', oldPath: 'a' }] },
      }),
    ).toBe(true);
    expect(
      isExtensionToWebviewMessage({
        type: 'integrationsInfo',
        payload: { gitGraphAvailable: true, gitGraphExtensionId: 'mhutchie.git-graph', githubRemoteUrl: null },
      }),
    ).toBe(true);
    expect(isExtensionToWebviewMessage({ type: 'actionStatus', payload: { busy: true, message: 'Fetching' } })).toBe(true);
    expect(isExtensionToWebviewMessage({ type: 'actionStatus', payload: { busy: false } })).toBe(true);
  });

  it('rejects malformed payloads', () => {
    const malformed: unknown[] = [
      { type: 'commitDetails', payload: { hash: SHA_A, body: 'x', files: [{ status: 'X', path: 'a' }] } },
      { type: 'commitDetails', payload: { hash: SHA_A, body: 'x', files: 'a.ts' } },
      { type: 'commitDetails', payload: { hash: SHA_A, files: [] } },
      { type: 'integrationsInfo', payload: { gitGraphAvailable: 'yes', gitGraphExtensionId: null, githubRemoteUrl: null } },
      { type: 'integrationsInfo', payload: { gitGraphAvailable: false, gitGraphExtensionId: null } },
      { type: 'actionStatus', payload: { busy: 'true' } },
      { type: 'actionStatus', payload: { busy: true, message: 'x'.repeat(501) } },
      { type: 'actionStatus' },
    ];
    for (const value of malformed) {
      expect(isExtensionToWebviewMessage(value)).toBe(false);
    }
  });
});

describe('Git parsers treat hostile strings as inert data', () => {
  afterEach(() => {
    expect((globalThis as Record<string, unknown>).__pwned).toBeUndefined();
  });

  it('parseGitLogOutput preserves hostile subjects, names and emails verbatim', () => {
    const raw = HOSTILE_STRINGS.map((s, i) => {
      const hash = i.toString(16).repeat(40).slice(0, 40);
      return [hash, hash.slice(0, 7), '', s, s, s, '2024-01-01T00:00:00+00:00', '1704067200'].join(FS) + RS;
    }).join('\n');

    const commits = parseGitLogOutput(raw, new Map());

    expect(commits).toHaveLength(HOSTILE_STRINGS.length);
    commits.forEach((c, i) => {
      expect(c.subject).toBe(HOSTILE_STRINGS[i]);
      expect(c.authorName).toBe(HOSTILE_STRINGS[i]);
      expect(c.authorEmail).toBe(HOSTILE_STRINGS[i]);
    });
  });

  it('drops records whose hash is not a valid SHA instead of trusting it', () => {
    const raw = ['<script>', 'x', '', 'subject', 'n', 'e', 'd', '1'].join(FS) + RS;
    expect(parseGitLogOutput(raw, new Map())).toEqual([]);
  });

  it('parseForEachRefOutput preserves hostile ref names and attaches them as inert badges', () => {
    const script = '<script>alert(1)</script>';
    const subst = '$(whoami)';
    const sql = '"; DROP TABLE users; --';
    const raw = [
      ['*', `refs/heads/${script}`, script, SHA_A, `origin/${subst}`, '[ahead 1]', ''].join(FS),
      [' ', `refs/remotes/origin/${subst}`, `origin/${subst}`, SHA_B, '', '', ''].join(FS),
      [' ', `refs/tags/${sql}`, sql, SHA_A, '', '', ''].join(FS),
    ].join(RS) + RS;

    const refs = parseForEachRefOutput(raw);

    expect(refs.localBranches[0]).toMatchObject({ name: script, displayName: script, isCurrent: true, upstream: `origin/${subst}`, ahead: 1 });
    expect(refs.remoteGroups).toEqual([{ remoteName: 'origin', branches: [expect.objectContaining({ name: `origin/${subst}`, displayName: subst })] }]);
    expect(refs.tags).toEqual([{ name: sql, fullName: `refs/tags/${sql}`, targetHash: SHA_A }]);

    const logRaw = [SHA_A, 'aaaaaaa', '', script, sql, subst, '2024-01-01T00:00:00+00:00', '1704067200'].join(FS) + RS;
    const [commit] = parseGitLogOutput(logRaw, buildRefMap(refs, SHA_A));
    expect(commit.refs).toEqual([
      { kind: 'head', label: 'HEAD' },
      { kind: 'localBranch', label: script },
      { kind: 'tag', label: sql },
    ]);
  });

  it('does not throw on truncated or garbage input', () => {
    const garbage = ['', FS, RS, `${FS}${FS}${RS}${RS}`, '\x00\x01\x02', 'x'.repeat(100_000), `${SHA_A}${FS}${RS}`];
    for (const raw of garbage) {
      expect(() => parseGitLogOutput(raw, new Map())).not.toThrow();
      expect(() => parseForEachRefOutput(raw)).not.toThrow();
    }
  });
});
