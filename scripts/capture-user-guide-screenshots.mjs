import { _electron as electron } from 'playwright';
import { execFileSync } from 'node:child_process';
import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDir, '..');
const outputDir = path.join(projectRoot, 'media', 'user-guide');
const sandboxRoot = process.env.GRBE_SCREENSHOT_SANDBOX
  ?? 'F:\\Syncthing\\TestRepos\\MonolithSandbox';
const mainRepo = path.join(sandboxRoot, 'monolith-app');
const companionRepo = path.join(sandboxRoot, 'companion-lib');
const engineFile = path.join(mainRepo, 'src', 'core', 'engine.ts');
const shots = [
  '01-overview-unified-window.png',
  '02-multi-repo-switcher.png',
  '03-clone-repository-picker.png',
  '04-empty-state-init-and-clone.png',
  '05-repo-context-menu.png',
  '06-branch-tree-anatomy.png',
  '07-create-branch-modal.png',
  '08-dirty-branch-switch-prompt.png',
  '09-branch-context-menu.png',
  '10-commit-graph-and-search.png',
  '11-commit-details-and-diff.png',
  '12-commit-context-menu.png',
  '13-create-worktree-modal.png',
  '14-worktrees-and-stashes.png',
  '15-file-line-history-compare.png',
  '16-compare-references.png',
  '17-inline-blame-and-symbol-insights.png',
  '18-annotate-blame-gutter.png',
  '19-display-settings-menu.png',
];

const manualReview = new Set();
const tempRoots = [];

function assertWindowsPath() {
  if (process.platform !== 'win32') {
    throw new Error('This capture script targets the VS Code Windows Electron build.');
  }
}

function numericVersion(parts) {
  return parts.map((part) => Number(part) || 0);
}

async function findVsCodeExecutable() {
  if (process.env.GRBE_VSCODE_EXECUTABLE) {
    return process.env.GRBE_VSCODE_EXECUTABLE;
  }
  const testRoot = path.join(projectRoot, '.vscode-test');
  const entries = await readdir(testRoot, { withFileTypes: true });
  const candidates = entries
    .filter((entry) => entry.isDirectory() && entry.name.startsWith('vscode-win32-x64-archive-'))
    .map((entry) => ({
      path: path.join(testRoot, entry.name, 'Code.exe'),
      version: numericVersion(entry.name.match(/(\d+)\.(\d+)\.(\d+)/)?.slice(1) ?? []),
    }))
    .sort((a, b) => {
      for (let index = 0; index < 3; index += 1) {
        const difference = (b.version[index] ?? 0) - (a.version[index] ?? 0);
        if (difference !== 0) {
          return difference;
        }
      }
      return 0;
    });
  for (const candidate of candidates) {
    try {
      if ((await stat(candidate.path)).isFile()) {
        return candidate.path;
      }
    } catch {
      // Keep looking for the newest downloaded build.
    }
  }
  throw new Error('No downloaded VS Code Electron binary was found in .vscode-test/. Run the integration tests once first.');
}

async function pollFor(description, operation, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const result = await operation();
      if (result) {
        return result;
      }
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  const suffix = lastError instanceof Error ? ` Last error: ${lastError.message}` : '';
  throw new Error(`Timed out waiting for ${description}.${suffix}`);
}

async function frameContaining(page, selector, timeoutMs = 30_000) {
  return pollFor(`webview selector "${selector}"`, async () => {
    for (const frame of page.frames()) {
      if (await frame.locator(selector).count()) {
        return frame;
      }
    }
    return null;
  }, timeoutMs);
}

async function settle(frameOrPage, selector) {
  if (selector) {
    await frameOrPage.locator(selector).first().waitFor({ state: 'visible' });
  }
  await frameOrPage.waitForTimeout(300);
  await frameOrPage.evaluate(() => {
    if (document.fonts?.ready) {
      return document.fonts.ready;
    }
    return undefined;
  });
  await frameOrPage.waitForTimeout(150);
}

async function captureWindow(page, filename) {
  await settle(page);
  await page.screenshot({ path: path.join(outputDir, filename) });
}

async function captureLocator(locator, filename, fallbackPage, useFallback = false) {
  try {
    await locator.waitFor({ state: 'visible', timeout: 15_000 });
    await settle(fallbackPage);
    await locator.screenshot({ path: path.join(outputDir, filename) });
  } catch (error) {
    if (!useFallback) {
      throw error;
    }
    manualReview.add(`${filename}: cropped target unavailable; captured the full window`);
    await captureWindow(fallbackPage, filename);
  }
}

