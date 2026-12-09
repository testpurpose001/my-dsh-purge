# 1.6.64 maintenance record: capability audit and the expect contract

## Audit scope

- The patch table was checked item by item against the real-machine 0.2.1-rc.5 via `patchStatusDetail`; the per-layer statistics are in the release notes.
- Aligned against upstream 1.1.83 by **name**: 82 vs 82, with 72 replacements byte-for-byte identical; the 6 differences (WEB_SURFACE_IDENTITY_NEUTRAL, COMPLETE_PROMPT_KEEP_INJECT, WEB_SURFACE_PROHIBITION, REWIND_DROP_SENT_ON_APPEND, DEEPSEEK_SYSTEM_ROLE, HUNG_PROMPT_LF_NEEDLE) are all migrations added by us or rc corrections.
- 4 items unique to upstream: #18/#19 (context protection, not gates), #85/#86 (interjections, already covered by #90).

## The expect contract

- Declaration form: `{ pattern, replace, expect: 1 }`; both literals and regexes are checked; 0 occurrences also counts as a mismatch.
- Application path: `hitMismatch` → `notFound += 1`, `lastError = hit_mismatch:expected!=actual`, and nothing is written to disk.
- Real-machine probe: preferentially read `.dshpurge.bak` (the unpatched original text), count occurrences of the literal anchor, and fail if >1.

## Why #18/#19 remain disabled

They are not gate patches but rather disable the host's quality protections: the repeated-call reminder and tool-result pruning (the 8192-character threshold). Once enabled, context grows linearly in long sessions, which is a stability regression; upstream likewise keeps them in 1.1.83. They can be added back individually when needed, but they do not go into the default table.
