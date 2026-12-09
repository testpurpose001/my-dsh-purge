---
name: dir-bruteforce
description: Directory and file brute-force: admin entrances, backup files, configuration leaks, source and repository exposure (ffuf/feroxbuster/dirsearch/gobuster)
whenToUse: Web liveness is confirmed but the fingerprint gives no direct Nday lead; you need to find hidden paths such as admin entrances, backups, configs, source, upload points
role: vuln-scan
enabled: true
---

# Directory and file brute-force (the main workhorse for finding entrances)

**In real operations most entrances are not breached via CVEs — they are found by directory brute-force**: admin panels `/admin`, backups `www.zip`, configs `.env`,
source `.git/`, API docs `swagger-ui.html`, upload points, debug pages, actuator/druid consoles.
This skill covers the four tools already in place locally — **do not use only one of them**; their wordlists and decision logic differ and complement each other.

## Local tools

| Tool | Path | Version | Characteristics |
| --- | --- | --- | --- |
| **feroxbuster** | `/usr/bin/feroxbuster` | 2.13.1 | Rust; strongest recursive brute-force, follows directory depth automatically, **first choice** |
| **ffuf** | `/usr/bin/ffuf` | 2.1.0-dev | Fastest, most flexible; supports multiple wordlists/vhost/parameter fuzz |
| **dirsearch** | `$DSH_HOME/redteam/toolkit/dirsearch/dirsearch` | v0.5.0 | Python. `setup.sh` does not download it; you must place it at that path yourself |
| **gobuster** | `/usr/bin/gobuster` | — | Lightweight and stable; three modes: dir/dns/vhost |

## 1. feroxbuster (first choice: recursion + automatic filtering)

```bash
feroxbuster -u https://target.example.com \
  -w /usr/share/seclists/Discovery/Web-Content/raft-large-directories.txt \
  -x php,asp,aspx,jsp,html,js,zip,tar.gz,bak,sql,txt,xml,json,config \
  -d 3 -t 30 --rate-limit 80 --timeout 10 \
  --filter-status 404 --filter-size 0 \
  -o runs/ferox-target.txt --json -o runs/ferox-target.json
```

Key points: do not set `-d 3` (recursion depth) too high; let `--rate-limit` give the server room to breathe; the `-x` extension list must include **backup and config types**.

## 2. ffuf (fastest; multiple wordlists / vhost / parameters)

```bash
# Directories and files (two rounds: directories first, then append extensions to the directories that hit)
ffuf -u https://target/FUZZ -w /usr/share/seclists/Discovery/Web-Content/raft-medium-directories.txt \
  -mc 200,204,301,302,307,401,403,500 -fc 404 -t 40 -rate 80 -timeout 10 \
  -o runs/ffuf-dir.json -of json

# Sensitive files (backups/configs/source/keys)
ffuf -u https://target/FUZZ -w /usr/share/seclists/Discovery/Web-Content/quickhits.txt \
  -mc all -fc 404 -t 40 -o runs/ffuf-quick.json -of json

# vhost virtual-host discovery (multiple sites on one IP; edge assets often turn up here)
ffuf -u https://target/ -H "Host: FUZZ.example.com" \
  -w /usr/share/seclists/Discovery/DNS/subdomains-top1million-20000.txt \
  -fs 0 -mc all -t 50 -o runs/ffuf-vhost.json -of json
```

## 3. dirsearch (comprehensive wordlists; good for filling gaps)

```bash
$DSH_HOME/redteam/toolkit/dirsearch/dirsearch \
  -u https://target.example.com -e php,asp,aspx,jsp,zip,bak,txt,sql,json \
  --random-agent -t 30 --delay 0.1 --exclude-status 404 \
  -r -R 3 --format json -o runs/dirsearch-target.json
```

## 4. gobuster (lightweight fallback)

```bash
gobuster dir -u https://target -w /usr/share/seclists/Discovery/Web-Content/common.txt \
  -x php,asp,aspx,jsp,zip,bak -t 30 -k -o runs/gobuster-target.txt
```

