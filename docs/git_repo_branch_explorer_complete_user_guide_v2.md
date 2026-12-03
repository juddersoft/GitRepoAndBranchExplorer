# Git Repo & Branch Explorer — Complete User Guide

**Version:** `1.9.2` · **Works in:** VS Code, Cursor, Windsurf, VSCodium, Trae & Eclipse Theia

Welcome! **Git Repo & Branch Explorer** brings Visual Studio's unified **Git Repository** window into VS Code. Whether you are brand new to Git and VS Code or migrating from Visual Studio, this guide walks you through every feature step by step—showing you **where to look**, **what to click**, and **what each Git term actually means**.

---

## Quick Navigation

1. [Getting Started & Tour of the Screen](#1-getting-started--tour-of-the-screen)
2. [Working with Repositories (Multi-Repo, Clone, Init & Publish)](#2-working-with-repositories-multi-repo-clone-init--publish)
3. [Understanding & Navigating the Branch Tree](#3-understanding--navigating-the-branch-tree)
4. [Creating, Switching, Renaming & Managing Branches](#4-creating-switching-renaming--managing-branches)
5. [Syncing with Remotes (Fetch, Pull, Push & Pull Requests)](#5-syncing-with-remotes-fetch-pull-push--pull-requests)
6. [Exploring the Commit Graph, Search & Commit Details](#6-exploring-the-commit-graph-search--commit-details)
7. [Commit Actions (Merge, Rebase, Cherry-Pick, Revert, Reset & Amend)](#7-commit-actions-merge-rebase-cherry-pick-revert-reset--amend)
8. [Git Worktrees (Working on Two Branches at Once)](#8-git-worktrees-working-on-two-branches-at-once)
9. [Git Stashes (Shelving Work-in-Progress Changes)](#9-git-stashes-shelving-work-in-progress-changes)
10. [Git Tags (Marking Releases & Milestones)](#10-git-tags-marking-releases--milestones)
11. [File History, Line History & Comparing Versions](#11-file-history-line-history--comparing-versions)
12. [Comparing Two Branches or Commits (Local PR Preview)](#12-comparing-two-branches-or-commits-local-pr-preview)
13. [Patches & Sharing Remote File Links](#13-patches--sharing-remote-file-links)
14. [Git Blame, Annotate Gutter & Symbol Insights](#14-git-blame-annotate-gutter--symbol-insights)
15. [Customizing the Display, Integrations & Tab Behavior](#15-customizing-the-display-integrations--tab-behavior)
16. [Complete Reference: Settings, Commands & VS Code Menu Additions](#16-complete-reference-settings-commands--vs-code-menu-additions)

---

## 1. Getting Started & Tour of the Screen

> **New to Git?** A **repository** (or **repo**) is simply a project folder whose file history is tracked by Git. Every saved snapshot of your work is called a **commit**, and a **branch** is an independent line of commits so you can build features without breaking the main codebase.

### Opening Git Repo & Branch Explorer

There are **two ways** to open the extension:

1. **Click the Activity Bar icon (recommended):** Look at the **Activity Bar**—the narrow vertical strip of icons along the far-left edge of VS Code. Click the **Git Repo & Branch Explorer** icon (a branching repository symbol).
2. **Use the Command Palette:** Press `Ctrl+Shift+P` (Windows/Linux) or `Cmd+Shift+P` (macOS), type `Git Repo & Branch Explorer: Open Repository Window`, and press `Enter`.

### What You Will See

When you open the extension, two synchronized panels appear:

1. **The Sidebar (left side):** Shows your **Utility Bar** (Settings gear and **Open History Timeline** button), a **Filter** box, and the **`Repos:`** tree containing your repositories, **Branches**, **Worktrees**, **Stashes**, and **Tags**.
2. **The Commit Timeline Tab (far-left tab in the main editor area):** Automatically opens in the first tab position of your editor group. It displays the **Action Toolbar** (`Fetch`, `Pull`, `Push`, `New Branch`, `Refresh`, `Pin Tab`), **Filter History** search bar, the multi-lane **SVG Commit Graph**, and the **Commit Details** panel at the bottom when a commit is selected.

![Overview of the Activity Bar icon, Sidebar tree, and synchronized Editor Commit Timeline](../media/user-guide/01-overview-unified-window.png)

> **Where do I stage files, make new commits, or resolve merge conflicts?**
> By design, Git Repo & Branch Explorer does **not** duplicate what VS Code already does great natively. Use VS Code's built-in **Source Control** icon in the Activity Bar (`Ctrl+Shift+G`) to stage files/lines, write new commits, and resolve 3-way merge conflicts. Git Repo & Branch Explorer automatically watches your `.git` folder and refreshes the sidebar and commit graph the moment you commit in Source Control or the terminal.

> **Workspace Trust:** For your security, the extension only runs Git commands in **Trusted** VS Code workspaces. If you open an untrusted folder, you will see a clear notice and zero Git commands will run until you click **Trust** in VS Code.

**Commands for this section:**
* `Git Repo & Branch Explorer: Open Repository Window` (`gitRepoAndBranchExplorer.openRepository`)
* `Git Repo & Branch Explorer: Refresh` (`gitRepoAndBranchExplorer.refresh`)

---

## 2. Working with Repositories (Multi-Repo, Clone, Init & Publish)

### Switching Between Multiple Repositories

If you have multiple Git repositories open in a VS Code multi-root workspace—or stored inside a configured parent folder—all of them appear under the **`Repos:`** heading in the left sidebar.

* **The active repository** is expanded and shows its current branch in parentheses, e.g., `monolith-app (main)`.
* **Inactive repositories** appear collapsed underneath.
* **To switch repositories:** Click an inactive repository row, or right-click it and choose **Switch to Repository**.

![Multi-repository switcher under REPOS with active and inactive repositories](../media/user-guide/02-multi-repo-switcher.png)

> **Tip — Auto-Discover a Parent Folder:** If you keep all your projects inside one folder (for example, `C:\Projects`), you can point the extension at that folder so every repository inside it appears automatically under `Repos:`.

### Cloning an Existing Repository

> **What is cloning?** Cloning downloads a complete copy of a repository from a server (such as GitHub, GitHub Enterprise, Azure DevOps, GitLab, or Bitbucket) or another local folder onto your computer.

**Ways to start a clone:**
1. **Sidebar `Repos:` header:** Look at the `Repos:` heading in the left sidebar and click the **Clone Repository** icon (a downward arrow into a tray) on the right side of the header.
2. **Empty workspace button:** If no Git repository is open yet, click the large **Clone Repository…** button in the middle of the sidebar.
3. **Command Palette:** Press `Ctrl+Shift+P` / `Cmd+Shift+P` and run `Git Repo & Branch Explorer: Clone Repository…`.

**Step-by-step:**
1. A quick-pick menu opens at the top-center of VS Code with the placeholder *"Paste a repository URL or local folder path, or choose a provider below"*.
2. **Fastest path:** Paste any Git URL or local folder path directly into the box and press `Enter` on the top **Clone from "…"** item.
3. **Or pick a provider:** Choose **GitHub**, **GitHub Enterprise**, **Azure DevOps**, or **Clone from URL or Local Folder…**.
   * When using **GitHub Enterprise**, if you have saved a default host URL (or configured VS Code's `github-enterprise.uri`), the item previews `Using https://...`. Entering a new valid HTTPS host offers to save it as your default for next time.
4. Choose a destination folder in the **Select Destination Folder** dialog.
5. Once cloned, pick how to open it: **Open in Git Repo & Branch Explorer (Stay in Window)**, **Add to Workspace**, **Open in New Window**, or **Open in Current Window**.

![Interactive Clone Repository quick pick at the top of VS Code](../media/user-guide/03-clone-repository-picker.png)

### Initializing a Brand-New Repository (`git init`)

> **When to use this:** If you created a brand-new project folder on your computer that is not tracked by Git yet, initializing it creates the hidden `.git` folder so you can start committing and publishing.

**Ways to initialize a repository:**
1. **Sidebar `Repos:` header:** Click the **Initialize Repository** icon (folder with a plus symbol) next to the Clone icon on the `Repos:` row.
2. **Empty workspace button:** In a folder with no Git repo, click the **Initialize Repository…** button right beside **Clone Repository…** in the sidebar.
3. **Command Palette:** Run `Git Repo & Branch Explorer: Initialize Repository…`.

**Step-by-step:**
1. If you have open workspace folders that are not Git repositories yet, a quiet list appears at the top of VS Code so you can pick one immediately—or choose **Choose Another Folder on Disk…**.
2. If the folder is inside another Git repository, a warning asks you to confirm before creating a nested repository.
3. Once initialized, the new repository appears under `Repos:` with a clean `No commits yet.` timeline ready for your first commit.

![Sidebar empty state showing both Initialize Repository and Clone Repository buttons](../media/user-guide/04-empty-state-init-and-clone.png)

### Publishing a Local-Only Repository (Add Remote)

If a repository has no remote server configured yet:
1. Right-click the repository row under `Repos:` in the sidebar.
2. Click **Publish Repository / Add Remote…**.
3. Choose between:
   * **Publish to GitHub (Guided 4-Step Flow):** Sign in via VS Code's built-in GitHub authentication, pick Personal vs. Organization owner, choose Private or Public visibility, confirm the repo name and URL, and push automatically.
   * **Create Local Bare Remote on Disk…:** Pick a local folder to create a bare `.git` remote (great for offline backups or testing).
   * **Add an existing remote URL** manually.

### Repository Right-Click Menu Extras

Right-clicking any repository row under `Repos:` also lets you:
* **Open Local Folder in Explorer:** Opens that repository's folder in Windows File Explorer / macOS Finder / Linux file manager (available on both active and inactive repos).
* **Remove Folder from Workspace:** Safely removes a top-level folder from your VS Code workspace **without deleting any files on disk** (shown only when the repo is a top-level workspace folder).

![Repository right-click context menu showing Git actions, Open Local Folder in Explorer, and Remove Folder from Workspace](../media/user-guide/05-repo-context-menu.png)

**Settings & Commands for this section:**
* **Setting:** `gitRepoAndBranchExplorer.workspaceRoot` — Optional parent folder scanned shallowly to auto-discover Git repositories.
* **Setting:** `gitRepoAndBranchExplorer.clone.defaultGitHubEnterpriseUrl` — Optional default HTTPS URL for GitHub Enterprise Server / Cloud when cloning (falls back to VS Code's `github-enterprise.uri`).
* **Command:** `Git Repo & Branch Explorer: Clone Repository…` (`gitRepoAndBranchExplorer.cloneRepository`)
* **Command:** `Git Repo & Branch Explorer: Initialize Repository…` (`gitRepoAndBranchExplorer.initRepository`)

---

## 3. Understanding & Navigating the Branch Tree

Inside the expanded active repository in the left sidebar, you will see up to four sections:
* **Branches** (your local branches + **`remotes/<name>`** folders for server branches)
* **Worktrees** *(appears automatically when you have more than one worktree)*
* **Stashes** *(appears automatically when you have at least one stash)*
* **Tags**

### Filtering the Sidebar Tree

Look for the **Filter** text box just above `Repos:` at the top of the left sidebar.
* Type any part of a branch, remote, or tag name to narrow the tree live as you type.
* Matching folders automatically expand while your filter is active so you can spot nested branches immediately.
* As soon as you clear the **Filter** box, your saved manual folder open/collapsed state is restored automatically.

### Reading the Icons, Folders & Badges

* **Hierarchical Folders:** Branch names containing slashes—like `feature/ui/login`—automatically group into collapsible tan folders (`feature` → `ui` → `login`), just like Visual Studio, with optional branch counts next to each folder.
* **Cloud vs. Local-Drive Remotes:** Remotes hosted in the cloud (GitHub, Azure DevOps, GitLab, Bitbucket) display a **sky-blue cloud icon**. Remotes pointing to a folder on your local hard drive display a **hard-drive icon** with a `(local)` label and full path tooltip.
* **Checked-Out Branch:** Your active working branch is highlighted with a green accent and a compact **`CHECKED OUT`** pill (which automatically scales down or hides on narrow sidebars so it never cuts off your branch name).
* **Ahead / Behind Counters:** Local branches show explicit tracking counters:
  * `↓2 ↑1` (default VS Code order) means **2 commits to pull down** from the server and **1 local commit to push up**.
  * `↓0 ↑0` means you are completely in sync.
  * `↓– ↑–` means the branch has no remote tracking branch yet, or its remote branch was deleted (`[gone]`).
* **Eye Icons (Branch Visibility Isolation):** Hover over any branch or folder in the sidebar and click the **eye icon** on the right side of the row to pin/isolate that branch in the Commit Timeline. You can pin multiple branches to compare only their histories together.

![Sidebar Branch Tree showing hierarchical folders, cloud vs local remote icons, CHECKED OUT pill, ahead/behind counters, and eye icons](../media/user-guide/06-branch-tree-anatomy.png)

### Single-Click vs. Double-Click

* **Single-click a branch:** Focuses the Commit Timeline on commits reachable from that branch **without** changing your working files on disk (safe read-only inspection).
* **Double-click a local branch:** Checks out (switches to) that branch.

---

## 4. Creating, Switching, Renaming & Managing Branches

### Creating a New Branch

**Ways to create a branch:**
1. Click the **New Branch** button in the top toolbar of the Editor Commit Timeline tab.
2. Right-click a repository, local branch, remote branch, tag, or specific commit and click **New Branch…** / **New Local Branch From…**.

**Using the Create Branch Modal:**
1. A clean dialog opens inside the Commit Timeline tab.
2. Enter the **Branch name** (auto-suggested when branching from a remote branch).
3. Choose whether to **Checkout branch** immediately and whether to **Track remote branch** (automatically passes `--track` or `--no-track` to Git so there are no surprises).
4. Click **Create**.

![In-webview Create Branch modal with Checkout and Track Remote Branch checkboxes](../media/user-guide/07-create-branch-modal.png)

### Switching Branches Safely (Uncommitted Changes Prompt)

If you have unsaved/uncommitted edits in your current branch and you **switch to another local branch**, **check out a remote branch**, or **create & check out a new branch**, the extension protects you from accidentally dragging changes onto the wrong branch.

A silent menu appears at the top of VS Code offering **5 clear choices**:
1. **Bring Changes to Target Branch** — Carries your uncommitted edits over to the target branch.
2. **Stash Changes & Switch** — Safely shelves your edits into a Git stash (including untracked files) and switches cleanly.
3. **Discard Changes & Switch** — Permanently wipes uncommitted edits (asks a second confirmation before deleting anything) and switches.
4. **Leave Changes Here & Create Worktree…** — Leaves your current messy branch untouched and opens the **Create Worktree** modal pre-filled for the branch you wanted.
5. **Cancel** — Stops and changes nothing.

![Silent QuickPick menu showing the 5 Uncommitted Changes Detected choices when switching branches](../media/user-guide/08-dirty-branch-switch-prompt.png)

### Branch Right-Click Actions

Right-click any local or remote branch in the sidebar to access:
* **Checkout / Check Out as Local Tracking Branch…**
* **Rename Branch…** (non-destructive `git branch -m`)
* **Untrack Remote Branch** (detaches upstream tracking)
* **Delete Branch…** (shows a clear irreversible-action warning; blocks deleting the currently checked-out branch or a branch checked out in a linked worktree)
* **Open Local Folder in Explorer** *(local branches only — opens the linked worktree folder if checked out in a worktree, otherwise the repository root)*
* **Merge into Current Branch**, **Rebase Current Branch onto…**, **Reset Current Branch (`--mixed` / `--hard`)**
* **Compare with Current** / **Compare with Other…**

![Branch right-click context menu in the sidebar](../media/user-guide/09-branch-context-menu.png)

---

## 5. Syncing with Remotes (Fetch, Pull, Push & Pull Requests)

> **Fetch vs. Pull vs. Push (Beginner Cheat Sheet):**
> * **Fetch** downloads the latest branch information from the server *without* changing your local code—100% safe to run anytime.
> * **Pull** fetches *and* merges the server's new commits into your current branch.
> * **Push** uploads your local commits to the server so teammates can see them.

### Running Fetch, Pull & Push

**Ways to sync:**
1. **Editor Timeline Toolbar:** Click **Fetch**, **Pull**, or **Push** at the top-left of the Commit Timeline tab.
2. **Sidebar Right-Click:** Right-click the repository row or a local branch under `Repos:` and choose **Fetch**, **Pull**, or **Push**.

### Smart Fetch, Deleted Upstreams & Push Recovery

* **Smart Tracked Fetch:** Repository-level **Fetch** automatically prunes deleted remote branches across tracked remotes, cleanly skips local branches that have no upstream without throwing errors, and reports a concise summary of what was fetched and skipped.
* **Deleted (`[gone]`) Remote Branches:** If a branch's upstream was deleted on the server (for example, after a Pull Request was merged), the branch shows `↓– ↑–` with a deleted-upstream tooltip, and **Pull** is automatically disabled so you never hit a confusing Git error.
* **First-Time Push (Untracked Branch):** Pushing a brand-new local branch automatically offers to publish it to your remote and clearly displays the exact destination URL or local path.
* **Renamed Branch Push Recovery:** If you renamed a local branch whose old upstream name no longer matches, a silent menu asks whether to **Create a New Remote Branch** with the new name or **Push to the Existing Old Remote Branch**.
* **Push & Open PR in Browser / Create Pull Request in Browser:** Supported natively across **GitHub**, **GitHub Enterprise Cloud (`*.ghe.com`)**, **Azure DevOps**, **GitLab**, and **Bitbucket**.
  * After pushing a feature branch, a non-blocking toast also offers a 1-click **Create PR in Browser** button.
  * **Default-Branch Safety Guard:** Both **Create Pull Request in Browser** and **Push and Open PR in Browser** are automatically disabled on your repository's default branch (e.g., `main`/`master`) so you never open a broken `main → main` PR.
* **Open in Browser:** Right-click a repository, branch, or commit to open it directly on your Git host in your web browser.

> **Enterprise Tip (`*.ghe.com` Trusted Domains):** VS Code pre-trusts `https://github.com`, so the first time you open a GitHub Enterprise Cloud (`https://<tenant>.ghe.com`) link, VS Code displays its built-in **Trusted Domains** confirmation dialog. Click **Configure Trusted Domains** and add `https://*.ghe.com` once to open enterprise links silently from then on.

---

## 6. Exploring the Commit Graph, Search & Commit Details

### Navigating the Commit Graph

The **Editor Commit Timeline** displays every commit in a 6-column table (**Refs**, **Graph**, **Message**, **Author**, **Date**, **ID**):
* **Multi-Lane SVG Graph:** Colored rails show where branches diverge and merge chronologically (`--date-order`, so teammates' recent commits on parallel branches are never buried).
* **Smooth Large-Repo Scrolling:** History loads in 500-commit chunks and automatically fetches more as you scroll near the bottom. You can also click the **`Load 500 more commits`** footer button at the bottom of the list anytime.
* **Draggable Columns:** Hover over the border between any two column headers until the resize cursor appears, then drag to resize. **Double-click** any divider to reset it. Your widths are remembered automatically.
* **Ref Visibility Toggles:** Above the table, toggle **Local Branches**, **Remote Branches**, and **Tags** badges on or off—each button shows its live count.

### Searching & Filtering History

Click the **Filter History** search box at the top of the Commit Timeline tab. You can type plain text (to match commit messages) or combine structured tokens:

| Filter Token | Example | What It Finds |
| :--- | :--- | :--- |
| Plain text | `login bug` | Commits whose message contains the text |
| `author:` | `author:"Jane Doe"` | Commits written by a specific author |
| `hash:` | `hash:a1b2c3` | Commits matching a full or partial commit SHA |
| `file:` | `file:src/core/engine.ts` | Commits that modified a matching file path |

![Commit Timeline showing Filter History with structured search tokens and multi-lane SVG commit graph](../media/user-guide/10-commit-graph-and-search.png)

### Inspecting a Commit & Opening Files

Click any commit row in the table to open the **Commit Details** drawer at the bottom of the tab:
* Shows the full commit hash, author, date, message, and an **Open Commit in Browser** button.
* Lists every changed file with its status (`A` Added, `M` Modified, `D` Deleted, `R` Renamed) and inline **`+N -N` / `Binary`** diff stats plus total line counts.
* **View Side-by-Side Diff:** Click anywhere on a file row to open VS Code's side-by-side diff viewer.
* **Open File Directly:** Click the small **Open File** icon immediately to the right of any filename to jump straight into that file in your editor (if the file was deleted in a later commit, it opens a read-only snapshot from that commit).

![Commit Details drawer showing inline +N -N diff stats, inline Open File icon beside filenames, and side-by-side diff](../media/user-guide/11-commit-details-and-diff.png)

---

## 7. Commit Actions (Merge, Rebase, Cherry-Pick, Revert, Reset & Amend)

Right-click any commit row in the Commit Timeline to open the commit context menu.

| Action | Plain-English Meaning | Safety Guard |
| :--- | :--- | :--- |
| **Copy Commit Hash** | Copies the full SHA to your clipboard. | Read-only |
| **New Branch From Here…** | Opens the Create Branch modal starting at this commit. | Non-destructive |
| **Create Tag…** | Attaches a lightweight or annotated tag to this commit. | Non-destructive |
| **Cherry-Pick** | Copies *just* the changes from this single commit onto your current branch. | Disabled on merge commits or commits already on your branch |
| **Cherry-Pick into Worktree…** | Backports this commit directly into another linked worktree (works even for ancestors of your current branch). | Checks if target worktree is dirty first |
| **Revert** / **Revert Merge Commit (Mainline 1)…** | Creates a *new* commit that safely undoes the changes of this commit (safe for shared branches). | Merge commits require confirmation |
| **Amend Last Commit…** *(HEAD commit only)* | Edits the message (or incorporates staged changes) of your most recent commit. | Warns if `HEAD` has already been pushed to a remote |
| **Reset `<branch>` — Keep Changes (`--mixed`)…** | Moves your branch pointer back to this commit, leaving all newer edits safely in your working folder as uncommitted changes. | Requires explicit confirmation; disabled in detached HEAD |
| **Reset `<branch>` — Delete Changes (`--hard`)…** | Moves your branch pointer back and **permanently deletes** all newer commits and uncommitted changes. | Requires explicit confirmation; disabled in detached HEAD |
| **Create Patch…** | Saves this commit as a `.patch` file you can email or share. | Read-only |
| **Compare with Current** / **Compare with Other…** | Opens the Compare References view against this commit. | Read-only |

> **What is "Detached HEAD"?** Normally, Git points `HEAD` (your current position) at a named branch like `main`. If you check out a specific commit hash or tag directly instead of a branch, you are in **Detached HEAD** state—meaning you are inspecting a historical snapshot with no active branch attached. Because there is no branch pointer to move, **Reset** actions are safely disabled until you switch back to a branch (or create a new branch from that commit).

> **Merge vs. Rebase (available on branch menus):**
> * **Merge** combines another branch into yours by creating a new merge commit, preserving exact branch history.
> * **Rebase** replays your branch's commits on top of another branch for a clean, straight-line history. *(Avoid rebasing commits you have already pushed and shared with teammates.)*

![Commit right-click context menu showing Amend, Cherry-Pick, Revert, Reset, Create Tag, Create Patch, and Compare actions](../media/user-guide/12-commit-context-menu.png)

---

## 8. Git Worktrees (Working on Two Branches at Once)

> **What is a Git Worktree?** Normally, a Git repository only lets you have **one** branch checked out at a time. A **worktree** is a second linked folder on your hard drive that shares the same Git history and remotes, allowing you to have `main` checked out in Folder A and `release/1.0` checked out in Folder B **at the exact same time**—no stashing, no re-cloning, and no interrupted builds.

### Creating a Worktree

**Ways to create a worktree:**
1. Right-click your repository under `Repos:` in the sidebar → click **New Worktree…**.
2. Choose **Leave Changes Here & Create Worktree…** when prompted during a dirty branch creation or branch switch.

**Using the Create Worktree Modal:**
1. Choose **Existing branch** or **New branch** (automatically locked when triggered from a dirty branch switch).
2. Enter a **Folder name** and optionally pick a different **Parent folder** using the browse button.
3. Review the live **Destination preview** path.
4. Toggle **Open in new window** if you want VS Code to open the worktree immediately, then click **Create Worktree**.

![In-webview Create Worktree modal showing branch toggle, folder inputs, and live destination preview](../media/user-guide/13-create-worktree-modal.png)

### Managing Existing Worktrees

Whenever a repository has more than one worktree, a collapsible **Worktrees** section automatically appears under that repository in the sidebar (and branches checked out in another worktree show a muted **`WORKTREE`** badge so you know why they cannot be checked out twice).

Right-click any worktree row to:
* **Open Worktree in New Window**
* **Open Local Folder in Explorer**
* **Copy Worktree Path**
* **Remove Worktree…** *(protects the main and currently open worktrees; asks confirmation before force-removing a dirty worktree)*

---

## 9. Git Stashes (Shelving Work-in-Progress Changes)

> **What is a Git Stash?** Think of a stash as a temporary clipboard or shelf inside Git. If you are halfway through a task and need to switch branches urgently without making a half-finished commit, you **stash** your changes away and pop them back later.

### Stashing Your Changes

You can stash in **three ways**:
1. **Stash all or selected files (Repo / Branch):** Right-click the repository or your checked-out branch in the sidebar → click **Stash Changes…**. Choose between:
   * Stashing tracked changes only
   * Stashing tracked + **untracked** (brand-new) files (`-u`)
   * **Selective Multi-File Stashing:** Pick individual checkboxes for only the files you want to shelve (handles brand-new files and renamed files automatically).
2. **Stash a single file from VS Code's File Explorer:** Right-click any file in VS Code's standard **Explorer** sidebar → click **Stash File…**.
3. **Stash the currently open file:** Right-click anywhere inside an open code editor → click **Stash File…** (or run `Git Repo & Branch Explorer: Stash File…` from the Command Palette).

### Inspecting, Applying, Popping & Dropping Stashes

Whenever you have at least one stash, a collapsible **Stashes** section appears under your repository in the left sidebar:
* **Inspect a Stash (Single-Click):** Click any stash to view its changed files and side-by-side diffs directly in the Commit Details drawer—including brand-new untracked files saved with `-u`!
* **Right-Click a Stash:**
  * **Apply Stash** — Restores the changes into your working folder *and keeps* the stash in the list.
  * **Pop Stash** — Restores the changes *and removes* the stash from the list.
  * **Drop Stash…** — Permanently deletes the stash (asks a silent confirmation first).

![Sidebar Worktrees and Stashes sections with stash inspection open in Commit Details](../media/user-guide/14-worktrees-and-stashes.png)

**Command & Menu Additions for this section:**
* **Command:** `Git Repo & Branch Explorer: Stash File…` (`gitRepoAndBranchExplorer.stashFile`)
* **Added to VS Code Menus:** Editor right-click menu (`editor/context`) and File Explorer right-click menu (`explorer/context`).

---

## 10. Git Tags (Marking Releases & Milestones)

> **What is a Git Tag?** Unlike a branch (which moves forward with every new commit), a **tag** is a permanent bookmark pinned to one specific commit—most commonly used for version numbers like `v1.0.0` or `v1.9.2`.

* **Create a Tag:** Right-click any commit in the Commit Timeline → click **Create Tag…**. Enter the tag name and choose either a **Lightweight** tag (just a name) or an **Annotated** tag (includes a release message).
* **Inspect Tags:** Expand the **Tags** section under your repository in the left sidebar.
* **Push or Delete a Tag:** Right-click any tag in the sidebar to **Push Tag to Remote…** (uploads it to your server) or **Delete Tag…** (removes the local tag after a silent confirmation).

---

## 11. File History, Line History & Comparing Versions

Want to see every change ever made to a specific file—or even a single line of code?

### Viewing File History

**Ways to open File History:**
1. **Editor Title Bar (fastest):** Look at the top-right corner of any open file tab and click the **View File History** clock icon.
2. **Code Editor Right-Click:** Right-click anywhere inside an open file → click **View File History**.
3. **File Explorer Right-Click:** Right-click any file in VS Code's standard Explorer sidebar → click **View File History**.
4. **Command Palette:** Run `Git Repo & Branch Explorer: View File History`.

File History follows the file even across **renames** (`git log --follow`), and files with long histories can load additional pages from the bottom of the list. Click **Back to Repo History** on the banner at the top of the timeline when you are done.

### Viewing Line History (Single Line or Highlighted Block)

1. Right-click **any single line** in an open editor (no need to highlight anything!)—or highlight a block of multiple lines first.
2. Click **View Line History** (or run `Git Repo & Branch Explorer: View Line History` from the Command Palette).
3. The Commit Timeline switches to Line History mode, displaying only the commits that touched that exact line or block (`Line 42` or `Lines 42–58`).

### Comparing Any Two Revisions (`OLDER` ↔ `NEWER`)

Inside File History or Line History:
1. Hold **`Ctrl`** (Windows/Linux) or **`Cmd`** (macOS) and click any **two** commits in the list.
2. Unmistakable **`OLDER`** and **`NEWER`** pills appear directly on those two rows.
3. Click the **Compare Selected (`OLDER` ↔ `NEWER`)** button in the top banner to open a side-by-side diff with labeled pane headers (`[OLDER abc12345 • 2026-11-10]` vs. `[NEWER ...]`).

### Right-Click Actions Inside File History

Right-click any commit row while in File History mode to:
* **Compare with Working Tree** — Opens a side-by-side diff between that historical commit and your current file on disk.
* **Open File at This Revision** — Opens a read-only copy of the file exactly as it existed in that commit.

![File History mode showing Ctrl+Click OLDER and NEWER badges and the Compare Selected banner button](../media/user-guide/15-file-line-history-compare.png)

### Quick Revision Stepping

Don't need the full timeline? Step straight to the previous version of your current file:
* **Compare File with Previous Revision:** Click the **diff icon** in the top-right Editor Title Bar, right-click the editor/Explorer file, or run `Git Repo & Branch Explorer: Compare File with Previous Revision`.
* **Open Previous File Revision:** Run `Git Repo & Branch Explorer: Open Previous File Revision` from the Command Palette to open a read-only copy of the previous version.

**Commands & Menu Additions for this section:**
* `Git Repo & Branch Explorer: View File History` (`gitRepoAndBranchExplorer.viewFileHistory`) — *Editor Title Bar, Editor Context Menu, Explorer Context Menu*
* `Git Repo & Branch Explorer: View Line History` (`gitRepoAndBranchExplorer.viewLineHistory`) — *Editor Context Menu*
* `Git Repo & Branch Explorer: Compare File with Previous Revision` (`gitRepoAndBranchExplorer.compareWithPreviousRevision`) — *Editor Title Bar, Editor Context Menu, Explorer Context Menu*
* `Git Repo & Branch Explorer: Open Previous File Revision` (`gitRepoAndBranchExplorer.openPreviousRevision`) — *Command Palette*

---

## 12. Comparing Two Branches or Commits (Local PR Preview)

Before opening a Pull Request—or when reviewing someone else's branch—you can inspect the exact difference between **any two branches or commits** right inside VS Code.

### How to Compare References

1. Right-click any branch, tag, or commit in the sidebar or timeline.
2. Choose **Compare with Current** (compares it against your checked-out branch) or **Compare with Other…** (lets you pick any second branch, tag, or commit).
3. The Commit Timeline switches to **Compare References** mode:
   * The top banner summarizes how many commits ahead/behind and how many files changed.
   * Switch between the **Changed Files** tab (click any file for a `BASE ↔ TARGET` side-by-side diff) and the **Commits** tab.
   * Click **Swap** in the banner to flip the comparison direction instantly.
   * Click **Back to Repo History** when finished.

![Compare References view showing the summary banner, Swap button, and Changed Files / Commits tabs](../media/user-guide/16-compare-references.png)

---

## 13. Patches & Sharing Remote File Links

### Creating & Applying Patches

> **What is a Patch?** A `.patch` file is a plain-text file containing the exact changes and metadata of a commit. It is useful when you want to send a code fix to a teammate over chat/email, move a change across air-gapped networks, or save a quick backup without pushing a branch.

* **Create a Patch:** Right-click any commit in the Commit Timeline → click **Create Patch…** → choose where to save the `.patch` file.
* **Apply a Patch:**
  1. Right-click your repository under `Repos:` in the sidebar → click **Apply Patch…** (or run `Git Repo & Branch Explorer: Apply Patch…` from the Command Palette).
  2. Pick the `.patch` file on disk.
  3. The extension automatically runs a dry-run check (`git apply --check`) first—if the patch conflicts with your current files, it rejects cleanly without leaving half-applied changes behind.

### Copying a Remote File or Line URL

Need to send a teammate a direct web link to line 42 (or lines 42–60) of a file on GitHub, GitHub Enterprise (`*.ghe.com`), Azure DevOps, GitLab, or Bitbucket?

1. Place your cursor on a line—or highlight a range of lines—inside an open file.
2. Right-click inside the editor (or right-click a file in VS Code's Explorer sidebar) and click **Copy Remote File/Line URL** (or run `Git Repo & Branch Explorer: Copy Remote File/Line URL` from the Command Palette).
3. The exact HTTPS permalink with line anchor is copied straight to your clipboard.

**Commands & Menu Additions for this section:**
* `Git Repo & Branch Explorer: Apply Patch…` (`gitRepoAndBranchExplorer.applyPatch`) — *Command Palette & Repo Context Menu*
* `Git Repo & Branch Explorer: Copy Remote File/Line URL` (`gitRepoAndBranchExplorer.copyRemoteFileUrl`) — *Command Palette, Editor Context Menu & Explorer Context Menu*

---

## 14. Git Blame, Annotate Gutter & Symbol Insights

> **What is Git Blame?** Despite the name, "blame" is not about pointing fingers—it answers *"Who last changed this line, when, and what commit explains why?"*

### Subtle Inline Blame & Hover Card

By default, as you move your cursor through any committed file, you will see:
* **Subtle ghost text** at the end of your current line (`Author, 3 days ago • Commit summary`).
* **Bottom-right Status Bar item** showing the same summary.
* **Rich Hover Card:** Hover your mouse over the inline blame text to see the full commit hash, author, exact date, commit message, and 4 one-click actions:
  * **Reveal in Commit Timeline** — Opens the Commit Timeline tab, auto-pages deep into history if needed, highlights the exact commit in the SVG graph, and opens its changed files!
  * **Open File Diff** — Opens the diff for that commit.
  * **Copy Commit Hash**
  * **Open on GitHub** *(supports `github.com` and `*.ghe.com`)*

*(Untracked files and newly initialized zero-commit repos stay completely silent with no error toasts; unsaved edits show `Not Committed Yet`.)*

![Inline Git Blame ghost text and rich hover card with Symbol Insights and Reveal in Commit Timeline link](../media/user-guide/17-inline-blame-and-symbol-insights.png)

### Visual Studio "Annotate" (Full-File Blame Gutter)

Want to see authorship for *every* line in a file at once, with color-coded age heat bars?
* **Right-click anywhere inside an open code file** → click **Toggle File Blame Gutter (Annotate)**, OR run `Git Repo & Branch Explorer: Toggle File Blame Gutter (Annotate)` from the Command Palette.
* A clean, hunk-compressed left gutter appears with 6 age-heat colors (brighter for recent edits, cooler for older code). Run the toggle again to hide it.

![Full-file Annotate blame gutter with age-heat color bars and hunk compression](../media/user-guide/18-annotate-blame-gutter.png)

### Non-Intrusive "Symbol Insights" (Function & Class Authorship)

**Symbol Insights** summarizes authorship across an entire function, method, or class (`3 authors • 7 commits • last modified 2 days ago`) using the existing blame cache with **zero extra Git processes**. Unlike noisy CodeLens tools, it is **hover-only by default** and offers 4 independent modes in Settings:

| Setting | Default | What It Does |
| :--- | :---: | :--- |
| `gitRepoAndBranchExplorer.blame.symbolInsights.enabled` | `true` | Master on/off switch for Symbol Insights |
| `gitRepoAndBranchExplorer.blame.symbolInsights.hover` | `true` | Shows enclosing function/class summary inside the inline blame hover card (invisible unless hovered) |
| `gitRepoAndBranchExplorer.blame.symbolInsights.declarationInline` | `false` | Shows subtle ghost text at the end of function/class declaration lines |
| `gitRepoAndBranchExplorer.blame.symbolInsights.statusBarTooltip` | `false` | Adds the enclosing symbol summary when you hover over the bottom-right Status Bar blame item |
| `gitRepoAndBranchExplorer.blame.symbolInsights.codeLens` | `false` | Opt-in CodeLens lines above functions and classes (cache-only) |

**All Blame Settings & Commands:**
* **Settings:** `blame.enabled` (default `true`), `blame.ignoreWhitespace` (default `false`), `blame.showStatusBar` (default `true`), plus the 5 `blame.symbolInsights.*` settings above.
* **Commands:**
  * `Git Repo & Branch Explorer: Toggle Inline Git Blame` (`gitRepoAndBranchExplorer.toggleInlineBlame`)
  * `Git Repo & Branch Explorer: Toggle File Blame Gutter (Annotate)` (`gitRepoAndBranchExplorer.toggleFileAnnotate`) — *also in Editor Context Menu*

---

## 15. Customizing the Display, Integrations & Tab Behavior

### Sidebar Utility Bar & Display Settings Gear

Look at the top utility bar of the left **Git Repo & Branch Explorer** sidebar:
* **Settings gear icon:** Opens your personal display preferences (saved automatically across restarts):
  * **Hide / Show "Checked Out" Badge**
  * **Hide / Show Folder Branch Counts**
  * **Commit Counters: Switch to `↑ ↓` (Visual Studio) / `↓ ↑` (VS Code)**
* **Open History Timeline icon** *(beside the Settings gear)*: Re-opens or focuses the Commit Timeline tab in the editor area if you closed it.

![Sidebar Utility Bar Settings gear menu showing display toggles](../media/user-guide/19-display-settings-menu.png)

### Git Graph & GitHub Integration

* **Git Graph Interop:** If you also have the **Git Graph** extension installed (`mhutchie.git-graph` or `erancihan.vscode-git-graph`), Git Repo & Branch Explorer automatically detects it so you can launch Git Graph directly from the timeline integrations when desired.
* **GitHub Sign-In:** Uses VS Code's built-in GitHub authentication provider (`vscode.authentication`) when publishing new GitHub repositories or browsing GitHub repos—zero tokens are ever stored on disk or in your settings.

### Pinning vs. Auto-Closing the Commit Timeline Tab

* **Unpinned (default):** When you switch your left sidebar away from Git Repo & Branch Explorer (for example, back to the File Explorer or Search), the Commit Timeline editor tab automatically closes after a quarter second so it doesn't clutter your editor tabs.
* **Pinned:** Click **Pin Tab** at the top-right of the Commit Timeline toolbar to keep the timeline tab open permanently, even when you switch sidebars or restart VS Code.

---

## 16. Complete Reference: Settings, Commands & VS Code Menu Additions

### All Extension Settings (`File → Preferences → Settings` / `Ctrl+,`)

| Setting Key | Type | Default | Description |
| :--- | :--- | :---: | :--- |
| `gitRepoAndBranchExplorer.workspaceRoot` | `string` | `""` | Optional parent folder scanned shallowly to auto-discover Git repositories under `Repos:`. |
| `gitRepoAndBranchExplorer.clone.defaultGitHubEnterpriseUrl` | `string` | `""` | Optional default HTTPS URL for GitHub Enterprise Server / Cloud when cloning (falls back to `github-enterprise.uri`). |
| `gitRepoAndBranchExplorer.blame.enabled` | `boolean` | `true` | Enables subtle end-of-line inline Git blame on the active cursor line. |
| `gitRepoAndBranchExplorer.blame.ignoreWhitespace` | `boolean` | `false` | Passes `-w` to `git blame` so formatting-only whitespace edits are ignored. |
| `gitRepoAndBranchExplorer.blame.showStatusBar` | `boolean` | `true` | Shows the active line's Git blame summary in the bottom-right VS Code Status Bar. |
| `gitRepoAndBranchExplorer.blame.symbolInsights.enabled` | `boolean` | `true` | Master toggle for function/class-level Symbol Insights. |
| `gitRepoAndBranchExplorer.blame.symbolInsights.hover` | `boolean` | `true` | Includes enclosing symbol authorship summary inside the inline blame hover card. |
| `gitRepoAndBranchExplorer.blame.symbolInsights.declarationInline` | `boolean` | `false` | Displays subtle ghost text on function/class declaration lines. |
| `gitRepoAndBranchExplorer.blame.symbolInsights.statusBarTooltip` | `boolean` | `false` | Appends enclosing symbol authorship to the bottom-right Status Bar blame tooltip. |
| `gitRepoAndBranchExplorer.blame.symbolInsights.codeLens` | `boolean` | `false` | Enables opt-in cache-only CodeLens above functions and classes. |

### All Command Palette Commands (`Ctrl+Shift+P` / `Cmd+Shift+P`)

| Command Title | Command ID |
| :--- | :--- |
| `Git Repo & Branch Explorer: Open Repository Window` | `gitRepoAndBranchExplorer.openRepository` |
| `Git Repo & Branch Explorer: Refresh` | `gitRepoAndBranchExplorer.refresh` |
| `Git Repo & Branch Explorer: Initialize Repository…` | `gitRepoAndBranchExplorer.initRepository` |
| `Git Repo & Branch Explorer: Clone Repository…` | `gitRepoAndBranchExplorer.cloneRepository` |
| `Git Repo & Branch Explorer: Toggle Inline Git Blame` | `gitRepoAndBranchExplorer.toggleInlineBlame` |
| `Git Repo & Branch Explorer: Toggle File Blame Gutter (Annotate)` | `gitRepoAndBranchExplorer.toggleFileAnnotate` |
| `Git Repo & Branch Explorer: Stash File…` | `gitRepoAndBranchExplorer.stashFile` |
| `Git Repo & Branch Explorer: View File History` | `gitRepoAndBranchExplorer.viewFileHistory` |
| `Git Repo & Branch Explorer: View Line History` | `gitRepoAndBranchExplorer.viewLineHistory` |
| `Git Repo & Branch Explorer: Compare File with Previous Revision` | `gitRepoAndBranchExplorer.compareWithPreviousRevision` |
| `Git Repo & Branch Explorer: Open Previous File Revision` | `gitRepoAndBranchExplorer.openPreviousRevision` |
| `Git Repo & Branch Explorer: Apply Patch…` | `gitRepoAndBranchExplorer.applyPatch` |
| `Git Repo & Branch Explorer: Copy Remote File/Line URL` | `gitRepoAndBranchExplorer.copyRemoteFileUrl` |

### Additions to VS Code's Standard Menus

| Standard VS Code Location | Items Added by This Extension |
| :--- | :--- |
| **Code Editor Right-Click Menu** (`editor/context`) | `Toggle File Blame Gutter (Annotate)`, `Stash File…`, `View File History`, `View Line History`, `Compare File with Previous Revision`, `Copy Remote File/Line URL` |
| **File Explorer Right-Click Menu** (`explorer/context`, files only) | `Stash File…`, `View File History`, `Compare File with Previous Revision`, `Copy Remote File/Line URL` |
| **Editor Tab Top-Right Title Bar** (`editor/title`) | `View File History` (clock/history icon), `Compare File with Previous Revision` (diff icon) |