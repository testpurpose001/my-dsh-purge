# Agent preset scope, per-session exclusion and per-layer disabling

## Choosing a preset in the panel

The "Presets" page next to "Status" reads the current DSH's Agent presets automatically and supports search by name or ID. After adding or removing a preset you can click "Refresh presets". For the allowlist, tick the presets and click "Save and apply"; in the other modes click "Save scope". Saving uses the current profile's configEditor and never rewrites preset files.

| Mode | How it decides | New preset |
| --- | --- | --- |
| All presets | `presetMode: all`, both lists are ignored | Enabled by default |
| Allowlist | `presetMode: allowlist`, only the exact IDs in `includePresets` are accepted | Disabled by default |
| Exclude listed | `presetMode: exclude`, excluded through the legacy `excludePresets` | Enabled by default |

- A legacy configuration without a mode keeps its previous all-or-exclude behavior. The allowlist preselects nothing the first time. Display names take no part in matching. Removing a preset and reusing the same ID later keeps the earlier choice, and the list keeps removed entries so you can untick them.
- An empty allowlist, an invalid mode or a missing verifiable identity means no injection. Sub-agents decide by their own preset. Session exclusion, layers and the master switch can narrow the scope further.
- Automatic continuation, request retry and message handling also check the request's preset under an allowlist. No new global patch or global management tool is added. Selected sessions support filtering empty rewind markers; a whole-turn rewind across sessions is not enabled in this mode. The panel and the manual management commands are kept.
- Host files that have already been written affect every profile that uses the same installation. Saving the allowlist keeps the existing desktop-shell fixes and automatically restores the other shared files that can be verified. Follow the dialog, exit fully and reopen; a separate "Restore" click is not needed. See [the per-item notes and the session-log caveat](preset-isolation.md). Changes another profile makes to the shared host can still affect this one. Switching back to All or Exclude does not write patches automatically either; apply manually if you want the patches back.
- Preset scope only controls Purge's own session handling. Workspace files, personal skills, independent presets and past messages that DSH itself reads are neither deleted nor blocked.

## Background: session and layer settings

> Two new **purely optional** configuration options are added: `excludeSessions` (exclude by session id) and `layers` (disable by layer).
> **When they are not configured, behavior is byte-for-byte identical to 1.7.20**, with no default value changed.

### 1. Why it is needed

The status quo (1.7.20):

- The prompt injection, the boost section and the capability-protocol section share **the same** `enabled` switch,
  so they are either all on or all off.
- The only exclusion granularity is `excludePresets` — exclusion by **preset**, with no way to exclude a **specific session**.

Two needs arise in actual use:

1. A session is handling sensitive content and should be unaffected by injection, while other sessions carry on as usual.
2. Only the boost section should be turned off (its wording is strong), while keeping the main injection and the capability protocol.

### 2. New configuration

```yaml
- id: dsh-purge
  config:
    enabled: true          # keeps its original meaning: master switch, false overrides everything
    excludePresets: []     # existing field, semantics unchanged
    # ---- everything below is optional; omitting it = behavior completely unchanged ----
    excludeSessions: []    # exact exclusion by session id
    layers:                # disable by layer; an omitted layer stays on
      main: true           # main injection (prompt-inject.md)
      boost: true          # trailing boost section
      protocol: true       # capability protocol description
```

### `excludeSessions`

Exact session-id matching (case-sensitive, no substring matching). When it matches, **none of the three layers** is injected for that session.

- When the session id is unavailable (for example `context` is missing), exclusion is **not** triggered, to avoid collateral damage.
- A sub-agent decides by its own session id, consistent with the existing `excludePresets` convention.

### `layers`

| Key | Corresponding segment | When off |
| --- | --- | --- |
| `main` | `prompt-inject.md` injection | The user's injection body text no longer enters the system prompt |
| `boost` | Trailing boost section | The `dsh-purge-boost` section is no longer appended |
| `protocol` | Capability protocol description | The capability section is no longer appended |

A layer that is not written is treated as `true` — turn off only the layer you care about and leave the rest as they are.

### 3. Default-behavior equivalence

This is the hard constraint of this change, pinned by `test/preset-injection-granular.test.mjs`:

