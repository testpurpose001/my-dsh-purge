# 1.6.63 maintenance record: comparison against upstream 1.1.78–1.1.83

Decisions after reading the commits and release notes item by item:

| Upstream item | Conclusion |
|---|---|
| #188 drifted determination (generic part) | **Adopted**: `filePatchOutcome` gains `drifted`; `ensureHostClean` no longer filters out `pattern_not_found`; panel/selfcheck kept in sync |
| #188's expect hit-count contract | Not adopted for now: the change surface covers all 82 patterns and needs a separate round of verification |
| #174 DSH NEXT identification | Not adopted: a third-party shell needs its own host family (this repository's #98 / PR #102) |
| #180 / #185 allowBuilds, pnpm 11/12 | Not adopted: this fork does not write `pnpm-workspace.yaml` and goes through `dsh plugin add` |
| #191 empty `[]` cordis.patch.yml | Not adopted: this fork does not automatically append insert lines |
| #108 selectedDefault cleanup | Not adopted: there is no redteam preset, and the user's default selection is not changed |
| #170 zip directory entries | Already present (a directory is created via `endsWith("/")`) |
| Sub-agents reading presets from the parent session | Not adopted: the #53 contract is "a sub-agent decides by its own actual preset", and a test already locks this |
| Public-network gate / range restrictions | All rejected |

## Determination details

- Self-marking patches: when `replacements[].pattern` contains `[dsh-purge]`, it means the pattern is a trace written by the plugin itself; not finding it means it was never added, so `skipped` is kept.
- `silentWhenMissing`: for patches that explicitly declare "missing is correct" (currently only #76's user preset identity line), this avoids reporting a clean preset as drift.
- Real-machine 0.2.1-rc.5 result: 74 applied / 6 na (third-party not installed) / 2 skipped, with zero drift from `diagnose`.
