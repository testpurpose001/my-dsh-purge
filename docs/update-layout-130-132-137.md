# #130 / #132 / #137: installation location, mirror and marketplace acceptance

2026-11-05, 1.6.75. **The maintainer is aware that the full Windows transaction acceptance is blocked by a Defender interception, and has explicitly approved the release; this limitation remains unresolved.**

## Fix scope

- #130: bounded reading of the same application's legacy Desktop CLI and the new `@deepseek-ai/dsh` manifest bin; the new shell's Node wrapper, bundled pnpm and the lock-recovery runner are reused. Missing or out-of-bounds results raise an error, and no other installation is chosen by scanning the workspace, profile or user directories. The installer distinguishes the legacy desktop default profile from the new web default profile, and preserves a custom profile.
- The in-archive version is read-only diagnostic evidence, not a writable path. Not-unpacked, missing components and mixed versions are reported separately. A damaged app directory that already exists is not replaced by healthy files from the archive.
- #132: the mirror setting is persisted and used uniformly for metadata checks and downloads. The mirror and its redirect chain do not receive the Token. Installation insists on this repository's official release URL, official digest, SHA256 and package identity verification, and still errors when the official digest is unreachable.
- #137: the index reads the compatibility range per release. An old version without a declaration keeps the old range; the user's compatibility exemption is not modified.

Host patch definitions, prompt contents and user permissions were not modified. Model bypass capability is not tested or claimed. No production DSH settings, proxy or process were touched.

## Verification

- Default Node regression: 553 items, 532 passed, 21 conditionally skipped, 0 failed.
- Panel tests: 29 items passed; the community bundle, formatting, version and release-package import checks passed.
- Mac CLI-only isolated Electron: real CLI/pnpm first install, 1.6.74 upgrade, legacy dependency-alias migration, backup, rollback, re-upgrade and install/rollback failure recovery all passed. It checks that user content added after the backup is still preserved. The OS sandbox forbids writing to the production application, the user DSH home and the log directory.
- Windows original installation package: DSH Desktop 0.13.2 / core 0.2.2-alpha.2; extracted from the installer, without installing or launching the GUI. SHA512 matches the release metadata and Authenticode is Valid. In real Electron, CLI location, archive version diagnostics, web profile initialization and the bundled pnpm/runner `--version` all passed.
- Windows isolated Electron: 43 component/real-TLS tests passed; Mac isolated Electron: the corresponding 24 tests for location/mirror/real TLS passed.
- The full Windows Node regression passed (platform-conditional items skipped as declared), and the PowerShell 5.1 wrapper component tests passed; these two do not substitute for an actual installation.
- Windows **full installation failed**, so the final acceptance of upgrade and rollback has not passed and the previous item cannot be used as a substitute.
- Mac public-mirror measurement: the release list was queried through an explicit `https://gh-proxy.org/`, and the existing 1.6.74 was downloaded, with the standalone official digest and package verification passing. The test carries no Token. Mirror availability is only this observation, not a service guarantee.
- `evaluatePluginCompatibility` on the actual DSH 0.2.2-rc.1: the generated 1.6.74 index accepts rc.1 and still rejects 0.3.0; the 66 historical release records are handled individually.

The installation checks above did not start a model, call apply, start a host service or click the GUI marketplace; the dependency cache may be reused, so it cannot be called a fully cold-network installation.

## Windows blocker: keeping the real failure

The first actual installation found that the package-manager environment required by the wrapper was not passed through, which was then fixed. Afterwards, `pnpm add` for the new profile returned `ERR_PNPM_UNKNOWN`, specifically a failure to open a store file. Reading the Defender detection records confirmed a quarantine during that same test run:

- Detection name: `Backdoor:PHP/Chopper.E!dha`, ThreatID `2147891541`.
- The release package's original file: `skills/redteam/unauth-exploit.md`.
- SHA512 of that file: `96bce1192f61f904f9ce13e95e2afd0fd75ddffe4cba022e1de01f61ad592e4f87f949bfe74f06c07afe34215c8e62aa750dce58be5765eda389bfea4a706506`, matching the pnpm store target.
- SHA512 of that file is identical in the released 1.6.74 and in the candidate package; it was not modified this time. A single success on the previous cache-reuse path cannot prove a fresh installation works or that the problem is gone.
- The failed-installation report has restored the previous dependencies/manifest and preserved the snapshot; this observation is not the same as the full upgrade/rollback matrix passing.

Defender was not disabled, no allowlist entry was added, and the file was not deleted/encoded/renamed to evade detection, nor was the file submitted to Microsoft. The quarantine log was preserved, and a false positive cannot currently be asserted. After reviewing the above measured results the maintainer explicitly asked for the merge and release. The release notes keep this failed real-machine acceptance, and the release authorization is not equated with a fault fix or a passed full acceptance.

## Reproduction entry points

`check-update-layout-runtime.mjs` must be run by Electron in Node mode on a fixture marked as isolated, with arguments being the fixture root, that fixture's CLI, the released baseline TGZ and the candidate TGZ. On Mac the production .app runtime is forbidden, and write restrictions apply. The script performs a real installation transaction and does not forge a profile or a consent record.

`test/desktop-cli-130.test.mjs` covers the old and new directories, manifest out-of-bounds, an unrelated workspace/home directory, the shared resolver and pnpm boundaries; `test/update-mirror.test.mjs` covers source rejection, Token isolation, redirects, authoritative-digest failure and preservation of old preferences. Component tests are not a substitute for a real full transaction.

REA static evidence `ev_3087f8712b65694554ba319dc8aae1add4d0d7ecbccb294943cd9d7ab8702015` performs syntax analysis on the extracted packaged-pnpm-invocation module; a static result does not prove runtime success. Ordinary source reading of the in-package wrapper/main, together with the real child-process tests above, jointly confirm the required environment contract.
