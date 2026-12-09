# Upstream independence audit

**Question this document answers:** does this plugin still depend on the *original* upstream
repository, and will it stop working if upstream is deleted?

**Short answer:** no hard dependency on either earlier repository. The original upstream is already
gone, nothing in the installed plugin needs it in order to run, and the previous hop is now only a
historical citation. Only the *optional* update / reinstall paths talk to a GitHub repository at
all — this one — and those degrade to an error message instead of breaking the plugin.

This repository is the third hop in the history: `YuJunZhiXue/dsh-purge` (original, deleted) →
`kingcharleslzy-ai/dsh-purge` (community fork this tree was cut from, plugin 1.7.26) →
`testpurpose001/my-dsh-purge` (**this repository**, plugin 1.7.27 onward). Release 1.7.27 is an
English translation plus the defect fixes listed in its release notes, with no behaviour change
beyond the update channel and the release tooling. As of this revision the update channel, the
release workflow, the CI baseline, the install documentation and the README badges all name this
repository, so the previous hop is a historical reference only; see §7 for what is kept on purpose.

---

## 1. Which "original repo"?

Three repositories are involved. They are not the same thing:

| Name | Role | Current state |
| --- | --- | --- |
| `YuJunZhiXue/dsh-purge` | Original project this tree derives from (MIT) | **Deleted.** `https://github.com/YuJunZhiXue/dsh-purge` returns HTTP 404. |
| `kingcharleslzy-ai/dsh-purge` | Community fork this tree was cut from (plugin 1.7.26) | Historical reference only. No installed code path, release step or install instruction needs it any more. |
| `testpurpose001/my-dsh-purge` | **This repository**; the plugin's own release source | Alive; this is the checkout you cloned. `package.json`, `REPOSITORY`, `SOURCE_REPO`, `dsh.install.tarball`, the installer scripts and the release workflow all name it. |

This tree already reacted to the upstream deletion. `lib/update-net.js` records it:

> Upstream (YuJunZhiXue/dsh-purge) has been deleted and replaced with an unrelated project; the
> beta/zip channel used to 404 because of that. This fork is now its own release source;
> `UPSTREAM_REPO` keeps the old name so external script references do not break.

`SOURCE_REPO` and `UPSTREAM_REPO` both resolve to `testpurpose001/my-dsh-purge`
(`lib/update-net.js`). Neither the deleted original nor the previous hop **can** be a live
dependency: the original no longer exists, and the previous hop is referenced only by the
attribution files and historical citations listed in §7.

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
| Scheduled update check (`autoCheck`, defaults on, first run 30 s after start, then every `intervalHours`, default 6 h) | `api.github.com/repos/testpurpose001/my-dsh-purge/releases/latest` | `api.github.com` |
| Manual "check for updates" / "update" from the panel or CLI | `api.github.com`, `github.com/.../releases/download/...`, `SHA256SUMS.txt` | `github.com`, `codeload.github.com`, `api.github.com`, `raw.githubusercontent.com`, `objects.githubusercontent.com`, `release-assets.githubusercontent.com`, `cdn.jsdelivr.net` |
| Optional proxy mirror | `gh-proxy.org` | only when configured |
| Legacy "upstream" channel (beta / zip / branch listing) | `api.github.com/repos/testpurpose001/my-dsh-purge`, `codeload.github.com` | as above |
| Red-team tool update check | `api.github.com/repos/<homepage owner>/<repo>/tags`; the fallback when `package.json` has no `homepage` is `testpurpose001/my-dsh-purge` | `api.github.com` |
| Install / reinstall (CLI only) | `registry.npmjs.org`, `registry.npmmirror.com` | — |

Notes:

- The redirect allowlist in `lib/update-http.js` (`UPDATE_HOSTS`) prevents a man-in-the-middle
  redirect from pointing a download at an arbitrary host.
- Every update request has an explicit timeout (12 s per request, 20 s per listing budget) and the
  scheduling timer is `unref()`ed, so a blocked or absent network degrades to `ok: false` plus an
  error string; it never hangs the host.
- The market index is this repository's own Pages path,
  `testpurpose001.github.io/my-dsh-purge/index.json`, and it is **build-time only**
  (`scripts/build-market.mjs`, `.github/workflows/market.yml`). No `lib/` module reads it, and this
  repository publishes no index until Pages is enabled and the workflow is dispatched by hand.
- `scripts/install.ps1` / `scripts/install.sh` fetch `bootstrap-install.mjs` over the network, but
  that is the install step only — it does not run afterwards.

## 4. Formerly stale fallback (fixed in this tree)

The tip this tree was cut from returned `'YuJunZhiXue/dsh-purge'` as the fallback repository when
the plugin's `package.json` has no `homepage` field (`lib/redteam/ui.js`, `githubRepoOf`). That
fallback is now `'testpurpose001/my-dsh-purge'`, and `homepage` is present anyway
(`https://github.com/testpurpose001/my-dsh-purge#readme`), so neither the deleted original nor the
previous hop is ever queried. Confirm the current value with:

    grep -n "my-dsh-purge" lib/redteam/ui.js

## 5. What actually breaks if this repository is deleted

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

## 7. References that deliberately keep the previous hop

Attribution, citations and third-party projects, not dependencies. They break as *links* if
`kingcharleslzy-ai/dsh-purge` disappears; nothing in the installed plugin reads them.

| Kind | Where | Why it stays |
| --- | --- | --- |
| MIT attribution | `NOTICE.md`, `CONTRIBUTORS.md`, `LICENSE`, the contributor avatars in the three READMEs | The licence requires keeping the original author and the upstream project name. |
| Historical citations | issue / PR links in `README.md`, `docs/maintenance-archive.md`, `docs/releases/*.md` up to 1.7.26 | They record where a defect was reported or fixed; rewriting them would falsify history. |
| Third-party statistics badge | `gittrend.io/repo/kingcharleslzy-ai/dsh-purge` in the three READMEs | A ranking page keyed to the project's former name; pointing it here would 404. |
| Companion plugins | `DSH-Spicy`, `dsh-breeze-voice`, `market/*.json`, `scripts/build-market.mjs` | Separate projects under the previous hop's account, listed by the market index. If that account disappears the market build and those entries fail; the plugin itself is unaffected. |

Everything else — the update channel, `REPOSITORY`, `SOURCE_REPO` / `UPSTREAM_REPO`, the red-team
fallback, the release workflow gate, the CI baseline download, the README badges and install links,
the market index address and the DSH-Store submission link — points at this repository.
