---
name: browser-automation
description: Drive Chrome/Chromium dependency-free to scrape JS-rendered pages, take screenshots, execute JS, and harvest endpoint inventories (headless fallback + playwright-cli)
whenToUse: When you need to render an SPA / get JS-generated content / capture screenshots as evidence / scrape pages in bulk (first choice when the Kimi extension is unavailable)
role: recon
enabled: true
---

# Browser automation (headless Chrome)

Local machine: `/usr/bin/chromium` 150.0.7871.181, `DISPLAY=:10.0`, Node v22.23.2.

## 1. Zero dependency: the chromium command line (most reliable)
```bash
CHROME=/usr/bin/chromium
FLAGS="--headless=new --no-sandbox --disable-gpu --disable-dev-shm-usage --virtual-time-budget=8000"

# 1) Grab the rendered DOM (works even for SPAs)
$CHROME $FLAGS --dump-dom "https://target.example.com/" 2>/dev/null > runs/page.html

# 2) Plain text only
$CHROME $FLAGS --dump-dom "https://target.example.com/" 2>/dev/null \
  | python3 -c "import sys,re;h=sys.stdin.read();print(re.sub(r'<[^>]+>',' ',re.sub(r'(?is)<(script|style).*?</\1>',' ',h)))" | head -200

# 3) Screenshot as evidence
$CHROME $FLAGS --window-size=1440,900 --screenshot=runs/shot-$(date +%s).png "https://target.example.com/"

# 4) Access with cookies (reusing a logged-in session: export cookies from Burp/browser first, then write them in)
$CHROME $FLAGS --user-data-dir=/tmp/rt-profile --dump-dom "https://target.example.com/admin"

# 5) Generate PDF
$CHROME $FLAGS --print-to-pdf=runs/page.pdf "https://target.example.com/"
```

### Harvesting the front-end endpoint inventory (a recon priority)
```bash
# Run a chunk of JS with chromium and output the result
$CHROME $FLAGS --dump-dom "https://target.example.com/" 2>/dev/null > runs/page.html
python3 - <<'PY'
import re, json, pathlib
html = pathlib.Path('runs/page.html').read_text(errors='ignore')
paths = set(re.findall(r'["\'](/(?:api|rest|v[0-9]|admin|user|order|upload|file)[A-Za-z0-9_\-/{}.:]{0,80})["\']', html))
print('\n'.join(sorted(paths)))
PY
# Then download each JS asset and extract from it:
grep -oE 'src="[^"]+\.js[^"]*"' runs/page.html | sed 's/src="//;s/"$//' | while read u; do
  case "$u" in http*) url="$u";; /*) url="https://target.example.com$u";; *) url="https://target.example.com/$u";; esac
  curl -s "$url" | grep -oE '["\'](/(api|rest|v[0-9])[A-Za-z0-9_\-/{}.:]{0,80})["\']' | tr -d '"'"'" >> runs/interfaces.txt
done
sort -u runs/interfaces.txt
```

## 2. playwright-cli (when interaction/waiting/multiple pages is needed)
**The browser is already installed locally** (`~/.cache/ms-playwright/chromium-1243`; the one-off `npx playwright install chromium` has already been done). Note: **the default chrome channel errors with `Chromium distribution 'chrome' is not found`, so `--browser chromium` is mandatory**.

```bash
PW="npx --yes @playwright/cli@latest"
$PW -s=recon1 open --browser chromium "https://target.example.com/"   # open (-s names the session)
$PW -s=recon1 snapshot                                                # accessibility tree + @e element refs
$PW -s=recon1 eval "() => document.title"                             # execute JS
$PW -s=recon1 find "登录"                                              # search the snapshot for text (登录 = "login"; use the term as it appears on the page)
$PW -s=recon1 click "@e5"                                             # click
$PW -s=recon1 fill "@e7" "admin"                                      # fill a form
$PW -s=recon1 screenshot --path runs/pw.png                           # screenshot
$PW -s=recon1 --persistent --profile runs/pw-profile open --browser chromium URL   # reuse the logged-in session
$PW -s=recon1 close                                                   # close the session
```

Session reuse: `--persistent --profile <dir>`; after the first login that profile keeps the cookies, so opening later with the same profile is already logged in.
Common subcommands: `open / goto / snapshot / find / eval / click / fill / press / upload / screenshot / resize / reload / go-back / close / list`.

## 3. Choosing between them
| Scenario | Use which |
|---|---|
| Only page content/screenshot/endpoint inventory | chromium command line (zero dependency, fastest) |
| Need clicking/forms/waiting/multiple tabs | playwright-cli (`--browser chromium`)|
| Need to reuse the user's real logged-in session | Kimi WebBridge (skill `kimi-webbridge`, extension required) |

## Notes
- `--no-sandbox` is only for the local exercise environment; do not carry that flag into production.
- Write scraped URLs/titles back with `redteam_asset_add` (`url`/`title` fields); write the endpoint inventory into `runs/` and reference it in the attack chain.
- Screenshots and page content may contain sensitive data; only persist them into `runs/`, never into the asset database.
