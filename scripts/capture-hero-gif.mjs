import { _electron as electron } from 'playwright';
import { execFileSync } from 'node:child_process';
import {
  copyFile,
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
const outputDir = path.join(projectRoot, 'media', 'screenshots');
const gifPath = path.join(outputDir, 'hero-demo.gif');
const fallbackPath = path.join(outputDir, 'hero-demo.webm');
const sandboxRoot = process.env.GRBE_SCREENSHOT_SANDBOX
  ?? 'F:\\Syncthing\\TestRepos\\MonolithSandbox';
const mainRepo = path.join(sandboxRoot, 'monolith-app');
const companionRepo = path.join(sandboxRoot, 'companion-lib');
const engineFile = path.join(mainRepo, 'src', 'core', 'engine.ts');
const fixtureBranch = `hero-gif-${Date.now().toString(36)}`;
const tempRoots = [];
let originalBranch;
let videoStartedAt;
let walkthroughStartAt;
let recordedVideoPath;
let fixtureCreated = false;

function assertWindowsPath() {
  if (process.platform !== 'win32') {
    throw new Error('This capture script targets the VS Code Windows Electron build.');
  }
}

function numericVersion(parts) {
  return parts.map((part) => Number(part) || 0);
}

function git(repo, args, options = {}) {
  return execFileSync('git', ['-C', repo, ...args], {
    encoding: 'utf8',
    stdio: options.stdio ?? ['ignore', 'pipe', 'pipe'],
  }).trim();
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

async function writeWorkspace(root) {
  const workspaceFile = path.join(root, 'hero-demo.code-workspace');
  await writeFile(workspaceFile, JSON.stringify({
    folders: [
      { path: mainRepo },
      { path: companionRepo },
    ],
    settings: {
      'gitRepoAndBranchExplorer.workspaceRoot': sandboxRoot,
    },
  }, null, 2));
  return workspaceFile;
}

async function launchSession(executablePath) {
  const root = await mkdtemp(path.join(tmpdir(), 'grbe-hero-'));
  const videoDir = path.join(root, 'video');
  tempRoots.push(root);
  await mkdir(videoDir);
  const userData = await createUserData(root);
  const workspace = await writeWorkspace(root);
  videoStartedAt = Date.now();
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
      '--window-size=1280,720',
      '--force-device-scale-factor=1',
      `--user-data-dir=${userData}`,
      workspace,
    ],
    recordVideo: {
      dir: videoDir,
      size: { width: 1280, height: 720 },
    },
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
      window.setSize(1280, 720);
      window.center();
    }
  });
  return { app, page, video: page.video() };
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
  const button = page.locator('.activitybar')
    .locator('[aria-label*="Git Repo & Branch Explorer"]')
    .first();
  await button.waitFor({ state: 'visible', timeout: 20_000 });
  await button.click();
  frame = await frameContaining(page, '.sidebar-root');
  await settle(frame, '.sidebar-root');
  return frame;
}

async function activateMainRepository(sidebar) {
  const repo = sidebar.getByRole('treeitem', { name: /^Repository monolith-app\b/ });
  await repo.waitFor({ state: 'visible' });
  if (await repo.getAttribute('aria-current') !== 'true') {
    await repo.locator(':scope > .tree-row').click();
    await pollFor('monolith-app to become the active repository', async () => {
      return await repo.getAttribute('aria-current') === 'true';
    });
  }
  await settle(sidebar, '.repo-tree-node[aria-current="true"]');
}

async function openTimeline(page, sidebar) {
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
  await sidebar.getByRole('button', { name: 'Open history timeline' }).click();
  const timeline = await frameContaining(page, '.pane-right');
  await settle(timeline, '.history-table tbody tr[data-hash]');
  return timeline;
}

async function expandBranchFolders(sidebar) {
  const branches = sidebar.getByRole('treeitem', { name: 'Branches', exact: true });
  await branches.waitFor({ state: 'visible' });
  if (await branches.getAttribute('aria-expanded') !== 'true') {
    await branches.locator(':scope > .tree-row').click();
    await settle(sidebar);
  }
  for (let expansion = 0; expansion < 10; expansion += 1) {
    const folder = sidebar.locator('.tree-folder[aria-expanded="false"]').first();
    if (await folder.count() === 0) {
      break;
    }
    await folder.locator(':scope > .tree-row').click();
    await settle(sidebar);
  }
  if (await sidebar.locator('.tree-folder[aria-expanded="true"]').count() === 0) {
    throw new Error('No hierarchical branch folders were available to expand in the sandbox.');
  }
}

