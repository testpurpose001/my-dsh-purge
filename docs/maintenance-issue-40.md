# #40: desktop archive entry point and on-disk diagnostic target disagree

## Reproduced root cause

1.6.31's panel status locates the actual directory via `gatherState → findAiBase`, while selfcheck locates it from the current startup script via
`currentHost → normalizeHostBase`. When Electron starts from
`Resources/app.asar/dsh/.../dsh-desktop-host/lib/index.js`, the latter yields the root inside the archive.
The patch checker's `isFile` explicitly excludes paths inside `.asar/`, so it reports a required target there as
`missing_file`, even when the same installation's `Resources/app/dsh/...` already has the corresponding file.

This was reproduced with a throwaway archive of real Electron 44.7.0: for the same test file, the actual directory was `applied`,
and the archive path was `missing_file`. This proves the code defect exists; it does not mean that the cause of each of the reporter's red items has been confirmed from their screenshot alone. #40 still needs the DSH version, launch method, target path and layout details.

## Handling in 1.6.32

- A read-only `diagnosticHost` was added, shared by panel status, selfcheck, diagnose and CLI diagnose.
- Only the archive entry point of the already-selected installation is resolved to the actual directory under the same Resources: preferring `app`,
  then `app.asar.unpacked`. An existing but incomplete/unreadable preferred directory is not switched to a healthier one.
- An explicit actual path keeps its original target; without launch or explicit instance evidence the result is unknown, and other installations are not scanned.
- `currentHost`, installation, application, the patch table, migration, prompts and permission logic are unchanged.
- The raw patch detail and the layered selfcheck use the same on-disk target; the panel's merged display group and the raw entry count are still different,
  and #76's read-only preset applicability determination is also retained — the two numbers must not be forced to be equal.
- A layout problem is still reported while `app.asar` still exists; missing files, failures, unknown states and permission mismatches are all unhidden.
  Applied on disk does not prove that the current process loaded the modification.

## Verification

`npm run test:electron` adds a real ASAR scenario and verifies target agreement through the actual
status/selfcheck/diagnose HTTP handler registered with Cordis. It uses neutral diagnostic fixtures and does not call a model.
It also checks that genuinely missing items, sealed archives and deliberately configured permission differences still report errors, and that throwaway prompt/profile bytes are unchanged.
`test/instance.test.mjs` covers both physical directory layouts, partial directories, unpacked, permission denial,
explicit targets and absence of instance evidence. The existing default-preset, unknown/failed priority and npm nested-directory tests continue to run.

CI runs real Electron diagnostics on macOS and Windows; the three platforms continue to run installer and packaging tests.
The real desktop UI, the reporter's macOS 15 installation and the current process's load state are not replaced by these tests.

## Troubleshooting and rollback boundaries

First collect the exact DSH version, the installation/launch method, and whether DSH was just updated, then check status.ai_base,
selfcheck.host, host-status's disk/process fields and the error entries. Redact usernames and private directory names before sharing; do not upload prompts, credentials, the full configuration or an entire backup.

Do not change permissions, delete the archive or re-apply all patches merely to clear the red. When a full user exit is needed, explain why first;
the DSH must not be restarted automatically. This fix does not migrate user data; rolling back the plugin package restores the old diagnostic behavior and must not restore old user settings.

The Windows CI full Node test fixes `--test-concurrency=2`, to avoid cold-start contention when several test files launch
PowerShell at the same time. A 12-second status wait timeout was reproduced on a GitHub runner, and another
PowerShell case took about 26 seconds; the same source passed the full suite on the 4090. Only test concurrency is limited; the test list,
assertions, production helper timeouts and failure checks are unchanged.

## 1.6.35: separate root cause and handling after the reporter's follow-up

The reporter has supplied macOS 15.7.4, official Desktop 0.2.1-rc.2 nightly, a standalone Homebrew CLI and on-site disk evidence. The target split of 1.6.32 is gone; the remaining archive is still the official original, not a false red. macOS's HTTP apply at the time did not arrange a wait-for-quit helper the way Windows did, so "prompting for a restart" could not guarantee that a package switch happened.