## Wordlists (already on this machine; prefer these)

| Purpose | Path |
| --- | --- |
| Large directory wordlist | `/usr/share/seclists/Discovery/Web-Content/raft-large-directories.txt` |
| Medium directory wordlist | `/usr/share/seclists/Discovery/Web-Content/raft-medium-directories.txt` |
| Common files | `/usr/share/seclists/Discovery/Web-Content/common.txt` |
| Sensitive files (quickhits) | `/usr/share/seclists/Discovery/Web-Content/quickhits.txt` |
| Subdomains (for vhost) | `/usr/share/seclists/Discovery/DNS/subdomains-top1million-20000.txt` |

Wordlist directories: `/usr/share/seclists`, `/usr/share/wordlists`. **When wordlists are missing**, build a small custom wordlist from the
organization words already collected in `redteam_credential_list` (brand names, pinyin abbreviations) — a targeted wordlist often hits more than a generic large one.

## Key targets (once found, follow all the way through)

| Hit | Next step |
| --- | --- |
| `/admin`, `/manage`, `/login`, admin paths | Hand to the account-privilege route: default/weak credentials (skill `credential-attack`) |
| `.git/`, `.svn/`, `.env`, `config.php.bak`, `www.zip`, `web.rar` | **Source and config leak**: pull it down, look for database connection strings, keys, hardcoded accounts → `redteam_credential_add` |
| `swagger-ui.html`, `/v2/api-docs`, `/openapi.json` | Extract the full endpoint inventory → unauthorized-access and IDOR probing (skill `unauth-exploit`) |
| `actuator`, `druid`, `/console`, `/jmx` | Unauthorized consoles, often a straight path to RCE or the database |
| Upload points, imports, backup restore, template/report design | Hand to the exploitation role to chain into getshell |
| `.ssh/`, `id_rsa`, `*.pem`, `*.jks` | Private key leak → try logging in directly (`ssh -i`) |

## Noise reduction and self-preservation

1. **Soft 404s must be filtered first**: request a random nonexistent path, observe the returned status code and response length, and use that for `--filter-size` / `-fs`.
2. **Rate limiting**: start with `-rate 80` / `--delay 0.1` / `-t 30`; when a WAF blocks you (lots of 403/429) drop to 5–10 req/s first.
3. **Do not touch dangerous paths**: do not brute-force state-changing paths such as `/logout`, `/reboot`, `/shutdown`, `/delete*`, `/reset*`;
   exclude them when they appear in the wordlist (they cause business outages and the exercise scoring does not credit them).
4. **Abandon the asset after >3 bans** (`redteam_asset_test` status=abandoned + blocked=true) and move to the next one.
5. **Intranet targets go through the tunnel**: feroxbuster `--proxy socks5://127.0.0.1:1080`, ffuf `-x socks5://127.0.0.1:1080`
   (skill `suo5-tunnel`).

## Output and persistence (mandatory)

1. **A hidden path by itself is not a scoring item**, but **every path that yields something must be persisted**:
   - found admin panel/upload point/API docs → record it in the asset's `redteam_asset_test` `surface` (append-style) and hand it to the next vulnerability-discovery/exploitation action;
   - leaked source/config/key/credential → `redteam_credential_add` (`source=配置泄露` = configuration leak, `tool` holds the path and command, plaintext in `secret_value`);
   - unauthorized-accessible endpoints/consoles → `redteam_vuln_add` directly (with `evidence` output) + `redteam_http_evidence_add`.
2. `redteam_chain_add` for each key action: `stage_code=internet` (or `internal`),
   `tool` holds the actual command text (e.g. `feroxbuster -u https://target -w raft-large-directories.txt -x php,zip,bak -d 3 --rate-limit 80`),
   `result` holds the hit summary (e.g. `hit /admin/, /backup/www.zip, /.env`).
3. Right after finishing, write `status`/`test`/`surface` back via `redteam_asset_test` — without writing the status, the next person will certainly re-scan.
4. Wordlists and result files always go into `runs/` (the report must be reproducible).
