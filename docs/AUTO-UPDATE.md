# Update checks and automatic installation

The maintenance area has two independent switches: `autoCheck` (default true) and `autoInstall` (default false; if the legacy `autoUpdateOnStart=true` is present, that preference is retained). The check starts after a 30-second delay, and the interval `intervalHours` is an integer from 1 to 168 hours, default 6.

Turning checks off pauses installation but does not clear the installation preference; neither of these two is related to `autoApplyOnStart`. Settings are stored in `$DSH_HOME/dsh-purge/update-preferences.json`, and reading default values does not write a migration file. Legacy profiles, prompts, other plugin configuration and channel locks are unchanged.

Automatic installation targets only unlocked community stable releases, and reuses SHA256 verification, backup and failed-installation recovery. The switches are read again after a network check returns; if they are already off or the plugin has been uninstalled by then, installation does not start. An installation that has already begun is not forcibly terminated, and its result is persisted once it completes.

`update-status.json` records check time, errors, available versions and the version awaiting restart. If a check fails or only a stale cache can be read, `hasUpdate` is `null` and `availableVersion` keeps the previously confirmed value; the reason for this check is recorded in `error`. If GitHub's official latest-release metadata is still readable, that version number is displayed separately in the prompt; that information cannot confirm an installation package. After a successful installation, the user is expected to restart manually, and the next automatic installation is paused; the pending-restart marker is cleared once the new process has loaded the corresponding version. The update flow has no restart or client-refresh action; the panel explicitly prompts for a manual restart.

Unknown fields, an invalid interval or a corrupted preferences file raise an error, and defaults are not silently restored and installed. A failed check is still retried in the next cycle, but it does not pretend the installation is already on the latest version. When a version is pinned, the pin is never crossed automatically.

Verification covers lifecycle cancellation, request deduplication, turning the switches off, partial updates, error messaging and settings retention. Real release-package installation/rollback reuses the existing maintenance tests; installation was not tested by performing it automatically inside a DSH the user is actively working in.