macOS apply now arranges a standalone CJS helper, running in a throwaway directory outside the application, using the real on-disk fs, and waiting for all processes inside the selected `.app/Contents` to exit (excluding the helper itself). The backup uses an exclusive hard link on the same filesystem and verifies inode, device and SHA-256, then removes the original entry point; an existing backup is never overwritten. While waiting it verifies the archive identity, and after exit it re-verifies the main entry point and the known runtime link. Missing write permission, lock conflicts, an archive update or incomplete unpacking all stop and preserve the original, with no automatic privilege escalation.

- `handoff`: `not_scheduled`, `starting/ready/waiting_for_quit/moving`, `complete`, `failed/expired/helper_stopped/unreadable` and so on. Waits are up to 30 minutes; an unknown old lock is not preempted. An old completion record encountering a new archive returns `archive_reappeared`; a vanished backup returns `backup_missing`.
- `disk` and `process` remain independent: a completed package switch does not prove that the code of the next run has been loaded; the standalone CLI's unknown process/permissions are still preserved.
- The Desktop shell path is resolved from the explicit target's Resources, and the terminal itself being Web/Node no longer causes the false #83 missing-file report; when the target file is genuinely missing, no other installation is searched for as a substitute.
- #71's family detection is scoped to the current DSH_HOME: local presets, each profile's actual package, the fallback package and dependency declarations. Only when no family exists is it na; an incomplete installation is still missing, corrupted YAML is still unmatched, and insufficient read/parse of dependencies is still unknown. The patch table and existing handling features are unchanged.

### User actions and redacted diagnostics

Upgrade the plugin first; click "Apply" in the desktop panel, and once you see "waiting for full exit", press **⌘Q**. The helper does not open DSH automatically. You can check from a terminal using the same verified installation path:

```sh
PURGE_DSH_CLI='/actual/install/Contents/Resources/app/dsh/node_modules/@deepseek-ai/dsh-desktop-host/lib/cli.js' purge-community host-status --profile desktop
PURGE_DSH_CLI='/actual/install/Contents/Resources/app/dsh/node_modules/@deepseek-ai/dsh-desktop-host/lib/cli.js' purge-community selfcheck --json --profile desktop
```

There is no need to set DSH_SURFACE additionally for shell diagnostics; do not mistake the example path for a real path. A bare CLI with no explicit target continuing to report unknown is the correct boundary. After `handoff.phase=complete`, open manually and re-test in the panel. Feedback only needs the plugin/DSH/macOS versions, handoff.phase/detail, disk/process and the remaining red items; paths may be redacted, and prompts/keys/full configuration should not be sent.

### Failure and rollback

1. When it does not complete, the original archive is usually still there. First check phase/detail, whether processes of the same installation are still running, the unpacked entry point/runtime and the current directory's write permission; do not simply delete the lock/archive or change permissions globally. After the helper reports failed/expired, the user re-applies once the original problem is resolved; an unknown old lock requires manual confirmation of ownership.
2. If the next launch is abnormal after completion, the user must first exit fully. Check the **same installation's** backup path and archive_sha256 in the status record; the original app.asar must not exist, and the backup must exist with a matching hash, before the backup is restored to app.asar. If a new archive already exists, do not overwrite it; diagnose the version conflict first. After restoration the user still opens it manually.
3. Plugin package rollback uses the existing snapshot flow; it does not write back old prompts, profile, permissions or gallery data. Host archive restoration and plugin rollback are performed separately.

### New actual verification

`test/macos-handoff.test.mjs` runs real standalone processes, covering manual-exit waiting, repeated requests, backup, archive update, a bad entry point/runtime, timeout, a bad record, an old lock, launch failure and invalidation of an old completion record.
`scripts/check-macos-handoff.mjs` uses a standalone **Electron.app 44.7.0** copy to actually start from the ASAR, and after applying, the test application quits by itself, confirming the helper survives, the backup hash, and that nothing reopened automatically, then explicitly starts a second time to confirm the entry point is `Resources/app`; the isolated settings hash is unchanged.
This is not the same as verifying the reporter's particular signature, permissions and nightly build, which still requires them to report back following the steps above. The original Windows helper code is unchanged, and the Windows Electron and full install/rollback tests continue to run.
