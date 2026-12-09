# Slow-network updates, configuration composition and audit permissions (#44 / PR #45–47)

## Order of operations for the update Agent

First establish whether the failure is at the version-lookup, download, verification or installation stage. Being able to reach the official API does not mean the release-assets domain is also reachable. The official TGZ previously used a 30-second download budget, and not every failure can be attributed to the other path's 12-second default.

1. No configuration is needed by default: the official archive download has a total budget of 180 seconds, including redirects and the response body; metadata still uses the original request budget.
2. On a slow network you may set `PURGE_DOWNLOAD_TIMEOUT_MS=300000` (milliseconds, range 30000–900000), which affects only the official release archive.
3. Without a CONNECT proxy but with a trusted URL-prefix service, the user may explicitly set `PURGE_GH_MIRROR=https://mirror.example/`. This is an example address; the project does not bundle or automatically choose a public mirror. Only an HTTPS default-port prefix with no username/password, query string or fragment is allowed; a prefix with a path is also supported.
4. That mirror carries only the community official TGZ. The API, verification manifest, README, branches and source ZIP are not rewritten through this entry point; the source channel keeps the 1.6.37 fix pointing at this repository. In mirror mode the SHA256 of that release asset is re-fetched from the official GitHub API; for old releases without a digest, SHA256SUMS is fetched from the official original address. If the official digest cannot be obtained, or the version/asset does not match, or byte verification fails, it stops — the mirror must not supply both the package and the basis for trusting it.
5. The variable should be inherited by the process that starts DSH; a container sets it in its own service configuration. Do not put a URL-prefix mirror into `HTTPS_PROXY`: the latter needs HTTP CONNECT. Do not automatically change the user's proxy, disable TLS verification or restart DSH. If the existing process has not inherited the new environment, let the user restart at their convenience.
6. Only after the download, digest and archive identity checks complete does it enter backup and installation; a network failure does not perform an installation rollback. A failure at the installation stage still uses the original backup/recovery flow, and the rollback capability must not be turned off because of it. A cached file is not the same as installed.

Resumable downloads are not supported yet. A connection making no progress is still bounded by the overall time limit. An invalid mirror must report an explicit error rather than automatically trying a string of third-party sites. The GitHub Token is sent only to api.github.com, not to a mirror.

## Configuration composition

Remove the same-named `dsh-purge` inject modification that precedes insert, keeping the complete definition inside insert. New installations no longer produce that warning about an entry whose target cannot be found; existing custom entries are not overwritten by this redundant segment. A user's later override still takes precedence; the red-team legacy package migration segment is not deleted and other warnings are not suppressed. The test uses the real host `composeEntries`, rather than only asserting strings against the YAML.

## Audit directory and running user

Log paths are not migrated, chown is not applied recursively, and a private directory is not widened to 755. New directories stay at 700, new logs stay at 600, and existing permissions are kept. Root ownership of the known audit directory and of `audit.jsonl`, `.1`, `.2` is handled only when called as root; the file must be a regular file with no hard links, and symlinks are refused. On Linux, the open directory and file descriptors are used to constrain the modification target, and logs created after rotation are also handed back to the target user.

- When DSH_HOME belongs to an ordinary user: use that UID/GID as the audit running user.
- When the container's DSH_HOME itself belongs to root: the post-`gosu` user cannot be determined automatically. First confirm the service's numeric UID/GID read-only, then have the user explicitly provide `PURGE_AUDIT_UID` and `PURGE_AUDIT_GID`. They must be provided as a pair; if a non-root home conflicts with the specified UID, the repair stops. Do not guess the username or recursively modify the whole data directory.
- An ordinary user has no chown permission: the plugin does not attempt privilege escalation; old root files require an administrator to act under the explicit user context described above. Windows has no POSIX ownership repair; a cross-user directory repair on macOS is not performed automatically.
- An audit write failure still returns false and warns, without blocking the main task; a permission error on read fails explicitly and is no longer disguised as an empty record.

The above fixes do not promise to repair other root-owned backup or configuration files. Those paths need separate diagnosis and must not be mixed into this audit fix.

## Verification and rollback

The regression covers slow sustained transfer, stall timeout, mirror redirects, official digest unavailable, a tampered package, download failure not installing/rolling back, and a post-install failure preserving the original recovery semantics. Linux CI uses real root and an unprivileged child process to cover a new directory, a legacy root log, historical rotation, an explicit container UID/GID and a link-escape negative case.

The three-platform official npm host acceptance uses an isolated directory: install 1.6.36 → install the candidate → roll back → re-upgrade → inject a rollback verification failure and recover; the configuration and prompt original bytes are checked. The existing macOS/Windows Electron manual-exit package-switch tests continue to run. The user's DSH is not started or restarted, and no model is called.

The Windows official npm host acceptance reproduced an ENOENT caused by mixing an 8.3 temporary directory alias with a long path, which made the pnpm store index filename too long. The installation entry point now resolves only actually existing archives to native real paths; it does not modify the global pnpm configuration, clear caches, or change backup identity.

Rollback of an installed package uses the existing Maintenance snapshot. The repaired audit ownership is not automatically changed back to root, since that would again prevent an ordinary user from writing. The original log contents and permissions were neither deleted nor widened.

This release keeps the 1.6.37 origin fix: the beta / source ZIP channel and the official release channel both point at this repository, and old constant names are kept as compatibility aliases. The source ZIP does not go through the TGZ mirror entry point above. Historical upstream inaccessibility does not block community official-version updates.
