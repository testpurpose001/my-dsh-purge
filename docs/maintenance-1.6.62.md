# 1.6.62 maintenance record

## rc.5 evidence

- Source: `https://download.deepseek.com/dsh-desk/bin/mac-arm64/deepseek-harness-0.2.1-rc.5-mac-arm64.zip` (nightly feed, 2026-10-29).
- Method: extract `app.asar` + `app.asar.unpacked`, then run `patchDrift` over the whole `@deepseek-ai` tree: `checked 82 / drifted 0`; `optionalDrift` only #76 (the preset body needs no handling); `missing` only the third-party targets.
- Desktop shell: after placing the app directory as `Resources/app`, #45/#46/#82/#83/#84 are all applicable.
- Boundary: source-level zero drift plus real replacement verification; runtime behavior still requires the user to run `selfcheck`/`diagnose` after updating to confirm.

## Basis for the #107 conclusion

- `lib/identity.js` retains only `<|im_start|>system:`; `<|im_end|>` appears only in the deletion branch of `stripChatmlTags`.
- Search of the host tree `@deepseek-ai/*`: `im_start`, `im_end` and `project_instructions` are all 0 occurrences.
- The reporter's log `anchorApplied=false 653/653`, `policy=fallback` is consistent with "the host has no ChatML anchors".
- Rules: paired envelopes are preserved; a single-sided opening tag is deleted; the `<project_instructions>` closing is left unchanged.

## Origin of #91 / #92

Taken from the two `lib/core.js` patches and the `client-connection` target in PR #113; that PR's duplicate release and replacement-edition release notes were not adopted.
