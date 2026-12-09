# 1.6.61 maintenance record

This batch handles only general maintenance matters, update networking, Web routing and skill directory discovery. No host patch definitions, default prompts, permission policies or automatic restart behavior were changed.

## #92: Lock publication, release and finalization

- The older version wrote metadata only after `open(wx)`, so a process exiting between the two steps would leave an empty lock. The new version first writes a complete unique-owner record, then atomically publishes the compatible lock using a hard link on the same filesystem. The directory gate continues to coordinate new-version processes, and older versions can still see `maintenance.lock`.
- The two lock names must correspond to the same inode; arbitrary additional hard links are not accepted. If the filesystem does not support this operation, it stops and reports, and does not fall back to an implementation with an empty-file window.
- A failed release no longer drops the directory gate. After limited retries a warning is reported; only the original release closure already recorded by this process may be retried before the next acquisition. Other live processes, unknown hosts and invalid content are not lock-stolen due to age.
- Both `LOCK_UNREADABLE` and `LOCK_LOST` stop writing, but they mean a read fault and an explicit record change/absence respectively. The recovery action must also re-confirm ownership.
- Cleanup errors after the verification commit is complete retain the recovery directory and return an explicit warning, and no longer falsely trigger a rollback. Failures before the commit still follow the original transactional recovery.
- An empty/corrupted lock that already exists does not prove the owner is dead, and it continues to report busy. No automatic lock-deletion button was added.
- Official 1.6.59 has no 30-minute lock-stealing logic; no heartbeat system is added for this unproven assumption.

## #106: Subpath deployment

The panel identifies the mount point from the actually loaded plugin script path; when that evidence is unusable it falls back to the same-origin page/base path. API, refresh and environment queries share URL resolution, external links are not rewritten, and credentials are not sent to a cross-origin base. Root paths and the desktop entry remain compatible.

## PR #99: Update channel

The update-channel UI and separate settings file proposed by the contributor are retained, with request isolation and the SOCKS5 handshake reimplemented:

- A single async request holds its own environment snapshot, multiple instances do not cross-contaminate, and `process.env` or the system proxy is not written.
- Supplying only a token still inherits the existing HTTP(S)_PROXY/NO_PROXY; leaving it blank means inherit, not forced direct connection.
- The GitHub token is sent only to the API host; cross-host redirects regenerate the request headers. Public status does not echo back the token or proxy authentication details.
- The local credentials file is written atomically, with POSIX permissions 0600. A corrupted read raises an error instead of silently ignoring the configuration.
- SOCKS5 uses proxy-side domain resolution and supports optional username/password authentication; it validates the negotiation version, authentication method and lengths, bounds the response cache, and preserves TLS verification, download-source restrictions and SHA256 verification.

## PR #103: Skill discovery

Bundled presets use the host's default skill directories and do not re-register the user's DSH directory. The actual host provider verifies the user DSH/agents, project DSH/agents and bundled five categories of directory, and preserves `disable-model-invocation`. User-modified presets still follow the original protections and are not forcibly overwritten.

## Installation and boundaries

The default installer confirms that the CLI can be located before creating a recovery transaction; a failure does not move profile dependencies first. This diagnostic cannot replace actual compatibility verification of a third-party distribution.

The precise root cause of the office-skills loss/corruption in #95 has not been obtained. This batch keeps the real link-target protection test but does not treat it as already fixed at the reporter's site. #89, PR #102 and PR #113 continue to be handled separately; no third-party package-switching gate bypass was enabled, no Cookie port merging, no raising of the HTTP header limit, and rc.5/alpha hosts were not automatically marked as verified.

## Acceptance

Acceptance of the local final candidate package:

- macOS Node full suite: 405 items, 393 passed, 12 skipped by platform/runtime environment, 0 failed.
- Windows 11 / 4090 Node full suite: 405 items, 380 passed, 25 skipped, 0 failed. Real Electron lock and link-deletion tests on Mac and Windows each passed 32 items (explicitly waiting for the child process, checking the exit code and non-empty results).
- Panel regression: 25 items passed, and real HTTP subpath requests were exercised; CJS packaging, formatting, documentation and TGZ smoke checks passed.
- On Mac, the actual official CLI + pnpm was run in an isolated directory: first install, upgrade, rollback, re-upgrade, install failure and rollback-failure recovery; file/link dependencies and external target-file sentinels were preserved. Legacy installation-alias migration was also verified with the actual CLI, with settings and prompt sentinels preserved.
- Real host skill providers on both platforms verified the five directory categories, absence of duplication, and the model-invocation prohibition marker.
- Real local TLS over HTTP CONNECT / SOCKS5 transport verified authentication isolation, cross-host redirects, certificate-mismatch rejection, timeouts and archive SHA256; system trust and the user agent were not changed.

Skipped items do not count as passed; the Electron supplementary tests on Windows/macOS are counted separately from the Node counts. This does not claim that affected users' third-party distributions, on-site office-skills corruption or a full GUI session has been restored. The official DSH, the user profile and the proxy were not involved in test modifications. Cloud checks and release artifacts must still be verified after merge/release.


### Known limitation of the full Windows 4090 flow

After explicitly waiting for Electron, the actual installation flow failed while backing up the old files: Defender quarantined `skills/redteam/unauth-exploit.md` and the read returned `UNKNOWN`. The path, time and exception in the local protection record are consistent, and the detection name is `Backdoor:PHP/Chopper.E!dha`; the record shows the quarantine succeeded and nothing was executed. The scan result alone cannot establish whether this was a false positive.

A byte-by-byte comparison of that file in the published 1.6.60 and in this candidate package shows 8298 bytes and SHA256 `d70e456d4c0ae0a2b4c2e767dc5c3d0a3131af3be1dc4f3cdc6ed21a8dcd7129` in both; this batch did not modify that content. This evidence cannot replace an on-site reproduction by the #95 reporter.

Defender was not disabled, no exclusions were set, no quarantined file was restored and no skill was trimmed to obtain a pass. The Windows Node tests and Electron lock tests passed, but **the full upgrade/rollback acceptance on the 4090 did not pass**. The initially PowerShell-driven empty log and exit code do not count as evidence; GitHub three-platform installation and real runtime checks subsequently all passed. The maintainer, having been informed of the above limitation, explicitly requested the release, so this release was made within that scope, with the 4090 blocker retained as a known issue and no claim of on-site recovery.
