---
name: nuclei-scan
description: nuclei templated vulnerability scanning: 13,000+ templates covering CVE/exposure/configuration flaws/default credentials; the mainstay for Nday and 1day detection
whenToUse: In the vulnerability-discovery phase, once a live asset inventory is in hand, for batch Nday/1day detection; or when a component version is known and you want to quickly confirm whether a ready-made template exists
role: vuln-scan
enabled: true
---

# nuclei (templated vulnerability detection)

`nuclei` is the **mainstay** of the vulnerability-discovery phase: one command covers CVEs, exposed surface, misconfigurations, default credentials and unauthorized access.
The local template library is already in place (paths below) — **do not go online hunting for POCs again**.

## Local binary and templates

| Item | Value |
| --- | --- |
| Binary | `/usr/bin/nuclei` (v3.11.1) |
| Template library | `~/.local/nuclei-templates` (**13,742 templates**) |
| Template version | v10.4.9 (updated 2026-09-18) |
| Config | `~/.config/nuclei/config.yaml`, `.templates-config.json` |

Template distribution (cite by category when writing reports): `http/` 11,364 (of which `http/cves` 4,320, `http/misconfiguration` 981,
`http/vulnerabilities` 961, `http/exposures` 707, `http/default-logins` 307), `cloud/` 663, `file/` 447,
`network/` 282, `dast/` 251.

**Updating templates**: `nuclei -update-templates` (no more than once a week; after updating run `-tl` first to confirm nothing broke).

## Basic usage

```bash
# 1) Quick single-target health check (see what would match first, without actually firing)
nuclei -u https://target.example.com -severity critical,high,medium -rl 30 -c 15

# 2) Batch: a live URL list exported from the asset database
nuclei -l runs/alive-urls.txt -severity critical,high -rl 50 -c 25 \
  -jsonl -o runs/nuclei-$(date +%m%d-%H%M).jsonl

# 3) Specific templates (known component version → precise strike; higher hit rate, less noise)
nuclei -u http://target:8080 -t http/cves/2021/CVE-2021-44228.yaml
nuclei -u http://target -t http/exposures/ -t http/default-logins/

# 4) Batch by tags
nuclei -l runs/alive-urls.txt -tags seeyon,weaver,panel,exposure -rl 20

# 5) Only list the templates that would run (no packets sent; assess coverage first)
nuclei -l runs/alive-urls.txt -tags cve -tl
```

## Key parameters (commonly used in this scenario)

| Parameter | Effect | Recommendation |
| --- | --- | --- |
| `-rl` | Requests per second cap | 30–50 on the internet side; drop to 5 once a WAF takes notice |
| `-c` | Concurrent templates | 15–25; higher will knock over small sites |
| `-severity` | Run only the given severities | Exercises only care about `critical,high` (medium/low score nothing) |
| `-tags` / `-t` | Template filtering | Prefer these when there are fingerprint clues; do not blast everything |
| `-jsonl -o` | Structured output | **Must be written to `runs/`**; reports need to cite it |
| `-proxy` | Go through a proxy | Use `cn-proxy-pool` for noise reduction; **for intranet targets go through the suo5 tunnel and add `-proxy socks5://127.0.0.1:1080`** |
| `-H` | Custom headers | Carry Cookie/Token to test post-login functionality |
| `-duc` | Disable template-update check | Saves time on batch runs |
| `-stats -si 30` | Progress output | Watch progress on long tasks |

## Working with the knowledge base (search before firing; no duplicated labor)

Before starting, run `redteam_poc_search` (by CVE / component / version / body characteristic) — it searches two layers at once: **the local POC knowledge base + the local nuclei template library**.
On a hit, use `redteam_poc_get` to fetch the full text or run `nuclei -t <template>` directly; only search online when neither layer has it, and hand-roll only as the last resort.

Backfill verified new templates/EXPs into the knowledge base with `redteam_poc_add` (with `category` + `engagement` + `asset_target` + `verified` + `verified_note`, sanitizing this engagement's target information).

## Noise reduction and self-preservation (important)

1. **Dangerous tags are ignored by default**: `~/.config/nuclei/.nuclei-ignore` ignores `dos`, `local`, `fuzz`, `bruteforce`, `txt-service` by default —
   **do not remove those ignore entries "to scan more completely"**; DoS-class templates will kill production systems and wreck the exercise outright.
2. **Probe before firing**: first run a round with `-severity critical,high`; only deepen specific hits after they land — do not go all-in at once.
3. **Handling WAFs/bans**: when blocked, drop `-rl` to 5 and add `--delay 1s`, change UA (`-H "User-Agent: ..."`),
   and if needed switch exits with the skill `cn-proxy-pool`; **once the same target has been banned >3 times cumulatively, abandon it immediately** (`redteam_asset_test` status=abandoned + blocked=true) and move to the next target.
4. **Keep production systems off business peaks**: verify scheduled-task and batch-task templates (e.g. ones that trigger syncs or index rebuilds) on test/staging assets first.

## Output and persistence (mandatory)

Persist immediately when done — **do not save it all for the end**:

1. Read `runs/nuclei-*.jsonl` and `redteam_vuln_add` each record:
   - `title` (template name + hit point), `severity`, `cve` (the template's `classification.cve-id`), `target` (**with port**),
     `evidence` (hit output/response characteristics/matched-at), `confidence=confirmed` (a nuclei hit is already confirmed to exist at the response level),
     `gained` (what it gets you), `agent=vuln-scan`.
2. **Pair every confirmed vulnerability with a `redteam_http_evidence_add`**: request line + Host + key request headers + a response summary (the template's `curl-command` field can be used directly).
3. `redteam_chain_add` for each key action: `stage_code=recon` or `internet`,
   `tool` holds the **actual command text** (e.g. `nuclei -l runs/alive-urls.txt -severity critical,high -rl 50 -jsonl -o runs/nuclei-0918.jsonl`),
   `result` holds the hit summary (e.g. `3 hits: CVE-2023-xxxx (critical)…`).
4. Right after testing an asset, write back with `redteam_asset_test`: `status` (testing/tested/no_surface/blocked), `test` (append-style conclusion), `surface` (what is left to test).
5. **Only record surfaces that score**: information disclosure, version exposure, CORS/CSRF, SSL and response-header issues irrelevant to scoring get **at most one line of exclusion conclusion** — no digging, no re-running.

## Common pitfalls

| Symptom | Cause | Handling |
| --- | --- | --- |
| Not a single hit | The target is not HTTP, or the templates are ignored | Add `-tl` to see which templates actually ran; confirm protocol `-t http/` vs `network/` |
| Lots of `could not resolve` | Dead links in the URL list | Filter liveness first with `pd-httpx`: `pd-httpx -l all.txt -o alive-urls.txt -silent` |
| A pile of low/info hits | severity not restricted | For exercises add `-severity critical,high,medium` |
| The target went down | Concurrency too high / dos templates ran | Lower `-rl`/`-c`; confirm the ignore file was not modified |
| Intranet target unreachable | Not going through the tunnel | Add `-proxy socks5://127.0.0.1:<suo5 port>` (skill `suo5-tunnel`) |