async function dismissNotificationToasts(page) {
  const toasts = page.locator('.notification-toast');
  if (await toasts.count() === 0) {
    return;
  }

  const clearButtons = toasts.locator(
    '.codicon-notifications-clear, [aria-label*="Clear"], [aria-label*="Close"]',
  );
  while (await clearButtons.count() > 0) {
    await clearButtons.first().click();
    await page.waitForTimeout(150);
  }
  if (await toasts.count() > 0) {
    await page.keyboard.press('Control+Shift+P');
    const input = page.locator('.quick-input-widget input');
    await input.waitFor({ state: 'visible' });
    await input.fill('>Notifications: Clear All Notifications');
    const command = page.locator('.quick-input-list-row')
      .filter({ hasText: 'Notifications: Clear All Notifications' })
      .first();
    await command.waitFor({ state: 'visible', timeout: 15_000 });
    await command.click();
  }
  await pollFor('notification toasts to be dismissed', async () => await toasts.count() === 0, 10_000);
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
    return labels.some((text) => text.toLowerCase().includes(filename.toLowerCase()));
  });
  await settle(page, '.monaco-editor .view-lines');
}

function sourceLineNumber(source, text) {
  const lines = source.split(/\r?\n/);
  const normalize = (value) => value.replace(/\s+/g, ' ').trim();
  const normalizedText = normalize(text);
  const index = lines.findIndex((line) => normalize(line) === normalizedText);
  if (index < 0) {
    throw new Error(`Could not map editor declaration to ${path.basename(engineFile)}: ${text}`);
  }
  return index + 1;
}

async function showMultiAuthorBlameHover(page) {
  const source = await readFile(engineFile, 'utf8');
  const sourceLines = page.locator('.monaco-editor .view-lines .view-line');
  const preferred = /computeRouteWeight|evaluateHealthCheck|calculateSubtotal|normalizeOrderId/;
  const declarations = [];
  for (let index = 0; index < await sourceLines.count(); index += 1) {
    const line = sourceLines.nth(index);
    const text = (await line.textContent())?.trim() ?? '';
    if (/\b(function|public)\s+\w|export\s+function\b/.test(text)
      && !/\b(class|interface)\b/.test(text)) {
      declarations.unshift({ line, text, preferred: preferred.test(text) });
    }
  }
  declarations.sort((left, right) => Number(right.preferred) - Number(left.preferred));
  for (const candidate of declarations) {
    const annotationX = await candidate.line.evaluate((element) => {
      const style = getComputedStyle(element);
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');
      if (context) {
        context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        return Math.ceil(context.measureText(element.textContent ?? '').width) + 30;
      }
      return Math.ceil((element.textContent ?? '').length * 8) + 30;
    });
    await candidate.line.click({ position: { x: Math.max(8, annotationX - 30), y: 8 } });
    await settle(page);
    await candidate.line.hover({ position: { x: annotationX, y: 8 } });
    const hover = page.locator('.monaco-hover:not(.hidden)')
      .filter({ hasText: 'Reveal in Commit Timeline' })
      .first();
    try {
      await hover.waitFor({ state: 'visible', timeout: 4_000 });
      const hoverText = await hover.textContent();
      if (!/\b[2-9]\d*\s+authors\b/.test(hoverText ?? '')) {
        await page.keyboard.press('Escape');
        continue;
      }
      return {
        hover,
        lineNumber: sourceLineNumber(source, candidate.text),
      };
    } catch {
      await page.keyboard.press('Escape');
    }
  }
  throw new Error('No measured multi-author function blame hover was available in engine.ts.');
}

