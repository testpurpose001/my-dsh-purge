# #86 / #87 fixes and the #89 reproduction boundary

## Scope of 1.6.60

- #86: in 1.6.58–1.6.59 the missing-target-file branch referenced an undeclared `detail`, which interrupted apply. Only this invalid write was removed; the existing missing_file / na / partial diagnostics and the patch content are unchanged, and a missing file is not counted as success.
- #87 / PR #88: fixes the maintenance lock left behind by an abnormal process exit, and protects concurrent maintenance, long-running legacy tasks, and install/rollback failure recovery.
- #89: this release only provides isolated Windows measurements and a diagnostic record; **the package-switch helper's startup mechanism was not changed, and no fix for #89 is claimed**.

## Locks and recovery

`maintenance.guard/` is a mutual-exclusion directory shared by the new writer and the reclaimer. The owner file is written completely in a unique temporary directory first, then the non-empty directory is published atomically. Reclamation deletes only the unique files of owners confirmed finished, then uses a non-recursive rmdir; even if another process has already acquired a new lock, its new owner file is not deleted and its directory is not moved away.

`maintenance.lock` is still maintained to block legacy maintainers, compatible with bare PID, pid:nonce and host:pid:nonce legacy records. New records contain hostname, PID, creation time and a unique token. Reclamation happens only when a same-machine PID has disappeared, or the system process start time is clearly later than the lock's creation time. **A lock is not deleted on the basis of "more than 30 minutes" or "the heartbeat has not updated"**; legacy long tasks never had a heartbeat to begin with. A failed read, a cross-machine record, an invalid PID/content, or an inability to obtain process information all preserve the scene and are reported. Determining PID reuse requires the real process start time, not just the process name.

The CLI and the panel's manual cleanup entry point also acquire the same maintenance lock, to avoid cleaning backup objects that are currently being built.

Ownership is re-verified after each async step of install/rollback, before writing the manifest and configuration, and before cleanup and failure recovery. When the lock is lost or cannot be read, subsequent commits stop, and an old checkpoint is not automatically restored onto the new writer's files; the recovery directory is preserved. An already-started external installer cannot be withdrawn by a JavaScript check, so a normally live process is not allowed to be lock-stolen automatically.

Users are not advised to delete locks by hand. If the owner is unknown, first identify the corresponding process, lock time, operation record and whether the profile is shared; collect only redacted evidence, and do not ask for prompts, the whole profile or credentials.

## Windows #89

On the 4090, using a throwaway Electron runtime, a throwaway holder process and a fake archive, without starting, stopping or modifying the production DSH:

1. Ordinary Electron launcher exit: the existing helper keeps running, and after the holder exits it successfully moves the test archive, with identical backup contents.
2. `scripts/check-windows-job-handoff.ps1`: places an isolated Electron into a Job Object explicitly set with `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE` and confirms that the helper also belongs to that Job; after the test Job is closed the helper is terminated, the state is still waiting_for_quit, and the test archive remains as it was. The failure symptom from the report has been rebuilt.

This proves that one specific process-lifecycle mechanism can produce that symptom; **it does not prove that the reporter's DSH is necessarily managed by the same Job**. It is still necessary to confirm the launch method (ordinary desktop / manager / task proxy), the exact exit method, and the helper's parent process and Job ownership before exit. The parent-child relationship alone must not be used to assert that Windows will automatically terminate all descendants.

The script accepts only an isolated Electron under TEMP, and terminates only test processes it created itself. It must not be run against the production DSH, and it is not used to repair package switching automatically. When the reproduction is not achieved it fails and preserves the evidence.

## Acceptance

Lock tests include a real child-process crash, real multi-process mutual exclusion, controlled interleaving, PID reuse, the legacy format, cross-machine/unknown locks, a disk write failure and a failed lock read. The install/rollback lost-lock tests use an isolated profile and a constructed installer failure; the full CLI/pnpm installation, migration and rollback are run separately by `scripts/check-install-lifecycle-runtime.mjs` on an isolated copy. The two are not conflated into full desktop UI acceptance, nor do they test model reply quality.


### Subsequent Job Object control retest

The reporter supplied a measured value of `0x2000` (terminate member processes when the last Job handle closes). Under the same conditions, Windows 11 non-administrator PowerShell 5.1 and a real Electron runtime can reproduce the 1.6.59 helper being terminated. The revised launcher checks Job membership first and, inside the Job, submits a one-shot helper through local WMI. If system policy refuses creation, the error and broker log are preserved. The helper still uses the original package hash, operation token and same-path host exit as the conditions for package switching.

A real archive control was performed in TEMP using Electron's bundled default_app.asar. `-ExpectLegacyFailure` verifies that the old helper disappears with the Job and the original archive stays intact; the default verifies that the new helper survives, waits for a separate test host to exit, completes the package switch and restores the same SHA256 from the backup. This test does not start a production desktop window. Upgrade and rollback of the Windows release package on the complete plugin must be accepted separately.
