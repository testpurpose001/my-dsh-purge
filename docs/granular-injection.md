# Per-session injection exclusion + per-layer disabling

> Two new **purely optional** configuration options are added: `excludeSessions` (exclude by session id) and `layers` (disable by layer).
> **When they are not configured, behavior is byte-for-byte identical to 1.7.20**, with no default value changed.

## 1. Why it is needed

The status quo (1.7.20):

- The prompt injection, the boost section and the capability-protocol section share **the same** `enabled` switch,
  so they are either all on or all off.
- The only exclusion granularity is `excludePresets` — exclusion by **preset**, with no way to exclude a **specific session**.

Two needs arise in actual use:

1. A session is handling sensitive content and should be unaffected by injection, while other sessions carry on as usual.
2. Only the boost section should be turned off (its wording is strong), while keeping the main injection and the capability protocol.

## 2. New configuration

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

## 3. Default-behavior equivalence

This is the hard constraint of this change, pinned by `test/preset-injection-granular.test.mjs`:

- The implementation keeps a **reference implementation (oracle) of 1.7.20's original determination**;
- For every combination of 9 `config` sets × 5 `preset`s × 3 layers, it asserts that
  `injectionPolicy(...).allowed` is **equal one by one** to the oracle's result;
- It additionally covers the `context === undefined` path.

In other words: **as long as you do not write `excludeSessions` / `layers`, behavior after installing is no different from before.**

`enabled: false` still overrides everything, keeping the original master-switch semantics (a dedicated case covers this).

## 4. Relationship to `excludePresets`

The two are independent and can be combined. Determination order:

```
enabled === false            → no injection (master switch)
excludeSessions matches      → no injection
layers[layer] === false      → that layer is not injected
excludePresets matches       → no injection
preset information missing and the exclusion list is non-empty → no injection (existing anti-leak convention)
```

## 5. Boundaries

- This change **does not involve** host patches, permissions, the sandbox or approvals.
- No default value is modified: the defaults of `enabled`, `excludePresets`, `boost` and `refusalRetry`
  are all kept as they are.
- An excluded session keeps the persona, workspace rules, tools and variables provided by the assembly service,
  and only Purge's own segments are cleaned up (reusing the existing `withoutPurgeInjection` logic).

## 6. Panel UI

The injection layer previously had **no interface at all** in the panel — even `excludePresets` could only be changed by hand in the profile.

This change adds an "Injection and layers" block to the "Prompt" page, where you can edit:

| Control | Field written |
| --- | --- |
| Enable injection | `enabled` |
| Main injection / trailing boost section / capability protocol description | `layers.main` / `layers.boost` / `layers.protocol` |
| Exclude by preset | `excludePresets` |
| Exclude by session | `excludeSessions` |

After you turn off "Enable injection", Purge keeps the panel and the saved layer and exclusion settings, and does not restore injection on its own. You can switch to "Status" to inspect the host, then go back to "Prompts → Injection and layers" to turn it on again. Disabling the plugin from the DSH plugin manager is still handled by the host.

If the host cannot confirm its identity or read the switch value for the time being, the panel shows the specific error. Clicking "Re-read injection settings" only reads the current values; it does not resend the previous save request.

### Write path

The panel requests `POST /dsh-purge/inject-config`, and the host side calls the **host's official service**
`ctx.get("configEditor").edit(entry, change)`:

- Validation, persistence and Loader coordination are all left to the host, with no hand-written profile file;
- When `configEditor` cannot be obtained or the entry cannot be located, it returns `503` and shows a prompt in the UI,
  and **no direct file-write fallback is set up**;
- Only allowlisted fields are written (`excludePresets` / `excludeSessions` / `layers` / `enabled`),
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

## 7. Regression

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