async function createUserData(root) {
  const userData = path.join(root, 'user-data');
  const userSettings = path.join(userData, 'User');
  await mkdir(userSettings, { recursive: true });
  await writeFile(path.join(userSettings, 'settings.json'), JSON.stringify({
    'workbench.colorTheme': 'Default Dark Modern',
    'security.workspace.trust.enabled': false,
    'window.zoomLevel': 0,
    'workbench.startupEditor': 'none',
    'workbench.editor.enablePreview': false,
    'workbench.secondarySideBar.defaultVisibility': 'hidden',
    'gitRepoAndBranchExplorer.blame.enabled': true,
    'gitRepoAndBranchExplorer.blame.symbolInsights.enabled': true,
    'gitRepoAndBranchExplorer.blame.symbolInsights.hover': true,
  }, null, 2));
  return userData;
}

async function writeWorkspace(root, folders) {
  const workspaceFile = path.join(root, 'guide-screenshots.code-workspace');
  const isSandboxWorkspace = folders.some((folder) => path.resolve(folder) === path.resolve(mainRepo));
  await writeFile(workspaceFile, JSON.stringify({
    folders: folders.map((folder) => ({ path: folder })),
    settings: {
      'gitRepoAndBranchExplorer.workspaceRoot': isSandboxWorkspace ? sandboxRoot : '',
    },
  }, null, 2));
  return workspaceFile;
}

async function launchSession(executablePath, workspaceFolders) {
  const root = await mkdtemp(path.join(tmpdir(), 'grbe-guide-'));
  tempRoots.push(root);
  const userData = await createUserData(root);
  const workspace = await writeWorkspace(root, workspaceFolders);
  const app = await electron.launch({
    executablePath,
    cwd: projectRoot,
    args: [
      `--extensionDevelopmentPath=${projectRoot}`,
      '--disable-extensions',
      '--disable-updates',
      '--skip-welcome',
      '--skip-release-notes',
      '--new-window',
      '--window-size=1440,900',
      `--user-data-dir=${userData}`,
      workspace,
    ],
    timeout: 60_000,
  });
  const page = await app.firstWindow();
  page.on('console', (message) => {
    if (message.type() === 'error') {
      console.error(`[VS Code] ${message.text()}`);
    }
  });
  await page.waitForLoadState('domcontentloaded');
  await app.evaluate(({ BrowserWindow }) => {
    for (const window of BrowserWindow.getAllWindows()) {
      window.setSize(1440, 900);
      window.center();
    }
  });
  return { app, page, root };
}

async function activateSidebar(page) {
  let frame = await pollFor('Git sidebar webview', async () => {
    for (const candidate of page.frames()) {
      if (await candidate.locator('.sidebar-root').count()) {
        return candidate;
      }
    }
    return null;
  }, 5_000).catch(() => null);
  if (frame) {
    return frame;
  }
  const activity = page.locator('.activitybar');
  const button = activity.locator('[aria-label*="Git Repo & Branch Explorer"]').first();
  await button.waitFor({ state: 'visible', timeout: 20_000 });
  await button.click();
  frame = await frameContaining(page, '.sidebar-root');
  await settle(frame, '.sidebar-root');
  return frame;
}

async function activateMainRepository(sidebarFrame) {
  const repo = sidebarFrame.getByRole('treeitem', { name: /^Repository monolith-app\b/ });
  await repo.waitFor({ state: 'visible' });
  if (await repo.getAttribute('aria-current') !== 'true') {
    await repo.locator(':scope > .tree-row').click();
    await pollFor('monolith-app to become the active repository', async () => {
      return await repo.getAttribute('aria-current') === 'true';
    });
    await settle(sidebarFrame, '.repo-tree-node[aria-current="true"]');
  }
}

async function openTimeline(page, sidebarFrame) {
  const existing = await pollFor('existing timeline webview', async () => {
    for (const frame of page.frames()) {
      if (await frame.locator('.pane-right').count()) {
        return frame;
      }
    }
    return null;
  }, 1_500).catch(() => null);
  if (existing) {
    return existing;
  }
  await sidebarFrame.getByRole('button', { name: 'Open history timeline' }).click();
  const timeline = await frameContaining(page, '.pane-right');
  await settle(timeline, '.history-table tbody tr[data-hash]');
  return timeline;
}