async function captureWalkthrough(executablePath) {
  const { app, page, video } = await launchSession(executablePath);
  try {
    let sidebar = await activateSidebar(page);
    await activateMainRepository(sidebar);
    await expandBranchFolders(sidebar);
    let timeline = await openTimeline(page, sidebar);
    await settle(timeline, '.graph-svg');
    await dismissNotificationToasts(page);
    walkthroughStartAt = Date.now();
    await page.waitForTimeout(2_600);

    const fixtureHash = git(mainRepo, ['rev-parse', 'HEAD']);
    const commitRow = timeline.locator(`tr[data-hash="${fixtureHash}"]`);
    await commitRow.scrollIntoViewIfNeeded();
    await commitRow.click();
    const details = timeline.getByRole('region', { name: 'Commit details' });
    await details.waitFor({ state: 'visible' });
    await pollFor('multi-file fixture details', async () => {
      const openButtons = await details.locator('.changed-file-open').count();
      const stats = await details.locator('.changed-files-heading .file-diff-stat').count();
      return openButtons >= 2 && stats > 0;
    });
    await settle(timeline, '.details-body');
    await page.waitForTimeout(2_400);

    await openFile(page, 'src/core/engine.ts');
    await page.waitForTimeout(1_800);
    const { hover, lineNumber } = await showMultiAuthorBlameHover(page);
    const expectedHash = git(mainRepo, ['blame', '-L', `${lineNumber},${lineNumber}`, '--porcelain', '--', 'src/core/engine.ts'])
      .split(/\s/, 1)[0];
    await page.waitForTimeout(2_600);

    const reveal = hover.getByText('Reveal in Commit Timeline', { exact: true }).first();
    await reveal.click();
    timeline = await frameContaining(page, '.pane-right');
    const revealedRow = timeline.locator(`tr[data-hash="${expectedHash}"]`);
    await pollFor('the exact blame commit to be highlighted', async () => {
      return await revealedRow.count()
        && await revealedRow.getAttribute('aria-selected') === 'true';
    });
    await page.waitForTimeout(2_800);
  } finally {
    await app.close();
  }
  recordedVideoPath = await video.path();
}

function createFixtureCommit() {
  for (const repo of [mainRepo, companionRepo]) {
    if (git(repo, ['status', '--short']) !== '') {
      throw new Error(`Capture requires a clean sandbox repository: ${repo}`);
    }
  }
  originalBranch = git(mainRepo, ['branch', '--show-current']);
  if (!originalBranch) {
    throw new Error('monolith-app must be on a named branch before the hero capture.');
  }
  git(mainRepo, ['switch', '-c', fixtureBranch]);
  fixtureCreated = true;
  return updateFixtureFiles();
}

async function updateFixtureFiles() {
  const readmePath = path.join(mainRepo, 'README.md');
  const engine = await readFile(engineFile, 'utf8');
  const readme = await readFile(readmePath, 'utf8');
  const methodLineMatch = /^\s+(?:return .+|const (?:baseScore|clampedLatency).+);$/m;
  if (!methodLineMatch.test(engine)) {
    throw new Error('engine.ts no longer contains a method body for the hero fixture.');
  }
  const headingMatch = /^# .+$/m;
  if (!headingMatch.test(readme)) {
    throw new Error('monolith-app README.md has no top-level heading for the hero fixture.');
  }
  await writeFile(engineFile, engine.replace(methodLineMatch, (line) => `${line} // hero capture fixture`));
  await writeFile(readmePath, readme.replace(headingMatch, (heading) => `${heading} (hero capture)`));
  git(mainRepo, ['add', '--', path.relative(mainRepo, engineFile), path.relative(mainRepo, readmePath)]);
  git(mainRepo, [
    '-c', 'user.name=Hero Capture',
    '-c', 'user.email=hero-capture@example.invalid',
    'commit', '-m', 'docs(hero): show commit details and multi-file diff',
  ]);
}

function cleanupFixture() {
  if (!fixtureCreated) {
    return;
  }
  for (const relativePath of ['src/core/engine.ts', 'README.md']) {
    git(mainRepo, ['restore', '--source=HEAD', '--staged', '--worktree', '--', relativePath]);
  }
  if (git(mainRepo, ['branch', '--show-current']) !== originalBranch) {
    git(mainRepo, ['switch', originalBranch]);
  }
  git(mainRepo, ['branch', '-D', fixtureBranch]);
  fixtureCreated = false;
}

