import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  attach: vi.fn(),
  detach: vi.fn(),
  handleMessage: vi.fn(),
  closeTabs: vi.fn(async () => {
    mocks.tabs.splice(0);
    return true;
  }),
  createWebviewPanel: vi.fn(),
  tabs: [] as Array<unknown>,
}));

vi.mock('vscode', () => {
  const disposable = (): { dispose(): void } => ({ dispose: (): void => undefined });
  const uri = (fsPath: string): { scheme: string; fsPath: string; path: string; toString(): string } => ({
    scheme: 'file',
    fsPath,
    path: fsPath.replace(/\\/g, '/'),
    toString: () => `file:///${fsPath.replace(/\\/g, '/')}`,
  });
  return {
    TabInputWebview: class {
      constructor(public readonly viewType: string) {}
    },
    Uri: {
      file: uri,
      joinPath: (base: { fsPath: string }, ...segments: string[]) => uri(
        path.join(base.fsPath, ...segments),
      ),
    },
    ViewColumn: { One: 1 },
    window: {
      activeTextEditor: undefined,
      state: { focused: true },
      tabGroups: {
        get all(): Array<{ tabs: Array<unknown> }> {
          return [{ tabs: mocks.tabs }];
        },
        close: mocks.closeTabs,
      },
      createWebviewPanel: mocks.createWebviewPanel,
      onDidChangeWindowState: () => disposable(),
    },
    commands: { executeCommand: vi.fn(async () => undefined) },
  };
});

vi.mock('../src/webview/RepoCoordinator', () => ({
  RepoCoordinator: class {
    attach = mocks.attach;
    detach = mocks.detach;
    handleMessage = mocks.handleMessage;
    publishInitState(): void {}
    dispose(): void {}
  },
}));

import { GitRepoPanel } from '../src/webview/GitRepoPanel';

interface TestPanel {
  panel: vscode.WebviewPanel;
  dispose: ReturnType<typeof vi.fn>;
  fireDispose: () => void;
  getOptions: () => vscode.WebviewOptions;
}

function createPanel(): TestPanel {
  const disposeListeners: Array<() => void> = [];
  let disposed = false;
  let options: vscode.WebviewOptions = {};
  const dispose = vi.fn(() => {
    if (disposed) {
      return;
    }
    disposed = true;
    for (const listener of disposeListeners) {
      listener();
    }
  });
  const panel = {
    active: true,
    title: 'Git Repository',
    iconPath: undefined as vscode.Uri | undefined,
    viewColumn: vscode.ViewColumn.One,
    webview: {
      get options(): vscode.WebviewOptions {
        return options;
      },
      set options(value: vscode.WebviewOptions) {
        options = value;
      },
      cspSource: 'https://*.vscode-cdn.net',
      html: '',
      asWebviewUri: (resource: vscode.Uri) => resource,
      postMessage: vi.fn(async () => true),
      onDidReceiveMessage: () => ({ dispose: (): void => undefined }),
    },
    onDidDispose: (listener: () => void) => {
      disposeListeners.push(listener);
      return { dispose: (): void => undefined };
    },
    onDidChangeViewState: () => ({ dispose: (): void => undefined }),
    reveal: vi.fn(),
    dispose,
  } as unknown as vscode.WebviewPanel;
  return {
    panel,
    dispose,
    fireDispose: dispose,
    getOptions: () => options,
  };
}

describe('webview panel serialization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    GitRepoPanel.disposeCurrent();
    mocks.tabs.splice(0);
  });

  it('declares webview activation and registers a serializer that delegates to revive', () => {
    const packageJson = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf8')) as {
      version: string;
      activationEvents?: string[];
    };
    expect(packageJson.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(packageJson.activationEvents).toContain('onWebviewPanel:gitRepoAndBranchExplorer.panel');

    const extensionSource = fs.readFileSync(path.resolve('src/extension.ts'), 'utf8');
    expect(extensionSource).toContain(
      'vscode.window.registerWebviewPanelSerializer(GitRepoPanel.viewType,',
    );
    expect(extensionSource).toMatch(
      /deserializeWebviewPanel\(webviewPanel: vscode\.WebviewPanel\): Promise<void>[\s\S]*GitRepoPanel\.revive\(webviewPanel, context\.extensionUri\)/,
    );
    expect(extensionSource).toContain('{ dispose: () => GitRepoPanel.disposeCurrent() }');
    expect(extensionSource).toMatch(/export function deactivate\(\): void \{[\s\S]*GitRepoPanel\.disposeCurrent\(\);/);
  });

  it('revives and owns one hardened panel, then disposes duplicate restored panels', () => {
    const context = {
      extensionUri: vscode.Uri.file('C:\\extension'),
      globalState: {
        get: vi.fn((_key: string, fallback: unknown) => fallback),
        update: vi.fn(async () => undefined),
      },
      subscriptions: [],
    };
    GitRepoPanel.initialize(context as never, {} as never);
    const first = createPanel();

    GitRepoPanel.revive(first.panel, context.extensionUri);

    expect(first.getOptions().enableScripts).toBe(true);
    expect(first.getOptions().localResourceRoots?.map((root) => root.fsPath)).toEqual([
      path.join(context.extensionUri.fsPath, 'dist'),
      path.join(context.extensionUri.fsPath, 'src', 'webview', 'ui'),
    ]);
    expect(first.panel.iconPath?.fsPath).toBe(
      path.join(context.extensionUri.fsPath, 'media', 'git-repo-icon.svg'),
    );
    expect(mocks.attach).toHaveBeenCalledWith(expect.objectContaining({ id: 'editor' }));

    const second = createPanel();
    GitRepoPanel.revive(second.panel, context.extensionUri);
    expect(second.dispose).toHaveBeenCalledOnce();
    expect(mocks.attach).toHaveBeenCalledTimes(1);

    first.fireDispose();
    expect(mocks.detach).toHaveBeenCalledWith(expect.objectContaining({ id: 'editor' }));

    const replacement = createPanel();
    GitRepoPanel.revive(replacement.panel, context.extensionUri);
    expect(replacement.dispose).not.toHaveBeenCalled();
    replacement.fireDispose();
  });

  it('closes an orphaned panel tab before creating a replacement', async () => {
    const context = {
      extensionUri: vscode.Uri.file('C:\\extension'),
      globalState: {
        get: vi.fn((_key: string, fallback: unknown) => fallback),
        update: vi.fn(async () => undefined),
      },
      subscriptions: [],
    };
    GitRepoPanel.initialize(context as never, {} as never);
    mocks.tabs.push({
      input: new vscode.TabInputWebview(GitRepoPanel.viewType),
      label: 'Git Repository',
    });
    const replacement = createPanel();
    mocks.createWebviewPanel.mockReturnValue(replacement.panel);

    await GitRepoPanel.createOrShow(context.extensionUri);

    expect(mocks.closeTabs).toHaveBeenCalledOnce();
    expect(mocks.createWebviewPanel).toHaveBeenCalledOnce();
    expect(mocks.tabs).toHaveLength(0);
    replacement.fireDispose();
  });

  it('persists initial webview state so VS Code can serialize the panel', () => {
    const uiSource = fs.readFileSync(path.resolve('src/webview/ui/index.ts'), 'utf8');
    expect(uiSource).toMatch(/mount\(\);\s*persist\(\);\s*vscode\.postMessage\(\{ type: 'webviewReady' \}\);/);
  });
});
