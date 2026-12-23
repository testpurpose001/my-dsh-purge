# Installation, upgrade, and troubleshooting

Current version **1.8.23**. For users and for Agents assisting with installation. Supported installer environments: Linux CLI/Web; macOS Desktop; PowerShell 5.1/7 on Windows 11. Full Windows host patching and UI acceptance are recorded separately from installer tests; an installer that passes does not prove every feature works.

## Before installing

- Confirm the user's authorization, read the actual DSH version and application path, and open DSH once first so the profile is initialized.
- Default data directory `~/.dsh`; the old Desktop CLI defaults to profile `desktop`; the new desktop shell that carries its own `@deepseek-ai/dsh` CLI, and CLI/Web, default to `web`. Different directories/profiles must be given explicitly; never auto-select another instance.
- Leave running tasks alone; installation does not stop processes or restart automatically. The user reopens DSH manually after their task finishes.
- Administrator rights or a global Node/pnpm are not required; the Desktop entry point uses that application's Electron runtime and CLI. On permission problems, verify the path first; do not blindly escalate privileges.

<a id="android-profile-access"></a>

### dsh-go phone on-device engine reports EACCES

The on-device phone engine uses the identity Android assigned to the App to read and write the profile. The `root` shown in a proot terminal may be a simulated identity. A real root on the host Android can write files that only it can read, so the install command succeeds but the App cannot read its own `package.json` on the next launch. Use the in-app plugin management, or operate from that App's own terminal. When the phone connects to a computer over SSH, the profile to check is the one on the computer.

When you hit `EACCES`, check the profile named in the error in the **App's own terminal**. The following is a read-only check of the default web profile; when using another profile, change the trailing `web` to its actual name.

```sh
profile="${DSH_HOME:-$HOME/.dsh}/profiles/web"
ls -ldn "$profile" "$profile/package.json" "$profile/node_modules/.bin" "$profile/.plugin-manager"
if [ -r "$profile/package.json" ]; then
  echo 'package.json is readable as the current identity'
else
  echo 'check the paths above, the directory traversal permissions, and the file owner'
fi
```

The numeric UID shown by proot may also be mapped; trust what the App identity actually reads. If the error is `rename`, additionally check whether the parent directories listed in the error allow the App to write and traverse. A missing optional directory alone is not proof of a permission problem. Keep the original path and error code, and avoid recursively changing permissions on the whole App data directory.

<a id="install-addresses"></a>

## The three addresses in the install window

