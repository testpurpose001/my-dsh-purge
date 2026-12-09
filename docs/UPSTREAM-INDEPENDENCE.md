# Upstream independence audit

**Question this document answers:** does this plugin still depend on the *original* upstream
repository, and will it stop working if upstream is deleted?

**Short answer:** no hard dependency. The original upstream is already gone, and nothing in the
installed plugin needs it in order to run. Only the *optional* update / reinstall paths talk to a
GitHub repository at all, and those degrade to an error message instead of breaking the plugin.

Verified on the upstream tip this fork was cut from (`a4e6c51`, plugin 1.7.26). Release 1.7.27 is this fork: an English translation plus the defect fixes listed in its release notes, with no change to behaviour beyond the update channel.

---

## 1. Which "original repo"?

Two different repositories are involved. They are not the same thing:

| Name | Role | Current state |
| --- | --- | --- |
| `YuJunZhiXue/dsh-purge` | Original project this fork derives from (MIT) | **Deleted.** `https://github.com/YuJunZhiXue/dsh-purge` returns HTTP 404. |
| `kingcharleslzy-ai/dsh-purge` | This fork; the plugin's own release source | Alive; this is the checkout you cloned. |

The fork already reacted to the upstream deletion. `lib/update-net.js` records it:

> Upstream (YuJunZhiXue/dsh-purge) has been deleted and replaced with an unrelated project; the
> beta/zip channel used to 404 because of that. This fork is now its own release source;
> `UPSTREAM_REPO` keeps the old name so external script references do not break.

`SOURCE_REPO` and `UPSTREAM_REPO` both resolve to `kingcharleslzy-ai/dsh-purge`. The original
project therefore **cannot** be a live dependency — it no longer exists, and the plugin has been
running fine since.

## 2. What the plugin needs at runtime

| Dependency | Where it comes from | If it disappears |
| --- | --- | --- |
| Node.js ≥ 18 | The DSH host runtime | Not related to any repo. |
| `@deepseek-ai/cordis` (peer) | DSH host | Not related to any repo. |
| `yaml` 2.9.1 | npm, installed into the profile's `node_modules` at install time | Only the YAML rule-set and preset editing paths need it. Reinstall the package from npm; no GitHub dependency. |
| The DSH host source tree | Unpacked by the Apply step | Not related to any repo. |

There are **no** other npm runtime dependencies, and no private registry is required:
`lib/install-registry.js` uses `registry.npmjs.org` with `registry.npmmirror.com` as a mirror, and
only on the install path.

## 3. Every place the plugin touches the network

All of these are **optional** and **user-initiated** except the scheduled update check.

| Trigger | Endpoint | Allowlisted hosts |
| --- | --- | --- |
| Scheduled update check (`autoCheck`, defaults on, first run 30 s after start, then every `intervalHours`, default 6 h) | `api.github.com/repos/kingcharleslzy-ai/dsh-purge/releases/latest` | `api.github.com` |
| Manual "check for updates" / "update" from the panel or CLI | `api.github.com`, `github.com/.../releases/download/...`, `SHA256SUMS.txt` | `github.com`, `codeload.github.com`, `api.github.com`, `raw.githubusercontent.com`, `objects.githubusercontent.com`, `release-assets.githubusercontent.com`, `cdn.jsdelivr.net` |
| Optional proxy mirror | `gh-proxy.org` | only when configured |
| Legacy "upstream" channel (beta / zip / branch listing) | `api.github.com/repos/kingcharleslzy-ai/dsh-purge`, `codeload.github.com` | as above |
| Red-team tool update check | `api.github.com/repos/<homepage owner>/<repo>/tags`; falls back to `YuJunZhiXue/dsh-purge` when `package.json` has no `homepage` | `api.github.com` |
| Install / reinstall (CLI only) | `registry.npmjs.org`, `registry.npmmirror.com` | — |

Notes:

- The redirect allowlist in `lib/update-http.js` (`UPDATE_HOSTS`) prevents a man-in-the-middle
  redirect from pointing a download at an arbitrary host.
- Every update request has an explicit timeout (12 s per request, 20 s per listing budget) and the
  scheduling timer is `unref()`ed, so a blocked or absent network degrades to `ok: false` plus an
  error string; it never hangs the host.
- The market index `kingcharleslzy-ai.github.io/dsh-purge/index.json` is **build-time only**
  (`scripts/build-market.mjs`, `.github/workflows/market.yml`). No `lib/` module reads it.
- `scripts/install.ps1` / `scripts/install.sh` fetch `bootstrap-install.mjs` over the network, but
  that is the install step only — it does not run afterwards.

## 4. Known stale reference

`lib/redteam/ui.js:361` returns `'YuJunZhiXue/dsh-purge'` as the fallback repository when the
plugin's `package.json` has no `homepage` field. In practice `homepage` is always present
(`https://github.com/kingcharleslzy-ai/dsh-purge#readme`), so the fallback is not reached; but if
you strip `homepage`, the red-team tool update check would query the dead repo and 404. Fix it by
changing that fallback to `kingcharleslzy-ai/dsh-purge`.

## 5. What actually breaks if the fork's own repo is deleted

Nothing that is already installed:

- The plugin loads from your local profile, not from GitHub.
- Apply / revert / uninstall / backup / rollback are all local filesystem operations.
- Prompt injection, the hardening boost section, rules, skills and presets are local files.
- Self-check, diagnostics and re-anchoring are local.

What stops working:

- "Check for updates" and "Update" report an error instead of a version.
- Installing or reinstalling through the market or the installer script fails.
- The red-team tool update check fails.

You get an error string in the panel, not a broken installation.

## 6. Making it fully offline

If you want zero outbound calls to GitHub:

1. In the panel, open the update channel settings and turn **auto check** off
   (`$DSH_HOME/dsh-purge/tuning.json`, `update_preferences.autoCheck = false`), or leave it on and
   accept one failing request every few hours.
2. Do not use the market / installer entry points; apply and roll back locally.
3. Keep the `yaml` package present in the profile's `node_modules`.
4. Optionally point the update channel at your own local mirror (`update-mirror` /
   `update socks` proxy settings) if you want updates without GitHub.
