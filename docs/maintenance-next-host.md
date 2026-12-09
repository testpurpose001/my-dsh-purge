# The NEXT host family (`dsh-desktop-next`)

This document explains why the third-party desktop shell **DSH NEXT** needs its own host family, how its identity is determined, which path package switching and recovery take,
and where its boundaries lie relative to the official `@deepseek-ai/dsh-desktop-host` family.

## 1. Why it is a separate family

DSH NEXT's distribution package is `dsh-desktop-next` (currently observed version `2.0.19-next`), which:

- has no `@deepseek-ai/dsh-desktop-host` package;
- places the DSH components at the application root's `node_modules/@deepseek-ai`, without the official `dsh/node_modules/` prefix;
- has no official `resources/runtime/cli/bin/dsh` CLI shim;
- has its entry points at the application root's `lib/host.js` / `lib/main.js`, and `process.argv[1]` does not point at a script in a packaged environment either.

It therefore cannot be covered directly by "the official patch table + the official identity determination": the official `QUALIFIED_HOST_VERSIONS`
item-by-item anchor regression and the failure semantics of `repairOfficialCliAfterUnpack` do not apply to this shell.

## 2. Identity determination (package evidence only)

`lib/next-host.js`:

| Input | Conclusion |
|---|---|
| `resources/app/package.json` has `name === "dsh-desktop-next"` and `main` exists | Recognized as `kind: "next"` |
| `resources/app.asar/package.json` the same (readable through the asar-aware fs under Electron) | Same as above |
| Only an exe with the same name, `resources` empty | Rejected |
| `resources/app` belongs to another Electron application | Rejected |
| An archive exists but `package.json` is not NEXT | Rejected |

**The exe filename is not considered.** The name table (`dsh next`, `deepseek harness`, etc.) is used only for hints and ordering,
and plays no part in the validity determination — otherwise any exe with a matching name would be taken as "a host to launder".

## 3. Instance resolution (no more global `findAiBase` fallback)

`lib/instance.js#resolveInstance()` is the only entry point, and resolution order is:

1. `DSH_BASE` (explicit)
2. `PURGE_DSH_CLI` (explicit; it throws immediately if the file does not exist or is not inside the `@deepseek-ai/dsh` package)
3. The current process's own entry point (`argv[1]` / `process.resourcesPath` / Electron `app.getAppPath()`)

It **does not** scan `DSH_HOME`, the npm prefix, shim directories or other installations. When the wrong instance is indicated it returns
`{ resolved: false, host: "", reason: ... }`, and the panel truthfully shows "not located" rather than substituting another installation's status.

`/dsh-purge/status` and `/dsh-purge/selfcheck` both use this entry point; `gatherState({ aiBase: "" })`
at the core layer means "explicitly empty target" and does not trigger discovery logic.

### Partial unpacking

`diagnosticHost()` reports only when the candidate directory is **actually usable** (including `dsh-agent-instructions/lib`).
The several incomplete copies inside `app.asar.unpacked` are not treated as a host; instead the expected path of this installation is returned,
`resources/app/node_modules/@deepseek-ai`, and `compatibility()` reports `no-host`.

## 4. Package switching and recovery

NEXT shares the unpack/commit primitives with the official family, but recovery semantics are verified separately within the family:

```
extractAsarToSide(asar, resources/app)   → resources/app.dshpurge-next
overlayAsarUnpacked(asar, next)          → native .node files overlaid into the side directory
commitExtractedDir(app, next)            → app → app.dshpurge-prev; next → app
```

- A `.dshpurge-next` left over from an interrupted previous run is discarded before the next unpack and does not pollute the new directory;
- A failed commit (cross-volume `EXDEV`, in use, etc.) will: keep the old `app`, keep the new directory, and write
  `app.dshpurge-recover.json` (containing `error` / `prev` / `prevRestored`), and can be retried;
- When only `.dshpurge-prev` remains, `newestPreservedDir()` + `restoreSealedExtract()` can put the old directory back;
- The last step of a package switch, `renameAsarAside()`, preserves the archive as `app.asar.bak`; on Windows the handoff
  helper renames it to `app.asar.purge-<uuid>.bak` and records `archive_sha256` (matching the backup's actual hash).

## 5. CLI repair: `notApplicable` rather than `ok: true`

`repairOfficialCliAfterUnpack()` returns this for NEXT:

```js
{ ok: false, notApplicable: true, status: "not_applicable", reason: "next_family_has_no_runtime_cli" }
```

`ok` stays `false`: we genuinely did not repair anything and did not verify anything. If `runtime/cli/bin/dsh` unexpectedly exists,
it returns `status: "unsupported_family"` and is treated as a failure.

The pass-through determination converges in `lib/apply-gate.js#cliRepairBlocksApply()`:

| `cliRepair` | Behavior |
|---|---|
| `ok: true` | Allow |
| `notApplicable: true` | Allow (explicitly not applicable) |
| `ok: false` otherwise | Block, preserve the archive |
| No conclusion | Block |

This way the official build's `not_official` rejection path stays as it is, and NEXT does not trade a forged success for a pass either.

## 6. Relationship to the official patch table

- NEXT **does not enter** `QUALIFIED_HOST_VERSIONS`; `NEXT_FAMILY.qualified === false`.
- Patches still come from the same `ALL_PATCHES`, but each entry's anchor hit/drift is reported item by item, without drawing a "the whole family has regressed" conclusion.
- Real-machine (0.2.1-rc.2 inner layer) result: 61/69 written successfully; `#82/#83/#84` are `drifted` because NEXT's `lib/main.js`
  differs from the official one, which is expected.

## 7. Tests

`test/desktop-next-host.test.mjs` (`node --test test/desktop-next-host.test.mjs`, 12 cases) covers:

- Identity: NEXT package evidence accepted; wrong name / missing `main` / a bare exe / another Electron application rejected
- Official bundled-host identity regression (unaffected by this family)
- `resolveInstance`: explicit selector precedence, indicating the wrong one does not fall back, `PURGE_DSH_CLI` nonexistent throws
- `diagnosticHost`: returns the expected path during partial unpacking
- The CLI repair conclusion and the package-switch gate matrix
- Package switching: unpack/overlay/leftover cleanup/commit preserving the old directory
- Failed commit: `recover.json`, the old directory untouched, the new directory preserved
- Interruption recovery: restore from `.dshpurge-prev`
- Archive renaming preserving the backup
- Failed patch write: status explicitly failed, the original text and the backup can be rolled back, and a retry is possible after recovery

## 8. Not covered

- NEXT regenerating `app.asar` after a self-update: a package switch must be re-run (no automated regression was done)
- Sharing violations caused by real OS-level occupancy (antivirus/indexer): reproduced with a cross-volume `EXDEV` instead of injection
- macOS handoff

## 9. Compatibility commitments

1. The official build's identity determination, `not_official` rejection path and `app.asar` preservation semantics are unchanged;
2. No new channel is added that determines a host from its filename alone;
3. Panel status reflects only **this process's instance**, and shows not-located when not located.
