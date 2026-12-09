/**
 * Skill fix text (zero dependencies, pure ESM)
 *
 * Purpose: for the console's "Skill library" tab —— every **unavailable** skill must be able to
 * tell the user directly "how to fix it", rather than only reporting "what is missing".
 * `skill-availability.js` decides (missing environment variable / missing tool / unfilled
 * placeholder / covered by a same-named skill); this file turns each class of decision into
 * actionable steps:
 *   · `TOOL_FIXES`   —— how to install each tool (kept in sync with `scripts/redteam-setup.sh`: whatever can be auto-installed points the user at that script)
 *   · `SKILL_FIXES`  —— extra fix steps per skill (FOFA_KEY, VPS address, browser extension…)
 *   · `toolNameOfPath` / `fixesForIssue` —— turn a decision like "some path does not exist" into concrete advice
 *
 * Text conventions: one sentence that makes "what this is / how to add it" clear, commands always
 * wrapped in backticks, no invented URLs or version numbers, and no markdown emphasis in the body
 * (the panel renders plain text). The advice `fixesForIssue()` produces per decision branch is
 * **single-line** (so it does not collapse when rendered as a list item); when it falls back to
 * `SKILL_FIXES` it may contain newlines —— skill text allows 1–3 lines.
 */

/** The repository's built-in one-shot fix entry point (tool downloads and the FOFA_KEY/VPS guidance all live in this one script). */
const SETUP = 'bash $DSH_HOME/redteam/setup.sh --yes'

/** Fallback advice for when it is entirely unknown what is missing. */
const GENERIC_FIX = 'Have the user run `' + SETUP + '` to fill in tools and configuration (idempotent, safe to run repeatedly; what is missing is downloaded, what is corrupt is deleted and re-downloaded). '
  + 'After changing `$DSH_HOME/.env`, `dsh web` must be restarted for it to take effect; if it still fails, reinstall the redteam plugin and run the check again.'

/** What the toolkit attachment actually ships. Do not write "if it is missing, unpack it from the attachment". */
const TOOLKIT_TARBALL = 'the release asset of upstream dsh-redteam-mode, `dsh-redteam-mode-<version>-toolkit.tar.gz` (right now it contains only a README, a few skill md files and redteam-setup.sh, none of the binaries or scripts below)'

/* ── Per-tool fix methods ─────────────────────────────────────────────────── */

const FRP_FIX = {
  what: 'frp intranet tunnelling: `frps` runs on the VPS as the server and `frpc` runs on the target as the client (two binaries from the same release package)',
  install: 'run `' + SETUP + '` once to unpack `frpc` + `frps` into `$DSH_HOME/redteam/toolkit/frp/`; '
    + 'where the script does not cover it, fetch `frp_<version>_linux_amd64.tar.gz` by hand from the GitHub releases of fatedier/frp, then after unpacking put `frpc`/`frps` in the same directory and `chmod +x` them',
}

const LIGOLO_FIX = {
  what: 'ligolo-ng TUN tunnel (the `proxy` server plus the `agent` target side), an alternative channel to chisel/frp that needs root to create the virtual NIC',
  install: 'run `' + SETUP + '` to install it to `$DSH_HOME/redteam/toolkit/ligolo/proxy` and `.../ligolo/agent`; '
    + 'or fetch `proxy_*_linux_amd64.tar.gz` / `agent_*_linux_amd64.tar.gz` from the GitHub releases of nicocha30/ligolo-ng, then after unpacking place them under `toolkit/ligolo/` with the names above and `chmod +x`',
}