async function runCommand(page, label) {
  await page.keyboard.press('Control+Shift+P');
  const input = page.locator('.quick-input-widget input');
  await input.waitFor({ state: 'visible' });
  await input.fill(`>${label}`);
  const row = page.locator('.quick-input-list-row').filter({ hasText: label }).first();
  await row.waitFor({ state: 'visible', timeout: 15_000 });
  await row.click();
}

async function openFile(page, relativePath) {
  await page.keyboard.press('Control+P');
  const input = page.locator('.quick-input-widget input');
  await input.waitFor({ state: 'visible' });
  const filename = path.basename(relativePath);
  await input.fill(filename);
  const row = page.locator('.quick-input-list-row').filter({ hasText: filename }).first();
  await row.waitFor({ state: 'visible', timeout: 15_000 });
  await row.click();
  await pollFor(`editor to contain ${relativePath}`, async () => {
    const labels = await page.locator('.tabs-container .tab').allTextContents();
    return labels.some((text) => text.toLowerCase().includes(path.basename(relativePath).toLowerCase()));
  });
  await settle(page, '.monaco-editor .view-lines');
}

async function dismissOverlays(page) {
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
}

async function chooseContextMenu(frame, label) {
  const menu = frame.getByRole('menu');
  await menu.waitFor({ state: 'visible' });
  const item = menu.getByRole('menuitem').filter({ hasText: label }).first();
  await item.waitFor({ state: 'visible' });
  await item.click();
}

async function firstEnabledNonWorktreeBranch(sidebar) {
  const branches = sidebar.locator('.tree-branch[data-full-name^="refs/heads/"]');
  const count = await branches.count();
  for (let index = 0; index < count; index += 1) {
    const branch = branches.nth(index);
    if (await branch.locator('.worktree-badge').count()) {
      continue;
    }
    if (await branch.getAttribute('aria-current') === 'true') {
      continue;
    }
    return branch;
  }
  throw new Error('No non-current local branch was available for worktree/context-menu screenshots.');
}

async function expandGroup(frame, name) {
  const item = frame.getByRole('treeitem', { name, exact: true });
  if (await item.count() && await item.getAttribute('aria-expanded') === 'false') {
    await item.locator(':scope > .tree-row').click();
    await item.waitFor({ state: 'visible' });
    await settle(frame);
  }
}

