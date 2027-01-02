# Maintenance, migration, and recovery

Current version **1.9.18**. Package name `dsh-purge-community`, sourced only from this repository's official GitHub Releases; the internal Cordis ID `dsh-purge`, HTTP `/dsh-purge`, CLI `purge-community` and the live `dsh-purge` section names stay unchanged. This page explains the update/market channel and release boundaries; installation, first apply and rollback are in [INSTALLATION.md](INSTALLATION.md).

## Release version numbers

A new official release uses `major.minor.patch`, with no leading zeros on any of the three numbers. For example, both `1.7.1` and `1.7.11` are valid.

This project limits a new patch number to 0–99. After reaching `.99`, the next release starts a new minor line and the patch number returns to zero. This convention applies only to new releases; the already-published `1.6.100` and `1.6.101` keep their original versions, tags, and historical identities.

## GitHub Release body

The release process uses `docs/releases/<version>.md`. The first line is `# <version>`, followed by a few bullet points describing the changes users can see, the actions needed when upgrading, and the limitations that remain. Detailed diagnostics, test records, and past updates are referenced by link. The whole body is capped at 8 KiB, and `npm run check:docs` verifies this on commit and on release. The repository root's `release-notes.md` is used to consult the accumulated history.

## Compatibility and operating boundaries

The verified host targets follow the [compatibility matrix](compatibility.md), including Desktop 0.3.0-rc.5 stable and the 0.4.0-alpha.1 preview. Later 0.3 releases enter the layout probe only after the component names, paired versions and real implementation all check out, and writes stop when the evidence does not match. Other versions are marked unverified, and a component version mismatch is only reported. A compatibility status is not a guarantee that "all patches took effect"; check item by item with selfcheck/diagnose. That the installer supports a Windows entry point does not mean full Windows patch/UI acceptance has been done.

Installing/updating, applying host patches, and restarting are independent actions. Back up before installing, and back up before applying host patches too; do not apply or restart automatically just because installation succeeded. Update checking and automatic installation are configured separately: checking is on by default and installation off, and existing preferences are kept.

## Snapshots

Path `$DSH_HOME/dsh-purge-community/backups/<id>/manifest.json`, with an integrity manifest containing SHA256, the original profile, and Purge bundles; large file content is deduplicated by address under `objects/`. By default it keeps the most recent 5 snapshots, 1 per day for 7 days, capped at 200MB, and the snapshot for the current operation is protected. A maintenance lock prevents concurrency; if an abnormal exit leaves a stale lock, first confirm that no maintenance process exists, and do not blindly delete the lock.

It contains the installed Purge package, the profile's package.json/cordis.patch.yml/pnpm-lock.yaml, Purge state, prompt-inject.md, and rules. It does not additionally scan separate credentials, sessions, or Qwen galleries/models. A profile may itself contain private connection information: **do not publish an entire backup**.

## Failure recovery

A download/verification failure has not entered migration; once migration begins, a snapshot is taken first and then the install proceeds. The install package is copied into a persistent pkgs directory so that a file: dependency cannot point at a temporary download. A failure returns a backup ID; the original package.json is restored only when no other dependency changed concurrently, and no claim is made that the whole node_modules/lockfile rolled back atomically. Verify the actual state before going through rollback.

Rollback first verifies the snapshot and backs up the current state, installs the snapshot code with the current instance's DSH CLI, restores only Purge's enablement entry point, and keeps the present prompts, rules, and other plugin configuration. If user content is to be brought back, select it file by file from the snapshot manually; do not overwrite the profile wholesale. The installer's original lockfile from the failure is available for cross-checking, and must not overwrite another plugin's newer changes.

```sh
purge-community backup
purge-community rollback <backup-id>
# When the installed plugin cannot load, use a separately verified release-package CLI:
# set PURGE_DSH_CLI / DSH_HOME / DSH_PROFILE first, then run
node package/bin/community.js rollback <backup-id>
```

Stop when the profile does not exist, or when several exist and none was chosen explicitly. Web/Headless uses only the current service CLI; see [instance locating](WEB-MAINTENANCE.md). Do not scan and accidentally operate on other desktop installations.

## Mirror and updates

The standalone migrator performs one scoped official-source retry only for issue #7's explicit public-package-missing-version error. Incomplete official metadata, private/unknown sources, and genuine publish-time/integrity/trust failures all stop. Install failure logs keep the original error: do not clear the lock, empty the global cache, disable verification, or switch sources globally. A DSH market install runs before the plugin loads, so you need to choose the official source or use the standalone entry point instead.

## Release constraints

Synchronize the current version across package.json, release-notes, README.md, README.zh-CN.md, the English guide, AGENTS.md, and the maintenance and installation documents. `npm run check:docs` checks that the Chinese copy is consistent and that key installation boundaries are present. CI runs the functional/packaging regressions and installer tests on three operating systems, with the Windows entry point tested on both PowerShell 5.1/7; after passing, it tags the release with the tgz, stable alias, and SHA256. The market index follows official releases. Real host acceptance and simulated tests are reported separately; do not write an unknown platform as verified.