export const TOOL_FIXES = {
  /* ── Binaries that setup.sh downloads into toolkit/ ── */
  fscan: {
    what: 'intranet all-in-one scanner (liveness/ports/service detection/28 classes of weak credentials/unauthorized access/high-risk vulnerabilities, v2.2.1)',
    install: 'run `' + SETUP + '` to add it at `$DSH_HOME/redteam/toolkit/fscan/fscan`; '
      + 'if only `fscan.zip` was downloaded, unpack the `fscan` binary by hand and `chmod +x`; if the script still cannot cover it, download the binary for the matching platform from the GitHub releases of shadow1ng/fscan (including `fscan_windows_x64.exe`, `fscan_linux_arm64`) into that directory',
  },
  gogo: {
    what: 'intranet mapping and fingerprinting engine (v2.15.0: active+passive fingerprints, key-information extraction, nuclei template POCs)',
    install: 'setup.sh only prints a hint for gogo and does not auto-download it (upstream asset names are not stable): run `' + SETUP + '` and read the hint, '
      + 'then fetch the binary per platform from the GitHub releases of chainreactors/gogo yourself, putting the main program at `$DSH_HOME/redteam/toolkit/gogo/gogo` and the Windows/arm64 variants (`gogo_windows_amd64.exe`, `gogo_linux_arm64`) in the same directory, with `chmod +x` on all of them',
  },
  suo5: {
    what: 'suo5: the core intranet-breakthrough tool that builds a SOCKS5 tunnel over a WebShell/HTTP (v2.2.0, static Go with no dependencies)',
    install: 'run `' + SETUP + '` to install it at `$DSH_HOME/redteam/toolkit/suo5/suo5-linux-amd64`; '
      + 'or fetch `suo5-linux-amd64` from the GitHub releases of zema1/suo5, put it at that path and `chmod +x`',
  },
  chisel: {
    what: 'chisel HTTP tunnel (server and client are the same binary, v1.12.0)',
    install: 'run `' + SETUP + '` to install it at `$DSH_HOME/redteam/toolkit/chisel/chisel`; '
      + 'or fetch `chisel_<version>_linux_amd64.gz` from the GitHub releases of jpillora/chisel, `gunzip` it and `chmod +x`',
  },
  frp: FRP_FIX,
  frpc: FRP_FIX,
  frps: FRP_FIX,
  subfinder: {
    what: 'passive subdomain enumeration (ProjectDiscovery, v2.16.0, multi-source aggregation)',
    install: 'run `' + SETUP + '` to install it at `$DSH_HOME/redteam/toolkit/subfinder/subfinder`; '
      + 'or fetch `subfinder_<version>_linux_amd64.zip` from the GitHub releases of projectdiscovery/subfinder, unpack it, put it there and `chmod +x`',
  },
  dnsx: {
    what: 'bulk DNS resolution/brute force/wildcard filtering (ProjectDiscovery, v1.3.1)',
    install: 'run `' + SETUP + '` to install it at `$DSH_HOME/redteam/toolkit/dnsx/dnsx`; '
      + 'or fetch `dnsx_<version>_linux_amd64.zip` from the GitHub releases of projectdiscovery/dnsx, unpack it, put it there and `chmod +x`',
  },
  naabu: {
    what: 'high-speed port scanning (ProjectDiscovery, v2.6.1; SYN needs root, non-root adds `-scan-type c`)',
    install: 'run `' + SETUP + '` to install it at `$DSH_HOME/redteam/toolkit/naabu/naabu`; '
      + 'or fetch `naabu_<version>_linux_amd64.zip` from the GitHub releases of projectdiscovery/naabu, unpack it, put it there and `chmod +x`',
  },
  httpx: {
    what: 'HTTP liveness/title/status-code/tech-stack probing (ProjectDiscovery edition, v1.12.0; `/usr/bin/httpx` is the CLI of the Python httpx library, not this)',
    install: 'run `' + SETUP + '` to install it at `$DSH_HOME/redteam/toolkit/httpx/httpx`; '
      + 'or fetch `httpx_<version>_linux_amd64.zip` from the GitHub releases of projectdiscovery/httpx, unpack it, put it there and `chmod +x`; '
      + 'on the command line call it through the wrapper script `pd-httpx` (see the `pd-httpx` entry)',
  },
  ksubdomain: {
    what: 'stateless subdomain brute force (knownsec ksubdomain v0.7, faster than dnsx brute force, needs root to send packets)',
    install: 'run `' + SETUP + '` to install it at `$DSH_HOME/redteam/toolkit/ksubdomain/ksubdomain`; '
      + 'or fetch the linux archive from the GitHub releases of knownsec/ksubdomain, unpack it, put it there and `chmod +x`',
  },
  ligolo: LIGOLO_FIX,
  'ligolo-proxy': LIGOLO_FIX,
  'ligolo-agent': LIGOLO_FIX,
  gowitness: {
    what: 'bulk web page screenshots as evidence (sensepost/gowitness)',
    install: 'run `' + SETUP + '` to install it at `$DSH_HOME/redteam/toolkit/gowitness/gowitness`; '
      + 'or fetch `gowitness-<version>-linux-amd64` from the GitHub releases of sensepost/gowitness, put it there and `chmod +x` —— '
      + 'note that the download must be complete (a truncated binary is present with correct permissions but produces zero output when run)',
  },
  oneforall: {
    what: 'OneForAll subdomain-collection suite (v0.4.5, source plus `.venv`, slow but thorough)',
    install: 'run `' + SETUP + '` to drop the source at `$DSH_HOME/redteam/toolkit/oneforall/OneForAll-0.4.5/` and set up the `.venv` dependencies; '
      + 'failing to install does not affect the main line —— substitute `subfinder` + `ksubdomain`',
  },
  vps: {
    what: 'VPS login method (`REDTEAM_VPS_HOST` / `REDTEAM_VPS_KEY`) and the relay script `vps.sh`: the landing side for reverse shells, payload delivery and tunnel egress',
    install: 'run `' + SETUP + '` and it will guide you through writing the VPS address and private-key path; put the private key at `$DSH_HOME/redteam/toolkit/vps/id_rsa` and `chmod 600` (verify connectivity with '
      + '`ssh -i $DSH_HOME/redteam/toolkit/vps/id_rsa -o BatchMode=yes <user>@<ip> \'echo ok\'`); '
      + 'the script `$DSH_HOME/redteam/toolkit/vps/vps.sh` is not in the toolkit attachment: write it yourself as an executable script following the subcommands of the `vps-reverse-shell` skill (at minimum `serve <port>` and `exec`) and `chmod +x`',
  },
  'nuclei-templates': {
    what: 'nuclei template library (13,000+ templates; both `nuclei -t` and `redteam_poc_search` rely on it)',
    install: 'run `' + SETUP + '` and it will install to `~/.local/nuclei-templates`; you can also run `nuclei -update-templates` on its own (no more than once a week); '
      + 'fewer than 1000 templates means the download was incomplete — run it again and confirm with `nuclei -tl` that the template library is intact',
  },

  /* ── Referenced by skills but not downloaded by setup.sh, and absent from the toolkit attachment ── */
  dirsearch: {
    what: 'directory/file brute force (Python, v0.5.0, complete wordlists, report-friendly, with a bundled runtime)',
    install: 'not on setup.sh\'s download list: fetch the source archive from the GitHub releases of maurosoria/dirsearch and put it at `$DSH_HOME/redteam/toolkit/dirsearch/` '
      + '(make sure `toolkit/dirsearch/dirsearch` is executable, `chmod +x`); `feroxbuster` / `ffuf` / `gobuster` can fill in temporarily',
  },
  behinder: {
    what: 'Behinder v4.1 client plus encrypted webshell templates (`toolkit/Behinder/server/*.jsp|php|aspx`, the mainstay of WebShell delivery)',
    install: 'setup.sh does not download it, ' + TOOLKIT_TARBALL + '. Get the client yourself from the Behinder release page and put it at `toolkit/Behinder/`; '
      + 'if you only need the shell templates, keeping the seven templates in `toolkit/Behinder/server/` in place is enough (you can generate one by swapping the key with `sed` even without a GUI); it needs `java -jar`, so Java must be present on this machine',
  },
  godzilla: {
    what: 'Godzilla v4.0.1 client (`godzilla.jar`, GUI-generated fully encrypted JSP/PHP/ASPX payloads)',
    install: 'setup.sh does not download it, ' + TOOLKIT_TARBALL + '. Get `godzilla.jar` yourself from the Godzilla release page and put it at `toolkit/Godzilla/`; '
      + 'launching needs Java (`apt install openjdk-17-jre`) and a graphical session (`DISPLAY=:10.0`)',
  },
  antsword: {
    what: 'AntSword (Loader plus source directory; on first launch you must pick the source directory `antSword-2.1.16`)',
    install: 'setup.sh does not download it, ' + TOOLKIT_TARBALL + '. Get the Loader and source directory from the official AntSword repository and put them at `toolkit/AntSword/` ('
      + '`toolkit/AntSword/AntSword-Loader-v4.0.3-linux-x64/AntSword` must be executable)',
  },
  netexec: {
    what: 'netexec (nxc) intranet lateral-movement/protocol enumeration tool (`toolkit/netexec/`; on Kali you can also `apt install netexec`)',
    install: '`apt install netexec`; the version in this machine\'s toolkit is at `$DSH_HOME/redteam/toolkit/netexec/`, '
      + 'and if it is missing unpack it from ' + TOOLKIT_TARBALL + ', or use `pipx install netexec` per the official documentation',
  },

  /* ── Local scripts/binaries mentioned by skills that setup.sh does not handle ── */
  'pd-httpx': {
    what: 'wrapper script for ProjectDiscovery httpx (`~/.local/bin/pd-httpx`) —— avoids the name collision with the Python httpx library CLI',
    install: 'first run `' + SETUP + '` to install `$DSH_HOME/redteam/toolkit/httpx/httpx`, then recreate the wrapper script and make it executable: '
      + '`printf \'#!/usr/bin/env bash\\nexec "\${DSH_HOME:-$HOME/.dsh}/redteam/toolkit/httpx/httpx" "$@"\\n\' > ~/.local/bin/pd-httpx && chmod +x ~/.local/bin/pd-httpx`',
  },
  'kimi-chrome': {
    what: 'launcher script that starts a browser "drivable by the Kimi WebBridge extension" (`~/.local/bin/kimi-chrome`)',
    install: 'install a browser first: `apt install google-chrome-stable` (or `apt install chromium`); then create `~/.local/bin/kimi-chrome`: '
      + 'by default `exec /usr/bin/google-chrome --no-first-run --no-default-browser-check "$@"`, and with `KIMI_BROWSER=chromium` use `/usr/bin/chromium` instead; '
      + 'at the top, also `systemctl start kimi-webbridge` as a fallback to bring the daemon up, and finally `chmod +x ~/.local/bin/kimi-chrome`',
  },
  'kimi-webbridge': {
    what: 'Kimi WebBridge local daemon (systemd service `kimi-webbridge`, listening on `127.0.0.1:10086`; the skill drives a real browser through it)',
    install: 'the daemon is at `~/.kimi-webbridge/bin/kimi-webbridge`, managed by `/etc/systemd/system/kimi-webbridge.service`: '
      + 'after reinstalling, `sudo systemctl enable --now kimi-webbridge`, then confirm `"running": true` with `~/.kimi-webbridge/bin/kimi-webbridge status`; '
      + 'the browser extension is installed automatically from the Chrome Web Store by enterprise policy (ID `fldmhceldgbpfpkbgopacenieobmligc`); on Chrome 137+ do not use unpacked loading',
  },
  chromium: {
    what: 'Chromium browser (the zero-dependency route for headless rendered-DOM capture / screenshots / PDF generation, `/usr/bin/chromium`)',
    install: '`apt install chromium` (you can also install `google-chrome-stable`); usage: `/usr/bin/chromium --headless=new --no-sandbox --dump-dom <url>`, '
      + 'add `--screenshot=runs/shot.png` for a screenshot',
  },
  'playwright-cli': {
    what: 'Playwright CLI (browser automation when clicking/waiting/multiple tabs are needed, `npx --yes @playwright/cli@latest`)',
    install: '`npx --yes @playwright/cli@latest`; if the browser is missing run `npx playwright install chromium`; '
      + 'always add `--browser chromium` when calling it (the default chrome channel reports `Chromium distribution \'chrome\' is not found`)',
  },

  /* ── System tools (setup.sh only checks them; use apt to fill the gaps) ── */
  nmap: {
    what: 'port/service/script scanning (bundled with Kali, the mainstay of active scanning)',
    install: '`apt install nmap`; SYN scanning (`-sS`) needs `sudo`; without the privilege use `-sT`',
  },
  masscan: {
    what: 'extremely high-speed port scanning (for sweeping large ranges; noisy)',
    install: '`apt install masscan`; sending packets needs root, so always bound `--rate` and the authorized scope first',
  },
  nuclei: {
    what: 'template-driven vulnerability scanning (the mainstay of Nday/1day detection; on this machine `/usr/bin/nuclei`)',
    install: '`apt install nuclei`; afterwards add the template library too: `nuclei -update-templates` (templates live in `~/.local/nuclei-templates`)',
  },
  sqlmap: {
    what: 'SQL injection detection and exploitation',
    install: '`apt install sqlmap`',
  },
  ffuf: {
    what: 'web fuzzing / directory brute force (fastest and most flexible; supports multiple wordlists, vhost and parameter fuzzing)',
    install: '`apt install ffuf`',
  },
  feroxbuster: {
    what: 'recursive directory brute force (Rust, follows directory levels automatically; first choice for directory brute force)',
    install: '`apt install feroxbuster`',
  },
  gobuster: {
    what: 'lightweight directory/DNS/vhost brute force (dir/dns/vhost modes)',
    install: '`apt install gobuster`',
  },
  hydra: {
    what: 'online weak-credential brute force (50+ protocols: SSH/FTP/RDP/SMB/MySQL/MSSQL/web forms)',
    install: '`apt install hydra`',
  },
  john: {
    what: 'John the Ripper offline hash cracking (CPU route, suited to small wordlists/rules)',
    install: '`apt install john`; if the wordlists are missing, first `apt install wordlists` then `gunzip /usr/share/wordlists/rockyou.txt.gz`',
  },
  hashcat: {
    what: 'hashcat offline hash/password cracking (GPU preferred; CPU is very slow)',
    install: '`apt install hashcat`; first `hashcat --identify hashes.txt` to confirm the mode number (such as NTLM `-m 1000`, Kerberoast `-m 13100`)',
  },
  wpscan: {
    what: 'WordPress vulnerability and user enumeration scanning',
    install: '`apt install wpscan`; when the vulnerability database is needed, follow the prompt with `wpscan --update`',
  },
  nikto: {
    what: 'web server configuration and known-issue scanning',
    install: '`apt install nikto`',
  },
  whatweb: {
    what: 'web fingerprinting (CMS/framework/middleware/version)',
    install: '`apt install whatweb`',
  },
  amass: {
    what: 'subdomain enumeration and asset mapping (OWASP Amass)',
    install: '`apt install amass`; passive mode `amass enum -passive -d <domain>`',
  },
  theharvester: {
    what: 'public-source email/subdomain/host collection (theHarvester)',
    install: '`apt install theharvester`',
  },
  msfconsole: {
    what: 'Metasploit Framework (`exploit/multi/handler` to receive reverse shells, `web_delivery` to deliver payloads)',
    install: '`apt install metasploit-framework` (provides `msfconsole`); run `msfdb init` first time round',
  },
  searchsploit: {
    what: 'local Exploit-DB lookup (find public POCs by component/version)',
    install: '`apt install exploitdb` (provides `searchsploit`); update the database with `searchsploit -u`',
  },
  proxychains4: {
    what: 'proxy the TCP traffic of a single command into the intranet (used together with a socks5 tunnel)',
    install: '`apt install proxychains4`; only point `-f` at a temporary config under `runs/` (such as `proxychains4 -f runs/proxychains-1080.conf ...`), do not modify `/etc/proxychains4.conf`',
  },
  socat: {
    what: 'full-TTY reverse shell listener / port forwarding (steadier than nc, and you get a PTY)',
    install: '`apt install socat`',
  },
  nc: {
    what: 'netcat: reverse shell listening and connectivity testing (`nc -lvnp <port>`)',
    install: '`apt install netcat-traditional` (provides `nc`; `netcat-openbsd` on Debian derivatives also works)',
  },
  tmux: {
    what: 'session persistence: listeners and tunnels must run inside tmux, otherwise they are lost the moment SSH drops',
    install: '`apt install tmux`; usage: `tmux new -s handler`, `tmux a -t handler`',
  },
  impacket: {
    what: 'Impacket protocol suite (PtH/PsExec/WMI/DCOM/Kerberos/credential dumping; Kali ships 61 `impacket-*` commands)',
    install: '`apt install python3-impacket`; common commands `impacket-wmiexec` / `impacket-psexec` / `impacket-secretsdump` / `impacket-GetNPUsers`',
  },
  enum4linux: {
    what: 'SMB/domain environment information enumeration (users, shares, groups, password policy)',
    install: '`apt install enum4linux` (newer versions also have `enum4linux-ng`)',
  },
  'redis-cli': {
    what: 'Redis client (read-only probing of an unauthenticated Redis and webshell writing)',
    install: '`apt install redis-tools` (provides `redis-cli`)',
  },
  mysql: {
    what: 'MySQL/MariaDB client (connecting to and dumping from an unauthenticated/weak-credential MySQL)',
    install: '`apt install default-mysql-client` (on Kali it is `mariadb-client`)',
  },
}

