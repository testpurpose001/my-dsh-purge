<div align="center">

# dsh-purge Community

**Helping your AI assistant stay focused on your learning and hands-on work.**

A self-hosted add-on for DeepSeek Harness: prompt and configuration management · 73 host patches · layered status checks

[![Release](https://img.shields.io/github/v/release/testpurpose001/my-dsh-purge?label=release)](https://github.com/testpurpose001/my-dsh-purge/releases)
[![GitHub Stars](https://img.shields.io/github/stars/testpurpose001/my-dsh-purge?style=flat&logo=github&label=Stars)](https://github.com/testpurpose001/my-dsh-purge/stargazers)
[![GitHub Forks](https://img.shields.io/github/forks/testpurpose001/my-dsh-purge?style=flat&logo=github&label=Forks)](https://github.com/testpurpose001/my-dsh-purge/forks)
[![GitTrend daily rank 18 on October 21, 2026](https://img.shields.io/static/v1?label=GitTrend%20Daily&message=%2318%20%C2%B7%202026-10-21&color=7354ad)](https://gittrend.io/repo/kingcharleslzy-ai/dsh-purge)

Current version 1.8.19 · supports **DSH Desktop 0.3.0-rc.4** · [0.3.0-rc.1 / rc.2 / rc.3 / rc.4 compatibility](compatibility.md)

**Original project and author:** independently maintained from dsh-purge by YuJunZhiXue. The original upstream repository is no longer reachable (GitHub returns 404), so this fork is its own release source. Original attribution, copyright and the MIT license are retained; this community distribution is not an official upstream release.

[Install with an agent or by hand](#install)

[HTTP panel authentication and compatibility](http-owner-admission.md)

</div>

---

## Deepfall — Open-Source macOS Skydive, Built for DeepSeek

**A slim bar at the top of your screen. Press `⌥ Space`, say or type what you need, and it works your Mac for you.**

<table width="100%">
<tr>
<td width="33%" align="center" valign="top"><img src="https://raw.githubusercontent.com/kingcharleslzy-ai/deepfall/v0.16.0/assets/09-hero-workspace.png" width="100%" alt="Deepfall at work: the bar at the top of the screen shows it running with a red Stop button while the browser below searches on its own"><br><sub>Sits up top, gets work done</sub></td>
<td width="33%" align="center" valign="top"><img src="https://raw.githubusercontent.com/kingcharleslzy-ai/deepfall/v0.16.0/assets/v014-onboarding-welcome.png" width="100%" alt="First-launch welcome screen: the whale icon, the Deepfall name and three key points, with the five setup steps along the top"><br><sub>Five-step guided setup</sub></td>
<td width="33%" align="center" valign="top"><img src="https://raw.githubusercontent.com/kingcharleslzy-ai/deepfall/v0.16.0/assets/v016-settings-permissions.png" width="100%" alt="Settings, System Permissions: the two grants needed for computer control and the optional microphone, Calendar and Reminders all show as allowed; Desktop, Downloads and Documents are asked for only when needed"><br><sub>Native settings, clear permissions</sub></td>
</tr>
</table>

- **Works in the background, never fights you for the mouse**　Find a picture and set it as your wallpaper, build a three-slide deck in WPS, fill in a sheet, add events to Apple Calendar and Reminders. Keep chatting and browsing in other apps; it only stops, and hands control back, when you touch the app it is using.
- **Installs like any Mac app**　About 2.3 MB and notarized by Apple. Drag it into Applications, open it and click through a five-step guided setup. No Terminal, and no Node or DSH needed first.
- **Stays out of your Purge setup**　It runs on its own and loads none of your plugins. Put private apps on the block list and it leaves them alone; it never force-quits your apps, and one click in Settings removes it completely.
- **Free, open source, straight to DeepSeek**　Use your own DeepSeek account or API key, and switch between voice and typing any time.

<p align="center">
<a href="https://github.com/kingcharleslzy-ai/deepfall/releases/download/v0.16.0/Deepfall-0.16.0.dmg"><strong>⬇ Download Deepfall 0.16.0 (.dmg)</strong></a>　　<a href="https://github.com/kingcharleslzy-ai/deepfall"><strong>See the full demo and setup guide →</strong></a><br>
<sub>v0.16.0 · notarized by Apple · Apple silicon and Intel · macOS 15.4 or later</sub>
</p>

<details>
<summary>Prefer Terminal? One line installs it too</summary>

```sh
curl -fsSL https://github.com/kingcharleslzy-ai/deepfall/releases/download/v0.16.0/install.sh | sh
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
2. Download `dsh-purge-community-1.8.19-offline.tgz` (yaml is vendored, so no npm access is needed) or `dsh-purge-community-1.8.19.tgz`.
3. Check it against `SHA256SUMS.txt` from the same release, then install it with the CLI or the community installer.

There is no published catalog index for this fork. Publish the release assets and point install buttons at the versioned TGZ URL from <https://github.com/testpurpose001/my-dsh-purge/releases/latest>.

Leave the npm registry at its working value. If pnpm requests `github.com/…/yaml` and gets a 404, open Add plugin, paste the versioned TGZ link from the [latest stable release](https://github.com/testpurpose001/my-dsh-purge/releases/latest) into the package field, select the official npm registry (or your working private registry), and retry.

- Existing legacy Purge or standalone panel installations: use the community installer below for an in-place migration that preserves settings.
- CLI/Web users who already have `dsh` on PATH and use the `web` profile can use the official command below. Desktop users should not download another npx host to install into their existing desktop profile.

```sh
dsh plugin --profile web add "https://github.com/testpurpose001/my-dsh-purge/releases/download/v1.8.19/dsh-purge-community-1.8.19.tgz"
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

1.8.19 merges upstream 1.8.16–1.8.18. Native compaction is the default again: no summary interception, no fallback handoff and no model-request changes by default; the old auto-fallback and observe-only modes become explicit, mutually exclusive choices under "Status → Advanced options", effective when switched. Local fallback runs only when explicitly selected, only for explicitly refused, context-overflow or output-limit compactions, from existing body/checkpoint fragments, and never calls another model; observe-only records failure categories only, with no body text, at most 64 entries and clearable. It adds two default-off switches (plain-text rescue inside existing refusal retries, and new sessions starting with thinking off), the CLI commands `retry rescue on|off`, `thinking off|low|high|max` and `doctor`, GitHub-digested release asset checks with a Windows stop when a declared update helper lacks its executable, transparent-theme contrast fixes, drill-console target archive/restore with full-name-confirmed permanent delete, and a child-process output fix for other plugins, along with fixes for preset-owned Web compaction engines, concurrent-session isolation, live-session scoping, persistence errors, native-prompt whitelists by provider/model/routing group, hard-link-free Windows backups that reject truncated copies, the verified installer-worker check for packaged desktop updates and Windows handoff archive/entry re-checks, and ASAR header-mismatch and signed sidecar diagnostics. Upstream's 1.8.16 and 1.8.17 public packages lacked the checksum list and Windows update helper; this release's full package ships both. The default reasoning effort, default prompt, tuning defaults, host patch count and compatibility claim are unchanged. Earlier fork releases: 1.8.16 restores automatic refusal retry on DSH 0.3 fresh sessions and after time-context refreshes: only a contiguous suffix of known host reminders after real user text is accepted, retries change only the system prompt and never rewrite, delete, reorder or re-send history, and the user-editing seed arm is skipped on reminder tails. It also includes owning Web CLI verification, subagent-setting compatibility across DSH schemas, a Windows official-update handoff helper and clearer failure diagnostics, plus skip-reason auditing. Default prompt and tuning defaults are unchanged. 1.8.15 builds on 1.8.13's rc.4 support with clearer runtime evidence, more reliable probes and a refreshed status page, plus shadow-only refusal-audit prototypes that stay off by default, together with merged fixes for keeping global instructions when rules are updated, skill/archive/Android-backup file safety, red-team address parsing, and panel list counts and read failures. 1.8.14 fixes Apply being refused with `runtime: not_official` after an official DSH update relocates the app; no host patch, prompt or default changed. 1.8.13 adds DSH 0.3.0-rc.4 support for both signed macOS channels and Web while retaining signed native-file checks. Later 0.3 releases are probed by component identity, matched versions and known implementation shapes; any mismatch stops writes. The environment page restores read-only self-checks and confirmed ordinary dependency installs (Homebrew / WinGet / APT, without elevation), without the legacy setup script. Windows handoff waits and status, post-handoff CLI location, update-channel whitespace handling and the red-team evidence ledger are fixed; the home page also introduces Deepfall, the opt-in per-Agent-preset allowlist from 1.8.12 is kept, and existing configurations keep their behavior (see [preset isolation](preset-isolation.md)). This fork keeps its own release channel and English documentation. [Release notes](https://github.com/testpurpose001/my-dsh-purge/releases/tag/v1.8.19).

Two separate preferences (check / install), default check-only every six hours. Installing never restarts the app — you decide when to reopen it.

## Compatibility

Historical macOS tests on 0.2.2-rc.2 found no patch drift. Windows coverage for that version was limited to preset cards and startup diagnostics. The built-in rewind button has been retired.

Plugin `dsh-purge-community` 1.8.19 · verified on DSH Desktop [0.3.0-rc.4 / 0.3.0-rc.3 / 0.3.0-rc.2 / 0.3.0-rc.1](compatibility.md) / 0.2.2-rc.3 / 0.2.2-rc.2 / 0.2.2-rc.1 / 0.2.1-rc.1 / rc.2 / rc.3 / rc.5 · Node ≥ 18.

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
    <td align="center" width="120"><a href="https://github.com/brixtonpham"><img src="https://avatars.githubusercontent.com/u/117471232?s=112" width="56" height="56" alt="brixtonpham" /><br /><sub>brixtonpham</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/cracer4869"><img src="https://avatars.githubusercontent.com/u/46320829?s=112" width="56" height="56" alt="cracer4869" /><br /><sub>cracer4869</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/djs11eee-png"><img src="https://avatars.githubusercontent.com/u/357155267?s=112" width="56" height="56" alt="djs11eee-png" /><br /><sub>djs11eee-png</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/dropcake333"><img src="https://avatars.githubusercontent.com/u/291205689?s=112" width="56" height="56" alt="dropcake333" /><br /><sub>dropcake333</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/fomaper"><img src="https://avatars.githubusercontent.com/u/38674512?s=112" width="56" height="56" alt="fomaper" /><br /><sub>fomaper</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/FreeXMelody"><img src="https://avatars.githubusercontent.com/u/25904979?s=112" width="56" height="56" alt="FreeXMelody" /><br /><sub>FreeXMelody</sub></a></td>
  </tr>
  <tr>
    <td align="center" width="120"><a href="https://github.com/Gaoshou101"><img src="https://avatars.githubusercontent.com/u/188431084?s=112" width="56" height="56" alt="Gaoshou101" /><br /><sub>Gaoshou101</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/itsgoodday"><img src="https://avatars.githubusercontent.com/u/300702050?s=112" width="56" height="56" alt="itsgoodday" /><br /><sub>itsgoodday</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/Kilig1058674225"><img src="https://avatars.githubusercontent.com/u/68159061?s=112" width="56" height="56" alt="Kilig1058674225" /><br /><sub>Kilig1058674225</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/Legeo969"><img src="https://avatars.githubusercontent.com/u/79903511?s=112" width="56" height="56" alt="Legeo969" /><br /><sub>Legeo969</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/LinyiAIGC"><img src="https://avatars.githubusercontent.com/u/68159061?s=112" width="56" height="56" alt="LinyiAIGC" /><br /><sub>LinyiAIGC</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/lyufeng000"><img src="https://avatars.githubusercontent.com/u/168790556?s=112" width="56" height="56" alt="lyufeng000" /><br /><sub>lyufeng000</sub></a></td>
  </tr>
  <tr>
    <td align="center" width="120"><a href="https://github.com/Musan-34"><img src="https://avatars.githubusercontent.com/u/279201993?s=112" width="56" height="56" alt="Musan-34" /><br /><sub>Musan-34</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/nanirise"><img src="https://avatars.githubusercontent.com/u/222086913?s=112" width="56" height="56" alt="nanirise" /><br /><sub>nanirise</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/polang233"><img src="https://avatars.githubusercontent.com/u/104189797?s=112" width="56" height="56" alt="polang233" /><br /><sub>polang233</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/qianxuno"><img src="https://avatars.githubusercontent.com/u/179305118?s=112" width="56" height="56" alt="qianxuno" /><br /><sub>qianxuno</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/RedContritio"><img src="https://avatars.githubusercontent.com/u/25874478?s=112" width="56" height="56" alt="RedContritio" /><br /><sub>RedContritio</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/ShuoweiFu"><img src="https://avatars.githubusercontent.com/u/203367377?s=112" width="56" height="56" alt="ShuoweiFu" /><br /><sub>ShuoweiFu</sub></a></td>
  </tr>
  <tr>
    <td align="center" width="120"><a href="https://github.com/testpurpose001"><img src="https://avatars.githubusercontent.com/u/358693012?s=112" width="56" height="56" alt="testpurpose001" /><br /><sub>testpurpose001</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/TLcmmmm"><img src="https://avatars.githubusercontent.com/u/167976723?s=112" width="56" height="56" alt="TLcmmmm" /><br /><sub>TLcmmmm</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/Tofu707"><img src="https://avatars.githubusercontent.com/u/178003727?s=112" width="56" height="56" alt="Tofu707" /><br /><sub>Tofu707</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/uettypi"><img src="https://avatars.githubusercontent.com/u/186441686?s=112" width="56" height="56" alt="uettypi" /><br /><sub>uettypi</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/xiaobaifly7"><img src="https://avatars.githubusercontent.com/u/196511160?s=112" width="56" height="56" alt="xiaobaifly7" /><br /><sub>xiaobaifly7</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/xinspark"><img src="https://avatars.githubusercontent.com/u/109896752?s=112" width="56" height="56" alt="xinspark" /><br /><sub>xinspark</sub></a></td>
  </tr>
  <tr>
    <td align="center" width="120"><a href="https://github.com/YifanHere"><img src="https://avatars.githubusercontent.com/u/62582492?s=112" width="56" height="56" alt="YifanHere" /><br /><sub>YifanHere</sub></a></td>
    <td align="center" width="120"><a href="https://github.com/ZhizhenS"><img src="https://avatars.githubusercontent.com/u/290656878?s=112" width="56" height="56" alt="ZhizhenS" /><br /><sub>ZhizhenS</sub></a></td>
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