## Windows archive swap state and offline recovery (issue #10)

1.6.26 no longer swaps archives by periodically exiting in the background or killing the desktop shell. After the user clicks "Apply", the helper waits for every DSH process with the same install path to exit, saves a single backup of the original archive, verifies SHA256, and then stops; the user opens it themselves. Other running installations are unaffected. If the official replacement archive arrives while waiting, it reports an error and keeps the new archive, and the new version must be applied again.

Diagnostics live in `resources/app.asar.purge-handoff.json` and `.json.log`. `starting` is not ready, `waiting_for_quit` is not complete, and an on-disk patch count is not what the current process has loaded. When the helper never confirms readiness, ends early, or times out, the host keeps running. Do not declare a fix merely because you deleted a pending marker, and do not disable antivirus software, adjust permissions globally, or modify host crash prompts to hide errors.

For startup errors also look at `.json.broker.log`, `.json.launch.log`, `.json.launch.log.error`. On real hardware Electron's detached PowerShell was found to exit 0 without executing the script, so a short broker is used to start the standalone helper. A successful broker does not mean a successful handshake; the status file is the final authority. Maintenance regressions must provide a real Electron and verify that the helper is still alive after the launching process exits, until the archive swap completes.

When the helper never finishes: first keep the logs, exit DSH completely from the system tray, and confirm in Task Manager that no process of **that install path** remains. Only when this "Apply" has already succeeded and `resources/app/package.json` and the host files are intact, in a separate PowerShell **rename and keep** `resources/app.asar` as a new timestamped `.bak`, then open DSH manually. This bypasses a dead handoff process; it does not rewrite patches. If the file is still in use or permissions are insufficient, keep the original and stop; do not delete app.asar or force-kill every Electron process. This step cannot be applied to a new archive that was just replaced by an official update.

Returning to the original host: after a complete exit, cross-check the `backup` and `archive_sha256` recorded in the status file, verify that original archive backup with `Get-FileHash -Algorithm SHA256`, and confirm there is no crossing of official versions. Keep the current unpacked directory and the existing archive, then copy the original backup back to `resources/app.asar` and open it manually. This process does not restore the profile and does not overwrite the current prompts, rules, or other plugin settings. A plugin version rollback still uses `rollback <id>` as described above; do not confuse the two kinds of rollback.

## Native settings interface and the #42 migration (issue #9)

The new version only adds settings update events to the native `describe` / `replace` host patches and does not create a hybrid API. An already-injected exact old-version legacy shim is removed by the next "Apply" and takes effect after a manual exit and reopen. The user's entry Config and settings.yaml/imported/legacy documents are all kept; this fix does not silently merge data that history wrote into the wrong store. If other plugins previously wrote data into the old document, back it up first and let the user migrate selectively. An unknown third-party rewritten shim stops the apply, keeping the original file, backup, and diagnostics.

## Missing pnpm path after unpacking

After the 1.6.9 pre-release it was found that a Windows relative junction points wrong as the starting directory changes. 1.6.26 uses an absolute target, repairs the current instance's link before installing, and renames the old broken link for retention. If the old updater already reports that pnpm.mjs does not exist, use the standalone install entry point pinned to 1.6.26; do not delete the contents of the app/runtime directory or empty the lockfile by hand. If the runtime is unavailable before the archive swap, keep the original archive.

## Command name collisions, 404 interfaces, and yellow self-check items (1.6.26)

The author of #12 has corrected the initial guess: the measured interruption point was a `/rewind` name collision, not inactive context. The new version keeps the command's original holder and continues to provide Purge features through an alternate command. There is no need to uninstall other plugins or add process-level polling.

#15 confused the file's raw values with the effective values. The new version separates `inferred`, `unknown`, and `broken`; the panel's question mark shows the evidence and scope. The CLI does not execute configuration expressions and does not guess the current instance by scanning other installations. See AGENTS §16; do not modify user permissions automatically.
## Preset migration and rollback (1.6.26)

`tool-subagent: toolFilter is no longer supported` is a preset-activation compatibility problem, and neither a permission self-check nor "the YAML parses" substitutes for acceptance. Before registering, the new version converts an expressible old spawn deny policy into a native sub-preset, leaving the original user files untouched. Backups are under `$DSH_HOME/dsh-purge-community/preset-migrations/`, each with a SHA256 manifest; it stops when backup permission is missing or an existing snapshot is damaged.

Do not use `preset install --force` to overwrite custom files in order to clear a red box, and do not merely delete `toolFilter`. The parent session keeps all tools, the child session still excludes the original tools, and depth, persona, and settings are preserved. At this stage only a single spawn deny list is supported; unknown tools, an existing agentPreset, allow policies, or multiple policies need separate design and must not be guessed automatically.

