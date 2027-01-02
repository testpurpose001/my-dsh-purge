# Compatibility matrix and host version boundaries

> This file answers one question: **on this host, what can this plugin do, what can it not do, and which conclusions still have no evidence.**
> For day-to-day operations go back to [AGENTS.md](../AGENTS.md); for troubleshooting go back to [troubleshooting.md](troubleshooting.md); original adaptation records are in [maintenance-archive.md](maintenance-archive.md).

<a id="c-matrix"></a>

## 1. Compatibility matrix (authoritative source: `dsh.compatibility` in `package.json`)

| Item | Value |
| --- | --- |
| Plugin version | `dsh-purge-community` 1.9.10 |
| Declared range | `dsh.compatibility.dsh = ">=0.2.1-rc.1 <0.4.0-0 \|\| 0.4.0-alpha.1 \|\| 0.4.0-rc.1 \|\| 0.4.0-rc.2 \|\| 0.4.1-alpha.1"` |
| profile | `desktop`, `web` |
| Per-release status field | `dsh.compatibility.dshReleases` |

| Host release | Status | Basis / notes |
| --- | --- | --- |
| 0.4.1-alpha.1 / 0.4.1-alpha.2 | `compatible` | alpha.2 adaptation [#729](https://github.com/kingcharleslzy-ai/dsh-purge/issues/729), included in upstream 1.9.15 and this fork's 1.9.18; alpha.1 [#694](https://github.com/kingcharleslzy-ai/dsh-purge/issues/694) was not in upstream 1.9.9. Isolated official develop builds for macOS arm64 and Windows x64 verified seven legacy sessions, repeated apply and restoration of 66 files. Creator and standard modes respect original selections; agent mode keeps the PTC selection. alpha.2 uses the same connection component and verifies the native login component by its full per-file digest without rewriting it. |
| 0.4.0-rc.2 | `compatible` | Upstream 1.9.8 did not include the fix for issue [#681](https://github.com/kingcharleslzy-ai/dsh-purge/issues/681); it is included in this fork's 1.9.10. Official stable macOS arm64 and Windows x64 copies passed signature checks, tamper rejection, legacy-file migration, repeated apply and restoration of 67 files. Preset isolation passed; the desktop was not restarted and no model call was made. |
| 0.4.0-rc.1 | `compatible` | Adapted after 1.9.1 ([#633](https://github.com/kingcharleslzy-ai/dsh-purge/issues/633)). Isolated file copies from the official stable and develop macOS arm64 and Windows x64 builds verified signatures, tamper rejection, repeated apply and restoration of 67 files unchanged. Web was accepted for settings reload and preset isolation. Windows x64 also verified idle and in-session enable/disable in an isolated host ([#634](https://github.com/kingcharleslzy-ai/dsh-purge/pull/634)). On real desktop profiles a community user on 1.9.4 applied, fully quit and reopened on [macOS arm64](https://github.com/kingcharleslzy-ai/dsh-purge/issues/633#issuecomment-8142210051) and [Windows x64 stable](https://github.com/kingcharleslzy-ai/dsh-purge/pull/661); both loaded from the unpacked directory and reported 61/61. On Windows the old panel process stayed on 1.7.33 and the reopened process confirmed the load. No real-model comparison or probe test was performed. |
| 0.4.0-alpha.1 | `compatible` | Supported since 1.8.25 (upstream 1.8.24). Isolated copies of the official develop-channel macOS arm64 and Windows x64 builds verified the signed native files, refusal of file replacement, 52 applied patches, a repeated apply that rewrites nothing, and restoration of 65 files. The Web build was verified for settings reload and preset isolation. [Acceptance scope #596](https://github.com/kingcharleslzy-ai/dsh-purge/pull/596) |
| 0.3.0-rc.5 | `compatible` | Supported since 1.8.24. On the official stable macOS arm64 and Windows x64 builds, an isolated copy verified the three signed native files, refusal of file replacement, 52 applied patches, a repeated apply that rewrites nothing, and restoration of 65 files. Two-way saving and reloading of Web settings were also verified. [Acceptance scope #589](https://github.com/kingcharleslzy-ai/dsh-purge/pull/589) |
| 0.3.0-rc.4 | `compatible` | Supported since 1.8.13. Official macOS arm64 stable/develop signed packages: the three native modules are checked against the archive header, relative paths and the complete post-signature SHA-256; refusal of file replacement, unpacking, patch application, repeated application and restore are verified (66 files). The Windows stable/develop packages are checked against the managed signatures, runtime extraction / tamper refusal and restore records. On the npm rc.4 Web build 56/56 replay passes, a repeated apply writes nothing and 64 files are restored unchanged. Compatibility with later releases is not inferred. |
| 0.3.0-rc.3 | `compatible` | Supported since 1.8.10. Official macOS arm64 and Windows x64 stable/develop signed packages: the three native modules are checked against the archive header, relative paths and the complete post-signature SHA-256; unpacking, refusal of file replacement, patch application, repeated application and restore were verified in an isolated directory (66 files on macOS). On the actual npm rc.3 the Web panel was verified for turning injection off, on again and refreshing, with settings retained; on Windows both signed installers were verified for runtime extraction, tamper refusal and restore. Compatibility with later releases is not inferred. |
| 0.3.0-rc.2 | `compatible` | Included since 1.7.34. Official macOS arm64 and Windows x64 signed packages verified for unpacking, patch application, repeated application and restore, plus the fallback pnpm on Windows. The official npm Web build verified patching, the panel switch, reload and the first authorized read. |
| 0.3.0-rc.1 | `compatible` | Supported since 1.7.29 (including #407 and the session adaptation). Official macOS arm64 and Windows x64 installers were verified against complete digests, and unpacking, application, repeated application and rollback were tested in isolated directories; the 1.7.28 release package does not contain these two fixes. |
| 0.2.2-rc.3 | `compatible` | Official rc.3 isolated copy: patches applied, a second apply is idempotent; preset registration through the real Host Loader passes. **Patches were not re-tested on Windows rc.3.** |
| 0.2.2-rc.2 | `compatible` | Verified in the same batch |
| 0.2.2-rc.1 | `compatible` | Still not fully adapted: #17/#67/#74 from the old reports have not yet been re-verified item by item on this release (see [§2](#c-boundary)) |
| 0.2.2-alpha.2 | `unknown` | Not declared in the manifest; must not be written as compatible |
| 0.2.1-rc.5 | `compatible` | Declared by the author; basis and limitations in the [DSH Store notes](DSH-STORE.md) |
| 0.2.1-rc.3 / rc.2 / rc.1 | `compatible` | Verified in the same batch |
| 0.2.1-rc.4 | `unknown` | Not declared in the manifest |
| Other 0.2.x, and any 0.3.x not listed separately (such as the final 0.3 release) | Applying is allowed, but `selfcheck` marks "unverified" | Unlisted desktop archives must pass signature and file verification, which does not establish full compatibility. Look at `diagnose` first; do not treat "it can write to disk" as "already adapted" |
| >=0.4.0-0 (except 0.4.0-alpha.1, 0.4.0-rc.1, 0.4.0-rc.2 and 0.4.1-alpha.1) / <0.2.1-rc.1 | Outside the declared range | Do not infer an entry from a README range or an adjacent version |

### 0.3.0-rc.1 and rc.2 upgrade boundaries

- rc.2's #37 keeps the host's native delegation scope and message attribution. #55, #58, #87 and #88 check the package name and version of the split modules, and show the failing path when they are missing or mixed.
- On desktop, "no package swap is scheduled yet" only means that no swap task has been scheduled. If unpacking verification fails, keep the relative path from the error and the original archive. A newly signed file must match the archive header, path and complete SHA256 that were already verified.
- Startup keeps waiting for the host to provide the login credential asynchronously. The host has already cleaned up excess cookies itself; when the two corresponding native modules are verified, #91 shows as not applicable, and port isolation is kept.
- #40 keeps the user sections inside the complete preset. #55 updates the already-submitted prompt through the new session projection. #87 restores a lost user prompt section after assembly, and #88 checks truncation against the full text while ignoring newline differences. #72 only handles the old whole-block text and shows as not applicable on the new release. The new release may still put updates into history; Purge's own updates are handled by #55. #58 moves to the session storage module together with the history cache.
- Acceptance did not cover real-account requests, a production profile, or exit-and-restart of the graphical desktop. Other architectures and later pre-releases must be verified separately.

**Reading rules**: DSH Store and the market index read only the root manifest's `dsh.compatibility` and never write a README range, an adjacent version, or "someone said it works" as an exact `compatible`. The market index reads `manifest.dsh.compatibility.dsh` per release, and historically undeclared versions keep their original qualification; refreshing the index is enough to pick up a new range, with no need to uninstall the plugin, change the user's compatibility exemption, or restart the application.

<a id="c-boundary"></a>

## 2. Version boundaries: 0.1.5 / 0.2.0 / 0.2.1 / 0.2.2-rc.x

- **0.1.5, 0.2.0**: below the declared lower bound `0.2.1-rc.1`; this repository has no adaptation record for these two hosts, so treat them as **unverified (unknown)**. Do not infer usability from "an older host should be simpler".
- **The 0.2.1 series**: `tool-subagent` no longer accepts `toolFilter` — an old deny list must first be converted into native sub-presets and an `agentPreset` reference on the parent tool (mechanism and stopping conditions in [troubleshooting §13](troubleshooting.md#t-preset)). rc.4 is undeclared; rc.1 / rc.2 / rc.3 / rc.5 are declared `compatible`.
- **0.2.2-rc.1**: still not fully adapted. #14/#60/#62 from the old reports were removed together with the permission patches; #17/#67/#74 have not yet been re-verified item by item on this release. The native message-turn contract test passes, but an exception where a callback lacks messages should still be surfaced — do not swallow the error or drop the input. Test scope and unconfirmed items in the [diagnostic record](maintenance-022-diagnostics.md).
- **0.2.2-rc.2 / rc.3**: the historical regression scope is in [§1](#c-matrix). rc.3 on Windows was only partially verified — do not write it as "fully passing on Windows".
- **0.2.2-alpha.2, rc.4**: `unknown`. `unknown` does not mean "probably works"; it means "there is no evidence".
- **The NEXT host family**: unpacking and replacement interception have been verified on the signed macOS x64 and arm64 release packages 2.0.24-next, 2.0.27-next and 2.0.28-next. When re-verifying, check the DMG digest, development team and application signature in `lib/signed-sidecars.mjs`, and run `node scripts/check-next-sidecars.mjs <copy of Contents/Resources>`. #102's full compatibility with the NEXT desktop release is still unconfirmed.
- Isolated install tests (including the kind that adjusts the test-copy layout in `scripts/check-architecture-runtime.mjs`) represent the install path only, not model behavior, GUI features, or full host-patch acceptance.

<a id="c-kernel-prompt"></a>

## 3. Kernel / prompt section position contract

The host assembles sections sorted by `order`, in the interval `-1000…10200`; known anchors: persona-prefix `0`, tools `1000–3100`, `DELIVERABLE` `9000`, `STRUCTURED_OUTPUT` `9900`, `WEB_SURFACE` `10100`, persona-suffix `10200`. An order below 0 sorts before the persona — **you cannot express "the tail" with `GLOBAL_PROMPT_ORDER + n`**.

| Section | Default order | Notes |
| --- | --- | --- |
| Boost section (boost) | `-50000` (first) | Measured on the same set of 6 refusal-prone requests: boost first gives 0/6 first-round refusals, while placing it at 9500 gives 2/6 (issue #76) |
| Injection body (tail mode) | `10150` | `inject tail\|both` affects the injection body only and **does not move** the boost section |
| complete-mode injection section | Sorts before the official sections | `[...dshPurgeSections, ...dshPurgeRest]`, and old hosts have a dedicated migration pattern |

- Override precedence: `PURGE_BOOST_ORDER` (environment variable) > `$DSH_HOME/dsh-purge/boost-order.json` (`{"order": 9500}`) > default. After changing the file, it takes effect when a new session starts.
- Switching the position: `purge-community inject head|tail|both` (writes tuning + records `tuning_setting`, takes effect on the next turn, no restart needed).
- Changing the ordering is a **behavior change**: before releasing, do a real-hardware A/B (the same set of refusal-prone requests, comparing `refusal_retry` counts and answer shape); do not rely only on the order numbers in unit tests.
- The injection body's contract is `$DSH_HOME/prompt-inject.md` (the user's body; the plugin only reads it); at runtime the injection, boost section, capability notes, boost, probe, postPrompt, and host fallbacks all share the same preset decision (`excludePresets`).

<a id="c-fileoptional"></a>

## 4. `fileOptional`, `partial`, and known not-applicable targets

- Per-file status: `patchStatusDetail().files[id] = [{key, path, status}]`, with `status ∈ applied | pending | skipped | unmatched | missing | unreadable`; the interface field is `patch_files`. `patchStatus` itself still aggregates per patch.
- `partial`: produced **only** by a multi-file patch declaring `fileAllRequired: true`, meaning "at least one **existing** target file missed while another hit". `patchStatusReady("partial")` is false, `patchDrift` reports `partial_drift`, and the self-check counts it as an anomaly. Older patches without this marker keep their original aggregation behavior — target files are added or removed with host versions, and judging everything as a partial hit would drown out real drift.
- `fileOptional: ["key"]`: this target **no longer carries that behavior in the new host**; it does not take part in the `partial` decision, but still appears per file in `patchStatusDetail().files` with its status shown truthfully. Before adding it you must verify: does the target file genuinely lack this logic, or did only the phrasing change — if you cannot tell, do not add it.
- Current `fileOptional` list and basis:

| Patch | Target key | Basis |
| --- | --- | --- |
| #32 | `harness-dev-context` | `legacyParagraph` matches a constant; changing it would miss historical paragraphs |
| #36 | `tool-fs` | The phrasing has already been written as `Approval is auto-granted.` by the approval patch |
| #62 | `dsh-tools` | rc.3 left the check only in `types/index.js` |

- #50 is **not** optional; instead it adds an equivalent "already achieved" marker; #76 declares `silentWhenMissing`, so a miss is judged `skipped` rather than flagged red.
- Drift decision: target file exists, marker absent, no anchor hits → `drifted` (no longer a soft success); self-marking patches and `silentWhenMissing` patches are still judged `skipped`; drift of a `fileOptional` target does not implicate the whole patch. For the full mechanism and troubleshooting actions see [troubleshooting §7](troubleshooting.md#t-drift).

<a id="c-desktop-web"></a>

## 5. Desktop / Web / premium differences

| Form | How it is applied | Differences you must remember |
| --- | --- | --- |
| DSH desktop (Electron, sealed `app.asar`) | Write to disk + start the waiting helper, and the package is swapped after the user **fully exits** | No automatic exit/restart; `asar_handoff.phase` is the only evidence; the `desktop` profile is initialized by the Electron application, so a plain `--profile desktop --dump-config` reporting managed exclusively is expected — do not judge from it that the program is broken, and do not hand-craft an "agreement accepted / signed in" record |
| Desktop (already unpacked) | Write directly to the source directory | Still needs an exit and reopen to load; the `app/runtime` link may need repair |
| Web / standalone CLI | Write directly to the source directory; subpath requests locate the mount point by the actual plugin script path | The root path and the desktop entry point stay compatible; do not widen the Cookie domain or merge ports just to fix a 404 |
| [dsh-go](#dsh-go) (Android) | The native engine uses its built-in DSH; an SSH connection uses the selected remote DSH Web | Install and restart on the target instance. Decide applicability from the actual kernel and components; do not apply the desktop archive-swap rules or desktop patch total. |

- Across surfaces: when the Web GUI triggers "Apply", it likewise has to wait for the desktop to exit before swapping the package (`sealedDesktopHandoffAnySurface()` + `runningDesktopPid()`); if the desktop is not running it returns `needsDesktopApply` and does not pretend to succeed. The decision is covered by `planApplyRestartAction()` (sealed / cross-surface / manual / plain).
- **The premium release**: this repository has no separate adaptation record for it, and `dshReleases` has no corresponding entry, so treat it as `unknown`; do not infer from the README or from desktop conclusions that premium works.
- Third-party hosts/desktops: unverified questions stay separately unconfirmed; do not apply official-host conclusions just because it is "also Electron" (#63's third-party host compatibility is still unconfirmed).

<a id="dsh-go"></a>

### dsh-go support scope and regression coverage

Purge Community officially maintains the DSH panel integration in dsh-go. [Install, update and restart](../README.md#dsh-go) according to the current connection. The App version identifies the client; `dsh.compatibility` is still judged by the DSH kernel. Separate profiles keep their own configuration. When two profiles share the same host files, writing and restoring affects that installation and cannot be isolated per profile.

This round installed the [dsh-go 2.3.3 release APK](https://github.com/ccch1mneyyy/dsh-Go/releases/tag/v2.3.3) on two independent Android 15 ARM64 emulators and checked digests against the release manifest. Tests used temporary data and an isolated remote service.

| Scenario | Verification result |
| --- | --- |
| Native phone DSH 0.3.0-rc.2 | Imported the plugin locally and opened the panel after the first confirmation. The layout went from 7/56 to 56/56 written; restarting the native engine confirmed loading. Saving the allowlist restored 46 host files; full disable and re-enable retained the selection. |
| Update and rollback | The official 1.8.27 release detected and installed 1.8.28 from inside the plugin. A candidate package was backed up, the plugin rolled back to 1.8.27, then the candidate restored. After each version change the engine was restarted and both allowlists, workspace policy and custom rules body were checked. |
| SSH to DSH Web 0.3.0-rc.5 | Entered the remote Web panel from dsh-go and read version, status, session and presets. Switching back to the phone verified the native version and allowlist. [A separate isolated connection](https://github.com/kingcharleslzy-ai/dsh-purge/issues/621) verified remote allowlist saving and switching back. Writing host patches on the remote host was not accepted. |
| APK kernel files | Unpacked the bundled kernel in an isolated macOS directory, restored it, and checked digests of all 20,467 original files. This verifies file restoration; Android interaction was tested separately. |

**dsh-go 2.4.0 (embedded runtime `r17-dsh0.3.0-rc.2-node24.22.3-ubuntu24.04.5-2bc66a5cfd92`)**　Its DSH core is still 0.3.0-rc.2, but dsh-go patches dsh-system-prompt to change completeSection and section ordering. Anchors for #40/#87/#88 were rebuilt from the pinned dsh-go v2.4.0 patch digest (`dsh-system-prompt/lib/index.js` sha256 `520f2357…521c`) with regression tests ([issue #741](https://github.com/kingcharleslzy-ai/dsh-purge/issues/741)). This is source-anchor verification only; phone/SSH panel, installation and update flows were not re-run on a physical device or release APK.

dsh-go 2.3.3 [rejects duplicate imports of a local package with the same name](https://github.com/ccch1mneyyy/dsh-Go/blob/v2.3.3/app/lib/state/plugins/plugin_install_queue.dart#L317-L336). During update or rollback the UI may temporarily return to the session home; wait for the operation to finish, restart the target engine and verify the loaded version. Physical phones, phone app markets, other engines and real model replies were not verified.

**Ongoing maintenance**　Keep the [dsh-go host regression](../test/dsh-go-host-anchors.test.mjs) and [two-entry panel regression](../packages/purge-panel/test/settings-entries-browser.mjs) in `npm test`. Linux checks the narrow-screen Web first confirmation, preset saving and restart prompts. Changes to host layout, panel loading, installation or updates also need isolated release-APK checks of the affected native and SSH flows, recording the App and both kernel versions. Browser simulation does not replace APK acceptance.

**OpenHarmony / dsh-ohos**　The [author of #638](https://github.com/kingcharleslzy-ai/dsh-purge/pull/638) validated the proposal on a MatePad Mini (OpenHarmony 7.0.0, dsh-ohos 0.2.10, DSH 0.4.0-rc.1). When the sandbox rejects hard links, the merged build creates backups exclusively, forbids restoring from them before verification, and retains both old and new maintenance locks. It restarts automatically only after verifying the [dsh-ohos managed worker thread](https://github.com/dengxiangtian114-cloud/dsh-ohos/blob/v0.2.10/entry/src/main/resources/resfile/node/bootstrap.js#L927-L945) and that the session is idle. The merged build still needs device re-verification and does not establish compatibility with other HarmonyOS clients.

<a id="c-unknown"></a>

## 6. Known unknowns and not-applicable (copy this section when writing a report)

- `unknown` does not equal usable: 0.2.2-rc.4, alpha.2, premium, the NEXT family, the final 0.3 release and later, and third-party desktops are all unverified. 0.3.0-rc.4 and rc.5 themselves are listed in [§1](#c-matrix) with their evidence.
- Not applicable (na) means **that family is entirely uninstalled**; installed but with missing components, damaged YAML, or read failures all need continued investigation.
- #127's httpServer/webServer contract problem is not merged — do not add an unverified service alias on your own, and do not treat "HTTP is connectable" as the consumer having started normally.
- The Defender full-rollback block affecting Windows 4090 remains unresolved (see [release scope](releases/1.6.70.md)); you cannot describe "the maintainer asked for a release" as the problem being fixed, and you do not disable protection, add exclusions, or describe component tests as fully passing.
- Applied on disk ≠ loaded in the current process; install succeeded ≠ patch took effect; patch took effect ≠ model behavior meets the bar. Take evidence for these three separately; they do not substitute for each other.

### Recovering old-version permission changes

Upgrading compares the host files against the same-directory `.dshpurge.bak`. When old-version permission changes are found, the status check lists the paths awaiting recovery. All candidate files are verified before applying or restoring. When the original backup is missing, the backup was modified, the old fragment is incomplete, or there are separate changes on site, the operation reports the paths and reasons and keeps the on-site state. Obtain clean files from the same official host version before proceeding. Migration does not write the user's permission choices.
