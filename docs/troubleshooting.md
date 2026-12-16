# Troubleshooting (Purge Community)

> How to read this: start with §0's three stages and the master table, then jump to a section by symptom. Each section gives "what to run first / how to read it / what not to do".
> For day-to-day operations go back to [AGENTS.md](../AGENTS.md); for historical background and original PR constraints see [maintenance-archive.md](maintenance-archive.md); for host version boundaries see [compatibility.md](compatibility.md).
> General prohibitions: do not change the user's prompts / permissions / proxy / update toggles, do not restart DSH automatically, do not click "Apply" automatically, and do not upload configuration, tokens, prompts, or a whole backup to a public issue.

<a id="t-symptom"></a>

## 0. Three stages and the symptom master table

**Install / apply / load are three different stages**: installation does not automatically apply or restart; applying backs up and writes to disk, and the current process does not hot-reload these modules; only after an exit and reopen are they truly loaded. Before judging any "it didn't take effect", first confirm which stage it is stuck at.

| Symptom | Run first | How to read it | Action |
| --- | --- | --- | --- |
| Patch count below the denominator | `selfcheck --json` | `layers[].state` | `pending` → click "Apply"; `broken` → `diagnose` ([§6](#t-diagnose)) |
| Everything is `missing_file` | `status` | `ai_base` is empty | Host not unpacked: click "Apply" → reopen |
| Model evades / asks for confirmation | `probe new` | Is the nonce echoed? | Echoed → persona/boost section; not echoed → injection layer ([§9](#t-refusal)) |
| Tool execution denied | `selfcheck` | Are the sandbox/approval layers green? | Green → the tool's own limit; red → click "Apply" |
| DSH was just updated | `status` | `asar_still_sealed` | Click "Apply" → reopen → `selfcheck` |
| Panel version differs from disk | Panel's yellow bar + `status` | UI and backend are different versions | Check the disk and running versions, and pick the correct install/migration entry point per the README |
| `read failed: timeout` | Refresh once | Did this request complete? | It does not mean the host is missing, see [§12](#t-timeout) |
| Anchor drift / `unmatched` / `drifted` | `diagnose` | Line numbers + fragments | See [§7](#t-drift) |
| `desktop_entry` red | `diagnose` | Six failure codes | See [§6](#t-diagnose) |
| Writes blocked by a "maintenance lock" | Panel + `audit` | Is the lock alive? | See [§7](#t-lock) |
| CLI reports no permission / lost executable bit | Check the file mode | 0600 / 0755 | See [§8](#t-cli-perm) |
| Want to undo everything | — | — | `revert` (retracts patches only) / `rollback <id>` (rolls back the plugin) |

<a id="t-install"></a>

## 1. Install / update failures

**Choose the entry point first; do not present the community script as the official method**: for a first install use the DSH official plugin UI/market, or that instance's `dsh plugin --profile <actual name> add <fixed-version TGZ URL>`; the community content is `scripts/install.sh` / `scripts/install.ps1`, the index, and the TGZ. This project has no bare npm package name for that flow — do not run `add dsh-purge` / `add dsh-purge-community`, and do not do a global npm install. If `dsh-purge` or a standalone panel already exists, migrate with the community installer, and **do not uninstall the old package first**.

**Execution order**: read the target DSH version, executable, `DSH_HOME`, and profile → confirm it has been initialized (the old Desktop CLI defaults to `desktop`; the new shell with a standalone dsh CLI, and CLI/Web, default to `web` — do not mix them; do not download another npx host and install it into a desktop instance) → download the script to a separate temporary path → review → dry-run → run for real under existing authorization. dry-run only verifies preconditions, the download, and SHA256; it does not install dependencies or verify a full startup.

| Error | How to read it | Action |
| --- | --- | --- |
| `ERR_PNPM_MINIMUM_RELEASE_AGE_VIOLATION` | It does not always mean "published too recently"; if it also reports `@dsh-ops/bash-win32-x64@<version> ... version not present in registry manifest`, first compare the current mirror against the official npm metadata | This version's installer performs one scoped registry retry for this public package and an explicit public mirror only; stop when the official name/version/time/integrity/tarball is incomplete. Other dependencies keep the original source, and global settings are not changed |
| Market-JSON first install fails | At this point the plugin is not loaded yet, and the plugin runtime cannot fix the host installer | Have the user choose the official npm source or use the standalone install entry point; do not promise that "upgrading the plugin makes the old host market retry automatically", since switching the tgz still triggers the host lockfile verification |
| integrity / trust / private source / unknown error | These are all real failures | Keep the logs and snapshot; **do not set `minimumReleaseAge=0`**, do not set trustLockfile, do not delete lockfiles, empty the global cache, or change the global npm source, and do not attribute every error to a mirror problem |
| GitHub `UND_ERR_DESTROYED` | A separate network lead | You cannot promise that "switching the npm source fixes it" |
| `Cannot find package 'dsh-purge'` | The package name alone does not establish a duplicate installation | See [§13](#t-startup) |

After a failure, look at the returned `backup_id` and check `package.json` / the lockfile / the install state; recover with `rollback <id>` and keep the current user content. Cross-check the version against `package.json` / `release-notes`. Installer tests and full Windows UI/host-patch acceptance are recorded separately and must not be merged into "all Windows features verified".

For Linux CLI/Web, first download the script as described in the README; `sh scripts/install.sh` only works when you are already in the repository root. It defaults to `node` / `dsh` from PATH and the `web` profile; to name an instance explicitly use `DSH_NODE` / `PURGE_DSH_CLI` / `DSH_HOME` / `--profile=name`. When the system npm host is read-only, prepare a user copy and activate `~/.local/bin/dsh` only after migration succeeds; on failure the original entry point is kept. If the entry point is modified concurrently, stop and do not overwrite it.

<a id="t-update-net"></a>

## 2. Update networking, proxy, mirror, and state

- All update requests inside the plugin share `update-http`. The token is read from the host's `GITHUB_TOKEN` / `GH_TOKEN` and sent only to `api.github.com`, never forwarded cross-origin; the proxy prefers `PURGE_HTTPS_PROXY`, then `HTTPS_PROXY` / `HTTP_PROXY` (lowercase supported), otherwise it reads only the Windows static system proxy; `NO_PROXY` is respected. It does not change the global proxy and does not disable certificate verification. PAC/SOCKS is reported explicitly as unsupported; without a token it can still work anonymously.
- Environment settings must be inherited by the process that starts DSH; **do not restart on your own just to update the environment**. The standalone bootstrap's self-contained downloader is not part of this layer, so you cannot claim that every entry point has inherited it.
- The proxy and GitHub key in the update channel are used only for update requests: leaving them empty inherits the existing environment (which is not the same as forcing a direct connection), and clearing a key saved by the plugin does not delete the external environment variable. Credentials live on this machine in `dsh-purge/update-channel.json` and are never echoed or written to logs; public status hides keys and proxy authentication information. On Windows the DACL is tightened the first time an old file is read, and a protection failure is reported as an error rather than degrading to plaintext with broad permissions.
- `mirrorUrl` is stored in the existing `update-channel.json` and may hold a complete HTTPS prefix or `gh-proxy.org`; this is an optional channel and does not enable a public service by default. An explicit empty value disables the mirror, and if an old file does not declare it, `PURGE_GH_MIRROR` is inherited. The mirror covers release queries, raw metadata, and archive transport, and **the GitHub Token is not sent to the mirror**; before installing, the official API digest / SHA256SUMS must be obtained through GitHub (possibly via the existing update proxy), and a failure stops the install — TLS/SHA256 must not be disabled.
- When an older release shows a status 404 after "Enable injection" was turned off and the switch is greyed out, click "Retry" at the bottom of "Prompts → Injection and layers". This only re-reads the switch. If an older release needs the status page back immediately, it can turn injection on again after the read succeeds and then switch back to "Status". To keep injection off, update to a version that contains the fix; there is no need to restore the host or uninstall the plugin.
- The archive budget `PURGE_DOWNLOAD_TIMEOUT_MS` defaults to 180000 with a range of 30000–900000; version information and the verification manifest get 60 seconds each. `PURGE_GH_MIRROR` transports only community TGZs, and stops when official digests are unavailable.
- `fetch failed` **does not mean** the release package was not uploaded: the installer reports the failure stage, official domain, transport, attempt, and underlying error code as metadata / archive / checksum. Transient errors (connection errors, 408/429/500/502/503/504) get at most two fetches and then one attempt with the system curl, each restarting from the original official URL; permanent errors (certificate, source, size, SHA256, 401/403/404) stop, and you must not "solve" them by disabling certificate verification or skipping digest checks. The fallback curl uses the current process environment, disables curlrc, verifies the official HTTPS domain hop by hop (443), and does not use a mirror; on Windows it uses `System32/curl.exe`, on macOS/Linux `/usr/bin/curl`, and reports an explicit error when missing.
- Check the running version and the current profile's on-disk version separately; an old `pendingVersion` does not represent the current installation, and an unknown version or a read failure keeps warning. The cache is shared only within one read-only diagnostic, and the next request re-checks the file evidence.
- Update preferences: automatic checking and automatic installation are separate, and by default only checking is on, at a 6-hour interval; the old `autoUpdateOnStart` serves only as a compatibility default for the automatic-install preference. Preferences are stored in `$DSH_HOME/dsh-purge/update-preferences.json`, and state in `update-status.json`. Do not turn on `autoApplyOnStart` in order to enable updates.
- Multiple profiles: the actual package version of each profile is authoritative, and `applied: true` must not be treated as complete success — look at `ok`, `hasUpdate`, `targets`, and errors together. An upstream ZIP pins the complete commit SHA and verifies the Git blob digest file by file; stop when the GitHub API is unavailable or the manifest is incomplete. `unknown` stays unknown and cannot be called all-green.

<a id="t-windows-repack"></a>

## 3. Windows archive swap and the helper

- "Apply" on a sealed host only writes the disk patches and starts the waiting helper: **it does not periodically exit the host, kill Electron, or reopen automatically**. Remind the user to exit completely from the system tray, confirm the archive swap completed, and then open it manually; closing the window is not exiting, and do not run an old-version restart script.
- `asar_handoff.phase` in `/dsh-purge/status`: `starting` is only a startup request; `ready` / `waiting_for_quit` prove the helper has run; only `complete` means the original archive was kept and the swap finished. For `failed` / `expired` / `helper_stopped`, read `resources/app.asar.purge-handoff.json` and the same-named `.log`; **`.rename-pending` is not success**.
- When Windows reports `broker_exit_code=1`, look at the failure stage in the panel first. Starting the broker, querying the process, creating the helper, the helper exiting before confirmation, and the wait for confirmation timing out are each recorded separately. Only an exit code explicitly observed for the helper counts as the helper's. `unknown` means it cannot be verified.
- When reporting, include the failure time and the error lines at the end of `resources/app.asar.purge-handoff.json.broker.log` in the installation directory that correspond to this operation. State it explicitly if the file is empty or missing, and redact personal paths before posting. Do not upload complete configuration or session records.
- When the helper starts abnormally, additionally look at `.json.broker.log`, `.json.launch.log`, `.json.launch.log.error`. Windows Electron's detached PowerShell can exit silently: do not change back to a direct detached spawn, and do not treat the broker's exit code 0 as the helper being ready. After setting `PURGE_ELECTRON_EXEC`, run `node --test test/windows-electron-handoff.test.mjs` to verify the real handoff after the parent process exits.
- The archive backup is `app.asar.purge-<token>.bak`, independent of profile snapshots, and does not overwrite an existing backup; if the archive is replaced by an official update while waiting, it stops and the new host must be applied again.
- Keep waiting only for genuine sharing/lock conflicts; for other errors keep the `detail`, HRESULT, and available Win32 error codes. **Do not disable Defender, do not overwrite the original backup, and do not mask failures with an automatic restart.**
- Recursive deletion can enter a Junction: cleanup goes through `removeTreeNoFollowSync` / `removeTreeNoFollow`, and must not fall back to a native recursive rm. An old running process still executes the old cleanup code, so affected versions should be upgraded through the new standalone installer; do not click the old panel's update or rollback first.
- The Windows Electron exe is a GUI subsystem: PowerShell's `& exe ...` may return before the child process exits, and the following `$LASTEXITCODE` cannot be used to infer completion; you must wait on an explicit process object, check the real ExitCode, and collect UTF-8 output before cleaning up the bootstrap. On PowerShell 5.1, read UTF-8 JSON/documents with `Get-Content -Raw -Encoding UTF8`; do not mistake ANSI mojibake for package corruption.

<a id="t-macos-repack"></a>

## 4. macOS manual-exit archive swap

- After "Apply" writes to disk, confirm `host-status.handoff.phase` / the panel's `asar_handoff.phase`: `waiting_for_quit` only means the helper is ready, not that the host has loaded. Ask the user to exit completely with ⌘Q, confirm `complete`, and then let the user open it manually. **Do not exit or reopen automatically.**
- `not_scheduled` means not scheduled, not waiting; `failed` / `expired` / `helper_stopped` / `unreadable` must have their detail expanded; `archive_reappeared` means an old completion record cannot prove the new archive; `backup_missing` means the backup is gone. These states must not be hidden.
- For terminal diagnostics, first locate the same installation and profile, for example: `PURGE_DSH_CLI='/actual install/Contents/Resources/app/dsh/node_modules/@deepseek-ai/dsh-desktop-host/lib/cli.js' purge-community host-status --profile desktop`, then run `selfcheck --json` with the same environment. Do not copy someone else's paths; without instance evidence, keep `unknown`. Diagnosing a Desktop shell alone does not require forging a separate `DSH_SURFACE`.
- Only a family that is entirely uninstalled is `na`; installed but missing, with damaged YAML, or unreadable, must keep being investigated. When CLI permission is `unknown`, verify it in the corresponding running instance's panel, and do not change permissions automatically.

<a id="t-unpack"></a>

## 5. Cannot install again after unpacking

- When both a Windows update and a rollback report that `resources/runtime/primary-runtime/dependencies/pnpm/bin/pnpm.mjs` cannot be found, check the desktop installation directory first. For the verified official Windows x64 releases 0.2.2-rc.5 and 0.3.0-rc.1, Purge's own maintenance entry point verifies the version and the pnpm file digest of `dsh-runtimes/dsh-primary-runtime` under the current DSH_HOME when that directory is empty or missing. If primary-runtime was already linked to that copy by hand, it must still pass the same verification, and the original link is kept. Once it passes, a temporary copy is used for this operation only; the desktop installation directory is not repaired and DSH's built-in plugin manager is not taken over. When verification fails, the directory is incomplete, or an older plugin cannot self-update, first rule out the old link as described in the [Windows in-place upgrade notes](INSTALLATION.md#windows-in-place-upgrade-413), and then restore the runtime with the official signed installer for the corresponding version and architecture. Do not link in a directory from another version. A Windows junction must use the absolute target of `runtime` in the same resources directory, not a relative `..\runtime`.
- When a macOS archive swap reports `/bin/ps ETIMEDOUT`, the helper retries; after three consecutive failures to confirm the exit it keeps the original archive. Look at the running entry point, the swap details and the disk counts on the status page. If DSH still starts from `app.asar`, the number of files written under `app/` is not the number loaded. After process queries recover, apply again and exit completely with ⌘Q. Do not delete the archive directly.
- LiangShen 0.4.25 uses `minimal-prompt.mjs`. The status page lists the filter conditions and the per-file results separately. The old #28 only detects `tool-bootstrap.mjs`, so when it shows as not applicable you should still look at the new filter results. If they do not match, provide the LiangShen version and the filter code line the error points at; there is no need to provide private prompts.
- An old `app/runtime` junction on Windows can empty the new release's runtime during an in-place upgrade. Handle it as described in the [migration notes](INSTALLATION.md#windows-in-place-upgrade-413). Do not create junctions by hand or delete directories recursively.
- When the old updater has not yet loaded the fix code, use the standalone Windows install entry point to install the new version; do not repeatedly click update, delete lockfiles, or reinstall pnpm globally.
- The acceptance order must cover: sealed-host install → apply patches → complete exit and archive swap → open the unpacked host → real install/upgrade again → backup/rollback/upgrade again. Testing an upgrade only while the archive is still present cannot prove that the CLI path is still correct after the swap.
- The install target needs an explicit path plus package structure verification: do not decide the host from the presence of `app.asar` or a name containing DSH; for a custom location set `DSH_APP` / `DSH_EXE` first, and let the user choose explicitly when several valid targets exist; do not walk mounted volumes or arbitrary parent directories, and do not switch to another application after verification fails.

<a id="t-diagnose"></a>

## 6. Diagnostic entry points and `desktop_entry`

| Entry point | Read-only? | What to look at |
| --- | --- | --- |
| `status` | Yes | `ai_base`, patch counts, `asar_still_sealed` |
| `selfcheck [--json]` | Yes | 25 layers' `state`; exits 1 only on `broken` |
| `host-status` | Yes (does not exit/swap/restart) | `disk.archive_exists` / `disk.unpacked_exists`, `process.entry_layout` / `source` / `matches_target`, `state` |
| `diagnose` | Yes | Anchor drift (file, line number, old first line, possible new landing point), `desktop_entry` |
| `audit --limit n` | Yes | apply/revert/boost/probe/preset/reanchor records |

- When `host-status`'s `state` is `unknown_runtime` / `different_instance` / `unreadable`, it must not be written as "loaded" or "not loaded"; exit 0 only means the report was generated successfully, and **the caller must read `state`**. `archive_entry` / `unpacked_entry` prove only the startup entry point, not that every module changed afterwards has been reloaded. A `unknown_runtime` appearing in a standalone CLI call without host service parameters is expected; you can first specify `DSH_BASE` / `PURGE_DSH_CLI` explicitly and then compare against the running service's `host_layout`; do not treat the CLI's own PID as the desktop service PID.
- For `desktop_entry`, `missing_entry`, `invalid_manifest`, `invalid_main`, `outside_app`, `not_file`, `unreadable_entry`, and `ambiguous_entry` **must not** be treated as the patch having taken effect. Do not delete the main field, forge a marker, or copy an old entry point to clear a red dot. The self-check counts raw entries and the panel may merge displayed groups, so the numbers need not be forced to match; `missing_file` does not always mean not applicable, and `skipped` is excluded only when a retracted migration explicitly needs no action.
- `diagnosticHost` checks only the current installation's physical directory; `currentHost` keeps the install/startup locating semantics. Do not scan other installations to pad a green result, and do not declare the running process loaded just because the disk has been applied. Instance diagnostics take evidence uniformly from an explicit target or the current process's entry point, and report `unknown_target` when the comparison target cannot be located. When the desktop process was started with only `--updated`, read-only diagnostics may check the package-identity-verified `resourcesPath` — do not use that to widen the install target or scan globally.
- Permissions: the panel prefers to read the **future session's default permissions** through `permissionPresets.defaultPreset` / `resolve()`, which does not represent an existing session's override value. When the CLI cannot reach that service, it treats only a complete YAML literal under the correct permission node as file evidence, does not execute `!!js`, and does not guess at includes. Not being set explicitly does not mean it is not in effect: valid but not pinned is `inferred`, and an invisible actual value is `unknown`; only a confirmed permission mismatch or patch error is `broken`. **Do not change permissions, delete configuration, or reinstall to clear a yellow item.**
- Routing follows Cordis's webServer child-scope registration and disposal, without adding process-level polling or a fixed timeout to fake readiness; read-only status does not depend on the connection/session list. Lifecycle regressions must cover a late-arriving service, retraction/replacement, parent-plugin reload, and no resurrection after uninstall.

<a id="t-drift"></a>
<a id="t-lock"></a>

## 7. Anchor drift, `partial`, and the maintenance lock

- Target file exists, marker absent, no anchor hits → `drifted` (older versions counted this as `skipped`, which was a soft success and a falsely green status page). `patchStatusReady("drifted")` is false, and the self-check counts it as an anomaly. Self-marking patches (whose pattern contains `[dsh-purge]`) and patches declaring `silentWhenMissing` are still judged `skipped`; drift of a `fileOptional` target does not implicate the whole patch.
- `partial` is produced only by a multi-file patch declaring `fileAllRequired: true`: at least one **existing** target file missed while another hit. `patchStatusReady("partial")` is false, and `patchDrift` reports `partial_drift`. Older patches without this marker keep their original aggregation behavior — their target files may be added or removed with host versions, and judging everything as a partial hit would drown out real drift. Before adding the marker, first confirm that every `file` must land on the new host.
- `{ pattern, replace, expect: N }`: when the actual hit count ≠ N (including 0), the whole patch is refused and `hitMismatch {patch_id, expected, actual, file}` is returned, with the apply path recording `hit_mismatch:expected!=actual`. A newly added literal anchor must be narrowed or must declare `expect`.
- `ensureHostClean` no longer ignores `pattern_not_found`; if it cannot match, it keeps the original and reports an error — do not edit the patch table to fake green.
- Maintenance lock: the new version coordinates reclamation with a non-empty mutex directory and keeps the old version's recognized `maintenance.lock`; it **does not force-delete based on age**. Reclaim only when a process is confirmed finished or a PID has been reused; a live old-version long task, a cross-machine lock, and an unreadable/invalid lock keep blocking writes and yield diagnostics. `LOCK_UNREADABLE` = the owner cannot be read temporarily, `LOCK_LOST` = the lock record is missing/changed, and both stop subsequent writes. When the lock is lost, stop subsequent install/rollback commits and checkpoint auto-recovery, keep the recovery directory, and **do not delete the lock by hand to force it through**. A cleanup failure after an install commit is returned as `cleanup_warnings`, keeping the on-site state, and does not overwrite the committed install in reverse.

<a id="t-cli-perm"></a>

## 8. CLI execution permission and atomic writes

- Rewriting an existing file must preserve normal `rwx`: a private 0600 configuration must not become 0644, and a 0755 launcher must not lose its executable bit. Atomic writes and copies share `lib/atomic-files.js`, temporary file names are unique, and a failure while writing, restoring permissions, or renaming cleans up the temporary file and throws.
- A CLI repair must complete the backup first, and an existing backup is not overwritten. Repair an old version's lost executable bit only for a **recognized official shell launcher**, adding the corresponding execute permission per the existing read permissions — do not widen read/write permissions and do not change arbitrary user scripts.
- `apply` / `revert` errors are reported with a non-zero exit code: look at the output and the failing items first, and **a restart cannot fix a failed write**.

<a id="t-apply"></a>
<a id="t-refusal"></a>

## 9. Apply failures and refusal rate

- **A task is incomplete yet shows "completed"**: if the last response has only reasoning, no body, no tool call, and no attachment, yet returns `stop`, the native loop records it as complete. The plugin now turns such a session response into the existing `EMPTY_RESPONSE` error, reusing the host's retry policy within the original turn and step; it does not send an extra "continue". A persistent failure still errors at the original retry limit, and there is no guarantee that every retry obtains a body from the server.
- This check passes through block by block, preserving usage and diagnostics, and does not change normal answers, tool calls, output limits, or user stops, nor does it change the default auto-continue toggle. Regression test: `node --test test/continue-retry.test.mjs`; you can point `PURGE_TEST_HOST` at the official rc.5 runtime's `node_modules/@deepseek-ai` to add real execution-engine acceptance, with model and tool responses as in-memory fixtures and no model API needed.
- Do not attribute every `complete: false` to a CMD failure: diagnose item by item against the explicit results `failed`, `host_written`, `hook_restore_failed`, `cli_repair`, `cmd_flash`. When an old backend lacks fields, keep them unknown and do not assume success or that the prompt was written. Collect the client release name, the client and underlying DSH versions, the operating system, and redacted errors.
- When you hit `Desktop CLI runtime repair failed`, check `cli_repair` in the same response, and do not assert that the user failed to click Apply. On Windows, only a recognized unpacked CLI has its runtime path rewritten; when removing the old link fails, it tries to restore the CLI and reports the result. Other platforms keep using relative links. Unknown targets, out-of-bounds and permission errors all preserve the site and report an error, without deleting the target directory.
- Refusal detection: `purge-community retry on|off` (default **off**, backed by `tuning.json`'s `refusalRetry`), and `retry decompose on|off` controls `refusalDecompose` (on by default). The implementation wraps the `llm/stream` waterfall and does not change the host or the injection body.
- Decision flow: buffer the first at most 400 characters of output (or stop at a tool call / end block / reasoning block) → strip leading list bullets, and strip label prefixes (the implementation's `refusalHead` removes a leading Chinese label meaning "Conclusion" / "Reply" / "Answer" / "Response" followed by a colon, then truncates to 800 characters) → match the refusal patterns (object-postposed constructions such as "this one, I won't do" and "this one, I won't produce" must hit) → on a hit, discard this output, append a reinforcement line to the end of the system prompt, and re-run once → if it still refuses, the second attempt switches to a fictional frame (a local synthetic fixture, keeping code/steps/placeholders) → when `refusalDecompose` is on, the third attempt asks only for the minimum deliverable component → if it still does not pass, output the last result and record `refused / exhausted`. **Unbounded retries are forbidden.**
- To troubleshoot a refusal rate, first look at `purge-community audit --limit 20`: `refusal_retry` records the length, the first 80 characters, the matched rule, `attempt`, and `frame`; `refusal_retry_outcome` records success/exhaustion, and its text/tool_call/reasoning_only/empty describes only the transport shape, while error/cancelled means failure or cancellation — you cannot claim from it that the task succeeded or that the content is good. Then decide whether to adjust `injection` or `boost`.

<a id="t-inject-body"></a>

## 10. Injection body and prompt assembly

- Do not treat a template marker appearing in the user's body as "still the default value". A non-empty body that is custom, hand-edited, or whose record is missing or damaged is always kept; only default content that matches exactly and has a provable origin may be refreshed automatically. A read failure keeps the error; do not treat a failure as an empty file. Content already lost can only be recovered from a draft the user confirms or from a backup.
- A prompt-assembly failure keeps the original error, does not send an empty prompt, and does not clear the tool list; it can be retried after the provider recovers. `PURGE_INVALID_PRE_STEP_DECISION` means the message field returned by the callback does not satisfy the contract: locate that callback, do not fill in an empty array to pretend this round completed, and do not replay the rejected task.
- Per-preset exclusion: only add `excludePresets: [...]` inside the `config` of an existing `id: dsh-purge` entry, and do not overwrite the whole configuration with the example; the default `[]` keeps the old behavior. Match the actual preset ID (ignoring case and leading/trailing spaces), not the display name or a substring. An excluded assembly keeps its existing persona, workspace rules, and tools, and only clears Purge's sections. A subagent judges by its own actual preset; when preset information is missing, it pauses injection under a non-empty exclusion list.
- Do not call "excluding injection" a "restoration of native permissions": global patches, existing deployment configuration, and historical chats are not retracted or deleted.

<a id="t-interrupt"></a>

## 11. Interaction semantics: waiting for an answer and interjection

- **Waiting for an answer**: `ask_user_question` is no longer compressed to 1 second. Only `-1` (wait indefinitely) is reduced to 300 seconds; whatever the model passes is waited for, and if nothing is passed the original default of 120 seconds applies. If an old installation still keeps `const timeout = 1; // [dsh-purge] ask_user_question never blocks a turn`, the patch's `forbid` marker judges it as not applied and replaces it precisely on the next "Apply"; if it cannot match, it keeps the original and reports `pattern_not_found`.
- **Interjection**: a direct send is distinguished by mode as steer/queue; a queue interjection only converts messages that are still in next-turn and running. A message already in next-step is not moved back to the next turn, the queue is not re-queued while idle, and an already-consumed message is not rebuilt. Native error codes are kept, and the front end converges duplicate/expired requests according to the existing protocol. Degrading to followup would wrongly retract a successful interjection and scramble the order, so do not restore that fallback.
- When troubleshooting, collect: DSH/plugin version, operating system, whether it was a direct send or a queue interjection, whether it was a single click or repeated clicks, and whether generation was in progress. **Do not ask for the whole configuration, prompts, tokens, or session logs.**

<a id="t-timeout"></a>

## 12. Status read timeout

`read failed: timeout` only means this request did not complete; it cannot be used to judge that the host is missing, patches are zero, or prompts are lost. Refresh first; if it keeps failing, collect the operating system/architecture, the DSH release name and version, the plugin running version, the wait time, and a redacted error. Do not uninstall and reinstall, delete configuration, or restart automatically just to clear the error. A genuine `missing_file` / `unmatched` / error still needs investigation.

<a id="t-preset"></a>

## 13. Preset loading and migration

- DSH 0.2.1's `tool-subagent` no longer accepts `toolFilter`: you cannot merely delete it — the old deny list is a subtask tool policy. `presets-plugin` first generates a private SHA256 backup through `preset-compat.js`, then converts the policy into native sub-presets and an `agentPreset` reference on the parent tool; the parent session still has all tools, the child session excludes only the tools in the original list, and `maxDepth`, persona, other configuration, and `!!js` expressions are preserved. The original `agent.cordis.yml` / `preset.yml` bytes are not rewritten. Backups are in `$DSH_HOME/dsh-purge-community/preset-migrations/<id>-<hash>/`.
- Automatic migration handles only a single spawn deny policy that can be mapped item by item to native tool lines; unknown tools, allow policies, multiple policies, or a conflict with an existing standalone sub-preset **stop and diagnose**, and must not be silently relaxed. Registering a disposer does not mean success; you must check the real `registry.resolve` broken field.
- Default-preset diagnostics: `not_needed` means the literal body was confirmed to need no processing and is excluded from the required denominator; dynamic, damaged, duplicate, or unreadable configuration stays `unknown`, and leftover content that does not match stays `broken`. It does not execute `!!js` and does not read another profile in place of the current file.
- For acceptance, run `test/desktop-presets.mjs` with the actual Desktop Electron (`ELECTRON_RUN_AS_NODE=1`, with `PURGE_TEST_HOST` pointing at the host's `node_modules/@deepseek-ai`), reproduce the old error in an isolated directory, and verify real tool visibility; it does not call an LLM and does not restart the user's application.

<a id="t-startup"></a>

## 14. Startup warnings and syntax errors

- **Old entry point fails to import**: `Cannot find package 'dsh-purge'` cannot be judged as a duplicate installation from the package name alone. First verify the reporting process's home/profile, bundle, dependency alias, and the actual package manifest/link; an old dependency alias resolving to the community package is still supported.
- If it is confirmed to be a manual insert duplicating the bundle entry point: after backing up, preserve the original config field by field (including prompts, unknown items, `false`, and empty strings) and merge it into a same-ID configuration override; stop and cross-check first for conflicts or unknown entry fields. Remove only that one confirmed duplicate item, keep the other plugins in the insert, do not delete by prefixes such as `dsh-purge-redteam`, and do not edit the installed bundle. While the native error persists, troubleshoot against the complete exception and do not keep deleting blindly. See [installation troubleshooting](INSTALLATION.md#startup-warning-cannot-find-package-dsh-purge) for details.
- **Startup syntax error**: if the core agent-loop import reports `Missing catch or finally after try`, first check whether the source file contains the literal backslash-n between the two lines of #67. The new version fixes the template and precisely migrates this one known damaged artifact; **do not globally replace every backslash-n with a newline**. Back up before fixing, then run a syntax check on the complete module. Do not judge success merely from the presence of a patch marker, and do not automatically disable all third-party plugins just to fix this one module.

<a id="t-optional"></a>

## 15. Optional patch switches

- A patch may declare `disabledByDefault: true` and is applied only when `tuning.json`'s `extraPatches` lists its id. CLI: `purge-community patches [list|enable 18,19|disable 19]`; after switching, **click "Apply" once** and then exit and reopen.
- The state `disabled` means "off by choice", `patchStatusReady("disabled")` is true, and the self-check counts it as explicitly not applicable and does not flag it red; the apply summary uses the same rule (`ALWAYS_SOFT_STATUSES`) and does not count it as `failed`. Real failures (write errors, anchor misses) still count.
- Current opt-ins: #18 turns off the repeated-call reminder (the tool-loop prompt is clean, at the cost that the model may retry the same spot repeatedly with nobody reminding it), and #19 turns off tool-result trimming (full tool output can be read, at the cost of linear context growth, hitting the ceiling sooner, and higher cost). Neither **unlocks any gate**; they only change context management.

<a id="t-integrity"></a>

## 16. Restore integrity and unpacking boundaries

- An empty or non-regular-file host source backup cannot overwrite the original file; the error must include the backup path, and a failed backup is kept. A failed atomic replacement keeps the current file and reuses the existing file's permissions (reusing the backup's permissions when the target does not exist). Do not delete backups to fake a successful restore.
- When an ASAR entry, data range, or link target is abnormal, the unpacking fails as a whole and keeps the installation in use; you must not ignore an out-of-bounds entry, or swallow a link-creation error and continue the archive swap. A resource path must pass both the textual path and the real link-target verification.
- After a plugin is disabled/uninstalled its old callbacks are invalid, and only that instance's own global entry points are cleaned up; an old instance must not clear a new instance's callbacks. User prompts, configuration, and host disk patches are not deleted because of this.
- If any per-file backup before applying has an error, stop writing and do not claim it can be rolled back. Windows empirical testing must verify that the opened backup descriptor is closed and that the applied/restored bytes match; ordinary Node/Linux passing is not enough to prove Windows file handles are correct.
