# Contributors

Thanks to everyone who contributed code, reproductions, analysis, and verification. Entries below are grouped by contribution type, and a problem report is never misrecorded as code authorship.

| Contributor | Contribution |
| --- | --- |
| [小杨 / YuJunZhiXue](https://github.com/YuJunZhiXue) | Original author of the dsh-purge project; original Git history, MIT license, and attribution are preserved. |
| [kingcharleslzy-ai](https://github.com/kingcharleslzy-ai) | Maintenance, releases, and integration of the Purge Community branch. |
| [luowang-ui](https://github.com/luowang-ui) | [PR #1](https://github.com/kingcharleslzy-ai/dsh-purge/pull/1): fixed the desktop CLI repair flow misusing an asynchronous copy; changed it to a synchronous atomic copy. |
| [heigit](https://github.com/heigit) | [issue #3](https://github.com/kingcharleslzy-ai/dsh-purge/issues/3): provided reproduction, source analysis, an environment-variable workaround, and verification feedback for the Web/Headless backup and update problem, and requested self-check coverage for the current instance; the corresponding fix is in [PR #4](https://github.com/kingcharleslzy-ai/dsh-purge/pull/4). |
| [OGHong](https://github.com/OGHong) | [issue #5](https://github.com/kingcharleslzy-ai/dsh-purge/issues/5): pinpointed the two-way self-check misjudgment caused by the Electron ASAR filesystem and provided a minimal fix with runtime evidence; reproduction, analysis, and correction for the command conflict in [#12](https://github.com/kingcharleslzy-ai/dsh-purge/issues/12) and the permission self-check false positive in [#15](https://github.com/kingcharleslzy-ai/dsh-purge/issues/15). |
| [Wangxiaolu0716](https://github.com/Wangxiaolu0716) | [PR #11](https://github.com/kingcharleslzy-ai/dsh-purge/pull/11): a wait-and-recover approach plus reproduction for archive package swaps that fail on Windows. |
| [wtfsb19](https://github.com/wtfsb19) | [issue #10](https://github.com/kingcharleslzy-ai/dsh-purge/issues/10): Windows lifecycle failure analysis, side-by-side measurements, and verification boundaries. |
| [MingShi350](https://github.com/MingShi350) | [issue #9](https://github.com/kingcharleslzy-ai/dsh-purge/issues/9): located and verified the conflict between the modern settings interface and the legacy shim. |
| [loLollipop / Lollipopdamn](https://github.com/loLollipop) | [PR #27](https://github.com/kingcharleslzy-ai/dsh-purge/pull/27): fixes and regression tests for diagnostic false positives, version comparison, status stamps, file locking, and the rollback path. |
| [youki258 / youki](https://github.com/youki258) | [PR #33](https://github.com/kingcharleslzy-ai/dsh-purge/pull/33): provided a reproduction of the nested-host self-check false positive in npm, plus a directory normalization approach and statistical tests. |
| [SimonQvQ / Simon](https://github.com/SimonQvQ) | [PR #42](https://github.com/kingcharleslzy-ai/dsh-purge/pull/42): Linux CLI/Web installation, per-user host copy support, and real-machine verification on CachyOS. |
| [alexopenfan-xiaxin / alex.xin](https://github.com/alexopenfan-xiaxin) | [#44](https://github.com/kingcharleslzy-ai/dsh-purge/issues/44) real-world measurement and analysis of updates on slow networks; [PR #45](https://github.com/kingcharleslzy-ai/dsh-purge/pull/45) duplicate-config cleanup, [PR #46](https://github.com/kingcharleslzy-ai/dsh-purge/pull/46) a proposal to fix the audit owner, and [PR #47](https://github.com/kingcharleslzy-ai/dsh-purge/pull/47) an optional mirror-download proposal. The integrated version added integrity, permission, and install-rollback acceptance checks. |

| [Minervaowl7](https://github.com/Minervaowl7) | [PR #88](https://github.com/kingcharleslzy-ai/dsh-purge/pull/88): proposals to fix the missing-file exception and the leftover maintenance lock, plus regression tests; Windows failure evidence for #87 / #89. |
| [ShiTan-677](https://github.com/ShiTan-677) | Independent macOS re-verification during the PR #88 discussion and version pinning for the missing-file exception. |

| [Minggle](https://github.com/Minggle) | [PR #99](https://github.com/kingcharleslzy-ai/dsh-purge/pull/99): update proxy, GitHub token configuration, and interface contributions; integration added request isolation and real TLS tests. |
| [Steooenwolf-666](https://github.com/Steooenwolf-666) / [hans](https://github.com/a320583781-create) | [PR #103](https://github.com/kingcharleslzy-ai/dsh-purge/pull/103): restored native skill-directory discovery, with regression tests. |

| [longyanbo1224-debug](https://github.com/longyanbo1224-debug) | [PR #131](https://github.com/kingcharleslzy-ai/dsh-purge/pull/131): proposals for a warning about standalone archive package configuration and a documentation guard; integration added config preservation, legal aliases, and YAML parsing regressions. |

Third-party code sources are listed separately in [NOTICE.md](NOTICE.md). Reproduction and verification feedback through issues, or code contributions through pull requests, are both welcome.

## Avatar list maintenance

The avatars in the README are generated by `scripts/update-contributors.mjs`, which merges the profile links on this page with the GitHub contributors API and keeps the historical list in `.github/contributors.json`. The original author, upstream committers, and manual acknowledgements are all preserved.

- New issue-analysis or verification contributors: add the profile link and the specific contribution to the table above; the list refreshes automatically once merged.
- New code contributors: the daily scheduled task adds them from the GitHub contributors data on the default branch; GitHub statistics can lag.
- Manual refresh: Actions → **Update contributor avatars** → **Run workflow**; locally you can also set `GH_TOKEN` and run `node scripts/update-contributors.mjs`.
- Offline check: `node scripts/update-contributors.mjs --check`. Do not hand-edit the `CONTRIBUTORS:START/END` block in the README.

The workflow is scheduled for 10:23 Beijing time every day (GitHub scheduling can be delayed) and commits only the generated list and the README; on API errors or an incomplete list it exits with a failure and does not clear the existing acknowledgements. To correct historical attribution, check both this page and the list snapshot.
