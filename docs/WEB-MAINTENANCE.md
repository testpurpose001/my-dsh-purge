# Web / Headless maintenance location (issue #3)

This fix is limited to instance identification for the maintenance UI, the CLI and the read-only selfcheck; it does not change permission choices, the patch table, prompts or the existing cleanup policy.

## Backup list and operation results

- The list is read when the maintenance panel is entered or remounted; it can also be refreshed manually.
- Loading, load failure and no-backups-yet are displayed separately, and a failure is not disguised as an empty list.
- No rollback target is selected automatically; when the selected backup no longer exists the selection is cleared.
- After an update, rollback or backup failure, only the list is re-read; write operations are not retried automatically. Recovery snapshots already produced by the failed process are also visible.
- HTTP 200 does not mean the operation succeeded: a JSON `ok:false`, an error array and a partial success all show the real result.
- A successful update shows the version and a restart notice; what needs restarting is the server-side DSH process, and refreshing the browser alone will not reload the backend. The plugin does not stop or restart the service on the user's behalf.

## Current profile

Maintenance, backup and permission selfcheck share a resolver, using information in this order:

1. The profile explicitly specified by the caller / `PURGE_PROFILE_DIR`.
2. The current `DSH_HOME/profiles/<name>` directory in the host's launch arguments.
3. `--profile <name>` or `--profile=<name>`.
4. `DSH_PROFILE`.
5. The only initialized profile (a directory containing package.json).

When there are multiple profiles and no clear lead, it errors immediately rather than defaulting to desktop. If an explicitly specified directory does not exist, or the launch arguments conflict with DSH_HOME, it will not silently pick another directory either.

For example, when the service actually uses the web profile, set `DSH_PROFILE=web` in **that service's launch environment**; for a custom directory use `PURGE_PROFILE_DIR`. These variables only state the current target and do not set sandbox or approval permissions.

## Installing the CLI

An explicit `PURGE_DSH_CLI` still takes precedence, and may point at the executable launcher the current service uses or at an npm CLI's `.js/.mjs/.cjs` file.

When not specified, the installer locates only within the current launch path/target host: for an npm deployment it reads the `bin.dsh` declared in `@deepseek-ai/dsh`'s package.json; for Desktop it uses that instance's own Resources. It will not guess a CLI from PATH, another global npm installation or another desktop application.

The child process uses the current service's Node to run the JS CLI, and passes in the current `DSH_HOME` and the selected profile. When running `purge-community` standalone, if the target cannot be determined from launch information, set `DSH_BASE` or `PURGE_DSH_CLI` explicitly; do not let it guess another installation.

## Web and Desktop coexisting

The read-only selfcheck's "host run mode" refers to the host path currently being checked:

- Web: the desktop app.asar check is "not applicable", the app count and total are both 0, and it is not counted as a layout failure.
- Desktop: only that target's own app.asar is checked; other desktop installations are not scanned.
- Target unclear or unreadable: reports that it cannot be determined, and does not treat it as success.

Permission items still read only the actual profile. A permission the user deliberately chose that requires approval keeps its original configuration and true state, and is not adjusted automatically just to make the selfcheck all green.

## Verification scope

The regression covers React panel mount/remount, business failure, partial update, the post-failure snapshot, the current/conflicting profile, npm CLI child-process arguments, Web/Desktop coexistence and unknown states.

The CLI execution test uses a controllable npm CLI test entry point in a temporary directory; it was not installed into the user's DSH, nor does it claim to have completed end-to-end acceptance of a real Linux Web service or of all patches.
