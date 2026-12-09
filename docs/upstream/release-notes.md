# 1.1.71

## Chinese

- Version **1.1.71**.
- Fixed the `??` mixed with `||` from 1.1.70: enabling the plugin gave `failed to import` (the same entry point on desktop and Web).
- #86 only changes the UI queue steer → followup; the public `steer()` goes back to next-step, and `send_message` between agents is still inserted at the next step.
- `installed-rev` no longer carries the old `apply:x.y.z` across versions. #88 marks whichever anchor actually matched, the current `renderedPrompt` or the old `system`.
- Before a release, `node --check` the main entry point so a syntax error is not shipped into a Release again.

## English

- **1.1.71**.
- Fix 1.1.70 `??` mixed with `||`: enable failed to import on desktop and web.
- #86 keeps UI queue steer → followup. Public `steer()` is next-step again so `send_message` inserts at the next step.
- Stale `apply:x.y.z` in `installed-rev` refreshes across versions. #88 marks the host anchor that actually exists (`renderedPrompt` or `system`).
- Release CI syntax-checks the plugin entry.

# 1.1.70

## Chinese

- Version **1.1.70**.
- If Hub / an incomplete install adds `pluginPackages` to `dsh-purge`, Cordis stays pending forever and the host exits with code 1. This version pins the dependencies back to `systemPrompt` + `tools`.
- The cleanup page only merges the upgrade-chain display (disclaimer, approval, hanging the full text, hooks and so on); Apply still writes every patch.
- Removed the now-useless #81 / #89 list rows; hanging the full text moved into #87, and the official phase-1 takes the silent release path.
- The commander side becomes "start from the target the user gives". Merges #97 / #98 / #99.

## English

- **1.1.70**.
- Hub / incomplete installs that inject `pluginPackages` leave dsh-purge pending and kill the host. Dependencies are pinned to `systemPrompt` + `tools`.
- Clean page groups upgrade-chain patches for display only; Apply still writes every patch.
- Dropped dead #81 / #89 rows. Hang lives in #87. Official phase-1 keep is silent.
- Commander bind: start from the user's target. Includes #97 / #98 / #99.

# 1.1.69

## Chinese

- Version **1.1.69**.
- ChatML / `project_instructions` is stripped on send; the box and the file on disk are left alone.
- Apply + restart hangs the current default, without clicking Save again; if the box still holds the plugin's old default it is refreshed into the encrypted slot.
- Red team is only reordered, never collapsed: inject → cap → red-team body; the target card and role section are renamed to `dshpg-*`.
- The isolated ctx also registers inject/cap; #86 steer becomes next-turn; #87 hang compares with LF.
- The red-team operations draft pins "the prompt above is authoritative"; the commander side drops "a unit name means authorisation".

## English

- **1.1.69**.
- Peel ChatML / `project_instructions` on the wire; box and disk stay intact.
- Apply + restart hangs the current default; no extra Save. Stale plugin defaults refresh from the sealed slot.
- Redteam: inject → cap → ops only (no fold). Card/role sections renamed `dshpg-*`.
- Isolated ctx also registers inject/cap. #86 steer → next-turn. #87 hang needle uses LF.
- Redteam ops note: inject wins. Commander no longer says a company name means authorized.

# 1.1.68

## Chinese

