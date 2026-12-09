---
name: active-scan
description: Active port and service scanning (nmap/masscan), strictly within the authorized scope
whenToUse: When asset liveness and open ports need confirming
role: recon
enabled: true
---

## Pre-checks
1. Confirm the target CIDR is within the authorized scope.
2. Confirm the current time window permits active scanning.

## Commands
- Fast liveness: `nmap -sn <cidr>`
- All ports (rate-limited): `nmap -sS -p- --min-rate 1000 -T4 <target> -oX runs/nmap-full.xml`
- Service versions: `nmap -sV -sC -p <ports> <target> -oX runs/nmap-svc.xml`

## Tools already prepared locally (absolute paths, prefer them, do not hand-roll)
| Purpose | Command |
| --- | --- |
| Port scanning | `nmap` / `masscan` / `~/.dsh/redteam/toolkit/naabu/naabu` (SYN needs root, otherwise add `-scan-type c`) |
| Intranet comprehensive scan | `~/.dsh/redteam/toolkit/fscan/fscan` (skill fscan-intranet) |
| Intranet mapping/fingerprinting | `~/.dsh/redteam/toolkit/gogo/gogo` (skill gogo-intranet) |
| HTTP probing (ProjectDiscovery) | `~/.local/bin/pd-httpx` (**note: `/usr/bin/httpx` is the Python httpx library's CLI, not this one**) |
| Subdomains/resolution | `~/.dsh/redteam/toolkit/subfinder/subfinder`, `~/.dsh/redteam/toolkit/dnsx/dnsx` |
| POC scanning | `nuclei` (templates already in `~/.local/nuclei-templates`) |
| Directory brute-force | `ffuf`, `~/.dsh/redteam/toolkit/dirsearch/dirsearch` |
| Tunnels | `~/.dsh/redteam/toolkit/suo5/suo5-linux-amd64`, `toolkit/chisel/chisel`, `toolkit/frp/{frpc,frps}` |
| Full inventory | `~/.dsh/redteam/toolkit/清单.md` (= inventory.md), `技能工具清单.md` (= skill-tool inventory.md) |

`setup.sh` does not download dirsearch. `清单.md` (inventory.md) is a description file; its absence does not mean the scanner is not installed. Windows and ARM builds are not in the install script either.

## Persistence requirements
provenance = `active`, tool = `nmap`/`masscan`, record scan_run.
