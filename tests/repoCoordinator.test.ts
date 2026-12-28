import * as path from 'path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GitExecutionError } from '../src/git/gitExecutor';
import type { BranchInfo, RepoSnapshot } from '../src/types/git';
import type { ExtensionToWebviewMessage, SyncStatePayload } from '../src/types/messages';

interface TestQuickPickItem {
  label: string;
  description?: string;
  detail?: string;
  alwaysShow?: boolean;
  value: string;
  cloneSource?: string;
}

interface TestQuickPick {
  title: string;
  placeholder: string;
  ignoreFocusOut: boolean;
  items: readonly TestQuickPickItem[];
  activeItems: readonly TestQuickPickItem[];
  onDidChangeValue(listener: (value: string) => void): { dispose(): void };
  onDidAccept(listener: () => void): { dispose(): void };
  onDidHide(listener: () => void): { dispose(): void };
  show(): void;
  hide(): void;
  dispose: ReturnType<typeof vi.fn>;
  changeValue(value: string): void;
  accept(): void;
}

type CloneSourceSelection =
  | { kind: 'item'; item: TestQuickPickItem }
  | { kind: 'input'; value: string }
  | { kind: 'hide' };

const mocks = vi.hoisted(() => ({
  getRepoSnapshot: vi.fn(),
  getCommitPage: vi.fn(),
  checkoutBranch: vi.fn(),
  getCommitDetails: vi.fn(),
  getGitHubRemoteUrl: vi.fn(),
  getRemoteUrl: vi.fn(),
  getRemoteRawUrl: vi.fn(),
  showWarningMessage: vi.fn(),
  showErrorMessage: vi.fn(),
  showInformationMessage: vi.fn(),
  showQuickPick: vi.fn(),
  createQuickPick: vi.fn(),
  cloneSourceSelections: [] as CloneSourceSelection[],
  quickPickInstances: [] as TestQuickPick[],
  showInputBox: vi.fn(),
  showOpenDialog: vi.fn(),
  showSaveDialog: vi.fn(),
  fetchTrackedBranches: vi.fn(),
  pullCurrentBranch: vi.fn(),
  fetchAll: vi.fn(),
  pushCurrentBranch: vi.fn(),
  pushToRemoteBranch: vi.fn(),
  openExternal: vi.fn(),
  createBranch: vi.fn(),
  createTag: vi.fn(),
  deleteLocalTag: vi.fn(),
  pushTag: vi.fn(),
  searchCommitsByFile: vi.fn(),
  hasWorkingTreeChanges: vi.fn(),
  getWorkingTreeFiles: vi.fn(),
  getFileHistory: vi.fn(),
  getLineHistory: vi.fn(),
  resolveCommitHash: vi.fn(),
  stashChanges: vi.fn(),
  stashPush: vi.fn(),
  discardWorkingTreeChanges: vi.fn(),
  addWorktree: vi.fn(),
  removeWorktree: vi.fn(),
  applyStash: vi.fn(),
  popStash: vi.fn(),
  dropStash: vi.fn(),
  clipboardWriteText: vi.fn(),
  renameLocalBranch: vi.fn(),
  unsetBranchUpstream: vi.fn(),
  addRemote: vi.fn(),
  initBareRepository: vi.fn(),
  getPublishSession: vi.fn(),
  listPublishOwners: vi.fn(),
  createRepository: vi.fn(),
  mergeBranch: vi.fn(),
  rebaseOnto: vi.fn(),
  cherryPickCommit: vi.fn(),
  revertCommit: vi.fn(),
  continueInProgressOperation: vi.fn(),
  abortInProgressOperation: vi.fn(),
  skipInProgressOperation: vi.fn(),
  deleteLocalBranch: vi.fn(),
  checkoutRemoteBranch: vi.fn(),
  resetCurrentBranch: vi.fn(),
  revertMergeCommit: vi.fn(),
  openCommitFileDiff: vi.fn(),
  openTwoRevisionFileDiff: vi.fn(),
  openRevisionVsWorkingTreeDiff: vi.fn(),
  openSingleRevisionFile: vi.fn(),
  compareReferences: vi.fn(),
  amendLastCommit: vi.fn(),
  createCommitPatch: vi.fn(),
  applyPatchFile: vi.fn(),
  openReferenceFileDiff: vi.fn(),
  setAllowedRepoRoots: vi.fn(),
  buildShowUri: vi.fn(),
  stat: vi.fn(),
  readdir: vi.fn(),
  showTextDocument: vi.fn(),
  openGitHubCommit: vi.fn(),
  isTrusted: true,
  trustGrantedListeners: [] as Array<() => void>,
  workspaceFolderListeners: [] as Array<(event: {
    added: Array<{ name: string; uri: { fsPath: string } }>;
    removed: Array<{ name: string; uri: { fsPath: string } }>;
  }) => void>,
  workspaceFolders: [{ name: 'repo', uri: { fsPath: '/repo' } }],
  getCommands: vi.fn(),
  executeCommand: vi.fn(),
  discoverWorkspaceRepositories: vi.fn(),
  createFileSystemWatcher: vi.fn(),
  cloneRepository: vi.fn(),
  findEnclosingRepoRoot: vi.fn(),
  initRepository: vi.fn(),
  listGitHubRepos: vi.fn(),
  listGitHubEnterpriseRepos: vi.fn(),
  listAzureDevOpsOrganizations: vi.fn(),
  listAzureDevOpsRepos: vi.fn(),
  getAuthenticationSession: vi.fn(),
  fsExistsSync: vi.fn(),
  fsStatSync: vi.fn(),
  writeFile: vi.fn(),
  getConfiguration: vi.fn(),
  updateConfiguration: vi.fn(),
  updateWorkspaceFolders: vi.fn(),
  cancellationListener: undefined as (() => void) | undefined,
  activeTextEditor: undefined as
    | {
        document: { uri: { scheme: string; fsPath: string } };
        selection: {
          active: { line: number; character: number };
          start: { line: number; character: number };
          end: { line: number; character: number };
          isEmpty: boolean;
        };
      }
    | undefined,
}));

vi.mock('vscode', () => {
  const disposable = { dispose: (): void => undefined };
  return {
    Disposable: class {
      constructor(private readonly callback: () => void) {}
      dispose(): void {
        this.callback();
      }
    },
    workspace: {
      get workspaceFolders() {
        return mocks.workspaceFolders;
      },
      get isTrusted(): boolean {
        return mocks.isTrusted;
      },
      onDidChangeWorkspaceFolders: (listener: (event: {
        added: Array<{ name: string; uri: { fsPath: string } }>;
        removed: Array<{ name: string; uri: { fsPath: string } }>;
      }) => void) => {
        mocks.workspaceFolderListeners.push(listener);
        return disposable;
      },
      onDidGrantWorkspaceTrust: (listener: () => void) => {
        mocks.trustGrantedListeners.push(listener);
        return disposable;
      },
      onDidChangeConfiguration: () => disposable,
      getConfiguration: mocks.getConfiguration,
      createFileSystemWatcher: mocks.createFileSystemWatcher,
      updateWorkspaceFolders: mocks.updateWorkspaceFolders,
    },
    extensions: { onDidChange: () => disposable },
    window: {
      showWarningMessage: mocks.showWarningMessage,
      showErrorMessage: mocks.showErrorMessage,
      showInformationMessage: mocks.showInformationMessage,
      showQuickPick: mocks.showQuickPick,
      createQuickPick: mocks.createQuickPick,
      showInputBox: mocks.showInputBox,
      showOpenDialog: mocks.showOpenDialog,
      showSaveDialog: mocks.showSaveDialog,
      get activeTextEditor() {
        return mocks.activeTextEditor;
      },
      withProgress: (_options: unknown, task: (progress: unknown, token: unknown) => Promise<unknown>) => task(
        {},
        {
          onCancellationRequested: (listener: () => void) => {
            mocks.cancellationListener = listener;
            return { dispose: (): void => undefined };
          },
        },
      ),
      showTextDocument: mocks.showTextDocument,
    },
    Uri: {
      file: (fsPath: string) => ({ scheme: 'file', fsPath }),
      parse: (url: string, strict: boolean) => ({ url, strict }),
    },
    env: { openExternal: mocks.openExternal, clipboard: { writeText: mocks.clipboardWriteText } },
    authentication: { getSession: mocks.getAuthenticationSession },
    commands: {
      getCommands: mocks.getCommands,
      executeCommand: mocks.executeCommand,
    },
    ProgressLocation: { Notification: 15 },
    ConfigurationTarget: { Global: 1 },
    RelativePattern: class {
      constructor(
        public readonly base: string,
        public readonly pattern: string,
      ) {}
    },
  };
});

vi.mock('../src/git/gitService', () => ({
  GitService: class {
    getRepoSnapshot = mocks.getRepoSnapshot;
    getCommitPage = mocks.getCommitPage;
    checkoutBranch = mocks.checkoutBranch;
    getGitHubRemoteUrl = mocks.getGitHubRemoteUrl;
    getRemoteUrl = mocks.getRemoteUrl;
    getRemoteRawUrl = mocks.getRemoteRawUrl;
    getCommitDetails = mocks.getCommitDetails;
    fetchTrackedBranches = mocks.fetchTrackedBranches;
    pullCurrentBranch = mocks.pullCurrentBranch;
    fetchAll = mocks.fetchAll;
    pushCurrentBranch = mocks.pushCurrentBranch;
    pushToRemoteBranch = mocks.pushToRemoteBranch;
    createBranch = mocks.createBranch;
    hasWorkingTreeChanges = mocks.hasWorkingTreeChanges;
    getWorkingTreeFiles = mocks.getWorkingTreeFiles;
    getFileHistory = mocks.getFileHistory;
    getLineHistory = mocks.getLineHistory;
    resolveCommitHash = mocks.resolveCommitHash;
    stashChanges = mocks.stashChanges;
    stashPush = mocks.stashPush;
    discardWorkingTreeChanges = mocks.discardWorkingTreeChanges;
    addWorktree = mocks.addWorktree;
    removeWorktree = mocks.removeWorktree;
    applyStash = mocks.applyStash;
    popStash = mocks.popStash;
    dropStash = mocks.dropStash;
    renameLocalBranch = mocks.renameLocalBranch;
    unsetBranchUpstream = mocks.unsetBranchUpstream;
    addRemote = mocks.addRemote;
    initBareRepository = mocks.initBareRepository;
    mergeBranch = mocks.mergeBranch;
    rebaseOnto = mocks.rebaseOnto;
    cherryPickCommit = mocks.cherryPickCommit;
    revertCommit = mocks.revertCommit;
    continueInProgressOperation = mocks.continueInProgressOperation;
    abortInProgressOperation = mocks.abortInProgressOperation;
    skipInProgressOperation = mocks.skipInProgressOperation;
    deleteLocalBranch = mocks.deleteLocalBranch;
    checkoutRemoteBranch = mocks.checkoutRemoteBranch;
    resetCurrentBranch = mocks.resetCurrentBranch;
    revertMergeCommit = mocks.revertMergeCommit;
    cloneRepository = mocks.cloneRepository;
    findEnclosingRepoRoot = mocks.findEnclosingRepoRoot;
    initRepository = mocks.initRepository;
    createTag = mocks.createTag;
    deleteLocalTag = mocks.deleteLocalTag;
    pushTag = mocks.pushTag;
    searchCommitsByFile = mocks.searchCommitsByFile;
    compareReferences = mocks.compareReferences;
    amendLastCommit = mocks.amendLastCommit;
    createCommitPatch = mocks.createCommitPatch;
    applyPatchFile = mocks.applyPatchFile;
  },
  isValidCommitHash: (value: string): boolean => /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/i.test(value),
}));

