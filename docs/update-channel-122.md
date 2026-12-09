# #122: update networking and credentials-file permissions

This change modifies only the update channel and credentials-file handling. It does not modify host patches, prompts, permission choices or the automatic update switch. It does not restart DSH automatically, and does not change the system proxy, TUN, Defender or allowlists.

## Behavior

- The Windows static WinINET configuration is preferentially obtained read-only through the system `reg.exe`; on failure, or when the encoding or format is ambiguous, it is read as UTF-8 using system Windows PowerShell 5.1. A successful result is cached for 30 seconds; failures are not cached; PAC/WPAD is not executed. The two Windows helpers use Windows PowerShell 5.1 system modules only inside their own child process, to avoid inheriting PowerShell 7 module paths and having commands such as Get-Acl fail to load; the parent process and the system environment are unchanged.
- The existing explicit update proxy, environment variables and `NO_PROXY` precedence are retained. A failed proxy probe is explicitly marked as HTTP not yet sent, and does not silently switch to a direct connection; a release-list downgrade also keeps its original reason and is no longer described generically as the GitHub API being unavailable.
- `ECONNRESET`, `ECONNREFUSED`, `EPIPE`, `ETIMEDOUT`, `EAI_AGAIN`, `ENETUNREACH`, `EHOSTUNREACH` are retried at most twice, with 150/300 ms backoff. Redirects share the retry budget; probing, transport and backoff are all bounded by the original request's overall timeout. Retrying after receiving an incomplete body discards that body.
- HTTP errors, authentication failures, certificate errors, proxy configuration errors, source restrictions, oversized files and SHA256 mismatches are not masked by this retry layer. The existing Atom/cache/archive fallback channel policy is unchanged; the token is still sent only to the GitHub API.
- Windows' `update-channel.json` tightens the legacy file's DACL on first read, but does not modify its contents; new files are first created with a protected DACL in a protected staging directory, then written in plaintext and replaced atomically. Only the current process user, SYSTEM and Administrators are allowed, and ordinary Users permissions are not inherited. Credentials are passed through the child process's stdin, and do not appear in command arguments, environment variables or error output.
- macOS/Linux keep file `0600` and atomic replacement. Behavioral preferences and credentials are stored separately; changing only the check interval does not rewrite the token. An empty token means keep; only an explicit clear deletes it. Malformed JSON reports only a format error and does not output the original text.
- A file in use, read-only, or a failed protection-helper execution fails explicitly and preserves the old credentials. Only this round's exact staging files and directories are cleaned up; link targets are not cleaned up recursively.

## Test entry points

```sh
node --test test/update-http.test.mjs test/update-resilience.test.mjs test/update-secrets.test.mjs test/update-policy.test.mjs test/update-proxy-runtime.test.mjs
# A separately downloaded Electron; must not point at the production DSH
PURGE_ELECTRON_EXEC=/path/to/isolated/Electron node scripts/check-update-runtime.mjs
# Reads the real WinINET and public GitHub release information; outputs no proxy or key values
node scripts/check-update-channel-runtime.mjs
```

On Windows, set `PURGE_ELECTRON_EXEC` in the current test process and run the same Node script. TLS tests use a throwaway self-signed CA, trusted only through the child process's `NODE_EXTRA_CA_CERTS`; TLS verification is not disabled and system certificates are not changed. When OpenSSL is unavailable, supply a `PURGE_TEST_TLS_DIR` containing `key.pem` / `cert.pem`, otherwise that item is explicitly skipped and cannot be claimed as accepted.

## Measured scope and boundaries

- macOS and the local Windows 11 4090: an actual public GitHub request returned HTTP 200; three real `reg.exe` probes on the 4090 took about 9–11 ms, and the actual PowerShell fallback read was consistent with that. This is not a performance guarantee for all machines.
- Isolated Electron 44.7.0 on both platforms: real HTTPS → CONNECT / SOCKS, connection reset, mid-stream break, timeout, credential redirect isolation and download SHA256 verification; on Windows, real inherited ACLs, legacy-file migration, read-only file failure, file-in-use failure and recovery after release. The fake token and all modifications stayed inside a temporary directory.
- The 4090 additionally reproduced the issue using an actual PowerShell 7.6.5 module path: the old helper failed to load Get-Acl, and succeeded after the child process's module path was corrected; an automated regression also covers a real 8.3 short path and an incompatible module.
- This time the reporter's Windows 10 19041 / specific Clash TUN fakeIP environment was not retested on a real machine; the reporter is still asked to confirm after updating whether the original failure is gone. Do not therefore announce that their proxy, DNS or all network faults have been resolved.
- An ACL is local access control, not encryption; it cannot protect credentials from being read by another process of the same user, by SYSTEM or by an administrator. A service sharing a profile must use the correct running account; do not widen the ACL just to pass a test. The read-permission check uses file identity and cached metadata, and is not continuous file monitoring.
