# Interjection delivery and upgrade acceptance (1.6.27)

## What this fixed

In DSH, `next-step` means consumed at the next step of the current turn; `next-turn` means a later turn. An interjection does not interrupt a model request already sent, but is consumed at the next step boundary.

Upstream 1.1.69 changed the public `steer()`, and 1.1.71 only restored the underlying layer while still turning UI-queue interjections into followup (upstream #121). This fork's 1.6.26 restored the UI branch, but the newly added downgrade logic conflated the two states: the message is already at next-step, or the agent is no longer running. Both were deleted and re-appended to next-turn.

As a result: after a first interjection succeeds, a repeated request retracts that delivery; interjecting into `a` in an idle queue `[a,b]` turns it into `[b,a]`. The frontend relies on stale requests converging to a no-op and may use a queue projection that has not yet been updated, so these cases cannot all be converted into followup.

1.6.27 only restores the native guard, the prompt(mode) branching, the queue case and the public steer. Repeated/stale requests keep the native error code and frontend handling, and messages are neither rebuilt nor reordered. The send handling after a native turn abort is retained. Waiting for an answer, other patches and user prompts are outside this change's scope.

## Precise migration and state

#90 covers controller and agent-loop:

- Native file: once all required branches are confirmed, it is considered done and nothing is written.
- Legacy #85, queue #86, 1.1.69 public steer, 1.1.71 restore comments, 1.6.26 #90: only reverse-replace the recognized fragments.
- Legacy mixed residue: writing happens only when the whole target file can be confirmed as restorable.
- Unrecognized rewrite: no partial write; strictFiles reports pattern_not_found; diagnose first, and do not overwrite user content.

Migrated files carry a behavior-free #90 comment, so that generic host-upgrade detection does not mistake a restored file for a new original and overwrite an existing backup. Repeated application does not append content. Plugin rollback and host restoration are different actions; use the existing backup flow, check the target and hash, and preserve settings the user changed afterwards. Do not overwrite the current configuration with an entire old profile.

## Tests

- `test/steer-migration.test.mjs`: native, 1.1.69, 1.1.71, old fork, 1.6.26, mixed states; LF/CRLF, repeated application, unknown rewrite.
- `test/steering-runtime.test.mjs`: executes DSH 0.2.1-rc.2's actual controller, inbox, send and UI steerQueue methods; in-memory services and projections simulate repeated hotkeys, delayed refresh, turn-state switches, already claimed, FIFO, edit and delete.
- `test/steering-files.test.mjs`: performs real backup, write, re-application and restore in a temporary host directory; the user-configuration sentinel is unchanged.

The old implementation serves as a negative control and must be able to reproduce the fault; the new implementation must pass the same scenarios. The fixture contains only public host methods, with no personal sessions, addresses, prompts or tokens. Sources and file SHA256 are recorded in the fixture.

You can run `PURGE_TEST_HOST=/path/to/node_modules/@deepseek-ai node --test test/steering-runtime.test.mjs` to load the local methods read-only and execute after an in-memory migration. It does not start or restart DSH, and does not call a model. This is a function- and protocol-level runtime test, and does not pass itself off as full desktop/model acceptance.

## Confirmation checklist for #25

The reporter needs to provide the OS, DSH version and plugin version, and confirm whether the plugin was applied after installation and DSH manually reopened. Distinguish interjecting directly in the input box, the queue button, and the hotkey on an empty input box; state whether it is a single or a consecutive operation, and whether the agent is still generating. If a single operation still fails, a minimal ordinary-task reproduction or a redacted error code is needed, not an entire configuration/log.

This release fixes the confirmed regression; until the reporter supplies the above, not all possible causes of #25 are marked as resolved.