/* ── Per-skill fix methods ────────────────────────────────────────────────── */

export const SKILL_FIXES = {
  'active-scan': 'install scanners: `apt install nmap masscan`; if `toolkit/naabu/naabu` is missing run `' + SETUP + '`. '
    + 'As non-root add `-scan-type c` for naabu; SYN scanning with nmap/masscan requires `sudo`; confirm the target is inside the authorized scope before scanning.',

  'asset-correlation': 'a pure store/correlation skill that depends on no external tool and reads no environment variable; unavailability is normally a missing skill file or an old plugin version —— '
    + 'reinstall the redteam plugin and restart `dsh web`, then confirm the `redteam_asset_link` tool is available.',

  'browser-automation': 'install a browser: `apt install chromium` (or `google-chrome-stable`); for the playwright route also `npx playwright install chromium`.'
    + 'Always add `--browser chromium` when calling (the default chrome channel reports `Chromium distribution \'chrome\' is not found`).',

  'chisel-tunnel': 'add the binary `toolkit/chisel/chisel`: run `' + SETUP + '`.\n'
    + 'Both tunnel ends need the VPS: confirm `$DSH_HOME/.env` has `REDTEAM_VPS_HOST` / `REDTEAM_VPS_USER` / `REDTEAM_VPS_KEY`, '
    + 'and `set -a; . "$DSH_HOME/.env"; set +a` before the command; after editing `.env` you must restart `dsh web`, and remember to open the tunnel port in the security group.',

  'cn-proxy-pool': 'depends only on `curl` / `python3` (`apt install curl` if missing); unavailability is usually a missing skill file —— reinstall the plugin and restart `dsh web`. '
    + 'Specify the proxy on a single command only, with `-proxy` / `-x` / `--proxy`; do not touch the machine\'s system proxy or `/etc/proxychains4.conf`.',

  'credential-attack': '`apt install hydra hashcat john`; for wordlists, `sudo apt install wordlists` then `gunzip /usr/share/wordlists/rockyou.txt.gz`. '
    + 'Without a GPU on this machine `hashcat` is very slow, so prefer a small wordlist plus rules (`-r /usr/share/hashcat/rules/best64.rule`).',

  'dir-bruteforce': '`apt install feroxbuster ffuf gobuster`; `toolkit/dirsearch/dirsearch` is not on setup.sh\'s download list —— '
    + 'fetch the source from the GitHub releases of maurosoria/dirsearch into `$DSH_HOME/redteam/toolkit/dirsearch/` and make sure it is executable.',

  'fofa-recon': 'configure `FOFA_KEY`: log in at <https://fofa.info> → personal center → API Key.\n'
    + 'Write it into `$DSH_HOME/.env` (`FOFA_KEY=yourkey`, `chmod 600`) or `export FOFA_KEY=…` temporarily, then restart `dsh web` for it to take effect in this process; '
    + 'self-test with `curl -s "https://fofa.info/api/v1/info/my?key=$FOFA_KEY"`, which should return `"error":false`.\n'
    + 'The user can also run `' + SETUP + '` (the script writes it in and verifies it on the spot).',

  'frp-tunnel': 'add `toolkit/frp/frps`, `toolkit/frp/frpc`: run `' + SETUP + '` (unpacks both binaries in one go).\n'
    + 'The VPS side needs `REDTEAM_VPS_HOST` / `REDTEAM_VPS_KEY` (`$DSH_HOME/.env`); `set -a; . "$DSH_HOME/.env"; set +a` before the command; '
    + 'restart `dsh web` after editing, and open the frps listening port in the cloud security group.',

  'fscan-intranet': 'add `toolkit/fscan/fscan`: run `' + SETUP + '`; if only `fscan.zip` was downloaded, unpack `fscan` by hand and `chmod +x`.\n'
    + 'The `<你的VPS_IP>` in the skill body is a placeholder: write `REDTEAM_VPS_HOST=<real IP>` in `$DSH_HOME/.env` and restart `dsh web`, '
    + 'or edit `$DSH_HOME/skills/fscan-intranet.md` directly and replace `<你的VPS_IP>` with the real address (payload service: run `vps.sh serve 9100` on the VPS).',

  'gogo-intranet': '`gogo` is not auto-downloaded by setup.sh: fetch the platform binary from the GitHub releases of chainreactors/gogo, '
    + 'put it at `$DSH_HOME/redteam/toolkit/gogo/gogo` (Windows/arm64 variants go in the same directory) and `chmod +x`.\n'
    + 'Fill the `<你的VPS_IP>` placeholder the way `fscan-intranet` describes: write `REDTEAM_VPS_HOST` in `.env` then restart `dsh web`, '
    + 'or edit `$DSH_HOME/skills/gogo-intranet.md` directly and replace the placeholder.',

  'kimi-webbridge': 'two things, the browser extension and the launcher: the extension is installed automatically from the Chrome Web Store by enterprise policy (ID `fldmhceldgbpfpkbgopacenieobmligc`), '
    + 'and on Chrome 137+ do not use `--load-extension`; without Chrome/Chromium, `apt install chromium` or install `google-chrome-stable` first.\n'
    + 'Create the launcher `~/.local/bin/kimi-chrome` (starts `/usr/bin/google-chrome` by default; `KIMI_BROWSER=chromium` switches to Chromium) and `chmod +x`; '
    + 'bring the daemon up with `sudo systemctl enable --now kimi-webbridge`.\n'
    + 'When `extension_connected` is `false` in `curl -s http://127.0.0.1:10086/status`, open the browser first (`kimi-chrome`) and check again.',

  'lateral-movement': '`apt install python3-impacket enum4linux smbclient` (Kali ships 61 `/usr/bin/impacket-*`); for offline cracking `apt install hashcat`. '
    + 'Every command aimed at an intranet target must go through the tunnel: `proxychains4 -f runs/proxychains-<port>.conf ...`; do not modify the system `proxychains` config.',

  'nuclei-scan': '`apt install nuclei`; if the template library `~/.local/nuclei-templates` is missing run `nuclei -update-templates` (running `' + SETUP + '` installs it too). '
    + 'After updating, confirm with `nuclei -tl` that the library is intact; fewer than 1000 templates means the download was incomplete.',

  'passive-recon': 'depends only on `curl` / `dig` / `jq`: `apt install curl dnsutils jq`; this skill needs no API key. '
    + 'Unavailability is usually a missing skill file or an old plugin version —— reinstall the plugin and restart `dsh web`.',

  'recon-pipeline': 'fill in the whole toolkit at once: run `' + SETUP + '` (subfinder / dnsx / naabu / httpx / ksubdomain are all in it).\n'
    + '`~/.local/bin/pd-httpx` is a wrapper script pointing at `toolkit/httpx/httpx`; if it is missing, rebuild it per `TOOL_FIXES["pd-httpx"]`; '
    + 'failing to install OneForAll does not affect the main line — substitute subfinder + ksubdomain.',

  'redteam-setup': 'the environment script is at `$DSH_HOME/redteam/setup.sh`; if that file is absent this is the npm edition, so download '
    + '`dsh-redteam-mode-<version>-toolkit.tar.gz` from the project GitHub Release and have the user follow the README steps inside after unpacking.\n'
    + 'After configuring `FOFA_KEY` and the VPS, restart `dsh web` and write the completion marker: `mkdir -p "$DSH_HOME/redteam" && date -Is > "$DSH_HOME/redteam/.setup-complete"`; finally run `redteam_preflight` once more to re-check.',

  'shell-handler': 'listening tools on this machine: `apt install netcat-traditional socat tmux` (for the MSF route also `apt install metasploit-framework`).\n'
    + 'VPS variables are read from `$DSH_HOME/.env`: `set -a; . "$DSH_HOME/.env"; set +a` before the command; if `REDTEAM_VPS_HOST` is missing run `' + SETUP + '` to fill it in, '
    + 'and after editing `.env` you must restart `dsh web`. Always put listeners inside tmux so an SSH drop does not take the session with it.',

  'suo5-tunnel': 'add `toolkit/suo5/suo5-linux-amd64`: run `' + SETUP + '` (or fetch the same-named binary from the GitHub releases of zema1/suo5) and `chmod +x`.\n'
    + 'The tunnel egress/relay depends on the VPS: configure `REDTEAM_VPS_HOST` / `REDTEAM_VPS_KEY` in `$DSH_HOME/.env` then restart `dsh web`; '
    + 'the WebShell at the tunnel entry must be a Behinder/Godzilla shell (see the `webshell-toolkit` skill), otherwise the user cannot reuse it.',

  'unauth-exploit': 'install clients: `apt install redis-tools default-mysql-client python3-impacket` (use `impacket-mssqlclient` for MSSQL).\n'
    + 'Intranet targets need a tunnel: `apt install proxychains4` then use `-f runs/proxychains-<port>.conf`, or set up socks5 first per the `suo5-tunnel` skill; '
    + 'steps that depend on the VPS are judged unavailable when `REDTEAM_VPS_HOST` is unset.',

  'vps-reverse-shell': 'fill in the VPS: run `' + SETUP + '` to guide writing `REDTEAM_VPS_HOST` (`user@host`) and `REDTEAM_VPS_KEY` (private-key path, default `$DSH_HOME/redteam/toolkit/vps/id_rsa`).\n'
    + 'You can also write `$DSH_HOME/.env` by hand then restart `dsh web`, or edit `$DSH_HOME/skills/vps-reverse-shell.md` directly and replace `<你的VPS_IP>` / `<VPS 主机名>` with the real address.\n'
    + 'The private key must be `chmod 600`; verify connectivity with `ssh -i $DSH_HOME/redteam/toolkit/vps/id_rsa -o BatchMode=yes <user>@<ip> \'echo ok\'`; open ports 22 and 9000-9999 in the security group.',

  'web-fingerprint': 'if `~/.local/bin/pd-httpx` is missing rebuild it per `TOOL_FIXES["pd-httpx"]` (it execs `toolkit/httpx/httpx`); '
    + 'if `nuclei` is missing, `apt install nuclei`, and fill the tech-detection template library with `nuclei -update-templates`.',

  'webshell-toolkit': '`toolkit/Behinder`, `toolkit/Godzilla` and `toolkit/AntSword` are not in setup.sh and not in ' + TOOLKIT_TARBALL + ': '
    + 'get them yourself from their respective release pages and put them in the corresponding directories.\n'
    + 'The GUIs need Java and a graphical session: confirm with `java -version` (`apt install openjdk-17-jre` if missing) and `DISPLAY=:10.0`; '
    + 'without a GUI, generate a Behinder shell directly by swapping the key with `sed` (templates live in `toolkit/Behinder/server/`).',
}

