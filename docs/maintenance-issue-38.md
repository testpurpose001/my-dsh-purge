# #38: diagnostic status for the default preset

## Root cause

The tightened accounting in 1.6.30 was meant to avoid showing success when a required file is missing, but it failed to cover the actual status of the bundled default preset. When #76 has no matching target, the core status is still skipped; the old accounting ignored optional items, and the new accounting judged it broken.

## Fix boundary

No broad settleWhenAbsent is added to #76, and core's check or write logic is not changed. Only #76's skipped is refined inside selfCheck: read `.agent-presets/unrestricted/agent.cordis.yml` under the explicit DSH_HOME, and check the literal prefix of the single persona through the YAML AST. `!!js` is not executed, aliases are not resolved, and nothing is read from another home as a fallback.

- The body does not contain the target line: not_needed, excluded only from the selfcheck required denominator, with the explanation retained.
- The body still contains the target line but the current anchor does not match: stays skipped/broken.
- Unreadable, structurally abnormal, dynamic or inherited configuration: unknown, with no claim that it is done and no recommendation to clear it by repeatedly applying or by changing permissions.
- pending/applied/na and other patch statuses are unchanged. This must not be generalized into "all optional/skipped count as success".

As a result, the core status/diagnose may differ from selfcheck's original status; selfcheck has additional read-only static evidence, and not_needed is not a successful application.

## Tests and maintenance

node --test test/selfcheck.test.mjs covers the real default preset, the actual patchStatus, the selfCheck summary and exception boundaries. Both source and release package are tested. Installation paths and the backup/rollback implementation are unchanged, and this release has no user-configuration migration; rolling back to an older version restores the old false report, but does not require restoring or overwriting the user's preset files.

Real-machine verification: macOS 207/212 passed with 5 platform skips; Windows 209/212 passed with 3 platform skips (both the real TLS and Electron handoffs ran). Electron 44.7.0 and the release-package smoke passed on both ends. The test script's ASAR file must be deleted after the Electron test child process exits, and Windows' npm.cmd is launched through a fixed command; none of this modifies the actual installer or the host. A packaging check was added to the three-platform CI as a subsequent release gate.
