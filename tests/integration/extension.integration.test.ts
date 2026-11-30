import * as assert from 'assert';
import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';

const EXTENSION_ID = 'juddersoft.git-repo-and-branch-explorer';
const OPEN_REPOSITORY_COMMAND = 'gitRepoAndBranchExplorer.openRepository';
const REFRESH_COMMAND = 'gitRepoAndBranchExplorer.refresh';
const SHOW_CONTAINER_COMMAND = 'workbench.view.extension.gitRepoAndBranchExplorer-container';
const PANEL_VIEW_TYPE = 'gitRepoAndBranchExplorer.panel';
const FIXTURE_PREFIX = 'grbe-integration-';

function git(cwd: string, ...args: string[]): string {
  return execFileSync(
    'git',
    ['-c', 'user.name=Integration Test', '-c', 'user.email=integration@example.invalid', '-c', 'commit.gpgsign=false', ...args],
    { cwd, encoding: 'utf8', windowsHide: true },
  );
}

/** Refuses to touch anything except the throwaway temp root supplied by `.vscode-test.mjs`. */
function getFixtureRepoPath(): string {
  const configuredRoot = process.env.GRBE_TEST_FIXTURE_ROOT;
  assert.ok(configuredRoot, 'GRBE_TEST_FIXTURE_ROOT was not supplied by .vscode-test.mjs.');
  const realFolder = fs.realpathSync.native(configuredRoot);
  const tempRoot = fs.realpathSync.native(os.tmpdir());
  assert.ok(
    path.basename(realFolder).startsWith(FIXTURE_PREFIX) && path.relative(tempRoot, path.dirname(realFolder)) === '',
    `Refusing to use ${configuredRoot} as a fixture repository; expected a ${FIXTURE_PREFIX}* folder directly inside ${tempRoot}.`,
  );
  return realFolder;
}

function panelTabs(): vscode.Tab[] {
  return vscode.window.tabGroups.all
    .flatMap((group) => group.tabs)
    .filter((tab) => tab.input instanceof vscode.TabInputWebview && tab.input.viewType.endsWith(PANEL_VIEW_TYPE));
}

