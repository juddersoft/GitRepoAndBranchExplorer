import * as vscode from 'vscode';
import type { GitShowContentProvider } from '../git/gitDiffProvider';
import type { TrackingIndicatorOrder } from '../types/messages';
import { AUTO_CLOSE_DELAY_MS, decideAutoClose } from './panelLifecycle';
import type { WebviewSurface } from './RepoCoordinator';
import { RepoCoordinator } from './RepoCoordinator';
import { getLocalResourceRoots, getWebviewHtml } from './webviewResources';

export const OPEN_REPOSITORY_COMMAND = 'gitRepoAndBranchExplorer.openRepository';
export const REFRESH_COMMAND = 'gitRepoAndBranchExplorer.refresh';
export const CLONE_REPOSITORY_COMMAND = 'gitRepoAndBranchExplorer.cloneRepository';
export const INIT_REPOSITORY_COMMAND = 'gitRepoAndBranchExplorer.initRepository';
export const STASH_FILE_COMMAND = 'gitRepoAndBranchExplorer.stashFile';
export const VIEW_FILE_HISTORY_COMMAND = 'gitRepoAndBranchExplorer.viewFileHistory';
export const VIEW_LINE_HISTORY_COMMAND = 'gitRepoAndBranchExplorer.viewLineHistory';
export const COMPARE_WITH_PREVIOUS_REVISION_COMMAND = 'gitRepoAndBranchExplorer.compareWithPreviousRevision';
export const OPEN_PREVIOUS_REVISION_COMMAND = 'gitRepoAndBranchExplorer.openPreviousRevision';
export const APPLY_PATCH_COMMAND = 'gitRepoAndBranchExplorer.applyPatch';
export const COPY_REMOTE_FILE_URL_COMMAND = 'gitRepoAndBranchExplorer.copyRemoteFileUrl';
/** Built-in command that selects (and, if needed, shows) this extension's Activity Bar container. */
export const SHOW_CONTAINER_COMMAND = 'workbench.view.extension.gitRepoAndBranchExplorer-container';
const TAB_PINNED_KEY = 'gitRepoAndBranchExplorer.tabPinned';
const SHOW_CHECKED_OUT_BADGE_KEY = 'gitRepoAndBranchExplorer.showCheckedOutBadge';
const SHOW_FOLDER_COUNTS_KEY = 'gitRepoAndBranchExplorer.showFolderCounts';
const TRACKING_ORDER_KEY = 'gitRepoAndBranchExplorer.trackingOrder';
const MOVE_TO_FIRST_TAB_TIMEOUT_MS = 1500;

const PANEL_TITLE = 'Git Repository';

/**
 * Singleton editor-area panel, analogous to Visual Studio's "Git Repository" window. It renders the timeline
 * (toolbar, commit graph, history and commit details); the branch/remote/tag tree lives in the Activity Bar
 * view. Both are views of the same {@link RepoCoordinator}.
 */
export class GitRepoPanel {
  public static readonly viewType = 'gitRepoAndBranchExplorer.panel';
  private static currentPanel: GitRepoPanel | undefined;
  private static coordinator: RepoCoordinator | undefined;
  private static pinStore: vscode.Memento | undefined;
  private static tabPinned = false;
  private static showCheckedOutBadge = true;
  private static showFolderCounts = true;
  private static trackingOrder: TrackingIndicatorOrder = 'vscode';
  private static sidebarVisible = false;
  private static opening = false;
  private static autoCloseTimer: ReturnType<typeof setTimeout> | undefined;
  private static autoCloseDeferred = false;

  private readonly disposables: vscode.Disposable[] = [];
  private readonly surface: WebviewSurface;
  private disposed = false;