async function captureMainSession(executablePath) {
  const { app, page } = await launchSession(executablePath, [mainRepo, companionRepo]);
  try {
    let sidebar = await activateSidebar(page);
    await activateMainRepository(sidebar);
    await settle(sidebar, '.repo-tree-node');

    let timeline = await openTimeline(page, sidebar);
    await captureWindow(page, shots[0]);

    await captureLocator(
      sidebar.locator('.pane-left'),
      shots[1],
      page,
      true,
    );

    await sidebar.getByRole('button', { name: 'Clone Repository' }).click();
    await page.locator('.quick-input-widget').waitFor({ state: 'visible' });
    await settle(page, '.quick-input-widget');
    await captureWindow(page, shots[2]);
    await dismissOverlays(page);

    const activeRepo = sidebar.locator('.repo-tree-node[aria-current="true"] > .tree-row').first();
    await activeRepo.waitFor({ state: 'visible' });
    await activeRepo.click({ button: 'right' });
    await sidebar.getByRole('menu').waitFor({ state: 'visible' });
    await captureLocator(sidebar.locator('.pane-left'), shots[4], page, true);
    await page.keyboard.press('Escape');

    await expandGroup(sidebar, 'Branches');
    const folders = sidebar.locator('.tree-folder[aria-expanded="false"]');
    if (await folders.count()) {
      await folders.first().locator(':scope > .tree-row').click();
      await settle(sidebar);
    }
    await expandGroup(sidebar, 'remotes/origin');
    const eye = sidebar.locator('.tree-branch .eye-toggle').first();
    await eye.hover();
    await captureLocator(sidebar.locator('.pane-left'), shots[5], page, true);

    timeline = await openTimeline(page, sidebar);
    await timeline.getByRole('button', { name: 'New Branch' }).click();
    await timeline.locator('.branch-modal').waitFor({ state: 'visible' });
    await settle(timeline, '.branch-modal');
    await timeline.locator('.pane-right').screenshot({ path: path.join(outputDir, shots[6]) });
    await page.keyboard.press('Escape');

    const originalEngine = await readFile(engineFile);
    try {
      await writeFile(engineFile, Buffer.concat([originalEngine, Buffer.from('\n// screenshot dirty-switch fixture\n')]));
      const switchTarget = sidebar.locator('.tree-branch[data-full-name="refs/heads/main"] > .tree-row');
      await switchTarget.waitFor({ state: 'visible' });
      await switchTarget.click({ button: 'right' });
      await chooseContextMenu(sidebar, 'Check Out');
      const dirtyPicker = page.locator('.quick-input-widget');
      await dirtyPicker.waitFor({ state: 'visible' });
      await dirtyPicker.getByText('Uncommitted Changes Detected', { exact: false }).waitFor({ state: 'visible' });
      await settle(page, '.quick-input-widget');
      await captureWindow(page, shots[7]);
    } finally {
      await dismissOverlays(page);
      await writeFile(engineFile, originalEngine);
    }
    await pollFor('sandbox repository to become clean', () => {
      return execFileSync('git', ['-C', mainRepo, 'status', '--short'], { encoding: 'utf8' }).trim() === '';
    });
    sidebar = await activateSidebar(page);

    const branch = await firstEnabledNonWorktreeBranch(sidebar);
    await branch.locator(':scope > .tree-row').click({ button: 'right' });
    await sidebar.getByRole('menu').waitFor({ state: 'visible' });
    await captureLocator(sidebar.locator('.pane-left'), shots[8], page, true);
    await page.keyboard.press('Escape');

    timeline = await openTimeline(page, sidebar);
    const historyFilter = timeline.getByRole('searchbox', { name: 'Filter History' });
    await historyFilter.fill('author:');
    const rows = timeline.locator('.history-table tbody tr[data-hash]');
    await pollFor('structured history filter results', async () => await rows.count() > 0);
    await settle(timeline, '.graph-svg');
    await timeline.locator('.pane-right').screenshot({ path: path.join(outputDir, shots[9]) });
    await historyFilter.fill('');

    await pollFor('history rows after clearing filter', async () => await rows.count() > 0);
    await rows.first().click();
    await timeline.getByRole('region', { name: 'Commit details' }).waitFor({ state: 'visible' });
    await settle(timeline, '.details-body');
    await timeline.locator('.pane-right').screenshot({ path: path.join(outputDir, shots[10]) });

    await rows.first().click({ button: 'right' });
    await timeline.getByRole('menu').waitFor({ state: 'visible' });
    await settle(timeline, '.context-menu');
    await timeline.locator('.pane-right').screenshot({ path: path.join(outputDir, shots[11]) });
    await page.keyboard.press('Escape');

    const worktreeBranch = await firstEnabledNonWorktreeBranch(sidebar);
    await worktreeBranch.locator(':scope > .tree-row').click({ button: 'right' });
    await chooseContextMenu(sidebar, 'Create Worktree…');
    await timeline.locator('.worktree-modal').waitFor({ state: 'visible' });
    await settle(timeline, '.worktree-modal');
    await timeline.locator('.pane-right').screenshot({ path: path.join(outputDir, shots[12]) });
    await page.keyboard.press('Escape');

    await expandGroup(sidebar, 'Worktrees');
    await expandGroup(sidebar, 'Stashes');
    const untrackedStash = sidebar.getByRole('treeitem', { name: /stash@\{0\}/ });
    await untrackedStash.locator(':scope > .tree-row').click();
    await timeline.getByRole('region', { name: 'Commit details' }).waitFor({ state: 'visible' });
    await settle(timeline, '.details-body');
    await captureWindow(page, shots[13]);

    await openFile(page, 'src/core/engine.ts');
    await runCommand(page, 'Git Repo & Branch Explorer: View File History');
    timeline = await frameContaining(page, '.file-history-banner:not([hidden])');
    const fileRows = timeline.locator('.history-table tbody tr[data-hash]');
    await pollFor('at least two file history rows', async () => await fileRows.count() >= 2);
    await fileRows.nth(0).click({ modifiers: ['Control'] });
    await fileRows.nth(1).click({ modifiers: ['Control'] });
    await timeline.getByRole('button', { name: 'Compare Selected (OLDER ↔ NEWER)' }).waitFor({ state: 'visible' });
    await settle(timeline, '.file-history-banner');
    await timeline.locator('.pane-right').screenshot({ path: path.join(outputDir, shots[14]) });

    await timeline.getByRole('button', { name: 'Back to Repo History' }).click();
    sidebar = await activateSidebar(page);
    const compareBranch = await firstEnabledNonWorktreeBranch(sidebar);
    await compareBranch.locator(':scope > .tree-row').click({ button: 'right' });
    await chooseContextMenu(sidebar, 'Compare with develop');
    timeline = await frameContaining(page, '.compare-refs-banner:not([hidden])');
    await settle(timeline, '.compare-refs-banner');
    await timeline.locator('.pane-right').screenshot({ path: path.join(outputDir, shots[15]) });

    await openFile(page, 'src/core/engine.ts');
    await settle(page, '.monaco-editor .view-lines');
    const sourceLines = page.locator('.monaco-editor .view-lines .view-line');
    let hoverFound = false;
    const lineCount = await sourceLines.count();
    for (let index = 0; index < lineCount; index += 1) {
      const line = sourceLines.nth(index);
      const text = (await line.textContent()) ?? '';
      if (!/\b(function|class|interface|export)\b/.test(text)) {
        continue;
      }
      const annotationX = await line.evaluate((element) => {
        const style = getComputedStyle(element);
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        if (context) {
          context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
          return Math.ceil(context.measureText(element.textContent ?? '').width) + 30;
        }
        return Math.ceil((element.textContent ?? '').length * 8) + 30;
      });
      await line.click({ position: { x: Math.max(8, annotationX - 30), y: 8 } });
      await settle(page);
      await line.hover({ position: { x: annotationX, y: 8 } });
      const hover = page.locator('.monaco-hover:not(.hidden)')
        .filter({ hasText: 'Reveal in Commit Timeline' })
        .first();
      try {
        await hover.waitFor({ state: 'visible', timeout: 4_000 });
        hoverFound = true;
        await settle(page);
        break;
      } catch {
        await page.keyboard.press('Escape');
      }
    }
    if (!hoverFound) {
      manualReview.add(`${shots[16]}: blame hover with symbol insights was not available on the visible declaration lines`);
    }
    await captureWindow(page, shots[16]);

    await page.keyboard.press('Escape');
    await runCommand(page, 'Git Repo & Branch Explorer: Toggle File Blame Gutter (Annotate)');
    await settle(page, '.monaco-editor .view-lines');
    await captureWindow(page, shots[17]);

    sidebar = await activateSidebar(page);
    await sidebar.getByRole('button', { name: 'Explorer Display Settings' }).click();
    await sidebar.getByRole('menu').waitFor({ state: 'visible' });
    await settle(sidebar, '.context-menu');
    await captureLocator(sidebar.locator('.pane-left'), shots[18], page, true);
  } finally {
    await app.close();
  }
}

