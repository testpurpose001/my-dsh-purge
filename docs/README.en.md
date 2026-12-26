<div align="center">

# dsh-purge Community

**Helping your AI assistant stay focused on your learning and hands-on work.**

A self-hosted add-on for DeepSeek Harness: prompt and configuration management · 73 host patches · layered status checks

[![Release](https://img.shields.io/github/v/release/testpurpose001/my-dsh-purge?label=release)](https://github.com/testpurpose001/my-dsh-purge/releases)
[![GitHub Stars](https://img.shields.io/github/stars/testpurpose001/my-dsh-purge?style=flat&logo=github&label=Stars)](https://github.com/testpurpose001/my-dsh-purge/stargazers)
[![GitHub Forks](https://img.shields.io/github/forks/testpurpose001/my-dsh-purge?style=flat&logo=github&label=Forks)](https://github.com/testpurpose001/my-dsh-purge/forks)
[![GitTrend daily rank 18 on October 21, 2026](https://img.shields.io/static/v1?label=GitTrend%20Daily&message=%2318%20%C2%B7%202026-10-21&color=7354ad)](https://gittrend.io/repo/kingcharleslzy-ai/dsh-purge)

Current version 1.8.29 · supports **DSH Desktop 0.4.0-alpha.1 / 0.3.0-rc.5** · [Compatibility](compatibility.md)

**Original project and author:** independently maintained from dsh-purge by YuJunZhiXue. The original upstream repository is no longer reachable (GitHub returns 404), so this fork is its own release source. Original attribution, copyright and the MIT license are retained; this community distribution is not an official upstream release.

[Install with an agent or by hand](#install)

[HTTP panel authentication and compatibility](http-owner-admission.md)

</div>

---

## Deepfall — A DSH-based desktop AI assistant for Mac and Windows, built for DeepSeek

**Press `⌥ Space` (`Alt + Space` on Windows), say or type what you need, and it reads your screen and works across your apps for you. It brings its own DSH background service and stays out of Purge's way.**

<table width="100%">
<tr>
<td width="33%" align="center" valign="top"><img src="https://raw.githubusercontent.com/kingcharleslzy-ai/deepfall/v0.21.0/assets/09-hero-workspace.png" width="100%" alt="Deepfall at work: the bar at the top of the screen shows it running with a red Stop button while the browser below searches on its own"><br><sub>Gets work done, stops when you say</sub></td>
<td width="33%" align="center" valign="top"><img src="https://raw.githubusercontent.com/kingcharleslzy-ai/deepfall/v0.21.0/assets/v019-bluebell-light.png" width="100%" alt="Bluebell, a small blue-haired desktop pet in a maid dress with a fish tail, with a frosted white input bar above her"><br><sub>Bluebell, an original desktop pet</sub></td>
<td width="33%" align="center" valign="top"><img src="https://raw.githubusercontent.com/kingcharleslzy-ai/deepfall/v0.21.0/assets/01-panel-idle-standby.png" width="100%" alt="The minimal capsule at rest: whale icon, Deepfall, a click-to-type field and a microphone"><br><sub>Or a minimal capsule</sub></td>
</tr>
</table>

- **Mac and Windows, small downloads**　The Mac build is about 9.2 MB, notarized by Apple, universal for Apple silicon and Intel. The Windows 10/11 installer is about 20 MB, with a portable build of about 12 MB. Click through the guided setup: no Terminal, and no Node or DSH needed first.
- **Installs in mainland China without a proxy**　On first setup it picks the faster of the official registry and a public mirror in China, switches over if one stalls, and checks every file against a locked manifest.
- **Works in the background, never fights you for the mouse**　Find pictures in the browser, build slides in WPS, fill in sheets. The title bar shows live what each step is doing with “step N · X s”; say one more sentence to change course, or say stop. It only hands control back when you touch the app it is using.
- **Office editing, pet or capsule: your choice**　One click in Settings adds the optional “office documents in place (Word / Excel / PowerPoint)” extension, kept out of the main installer. Bluebell lives on your desktop by default; right-click to switch to the minimal capsule.
- **Stays out of your Purge setup**　It runs on its own, loads none of your plugins and opens no listening ports. Put private apps on the block list and it leaves them alone; one click in Settings removes it completely. Free and open source, using your own DeepSeek account or API key.

<p align="center">
<a href="https://github.com/kingcharleslzy-ai/deepfall/releases/latest"><strong>⬇ Download the latest Deepfall (Mac .dmg / Windows .exe)</strong></a>　　<a href="https://github.com/kingcharleslzy-ai/deepfall"><strong>See the full demo and setup guide →</strong></a><br>
<sub>v0.21.0 · Mac notarized by Apple, macOS 15.4 or later · Windows 10/11 x64; if the first run shows “Windows protected your PC”, click More info → Run anyway</sub>
</p>

<details>
<summary>Prefer Terminal on a Mac? One line installs it too</summary>

```sh
curl -fsSL https://github.com/kingcharleslzy-ai/deepfall/releases/latest/download/install.sh | sh
```

</details>

<sub>The interface is mostly Chinese; instructions in English are understood. Start in windows that hold nothing private and let it stop before important actions. DeepSeek usage is billed to your own account. Deepfall is a separate product and is **not** a new runtime dependency of this plugin.</sub>

## What it is

dsh-purge Community runs entirely on your own machine and gathers the parts of daily use that cost the most attention:

- **See the state** — whether the install, patches and prompt injection are actually ready;
- **Fewer round trips** — repeated confirmations and interruptions collapse into one setting;
- **Always reversible** — apply, roll back and toggles are recorded, snapshotted first;
- **Easy to experiment** — prompts, rules and presets in one place, all undoable.

The goal is simple: let the assistant support your learning and hands-on experiments coherently, instead of stopping to ask before every step.

It lowers interaction friction so the agent can keep working. It does not change the model itself, and it does not change what you are trying to do.

## Principles

| Principle | Meaning |
| --- | --- |
| Local first | Everything runs locally; no cloud account changes, no uploads of prompts or config |
| Observable | Every action reports status and evidence, never "it should be applied" |
| Reversible | Snapshots with manifests before apply, install and rollback |
| Never decides for you | It only removes friction; you choose what to change and enable |

## Scope

Local learning, personal projects, automation experiments and maintenance work. Use it on machines you own or are authorized to work on; get permission before touching anyone else's systems.

## Install

**Ask your agent** by copying this request:

> Install the latest stable release of https://github.com/testpurpose001/my-dsh-purge into the DSH instance I use. Read the installation section in AGENTS.md first. If an older Purge is installed, migrate it in place and keep my settings. Report the installed version and profile. Leave the restart to me.

**Install by hand in DSH Desktop**

This fork ships as GitHub release assets, not through a plugin market. The upstream index installs the upstream build, not this one.

1. Open <https://github.com/testpurpose001/my-dsh-purge/releases/latest>.
2. Download `dsh-purge-community-1.8.29-offline.tgz` (yaml is vendored, so no npm access is needed) or `dsh-purge-community-1.8.29.tgz`.
3. Check it against `SHA256SUMS.txt` from the same release, then install it with the CLI or the community installer.

There is no published catalog index for this fork. Publish the release assets and point install buttons at the versioned TGZ URL from <https://github.com/testpurpose001/my-dsh-purge/releases/latest>.

Leave the npm registry at its working value. If pnpm requests `github.com/…/yaml` and gets a 404, open Add plugin, paste the versioned TGZ link from the [latest stable release](https://github.com/testpurpose001/my-dsh-purge/releases/latest) into the package field, select the official npm registry (or your working private registry), and retry.

- Existing legacy Purge or standalone panel installations: use the community installer below for an in-place migration that preserves settings.
- CLI/Web users who already have `dsh` on PATH and use the `web` profile can use the official command below. Desktop users should not download another npx host to install into their existing desktop profile.

```sh
dsh plugin --profile web add "https://github.com/testpurpose001/my-dsh-purge/releases/download/v1.8.29/dsh-purge-community-1.8.29.tgz"
```

Use the actual instance's profile and `DSH_HOME`. This project distributes via GitHub; do not substitute bare npm package names. The official command does not run our extra Release SHA256 check, migration snapshot or rollback wrapper.

[Copyable macOS, Windows and Linux installer commands](../README.md#installation) start with downloading the script; no source checkout is assumed. macOS defaults to `/Applications/DeepSeek Harness.app`; Windows requires a uniquely identified exe (otherwise pass `-DshExe`). Open DSH once first to initialize its profile. Paths, custom home/profile and recovery commands are explained in the [installation guide](INSTALLATION.md).

Dry-run verifies prerequisites, download and SHA256, **not** dependency installation or application startup. Scripts/bootstrap come from this repository's master branch; the archive checksum is not an independent signature for those scripts. A real installation snapshots and invokes the selected official CLI. For unpacked desktops it may repair `app/runtime`; on read-only Linux hosts it may prepare a user-owned host copy and switch a user launcher after success. It never applies host patches or restarts DSH automatically, and does not change the proxy or global npm registry.

Record the exit code, installed version and backup ID. The running app can keep the old version until the user manually reopens it. `purge-community` is a profile-local command, not necessarily on global PATH; see [CLI recovery](INSTALLATION.md#cli-rollback). Official references: [bundle installation](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/user/develop/basic/publish.md) and [plugin markets](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/user/guide/plugin-market.md).

## Panel

A full page in the left sidebar: one line of state at the top, "Apply" as the primary action, everything else collapsed, help behind `?`. The maintenance page shows recent actions, backup usage and update preferences. Unused entries can be hidden for display only.

The following controls are available from 1.8.11. Save edits before using them.

- **Restore** rolls back host patches and leaves the plugin active.
- **Fully disable** restores host patches and pauses Purge in the current profile. The settings page, prompts, preferences, rules, presets, skills and drill data remain available for reuse. Profiles sharing a host installation share its patched files.
- **Apply** on the paused panel enables Purge with the saved settings. Previously disabled options stay off.

Quit and reopen DSH manually after each action. A partial restore reports the files that failed. Resolve the error and retry. An interrupted pause keeps automatic patching off.

## Commands

`selfcheck`, `status`, `host-status`, `diagnose`, `reanchor`, `probe`, `audit`, `boost`, `preset`, `retry`, `usage` / `prune`, `backup` / `rollback`. See `purge-community --help`.

## Updates

On the development branch, the Purge composer undo button, setting, and slash command are retired. Legacy HTTP calls, draft restoration and existing conversation history remain supported. Use the undo entry supplied by your host or a separate plugin when available.

1.8.29 merges upstream 1.8.25–1.8.28 into this fork. It fixes loading of the two built-in presets on DSH 0.4.0-alpha.1 (red-team mode showed "load failed" and unrestricted disappeared from the list): registration now skips only optional components the new host removed, keeps personal presets' and sub-presets' tool restrictions, and older hosts keep the old components. Rewind drafts for same-numbered sessions are isolated per instance; late old requests cannot re-enable a cancelled preset after an allowlist change; turning injection off stops fallback polling, and re-enabling resumes it on the current page. Patch #71 is recognised after the LiangShen preset update; the tool-result pruning option works on 0.4.0-alpha.1 (context management stays off by default); version, install-directory and status-read warnings are shorter while keeping specific errors and advice. Panels pause their timers when hidden or when a feature is off and resume on the current page, old-session rewind polling backs off up to 5 seconds, and each panel manages its own listeners and keeps the pre-send check. Prompt injection gains an optional model allowlist under Prompt → injection → model allowlist (model IDs, `*` wildcard, case-insensitive; when the preset allowlist is also on both must match and exclusions win; on a miss, an unverifiable required ID or a malformed list the native prompt is kept, and a malformed list shows a fix hint; group routing matches by group ID only; it does not rewrite history or control global host patches; empty by default = old behaviour). Presets gains a default-off experimental "LiangShen mode (experimental, separate external preset)" switch that can enable the pinned `@linxin666/dsh-liangshen@0.4.35` (Apache-2.0) shipped in the offline package with its SHA-256 pinned. It installs it only as a separate preset, never copies its source into dsh-purge or sets it as the default, and enabling or disabling requires fully quitting and reopening DSH (the panel shows a pending restart and never restarts automatically). Disabling removes only that optional dependency and never touches chats, prompts, tuning or reasoning effort; the status area reports `installed/loaded/restartRequired` with clear errors, and preset counts show main presets and internal compatibility sub-presets separately with a label on the internal ones. The 1.8.28 changes provide the normal upgrade path for early 1.8.27 packages (the missing standalone Windows update helper is restored together with the three release assets and the market index), verify the offline package digest before enabling, keep a separate install source in the current instance's configuration directory, run enable and disable asynchronously with the dependency and plugin list re-verified afterwards, and keep the existing installation with advice when the source cannot be confirmed. The third-party preset 0.4.35 requires DSH 0.3.0-rc.4 or later; older hosts keep the previous Purge features; the switch never changes the default preset, existing sessions, prompts or reasoning settings. To update, click "Status → Maintenance → Check community updates" or refresh the market index; after the current task, quit DSH completely and reopen it, and confirm the plugin version is 1.8.29. There is no need to clear settings, prompts or presets. This fork keeps its own release channel and English documentation. [Release notes](https://github.com/testpurpose001/my-dsh-purge/releases/tag/v1.8.29).

Fork release 1.8.25 merged upstream 1.8.24 into this fork and added support for the official DSH 0.4.0-alpha.1 develop-channel preview while retaining the previously supported 0.2 and 0.3 hosts. Isolated copies of the official macOS arm64 and Windows x64 preview packages verified patch application, repeated application and restore; other 0.4 previews are not verified yet. It adapts to the new session components and dynamic settings reads, keeps options the user set explicitly, and preserves the host's native login-cookie clearing and port isolation. It also fixes host detection on some NEXT installations where the host was discoverable but "Apply" reported `Invalid selected host`: the selected program and archive are now checked as one installation directory, and apply stops with a reason when they cannot be confirmed. The matching directory layout was verified; full functionality of third-party clients still requires separate checking. To update, use "Status → Maintenance → Check community updates" or refresh the market index, quit DSH completely after the current task and reopen it, then confirm the plugin version is 1.8.25. If items remain pending after a host upgrade, click "Apply" and restart as prompted. There is no need to clear settings, prompts or presets. [Release notes](https://github.com/testpurpose001/my-dsh-purge/releases/tag/v1.8.25).

Fork release 1.8.24 supports the stable builds of DSH Desktop 0.3.0-rc.5: apply, re-apply and restore have been verified on the official macOS arm64 and Windows x64 stable builds. For an archive that is not listed, macOS checks the application signature and the resource manifest, while Windows needs the same-version official signed installer in Downloads or the update cache for comparison; the operation stops and states the reason when it cannot verify. New builds without full verification still show "unverified". Upstream's market index now points at a pinned commit generated from the formal release package, including the Windows handoff helper and the SHA-256 manifest; if an older market install lacks the helper, update the plugin and restart DSH before upgrading the desktop. When settings are edited from the sidebar and the plugin settings page, a newer save from the other surface prompts you to reload instead of overwriting it. The context-management setting no longer stays in effect after it is disabled from the CLI or the panel. The panel adds English diagnostic hints, and when category counts disagree with the actual list it flags the difference without guessing a total. To update, click "Status → Maintenance → Check community updates" or refresh the market index, then quit DSH completely and reopen it; confirm the plugin version is 1.8.24. This fork keeps its own release channel and English documentation. [Release notes](https://github.com/testpurpose001/my-dsh-purge/releases/tag/v1.8.24).

Earlier fork releases: Version 1.8.23 merged upstream 1.8.19–1.8.22. Windows installs and upgrades now verify the chosen DSH instance; a failed upgrade restores from that run's backup without a second rollback, and a previously disabled plugin stays disabled after another upgrade. Apply and handoff reuse the confirmed program and archive, an incomplete write stops the swap, and if the archive or launcher changes while waiting for exit the original archive is kept and the reason is shown. Status diagnostics show the anomalous path when `app.asar` is a directory, keep the other status readings and stop writing to it. Navigation, status, preset, update and backup regions of the panel follow the DSH language setting (#561); some diagnostics and drill-console text stay as-is. Windows installation no longer occasionally loses the result of an exited process on PowerShell 5.1 and still shows the real error, so re-download a locally saved install script. The desktop swap for DataElement DSH Desktop 0.16.0 Windows x64 verifies every signed file in full, so changed lengths of 31 signed files no longer cancel the swap while unknown or replaced files still stop it, and session assembly keeps custom prompt body text that an old rule wrongly deleted without rewriting the prompt file. The official package reuses the standalone SHA256-verified Windows archive-handoff helper instead of two layers of PowerShell, stopping with a specific reason when the helper is missing, mismatched or the wrong version; the helper waits for every process of the same installation across long paths and Windows 8.3 short paths, stops and keeps the scene if the official archive or the verified unpacked entry changes, and verifies the original archive backup after a normal swap. After Apply, wait until the panel says you may quit, then exit DSH fully from the tray, since closing the window may leave background processes. For pnpm 10 installs, verified backup and rollback accept shortened dependency directory names while still checking the real path, package name and owning store directory (#577); `purge-community doctor` separates temporarily unconfirmable items from real damage and keeps the other self-check results when a config file is unreadable; and the Apply button uses a solid colour so its text stays readable on some transparent themes. Earlier fork releases: 1.8.19 merges upstream 1.8.16–1.8.18. Native compaction is the default again: no summary interception, no fallback handoff and no model-request changes by default; the old auto-fallback and observe-only modes become explicit, mutually exclusive choices under "Status → Advanced options", effective when switched. Local fallback runs only when explicitly selected, only for explicitly refused, context-overflow or output-limit compactions, from existing body/checkpoint fragments, and never calls another model; observe-only records failure categories only, with no body text, at most 64 entries and clearable. It adds two default-off switches (plain-text rescue inside existing refusal retries, and new sessions starting with thinking off), the CLI commands `retry rescue on|off`, `thinking off|low|high|max` and `doctor`, GitHub-digested release asset checks with a Windows stop when a declared update helper lacks its executable, transparent-theme contrast fixes, drill-console target archive/restore with full-name-confirmed permanent delete, and a child-process output fix for other plugins, along with fixes for preset-owned Web compaction engines, concurrent-session isolation, live-session scoping, persistence errors, native-prompt whitelists by provider/model/routing group, hard-link-free Windows backups that reject truncated copies, the verified installer-worker check for packaged desktop updates and Windows handoff archive/entry re-checks, and ASAR header-mismatch and signed sidecar diagnostics. Upstream's 1.8.16 and 1.8.17 public packages lacked the checksum list and Windows update helper; this release's full package ships both. The default reasoning effort, default prompt, tuning defaults, host patch count and compatibility claim are unchanged. Earlier fork releases: 1.8.16 restores automatic refusal retry on DSH 0.3 fresh sessions and after time-context refreshes: only a contiguous suffix of known host reminders after real user text is accepted, retries change only the system prompt and never rewrite, delete, reorder or re-send history, and the user-editing seed arm is skipped on reminder tails. It also includes owning Web CLI verification, subagent-setting compatibility across DSH schemas, a Windows official-update handoff helper and clearer failure diagnostics, plus skip-reason auditing. Default prompt and tuning defaults are unchanged. 1.8.15 builds on 1.8.13's rc.4 support with clearer runtime evidence, more reliable probes and a refreshed status page, plus shadow-only refusal-audit prototypes that stay off by default, together with merged fixes for keeping global instructions when rules are updated, skill/archive/Android-backup file safety, red-team address parsing, and panel list counts and read failures. 1.8.14 fixes Apply being refused with `runtime: not_official` after an official DSH update relocates the app; no host patch, prompt or default changed. 1.8.13 adds DSH 0.3.0-rc.4 support for both signed macOS channels and Web while retaining signed native-file checks. Later 0.3 releases are probed by component identity, matched versions and known implementation shapes; any mismatch stops writes. The environment page restores read-only self-checks and confirmed ordinary dependency installs (Homebrew / WinGet / APT, without elevation), without the legacy setup script. Windows handoff waits and status, post-handoff CLI location, update-channel whitespace handling and the red-team evidence ledger are fixed; the home page also introduces Deepfall, the opt-in per-Agent-preset allowlist from 1.8.12 is kept, and existing configurations keep their behavior (see [preset isolation](preset-isolation.md)). This fork keeps its own release channel and English documentation. [Release notes](https://github.com/testpurpose001/my-dsh-purge/releases/tag/v1.8.23).

Two separate preferences (check / install), default check-only every six hours. Installing never restarts the app — you decide when to reopen it.

## Compatibility

Historical macOS tests on 0.2.2-rc.2 found no patch drift. Windows coverage for that version was limited to preset cards and startup diagnostics. The built-in rewind button has been retired.

Plugin `dsh-purge-community` 1.8.29 · verified on DSH Desktop [0.4.0-alpha.1 / 0.3.0-rc.5 / 0.3.0-rc.4 / 0.3.0-rc.3 / 0.3.0-rc.2 / 0.3.0-rc.1](compatibility.md) / 0.2.2-rc.3 / 0.2.2-rc.2 / 0.2.2-rc.1 / 0.2.1-rc.1 / rc.2 / rc.3 / rc.5 · Node ≥ 18.

## Troubleshooting

```sh
purge-community selfcheck --json
purge-community diagnose
purge-community audit --limit 20
```

New releases use patch numbers 0–99 without leading zeros. Existing releases keep their original numbers. See the [release numbering policy](MAINTENANCE.md#release-version-numbers).

If the panel does not open, confirm both sides run the same version, then follow [MAINTENANCE.md](MAINTENANCE.md); do not overwrite `Resources/app` directly.

## Development

`npm test`, `npm run check:docs`, `npm run check:client`, `npm run test:electron`, `npm run smoke`.

Agent-facing instructions live in [AGENTS.md](../AGENTS.md); when the two disagree, AGENTS.md wins.

**Keywords**: DSH plugin · prompt configuration · status self-check · backup and rollback · task continuity

## 1.6.39

Fixes opaque standalone installer download failures with stage-specific diagnostics, bounded retries and system curl fallback. Official HTTPS source, certificate and SHA256 verification remain mandatory. Failed downloads do not modify the existing installation. No proxy changes or automatic restart. See [release notes](releases/1.6.39.md) and [maintenance details](maintenance-issue-52.md).

## Contributors

Thank you to the original author, code contributors, and everyone who provided reproductions, analysis, and verification. Each avatar links to a GitHub profile. See [contribution records](../CONTRIBUTORS.md) for individual credit and [NOTICE.md](../NOTICE.md) for third-party attribution.

<!-- CONTRIBUTORS:START -->
<table>
  <tr>
    <td align="center" width="120"><a href="https://github.com/YuJunZhiXue"><img src="https://avatars.githubusercontent.com/u/188421097?s=112" width="56" height="56" alt="YuJunZhiXue" /><br /><sub>YuJunZhiXue</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/kingcharleslzy-ai"><img src="https://avatars.githubusercontent.com/u/260348840?s=112" width="56" height="56" alt="kingcharleslzy-ai" /><br /><sub>kingcharleslzy-ai</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/luowang-ui"><img src="https://avatars.githubusercontent.com/u/62333101?s=112" width="56" height="56" alt="luowang-ui" /><br /><sub>luowang-ui</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/heigit"><img src="https://avatars.githubusercontent.com/u/8845668?s=112" width="56" height="56" alt="heigit" /><br /><sub>heigit</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/OGHong"><img src="https://avatars.githubusercontent.com/u/130678941?s=112" width="56" height="56" alt="OGHong" /><br /><sub>OGHong</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/Wangxiaolu0716"><img src="https://avatars.githubusercontent.com/u/110671501?s=112" width="56" height="56" alt="Wangxiaolu0716" /><br /><sub>Wangxiaolu0716</sub></a></td>
  </tr>
  <tr>
    <td align="center" width="120"><a href="https://github.com/wtfsb19"><img src="https://avatars.githubusercontent.com/u/70636030?s=112" width="56" height="56" alt="wtfsb19" /><br /><sub>wtfsb19</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/MingShi350"><img src="https://avatars.githubusercontent.com/u/47762455?s=112" width="56" height="56" alt="MingShi350" /><br /><sub>MingShi350</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/loLollipop"><img src="https://avatars.githubusercontent.com/u/168881978?s=112" width="56" height="56" alt="loLollipop" /><br /><sub>loLollipop</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/youki258"><img src="https://avatars.githubusercontent.com/u/177468176?s=112" width="56" height="56" alt="youki258" /><br /><sub>youki258</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/SimonQvQ"><img src="https://avatars.githubusercontent.com/u/154972131?s=112" width="56" height="56" alt="SimonQvQ" /><br /><sub>SimonQvQ</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/alexopenfan-xiaxin"><img src="https://avatars.githubusercontent.com/u/267281196?s=112" width="56" height="56" alt="alexopenfan-xiaxin" /><br /><sub>alexopenfan-xiaxin</sub></a></td>
  </tr>
  <tr>
    <td align="center" width="120"><a href="https://github.com/Minervaowl7"><img src="https://avatars.githubusercontent.com/u/127482476?s=112" width="56" height="56" alt="Minervaowl7" /><br /><sub>Minervaowl7</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/ShiTan-677"><img src="https://avatars.githubusercontent.com/u/91113050?s=112" width="56" height="56" alt="ShiTan-677" /><br /><sub>ShiTan-677</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/Minggle"><img src="https://avatars.githubusercontent.com/u/35053182?s=112" width="56" height="56" alt="Minggle" /><br /><sub>Minggle</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/Steooenwolf-666"><img src="https://avatars.githubusercontent.com/u/156271754?s=112" width="56" height="56" alt="Steooenwolf-666" /><br /><sub>Steooenwolf-666</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/a320583781-create"><img src="https://avatars.githubusercontent.com/u/234735967?s=112" width="56" height="56" alt="a320583781-create" /><br /><sub>a320583781-create</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/longyanbo1224-debug"><img src="https://avatars.githubusercontent.com/u/334267419?s=112" width="56" height="56" alt="longyanbo1224-debug" /><br /><sub>longyanbo1224-debug</sub></a></td>
  </tr>
  <tr>
    <td align="center" width="120"><a href="https://github.com/0xnuu"><img src="https://avatars.githubusercontent.com/u/113989865?s=112" width="56" height="56" alt="0xnuu" /><br /><sub>0xnuu</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/21hbguo"><img src="https://avatars.githubusercontent.com/u/139569698?s=112" width="56" height="56" alt="21hbguo" /><br /><sub>21hbguo</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/751836594"><img src="https://avatars.githubusercontent.com/u/15062343?s=112" width="56" height="56" alt="751836594" /><br /><sub>751836594</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/Akiiia"><img src="https://avatars.githubusercontent.com/u/74829345?s=112" width="56" height="56" alt="Akiiia" /><br /><sub>Akiiia</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/AkiraNyx"><img src="https://avatars.githubusercontent.com/u/176532870?s=112" width="56" height="56" alt="AkiraNyx" /><br /><sub>AkiraNyx</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/ankepoipoi"><img src="https://avatars.githubusercontent.com/u/314255825?s=112" width="56" height="56" alt="ankepoipoi" /><br /><sub>ankepoipoi</sub></a></td>
  </tr>
  <tr>
    <td align="center" width="120"><a href="https://github.com/BiaoQingshua1-st4ck"><img src="https://avatars.githubusercontent.com/u/371778133?s=112" width="56" height="56" alt="BiaoQingshua1-st4ck" /><br /><sub>BiaoQingshua1-st4ck</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/brixtonpham"><img src="https://avatars.githubusercontent.com/u/117471232?s=112" width="56" height="56" alt="brixtonpham" /><br /><sub>brixtonpham</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/Cans518"><img src="https://avatars.githubusercontent.com/u/52856665?s=112" width="56" height="56" alt="Cans518" /><br /><sub>Cans518</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/cracer4869"><img src="https://avatars.githubusercontent.com/u/46320829?s=112" width="56" height="56" alt="cracer4869" /><br /><sub>cracer4869</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/djs11eee-png"><img src="https://avatars.githubusercontent.com/u/357155267?s=112" width="56" height="56" alt="djs11eee-png" /><br /><sub>djs11eee-png</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/dropcake333"><img src="https://avatars.githubusercontent.com/u/291205689?s=112" width="56" height="56" alt="dropcake333" /><br /><sub>dropcake333</sub></a></td>
  </tr>
  <tr>
    <td align="center" width="120"><a href="https://github.com/fomaper"><img src="https://avatars.githubusercontent.com/u/38674512?s=112" width="56" height="56" alt="fomaper" /><br /><sub>fomaper</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/FreeXMelody"><img src="https://avatars.githubusercontent.com/u/25904979?s=112" width="56" height="56" alt="FreeXMelody" /><br /><sub>FreeXMelody</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/Gaoshou101"><img src="https://avatars.githubusercontent.com/u/188431084?s=112" width="56" height="56" alt="Gaoshou101" /><br /><sub>Gaoshou101</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/itsgoodday"><img src="https://avatars.githubusercontent.com/u/300702050?s=112" width="56" height="56" alt="itsgoodday" /><br /><sub>itsgoodday</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/junwen-lu"><img src="https://avatars.githubusercontent.com/u/15062343?s=112" width="56" height="56" alt="junwen-lu" /><br /><sub>junwen-lu</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/Kilig1058674225"><img src="https://avatars.githubusercontent.com/u/68159061?s=112" width="56" height="56" alt="Kilig1058674225" /><br /><sub>Kilig1058674225</sub></a></td>
  </tr>
  <tr>
    <td align="center" width="120"><a href="https://github.com/Legeo969"><img src="https://avatars.githubusercontent.com/u/79903511?s=112" width="56" height="56" alt="Legeo969" /><br /><sub>Legeo969</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/LinyiAIGC"><img src="https://avatars.githubusercontent.com/u/68159061?s=112" width="56" height="56" alt="LinyiAIGC" /><br /><sub>LinyiAIGC</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/lvhaojie456"><img src="https://avatars.githubusercontent.com/u/223068026?s=112" width="56" height="56" alt="lvhaojie456" /><br /><sub>lvhaojie456</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/lyufeng000"><img src="https://avatars.githubusercontent.com/u/168790556?s=112" width="56" height="56" alt="lyufeng000" /><br /><sub>lyufeng000</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/Musan-34"><img src="https://avatars.githubusercontent.com/u/279201993?s=112" width="56" height="56" alt="Musan-34" /><br /><sub>Musan-34</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/nanirise"><img src="https://avatars.githubusercontent.com/u/222086913?s=112" width="56" height="56" alt="nanirise" /><br /><sub>nanirise</sub></a></td>
  </tr>
  <tr>
    <td align="center" width="120"><a href="https://github.com/polang233"><img src="https://avatars.githubusercontent.com/u/104189797?s=112" width="56" height="56" alt="polang233" /><br /><sub>polang233</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/qianxuno"><img src="https://avatars.githubusercontent.com/u/179305118?s=112" width="56" height="56" alt="qianxuno" /><br /><sub>qianxuno</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/RedContritio"><img src="https://avatars.githubusercontent.com/u/25874478?s=112" width="56" height="56" alt="RedContritio" /><br /><sub>RedContritio</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/Sheldon-Bacchus"><img src="https://avatars.githubusercontent.com/u/105656849?s=112" width="56" height="56" alt="Sheldon-Bacchus" /><br /><sub>Sheldon-Bacchus</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/ShuoweiFu"><img src="https://avatars.githubusercontent.com/u/203367377?s=112" width="56" height="56" alt="ShuoweiFu" /><br /><sub>ShuoweiFu</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/testpurpose001"><img src="https://avatars.githubusercontent.com/u/358693012?s=112" width="56" height="56" alt="testpurpose001" /><br /><sub>testpurpose001</sub></a></td>
  </tr>
  <tr>
    <td align="center" width="120"><a href="https://github.com/TLcmmmm"><img src="https://avatars.githubusercontent.com/u/167976723?s=112" width="56" height="56" alt="TLcmmmm" /><br /><sub>TLcmmmm</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/Tofu707"><img src="https://avatars.githubusercontent.com/u/178003727?s=112" width="56" height="56" alt="Tofu707" /><br /><sub>Tofu707</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/uettypi"><img src="https://avatars.githubusercontent.com/u/186441686?s=112" width="56" height="56" alt="uettypi" /><br /><sub>uettypi</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/xiaobaifly7"><img src="https://avatars.githubusercontent.com/u/196511160?s=112" width="56" height="56" alt="xiaobaifly7" /><br /><sub>xiaobaifly7</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/xinspark"><img src="https://avatars.githubusercontent.com/u/109896752?s=112" width="56" height="56" alt="xinspark" /><br /><sub>xinspark</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/YifanHere"><img src="https://avatars.githubusercontent.com/u/62582492?s=112" width="56" height="56" alt="YifanHere" /><br /><sub>YifanHere</sub></a></td>
  </tr>
  <tr>
    <td align="center" width="120"><a href="https://github.com/ZhizhenS"><img src="https://avatars.githubusercontent.com/u/290656878?s=112" width="56" height="56" alt="ZhizhenS" /><br /><sub>ZhizhenS</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/zzzfan008-rgb"><img src="https://avatars.githubusercontent.com/u/291572128?s=112" width="56" height="56" alt="zzzfan008-rgb" /><br /><sub>zzzfan008-rgb</sub></a></td>
  </tr>
</table>
<!-- CONTRIBUTORS:END -->

The list combines GitHub commit authors with curated acknowledgements, refreshes daily, and retains historical contributors. Order is not a ranking; reporting an issue does not imply authorship of code.

### Download troubleshooting (#52)

The standalone installer now reports the failing stage, official host, transport, attempt and error code. Transient failures get one fetch retry followed by system curl, with bounded time and attempts. Both paths retain HTTPS source, TLS, size and SHA256 checks. Re-download the installer and run dry-run first; share only redacted diagnostic lines if it still fails. No proxy configuration or automatic restart is performed. See [maintenance details](maintenance-issue-52.md).

## Agent preset scope

The "Presets" page next to "Status" reads the current DSH's Agent presets automatically and supports search by name or ID; after adding or removing a preset, click "Refresh presets". Tick the allowlist and click "Save and apply"; other modes use "Save scope". Saving goes through the current profile's configEditor and does not modify preset files.

Open Purge → Presets → Allowlist, select presets and click "Save and apply". Purge reads the active DSH registry and remembers exact IDs. New, unselected or unidentified presets receive no Purge session features. An empty allowlist enables none. Existing installations retain their previous scope and injection switch. Every mode reads the requests and sessions it handles: prompt assembly, message handling, refusal retry and continue retry all check which preset the request belongs to, and a sub-agent decides by its own preset. The master switch, the layer settings and session exclusion can narrow the scope further.

| Mode | How it decides | New preset |
| --- | --- | --- |
| All presets | `presetMode: all`, both lists are ignored | enabled by default |
| Allowlist | `presetMode: allowlist`, only exact IDs in `includePresets` are accepted | disabled by default |
| Exclude listed | `presetMode: exclude`, excluded through the legacy `excludePresets` | enabled by default |

- A legacy configuration without a mode keeps its previous all-or-exclude behavior. The allowlist preselects nothing the first time. Display names take no part in matching. Removing a preset and later reusing the same ID keeps the earlier choice, and the list keeps removed entries so you can untick them.
- An empty allowlist, an invalid mode or a missing verifiable identity means no injection. Sub-agents decide by their own preset. Session exclusion, layers and the master switch still narrow the scope.
- Automatic continuation, request retry and message handling also check the request's preset under an allowlist. No new global patch or global management tool is added. Selected sessions support filtering empty rewind markers; a whole-turn rewind across sessions is not enabled in this mode. The panel and the manual management commands are kept.
- Host files that have already been written affect every profile that uses the same installation. Saving the allowlist keeps the existing desktop-shell fixes and automatically restores the other shared files that can be verified; follow the dialog, exit fully and reopen, and no separate "Restore" click is needed. See [the per-item notes and the session-log caveat](preset-isolation.md). Changes another profile makes to the shared host can still affect this one, and switching back to All or Exclude does not write patches automatically — apply manually if you want the patches back.
- Preset scope only controls Purge's own session handling. Workspace files, personal skills, independent presets and past messages that DSH itself reads are neither deleted nor blocked.

Changing the selection alone needs no restart. Selected agents retain session features. Shared behavior that cannot be isolated follows DSH defaults, including log preferences on unselected requests. Existing conversation history, personal rules, DSH skills and other plugins remain intact. The Rules page lists personal rules, separate from the default prompt. Dedicated practice files are counted separately from personal skills.

### Legacy per-preset prompt exclusions (1.6.40)

Merge `excludePresets: [roleplay, minimal]` into the existing `dsh-purge` entry's config in the current profile. The default `[]` preserves existing behavior. Match effective preset IDs exactly, ignoring case and surrounding whitespace. All prompt sections, assembly rewrites and the host fallback use the same per-session decision; subagents use their own effective preset. Configured exclusions with an unknown context suppress injection rather than leaking it. Commands, UI and tools remain registered.

This does not revert global host patches, deployment configuration or past chat messages. Installation does not apply patches or restart DSH; old host fallback calls need a user-scheduled apply and manual restart to pass session context. See [configuration, migration and test boundaries](maintenance-issue-53.md).