async function waitForPanelTab(timeoutMs: number): Promise<vscode.Tab | undefined> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const tab = panelTabs()[0];
    if (tab || Date.now() >= deadline) {
      return tab;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

async function waitFor(
  condition: () => boolean,
  timeoutMs: number,
  description: string,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!condition()) {
    if (Date.now() >= deadline) {
      assert.fail(`Timed out waiting for ${description}. Workspace folders: ${
        vscode.workspace.workspaceFolders?.map((folder) => folder.uri.fsPath).join(', ') ?? '(none)'
      }. Panel tabs: ${panelTabs().map((tab) => tab.label).join(', ') || '(none)'}.`);
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

suite('Git Repo & Branch Explorer extension host', () => {
  let repoPath: string | undefined;

  suiteSetup(() => {
    repoPath = getFixtureRepoPath();
    if (!fs.existsSync(path.join(repoPath, 'repo-a', '.git')) || !fs.existsSync(path.join(repoPath, '.git'))) {
      throw new Error('The integration repositories were not created by .vscode-test.mjs.');
    }
  });

  suiteTeardown(async () => {
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
  });

  test('fixture repository has an initial commit on main', () => {
    assert.ok(repoPath);
    assert.strictEqual(git(repoPath, 'rev-parse', '--abbrev-ref', 'HEAD').trim(), 'main');
    assert.match(git(repoPath, 'rev-parse', 'HEAD').trim(), /^[0-9a-f]{40}(?:[0-9a-f]{24})?$/);
  });

  test('extension activates cleanly', async () => {
    const extension = vscode.extensions.getExtension(EXTENSION_ID);
    assert.ok(extension, `${EXTENSION_ID} is not available in the test host.`);
    await extension.activate();
    assert.strictEqual(extension.isActive, true);
  });

  test('contributed commands are registered', async () => {
    const commands = await vscode.commands.getCommands(true);
    assert.ok(commands.includes(OPEN_REPOSITORY_COMMAND), `${OPEN_REPOSITORY_COMMAND} is not registered.`);
    assert.ok(commands.includes(REFRESH_COMMAND), `${REFRESH_COMMAND} is not registered.`);
  });

  test('openRepository opens the Git Repository panel without throwing', async () => {
    await vscode.commands.executeCommand(OPEN_REPOSITORY_COMMAND);
    await vscode.commands.executeCommand(REFRESH_COMMAND);

    const panelTab = await waitForPanelTab(10_000);
    assert.ok(panelTab, 'The Git Repository webview panel did not open.');

    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
  });

  test('openRepository moves the panel tab to the far left of its group', async () => {
    assert.ok(repoPath);
    const document = await vscode.workspace.openTextDocument(path.join(repoPath, 'README.md'));
    await vscode.window.showTextDocument(document, { preview: false });

    await vscode.commands.executeCommand(OPEN_REPOSITORY_COMMAND);
    const panelTab = await waitForPanelTab(10_000);
    assert.ok(panelTab, 'The Git Repository webview panel did not open.');

    const group = panelTab.group;
    assert.ok(group.tabs.length >= 2, 'Expected the README tab next to the panel tab.');
    assert.strictEqual(group.tabs[0], panelTab, 'The panel tab should be first in its editor group.');

    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
  });

  test('an unpinned panel closes when another sidebar view container is selected', async () => {
    await vscode.commands.executeCommand(OPEN_REPOSITORY_COMMAND);
    assert.ok(await waitForPanelTab(10_000), 'The Git Repository webview panel did not open.');

    await vscode.commands.executeCommand('workbench.view.explorer');
    const deadline = Date.now() + 10_000;
    while ((await waitForPanelTab(0)) && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.strictEqual(await waitForPanelTab(0), undefined, 'The unpinned panel should close after switching sidebar views.');
  });

  test('selecting the Activity Bar container opens the timeline tab first in its group', async () => {
    assert.ok(repoPath);
    const document = await vscode.workspace.openTextDocument(path.join(repoPath, 'README.md'));
    await vscode.window.showTextDocument(document, { preview: false });

    await vscode.commands.executeCommand(SHOW_CONTAINER_COMMAND);
    const panelTab = await waitForPanelTab(10_000);
    assert.ok(panelTab, 'Selecting the Activity Bar container did not open the Git Repository panel.');
    assert.strictEqual(panelTab.group.tabs[0], panelTab, 'The panel tab should be first in its editor group.');

    // Leaving the container closes the unpinned tab again.
    await vscode.commands.executeCommand('workbench.view.explorer');
    const deadline = Date.now() + 10_000;
    while ((await waitForPanelTab(0)) && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.strictEqual(await waitForPanelTab(0), undefined, 'The unpinned panel should close after switching sidebar views.');
    await vscode.commands.executeCommand('workbench.action.closeAllEditors');
  });

  test('adding two repositories to an empty window keeps one live Git Repository tab', async () => {
    assert.ok(repoPath);
    assert.strictEqual(vscode.workspace.workspaceFolders?.length ?? 0, 0, 'The diagnostic run must start with no folder open.');

    const repoA = path.join(repoPath, 'repo-a');
    const repoB = path.join(repoPath, 'repo-b');
    await vscode.commands.executeCommand(OPEN_REPOSITORY_COMMAND);
    const initialTab = await waitForPanelTab(10_000);
    assert.ok(initialTab, 'The Git Repository panel did not open in the empty window.');
    assert.strictEqual(initialTab.label, 'Git Repository');

    const changed = vscode.workspace.updateWorkspaceFolders(
      0,
      0,
      { uri: vscode.Uri.file(repoA), name: 'repo-a' },
      { uri: vscode.Uri.file(repoB), name: 'repo-b' },
    );
    assert.strictEqual(changed, true, 'VS Code rejected the 0 -> multi-root workspace transition.');
    await waitFor(
      () => vscode.workspace.workspaceFolders?.length === 2,
      10_000,
      'the in-process multi-root workspace',
    );
    await waitFor(
      () => panelTabs().some((tab) => /^Git Repository \((main|master)\)$/.test(tab.label)),
      20_000,
      'the branch title after adding folders',
    );
    assert.strictEqual(panelTabs().length, 1, `Expected one refreshed panel tab, found: ${panelTabs().map((tab) => tab.label).join(', ')}`);
    await vscode.commands.executeCommand('gitRepoAndBranchExplorer.__deactivateForIntegrationTest');
    await waitFor(() => panelTabs().length === 0, 10_000, 'panel disposal during deactivation');
    await vscode.commands.executeCommand(OPEN_REPOSITORY_COMMAND);
    await waitFor(
      () => panelTabs().some((tab) => /^Git Repository \((main|master)\)$/.test(tab.label)),
      20_000,
      'the replacement panel after deactivation',
    );
    assert.strictEqual(panelTabs().length, 1, `Deactivation left duplicate panel tabs: ${panelTabs().map((tab) => tab.label).join(', ')}`);
    await vscode.commands.executeCommand('gitRepoAndBranchExplorer.__orphanPanelForIntegrationTest');
    await vscode.commands.executeCommand(OPEN_REPOSITORY_COMMAND);
    await waitFor(
      () => panelTabs().length > 0,
      10_000,
      'the recreated panel after simulating an orphaned tab',
    );
    await new Promise((resolve) => setTimeout(resolve, 2_000));
    assert.ok(panelTabs().length <= 1, `Expected at most one panel tab, found: ${panelTabs().map((tab) => tab.label).join(', ')}`);
    assert.ok(
      panelTabs().some((tab) => /^Git Repository \((main|master)\)$/.test(tab.label)),
      `The replacement panel did not load the active branch: ${panelTabs().map((tab) => tab.label).join(', ')}`,
    );
  });
});
