# #79 / #77: runtime link migration and error detail

## Reproduced fault

When an old version created `app/runtime → ../runtime` in a flat directory and the host layout later became `runtime/<process.arch>/primary-runtime/...`, the old link still existed but could not satisfy the CLI's flat loading path. 1.6.51 returns `runtime_conflict` for this; the earlier flat detection returned `missing_runtime`. This is a fault path that has been rebuilt and verified; it does not mean the reporter's system and directory layout have been confirmed.

The backend's application-failure response carries `cli_repair`, but the old frontend kept only the overall error string; the specific reason, launcher read/write errors and recovery state were discarded. 1.6.54 displays these allowlisted fields while still preserving the HTTP error and the original failure state, without expanding the full configuration/prompt. A response with HTTP 200 but an incompletely successful application also uses the same detailed error format.

## Migration and recovery boundaries

- Only the old link in the outer runtime of the same installation is migrated; the current process's architecture directory and the pnpm loader must actually exist and resolve inside that runtime.
- The old link is first renamed to a unique `.dshpurge-link-*.bak`, then the new link is created. Windows uses an absolute junction, macOS a relative symlink.
- On creation/verification failure, a possibly existing new link is kept separately and the old link is restored; a failed restore explicitly returns `rollback_failed` and the backup location. Links or any target files are not deleted recursively.
- Real directories, live links to other targets, external architectures/loaders, unknown architectures, permissions and read failures are not resolved by overwriting or skipping. A target vanishing during the check must not be misjudged as a corrupted old link.
- A successful backup does not mean a successful migration; a successful migration does not mean the host has reloaded. The plugin does not exit or reopen DSH automatically.

## Reproduction and acceptance

The maintenance script `scripts/check-runtime-migration.mjs` may only use a new throwaway CLI copy marked with `.purge-install-test-fixture`; the Mac copy must not contain `.app` or Info.plist identity. Its arguments are the test copy path and the extracted directory of a verified release package. It must be run by the copy's own Electron under `ELECTRON_RUN_AS_NODE=1`.

The script first uses the old release package's real link function to create a flat link and run pnpm, then rebuilds the architecture layout. After verifying that the old version fails, it injects link creation and restore failures, checks the original link/backup/target contents, then performs the new migration with real pnpm. Error injection is used only for failure branches; the filesystem and Electron/pnpm are actually executed.

Then run `scripts/check-install-lifecycle-runtime.mjs`: fresh installation with the real official CLI/pnpm, old-package migration, community package and alias upgrade, rollback, re-upgrade; after a real package-manager transaction it injects a verification failure and confirms that the dependency manifest, lock file, settings and subsequent user edits are restored/preserved. Installation does not start a host service, does not apply host patches, and does not test the model or the preset dropdown.

This differs from full desktop UI acceptance: directory changes are rebuilt manually and the host's automatic upgrader was not run; the reporter's specific client, marketplace click and preset disappearing after restart were not verified. The HTTP error regression uses a real local HTTP service and the real frontend parser, with responses being constructed diagnostic data, and does not call the application interface on a production DSH.

## Collecting from the reporter

No uninstall/reinstall is needed. First check the running plugin version and the DSH distribution name/version, OS and architecture; if it still fails after upgrading, provide the reason/code/recovery result from the detailed error, with paths redacted. Do not ask for prompts, full configuration, keys or environment variables. The preset disappearing after restart remains independently unconfirmed, and must not be attributed solely from the overall error to the user not having clicked "Apply".
