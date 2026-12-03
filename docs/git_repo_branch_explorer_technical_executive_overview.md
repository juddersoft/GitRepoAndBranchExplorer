# Git Repo & Branch Explorer — Technical & Executive Overview

**Extension ID:** `juddersoft.git-repo-and-branch-explorer`  
**Current Release:** `v1.9.2`  
**License:** MIT (100% Free & Open Source)  
**Repository:** [github.com/juddersoft/GitRepoAndBranchExplorer](https://github.com/juddersoft/GitRepoAndBranchExplorer)  
**Install:** [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=juddersoft.git-repo-and-branch-explorer) · [Open VSX Registry](https://open-vsx.org/extension/juddersoft/git-repo-and-branch-explorer)

---

## 1. Executive Summary

**Git Repo & Branch Explorer** brings a Visual Studio style unified **Git Repository** window into Visual Studio Code and Open VSX-compatible editors (Cursor, Windsurf, VSCodium, Trae, and Eclipse Theia).

Instead of splitting branches, remotes, worktrees, stashes, commit graphs, file history, and blame across disconnected panes—or paying for proprietary add-ons—it unifies daily Git workflows into a native Activity Bar sidebar paired with a synchronized, virtualized Commit Timeline tab. It is built with zero telemetry, zero cloud accounts, and enterprise-grade security hardening.

---

## 2. At-a-Glance Specification

| Category | Details |
| :--- | :--- |
| **Publisher & Domain** | `juddersoft` (`https://juddersoft.co.uk` — DNS `TXT` verified) |
| **License & Pricing** | **MIT License** — free, open-source, no paid tiers, no per-seat licensing |
| **Telemetry & Data Collection** | **None.** Zero analytics, zero crash-reporting servers, zero background network calls |
| **Primary Language & Runtime** | **TypeScript** (`strict: true`, `ES2022`, `Node16`) on Node.js (`vscode` Engine `^1.95.0`) |
| **UI Technology** | **Vanilla TypeScript + Native DOM/SVG + `--vscode-*` CSS theme tokens** (zero third-party UI frameworks) |
| **Bundler & Package Footprint** | **esbuild** (`dist/extension.js`, `dist/webview.js`, `dist/sidebar.js`); **`10` packaged files** in the `.vsix` |
| **Automated Test Suite** | **`1,234` Vitest unit & security tests** (24 suites) + **`7/7` real VS Code Extension Host integration tests** |
| **Code Coverage (`v8`)** | **`65.3%` statements / `82.56%` branches** overall — **`93.06%`** across the core Git & security engine, **`100%`** on webview CSP/security/lifecycle, and **`94%–100%`** on pure UI state & DAG graph models |
| **Supported Editors** | Visual Studio Code, Cursor, Windsurf, VSCodium, Trae, Eclipse Theia |
| **Supported Git Providers** | **GitHub**, **GitHub Enterprise Cloud (`*.ghe.com`)**, **Azure DevOps**, **GitLab**, **Bitbucket**, and **Local Bare Remotes** |

---

## 3. Security Architecture & Penetration Testing

The extension is engineered with a defense-in-depth posture suitable for enterprise and regulated repositories.

### Automated Adversarial & Static Security Testing
* **Dedicated Penetration Test Suite (`tests/security.test.ts`):** Continuously tests the extension against shell metacharacters, Git option-injection flags (`--upload-pack=...`, `-flag.ts`), `..` path traversals, Windows sibling prefix collisions (`/repos/app-evil` vs. `/repos/app`), prototype-pollution IPC payloads (`__proto__`, `constructor`, `prototype`), Markdown/command-URI injection inside commit messages, and spoofed `*.ghe.com` subdomains.
* **Static Source-Code Regression Scans:** Every test run scans all TypeScript files under `src/webview/ui/` and fails the build if `.innerHTML`, `.outerHTML`, `insertAdjacentHTML`, `document.write`, `eval(`, `new Function`, or inline `style="..."` attributes are introduced, or if blanket `isTrusted = true` is ever used on a Markdown hover card.

### Core Security Controls

| Threat Vector | Implemented Control |
| :--- | :--- |
| **Untrusted Workspaces** | Declares `capabilities.untrustedWorkspaces.supported: false` in `package.json`, reinforced by runtime `vscode.workspace.isTrusted` checks in the Coordinator, Diff Provider, and Blame Controller. Zero Git processes spawn in untrusted folders. |
| **Shell / Command Injection** | Every Git invocation uses `child_process.spawn('git', [...args], { shell: false, windowsHide: true })`. Shell string interpolation is never used. |
| **Git `ext::` RCE & Option Injection** | Prepends `-c protocol.ext.allow=never` and `-c color.ui=false` to every Git call. All user/webview-supplied refs (`validateGitRef`), stashes (`/^stash@\{[0-9]+\}$/`), and file-search queries are validated, and `--` separators are used where supported. |
| **Memory Exhaustion / DoS** | Enforces strict cumulative byte caps on `stdout`/`stderr` (`16 MiB`/`1 MiB` defaults; `8 MiB` for `git blame`; `4 MiB` for `git show`) and terminates the child process immediately if exceeded. |
| **Webview XSS & Data Exfiltration** | Enforces a strict Content Security Policy (`default-src 'none'`, `connect-src 'none'`, `object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'none'`, `form-action 'none'`, per-render `nonce-<hex>` scripts). All DOM and SVG elements are constructed via `createElement` / `createElementNS` / `.textContent`. |
| **IPC Payload Tampering** | Runtime type guards (`isWebviewToExtensionMessage`) reject non-plain objects, unexpected extra keys, and prototype-pollution keys. The extension host re-validates every target against the live `RepoSnapshot` and `workspaceFolders`. |
| **Cross-Repo & Path Traversal** | `GitDiffProvider`, `openFile`, `openLocalFolderInExplorer`, and worktree operations enforce canonical exact-match repository/worktree allowlists and path-containment checks (blocking `..` traversal and sibling prefix collisions). |
| **Markdown Hover Injection** | All untrusted Git fields (author, email, commit summary, filenames, symbol names) pass through `escapeMarkdownText`. Hover `MarkdownString` objects use a strict `{ enabledCommands: [...] }` allowlist—never blanket `isTrusted = true`. |
| **Credentials & Enterprise Hosts** | **Zero tokens or secrets stored on disk or in settings.** GitHub authentication uses VS Code's built-in `vscode.authentication` session ephemerally. `*.ghe.com` enforces a strict single-label RFC 1123 subdomain allowlist and HTTPS-only links. External links use `vscode.env.openExternal` (respecting VS Code's Trusted Domains prompt and Remote SSH/WSL/Dev Container environments). |

---

## 4. Software Architecture & Performance

### Component Architecture
* **Dual-Webview + Shared Coordinator Design:**
  * **Primary Side Bar (`SidebarViewProvider` → `dist/sidebar.js`):** Renders the multi-repo `REPOS:` tree, hierarchical branch folders, worktrees, stashes, and tags natively inside VS Code's Activity Bar (`retainContextWhenHidden: true`).
  * **Editor Timeline Tab (`GitRepoPanel` → `dist/webview.js`):** Singleton editor tab anchored far-left, hosting the virtualized SVG commit graph, File/Line History, Compare References, modals, and the Commit Details diff drawer. Unpinned tabs auto-close cleanly (`250ms` debounce) when switching away from the sidebar; pinned tabs persist across sessions.
  * **Extension-Host Coordinator (`RepoCoordinator.ts`):** Single source of truth owning multi-repo discovery, snapshot caching, debounced `.git` watching (`400ms`, ignoring `.lock` files), single-flight Git mutations, and bidirectional state synchronization across both webviews.
* **Pure, Testable Core Modules:** Algorithms and models (`graphLayout.ts`, `virtualScroll.ts`, `branchFolderTree.ts`, `remoteUrlBuilder.ts`, `blameParser.ts`, `blameCache.ts`, `blameHover.ts`, `blameGutter.ts`, `symbolInsights.ts`, `state.ts`) contain zero `vscode` or Node built-in imports, enabling fast, deterministic unit testing.
* **Native Git CLI Pipeline:** Uses the user's installed `git` binary with `LC_ALL=C`, `GIT_TERMINAL_PROMPT=0`, and `GIT_OPTIONAL_LOCKS=0` (preventing background reads from blocking user commits), ASCII/NUL delimiters (`\x1f`, `\x1e`, `-z`), and unified support for both **SHA-1 (40-char)** and **SHA-256 (64-char)** repositories.

### Large-Repository Performance Engineering
* **Single-Flight Startup Coalescing:** Concurrent startup loads share a single `inFlightLoadPromise`, while mid-flight invalidations merge cleanly into one trailing reload.
* **Parallelized Reads & Bounded Discovery:** Snapshot loading runs `git log`, `for-each-ref`, `HEAD` resolution, `remote -v`, `worktree list`, and `stash list` concurrently via `Promise.all`. Multi-repository workspace discovery inspects candidates with bounded concurrency (`4`) and deduplicates linked worktrees via `--git-common-dir`.
* **Append-Only Chunked Pagination + `26px` Virtualized DOM:** Commits load in **500-commit chunks** using `--date-order` (interleaving parallel branches chronologically while preserving DAG topology). The multi-lane SVG DAG layout is cached so scrolling never recomputes it, and only the visible viewport rows (+ 15-row overscan) are mounted in the DOM.
* **Lazy Collapsed Tree DOM:** Collapsed branch, remote, worktree, stash, and tag folders allocate **zero DOM or SVG nodes** until expanded.
* **Zero-Lag Git Blame & Symbol Insights:** Runs `git blame --line-porcelain` once per opened file (never on cursor movement), caches up to 30 files in a generation-safe LRU + single-flight cache, and computes **Symbol Insights** entirely in memory from the existing blame cache (**zero extra `git blame` processes**).
* **Scale Validation:** Regression-tested against a synthetic monolithic sandbox (~1,300+ commits, 130 nested remote branches, 80 docs pages, linked worktrees, tracked & untracked `-u` stashes, and multi-root workspaces).

---

## 5. Key Capabilities & Developer Workflows

* **Unified Multi-Repo Explorer:** Switch across multi-root workspaces or a configured `workspaceRoot` parent folder; **Initialize Repository (`git init`)** with non-Git folder detection and nested-repo safety checks; **Clone Repository** via interactive URL/local-folder picker, Azure DevOps, GitHub, or configurable **Default GitHub Enterprise Clone Host**; **Open Local Folder in Explorer**; and **Remove Folder from Workspace**.
* **Visual Studio-Style Branching & Safe Switching:** Hierarchical `/` branch folders with multi-color icons, toggleable folder counts, `↓n ↑n` / `↑n ↓n` counter order toggle, eye-icon branch isolation, accessible **Create Branch** modal (`--track`/`--no-track`), and a silent **Uncommitted-Changes Prompt** on both branch creation and local/remote branch switching (*Bring Changes*, *Stash & Switch*, *Discard & Switch* with double confirmation, or *Leave Changes Here & Create Worktree…*).
* **Worktrees, Stashes & Tags:** Dedicated **Create Worktree** modal with live path preview, `Cherry-Pick into Worktree…` (including backporting current-branch ancestors), full Stash management (including selective multi-file stashing, Explorer/Editor `Stash File…`, and inspecting untracked `-u` stash files via `<stashRef>^3`), and Tag creation/deletion/pushing.
* **Code Forensics & Local PR Previews:** Structured commit search (`author:`, `hash:`, `file:`), **File & Line History** (supporting single-line right-click without requiring text selection) with revision stepping and `Ctrl/Cmd+Click` 2-revision compare (`OLDER` ↔ `NEWER` headers), **Compare References** (`Swap` + `Changed Files` / `Commits` tabs), inline `+N -N` diff stats, direct inline **Open File**, **Amend Last Commit**, **Create/Apply Patch** (`git apply --check`), and **Copy Remote File/Line URL**.
* **Zero-Bloat Blame, Annotate & Symbol Insights:** Subtle active-line inline blame (silently skipping untracked files and zero-commit unborn-`HEAD` repos), full-file age-heat **Annotate** gutter, one-click **Reveal in Commit Timeline** (auto-paging deep history directly into the SVG graph), and **Symbol Insights** (defaulting to invisible hover-only, with opt-in declaration ghost text, Status Bar tooltip, and cache-only CodeLens).
* **Intentional Non-Goals:** To remain lightweight and avoid duplicating native VS Code / Code-OSS capabilities, line/hunk staging, the 3-way merge conflict editor, and `.gitignore` / Explorer Git decorations remain delegated to VS Code's built-in Source Control.

---

## 6. Testing & Quality Assurance Breakdown

The test suite (`npx vitest run --coverage`) executes **1,234 automated tests across 24 suites** in ~25 seconds, supplemented by **7 real VS Code Extension Host integration tests** (`@vscode/test-electron`):

| Codebase Layer | Statement Coverage | Branch Coverage | Notes |
| :--- | :---: | :---: | :--- |
| **Core Git & Security Engine (`src/git/`)** | **93.06%** | **88.95%** | Covers Git CLI execution, parsers, discovery, URL builders, blame cache, and diff allowlists (including real temporary Git repo tests). |
| **Webview Security & Lifecycle (`security.ts`, `panelLifecycle.ts`, `webviewHtml.ts`, `webviewResources.ts`)** | **100%** | **100%** | Complete coverage of CSP generation, nonces, resource URIs, and tab auto-close logic. |
| **Pure UI Models (`state.ts`, `graphLayout.ts`, `branchFolderTree.ts`, `contextMenuModel.ts`, `virtualScroll.ts`, etc.)** | **94%–100%** | **82%–99%** | All graph layout, filtering, pagination, and menu-enablement rules are isolated from the DOM and unit-tested directly. |
| **IPC Runtime Validators (`src/types/messages.ts`)** | **85.79%** | **93.59%** | Validates strict message shapes and rejects malformed or prototype-polluting payloads. |
| **Extension Host Coordinator (`RepoCoordinator.ts`)** | **76.93%** | **70.29%** | `87.91%` function coverage across orchestration flows, trust gates, and Git mutations. |
| **Blame & Symbol Insights (`src/blame/`)** | **74.76%** | **78.81%** | Pure formatters/aggregators (`symbolInsights.ts`, `blameGutter.ts`, `blameHover.ts`) sit at **94%–99%**. |
| **Chromium DOM Views (`src/webview/ui/`)** | **0%–12%** | — | Runs inside VS Code's Chromium webview rather than Node; verified via static XSS/DOM-sink scans, Extension Host integration tests, and manual regression passes. |

---

## 7. Governance, Release Process & Roadmap

* **Single-Feature Release Cadence:** Each upcoming release delivers one complete, self-contained feature backed by unit/security tests, Extension Host integration tests, and a focused regression pass before tagging and publishing.
* **Near-Term Roadmap (`v1.10.0` – `v1.15.0`):**
  1. **`v1.10.0`** — In-Progress Operation Banner (`Continue` / `Abort` / `Skip` for conflicted merges, rebases, cherry-picks, and reverts).
  2. **`v1.11.0`** — Safe Force Push (`--force-with-lease`, strictly blocked on default branches with explicit confirmation).
  3. **`v1.12.0`** — Reset `--soft` & 1-Click Restore File to Commit.
  4. **`v1.13.0`** — Pull with Rebase (`--rebase`), Fast-Forward Only (`--ff-only`), Squash Merge (`--squash`), and `--no-ff`.
  5. **`v1.14.0`** — Diff-Content ("Pickaxe") Commit Search (`code:` / `-S` & `-G`).
  6. **`v1.15.0`** — Multi-Remote Management & Guarded Remote Branch/Tag Cleanup.
* **Mid-Term Roadmap (`v1.16.0` – `v2.1.0`):** Autolinks & PR/Issue status badges (`v1.16.0`), opt-in **Azure DevOps Work Items + read-only local AI tools** using zero-PAT Microsoft Entra ID authentication (`v1.17.0`), Visual Interactive Rebase Editor (`v2.0.0`), and Reflog / "Undo" Recovery View (`v2.1.0`).
* **Power-User Roadmap (`v2.2.0` – `v2.6.0`):** Uncommitted Changes virtual graph row, Visual `git bisect`, Git Submodules sidebar section, GPG/SSH Commit Signature badges, and Next File Revision stepping.

---

*Have a question not covered above—or want to see a specific workflow in action? Feel free to ask during Q&A or reach out directly after the session.*