# Panel rollback and update networking maintenance (1.6.29)

## #34: panel rollback missing dependencies

`Maintenance.rollback()` used to expand the snapshot and hand it straight to the DSH installation directory; the package manager wrote `link:`, but the snapshot did not contain `node_modules`. So a successful install command does not mean the plugin can be loaded. 1.6.28 fixed a different legacy-updater directory-recovery path and did not cover panel rollback; its release notes must not be taken as this entry point having passed verification.

Now the complete snapshot-verified file tree is packed into a `.tgz` and installed through the current instance's DSH CLI. After installation, the package name, version, declared-dependency resolution and entry-point import are verified in a new process, so that the host module cache does not mask a missing dependency. Only the module is imported; plugin apply is not called, the host is not modified, and DSH is not started or restarted.

Before installing, the current round's profile dependency graph, package.json and lock file are preserved; on failure the installation as of the start of the round is restored, and the faulty directory and backup are kept. If concurrent changes to other dependencies or profile metadata are detected, automatic overwriting stops and an explicit report says recovery did not complete. On success the temporary dependency copy is cleaned up; during rollback enough extra space is needed to hold one copy of the current dependency graph. An old snapshot is never used to overwrite the current prompts, rules or other plugin settings.

Snapshots of the old schema 1/2 are supported. "Linking the yaml in from elsewhere" is not a substitute for dependency resolution, since dependencies of different old versions may still mismatch. On Windows Node 22, the recursive `fs.cpSync` caused a native exit on a real linked tree, so temporary graph copying was changed to explicit traversal that does not recursively follow links.

## #35: unifying the two update request paths

The community release package and the legacy update channel share `lib/update-http.js`. TLS, the redirect allowlist, size limits, overall timeout, authentication and proxy selection are unified. Official-package SHA256 and legacy ZIP Git tree verification are still required.

- Token: read `GITHUB_TOKEN` from the **host process's existing environment**, then `GH_TOKEN`. It is sent only to HTTPS `api.github.com`, recomputed on every redirect, and is not sent to the download CDN, Atom pages or a proxy CONNECT. Anonymous requests are still supported without a token.
- Proxy: `PURGE_HTTPS_PROXY` → `https_proxy` / `HTTPS_PROXY` → `http_proxy` / `HTTP_PROXY` → the Windows current user's static system proxy. `no_proxy` / `NO_PROXY` are respected. An explicitly empty `PURGE_HTTPS_PROXY` means this update request connects directly. HTTP/HTTPS CONNECT is supported (including proxy authentication), with certificate verification preserved.
- Windows `Internet Settings` is **read only**; the registry, Clash, the system proxy, the global Node Agent, SSH, user prompts and permissions are not modified. macOS/Linux use an explicit environment proxy; this release adds no Linux installation entry point.
- PAC/WPAD is not executed; when only PAC is configured and there is no static proxy, it explicitly suggests using an environment proxy. SOCKS is not yet supported and raises an explicit error when configured, rather than silently connecting directly.
- The environment variables must exist in the environment of the process that started DSH; setting them in another terminal will not change an already running desktop process. The user decides when to reopen manually; there is no automatic restart. Do not write the token into issues, screenshots, logs or public configuration.
- A 403 does not always mean rate limiting: use the rate-limit response headers to distinguish quota exhaustion, authentication/permission, 404, connection errors and timeouts. On quota exhaustion the reset time is displayed. A failed Atom downgrade and use of the old list are both visibly explained, and the old list is not called "confirmed latest".
- The standalone bootstrap install script runs before the plugin loads and remains a self-contained downloader; the environment-proxy compatibility layer in this section applies to update requests inside the plugin, and neither old hosts nor all download tools can be claimed to have been converted.

## Acceptance requirements

1. In a throwaway DSH_HOME/profile, use the real DSH CLI to install the public 1.6.28; the old panel rollback generates a link and reproduces the missing-dependency problem.
2. The new installer repairs the broken link; the new panel rolls back the old snapshot and re-upgrades; each step imports the entry point in a new process.
3. After a real installation completes, inject one verification failure and confirm that package.json, the lock file, the original version's dependencies and the entry point are restored.
4. Run the above flow and the automated tests on a real Windows 4090; compare the original settings files and a proxy registry digest, and do not touch a running DSH.
5. A local throwaway HTTPS service and CONNECT proxy verify real TLS, proxy authentication, cross-origin token isolation, response limits and the overall timeout. The test CA is loaded only through the test child process environment and does not enter the system certificate store.
6. Before release, save the real artifacts, test results and verification records. Node/Electron import and service registration verification is not equivalent to full acceptance of the user's desktop GUI.

Reusable measurement entry point: `scripts/verify-rollback-runtime.mjs`. It uses only a newly created isolated profile, explicitly sets `PURGE_TEST_HOME`, `PURGE_TEST_PROFILE`, `PURGE_DSH_CLI`, and takes the old-version and candidate tgz. Using the everyday user profile as a test fixture is forbidden.