/* ── Internal helpers ─────────────────────────────────────────────────────── */

/** Common extensions (`fscan_windows_x64.exe`, `vps.sh`, `godzilla.jar` …). */
const EXT_RE = /\.(exe|zip|tar\.gz|tgz|gz|bz2|xz|jar|sh|py|bin|txt|md|json)$/i
/** Platform suffixes (`_windows_x64`, `-linux-amd64`, `_darwin_arm64` …). */
const PLATFORM_RE = /[-_](windows|win32|win64|win|linux|darwin|macos|osx|freebsd)[-_][a-z0-9_.]+$/
/** Architecture suffixes (bare `_amd64` / `-arm64`). */
const ARCH_RE = /[-_](amd64|x86_64|x64|arm64|aarch64|arm|386|i386|i686|mips[a-z0-9]*)$/

/**
 * Clean a binary/directory name down to a tool name: strip the extension, strip platform and
 * architecture suffixes, lower-case it.
 * If nothing ASCII-alphabetic is left (a purely non-ASCII file name, or pure symbols) return null —— that
 * is not a tool name.
 */
function cleanToolName(raw) {
  let out = String(raw == null ? '' : raw).trim()
  if (out === '') return null
  out = out.replace(EXT_RE, '')
  let prev = ''
  while (out !== '' && out !== prev) {
    prev = out
    out = out.replace(PLATFORM_RE, '').replace(ARCH_RE, '')
  }
  out = out.toLowerCase()
  return /[a-z]/.test(out) ? out : null
}

