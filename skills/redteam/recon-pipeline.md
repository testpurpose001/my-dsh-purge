---
name: recon-pipeline
description: ProjectDiscovery recon pipeline: subfinder→dnsx→naabu→httpx→katana, one shot to roll out the domain asset surface
whenToUse: After obtaining a domain/organization name in the recon phase, systematically roll out subdomains→resolution→ports→liveness→pages and endpoints
role: recon
enabled: true
---

# External recon pipeline (ProjectDiscovery)

Turning "a domain" into "a liveness asset inventory with titles, tech stacks and ports" is the standard move of the recon phase.
The four tools have a **fixed order**: enumerate subdomains first → then resolve → then probe ports → then judge liveness → finally crawl pages and endpoints.

## Local tools

| Tool | Path | Version | Purpose |
| --- | --- | --- | --- |
| subfinder | `$DSH_HOME/redteam/toolkit/subfinder/subfinder` | v2.16.0 | Passive subdomain enumeration (multi-source aggregation) |
| dnsx | `$DSH_HOME/redteam/toolkit/dnsx/dnsx` | v1.3.1 | Batch resolution, DNS brute-force, wildcard-resolution filtering |
| naabu | `$DSH_HOME/redteam/toolkit/naabu/naabu` | v2.6.1 | High-speed port scanning (SYN needs root, otherwise `-scan-type c`) |
| httpx | `$DSH_HOME/redteam/toolkit/httpx/httpx` (wrapper `~/.local/bin/pd-httpx`) | v1.12.0 | HTTP liveness/title/tech stack/status code |
| katana | ❌ not installed (use skill `browser-automation` if crawling is needed) | — | Crawler for pages and endpoints |
| ksubdomain | `$DSH_HOME/redteam/toolkit/ksubdomain/ksubdomain` | v0.7 | Stateless subdomain brute-force (faster than dnsx brute-force) |
| OneForAll | `$DSH_HOME/redteam/toolkit/oneforall/OneForAll-0.4.5/` (source, needs `.venv`) | v0.4.5 | Subdomain collection everything-bundle (large wordlists, slow but thorough) |

> ⚠️ **`/usr/bin/httpx` is the Python httpx library's CLI, not ProjectDiscovery's** — you must use `pd-httpx` or the absolute path.

## Standard pipeline

```bash
mkdir -p runs
TK=$DSH_HOME/redteam/toolkit
D=example.com

# ① Subdomain enumeration (passive, multi-source)
$TK/subfinder/subfinder -d $D -all -silent -o runs/subfinder-$D.txt
# Supplement: stateless brute-force (when a wordlist is available)
# $TK/ksubdomain/ksubdomain -d $D -f /usr/share/seclists/Discovery/DNS/subdomains-top1million-20000.txt

# ② Wildcard-resolution filtering + resolve liveness (dnsx removes wildcard noise; this step is critical)
cat runs/subfinder-$D.txt | $TK/dnsx/dnsx -silent -a -resp -o runs/dnsx-$D.txt
awk '{print $1}' runs/dnsx-$D.txt | sort -u > runs/alive-domains-$D.txt

# ③ Port scanning (run top100 quickly first, then full-port scan the live hosts)
$TK/naabu/naabu -l runs/alive-domains-$D.txt -top-ports 100 -silent -o runs/naabu-$D.txt
# Full ports (slow; only after confirming it is in scope): -p - -rate 1000

# ④ HTTP liveness and fingerprinting (title/status code/tech stack/server)
$TK/httpx/httpx -l runs/alive-domains-$D.txt -ports 80,443,8080,8443,8000,8888,9000 \
  -title -status-code -tech-detect -web-server -follow-redirects -silent \
  -json -o runs/httpx-$D.jsonl

# ⑤ Consolidate into an asset inventory (the URL list feeds directory brute-force/vuln scanning)
python3 - <<'PY'
import json
out=set()
for line in open('runs/httpx-'+'$D'+'.jsonl'):
    try: j=json.loads(line)
    except: continue
    if j.get('url'): out.add(j['url'])
open('runs/alive-urls.txt','w').write('\n'.join(sorted(out)))
print('live URLs:', len(out))
PY
```

## Single-command quick reference (when you don't want to run the full pipeline)

```bash
# Subdomains only
$TK/subfinder/subfinder -d example.com -all -silent

# Live URLs only (domain list already available)
pd-httpx -l domains.txt -silent -o alive.txt

# Ports only (single IP, all ports)
nmap -sS -p- --min-rate 1000 -T4 1.2.3.4 -oX runs/nmap-1.2.3.4.xml   # skill active-scan
$TK/naabu/naabu -host 1.2.3.4 -p - -rate 1000 -silent
```

## Division of labor with other skills

| Scenario | Use which |
| --- | --- |
| Organization name/domain → internet asset surface (including unregistered and same-entity assets) | **`fofa-recon`** (mapping, finds the most) |
| Domain → subdomain → liveness → fingerprint | **this skill** (pipeline, standardized) |
| No contact with the target (purely passive) | `passive-recon` (crt.sh/dig/whois) |
| Large intranet segment mapping | `gogo-intranet` (**do not use this skill against an intranet**) |
| SPA/JS-rendered pages, endpoint inventory | `browser-automation` / `kimi-webbridge` |
| Live host ports/service versions | `active-scan` (nmap/masscan) |

**Recommended order**: `fofa-recon` rolls out the surface (get the organization's asset panorama) → this skill runs the pipeline per domain (get liveness and fingerprints) → `active-scan` pins down versions on key IPs.

## Discipline

1. **Only test targets within the authorized scope**: naabu full-port and ksubdomain brute-force are **active** actions; confirm they are in scope before running.
2. **Rate limiting**: start with `naabu -rate 1000`; `subfinder` with passive sources and without `-all` is quieter (and consumes less quota).
3. **Wildcard resolution**: `dnsx` filters it; if the results contain many random subdomains on the same IP, the target has wildcard resolution — switch to `-wd` or change the brute-force wordlist.
4. **API key (optional enhancement)**: `subfinder` can be configured at `~/.config/subfinder/provider-config.yaml` to add
   sources such as Shodan/Censys/VirusTotal (**requires the user to supply a key**, see skill `redteam-setup`); free sources work without a key.

## Output and persistence (mandatory)

1. **`redteam_asset_add` for each item**: `target` (domain/IP), `names` (domain), `ports` (with `url=host`, `title`, `product=server`),
   `provenance=passive` (subfinder/dnsx stage) or `active` (naabu/httpx active probing), `tool` (specific tool name).
2. **Auto-create C-segments by /24** (`redteam_asset_add` handles this automatically) → use `redteam_asset_link` to establish
   `resolves` (domain→IP) and `contains` (C-segment→IP) relations, forming a graph (skill `asset-correlation`).
3. `redteam_chain_add` for each stage: `stage_code=recon`, `tool` holds the actual command text, `result` holds a count summary
   (e.g. `subfinder hit 42 subdomains → dnsx 31 live → naabu 87 open ports → httpx 19 live sites`).
4. **Flag edge assets prominently**: test/staging environments (test/dev/uat/pre/staging), legacy systems, non-standard ports,
   and sites not under the registered entity but on the same C-segment/IP — write them into `note`; these are high-priority targets in the asset-triage phase.
5. When reporting conclusions to the commander, **give numbers**: subdomain count / live IP count / open port count / live site count / how many of them are high priority.
