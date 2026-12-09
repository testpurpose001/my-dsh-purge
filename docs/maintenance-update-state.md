# Leftover update state and the waiting-for-restart determination (1.6.41)

## Root cause

The old scheduler cleared the pending-restart record only when `pendingVersion === runningVersion`. Automatically installing 1.6.33 and then upgrading straight to 1.6.40 would leave 1.6.33 behind forever; that same old record would also block later automatic installations. A single successful metadata check could also hide an installation-failure notice when `hasUpdate=false`.

## The evidence now

- Running version: fixed when the module first loads, and it does not change with an on-disk package switch during the life of the process.
- On-disk version: read from the current profile's logical `node_modules/dsh-purge-community/package.json`; a package in pnpm's old store is not treated as the current installation, and no other profile is borrowed.
- The two are the same: clear the old `pendingVersion/restartRequired`; keep `lastPendingVersion`, `pendingResolution`, the installation time and the failed-target record. Even when a lower rolled-back version has been loaded, the outdated waiting state can still be released.
- The two differ: show the actual on-disk version and the running version, and keep waiting for a manual restart. This applies to both upgrade and rollback. Only a partial multi-profile failure of the same pending version may follow the existing repair retry path; it will not overwrite another manual rollback.
- Unknown version, wrong package identity, missing or unreadable file: show an explicit status-check error and pause automatic installation. It must not be treated as "recovered" or hide the old record.
- Installation failures and check failures are kept separately; a successful network check, having no new version, or the restart itself cannot prove that a failed target was repaired. Only a successful installation retry clears the installation error.

Startup and automatic checks migrate the state; the maintenance page's GET only returns a view computed by the same rules and does not write settings or install anything. The automatic check/install switches, check interval, prompts, rules, permissions and other plugins are unchanged. Patches are not applied and no restart happens automatically.

## Users already stuck by an old version

An old process cannot obtain the new scheduler by itself. First install the official 1.6.41 manually from the maintenance page (or with the standalone installer); do not flip the update switch back and forth, and do not delete the whole state directory. After installation the user must still exit and reopen DSH once. Old records are reconciled automatically once the new version is loaded. On rollback the existing automatic-update switch is unchanged; if you need to stay on an old version long-term, use the existing version-pinning option.

## Regression entry points

- `test/update-status.test.mjs`: cross-version, waiting-for-restart, rollback, read failure, install failure and concurrent manual package switching.
- `test/update-policy.test.mjs` / `test/update-recovery.test.mjs`: the independent switches, retries, multi-profile partial failure and failure recovery.
- Panel maintenance tests: running/on-disk version indication, unknown state, and network and installation errors shown together; no installation or restart is triggered.
- `scripts/verify-rollback-runtime.mjs`: installs the package, rolls back, re-upgrades and injects failure recovery through the real DSH CLI; it preserves the loaded module while checking the pnpm logical installation path and the running version.

Acceptance uses only a throwaway profile. Do not modify the user's update-preferences.json, prompts or proxy, and do not start or exit the user's DSH, just to verify something.