/**
 * Extract a tool name from a path (returns `null` when nothing can be extracted).
 *   · `…/redteam/toolkit/<tool>/…` → the first directory segment after `toolkit/` (`suo5-linux-amd64` → `suo5`)
 *   · `~/.local/bin/xxx`, `/usr/bin/xxx`, `~/.local/xxx` → the file name
 *   · A bare name (`fscan_windows_x64.exe`, `gogo_linux_arm64`) → the name after stripping platform suffixes
 *   · Other paths (`/usr/share/wordlists/rockyou.txt`, `skills/x.md`) → `null`
 */
export function toolNameOfPath(p) {
  if (typeof p !== 'string') return null
  const s = p.trim()
    .replace(/^["'`]+|["'`]+$/g, '')
    .replace(/[，。；、：,;:)\]}>）】]+$/, '')
    .replace(/\\/g, '/')
  if (s === '') return null
  let candidate = null
  const at = s.lastIndexOf('toolkit/')
  if (at !== -1) {
    candidate = s.slice(at + 'toolkit/'.length).split('/').filter((seg) => seg !== '')[0] || null
  } else if (/\/bin\//.test(s) || /(^|\/)\.local\//.test(s)) {
    const segs = s.split('/').filter((seg) => seg !== '')
    candidate = segs.length > 0 ? segs[segs.length - 1] : null
  } else if (!s.includes('/')) {
    candidate = s
  }
  return candidate === null ? null : cleanToolName(candidate)
}