| What you are doing | DSH field | What to enter |
| --- | --- | --- |
| Getting the package | Download this fork's release asset | <https://github.com/testpurpose001/my-dsh-purge/releases/latest> (`dsh-purge-community-1.7.27-offline.tgz` needs no npm access) |
| Installing directly under "Add plugin" | Package name or address | Open the [latest stable release](https://github.com/testpurpose001/my-dsh-purge/releases/latest) and copy the download link of the versioned asset `dsh-purge-community-<version>.tgz` (`<version>` = the version number) from Assets |
| Downloading plugin dependencies (such as `yaml`) | Install source (npm registry) | Usually keep the original value; the public npm source is `https://registry.npmjs.org/`, and users of a private source keep their working configuration |

When you click "Install" on a market card, DSH already knows which plugin to install, so "Package name or address" does not need to be filled in again.

**If the log shows `ERR_PNPM_FETCH_404` with a request path of `github.com/…/yaml`**, pnpm is querying a GitHub repository for an npm dependency. Even when the market card's repository and version are both correct, DSH may still be using the custom source last selected in the install window, or the host configuration's preferred source.

When retrying, open "Plugins → Add plugin", paste the TGZ download link from the table above into "Package name or address", expand "Install source", choose "official npm source" or a working private npm source, then submit. If it still fails, keep the host, path, and status code of the first failed request for diagnosis, with credentials redacted. If the Git repository or the TGZ itself fails to download, check the network for the corresponding address.

## After an upgrade the panel reports application: failed and a missing module export

When upgrading from an older release to 1.7.27, if the log shows `failed to import` and reports `resolveWithinRoots` or `manualApplyProfileError` as missing, check the installation state and the runtime state separately. `installed=true` and `enabled=true` in the plugin list only mean that the package is registered and selected. Even when a new process can import every entry point, the running host may still hold the old modules.

1. Wait for the installation command to finish and keep the first error. If the installer reports a download, verification or write failure, resolve that error first.
2. Save your work once the install completes. Exit the corresponding Desktop completely, or stop that Web instance, and then start it once with the same profile. Refreshing the web page alone does not restart the background service.
3. Check the host log of this start and confirm that no duplicate import error appears and that the Purge panel opens and reads status. No re-apply, profile deletion or dependency-directory cleanup is needed.
4. If the new process still fails, keep the host version, the plugin version before and after the upgrade, the install entry point, and the first import error with its file location. Redact personal directories, and do not submit keys or complete configuration.

## Manually selecting the plugin source directory

After downloading the Source code ZIP from GitHub or cloning, enter the directory that contains both the plugin's `package.json` and `package-lock.json`. In that directory, run the following two commands with Node.js and npm, and only point DSH at this directory once both succeed. The outer extraction directory of a downloaded ZIP may contain another same-named subdirectory.

```sh
npm ci --omit=dev --ignore-scripts
node --input-type=module -e "await import('./lib/index.js'); console.log('plugin entry loaded')"
```

The source archive does not include runtime dependencies. If an error names a missing `yaml`, first verify the working directory and npm's exit status. For other module or syntax errors, keep the original error. When adding a release TGZ through the official CLI, the package manager resolves dependencies.

## Web upgrade and rollback for a pnpm source workspace

When starting from a workspace, first verify the running process's entry point, `DSH_HOME`, and profile. The workspace package name should be `@deepseek-ai/dsh`; read the `bin.dsh` declared in its `package.json`. A link that resolves to `apps/cli` is a normal layout. The revised version uses that package's entry point for upgrading and rolling back.

If an older version shows "cannot locate the CLI of the current DSH instance" in the panel, you can first run the official CLI **from the same workspace** to add a new verified-SHA256 release archive to the current profile. For example, for the rc.2 layout in the report, run `node ./apps/cli/lib/bin.js plugin --profile web add ./dsh-purge-community.tgz` in the workspace root. The precondition is that this file is a verified local release archive and that the current terminal's DSH_HOME matches the running service; for other layouts, substitute the actual bin and profile. Wait for the user to reopen the service manually, then accept the panel upgrade and rollback.

## New desktop layout and update mirror (1.6.75)

On Windows both `DSH Desktop.exe` and the older `DeepSeek Harness.exe` are candidates; the CLI identity inside the package still needs verification. The new layout reads the entry point from `bin` in `@deepseek-ai/dsh/package.json` and reuses the same installation's `harness-node-entry.mjs`, packaged pnpm, and lock-restoring launcher. Do not install a global pnpm or pick another DSH copy just to work around "pnpm not found". When several candidates coexist, name one explicitly with `-DshExe`. Always name a custom profile with `-Profile` / `--profile`; stop when initialization is missing rather than moving user data to guess a match.

`sealed_host: true` means a host was recognized inside `app.asar`, not that a writable unpacked directory already exists. Diagnostics no longer treat it as "no host", and no longer hand a virtual archive path to direct file writes. When an existing unpacked directory is damaged, continue to report the missing path or the read failure.

The plugin's "Update channel" can store an optional HTTPS mirror prefix, such as `https://gh-proxy.org/`. The mirror covers release queries, raw metadata, and archive transport; the GitHub Token is not sent to the mirror, including redirects the mirror initiates. A proxy and a mirror can be used together; they affect plugin update requests only and do not change the system or the model proxy. After explicitly clearing the mirror it is disabled; when an old configuration does not declare this field, `PURGE_GH_MIRROR` remains supported.

**A mirror is not a verification source**: installation still has to obtain release digests through GitHub's official API, reading the official SHA256SUMS for old releases when necessary. GitHub can be reached through the existing update proxy. When official verification is unreachable, stop; do not accept a mirror's self-reported digest, and do not disable TLS or SHA256. The first-install script's download path is separate from the plugin's update channel: do not claim that a not-yet-installed plugin can read its update settings.

## First, distinguish the official entry point from the community installer

- **Official DSH method**: the install confirmation dialog in the plugin UI, or `dsh plugin --profile <actual name> add <package source>`. It manages profile dependencies and bundles; third-party markets provide catalogs, and the host still performs the install action.
- **Purge community installer**: this repository's `scripts/install.sh` / `scripts/install.ps1` and the bootstrap. On top of the official CLI it adds release download/SHA256, persistent archives, snapshots, old-package migration, and failure recovery. It is not a DeepSeek official script.
- Either is fine for a first install; if `dsh-purge` or a split panel was previously installed, use the community installer to migrate and avoid duplicate entry points. Do not uninstall first, and do not install a same-named npm package.

Official sources: [CLI and bundle](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/user/develop/basic/publish.zh.md), [plugin market](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/user/guide/plugin-market.zh.md).

## Copyable commands and preconditions

The [README's installation chapter](../README.md#installation) gives the macOS, Windows, and Linux commands starting from the download, plus the official CLI command for a fixed release TGZ. They do not require cloning this repository. Do not paste in-repository relative-path commands to a user who has no source directory.

macOS requires `/Applications/DeepSeek Harness.app` by default. For a custom install location use `DSH_APP` (pointing at the `.app`), and for a custom data directory use `DSH_HOME`; pass the same `--profile=actual name` to both invocations. Windows supports `-DshExe` (full path of the actual exe), `-DshHome`, `-Profile`, and `-Version`. When the path is not unique, stop and specify it explicitly; never guess another copy. The macOS installer reads XML or binary plists through the system `plutil` and requires `CFBundleExecutable` to be a valid file name inside the bundle; a missing, damaged, escaping, or symbolic-link path is an error, and it does not fall back to a guessed executable. A renamed application can be selected explicitly with `DSH_APP`. Application identity is based on the DSH host package and CLI files, not on the window name or on the mere presence of `app.asar`. This is layout verification; it is not signature or publisher authentication.

`--dry-run` / `-DryRun` checks the profile, locates the CLI, downloads the release archive, and verifies SHA256; it **does not run pnpm, migrate, roll back, or perform a full startup verification**. Remove that flag to install for real. By default the latest stable Release is read; to pin this installation, give both invocations the same published version number (shell argument `--version=`, PowerShell argument `-Version`). The entry script and bootstrap still come from this repository's master, so the version argument should not be read as pinning every downloaded script.

After a real install, check the exit code, the returned version, `backup_id`, the target profile's dependencies/bundle, and the package entry point; an existing process that keeps running the old code does not mean the install failed. Leave the process alone, and let the user reopen it manually when convenient, then check the running version.

### Linux CLI / Web

Verified on CachyOS x86_64 with DSH 0.2.1-rc.2. Inside the repository run `sh scripts/install.sh --dry-run`, verify the source and SHA256, then remove `--dry-run` to install. By default it uses `node` / `dsh` from PATH and the `web` profile; you can set `DSH_NODE`, `PURGE_DSH_CLI`, `DSH_HOME`, and `--profile=name`, and an existing Linux Electron desktop program can set `DSH_APP` explicitly, which changes the default profile to `desktop` accordingly.

To install unpublished code from this branch, package it first, then use `--archive=/absolute/path/package.tgz --sha256=expected digest`. Local packages are also verified for package name, version, and repository identity; dependency installation still needs the network or a cache. For the full command see the [README's Linux install entry](../README.md#linux--cli--web).

When the system npm directory is not writable, the installer keeps the original installation, copies the complete host into the user directory, and only creates or switches `~/.local/bin/dsh` after the plugin migration succeeds. If migration fails, the original entry point is kept; the inactive copy is reused for retries. If the entry point is modified concurrently, stop and do not overwrite the user's command. Exit the old service, start it with that entry point, and only then apply patches; refreshing the web page does not switch entry points. An unrelated existing launcher is not overwritten, a dry run does not copy the host, and `/usr` permissions are not modified. After updating the system DSH, explicitly select the new system CLI and re-run the installer to establish a new copy.

## Installer promises and boundaries

1. Downloads only from this repository's stable GitHub Releases, with restrictions on redirect origins, download size, and wait time.
2. SHA256 matches only the downloaded version archive; it does not require the manifest's stable alias to have been downloaded too. Duplicate entries or a checksum mismatch stop the run.
3. A real install checks file paths before unpacking, verifies package name/version/repository, and then calls the release-package migrator. dry-run ends after SHA256 verification and does not execute these install stages.
4. The migrator creates a snapshot first and stores the package in a persistent directory before handing it to the DSH CLI, so a later resolution does not point at a cleaned-up temporary file.
5. Existing prompts, rules, and other plugin configuration are not rewritten; Purge's dependency version and enablement entry point are updated, and the profile lockfile is maintained by the DSH package manager.
6. A non-zero exit code is a failure; temporary downloads are cleaned up and persistent snapshots are kept. It does not apply automatically and does not restart DSH.
7. On Windows it verifies and repairs the desktop CLI's runtime path after unpacking, and removes old links that are verified to point at the same installation. macOS and Linux keep using relative links. Other targets or an incomplete real directory report a conflict. For user-copy/launcher behavior when a Linux system host is read-only, see the previous section. Do not promise that the installer "never writes to the host directory": it is **not entirely free of host-directory writes**.
8. SHA256 corresponds to the Release TGZ; the entry script and bootstrap are downloaded over this repository's HTTPS master and carry no independent signature guarantee.

## Issue #7: mirror missing a version

Log signature: `ERR_PNPM_MINIMUM_RELEASE_AGE_VIOLATION`, with the only failing item being `@dsh-ops/bash-win32-x64@<version>`, and the reason explicitly `version not present in registry manifest`.

During investigation, the official npm source had 0.2.1 while npmmirror metadata lacked that version. This state changes, so a missing mirror version must not be assumed permanently; the installer re-checks the official metadata in real time each time it hits this error.

The recovery scope is narrow: read the current profile's effective source; only when that scope or the default source is explicitly `https://registry.npmmirror.com/`, and the official response's package name, version, publish time, SHA512, and tarball origin are all complete, add `--config.@dsh-ops:registry=https://registry.npmjs.org/` to this one CLI call and retry once. Other dependencies keep the original source; no `.npmrc` is written. pnpm still applies its own publish-time, integrity, and trust policies, so an official package being present does not mean installation is necessarily allowed.

Private/unknown sources are never fallen back from; a genuine "published too recently" or integrity/trust error is never fallen back from; if the official query fails or the retry fails, stop and do not keep guessing.

For a market-JSON first install, DSH's package manager runs first, before the plugin is loaded, so the in-plugin fix cannot be used. You can choose the official npm source in the DSH install dialog and retry, or use this version's standalone installer. Simply switching the tarball can still fail at the host's dependency verification stage. Do not claim that we modified the official DSH installer.

`HEAD https://github.com/... UND_ERR_DESTROYED` is a GitHub network problem. Keep the complete redacted log to distinguish errors; switching npm sources does not guarantee a fix for GitHub connectivity.

## Startup warning: Cannot find package 'dsh-purge'

The host or the panel reports:

```
dsh: warning: 1 entry did not activate
dsh-purge (dsh-purge): failed to import
Error [ERR_MODULE_NOT_FOUND]: Cannot find package 'dsh-purge' imported from <profile>
```

This error means the current profile cannot resolve some entry reference; **the error text alone does not establish a duplicate configuration**. If a historical standalone-package example from an archived upstream README was copied verbatim, it may have left a manual entry pointing at the old package name; a missing dependency, a broken link, a wrongly selected profile, or a bundle that is not enabled can also cause an import failure.

Troubleshoot in the following order, and do not uninstall and reinstall or mass-delete by name prefix:

1. Confirm the DSH, home, and profile of the process that reported the error, and the bundles actually enabled. Check that profile's dependencies, the actual package's `package.json`, and the link target exist. The community package name is `dsh-purge-community`; if the historical dependency alias `dsh-purge` actually resolves to the community package, that is supported too, and it **must not be deleted on the strength of the alias alone**.
2. Before changing anything, back up that profile's `cordis.patch.yml`, `package.json`, and existing lockfile. Keep the complete error, entry ID, and resolution path for cross-checking, and redact before sharing logs.
3. Only when you have confirmed that the bundle already provides the corresponding entry point and that the profile manually inserted the same entry point should you migrate this one duplicate item. Merge all of the original item's **`config` (including prompts, unknown fields, and explicit false/empty strings)** into the profile configuration override with the same ID; when a same-named field conflicts, let the user decide which value to keep rather than overriding with a default. If the original item has entry fields whose meaning cannot be confirmed, keep and report them first; do not discard them on your own.
4. Once you have verified that the configuration was preserved, remove only the one insertion item confirmed to be a duplicate. A single `insert` container may hold other plugins and must be kept; remove the empty container only when it has become empty. `dsh-purge-redteam*` and similar are legitimate bundle entry points and **must not be deleted by prefix**, and do not directly modify the bundle source files inside an installed package.
5. If an entry point exists only in the bundle, you can add a configuration override in the profile under the same `id`, without adding `insert` or `name`. The following is only a structural example; a real migration must use the user's original complete configuration and must not be overwritten by copying the example values:

```yaml
- id: dsh-purge
  config:
    autoUpdateOnStart: false
```

6. After verifying the final effective entry points, dependency resolution, and preserved configuration, let the user choose when to fully exit and reopen DSH; do not restart automatically. If it still fails, distinguish dependency, link, profile, or service faults from the complete exception; **do not conclude that more duplicate entries exist and keep deleting**. When in doubt, stop the migration and keep the backup and the on-site state.

The installer still refuses to migrate manual entry points it cannot safely judge, and keeps the configuration; this document adds no automatic config-deletion logic. For a more detailed explanation of configuration merging see [maintenance notes](maintenance-issue-53.md).

## Failure, backup, and rollback

- Record the failing stage, DSH/plugin version, profile, download source, and backup_id; hide user names, private addresses, and tokens.
- A download/verification failure has not yet run the migration, so there should be no install changes. A migration failure keeps the snapshot; do not delete the backup first.
- `purge-community backup` backs up explicitly; `purge-community rollback <id>` verifies the snapshot and then rolls back the plugin code and entry points, preserving current user content. The original lockfile is kept in the snapshot for cross-checking, without blindly overwriting other plugins' newer dependencies.
- If a failure leaves the plugin unable to start, you can use a verified release package's `bin/community.js rollback <id>` together with an explicit current CLI/home/profile. See the [maintenance documentation](MAINTENANCE.md).
- Generic "fix" actions are forbidden: deleting all lockfiles, emptying the global cache, disabling minimumReleaseAge/trust/integrity, switching sources globally, restarting automatically, or automatically re-applying host patches.

<a id="cli-rollback"></a>
## CLI rollback and locating the command

A rollback restores an existing plugin version from a snapshot; it is not an uninstall. An empty snapshot taken before the first install has no Purge package to restore, and the CLI reports that error explicitly; it must not be described as "one click back to the not-installed state". Only upgrade/migration snapshots of an existing version are used to restore the old version.

When the panel is available, prefer the backup in "Purge → Status → local backups", and confirm that the record corresponds to this install. When the panel is unavailable, use the following methods to run the CLI installed in the current profile. `purge-community` is a bin inside the profile and is not guaranteed to be on the global PATH; **do not `npm install -g` to supply the command**.

CLI/Web (macOS, Linux; an existing Node ≥18 and that instance's `dsh` command; red-team tools additionally need ≥22.5):

```sh
export DSH_HOME="${DSH_HOME:-$HOME/.dsh}"
export DSH_PROFILE="${DSH_PROFILE:-web}"
export PURGE_DSH_CLI="$(command -v dsh)"
node "$DSH_HOME/profiles/$DSH_PROFILE/node_modules/dsh-purge-community/bin/community.js" status
```

`status` returns the `backups` array in the maintenance state. After choosing an `id` that actually exists, replace the trailing `status` in the same command with `rollback "actual backup ID"`; do not use the example or another instance's ID. After rolling back, verify the version and bundle, and keep user configuration added after the rollback; an old process still needs the user to reopen it manually.

macOS Desktop (the examples below are for an installation whose executable is still named `DeepSeek Harness`; for a custom application path change `DSH_APP` first, and a renamed executable must use the name verified in that application's plist, never a guess at another installation):

```sh
export DSH_APP="${DSH_APP:-/Applications/DeepSeek Harness.app}"
export DSH_HOME="${DSH_HOME:-$HOME/.dsh}"
export DSH_PROFILE="${DSH_PROFILE:-desktop}"
ELECTRON_RUN_AS_NODE=1 "$DSH_APP/Contents/MacOS/DeepSeek Harness" "$DSH_HOME/profiles/$DSH_PROFILE/node_modules/dsh-purge-community/bin/community.js" status
```

After choosing that instance's backup, replace the trailing `status` with `rollback "actual backup ID"`. This runs the maintenance command in Electron's Node mode and does not open or restart the DSH window. If the original installation is damaged, first download and verify the release package as described in the README, unpack it into a retained recovery directory, and then replace the plugin script path above with the `bin/community.js` from that directory; do not point at another home.

Windows Desktop: first determine the exe from the installer's error message or the actual install location; below you only need to fill in the real path on the first line. This uses an explicit process wait, because `$LASTEXITCODE` after `& exe` cannot be used to decide whether a GUI-subsystem program has finished.

```powershell
$DshExe = Read-Host 'full path to the current DSH exe (quotes not needed)'
if (-not (Test-Path -LiteralPath $DshExe -PathType Leaf)) { throw 'the DSH exe does not exist' }
$env:DSH_HOME = if ($env:DSH_HOME) { $env:DSH_HOME } else { Join-Path $env:USERPROFILE '.dsh' }
$env:DSH_PROFILE = if ($env:DSH_PROFILE) { $env:DSH_PROFILE } else { 'desktop' }
$PurgeCli = Join-Path $env:DSH_HOME "profiles\$env:DSH_PROFILE\node_modules\dsh-purge-community\bin\community.js"
if (-not (Test-Path -LiteralPath $PurgeCli)) { throw 'community CLI not found in the current profile; use a verified recovery package as described' }
$PurgeLog = Join-Path $env:TEMP ('purge-status-' + [guid]::NewGuid().ToString('N'))
$PreviousElectronMode = $env:ELECTRON_RUN_AS_NODE
try {
    $env:ELECTRON_RUN_AS_NODE = '1'
    $p = Start-Process -FilePath $DshExe -ArgumentList @(('"' + $PurgeCli + '"'), 'status') -Wait -PassThru -NoNewWindow -RedirectStandardOutput "$PurgeLog.out" -RedirectStandardError "$PurgeLog.err"
    Get-Content -LiteralPath "$PurgeLog.out", "$PurgeLog.err" -Encoding UTF8
    if ($p.ExitCode -ne 0) { throw "maintenance command failed: $($p.ExitCode)" }
} finally { $env:ELECTRON_RUN_AS_NODE = $PreviousElectronMode }
```

Choose the backup ID from the output; change `'status'` in `-ArgumentList` to `'rollback', 'actual backup ID'` and run the same block. Accept only this instance's backup ID from the output; do not copy the example. When the CLI is damaged, use the verified recovery package's `bin/community.js`, still with the current instance's exe, home, and profile. Do not restart on the user's behalf.

## Development acceptance

`node --test test/install-registry.test.mjs test/bootstrap-install.test.mjs` covers normal installs, precise-error retries, private sources, mixed errors, missing official metadata, network failures, the SHA256 stable alias, temporary paths, and subprocesses. `test/install-windows.ps1` verifies entry arguments, paths, exit status, and environment restoration on Windows PowerShell 5.1 and PowerShell 7. CI runs the installer tests on Linux/macOS/Windows. Migration/rollback against a real isolated DSH profile is recorded separately; none of these tests replace full Windows DSH UI/host-patch acceptance.

## Windows historical real-runtime regression

The official Desktop is a GUI-subsystem exe, so a PowerShell call operator is not enough to prove the install finished. The installer waits for the process through Start-Process and only deletes the temporary script after reading the real exit code and UTF-8 output. CI adds a delayed-read GUI-subsystem test for the bootstrap to prevent false success and MODULE_NOT_FOUND from recurring. A production install does not need a .NET compiler; the GUI test program is compiled only by development/CI.

A historical version was verified on real Windows 11 Pro (build 26300) using a validly signed official Desktop 0.2.1-rc.2 runtime, an independent application copy, DSH_HOME, and user-data-dir, covering download verification, installation, snapshots, rollback, and settings preservation, with PowerShell 5.1/7 regressions passing. That evidence does not mean sign-in, the full UI, or every host patch has been accepted. See the [1.6.10 record](releases/1.6.10.md).

1.6.14 fixed the loss of the macOS CLI executable bit and added the read-only host-status. For this version's test scope see the [1.6.14 acceptance record](releases/1.6.14.md); do not describe the historical Windows desktop acceptance as a complete UI acceptance re-run for this version.

## 1.6.29: rollback and network

Panel rollback installs from the archive and verifies that a new process loads it, and on failure restores the dependency graph from before that round. The update proxy affects plugin requests only and does not modify the system; the token is sent only to the GitHub API. Environment variables must be inherited by the actual host process. A damaged link from an older version can be recovered through an independent entry point using a verified new release package; do not delete user settings or the global cache. For limits and empirical methods see [maintenance notes](maintenance-issues-34-35.md).

## 1.6.39: slow-network updates and audit ownership

The archive budget uses `PURGE_DOWNLOAD_TIMEOUT_MS` (default 180000, range 30000–900000); the optional `PURGE_GH_MIRROR` transports community TGZs only, and stops when official digests are unavailable. A container root home must specify the serving UID/GID explicitly; do not widen permissions or change the global proxy. For complete steps, variables, and test boundaries see [maintenance notes](maintenance-issues-44-47.md). No automatic restart.

## #52: download failures and fallback channels

The new standalone installer reports `[download] stage=archive host=github.com transport=fetch attempt=1/3 code=…`. At most two fetches and one system curl; source, certificate, and SHA256 requirements are not relaxed by this. First re-download the entry script and run dry-run; keeping the failing stage and error code is enough, and do not paste proxy passwords, complete environment variables, or signed download URLs. See [download diagnostics](maintenance-issue-52.md) for details.

## 1.6.41: verifying update state

Check the running version and the current profile's on-disk version separately; an old pendingVersion does not represent the current installation. An unknown version or a read failure keeps warning, and a failed install is not masked by a successful check. When an old version is stuck, install the new version manually first, and have the user exit and reopen once; do not delete settings, change the update toggle, or restart automatically. See [state migration and test notes](maintenance-update-state.md) for details.

<a id="isolated-acceptance"></a>
## Isolated acceptance for the install command (2026-10-23)

PR #78's candidate package added five real CLI lifecycle acceptances: official first install, community bootstrapper first install, original-version migration, community-version upgrade, and old-alias upgrade; each one further tests rollback, upgrading again, failure recovery, and preservation of the user's later modifications. For how to run them, the candidate package digest, and what is not covered see the [PR #78 install integrity record](pr78-runtime-integrity.md). These results do not replace market UI, cold-cache download, or host feature acceptance, and they do not remove that PR's unresolved target-identification problem.

Maintainers use `scripts/check-install-instructions-runtime.mjs` to verify this document's install protocol. It requires an explicit test runtime, the same copy's official CLI, an old-version archive, a verified release archive, and a test root directory; it does not accept a production application as the macOS test runtime.

```sh
node scripts/check-install-instructions-runtime.mjs "$TEST_RUNTIME" "$TEST_DSH_CLI" "$LEGACY_TGZ" "$RELEASE_TGZ" "$TEST_FIXTURE_ROOT"
```

This is a **development acceptance command**; the variables must be real paths to test resources, not a user install command. Windows uses an independent Desktop copy, and the root directory needs a `.purge-install-test-fixture` marker; the test does not start a desktop window. On macOS first create a command-line copy with `node scripts/prepare-install-cli-fixture.mjs "/test source/Contents"`, then use the path it outputs. The source should be an already prepared test host; do not unpack the production application.

macOS does not copy the top-level `Info.plist`, does not create a `.app` path, and does not launch through Finder, `open`, or LaunchServices; it applies separately identified local development signing only to the newly created test executable, and does not modify the production application or system security policy. The acceptance script uses the operating system sandbox to forbid writes to `/Applications`, the default `.dsh`, and DSH's Application Support and log directories, and all install subprocesses inherit that restriction. Do not fall back to running the user's DSH with a "read-only production runtime" option. If the test is blocked by the system, stop and inspect the test copy; do not remove the production application's quarantine attributes, re-sign the production application, or ask the user to reinstall.

The actual acceptance run: macOS / Windows 11, Electron 44.7.0, DSH CLI 0.2.1-rc.2, community version 1.6.47, old package 1.1.71. The two platforms covered official-CLI first install, dry-run and real install of the downloaded community installer, old-package migration, snapshot listing, and rollback, cross-checking package versions, bundles, and configuration content before and after migration, and verifying that rollback preserves user configuration added after installation. Each scenario used a newly created `DSH_HOME` and a `web` profile that the CLI could initialize; this verifies the CLI/runtime shipped with the Desktop and the installer paths, and **does not mean this round tested desktop sign-in, the market click-through flow, or host patch features**. A real user's Desktop profile still uses `desktop`; do not copy the acceptance profile.

### Application-targeting boundaries (PR #78)

Once a target explicitly given by `DSH_APP` / `DSH_EXE` fails verification, it stops and does not automatically switch to another application. The maintenance code does not walk mounted volumes, the working directory, or the parent directories of arbitrary arguments; supply the real path for a custom installation. When auto-discovery is explicitly requested, it may still query known default locations and system registrations, but multiple valid targets require the user to choose.

An architecture-specific runtime is selected from the executing process's `process.arch`, with no cross-architecture guessing. On Windows, the CLI of an unpacked installation reads `resources/runtime` inside the same installation, or its architecture subdirectory, directly. Relative links on other platforms point directly at a valid architecture subdirectory. An existing real directory, or a link pointing at another valid directory, is kept; a conflict is reported explicitly and is not overwritten automatically. For the empirical scope and reproduction steps see the [PR #78 acceptance record](pr78-runtime-integrity.md).

### Windows in-place upgrade (#413)

**Migrate first, then upgrade DSH.** On an unpacked desktop that still has an older Purge installed, first update to a version that includes [PR #416](https://github.com/kingcharleslzy-ai/dsh-purge/pull/416), click "Apply" once, and confirm that the status page shows no old link or migration error before exiting completely as prompted. Updating only the plugin files does not guarantee that the old link is removed. Check this before overwriting an installation manually with the official installer as well.

An old absolute directory junction still points at the new directory after the installer moves the old one. On managed Windows x64, the official signed installer upgraded from 0.2.2-rc.5 to 0.3.0-rc.1 in place: in the group that kept the old junction the new runtime came out empty, while the migrated group and the group without a junction both kept 6200 files and the pnpm entry point. That comparison used the installer's update parameters and did not operate the in-app update UI.

[#280](https://github.com/kingcharleslzy-ai/dsh-purge/issues/280) and [#345](https://github.com/kingcharleslzy-ai/dsh-purge/issues/345) additionally verified 0.2.1-rc.2 → 0.2.2-rc.5. An absolute junction created by an older Purge can make the new pnpm appear and then be cleaned up, even when that junction only remains in a timestamped backup directory. The checked directories include `app.dshpurge-prev-<millisecond timestamp>` and `app.dshpurge-failed-<millisecond timestamp>`. Migration only removes old junctions that can be verified to point at this installation's runtime, and keeps the backup directories and the remaining files. After the installer returns, the Node and pnpm entry points are checked again.

If an empty directory has already appeared, open "Purge → Status" on a supported Windows x64 release to confirm that the runtime has been repaired, and only then click "Apply". If the plugin cannot even be installed, check the old junctions first and then restore with the official signed installer for the same version and architecture. The user cache may still belong to the previous release; do not link it into the installation directory.

**Exit DSH completely and restart it before starting a desktop update (#418).** If the old installer's handoff module was loaded during this run, the process keeps using the old code even after a hot plugin update.

**Check the links inside the runtime before upgrading, too.** Even without an `app/runtime` junction, `runtime/primary-runtime`, `dependencies/node` or `dependencies/pnpm` in the old installation directory may point at the user cache. Before handing over to the official Windows updater, Purge checks the runtime trees in the installation directory, the unpacked directory and its backups, `app.asar.unpacked`, and the `app.dshpurge-next*` staging directories. The last two kinds are only inspected; their junctions are not removed automatically. When an internal link, an unknown target or a read failure is found, the site is preserved and the handoff is blocked. Record the reported path and version, confirm the link target, and never delete recursively or overwrite the installation. Running the installer manually does not go through this check.

When pnpm is missing, the handoff removes those old junctions only if every junction to remove points at a verified empty directory inside this installation (`resources/runtime` or its current architecture subdirectory). If it fails midway, check the remaining paths as prompted, resolve the sharing or permission problem, and retry; junctions that were already removed do not need to be recreated. This step does not rewrite the CLI or rebuild the cache. When no update is available, first confirm that the old junctions were safely removed, and then restore the runtime with the official signed installer for the corresponding version and architecture.

### A floating download address in an old profile blocks other plugins (#164)

The symptom is that when installing another plugin, the address pnpm reports is Purge's `releases/latest/download`. Disabling the plugin on its page changes only the load state; the profile dependency still takes part in resolution.

After obtaining a release package containing this fix and verifying SHA256 as described above, use the `bin/community.js migrate <verified local tgz path>` extracted from that package to migrate the original profile. Keep the original DSH_HOME and DSH_PROFILE. The migrator replaces this project's recognized old floating address with a machine-local persistent archive, and plugins already disabled stay disabled. A failed migration restores the original manifest; on error, keep the reported error for diagnosis.

### Windows official desktop update handoff (main branch)

After DSH confirms that an official desktop update was installed, the community version looks for the handoff helper in the desktop and web profiles, accepting both package names `dsh-purge-community` and `dsh-purge`. A normal single-file update first compares the SHA512 provided by the official updater, the target version, and DeepSeek's Authenticode publisher, waits for the desktop to exit normally, and then runs the installer. The whole process does not automatically rewrite the updated host.

Release TGZ archives must include the `lib/official-installer.exe` generated by the Windows build job and a matching SHA256 manifest. The helper verifies the signature and waits for installation to finish using the .NET Framework and system commands from Windows PowerShell 5.1; it does not load PowerShell script files and does not change the execution policy.

Only an unbuilt Git worktree or source ZIP that retains the `lib/official-installer.source` marker may use the original script helper when the manifest digest is `null` and there is no EXE; under `Restricted` it may be unable to hand over. `npm pack` excludes that marker. For a manual release, first run `node scripts/build-official-installer.mjs` on Windows, then run `npm pack --ignore-scripts` and `node scripts/smoke.mjs --release` to verify the final TGZ. The ordinary development smoke allows unbuilt packages and cannot replace release verification.

If the manifest or the helper is missing, a digest does not match, or Windows application control blocks execution, the handoff stops. Check the release package's integrity and your security software records, verify the old links against the [in-place upgrade notes](#windows-in-place-upgrade-413) when needed, and then update with the matching official signed installer or another administrator-approved method.

If the version is unchanged after updating, look at the last record in `<DSH_HOME>/logs/official-installer/update-*/result.jsonl`. `waiting-for-exit` means the helper is still waiting for the original desktop process to exit, `failed` records the failure reason, and `installed` means the installer returned success and the target EXE's FileVersion also matches expectations. Split-package and privilege-requiring installs are handled directly by the official DSH updater; check the official installer logs.

### Workspace and session permissions

A new session inherits the host's and the user's chosen permissions. DSH's file fence, subprocess sandbox, and the approval checks related to widening permissions are kept by default. Permission override patches chosen explicitly earlier are still decided by `tuning.extraPatches`.

After upgrading, click "Apply", then exit normally and open DSH manually. Migration uses the `.dshpurge.bak` beside the host file as its baseline, replays the old patches and compares the current content, and retracts only permission changes it can prove belong to the plugin. Other verified patches and the user profile are kept; permission choices already saved in historical sessions are not rewritten. When you hit a truncated backup, a link, or a change that cannot be attributed, look at the path and error in the patch detail, and keep the files and backups for comparison.

Permission acceptance must check file tools and command subprocesses together. DSH's "workspace write" also allows the additional writable directories explicitly named by the host and the platform temporary directory; to verify an out-of-bounds case, use a location outside those directories.
