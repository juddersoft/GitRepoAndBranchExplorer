<#
.SYNOPSIS
Generates a disposable, realistic multi-repository Git sandbox ("MonolithSandbox")
for testing and demonstrating Git Repo & Branch Explorer..DESCRIPTION
Creates:
- monolith-app (~1,300 commits from 2022–2026, 80 docs pages, 130 nested remote branches,
5 local branches covering synced / diverged / ahead / untracked / [gone] upstreams,
3 tags, a linked worktree, tracked + untracked (-u) stashes, a renamed file, and a
multi-author TypeScript file for Blame / Symbol Insights / Line History).
- monolith-wt-release (linked worktree checked out on release/2026.1).
- companion-lib (secondary repository for multi-repo switching).
- Local bare remotes (monolith-origin.git and companion-origin.git).
- MonolithSandbox.code-workspace (opens both repos as top-level workspace folders)..PARAMETER SandboxRoot
Destination folder for the sandbox. Defaults to "$env:TEMP\MonolithSandbox"..PARAMETER Force
Deletes any existing folder at SandboxRoot before regenerating..EXAMPLE
.\scripts\create-monolith-sandbox.ps1
.\scripts\create-monolith-sandbox.ps1 -SandboxRoot "C:\Temp\MonolithSandbox" -Force
#>
[CmdletBinding()]
param(
[string]$SandboxRoot = (Join-Path$env:TEMP "MonolithSandbox"),
[switch]$Force
)Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"--- Helpers -----------------------------------------------------------------function Assert-GitAvailable {
if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
throw "Git is not installed or not on PATH."
}
}function Invoke-Git {
param(
[Parameter(Mandatory)][string]$RepoDir,
[Parameter(Mandatory)][string[]]$Args,
[hashtable]$Env = @{}
)
$saved = @{}
foreach ($k in $Env.Keys) {$saved[$k] = [Environment]::GetEnvironmentVariable($k, "Process")
[Environment]::SetEnvironmentVariable($k, $Env[$k], "Process")
}
try {
$output = & git -C$RepoDir @Args 2>&1
if ($LASTEXITCODE -ne 0) {
throw "git $($Args -join ' ') failed in$RepoDirn$($output -join "n")"
}
return $output
} finally {
foreach ($k in$Env.Keys) {
[Environment]::SetEnvironmentVariable($k, $saved[$k], "Process")
}
}
}function New-Commit {
param(
[Parameter(Mandatory)][string]$RepoDir,
[Parameter(Mandatory)][string]$Message,
[Parameter(Mandatory)][string]$AuthorName,
[Parameter(Mandatory)][string]$AuthorEmail,
[Parameter(Mandatory)][string]$IsoDate
)
Invoke-Git -RepoDir $RepoDir -Args @("add", "-A") | Out-Null
Invoke-Git -RepoDir $RepoDir -Args @("commit", "-q", "-m", $Message) -Env @{
GIT_AUTHOR_NAME     = $AuthorName
GIT_AUTHOR_EMAIL    = $AuthorEmail
GIT_COMMITTER_NAME  = $AuthorName
GIT_COMMITTER_EMAIL = $AuthorEmail
GIT_AUTHOR_DATE     = $IsoDate
GIT_COMMITTER_DATE  = $IsoDate
} | Out-Null
}function Write-Utf8NoBom {
param(
[Parameter(Mandatory)][string]$Path,
[Parameter(Mandatory)][string]$Content
)
$dir = Split-Path -Parent$Path
if ($dir -and -not (Test-Path$dir)) {
New-Item -ItemType Directory -Path $dir -Force | Out-Null
}
$lfContent =$Content -replace "rn", "`n"
[System.IO.File]::WriteAllText($Path, $lfContent, [System.Text.UTF8Encoding]::new($false))
}function Append-FastImportData {
param(
[System.Text.StringBuilder]$Builder,
[string]$Text
)
$lf = $Text -replace "rn", "n" $bytes = [System.Text.Encoding]::UTF8.GetByteCount($lf) [void]$Builder.Append("data $bytesn$lf`n")
}--- Setup -------------------------------------------------------------------Assert-GitAvailableif (Test-Path $SandboxRoot) {
if ($Force) {
Write-Host "Removing existing sandbox at $SandboxRoot ..." -ForegroundColor Yellow
Remove-Item -LiteralPath $SandboxRoot -Recurse -Force
} else {
throw "Destination '$SandboxRoot' already exists. Re-run with -Force to overwrite."
}
}New-Item -ItemType Directory -Path $SandboxRoot -Force | Out-Null$monolithOrigin  = Join-Path$SandboxRoot "monolith-origin.git"
$monolithApp     = Join-Path$SandboxRoot "monolith-app"
$monolithWt      = Join-Path$SandboxRoot "monolith-wt-release"
$companionOrigin = Join-Path$SandboxRoot "companion-origin.git"
$companionLib    = Join-Path$SandboxRoot "companion-lib"$authors = @(
@{ Name = "Alice Chen";  Email = "alice.chen@example.com"  },
@{ Name = "Bob Patel";   Email = "bob.patel@example.com"   },
@{ Name = "Clara Diaz";  Email = "clara.diaz@example.com"  },
@{ Name = "David Kim";   Email = "david.kim@example.com"   },
@{ Name = "Eva Novak";   Email = "eva.novak@example.com"   }
)--- 1. Build monolith-app via fast-import (~1,280 commits + 80 docs + 130 branches) ---Write-Host "Creating monolith-app with ~1,300 commits and 130 nested remote branches..." -ForegroundColor CyanNew-Item -ItemType Directory -Path $monolithOrigin,$monolithApp -Force | Out-Null
Invoke-Git -RepoDir $monolithOrigin -Args @("init", "--bare", "-q", "-b", "main") | Out-Null
Invoke-Git -RepoDir $monolithApp    -Args @("init", "-q", "-b", "main") | Out-Null
Invoke-Git -RepoDir $monolithApp    -Args @("config", "user.name", "Demo User") | Out-Null
Invoke-Git -RepoDir $monolithApp    -Args @("config", "user.email", "demo.user@example.com") | Out-Null
Invoke-Git -RepoDir $monolithApp    -Args @("remote", "add", "origin", $monolithOrigin) | Out-Null$sb = [System.Text.StringBuilder]::new(4 * 1024 * 1024)$baseEpoch = [DateTimeOffset]::Parse("2022-01-10T09:00:00Z").ToUnixTimeSeconds()
$totalBulkCommits = 1280$stepSeconds = 115000  # ~1.33 days per commit => spans 2022 through late 2026$mark = 0
$lastMainMark = 0$featureBranchMarks = [System.Collections.Generic.List[int]]::new()for ($i = 1; $i -le$totalBulkCommits; $i++) {$mark++
$ts =$baseEpoch + ($i * $stepSeconds)
$author =$authors[$i %$authors.Count][void]$sb.Append("commit refs/heads/main`n")
[void]$sb.Append("mark :$mark`n")
[void]$sb.Append("author $($author.Name) <$($author.Email)>$ts +0000`n")
[void]$sb.Append("committer $($author.Name) <$($author.Email)> $ts +0000`n")

if ($i -eq 1) {
    Append-FastImportData $sb "Initial commit: bootstrap monolith-app workspace"
    [void]$sb.Append("M 100644 inline README.md`n")
    Append-FastImportData $sb "# Monolith App`n`nSynthetic enterprise sandbox repository for Git Repo & Branch Explorer.`n"
    [void]$sb.Append("M 100644 inline src/core/config.ts`n")
    Append-FastImportData $sb "export interface AppConfig {`n  readonly timeoutMs: number;`n  readonly retries: number;`n  readonly region: string;`n}`n`nexport const defaultConfig: AppConfig = {`n  timeoutMs: 5000,`n  retries: 3,`n  region: 'uk-west',`n};`n"
} elseif ($i -le 81) {
    $docNum = ($i - 1).ToString("00")
    Append-FastImportData $sb "docs: add architecture guide page $docNum"
    [void]$sb.Append("from :$lastMainMark`n")
    [void]$sb.Append("M 100644 inline docs/page-$docNum.md`n")
    Append-FastImportData $sb "# Architecture Guide — Section $docNum`n`nDocumented subsystem specification #$docNum for monolith-app.`n"
} else {
    $moduleIdx = ($i % 12) + 1
    $verb = @("feat", "fix", "refactor", "perf", "chore")[$i % 5]
    Append-FastImportData $sb "${verb}(mod-$moduleIdx): update pipeline stage #$i"
    [void]$sb.Append("from :$lastMainMark`n")
    [void]$sb.Append("M 100644 inline src/modules/module-$moduleIdx.ts`n")
    Append-FastImportData $sb "export const module${moduleIdx}Revision = $i;`nexport function runStage$moduleIdx(input: number): number {`n  return input + $i;`n}`n"
}

$lastMainMark = $mark
if ($i -gt 900 -and ($i % 3 -eq 0)) {
    $featureBranchMarks.Add($mark)
}
}Create 130 nested remote branches pointing to varied recent commits$remoteBranchNames = [System.Collections.Generic.List[string]]::new()
$teams = @("core", "platform", "payments", "ui", "search")
$areas = @("api", "auth", "cache", "metrics", "worker")
$idx = 0foreach ($team in $teams) {
foreach ($area in $areas) {
for ($n = 1; $n -le 5; $n++) {
$idx++
$prefix = if ($n % 3 -eq 0) { "bugfix" } else { "feature" }
$branchName = "$prefix/$team/$area-task-$($n.ToString('00'))"
$remoteBranchNames.Add($branchName)
$targetMark = $featureBranchMarks[$idx % $featureBranchMarks.Count]
[void]$sb.Append("reset refs/heads/$branchNamenfrom :$targetMarkn") } } } # Add 5 release archive branches to hit 130 total for ($r = 1; $r -le 5; $r++) { $branchName = "release/archive/2025-$($r.ToString('00'))" $remoteBranchNames.Add($branchName) $targetMark = $featureBranchMarks[($idx + $r) % $featureBranchMarks.Count] [void]$sb.Append("reset refs/heads/$branchNamenfrom :$targetMarkn")
}$importFile = Join-Path $SandboxRoot "monolith-import.fi"
[System.IO.File]::WriteAllBytes($importFile, [System.Text.UTF8Encoding]::new($false).GetBytes($sb.ToString()))cmd /c "git -C "$monolithApp" fast-import --quiet < "$importFile""
if ($LASTEXITCODE -ne 0) {
throw "git fast-import failed."
}
Remove-Item -LiteralPath $importFile -ForceInvoke-Git -RepoDir $monolithApp -Args @("checkout", "-q", "main") | Out-Null--- 2. Add Realistic Multi-Author Code & Renamed File History on main -------Write-Host "Adding multi-author engine.ts, renamed router.ts, tags, branches, worktree & stashes..." -ForegroundColor CyanRenamed file: legacy-router.ts -> router.tsWrite-Utf8NoBom (Join-Path $monolithApp "src/core/legacy-router.ts") @"
export interface RouteEntry {
path: string;
handler: string;
}export function resolveLegacyRoute(path: string, routes: RouteEntry[]): RouteEntry | undefined {
return routes.find((r) => r.path === path);
}
"@
New-Commit -RepoDir $monolithApp -Message "feat(router): add initial legacy route table" `
-AuthorName "Alice Chen" -AuthorEmail "alice.chen@example.com" -IsoDate "2026-10-12T10:00:00Z"Write-Utf8NoBom (Join-Path $monolithApp "src/core/legacy-router.ts") @"
export interface RouteEntry {
path: string;
handler: string;
requiresAuth?: boolean;
}export function resolveLegacyRoute(path: string, routes: RouteEntry[]): RouteEntry | undefined {
const normalized = path.trim().toLowerCase();
return routes.find((r) => r.path.toLowerCase() === normalized);
}
"@
New-Commit -RepoDir $monolithApp -Message "fix(router): normalize route casing before lookup" `
-AuthorName "Bob Patel" -AuthorEmail "bob.patel@example.com" -IsoDate "2026-10-20T14:30:00Z"Invoke-Git -RepoDir $monolithApp -Args @("mv", "src/core/legacy-router.ts", "src/core/router.ts") | Out-Null
New-Commit -RepoDir $monolithApp -Message "refactor(router): rename legacy-router.ts to router.ts" `
-AuthorName "Clara Diaz" -AuthorEmail "clara.diaz@example.com" -IsoDate "2026-11-01T11:15:00Z"Write-Utf8NoBom (Join-Path $monolithApp "src/core/router.ts") @"
export interface RouteEntry {
path: string;
handler: string;
requiresAuth?: boolean;
priority?: number;
}export function resolveRoute(path: string, routes: RouteEntry[]): RouteEntry | undefined {
const normalized = path.trim().toLowerCase();
return routes
.filter((r) => r.path.toLowerCase() === normalized)
.sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0))[0];
}
"@
New-Commit -RepoDir $monolithApp -Message "feat(router): support route priority ordering" `
-AuthorName "David Kim" -AuthorEmail "david.kim@example.com" -IsoDate "2026-11-12T16:45:00Z"Multi-author src/core/engine.ts (for Blame, Symbol Insights, Annotate, Line & File History)Write-Utf8NoBom (Join-Path $monolithApp "src/core/engine.ts") @"
import { defaultConfig, type AppConfig } from './config';export interface RouteMetric {
latencyMs: number;
errorRate: number;
}export class ExecutionEngine {
private readonly config: AppConfig;constructor(config: AppConfig = defaultConfig) {
this.config = config;
}public computeRouteWeight(metric: RouteMetric): number {
const baseScore = Math.max(1, 1000 - metric.latencyMs);
return Math.round(baseScore);
}public evaluateHealthCheck(errorRate: number): 'healthy' | 'degraded' {
return errorRate < 0.05 ? 'healthy' : 'degraded';
}
}
"@
New-Commit -RepoDir $monolithApp -Message "feat(engine): introduce ExecutionEngine core scoring" `
-AuthorName "Alice Chen" -AuthorEmail "alice.chen@example.com" -IsoDate "2026-10-15T09:20:00Z"Write-Utf8NoBom (Join-Path $monolithApp "src/core/engine.ts") @"
import { defaultConfig, type AppConfig } from './config';export interface RouteMetric {
latencyMs: number;
errorRate: number;
saturation?: number;
}export class ExecutionEngine {
private readonly config: AppConfig;constructor(config: AppConfig = defaultConfig) {
this.config = config;
}public computeRouteWeight(metric: RouteMetric): number {
const baseScore = Math.max(1, 1000 - metric.latencyMs);
const errorPenalty = Math.min(0.9, metric.errorRate * 4);
return Math.round(baseScore * (1 - errorPenalty));
}public evaluateHealthCheck(errorRate: number): 'healthy' | 'degraded' | 'critical' {
if (errorRate >= 0.25) {
return 'critical';
}
return errorRate < 0.05 ? 'healthy' : 'degraded';
}
}
"@
New-Commit -RepoDir $monolithApp -Message "fix(engine): penalize high error rates in route weight" `
-AuthorName "Bob Patel" -AuthorEmail "bob.patel@example.com" -IsoDate "2026-11-02T13:10:00Z"Write-Utf8NoBom (Join-Path $monolithApp "src/core/engine.ts") @"
import { defaultConfig, type AppConfig } from './config';export interface RouteMetric {
latencyMs: number;
errorRate: number;
saturation?: number;
}export class ExecutionEngine {
private readonly config: AppConfig;constructor(config: AppConfig = defaultConfig) {
this.config = config;
}public computeRouteWeight(metric: RouteMetric): number {
const baseScore = Math.max(1, 1000 - metric.latencyMs);
const errorPenalty = Math.min(0.9, metric.errorRate * 4);
const saturationPenalty = (metric.saturation ?? 0) * 0.25;
const weighted = baseScore * (1 - errorPenalty) * (1 - saturationPenalty);
return Math.max(1, Math.round(weighted));
}public evaluateHealthCheck(errorRate: number): 'healthy' | 'degraded' | 'critical' {
if (errorRate >= 0.25) {
return 'critical';
}
return errorRate < 0.05 ? 'healthy' : 'degraded';
}public getTimeoutBudget(): number {
return this.config.timeoutMs * Math.max(1, this.config.retries);
}
}
"@
New-Commit -RepoDir $monolithApp -Message "perf(engine): incorporate saturation factor and timeout budget" `
-AuthorName "Clara Diaz" -AuthorEmail "clara.diaz@example.com" -IsoDate "2026-11-18T15:40:00Z"Write-Utf8NoBom (Join-Path $monolithApp "src/core/engine.ts") @"
import { defaultConfig, type AppConfig } from './config';export interface RouteMetric {
latencyMs: number;
errorRate: number;
saturation?: number;
}export class ExecutionEngine {
private readonly config: AppConfig;constructor(config: AppConfig = defaultConfig) {
this.config = config;
}public computeRouteWeight(metric: RouteMetric): number {
const clampedLatency = Math.max(0, metric.latencyMs);
const baseScore = Math.max(1, 1000 - clampedLatency);
const errorPenalty = Math.min(0.9, metric.errorRate * 4);
const saturationPenalty = Math.min(0.5, (metric.saturation ?? 0) * 0.25);
const weighted = baseScore * (1 - errorPenalty) * (1 - saturationPenalty);
return Math.max(1, Math.round(weighted));
}public evaluateHealthCheck(errorRate: number): 'healthy' | 'degraded' | 'critical' {
if (errorRate >= 0.25) {
return 'critical';
}
return errorRate < 0.05 ? 'healthy' : 'degraded';
}public getTimeoutBudget(): number {
return this.config.timeoutMs * Math.max(1, this.config.retries);
}
}
"@
New-Commit -RepoDir $monolithApp -Message "fix(engine): clamp negative latency and cap saturation penalty" `
-AuthorName "Eva Novak" -AuthorEmail "eva.novak@example.com" -IsoDate "2026-11-28T11:05:00Z"TagsInvoke-Git -RepoDir $monolithApp -Args @("tag", "v1.0.0", "HEAD~50") | Out-Null
Invoke-Git -RepoDir $monolithApp -Args @("tag", "-a", "v2.0.0", "-m", "Release v2.0.0", "HEAD~2") -Env @{
GIT_COMMITTER_NAME  = "Alice Chen"
GIT_COMMITTER_EMAIL = "alice.chen@example.com"
GIT_COMMITTER_DATE  = "2026-11-20T10:00:00Z"
} | Out-Null
Invoke-Git -RepoDir $monolithApp -Args @("tag", "-a", "v2.1.0-rc.1", "-m", "Release Candidate 2.1.0-rc.1", "HEAD") -Env @{
GIT_COMMITTER_NAME  = "Clara Diaz"
GIT_COMMITTER_EMAIL = "clara.diaz@example.com"
GIT_COMMITTER_DATE  = "2026-11-29T10:00:00Z"
} | Out-NullPush main, tags, and all 130 nested branches to origin, then prune the 130 local copiesInvoke-Git -RepoDir $monolithApp -Args @("push", "-q", "-u", "origin", "--all") | Out-Null
Invoke-Git -RepoDir $monolithApp -Args @("push", "-q", "origin", "--tags") | Out-Null
Invoke-Git -RepoDir $monolithApp -Args @("remote", "set-head", "origin", "main") | Out-Null$deleteRefsFile = Join-Path $SandboxRoot "delete-refs.txt"
$deleteLines = $remoteBranchNames | ForEach-Object { "delete refs/heads/$_" }
Write-Utf8NoBom $deleteRefsFile ($deleteLines -join "n") cmd /c "git -C "$monolithApp" update-ref --stdin < "$deleteRefsFile`""
Remove-Item -LiteralPath $deleteRefsFile -Force--- 3. Set Up the 5 Local Branch States & Linked Worktree -------------------(a) release/2026.1 -> linked worktree monolith-wt-releaseInvoke-Git -RepoDir $monolithApp -Args @("branch", "release/2026.1", "main") | Out-Null
Invoke-Git -RepoDir $monolithApp -Args @("push", "-q", "-u", "origin", "release/2026.1") | Out-Null
Invoke-Git -RepoDir $monolithApp -Args @("worktree", "add", "-q", $monolithWt, "release/2026.1") | Out-Null(b) feature/ui/dashboard-refresh -> AHEAD of origin (down 0, up 2)Invoke-Git -RepoDir $monolithApp -Args @("checkout", "-q", "-b", "feature/ui/dashboard-refresh", "main") | Out-Null
Invoke-Git -RepoDir $monolithApp -Args @("push", "-q", "-u", "origin", "feature/ui/dashboard-refresh") | Out-Null
Write-Utf8NoBom (Join-Path $monolithApp "src/ui/dashboard.ts") "export const dashboardTheme = 'compact';n" New-Commit -RepoDir $monolithApp -Message "feat(ui): scaffold compact dashboard layout" 
-AuthorName "David Kim" -AuthorEmail "david.kim@example.com" -IsoDate "2026-12-01T09:00:00Z"
Write-Utf8NoBom (Join-Path $monolithApp "src/ui/dashboard.ts") "export const dashboardTheme = 'compact';nexport const refreshIntervalMs = 5000;n"
New-Commit -RepoDir $monolithApp -Message "feat(ui): add live refresh interval setting" `
-AuthorName "David Kim" -AuthorEmail "david.kim@example.com" -IsoDate "2026-12-01T11:30:00Z"(c) feature/local-experiment -> UNTRACKED (no upstream)Invoke-Git -RepoDir $monolithApp -Args @("checkout", "-q", "-b", "feature/local-experiment", "main") | Out-Null
Write-Utf8NoBom (Join-Path $monolithApp "src/experimental/spike.ts") "export const experimentFlag = true;n" New-Commit -RepoDir $monolithApp -Message "wip(experiment): prototype local scoring cache" 
-AuthorName "Alice Chen" -AuthorEmail "alice.chen@example.com" -IsoDate "2026-12-01T14:00:00Z"(d) bugfix/old-merged-fix -> [gone] upstreamInvoke-Git -RepoDir $monolithApp -Args @("checkout", "-q", "-b", "bugfix/old-merged-fix", "main") | Out-Null
Invoke-Git -RepoDir $monolithApp -Args @("push", "-q", "-u", "origin", "bugfix/old-merged-fix") | Out-Null
Invoke-Git -RepoDir $monolithApp -Args @("push", "-q", "origin", "--delete", "bugfix/old-merged-fix") | Out-Null
Invoke-Git -RepoDir $monolithApp -Args @("fetch", "-q", "--prune", "origin") | Out-Null(e) develop -> DIVERGED from origin/develop (down 2, up 2), checked out at the endInvoke-Git -RepoDir $monolithApp -Args @("checkout", "-q", "-b", "develop", "main") | Out-Null
Invoke-Git -RepoDir $monolithApp -Args @("push", "-q", "-u", "origin", "develop") | Out-NullPush 2 commits to origin/develop from a temporary commit chain, then reset develop back and add 2 local commitsWrite-Utf8NoBom (Join-Path $monolithApp "src/core/telemetry.ts") "export const telemetryEnabled = false;n" New-Commit -RepoDir $monolithApp -Message "chore(core): add opt-out telemetry stub" 
-AuthorName "Bob Patel" -AuthorEmail "bob.patel@example.com" -IsoDate "2026-12-01T16:00:00Z"
Write-Utf8NoBom (Join-Path $monolithApp "src/core/telemetry.ts") "export const telemetryEnabled = false;nexport const sampleRate = 0;n"
New-Commit -RepoDir $monolithApp -Message "chore(core): set default sampleRate to zero" `
-AuthorName "Bob Patel" -AuthorEmail "bob.patel@example.com" -IsoDate "2026-12-01T17:00:00Z"
Invoke-Git -RepoDir $monolithApp -Args @("push", "-q", "origin", "develop") | Out-NullInvoke-Git -RepoDir $monolithApp -Args @("reset", "-q", "--hard", "HEAD~2") | Out-Null
Write-Utf8NoBom (Join-Path $monolithApp "src/core/cache.ts") "export const maxCacheEntries = 64;n" New-Commit -RepoDir $monolithApp -Message "feat(cache): introduce bounded LRU cache limit" 
-AuthorName "Clara Diaz" -AuthorEmail "clara.diaz@example.com" -IsoDate "2026-12-02T09:15:00Z"
Write-Utf8NoBom (Join-Path $monolithApp "src/core/cache.ts") "export const maxCacheEntries = 128;nexport const ttlMs = 30000;n"
New-Commit -RepoDir $monolithApp -Message "perf(cache): raise cache capacity and add TTL" `
-AuthorName "Eva Novak" -AuthorEmail "eva.novak@example.com" -IsoDate "2026-12-02T10:45:00Z"--- 4. Create Two Stashes (1 tracked-only, 1 with untracked -u file) --------Stash 1 (tracked)Write-Utf8NoBom (Join-Path $monolithApp "src/core/config.ts") @"
export interface AppConfig {
readonly timeoutMs: number;
readonly retries: number;
readonly region: string;
}export const defaultConfig: AppConfig = {
timeoutMs: 8000,
retries: 5,
region: 'uk-west',
};
"@
Invoke-Git -RepoDir $monolithApp -Args @("stash", "push", "-q", "-m", "WIP: bump default timeout and retry count") | Out-NullStash 0 (untracked -u + tracked edit)Write-Utf8NoBom (Join-Path $monolithApp "src/experimental/draft-metrics.ts") @"
export interface DraftMetric {
name: string;
valueMs: number;
}export function formatMetric(m: DraftMetric): string {
return ${m.name}:${m.valueMs}ms;
}
"@
Write-Utf8NoBom (Join-Path $monolithApp "src/core/cache.ts") "export const maxCacheEntries = 256;nexport const ttlMs = 60000;n"
Invoke-Git -RepoDir $monolithApp -Args @("stash", "push", "-q", "-u", "-m", "WIP: draft metrics helper (includes untracked file)") | Out-Null--- 5. Create Secondary Repository: companion-lib ---------------------------Write-Host "Creating companion-lib secondary repository..." -ForegroundColor CyanNew-Item -ItemType Directory -Path $companionOrigin, $companionLib -Force | Out-Null
Invoke-Git -RepoDir $companionOrigin -Args @("init", "--bare", "-q", "-b", "main") | Out-Null
Invoke-Git -RepoDir $companionLib    -Args @("init", "-q", "-b", "main") | Out-Null
Invoke-Git -RepoDir $companionLib    -Args @("config", "user.name", "Demo User") | Out-Null
Invoke-Git -RepoDir $companionLib    -Args @("config", "user.email", "demo.user@example.com") | Out-Null
Invoke-Git -RepoDir $companionLib    -Args @("remote", "add", "origin", $companionOrigin) | Out-NullWrite-Utf8NoBom (Join-Path $companionLib "README.md") "# Companion LibnnShared utility library for multi-repository workspace demos.n" New-Commit -RepoDir $companionLib -Message "Initial commit: scaffold companion-lib" 
-AuthorName "Alice Chen" -AuthorEmail "alice.chen@example.com" -IsoDate "2026-10-01T10:00:00Z"for ($c = 1; $c -le 8; $c++) {
$author = $authors[$c % $authors.Count]
Write-Utf8NoBom (Join-Path $companionLib "src/utils.ts") "export const version = '1.0.$c';nexport function clamp(n: number, min: number, max: number): number {n  return Math.min(max, Math.max(min, n));n}n"
$day = (10 + $c).ToString("00")
New-Commit -RepoDir $companionLib -Message "feat(utils): refine helper utilities iteration $c" `
-AuthorName $author.Name -AuthorEmail $author.Email -IsoDate "2026-11-${day}T12:00:00Z"
}Invoke-Git -RepoDir $companionLib -Args @("tag", "-a", "v1.0.0", "-m", "Companion Lib v1.0.0") -Env @{
GIT_COMMITTER_NAME  = "Alice Chen"
GIT_COMMITTER_EMAIL = "alice.chen@example.com"
GIT_COMMITTER_DATE  = "2026-11-20T12:00:00Z"
} | Out-Null
Invoke-Git -RepoDir $companionLib -Args @("push", "-q", "-u", "origin", "main", "--tags") | Out-Null
Invoke-Git -RepoDir $companionLib -Args @("remote", "set-head", "origin", "main") | Out-NullInvoke-Git -RepoDir $companionLib -Args @("checkout", "-q", "-b", "feature/shared-types", "main") | Out-Null
Write-Utf8NoBom (Join-Path $companionLib "src/types.ts") "export type CorrelationId = string;n" New-Commit -RepoDir $companionLib -Message "feat(types): export CorrelationId type alias" 
-AuthorName "Bob Patel" -AuthorEmail "bob.patel@example.com" -IsoDate "2026-12-01T15:00:00Z"
Invoke-Git -RepoDir $companionLib -Args @("checkout", "-q", "main") | Out-Null--- 6. Generate Multi-Root VS Code Workspace File ---------------------------$workspaceFile = Join-Path$SandboxRoot "MonolithSandbox.code-workspace"
Write-Utf8NoBom $workspaceFile @"
{
"folders": [
{
"name": "monolith-app",
"path": "monolith-app"
},
{
"name": "companion-lib",
"path": "companion-lib"
}
],
"settings": {}
}
"@--- Summary -----------------------------------------------------------------Write-Host ""
Write-Host "MonolithSandbox created successfully at: $SandboxRoot" -ForegroundColor Green
Write-Host "  - monolith-app       (checked out on 'develop', diverged from origin/develop)"
Write-Host "  - monolith-wt-release (linked worktree on 'release/2026.1')"
Write-Host "  - companion-lib      (checked out on 'main')"
Write-Host "  - Workspace file:    $workspaceFile"
Write-Host ""
Write-Host "Open in VS Code with:" -ForegroundColor Cyan
Write-Host "  code "$workspaceFile""