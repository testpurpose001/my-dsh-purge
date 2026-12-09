# 1.6.65 maintenance record: the #18/#19 switches

## Why they are not on by default

Both patches remove context protection rather than a gate:

| Patch | Effect | Benefit | Cost |
|---|---|---|---|
| #18 REPEAT_TOOL_REMINDER_DISABLED | Turns off the repeated-call reminder | Cleaner prompts in tool loops | The model may retry the same mistake repeatedly |
| #19 TOOL_RESULT_PRUNER_DISABLED | Turns off 8192-character tool-result pruning | The model can see the complete output | Tool output occupies context for a long time, hitting the ceiling sooner and costing more |

## Status semantics

- `disabled`: not listed in `tuning.extraPatches`; `patchStatusReady("disabled") === true` (this is a choice, not a fault).
- Selfcheck `tallyPatchStatus.disabled` is counted into `not_applicable` and does not enter the required denominator.
- `patchDrift` skips disabled and does not report drift.
- Apply summary: `disabled` counts as a soft pass in `ALWAYS_SOFT_STATUSES` and does not enter `failed`, and the panel no longer renders "off by choice" in red; genuine failures such as `write_failed` and anchor mismatch are still counted as before.

## Acceptance

- `test/opt-in-patches.test.mjs`: writing is refused by default, writing and status flipping after explicit enablement, and tuning deduplication filtering; it also asserts that `disabled` is a soft pass in the apply summary while genuine failures such as `write_failed` still enter `failed`.
- Real-machine flow: `patches enable 19` → apply to an isolated rc.5 tree → status applied; `patches disable 19` → status disabled.