- The implementation keeps a **reference implementation (oracle) of 1.7.20's original determination**;
- For every combination of 9 `config` sets × 5 `preset`s × 3 layers, it asserts that
  `injectionPolicy(...).allowed` is **equal one by one** to the oracle's result;
- It additionally covers the `context === undefined` path.

In other words: **as long as you do not write `excludeSessions` / `layers`, behavior after installing is no different from before.**

`enabled: false` still overrides everything, keeping the original master-switch semantics (a dedicated case covers this).

### 4. Relationship to `excludePresets`

The two are independent and can be combined. Determination order:

```
enabled === false            → no injection (master switch)
excludeSessions matches      → no injection
layers[layer] === false      → that layer is not injected
the current preset is not in the enabled scope → no injection
preset information missing and the exclusion list is non-empty → no injection (existing anti-leak convention)
```

### 5. Boundaries

- This change **does not involve** host patches, permissions, the sandbox or approvals.
- No default value is modified: the defaults of `enabled`, `excludePresets`, `boost` and `refusalRetry`
  are all kept as they are.
- An excluded session keeps the persona, workspace rules, tools and variables provided by the assembly service,
  and only Purge's own segments are cleaned up (reusing the existing `withoutPurgeInjection` logic).

### 6. Panel UI

Preset selection lives on the "Presets" page. The remaining settings are under "Prompts → Injection and layers"; before this change the injection layer had **no interface at all** in the panel, and even `excludePresets` could only be changed by hand in the profile. The block there lets you edit:

| Control | Field written |
| --- | --- |
| Enable injection | `enabled` |
| Main injection / trailing boost section / capability protocol description | `layers.main` / `layers.boost` / `layers.protocol` |
| Preset mode / allowlist | `presetMode` / `includePresets` |
| Exclude by preset | `excludePresets` |
| Exclude by session | `excludeSessions` |

After you turn off "Enable injection", Purge keeps the panel and the saved layer and exclusion settings, and does not restore injection on its own. You can switch to "Status" to inspect the host, then go back to "Prompts → Injection and layers" to turn it on again. Disabling the plugin from the DSH plugin manager is still handled by the host.

If the host cannot confirm its identity or read the switch value for the time being, the panel shows the specific error. Clicking "Re-read injection settings" only reads the current values; it does not resend the previous save request.

### Write path

The presets page reads the list through `GET /dsh-purge/presets`, and saving uses a POST on the same path that checks the scope revision it last read. The other injection settings use `POST /dsh-purge/inject-config`. Both call the **host's official service**
`ctx.get("configEditor").edit(entry, change)`:

- Validation, persistence and Loader coordination are all left to the host, with no hand-written profile file;
- When `configEditor` cannot be obtained or the entry cannot be located, it returns `503` and shows a prompt in the UI,
  and **no direct file-write fallback is set up**;
- Only the relevant fields are written (`presetMode` / `includePresets` / `excludePresets` / `excludeSessions` / `layers` / `enabled`),
  and the rest of the configuration is preserved as-is, so the UI does not overwrite other items the user wrote by hand.

### Reload safety

`configEditor.edit` causes the Loader to re-coordinate that entry. In the host contract,
`systemPrompt.section(section)` returns a disposer (`() => void`), and `addPromptSection`
has already registered cleanup through `ctx.effect`, so on reload the old section is correctly revoked and is not registered twice.

### Build artifacts

`client.js` is regenerated with the repository's own script, and consistency is confirmed through the upstream's check mode:

```sh
node packages/purge-panel/scripts/build.mjs --community --check
# PASS: checked-in bundle matches source
```

### 7. Regression

```sh
node --test test/preset-injection-granular.test.mjs test/inject-config.test.mjs
```

23 new items (11 determination-equivalence + 12 configuration read/write) were added, all passing.

Full comparison against upstream master:

| | tests | pass | fail |
| --- | --- | --- | --- |
| Upstream master | 792 | 757 | 4 |
| This change | 815 | 780 | 4 |

The failing items are exactly the same (`cwd-compat`, `desktop-presets`, `desktop-registration` and one concurrent state read,
all limited by the local environment), with **no new failures**.