  /**
   * Restores the persisted pin, creates the coordinator shared with the sidebar view and watches window
   * focus so a deferred auto-close can still happen.
   */
  public static initialize(context: vscode.ExtensionContext, gitDiffProvider: GitShowContentProvider): RepoCoordinator {
    GitRepoPanel.pinStore = context.globalState;
    GitRepoPanel.tabPinned = context.globalState.get<boolean>(TAB_PINNED_KEY, false);
    GitRepoPanel.showCheckedOutBadge = context.globalState.get<boolean>(SHOW_CHECKED_OUT_BADGE_KEY, true);
    GitRepoPanel.showFolderCounts = context.globalState.get<boolean>(SHOW_FOLDER_COUNTS_KEY, true);
    const storedTrackingOrder = context.globalState.get<unknown>(TRACKING_ORDER_KEY);
    GitRepoPanel.trackingOrder = storedTrackingOrder === 'visualStudio' ? 'visualStudio' : 'vscode';
    const coordinator = new RepoCoordinator(
      {
        getTabPinned: () => GitRepoPanel.tabPinned,
        setTabPinned: (pinned) => GitRepoPanel.setTabPinned(pinned),
        getShowCheckedOutBadge: () => GitRepoPanel.getShowCheckedOutBadge(),
        setShowCheckedOutBadge: (show) => GitRepoPanel.setShowCheckedOutBadge(show),
        getShowFolderCounts: () => GitRepoPanel.getShowFolderCounts(),
        setShowFolderCounts: (show) => GitRepoPanel.setShowFolderCounts(show),
        getTrackingOrder: () => GitRepoPanel.getTrackingOrder(),
        setTrackingOrder: (order) => GitRepoPanel.setTrackingOrder(order),
        openPanel: () => void GitRepoPanel.createOrShow(context.extensionUri),
        onCurrentBranchChange: (currentBranch) => GitRepoPanel.currentPanel?.setBranchTitle(currentBranch),
      },
      gitDiffProvider,
    );
    GitRepoPanel.coordinator = coordinator;
    context.subscriptions.push(
      coordinator,
      vscode.window.onDidChangeWindowState((windowState) => {
        if (windowState.focused && GitRepoPanel.autoCloseDeferred) {
          GitRepoPanel.autoCloseDeferred = false;
          GitRepoPanel.scheduleAutoClose();
        }
      }),
    );
    void GitRepoPanel.closeOrphanedTabs();
    return coordinator;
  }

  /**
   * Opens (or reveals) the panel, moves its tab to the far left and makes sure this extension's Activity Bar
   * container is the selected one, so unpinned-tab auto-close tracks the container the user is looking at.
   */
  public static async createOrShow(extensionUri: vscode.Uri): Promise<void> {
    const coordinator = GitRepoPanel.coordinator;
    if (GitRepoPanel.opening || !coordinator) {
      return;
    }
    GitRepoPanel.opening = true;
    GitRepoPanel.cancelAutoClose();
    try {
      if (!(await GitRepoPanel.closeOrphanedTabs())) {
        return;
      }
      const column = vscode.window.activeTextEditor?.viewColumn ?? vscode.ViewColumn.One;
      let instance = GitRepoPanel.currentPanel;

      if (instance) {
        instance.panel.reveal(instance.panel.viewColumn ?? column);
      } else {
        const panel = vscode.window.createWebviewPanel(GitRepoPanel.viewType, PANEL_TITLE, column, {
          enableScripts: true,
          retainContextWhenHidden: true,
          localResourceRoots: getLocalResourceRoots(extensionUri),
        });
        instance = new GitRepoPanel(panel, extensionUri, coordinator);
        GitRepoPanel.currentPanel = instance;
      }

      await instance.moveToFirstTab();
      await GitRepoPanel.ensureContainerSelected(instance);
    } finally {
      GitRepoPanel.opening = false;
    }
  }

  public static revive(panel: vscode.WebviewPanel, extensionUri: vscode.Uri): void {
    if (GitRepoPanel.currentPanel) {
      panel.dispose();
      return;
    }

    const coordinator = GitRepoPanel.coordinator;
    if (!coordinator) {
      panel.dispose();
      return;
    }

    panel.webview.options = {
      enableScripts: true,
      localResourceRoots: getLocalResourceRoots(extensionUri),
    };
    GitRepoPanel.currentPanel = new GitRepoPanel(panel, extensionUri, coordinator);
  }

  public static async revealCommit(extensionUri: vscode.Uri, hash: string): Promise<void> {
    await GitRepoPanel.createOrShow(extensionUri);
    GitRepoPanel.coordinator?.revealCommit(hash);
  }