Run `test/desktop-presets.mjs` with the current Desktop's real Electron, covering reproduction of the original error, the real parent/child Agent tool catalogs, repeated loading, uninstall, and backup byte verification. This test creates a blank Agent in an isolated home and sends no model requests. A code rollback undoes the runtime conversion and does not need to overwrite user files; reloading the old version will meet the new host's old-argument error again. Do not restart the user's application automatically.


## 1.6.26 permission recovery and read-only diagnostics

[#20](https://github.com/kingcharleslzy-ai/dsh-purge/issues/20), the loss of the executable bit during atomic replacement, is fixed. A CLI backup failure stops writing; old backups are kept. Restoring a launcher requires restoring both content and normal rwx permissions; copying text alone is not enough. The backup is a same-directory `.dsh-purge.bak`; if the backup comes from a version with damaged permissions, do not assume from it that it has the correct executable bit. Do not recursively chmod the whole application, and do not apply host patches or restart the application in order to repair the launcher.

[#19](https://github.com/kingcharleslzy-ai/dsh-purge/issues/19) remains under investigation. Use `purge-community host-status` or the status interface `host_layout` to check the on-disk layout and the current service entry point separately. The presence of an on-disk app.asar is not enough to prove the current service loads from the archive; the archive having been moved away is not enough to prove the old process has reloaded. Web/CLI paths differ from Desktop paths, so keep and compare evidence from the specific instance; do not move the archive away, overwrite the old backup, or restart repeatedly just to "clear the red".

This change only adjusts generic file operations, CLI error reporting, and read-only diagnostics; it does not change host patches, the archive-swap helper, prompts, or permission policy. For complete verification see [1.6.26](releases/1.6.26.md).

## 1.6.29: rollback and network

Panel rollback installs from the archive and verifies that a new process loads it, and on failure restores the dependency graph from before that round. The update proxy affects plugin requests only and does not modify the system; the token is sent only to the GitHub API. Environment variables must be inherited by the actual host process. A damaged link from an older version can be recovered through an independent entry point using a verified new release package; do not delete user settings or the global cache. For limits and empirical methods see [maintenance notes](maintenance-issues-34-35.md).

## 1.6.39: slow-network updates and audit ownership

The archive budget uses `PURGE_DOWNLOAD_TIMEOUT_MS` (default 180000, range 30000–900000); the optional `PURGE_GH_MIRROR` transports community TGZs only, and stops when official digests are unavailable. A container root home must specify the serving UID/GID explicitly; do not widen permissions or change the global proxy. For complete steps, variables, and test boundaries see [maintenance notes](maintenance-issues-44-47.md). No automatic restart.

For standalone installer download and network troubleshooting see the [#52 maintenance notes](maintenance-issue-52.md), and do not misjudge a network failure as installation damage or ask the user to clear their configuration.

## 1.6.41: verifying update state

Check the running version and the current profile's on-disk version separately; an old pendingVersion does not represent the current installation. An unknown version or a read failure keeps warning, and a failed install is not masked by a successful check. When an old version is stuck, install the new version manually first, and have the user exit and reopen once; do not delete settings, change the update toggle, or restart automatically. See [state migration and test notes](maintenance-update-state.md) for details.

## Update-channel networking and Windows credential protection (1.6.67 / #122)

Proxy probing, network transport, HTTP authentication/rate limiting, and credential file permissions are reported separately. Transient errors get only a limited number of retries and cannot hide certificate, source, or digest verification errors. On Windows the ACL is migrated the first time an old credential is read; the staging directory and file are protected before writing, and a failed atomic replacement keeps the old file. Do not disable protection, widen ordinary user permissions, or modify the global proxy. For the test method and the environments the reporter has not yet confirmed see the [detailed notes](update-channel-122.md).

## 1.6.75 install layout, mirror, and market

1.6.75 was approved for release after the maintainer was informed of the Windows real-hardware limitations. For the fix scope, real runtime evidence, and Windows Defender blocking see the [#130/#132/#137 acceptance record](update-layout-130-132-137.md). Component tests or a pnpm version query passing cannot substitute for a full Windows install, migration, and rollback passing. Do not restart automatically, clear caches, or modify protection.

### Compatibility behavior when a request omits the tool list

By default, tool calls returned by an older host that does not declare a tool list are preserved. Only when you have confirmed that the adapter in use omits the list to mean "no tools" should you set the boolean `"strictOmittedTools": true` in `$DSH_HOME/dsh-purge/continue-retry.json`, keeping the file's other settings. It takes effect the next time the plugin loads. The option only affects requests that have a session id. When neither the request nor the request headers provide a tool list, the plugin filters out the tool-call blocks and keeps the body and the usage. When only an empty reply remains, it reports `EMPTY_RESPONSE`. An explicitly passed empty list always means there are no tools, and a non-empty list always allows tool calls.
