# 1.6.48: custom body-text protection and installation aliases

## #72: body-text ownership cannot be guessed from keywords

The old version would consider the body text a plugin default as soon as it contained three template markers together, and would even ignore `customized: true`. Saving could succeed, but a later startup sync or apply could replace the custom content with the default.

This release unifies the determination across startup sync, apply and the default installation path:

- Explicitly saved custom content is preserved; keeping template markers does not change ownership.
- Non-empty body text is preserved when there is no state record, when the state is corrupted, or when manual editing makes the origin unconfirmable.
- The current default, and an old default with `customized: false` whose body fingerprint exactly matches the record, are still updated under the original logic.
- When reading the body text fails, writing stops and an error is returned; the error is not treated as an empty file.
- "Restore default" is still an explicit action, and does not change the injection position, boost section, host patches or existing switches.

Body text that an old version has already overwritten cannot be inferred and restored automatically. Look first at the user's own saved draft or a local backup, restore only confirmed body text, and do not restore a whole configuration in a way that overwrites later changes. Do not ask the user to upload private prompts to a public issue. An old default whose origin cannot be confirmed is preserved; when the new default is genuinely wanted, the user explicitly chooses "restore default".

## #74: check the dependency name and package identity separately

`node_modules/dsh-purge-community` is supported, as is the `node_modules/dsh-purge` alias whose actual `package.json.name` is `dsh-purge-community`. Only the currently and explicitly selected profile is checked, preferring its enabled bundle; the running process's old version is not used in place of the on-disk version, and other applications or global installations are not scanned.

A missing package, an identity/version mismatch, unreadability, or multiple different enabled copies still report an error. When neither of two different copies is explicitly selected, the ambiguity is also preserved. The genuine upstream `dsh-purge` is not passed off as the community edition. A third custom dependency name is outside the scope of this automatic migration, and the error must not be cleared by deleting the dependency or forging the version.

The YAML parser resolves from the verified package's real physical path, covering pnpm's isolated dependency layout. The backup records both the dependency name and the actual package name; rollback installs under the original dependency name and restores the corresponding bundle and known configuration references, preserving prompts, other settings and content the user added after the backup. The old backup format remains readable.

An old version with `reconciliationError` stops automatic installation, so you cannot simply wait for it to upgrade itself. Upgrade in place using the new standalone installer; there is no need to uninstall, delete lock files or clear state files. After installation the user arranges a manual restart; the current process still runs the old code. Rolling back to 1.6.47 or earlier also brings back the old body-text determination defect, and preserving files when the rollback completes does not mean the new protection is still in place after the old version reloads.

## Verification methods and boundaries

- `test/prompt-preservation.test.mjs`: saving, startup sync, apply, old-default migration, missing/corrupted state, manual editing, explicit restore-default, read failure.
- `test/installed-package.test.mjs`: standard name/alias, pnpm physical path resolution, multiple copies, missing selected entry point, wrong package identity and alias backup.
- `scripts/check-alias-install-runtime.mjs`: uses an explicit Mac CLI-only copy or a non-running Windows test copy and a fresh home, with the real DSH CLI/pnpm installing both names, performing automatic upgrade, manual snapshot rollback, re-upgrade, install-failure recovery, rollback-failure recovery, and byte-for-byte verification of user data. The Mac copy inherits the system write sandbox and is forbidden from writing to the production application and user DSH data.
- CI's `scripts/check-npm-alias-runtime.mjs` reuses the same scenario on an isolated official npm host and does not use the production profile.

These tests do not start the desktop application, do not automatically apply host patches, do not call a model, and do not state that passing installation means all model behavior has been verified.

## Actual record before release

The isolated copies on Mac and Windows 11 4090 both used Electron 44.7.0 / Node 24.21.0, and completed 1.6.47 → 1.6.48 with the official DSH CLI/pnpm; both installation names passed upgrade, rollback, re-upgrade, install-failure recovery, rollback-failure recovery and byte-for-byte body-text preservation. Windows encountered connection resets and timeouts accessing the official npm registry, then completed a real installation using the existing dependency cache; this does not mean that machine's online download path has recovered, and no proxy was changed.

Local full regression 360 items: 348 passed, 12 skipped because they apply only to other platforms, 0 failed; UI, documentation, client build consistency and packaging smoke all passed. The cloud additionally runs the three-platform installer and official npm host tests, and the final state is determined by the PR #75 check record.
