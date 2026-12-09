# PR #42: Linux installation and uninstallation boundaries

This change adds Linux CLI/Web installation entry points. It does not change the patch table, prompts, permission choices or user settings, and it does not automatically apply patches or restart the host.

## Review findings and fixes

- **Uninstall following symlinks**: the cleanup list used to run realpath on links again, bypassing the external-directory protection. It now deletes the link by the link's original path (including broken links and Windows junctions), and does not delete external sources, shared dependencies or external profiles. Ordinary plugin directories are cleaned only within the current DSH home. Cleanup is not performed when restoration or unregistration fails.
- **Installation failure switching the entry point early**: creating the user host copy is now separated from activating the entry point. The package is validated, the copy is prepared and the migration is run first; only after the migration succeeds is `~/.local/bin/dsh` switched atomically. On failure the original entry point stays as it is; a failed first installation leaves no new entry point. A complete but unactivated copy is retained for reuse on retry, and a copy that other processes might be using is not deleted automatically.
- **Concurrent modification**: if the entry point is replaced by the user during migration, activation stops and an explicit error is reported, without overwriting the user's command. In that case the plugin migration may already have succeeded but the launch entry point was not switched; check the current entry point and retry, and do not treat the error as a fully successful rollback.
- **Path aliases**: both tests and user-copy location handle real paths, compatible with macOS's `/var` alias and Linux's symlinked home.

## Verification scope

`npm test` includes real filesystem link/uninstall tests and success/failure tests of the migration subprocess after extraction, covering the original entry point being unchanged, no activation on first install, settings bytes unchanged, concurrent entry-point conflict, copy-failure cleanup, unrelated files being preserved, and the original diagnostics and feature regressions. The Linux read-only directory test must be run as a non-root Linux user; Windows verifies uninstall boundaries with junctions, and platform skips must not be counted as passes.

The GitHub three-platform installer matrix runs the full test and packaging smoke; Windows additionally has two PowerShell and real Electron handoff tests, and macOS has a real Electron diagnostics test. The Linux shell entry and download wrapper tests include isolated stand-ins and are not equivalent to logging into a real model and completing a task; the `linux-runtime` job separately installs the official `@deepseek-ai/dsh@0.2.1-rc.2`, makes an isolated copy read-only, and actually runs bootstrap, the user-copy CLI, plugin import, backup/rollback and failure recovery. It does not start a model service and is not equivalent to full GUI or model-capability acceptance.

During maintenance, do not change the user's global npm registry, proxy, permissions, prompts or a running service. Preparing the copy does not require sudo; system directories always remain as they are.
