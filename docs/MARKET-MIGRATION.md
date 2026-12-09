# Installing or migrating Purge from a plugin marketplace

On first install, enter `https://kingcharleslzy-ai.github.io/dsh-purge/index.json` in DSH's "Plugins → Discover → Add index source", search for `dsh-purge-community`, and confirm the author is `kingcharleslzy-ai`. If you arrived from a third-party marketplace, first check the version and install source the card gives. When the card is out of date or nothing is found, you can add the index above directly. [Example values for the install window](INSTALLATION.md#install-addresses)

## How a third-party marketplace follows stable releases

- **Integrate with the DSH index**: on each refresh, match the full package name `dsh-purge-community` and `repository.url` among the index's `plugins`. Choose a stable version compatible with the target host, and keep `source.url`, the full `source.commit` and `engines` from that **same** version record. The catalog contains other plugins, so the first entry must not be taken as the community edition.
- **Show the TGZ install button**: on refresh, read the tag from [GitHub's latest stable release](https://github.com/kingcharleslzy-ai/dsh-purge/releases/latest), choose the TGZ in that release whose name contains the same version number, and hand its full download URL to DSH. When the user specifies a version, use the corresponding tag. For long-term listing, link the release page, or re-resolve on refresh; copying a command from a version in the README as a permanent entry will install an old package.
- **Keep a reproducible install source**: pass a pinned-version TGZ or a pinned commit to DSH. Writing `releases/latest/download/…` directly into a profile leaves a floating dependency, and pnpm may re-request it when installing other plugins offline later. [Migration notes for an existing floating dependency](INSTALLATION.md#a-floating-download-address-in-an-old-profile-blocks-other-plugins-164)

## Already have an old version installed: migrate directly, do not uninstall first

When the marketplace says "already installed as dsh-purge", that does not mean the community edition is installed. The two packages share the same entry ID, and force-enabling both at once will conflict. Use the [README's macOS / Windows install entry points](../README.md); it verifies the source and SHA256, backs up first, then migrates to the current profile. **Do not uninstall first, delete DSH_HOME or clear the prompt.**

1. Confirm the target DSH, the data directory and the profile. Run the installer's `--dry-run` (Windows `-DryRun`) to check; specify paths explicitly when they are not unique. Do not copy another user's directories.
2. Drop the dry-run flag and perform the migration. Other installation operations should be finished first; there is no need to stop chatting or to restart DSH automatically.
3. The installer preserves prompts, rules, update preferences, permissions, other plugins and the old package files. It only switches the Purge bundle and the recognized old package `name` references; configuration values and comments are preserved.
4. On success, note the `backup_id`. Exit and reopen manually when convenient, and check the loaded version; installing, applying host patches and restarting are three independent actions, and the last two are not performed automatically.

### What the Agent must watch for

- The official host CLI's installation rules are consistent, but a third-party marketplace may add directory filtering, duplicate-install protection, source conversion and load verification. A marketplace web page listing a plugin does not mean its `index.json` contains that plugin.
- Missing from npm does not mean there is no installation package. The standalone index is <https://kingcharleslzy-ai.github.io/dsh-purge/index.json>, and the Git version pins a full commit SHA. A third-party index omission should be fixed in its generator; do not forge npm metadata or lower the integrity checks.
- Migration recognizes only the standard entries for `dsh-purge`, redteam, presets, store and ui. A manual `insert`, an unknown ID, a dynamic package name and malformed YAML stay failed and restore dependencies; report the specific entry conflict, and do not delete parameters or blindly disable things to clear the error.
- `migrated_references` is the number of package references actually rewritten. 0 does not mean failure: when there is no explicit old-package override, no configuration change is needed. After success you should also check that the enabled list contains only the community package, that configuration composition has no duplicate IDs, and that the user's configuration values are still present.
- Roll back with `purge-community rollback <backup_id>`, which restores the old package entry and preserves current configuration values. A concurrently modified configuration, a corrupted migration record or a failed restore should be reported explicitly with the recovery directory preserved; a backup existing must not be taken as a successful rollback.
- On failure, only ask for the redacted marketplace name/version, DSH version, OS, install source and error code; do not collect full prompts, keys, configuration or backups.

## Tests and boundaries

`scripts/check-market-migration-runtime.mjs <official CLI> <old tgz> <candidate tgz>` creates a fresh isolated home and performs a real installation, configuration composition, rollback, re-upgrade and failure recovery, and checks private-content sentinels. It does not start the host or run plugin apply, so it is not a complete model-behavior test. It must be run on both Mac and Windows.

The third-party dsh-market's migration notice and the community index generator must be merged and released by their maintainers. Our new standalone installer can be used to migrate first; it must not be claimed that updating Purge can change marketplace blocking logic that has not yet loaded Purge.
