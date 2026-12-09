# PR #33: nested host location and selfcheck accounting

Two layouts are supported: components directly under `@deepseek-ai/`, or under `@deepseek-ai/dsh/node_modules/@deepseek-ai/`. The user may specify the outer scope, the `dsh` package directory or the component root.

## Entry point and components resolved separately

- `currentHost()` keeps the historical semantics of the installation instance root; the root the installer uses to find the CLI must not be changed just to read the component version.
- `normalizeHostBase()` probes only the selected directory and the two fixed subpaths, and does not scan PATH, global npm, other Desktops or user directories.
- Selfcheck uses the same component resolution for an explicit path, `DSH_BASE`, `PURGE_DSH_CLI` and the running argv.
- The installation CLI supports the outer scope, the package directory and that package's nested component root; it checks the package name and bin path and must not search upward arbitrarily.
- A bare CLI with no instance information stays unknown. Specify `DSH_BASE` or `PURGE_DSH_CLI`; another installation's result must not be counted for the current instance.

## Accounting rules

Selfcheck counts by raw patch entry; the panel has merged display groups, so the two numbers are not guaranteed to be the same. Faults must not be hidden just to make the numbers match.

- `applied` / `already`: confirmed complete.
- `na`, `off`: explicitly not applicable or disabled; not counted in the applicable-entry denominator.
- `skipped`: excluded only when `settleWhenAbsent` explicitly indicates no migration is needed; other skips still retain the diagnostic.
- `missing_file`: excluded only when the metadata marks it optional; a missing required target still occupies the denominator and warns, including entries not assigned to an existing named layer.
- Unknown states and read failures cannot be converted into success.

All of these judgments affect diagnostics only. The host patch table, prompt policy, tool registration, user permissions and update preferences are not changed.

## Verification

The new regression first reproduces CLI location failure and a missing required file being shown as fully complete on the original PR, then verifies the fix. It covers the three paths, the argv/CLI entry point, multiple installations coexisting, error paths, bounded probe scope, real selfcheck counts, and unknown and skipped states.

The Windows real machine uses a new isolated directory and profile, and runs release installation, candidate upgrade, backup rollback, re-upgrade, and recovery from a post-install verification failure through the real DSH CLI. Real Electron/Cordis is used to verify plugin entry points, commands, tools, prompt section and route registration and release. Isolated tests do not start or restart the user's DSH and do not modify the proxy.

The candidate test package uses the `1.6.30-pr33.1` identifier, for isolated acceptance only, and is not a formal release. The formal fix ships with 1.6.30, and PR #33 has been merged.


Measured results: macOS full test 205 items (200 passed, 5 platform skips), Windows 11 / Node 22.23.2 full test 205 items (201 passed, 4 platform skips); Electron 44.7.0 passed. A real nested installation of the official npm `@deepseek-ai/dsh@0.2.1-rc.2` completed installation, rollback and failure recovery under three root directories. The npm DSH needs an executable pnpm; the test only adds an isolated tool directory to the test process PATH and does not modify the system PATH.

The reproducible real CLI test entry point is `scripts/verify-rollback-runtime.mjs <baseline.tgz> <candidate.tgz>`. First initialize a new empty profile with the target DSH CLI, then supply `PURGE_TEST_HOME` / `PURGE_TEST_PROFILE` and `PURGE_DSH_CLI`. To verify the nested layout, point `PURGE_TEST_HOST_BASE` at the isolated npm installation's outer `@deepseek-ai` directory and unset `PURGE_DSH_CLI`; the script will then perform maintenance using the outer scope, the package root and the component root respectively. Do not specify the home/profile you use day to day.