  /** Called by the sidebar view whenever it becomes visible or hidden. */
  public static setSidebarVisible(visible: boolean): void {
    GitRepoPanel.sidebarVisible = visible;
    if (visible) {
      GitRepoPanel.cancelAutoClose();
    } else {
      GitRepoPanel.scheduleAutoClose();
    }
  }

  public static isTabPinned(): boolean {
    return GitRepoPanel.tabPinned;
  }

  public static setTabPinned(pinned: boolean): void {
    GitRepoPanel.tabPinned = pinned;
    void GitRepoPanel.pinStore?.update(TAB_PINNED_KEY, pinned);
    if (pinned) {
      GitRepoPanel.cancelAutoClose();
    }
  }

  public static getShowCheckedOutBadge(): boolean {
    return GitRepoPanel.showCheckedOutBadge;
  }

  public static setShowCheckedOutBadge(show: boolean): void {
    GitRepoPanel.showCheckedOutBadge = show;
    void GitRepoPanel.pinStore?.update(SHOW_CHECKED_OUT_BADGE_KEY, show);
    GitRepoPanel.coordinator?.publishInitState();
  }

  public static getShowFolderCounts(): boolean {
    return GitRepoPanel.showFolderCounts;
  }

  public static setShowFolderCounts(show: boolean): void {
    GitRepoPanel.showFolderCounts = show;
    void GitRepoPanel.pinStore?.update(SHOW_FOLDER_COUNTS_KEY, show);
  }

  public static getTrackingOrder(): TrackingIndicatorOrder {
    return GitRepoPanel.trackingOrder;
  }

  public static setTrackingOrder(order: TrackingIndicatorOrder): void {
    GitRepoPanel.trackingOrder = order;
    void GitRepoPanel.pinStore?.update(TRACKING_ORDER_KEY, order);
  }

  public static refresh(): void {
    GitRepoPanel.coordinator?.refresh();
  }

  public static async cloneRepository(): Promise<void> {
    await GitRepoPanel.coordinator?.cloneRepository();
  }

  public static async initRepository(): Promise<void> {
    await GitRepoPanel.coordinator?.initRepository();
  }

  public static async stashFile(uri?: vscode.Uri): Promise<void> {
    await GitRepoPanel.coordinator?.stashFileByUri(uri);
  }

  public static async viewFileHistory(uri?: vscode.Uri): Promise<void> {
    await GitRepoPanel.coordinator?.viewFileHistoryByUri(uri);
  }

  public static async viewLineHistory(): Promise<void> {
    await GitRepoPanel.coordinator?.viewLineHistoryForActiveEditor();
  }

  public static async compareWithPreviousRevision(uri?: vscode.Uri): Promise<void> {
    await GitRepoPanel.coordinator?.compareWithPreviousRevisionByUri(uri);
  }

  public static async openPreviousRevision(uri?: vscode.Uri): Promise<void> {
    await GitRepoPanel.coordinator?.openPreviousRevisionByUri(uri);
  }

  public static async applyPatch(): Promise<void> {
    await GitRepoPanel.coordinator?.applyPatch();
  }

  public static async copyRemoteFileUrl(uri?: vscode.Uri): Promise<void> {
    await GitRepoPanel.coordinator?.copyRemoteFileUrlByUri(uri);
  }

  public static disposeCurrent(): void {
    GitRepoPanel.cancelAutoClose();
    GitRepoPanel.currentPanel?.dispose();
  }

  public static orphanCurrentForIntegrationTest(): void {
    const orphan = GitRepoPanel.currentPanel;
    if (!orphan) {
      return;
    }
    GitRepoPanel.currentPanel = undefined;
    orphan.coordinator.detach(orphan.surface);
  }

  private static async closeOrphanedTabs(): Promise<boolean> {
    if (GitRepoPanel.currentPanel) {
      return true;
    }
    const orphanedTabs = vscode.window.tabGroups.all
      .flatMap((group) => group.tabs)
      .filter(
        (tab) =>
          tab.input instanceof vscode.TabInputWebview &&
          tab.input.viewType.endsWith(GitRepoPanel.viewType),
      );
    return orphanedTabs.length === 0 || vscode.window.tabGroups.close(orphanedTabs);
  }

