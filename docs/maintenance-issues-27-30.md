# Update integrity and diagnostics review (#27–#30)

This change concerns only updates, backup rollback, version comparison and diagnostics. It does not modify the prompt filtering policy, permission settings, the tool table or user configuration, and it does not automatically apply host patches, exit or restart DSH.

## #28: per-profile checking and retries

The old logic treated any successful installation as installed and checked for updates against the version of the current plugin copy. After two profiles partially succeeded, the failed copy could be missed.

The new logic reads each profile's `node_modules/dsh-purge-community/package.json` one by one. Profiles sharing the same package directory are also handled separately, because the manifest and the link are independent. A missing or unreadable package is shown as needing repair, not as up to date.

- `ok` means all targets succeeded; `applied` means only that this run did change at least one target.
- A partial failure retains `hasUpdate` and each target's error, does not commit a global version pin, and does not write the automatic-update completion guard marker.
- The next automatic check still obeys the user's check switch, install switch and version pin; crossing the "waiting for restart" guard is allowed only when a version split is confirmed on disk, in order to install the failed targets.
- A profile already at the target version is not installed again. Automatic update does not downgrade a newer copy; a user explicitly choosing a historical version can still roll back.
- Back up before installing, roll back per target on failure, and check the actual package version after installing. A release version is never passed off directly as the running version.
- When a manual switch to a pinned historical version partially fails, it continues to show failure and that exact version must be retried; the original pin is not changed arbitrarily, nor is it converted into an automatic update.

## #29: verification of the legacy ZIP channel

The official TGZ channel already had SHA256SUMS verification. What was added here is the upstream source ZIP path:

1. Resolve the user-selected branch/tag into a full commit SHA via the GitHub API.
2. Read that commit's full Git tree; truncation, an unknown file type or an illegal path fails immediately.
3. Download only the codeload ZIP for that pinned SHA, and no longer follow a moving branch during the download.
4. Use a size-limited Node unzipper that only produces regular files/directories and does not create symlinks from inside the archive.
5. Compute the object digest of every file in Git blob format and compare it against that commit's tree; extra files, missing files and changed content all fail. Only after all pass is anything written into the installation directory.
6. Record the commit actually verified, rather than looking up a possibly moved branch again after installation.

This proves "the downloaded content matches the commit the GitHub API points to"; it is not a publisher signature or a certification of the upstream code's safety. Its trust source is still GitHub HTTPS/API; when the API is unavailable, rate-limited or the manifest is incomplete it stays failed, and does not degrade into installing without verification. User settings, the original installation and backups are preserved.

## PR #27 review and additions

The contributor's diagnostics, version comparison, status stamp, brief-occupancy retry and rollback fixes are retained, and the following were added:

- When a status read throws or returns an incomplete record, it is unknown and must not show all green. An explicit `missing_file`/`na` is still distinguished from "no status returned".
- SemVer ignores build metadata; pre-release numeric fields are compared as integers and support numbers beyond Number's exact range.
- On rollback, `node_modules` and `.git` that were not included in the backup are preserved; if any move-back fails, that rollback is undone and an error is reported — it must not leave only a retired directory and claim success.
- An ordinary-file snapshot copy preserves rwx permissions, to prevent losing the CLI executable bit after rollback.
- A half-installed directory produced by a failed new installation is moved to an isolated location to preserve diagnostic evidence; a previously existing directory is not deleted arbitrarily. Installer errors likewise keep the snapshot ID.

Boundary: automatic recovery of the whole dependency graph/lock file after a package-manager failure is not a transactional guarantee added here. The existing snapshot rollback capability is retained; a failure path that only restores the manifest must not be called a complete dependency-graph rollback.

## #30: investigation of ordinary-task capability

At present "the model's intelligence has dropped" cannot be confirmed, and there is no evidence supporting the conclusions "thinking is necessarily interrupted" or "tasks can only be split / the plugin must be disabled".

Isolated observation of ordinary tasks (no model calls, no user installation touched):

| Item | Observation |
| --- | --- |
| Project rules and memory carried as a system section | Removed when the corresponding filtering policy is enabled; preserved when that filtering is off |
| Tool descriptions, skill directory, ordinary user task fixtures | Preserved in both groups |
| Default wait for a question, explicit 60 seconds | The current code preserves 120 seconds and 60 seconds respectively; it is no longer fixed at 1 second |
| Explicit infinite wait | Still differs from native: currently capped at 300 seconds |
| Interjection | A regression test with a real method body now exists; this cannot prove that the reporter's installation has applied and loaded the new code |

**Where something is carried matters**: the rule loss above only demonstrates the behavior of a specific system section, and does not mean all workspace rules are lost. In DSH rc.2 the message-type `agent-instructions` and the system section are different channels. The user's version, policy, actual input and host load state need to be checked separately.

A later model-level comparison should pin the DSH/model version, reasoning level, tools and an ordinary task repository; use a clean native copy and a plugin copy, interleave at least three repetitions, and record completion rate, constraint adherence, repeated tool calls, elapsed time and tokens. Turning the plugin off alone is not a clean baseline, because host disk modifications may still be present.

What the reporter needs to provide: DSH and plugin versions, one ordinary task that can be shared publicly, the expected result and the actual error, and whether the plugin was manually applied and DSH reopened after the update. Do not ask for private prompts, the full configuration, tokens or an entire chat record. The investigation stays open until a reproducible sample is available, and this maintenance fix does not promise to improve model output quality.