/** Alias normalization: commands like `impacket-wmiexec` fold onto the `impacket` fix entry. */
function canonicalTool(name) {
  const n = String(name || '')
  if (n.startsWith('impacket-')) return 'impacket'
  if (n.startsWith('enum4linux-')) return 'enum4linux'
  return n
}

/** How to obtain each environment variable (where unsure, do not invent one — just have the user fill in the value). */
const ENV_HINTS = {
  FOFA_KEY: 'get it by logging in at <https://fofa.info> → personal center → API Key; the self-test `curl -s "https://fofa.info/api/v1/info/my?key=$FOFA_KEY"` returning `"error":false` means it is valid',
  REDTEAM_VPS_HOST: 'fill in the VPS login address `user@host` (for example `export REDTEAM_VPS_HOST=ubuntu@203.0.113.10`)',
  REDTEAM_VPS_USER: 'fill in the VPS login user (defaults to `ubuntu`)',
  REDTEAM_VPS_KEY: 'fill in the VPS private-key path (defaults to `$DSH_HOME/redteam/toolkit/vps/id_rsa`, permissions must be `chmod 600`)',
}

function asArray(v) {
  if (Array.isArray(v)) return v.filter((x) => typeof x === 'string' && x.trim() !== '')
  if (typeof v === 'string' && v.trim() !== '') return [v]
  return []
}

