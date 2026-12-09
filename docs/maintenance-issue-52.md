# #52: standalone installer download failure

## Evidence and root-cause boundary

The reporter could download the raw installer script with curl, but after `Downloading Purge Community 1.6.38...` saw only `fetch failed`. The 1.6.38 Release, archive and SHA256 manifest all exist; downloading, SHA256 verification and the Electron dry-run all succeed on the maintenance side. So there is no evidence that the release asset is missing, and this single error line is not enough to conclude that the reporter's problem is a proxy, a certificate or a timeout.

The confirmed code defect is: the standalone bootstrap uses a one-shot Node fetch with no fallback transport; the top level only shows error.message, discarding cause/aggregate connection errors. curl and Node/Electron fetch can handle proxies and certificates differently. The fix to update-http inside the plugin does not cover the standalone entry point.

## Fixes in 1.6.39

- The bootstrap stays self-contained, using only Node built-in modules and not depending on packages that are not installed yet.
- At most two fetches per download, then one system curl; retries only for recognized transient network errors or HTTP 408/429/500/502/503/504. Each attempt restarts from the original official address and does not reuse an expired signed redirect.
- The metadata/checksum total budget is 60 seconds each; archive defaults to 180 seconds, reusing `PURGE_DOWNLOAD_TIMEOUT_MS`'s 30000–900000 range. Each fetch hop is at most 20 seconds, and all retries share the total budget.
- System curl uses a fixed path, does not go through a shell, does not read curlrc and does not follow redirects automatically. Every hop checks HTTPS, port 443, absence of URL credentials and the official domain allowlist; both response headers and body have size limits. curl stdout is split into HTTP headers and binary body, supporting interim responses; partially failed content is not reused.
- All channels keep TLS verification. An explicit `CURL_CA_BUNDLE` is passed to curl as `--cacert`, compatible with Windows Schannel; no certificate is installed and the system trust store is not changed. When fetch explicitly reports a certificate error it stops immediately, and does not use a fallback channel to bypass that error.
- Source, certificate, size, permanent HTTP errors and SHA256 mismatches all remain failures. After a download completes, SHA256, the archive path and the package name/version/repository identity must still be checked before entering the original migrator.
- Log output includes stage/host/transport/attempt/code, and recursively expands cause and AggregateError error codes. The original error/stderr, proxy URL, signed URL and tokens are not output.

## Network and settings boundaries

This fix does not modify the system proxy, Clash, DSH settings, profile, user prompts, presets or existing features; it does not automatically apply/restart. curl only inherits the process environment and the system default trust store, and is not guaranteed to read Windows/macOS GUI proxy settings, PAC or the plugin-specific `PURGE_HTTPS_PROXY`, nor does it add mirrors. If both channels are unreachable in the current environment, it reports an explicit error and does not change the network automatically.

A missing system curl reports CURL_UNAVAILABLE. A download or verification failure has not yet entered migration, so there is no need for installation rollback, lock-file cleanup or configuration deletion. `--dry-run`/`-DryRun` still only verifies the download and does not install.

## Retesting and what the reporter needs to supply

1. Re-download master's install.sh/install.ps1 rather than reusing an old entry point; run the dry-run.
2. If it succeeds, remove the dry-run flag and install as you wish; restart DSH manually when the new version needs to be loaded.
3. If it fails, provide the OS/DSH versions and the failing `[download]` / `Release download failed` lines, state whether the same release asset can be downloaded in a browser, and whether the terminal inherits the proxy (answer yes/no only, without pasting addresses or credentials).
4. Watch `stage=metadata` (API), `archive` (GitHub/CDN), `checksum` (verification manifest); 403/404 should not be generalized into a timeout. The new logging is for identifying the reporter's specific network root cause; it does not claim to have reproduced it on their machine.

## Tests

- `test/bootstrap-download.test.mjs`: retry counts, fallback channel, source/port/credential rejection, error layering and redaction, truncation and limits, budget, SHA256 failure not installing, and settings unchanged.
- `test/bootstrap-curl.test.mjs`: real local TLS + CONNECT proxy, real system curl binary download, interim responses, per-hop source interception, curlrc not being loaded, oversized responses, timeouts, invalid certificate rejection. The test proxy is injected only into the test child process and does not write the system proxy or certificate store.
- `scripts/check-bootstrap-download-runtime.mjs [version]`: downloads the real official Release in the selected Node/Electron and verifies the digest; it runs the default path, and separately injects a network error into fetch only so that the real curl completes the archive and manifest downloads. It uses a throwaway profile and is forbidden from entering installation.
- The remaining installation, permission, backup, rollback and host feature regressions are retained. Real download measurements cannot replace full DSH GUI or model-capability testing.

Local acceptance (2026-10-21): macOS full suite 269 items, 257 passed, 12 skipped by environment/platform; Windows 11 real machine full suite 269 items, 246 passed, 23 skipped by environment/platform. The new real curl/TLS cases ran and passed on both ends, with no skips. Both ends used Electron 44.7.0 to actually download the 1.6.38 official archive and manifest, and both the default path and the curl path after an injected fetch failure passed SHA256; the isolated profile settings kept their original bytes. The existing Electron diagnostics passed, and macOS completed a manual-exit package-switch/rollback regression on a throwaway Electron copy without restarting the user's DSH. The full three-platform official npm host install/rollback is run separately by PR CI and is not lumped together with the above download acceptance.
