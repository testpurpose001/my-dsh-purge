# #53: isolating prompt injection by preset

1.6.40 adds `excludePresets`. Default `[]`, which does not change legacy configuration behavior.

## Configuration

Back up the current profile's `cordis.patch.yml`, and merge into the `config` of the existing `id: dsh-purge` (`name: dsh-purge-community`) entry:

```yaml
excludePresets: [roleplay, minimal]
```

Do not add a duplicate plugin entry and do not overwrite other fields. Use preset IDs, ignoring case and leading/trailing whitespace, with exact matching (`roleplay-extra` does not match `roleplay`). Setting it back to `[]` restores the old injection behavior.

At runtime it reads the currently mounted preset first, then the latest selection event, projection and session header. A sub-agent uses its own effective preset; it does not inherit other sessions' state through a shared "most recent preset" variable. When an exclusion list is configured but the host provides no resolvable preset, injection is suspended and `assemble.excluded unknown=true` is recorded; the host context/reload should be checked rather than injecting unconditionally.

## Coverage

- The main prompt, head/tail/both, the capability protocol, boost, probe, postPrompt;
- assembly rewriting and the host fallback; the optional refusalRetry queries the actual Agent by request sessionId; no prompt is appended when the session cannot be identified;
- cleaning paragraphs carrying the Purge namespace; rewrites produced by this version carry an in-memory origin record, used to restore native paragraphs that it itself rewrote/deleted/added;
- user text is not changed, and content in historical plain-text deletions is not guessed at. The origin record is not persisted and is not sent to the model; plain text left over from an old version that has already lost origin information should be reassembled, and there is no promise that it can be erased from historical chat.

An excluded session keeps the persona, workspace rules, tools and variables provided by the assembly service, and Purge no longer performs prompt identity rewriting for it. Installed global host patches, deployment configuration (for example `includeHarnessIdentity`), network/permission settings and historical chat remain as they were. This option is not per-session revocation of permission patches, and it does not disable plugin commands, the panel or tools.

## Upgrade and rollback

The installation package only updates the plugin. The old host's #87 no-argument fallback call needs the new patches applied at a time the user chooses, followed by a manual full exit and restart; this fix migrates the existing call to pass in the current Agent, and repeated application does not insert duplicates. When not migrated, the no-argument fallback under a non-empty exclusion list returns empty, while the normal context-bearing section/assembly is still handled by preset.

Back up the profile before changing it; reverting the configuration restores `excludePresets: []`. If the code must be reverted, use the existing backup/rollback commands and then arrange a manual reload. Extra arguments passed by a new host are ignored by the old JS function, and a rollback does not change prompt text, the gallery or the proxy. Do not automatically restart a DSH the user is working in.

## Tests

`test/preset-injection.test.mjs` covers default compatibility, current-preset resolution, all injection segments, residual cleanup, preservation of downstream content, 100 interleaved sessions, sub-agents, and LF/CRLF migration and idempotent runs for the old no-argument call.

`scripts/check-preset-runtime.mjs` performs read-only acceptance on an explicitly specified real host, calling its Cordis, SystemPrompt and post-migration step request-building code in a throwaway profile: standard/minimal/roleplay switching, 60 parallel plus sub-agent, and a complete preset. Request building stops before the model call and does not involve actual paid models, accounts or user chats. This script is also added to the three-platform official npm host install/rollback CI.

```sh
PURGE_TEST_HOST=/path/to/isolated/node_modules/@deepseek-ai node scripts/check-preset-runtime.mjs
```

An excluded session does not return the Purge probe, and that must not be taken as a plugin fault; use a non-excluded preset when checking the global injection chain.

What this verifies is a deterministic injection boundary and actual host services; it is not described as a real-model answer-quality test.