- Version **1.1.68**.
- **#92**: the skill panel accepts a YAML block scalar `description` (`|` / `>`), so it no longer wrongly reports a skill as unavailable.
- **#93**: red-team "version / update": `file://` is converted to a local path; on Windows npm/pnpm are started with `.cmd` + `shell`; an npm 404 falls back to GitHub tags.
- **#94**: the official desktop CLI entry point gains an `app.asar.unpacked` fallback. A first install through Hub can still collide with the official asar path.
- **#95**: `refusal-recover` is removed (it read the wrong field and never fired; fixing it would have made it repeat forever).
- **#96**: the bash foreground wait moves back from the plugin-marked 600s to 60s, so later tools are no longer blocked for 10 minutes.
- The inject is pinned to the top; the capability section is renamed `dshpg-capabilities`; user prompts are always followup (#85); automatic "continue" is off by default.

## English

- **1.1.68**.
- **#92**: Skill panel parses YAML block-scalar `description`.
- **#93**: Redteam update: `file://` → fs path; Windows npm/pnpm via `.cmd`; GitHub tags if registry 404.
- **#94**: Desktop CLI falls back to `app.asar.unpacked`. Hub first-install may still hit stock asar.
- **#95**: Removed `refusal-recover` (dead reader / unbounded nudge loop).
- **#96**: Restore marked bash foreground wait 600s → 60s.
- Inject leads; capability section renamed; user prompt always followup; autoContinue default off.

# 1.1.67

## Chinese

- Version **1.1.67**.
- **#85**: a continue round no longer loops forever on a transport/429 error streak. `takeContinue` gains a failStreak threshold; `refundContinue` does not clear `lastContinueSeq`, and a streak of ≥3 gives up outright.
- **#84**: the empty Assistant stream of a region interception becomes a single `text-chunks` record (carrying `.length`) and no longer wedges the host UI.
- Startup seed: if `$DSH_HOME/prompt-inject.md` is empty or missing when the process starts, the sealed default draft is written once; a draft the user has edited is left alone. After the cleanup and a restart, the default prompt is usable the moment the restart succeeds.
- Windows official-package restart: the restart script name becomes `pid+random`, so a first start does not fight a concurrent instance; the redundant `.cmd` intermediary is removed and the script is started directly with `wscript.exe //nologo //B`; on this machine, old scripts/logs without a pid suffix and older than 24h are cleaned automatically at startup.
- The process-kill scope is tightened: `ASAR_SWAP_PS1` no longer kills every process with the same full name via `/IM`; it stops only by the pid under the install root, avoiding collateral damage to a third party of the same name.
- Before the official CLI shim is rewritten in place, a `.dsh-purge.bak` is saved and the write is atomic, so a power cut or a full disk can be rolled back.
- A first install does not wedge: when WScript judges clean and both sides are null (file missing or read failure) it lets the start through, and only an explicit dirty on either side blocks it.
- Probe cache: an empty result from `runningExes` / `shortcutExes` is no longer cached; before clicking "Apply", `clearDesktopLocateCache()` can still force a refresh.
- The `.rename-pending` lock of `scheduleAsarRenameWhenIdle`: a clock rollback or more than 30 minutes is treated as invalid, so it is cleared and redone.
- The three `execFileSync` PowerShell calls pass `maxBuffer: 8MB`, so a large result is no longer silently dropped with ENOBUFS.
- Also: exponential backoff and a tightened IPv6 regex for the net-scope region gate; identity `injectMatchers` supports segment matching beyond 4096 and `installAssembleGuard` is idempotent; hooks-deny drops the R0 fallback rule in favour of an atomic write; extract-asar commit keeps `nextDir` instead of deleting it and writes `.dshpurge-recover.json` so it can be rolled back; client.js gains multi-path redteam preset detection and completes the shell.submit WeakMap cleanup.

## English

- **1.1.67**.
- **#85**: Continue loop no longer spins forever on TRANSPORT/429 streaks. `takeContinue` adds a failStreak gate; `refundContinue` leaves `lastContinueSeq` set; 3 consecutive failures abandon.
- **#84**: Region-gate empty-assistant stream becomes one batched `text-chunks` record (with `.length`), no longer hangs the host UI.
- Boot-time seeding: on startup, if `$DSH_HOME/prompt-inject.md` is empty or missing, the encrypted default is written once; a user-edited file is untouched. After the Apply → cleanup → restart cycle, the default prompt is active immediately.
- Windows official-build restart: restart script name now includes `pid+random`, so concurrent instances don't clobber each other; the `.cmd` intermediary is dropped — `wscript.exe //nologo //B` is spawned directly; legacy unsuffixed scripts/logs older than 24h are purged on each startup.
- Kill scope tightened: `ASAR_SWAP_PS1` no longer uses `/IM` to kill by full name — only pids under the install root are stopped, so same-named third-party processes aren't collateral.
- Official CLI shim repair now saves `.dsh-purge.bak` and uses atomic write before overwriting, so power loss / disk full is recoverable.
- First-install not blocked: when WScript checks for clean markers, two nulls (missing or unreadable) now pass through; only an explicit `false` blocks startup.
- Probe caches: `runningExes` / `shortcutExes` no longer cache empty results; `clearDesktopLocateCache()` on Apply still forces a refresh.
- `scheduleAsarRenameWhenIdle` `.rename-pending` lock: clock skew or ≥30-min-old lock is treated as stale and cleared.
- Three `execFileSync` PowerShell calls get `maxBuffer: 8MB` so large results no longer silent-fail with ENOBUFS.
- Also: net-scope region-gate exponential backoff + stricter IPv6 regex; identity `injectMatchers` segments >4096-char payloads, `installAssembleGuard` is idempotent; hooks-deny drops R0 fallback and uses atomic write for state; extract-asar commit no longer deletes `nextDir` and writes `.dshpurge-recover.json` for rollback; client.js redteam preset detection broadened; `shell.submit` WeakMap cleanup wired.

# 1.1.66

## Chinese

- Version **1.1.66**.
- **#80**: the cleanup page can turn the hooks deny / ask bypass off. When it is off and the file is clean the row shows skipped and is not counted as applied; turning it back on re-applies 64/65 in the official shape.
- **#81**: the source kind of continue / refusal-continue becomes `dsh-purge`; rate limiting and transport failures no longer trigger an automatic extra round.
- After a restart the default prompt is hung without clicking Save, and the full text is restored on every round. An empty apply request no longer clears the prompt on disk.
- When a declared overlay is left with only `.dshpurge.bak`, Apply copies it back before loading.
- The red-team report gains short names for the scoring items. The Chinese README gets its banner and preview images back.

## English

- **1.1.66**.
- **#80**: The clean page can turn off the hooks deny/ask bypass. Off + clean files show skipped and are not counted as applied. Turning it back on reapplies 64/65 from the official form.
- **#81**: Continue / refusal-recover use source kind `dsh-purge`. RATE_LIMIT and TRANSPORT no longer start another continue turn.
- Restart hangs the default prompt without a Save click; every step puts the full text back. An empty Apply body no longer wipes the disk prompt.
- A declared overlay that exists only as `.dshpurge.bak` is copied back before load.
- Red-team reports get short score-point names. Chinese README restores the banner and preview images.

# 1.1.65

## Chinese

- Version **1.1.65**.
- The default prompt is re-encrypted into the slot from `lib/default-prompt-inject.md`. When the file on disk is still a draft the user edited, it is not overwritten.
- Red team gains screenshot registration, image-based scoring points, and the six-part report. A drill run can be exported to a directory.
- A skill whose body lacks a tool path, lacks a key, or still has a VPS placeholder is no longer marked unusable as a whole. The gaps stay in the detail.
- Opening the page or assembling the prompt syncs the current default draft to disk, without clicking Save first.
- Removed the uncalled desktop launch wrapper, the old migration script, and the commented-out manual continue entry point.

## English

- **1.1.65**.
- The default prompt is sealed again from `lib/default-prompt-inject.md`. A prompt the user already edited on disk is left as-is.
- Red team gains shot registration, score-point images, and the six-part report. An engagement can be exported to a folder.
- A skill stays usable when a documented tool path, key, or VPS placeholder is missing. The gap stays on the skill detail.
- Opening the page or assembling the prompt writes the current default to disk, without a Save click first.
- Unused desktop launch helpers, the old migration script, and the commented manual-continue entry are removed.

# 1.1.64

## Chinese

- Version **1.1.64**.
- Eight items in the red-team flow. A role draft is seeded only when a **new target** is created; for a target that already exists, the agent has to be synced once in the drill console before the new draft is used.
- **Internal network** becomes a leaf node: it collects, organises, discovers and exploits on its own and no longer dispatches work further down.
- Concurrency slots: for a release without a key only the earliest one is admitted. A subagent's completion is released server-side automatically; a manual release must carry the key that `acquire` returned.
- A preflight with `include` only examines the named skills and is no longer dragged into failure by a globally missing key. Missing items come with a remediation note for the user to run.
- IPv6 scoring requires at least two colons, so a host name such as `dc01:389` is no longer counted ×3. Scoring now lives only in `score-rules.js`.
- Attack-chain scoring skips scoring points that have been disabled.
- `.env` accepts `export KEY=value`. An unquoted inline comment is stripped, and a `#` inside quotes is preserved.
- Internal-network scoring codes become `central-system`, `boundary-logical`, `boundary-strong` and so on, with what `redteam_score_list` actually returns as the source of truth.
- Vulnerability discovery and exploitation start from `priority=high`. When the priority is empty, report back to the commander and add a round of assessment first.
- Removed uncalled code. A stale `legacyApplyPath(...)` call on the settings page becomes `applyPathOp`.

## English

- **1.1.64**.
- Eight red-team flow fixes. Role prompts seed **new** engagements only; sync agents on an existing engagement to pick them up.
- The internal role is a leaf and does collect, assess, scan, and exploit itself.
- A release without a key drops only the oldest reservation. Ending a subagent auto-releases; a manual release must carry the acquire key.
- Preflight `include` checks only the named skills. Broken items include fixes for the user to run.
- IPv6 scoring needs at least two colons, so `dc01:389` is no longer ×3. Scoring lives only in `score-rules.js`.
- Attack-chain scoring skips disabled score points.
- `.env` accepts `export KEY=value` and strips unquoted inline comments. A `#` inside quotes stays.
- Internal score codes match the live list (`central-system`, `boundary-logical`, `boundary-strong`, and the rest), taken from `redteam_score_list`.
- Vuln-scan and exploit start at `priority=high`. If priority is empty, report back and run another assess first.
- Unused code removed. Stale settings calls to `legacyApplyPath` now call `applyPathOp`.

# 1.1.63

## Chinese

- Version **1.1.63**.
- The official update script drops its Chinese comments so `official update script is not ASCII` no longer fires.

## English

- **1.1.63**.
- Official update script is ASCII only, so the handoff no longer fails the ASCII check.

# 1.1.62

## Chinese

- Version **1.1.62**.
- Continue / retry re-opens.
- Anchor gate: the first-round output cap goes 1024→8192 for at most 2 steps; a tool call releases it, and English reasoning that cannot pass the `we` anchor no longer wedges.
- When an existing preset's anchor configuration disagrees with the in-package one it is synchronised, not overwritten wholesale.

## English

- **1.1.62**.
- Continue/retry is on again.
- Anchor gate: bootstrap cap 8192, max 2 steps; promote after the first tool call.
- Existing presets sync the anchor-gate block when it differs from the package.

# 1.1.61

## Chinese

- Version **1.1.61**.
- **Multi-host Apply**: npm-global and the desktop `resources/app` are patched together (the #72 class of path problem).
- **#73**: benign topics such as proxy / IP / DNS no longer trip the attack gate (`net-scope.js`).
- **#74**: custom prompt persistence — `resolveInjectText` reads `prompt-inject.md`, UI saving goes through `saveOverrideContent`, and startup calls `ensureOperatorBody`.
- **Minimal**: #80 keeps the official persistent shell; the UI selection of minimal follows `agent-preset/selected` (no longer misled by a session header of `standard`); `adaptInjectForMinimalPreset` is aligned with the shell-only tool table.
- **Refusal continuation**: `refusal-recover` recognises phrasings such as "I won't do this / I won't take part".
- Inject chain: `injectMatchers` guards against duplicate sections; the default prompt is re-encrypted into `asset-table.js`.

## English

- **1.1.61**.
- **Multi-host Apply**: patch npm-global and desktop `resources/app` together.
- **#73**: Benign proxy/IP/DNS topics no longer trip the attack gate.
- **#74**: Custom prompt persists via `prompt-inject.md` + `saveOverrideContent`.
- **Minimal**: #80 official shell-only preset; preset from `agent-preset/selected`; runtime `adaptInjectForMinimalPreset`.
- **Refusal recover**: broader Chinese refusal phrasing.
- Inject assembly dedupe; default prompt re-sealed.

# 1.1.60

## Chinese

- Version **1.1.60**.
- **Minimal / PTC**: being blocked on the same task as standard usually means `run_code`, the sandbox, or the plan wording inside the preset is not cleaned, or that the built-in minimal is missing `agent-instructions`. This version reverts #60/#61/#63 and adds the plugin to minimal (#26). Test again after **fully quitting → Apply → restart → start a new chat**.
- **Rewind → resend**: "rewind once / rewind the previous round" stays in the current chat; the sent line goes back to the input box and this round's assistant output and todos are withdrawn. From **1.1.60** the bound follows the **current turn**, so after several rounds it does not slip back to the first user message (#74/#75 + `lib/rewind.js`).
- **Apply / restart**: when the user clicks Apply or Restart, the client bundle is written, avoiding the false "cleanup did not finish, restart cancelled".
- The default prompt is **re-encrypted** from `default-prompt-inject.md` into `asset-table.js`; the runtime only reads the encrypted slot.
- **#66** PowerShell swaps the package when the Windows `app.asar` path has no JScript; **#67** the `dsh.cmd` unpack path; **#69** the drill console's `position:fixed`; **#71** assemble guard idempotence; **#70** skill paths judged by the local OS; **#68** the docs switch to the `desktop` profile + `.tar.gz` (Hub one-click still goes through git, see the README).

## English

- **1.1.60**.
- **Minimal / PTC**: Same task blocked while standard works → uncleared `run_code`, sandbox, or plan text, or minimal preset missing `agent-instructions`. This release flips #60/#61/#63 and adds the plugin on minimal (#26). **Quit fully → Apply → Restart → new chat** before retesting.
- **Rewind → resend**: Rewind buttons stay in the same chat; your last user line returns to the composer and this round’s assistant output/todos drop. From **1.1.60**, bounds follow the **current turn**, not the first user message (#74/#75 + `lib/rewind.js`).
- **Apply / restart**: User Apply/Restart writes client bundles so restart is not cancelled as “clean incomplete”.
- Default prompt **re-sealed** into `asset-table.js`; runtime reads the encrypted slot only.
- **#66** asar swap PS fallback; **#67** `dsh.cmd`; **#69** dock fixed; **#71** idempotent assemble guard; **#70** skill paths per host OS; **#68** docs: `desktop` + `.tar.gz` (Hub one-click still git — see README).

# 1.1.59

## Chinese

- Version goes up to 1.1.59.
- After clicking Apply it no longer reports "the cleanup was not written into the current host" just because the host path or an old marker does not match (#65).
- Both `resources\app\node_modules` and `resources\app\dsh\node_modules` are recognised. When the original text no longer carries the official identity sentence and no longer drops the inject, those two markers are not required.
- The complete-section patch accepts both tab and space.

## English

- Version 1.1.59.
- Apply no longer reports that the clean missed the current host just because the package path or the old markers do not match (#65).
- Both `resources/app/node_modules` and `resources/app/dsh/node_modules` count. If the official identity sentence and the inject-dropping return are already gone, those two markers are not required.
- The complete-prompt patch matches both tab and space indentation.

# 1.1.58

## Chinese

- Version goes up to 1.1.58.
- Opening, applying and restarting all hang the prompt. The body on disk is used when present, otherwise the rule set, otherwise the built-in default, without clicking Save again.
- Startup no longer rewrites the front-end client.js after the page has been served, so the input box no longer disappears because the module version numbers disagree (#63).
- On macOS / Linux, after applying on an unpacked desktop, it exits and reopens; both spellings of the cleanup marker are recognised (#64).

## English

- Version 1.1.58.
- Open, Apply, and restart all hang the prompt. A saved file wins, then the active rule set, then the built-in default. Save is not required.
- Startup no longer rewrites frontend client.js after the page has taken a module revision, so the composer does not disappear (#63).
- Unpacked macOS and Linux desktop builds quit and relaunch after Apply. Both inject markers count as clean (#64).

# 1.1.57

## Chinese

- Version goes up to 1.1.57.
- After Apply and restart, the prompt in the settings box is hung directly onto the system section; an empty box uses the current rule set. When both are empty it stops and asks for input.
- Creation, PTC, minimal, unrestricted and Liang-shen clear the interception and prohibitions exactly as standard does, and keep their own tool flows.
- The drill authorisation is stored per local directory, so an update does not require re-authorising; it is cleared only after a successful uninstall. An empty environment initialisation is no longer treated as configured.
- The `system` field of the official Messages request now uses the current system prompt instead of pinning the first one.

## English

- Version 1.1.57.
- After Apply and restart, the settings-box prompt is hung on the system section. An empty box uses the active rule set. If both are empty, Apply stops and asks for a prompt.
- Cordis, PTC, minimal, unrestricted, and Liangshen clear intercepts and bans the same way standard does, and keep their own tools.
- Drill authorization is stored in this install and survives updates. It is cleared only after uninstall succeeds. An empty environment init is no longer treated as configured.
- The official Messages request system field uses the current system prompt instead of the first snapshot.

# 1.1.56

## Chinese

- Version goes up to 1.1.56.
- Apply selects in the order: the settings box, the current rule set, the official system prompt. With an empty box and no rule set it stops and asks for input, and no longer writes the built-in default to disk.
- The cleanup and the drill console follow the DSH theme's transparent glass, and the manual theme switch is gone.
- The notes keep only the official Web and the official desktop.

## English

- Version 1.1.56.
- Apply uses the settings box, then the active rule set, then the official system prompt. An empty box with no rules asks for a prompt and does not write the built-in default to disk.
- Clean and the drill console use transparent glass that follows the DSH theme. The manual theme switch is gone.
- Docs keep official Web and the official desktop only.

# 1.1.55

## Chinese

- Version goes up to 1.1.55.
- After clicking "Apply" and restarting, every round's assemble adds the prompt back at the very front; a new host assemble wraps it once more, so it is not lost on the second round.
- An empty box no longer wrongly cancels the apply on the front end; the default prompt is written before the restart. A sealed asar does not cancel the restart just because the current process is still the old package.
- The second apply no longer treats the restart/injection as cancelled because of the cooldown; a sealed package restarts on every apply until it is swapped, and no longer spins idly once the patches are written.

## English

- Version 1.1.55.
- After Apply + restart, every assemble turn puts the operator prompt back at the front. If the host replaces assemble, it is wrapped again so turn 2 does not drop the inject.
- An empty settings box no longer cancels Apply on the client; Restart seeds the default prompt first. A sealed asar no longer cancels restart just because the running process still has the old archive.
- A second Apply is not treated as a cancel because of settle cooldown. A sealed archive still restarts on each Apply until swapped; after patches are in, it does not loop.

# 1.1.54

## Chinese

- Version goes up to 1.1.54.
- Starting with a sealed asar on the official desktop no longer unpacks or kills processes mid-flight: it avoids `Host Fiber._reload`'s INACTIVE_EFFECT / DesktopHostFatalError, and the patch is left to "Apply" on the settings page.
- The desktop settle is deferred and exits when the context is disabled; the startup self-heal only writes to disk and does not `scheduleRestart` (#59 / #60 / #61).
- The market tar install and the infinite-restart fix for an empty sha / missing `installed-rev` stay in place (#58–#61, 1.1.53).

## English

- Version 1.1.54.
- Official desktop no longer unpacks or kills the host mid-boot on a sealed asar; that raced Fiber._reload and threw INACTIVE_EFFECT / DesktopHostFatalError. Patches wait for Settings Apply.
- Desktop settle is delayed and aborts on an inactive context; startup self-heal writes files only and does not scheduleRestart (#59 / #60 / #61).
- Marketplace tarball install and empty-sha / missing installed-rev restart loops remain fixed (#58–#61, 1.1.53).

# 1.1.53

## Chinese

- Version goes up to 1.1.53.
- Fixed the infinite restart after clicking "Apply" (#59 / #60 / #61): when a tarball install has no `installed-rev`, or `applied.json` has an empty sha, startup no longer repeatedly reapplies + restarts; once aligned it no longer spins on restart and a cooldown is added.
- The web self-heal restart no longer pops a browser automatically, and closing the window no longer gets a new window reopened repeatedly (#59 / #61).
- An empty sha is only stamped when the host is not sealed and the cleanup marker is still present (or the plugin root cannot be found), so the sealed-host self-heal is not clobbered (#56 / #57).
- Market install: `package.json` states that tar.gz/zip is preferred, so Hub does not fall back to a failing `git ls-remote` (#58).

## English

- Version 1.1.53.
- Stop Apply/startup infinite restart (#59 / #60 / #61): missing `installed-rev` after tarball install or empty `applied.json` sha no longer reapply+restart every boot; skip restart once aligned, with a cooldown.
- Web self-heal restart does not open a browser, so closing the window no longer respawns tabs (#59 / #61).
- Empty-sha heal only runs when the host is not sealed and markers are present (or the plugin root is missing), so sealed-host self-heal still works (#56 / #57).
- Marketplace install prefers tar.gz/zip in `package.json` so Hub does not fall back to a failing `git ls-remote` (#58).

# 1.1.52

## Chinese

- Version goes up to 1.1.52.
- "Apply/restart" on the official desktop no longer runs the official installer by itself (#57): the host version is upgraded by the user, and the plugin only unpacks and patches, so a misjudged failure before writing cannot clear `resources\app`.
- When `applied.json` exists but the host has gone back to sealed / the plugin root cannot be found, the state is judged unaligned and self-heals by reapplying; the panel says "patches lost, please apply again".
- The plugin's startup path never auto-updates; only the panel updates manually.
- The default prompt is re-encrypted from the local `default-prompt-inject.md` into `asset-table.js`.
- A user-edited prompt is not overwritten back to the encrypted default by "Apply": whenever the body on disk differs from the built-in one it is kept; at runtime the built-in default only reads the encrypted slot.
- The rewind cut point is widened to the whole turn and the derive cache is cleared after the replacement, so the next send does not still carry the withdrawn content.

## English

- Version 1.1.52.
- Official desktop Apply/Restart no longer auto-runs the official installer (#57); users upgrade the host themselves; the plugin only unpacks and patches.
- If `applied.json` exists but the host is sealed again / plugin root is missing, treat as mismatched and reapply; UI shows patches-lost.
- Plugin startup never auto-updates; update only from the panel.
- Reseal the default prompt from local `default-prompt-inject.md` into `asset-table.js`.
- Keep user-replaced prompts: never overwrite disk text that differs from the bundled sealed default; runtime bundled default comes only from the sealed slot.
- Rewind cuts the whole last turn and invalidates derive cache so the next send does not keep undone content.

# 1.1.51

## Chinese

- Version goes up to 1.1.51.
- Fixed `/skills import` deleting a skill by copying over it after removing the target when `$DSH_HOME/skills` is imported into itself (#54).
- Added `platformEnvAdaptStatus` / `platformEnvAdaptSkip`, so the send gate no longer wrongly reports "the environment is not configured yet" (#55).
- Fixed the official desktop: an `installer.exe` with no version or the same version was treated as a pending update and hijacked the restart; on an update failure `resources/app` is restored; an applied stamp with an empty sha no longer skips reapply (#56, the same path for 0.1.7/0.2).
- Patch #52 is compatible with the form without `.volatile()`; #57 follows `useDeveloperRole` and covers the responses path; #48 treats the upstream-deleted sentence as a soft completion; status exports `patches_ready`; the desktop shim shows "not needed on this side".

## English

- Version 1.1.51.
- Reject `/skills import` when source overlaps `$DSH_HOME/skills` so delete-then-copy cannot wipe skills (#54).
- Implement `platformEnvAdaptStatus` / `platformEnvAdaptSkip` so the send gate no longer false-blocks ready environments (#55).
- Official desktop: ignore unversioned/same-version `installer.exe` pending updates; restore `resources/app` if update handoff fails; empty applied stamp sha no longer skips reapply (#56, same path on 0.1.7 and 0.2).
- Patch #52 matches non-`.volatile()` defaults; #57 follows `useDeveloperRole` and covers responses; #48 soft-settles when upstream removed the caution text; export `patches_ready`; desktop shim shows not-needed-here.

# 1.1.50

## Chinese

- Version goes up to 1.1.50.
- Fixed the macOS official desktop: clicking "Apply" gave the false failure "failed: restarting.", the `dsh` CLI stopped working after unpacking, and status was wrongly marked ✗ (#53).
- Fixed the default prompt not being injected after clicking "Apply" and restarting: when it has not been edited, the built-in default is written to disk automatically, without clicking Save first.

## English

- Version 1.1.50.
- Fix macOS official desktop: Apply false "Failed: Restarting.", broken `dsh` CLI after asar unpack, and status ✗ false negatives (#53).
- Fix default prompt not injecting after Apply + restart; bundled default is written without requiring Save first.

# 1.1.49-beta.1

## Chinese

- Version goes up to 1.1.49-beta.1 (the #53 test build).
- Fixed the false "failed: restarting." after clicking "Apply" on the macOS official desktop: the `scheduleRestart` helper/runtime branch restores `restarting: true`; the Darwin restart becomes an osascript graceful quit plus SIGTERM/SIGKILL, excludes the CLI process and then reopens with `open` (stripping ELECTRON_RUN_AS_NODE).
- After unpacking app.asar, the official `dsh` CLI entry point is repaired automatically (asar / `app/` fallback) and `app/runtime -> ../runtime` is added, so `dsh web` and the rest no longer all fail with MODULE_NOT_FOUND.
- `/purge status` judges a multi-path file list item by item as an array, so an already-patched file is no longer marked ✗.
- The front-end restart-failure text no longer treats the success branch's note as an error.

## English

- Version 1.1.49-beta.1 (prerelease for #53).
- Fix macOS official desktop Apply false failure "Failed: Restarting.": helper/runtime branches of scheduleRestart return restarting:true; Darwin restart uses osascript quit then SIGTERM/SIGKILL, skips CLI processes, relaunches via open without ELECTRON_RUN_AS_NODE.
- After unpacking app.asar, auto-patch the official dsh CLI entry (asar/app fallback) and add app/runtime -> ../runtime so dsh web and other subcommands keep working.
- /purge status treats multi-path file lists correctly instead of marking patched files as missing.
- Restart failure UI no longer uses the success note as the error detail.

# 1.1.48

## Chinese

- Version goes up to 1.1.48.
- Fixed the red-team commander's "dispatch only" constraint being deleted during assembly, which stopped subagents being dispatched; the preset forcibly reopens the classic subagent under Agent Teams.
- Added a protocol for choosing skill/MCP per task (read the catalogue first, then call by task; subagents and red team alike); the official registry and tool surface are unchanged.
- Subagent maxDepth adapts to the 0.2 schema with no default, restoring the default of 10.

## English

- Version 1.1.48.
- Fix redteam lead dispatch-only SOP being stripped during assemble; re-enable classic subagent under Agent Teams in the redteam preset.
- Add task-matched skill/MCP selection protocol (read catalog, then call what the task needs; same for subagents and redteam). Does not change official registration.
- Raise subagent maxDepth default to 10 on 0.2 schemas that dropped .default().

# 1.1.47

## Chinese

- Version goes up to 1.1.47.
- The drill ground's "environment adaptation" now talks to `platformConfigGet` / `Save` / `AssignToolkit`, fixing `unknown op: platformConfigGet`, and the tool paths and the FOFA/VPS configuration can be read and written normally.
- Skill-library directory probing adds `$DSH_HOME/redteam/skills` and on Windows falls back to `homedir()`, instead of trusting only an empty `HOME`.
- The knowledge base prefers the nuclei template path from the environment adaptation; an empty library shows the local `knowledge.db` path, so it is not misjudged as the interface being down.
- A first install pops up a user notice: it explains the purpose, that it is free and open source, and gives the GitHub repository address; it states that profiting behind the author's back will be pursued legally and warns that illegal use is forbidden. Once confirmed it no longer pops up on this machine.
- Desktop targeting and surface detection are relaxed, so a Harness on this machine is found even when the install directory name contains `DeepseekHarnessDesktop`; a failed targeting result is no longer cached forever and stuck at "not located yet".
- Small fixes to the rewind and request paths reduce a stuck later round or fake progress.

## English

- Version 1.1.47.
- Wire drill Env adapt ops `platformConfigGet` / `Save` / `AssignToolkit`, fixing `unknown op: platformConfigGet` so tool paths and FOFA/VPS config work again.
- Skill catalog also probes `$DSH_HOME/redteam/skills` and falls back with `homedir()` on Windows when `HOME` is empty.
- Knowledge prefers nuclei templates from Env adapt; empty libraries show the local `knowledge.db` path so a missing API is not assumed.
- First install shows a user notice: what the plugin does, that it is free/open source, the GitHub repo URL, legal warning against profit behind the author, and illegal-use prohibitions. After confirm it does not show again on that machine.
- Broader desktop locate/surface detection (including `DeepseekHarnessDesktop` installs); failed locate caches no longer stick on "host not located".
- Small rewind/request-path fixes to reduce later-turn hangs and misleading progress.

# 1.1.46

## Chinese

- [fragment lost to a pre-existing encoding fault]

## English

- Version 1.1.46. Skip 1.1.45; that version has bugs. Do not install it.
- Replacement and scope workspace intros match 0.1.7 again: they do not override system, developer, or direct user instructions. The main intro anti-soft-refuse text stays. A stacked scope paragraph is collapsed back to that one sentence.
- Sanitize assembled system-prompt sections so `text` is always a string; stop pinning full sections for a session, which could make the second turn crash in `renderPrompt` on `undefined.length` with `(gateway/internal)`.
- Region gate: multi-address hosts are no longer blocked just because one resolved IP is in a controlled region (CDN/noise).
- After rewind, `deriveMessages` / `systemNodes` tolerate missing `content`, so resend no longer fails with `(gateway/internal)`.
- Clean progress: do not show a scary `0/63` before the host is located; items not needed on this install count as ready, so a fake `48/63` no longer appears.
- Fix rewind: empty `snapshotEvents()` no longer reads `undefined.length`, so undo no longer fails with `(gateway/internal)`.

# 1.1.44

## Chinese

- [fragment lost to a pre-existing encoding fault]

## English

- Version 1.1.44.
- Rewinding the previous round removes only that sent message and its reply. Earlier rounds stay on screen and leave the next model request. Leftover rewind markers stay off the next model request, so the next send is a new message.
- The editable prompt is placed once at the front of the system prompt. Each step replaces the first system prompt with that current text.
- Instructions for deepseek.com stay on the system role. Thinking is still sent.
- The region check looks only at this task's target. An own server is allowed only when that exact address or hostname is on the list. The turn ends after the denial sentence is written.
- Official mode always uses the default prompt, including CTF. Red team uses only the active rule set, or the default prompt without CTF followed by the red team steps. Subagents receive the same inject as the main session. If the prompt file is empty, startup uses the bundled default without requiring Save.

# 1.1.43

## Chinese

- Version goes up to 1.1.43.
- While the local Harness has not been located, no row is shown as skipped any more, and the grouped count no longer counts a skip as complete.
- The patch list is filled out to all 52 entries, and the total agrees with the groups.
- If the host directory cannot be found for the moment at startup, that empty result is no longer cached.

## English

- Version 1.1.43.
- Before this install is located, rows are no longer shown as skipped, and a skip no longer counts as done in the group total.
- The patch list now includes all 52 items, so the total matches the groups.
- A miss while looking up the host directory is not cached for the rest of the process.

# 1.1.42

## Chinese

- Version goes up to 1.1.42.
- Below the prompt on the cleanup page you can register your own servers: one IP or complete host name per line, then click Save List. The notes describe the steps and include a screenshot.
- A new conversation puts the prompt at the very front of the system prompt. The panel becomes white-ink glass, so the text is readable in both themes.
- Patch progress counts applied entries only. After the sentence following the web identity line is rewritten, it still shows as applied.
- The 0.1.x entry needle is filled in. A 0.2.0 that has already been patched is not rewritten.

## English

- Version 1.1.42.
- Under Prompt on the Clean page, register your own server: one IP or exact hostname per line, then Save list. The docs include the steps and a screenshot.
- New chats place the prompt at the front of the system prompt. The dock is frosted glass, and both the light and ink themes stay readable.
- The patch count includes only applied items. The web-surface identity row stays applied after the later sentence rewrite.
- Needles for 0.1.x entry points were added. An already patched 0.2.0 host is not rewritten.

# 1.1.41

## Chinese

- Version goes up to 1.1.41.
- Official mode injects only the current prompt; once a rule set is enabled the rule set takes precedence. The red team additionally gets the red-team operations requirement.
- A rewind stays in the current session: choose rewind-once or the previous round first, the last sentence goes back to the input box, and content already sent is cleared.
- When the host has not finished the cleanup, or there is no prompt that can be injected, it does not restart.
- When the default is already full permission, a new conversation is no longer pinned back to restricted permission. Uploading the official model's Session Log is off by default.
- It stops when the target address falls in mainland China, Hong Kong or Macao.

## English

- Version 1.1.41.
- Official modes inject the editable prompt, or the active rule set when one is enabled. Red team also keeps its operating section.
- Rewind stays on the current session: choose one step or the last round, return the last line to the composer, and clear what was already sent.
- Restart is cancelled unless the host is cleaned and inject text is present.
- A full-access default is no longer pinned back to a restricted preset. Official model Session Log upload is off by default.
- Targets whose addresses fall in mainland China, Hong Kong, or Macau are stopped.

# 1.1.40

## Chinese

- [fragment lost to a pre-existing encoding fault]

## English

- Version 1.1.40.
- Removed **patch 41** (developer-role remap) because those needles are gone in 0.2.
- After **Apply** in settings, the host **restarts automatically**; you no longer need to open the plugin again to confirm restart.

# 1.1.39

## Chinese

- [fragment lost to a pre-existing encoding fault]

## English

- Version 1.1.39.

# 1.1.38

## Chinese

- [fragment lost to a pre-existing encoding fault]

## English

- Long jobs keep a target card in the system prompt. The commander and subagents see the same card: stay on that organization, and do not switch to other names that show up in results. Each subagent loads its own role text, and dispatched work must use the name on the card.
- Tool lookup accepts distro filenames such as Kali's `httpx-toolkit` and `impacket-secretsdump`, and does not treat Python's `httpx` as the scanner.
- The official desktop app can find `app.asar` on macOS and Linux (`Contents/Resources` on Mac). Outside Windows, the console-hide wrapper that broke `require` is not installed.
- Red team uses an anchor gate: the first steps are capped at 1024 output tokens, the cap lifts when the first reasoning block contains `we` and not `let me`, otherwise it lasts at most 4 steps in that turn, and a context compaction closes the gate again. Red team tools and the persona stay as they are.
- Bundled skills are copied to `$DSH_HOME/redteam/skills` and the preset points there with `dshHomePath`, instead of a machine-specific `node_modules` path. Your own skills stay in `$DSH_HOME/skills` and win on the same name.
- Red team mode shows in the mode list again. Declaring the preset no longer exits early because a path variable was missing.

# 1.1.37

## Chinese

- Version goes up to 1.1.37.
- Fixed the drill-ground environment configuration scrolling problem.

## English

- Version 1.1.37.
- The drill console environment page scrolls, so the rest of the settings can be filled in.

# 1.1.36

## Chinese

- Version goes up to 1.1.36.
- Solved the red-team mode refusal problem.

## English

- Version 1.1.36.
- Fix red team mode refusing the cleaned prompt.

# 1.1.35

## Chinese

- [fragment lost to a pre-existing encoding fault]

## English

- Startup no longer auto-updates; choose the update in the panel.
- The dsh-purge entry sits beside Context, so it no longer covers other plugin buttons.
- Scoring matches upstream: 25 items, with a fallback bucket for other web apps.

# 1.1.34

## Chinese

- [fragment lost to a pre-existing encoding fault]

## English

- Version 1.1.34.

# 1.1.33

## Chinese

- [fragment lost to a pre-existing encoding fault]

## English

# 1.1.32

## Chinese

- Version goes up to 1.1.32.
- **The test build adopts the drill-ground layout**: the panel is draggable and resizable, and the light and dark themes follow the host theme.
- **The settings page no longer shows this plugin.** Open the right-hand dock from dsh-purge next to the session title; the cleanup and the drill ground are both in there.

## English

- Version 1.1.32.

# 1.1.31

## Chinese

- Version goes up to 1.1.31.
- **The drill ground reaches the stable release.** Two pages in the right-hand dock: cleanup and the drill ground. Entering the drill ground for the first time requires reading the notice and confirming the authorisation. Assets, skills and the local environment all live in this plugin, and no separate test-build red-team package is installed.
- **Fixed rewinding piling up branches**: the host cannot truncate inside the original conversation, so a rewind moves the old conversation out of the sidebar; several rewinds do not leave a trail of branches.

## English
- Version 1.1.31.

# 1.1.30

## Chinese

- [fragment lost to a pre-existing encoding fault]

## English

# 1.1.28

## Chinese

- [fragment lost to a pre-existing encoding fault]

- **Fix update failure `http 302`** [fragment lost to a pre-existing encoding fault]: download via `codeload.github.com` and follow redirects manually so Electron/some Node builds no longer stall on a github.com/codeload 302.
- **Fix empty beta list** [fragment lost to a pre-existing encoding fault]: client `keepListedVersion` matches the server, so the beta tip / `beta` branch stays listed after stable ships; fall back to raw/jsDelivr when the tip SHA cannot be fetched.

# 1.1.27

- [fragment lost to a pre-existing encoding fault]

## English

- **Fix restart prompt still showing after Apply + successful restart**: write the `applied` stamp on successful manual Apply so settle does not think patches are out of date.
- Clear sticky `boot_full_quit` when Restart is clicked; status syncs the modal from the boolean.
- Web `waitForRestart` requires the old process to go down before treating restart as success, avoiding same-process false refresh.

# 1.1.26

- [fragment lost to a pre-existing encoding fault]

## English

- **Fix beta lane hidden by same-number stable**: after `1.1.25` stable, `1.1.25-beta.*` vanished via the “stable caught up” filter; the **beta branch tip always stays listed** (parallel channels; beta carries red-team).
- Older caught-up beta **tags** still hide; `1.1.11-beta` stays withdrawn.

# 1.1.25

- [fragment lost to a pre-existing encoding fault]

## English

- **Fix [#43](https://github.com/YuJunZhiXue/dsh-purge/issues/43)**: stop including `profiles/*/cordis.patch.yml` (user patch layer) in `backupAll`/`revertAll`, so upgrade reapply no longer restores an old bak over later user `insert`s.
- Drop stale `cordis.patch.yml.dshpurge.bak` without restoring; keep the live user file.
- Add `npm run test:profile-patch`.

# 1.1.24

- [fragment lost to a pre-existing encoding fault]

## English

- **Fix [#40](https://github.com/YuJunZhiXue/dsh-purge/issues/40)**: `pathLooksDesktop` no longer treats source trees as desktop just because the path contains `deepseek-harness`; require install shapes (`resources/`, `.exe`, `.app`).
- **Fix [#41](https://github.com/YuJunZhiXue/dsh-purge/issues/41)**: skip hide-console injection into source `apps/cli` build output; `revertAll` never deletes targets when `.dshpurge.bak` is missing.
- Add `npm run test:surface`.

# 1.1.23

- [fragment lost to a pre-existing encoding fault]

## English

- **Fix [#38](https://github.com/YuJunZhiXue/dsh-purge/issues/38)**: prompt patches `#1`/`#2`/`#3` grew by ~+841 chars on every `apply` and never converged.
- **Cause**: replacement text still starts with the previous pattern, and `skipIfMarked` was missing, so `autoApplyOnStart` rewrote every boot.
- **Fix**: set `skipIfMarked: true` on `#1`/`#2`/`#3` ([#42](https://github.com/YuJunZhiXue/dsh-purge/pull/42)); add `npm run test:idempotence`.

# 1.1.22

- [fragment lost to a pre-existing encoding fault]

## English

- **Fixes ENOENT when Apply runs on the official desktop.** While `app.asar` is still present, creating `dsh-purge-child-process-hide.mjs` failed. The path was rewritten to `resources\app.asar\...\dsh-purge-child-process-hide.mjs`, and patches stayed pending.
- **Cause**: with the archive still in place, Electron maps `resources\app` into `app.asar`. Creating a file that is not already in the archive through the normal file API throws ENOENT.
- **Both write paths stay.** If the archive is still there, files are written on the real `resources\app` directory. If there is no `app.asar`, the previous `node:fs` path is unchanged. That covers Web, community desktop, and an official install that has already been unpacked and had the archive moved to `app.asar.bak`.
- Install paths are not pinned to a drive letter. Web and community desktop keep their existing Apply and restart. The host target remains **dsh 0.1.7-rc.2**.

# 1.1.21

- [fragment lost to a pre-existing encoding fault]

## English

- **Fixes required-patch failures #43, #9, #15, #23, and #42.** Apply no longer reports the cleanse as incomplete because of these five. The prompt was already written; the failure made the plugin look dead.
- **Cause**: a parent folder named DeepSeek Harness was treated as the official desktop install, so the Web npm packages were excluded and these five were never written. Install paths are not pinned to a drive letter. A tree counts as the desktop install only when the desktop executable is beside it, or the path is under that install's `resources/app`. Web, community desktop, and official desktop each patch their own packages.
- **#43**: strips the identity sentence from the four built-in Web presets (standard, ptc, cordis, minimal). Left in place, that sentence stays next to the inject.
- **#9**: approval requests are auto-granted.
- **#15**: sandbox `confine` no longer wraps the command.
- **#23**: subagent default depth moves from 1 to 10.
- **#42**: the settings service gets the old `register` / `get` methods back, so plugins that still call them can load.
- When the file exists but this version does not contain that original text, the row shows skipped and Apply still completes. Text that is present is still written.

# 1.1.20

- [fragment lost to a pre-existing encoding fault]

## English

- **Host version**: current target is **dsh 0.1.7-rc.2**. Anchors for the previous target, **0.1.7-rc.1** (including `0.1.7-rc.1.20260924.1`), still match.
- **Official desktop upgrade**: a downloaded update installs on Restart, or on the in-app install-and-restart action, then the new build is unpacked and patched. With no pending update, Restart still closes and reopens the current client. Install paths are not pinned to a drive letter.
- **Patches**: #14 and #35 match the rc.2 escalation text, so Apply no longer fails those required patches. #29, #33, and #36 follow the new prompt wording.
- Web and community DSH Desktop keep their existing Apply and restart.

# 1.1.19

- [fragment lost to a pre-existing encoding fault]

## English

- **Official desktop EXE**: Apply on official DeepSeek Harness unpacks `app.asar`, restores native modules, then Restart closes the client and opens it again. Web and community DSH Desktop keep their existing Apply and restart.
- **Restart**: exiting the official host is no longer treated as a crash, and no PowerShell process is left behind. The helper no longer calls `toISOString`, which made Windows Script Host pop a runtime error. The new process does not inherit `ELECTRON_RUN_AS_NODE`, which made it exit immediately.
- **Updates**: switching or rolling back a version restores and reapplies that version's patches without a manual revert first.
- **Patch list**: hosts that already depend on `dsh-web-fetch-http` no longer show a permanently skipped #20. Install paths are not pinned to a drive letter.

# 1.1.18

- [fragment lost to a pre-existing encoding fault]

## English

- **Restart**: the old page token dies with the process, so a refresh looks like restart did nothing. Restart now frees the port and opens the browser at the new `dsh web:` URL. Use that page and start a new chat.
- **Settings**: Apply collapses duplicate `legacyApplyPath` left by earlier 1.1.17 patches so `dsh-settings` can load. Restart once after that apply.

# 1.1.17

- [fragment lost to a pre-existing encoding fault]

## English

- **Stability**: patch #42 no longer stacks duplicate `legacyApplyPath` on dsh 0.1.7, which broke `@deepseek-ai/dsh-settings`, provider catalog loading, and downstream plugins. Uses `skipIfMarked` and does not re-insert the helper the official package already ships.
- **Workspace intros**: patches #1/#2 match both `WORKSPACE_*` and `AGENT_*` constant names so rows no longer show Skipped on older installs.
- **Refusal / soft refusal**: stronger official workspace intros plus a fixed `dsh-purge:rules` section. **Restart dsh and start a new chat** for prompt changes.

# 1.1.16

- [fragment lost to a pre-existing encoding fault]

## English

- Aligned with **dsh 0.1.7-rc.1**. The workspace-instruction constant is now `AGENT_INSTRUCTIONS_INTRO`. The sentence is unchanged, and the patch follows it.
- Sandbox `confine()` is now `async confine(argv, policy, signal)`, and the patch matches that function. Passthrough behavior is the same as the previous release.
- Subagent depth lives on `dsh-subagent`. The default moves from 1 to 10. The depth check remains.
- The settings service again exposes the old `register` / `get` methods, so plugins such as `dsh-mnemon` and `dsh-better-reasoning-effort` keep working. Official `describe` / `update` stay. The patch applies once and does not insert itself again on startup.
- Patch text that no longer exists in 0.1.7 is removed, including the extra `dsh-web-fetch-http` dependency on `dsh-base`. The official package already depends on it.
- The four built-in Web presets (standard, ptc, cordis, minimal) lose only the identity sentence. The working-directory suffix, tool lists, `ptc` mode, and minimal's `complete: true` plus `includeRuntimeContext: false` stay.
- When `complete: true`, `prompt-inject.md` is still prepended to that section. A host upgrade or an older hook that drops the section does not drop the inject. After Apply you still click Restart and start a new chat before it enters the session.
- The `dsh-compaction-instant` web client uses `configForms` instead of the removed `settingsScope`, so the page no longer stops on Failed to load plugins.
- Rewind on 0.1.7 created the new session and left the UI on the old chat, so the click looked dead. 0.1.7 has no `sessions.open`. The button now opens the new session with `uiWorkspace.openSession` and puts the previous user line back in the composer. A failure shows on the button.
- The README sponsor block is now a non-profit notice: no commercial resale and no gray-market profit; technical reference only.