vi.mock('fs', () => ({
  existsSync: mocks.fsExistsSync,
  statSync: mocks.fsStatSync,
  promises: { stat: mocks.stat, readdir: mocks.readdir, writeFile: mocks.writeFile },
}));
vi.mock('../src/git/cloneDiscoveryService', () => ({
  CloneDiscoveryService: class {
    listGitHubRepos = mocks.listGitHubRepos;
    listGitHubEnterpriseRepos = mocks.listGitHubEnterpriseRepos;
    listAzureDevOpsOrganizations = mocks.listAzureDevOpsOrganizations;
    listAzureDevOpsRepos = mocks.listAzureDevOpsRepos;
  },
}));
vi.mock('../src/github/githubService', () => ({
  GitHubService: class {
    openCommit = mocks.openGitHubCommit;
    getPublishSession = mocks.getPublishSession;
    listPublishOwners = mocks.listPublishOwners;
    createRepository = mocks.createRepository;
  },
}));
vi.mock('../src/git/gitDiffProvider', () => ({
  openCommitFileDiff: mocks.openCommitFileDiff,
  buildShowUri: mocks.buildShowUri,
  normalizeRepoRootPath: (root: string) => root.replace(/[\\/]+$/, '').toLowerCase(),
  GitShowContentProvider: class {
    openTwoRevisionFileDiff = mocks.openTwoRevisionFileDiff;
    openRevisionVsWorkingTreeDiff = mocks.openRevisionVsWorkingTreeDiff;
    openSingleRevisionFile = mocks.openSingleRevisionFile;
    openReferenceFileDiff = mocks.openReferenceFileDiff;
    setAllowedRepoRoots = mocks.setAllowedRepoRoots;
  },
}));
vi.mock('../src/git/repoDiscovery', () => ({
  canonicalizeRepoPath: (root: string) => {
    const trimmed = root.replace(/[\\/]+$/, '');
    return /^[A-Za-z]:/.test(trimmed) ? trimmed.toLowerCase().replace(/\//g, '\\') : trimmed;
  },
  discoverWorkspaceRepositories: mocks.discoverWorkspaceRepositories,
}));
vi.mock('../src/git/gitGraphInterop', () => ({ findGitGraphExtensionId: () => null, openInGitGraph: vi.fn() }));

import type { RepoCoordinatorHost, SurfaceId, WebviewSurface } from '../src/webview/RepoCoordinator';
import { GIT_WATCH_GLOB, RepoCoordinator } from '../src/webview/RepoCoordinator';

const sha = (char: string): string => char.repeat(40);
const indexedSha = (index: number): string => index.toString(16).padStart(40, '0');

function branch(name: string, isCurrent: boolean): BranchInfo {
  return {
    name,
    displayName: name,
    fullName: `refs/heads/${name}`,
    isCurrent,
    isRemote: false,
    remoteName: null,
    tipHash: sha('a'),
    upstream: null,
    ahead: 0,
    behind: 0,
    upstreamGone: false,
  };
}

function makeSnapshot(branches: BranchInfo[]): RepoSnapshot {
  return {
    repoName: 'repo',
    repoRoot: '/repo',
    currentBranch: branches.find((b) => b.isCurrent)?.name ?? 'main',
    isDetachedHead: false,
    localBranches: branches,
    remoteGroups: [],
    worktrees: [],
    stashes: [],
    tags: [{ name: 'v1', fullName: 'refs/tags/v1', targetHash: sha('a') }],
    commits: [],
    hasMoreCommits: false,
  };
}

function commitNode(hash: string): RepoSnapshot['commits'][number] {
  return {
    hash,
    shortHash: hash.slice(0, 8),
    parents: [],
    subject: 'commit',
    authorName: 'Ada',
    authorEmail: 'ada@example.com',
    authorDateIso: '2023-11-14T22:13:20+00:00',
    authorTimestamp: 1700000000,
    refs: [],
  };
}

const MAIN_AND_FEATURE = (): RepoSnapshot => makeSnapshot([branch('main', true), branch('feature', false)]);

interface FakeSurface extends WebviewSurface {
  messages: ExtensionToWebviewMessage[];
  ofType(type: ExtensionToWebviewMessage['type']): ExtensionToWebviewMessage[];
}

function fakeSurface(id: SurfaceId): FakeSurface {
  const messages: ExtensionToWebviewMessage[] = [];
  return {
    id,
    messages,
    post: (message) => void messages.push(message),
    ofType: (type) => messages.filter((m) => m.type === type),
  };
}

function chooseCloneSource(item: TestQuickPickItem): void {
  mocks.cloneSourceSelections.push({ kind: 'item', item });
}

const selection = (fullName: string | null, ref: string | null, pinned: string[] = []): SyncStatePayload => ({
  selectedBranchFullName: fullName,
  selectedBranchRef: ref,
  pinnedBranchFullNames: pinned,
});

describe('RepoCoordinator', () => {
  it('includes worktree metadata in the Git watch glob', () => {
    expect(GIT_WATCH_GLOB).toContain('worktrees/**');
  });

  let host: RepoCoordinatorHost & {
    setTabPinned: ReturnType<typeof vi.fn>;
    setShowCheckedOutBadge: ReturnType<typeof vi.fn>;
    setShowFolderCounts: ReturnType<typeof vi.fn>;
    setTrackingOrder: ReturnType<typeof vi.fn>;
    openPanel: ReturnType<typeof vi.fn>;
  };
  let showCheckedOutBadge = true;
  let showFolderCounts = true;
  let trackingOrder: 'vscode' | 'visualStudio' = 'vscode';
  let coordinator: RepoCoordinator;
  let sidebar: FakeSurface;
  let editor: FakeSurface;

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.cloneSourceSelections.length = 0;
    mocks.quickPickInstances.length = 0;
    mocks.createQuickPick.mockImplementation(() => {
      const changeListeners: Array<(value: string) => void> = [];
      const acceptListeners: Array<() => void> = [];
      const hideListeners: Array<() => void> = [];
      const picker: TestQuickPick = {
        title: '',
        placeholder: '',
        ignoreFocusOut: false,
        items: [],
        activeItems: [],
        onDidChangeValue: (listener) => {
          changeListeners.push(listener);
          return { dispose: (): void => undefined };
        },
        onDidAccept: (listener) => {
          acceptListeners.push(listener);
          return { dispose: (): void => undefined };
        },
        onDidHide: (listener) => {
          hideListeners.push(listener);
          return { dispose: (): void => undefined };
        },
        show: () => {
          const selection = mocks.cloneSourceSelections.shift();
          if (!selection) {
            return;
          }
          queueMicrotask(() => {
            if (selection.kind === 'hide') {
              hideListeners.forEach((listener) => listener());
              return;
            }
            if (selection.kind === 'input') {
              changeListeners.forEach((listener) => listener(selection.value));
              picker.activeItems = picker.items.slice(0, 1);
            } else {
              picker.activeItems = [selection.item];
            }
            acceptListeners.forEach((listener) => listener());
          });
        },
        hide: () => hideListeners.forEach((listener) => listener()),
        dispose: vi.fn(),
        changeValue: (value) => changeListeners.forEach((listener) => listener(value)),
        accept: () => {
          picker.activeItems = picker.items.slice(0, 1);
          acceptListeners.forEach((listener) => listener());
        },
      };
      mocks.quickPickInstances.push(picker);
      return picker;
    });
    mocks.isTrusted = true;
    mocks.trustGrantedListeners.length = 0;
    mocks.workspaceFolderListeners.length = 0;
    mocks.workspaceFolders = [{ name: 'repo', uri: { fsPath: '/repo' } }];
    mocks.updateWorkspaceFolders.mockReturnValue(true);
    mocks.cancellationListener = undefined;
    mocks.activeTextEditor = undefined;
    mocks.getConfiguration.mockImplementation((section: string) => ({
      get: (_key: string, fallback: unknown) => {
        if (section === 'gitRepoAndBranchExplorer' && _key === 'workspaceRoot') return '/repo';
        return fallback;
      },
      update: mocks.updateConfiguration,
    }));
    mocks.fsExistsSync.mockImplementation((value: string) => value === '/repo');
    mocks.fsStatSync.mockImplementation(() => ({ isDirectory: () => true }));
    mocks.cloneRepository.mockResolvedValue('/repo/cloned');
    mocks.findEnclosingRepoRoot.mockResolvedValue(null);
    mocks.initRepository.mockResolvedValue('/repo');
    mocks.listGitHubRepos.mockResolvedValue([]);
    mocks.listGitHubEnterpriseRepos.mockResolvedValue([]);
    mocks.listAzureDevOpsOrganizations.mockResolvedValue([]);
    mocks.listAzureDevOpsRepos.mockResolvedValue([]);
    mocks.getAuthenticationSession.mockResolvedValue({ accessToken: 'token' });
    mocks.getRepoSnapshot.mockImplementation(async () => MAIN_AND_FEATURE());
    mocks.createFileSystemWatcher.mockImplementation(() => ({
      onDidCreate: () => ({ dispose: (): void => undefined }),
      onDidChange: () => ({ dispose: (): void => undefined }),
      onDidDelete: () => ({ dispose: (): void => undefined }),
      dispose: vi.fn(),
    }));
    mocks.discoverWorkspaceRepositories.mockResolvedValue([{
      repoRoot: '/repo',
      repoName: 'repo',
      commonDir: '/repo/.git',
      currentBranch: 'main',
      isDetachedHead: false,
    }]);
    mocks.getCommitPage.mockResolvedValue({ commits: [], hasMoreCommits: false });
    mocks.getCommitDetails.mockResolvedValue({ hash: sha('d'), body: 'details', files: [] });
    mocks.getGitHubRemoteUrl.mockResolvedValue(null);
    mocks.getRemoteUrl.mockResolvedValue(null);
    mocks.getRemoteRawUrl.mockResolvedValue('https://example.com/owner/repo.git');
    mocks.getCommands.mockResolvedValue([]);
    mocks.executeCommand.mockResolvedValue(undefined);
    mocks.checkoutBranch.mockResolvedValue(undefined);
    mocks.hasWorkingTreeChanges.mockResolvedValue(false);
    mocks.getWorkingTreeFiles.mockResolvedValue([]);
    mocks.getFileHistory.mockResolvedValue({ commits: [], hasMore: false });
    mocks.getLineHistory.mockResolvedValue({ commits: [], hasMore: false });
    mocks.openTwoRevisionFileDiff.mockResolvedValue(undefined);
    mocks.openRevisionVsWorkingTreeDiff.mockResolvedValue(undefined);
    mocks.openSingleRevisionFile.mockResolvedValue(undefined);
    mocks.resolveCommitHash.mockResolvedValue(sha('a'));
    mocks.compareReferences.mockResolvedValue({
      repoRoot: '/repo',
      baseRef: 'refs/heads/main',
      baseLabel: 'main',
      baseHash: sha('a'),
      targetRef: 'refs/heads/feature',
      targetLabel: 'feature',
      targetHash: sha('b'),
      commits: [],
      hasMoreCommits: false,
      behindCount: 0,
      changedFiles: [],
    });
    mocks.amendLastCommit.mockResolvedValue(undefined);
    mocks.continueInProgressOperation.mockResolvedValue(undefined);
    mocks.abortInProgressOperation.mockResolvedValue(undefined);
    mocks.skipInProgressOperation.mockResolvedValue(undefined);
    mocks.createCommitPatch.mockResolvedValue('From: test\npatch body\n');
    mocks.applyPatchFile.mockResolvedValue(undefined);
    mocks.writeFile.mockResolvedValue(undefined);
    mocks.openReferenceFileDiff.mockResolvedValue(undefined);
    mocks.createBranch.mockResolvedValue(undefined);
    mocks.createTag.mockResolvedValue(undefined);
    mocks.deleteLocalTag.mockResolvedValue(undefined);
    mocks.pushTag.mockResolvedValue(undefined);
    mocks.searchCommitsByFile.mockResolvedValue([]);
    mocks.addWorktree.mockResolvedValue(undefined);
    mocks.removeWorktree.mockResolvedValue(undefined);
    mocks.applyStash.mockResolvedValue(undefined);
    mocks.popStash.mockResolvedValue(undefined);
    mocks.dropStash.mockResolvedValue(undefined);
    mocks.clipboardWriteText.mockResolvedValue(undefined);
    mocks.stashChanges.mockResolvedValue(undefined);
    mocks.stashPush.mockResolvedValue(undefined);
    mocks.discardWorkingTreeChanges.mockResolvedValue(undefined);
    mocks.renameLocalBranch.mockResolvedValue(undefined);
    mocks.addRemote.mockResolvedValue(undefined);
    mocks.initBareRepository.mockResolvedValue(undefined);
    mocks.getPublishSession.mockResolvedValue({ accessToken: 'token', account: { label: 'Alice' } });
    mocks.listPublishOwners.mockResolvedValue([{ login: 'alice', type: 'user' }]);
    mocks.createRepository.mockResolvedValue({
      cloneUrl: 'https://github.com/alice/project.git',
      htmlUrl: 'https://github.com/alice/project',
      fullName: 'alice/project',
      isPrivate: true,
    });
    mocks.openGitHubCommit.mockResolvedValue(true);
    mocks.openExternal.mockResolvedValue(true);
    showCheckedOutBadge = true;
    showFolderCounts = true;
    mocks.stat.mockResolvedValue({ isFile: () => true, isDirectory: () => true });
    mocks.readdir.mockResolvedValue([]);
    mocks.buildShowUri.mockImplementation((repoRoot: string, revSpec: string, filePath: string) => ({
      scheme: 'git-repo-explorer-show',
      repoRoot,
      revSpec,
      filePath,
    }));
    mocks.showTextDocument.mockResolvedValue(undefined);
    trackingOrder = 'vscode';
    host = {
      getTabPinned: () => false,
      setTabPinned: vi.fn(),
      getShowCheckedOutBadge: () => showCheckedOutBadge,
      setShowCheckedOutBadge: vi.fn(),
      getShowFolderCounts: () => showFolderCounts,
      setShowFolderCounts: vi.fn((show: boolean) => {
        showFolderCounts = show;
      }),
      getTrackingOrder: () => trackingOrder,
      setTrackingOrder: vi.fn((order: 'vscode' | 'visualStudio') => {
        trackingOrder = order;
      }),
      openPanel: vi.fn(),
      onCurrentBranchChange: vi.fn(),
    };
    coordinator = new RepoCoordinator(host);
    sidebar = fakeSurface('sidebar');
    editor = fakeSurface('editor');
  });

  async function openBoth(): Promise<void> {
    coordinator.attach(sidebar);
    coordinator.handleMessage('sidebar', { type: 'webviewReady' });
    await vi.waitFor(() => expect(sidebar.ofType('repoSnapshot')).toHaveLength(1));
    coordinator.attach(editor);
    coordinator.handleMessage('editor', { type: 'webviewReady' });
  }

  describe('in-progress operation banner actions', () => {
    it('continues the host-side operation and refreshes the snapshot', async () => {
      const snapshot = { ...MAIN_AND_FEATURE(), inProgressOperation: { kind: 'merge' as const, canSkip: false } };
      mocks.getRepoSnapshot.mockResolvedValue(snapshot);
      await openBoth();
      const snapshotCallsBefore = mocks.getRepoSnapshot.mock.calls.length;

      coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'continueOperation' },
      });

      await vi.waitFor(() => expect(mocks.continueInProgressOperation).toHaveBeenCalledWith('/repo', 'merge'));
      await vi.waitFor(() => expect(mocks.getRepoSnapshot.mock.calls.length).toBeGreaterThan(snapshotCallsBefore));
      expect(mocks.abortInProgressOperation).not.toHaveBeenCalled();
      expect(mocks.skipInProgressOperation).not.toHaveBeenCalled();
    });

    it('uses a silent abort QuickPick and respects Cancel or dismissal', async () => {
      const snapshot = { ...MAIN_AND_FEATURE(), inProgressOperation: { kind: 'merge' as const, canSkip: false } };
      mocks.getRepoSnapshot.mockResolvedValue(snapshot);
      await openBoth();
      const snapshotCallsBefore = mocks.getRepoSnapshot.mock.calls.length;

      mocks.showQuickPick.mockResolvedValueOnce('Cancel');
      coordinator.handleMessage('sidebar', { type: 'gitAction', payload: { action: 'abortOperation' } });
      await vi.waitFor(() => expect(mocks.showQuickPick).toHaveBeenCalled());
      expect(mocks.abortInProgressOperation).not.toHaveBeenCalled();

      mocks.showQuickPick.mockResolvedValueOnce(undefined);
      coordinator.handleMessage('sidebar', { type: 'gitAction', payload: { action: 'abortOperation' } });
      await vi.waitFor(() => expect(mocks.showQuickPick).toHaveBeenCalledTimes(2));
      expect(mocks.abortInProgressOperation).not.toHaveBeenCalled();

      mocks.showQuickPick.mockResolvedValueOnce({ label: 'Abort Merge' });
      coordinator.handleMessage('sidebar', { type: 'gitAction', payload: { action: 'abortOperation' } });
      await vi.waitFor(() => expect(mocks.abortInProgressOperation).toHaveBeenCalledWith('/repo', 'merge'));
      await vi.waitFor(() => expect(mocks.getRepoSnapshot.mock.calls.length).toBeGreaterThan(snapshotCallsBefore));
      expect(mocks.showQuickPick).toHaveBeenLastCalledWith(
        expect.any(Array),
        expect.objectContaining({ ignoreFocusOut: true }),
      );
    });

    it('warns and does not open a QuickPick when skip is unsupported', async () => {
      const snapshot = { ...MAIN_AND_FEATURE(), inProgressOperation: { kind: 'merge' as const, canSkip: false } };
      mocks.getRepoSnapshot.mockResolvedValue(snapshot);
      await openBoth();

      coordinator.handleMessage('sidebar', { type: 'gitAction', payload: { action: 'skipOperation' } });
      await vi.waitFor(() => expect(mocks.showWarningMessage).toHaveBeenCalledWith(
        'The current Git operation does not support skipping commits.',
      ));
      expect(mocks.showQuickPick).not.toHaveBeenCalled();
      expect(mocks.skipInProgressOperation).not.toHaveBeenCalled();
    });

    it('uses a silent skip QuickPick and respects cancellation', async () => {
      const snapshot = { ...MAIN_AND_FEATURE(), inProgressOperation: { kind: 'rebase' as const, canSkip: true } };
      mocks.getRepoSnapshot.mockResolvedValue(snapshot);
      await openBoth();
      const snapshotCallsBefore = mocks.getRepoSnapshot.mock.calls.length;

      mocks.showQuickPick.mockResolvedValueOnce('Cancel');
      coordinator.handleMessage('sidebar', { type: 'gitAction', payload: { action: 'skipOperation' } });
      await vi.waitFor(() => expect(mocks.showQuickPick).toHaveBeenCalled());
      expect(mocks.skipInProgressOperation).not.toHaveBeenCalled();

      mocks.showQuickPick.mockResolvedValueOnce({ label: 'Skip Current Commit' });
      coordinator.handleMessage('sidebar', { type: 'gitAction', payload: { action: 'skipOperation' } });
      await vi.waitFor(() => expect(mocks.skipInProgressOperation).toHaveBeenCalledWith('/repo', 'rebase'));
      await vi.waitFor(() => expect(mocks.getRepoSnapshot.mock.calls.length).toBeGreaterThan(snapshotCallsBefore));
      expect(mocks.showQuickPick).toHaveBeenLastCalledWith(
        expect.any(Array),
        expect.objectContaining({ ignoreFocusOut: true }),
      );
    });

    it('shows no-operation information and invokes no mutation methods', async () => {
      mocks.getRepoSnapshot.mockResolvedValue(MAIN_AND_FEATURE());
      await openBoth();

      coordinator.handleMessage('sidebar', { type: 'gitAction', payload: { action: 'continueOperation' } });
      coordinator.handleMessage('sidebar', { type: 'gitAction', payload: { action: 'abortOperation' } });
      coordinator.handleMessage('sidebar', { type: 'gitAction', payload: { action: 'skipOperation' } });

      await vi.waitFor(() => expect(mocks.showInformationMessage).toHaveBeenCalledWith(
        expect.stringMatching(/No in-progress Git operation/),
      ));
      expect(mocks.continueInProgressOperation).not.toHaveBeenCalled();
      expect(mocks.abortInProgressOperation).not.toHaveBeenCalled();
      expect(mocks.skipInProgressOperation).not.toHaveBeenCalled();
    });

    it('blocks continue, abort and skip in an untrusted workspace', async () => {
      mocks.isTrusted = false;
      const snapshot = { ...MAIN_AND_FEATURE(), inProgressOperation: { kind: 'cherryPick' as const, canSkip: true } };
      mocks.getRepoSnapshot.mockResolvedValue(snapshot);

      coordinator.handleMessage('sidebar', { type: 'gitAction', payload: { action: 'continueOperation' } });
      coordinator.handleMessage('sidebar', { type: 'gitAction', payload: { action: 'abortOperation' } });
      coordinator.handleMessage('sidebar', { type: 'gitAction', payload: { action: 'skipOperation' } });

      await Promise.resolve();
      expect(mocks.showQuickPick).not.toHaveBeenCalled();
      expect(mocks.continueInProgressOperation).not.toHaveBeenCalled();
      expect(mocks.abortInProgressOperation).not.toHaveBeenCalled();
      expect(mocks.skipInProgressOperation).not.toHaveBeenCalled();
    });
  });

  describe('Open Local Folder in Explorer', () => {
    it('opens only exact authorized repository and snapshot worktree folders', async () => {
      const otherRepo = '/repos/other';
      const worktreePath = '/worktrees/feature';
      mocks.discoverWorkspaceRepositories.mockResolvedValue([
        { repoRoot: '/repo', repoName: 'repo', commonDir: '/repo/.git', currentBranch: 'main' },
        { repoRoot: otherRepo, repoName: 'other', commonDir: `${otherRepo}/.git`, currentBranch: 'main' },
      ]);
      mocks.getRepoSnapshot.mockResolvedValue({
        ...MAIN_AND_FEATURE(),
        worktrees: [{
          path: worktreePath,
          headHash: sha('b'),
          branchName: 'feature',
          isDetached: false,
          isBare: false,
          isMain: false,
          isCurrent: false,
          isLocked: false,
          isPrunable: false,
        }],
      });
      await openBoth();

      for (const target of ['/repo', otherRepo, worktreePath]) {
        coordinator.handleMessage('sidebar', {
          type: 'gitAction',
          payload: { action: 'openInExplorer', target },
        });
      }
      await vi.waitFor(() => expect(mocks.openExternal).toHaveBeenCalledTimes(3));
      expect(mocks.openExternal.mock.calls.map(([uri]) => uri.fsPath)).toEqual([
        '/repo',
        otherRepo,
        worktreePath,
      ]);
    });

    it.each(['/unknown', '/repos/app-evil'])(
      'rejects an unauthorized folder without touching the OS: %s',
      async (target) => {
        mocks.discoverWorkspaceRepositories.mockResolvedValue([
          { repoRoot: '/repos/app', repoName: 'app', commonDir: '/repos/app/.git', currentBranch: 'main' },
        ]);
        mocks.getRepoSnapshot.mockResolvedValue({
          ...MAIN_AND_FEATURE(),
          repoRoot: '/repos/app',
          repoName: 'app',
        });
        await openBoth();

        coordinator.handleMessage('sidebar', {
          type: 'gitAction',
          payload: { action: 'openInExplorer', target },
        });
        await vi.waitFor(() => expect(mocks.showWarningMessage).toHaveBeenCalledWith(
          'That local folder is not a known repository or worktree.',
        ));
        expect(mocks.stat).not.toHaveBeenCalled();
        expect(mocks.openExternal).not.toHaveBeenCalled();
      },
    );

    it('warns when an authorized folder no longer exists', async () => {
      await openBoth();
      mocks.stat.mockRejectedValueOnce(new Error('ENOENT'));

      coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'openInExplorer', target: '/repo' },
      });
      await vi.waitFor(() => expect(mocks.showWarningMessage).toHaveBeenCalledWith(
        'Local folder no longer exists: /repo',
      ));
      expect(mocks.openExternal).not.toHaveBeenCalled();
    });

    it('blocks local folder opening in an untrusted workspace', () => {
      mocks.isTrusted = false;
      coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'openInExplorer', target: '/repo' },
      });
      expect(mocks.stat).not.toHaveBeenCalled();
      expect(mocks.openExternal).not.toHaveBeenCalled();
      expect(mocks.discoverWorkspaceRepositories).not.toHaveBeenCalled();
    });
  });

  describe('commit and file convenience actions', () => {
    const currentHash = sha('a');

    function snapshotWithHead(patch: Partial<RepoSnapshot> = {}): RepoSnapshot {
      const snapshot = MAIN_AND_FEATURE();
      return {
        ...snapshot,
        commits: [{ ...commitNode(currentHash), subject: 'Current subject' }],
        ...patch,
      };
    }

    it('blocks all convenience actions in an untrusted workspace', async () => {
      mocks.isTrusted = false;

      coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'amendCommit', target: currentHash },
      });
      coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'createPatch', target: currentHash },
      });
      coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'applyPatch' },
      });
      await coordinator.copyRemoteFileUrlByUri({ scheme: 'file', fsPath: '/repo/src/file.ts' } as never);

      expect(mocks.amendLastCommit).not.toHaveBeenCalled();
      expect(mocks.createCommitPatch).not.toHaveBeenCalled();
      expect(mocks.applyPatchFile).not.toHaveBeenCalled();
      expect(mocks.getRemoteUrl).not.toHaveBeenCalled();
      expect(mocks.discoverWorkspaceRepositories).not.toHaveBeenCalled();
    });

    it('confirms before amending an apparently pushed branch and aborts on Cancel', async () => {
      const snapshot = snapshotWithHead({
        localBranches: snapshotWithHead().localBranches.map((item) =>
          item.isCurrent ? { ...item, upstream: 'origin/main', ahead: 0, upstreamGone: false } : item,
        ),
      });
      mocks.getRepoSnapshot.mockResolvedValue(snapshot);
      mocks.showQuickPick.mockResolvedValueOnce('Cancel');
      await openBoth();

      coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'amendCommit', target: currentHash },
      });
      await vi.waitFor(() => expect(mocks.showQuickPick).toHaveBeenCalledWith(
        ['Amend Anyway', 'Cancel'],
        expect.objectContaining({ title: 'Amend Pushed Commit?' }),
      ));
      expect(mocks.amendLastCommit).not.toHaveBeenCalled();
      expect(mocks.showInputBox).not.toHaveBeenCalled();

      mocks.showQuickPick.mockResolvedValueOnce('Amend Anyway');
      mocks.getCommitDetails.mockResolvedValueOnce({ hash: currentHash, body: 'Current body', files: [] });
      mocks.showInputBox.mockResolvedValueOnce('New subject');
      coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'amendCommit', target: currentHash },
      });
      await vi.waitFor(() => expect(mocks.amendLastCommit).toHaveBeenCalledWith('/repo', 'New subject'));
      expect(mocks.showInputBox).toHaveBeenCalledWith(expect.objectContaining({ value: 'Current body' }));
      expect(mocks.showWarningMessage).not.toHaveBeenCalled();
    });

    it.each([
      ['ahead of upstream', { upstream: 'origin/main', ahead: 1 }],
      ['without upstream', { upstream: null, ahead: 0 }],
    ])('amends an unpushed branch %s without the pushed warning', async (_label, branchPatch) => {
      mocks.getRepoSnapshot.mockResolvedValue(snapshotWithHead({
        localBranches: snapshotWithHead().localBranches.map((item) =>
          item.isCurrent ? { ...item, ...branchPatch } : item,
        ),
      }));
      mocks.getCommitDetails.mockResolvedValue({ hash: currentHash, body: 'Current body', files: [] });
      mocks.showInputBox.mockResolvedValueOnce(undefined);
      await openBoth();

      coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'amendCommit', target: currentHash },
      });
      await vi.waitFor(() => expect(mocks.showInputBox).toHaveBeenCalledWith(
        expect.objectContaining({ value: 'Current body' }),
      ));
      expect(mocks.showQuickPick).not.toHaveBeenCalled();
      expect(mocks.amendLastCommit).not.toHaveBeenCalled();
    });

    it('calls amendLastCommit for an unpushed branch with the edited message', async () => {
      mocks.getRepoSnapshot.mockResolvedValue(snapshotWithHead({
        localBranches: snapshotWithHead().localBranches.map((item) =>
          item.isCurrent ? { ...item, upstream: null, ahead: 0 } : item,
        ),
      }));
      mocks.showInputBox.mockResolvedValueOnce('Edited body');
      await openBoth();

      coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'amendCommit', target: currentHash },
      });
      await vi.waitFor(() => expect(mocks.amendLastCommit).toHaveBeenCalledWith('/repo', 'Edited body'));
    });

    it('rejects amend on detached HEAD without invoking Git', async () => {
      mocks.getRepoSnapshot.mockResolvedValue(snapshotWithHead({ isDetachedHead: true }));
      await openBoth();
      coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'amendCommit', target: currentHash },
      });
      await vi.waitFor(() => expect(mocks.showWarningMessage).toHaveBeenCalledWith(
        'Cannot amend while HEAD is detached.',
      ));
      expect(mocks.amendLastCommit).not.toHaveBeenCalled();
    });

    it('creates and saves a patch, and cleanly exits when save is cancelled', async () => {
      mocks.getRepoSnapshot.mockResolvedValue(snapshotWithHead());
      mocks.createCommitPatch.mockResolvedValue('patch contents');
      mocks.showSaveDialog
        .mockResolvedValueOnce({ fsPath: '/repo/saved.patch' })
        .mockResolvedValueOnce(undefined);
      await openBoth();

      coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'createPatch', target: currentHash },
      });
      await vi.waitFor(() => expect(mocks.writeFile).toHaveBeenCalledWith(
        '/repo/saved.patch',
        'patch contents',
        'utf8',
      ));
      expect(mocks.createCommitPatch).toHaveBeenCalledWith('/repo', currentHash);
      expect(mocks.createCommitPatch.mock.invocationCallOrder[0])
        .toBeLessThan(mocks.showSaveDialog.mock.invocationCallOrder[0]!);

      coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'createPatch', target: currentHash },
      });
      await vi.waitFor(() => expect(mocks.showSaveDialog).toHaveBeenCalledTimes(2));
      expect(mocks.writeFile).toHaveBeenCalledTimes(1);
    });

    it('opens and applies a patch, and cleanly exits when selection is cancelled', async () => {
      await openBoth();
      mocks.showOpenDialog
        .mockResolvedValueOnce([{ fsPath: '/patches/change.patch' }])
        .mockResolvedValueOnce(undefined);

      await coordinator.applyPatch();
      expect(mocks.applyPatchFile).toHaveBeenCalledWith('/repo', '/patches/change.patch');
      await coordinator.applyPatch();
      expect(mocks.applyPatchFile).toHaveBeenCalledTimes(1);
    });

    it('copies hosted branch URLs for active-editor single and multi-line selections', async () => {
      mocks.getRepoSnapshot.mockResolvedValue(snapshotWithHead());
      mocks.getRemoteUrl.mockResolvedValue('https://github.com/owner/repo.git');
      mocks.showInformationMessage.mockResolvedValue('Open in Browser');
      await openBoth();

      mocks.activeTextEditor = {
        document: { uri: { scheme: 'file', fsPath: '/repo/src/file.ts' } },
        selection: {
          start: { line: 2, character: 4 },
          end: { line: 2, character: 8 },
          isEmpty: true,
        },
      };
      await coordinator.copyRemoteFileUrlByUri(mocks.activeTextEditor.document.uri as never);
      expect(mocks.clipboardWriteText).toHaveBeenLastCalledWith(
        'https://github.com/owner/repo/blob/main/src/file.ts#L3',
      );

      mocks.activeTextEditor.selection = {
        start: { line: 2, character: 0 },
        end: { line: 7, character: 5 },
        isEmpty: false,
      };
      await coordinator.copyRemoteFileUrlByUri(mocks.activeTextEditor.document.uri as never);
      expect(mocks.clipboardWriteText).toHaveBeenLastCalledWith(
        'https://github.com/owner/repo/blob/main/src/file.ts#L3-L8',
      );
      expect(mocks.openExternal).toHaveBeenCalledWith(expect.objectContaining({
        url: 'https://github.com/owner/repo/blob/main/src/file.ts#L3-L8',
        strict: true,
      }));
    });

    it.each([
      ['detached HEAD', '/repo/src/file.ts', true],
      ['a different repository', '/other/src/file.ts', false],
    ])('falls back to the resolved HEAD hash for %s', async (_label, filePath, detached) => {
      mocks.discoverWorkspaceRepositories.mockResolvedValue([
        { repoRoot: '/repo', repoName: 'repo', commonDir: '/repo/.git', currentBranch: 'main' },
        { repoRoot: '/other', repoName: 'other', commonDir: '/other/.git', currentBranch: 'main' },
      ]);
      mocks.getRepoSnapshot.mockResolvedValue(snapshotWithHead(detached ? { isDetachedHead: true } : {}));
      mocks.getRemoteUrl.mockResolvedValue('https://gitlab.com/group/repo.git');
      mocks.resolveCommitHash.mockResolvedValue(sha('f'));
      await openBoth();

      await coordinator.copyRemoteFileUrlByUri({ scheme: 'file', fsPath: filePath } as never);
      const repoRoot = detached ? '/repo' : '/other';
      expect(mocks.resolveCommitHash).toHaveBeenCalledWith(repoRoot, 'HEAD');
      expect(mocks.clipboardWriteText).toHaveBeenCalledWith(
        `https://gitlab.com/group/repo/-/blob/${sha('f')}/src/file.ts`,
      );
    });

    it('warns when no supported hosted remote is available', async () => {
      mocks.getRepoSnapshot.mockResolvedValue(snapshotWithHead());
      mocks.getRemoteUrl.mockResolvedValue(null);
      await openBoth();
      await coordinator.copyRemoteFileUrlByUri({ scheme: 'file', fsPath: '/repo/src/file.ts' } as never);
      expect(mocks.showWarningMessage).toHaveBeenCalledWith(
        expect.stringContaining('No supported hosted remote'),
      );
      expect(mocks.clipboardWriteText).not.toHaveBeenCalled();
    });
  });

  describe('stashFileByUri', () => {
    it('blocks file stashing in an untrusted workspace before discovery or Git calls', async () => {
      mocks.isTrusted = false;

      await coordinator.stashFileByUri({ scheme: 'file', fsPath: '/repo/src/foo.ts' } as never);

      expect(mocks.showWarningMessage).toHaveBeenCalledWith(
        'Trust this workspace in VS Code before using Git Repo & Branch Explorer. Git commands are disabled in untrusted workspaces.',
      );
      expect(mocks.discoverWorkspaceRepositories).not.toHaveBeenCalled();
      expect(mocks.getWorkingTreeFiles).not.toHaveBeenCalled();
      expect(mocks.stashPush).not.toHaveBeenCalled();
    });

    it('shows an info message and returns while another Git operation is running', async () => {
      (coordinator as unknown as { operationInProgress: boolean }).operationInProgress = true;

      await coordinator.stashFileByUri({ scheme: 'file', fsPath: '/repo/src/foo.ts' } as never);

      expect(mocks.showInformationMessage).toHaveBeenCalledWith(
        'Another Git operation is already running.',
      );
      expect(mocks.discoverWorkspaceRepositories).not.toHaveBeenCalled();
      expect(mocks.getWorkingTreeFiles).not.toHaveBeenCalled();
      expect(mocks.stashPush).not.toHaveBeenCalled();
    });

    it('returns cleanly for a missing URI or a non-file URI', async () => {
      await coordinator.stashFileByUri();
      await coordinator.stashFileByUri({ scheme: 'untitled', fsPath: 'Untitled-1' } as never);

      expect(mocks.showInformationMessage).toHaveBeenCalledTimes(2);
      expect(mocks.showInformationMessage).toHaveBeenCalledWith('Select a file on disk to stash.');
      expect(mocks.getWorkingTreeFiles).not.toHaveBeenCalled();
      expect(mocks.stashPush).not.toHaveBeenCalled();
    });

    it('shows folder information and does not call Git for a directory path', async () => {
      mocks.fsStatSync.mockImplementation(() => ({ isDirectory: () => true }));

      await coordinator.stashFileByUri({ scheme: 'file', fsPath: '/repo/src' } as never);

      expect(mocks.showInformationMessage).toHaveBeenCalledWith('Select a file (not a folder) to stash.');
      expect(mocks.discoverWorkspaceRepositories).not.toHaveBeenCalled();
      expect(mocks.getWorkingTreeFiles).not.toHaveBeenCalled();
      expect(mocks.stashPush).not.toHaveBeenCalled();
    });

    it('returns cleanly for a file outside discovered repositories, including sibling-prefix paths', async () => {
      mocks.fsStatSync.mockImplementation(() => ({ isDirectory: () => false }));
      mocks.discoverWorkspaceRepositories.mockResolvedValue([
        { repoRoot: '/repos/app', repoName: 'app', commonDir: '/repos/app/.git', currentBranch: 'main' },
      ]);

      await coordinator.stashFileByUri({ scheme: 'file', fsPath: '/repos/app-evil/file.ts' } as never);

      expect(mocks.showInformationMessage).toHaveBeenCalledWith('This file is not inside a Git repository.');
      expect(mocks.getWorkingTreeFiles).not.toHaveBeenCalled();
      expect(mocks.stashPush).not.toHaveBeenCalled();
    });

    it('reports a clean file without prompting or pushing', async () => {
      await openBoth();
      mocks.fsStatSync.mockImplementation(() => ({ isDirectory: () => false }));
      mocks.getWorkingTreeFiles.mockResolvedValue([]);

      await coordinator.stashFileByUri({ scheme: 'file', fsPath: '/repo/src/foo.ts' } as never);

      expect(mocks.getWorkingTreeFiles).toHaveBeenCalledWith('/repo');
      expect(mocks.showInformationMessage).toHaveBeenCalledWith(
        'No uncommitted changes to stash for foo.ts.',
      );
      expect(mocks.showInputBox).not.toHaveBeenCalled();
      expect(mocks.stashPush).not.toHaveBeenCalled();
    });

    it('stashes a tracked modified file with a message, refreshes the active repo, and resets busy state', async () => {
      await openBoth();
      mocks.fsStatSync.mockImplementation(() => ({ isDirectory: () => false }));
      mocks.getWorkingTreeFiles.mockResolvedValue([{
        path: 'src/foo.ts',
        indexStatus: ' ',
        worktreeStatus: 'M',
        untracked: false,
      }]);
      mocks.showInputBox.mockResolvedValue('work in progress');
      mocks.getRepoSnapshot.mockClear();

      await coordinator.stashFileByUri({ scheme: 'file', fsPath: '/repo/src/foo.ts' } as never);

      expect(mocks.showInputBox).toHaveBeenCalledWith(expect.objectContaining({
        title: 'Stash File',
        prompt: 'Optional stash message for src/foo.ts',
      }));
      expect(mocks.stashPush).toHaveBeenCalledWith('/repo', {
        includeUntracked: false,
        message: 'work in progress',
        paths: ['src/foo.ts'],
      });
      await vi.waitFor(() => expect(mocks.getRepoSnapshot).toHaveBeenCalledWith(
        '/repo',
        { skipTopLevelResolve: true },
      ));
      expect((coordinator as unknown as { operationInProgress: boolean }).operationInProgress).toBe(false);
    });

    it('omits message for a blank optional message', async () => {
      await openBoth();
      mocks.fsStatSync.mockImplementation(() => ({ isDirectory: () => false }));
      mocks.getWorkingTreeFiles.mockResolvedValue([{
        path: 'src/foo.ts',
        indexStatus: ' ',
        worktreeStatus: 'M',
        untracked: false,
      }]);
      mocks.showInputBox.mockResolvedValue('');

      await coordinator.stashFileByUri({ scheme: 'file', fsPath: '/repo/src/foo.ts' } as never);

      expect(mocks.stashPush).toHaveBeenCalledWith('/repo', {
        includeUntracked: false,
        paths: ['src/foo.ts'],
      });
    });

    it('returns cleanly when the stash message input is cancelled', async () => {
      await openBoth();
      mocks.fsStatSync.mockImplementation(() => ({ isDirectory: () => false }));
      mocks.getWorkingTreeFiles.mockResolvedValue([{
        path: 'src/foo.ts',
        indexStatus: ' ',
        worktreeStatus: 'M',
        untracked: false,
      }]);
      mocks.showInputBox.mockResolvedValue(undefined);

      await coordinator.stashFileByUri({ scheme: 'file', fsPath: '/repo/src/foo.ts' } as never);

      expect(mocks.stashPush).not.toHaveBeenCalled();
    });

    it('automatically includes untracked files in the stash', async () => {
      await openBoth();
      mocks.fsStatSync.mockImplementation(() => ({ isDirectory: () => false }));
      mocks.getWorkingTreeFiles.mockResolvedValue([{
        path: 'notes.txt',
        indexStatus: '?',
        worktreeStatus: '?',
        untracked: true,
      }]);
      mocks.showInputBox.mockResolvedValue('');

      await coordinator.stashFileByUri({ scheme: 'file', fsPath: '/repo/notes.txt' } as never);

      expect(mocks.stashPush).toHaveBeenCalledWith('/repo', {
        includeUntracked: true,
        paths: ['notes.txt'],
      });
    });

    it('stashes both original and renamed paths when either side is selected', async () => {
      await openBoth();
      mocks.fsStatSync.mockImplementation(() => ({ isDirectory: () => false }));
      const renamed = {
        path: 'new name.ts',
        originalPath: 'old name.ts',
        indexStatus: 'R',
        worktreeStatus: ' ',
        untracked: false,
      };
      mocks.getWorkingTreeFiles.mockResolvedValue([renamed]);

      for (const fsPath of ['/repo/new name.ts', '/repo/old name.ts']) {
        mocks.showInputBox.mockResolvedValueOnce('rename');
        await coordinator.stashFileByUri({ scheme: 'file', fsPath } as never);
      }

      expect(mocks.stashPush).toHaveBeenCalledTimes(2);
      expect(mocks.stashPush).toHaveBeenNthCalledWith(1, '/repo', {
        includeUntracked: false,
        message: 'rename',
        paths: ['old name.ts', 'new name.ts'],
      });
      expect(mocks.stashPush).toHaveBeenNthCalledWith(2, '/repo', {
        includeUntracked: false,
        message: 'rename',
        paths: ['old name.ts', 'new name.ts'],
      });
    });

    it('resolves a file in a linked worktree to the longest worktree root', async () => {
      mocks.getRepoSnapshot.mockResolvedValue({
        ...MAIN_AND_FEATURE(),
        worktrees: [
          {
            path: '/repo', headHash: sha('a'), branchName: 'main', isDetached: false,
            isBare: false, isMain: true, isCurrent: true, isLocked: false, isPrunable: false,
          },
          {
            path: '/repos/wt', headHash: sha('b'), branchName: 'feature', isDetached: false,
            isBare: false, isMain: false, isCurrent: false, isLocked: false, isPrunable: false,
          },
        ],
      });
      await openBoth();
      mocks.fsStatSync.mockImplementation(() => ({ isDirectory: () => false }));
      mocks.getWorkingTreeFiles.mockResolvedValue([{
        path: 'src/foo.ts',
        indexStatus: ' ',
        worktreeStatus: 'M',
        untracked: false,
      }]);
      mocks.showInputBox.mockResolvedValue('worktree stash');

      await coordinator.stashFileByUri({ scheme: 'file', fsPath: '/repos/wt/src/foo.ts' } as never);

      expect(mocks.getWorkingTreeFiles).toHaveBeenCalledWith('/repos/wt');
      expect(mocks.stashPush).toHaveBeenCalledWith('/repos/wt', {
        includeUntracked: false,
        message: 'worktree stash',
        paths: ['src/foo.ts'],
      });
    });

    it('stashes in a non-active discovered repo and notifies without clobbering the active snapshot', async () => {
      mocks.discoverWorkspaceRepositories.mockResolvedValue([
        { repoRoot: '/repo', repoName: 'repo', commonDir: '/repo/.git', currentBranch: 'main' },
        { repoRoot: '/other', repoName: 'other', commonDir: '/other/.git', currentBranch: 'dev' },
      ]);
      await openBoth();
      mocks.fsStatSync.mockImplementation(() => ({ isDirectory: () => false }));
      mocks.getWorkingTreeFiles.mockResolvedValue([{
        path: 'src/other.ts',
        indexStatus: ' ',
        worktreeStatus: 'M',
        untracked: false,
      }]);
      mocks.showInputBox.mockResolvedValue('other repo');
      const listener = vi.fn();
      coordinator.onDidRepositoryChange(listener);
      mocks.getRepoSnapshot.mockClear();

      await coordinator.stashFileByUri({ scheme: 'file', fsPath: '/other/src/other.ts' } as never);

      expect(mocks.stashPush).toHaveBeenCalledWith('/other', {
        includeUntracked: false,
        message: 'other repo',
        paths: ['src/other.ts'],
      });
      expect(listener).toHaveBeenCalledWith('/other', { isInitialLoad: false });
      expect(mocks.getRepoSnapshot).not.toHaveBeenCalled();
      expect(coordinator.getActiveRepoRoot()).toBe('/repo');
    });

    it('falls back to the active text editor URI when called without a URI', async () => {
      await openBoth();
      mocks.fsStatSync.mockImplementation(() => ({ isDirectory: () => false }));
      mocks.activeTextEditor = {
        document: { uri: { scheme: 'file', fsPath: '/repo/src/foo.ts' } },
      };
      mocks.getWorkingTreeFiles.mockResolvedValue([{
        path: 'src/foo.ts',
        indexStatus: ' ',
        worktreeStatus: 'M',
        untracked: false,
      }]);
      mocks.showInputBox.mockResolvedValue('');

      await coordinator.stashFileByUri();

      expect(mocks.getWorkingTreeFiles).toHaveBeenCalledWith('/repo');
      expect(mocks.stashPush).toHaveBeenCalledWith('/repo', {
        includeUntracked: false,
        paths: ['src/foo.ts'],
      });
    });

    it('cold-starts repository discovery before resolving and stashing a file', async () => {
      mocks.fsStatSync.mockImplementation(() => ({ isDirectory: () => false }));
      mocks.discoverWorkspaceRepositories.mockResolvedValue([
        { repoRoot: '/repo', repoName: 'repo', commonDir: '/repo/.git', currentBranch: 'main' },
      ]);
      mocks.getWorkingTreeFiles.mockResolvedValue([{
        path: 'src/cold.ts',
        indexStatus: ' ',
        worktreeStatus: 'M',
        untracked: false,
      }]);
      mocks.showInputBox.mockResolvedValue('cold start');

      await coordinator.stashFileByUri({ scheme: 'file', fsPath: '/repo/src/cold.ts' } as never);

      expect(mocks.discoverWorkspaceRepositories).toHaveBeenCalled();
      expect(mocks.getWorkingTreeFiles).toHaveBeenCalledWith('/repo');
      expect(mocks.stashPush).toHaveBeenCalledWith('/repo', {
        includeUntracked: false,
        message: 'cold start',
        paths: ['src/cold.ts'],
      });
    });
  });

  it('switches only to discovered repositories and resets repo-scoped selection', async () => {
    const diffProvider = {
      setAllowedRepoRoots: vi.fn(),
      clearAllowedRepoRoots: vi.fn(),
    };
    mocks.discoverWorkspaceRepositories.mockResolvedValue([
      { repoRoot: '/repo', repoName: 'repo', commonDir: '/repo/.git', currentBranch: 'main' },
      { repoRoot: '/other', repoName: 'other', commonDir: '/other/.git', currentBranch: 'dev' },
    ]);
    mocks.getRepoSnapshot.mockImplementation(async (root: string) => ({
      ...MAIN_AND_FEATURE(),
      repoRoot: root,
      repoName: path.basename(root),
    }));
    coordinator = new RepoCoordinator(host, diffProvider as never);
    sidebar = fakeSurface('sidebar');
    await openBoth();
    coordinator.handleMessage('sidebar', {
      type: 'syncState',
      payload: selection('refs/heads/feature', 'feature', ['refs/heads/main']),
    });

    mocks.getRepoSnapshot.mockClear();
    mocks.discoverWorkspaceRepositories.mockClear();
    coordinator.handleMessage('sidebar', {
      type: 'selectRepository',
      payload: { repoRoot: '/repo-evil' },
    });
    expect(mocks.getRepoSnapshot).not.toHaveBeenCalled();
    expect(mocks.discoverWorkspaceRepositories).not.toHaveBeenCalled();
    expect(mocks.fetchAll).not.toHaveBeenCalled();

    coordinator.handleMessage('sidebar', {
      type: 'selectRepository',
      payload: { repoRoot: '/other' },
    });
    await vi.waitFor(() => expect(coordinator.getActiveRepoRoot()).toBe('/other'));
    expect(mocks.getRepoSnapshot).toHaveBeenLastCalledWith(
      '/other',
      { skipTopLevelResolve: true },
    );
    expect(sidebar.ofType('syncState').at(-1)).toMatchObject({
      payload: { selectedBranchFullName: null, selectedBranchRef: null, pinnedBranchFullNames: [] },
    });
    expect([...diffProvider.setAllowedRepoRoots.mock.calls.at(-1)?.[0] as Iterable<string>]).toEqual([
      '/repo',
      '/other',
    ]);
    expect(mocks.createFileSystemWatcher.mock.calls.map((call) => call[0]?.base)).toEqual([
      '/repo',
      '/other',
    ]);
  });

  it('reuses the exact discovered root when Git returns a differently formatted Windows path', async () => {
    const discoveredRoot = String.raw`F:\Syncthing\Projects\Repo`;
    mocks.discoverWorkspaceRepositories.mockResolvedValue([
      {
        repoRoot: discoveredRoot,
        repoName: 'Repo',
        commonDir: String.raw`F:\Syncthing\Projects\Repo\.git`,
        currentBranch: 'main',
      },
    ]);
    mocks.getRepoSnapshot.mockResolvedValue({
      ...MAIN_AND_FEATURE(),
      repoRoot: 'f:/Syncthing/Projects/Repo',
      repoName: 'Repo',
    });

    await openBoth();

    expect(sidebar.ofType('workspaceRepos').at(-1)).toMatchObject({
      payload: { activeRepoRoot: discoveredRoot },
    });
    expect(sidebar.ofType('repoSnapshot').at(-1)).toMatchObject({
      payload: { repoRoot: discoveredRoot },
    });
    expect(coordinator.getActiveRepoRoot()).toBe(discoveredRoot);
  });

  it('finds the longest owning repository for file blame and resolves its remote', async () => {
    mocks.discoverWorkspaceRepositories.mockResolvedValue([
      { repoRoot: '/work', repoName: 'work', commonDir: '/work/.git' },
      { repoRoot: '/work/child', repoName: 'child', commonDir: '/work/child/.git' },
    ]);
    mocks.getRepoSnapshot.mockImplementation(async () => ({ ...MAIN_AND_FEATURE(), repoRoot: '/work' }));
    mocks.getGitHubRemoteUrl.mockImplementation(async (root: string) =>
      root === '/work/child' ? 'https://github.com/example/child' : 'https://github.com/example/work',
    );
    await openBoth();

    expect(coordinator.getRepoRootForFile('/work/child/src/file.ts')).toBe('/work/child');
    expect(coordinator.getRepoRootForFile('/work-sibling/file.ts')).toBeNull();
    await expect(coordinator.getGithubRemoteUrlForRepo('/work/child')).resolves.toBe(
      'https://github.com/example/child',
    );
  });

  it('matches the longest repository root without sibling collisions', async () => {
    const repoRoot = path.resolve('Repos', 'App');
    const nestedRoot = path.join(repoRoot, 'Nested');
    mocks.discoverWorkspaceRepositories.mockResolvedValue([
      { repoRoot, repoName: 'App', commonDir: path.join(repoRoot, '.git') },
      { repoRoot: nestedRoot, repoName: 'Nested', commonDir: path.join(nestedRoot, '.git') },
    ]);
    mocks.getRepoSnapshot.mockImplementation(async () => ({
      ...MAIN_AND_FEATURE(),
      repoRoot,
      repoName: 'App',
    }));
    await openBoth();

    expect(coordinator.getRepoRootForFile(path.join(nestedRoot, 'src', 'file.ts'))).toBe(nestedRoot);
    expect(coordinator.getRepoRootForFile(path.join(repoRoot, '..', 'App-evil', 'file.ts'))).toBeNull();
  });

  it.skipIf(process.platform !== 'win32')(
    'matches the longest Windows repository root case-insensitively without sibling collisions',
    async () => {
      mocks.discoverWorkspaceRepositories.mockResolvedValue([
        { repoRoot: 'C:\\Repos\\App', repoName: 'App', commonDir: 'C:\\Repos\\App\\.git' },
        { repoRoot: 'C:\\Repos\\App\\Nested', repoName: 'Nested', commonDir: 'C:\\Repos\\App\\Nested\\.git' },
      ]);
      mocks.getRepoSnapshot.mockImplementation(async () => ({
        ...MAIN_AND_FEATURE(),
        repoRoot: 'C:\\Repos\\App',
        repoName: 'App',
      }));
      await openBoth();

      expect(coordinator.getRepoRootForFile('c:\\repos\\APP\\nested\\src\\file.ts')).toBe(
        'C:\\Repos\\App\\Nested',
      );
      expect(coordinator.getRepoRootForFile('C:\\REPOS\\app-evil\\file.ts')).toBeNull();
    },
  );

  it('loads more commits single-flight and broadcasts only deduplicated appends', async () => {
    const snapshot = MAIN_AND_FEATURE();
    snapshot.commits = [commitNode(sha('a'))];
    snapshot.hasMoreCommits = true;
    mocks.getRepoSnapshot.mockResolvedValue(snapshot);
    let resolvePage: ((value: { commits: RepoSnapshot['commits']; hasMoreCommits: boolean }) => void) | undefined;
    mocks.getCommitPage.mockImplementation(
      () => new Promise((resolve) => {
        resolvePage = resolve;
      }),
    );
    await openBoth();

    coordinator.handleMessage('editor', { type: 'loadMoreCommits' });
    coordinator.handleMessage('editor', { type: 'loadMoreCommits' });
    expect(mocks.getCommitPage).toHaveBeenCalledTimes(1);
    resolvePage?.({
      commits: [commitNode(sha('a')), commitNode(sha('b'))],
      hasMoreCommits: false,
    });

    await vi.waitFor(() => expect(editor.ofType('commitsAppended')).toEqual([
      {
        type: 'commitsAppended',
        payload: { commits: [commitNode(sha('b'))], hasMoreCommits: false },
      },
    ]));
    expect(sidebar.ofType('commitsAppended')).toEqual([]);
  });

  it('queues a smart remote branch dialog and sends it to a ready editor', async () => {
      const snapshot = MAIN_AND_FEATURE();
      const remote: BranchInfo = {
        ...branch('origin/feature/pdj/foo', false),
        displayName: 'feature/pdj/foo',
        fullName: 'refs/remotes/origin/feature/pdj/foo',
        isRemote: true,
        remoteName: 'origin',
      };
      snapshot.remoteGroups = [{ remoteName: 'origin', branches: [remote] }];
      mocks.getRepoSnapshot.mockResolvedValue(snapshot);
      await openBoth();

      coordinator.handleMessage('sidebar', {
        type: 'openCreateBranchDialog',
        payload: { startPoint: remote.name, sourceKind: 'remote' },
      });

      expect(host.openPanel).toHaveBeenCalled();
      expect(editor.ofType('showCreateBranchDialog')).toContainEqual({
        type: 'showCreateBranchDialog',
        payload: {
          sourceKind: 'remote',
          startPoint: remote.fullName,
          startLabel: remote.name,
          initialName: 'feature/pdj/foo',
          remoteTrackingRef: remote.name,
          existingLocalBranches: ['main', 'feature'],
        },
      });
    });

    it('creates a branch without checkout without inspecting the worktree', async () => {
      await openBoth();
      coordinator.handleMessage('editor', {
        type: 'submitCreateBranch',
        payload: { branchName: 'topic/new', checkout: false, track: false },
      });
      await vi.waitFor(() => expect(mocks.createBranch).toHaveBeenCalledWith(
        '/repo',
        'topic/new',
        undefined,
        { checkout: false, track: false },
      ));
      expect(mocks.hasWorkingTreeChanges).not.toHaveBeenCalled();
    });

    it('stashes a dirty worktree before checking out a new branch', async () => {
      await openBoth();
      mocks.hasWorkingTreeChanges.mockResolvedValue(true);
      mocks.showQuickPick.mockResolvedValueOnce({ label: 'Stash Changes & Switch' });
      coordinator.handleMessage('editor', {
        type: 'submitCreateBranch',
        payload: { branchName: 'topic/stashed', checkout: true, track: false },
      });

      await vi.waitFor(() => expect(mocks.createBranch).toHaveBeenCalled());
      expect(mocks.stashChanges).toHaveBeenCalledWith('/repo', 'Auto-stash before creating topic/stashed');
      expect(mocks.stashChanges.mock.invocationCallOrder[0]).toBeLessThan(mocks.createBranch.mock.invocationCallOrder[0]);
    });

    it('confirms destructive discard before creating a branch', async () => {
      await openBoth();
      mocks.hasWorkingTreeChanges.mockResolvedValue(true);
      mocks.showQuickPick
        .mockResolvedValueOnce({ label: 'Discard Changes & Switch' })
        .mockResolvedValueOnce({ label: 'Yes, Discard All Changes' });
      coordinator.handleMessage('editor', {
        type: 'submitCreateBranch',
        payload: { branchName: 'topic/discard', checkout: true, track: false },
      });

      await vi.waitFor(() => expect(mocks.discardWorkingTreeChanges).toHaveBeenCalledWith('/repo'));
      expect(mocks.showQuickPick).toHaveBeenNthCalledWith(2, expect.any(Array), {
        title: 'Confirm Permanent Discard',
        placeHolder:
          'Permanently discard all uncommitted and untracked changes? This action cannot be undone.',
        ignoreFocusOut: true,
      });
    });

    it('renames a known local branch and refreshes the snapshot', async () => {
      await openBoth();
      mocks.showInputBox.mockResolvedValue('feature-renamed');
      coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'renameBranch', target: 'feature' },
      });
      await vi.waitFor(() => expect(mocks.renameLocalBranch).toHaveBeenCalledWith(
        '/repo',
        'feature',
        'feature-renamed',
      ));
  });

  it('untracks a known local branch upstream', async () => {
    const snapshot = makeSnapshot([
      { ...branch('main', true), upstream: 'origin/main' },
      branch('feature', false),
    ]);
    mocks.getRepoSnapshot.mockResolvedValue(snapshot);
    await openBoth();

    coordinator.handleMessage('sidebar', {
      type: 'gitAction',
      payload: { action: 'untrackBranch', target: 'main' },
    });

    await vi.waitFor(() => expect(mocks.unsetBranchUpstream).toHaveBeenCalledWith('/repo', 'main'));
  });

  describe('tag management', () => {
    it('creates lightweight and annotated tags from validated commit targets', async () => {
      await openBoth();
      mocks.showInputBox
        .mockResolvedValueOnce('v2-light')
        .mockResolvedValueOnce('')
        .mockResolvedValueOnce('v2-release')
        .mockResolvedValueOnce('Release notes');

      coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'createTag', target: sha('A') },
      });
      await vi.waitFor(() => expect(mocks.createTag).toHaveBeenCalledWith('/repo', 'v2-light', sha('a'), ''));

      coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'createTag', target: sha('B') },
      });
      await vi.waitFor(() => expect(mocks.createTag).toHaveBeenLastCalledWith(
        '/repo',
        'v2-release',
        sha('b'),
        'Release notes',
      ));
    });

    it('validates duplicate tag names and cancels cleanly on Escape', async () => {
      await openBoth();
      mocks.showInputBox.mockResolvedValueOnce('v1');

      coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'createTag', target: sha('a') },
      });
      await vi.waitFor(() => expect(mocks.showInputBox).toHaveBeenCalled());
      const options = mocks.showInputBox.mock.calls[0][0] as {
        validateInput: (value: string) => string | undefined;
      };
      expect(options.validateInput('v1')).toBe('A tag named "v1" already exists.');
      await vi.waitFor(() => expect(mocks.showWarningMessage).toHaveBeenCalledWith(
        'A tag named "v1" already exists.',
      ));
      expect(mocks.createTag).not.toHaveBeenCalled();

      mocks.showInputBox.mockReset();
      mocks.showInputBox.mockResolvedValueOnce(undefined);
      coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'createTag', target: sha('a') },
      });
      await vi.waitFor(() => expect(mocks.showInputBox).toHaveBeenCalled());
      expect(mocks.createTag).not.toHaveBeenCalled();
    });

    it('silently confirms or cancels local tag deletion and rejects unknown tags', async () => {
      await openBoth();
      mocks.showQuickPick.mockResolvedValueOnce({ label: 'Delete Tag' });
      coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'deleteTag', target: 'v1' },
      });
      await vi.waitFor(() => expect(mocks.deleteLocalTag).toHaveBeenCalledWith('/repo', 'v1'));
      expect(mocks.showQuickPick).toHaveBeenCalledWith(expect.any(Array), {
        title: 'Delete Local Tag',
        placeHolder: 'Delete local tag "v1"?',
        ignoreFocusOut: true,
      });

      mocks.showQuickPick.mockResolvedValueOnce({ label: 'Cancel' });
      coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'deleteTag', target: 'v1' },
      });
      await vi.waitFor(() => expect(mocks.showQuickPick).toHaveBeenCalledTimes(2));
      expect(mocks.deleteLocalTag).toHaveBeenCalledTimes(1);

      coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'deleteTag', target: 'unknown' },
      });
      await vi.waitFor(() => expect(mocks.showWarningMessage).toHaveBeenCalledWith(
        'Tag "unknown" is not available in the loaded repository.',
      ));
      expect(mocks.showQuickPick).toHaveBeenCalledTimes(2);
    });

    it('warns when no remotes exist and otherwise auto-pushes to one remote', async () => {
      await openBoth();
      coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'pushTag', target: 'v1' },
      });
      await vi.waitFor(() => expect(mocks.showWarningMessage).toHaveBeenCalledWith(
        'No remotes configured to push this tag.',
      ));
      expect(mocks.pushTag).not.toHaveBeenCalled();

      const withRemote = MAIN_AND_FEATURE();
      withRemote.remoteGroups = [{ remoteName: 'origin', branches: [] }];
      mocks.getRepoSnapshot.mockResolvedValue(withRemote);
      coordinator.handleMessage('sidebar', { type: 'requestRefresh' });
      await vi.waitFor(() => expect(sidebar.ofType('repoSnapshot').length).toBeGreaterThan(1));
      coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'pushTag', target: 'v1' },
      });
      await vi.waitFor(() => expect(mocks.pushTag).toHaveBeenCalledWith('/repo', 'origin', 'v1'));
      expect(mocks.showQuickPick).not.toHaveBeenCalled();
    });

    it('uses a silent QuickPick to select among multiple remotes', async () => {
      const snapshot = MAIN_AND_FEATURE();
      snapshot.remoteGroups = [
        { remoteName: 'origin', branches: [], providerName: 'GitHub', url: 'https://github.com/o/r' },
        { remoteName: 'upstream', branches: [], providerName: 'GitHub', url: 'https://github.com/u/r' },
      ];
      mocks.getRepoSnapshot.mockResolvedValue(snapshot);
      mocks.showQuickPick.mockResolvedValueOnce({ label: 'upstream', remoteName: 'upstream' });
      await openBoth();

      coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'pushTag', target: 'v1' },
      });
      await vi.waitFor(() => expect(mocks.pushTag).toHaveBeenCalledWith('/repo', 'upstream', 'v1'));
      expect(mocks.showQuickPick).toHaveBeenCalledWith([
        { label: 'origin', description: 'GitHub', detail: 'https://github.com/o/r', remoteName: 'origin' },
        { label: 'upstream', description: 'GitHub', detail: 'https://github.com/u/r', remoteName: 'upstream' },
      ], {
        title: 'Push Tag to Remote',
        placeHolder: 'Choose a destination for tag "v1"',
        ignoreFocusOut: true,
      });
    });
  });

  describe('commit file search', () => {
    it('returns empty matches without invoking Git in an untrusted workspace', async () => {
      await openBoth();
      mocks.isTrusted = false;

      coordinator.handleMessage('editor', {
        type: 'searchCommitsByFile',
        payload: { query: 'src/a.ts', requestId: 7 },
      });
      await vi.waitFor(() => expect(editor.ofType('fileSearchResults')).toContainEqual({
        type: 'fileSearchResults',
        payload: { query: 'src/a.ts', requestId: 7, matchingHashes: [] },
      }));
      expect(mocks.searchCommitsByFile).not.toHaveBeenCalled();
    });

    it('returns matching hashes with the originating request ID', async () => {
      const matches = [sha('a'), sha('b')];
      mocks.searchCommitsByFile.mockResolvedValue(matches);
      await openBoth();

      coordinator.handleMessage('editor', {
        type: 'searchCommitsByFile',
        payload: { query: 'src/a.ts', requestId: 8 },
      });
      await vi.waitFor(() => expect(editor.ofType('fileSearchResults')).toContainEqual({
        type: 'fileSearchResults',
        payload: { query: 'src/a.ts', requestId: 8, matchingHashes: matches },
      }));
      expect(mocks.searchCommitsByFile).toHaveBeenCalledWith('/repo', 'src/a.ts', 500);
    });

    it('falls back to empty matches when Git or validation fails', async () => {
      mocks.searchCommitsByFile.mockRejectedValue(new Error('Invalid file search query.'));
      await openBoth();

      coordinator.handleMessage('editor', {
        type: 'searchCommitsByFile',
        payload: { query: 'src/missing.ts', requestId: 9 },
      });
      await vi.waitFor(() => expect(editor.ofType('fileSearchResults')).toContainEqual({
        type: 'fileSearchResults',
        payload: { query: 'src/missing.ts', requestId: 9, matchingHashes: [] },
      }));
    });
  });

  it('shows an irreversible silent delete confirmation', async () => {
    await openBoth();
    mocks.showQuickPick.mockResolvedValueOnce({ label: 'Delete Branch "feature"' });

    coordinator.handleMessage('sidebar', {
      type: 'gitAction',
      payload: { action: 'deleteBranch', target: 'feature' },
    });

    await vi.waitFor(() => expect(mocks.deleteLocalBranch).toHaveBeenCalledWith('/repo', 'feature'));
    expect(mocks.showQuickPick).toHaveBeenCalledWith(expect.any(Array), {
      title: 'Delete Branch "feature"',
      placeHolder:
        'Warning: You are about to permanently delete local branch "feature". This action cannot be undone.',
      ignoreFocusOut: true,
    });
  });

  it('offers guided repository publish choices', async () => {
    await openBoth();
    mocks.showQuickPick.mockResolvedValueOnce({ label: 'Cancel' });

    coordinator.handleMessage('sidebar', {
      type: 'gitAction',
      payload: { action: 'publishRepository' },
    });

    await vi.waitFor(() => expect(mocks.showQuickPick).toHaveBeenCalled());
    const items = mocks.showQuickPick.mock.calls[0][0];
    expect(items.map((item: { label: string }) => item.label)).toEqual([
      'Create & Publish Repository on GitHub…',
      'Create Local Bare Remote on Disk…',
      'Add Existing Remote URL (origin)…',
      'Cancel',
    ]);
  });

  it('adds an origin remote manually from the publish workflow', async () => {
    await openBoth();
    mocks.showQuickPick.mockResolvedValueOnce({ label: 'Add Existing Remote URL (origin)…' });
    mocks.showInputBox.mockResolvedValueOnce('https://github.com/user/repo.git');

    coordinator.handleMessage('sidebar', {
      type: 'gitAction',
      payload: { action: 'publishRepository' },
    });

    await vi.waitFor(() => expect(mocks.addRemote).toHaveBeenCalledWith(
      '/repo',
      'origin',
      'https://github.com/user/repo.git',
    ));
  });

  it('auto-pages a deep reveal until the commit is found', async () => {
    const snapshot = MAIN_AND_FEATURE();
    snapshot.commits = [commitNode(indexedSha(1))];
    snapshot.hasMoreCommits = true;
    const target = indexedSha(3);
    mocks.getRepoSnapshot.mockResolvedValue(snapshot);
    mocks.getCommitPage
      .mockResolvedValueOnce({ commits: [commitNode(indexedSha(2))], hasMoreCommits: true })
      .mockResolvedValueOnce({ commits: [commitNode(target)], hasMoreCommits: false });
    await openBoth();

    coordinator.revealCommit(target);
    await vi.waitFor(() => expect(editor.ofType('revealCommit')).toEqual([
      { type: 'revealCommit', payload: { hash: target } },
    ]));
    expect(mocks.getCommitPage).toHaveBeenCalledTimes(2);
    expect(mocks.getCommitPage).toHaveBeenNthCalledWith(1, '/repo', 1);
    expect(mocks.getCommitPage).toHaveBeenNthCalledWith(2, '/repo', 2);
  });

  it('falls back to direct details after the deep reveal search cap', async () => {
    const snapshot = MAIN_AND_FEATURE();
    snapshot.commits = [commitNode(indexedSha(1))];
    snapshot.hasMoreCommits = true;
    const target = sha('f');
    mocks.getRepoSnapshot.mockResolvedValue(snapshot);
    mocks.getCommitPage.mockImplementation(async (_repoRoot: string, skip: number) => ({
      commits: [commitNode(indexedSha(skip + 1))],
      hasMoreCommits: true,
    }));
    const details = { hash: target, body: 'outside history', files: [] };
    mocks.getCommitDetails.mockResolvedValue(details);
    await openBoth();

    coordinator.revealCommit(target);
    await vi.waitFor(() => expect(editor.ofType('revealCommit')).toEqual([
      { type: 'revealCommit', payload: { hash: target, outsideGraph: true } },
    ]));
    expect(mocks.getCommitPage).toHaveBeenCalledTimes(10);
    expect(editor.ofType('commitDetails')).toContainEqual({ type: 'commitDetails', payload: details });
  });

  it('reveals a valid commit immediately and normalizes uppercase hashes', async () => {
    const snapshot = MAIN_AND_FEATURE();
    snapshot.commits = [commitNode(sha('a'))];
    mocks.getRepoSnapshot.mockResolvedValue(snapshot);
    await openBoth();
    coordinator.revealCommit('A'.repeat(40));
    expect(editor.ofType('revealCommit')).toEqual([
      { type: 'revealCommit', payload: { hash: 'a'.repeat(40) } },
    ]);
  });

  it('rejects invalid revealCommit hashes without dispatching', async () => {
    await openBoth();
    for (const hash of ['abc123', '--all', 'g'.repeat(40), 'a'.repeat(39), 'a'.repeat(41), 'a'.repeat(63), 'a'.repeat(65)]) {
      coordinator.revealCommit(hash);
    }
    expect(editor.ofType('revealCommit')).toEqual([]);
  });

  it('queues a reveal during cold start and flushes after the editor snapshot loads', async () => {
    const uppercaseSha256 = 'A'.repeat(64);
    mocks.getCommitDetails.mockResolvedValue({ hash: 'a'.repeat(64), body: 'details', files: [] });
    coordinator.revealCommit(uppercaseSha256);
    expect(editor.ofType('revealCommit')).toEqual([]);

    coordinator.attach(editor);
    coordinator.handleMessage('editor', { type: 'webviewReady' });
    await vi.waitFor(() => expect(editor.ofType('revealCommit')).toEqual([
      { type: 'revealCommit', payload: { hash: 'a'.repeat(64), outsideGraph: true } },
    ]));
  });

  it('waits for editor readiness before revealing into a cached snapshot', async () => {
    const hash = 'b'.repeat(40);
    coordinator.attach(sidebar);
    coordinator.handleMessage('sidebar', { type: 'webviewReady' });
    await vi.waitFor(() => expect(sidebar.ofType('repoSnapshot')).toHaveLength(1));

    coordinator.attach(editor);
    coordinator.revealCommit(hash);
    expect(editor.ofType('revealCommit')).toEqual([]);

    coordinator.handleMessage('editor', { type: 'webviewReady' });
    await vi.waitFor(() => expect(editor.ofType('revealCommit')).toHaveLength(1));
    const messageTypes = editor.messages.map((message) => message.type);
    const snapshotIndex = messageTypes.indexOf('repoSnapshot');
    const revealIndex = messageTypes.indexOf('revealCommit');
    expect(snapshotIndex).toBeGreaterThanOrEqual(0);
    expect(revealIndex).toBeGreaterThan(snapshotIndex);
    expect(editor.ofType('revealCommit')).toEqual([
      { type: 'revealCommit', payload: { hash, outsideGraph: true } },
    ]);

    coordinator.handleMessage('editor', { type: 'webviewReady' });
    expect(editor.ofType('revealCommit')).toHaveLength(1);
  });

  it('notifies repository-change listeners until their disposable is invoked', async () => {
    const listener = vi.fn();
    const registration = coordinator.onDidRepositoryChange(listener);
    await openBoth();
    await vi.waitFor(() => expect(listener).toHaveBeenCalledWith(
      '/repo',
      { isInitialLoad: true },
    ));

    registration.dispose();
    await vi.waitFor(() => expect(coordinator.getActiveRepoRoot()).toBe('/repo'));
    mocks.getRepoSnapshot.mockImplementation(async () => makeSnapshot([branch('main', false), branch('feature', true)]));
    coordinator.handleMessage('editor', { type: 'requestRefresh' });
    await vi.waitFor(() => expect(editor.ofType('repoSnapshot')).toHaveLength(2));
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('rejects invalid GitHub commit hashes and blocks opening in untrusted workspaces', async () => {
    await expect(coordinator.openCommitOnGitHubByHash('not-a-hash')).resolves.toBe(false);
    expect(mocks.openGitHubCommit).not.toHaveBeenCalled();

    mocks.isTrusted = false;
    await expect(coordinator.openCommitOnGitHubByHash('A'.repeat(40))).resolves.toBe(false);
    expect(mocks.openGitHubCommit).not.toHaveBeenCalled();
  });

  it('opens a valid commit on GitHub only with a loaded GitHub remote', async () => {
    mocks.getGitHubRemoteUrl.mockResolvedValue('https://github.com/owner/repo');
    await openBoth();
    await expect(coordinator.openCommitOnGitHubByHash('A'.repeat(40))).resolves.toBe(true);
    expect(mocks.openGitHubCommit).toHaveBeenCalledWith(
      'https://github.com/owner/repo',
      'a'.repeat(40),
    );
  });

  it('loads once and gives the sidebar tree and the editor timeline the same snapshot', async () => {
    await openBoth();
    expect(mocks.getRepoSnapshot).toHaveBeenCalledTimes(1);
    for (const surface of [sidebar, editor]) {
      expect(surface.messages.map((m) => m.type).slice(0, 3)).toEqual(['initState', 'workspaceRepos', 'repoSnapshot']);
    }
    expect(sidebar.ofType('repoSnapshot')[0]).toEqual(editor.ofType('repoSnapshot')[0]);
    expect(host.onCurrentBranchChange).toHaveBeenCalledWith('main');
  });

  it('coalesces passive startup loads and queues one trailing invalidating reload', async () => {
    let finishFirst: ((snapshot: RepoSnapshot) => void) | undefined;
    mocks.getRepoSnapshot
      .mockImplementationOnce(() => new Promise<RepoSnapshot>((resolve) => {
        finishFirst = resolve;
      }))
      .mockResolvedValueOnce(MAIN_AND_FEATURE());

    coordinator.attach(sidebar);
    coordinator.handleMessage('sidebar', { type: 'webviewReady' });
    await vi.waitFor(() => expect(mocks.getRepoSnapshot).toHaveBeenCalledTimes(1));
    coordinator.attach(editor);
    coordinator.handleMessage('editor', { type: 'webviewReady' });
    coordinator.refresh();
    expect(mocks.getRepoSnapshot).toHaveBeenCalledTimes(1);

    coordinator.handleMessage('sidebar', { type: 'requestRefresh' });
    coordinator.handleMessage('editor', { type: 'requestRefresh' });
    expect(mocks.getRepoSnapshot).toHaveBeenCalledTimes(1);
    finishFirst?.(MAIN_AND_FEATURE());

    await vi.waitFor(() => expect(mocks.getRepoSnapshot).toHaveBeenCalledTimes(2));
    await vi.waitFor(() => expect(editor.ofType('repoSnapshot')).toHaveLength(1));
  });

  it('publishes integrations from snapshot remote metadata without extra remote Git calls', async () => {
    mocks.getRepoSnapshot.mockResolvedValue({
      ...MAIN_AND_FEATURE(),
      remotes: ['origin'],
      remoteGroups: [{
        remoteName: 'origin',
        url: 'git@github.com:example/project.git',
        destinationKind: 'hosted',
        providerName: 'GitHub',
        branches: [],
      }],
    });

    await openBoth();

    expect(mocks.getRemoteUrl).not.toHaveBeenCalled();
    expect(mocks.getGitHubRemoteUrl).not.toHaveBeenCalled();
    expect(editor.ofType('integrationsInfo').at(-1)).toMatchObject({
      payload: {
        githubRemoteUrl: 'https://github.com/example/project',
        remoteWebUrl: 'https://github.com/example/project',
        remoteProvider: 'github',
      },
    });
  });

  it('keeps full commits for both snapshots because the sidebar consumes commit state', async () => {
    const snapshot = MAIN_AND_FEATURE();
    snapshot.commits = [commitNode(sha('a'))];
    mocks.getRepoSnapshot.mockResolvedValue(snapshot);

    await openBoth();

    expect(sidebar.ofType('repoSnapshot').at(-1)).toMatchObject({
      payload: { commits: snapshot.commits },
    });
    expect(editor.ofType('repoSnapshot').at(-1)).toMatchObject({
      payload: { commits: snapshot.commits },
    });
  });

  it('does not load or run Git commands in an untrusted workspace, then retries after trust', async () => {
    mocks.isTrusted = false;
    coordinator.attach(sidebar);
    coordinator.handleMessage('sidebar', { type: 'webviewReady' });

    expect(mocks.getRepoSnapshot).not.toHaveBeenCalled();
    expect(mocks.discoverWorkspaceRepositories).not.toHaveBeenCalled();
    expect(sidebar.ofType('repoError')).toContainEqual({
      type: 'repoError',
      payload: { code: 'UNTRUSTED_WORKSPACE', message: expect.stringContaining('Trust this workspace') },
    });

    mocks.isTrusted = true;
    for (const listener of mocks.trustGrantedListeners) {
      listener();
    }
    await vi.waitFor(() => expect(mocks.getRepoSnapshot).toHaveBeenCalledTimes(1));
  });

  it('authorizes diffs for every discovered repository', async () => {
    const diffProvider = {
      setAllowedRepoRoots: vi.fn(),
      clearAllowedRepoRoots: vi.fn(),
    };
    mocks.discoverWorkspaceRepositories.mockResolvedValue([
      { repoRoot: '/repo', repoName: 'repo', commonDir: '/repo/.git' },
      { repoRoot: '/other', repoName: 'other', commonDir: '/other/.git' },
    ]);
    coordinator = new RepoCoordinator(host, diffProvider as never);
    coordinator.attach(sidebar);
    coordinator.handleMessage('sidebar', { type: 'webviewReady' });
    await vi.waitFor(() => expect(diffProvider.setAllowedRepoRoots).toHaveBeenCalledTimes(1));
    expect([...diffProvider.setAllowedRepoRoots.mock.calls[0]?.[0] as Iterable<string>]).toEqual([
      '/repo',
      '/other',
    ]);
  });

  it('recovers from an empty workspace when a Git folder is added', async () => {
    const diffProvider = {
      setAllowedRepoRoots: vi.fn(),
      clearAllowedRepoRoots: vi.fn(),
    };
    mocks.workspaceFolders = [];
    mocks.getConfiguration.mockImplementation(() => ({
      get: (_key: string, fallback: unknown) => fallback,
    }));
    mocks.discoverWorkspaceRepositories.mockResolvedValueOnce([]);
    coordinator = new RepoCoordinator(host, diffProvider as never);
    coordinator.attach(sidebar);
    coordinator.handleMessage('sidebar', { type: 'webviewReady' });
    await vi.waitFor(() => expect(sidebar.ofType('repoError')).toHaveLength(1));

    mocks.workspaceFolders = [{ name: 'added', uri: { fsPath: '/added' } }];
    mocks.discoverWorkspaceRepositories.mockResolvedValueOnce([{
      repoRoot: '/added',
      repoName: 'added',
      commonDir: '/added/.git',
      currentBranch: 'main',
    }]);
    mocks.getRepoSnapshot.mockResolvedValueOnce({ ...MAIN_AND_FEATURE(), repoRoot: '/added', repoName: 'added' });
    mocks.workspaceFolderListeners.at(-1)?.({
      added: [{ name: 'added', uri: { fsPath: '/added' } }],
      removed: [],
    });

    await vi.waitFor(() => expect(sidebar.ofType('repoSnapshot')).toHaveLength(1));
    expect(coordinator.getActiveRepoRoot()).toBe('/added');
    expect([...diffProvider.setAllowedRepoRoots.mock.calls.at(-1)?.[0] as Iterable<string>]).toEqual(['/added']);
    expect(sidebar.ofType('workspaceRepos').at(-1)).toEqual({
      type: 'workspaceRepos',
      payload: {
        activeRepoRoot: '/added',
        repos: [{
          repoRoot: '/added',
          repoName: 'added',
          commonDir: '/added/.git',
          currentBranch: 'main',
          isWorkspaceFolder: true,
        }],
      },
    });
  });

  it('discovers an Untitled multi-root workspace and recovers an editor-only surface', async () => {
    const diffProvider = {
      setAllowedRepoRoots: vi.fn(),
      clearAllowedRepoRoots: vi.fn(),
    };
    const demo = 'F:\\Syncthing\\TestRepos\\demo-app';
    const origin = 'F:\\Syncthing\\TestRepos\\origin-clone';
    mocks.workspaceFolders = [];
    mocks.getConfiguration.mockImplementation(() => ({
      get: (_key: string, fallback: unknown) => fallback,
    }));
    mocks.discoverWorkspaceRepositories
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{
        repoRoot: demo,
        repoName: 'demo-app',
        commonDir: `${demo}\\.git`,
      }])
      .mockResolvedValueOnce([
        { repoRoot: demo, repoName: 'demo-app', commonDir: `${demo}\\.git` },
        { repoRoot: origin, repoName: 'origin-clone', commonDir: `${origin}\\.git` },
      ]);
    mocks.getRepoSnapshot.mockImplementation(async (repoRoot: string) => ({
      ...MAIN_AND_FEATURE(),
      repoRoot,
      repoName: path.win32.basename(repoRoot),
    }));

    coordinator = new RepoCoordinator(host, diffProvider as never);
    coordinator.attach(editor);
    coordinator.handleMessage('editor', { type: 'webviewReady' });
    await vi.waitFor(() => expect(editor.ofType('repoError')).toHaveLength(1));
    coordinator.detach(editor);

    mocks.workspaceFolders = [{ name: 'demo-app', uri: { fsPath: demo } }];
    mocks.workspaceFolderListeners.at(-1)?.({
      added: [{ name: 'demo-app', uri: { fsPath: demo } }],
      removed: [],
    });
    await vi.waitFor(() => expect(coordinator.getActiveRepoRoot()).toBe(demo));

    mocks.workspaceFolders = [
      { name: 'demo-app', uri: { fsPath: demo } },
      { name: 'origin-clone', uri: { fsPath: origin } },
    ];
    mocks.workspaceFolderListeners.at(-1)?.({
      added: [{ name: 'origin-clone', uri: { fsPath: origin } }],
      removed: [],
    });
    await vi.waitFor(() => expect(
      [...diffProvider.setAllowedRepoRoots.mock.calls.at(-1)?.[0] as Iterable<string>],
    ).toEqual([demo, origin]));

    editor = fakeSurface('editor');
    coordinator.attach(editor);
    coordinator.handleMessage('editor', { type: 'webviewReady' });

    expect(mocks.discoverWorkspaceRepositories).toHaveBeenNthCalledWith(1, [], '');
    expect(mocks.discoverWorkspaceRepositories).toHaveBeenNthCalledWith(2, [demo], '');
    expect(mocks.discoverWorkspaceRepositories).toHaveBeenNthCalledWith(3, [demo, origin], '');
    expect(coordinator.getActiveRepoRoot()).toBe(demo);
    expect([...diffProvider.setAllowedRepoRoots.mock.calls.at(-1)?.[0] as Iterable<string>]).toEqual([
      demo,
      origin,
    ]);
    expect(editor.ofType('workspaceRepos').at(-1)).toEqual({
      type: 'workspaceRepos',
      payload: {
        activeRepoRoot: demo,
        repos: [
          {
            repoRoot: demo,
            repoName: 'demo-app',
            commonDir: `${demo}\\.git`,
            isWorkspaceFolder: true,
          },
          {
            repoRoot: origin,
            repoName: 'origin-clone',
            commonDir: `${origin}\\.git`,
            isWorkspaceFolder: true,
          },
        ],
      },
    });
    expect(editor.ofType('repoSnapshot').at(-1)).toMatchObject({ payload: { repoRoot: demo } });
    expect(editor.ofType('repoError')).toHaveLength(0);
  });

  it('falls back to a remaining repository after the active workspace folder is removed', async () => {
    mocks.workspaceFolders = [
      { name: 'repo', uri: { fsPath: '/repo' } },
      { name: 'other', uri: { fsPath: '/other' } },
    ];
    mocks.discoverWorkspaceRepositories.mockResolvedValueOnce([
      { repoRoot: '/repo', repoName: 'repo', commonDir: '/repo/.git' },
      { repoRoot: '/other', repoName: 'other', commonDir: '/other/.git' },
    ]);
    mocks.getRepoSnapshot.mockImplementation(async (root: string) => ({
      ...MAIN_AND_FEATURE(),
      repoRoot: root,
      repoName: path.basename(root),
    }));
    await openBoth();

    mocks.workspaceFolders = [{ name: 'other', uri: { fsPath: '/other' } }];
    mocks.discoverWorkspaceRepositories.mockResolvedValueOnce([{
      repoRoot: '/other',
      repoName: 'other',
      commonDir: '/other/.git',
    }]);
    mocks.workspaceFolderListeners.at(-1)?.({
      added: [],
      removed: [{ name: 'repo', uri: { fsPath: '/repo' } }],
    });

    await vi.waitFor(() => expect(coordinator.getActiveRepoRoot()).toBe('/other'));
    expect(sidebar.ofType('repoSnapshot').at(-1)).toMatchObject({
      payload: { repoRoot: '/other' },
    });
  });

  it('does not mark repositories discovered beneath a configured root as workspace folders', async () => {
    mocks.discoverWorkspaceRepositories.mockResolvedValue([{
      repoRoot: '/repo/nested',
      repoName: 'nested',
      commonDir: '/repo/nested/.git',
    }]);
    mocks.getRepoSnapshot.mockResolvedValue({ ...MAIN_AND_FEATURE(), repoRoot: '/repo/nested' });
    await openBoth();

    expect(sidebar.ofType('workspaceRepos').at(-1)).toMatchObject({
      payload: {
        repos: [{ repoRoot: '/repo/nested', isWorkspaceFolder: false }],
      },
    });
  });

  it('emits the empty-workspace error after removing the final repository folder', async () => {
    await openBoth();
    mocks.workspaceFolders = [];
    mocks.discoverWorkspaceRepositories.mockResolvedValueOnce([]);
    mocks.workspaceFolderListeners.at(-1)?.({
      added: [],
      removed: [{ name: 'repo', uri: { fsPath: '/repo' } }],
    });

    await vi.waitFor(() => expect(coordinator.getActiveRepoRoot()).toBeNull());
    expect(sidebar.ofType('repoError').at(-1)).toEqual({
      type: 'repoError',
      payload: { code: 'NO_WORKSPACE', message: 'Open a folder that contains a Git repository.' },
    });
  });

  it('blocks every refresh, mutation, detail and diff request while untrusted and clears diff authorization', async () => {
    mocks.isTrusted = false;
    const diffProvider = {
      setAllowedRepoRoots: vi.fn(),
      clearAllowedRepoRoots: vi.fn(),
    };
    coordinator = new RepoCoordinator(host, diffProvider as never);
    coordinator.attach(sidebar);

    coordinator.handleMessage('sidebar', { type: 'requestRefresh' });
    coordinator.handleMessage('sidebar', { type: 'checkoutBranch', payload: { branchName: 'main' } });
    for (const action of [
      'fetch',
      'fetchTracked',
      'pull',
      'push',
      'createBranch',
      'merge',
      'rebase',
      'cherryPick',
      'revert',
      'revertMerge',
      'deleteBranch',
      'checkoutRemoteBranch',
      'resetMixed',
      'resetHard',
    ]) {
      coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload:
          action === 'merge' || action === 'rebase' || action === 'deleteBranch' || action === 'checkoutRemoteBranch'
            ? { action, target: 'main' }
            : action === 'cherryPick' || action === 'revert'
              ? { action, target: sha('a') }
              : action === 'revertMerge' || action === 'resetMixed' || action === 'resetHard'
                ? { action, target: sha('a') }
              : { action },
      });
    }
    coordinator.handleMessage('sidebar', { type: 'requestCommitDetails', payload: { hash: sha('a') } });
    coordinator.handleMessage('sidebar', {
      type: 'openFileDiff',
      payload: { hash: sha('a'), filePath: 'src/a.ts', status: 'M' },
    });

    expect(mocks.getRepoSnapshot).not.toHaveBeenCalled();
    for (const method of [
      mocks.checkoutBranch,
      mocks.fetchAll,
      mocks.fetchTrackedBranches,
      mocks.pullCurrentBranch,
      mocks.pushCurrentBranch,
      mocks.createBranch,
      mocks.mergeBranch,
      mocks.rebaseOnto,
      mocks.cherryPickCommit,
      mocks.revertCommit,
      mocks.deleteLocalBranch,
      mocks.checkoutRemoteBranch,
      mocks.resetCurrentBranch,
      mocks.revertMergeCommit,
      mocks.getCommitDetails,
      mocks.openCommitFileDiff,
    ]) {
      expect(method).not.toHaveBeenCalled();
    }
    expect(diffProvider.clearAllowedRepoRoots).toHaveBeenCalled();
    expect(sidebar.ofType('repoError')).not.toHaveLength(0);
  });

  it('aborts reset when the modal is cancelled', async () => {
    await openBoth();
    mocks.showWarningMessage.mockResolvedValueOnce(undefined);

    coordinator.handleMessage('sidebar', {
      type: 'gitAction',
      payload: { action: 'resetHard', target: 'refs/heads/feature' },
    });
    await vi.waitFor(() => expect(mocks.showWarningMessage).toHaveBeenCalledWith(
      expect.stringContaining('permanently discarded'),
      { modal: true },
      'Delete Changes (--hard)',
    ));
    expect(mocks.resetCurrentBranch).not.toHaveBeenCalled();
  });

  it.each([
    ['resetMixed', 'mixed', 'Reset (Keep Changes)'],
    ['resetHard', 'hard', 'Delete Changes (--hard)'],
  ] as const)('confirms %s and resolves the canonical ref before Git', async (action, mode, button) => {
    await openBoth();
    mocks.showWarningMessage.mockResolvedValueOnce(button);

    coordinator.handleMessage('sidebar', {
      type: 'gitAction',
      payload: { action, target: 'refs/heads/feature' },
    });
    await vi.waitFor(() => expect(mocks.resetCurrentBranch).toHaveBeenCalledWith('/repo', 'refs/heads/feature', mode));
  });

  it('blocks reset on detached HEAD', async () => {
    const detached = { ...MAIN_AND_FEATURE(), isDetachedHead: true };
    mocks.getRepoSnapshot.mockImplementation(async () => detached);
    await openBoth();

    coordinator.handleMessage('sidebar', {
      type: 'gitAction',
      payload: { action: 'resetMixed', target: 'refs/heads/feature' },
    });
    await vi.waitFor(() => expect(mocks.showWarningMessage).toHaveBeenCalledWith(
      'Check out a branch before resetting the current branch.',
    ));
    expect(mocks.resetCurrentBranch).not.toHaveBeenCalled();
  });

  it('rejects revertMerge for a non-merge commit', async () => {
    const snap = {
      ...MAIN_AND_FEATURE(),
      commits: [{ ...commitNode(sha('c')), parents: [sha('a')] }],
    };
    mocks.getRepoSnapshot.mockImplementation(async () => snap);
    await openBoth();

    coordinator.handleMessage('editor', {
      type: 'gitAction',
      payload: { action: 'revertMerge', target: sha('c') },
    });
    await vi.waitFor(() => expect(mocks.showWarningMessage).toHaveBeenCalledWith(
      'Revert Merge requires a merge commit from the loaded repository history.',
    ));
    expect(mocks.revertMergeCommit).not.toHaveBeenCalled();
  });

  it('confirms and executes merge revert with mainline 1', async () => {
    const snap = {
      ...MAIN_AND_FEATURE(),
      commits: [{ ...commitNode(sha('c')), parents: [sha('a'), sha('b')] }],
    };
    mocks.getRepoSnapshot.mockImplementation(async () => snap);
    await openBoth();
    mocks.showWarningMessage.mockResolvedValueOnce('Revert Merge');

    coordinator.handleMessage('editor', {
      type: 'gitAction',
      payload: { action: 'revertMerge', target: sha('c') },
    });
    await vi.waitFor(() => expect(mocks.revertMergeCommit).toHaveBeenCalledWith('/repo', sha('c'), 1));
  });

  it('aborts merge revert when confirmation is cancelled', async () => {
    const snap = {
      ...MAIN_AND_FEATURE(),
      commits: [{ ...commitNode(sha('c')), parents: [sha('a'), sha('b')] }],
    };
    mocks.getRepoSnapshot.mockImplementation(async () => snap);
    await openBoth();
    mocks.showWarningMessage.mockResolvedValueOnce(undefined);

    coordinator.handleMessage('editor', {
      type: 'gitAction',
      payload: { action: 'revertMerge', target: sha('c') },
    });
    await vi.waitFor(() => expect(mocks.showWarningMessage).toHaveBeenCalledWith(
      expect.stringContaining('mainline parent 1'),
      { modal: true },
      'Revert Merge',
    ));
    expect(mocks.revertMergeCommit).not.toHaveBeenCalled();
  });

  it('forwards a selection to the other view only, never echoing it to the sender', async () => {
    await openBoth();
    const picked = selection('refs/heads/feature', 'feature', ['refs/heads/main']);
    coordinator.handleMessage('sidebar', { type: 'syncState', payload: picked });

    expect(editor.ofType('syncState')).toEqual([
      { type: 'syncState', payload: selection(null, null) },
      { type: 'syncState', payload: picked },
    ]);
    expect(sidebar.ofType('syncState')).toEqual([]);

    const cleared = selection(null, null);
    coordinator.handleMessage('editor', { type: 'syncState', payload: cleared });
    expect(sidebar.ofType('syncState')).toEqual([{ type: 'syncState', payload: cleared }]);
    expect(editor.ofType('syncState')).toHaveLength(2);
  });

  it('does not rebroadcast a selection that is already current', async () => {
    await openBoth();
    const picked = selection('refs/tags/v1', 'v1');
    coordinator.handleMessage('sidebar', { type: 'syncState', payload: picked });
    coordinator.handleMessage('sidebar', { type: 'syncState', payload: picked });
    expect(editor.ofType('syncState')).toHaveLength(2);
  });

  it('corrects a selection that names refs the repository does not have', async () => {
    await openBoth();
    coordinator.handleMessage('sidebar', {
      type: 'syncState',
      payload: selection('refs/heads/ghost', 'ghost', ['refs/heads/feature', 'refs/heads/ghost']),
    });
    const corrected = selection(null, null, ['refs/heads/feature']);
    expect(sidebar.ofType('syncState')).toEqual([{ type: 'syncState', payload: corrected }]);
    expect(editor.ofType('syncState')).toEqual([
      { type: 'syncState', payload: selection(null, null) },
      { type: 'syncState', payload: corrected },
    ]);
  });

  it('drops malformed or forged messages without touching state or Git', async () => {
    await openBoth();
    coordinator.handleMessage('sidebar', { type: 'syncState', payload: selection('--force', '--force') });
    coordinator.handleMessage('sidebar', { type: 'gitAction', payload: { action: 'merge', target: '--upload-pack=x' } });
    coordinator.handleMessage('sidebar', { type: 'nope' });
    coordinator.handleMessage('sidebar', 'not an object');
    expect(editor.ofType('syncState')).toEqual([
      { type: 'syncState', payload: selection(null, null) },
    ]);
    expect(mocks.showWarningMessage).not.toHaveBeenCalled();
  });

  it('brings a view that opens later up to date, including the current selection', async () => {
    coordinator.attach(sidebar);
    coordinator.handleMessage('sidebar', { type: 'webviewReady' });
    await vi.waitFor(() => expect(sidebar.ofType('repoSnapshot')).toHaveLength(1));
    const picked = selection('refs/heads/feature', 'feature', ['refs/heads/feature']);
    coordinator.handleMessage('sidebar', { type: 'syncState', payload: picked });

    coordinator.attach(editor);
    coordinator.handleMessage('editor', { type: 'webviewReady' });

    expect(editor.messages.map((m) => m.type)).toEqual(['initState', 'workspaceRepos', 'repoSnapshot', 'syncState', 'integrationsInfo']);
    expect(editor.ofType('syncState')[0]).toEqual({ type: 'syncState', payload: picked });
    // The cached snapshot is replayed instead of re-running Git.
    expect(mocks.getRepoSnapshot).toHaveBeenCalledTimes(1);
  });

  it('keeps the selection reconciled when a refresh removes the selected branch', async () => {
    await openBoth();
    coordinator.handleMessage('sidebar', {
      type: 'syncState',
      payload: selection('refs/heads/feature', 'feature', ['refs/heads/feature']),
    });
    mocks.getRepoSnapshot.mockImplementation(async () => makeSnapshot([branch('main', true)]));
    coordinator.handleMessage('editor', { type: 'requestRefresh' });
    await vi.waitFor(() => expect(editor.ofType('repoSnapshot')).toHaveLength(2));

    const late = fakeSurface('editor');
    coordinator.attach(late);
    coordinator.handleMessage('editor', { type: 'webviewReady' });
    expect(late.ofType('syncState')).toEqual([{ type: 'syncState', payload: selection(null, null) }]);
  });

  it('mirrors a checkout started in the sidebar as busy status on both views, then refreshes both', async () => {
    await openBoth();
    mocks.getRepoSnapshot.mockImplementation(async () => makeSnapshot([branch('main', false), branch('feature', true)]));
    coordinator.handleMessage('sidebar', { type: 'checkoutBranch', payload: { branchName: 'feature' } });

    await vi.waitFor(() => expect(editor.ofType('repoSnapshot')).toHaveLength(2));
    expect(mocks.checkoutBranch).toHaveBeenCalledWith('/repo', 'feature');
    for (const surface of [sidebar, editor]) {
      const statuses = surface.ofType('actionStatus').map((m) => (m.type === 'actionStatus' ? m.payload.busy : null));
      expect(statuses).toEqual([true, false]);
    }
    expect(host.onCurrentBranchChange).toHaveBeenLastCalledWith('feature');
  });

  describe('dirty branch switching', () => {
    const withRemote = (): RepoSnapshot => {
      const snapshot = MAIN_AND_FEATURE();
      const remote: BranchInfo = {
        ...branch('origin/topic', false),
        displayName: 'topic',
        fullName: 'refs/remotes/origin/topic',
        isRemote: true,
        remoteName: 'origin',
      };
      snapshot.remoteGroups = [{ remoteName: 'origin', branches: [remote] }];
      return snapshot;
    };

    const checkoutRemote = async (): Promise<void> => {
      mocks.showInputBox.mockResolvedValue('topic-local');
      coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'checkoutRemoteBranch', target: 'origin/topic' },
      });
    };

    it('cancels local and remote switching without invoking checkout', async () => {
      mocks.getRepoSnapshot.mockResolvedValue(withRemote());
      await openBoth();
      mocks.hasWorkingTreeChanges.mockResolvedValue(true);
      mocks.showQuickPick.mockResolvedValueOnce({ label: 'Cancel' });
      coordinator.handleMessage('sidebar', {
        type: 'checkoutBranch',
        payload: { branchName: 'feature' },
      });
      await vi.waitFor(() => expect(mocks.showQuickPick).toHaveBeenCalledTimes(1));
      expect(mocks.checkoutBranch).not.toHaveBeenCalled();

      mocks.showQuickPick.mockResolvedValueOnce({ label: 'Cancel' });
      await checkoutRemote();
      await vi.waitFor(() => expect(mocks.showQuickPick).toHaveBeenCalledTimes(2));
      expect(mocks.checkoutRemoteBranch).not.toHaveBeenCalled();
    });

    it('brings dirty changes to local and remote target branches', async () => {
      mocks.getRepoSnapshot.mockResolvedValue(withRemote());
      await openBoth();
      mocks.hasWorkingTreeChanges.mockResolvedValue(true);
      mocks.showQuickPick.mockResolvedValueOnce({ label: 'Bring Changes to Target Branch' });
      coordinator.handleMessage('sidebar', {
        type: 'checkoutBranch',
        payload: { branchName: 'feature' },
      });
      await vi.waitFor(() => expect(mocks.checkoutBranch).toHaveBeenCalledWith('/repo', 'feature'));
      expect(mocks.stashChanges).not.toHaveBeenCalled();
      expect(mocks.discardWorkingTreeChanges).not.toHaveBeenCalled();

      mocks.showQuickPick.mockResolvedValueOnce({ label: 'Bring Changes to New Tracking Branch' });
      await checkoutRemote();
      await vi.waitFor(() => expect(mocks.checkoutRemoteBranch).toHaveBeenCalledWith(
        '/repo',
        'origin/topic',
        'topic-local',
      ));
    });

    it('stashes inside the same local and remote checkout operation', async () => {
      mocks.getRepoSnapshot.mockResolvedValue(withRemote());
      await openBoth();
      mocks.hasWorkingTreeChanges.mockResolvedValue(true);
      mocks.showQuickPick.mockResolvedValueOnce({ label: 'Stash Changes & Switch' });
      coordinator.handleMessage('sidebar', {
        type: 'checkoutBranch',
        payload: { branchName: 'feature' },
      });
      await vi.waitFor(() => expect(mocks.checkoutBranch).toHaveBeenCalled());
      expect(mocks.stashChanges).toHaveBeenCalledWith('/repo', 'Auto-stash before switching to feature');
      expect(mocks.stashChanges.mock.invocationCallOrder[0]).toBeLessThan(
        mocks.checkoutBranch.mock.invocationCallOrder[0],
      );

      mocks.showQuickPick.mockResolvedValueOnce({ label: 'Stash Changes & Switch' });
      await checkoutRemote();
      await vi.waitFor(() => expect(mocks.checkoutRemoteBranch).toHaveBeenCalled());
      expect(mocks.stashChanges).toHaveBeenLastCalledWith(
        '/repo',
        'Auto-stash before switching to topic-local',
      );
    });

    it('requires a second silent confirmation before discarding for local and remote switches', async () => {
      mocks.getRepoSnapshot.mockResolvedValue(withRemote());
      await openBoth();
      mocks.hasWorkingTreeChanges.mockResolvedValue(true);
      mocks.showQuickPick
        .mockResolvedValueOnce({ label: 'Discard Changes & Switch' })
        .mockResolvedValueOnce({ label: 'Cancel' });
      coordinator.handleMessage('sidebar', {
        type: 'checkoutBranch',
        payload: { branchName: 'feature' },
      });
      await vi.waitFor(() => expect(mocks.showQuickPick).toHaveBeenCalledTimes(2));
      expect(mocks.discardWorkingTreeChanges).not.toHaveBeenCalled();
      expect(mocks.checkoutBranch).not.toHaveBeenCalled();

      mocks.showQuickPick
        .mockResolvedValueOnce({ label: 'Discard Changes & Switch' })
        .mockResolvedValueOnce({ label: 'Yes, Discard All Changes' });
      await checkoutRemote();
      await vi.waitFor(() => expect(mocks.checkoutRemoteBranch).toHaveBeenCalled());
      expect(mocks.discardWorkingTreeChanges).toHaveBeenCalledWith('/repo');
      expect(mocks.showQuickPick).toHaveBeenLastCalledWith(expect.any(Array), {
        title: 'Confirm Permanent Discard',
        placeHolder:
          'Permanently discard all uncommitted and untracked changes? This action cannot be undone.',
        ignoreFocusOut: true,
      });
    });

    it('opens locked worktree dialogs for dirty local and remote switches', async () => {
      mocks.getRepoSnapshot.mockResolvedValue(withRemote());
      await openBoth();
      mocks.hasWorkingTreeChanges.mockResolvedValue(true);
      mocks.showQuickPick.mockResolvedValueOnce({ label: 'Leave Changes Here & Create Worktree…' });
      coordinator.handleMessage('sidebar', {
        type: 'checkoutBranch',
        payload: { branchName: 'feature' },
      });
      await vi.waitFor(() => expect(editor.ofType('showCreateWorktreeDialog')).toHaveLength(1));
      expect(editor.ofType('showCreateWorktreeDialog')[0]).toMatchObject({
        payload: {
          initialBranchName: 'feature',
          initialCreateBranch: false,
          branchLocked: true,
        },
      });

      mocks.showQuickPick.mockResolvedValueOnce({ label: 'Leave Changes Here & Create Worktree…' });
      await checkoutRemote();
      await vi.waitFor(() => expect(editor.ofType('showCreateWorktreeDialog')).toHaveLength(2));
      expect(editor.ofType('showCreateWorktreeDialog')[1]).toMatchObject({
        payload: {
          initialBranchName: 'topic-local',
          initialCreateBranch: true,
          branchLocked: true,
          startPoint: 'origin/topic',
        },
      });
      expect(mocks.checkoutBranch).not.toHaveBeenCalled();
      expect(mocks.checkoutRemoteBranch).not.toHaveBeenCalled();
    });
  });

  it('shows an in-flight operation to a view that opens while it is running', async () => {
    await openBoth();
    let finish: () => void = () => undefined;
    mocks.checkoutBranch.mockImplementation(() => new Promise<void>((resolve) => (finish = resolve)));
    coordinator.handleMessage('sidebar', { type: 'checkoutBranch', payload: { branchName: 'feature' } });
    await vi.waitFor(() => expect(sidebar.ofType('actionStatus')).toHaveLength(1));

    const late = fakeSurface('editor');
    coordinator.attach(late);
    coordinator.handleMessage('editor', { type: 'webviewReady' });
    expect(late.ofType('actionStatus')).toEqual([
      { type: 'actionStatus', payload: { busy: true, message: 'Checking out feature\u2026' } },
    ]);
    finish();
    await vi.waitFor(() => expect(sidebar.ofType('actionStatus')).toHaveLength(2));
  });

  it('answers commit details only to the view that asked', async () => {
    const details = { hash: sha('a'), body: 'msg', files: [] };
    mocks.getCommitDetails.mockResolvedValue(details);
    await openBoth();

    coordinator.handleMessage('editor', { type: 'requestCommitDetails', payload: { hash: sha('a') } });
    await vi.waitFor(() => expect(editor.ofType('commitDetails')).toEqual([{ type: 'commitDetails', payload: details }]));
    expect(sidebar.ofType('commitDetails')).toEqual([]);
  });

  it('routes pin changes and panel requests to the host', async () => {
    await openBoth();
    coordinator.handleMessage('editor', { type: 'setTabPinned', payload: { pinned: true } });
    coordinator.handleMessage('sidebar', { type: 'openRepositoryPanel' });
    expect(host.setTabPinned).toHaveBeenCalledWith(true);
    expect(host.openPanel).toHaveBeenCalledTimes(1);
  });

  it('delegates the checked-out badge preference to the host and publishes it to every view', async () => {
    await openBoth();
    expect(sidebar.ofType('initState')[0].payload).toMatchObject({ showCheckedOutBadge: true });

    coordinator.handleMessage('sidebar', { type: 'setShowCheckedOutBadge', payload: { show: false } });
    expect(host.setShowCheckedOutBadge).toHaveBeenCalledWith(false);

    showCheckedOutBadge = false;
    coordinator.publishInitState();
    for (const surface of [sidebar, editor]) {
      const inits = surface.ofType('initState');
      expect(inits[inits.length - 1].payload).toMatchObject({ showCheckedOutBadge: false });
      // The snapshot follows so a webview that treats initState as "loading started" settles again.
      expect(surface.messages[surface.messages.length - 1].type).toBe('repoSnapshot');
    }
  });

  it('includes the default tracking order and broadcasts persisted order changes with the snapshot', async () => {
    await openBoth();
    expect(coordinator.getInitState()).toMatchObject({ trackingOrder: 'vscode' });
    expect(sidebar.ofType('initState')[0].payload).toMatchObject({ trackingOrder: 'vscode' });

    coordinator.handleMessage('sidebar', { type: 'setTrackingOrder', payload: { order: 'visualStudio' } });

    expect(host.setTrackingOrder).toHaveBeenCalledWith('visualStudio');
    for (const surface of [sidebar, editor]) {
      const inits = surface.ofType('initState');
      expect(inits[inits.length - 1].payload).toMatchObject({ trackingOrder: 'visualStudio' });
      expect(surface.messages[surface.messages.length - 1].type).toBe('repoSnapshot');
      expect(surface.ofType('repoSnapshot')).toHaveLength(2);
    }
  });

  it('persists and synchronizes folder branch count changes with the snapshot', async () => {
    await openBoth();
    expect(sidebar.ofType('initState')[0].payload).toMatchObject({ showFolderCounts: true });

    coordinator.handleMessage('sidebar', { type: 'setShowFolderCounts', payload: { show: false } });

    expect(host.setShowFolderCounts).toHaveBeenCalledWith(false);
    for (const surface of [sidebar, editor]) {
      const inits = surface.ofType('initState');
      expect(inits[inits.length - 1].payload).toMatchObject({ showFolderCounts: false });
      expect(surface.messages[surface.messages.length - 1].type).toBe('repoSnapshot');
      expect(surface.ofType('repoSnapshot')).toHaveLength(2);
    }
  });

  it('rejects openFile operations in an untrusted workspace', async () => {
    await openBoth();
    mocks.isTrusted = false;

    coordinator.handleMessage('editor', {
      type: 'openFile',
      payload: { hash: sha('a'), filePath: 'src/a.ts', status: 'M' },
    });

    expect(mocks.stat).not.toHaveBeenCalled();
    expect(mocks.showTextDocument).not.toHaveBeenCalled();
  });

  it('rejects openFile path traversal without touching the filesystem', async () => {
    await openBoth();

    coordinator.handleMessage('editor', {
      type: 'openFile',
      payload: { hash: sha('a'), filePath: 'src/../../outside.ts', status: 'M' },
    });

    expect(mocks.stat).not.toHaveBeenCalled();
    expect(mocks.buildShowUri).not.toHaveBeenCalled();
    expect(mocks.showTextDocument).not.toHaveBeenCalled();
  });

  it('opens an existing working-tree file directly', async () => {
    await openBoth();

    coordinator.handleMessage('editor', {
      type: 'openFile',
      payload: { hash: sha('a'), filePath: 'src/a.ts', status: 'M' },
    });

    await vi.waitFor(() => expect(mocks.showTextDocument).toHaveBeenCalledTimes(1));
    expect(mocks.stat).toHaveBeenCalledTimes(1);
    expect(mocks.showTextDocument).toHaveBeenCalledWith(
      expect.objectContaining({ scheme: 'file', fsPath: expect.stringMatching(/src[\\/]a\.ts$/) }),
    );
    expect(mocks.buildShowUri).not.toHaveBeenCalled();
  });

  it('opens deleted and missing files from a read-only commit revision', async () => {
    await openBoth();

    coordinator.handleMessage('editor', {
      type: 'openFile',
      payload: { hash: sha('a'), filePath: 'deleted.ts', status: 'D' },
    });
    await vi.waitFor(() => expect(mocks.showTextDocument).toHaveBeenCalledTimes(1));
    expect(mocks.buildShowUri).toHaveBeenLastCalledWith(
      '/repo',
      `${sha('a')}~1:deleted.ts`,
      'deleted.ts',
    );
    expect(mocks.stat).not.toHaveBeenCalled();

    mocks.stat.mockRejectedValueOnce(new Error('ENOENT'));
    coordinator.handleMessage('editor', {
      type: 'openFile',
      payload: { hash: sha('b'), filePath: 'missing.ts', status: 'M' },
    });
    await vi.waitFor(() => expect(mocks.showTextDocument).toHaveBeenCalledTimes(2));
    expect(mocks.buildShowUri).toHaveBeenLastCalledWith(
      '/repo',
      `${sha('b')}:missing.ts`,
      'missing.ts',
    );
  });

  it('opens untracked stash files directly from the third parent', async () => {
    await openBoth();
    mocks.stat.mockClear();

    coordinator.handleMessage('editor', {
      type: 'openFile',
      payload: {
        hash: sha('a'),
        filePath: 'untracked.txt',
        status: 'A',
        stashUntracked: true,
      },
    });

    await vi.waitFor(() => expect(mocks.showTextDocument).toHaveBeenCalledTimes(1));
    expect(mocks.stat).not.toHaveBeenCalled();
    expect(mocks.buildShowUri).toHaveBeenCalledWith(
      '/repo',
      `${sha('a')}^3:untracked.txt`,
      'untracked.txt',
    );
  });

  it('passes the untracked stash marker through row-click diff requests', async () => {
    await openBoth();

    coordinator.handleMessage('editor', {
      type: 'openFileDiff',
      payload: {
        hash: sha('a'),
        filePath: 'untracked.txt',
        status: 'A',
        stashUntracked: true,
      },
    });

    await vi.waitFor(() => expect(mocks.openCommitFileDiff).toHaveBeenCalledWith(
      '/repo',
      sha('a'),
      'untracked.txt',
      'A',
      undefined,
      true,
    ));
  });

  it('forgets the repository once every view is gone and reloads for the next one', async () => {
    await openBoth();
    coordinator.handleMessage('sidebar', { type: 'syncState', payload: selection('refs/heads/feature', 'feature') });
    coordinator.detach(editor);
    coordinator.detach(sidebar);

    const reopened = fakeSurface('editor');
    coordinator.attach(reopened);
    coordinator.handleMessage('editor', { type: 'webviewReady' });
    await vi.waitFor(() => expect(reopened.ofType('repoSnapshot')).toHaveLength(1));
    expect(mocks.getRepoSnapshot).toHaveBeenCalledTimes(2);
    expect(reopened.ofType('syncState')).toEqual([]);
  });

  describe('cherryPickIntoWorktree', () => {
    const targetHash = sha('a');
    const worktreeSnapshot = (parents: string[] = [], eligible = true): RepoSnapshot => {
      const snapshot = MAIN_AND_FEATURE();
      return {
        ...snapshot,
        commits: [{ ...commitNode(targetHash), parents }],
        worktrees: [
          {
            path: '/repo',
            headHash: sha('b'),
            branchName: 'main',
            isDetached: false,
            isBare: false,
            isMain: true,
            isCurrent: true,
            isLocked: false,
            isPrunable: false,
          },
          eligible
            ? {
                path: '/repo-feature',
                headHash: sha('c'),
                branchName: 'feature',
                isDetached: false,
                isBare: false,
                isMain: false,
                isCurrent: false,
                isLocked: false,
                isPrunable: false,
              }
            : {
                path: '/repo-locked',
                headHash: sha('c'),
                branchName: 'locked',
                isDetached: false,
                isBare: true,
                isMain: false,
                isCurrent: false,
                isLocked: true,
                isPrunable: true,
              },
        ],
      };
    };
    const send = (hash = targetHash): void => {
      coordinator.handleMessage('editor', {
        type: 'gitAction',
        payload: { action: 'cherryPickIntoWorktree', target: hash },
      });
    };

    it('rejects untrusted workspaces without calling Git', async () => {
      await openBoth();
      mocks.getRepoSnapshot.mockClear();
      mocks.isTrusted = false;
      mocks.getRepoSnapshot.mockResolvedValue(worktreeSnapshot());

      send();

      await vi.waitFor(() => expect(mocks.cherryPickCommit).not.toHaveBeenCalled());
      expect(mocks.showQuickPick).not.toHaveBeenCalled();
      expect(mocks.getRepoSnapshot).not.toHaveBeenCalled();
      expect(mocks.cherryPickCommit).not.toHaveBeenCalled();
    });

    it('warns for merge commits and does not open QuickPick or call cherryPickCommit', async () => {
      mocks.getRepoSnapshot.mockResolvedValue(worktreeSnapshot([sha('b'), sha('c')]));
      await openBoth();

      send();

      await vi.waitFor(() => expect(mocks.showWarningMessage).toHaveBeenCalledWith(
        'Merge commits cannot be cherry-picked.',
      ));
      expect(mocks.showQuickPick).not.toHaveBeenCalled();
      expect(mocks.cherryPickCommit).not.toHaveBeenCalled();
    });

    it('warns when no eligible worktrees exist', async () => {
      mocks.getRepoSnapshot.mockResolvedValue(worktreeSnapshot([], false));
      await openBoth();

      send();

      await vi.waitFor(() => expect(mocks.showWarningMessage).toHaveBeenCalledWith(
        'No other unlocked, active worktrees are available.',
      ));
      expect(mocks.showQuickPick).not.toHaveBeenCalled();
      expect(mocks.cherryPickCommit).not.toHaveBeenCalled();
    });

    it('exits cleanly when QuickPick is cancelled', async () => {
      mocks.getRepoSnapshot.mockResolvedValue(worktreeSnapshot());
      mocks.showQuickPick.mockResolvedValue(undefined);
      await openBoth();

      send();

      await vi.waitFor(() => expect(mocks.showQuickPick).toHaveBeenCalled());
      expect(mocks.hasWorkingTreeChanges).not.toHaveBeenCalled();
      expect(mocks.cherryPickCommit).not.toHaveBeenCalled();
    });

    it('warns for dirty destinations and opens the selected worktree when requested', async () => {
      const snapshot = worktreeSnapshot();
      mocks.getRepoSnapshot.mockResolvedValue(snapshot);
      mocks.showQuickPick.mockResolvedValue({
        label: 'feature',
        description: 'Linked worktree',
        detail: '/repo-feature',
        worktree: snapshot.worktrees[1],
      });
      mocks.hasWorkingTreeChanges.mockResolvedValue(true);
      mocks.showWarningMessage.mockResolvedValue('Open Worktree in New Window');
      await openBoth();

      send();

      await vi.waitFor(() => expect(mocks.showWarningMessage).toHaveBeenCalledWith(
        expect.stringMatching(/uncommitted changes/i),
        'Open Worktree in New Window',
      ));
      await vi.waitFor(() => expect(mocks.executeCommand).toHaveBeenCalledWith(
        'vscode.openFolder',
        expect.objectContaining({ fsPath: '/repo-feature' }),
        { forceNewWindow: true },
      ));
      expect(mocks.cherryPickCommit).not.toHaveBeenCalled();
    });

    it('cherry-picks into the linked worktree, refreshes, and offers to open it', async () => {
      const snapshot = worktreeSnapshot();
      mocks.getRepoSnapshot.mockResolvedValue(snapshot);
      mocks.showQuickPick.mockResolvedValue({
        label: 'feature',
        description: 'Linked worktree',
        detail: '/repo-feature',
        worktree: snapshot.worktrees[1],
      });
      mocks.hasWorkingTreeChanges.mockResolvedValue(false);
      mocks.cherryPickCommit.mockResolvedValue(undefined);
      mocks.showInformationMessage.mockResolvedValue(undefined);
      await openBoth();
      mocks.getRepoSnapshot.mockClear();

      send(targetHash.toUpperCase());

      await vi.waitFor(() => expect(mocks.cherryPickCommit).toHaveBeenCalledWith(
        '/repo-feature',
        targetHash,
      ));
      await vi.waitFor(() => expect(mocks.getRepoSnapshot).toHaveBeenCalled());
      expect(mocks.showInformationMessage).toHaveBeenCalledWith(
        expect.stringMatching(/cherry-picked/i),
        'Open Worktree in New Window',
      );
    });

    it('shows a single conflict/error notification with an open-worktree action', async () => {
      const snapshot = worktreeSnapshot();
      mocks.getRepoSnapshot.mockResolvedValue(snapshot);
      mocks.showQuickPick.mockResolvedValue({
        label: 'feature',
        description: 'Linked worktree',
        detail: '/repo-feature',
        worktree: snapshot.worktrees[1],
      });
      mocks.hasWorkingTreeChanges.mockResolvedValue(false);
      mocks.cherryPickCommit.mockRejectedValue(new Error('cherry-pick conflict'));
      mocks.showWarningMessage.mockResolvedValue(undefined);
      await openBoth();

      send();

      await vi.waitFor(() => expect(mocks.showWarningMessage).toHaveBeenCalledWith(
        expect.stringMatching(/failed cherry-pick/i),
        'Open Worktree in New Window',
      ));
      expect(mocks.showErrorMessage).not.toHaveBeenCalled();
      expect(mocks.cherryPickCommit).toHaveBeenCalledWith('/repo-feature', targetHash);
    });
  });

  describe('repository menu operations', () => {
    const tracking = (name: string, isCurrent: boolean, patch: Partial<BranchInfo> = {}): BranchInfo => ({
      ...branch(name, isCurrent),
      ...patch,
    });
    const trackedSnapshot = (branches: BranchInfo[]): RepoSnapshot => ({
      ...makeSnapshot(branches),
      remoteGroups: [{ remoteName: 'origin', branches: [] }],
    });
    const loadWith = async (snap: RepoSnapshot): Promise<void> => {
      mocks.getRepoSnapshot.mockImplementation(async () => snap);
      await openBoth();
    };

    it('shows a merge conflict warning and not an error when refresh detects an in-progress merge', async () => {
      const snap = trackedSnapshot([tracking('main', true), tracking('feature', false)]);
      await loadWith(snap);
      mocks.mergeBranch.mockRejectedValue(new Error('merge conflict'));
      mocks.getRepoSnapshot.mockResolvedValue({
        ...snap,
        inProgressOperation: { kind: 'merge', canSkip: false },
      });
      mocks.showErrorMessage.mockClear();
      mocks.showWarningMessage.mockClear();

      coordinator.handleMessage('sidebar', { type: 'gitAction', payload: { action: 'merge', target: 'feature' } });

      await vi.waitFor(() => expect(mocks.showWarningMessage).toHaveBeenCalledWith(
        'Merge paused due to conflicts. Resolve them in the Source Control view, then use the Timeline banner to Continue or Abort.',
      ));
      expect(mocks.showErrorMessage).not.toHaveBeenCalled();
    });

    it('shows a rebase conflict warning when refresh detects an in-progress rebase', async () => {
      const snap = trackedSnapshot([tracking('main', true), tracking('feature', false)]);
      await loadWith(snap);
      mocks.rebaseOnto.mockRejectedValue(new Error('rebase conflict'));
      mocks.getRepoSnapshot.mockResolvedValue({
        ...snap,
        inProgressOperation: { kind: 'rebase', canSkip: true },
      });
      mocks.showWarningMessage.mockResolvedValueOnce('Rebase');
      mocks.showErrorMessage.mockClear();

      coordinator.handleMessage('sidebar', { type: 'gitAction', payload: { action: 'rebase', target: 'feature' } });

      await vi.waitFor(() => expect(mocks.showWarningMessage).toHaveBeenCalledWith(
        'Rebase paused due to conflicts. Resolve them in the Source Control view, then use the Timeline banner to Continue, Skip, or Abort.',
      ));
      expect(mocks.showErrorMessage).not.toHaveBeenCalled();
    });

    it('shows an exact merge error when refresh finds no in-progress operation', async () => {
      const snap = trackedSnapshot([tracking('main', true), tracking('feature', false)]);
      await loadWith(snap);
      mocks.mergeBranch.mockRejectedValue(new Error('Your local changes would be overwritten'));
      mocks.getRepoSnapshot.mockResolvedValue(snap);
      mocks.showErrorMessage.mockClear();
      mocks.showWarningMessage.mockClear();

      coordinator.handleMessage('sidebar', { type: 'gitAction', payload: { action: 'merge', target: 'feature' } });

      await vi.waitFor(() => expect(mocks.showErrorMessage).toHaveBeenCalledWith(
        'Merging feature into main failed: Your local changes would be overwritten If Git reported conflicts, resolve them in the Source Control view, then use the Timeline banner to Continue or Abort.',
      ));
      expect(mocks.showWarningMessage).not.toHaveBeenCalled();
    });

    it('fetches tracked branches, reloads, and reports which branches were skipped', async () => {
      const snap = trackedSnapshot([tracking('main', true, { upstream: 'origin/main' }), tracking('feature', false)]);
      mocks.fetchTrackedBranches.mockResolvedValue({
        remotes: ['origin'],
        trackedBranches: ['main'],
        skippedBranches: ['feature'],
        fetchedRemotes: ['origin'],
      });
      await loadWith(snap);
      coordinator.handleMessage('sidebar', { type: 'gitAction', payload: { action: 'fetchTracked' } });

      await vi.waitFor(() => expect(editor.ofType('repoSnapshot')).toHaveLength(2));
      expect(mocks.fetchTrackedBranches).toHaveBeenCalledWith('/repo', snap.localBranches, snap.remoteGroups);
      expect(mocks.showInformationMessage).toHaveBeenCalledWith(
        'Fetched origin for 1 tracked branch. Skipped 1 branch without an upstream: feature.',
      );
      const statuses = sidebar.ofType('actionStatus').map((m) => (m.type === 'actionStatus' ? m.payload.message : null));
      expect(statuses[0]).toBe('Fetching tracked branches\u2026');
    });

    it('does not run Git when no branch tracks a remote, and says so', async () => {
      await loadWith(trackedSnapshot([tracking('main', true), tracking('feature', false)]));
      coordinator.handleMessage('sidebar', { type: 'gitAction', payload: { action: 'fetchTracked' } });

      await vi.waitFor(() => expect(mocks.showInformationMessage).toHaveBeenCalledWith(expect.stringMatching(/nothing to fetch/i)));
      expect(mocks.fetchTrackedBranches).not.toHaveBeenCalled();
      expect(sidebar.ofType('actionStatus')).toEqual([]);
    });

    it('reports a failed fetch as an error without a success summary', async () => {
      await loadWith(trackedSnapshot([tracking('main', true, { upstream: 'origin/main' })]));
      mocks.fetchTrackedBranches.mockRejectedValue(new Error('origin: network down'));
      coordinator.handleMessage('sidebar', { type: 'gitAction', payload: { action: 'fetchTracked' } });

      await vi.waitFor(() => expect(mocks.showErrorMessage).toHaveBeenCalledWith(expect.stringContaining('origin: network down')));
      expect(mocks.showInformationMessage).not.toHaveBeenCalled();
    });

    it('refuses to pull when the upstream of the checked-out branch is gone', async () => {
      await loadWith(trackedSnapshot([tracking('main', true, { upstream: 'origin/main', upstreamGone: true })]));
      coordinator.handleMessage('sidebar', { type: 'gitAction', payload: { action: 'pull' } });

      await vi.waitFor(() => expect(mocks.showWarningMessage).toHaveBeenCalledWith(expect.stringMatching(/no longer exists/i)));
      expect(mocks.pullCurrentBranch).not.toHaveBeenCalled();
    });
  });

  describe('push recovery and provider browser actions', () => {
    const snapshotWith = (localBranches: BranchInfo[], remotes = ['origin']): RepoSnapshot => ({
      ...makeSnapshot(localBranches),
      remoteGroups: remotes.map((remoteName) => ({ remoteName, branches: [] })),
    });

    it('force pushes a tracked non-default branch with lease after silent confirmation', async () => {
      const renamed = {
        ...branch('feature/local', false),
        upstream: 'origin/feature/remote',
      };
      const snap: RepoSnapshot = {
        ...snapshotWith([branch('main', true), renamed]),
        remoteGroups: [{
          remoteName: 'origin',
          branches: [],
          defaultBranch: 'main',
          url: 'git@github.com:owner/repo.git',
        }],
      };
      mocks.getRepoSnapshot.mockResolvedValue(snap);
      mocks.showQuickPick.mockResolvedValueOnce({
        label: '$(warning) Force Push to origin/feature/remote (--force-with-lease)',
      });
      await openBoth();

      coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'forcePushWithLease', target: 'feature/local' },
      });

      await vi.waitFor(() => expect(mocks.pushToRemoteBranch).toHaveBeenCalledWith(
        '/repo',
        'origin',
        'feature/local',
        'feature/remote',
        false,
        { forceWithLease: true },
      ));
      expect(mocks.showQuickPick).toHaveBeenCalledWith(
        [
          {
            label: '$(warning) Force Push to origin/feature/remote (--force-with-lease)',
            detail: expect.stringContaining('Git will safely abort if new commits exist on the remote that you have not fetched.'),
          },
          { label: '$(close) Cancel' },
        ],
        {
          title: 'Force Push "feature/local" (--force-with-lease)',
          placeHolder: 'Rewrite remote history on origin/feature/remote?',
          ignoreFocusOut: true,
        },
      );
      expect(mocks.showInformationMessage).toHaveBeenCalledWith(
        'Force pushed "feature/local" to origin/feature/remote (--force-with-lease).',
      );
    });

    it('does not force push without confirmation or for the remote default branch', async () => {
      const feature = { ...branch('feature', true), upstream: 'origin/feature' };
      mocks.getRepoSnapshot.mockResolvedValue(snapshotWith([feature]));
      mocks.showQuickPick.mockResolvedValueOnce({ label: '$(close) Cancel' });
      await openBoth();
      coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'forcePushWithLease' },
      });
      await vi.waitFor(() => expect(mocks.showQuickPick).toHaveBeenCalled());
      expect(mocks.pushToRemoteBranch).not.toHaveBeenCalled();

      vi.clearAllMocks();
      const main = { ...branch('main', true), upstream: 'origin/main' };
      mocks.getRepoSnapshot.mockResolvedValue({
        ...snapshotWith([main]),
        remoteGroups: [{ remoteName: 'origin', branches: [], defaultBranch: 'main' }],
      });
      coordinator.handleMessage('sidebar', { type: 'requestRefresh' });
      await vi.waitFor(() => expect(sidebar.ofType('repoSnapshot').length).toBeGreaterThan(1));
      coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'forcePushWithLease' },
      });
      await vi.waitFor(() => expect(mocks.showWarningMessage).toHaveBeenCalledWith(
        'Force push is disabled on the default branch (main).',
      ));
      expect(mocks.showQuickPick).not.toHaveBeenCalled();
      expect(mocks.pushToRemoteBranch).not.toHaveBeenCalled();
    });

    it('requires an active upstream before force pushing', async () => {
      const gone = {
        ...branch('feature', true),
        upstream: 'origin/feature',
        upstreamGone: true,
      };
      mocks.getRepoSnapshot.mockResolvedValue(snapshotWith([gone]));
      await openBoth();
      coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'forcePushWithLease' },
      });
      await vi.waitFor(() => expect(mocks.showInformationMessage).toHaveBeenCalledWith(
        'Force push requires an active upstream branch. Use Push / Publish Branch to configure one first.',
      ));
      expect(mocks.showQuickPick).not.toHaveBeenCalled();
      expect(mocks.pushToRemoteBranch).not.toHaveBeenCalled();
    });

    it('creates and tracks a remote branch for an unpushed branch', async () => {
      const snap = snapshotWith([{ ...branch('feature/new', true), upstream: null }]);
      mocks.getRepoSnapshot.mockResolvedValue(snap);
      mocks.showQuickPick.mockResolvedValueOnce({ label: 'Create Remote Branch "origin/feature/new"' });
      await openBoth();

      coordinator.handleMessage('sidebar', { type: 'gitAction', payload: { action: 'push', target: 'feature/new' } });

      await vi.waitFor(() => expect(mocks.pushToRemoteBranch).toHaveBeenCalledWith(
        '/repo',
        'origin',
        'feature/new',
        'feature/new',
        true,
      ));
      expect(mocks.showQuickPick).toHaveBeenCalledWith(
        [
          {
            label: 'Create Remote Branch "origin/feature/new"',
            detail: 'Destination: https://example.com/owner/repo.git',
          },
          { label: 'Cancel' },
        ],
        {
          title: 'Publish Branch to Remote',
          placeHolder: 'Branch "feature/new" does not exist on "origin" yet',
          ignoreFocusOut: true,
        },
      );
    });

    it('blocks publishing in a local-only repository and offers repository setup', async () => {
      const snap = snapshotWith([{ ...branch('feature/local', true), upstream: null }], []);
      mocks.getRepoSnapshot.mockResolvedValue(snap);
      mocks.showQuickPick.mockResolvedValueOnce({ label: 'Cancel' });
      await openBoth();

      coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'push', target: 'feature/local' },
      });

      await vi.waitFor(() => expect(mocks.showQuickPick).toHaveBeenCalledWith(expect.arrayContaining([
        expect.objectContaining({ label: 'Create & Publish Repository on GitHub…' }),
        expect.objectContaining({ label: 'Create Local Bare Remote on Disk…' }),
        expect.objectContaining({ label: 'Add Existing Remote URL (origin)…' }),
      ]), {
        title: 'Publish Repository / Add Remote',
        ignoreFocusOut: true,
      }));
      expect(mocks.pushToRemoteBranch).not.toHaveBeenCalled();
      expect(mocks.pushCurrentBranch).not.toHaveBeenCalled();
    });

    it('shows a hosted or local destination and offers GitHub for a local-path remote', async () => {
      mocks.getRepoSnapshot.mockResolvedValue(snapshotWith([
        { ...branch('feature/local', true), upstream: null },
      ]));
      mocks.getRemoteRawUrl.mockResolvedValue(String.raw`C:\Backups\repo.git`);
      mocks.showQuickPick.mockResolvedValueOnce({ label: 'Cancel' });
      await openBoth();

      coordinator.handleMessage('sidebar', { type: 'gitAction', payload: { action: 'push', target: 'feature/local' } });
      await vi.waitFor(() => expect(mocks.showQuickPick).toHaveBeenCalled());
      const localItems = mocks.showQuickPick.mock.calls[0][0];
      expect(localItems).toEqual(expect.arrayContaining([
        expect.objectContaining({
          label: 'Create Remote Branch "origin/feature/local"',
          detail: String.raw`Destination: Local drive: C:\Backups\repo.git`,
        }),
        expect.objectContaining({ label: 'Create & Publish Repository on GitHub…' }),
      ]));

      mocks.getRemoteRawUrl.mockResolvedValue('git@github.com:owner/repo.git');
      mocks.showQuickPick.mockResolvedValueOnce({ label: 'Cancel' });
      coordinator.handleMessage('sidebar', { type: 'requestRefresh' });
      await vi.waitFor(() => expect(sidebar.ofType('repoSnapshot').length).toBeGreaterThan(1));
      coordinator.handleMessage('sidebar', { type: 'gitAction', payload: { action: 'push', target: 'feature/local' } });
      await vi.waitFor(() => expect(mocks.showQuickPick).toHaveBeenCalledTimes(2));
      expect(mocks.showQuickPick.mock.calls[1][0][0]).toMatchObject({
        detail: 'Destination: GitHub: https://github.com/owner/repo',
      });
    });

    it('recovers a renamed branch by creating the new remote branch', async () => {
      const renamed = { ...branch('feature/renamed', true), upstream: 'origin/feature/old' };
      mocks.getRepoSnapshot.mockResolvedValue(snapshotWith([renamed]));
      mocks.showQuickPick.mockResolvedValueOnce({ label: 'Create New Remote Branch (origin/feature/renamed)' });
      await openBoth();

      coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'push', target: 'feature/renamed' },
      });

      await vi.waitFor(() => expect(mocks.pushToRemoteBranch).toHaveBeenCalledWith(
        '/repo',
        'origin',
        'feature/renamed',
        'feature/renamed',
        true,
      ));
    });

    it('can push a renamed branch to its existing old remote name', async () => {
      const renamed = { ...branch('feature/renamed', true), upstream: 'origin/feature/old' };
      mocks.getRepoSnapshot.mockResolvedValue(snapshotWith([renamed]));
      mocks.showQuickPick.mockResolvedValueOnce({
        label: 'Push to Existing Remote Branch (origin/feature/old)',
      });
      await openBoth();

      coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'push', target: 'feature/renamed' },
      });

      await vi.waitFor(() => expect(mocks.pushToRemoteBranch).toHaveBeenCalledWith(
        '/repo',
        'origin',
        'feature/renamed',
        'feature/old',
        false,
      ));
    });

    it('shows the resolved local destination and GitHub alternative for a renamed branch', async () => {
      mocks.getRepoSnapshot.mockResolvedValue(snapshotWith([
        { ...branch('feature/renamed', true), upstream: 'origin/feature/old' },
      ]));
      mocks.getRemoteRawUrl.mockResolvedValue('/srv/git/repo.git');
      mocks.showQuickPick.mockResolvedValueOnce({ label: 'Cancel' });
      await openBoth();

      coordinator.handleMessage('sidebar', { type: 'gitAction', payload: { action: 'push' } });
      await vi.waitFor(() => expect(mocks.showQuickPick).toHaveBeenCalled());
      expect(mocks.showQuickPick.mock.calls[0][0]).toEqual(expect.arrayContaining([
        expect.objectContaining({
          label: 'Create New Remote Branch (origin/feature/renamed)',
          detail: expect.stringContaining('Destination: Local drive: /srv/git/repo.git'),
        }),
        expect.objectContaining({ label: 'Create & Publish Repository on GitHub…' }),
      ]));
    });

    it.each([
      ['user', [], 'origin'],
      ['org', ['origin'], 'github'],
    ] as const)('guides %s GitHub publication and wires the %s remote', async (ownerType, remotes, expectedRemote) => {
      mocks.getRepoSnapshot.mockResolvedValue(snapshotWith([{ ...branch('main', true) }], [...remotes]));
      mocks.listPublishOwners.mockResolvedValue([{ login: ownerType === 'user' ? 'alice' : 'acme', type: ownerType }]);
      mocks.showQuickPick
        .mockResolvedValueOnce({ label: 'Create & Publish Repository on GitHub…' })
        .mockResolvedValueOnce({
          label: ownerType === 'user' ? 'alice' : 'acme',
          ownerLogin: ownerType === 'user' ? 'alice' : 'acme',
          ownerType,
        })
        .mockResolvedValueOnce({ label: 'Private Repository', isPrivate: true })
        .mockResolvedValueOnce({ label: "Create Repository & Push 'main'" });
      mocks.showInputBox.mockResolvedValueOnce('new-project');
      await openBoth();

      coordinator.handleMessage('sidebar', { type: 'gitAction', payload: { action: 'publishRepository' } });
      await vi.waitFor(() => expect(mocks.pushToRemoteBranch).toHaveBeenCalledWith(
        '/repo',
        expectedRemote,
        'main',
        'main',
        true,
      ));
      expect(mocks.createRepository).toHaveBeenCalledWith('token', {
        ownerLogin: ownerType === 'user' ? 'alice' : 'acme',
        ownerType,
        name: 'new-project',
        isPrivate: true,
      });
      expect(mocks.addRemote).toHaveBeenCalledWith('/repo', expectedRemote, 'https://github.com/alice/project.git');
    });

    it('makes no GitHub API request when repository creation is cancelled at confirmation', async () => {
      mocks.getRepoSnapshot.mockResolvedValue(snapshotWith([{ ...branch('main', true) }], []));
      mocks.showQuickPick
        .mockResolvedValueOnce({ label: 'Create & Publish Repository on GitHub…' })
        .mockResolvedValueOnce({ label: 'alice', ownerLogin: 'alice', ownerType: 'user' })
        .mockResolvedValueOnce({ label: 'Private Repository', isPrivate: true })
        .mockResolvedValueOnce({ label: 'Cancel' });
      mocks.showInputBox.mockResolvedValueOnce('not-created');
      await openBoth();

      coordinator.handleMessage('sidebar', { type: 'gitAction', payload: { action: 'publishRepository' } });
      await vi.waitFor(() => expect(mocks.showQuickPick).toHaveBeenCalledTimes(4));
      expect(mocks.createRepository).not.toHaveBeenCalled();
      expect(mocks.addRemote).not.toHaveBeenCalled();
      expect(mocks.pushToRemoteBranch).not.toHaveBeenCalled();
    });

    it('creates and publishes to a local bare remote on disk', async () => {
      mocks.getRepoSnapshot.mockResolvedValue(snapshotWith([{ ...branch('main', true) }], ['origin']));
      mocks.showQuickPick
        .mockResolvedValueOnce({ label: 'Create Local Bare Remote on Disk…' })
        .mockResolvedValueOnce({ label: 'Create Bare Remote & Push' });
      mocks.showOpenDialog.mockResolvedValueOnce([{ fsPath: '/backups' }]);
      mocks.showInputBox.mockResolvedValueOnce('project-copy.git');
      await openBoth();

      coordinator.handleMessage('sidebar', { type: 'gitAction', payload: { action: 'publishRepository' } });
      await vi.waitFor(() => expect(mocks.pushToRemoteBranch).toHaveBeenCalledWith(
        '/repo',
        'local-backup',
        'main',
        'main',
        true,
      ));
      const expectedPath = path.join('/backups', 'project-copy.git');
      expect(mocks.initBareRepository).toHaveBeenCalledWith(expectedPath, 'main');
      expect(mocks.addRemote).toHaveBeenCalledWith('/repo', 'local-backup', expectedPath);
    });

    it('cancels renamed-branch recovery without pushing', async () => {
      mocks.getRepoSnapshot.mockResolvedValue(snapshotWith([
        { ...branch('feature/renamed', true), upstream: 'origin/feature/old' },
      ]));
      mocks.showQuickPick.mockResolvedValueOnce({ label: 'Cancel' });
      await openBoth();
      coordinator.handleMessage('sidebar', { type: 'gitAction', payload: { action: 'push' } });
      await Promise.resolve();
      expect(mocks.pushToRemoteBranch).not.toHaveBeenCalled();
      expect(mocks.pushCurrentBranch).not.toHaveBeenCalled();
    });

    it('opens a pre-filled PR page after push and remote resolution', async () => {
      mocks.getRepoSnapshot.mockResolvedValue(snapshotWith([
        { ...branch('feature/pr', true), upstream: 'origin/feature/pr' },
      ]));
      mocks.getRemoteUrl.mockResolvedValue('https://github.com/owner/repo');
      await openBoth();
      coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'pushAndOpenPr', target: 'feature/pr' },
      });

      await vi.waitFor(() => expect(mocks.openExternal).toHaveBeenCalledWith({
        url: 'https://github.com/owner/repo/compare/feature/pr?expand=1',
        strict: true,
      }));
    });

    it('blocks Push and Open PR before pushing the remote default branch', async () => {
      mocks.getRepoSnapshot.mockResolvedValue({
        ...snapshotWith([{ ...branch('main', true), upstream: 'origin/main' }]),
        remoteGroups: [{
          remoteName: 'origin',
          branches: [],
          defaultBranch: 'main',
        }],
      });
      await openBoth();
      coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'pushAndOpenPr', target: 'main' },
      });
      await vi.waitFor(() => expect(mocks.showInformationMessage).toHaveBeenCalledWith(
        'Cannot create a pull request from the default branch (main).',
      ));
      expect(mocks.pushCurrentBranch).not.toHaveBeenCalled();
      expect(mocks.pushToRemoteBranch).not.toHaveBeenCalled();
      expect(mocks.openExternal).not.toHaveBeenCalled();
    });

    it('offers Create PR after a regular feature push but not for main', async () => {
      mocks.getRepoSnapshot.mockResolvedValue(snapshotWith([
        { ...branch('feature/pr', true), upstream: 'origin/feature/pr' },
      ]));
      mocks.getRemoteUrl.mockResolvedValue('https://github.com/owner/repo');
      await openBoth();
      coordinator.handleMessage('sidebar', { type: 'gitAction', payload: { action: 'push' } });
      await vi.waitFor(() => expect(mocks.showInformationMessage).toHaveBeenCalledWith(
        'Pushed "feature/pr" to origin.',
        'Create PR in Browser',
      ));

      vi.clearAllMocks();
      const mainSnapshot = snapshotWith([{ ...branch('main', true), upstream: 'origin/main' }]);
      mocks.getRepoSnapshot.mockResolvedValue(mainSnapshot);
      coordinator.handleMessage('sidebar', { type: 'requestRefresh' });
      await vi.waitFor(() => expect(sidebar.ofType('repoSnapshot').length).toBeGreaterThan(2));
      coordinator.handleMessage('sidebar', { type: 'gitAction', payload: { action: 'push' } });
      await vi.waitFor(() => expect(mocks.pushCurrentBranch).toHaveBeenCalled());
      expect(mocks.showInformationMessage).not.toHaveBeenCalled();
    });

    it('opens repository, branch, commit and PR URLs in the browser', async () => {
      const local = { ...branch('feature/web', true), upstream: 'origin/feature/web' };
      const remote: BranchInfo = {
        ...local,
        name: 'origin/feature/web',
        displayName: 'feature/web',
        fullName: 'refs/remotes/origin/feature/web',
        isCurrent: false,
        isRemote: true,
        remoteName: 'origin',
        upstream: null,
      };
      const snap = snapshotWith([local]);
      snap.remoteGroups = [{ remoteName: 'origin', branches: [remote] }];
      snap.commits = [commitNode(sha('a'))];
      mocks.getRepoSnapshot.mockResolvedValue(snap);
      mocks.getRemoteUrl.mockResolvedValue('git@gitlab.com:group/repo.git');
      await openBoth();

      for (const action of [
        { action: 'openRepoInBrowser' },
        { action: 'openBranchInBrowser', target: 'origin/feature/web' },
        { action: 'openCommitInBrowser', target: sha('a') },
        { action: 'createPrInBrowser', target: 'feature/web' },
      ]) {
        coordinator.handleMessage('sidebar', { type: 'gitAction', payload: action });
      }

      await vi.waitFor(() => expect(mocks.openExternal).toHaveBeenCalledTimes(4));
      const urls = mocks.openExternal.mock.calls.map(([value]: [{ url: string }]) => value.url);
      expect(urls).toEqual([
        'https://gitlab.com/group/repo',
        'https://gitlab.com/group/repo/-/tree/feature/web',
        `https://gitlab.com/group/repo/-/commit/${sha('a')}`,
        'https://gitlab.com/group/repo/-/merge_requests/new?merge_request%5Bsource_branch%5D=feature%2Fweb',
      ]);
    });

    it('blocks Create PR for a remote default branch but opens it for feature branches', async () => {
      const mainLocal = { ...branch('main', true), upstream: 'origin/main' };
      const featureLocal = { ...branch('feature/foo', false), upstream: 'origin/feature/foo' };
      const mainRemote: BranchInfo = {
        ...mainLocal,
        name: 'origin/main',
        displayName: 'main',
        fullName: 'refs/remotes/origin/main',
        isCurrent: false,
        isRemote: true,
        remoteName: 'origin',
        upstream: null,
      };
      const featureRemote: BranchInfo = {
        ...featureLocal,
        name: 'origin/feature/foo',
        displayName: 'feature/foo',
        fullName: 'refs/remotes/origin/feature/foo',
        isCurrent: false,
        isRemote: true,
        remoteName: 'origin',
        upstream: null,
      };
      const snap = snapshotWith([mainLocal, featureLocal]);
      snap.remoteGroups = [{
        remoteName: 'origin',
        branches: [mainRemote, featureRemote],
        defaultBranch: 'main',
      }];
      mocks.getRepoSnapshot.mockResolvedValue(snap);
      mocks.getRemoteUrl.mockResolvedValue('https://github.com/owner/repo');
      await openBoth();

      coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'createPrInBrowser', target: 'origin/main' },
      });
      await vi.waitFor(() => expect(mocks.showInformationMessage).toHaveBeenCalledWith(
        'Cannot create a pull request from the default branch (main).',
      ));
      expect(mocks.openExternal).not.toHaveBeenCalled();

      vi.clearAllMocks();
      coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'createPrInBrowser', target: 'origin/feature/foo' },
      });
      await vi.waitFor(() => expect(mocks.openExternal).toHaveBeenCalledWith({
        url: 'https://github.com/owner/repo/compare/feature/foo?expand=1',
        strict: true,
      }));
    });
  });

  it('keeps serving the sidebar after the editor tab closes', async () => {
    await openBoth();
    coordinator.detach(editor);
    coordinator.handleMessage('sidebar', { type: 'requestRefresh' });
    await vi.waitFor(() => expect(sidebar.ofType('repoSnapshot')).toHaveLength(2));
  });

  it('ignores a stale detach from a replaced view', async () => {
    await openBoth();
    const replacement = fakeSurface('editor');
    coordinator.attach(replacement);
    coordinator.detach(editor);
    coordinator.handleMessage('sidebar', { type: 'requestRefresh' });
    await vi.waitFor(() => expect(replacement.ofType('repoSnapshot')).toHaveLength(1));
  });

  it('allows opening, copying and removing only exact paths from the loaded worktree snapshot', async () => {
    const linkedPath = '/repos/wt';
    mocks.getRepoSnapshot.mockResolvedValue({
      ...MAIN_AND_FEATURE(),
      worktrees: [
        {
          path: '/repo', headHash: sha('a'), branchName: 'main', isDetached: false, isBare: false,
          isMain: true, isCurrent: true, isLocked: false, isPrunable: false,
        },
        {
          path: linkedPath, headHash: sha('b'), branchName: 'feature', isDetached: false, isBare: false,
          isMain: false, isCurrent: false, isLocked: false, isPrunable: false,
        },
      ],
    });
    await openBoth();
    mocks.executeCommand.mockClear();

    for (const action of ['openWorktree', 'copyWorktreePath', 'removeWorktree'] as const) {
      coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action, target: '/repos/wt-evil' },
      });
    }
    await vi.waitFor(() => expect(mocks.showWarningMessage).toHaveBeenCalledTimes(3));
    expect(mocks.executeCommand).not.toHaveBeenCalledWith('vscode.openFolder', expect.anything(), expect.anything());
    expect(mocks.clipboardWriteText).not.toHaveBeenCalled();
    expect(mocks.removeWorktree).not.toHaveBeenCalled();

    coordinator.handleMessage('sidebar', {
      type: 'gitAction',
      payload: { action: 'openWorktree', target: linkedPath },
    });
    coordinator.handleMessage('sidebar', {
      type: 'gitAction',
      payload: { action: 'copyWorktreePath', target: linkedPath },
    });
    await vi.waitFor(() => expect(mocks.clipboardWriteText).toHaveBeenCalledWith(linkedPath));
    expect(mocks.executeCommand).toHaveBeenCalledWith(
      'vscode.openFolder',
      expect.objectContaining({ fsPath: linkedPath }),
      { forceNewWindow: true },
    );
  });

  it('reports a clean working tree without prompting or pushing a stash', async () => {
    await openBoth();
    coordinator.handleMessage('sidebar', { type: 'stashChanges' });
    await vi.waitFor(() => expect(mocks.showInformationMessage).toHaveBeenCalledWith('No local changes to stash.'));
    expect(mocks.showQuickPick).not.toHaveBeenCalled();
    expect(mocks.stashPush).not.toHaveBeenCalled();
  });

  it('stashes dirty tracked or untracked changes with the selected scope and message', async () => {
    await openBoth();
    mocks.hasWorkingTreeChanges.mockResolvedValue(true);
    mocks.showQuickPick.mockResolvedValueOnce({ label: 'Stash including untracked files (-u)' });
    mocks.showInputBox.mockResolvedValueOnce('saved work');
    coordinator.handleMessage('sidebar', { type: 'stashChanges' });
    await vi.waitFor(() => expect(mocks.stashPush).toHaveBeenCalledWith(
      '/repo',
      { includeUntracked: true, message: 'saved work' },
    ));
    expect(mocks.showInformationMessage).toHaveBeenCalledWith('Changes stashed.');

    mocks.showQuickPick.mockResolvedValueOnce({ label: 'Stash tracked changes' });
    mocks.showInputBox.mockResolvedValueOnce('');
    coordinator.handleMessage('sidebar', { type: 'stashChanges' });
    await vi.waitFor(() => expect(mocks.stashPush).toHaveBeenLastCalledWith('/repo', { includeUntracked: false }));
  });

  it('selectively stashes picked files and automatically includes untracked files', async () => {
    await openBoth();
    mocks.hasWorkingTreeChanges.mockResolvedValue(true);
    const renamed = {
      path: 'new name.ts',
      originalPath: 'old name.ts',
      indexStatus: 'R',
      worktreeStatus: ' ',
      untracked: false,
    };
    const untracked = {
      path: 'notes.txt',
      indexStatus: '?',
      worktreeStatus: '?',
      untracked: true,
    };
    const modified = {
      path: 'other.ts',
      indexStatus: ' ',
      worktreeStatus: 'M',
      untracked: false,
    };
    mocks.getWorkingTreeFiles.mockResolvedValue([renamed, untracked, modified]);
    mocks.showQuickPick
      .mockResolvedValueOnce({ label: 'Select files to stash...' })
      .mockResolvedValueOnce([
        { label: renamed.path, file: renamed },
        { label: untracked.path, file: untracked },
      ]);
    mocks.showInputBox.mockResolvedValueOnce('selected work');

    coordinator.handleMessage('sidebar', { type: 'stashChanges' });
    await vi.waitFor(() => expect(mocks.stashPush).toHaveBeenCalledWith('/repo', {
      includeUntracked: true,
      message: 'selected work',
      paths: ['old name.ts', 'new name.ts', 'notes.txt'],
    }));
    expect(mocks.showQuickPick).toHaveBeenNthCalledWith(
      2,
      expect.arrayContaining([
        expect.objectContaining({ label: renamed.path, description: 'Renamed' }),
        expect.objectContaining({ label: untracked.path, description: 'Untracked' }),
      ]),
      expect.objectContaining({ canPickMany: true, placeHolder: 'Select files to stash' }),
    );
  });

  it('cancels selective stash cleanly for an empty or dismissed file selection', async () => {
    await openBoth();
    mocks.hasWorkingTreeChanges.mockResolvedValue(true);
    const file = {
      path: 'modified.ts',
      indexStatus: ' ',
      worktreeStatus: 'M',
      untracked: false,
    };
    mocks.getWorkingTreeFiles.mockResolvedValue([file]);
    mocks.showQuickPick
      .mockResolvedValueOnce({ label: 'Select files to stash...' })
      .mockResolvedValueOnce([]);
    coordinator.handleMessage('sidebar', { type: 'stashChanges' });
    await vi.waitFor(() => expect(mocks.showQuickPick).toHaveBeenCalledTimes(2));
    expect(mocks.showInputBox).not.toHaveBeenCalled();
    expect(mocks.stashPush).not.toHaveBeenCalled();

    mocks.showQuickPick
      .mockResolvedValueOnce({ label: 'Select files to stash...' })
      .mockResolvedValueOnce(undefined);
    coordinator.handleMessage('sidebar', { type: 'stashChanges' });
    await vi.waitFor(() => expect(mocks.getWorkingTreeFiles).toHaveBeenCalledTimes(2));
    expect(mocks.stashPush).not.toHaveBeenCalled();
  });

  it('does not run stash workflows in an untrusted workspace', async () => {
    await openBoth();
    mocks.isTrusted = false;
    mocks.hasWorkingTreeChanges.mockResolvedValue(true);
    coordinator.handleMessage('sidebar', { type: 'stashChanges' });
    coordinator.handleMessage('sidebar', { type: 'applyStash', ref: 'stash@{0}' });
    expect(mocks.hasWorkingTreeChanges).not.toHaveBeenCalled();
    expect(mocks.stashPush).not.toHaveBeenCalled();
    expect(mocks.applyStash).not.toHaveBeenCalled();
  });

  it('inspects a stash by validated snapshot SHA through the outside-graph pipeline', async () => {
    const hash = sha('c');
    mocks.getRepoSnapshot.mockResolvedValue({
      ...MAIN_AND_FEATURE(),
      stashes: [{
        index: 0,
        ref: 'stash@{0}',
        hash,
        message: 'saved work',
        timestamp: 1700000000,
      }],
    });
    await openBoth();
    mocks.getCommitDetails.mockResolvedValue({ hash, body: 'stash body', files: [] });

    coordinator.handleMessage('sidebar', { type: 'inspectStash', ref: 'stash@{0}', hash: sha('d') });
    expect(mocks.getCommitDetails).not.toHaveBeenCalled();
    coordinator.handleMessage('sidebar', { type: 'inspectStash', ref: 'stash@{0}', hash });
    await vi.waitFor(() => expect(mocks.getCommitDetails).toHaveBeenCalledWith('/repo', hash, 'stash@{0}'));
    await vi.waitFor(() => expect(editor.ofType('revealCommit')).toContainEqual({
      type: 'revealCommit',
      payload: { hash, outsideGraph: true },
    }));
  });

  it('applies and pops known stashes and refreshes each snapshot', async () => {
    mocks.getRepoSnapshot.mockResolvedValue({
      ...MAIN_AND_FEATURE(),
      stashes: [{
        index: 0,
        ref: 'stash@{0}',
        hash: sha('c'),
        message: 'saved work',
        timestamp: 1700000000,
      }],
    });
    await openBoth();

    coordinator.handleMessage('sidebar', { type: 'applyStash', ref: 'stash@{0}' });
    await vi.waitFor(() => expect(mocks.applyStash).toHaveBeenCalledWith('/repo', 'stash@{0}'));
    await vi.waitFor(() => expect(sidebar.ofType('repoSnapshot')).toHaveLength(2));
    coordinator.handleMessage('sidebar', { type: 'popStash', ref: 'stash@{0}' });
    await vi.waitFor(() => expect(mocks.popStash).toHaveBeenCalledWith('/repo', 'stash@{0}'));
    await vi.waitFor(() => expect(sidebar.ofType('repoSnapshot')).toHaveLength(3));
  });

  it('surfaces conflicts from failed stash application', async () => {
    mocks.getRepoSnapshot.mockResolvedValue({
      ...MAIN_AND_FEATURE(),
      stashes: [{
        index: 0,
        ref: 'stash@{0}',
        hash: sha('c'),
        message: 'conflicting work',
        timestamp: 1700000000,
      }],
    });
    await openBoth();
    mocks.applyStash.mockRejectedValue(new GitExecutionError(
      'stash apply failed',
      'COMMAND_FAILED',
      1,
      'CONFLICT (content): Merge conflict in app.ts',
    ));
    coordinator.handleMessage('sidebar', { type: 'applyStash', ref: 'stash@{0}' });
    await vi.waitFor(() => expect(mocks.showWarningMessage).toHaveBeenCalledWith(
      expect.stringContaining('merge conflicts'),
    ));
  });

  it('uses a silent quick pick to confirm dropping a stash', async () => {
    mocks.getRepoSnapshot.mockResolvedValue({
      ...MAIN_AND_FEATURE(),
      stashes: [{
        index: 0,
        ref: 'stash@{0}',
        hash: sha('c'),
        message: 'saved work',
        timestamp: 1700000000,
      }],
    });
    await openBoth();
    mocks.showWarningMessage.mockClear();
    mocks.showQuickPick.mockResolvedValueOnce({ label: 'Cancel' });
    coordinator.handleMessage('sidebar', { type: 'dropStash', ref: 'stash@{0}' });
    await vi.waitFor(() => expect(mocks.showQuickPick).toHaveBeenCalled());
    expect(mocks.dropStash).not.toHaveBeenCalled();

    mocks.showQuickPick.mockResolvedValueOnce({
      label: 'Drop Stash',
      description: `stash@{0}: saved work`,
    });
    coordinator.handleMessage('sidebar', { type: 'dropStash', ref: 'stash@{0}' });
    await vi.waitFor(() => expect(mocks.dropStash).toHaveBeenCalledWith('/repo', 'stash@{0}'));
    expect(mocks.showWarningMessage).not.toHaveBeenCalled();
  });

  it('rejects stash actions for refs absent from the loaded snapshot', async () => {
    await openBoth();
    coordinator.handleMessage('sidebar', { type: 'applyStash', ref: 'stash@{99}' });
    await vi.waitFor(() => expect(mocks.showWarningMessage).toHaveBeenCalledWith(
      expect.stringContaining('no longer available'),
    ));
    expect(mocks.applyStash).not.toHaveBeenCalled();
  });

  it('adds all loaded worktree roots to the diff allowlist', async () => {
    const diffProvider = { setAllowedRepoRoots: vi.fn(), clearAllowedRepoRoots: vi.fn() };
    mocks.discoverWorkspaceRepositories.mockResolvedValue([
      { repoRoot: '/repo', repoName: 'repo', commonDir: '/repo/.git', currentBranch: 'main' },
      { repoRoot: '/other', repoName: 'other', commonDir: '/other/.git', currentBranch: 'dev' },
    ]);
    mocks.getRepoSnapshot.mockResolvedValue({
      ...MAIN_AND_FEATURE(),
      worktrees: [
        {
          path: '/repo', headHash: sha('a'), branchName: 'main', isDetached: false, isBare: false,
          isMain: true, isCurrent: true, isLocked: false, isPrunable: false,
        },
        {
          path: '/linked', headHash: sha('b'), branchName: 'feature', isDetached: false, isBare: false,
          isMain: false, isCurrent: false, isLocked: false, isPrunable: false,
        },
      ],
    });
    coordinator = new RepoCoordinator(host, diffProvider as never);
    await openBoth();
    expect([...diffProvider.setAllowedRepoRoots.mock.calls[0][0]]).toEqual(['/repo', '/other', '/linked']);
  });

  it('queues a create worktree dialog until a cold-start editor is ready', async () => {
    coordinator.attach(sidebar);
    coordinator.handleMessage('sidebar', { type: 'webviewReady' });
    await vi.waitFor(() => expect(sidebar.ofType('repoSnapshot')).toHaveLength(1));
    coordinator.attach(editor);

    coordinator.handleMessage('sidebar', {
      type: 'gitAction',
      payload: { action: 'createWorktree' },
    });
    await vi.waitFor(() => expect(host.openPanel).toHaveBeenCalledTimes(1));
    expect(editor.ofType('showCreateWorktreeDialog')).toHaveLength(0);

    coordinator.handleMessage('editor', { type: 'webviewReady' });
    expect(editor.ofType('showCreateWorktreeDialog')).toContainEqual({
      type: 'showCreateWorktreeDialog',
      payload: expect.objectContaining({
        repoRoot: '/repo',
        availableBranches: ['main', 'feature'],
        branchLocked: false,
      }),
    });
  });

  it('queues the dirty-worktree dialog for a cold-start editor without creating the branch', async () => {
    mocks.hasWorkingTreeChanges.mockResolvedValue(true);
    mocks.showQuickPick.mockResolvedValueOnce({ label: 'Leave Changes Here & Create Worktree…' });
    coordinator.attach(sidebar);
    coordinator.handleMessage('sidebar', { type: 'webviewReady' });
    await vi.waitFor(() => expect(sidebar.ofType('repoSnapshot')).toHaveLength(1));
    coordinator.attach(editor);

    coordinator.handleMessage('sidebar', {
      type: 'submitCreateBranch',
      payload: { branchName: 'feature/queued', checkout: true, track: false },
    });
    await vi.waitFor(() => expect(host.openPanel).toHaveBeenCalledTimes(1));
    expect(editor.ofType('showCreateWorktreeDialog')).toHaveLength(0);

    coordinator.handleMessage('editor', { type: 'webviewReady' });
    expect(editor.ofType('showCreateWorktreeDialog')).toContainEqual({
      type: 'showCreateWorktreeDialog',
      payload: expect.objectContaining({
        initialBranchName: 'feature/queued',
        initialCreateBranch: true,
        branchLocked: true,
      }),
    });
    expect(mocks.createBranch).not.toHaveBeenCalled();
  });

  it('returns the selected worktree parent and child names, but blocks browsing in untrusted workspaces', async () => {
    await openBoth();
    mocks.showOpenDialog.mockResolvedValueOnce([{ fsPath: '/selected-worktrees' }]);
    mocks.readdir.mockResolvedValueOnce(['alpha', 'beta']);

    coordinator.handleMessage('editor', {
      type: 'browseWorktreeParentFolder',
      payload: { currentParentPath: '/current-worktrees' },
    });
    await vi.waitFor(() => expect(editor.ofType('worktreeParentFolderSelected')).toEqual([
      {
        type: 'worktreeParentFolderSelected',
        payload: {
          parentFolderPath: '/selected-worktrees',
          existingChildNames: ['alpha', 'beta'],
        },
      },
    ]));

    mocks.isTrusted = false;
    coordinator.handleMessage('editor', {
      type: 'browseWorktreeParentFolder',
      payload: { currentParentPath: '/current-worktrees' },
    });
    expect(mocks.showOpenDialog).toHaveBeenCalledTimes(1);
  });

  it('rejects unsafe worktree submissions before invoking Git', async () => {
    mocks.getRepoSnapshot.mockResolvedValue({
      ...MAIN_AND_FEATURE(),
      localBranches: MAIN_AND_FEATURE().localBranches.map((item) =>
        item.name === 'feature' ? { ...item, worktreePath: '/linked-feature' } : item,
      ),
    });
    mocks.stat.mockImplementation(async (candidate: string) => {
      const existingTarget = path.resolve('/worktrees', 'existing');
      if (candidate === '/repo/sub' || candidate === '/worktrees' || candidate === existingTarget) {
        return { isDirectory: () => candidate !== existingTarget };
      }
      throw Object.assign(new Error('missing'), { code: 'ENOENT' });
    });
    await openBoth();

    const submissions = [
      {
        branchName: 'bad..name',
        createBranch: true,
        parentFolderPath: '/worktrees',
        folderName: 'invalid',
      },
      {
        branchName: 'feature',
        createBranch: false,
        parentFolderPath: '/worktrees',
        folderName: 'checked-out',
      },
      {
        branchName: 'feature/new',
        createBranch: true,
        parentFolderPath: '/repo/sub',
        folderName: 'nested',
      },
      {
        branchName: 'feature/new',
        createBranch: true,
        parentFolderPath: '/worktrees',
        folderName: 'existing',
      },
    ];
    for (const [index, payload] of submissions.entries()) {
      coordinator.handleMessage('editor', {
        type: 'submitCreateWorktree',
        payload: { ...payload, openInNewWindow: false },
      });
      await vi.waitFor(() => expect(mocks.showWarningMessage).toHaveBeenCalledTimes(index + 1));
    }
    expect(mocks.addWorktree).not.toHaveBeenCalled();
  });

  it('rejects Windows case-mismatched paths nested inside the repository', async () => {
    mocks.discoverWorkspaceRepositories.mockResolvedValue([{
      repoRoot: 'C:\\Repos\\App',
      repoName: 'App',
      commonDir: 'C:\\Repos\\App\\.git',
      currentBranch: 'main',
    }]);
    mocks.getRepoSnapshot.mockResolvedValue({
      ...MAIN_AND_FEATURE(),
      repoRoot: 'C:\\Repos\\App',
    });
    mocks.stat.mockResolvedValue({ isDirectory: () => true });
    await openBoth();

    coordinator.handleMessage('editor', {
      type: 'submitCreateWorktree',
      payload: {
        branchName: 'feature/new',
        createBranch: true,
        parentFolderPath: 'c:/repos/app/sub',
        folderName: 'nested',
        openInNewWindow: false,
      },
    });
    await vi.waitFor(() => expect(mocks.showWarningMessage).toHaveBeenCalledWith(
      'The new worktree cannot be created inside the repository.',
    ));
    expect(mocks.addWorktree).not.toHaveBeenCalled();
  });

  it('blocks worktree submission and Git invocation in an untrusted workspace', async () => {
    await openBoth();
    mocks.isTrusted = false;

    coordinator.handleMessage('editor', {
      type: 'submitCreateWorktree',
      payload: {
        branchName: 'feature/new',
        createBranch: true,
        parentFolderPath: '/worktrees',
        folderName: 'new',
        openInNewWindow: true,
      },
    });

    expect(mocks.stat).not.toHaveBeenCalled();
    expect(mocks.addWorktree).not.toHaveBeenCalled();
    expect(editor.ofType('repoError').at(-1)).toMatchObject({
      payload: { code: 'UNTRUSTED_WORKSPACE' },
    });
  });

  it('opens newly created worktrees only when requested', async () => {
    mocks.stat.mockImplementation(async (candidate: string) => {
      if (candidate === '/worktrees') {
        return { isDirectory: () => true };
      }
      throw Object.assign(new Error('missing'), { code: 'ENOENT' });
    });
    await openBoth();

    coordinator.handleMessage('editor', {
      type: 'submitCreateWorktree',
      payload: {
        branchName: 'feature/new',
        createBranch: true,
        parentFolderPath: '/worktrees',
        folderName: 'open',
        openInNewWindow: true,
      },
    });
    await vi.waitFor(() => expect(mocks.executeCommand).toHaveBeenCalledWith(
      'vscode.openFolder',
      expect.objectContaining({ fsPath: path.resolve('/worktrees', 'open') }),
      { forceNewWindow: true },
    ));

    mocks.executeCommand.mockClear();
    coordinator.handleMessage('editor', {
      type: 'submitCreateWorktree',
      payload: {
        branchName: 'feature/closed',
        createBranch: true,
        parentFolderPath: '/worktrees',
        folderName: 'closed',
        openInNewWindow: false,
      },
    });
    await vi.waitFor(() => expect(mocks.addWorktree).toHaveBeenCalledTimes(2));
    expect(mocks.executeCommand).not.toHaveBeenCalledWith(
      'vscode.openFolder',
      expect.anything(),
      expect.anything(),
    );
  });

  it('opens a pre-filled worktree dialog when leaving dirty changes in the current worktree', async () => {
    mocks.hasWorkingTreeChanges.mockResolvedValue(true);
    mocks.showQuickPick.mockResolvedValueOnce({ label: 'Leave Changes Here & Create Worktree…' });
    mocks.readdir.mockResolvedValueOnce(['repo']);
    await openBoth();

    coordinator.handleMessage('sidebar', {
      type: 'submitCreateBranch',
      payload: { branchName: 'feature/new', checkout: true, track: false },
    });
    await vi.waitFor(() => expect(editor.ofType('showCreateWorktreeDialog')).toHaveLength(1));
    expect(editor.ofType('showCreateWorktreeDialog')).toContainEqual({
      type: 'showCreateWorktreeDialog',
      payload: {
        repoRoot: '/repo',
        repoName: 'repo',
        defaultParentPath: path.dirname('/repo'),
        existingChildNames: ['repo'],
        availableBranches: ['main', 'feature'],
        allLocalBranchNames: ['main', 'feature'],
        initialBranchName: 'feature/new',
        initialCreateBranch: true,
        branchLocked: true,
      },
    });
    expect(mocks.showOpenDialog).not.toHaveBeenCalled();
    expect(mocks.addWorktree).not.toHaveBeenCalled();
    expect(mocks.createBranch).not.toHaveBeenCalled();
    expect(mocks.stashChanges).not.toHaveBeenCalled();
    expect(mocks.discardWorkingTreeChanges).not.toHaveBeenCalled();

    mocks.stat.mockImplementation(async (candidate: string) => {
      if (candidate === '/worktrees') {
        return { isDirectory: () => true };
      }
      throw Object.assign(new Error('missing'), { code: 'ENOENT' });
    });
    coordinator.handleMessage('editor', {
      type: 'submitCreateWorktree',
      payload: {
        branchName: 'feature/new',
        createBranch: true,
        parentFolderPath: '/worktrees',
        folderName: 'repo-feature-new',
        openInNewWindow: false,
      },
    });
    await vi.waitFor(() => expect(mocks.addWorktree).toHaveBeenCalledWith(
      '/repo',
      path.resolve('/worktrees', 'repo-feature-new'),
      { branchName: 'feature/new', createBranch: true, startPoint: undefined },
    ));
  });

  it('blocks main and current worktree removal without prompting or invoking Git', async () => {
    mocks.getRepoSnapshot.mockResolvedValue({
      ...MAIN_AND_FEATURE(),
      worktrees: [
        {
          path: '/repo', headHash: sha('a'), branchName: 'main', isDetached: false, isBare: false,
          isMain: true, isCurrent: true, isLocked: false, isPrunable: false,
        },
        {
          path: '/linked-current', headHash: sha('b'), branchName: 'feature', isDetached: false, isBare: false,
          isMain: false, isCurrent: true, isLocked: false, isPrunable: false,
        },
      ],
    });
    await openBoth();

    for (const target of ['/repo', '/linked-current']) {
      coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'removeWorktree', target },
      });
    }
    await vi.waitFor(() => expect(mocks.showWarningMessage).toHaveBeenCalledTimes(2));
    expect(mocks.showQuickPick).not.toHaveBeenCalled();
    expect(mocks.removeWorktree).not.toHaveBeenCalled();
    expect(mocks.showWarningMessage.mock.calls.map((call) => call[0])).toEqual(expect.arrayContaining([
      'The main worktree cannot be removed.',
      'The currently open worktree cannot be removed.',
    ]));
  });

  it('requires silent force confirmation after a dirty worktree removal fails', async () => {
    const linkedPath = '/repos/dirty';
    mocks.getRepoSnapshot.mockResolvedValue({
      ...MAIN_AND_FEATURE(),
      worktrees: [
        {
          path: '/repo', headHash: sha('a'), branchName: 'main', isDetached: false, isBare: false,
          isMain: true, isCurrent: true, isLocked: false, isPrunable: false,
        },
        {
          path: linkedPath, headHash: sha('b'), branchName: 'feature', isDetached: false, isBare: false,
          isMain: false, isCurrent: false, isLocked: false, isPrunable: false,
        },
      ],
    });
    mocks.removeWorktree
      .mockRejectedValueOnce(new GitExecutionError(
        'dirty worktree',
        'COMMAND_FAILED',
        128,
        'fatal: working trees containing modified or untracked files cannot be moved',
      ));
    mocks.showQuickPick
      .mockResolvedValueOnce({ label: 'Remove Worktree' })
      .mockResolvedValueOnce({ label: 'Force Remove Worktree' });
    mocks.showErrorMessage.mockClear();
    await openBoth();

    coordinator.handleMessage('sidebar', {
      type: 'gitAction',
      payload: { action: 'removeWorktree', target: linkedPath },
    });

    await vi.waitFor(() => expect(mocks.removeWorktree).toHaveBeenCalledTimes(2));
    expect(mocks.showErrorMessage).not.toHaveBeenCalled();
    expect(mocks.removeWorktree).toHaveBeenNthCalledWith(1, '/repo', linkedPath, false);
    expect(mocks.removeWorktree).toHaveBeenNthCalledWith(2, '/repo', linkedPath, true);
    expect(mocks.showQuickPick).toHaveBeenNthCalledWith(
      2,
      [{ label: 'Force Remove Worktree' }, { label: 'Cancel' }],
      expect.objectContaining({ title: 'Force Remove Worktree "feature"' }),
    );
  });

  it('surfaces a non-dirty worktree removal failure without showing the force prompt', async () => {
    const linkedPath = '/repos/permission-denied';
    mocks.getRepoSnapshot.mockResolvedValue({
      ...MAIN_AND_FEATURE(),
      worktrees: [
        {
          path: '/repo', headHash: sha('a'), branchName: 'main', isDetached: false, isBare: false,
          isMain: true, isCurrent: true, isLocked: false, isPrunable: false,
        },
        {
          path: linkedPath, headHash: sha('c'), branchName: 'feature-denied', isDetached: false, isBare: false,
          isMain: false, isCurrent: false, isLocked: false, isPrunable: false,
        },
      ],
    });
    mocks.removeWorktree.mockRejectedValueOnce(new GitExecutionError(
      'permission denied',
      'COMMAND_FAILED',
      128,
      'fatal: permission denied while removing worktree',
    ));
    mocks.showQuickPick.mockResolvedValueOnce({ label: 'Remove Worktree' });
    mocks.showErrorMessage.mockClear();
    await openBoth();

    coordinator.handleMessage('sidebar', {
      type: 'gitAction',
      payload: { action: 'removeWorktree', target: linkedPath },
    });

    await vi.waitFor(() => expect(mocks.showErrorMessage).toHaveBeenCalled());
    expect(mocks.removeWorktree).toHaveBeenCalledTimes(1);
    expect(mocks.showErrorMessage).toHaveBeenCalledWith(
      expect.stringContaining('Removing worktree feature-denied failed'),
    );
    expect(mocks.showQuickPick).toHaveBeenCalledTimes(1);
  });

  it('rejects clone requests in untrusted workspaces', async () => {
    mocks.isTrusted = false;
    await coordinator.cloneRepository();
    expect(mocks.showWarningMessage).toHaveBeenCalledWith(
      'Trust this workspace in VS Code before using Git Repo & Branch Explorer. Git commands are disabled in untrusted workspaces.',
    );
  });

  it('does not inspect folders or initialize a repository in an untrusted workspace', async () => {
    mocks.isTrusted = false;

    await coordinator.initRepository();

    expect(mocks.fsExistsSync).not.toHaveBeenCalled();
    expect(mocks.findEnclosingRepoRoot).not.toHaveBeenCalled();
    expect(mocks.initRepository).not.toHaveBeenCalled();
  });

  it('requires an explicit silent choice before creating a nested repository', async () => {
    mocks.workspaceFolders = [{ name: 'project', uri: { fsPath: '/project' } }];
    mocks.discoverWorkspaceRepositories.mockResolvedValue([]);
    mocks.showQuickPick
      .mockResolvedValueOnce({ label: 'Choose Another Folder on Disk…', action: 'choose' })
      .mockResolvedValueOnce({ label: 'Cancel', action: 'cancel' });
    mocks.showOpenDialog.mockResolvedValueOnce([{ fsPath: '/project/nested' }]);
    mocks.findEnclosingRepoRoot.mockResolvedValueOnce('/project');

    await coordinator.initRepository();

    expect(mocks.findEnclosingRepoRoot).toHaveBeenCalledWith('/project/nested');
    expect(mocks.showQuickPick).toHaveBeenLastCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ label: 'Create Nested Repository Here' }),
        expect.objectContaining({ label: 'Cancel' }),
      ]),
      {
        title: 'Folder Is Inside an Existing Git Repository',
        placeHolder: 'Parent repository: /project',
        ignoreFocusOut: true,
      },
    );
    expect(mocks.initRepository).not.toHaveBeenCalled();
  });

  it('initializes an open non-Git workspace folder and selects it immediately', async () => {
    mocks.workspaceFolders = [{ name: 'new-repo', uri: { fsPath: '/new-repo' } }];
    mocks.discoverWorkspaceRepositories.mockResolvedValue([
      {
        repoRoot: '/new-repo',
        repoName: 'new-repo',
        commonDir: '/new-repo/.git',
        currentBranch: 'main',
        isDetachedHead: false,
        isWorkspaceFolder: true,
      },
    ]);
    mocks.getRepoSnapshot.mockResolvedValue({
      ...MAIN_AND_FEATURE(),
      repoName: 'new-repo',
      repoRoot: '/new-repo',
      currentBranch: 'main',
      localBranches: [],
      commits: [],
    });
    mocks.showQuickPick.mockResolvedValueOnce({
      label: 'new-repo',
      description: '/new-repo',
      action: 'folder',
      targetDir: '/new-repo',
    });
    mocks.initRepository.mockResolvedValueOnce('/new-repo');

    await coordinator.initRepository();

    expect(mocks.initRepository).toHaveBeenCalledWith('/new-repo');
    expect(mocks.getRepoSnapshot).toHaveBeenCalledWith('/new-repo', {
      skipTopLevelResolve: true,
    });
    expect(mocks.showInformationMessage).toHaveBeenCalledWith(
      'Initialized Git repository in new-repo',
    );
  });

  it('blocks a second clone while clone operation is in progress', async () => {
    let resolveClone!: (path: string) => void;
    mocks.cloneRepository.mockImplementation(() => new Promise<string>((resolve) => { resolveClone = resolve; }));
    chooseCloneSource({ label: 'Clone from URL or Local Folder...', value: 'url' });
    mocks.showQuickPick
      .mockResolvedValueOnce({ label: 'Clone into Workspace Root', detail: '/repo', useWorkspaceRoot: true })
      .mockResolvedValueOnce({ label: 'Open in Git Repo & Branch Explorer (Stay in Window)', action: 'stay', detail: '/repo/slow' });
    mocks.showInputBox
      .mockResolvedValueOnce('https://github.com/owner/slow.git')
      .mockResolvedValueOnce('slow');
    const first = coordinator.cloneRepository();
    await vi.waitFor(() => expect(mocks.cloneRepository).toHaveBeenCalled());
    await coordinator.cloneRepository();
    expect(mocks.showInformationMessage).toHaveBeenCalledWith('Another Git operation is already running.');
    resolveClone('/repo/slow');
    await first;
  });

  it('clones a pasted URL into the workspace root and opens it in place', async () => {
    mocks.cloneRepository.mockResolvedValue('/repo/project');
    chooseCloneSource({ label: 'Clone from URL or Local Folder...', value: 'url' });
    mocks.showQuickPick
      .mockResolvedValueOnce({ label: 'Clone into Workspace Root', detail: '/repo', useWorkspaceRoot: true })
      .mockResolvedValueOnce({ label: 'Open in Git Repo & Branch Explorer (Stay in Window)', action: 'stay', detail: '/repo/project' });
    mocks.showInputBox
      .mockResolvedValueOnce('https://github.com/owner/project.git')
      .mockResolvedValueOnce('project');

    await coordinator.cloneRepository();

    expect(mocks.cloneRepository).toHaveBeenCalledWith(
      'https://github.com/owner/project.git',
      '/repo',
      'project',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(mocks.showInformationMessage).toHaveBeenCalledWith('Opened project in Git Repo & Branch Explorer.');
  });

  it('uses explicit source and destination clone prompts and accepts local paths with spaces', async () => {
    chooseCloneSource({ label: 'Clone from URL or Local Folder...', value: 'url' });
    mocks.showQuickPick
      .mockResolvedValueOnce({ label: 'Choose another folder…', useWorkspaceRoot: false })
      .mockResolvedValueOnce(undefined);
    mocks.showInputBox
      .mockResolvedValueOnce('F:\\Syncthing\\TestRepos\\origin.git')
      .mockResolvedValueOnce('origin');
    mocks.showOpenDialog.mockResolvedValueOnce([{ fsPath: 'F:\\Syncthing\\Clones' }]);
    mocks.cloneRepository.mockResolvedValueOnce('F:\\Syncthing\\Clones\\origin');

    await coordinator.cloneRepository();

    expect(mocks.quickPickInstances[0]?.items).toContainEqual(
      expect.objectContaining({ label: 'Clone from URL or Local Folder...' }),
    );
    expect(mocks.showInputBox.mock.calls[0][0]).toEqual(expect.objectContaining({
      prompt: expect.stringMatching(/source.*URL.*local folder path.*clone FROM/i),
      placeHolder: expect.stringContaining('F:\\Syncthing\\TestRepos\\origin.git'),
    }));
    expect(mocks.showOpenDialog).toHaveBeenCalledWith(expect.objectContaining({
      title: 'Select Destination Folder to Clone "origin" Into',
      openLabel: 'Select Destination Folder',
      defaultUri: expect.objectContaining({ fsPath: '/repo' }),
    }));
    expect(mocks.cloneRepository).toHaveBeenCalledWith(
      'F:\\Syncthing\\TestRepos\\origin.git',
      'F:\\Syncthing\\Clones',
      'origin',
      expect.anything(),
    );
  });

  it.each([
    ['F:\\Syncthing\\TestRepos\\origin.git', 'origin'],
    ['https://github.com/org/repo.git', 'repo'],
  ])('clones %s directly from the interactive QuickPick', async (source, folderName) => {
    mocks.cloneSourceSelections.push({ kind: 'input', value: source });
    mocks.showQuickPick
      .mockResolvedValueOnce({ label: 'Clone into Workspace Root', detail: '/repo', useWorkspaceRoot: true })
      .mockResolvedValueOnce(undefined);
    mocks.showInputBox.mockResolvedValueOnce(folderName);

    await coordinator.cloneRepository();

    const picker = mocks.quickPickInstances[0];
    expect(picker?.title).toBe('Clone Repository');
    expect(picker?.placeholder).toBe(
      'Paste a repository URL or local folder path, or choose a provider below',
    );
    expect(picker?.items[0]).toMatchObject({
      label: `Clone from "${source}"`,
      description: 'URL or Local Folder',
      alwaysShow: true,
    });
    expect(mocks.showInputBox).toHaveBeenCalledTimes(1);
    expect(mocks.showInputBox).toHaveBeenCalledWith(expect.objectContaining({
      prompt: 'Folder name',
      value: folderName,
    }));
    expect(mocks.cloneRepository).toHaveBeenCalledWith(
      source,
      '/repo',
      folderName,
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(picker?.dispose).toHaveBeenCalledTimes(1);
  });

  it.each(['-unsafe', 'ext::sh -c id', 'https://example.com/repo.git\u0000bad'])(
    'rejects unsafe direct clone input %j and allows correction',
    async (source) => {
      mocks.cloneSourceSelections.push({ kind: 'input', value: source });
      mocks.showInputBox.mockResolvedValueOnce(undefined);

      await coordinator.cloneRepository();

      expect(mocks.showWarningMessage).toHaveBeenCalledWith(expect.stringMatching(/must not|unsafe|control/i));
      expect(mocks.showInputBox).toHaveBeenCalledWith(expect.objectContaining({ value: source }));
      expect(mocks.showOpenDialog).not.toHaveBeenCalled();
      expect(mocks.cloneRepository).not.toHaveBeenCalled();
      expect(mocks.quickPickInstances[0]?.dispose).toHaveBeenCalledTimes(1);
    },
  );

  it('disposes the clone source QuickPick when it is hidden', async () => {
    mocks.cloneSourceSelections.push({ kind: 'hide' });

    await coordinator.cloneRepository();

    expect(mocks.cloneRepository).not.toHaveBeenCalled();
    expect(mocks.quickPickInstances[0]?.dispose).toHaveBeenCalledTimes(1);
  });

  it('discovers and activates a cloned repository immediately after adding it to the workspace', async () => {
    chooseCloneSource({ label: 'Clone from URL or Local Folder...', value: 'url' });
    mocks.showQuickPick
      .mockResolvedValueOnce({ label: 'Clone into Workspace Root', useWorkspaceRoot: true })
      .mockResolvedValueOnce({ label: 'Add to Workspace', action: 'add' });
    mocks.showInputBox
      .mockResolvedValueOnce('https://github.com/owner/cloned.git')
      .mockResolvedValueOnce('cloned');
    mocks.cloneRepository.mockResolvedValueOnce('/repo/cloned');
    mocks.discoverWorkspaceRepositories.mockResolvedValueOnce([{
      repoRoot: '/repo/cloned',
      repoName: 'cloned',
      commonDir: '/repo/cloned/.git',
      currentBranch: 'main',
    }]);
    mocks.getRepoSnapshot.mockResolvedValueOnce({
      ...MAIN_AND_FEATURE(),
      repoRoot: '/repo/cloned',
      repoName: 'cloned',
    });

    await coordinator.cloneRepository();

    expect(mocks.updateWorkspaceFolders).toHaveBeenCalledWith(
      1,
      0,
      expect.objectContaining({ uri: expect.objectContaining({ fsPath: '/repo/cloned' }) }),
    );
    expect(mocks.discoverWorkspaceRepositories).toHaveBeenCalledWith(
      ['/repo', '/repo/cloned'],
      '/repo',
    );
    expect(coordinator.getActiveRepoRoot()).toBe('/repo/cloned');
  });

  it('removes only an exact normalized workspace-folder match', async () => {
    mocks.workspaceFolders = [
      { name: 'Repo', uri: { fsPath: 'C:\\Repos\\Repo' } },
      { name: 'Other', uri: { fsPath: 'C:\\Repos\\Other' } },
    ];

    coordinator.handleMessage('sidebar', {
      type: 'gitAction',
      payload: { action: 'removeRepoFromWorkspace', target: 'C:\\Repos\\Repo\\spoof' },
    });
    coordinator.handleMessage('sidebar', {
      type: 'gitAction',
      payload: { action: 'removeRepoFromWorkspace', target: 'C:\\Repos\\Repo2' },
    });
    expect(mocks.updateWorkspaceFolders).not.toHaveBeenCalled();

    coordinator.handleMessage('sidebar', {
      type: 'gitAction',
      payload: { action: 'removeRepoFromWorkspace', target: 'c:/repos/repo/' },
    });
    await vi.waitFor(() => expect(mocks.updateWorkspaceFolders).toHaveBeenCalledWith(0, 1));
  });

  it('browses GitHub repositories', async () => {
    mocks.listGitHubRepos.mockResolvedValue([
      { provider: 'github', fullName: 'owner/project', cloneUrl: 'https://github.com/owner/project.git' },
    ]);
    chooseCloneSource({ label: 'Browse GitHub (github.com)', value: 'github' });
    mocks.showQuickPick
      .mockResolvedValueOnce({
        label: 'owner/project',
        repo: { provider: 'github', fullName: 'owner/project', cloneUrl: 'https://github.com/owner/project.git' },
      })
      .mockResolvedValueOnce({ label: 'Clone into Workspace Root', detail: '/repo', useWorkspaceRoot: true })
      .mockResolvedValueOnce(undefined);
    mocks.showInputBox.mockResolvedValueOnce('project');
    await coordinator.cloneRepository();
    expect(mocks.listGitHubRepos).toHaveBeenCalledWith('token');
  });

  it('prompts for an Enterprise URI and browses GitHub Enterprise repositories', async () => {
    mocks.getConfiguration.mockImplementation((section: string) => ({
      get: (_key: string, fallback: unknown) =>
        section === 'gitRepoAndBranchExplorer' && _key === 'workspaceRoot' ? '/repo' :
          section === 'github-enterprise' && _key === 'uri' ? '' : fallback,
      update: mocks.updateConfiguration,
    }));
    mocks.listGitHubEnterpriseRepos.mockResolvedValue([
      { provider: 'githubEnterprise', fullName: 'acme/project', cloneUrl: 'https://git.corp.example.com/acme/project.git' },
    ]);
    chooseCloneSource({ label: 'Browse GitHub Enterprise (*.ghe.com / Server)', value: 'githubEnterprise' });
    mocks.showQuickPick
      .mockResolvedValueOnce('Use for this clone only')
      .mockResolvedValueOnce({
        label: 'acme/project',
        repo: { provider: 'githubEnterprise', fullName: 'acme/project', cloneUrl: 'https://git.corp.example.com/acme/project.git' },
      })
      .mockResolvedValueOnce({ label: 'Clone into Workspace Root', detail: '/repo', useWorkspaceRoot: true })
      .mockResolvedValueOnce(undefined);
    mocks.showInputBox
      .mockResolvedValueOnce('https://git.corp.example.com')
      .mockResolvedValueOnce('project');
    await coordinator.cloneRepository();
    expect(mocks.listGitHubEnterpriseRepos).toHaveBeenCalledWith('https://git.corp.example.com', 'token');
  });

  it('prefers a valid extension GitHub Enterprise URL and shows it in the clone picker', async () => {
    mocks.getConfiguration.mockImplementation((section: string) => ({
      get: (_key: string, fallback: unknown) => {
        if (section === 'gitRepoAndBranchExplorer' && _key === 'workspaceRoot') return '/repo';
        if (section === 'gitRepoAndBranchExplorer' && _key === 'clone.defaultGitHubEnterpriseUrl') {
          return 'https://extension.ghe.com';
        }
        if (section === 'github-enterprise' && _key === 'uri') return 'https://vscode.ghe.com';
        return fallback;
      },
      update: mocks.updateConfiguration,
    }));
    mocks.listGitHubEnterpriseRepos.mockResolvedValue([
      { provider: 'githubEnterprise', fullName: 'acme/project', cloneUrl: 'https://extension.ghe.com/acme/project.git' },
    ]);
    chooseCloneSource({ label: 'Browse GitHub Enterprise (*.ghe.com / Server)', value: 'githubEnterprise' });
    mocks.showQuickPick
      .mockResolvedValueOnce({
        label: 'acme/project',
        repo: { provider: 'githubEnterprise', fullName: 'acme/project', cloneUrl: 'https://extension.ghe.com/acme/project.git' },
      })
      .mockResolvedValueOnce({ label: 'Clone into Workspace Root', detail: '/repo', useWorkspaceRoot: true })
      .mockResolvedValueOnce(undefined);
    mocks.showInputBox.mockResolvedValueOnce('project');

    await coordinator.cloneRepository();

    expect(mocks.quickPickInstances[0]?.items).toContainEqual(
      expect.objectContaining({
        value: 'githubEnterprise',
        detail: 'Using https://extension.ghe.com',
      }),
    );
    expect(mocks.listGitHubEnterpriseRepos).toHaveBeenCalledWith('https://extension.ghe.com', 'token');
    expect(mocks.showInputBox).not.toHaveBeenCalledWith(expect.objectContaining({
      title: 'GitHub Enterprise',
    }));
  });

  it('falls back to VS Code github-enterprise.uri when the extension default is empty', async () => {
    mocks.getConfiguration.mockImplementation((section: string) => ({
      get: (_key: string, fallback: unknown) => {
        if (section === 'gitRepoAndBranchExplorer' && _key === 'workspaceRoot') return '/repo';
        if (section === 'github-enterprise' && _key === 'uri') return 'https://vscode.ghe.com';
        return fallback;
      },
      update: mocks.updateConfiguration,
    }));
    mocks.listGitHubEnterpriseRepos.mockResolvedValue([]);
    chooseCloneSource({ label: 'Browse GitHub Enterprise (*.ghe.com / Server)', value: 'githubEnterprise' });
    mocks.showQuickPick.mockResolvedValueOnce(undefined);

    await coordinator.cloneRepository();

    expect(mocks.listGitHubEnterpriseRepos).toHaveBeenCalledWith('https://vscode.ghe.com', 'token');
    expect(mocks.quickPickInstances[0]?.items).toContainEqual(
      expect.objectContaining({
        value: 'githubEnterprise',
        detail: 'Using https://vscode.ghe.com',
      }),
    );
  });

  it('does not warn for an invalid extension default and pre-fills it for correction', async () => {
    mocks.getConfiguration.mockImplementation((section: string) => ({
      get: (_key: string, fallback: unknown) => {
        if (section === 'gitRepoAndBranchExplorer' && _key === 'workspaceRoot') return '/repo';
        if (section === 'gitRepoAndBranchExplorer' && _key === 'clone.defaultGitHubEnterpriseUrl') {
          return ' http://invalid.example.com ';
        }
        if (section === 'github-enterprise' && _key === 'uri') return 'https://vscode.ghe.com';
        return fallback;
      },
      update: mocks.updateConfiguration,
    }));
    chooseCloneSource({ label: 'Browse GitHub Enterprise (*.ghe.com / Server)', value: 'githubEnterprise' });
    mocks.showInputBox.mockResolvedValueOnce(undefined);

    await coordinator.cloneRepository();

    expect(mocks.showWarningMessage).not.toHaveBeenCalled();
    expect(mocks.showInputBox).toHaveBeenCalledWith(expect.objectContaining({
      title: 'GitHub Enterprise',
      value: ' http://invalid.example.com ',
    }));
    expect(mocks.listGitHubEnterpriseRepos).not.toHaveBeenCalled();
  });

  it.each([
    ['nothing is stored', '', 'https://Acme.ghe.com/', 'https://acme.ghe.com'],
    ['the stored value differs', 'https://old.ghe.com', 'https://New.ghe.com/', 'https://new.ghe.com'],
  ])('offers to save an entered Enterprise URL when %s', async (_label, storedUrl, enteredUrl, normalizedUrl) => {
    let extensionSettingReads = 0;
    mocks.getConfiguration.mockImplementation((section: string) => ({
      get: (_key: string, fallback: unknown) => {
        if (section === 'gitRepoAndBranchExplorer' && _key === 'workspaceRoot') return '/repo';
        if (section === 'gitRepoAndBranchExplorer' && _key === 'clone.defaultGitHubEnterpriseUrl') {
          extensionSettingReads++;
          return extensionSettingReads <= 2 ? (storedUrl ? '' : storedUrl) : storedUrl;
        }
        if (section === 'github-enterprise' && _key === 'uri') return '';
        return fallback;
      },
      update: mocks.updateConfiguration,
    }));
    mocks.listGitHubEnterpriseRepos.mockResolvedValue([]);
    chooseCloneSource({ label: 'Browse GitHub Enterprise (*.ghe.com / Server)', value: 'githubEnterprise' });
    mocks.showInputBox.mockResolvedValueOnce(enteredUrl);
    mocks.showQuickPick
      .mockResolvedValueOnce('Save as default for next time')
      .mockResolvedValueOnce(undefined);

    await coordinator.cloneRepository();

    expect(mocks.showQuickPick).toHaveBeenCalledWith(
      ['Save as default for next time', 'Use for this clone only'],
      expect.objectContaining({
        title: 'Save GitHub Enterprise URL?',
        placeHolder: `Save ${normalizedUrl} as your default GitHub Enterprise URL for next time?`,
      }),
    );
    expect(mocks.updateConfiguration).toHaveBeenCalledWith(
      'clone.defaultGitHubEnterpriseUrl',
      normalizedUrl,
      1,
    );
    expect(mocks.listGitHubEnterpriseRepos).toHaveBeenCalledWith(normalizedUrl, 'token');
  });

  it('does not offer to save an entered URL matching the stored URL after normalization', async () => {
    let extensionSettingReads = 0;
    mocks.getConfiguration.mockImplementation((section: string) => ({
      get: (_key: string, fallback: unknown) => {
        if (section === 'gitRepoAndBranchExplorer' && _key === 'workspaceRoot') return '/repo';
        if (section === 'gitRepoAndBranchExplorer' && _key === 'clone.defaultGitHubEnterpriseUrl') {
          extensionSettingReads++;
          return extensionSettingReads <= 2 ? '' : 'https://Acme.ghe.com/';
        }
        if (section === 'github-enterprise' && _key === 'uri') return '';
        return fallback;
      },
      update: mocks.updateConfiguration,
    }));
    mocks.listGitHubEnterpriseRepos.mockResolvedValue([]);
    chooseCloneSource({ label: 'Browse GitHub Enterprise (*.ghe.com / Server)', value: 'githubEnterprise' });
    mocks.showInputBox.mockResolvedValueOnce('https://acme.ghe.com');
    mocks.showQuickPick.mockResolvedValueOnce(undefined);

    await coordinator.cloneRepository();

    expect(mocks.showQuickPick).toHaveBeenCalledTimes(1);
    expect(mocks.showQuickPick.mock.calls[0][1]).toEqual(expect.objectContaining({
      title: 'Choose GitHub Enterprise Repository',
    }));
    expect(mocks.updateConfiguration).not.toHaveBeenCalled();
  });

  it.each(['Use for this clone only', undefined])(
    'continues without saving when the save prompt returns %s',
    async (saveChoice) => {
      mocks.getConfiguration.mockImplementation((section: string) => ({
        get: (_key: string, fallback: unknown) => {
          if (section === 'gitRepoAndBranchExplorer' && _key === 'workspaceRoot') return '/repo';
          if (section === 'github-enterprise' && _key === 'uri') return '';
          return fallback;
        },
        update: mocks.updateConfiguration,
      }));
      mocks.listGitHubEnterpriseRepos.mockResolvedValue([]);
      chooseCloneSource({ label: 'Browse GitHub Enterprise (*.ghe.com / Server)', value: 'githubEnterprise' });
      mocks.showInputBox.mockResolvedValueOnce('https://acme.ghe.com/');
      mocks.showQuickPick
        .mockResolvedValueOnce(saveChoice)
        .mockResolvedValueOnce(undefined);

      await coordinator.cloneRepository();

      expect(mocks.updateConfiguration).not.toHaveBeenCalled();
      expect(mocks.listGitHubEnterpriseRepos).toHaveBeenCalledWith('https://acme.ghe.com', 'token');
    },
  );

  it('falls back to manual Azure DevOps organization after discovery fails', async () => {
    mocks.listAzureDevOpsOrganizations.mockRejectedValue(new Error('profile unavailable'));
    mocks.listAzureDevOpsRepos.mockResolvedValue([
      { provider: 'azureDevOps', fullName: 'Project/repo', cloneUrl: 'https://dev.azure.com/acme/Project/_git/repo' },
    ]);
    chooseCloneSource({ label: 'Browse Azure DevOps', value: 'azureDevOps' });
    mocks.showQuickPick
      .mockResolvedValueOnce({
        label: 'Project/repo',
        detail: 'https://dev.azure.com/acme/Project/_git/repo',
        repo: { provider: 'azureDevOps', fullName: 'Project/repo', cloneUrl: 'https://dev.azure.com/acme/Project/_git/repo' },
      })
      .mockResolvedValueOnce({ label: 'Clone into Workspace Root', detail: '/repo', useWorkspaceRoot: true })
      .mockResolvedValueOnce(undefined);
    mocks.showInputBox
      .mockResolvedValueOnce('acme')
      .mockResolvedValueOnce('repo');
    await coordinator.cloneRepository();
    expect(mocks.showInformationMessage).toHaveBeenCalledWith(
      expect.stringContaining('Azure DevOps organization discovery was unavailable'),
    );
    expect(mocks.listAzureDevOpsRepos).toHaveBeenCalledWith('acme', 'token');
  });

  it('shows Clone cancelled and resets operation state after cancellation', async () => {
    mocks.cloneRepository.mockRejectedValue(new GitExecutionError(
      'Git command cancelled.',
      'CANCELLED',
      null,
      '',
    ));
    chooseCloneSource({ label: 'Clone from URL or Local Folder...', value: 'url' });
    mocks.showQuickPick
      .mockResolvedValueOnce({ label: 'Clone into Workspace Root', detail: '/repo', useWorkspaceRoot: true });
    mocks.showInputBox
      .mockResolvedValueOnce('https://github.com/owner/repo.git')
      .mockResolvedValueOnce('repo');
    await coordinator.cloneRepository();
    expect(mocks.showInformationMessage).toHaveBeenCalledWith('Clone cancelled.');
    expect(mocks.showErrorMessage).not.toHaveBeenCalled();

    mocks.showQuickPick.mockReset();
    chooseCloneSource({ label: 'Clone from URL or Local Folder...', value: 'url' });
    mocks.showInputBox.mockReset();
    mocks.showInputBox.mockResolvedValueOnce(undefined);
    await coordinator.cloneRepository();
  });

  it('blocks checkout and deletion for a local branch checked out in another worktree', async () => {
    mocks.getRepoSnapshot.mockResolvedValue({
      ...MAIN_AND_FEATURE(),
      localBranches: [
        branch('main', true),
        { ...branch('feature', false), worktreePath: '/repos/feature' },
      ],
    });
    await openBoth();

    coordinator.handleMessage('sidebar', {
      type: 'checkoutBranch',
      payload: { branchName: 'feature' },
    });
    coordinator.handleMessage('sidebar', {
      type: 'gitAction',
      payload: { action: 'deleteBranch', target: 'feature' },
    });

    await vi.waitFor(() => expect(mocks.showWarningMessage).toHaveBeenCalledTimes(2));
    expect(mocks.checkoutBranch).not.toHaveBeenCalled();
    expect(mocks.deleteLocalBranch).not.toHaveBeenCalled();
    expect(mocks.showQuickPick).not.toHaveBeenCalled();
    expect(mocks.showWarningMessage.mock.calls.map((call) => call[0])).toEqual([
      'Branch "feature" is already checked out in another worktree: /repos/feature',
      'Branch "feature" is already checked out in another worktree: /repos/feature',
    ]);
  });

  describe('file and line history', () => {
    const historyCommit = (
      char: string,
      timestamp: number,
      filePathAtCommit = 'src/file.ts',
    ) => ({
      hash: sha(char),
      shortHash: sha(char).slice(0, 8),
      parents: [],
      subject: char,
      authorName: 'Ada',
      authorEmail: 'ada@example.com',
      authorDateIso: '2026-11-10T12:00:00Z',
      authorTimestamp: timestamp,
      refs: [],
      filePathAtCommit,
      fileStatus: 'M',
    });

    it('rejects all file and line history actions in an untrusted workspace', async () => {
      mocks.isTrusted = false;
      await coordinator.viewFileHistoryByUri({ scheme: 'file', fsPath: '/repo/src/file.ts' } as never);
      await coordinator.viewLineHistoryForActiveEditor();
      await coordinator.compareWithPreviousRevisionByUri({ scheme: 'file', fsPath: '/repo/src/file.ts' } as never);
      await coordinator.openPreviousRevisionByUri({ scheme: 'file', fsPath: '/repo/src/file.ts' } as never);
      expect(mocks.getFileHistory).not.toHaveBeenCalled();
      expect(mocks.getLineHistory).not.toHaveBeenCalled();
    });

    it('loads file history, opens the panel and broadcasts fileHistoryLoaded', async () => {
      const commit = historyCommit('a', 100);
      mocks.getFileHistory.mockResolvedValue({ commits: [commit], hasMore: true });
      await openBoth();
      await coordinator.viewFileHistoryByUri({ scheme: 'file', fsPath: '/repo/src/file.ts' } as never);
      expect(mocks.getFileHistory).toHaveBeenCalledWith('/repo', 'src/file.ts');
      expect(host.openPanel).toHaveBeenCalled();
      expect(editor.ofType('fileHistoryLoaded')).toHaveLength(1);
    });

    it('clears active file history when switching repositories', async () => {
      mocks.discoverWorkspaceRepositories.mockResolvedValue([
        { repoRoot: '/repo', repoName: 'repo', commonDir: '/repo/.git', currentBranch: 'main', isDetachedHead: false },
        { repoRoot: '/other', repoName: 'other', commonDir: '/other/.git', currentBranch: 'main', isDetachedHead: false },
      ]);
      await openBoth();
      mocks.getFileHistory.mockResolvedValue({
        commits: [historyCommit('a', 100)],
        hasMore: false,
      });
      await coordinator.viewFileHistoryByUri({ scheme: 'file', fsPath: '/repo/src/file.ts' } as never);
      coordinator.handleMessage('sidebar', {
        type: 'selectRepository',
        payload: { repoRoot: '/other' },
      });
      expect(editor.ofType('clearFileHistory')).toHaveLength(1);
    });

    it('adjusts 1-based inclusive line ranges and trims a trailing selection line', async () => {
      await openBoth();
      mocks.activeTextEditor = {
        document: { uri: { scheme: 'file', fsPath: '/repo/src/file.ts' } },
        selection: {
          active: { line: 5, character: 8 },
          start: { line: 2, character: 4 },
          end: { line: 5, character: 0 },
          isEmpty: false,
        },
      } as never;
      await coordinator.viewLineHistoryForActiveEditor();
      expect(mocks.getLineHistory).toHaveBeenCalledWith('/repo', 'src/file.ts', 3, 5);
    });

    it('uses the active cursor line for an empty selection', async () => {
      await openBoth();
      mocks.activeTextEditor = {
        document: { uri: { scheme: 'file', fsPath: '/repo/src/file.ts' } },
        selection: {
          active: { line: 21, character: 9 },
          start: { line: 21, character: 9 },
          end: { line: 21, character: 9 },
          isEmpty: true,
        },
      } as never;

      await coordinator.viewLineHistoryForActiveEditor();

      expect(mocks.getLineHistory).toHaveBeenCalledWith('/repo', 'src/file.ts', 22, 22);
      expect(editor.ofType('fileHistoryLoaded')[0]).toMatchObject({
        payload: { kind: 'line', startLine: 22, endLine: 22 },
      });
    });

    it('compares the latest commit with working tree or two revisions, and reports none', async () => {
      const diffProvider = {
        openRevisionVsWorkingTreeDiff: vi.fn(),
        openTwoRevisionFileDiff: vi.fn(),
        openSingleRevisionFile: vi.fn(),
        setAllowedRepoRoots: vi.fn(),
      };
      coordinator = new RepoCoordinator(host, diffProvider as never);
      await openBoth();

      mocks.getFileHistory.mockResolvedValue({
        commits: [historyCommit('a', 100)],
        hasMore: false,
      });
      mocks.getWorkingTreeFiles.mockResolvedValue([{ path: 'src/file.ts', indexStatus: 'M', worktreeStatus: 'M', untracked: false }]);
      await coordinator.compareWithPreviousRevisionByUri({ scheme: 'file', fsPath: '/repo/src/file.ts' } as never);
      expect(diffProvider.openRevisionVsWorkingTreeDiff).toHaveBeenCalled();

      mocks.getWorkingTreeFiles.mockResolvedValue([]);
      mocks.getFileHistory.mockResolvedValue({
        commits: [historyCommit('a', 200), historyCommit('b', 100)],
        hasMore: false,
      });
      await coordinator.compareWithPreviousRevisionByUri({ scheme: 'file', fsPath: '/repo/src/file.ts' } as never);
      expect(diffProvider.openTwoRevisionFileDiff).toHaveBeenCalled();

      mocks.getFileHistory.mockResolvedValue({ commits: [], hasMore: false });
      await coordinator.compareWithPreviousRevisionByUri({ scheme: 'file', fsPath: '/repo/src/file.ts' } as never);
      expect(mocks.showInformationMessage).toHaveBeenCalledWith('No previous revision found for this file.');
    });

    it('sorts active-history revisions chronologically and ignores forged hashes', async () => {
      const diffProvider = {
        openTwoRevisionFileDiff: vi.fn(),
        openRevisionVsWorkingTreeDiff: vi.fn(),
        openSingleRevisionFile: vi.fn(),
        setAllowedRepoRoots: vi.fn(),
      };
      coordinator = new RepoCoordinator(host, diffProvider as never);
      await openBoth();
      mocks.getFileHistory.mockResolvedValue({
        commits: [historyCommit('a', 200), historyCommit('b', 100)],
        hasMore: false,
      });
      await coordinator.viewFileHistoryByUri({ scheme: 'file', fsPath: '/repo/src/file.ts' } as never);
      coordinator.handleMessage('editor', {
        type: 'compareFileRevisions',
        payload: { olderHash: sha('a'), olderPath: 'src/file.ts', newerHash: sha('b'), newerPath: 'src/file.ts' },
      });
      await vi.waitFor(() => expect(diffProvider.openTwoRevisionFileDiff).toHaveBeenCalled());
      expect(diffProvider.openTwoRevisionFileDiff.mock.calls[0][1].shortHash).toBe(sha('b').slice(0, 8));
      expect(diffProvider.openTwoRevisionFileDiff.mock.calls[0][2].shortHash).toBe(sha('a').slice(0, 8));

      coordinator.handleMessage('editor', {
        type: 'compareFileRevisions',
        payload: { olderHash: sha('f'), olderPath: 'src/file.ts', newerHash: sha('b'), newerPath: 'src/file.ts' },
      });
      expect(diffProvider.openTwoRevisionFileDiff).toHaveBeenCalledTimes(1);
    });

    it('appends deduplicated history and closes history state with broadcasts', async () => {
      await openBoth();
      const first = historyCommit('a', 200);
      const second = historyCommit('b', 100);
      mocks.getFileHistory
        .mockResolvedValueOnce({ commits: [first], hasMore: true })
        .mockResolvedValueOnce({ commits: [first, second], hasMore: false });
      await coordinator.viewFileHistoryByUri({ scheme: 'file', fsPath: '/repo/src/file.ts' } as never);
      coordinator.handleMessage('editor', { type: 'loadMoreFileHistory' });
      await vi.waitFor(() => expect(editor.ofType('fileHistoryAppended')).toHaveLength(1));
      expect(editor.ofType('fileHistoryAppended')[0]).toMatchObject({
        payload: { commits: [second], hasMore: false },
      });
      coordinator.handleMessage('editor', { type: 'closeFileHistory' });
      expect(editor.ofType('clearFileHistory')).toHaveLength(1);
    });
  });

  describe('compare references', () => {
    it('rejects compare actions in untrusted workspaces', async () => {
      mocks.isTrusted = false;
      await coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'compareWithCurrent', target: 'refs/heads/feature' },
      });
      await coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'compareWithOther', target: 'refs/heads/feature' },
      });
      coordinator.handleMessage('editor', { type: 'swapRefComparison' });
      coordinator.handleMessage('editor', {
        type: 'openCompareFileDiff',
        payload: { filePath: 'src/file.ts', status: 'M' },
      });
      expect(mocks.compareReferences).not.toHaveBeenCalled();
      expect(mocks.openReferenceFileDiff).not.toHaveBeenCalled();
    });

    it('loads a current-branch comparison, clears file history and flushes refComparisonLoaded', async () => {
      await openBoth();
      mocks.compareReferences.mockResolvedValue({
        repoRoot: '/repo',
        baseRef: 'main',
        baseLabel: 'main',
        baseHash: sha('a'),
        targetRef: 'refs/heads/feature',
        targetLabel: 'feature',
        targetHash: sha('b'),
        commits: [],
        hasMoreCommits: false,
        behindCount: 1,
        changedFiles: [{ status: 'M', path: 'src/file.ts' }],
      });
      await coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'compareWithCurrent', target: 'refs/heads/feature' },
      });
      expect(mocks.compareReferences).toHaveBeenCalledWith('/repo', 'main', 'refs/heads/feature', 'main', 'feature');
      expect(editor.ofType('clearFileHistory')).toHaveLength(1);
      expect(editor.ofType('refComparisonLoaded')).toHaveLength(1);
      expect(host.openPanel).toHaveBeenCalled();
    });

    it('opens a silent QuickPick for compareWithOther, cancels cleanly and loads on selection', async () => {
      await openBoth();
      mocks.showQuickPick.mockResolvedValueOnce(undefined);
      await coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'compareWithOther', target: 'refs/heads/feature' },
      });
      expect(mocks.compareReferences).not.toHaveBeenCalled();
      expect(mocks.showQuickPick.mock.calls[0][1]).toMatchObject({ ignoreFocusOut: true });
      expect(mocks.showQuickPick.mock.calls[0][0]).not.toContainEqual(expect.objectContaining({ ref: 'refs/heads/feature' }));

      mocks.showQuickPick.mockResolvedValueOnce({ label: 'main', ref: 'refs/heads/main', detail: 'Local branch' });
      await coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'compareWithOther', target: 'refs/heads/feature' },
      });
      await vi.waitFor(() => expect(mocks.compareReferences).toHaveBeenCalled());
      expect(mocks.compareReferences).toHaveBeenCalledWith('/repo', 'refs/heads/main', 'refs/heads/feature', 'main', 'feature');
      expect(editor.ofType('refComparisonLoaded').length).toBeGreaterThan(0);
    });

    it('swaps the active comparison and broadcasts reversed refs', async () => {
      await openBoth();
      const initial = {
        repoRoot: '/repo',
        baseRef: 'main',
        baseLabel: 'main',
        baseHash: sha('a'),
        targetRef: 'refs/heads/feature',
        targetLabel: 'feature',
        targetHash: sha('b'),
        commits: [],
        hasMoreCommits: false,
        behindCount: 0,
        changedFiles: [],
      };
      mocks.compareReferences
        .mockResolvedValueOnce(initial)
        .mockResolvedValueOnce({ ...initial, baseRef: 'refs/heads/feature', baseLabel: 'feature', targetRef: 'main', targetLabel: 'main' });
      await coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'compareWithCurrent', target: 'refs/heads/feature' },
      });
      coordinator.handleMessage('editor', { type: 'swapRefComparison' });
      await vi.waitFor(() => expect(mocks.compareReferences).toHaveBeenCalledTimes(2));
      expect(mocks.compareReferences.mock.calls[1]).toEqual([
        '/repo', 'refs/heads/feature', 'main', 'feature', 'main',
      ]);
      expect(editor.ofType('refComparisonLoaded').length).toBeGreaterThanOrEqual(2);
    });

    it('opens only changed-file entries and rejects forged paths', async () => {
      const diffProvider = {
        openReferenceFileDiff: vi.fn(),
        openTwoRevisionFileDiff: vi.fn(),
        openRevisionVsWorkingTreeDiff: vi.fn(),
        openSingleRevisionFile: vi.fn(),
        setAllowedRepoRoots: vi.fn(),
      };
      coordinator = new RepoCoordinator(host, diffProvider as never);
      await openBoth();
      mocks.compareReferences.mockResolvedValue({
        repoRoot: '/repo',
        baseRef: 'main',
        baseLabel: 'main',
        baseHash: sha('a'),
        targetRef: 'feature',
        targetLabel: 'feature',
        targetHash: sha('b'),
        commits: [],
        hasMoreCommits: false,
        behindCount: 0,
        changedFiles: [
          { status: 'M', path: 'src/file.ts' },
          { status: 'R', path: 'src/new.ts', oldPath: 'src/old.ts' },
        ],
      });
      await coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'compareWithCurrent', target: 'refs/heads/feature' },
      });
      coordinator.handleMessage('editor', {
        type: 'openCompareFileDiff',
        payload: { filePath: 'src/new.ts', oldPath: 'src/old.ts', status: 'R' },
      });
      await vi.waitFor(() => expect(diffProvider.openReferenceFileDiff).toHaveBeenCalled());

      const callsBefore = diffProvider.openReferenceFileDiff.mock.calls.length;
      coordinator.handleMessage('editor', {
        type: 'openCompareFileDiff',
        payload: { filePath: '../secret', status: 'M' },
      });
      await Promise.resolve();
      expect(diffProvider.openReferenceFileDiff).toHaveBeenCalledTimes(callsBefore);
    });

    it('closes comparison state and broadcasts clearRefComparison', async () => {
      await openBoth();
      await coordinator.handleMessage('sidebar', {
        type: 'gitAction',
        payload: { action: 'compareWithCurrent', target: 'refs/heads/feature' },
      });
      coordinator.handleMessage('editor', { type: 'closeRefComparison' });
      expect(editor.ofType('clearRefComparison')).toHaveLength(1);
    });
  });
});