  private static async ensureContainerSelected(instance: GitRepoPanel): Promise<void> {
    if (GitRepoPanel.sidebarVisible) {
      return;
    }
    try {
      await vscode.commands.executeCommand(SHOW_CONTAINER_COMMAND);
      // Selecting the container focuses its view; hand focus back to the panel the user asked for.
      if (!instance.disposed) {
        instance.panel.reveal(instance.panel.viewColumn);
      }
    } catch {
      // The Activity Bar indicator is cosmetic; never let it prevent the panel from opening.
    }
  }

  private static scheduleAutoClose(): void {
    GitRepoPanel.cancelAutoClose();
    if (!GitRepoPanel.currentPanel) {
      return;
    }
    GitRepoPanel.autoCloseTimer = setTimeout(() => {
      GitRepoPanel.autoCloseTimer = undefined;
      const decision = decideAutoClose({
        tabPinned: GitRepoPanel.tabPinned,
        panelOpening: GitRepoPanel.opening,
        windowFocused: vscode.window.state.focused,
        sidebarVisible: GitRepoPanel.sidebarVisible,
      });
      if (decision === 'defer') {
        GitRepoPanel.autoCloseDeferred = true;
      } else if (decision === 'close') {
        GitRepoPanel.currentPanel?.dispose();
      }
    }, AUTO_CLOSE_DELAY_MS);
  }

  private static cancelAutoClose(): void {
    if (GitRepoPanel.autoCloseTimer !== undefined) {
      clearTimeout(GitRepoPanel.autoCloseTimer);
      GitRepoPanel.autoCloseTimer = undefined;
    }
    GitRepoPanel.autoCloseDeferred = false;
  }

  private constructor(
    private readonly panel: vscode.WebviewPanel,
    extensionUri: vscode.Uri,
    private readonly coordinator: RepoCoordinator,
  ) {
    this.surface = {
      id: 'editor',
      post: (message) => {
        if (!this.disposed) {
          void this.panel.webview.postMessage(message);
        }
      },
    };
    this.panel.iconPath = vscode.Uri.joinPath(extensionUri, 'media', 'git-repo-icon.svg');
    this.panel.webview.html = getWebviewHtml(this.panel.webview, extensionUri, 'webview');

    this.panel.onDidDispose(() => this.dispose(), null, this.disposables);
    this.panel.webview.onDidReceiveMessage(
      (message: unknown) => this.coordinator.handleMessage('editor', message),
      null,
      this.disposables,
    );
    this.coordinator.attach(this.surface);
  }

  private setBranchTitle(currentBranch: string | null): void {
    if (!this.disposed) {
      this.panel.title = currentBranch === null ? PANEL_TITLE : `${PANEL_TITLE} (${currentBranch})`;
    }
  }

  /** Moves the panel's tab to the far left of its group, but only while it really is the active editor. */
  private async moveToFirstTab(): Promise<void> {
    if (!this.panel.active) {
      await new Promise<void>((resolve) => {
        const subscription = this.panel.onDidChangeViewState((event) => {
          if (event.webviewPanel.active) {
            finish();
          }
        });
        const timer = setTimeout(finish, MOVE_TO_FIRST_TAB_TIMEOUT_MS);
        function finish(): void {
          clearTimeout(timer);
          subscription.dispose();
          resolve();
        }
        if (this.panel.active) {
          finish();
        }
      });
    }
    if (this.disposed || !this.panel.active) {
      return;
    }
    try {
      await vscode.commands.executeCommand('moveActiveEditor', { to: 'first', by: 'tab' });
    } catch {
      // Tab placement is a nicety; the panel is still usable where it is.
    }
  }

  private dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.coordinator.detach(this.surface);
    if (GitRepoPanel.currentPanel === this) {
      GitRepoPanel.currentPanel = undefined;
      GitRepoPanel.cancelAutoClose();
    }
    this.panel.dispose();
    while (this.disposables.length) {
      this.disposables.pop()?.dispose();
    }
  }
}
