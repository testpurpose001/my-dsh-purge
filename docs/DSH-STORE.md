# DSH Store: main plugin path and compatibility declaration

This page addresses the two metadata problems in [DSH Store #1650](https://github.com/AI-Scarlett/DSH-Store/issues/1650). DSH Store is a third-party marketplace; its static listing rules are not the official DSH plugin specification and are not the same as runtime acceptance.

## The single installation target

- Repository: `https://github.com/kingcharleslzy-ai/dsh-purge`
- **Plugin path (optional): `.`**
- manifest: `package.json`
- Package name: `dsh-purge-community`
- Bundle: `cordis.patch.yml`

[Open the submission form with the main plugin directory already filled in](https://github.com/AI-Scarlett/DSH-Store/issues/new?template=plugin-submission.yml&repository=https%3A%2F%2Fgithub.com%2Fkingcharleslzy-ai%2Fdsh-purge&plugin-path=.). Before sending, confirm the path box is still `.`. The form currently says "leave the root directory empty", but its `safeRelativeDirectory()` treats an empty value as automatic discovery; in a multi-plugin repository that produces `SUBMISSION_PACKAGE_AMBIGUOUS`. Only an explicit `.` means the root directory.

`packages/purge-panel` is a standalone panel package that is kept, and is not the main-plugin installation target here. Do not delete it or change its features to remove the discovery ambiguity. Do not treat `tree/master` as a reliable root-directory choice; in the current parser it still falls back to automatic discovery.

## What the compatibility declaration means

`package.json` uses the `dsh.compatibility.dsh`, `profiles` and `dshReleases` that the marketplace actually reads; the Node.js range remains the existing `engines.node >=18`. No `engines.dsh` installation block is added here, and the plugin's existing host location and runtime behavior are not changed.

| Full DSH version | Declaration | Basis and limitation |
| --- | --- | --- |
| 0.2.1-rc.1 / rc.2 / rc.3 | compatible | Existing supported versions and isolated-host verification; see the README compatibility table, maintenance records and CI |
| 0.2.1-rc.4 | unknown | No equivalent full evidence for that version, and it is not inferred from an adjacent version |
| 0.2.1-rc.5 | compatible | [1.6.62 host source verification](maintenance-1.6.62.md) and the [1.6.63 real-machine diagnostic record](maintenance-1.6.63.md); this is the author's host compatibility declaration |
| 0.2.2-alpha.2 | unknown | Verification of that version was not completed, and it is not marked compatible merely because a version range matches |

The range describes the target host API release line; the exact per-version status is what constitutes the marketplace compatibility declaration. `compatible` here does not mean that every platform, every installation method or every feature has completed end-to-end acceptance. No per-version `dshOperations` record for this pinned Commit is provided, so the marketplace should keep install/start/uninstall/rollback evidence as unknown and must not copy old records onto a new Commit automatically. The Windows Defender detection is an independent installation-environment problem that metadata cannot exempt it from.

## Re-check and boundaries

- This is a metadata correction reusing the main branch's existing SemVer (currently 1.6.64); it does not replace existing Release assets, and does not mix an unreleased installer candidate into the marketplace application.
- The marketplace re-pins the default branch's full Commit; select the root directory explicitly when submitting. If the source changes, the same version also needs a new Commit re-check.
- Removing these two problems does not mean it is listed. Dependencies, permissions, static source and protected host operations are still reviewed under the marketplace's own rules, and a failure should keep its specific reason.
- Do not delete features, hide permissions, forge compatibility or tamper with scan results to pass marketplace checks. The main plugin includes host-maintenance capability and should disclose it truthfully; whether the marketplace accepts such a plugin is for its rules and maintainers to decide.

## 2026-10-30 pinned-source pre-check

Using DSH Store's own checker at commit `66e6c77a316450da08648458e25da3438e278c46`, a read-only pre-check was run against the public correction commit `96e88852ec3532e12a11955088a3c2e1d216364e`:

- Empty path: reproduces `SUBMISSION_PACKAGE_AMBIGUOUS`, with candidates `.` and `packages/purge-panel`.
- Explicit `.`: only the root `package.json` and `cordis.patch.yml` are read, the panel manifest is no longer read, and the directory ambiguity disappears.
- The marketplace's `inferredCompatibility()` can read the exact version declarations; rc.4/alpha.2 stay unknown, rc.5 is compatible, and per-item operation evidence is empty rather than forged as passed.
- The full pre-check still stops at the Bundle stage: `SUBMISSION_PATCH_AMBIGUOUS: Unsupported Patch inline sequence requires review`. That is another threshold, and the two corrections above must not be described as the whole pre-check passing.

The existing Bundle contains `inject: [systemPrompt, tools]`, legacy-plugin `disabled` migration entries and a `!!js` path configuration; the marketplace's bounded parser accepts only a narrower syntax and set of operations. Even with the string quoted, the subsequent syntax/operations still need independent review. Keep the Bundle as it is: do not delete configuration, lower functionality, or tamper with the marketplace checker.