/**
 * Produce one fix suggestion from a decision made by `skill-availability.js`.
 *
 * @param issue - `{ kind, skill, paths?, env?, placeholder? }`,
 *   `kind` ∈ `'file-missing' | 'content-missing' | 'env-missing' | 'path-missing' | 'placeholder' | 'shadowed'`.
 *   Also accepts the extra fields beyond `problems` returned by `checkSkill()`; field types are loose (string or array both fine).
 * @returns One suggestion (no newline; commands all inside backticks). When unsure it falls back to `SKILL_FIXES[skill]`, then to the generic advice.
 */
export function fixesForIssue(issue) {
  const it = issue && typeof issue === 'object' ? issue : {}
  const kind = typeof it.kind === 'string' ? it.kind : ''
  const skill = typeof it.skill === 'string' ? it.skill : ''
  const skillName = skill === '' ? '<skill name>' : skill
  const skillHint = skill !== '' && Object.prototype.hasOwnProperty.call(SKILL_FIXES, skill) ? SKILL_FIXES[skill] : ''
  const parts = []

  if (kind === 'path-missing') {
    const tools = []
    const seen = new Set()
    for (const p of asArray(it.paths)) {
      const name = toolNameOfPath(p)
      if (name === null) continue
      const canon = canonicalTool(name)
      if (seen.has(canon)) continue          // list each tool only once
      seen.add(canon)
      tools.push({ name, canon, path: p })
    }
    if (tools.length > 0) {
      const items = tools.map(({ name, canon, path }) => {
        const fix = Object.prototype.hasOwnProperty.call(TOOL_FIXES, canon) ? TOOL_FIXES[canon] : null
        if (fix === null) {
          return '`' + name + '` (' + path + '): this machine does not have this tool; run `' + SETUP + '` to add it; '
            + 'if still missing, fetch the matching-platform binary from the tool\'s official release page, put it at this path and `chmod +x`'
        }
        return '`' + name + '` (' + path + '): ' + fix.what + '. Fix: ' + fix.install
      })
      parts.push('missing ' + tools.length + ' tools; fix them one by one: ' + items.join('; '))
      parts.push('If unsure, first run `' + SETUP + '` for everything (idempotent: what is missing is downloaded, what is corrupt is deleted and re-downloaded), then check again.')
    }
  } else if (kind === 'env-missing') {
    const names = asArray(it.env)
    if (names.length > 0) {
      const items = names.map((n) => {
        const hint = Object.prototype.hasOwnProperty.call(ENV_HINTS, n) ? ENV_HINTS[n] : 'you must supply the value yourself'
        return '`' + n + '`: `export ' + n + '=<value>` (' + hint + ')'
      })
      parts.push('Missing environment variables: ' + items.join('; ') + '.')
      parts.push('To persist: write them into `$DSH_HOME/.env` (one `NAME=value` per line, `chmod 600` recommended); after editing you must restart `dsh web` for the current process to read them; '
        + 'or have the user run `' + SETUP + '` (the script guides and verifies `FOFA_KEY` and the VPS-related variables on the spot).')
    }
  } else if (kind === 'placeholder') {
    const ph = typeof it.placeholder === 'string' && it.placeholder.trim() !== '' ? it.placeholder.trim() : 'external infrastructure address'
    parts.push('`' + ph + '` in the skill body is still a placeholder (meaning this environment has no VPS configured yet).')
    parts.push('How to fill it: run `' + SETUP + '` to guide writing `REDTEAM_VPS_HOST` (`user@host`) and `REDTEAM_VPS_KEY` (private-key path, default `$DSH_HOME/redteam/toolkit/vps/id_rsa`); '
      + 'you can also write `$DSH_HOME/.env` by hand then restart `dsh web`, or edit `$DSH_HOME/skills/' + skillName + '.md` directly and replace the placeholder with the real address (remember `chmod 600` on the private key).')
  } else if (kind === 'shadowed') {
    parts.push('The skill is covered by a same-named version: there is another skill of the same name in another skill root for `' + skillName + '` (with a more complete configuration), '
      + 'but per the current skill-root order the incomplete one ranked ahead is what loads.')
    parts.push('Fix: move the configured skill root to the front of the skill-root order (adjust the order in the plugin/skill directory settings), restart `dsh web` and check again; '
      + 'if you do not need the other copy, delete it or rename it so it cannot cover this one again.')
  } else if (kind === 'file-stale') {
    parts.push('The file path recorded for the skill does not exist on this machine (the skill body still loads, so calls are unaffected): such a path is an absolute path resolved on some machine last time, and it necessarily points nowhere on a different machine.')
    parts.push('Fix: restart `dsh web` once (plugin startup syncs the bundled skills to this machine\'s `$DSH_HOME/redteam/skills`); '
      + 'if this machine\'s `DSH_HOME` differs from the directory the host actually uses (changed disks / installed in a non-default location), point `DSH_HOME` at the one the host really uses and restart.')
  } else if (kind === 'file-missing') {
    parts.push('The skill file does not exist: reinstall the redteam plugin (or mount the skills directory back onto the skill root) to restore the skill files, then restart `dsh web` and check again.')
    parts.push('If it is a skill you placed yourself, confirm the file is under the skill root and the file name matches the skill name (`<skill name>.md`).')
  } else if (kind === 'content-missing') {
    parts.push('The skill body is unreadable (metadata only, so availability cannot be judged): reinstall the redteam plugin to restore the skill files; '
      + 'if it is a remote skill source, confirm the source is reachable, fetch it again and restart `dsh web`.')
    parts.push('To check quickly whether it works right now, just have the agent load `' + skillName + '` once for real with the `skill` tool.')
  }

  if (parts.length === 0) parts.push(skillHint !== '' ? skillHint : GENERIC_FIX)
  return parts.join(' ')
}