function ffmpegAvailable() {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function convertGif(fps, width, palettePath) {
  execFileSync('ffmpeg', [
    '-y',
    '-ss', ((walkthroughStartAt - videoStartedAt) / 1000 - 0.1).toFixed(2),
    '-i', recordedVideoPath,
    '-t', '14.5',
    '-vf', `fps=${fps},scale=${width}:-1:flags=lanczos,palettegen=max_colors=128:stats_mode=diff`,
    '-frames:v', '1',
    palettePath,
  ], { stdio: 'inherit' });
  execFileSync('ffmpeg', [
    '-y',
    '-ss', ((walkthroughStartAt - videoStartedAt) / 1000 - 0.1).toFixed(2),
    '-i', recordedVideoPath,
    '-i', palettePath,
    '-t', '14.5',
    '-lavfi',
    `[0:v]fps=${fps},scale=${width}:-1:flags=lanczos[x];[x][1:v]paletteuse=dither=none:diff_mode=rectangle`,
    gifPath,
  ], { stdio: 'inherit' });
}

function gifDimensions() {
  return execFileSync('ffprobe', [
    '-v', 'error',
    '-select_streams', 'v:0',
    '-show_entries', 'stream=width,height',
    '-of', 'csv=s=x:p=0',
    gifPath,
  ], { encoding: 'utf8' }).trim();
}

async function writeHeroAsset() {
  if (!ffmpegAvailable()) {
    await copyFile(recordedVideoPath, fallbackPath);
    await rm(recordedVideoPath, { force: true });
    console.log(`ffmpeg was not found. Saved ${fallbackPath}.`);
    console.log('Install ffmpeg with "winget install Gyan.FFmpeg", then re-run "npm run gif:hero".');
    return { path: fallbackPath, dimensions: '1280x720', fallback: true };
  }
  const tempPaletteDir = await mkdtemp(path.join(tmpdir(), 'grbe-hero-palette-'));
  try {
    let palette = path.join(tempPaletteDir, 'palette.png');
    convertGif(12, 1280, palette);
    let info = await stat(gifPath);
    if (info.size > 5 * 1024 * 1024) {
      console.log(`Initial GIF is ${(info.size / 1024 / 1024).toFixed(2)} MB; re-encoding at 10 fps and 1080 px.`);
      await rm(gifPath, { force: true });
      await rm(palette, { force: true });
      palette = path.join(tempPaletteDir, 'palette-small.png');
      convertGif(10, 1080, palette);
      info = await stat(gifPath);
    }
    if (!info.isFile() || info.size === 0) {
      throw new Error('ffmpeg produced an empty hero GIF.');
    }
    await rm(recordedVideoPath, { force: true });
    const dimensions = gifDimensions();
    console.log(`Created ${gifPath} (${dimensions}, ${(info.size / 1024 / 1024).toFixed(2)} MB).`);
    return { path: gifPath, dimensions, fallback: false, size: info.size };
  } finally {
    await rm(tempPaletteDir, { recursive: true, force: true });
  }
}

async function verifySandboxClean() {
  for (const repo of [mainRepo, companionRepo]) {
    const status = git(repo, ['status', '--short']);
    if (status !== '') {
      throw new Error(`Sandbox was not left clean: ${repo}\n${status}`);
    }
  }
}

async function main() {
  assertWindowsPath();
  await mkdir(outputDir, { recursive: true });
  await rm(gifPath, { force: true });
  await rm(fallbackPath, { force: true });
  const executablePath = await findVsCodeExecutable();
  console.log(`Using VS Code Electron: ${executablePath}`);
  await createFixtureCommit();
  await captureWalkthrough(executablePath);
  await verifySandboxClean().catch(async () => {
    cleanupFixture();
    await verifySandboxClean();
  });
  cleanupFixture();
  await verifySandboxClean();
  await writeHeroAsset();
}

try {
  await main();
} finally {
  if (fixtureCreated) {
    cleanupFixture();
  }
  for (const root of tempRoots) {
    await rm(root, { recursive: true, force: true });
  }
}
