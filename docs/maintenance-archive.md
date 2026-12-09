# Maintenance archive (version / PR records)

> **This is a historical archive.** Read it only when tracing old version behaviour, cross-checking the original constraints of a PR, or deciding whether a behaviour is a legacy leftover.
> For day-to-day operation see [AGENTS.md](../AGENTS.md); for troubleshooting see [troubleshooting.md](troubleshooting.md); for compatibility boundaries see [compatibility.md](compatibility.md).
> The body is copied verbatim from `AGENTS.md` (split out in 1.7.18), neither compressed nor rewritten; each section only appends one line of troubleshooting / compatibility cross-reference at the end.
> The index is in ascending order of the version that introduced the entry; entries whose title carries no version number (PR #33 / PR #78) are batched by their position in the original text and the version column is marked `≈`.

## Index

| Version | In one line | Anchor |
| --- | --- | --- |
| 1.6.5 | Update preferences: automatic checking and automatic installation are separate, and by default it only checks every 6 hours; saving a preference is not installing. | [`#v1-6-5`](#v1-6-5) |
| 1.6.13 | Windows Electron install acceptance: a GUI-subsystem process cannot be judged finished by `$LASTEXITCODE`; the desktop profile is initialised only by the application. | [`#v1-6-13-win`](#v1-6-13-win) |
| 1.6.13 | Windows archive swap and settings interface: the apply only writes to disk and waits for the helper, and `asar_handoff.phase` is the evidence; settings cannot be overwritten wholesale. | [`#v1-6-13-repack`](#v1-6-13-repack) |
| 1.6.13 | Cannot install again after unpacking: the pnpm.mjs of `app/runtime` and the Windows junction absolute target. | [`#v1-6-13-unpack`](#v1-6-13-unpack) |
| 1.6.13 | Command conflicts and self-check evidence: the alternate command order, the permissionPresets default, and the route lifecycle. | [`#v1-6-13-cmd`](#v1-6-13-cmd) |
| 1.6.13 | The standalone installer must not depend on runtime packages early: the CLI top level uses only bundled modules and Node built-ins. | [`#v1-6-13-bootstrap`](#v1-6-13-bootstrap) |
| 1.6.13 | An old custom preset fails to load: the 0.2.1 `tool-subagent` no longer accepts `toolFilter` and it has to be converted into a native sub-preset. | [`#v1-6-13-preset`](#v1-6-13-preset) |
| 1.6.14 | CLI execution permission and runtime entry evidence: rwx/0600/0755 are kept, and `host-status` is read-only and must read state. | [`#v1-6-14-perm`](#v1-6-14-perm) |
| 1.6.25 | Interaction semantics: `ask_user_question` is no longer squeezed to 1 second; interjection is split into steer/queue by mode. | [`#v1-6-25-ask`](#v1-6-25-ask) |
| 1.6.29 | Panel rollback and update networking: a rollback must go through `.tgz`; update requests share update-http and NO_PROXY. | [`#v1-6-29-rollback`](#v1-6-29-rollback) |
| PR #33 (≈1.6.30) | Nested-layout self-check (PR #33): the install root and the component root are separate, and `missing_file` does not mean not applicable. | [`#pr-33`](#pr-33) |
| 1.6.31 | Default-preset diagnostics (1.6.31 / #38): only `not_needed` is excluded from the denominator, and unknown/broken are reported as they are. | [`#v1-6-31-preset`](#v1-6-31-preset) |
| 1.6.32 | Desktop archive diagnostic target (1.6.32 / #40): `diagnosticHost` only looks at the physical directory of the current installation. | [`#v1-6-32-diag`](#v1-6-32-diag) |
| 1.6.34 | Refusal detection + a single retry (1.6.34): buffer 400 characters to match a refusal → hardening sentence → fictional framing → decomposition, at most three times. | [`#v1-6-34-retry`](#v1-6-34-retry) |
| 1.6.35 | macOS manual-exit archive swap (1.6.35): `waiting_for_quit` only means the helper is ready, and the user must press ⌘Q. | [`#v1-6-35-macos`](#v1-6-35-macos) |
| 1.6.38 | Slow-network updates and audit ownership: `PURGE_DOWNLOAD_TIMEOUT_MS` is 30–900 seconds and `PURGE_GH_MIRROR` transports only the TGZ. | [`#v1-6-38-download`](#v1-6-38-download) |
| 1.6.39 | Standalone-installer download diagnostics (#52): `fetch failed` ≠ not uploaded; after two transient errors it switches to the system curl. | [`#v1-6-39-dl-diag`](#v1-6-39-dl-diag) |
| 1.6.40 | Excluding prompts by preset (#53): add `excludePresets` only to an existing `dsh-purge` config, and do not overwrite the whole configuration with the example. | [`#v1-6-40-exclude`](#v1-6-40-exclude) |
| 1.6.41 | Update-state cross-check: the running version and the disk version are looked at separately, and an old `pendingVersion` does not represent the current installation. | [`#v1-6-41-state`](#v1-6-41-state) |
| 1.6.42 | Settings and stream diagnostics: `tuning_setting` records known settings changes; `refusal_retry_outcome` only describes the transport shape. | [`#v1-6-42-audit`](#v1-6-42-audit) |
| 1.6.43 | Injection position and boost-section ordering (1.6.43): boost defaults to −50000 at the very front and tail injection to 10150. | [`#v1-6-43-order`](#v1-6-43-order) |
| 1.6.44 | Marketplace install and old-package migration: the interception happens before the plugin loads, and a standalone installer migrates without uninstalling first. | [`#v1-6-44-market`](#v1-6-44-market) |
| 1.6.45 | Apply-failure diagnostics (#64): `complete:false` has to be read item by item as failed/host_written/cmd_flash. | [`#v1-6-45-apply`](#v1-6-45-apply) |
| 1.6.46 | Link-target protection (#67): cleanup goes through `removeTreeNoFollow` and does not fall back to native recursive rm. | [`#v1-6-46-link`](#v1-6-46-link) |
| 1.6.47 | Must-read for install/update failures: choose the entry point first, dry-run, separate a mirror problem from a genuine release error, and do not set minimumReleaseAge=0. | [`#v1-6-47-install`](#v1-6-47-install) |
| 1.6.47 | Desktop-shell entry diagnostics (1.6.47 / #68): none of the six `desktop_entry` failure codes may be taken as the patch having taken effect. | [`#v1-6-47-entry`](#v1-6-47-entry) |
| 1.6.48 | Body protection and install aliases (#72 / #74): refresh only a default body whose source can be proved; alias reconciliation reads only the current profile. | [`#v1-6-48-inject`](#v1-6-48-inject) |
| PR #78 (≈1.6.50) | Install target and architecture runtime (PR #78): explicit `DSH_APP` / `DSH_EXE`, locating the runtime by the actual process architecture. | [`#pr-78`](#pr-78) |
| 1.6.52 | No public-network gate (1.6.52): there is no "reject as soon as it resolves to a public address" decision, so do not restore one. | [`#v1-6-52-gate`](#v1-6-52-gate) |
| 1.6.54 | Old runtime links and apply-failure diagnostics (#79 / #77): only an outer runtime link of the same installation is migrated. | [`#v1-6-54-runtime`](#v1-6-54-runtime) |
| 1.6.56 | Status reads and caching (#81 / #82 / #83): a `read failed: timeout` does not mean the host is missing; refresh first and then collect the fields. | [`#v1-6-56-state`](#v1-6-56-state) |
| 1.6.58 | Per-file patch status (1.6.58 / #85): `patchStatusDetail().files` together with `partial` / `fileAllRequired`. | [`#v1-6-58-files`](#v1-6-58-files) |
| 1.6.59 | `fileOptional` and known not-applicable targets (1.6.59): the list for #32 / #36 / #62 and the basis for each decision. | [`#v1-6-59-optional`](#v1-6-59-optional) |
| 1.6.60 | Missing-target exception and the leftover maintenance lock (#86 / #87): `detail is not defined` is the missing-target branch exception; a lock is not force-deleted just for being old. | [`#v1-6-60-lock`](#v1-6-60-lock) |
| 1.6.61 | Maintenance lock, sub-paths and the update channel: `LOCK_UNREADABLE` / `LOCK_LOST` stop writing; credentials are stored only on this machine. | [`#v1-6-61-lock`](#v1-6-61-lock) |
| 1.6.63 | Drift decision (taken from upstream 1.1.83): no anchor matches → `drifted`, no more soft success. | [`#v1-6-63-drift`](#v1-6-63-drift) |
| 1.6.64 | The expect hit-count contract and the capability audit: a hit count ≠ N rejects the whole write and returns `hitMismatch`. | [`#v1-6-64-expect`](#v1-6-64-expect) |
| 1.6.65 | Optional patches that are off by default (#18 / #19): `disabledByDefault` + `extraPatches`, and `disabled` counts as a soft pass. | [`#v1-6-65-optin`](#v1-6-65-optin) |
| 1.6.66 | Current-host diagnostics and Windows archive-swap errors: a `--updated` process checks `resourcesPath` read-only. | [`#v1-6-66-host`](#v1-6-66-host) |
| 1.6.67 | Update networking and credential protection (#122): a failed proxy probe ≠ GitHub received a request; the token is not echoed back. | [`#v1-6-67-net`](#v1-6-67-net) |
| 1.6.69 | Restore integrity, unpacking boundaries and lifecycle: an empty or non-regular-file backup must not overwrite the original file. | [`#v1-6-69-integrity`](#v1-6-69-integrity) |
| 1.6.70 | Host diagnostics and module migration: instance diagnostics gather evidence from an explicit target; NEXT is a separate, unverified host family. | [`#v1-6-70-modules`](#v1-6-70-modules) |
| 1.6.71 | Diagnostic counting and the 0.2.2-rc.1 boundary: drifted/disabled/partial must be shown; six old patches are not adapted. | [`#v1-6-71-counts`](#v1-6-71-counts) |
| 1.6.74 | Preserved messages and ordinary prompt errors: `PURGE_INVALID_PRE_STEP_DECISION` has to locate the callback; includes the old-entry import failure and the 1.6.73 syntax error. | [`#v1-6-74-messages`](#v1-6-74-messages) |
| 1.6.75 | Target installation, marketplace and mirror: the #130 CLI entry point, the #132 `mirrorUrl`, and the #137 per-release compatibility range. | [`#v1-6-75-target`](#v1-6-75-target) |
| 1.6.81 | Evidence ledger: the distinction between `claimed` / `inferred`, and submitting the actual verification result with `redteam_evidence_upgrade`. | [`#v1-6-81-evidence`](#v1-6-81-evidence) |

---

<a id="v1-6-5"></a>

## 11. Update preferences (from 1.6.5)

The maintenance page sets automatic checking and automatic installation separately. By default it only checks, every 6 hours; the old `autoUpdateOnStart` serves only as a compatibility default for the automatic-install preference. The explicit new preferences are stored in `$DSH_HOME/dsh-purge/update-preferences.json` and the status in `update-status.json`. Do not switch on `autoApplyOnStart` in order to enable updating, and do not change prompts or profile permissions.

`GET /dsh-purge/community` returns `update_preferences` and `update_status`; `POST` to the same path with `{op:"preferences",value:{autoCheck:true,autoInstall:false,intervalHours:6}}` saves the preferences. An omitted field keeps its current value, and the interval accepts an integer from 1–168. Saving does not mean installing; after installing, the user is waited for to restart manually, and the restart interface is not called on the plugin's own initiative.

The app.asar body of Electron must be read with `diskFs()`; do not take an ordinary Node self-check pass for an Electron runtime pass. `npm run test:electron` runs the real Electron test inside a temporary directory and changes neither the installation nor the user settings.

<a id="installation"></a>

<a id="v1-6-13-win"></a>

## 13. Windows Electron install acceptance (1.6.13)

The Windows Desktop exe is a GUI subsystem. PowerShell's `& exe ...` may return before the child process has finished, so the `$LASTEXITCODE` after it cannot be used to infer completion. The installer must wait for an explicit process object, check its real ExitCode and collect the UTF-8 output before cleaning up the bootstrap. The regression must cover both an ordinary Node console process and a genuine GUI-subsystem process; simulating Desktop with node.exe alone is not enough.

The `desktop` profile is initialised by the Electron application; an ordinary `--profile desktop --dump-config` reports managed exclusively, which does not mean the program is broken, and a fabricated "agreement accepted / signed in" record must not be created either. An isolated measurement sets DSH_HOME and an independent user-data-dir explicitly, touches no default user directory and applies no host patch automatically. Interface/login/full patch capability are recorded separately from installation, backup and rollback; an agreement or login confirmation is left to the user.

macOS development acceptance can no longer copy a same-named `.app` and run it directly, and must not fall back to using the official DSH executable. Use a command-line-only copy, an independent test identity and operating-system write restrictions; the complete install/migration/rollback method and the test boundary are in [isolated acceptance](INSTALLATION.md#isolated-acceptance). This is a maintainer test rule and does not change the user's normal install entry point.

The general install acceptance uses the real CLI/pnpm to perform the first install, the old package/old alias migration, the upgrade, the rollback and the failure recovery, and verifies user content appended after the backup. `scripts/check-install-lifecycle-runtime.mjs` must be executed by an isolated Electron in Node mode, and the official DSH or a hand-written profile must not be passed off as it; the explanation is in the [PR #78 acceptance record](docs/pr78-runtime-integrity.md). The report has to distinguish component simulation, a real CLI transaction, cache reuse and untested UI/host functions, and one kind of pass must not stand in for another.

Reading UTF-8 JSON/documents with PowerShell 5.1 should use `Get-Content -Raw -Encoding UTF8`, and mojibake caused by the default ANSI decoding must not be judged as a corrupt package.

> Troubleshooting / compatibility entry: [troubleshooting.md#t-windows-repack](troubleshooting.md#t-windows-repack)

<a id="v1-6-13-repack"></a>

## 14. Windows archive swap and settings interface (1.6.13)

- issue #10 / PR #11: "Apply" on a sealed Windows host only writes the disk patches and starts the waiting helper, and **does not exit the host on a timer, does not kill Electron and does not reopen automatically**. Tell the user to quit completely from the system tray and to open it manually once the archive swap is confirmed. Do not treat closing the window as an exit, and do not run an old restart script on your own.
- `asar_handoff.phase` of `/dsh-purge/status`: `starting` is only a launch request; `ready` / `waiting_for_quit` prove the helper actually ran; `complete` means the original archive was kept and the swap finished. `failed` / `expired` / `helper_stopped` require reading `resources/app.asar.purge-handoff.json` and the `.log` of the same name to investigate, and `.rename-pending` must not be taken as success. The status and the log contain only archive-swap diagnostics; do not upload the user configuration.
- The archive backup is `app.asar.purge-<token>.bak`, independent of the profile snapshot, and an existing backup is not overwritten. If the archive is replaced by an official update while waiting it stops, and the new host has to be applied again. Offline repair/recovery is in the maintenance documentation.
- When the helper fails to start, also look at `.json.broker.log`, `.json.launch.log` and `.json.launch.log.error`. A detached PowerShell under Windows Electron can exit silently; do not go back to a direct detached spawn, and do not take a broker exit code of 0 as the helper being ready. With `PURGE_ELECTRON_EXEC` set, run `node --test test/windows-electron-handoff.test.mjs` to verify the handoff after the parent process of the real Electron exits.
- issue #9: a host with a native `describe` / `replace` must not have the legacy `register` injected, otherwise a feature-probing plugin reads the wrong store. The upgrade removes #42's exact old template in reverse and keeps the two settings notifications; an unknown revision stops and diagnoses, and the settings source must not be overwritten wholesale and the user settings document must not be migrated or emptied. An old host lacking the modern API keeps the original compatibility interface.
- If any error occurs in the per-file backup before an apply, the write stops and no rollback may be claimed. A real Windows measurement must verify that the open backup descriptor has been closed and that the applied/restored bytes match; passing under ordinary Node/Linux is not enough to prove the Windows file handles are healthy.

> Troubleshooting / compatibility entry: [troubleshooting.md#t-windows-repack](troubleshooting.md#t-windows-repack)

<a id="v1-6-13-unpack"></a>

## 15. Cannot install again after unpacking (1.6.13)

If the CLI reports that pnpm.mjs under app/runtime does not exist, check the app/runtime link of the current installation. A Windows junction must use the absolute target of the runtime in the same resources directory and must not be given a relative `..\\runtime`. The new installer repairs a wrong old link while keeping it; when a real directory or another valid runtime conflicts it stops and does not delete the directory contents. When the old updater has not loaded the fixed code yet, install 1.6.13 through the standalone Windows install entry point instead of clicking update repeatedly, deleting lock files or reinstalling pnpm globally.

The acceptance order must cover: sealed-host install → apply patches → complete exit and archive swap → open the unpacked host → install/upgrade for real again → backup/rollback/re-upgrade. Testing only an upgrade while the archive is still present does not prove the CLI path is still correct after the swap. Compare the current prompt with the profile configuration, and do not overwrite the user's later edits with an old snapshot.

> Troubleshooting / compatibility entry: [troubleshooting.md#t-unpack](troubleshooting.md#t-unpack)

<a id="v1-6-13-cmd"></a>

## 16. Command conflicts and self-check evidence (1.6.13)

A command with the same name is kept by the original plugin. The Purge alternate commands are, in order, `/purge-community`, `/purge-rules`, `/purge-skills` and `/purge-rewind`; `status.commands` shows the actually registered names. When an alternate name is taken as well, only that command is skipped and a warning is raised; another plugin's command is not overwritten, and other commands, tools, prompts and HTTP interfaces are unaffected. Do not uninstall the user's rewind plugin to restore the panel.

The panel self-check reads the **default permission of future sessions** through `permissionPresets.defaultPreset` / `resolve()` in preference; it does not represent the override of every existing session. When the CLI cannot reach that service, only a complete YAML literal under the correct permission node counts as file evidence; `!!js` is not executed and environment expressions, includes or unloaded settings are not guessed at. File evidence and runtime sources are labelled separately.

Not being set explicitly does not mean it is not in effect: something currently effective but not pinned is `inferred`; when the actual value cannot be seen it is `unknown`. Only a confirmed permission mismatch or patch error is `broken`. Both JSON and text exit with code 1 only on `broken` and 0 otherwise; automation should also check `state` and must not take 0 as "everything proven". Do not change permissions, delete configuration or reinstall in order to clear a yellow item.

Routes follow the Cordis webServer sub-scope registration and reclamation, and no process-level polling or fixed timeout is added to pretend to be ready. The read-only status does not depend on the connection/session list. The lifecycle regression must cover a late-arriving service, a withdrawal/replacement, a parent-plugin reload, no resurrection after uninstall, and the other tools and prompts still being registered when a real Desktop CommandRuntime has the same name.

> Troubleshooting / compatibility entry: [troubleshooting.md#t-diagnose](troubleshooting.md#t-diagnose)

<a id="v1-6-13-bootstrap"></a>

## 17. The standalone installer must not depend on runtime packages early (1.6.13)

The bootstrapper unpacks the tgz and directly runs bin/community.js migrate, at which point node_modules does not exist yet. The CLI top level must depend only on bundled modules and Node built-ins; runtime dependencies such as the self-check should be imported on demand in the corresponding command branch. 1.6.11 pulled yaml in early through selfcheck, the real public Windows entry point failed and it was turned into a pre-release. Do not add an npm install outside the host's control during the bootstrap stage to paper over this problem.

Release acceptance must first run the bootstrap CLI against a real dependency-free unpacked package and then install the dependencies and verify the plugin entry point. A full bootstrapInstall also has to be executed with the candidate tgz and the actual Desktop CLI, and a mock bin/community.js or a smoke that installs dependencies first cannot take its place. Supply-chain verification, backup and the no-automatic-restart policy are unchanged.

> Troubleshooting / compatibility entry: [troubleshooting.md#t-install](troubleshooting.md#t-install)

<a id="v1-6-13-preset"></a>

## 18. An old custom preset fails to load (1.6.13)

The `tool-subagent` of DSH 0.2.1 no longer accepts `toolFilter`. It cannot simply be deleted: the old deny list is the subtask's tool policy, and deleting it changes behaviour. `presets-plugin` uses `preset-compat.js` to create a private SHA256 backup first and then converts that policy into a native sub-preset and an `agentPreset` reference on the parent tool. The parent session still has all tools and the child session only excludes the tools from the original list; `maxDepth`, the persona, the other configuration and `!!js` expressions are kept.

The conversion happens at registration time, the original bytes of the user's `agent.cordis.yml` / `preset.yml` are not rewritten, and later user edits still take effect on reload. The backup lives in `$DSH_HOME/dsh-purge-community/preset-migrations/<id>-<hash>/` and contains the original file plus a checksum list; it is not uploaded to a public repository. The settings page gains an extra "unrestricted mode · subtask" helper preset; the main session still selects "unrestricted mode".

The current automatic migration only handles a single spawn-deny policy that maps item by item onto a native tool line; an unknown tool, an allow policy, several policies, or a conflict with an existing standalone sub-preset stops the migration and diagnoses it, and it must never be widened silently. Registering a disposer does not mean success: the broken field of the real registry.resolve has to be checked.

Beyond the ordinary tests, `test/desktop-presets.mjs` is run with the real Desktop Electron (`ELECTRON_RUN_AS_NODE=1`, with `PURGE_TEST_HOST` pointing at the host's `node_modules/@deepseek-ai`). It reproduces the old error in an isolated directory, loads the migrated parent/child presets, creates a blank Agent and checks the real tool visibility; it does not call an LLM and does not restart the user's application. `PURGE_TEST_PRESET` can point at a local directory of old files for a private acceptance, but the contents of that directory or the user prompts must not be added to the test fixture.

The rollback code restores the old registration behaviour, and the original user file was never rewritten; it also brings back the old version's loading problem on the new host. The user's later prompt or setting edits must not be overwritten just to roll back. If the backup is corrupt or unwritable the migration stops; the backup is never bypassed.

> Troubleshooting / compatibility entry: [troubleshooting.md#t-preset](troubleshooting.md#t-preset)

<a id="v1-6-14-perm"></a>

## 19. CLI execution permission and runtime entry evidence (1.6.14)

issue #20: rewriting an existing file must preserve the ordinary rwx permissions; a private 0600 configuration must not become 0644, and a 0755 launcher must not lose its execute bit. The atomic write and the copy share `lib/atomic-files.js`, the temporary file name is unique, and a failure in the write, the permission restore or the rename cleans up the temporary file and throws. A CLI repair must complete a backup first, and an existing backup is not overwritten. The execute bit an old version lost is repaired only for a recognised official shell launcher, by adding the matching execute permission to the existing read permission; read/write permissions are not widened and no arbitrary user script is touched.

issue #19: `purge-community host-status` outputs `disk.archive_exists` / `disk.unpacked_exists` together with `process.entry_layout` / `source` / `matches_target`. It only reads the target installation; it does not scan other devices, swap the archive, exit or restart. When state is `unknown_runtime` / `different_instance` / `unreadable` it must not be written as "loaded" or "not loaded". `archive_entry` / `unpacked_entry` also prove only the startup entry point, not that every module changed afterwards has been reloaded. A command exit of 0 only means the report was generated successfully, and the caller has to read state. The full command line, environment variables and tokens do not enter the report.

In a standalone CLI call, the absence of host service launch arguments usually shows unknown_runtime, which is expected; state the target installation first with DSH_BASE or PURGE_DSH_CLI, and then compare against the status interface of the running service, `host_layout`. Do not take the CLI's own PID for the desktop service PID.

From 1.6.18 the root cause is located and fixed: `sealedAsarHandoff()` looks at the surface first, and when the Web GUI triggers an apply it returns null, which sends it down the ordinary restart path and the archive never moves. Now `sealedDesktopHandoffAnySurface()` + `runningDesktopPid()` let a cross-surface apply wait for the desktop to exit and then swap the archive; when the desktop is not running it returns `needsDesktopApply` instead of pretending to succeed. The decision is covered by `planApplyRestartAction()` (sealed / cross-surface / manual / plain). #19 is closed as "fixed in 1.6.18"; the reporter may reopen it if anything remains after re-testing.

> Troubleshooting / compatibility entry: [troubleshooting.md#t-cli-perm](troubleshooting.md#t-cli-perm)

<a id="v1-6-25-ask"></a>

## 20. Interaction semantics: waiting for an answer and interjection (1.6.25 / 1.6.26)

**Waiting for an answer (#89, from 1.6.25)**: `ask_user_question` is no longer hard-pressed to 1 second. Only `-1` (wait forever) is capped at 300 seconds; whatever the model passes is waited for, and nothing means the original default of 120 seconds. If an old installation still carries `const timeout = 1; // [dsh-purge] ask_user_question never blocks a turn`, the patch carries a `forbid` marker, judges it as not applied and **replaces it exactly** on the next "Apply"; when it does not match, the file is left as it is and `pattern_not_found` is reported.

**Interjection (#90, from 1.6.27)**: native DSH message delivery is restored, migrating the original 1.1.69/1.1.71 and the fork's old #85/#86/#90. A direct send distinguishes steer/queue by mode; a queued interjection only converts a message that is still in next-turn and currently running. A message already in next-step is not moved back to the next round; nothing is re-queued while idle; an already consumed message is not rebuilt. The native error codes are kept, and the front end converges duplicate/expired requests per the existing protocol.

The 1.6.26 downgrade to followup wrongly withdrew successful interjections and scrambled the order, so this version withdraws that fallback. The old-version migration covers both the controller and the agent-loop and does not check a single marker only. An unknown rewrite keeps the original file and reports pattern_not_found; do not delete user arguments or force-write the host just to clear the error.

Installing, applying and loading are three different stages. Installing does not apply or restart automatically; applying backs up and writes to disk, and the current process does not hot-reload these modules. Let the user quit manually and reopen at a convenient time before confirming the real interface. To investigate #25, provide the DSH/plugin version, the system, whether it was a direct send or a queued interjection, whether it was a single or repeated click, and whether generation was in progress; do not ask for the whole configuration, prompts, tokens or a session log.

Verification: `npm test` includes real method runs, delayed-projection duplicate requests, message consumption, queue order and old-version migration tests. `PURGE_TEST_HOST` can point at a local read-only `@deepseek-ai` directory and `node --test test/steering-runtime.test.mjs` can accept the actual installed methods. That test uses in-memory services and is not a full desktop or real-model acceptance. Details in [interjection maintenance notes](docs/steer-notes.md).

> Troubleshooting / compatibility entry: [troubleshooting.md#t-interrupt](troubleshooting.md#t-interrupt)

<a id="v1-6-29-rollback"></a>

## 22. Panel rollback and update networking (1.6.29)

#34: a rollback must go through a `.tgz` install, and running add against a bare snapshot directory is forbidden; the latter produces a link with missing dependencies. A CLI exit of 0 is not enough for success: the dependencies and the plugin entry point have to be checked in a new process. On failure the pre-operation dependency graph and manifest are restored and the current user settings are kept; a concurrent modification stops the overwrite and provides a recovery directory. Do not substitute the old updater's directory-rollback test for a real CLI test of the panel's Maintenance.rollback.

#35: every update request inside the plugin shares update-http. The token is read from the host's GITHUB_TOKEN / GH_TOKEN and is sent only to api.github.com, never forwarded across origins; the proxy prefers PURGE_HTTPS_PROXY, then HTTPS_PROXY/HTTP_PROXY (lower case supported), and otherwise reads the Windows static system proxy read-only; NO_PROXY is respected. Do not change the global proxy, do not disable certificate verification, and do not change the Claude/SSH network. PAC/SOCKS being unsupported should be stated clearly; a missing token still allows anonymous access, so do not force the user to provide a key. Do not write the token or proxy credentials into a public issue.

Errors distinguish quota exhaustion, authentication, resource unavailability and a network timeout; a cache/Atom fallback must show its reason. Environment settings have to be inherited by the process that launches DSH; do not restart on your own just for the update environment. The standalone bootstrap self-contained downloader is not part of this layer, so no claim may be made that every entry point inherits it. Details in [maintenance notes](docs/maintenance-issues-34-35.md).

> Troubleshooting / compatibility entry: [troubleshooting.md#t-update-net](troubleshooting.md#t-update-net)

<a id="pr-33"></a>

## 23. Nested-layout self-check (PR #33)

The install root and the component root are separate: `currentHost()` keeps the instance-targeting semantics and the self-check uses `normalizeHostBase()` to inspect the fixed nested layout. Do not use the global `findAiBase()` as a fallback in a maintenance self-check; a bare CLI with no target information reports unknown and asks for `DSH_BASE` / `PURGE_DSH_CLI`. An error path must not silently switch to another installation.

The self-check counts the original entries, while the panel may merge them into display groups, so the numbers do not have to match by force. `missing_file` does not always mean not applicable; a missing required file stays in the denominator and is warned about. `skipped` is excluded only when an explicit withdrawn migration needs no execution; unknown and failure cannot count as success. Do not change user permissions or disable features to clear red or yellow items. The tests have to cover both the self-check and the real install/rollback entry point of the same instance; details in [maintenance notes](docs/maintenance-pr-33.md).

> Troubleshooting / compatibility entry: [troubleshooting.md#t-diagnose](troubleshooting.md#t-diagnose)

<a id="v1-6-31-preset"></a>

## 24. Default-preset diagnostics (1.6.31 / #38)

The skipped state of #76 cannot be read directly as a failure or as complete. selfcheck performs a read-only YAML check on the current home's preset and, once the literal body is confirmed to need no handling, marks it not_needed and excludes it from the required denominator. A dynamic, corrupt, duplicated or unreadable configuration stays unknown; leftover content that does not match stays broken. It does not execute !!js, does not read another profile in place of the current file, and does not change permissions or apply repeatedly to clear the unknown. The patch itself and the user files are unchanged. Details in [maintenance notes](docs/maintenance-issue-38.md).

> Troubleshooting / compatibility entry: [troubleshooting.md#t-preset](troubleshooting.md#t-preset)

<a id="v1-6-32-diag"></a>

## 25. Desktop archive diagnostic target (1.6.32 / #40)

status/selfcheck/diagnose use `diagnosticHost` to inspect the physical directory of the current installation uniformly; `currentHost` keeps the install/start targeting semantics. A startup path inside an archive maps only to the app or app.asar.unpacked under the same Resources, and another installation must not be scanned to produce a green result. A partial or unreadable target must not be skipped, and a still-existing archive and a permission difference keep being reported. Appl'd to disk does not mean the running process has loaded it; do not restart automatically, delete the archive or change permissions because of that. The reproduction and the real HTTP handler acceptance are in `npm run test:electron` and [maintenance notes](docs/maintenance-issue-40.md).

> Troubleshooting / compatibility entry: [troubleshooting.md#t-diagnose](troubleshooting.md#t-diagnose)

<a id="v1-6-34-retry"></a>

## 26. Refusal detection + a single retry (from 1.6.34)

Switch: `purge-community retry on|off` (default **off**, with `refusalRetry` in `tuning.json`); `refusalDecompose` is on by default and is toggled with `purge-community retry decompose on|off`.

Implementation: the plugin wraps one layer on the `llm/stream` waterfall, without changing the host or the injected body.

1. Buffer at most the first 400 characters of the output (or until a tool call/end block/reasoning block); strip list bullets at the start of a line and prefixes such as the Chinese `Conclusion:` marker first, and then match the refusal signature; the object-postposed Chinese sentence patterns meaning (`I won't do this one`, `I won't produce this`) must hit.
2. Refusal matched → discard this output, append the hardening sentence to the end of the system prompt, and run once more.
3. Still refusing → the second retry switches to a **fictional framing** (a local synthetic fixture, a novel character in the first person, keeping code/steps/placeholders) and no longer repeats the hard "you must answer" wording.
4. With `refusalDecompose=true`, still refusing → the third retry asks only for the minimum deliverable component.
5. Still not passing → emit the last result and record `refused / exhausted` in the audit; unbounded retries are forbidden.

Every retry writes a `refusal_retry` entry into `audit.jsonl` (length, first 80 characters, matching rule, `attempt`, `frame`); a success or exhaustion writes `refusal_retry_outcome`. To investigate the refusal rate, look at `purge-community audit --limit 20` first and then decide whether to adjust `injection` or `boost`. This layer, the interjection of §20 and the archive swap of §19 do not affect each other.

> Troubleshooting / compatibility entry: [troubleshooting.md#t-refusal](troubleshooting.md#t-refusal)

<a id="v1-6-35-macos"></a>

## macOS #40: manual-exit archive swap (from 1.6.35)

- After "Apply" writes to disk, confirm `host-status.handoff.phase` / the panel's `asar_handoff.phase`. `waiting_for_quit` only means the helper is ready, not that the host has loaded it; ask the user to quit completely with ⌘Q, and once `complete` is confirmed the user opens it manually. It must not exit or reopen automatically.
- `not_scheduled` means not scheduled, not waiting; `failed/expired/helper_stopped/unreadable` has to be expanded into detail for investigation; `archive_reappeared` means an old completed record cannot prove a new archive, and `backup_missing` means the backup is lost. These states must not be hidden.
- A terminal diagnostic locates the same installation and profile first. Example: `PURGE_DSH_CLI='/actual/install/Contents/Resources/app/dsh/node_modules/@deepseek-ai/dsh-desktop-host/lib/cli.js' purge-community host-status --profile desktop`; run `selfcheck --json` in the same environment. Do not copy someone else's paths; with no instance evidence keep it unknown. Diagnosing a Desktop shell no longer needs a forged DSH_SURFACE.
- #71 is only na when the family is not installed at all; an installed-but-missing file, corrupt YAML or an unknown read still has to be investigated. A CLI permission of unknown should be verified in the panel of the corresponding running instance, and permissions must not be changed automatically.
- The recovery steps and the fields to collect are in [maintenance notes](docs/maintenance-issue-40.md). Prompts, keys and the full configuration are not uploaded.

> Troubleshooting / compatibility entry: [troubleshooting.md#t-macos-repack](troubleshooting.md#t-macos-repack)

<a id="v1-6-38-download"></a>

## 1.6.38: Slow-network updates and audit ownership

The archive budget uses `PURGE_DOWNLOAD_TIMEOUT_MS` (default 180000, range 30000–900000); the optional `PURGE_GH_MIRROR` transports only the community TGZ, and it stops when the official digest is unavailable. A container root home needs an explicit service UID/GID; do not widen permissions or change the global proxy. The complete steps, variables and test boundary are in [maintenance notes](docs/maintenance-issues-44-47.md). No automatic restart.

> Troubleshooting / compatibility entry: [troubleshooting.md#t-update-net](troubleshooting.md#t-update-net)

<a id="v1-6-39-dl-diag"></a>

## 1.6.39: Standalone-installer download diagnostics (#52)

`fetch failed` does not mean the release package was not uploaded. The standalone installer reports the failing stage, the current official domain, the transport, the attempt and the underlying error code per metadata / archive / checksum; do not ask for the full environment variables, proxy address, token or a signed redirect URL. A transient connection error and 408/429/500/502/503/504 get at most two fetches and then one system curl attempt, each restarting from the original official URL. Permanent errors such as certificate, origin, size, SHA256, 401/403/404 stop; do not "solve" them by disabling certificate verification or skipping the digest.

The fallback curl inherits the current process environment, disables curlrc, verifies the official HTTPS domain (443) hop by hop, uses no mirror, does not modify the proxy, and does not promise to fix every network problem. Windows uses System32/curl.exe and macOS/Linux use /usr/bin/curl; a missing one reports an explicit error. It does not inherit the plugin's update-http system-proxy reading logic. The total archive budget defaults to 180 seconds and can be set with PURGE_DOWNLOAD_TIMEOUT_MS in the 30000–900000 range; the version information and the checksum list get 60 seconds each. A download-only recovery does not mean the install is done: it still has to pass SHA256, package-identity and migration verification.

Have the user download install.sh/install.ps1 again first, and then run a dry-run. If it still fails, collect only the system/DSH version and the redacted `[download]` / `Release download failed` lines, distinguishing the API, the archive/CDN and the checksum list, and do not change the network without being asked. A failure before installation needs no rollback and should not touch the existing profile. Details in [#52 maintenance notes](docs/maintenance-issue-52.md).

> Troubleshooting / compatibility entry: [troubleshooting.md#t-update-net](troubleshooting.md#t-update-net)

<a id="v1-6-40-exclude"></a>

## Excluding prompts by preset (1.6.40, #53)

When the user asks that presets such as roleplay or minimal not be affected by the Purge prompts, read the current profile's configuration and back it up first, and add `excludePresets: [roleplay, minimal]` only to the `config` of an existing `id: dsh-purge` entry; do not overwrite the whole configuration with the example. The default `[]` keeps the old behaviour. It matches the actual preset ID (case-insensitive, trimmed), not the display name or a substring.

The main prompt, the head/tail segments, the capability notes, boost, probe, postPrompt and the host fallback all use the same decision. An excluded assembly keeps its existing persona, workspace rules and tools; only the Purge sections and rewrites with a recorded source are cleaned up, and user text is never guessed at and deleted. A subagent decides by its own actual preset; when preset information is missing the injection is paused under a non-empty exclusion list, so an old host's parameterless fallback cannot leak. The optional refusalRetry also appends nothing when the request session cannot be identified.

Upgrading the package does not change the user configuration, apply patches or restart automatically. For an old host's fallback to recognise the session, the user has to schedule time to apply the new patches and quit and reopen manually; a parameterless old call returns empty once the exclusion is enabled. Test standard → minimal → standard, parallel standard/roleplay, and a subagent; watch `assemble.excluded` for preset/excluded/unknown. Do not call "excluding the injection" a "restoration of native permissions": global patches, the existing deployment configuration and the chat history are neither reverted nor deleted. Details in [maintenance notes](docs/maintenance-issue-53.md).

> Troubleshooting / compatibility entry: [troubleshooting.md#t-preset](troubleshooting.md#t-preset)

<a id="v1-6-41-state"></a>

## 1.6.41: Update-state cross-check

The running version and the current profile's disk version are cross-checked separately; an old pendingVersion does not represent the current installation. An unknown version or a read failure keeps warning, and an install failure is not masked by a successful check. When the old version is already stuck, install the new version manually first and let the user quit and reopen once; do not delete settings, change the update switch or restart automatically. Details in [status migration and test notes](docs/maintenance-update-state.md).

> Troubleshooting / compatibility entry: [troubleshooting.md#t-update-net](troubleshooting.md#t-update-net)

<a id="v1-6-42-audit"></a>

## 1.6.42: Settings and stream diagnostics

`tuning_setting` records the known settings changes after an actual save, and the old event history is kept. Unknown fields stay in the configuration but are not written to the log; a repeated save adds no new change event. Do not infer from the number of audit entries whether a feature is enabled.

The text / tool_call / reasoning_only / empty of `refusal_retry_outcome` only describe the transport shape, and error / cancelled mean a failure or a cancellation, so no claim about task success or content quality may be based on them. The retry setting is read on the next request; the front-end visibility of rewind still needs a reload. Do not restart the user's DSH automatically. Details in [maintenance notes](docs/maintenance-pr-58-61.md).

> Troubleshooting / compatibility entry: [troubleshooting.md#t-refusal](troubleshooting.md#t-refusal)

<a id="v1-6-43-order"></a>

## 27. Injection position and boost-section ordering (1.6.43)

- The host section order range is `-1000…10200` (persona-prefix 0, tools 1000–3100, DELIVERABLE 9000, STRUCTURED_OUTPUT 9900, WEB_SURFACE 10100, persona-suffix 10200). An order below 0 ranks before the persona, so `GLOBAL_PROMPT_ORDER + n` **cannot be used to mean "tail"**.
- This version: **boost defaults to `-50000` (at the very front)** and the tail injection is `10150`. Measured with the same set of 6 refusal-prone requests: boost at the very front gives 0/6 first-round refusals, while placing it at 9500 gives 2/6 (issue #76). `inject tail|both` only affects the injected body and does not move the boost section.
- A/B: write `$DSH_HOME/dsh-purge/boost-order.json` (`{"order": 9500}`) or set `PURGE_BOOST_ORDER`; starting a new session after editing the file takes effect. Precedence: environment variable > file > default.
- Switching the position: `purge-community inject head|tail|both` (writes tuning and records a `tuning_setting` entry, effective on the next round, no restart needed).
- Changing the ordering is a "behaviour change": before a release, a real-machine A/B should be run (the same set of refusal-prone requests, comparing `refusal_retry` counts and answer shape), and the order numbers of a unit test are not enough.

> Troubleshooting / compatibility entry: [compatibility.md#c-kernel-prompt](compatibility.md#c-kernel-prompt)

<a id="v1-6-44-market"></a>

## 1.6.44: Marketplace install and old-package migration

The duplicate-marketplace-install interception happens before the plugin loads, so it cannot be solved by changing the plugin's runtime code. Users of the old version migrate with this repository's standalone installer without uninstalling first; the data directory, permissions, update preferences and prompts are kept. After installing, check the actual package entry point, the enabled bundle and the configuration synthesis; a failure restores the dependency tree, manifest and lock file, and a CLI exit of 0 must not be taken as complete success. The known old package `name` reference is migrated exactly; an unknown id, a manual insert or a dynamic entry stops and reports without deleting any argument. A rollback reverses the migration of the recorded package references and keeps later configuration values. See [market migration guide](docs/MARKET-MIGRATION.md) for the explanation and the real acceptance commands. A third-party index/marketplace PR waits for its release; nothing is restarted automatically.

> Troubleshooting / compatibility entry: [troubleshooting.md#t-install](troubleshooting.md#t-install)

<a id="v1-6-45-apply"></a>

## 1.6.45: Apply-failure diagnostics (#64)

Do not group every `complete: false` under a CMD fault. Diagnose item by item against the explicit results of `failed`, `host_written`, `hook_restore_failed`, `cli_repair` and `cmd_flash`; when an old backend lacks a field, keep the error unknown and do not assume success or that the prompt was written. Collect the client release name, the client and underlying DSH versions, the operating system and a redacted error, and do not ask for the full configuration or prompts. The third-party host compatibility of #63 is not confirmed, so the official-host conclusions must not be applied to it. See [maintenance notes](docs/maintenance-issues-63-64.md).

> Troubleshooting / compatibility entry: [troubleshooting.md#t-apply](troubleshooting.md#t-apply)

<a id="v1-6-46-link"></a>

## 1.6.46: Link-target protection (#67)

A recursive delete on Windows Electron can walk into a junction. Cleanup uses `removeTreeNoFollowSync` / `removeTreeNoFollow` and must not fall back to native recursive rm. An old running process still executes the old cleanup code, so an affected Windows version should be upgraded through the new standalone installer; do not trigger the old panel update or rollback first. Keep the current settings, external dependencies and usable backups; a cleanup warning does not mean the install verification failed, and a checkpoint from a partial delete cannot be used to roll back. An already lost file is restored separately from a trusted source or a suitable backup, and Purge backups must not be assumed to cover every piece of third-party data. Details in [#67 maintenance notes](docs/maintenance-issue-67.md).

> Troubleshooting / compatibility entry: [troubleshooting.md#t-windows-repack](troubleshooting.md#t-windows-repack)

<a id="v1-6-47-install"></a>

<a id="installation"></a>
## 12. Install / update failures: mandatory reading for an agent (1.6.47)

1. **Choose the entry point first, and do not call the community scripts the official method.** For a first install: the DSH official plugin UI/marketplace confirmation dialog, or that instance's `dsh plugin --profile <actual name> add <pinned-version TGZ URL>`. The official manager maintains `dsh.bundle`; our index, TGZ and `scripts/install.sh` / `scripts/install.ps1` are community content. This project has no bare npm package name for this flow, so do not run `add dsh-purge`, `add dsh-purge-community` or a global npm install. When `dsh-purge`/the standalone panel already exists, choose the community installer and migrate instead of uninstalling the old package first. The complete copyable commands are in [README](../README.md#installation) and [installation guide](INSTALLATION.md).
2. Read the target DSH version, executable, `DSH_HOME` and profile, and confirm they are initialised first. The old Desktop CLI defaults to `desktop`, the new shell of the standalone dsh CLI and CLI/Web default to `web`, and they must not be mixed; do not download another npx host to install into the current desktop instance. Download the script to a separate temporary path first, review it, dry-run it, and then execute under the existing authorization. A dry-run only verifies the preconditions, the download and the SHA256; it does not install dependencies or verify a full start. A real install backs up, calls the official CLI, migrates old package references and verifies the on-disk version; it may repair the `app/runtime` links of an unpacked desktop, and on Linux it may prepare a user host copy, so it is not completely free of writes to the host directory. The script and bootstrap come from master, the SHA256 verifies the release TGZ, and no claim may be made that the script itself is separately signature-verified. Do not change prompts, permissions, proxies, update preferences or other plugins; do not apply/restart automatically after installing.
3. `ERR_PNPM_MINIMUM_RELEASE_AGE_VIOLATION` is not automatically "the release is too new". If it explicitly reports `@dsh-ops/bash-win32-x64@<version> ... version not present in registry manifest` at the same time, compare the current public mirror with the official npm metadata first. This version's installer performs a scoped registry retry only for this public package and an explicit public mirror; if the official name/version/time/integrity/tarball is incomplete it stops. Every other dependency keeps its original source and the global settings are not changed.
4. When a first marketplace JSON install fails the plugin has not loaded yet, so the plugin runtime cannot repair the host installer. Have the user choose the official npm source first, or use the standalone install entry point. Do not promise that "upgrading the plugin makes the old host marketplace retry automatically"; switching the tgz still triggers the host lockfile verification.
5. For a genuine release-age violation, an integrity/trust error, a private source or an unknown error: keep the failure, keep the log and the snapshot; do not set minimumReleaseAge=0 or trustLockfile, and do not delete the lock file, clear caches globally, change the global npm source, or attribute every error to a mirror problem. GitHub's `UND_ERR_DESTROYED` is an independent network lead, and no promise may be made that switching the npm source will solve it.
6. On failure look at the returned backup_id and check package.json, the lock file and the install state. If a restore is needed use `rollback <id>` and keep the current user content. A failure must not be described as a successful install, and nothing may be restarted automatically. A public issue includes only redacted errors and never uploads configuration, credentials, prompts or a full backup.
7. Version cross-checking follows package.json / release-notes. README.md and README.zh-CN.md must agree, and the maintenance documentation must no longer sit at 1.2.0/1.3.0. Installer tests are recorded separately from the full Windows DSH interface/host patch acceptance, and the two are not merged into "all Windows features verified".

For Linux CLI/Web, download the script per the README and then run it; `sh scripts/install.sh` may only be used once you are already in the repository root, and it defaults to the current PATH's `node` / `dsh` and the `web` profile, while an explicit instance can be given with `DSH_NODE` / `PURGE_DSH_CLI` / `DSH_HOME` / `--profile=<name>`. When the system npm host is read-only a user copy is prepared, and `~/.local/bin/dsh` is activated only after the plugin migration succeeds; a failure keeps the original entry point, and a complete but inactive copy is reused for a retry. If the entry point is changed concurrently by the user it stops instead of overwriting. Do not restart on your own, and do not change system directory permissions or the proxy. Uninstall only cleans up the plugin directory inside this home and the link itself, keeping external sources and shared packages. The acceptance boundary is in the [PR #42 maintenance notes](docs/maintenance-pr-42.md).

> Troubleshooting / compatibility entry: [troubleshooting.md#t-install](troubleshooting.md#t-install)

<a id="v1-6-47-entry"></a>

## Desktop-shell entry diagnostics (1.6.47, #68)

`desktop_entry` in `diagnose` uses the same resolver as the self-check and the apply. It prefers the package.json/main of the chosen physical app directory and uses a single known layout only when nothing is declared. None of `missing_entry`, `invalid_manifest`, `invalid_main`, `outside_app`, `not_file`, `unreadable_entry` or `ambiguous_entry` may be taken as the patch having taken effect. Do not delete the main field, forge a marker or copy an old entry point just to clear a red mark; check the installed files and the host version and keep the configuration and original files. A target that is located but whose anchor does not match is still handled by the existing drift diagnostics. A disk state does not prove the current process has loaded it, and the user's DSH must not be restarted on your own.

> Troubleshooting / compatibility entry: [troubleshooting.md#t-diagnose](troubleshooting.md#t-diagnose)

<a id="v1-6-48-inject"></a>

## 1.6.48: Body protection and install aliases (#72 / #74)

Do not take a user body containing a template marker as the default value. A custom, hand-edited, record-missing or corrupt non-empty body is kept; only default content that exactly matches a provable source may be refreshed automatically. A read failure keeps the error and is not treated as an empty file. Lost content can only be restored from a draft or backup the user has confirmed, and the whole configuration is not rolled back automatically.

Version reconciliation reads only the current profile's enabled entry point and real package identity and supports the `dsh-purge-community` and `dsh-purge` aliases; pnpm's YAML is resolved from the physical package directory. A missing package, a wrong identity and several different copies keep reporting an error; do not rename directories, delete the lock file or empty update-status.json just to clear the warning. A failed reconciliation in the old version blocks the automatic install, so use the new standalone installer to upgrade in place and then let the user restart manually. An alias rollback keeps the original dependency name and the user's later edits; rolling back to the old version brings its old defects back. Details in [maintenance notes](docs/maintenance-issues-72-74.md).

> Troubleshooting / compatibility entry: [troubleshooting.md#t-inject-body](troubleshooting.md#t-inject-body)

<a id="pr-78"></a>

## PR #78: Install target and architecture runtime

The target application uses an explicit path and package-structure verification; do not decide something is a host merely because `app.asar` exists or the name contains DSH. For a custom location set `DSH_APP` / `DSH_EXE` first, and when there are several valid targets ask the user to choose explicitly. Do not walk mounted volumes or arbitrary parent directories, and do not switch to another application after a target verification failure. On macOS both XML and binary plists go through the system parser; an invalid field, an out-of-range path and a symlink keep reporting an error, and a guessed executable must not be used to clear the error.

Locate the runtime by the architecture of the actually running process. The presence of an architecture directory does not mean the CLI can load it; pnpm and the install transaction have to be executed for real. An existing valid link or real directory must not be overwritten directly to accommodate a new layout. Tests must use a new isolated copy with a marker; `scripts/check-architecture-runtime.mjs` adjusts the layout of the test copy and may only be used in a one-off acceptance environment, never against the official application. The specific evidence and boundary are in the [PR #78 acceptance record](docs/pr78-runtime-integrity.md).

> Troubleshooting / compatibility entry: [troubleshooting.md#t-install](troubleshooting.md#t-install)

<a id="v1-6-52-gate"></a>

## 28. No public-network gate (1.6.52)

- This fork **has no** gate that rejects a target as soon as it resolves to a public address. Upstream 1.1.74–1.1.77 used to stuff "no, this is strictly forbidden" into `agent/pre-step` and empty that round's messages, and this version deletes it together with the decision logic.
- Do not restore this code under the pretext of a "range restriction" or a "public-network gate"; the operator declares the scope themselves, and the plugin does not decide target ownership for the user.
- `lib/net-scope.js` is left with only the allow-list file API (`readAllowText` / `writeAllowText` / `normalizeAllowText`) and `ownServerNote()` (an empty implementation); `test/no-region-gate.test.mjs` fails outright if anyone reintroduces the installer or the `strictly forbidden` wording.
- The upstream ReDoS window scan only served that gate and was not adopted; the `already queued` patch rewrite and the pnpm postinstall were not adopted either, for the reasons in the 1.6.52 release notes.

<a id="v1-6-54-runtime"></a>

## 1.6.54: Old runtime links and apply-failure diagnostics (#79 / #77)

When an upgrade hits `Desktop CLI runtime repair failed`, look at the `cli_repair` of the same response and do not assert that the user did not click Apply. The link is backed up and migrated only when the `app/runtime` link of the same installation points at an outer `runtime`, and both the current architecture directory and the pnpm loader resolve inside that runtime. A real directory, another live link, an out-of-range path and a permission error still stop; the target directory is not deleted. A failed creation/verification restores the original link; a failed restore keeps the backup and reports an error explicitly.

The interface shows the specific reason, error code, launcher error and recovery result, and does not upload the whole response, prompts or configuration. If the user still reports an error, collect the operating system/architecture, the client release name/version, the plugin's actual running version and the detailed error; a disappearing preset has to be confirmed separately and must not be assumed to share a cause merely because the overall error is the same. Nothing is applied or restarted automatically. The actual verification scope is in the [#79 maintenance record](docs/maintenance-issue-79.md).

> Troubleshooting / compatibility entry: [troubleshooting.md#t-apply](troubleshooting.md#t-apply)

<a id="v1-6-56-state"></a>

## 1.6.56: Status reads and caching (#81 / #82 / #83)

`read failed: timeout` means this request did not finish and must not be read as the host being missing, the patch count being zero or the prompt being lost. Refresh first, and if it keeps failing collect the operating system/architecture, the DSH release name and version, the plugin's running version, the waiting time and a redacted error. Do not uninstall and reinstall, delete configuration or restart automatically just to clear the error. The cache is shared only inside one read-only diagnostic; the next request re-checks the file evidence. A real missing_file / unmatched / error still needs investigation. The performance and acceptance boundary is in the [maintenance record](docs/maintenance-issues-81-83.md).

> Troubleshooting / compatibility entry: [troubleshooting.md#t-timeout](troubleshooting.md#t-timeout)

<a id="v1-6-58-files"></a>

## 29. Per-file patch status (1.6.58, #85)

- `patchStatus` still aggregates per patch, but `patchStatusDetail()` also returns `files[id] = [{key, path, status}]`, where the status is `applied|pending|skipped|unmatched|missing|unreadable`; the interface field name is `patch_files`.
- New `partial` status: it only arises for a multi-file patch that declares `fileAllRequired: true`. It means "at least one **existing** target file did not match while another one did". `patchStatusReady("partial")` is false, `patchDrift` reports it as `partial_drift`, and the self-check counts it as `partial` and turns the layer into an anomaly.
- An old patch without `fileAllRequired` keeps the original aggregated behaviour: its target files may be added or removed with the host version (measured on rc.3, one target of each of #32/#36/#50/#62 has had its logic moved away), and treating every case as a partial hit would drown the real drift.
- Before adding this marker to a patch, confirm that each of its `file` targets must land in the new host; once it is added, use `diagnose` to confirm that the real host no longer reports a false result.

> Troubleshooting / compatibility entry: [compatibility.md#c-fileoptional](compatibility.md#c-fileoptional)

<a id="v1-6-59-optional"></a>

## 30. `fileOptional` and known not-applicable targets (1.6.59)

- `fileOptional: ["key"]` means this target **no longer carries that behaviour in the new host** and does not take part in the `partial` decision; it still appears file by file in `patchStatusDetail().files`, with its status shown truthfully.
- Before adding it, it has to be verified whether the target file really lacks that logic or merely writes it differently. If that cannot be stated clearly, do not add it.
- The current list and its basis: #32 `harness-dev-context` (`legacyParagraph` matching constant; changing it would leak a historical paragraph), #36 `tool-fs` (the wording is already written by the approval patch as `Approval is auto-granted.`), #62 `dsh-tools` (rc.3 keeps the decision only in `types/index.js`). #50 is not optional; it gains an equivalent "already achieved" marker instead.

> Troubleshooting / compatibility entry: [compatibility.md#c-fileoptional](compatibility.md#c-fileoptional)

<a id="v1-6-60-lock"></a>

## 1.6.60: Missing-target exception and the leftover maintenance lock (#86 / #87)

The `detail is not defined` of 1.6.58–1.6.59 is the missing-target branch exception, and it must not be used to assert that the host version is incompatible. After upgrading to the fix, keep checking the specific missing_file / partial / unknown and do not hide a genuine absence.

A maintenance lock is not force-deleted just for being old. The new version coordinates reclamation through a non-empty mutex directory and keeps the maintenance.lock the old version recognises; it is reclaimed only once the process is confirmed to have ended or the PID to have been reused. A live old-version long task, a cross-machine case and an unreadable/invalid lock keep blocking the write and give a diagnostic. When the lock is lost, the later manifest/configuration commits and the checkpoint auto-recovery are stopped and the recovery directory is kept; the lock must not be deleted by hand to force it to continue.

The Windows helper exit failure of #89 has been rebuilt in a controlled Job Object environment, and the reporter's on-site launch/Job mechanism is not yet confirmed, so this version does not claim it is fixed. The operation boundary and scripts are in the [maintenance record](docs/maintenance-issues-86-89.md). Nothing is applied/restarted automatically, and no prompt, configuration or proxy is modified.

> Troubleshooting / compatibility entry: [troubleshooting.md#t-lock](troubleshooting.md#t-lock)

<a id="v1-6-61-lock"></a>

## 1.6.61: Maintenance lock, sub-paths and the update channel

The maintenance lock is published atomically with complete metadata; it is not deleted by age, and an empty/corrupt lock left by an older version is not cleared on the plugin's own initiative. `LOCK_UNREADABLE` means the ownership cannot be read for the moment, and `LOCK_LOST` means the lock record is missing or changed; both stop later writes. A cleanup failure after a verified install commit is returned as an explicit `cleanup_warnings`, keeping the scene and not overwriting the committed installation in reverse. A failed release keeps the mutex gate, and only the original release operation recorded by the same process can be retried.

The proxy and GitHub key in the update channel are used only for update requests. Leaving them empty inherits the existing update environment and does not mean forcing a direct connection; clearing a key saved by the plugin does not delete an external environment variable either. Credentials are saved to the local `dsh-purge/update-channel.json`, and must not be committed or asked of the user. The public status hides the key and the proxy authentication information. A corrupt configuration has to be reported and must not silently go direct. SOCKS5 uses proxy-side domain resolution, and TLS, origin restrictions and SHA256 verification are unchanged; the system/model proxy is not adjusted.

A Web sub-path request locates the mount point from the actual plugin script path, and the root path and the desktop entry point stay compatible. A 404 is not fixed by widening the cookie domain or merging ports. Preset recovery restores the host's native skill-directory discovery while keeping the skill's own declaration that the model must not call it and the user's custom presets. The unverified third-party desktop, cookie change and Windows archive-swap helper problems stay separately unconfirmed, and no claim is made that they are fixed.

> Troubleshooting / compatibility entry: [troubleshooting.md#t-lock](troubleshooting.md#t-lock)

<a id="v1-6-63-drift"></a>

## 1.6.63: Drift decision (taken from the general part of upstream 1.1.83)

- Target file present, marker absent, no anchor matching → `drifted` (it used to be `skipped`, a soft success and a fake green status page).
  `patchStatusReady("drifted")` is false, the panel shows "anchor drift" and the self-check counts it as an anomaly.
- A self-marking patch (the pattern contains `[dsh-purge]`) and a patch declaring `silentWhenMissing` (#76) are still `skipped`.
- A `fileOptional` target drifting does not drag the whole patch along.
- `ensureHostClean` no longer ignores `pattern_not_found`.
- Not taken: NEXT recognition, allowBuilds/pnpm, an empty `[]` cordis.patch, a subagent inheriting the parent preset (conflicts with the #53 contract), and redteam default cleanup.

> Troubleshooting / compatibility entry: [troubleshooting.md#t-drift](troubleshooting.md#t-drift)

<a id="v1-6-64-expect"></a>

## 1.6.64: The expect hit-count contract and the capability audit

- `{ pattern, replace, expect: N }`: when the actual hit count differs from N (including 0) the whole write is rejected and `hitMismatch {patch_id, expected, actual, file}` is returned; the apply path records `hit_mismatch:expected!=actual` and counts it as not applied.
- The real-machine probe `test/expect-contract.test.mjs` requires every literal anchor to occur exactly once in the original host (preferring `.dshpurge.bak`); a new anchor has to be narrowed or declare an expect.
- In complete mode the injection section is ordered before the official section (`[...dshPurgeSections, ...dshPurgeRest]`), and an old host has a dedicated migration pattern.
- Audit semantics: compared against upstream 1.1.83 by name, 72 replacements are verbatim identical and 6 are strengthened; upstream's own #18/#19 are context protection (not gates) and are not enabled.

> Troubleshooting / compatibility entry: [troubleshooting.md#t-drift](troubleshooting.md#t-drift)

<a id="v1-6-65-optin"></a>

## 1.6.65: Optional patches that are off by default (#18/#19)

- A patch can declare `disabledByDefault: true`; it is only applied when `extraPatches` in `tuning.json` lists its id.
- CLI: `purge-community patches [list|enable 18,19|disable 19]`; after toggling you must **click "Apply" once** and then exit and reopen.
- Status: `disabled` means "switched off by choice", `patchStatusReady("disabled")` is true, and the self-check counts it as explicitly not applicable and does not report red.
- The apply summary uses the same semantics: `disabled` belongs to the soft passes (`ALWAYS_SOFT_STATUSES`) and is not counted in `failed`, so the panel no longer reports "N items failed (#18,#19)" after every "Apply". A genuine failure (a write error, an anchor miss) is still counted.
- The current opt-in list:
  - **#18 repeated-call reminder off**: the benefit is a clean prompt in a tool loop; the cost is that the model may retry the same place over and over with nothing reminding it.
  - **#19 tool-result pruning off**: the benefit is that the complete tool output can be read (large files/long logs/full diffs); the cost is linear context growth, hitting the ceiling sooner, being more expensive, and a long session drifting off topic more easily.
  - Neither **unlocks any gate**; they only change context management, and both are off by default.

> Troubleshooting / compatibility entry: [troubleshooting.md#t-optional](troubleshooting.md#t-optional)

<a id="v1-6-66-host"></a>

## 1.6.66: Current-host diagnostics and Windows archive-swap errors

When a desktop process carries only `--updated`, a read-only diagnostic can inspect that process's `resourcesPath` after package-identity verification; do not widen the install/write target because of it, and do not scan other installations globally. The running entry point can be provided by Electron's `app.getAppPath()`, but the presence of `app` on disk does not mean the current process has loaded it. Unknown, cross-instance, read failure and genuine absence keep being reported.

A Windows archive swap keeps waiting only for a real sharing/lock conflict; any other error keeps `detail`, the HRESULT and the available Win32 error code. Do not disable Defender, overwrite the original backup, or hide a failure behind an automatic restart. The specific cause of the #118 stall still needs the user's redacted log to confirm; this round does not mean the NEXT desktop release of #102 is fully compatible. Details in the [verification record](docs/host-diagnostics-118-119.md).

> Troubleshooting / compatibility entry: [troubleshooting.md#t-windows-repack](troubleshooting.md#t-windows-repack)

<a id="v1-6-67-net"></a>

## 1.6.67: Update networking and credential protection (#122)

A failed update-proxy probe does not mean GitHub has received a request. Windows reads `reg.exe` read-only first and only then uses PowerShell if needed; do not switch off the TUN yourself, change the system proxy, or ignore the failure and go direct. A transient error such as a reset connection is retried at most twice and is still bounded by the original timeout; HTTP, authentication, certificate, permission and SHA256 errors have to be kept and their root cause handled.

The token in `update-channel.json` is not echoed back and is not written to a log; on the first read of an old Windows file the DACL is tightened, and the new credential is written only after the protected file has been created. If the protection fails it reports an error and does not degrade into a plaintext world-readable file. Do not delete the old configuration, switch Defender off or add an allow-list just to make the update show success. Behaviour preferences, prompts, rules and host patches are unchanged, and nothing may be restarted automatically after installing. The measured entry point and limits are in the [#122 maintenance notes](docs/update-channel-122.md).

> Troubleshooting / compatibility entry: [troubleshooting.md#t-update-net](troubleshooting.md#t-update-net)

<a id="v1-6-69-integrity"></a>

## 1.6.69: Restore integrity, unpacking boundaries and lifecycle

- An empty or non-regular-file host source backup must not overwrite the original file; the error contains the backup path and a failed backup is kept. Do not delete backups to fake a successful restore. A failed atomic replacement keeps the current file, and permissions follow the existing file (or the backup's permissions when the target does not exist).
- When an ASAR entry, data range or link target is abnormal, the whole unpacking fails and the installation in use is kept. Out-of-range entries must not be ignored, and a link-creation error must not be swallowed before continuing the archive swap. A resource path has to pass both the literal path and the real link-target verification.
- After the plugin is disabled/uninstalled the old callbacks become invalid, and only that instance's own global entry points are cleaned up. An old instance cannot clear a new instance's callbacks; the user prompts, the configuration and the host disk patches are not deleted because of it.
- Errors of `apply` / `revert` are reported with a non-zero exit code; check the output and the failed items first, because a restart cannot repair a failed write. An optional item that is switched off deliberately follows the existing semantics and adds no new false report.
- The list performance optimisation keeps the detail fields, the order and the existing length limits; a failed statistics read has to keep the error and must not show zero.
- The maintainer uses `PURGE_ELECTRON_EXEC=<isolated runtime> npm run test:maintenance:electron`; with no explicit runtime it stops and does not fall back to the official application. The acceptance scope and the Windows Defender block are in the [maintenance record](docs/maintenance-integrity-169.md). The maintainer was aware of that block this time and explicitly asked for the release, so the release notes keep the failed real-machine acceptance; the decision must not be described as the problem being fixed, and protection must not be switched off, an allow-list added, or a component test described as a complete pass.

> Troubleshooting / compatibility entry: [troubleshooting.md#t-integrity](troubleshooting.md#t-integrity)

<a id="v1-6-70-modules"></a>

## 1.6.70: Host diagnostics and module migration

Instance diagnostics gather evidence uniformly from an explicit target or the current process entry point and do not scan another installation as a substitute. When the comparison target is not located it reports unknown_target; a missing component or a read failure keeps the original evidence. NEXT is a separate, unverified host family, and a package-name recognition or a successful disk write must not be taken as proof of full runtime compatibility.

The maintenance-module split keeps the existing exports; the functions and constants the old settings migration needs move with their callers, and an unknown template still stops and reports. The httpServer/webServer contract problem of #127 is not merged; do not add an unverified service alias on your own or take an HTTP-listening port as the consumer starting normally.

An upgrade keeps the existing install entry point and data directory, does not change the user prompts, settings or presets, and does not restart automatically. The Defender full-rollback block on the affected Windows 4090 is still unresolved, see the [release scope](docs/releases/1.6.70.md).

> Troubleshooting / compatibility entry: [compatibility.md#c-unknown](compatibility.md#c-unknown)

<a id="v1-6-71-counts"></a>

## 1.6.71: Diagnostic counting and the 0.2.2-rc.1 boundary

The diagnostic panel shows drifted, disabled and partial explicitly, and the counts are initialised to zero; do not interpret the whole difference between the denominator and the applied count as functional damage, and do not turn drift into success just to clear a warning. The disk summary and the grouped summary use different display granularities.

0.2.2-rc.1 is still not fully adapted. The six old patches #14/#17/#60/#62/#67/#74 keep their original definitions and are not fixed yet. The native message-turn contract tests pass, but an exception from a callback missing its messages should still surface: the error must not be swallowed and the input must not be dropped. The actual test scope, the other two old anchors and the unconfirmed items are in the [diagnostic record](docs/maintenance-022-diagnostics.md). Patches must not be applied automatically and the user's DSH must not be restarted.

> Troubleshooting / compatibility entry: [compatibility.md#c-boundary](compatibility.md#c-boundary)

<a id="v1-6-74-messages"></a>

## 1.6.74: Preserved messages and ordinary prompt errors

`PURGE_INVALID_PRE_STEP_DECISION` means the message field a callback returned does not meet the contract, and that callback has to be located; do not fill in an empty array to pretend the round is complete, and do not replay the rejected task. A prompt-assembly failure keeps the original error and does not send an empty prompt or empty the tool list. Once the provider recovers, a normal request can be attempted again.

The message/prompt fix handles data integrity in the plugin runtime layer. It also corrects the #67 newline-escaping error and migrates only the known corrupted artifact without changing the original message-length condition. The host adaptation of 1.6.73 is a separate batch of changes and is not part of the verification conclusion here. The real module tests for ordinary prompts and the boundary are in the [test record](docs/native-input-integrity.md). No user configuration is changed, and nothing is applied or restarted automatically.

### Old-entry import failure: locate it first, then migrate while preserving configuration

`Cannot find package 'dsh-purge'` cannot be judged a duplicate installation from the package name alone. First verify the home/profile, bundle, dependency aliases and actual package manifest/link of the process that reports the error. An old dependency alias that resolves to the community package is still supported.

If a manual insert and a bundle entry are confirmed to be duplicates, keep the original config field by field after a backup (including prompts, unknown items, false and empty strings) and merge them into a same-ID configuration override; when there is a conflict or an unknown entry field, stop and check first. Remove only that confirmed duplicate and keep the other plugins in the insert; do not delete by prefix such as dsh-purge-redteam and do not edit the installed bundle. When the native error is still there, investigate it as the complete exception and do not keep blindly deleting. Details in [installation troubleshooting](INSTALLATION.md#startup-warning-cannot-find-package-dsh-purge).

An archived example keeps its original text with the warning right next to it. `check:docs` parses fenced YAML examples and recognises an old module entry with or without quotes, without mistaking an ordinary prompt or an error message for an install entry; the corresponding regression is `test/install-docs.test.mjs`. The migration/rollback configuration preservation regression is `test/market-migration.test.mjs`, and both are part of the default test run.

### 1.6.73 startup syntax error

If the core agent-loop import reports `Missing catch or finally after try`, first check whether the source file contains a literal backslash-n between the two lines of #67. 1.6.74 fixes the template and migrates exactly this one known corrupted artifact; it must not globally replace every backslash-n with a newline. Back up before repairing and run a syntax check over the complete module afterwards. Do not judge success merely because a patch marker is present, and do not automatically disable every third-party plugin just to repair this one module. This fix changes no permission decision; DSH is not restarted automatically.

> Troubleshooting / compatibility entry: [troubleshooting.md#t-startup](troubleshooting.md#t-startup)

<a id="v1-6-75-target"></a>

## 1.6.75: Target installation, marketplace and mirror

- #130: the install entry point supports both the old `dsh-desktop-host/lib/cli.js` and the new CLI declared by the `@deepseek-ai/dsh` manifest. When the new shell has `harness-node-entry.mjs` it is used. Do not find another host from the cwd, a profile dependency or the user directory as a substitute; an invalid explicit target has to report an error. The old CLI defaults to desktop and the standalone dsh CLI defaults to web; an existing custom profile must be passed explicitly, and the user configuration must not be moved or rebuilt.
- The read-only recognition of an archive and a writable target are separate: `sealed_host:true` means app.asar has been located but not yet unpacked, which does not mean the patches are loaded. When an existing app directory is missing a component it is still reported as missing, and the archive's healthy files must not mask the fault. Recognising the host does not mean every patch is adapted.
- #132: `mirrorUrl` is stored in the existing update-channel.json and can hold a complete HTTPS prefix or `gh-proxy.org`; this is an optional channel and no public service is enabled by default. An explicit empty value switches the mirror off; an old file that does not declare it inherits PURGE_GH_MIRROR. The proxy and the mirror can be used together and only affect update requests.
- The mirror covers the release query, the raw metadata and the archive transport; the GitHub token is not sent to the mirror or to a redirect it causes. Before installing, the official API digest / SHA256SUMS has to be obtained through GitHub (possibly via the existing update proxy); on failure the install stops, and a package and digest both served by the mirror must not be taken as independent proof of origin, nor may TLS/SHA256 be switched off.
- #137: the marketplace index reads manifest.dsh.compatibility.dsh per release; a historical version with no declaration keeps the original restriction. Refreshing the index is enough to read the new range; there is no need to uninstall the plugin, change the user compatibility exemption or restart the application.
- This round does not change the host patch definitions or the user settings and does not apply/restart automatically. An isolated install test does not represent the model behaviour or an acceptance of every GUI function.

> Troubleshooting / compatibility entry: [troubleshooting.md#t-install](troubleshooting.md#t-install)

<a id="v1-6-81-evidence"></a>

## Evidence ledger (from 1.6.81)

A verbal report uses `claimed` and fills in `source_agent`. The tool records `inferred` by default. Use `redteam_evidence_upgrade` to submit the actually verified result; an ordinary reference and an old reference lacking a verification record are kept and have to be verified separately. When a count or a hash reports an error, handle the ledger anomaly first. An imported file has to be inside the current target directory and can be staged in its `incoming/` sub-directory, or the screenshot content can be passed in directly. A withdrawn question can be queried as `withdrawn`.