async function captureEmptySession(executablePath) {
  const emptyFolder = await mkdtemp(path.join(tmpdir(), 'grbe-empty-guide-'));
  tempRoots.push(emptyFolder);
  const { app, page } = await launchSession(executablePath, [emptyFolder]);
  try {
    const sidebar = await activateSidebar(page);
    await sidebar.getByRole('button', { name: 'Initialize Repository…' }).last().waitFor({ state: 'visible' });
    await sidebar.getByRole('button', { name: 'Clone Repository…' }).last().waitFor({ state: 'visible' });
    await settle(sidebar, '.empty-repository-actions');
    await captureLocator(sidebar.locator('.pane-left'), shots[3], page, true);
  } finally {
    await app.close();
  }
}

async function verifyOutput() {
  for (const filename of shots) {
    const file = path.join(outputDir, filename);
    const info = await stat(file);
    if (!info.isFile() || info.size === 0) {
      throw new Error(`Screenshot is missing or empty: ${filename}`);
    }
  }
}

async function main() {
  assertWindowsPath();
  await mkdir(outputDir, { recursive: true });
  for (const entry of await readdir(outputDir)) {
    if (shots.includes(entry)) {
      await rm(path.join(outputDir, entry), { force: true });
    }
  }
  const executablePath = await findVsCodeExecutable();
  console.log(`Using VS Code Electron: ${executablePath}`);
  await captureMainSession(executablePath);
  await captureEmptySession(executablePath);
  await verifyOutput();
  console.log(`Captured ${shots.length} screenshots in ${outputDir}`);
  if (manualReview.size) {
    console.log('Fallback/manual review notes:');
    for (const note of manualReview) {
      console.log(`- ${note}`);
    }
  } else {
    console.log('No fallback framing or manual review notes.');
  }
}

try {
  await main();
} finally {
  for (const root of tempRoots) {
    await rm(root, { recursive: true, force: true });
  }
}
