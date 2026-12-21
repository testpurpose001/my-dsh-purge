# Context compaction

Off by default. DSH handles automatic compaction, manual compaction and retries. Purge does not record new compaction diagnostics and does not intercept summary requests. No configuration is needed for everyday use.

| Need | Action |
| --- | --- |
| Continue in the original session as far as possible | Turn on "Auto-fallback (local)" under "Status" |
| Troubleshoot summaries that keep being refused | Expand "Status → Advanced options" and tick "Only record compaction failures" |
| Restore native behavior | Turn off whichever option is currently on |

The two options are mutually exclusive and take effect as soon as you switch. Allowlist mode handles only the ticked presets. New, unticked and unidentified presets, as well as explicitly excluded sessions and models, keep native behavior.

## Automatic fallback in the original session

Enabled only when the user selects `fallback`. DSH itself chooses the range to compact. When the native summary is explicitly refused, exceeds the context window (`CONTEXT_WINDOW_EXCEEDED`) or hits the output limit (`MAX_TOKENS`), the plugin extracts from that range the opening, the most recent user requests, the most recent assistant body text and fragments of existing checkpoints. It never calls another model on its own, and it does not substitute a summary on timeout, rate limiting or cancellation.

An excerpt loses detail. It enters **the DSH session record and later model requests**; it is not written to the guard's state file or handoff files. The plugin does not extract system prompts, tool results or thinking blocks directly. DSH still checks whether the summary is smaller and whether the history range is stable, and it commits the summary. If no suitable body text is available, the host does not support this interface or committing fails, the panel does not report the recovery as successful. DSH keeps the original events. One compaction is not guaranteed to free enough room.

When DSH Web attaches the compaction service inside a preset, the plugin hooks into that preset's engine only when an eligible session starts compacting. Concurrent sessions under the same preset are judged separately, and the temporary handling is removed once the last participating session finishes compacting. When no usable interface is available, native behavior applies.

When the host provides current-session usage, the panel shows the latest estimate. With automatic fallback on, it warns when usage reaches 90% of the window. The actually usable amount depends on the output reservation and the new content added in the current turn.

## Advanced options

"Only record compaction failures" records explicit summary refusals, including `CONTENT_REFUSED` and a provider-returned `content_filter`. Timeouts, rate limiting and ordinary network failures are not counted. Diagnostics do not generate a summary, do not replace a native retry and do not switch sessions.

Diagnostic records are stored in `$DSH_HOME/dsh-purge/compaction-guard.json`. At most 64 entries are kept, containing an anonymous session identifier, the failure category, time, counts, turns and message-structure counts; they contain no body text and no raw errors. A later successful compaction clears that session's record, and single records can also be cleared by hand. Turning the feature off does not delete an existing file.

## Compatibility with old settings

Saved `fallback` and `observe` values still take effect. Missing, invalid and boolean values, as well as the legacy `guard`, are treated as `off`. Reading does not rewrite the configuration. Old interception records are read only as diagnostic data; old handoff files stay in their original directory, and the plugin no longer generates or exports handoff files.
