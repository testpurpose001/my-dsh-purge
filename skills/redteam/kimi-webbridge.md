---
name: kimi-webbridge
description: Drive the user's real Chrome/Chromium with the Moonshot Kimi browser extension (WebBridge): navigate, read pages, click, fill forms, execute JS, screenshot
whenToUse: When you need to reuse a browser's logged-in session to reach an admin panel / a page that needs JS rendering / a realistic browser fingerprint
role: recon
enabled: true
---

# Kimi WebBridge (browser extension + local daemon)

Installed and running: daemon **v2.0.8** (systemd service `kimi-webbridge`, enabled at boot), listening on `127.0.0.1:10086`, binary `~/.kimi-webbridge/bin/kimi-webbridge`.

## Current state (measured 2026-09)
- Daemon: **managed by systemd** (`/etc/systemd/system/kimi-webbridge.service`, `enabled` + `active`, `Restart=on-failure`).
  Check status: `systemctl status kimi-webbridge`; restart with `sudo systemctl restart kimi-webbridge`.
  **Do not run `kimi-webbridge start`/`upgrade` manually anymore** — that spawns a stray process and makes systemd go inactive; to upgrade use
  `sudo systemctl stop kimi-webbridge && ~/.kimi-webbridge/bin/kimi-webbridge upgrade && sudo systemctl start kimi-webbridge`.
- Extension: **Kimi WebBridge v2.0.8, auto-installed from the Chrome Web Store by enterprise policy** (extension ID `fldmhceldgbpfpkbgopacenieobmligc`).
  The policy files `/etc/opt/chrome/policies/managed/kimi-webbridge.json` and `/etc/chromium/policies/managed/kimi-webbridge.json`
  both set `ExtensionSettings.force_installed` + `ExtensionInstallForcelist`, so **any profile of Chrome / Chromium comes with the extension on open, auto-updates, and stays enabled**.
- Chrome 137+ ignores `--load-extension` (the `--disable-features=…` escape hatch is dead too), so **stop going down the unpacked-load route**.
- If `status` shows `extension_connected: false`: 99% it is just that **no browser is running**; start any browser (`kimi-chrome` or click the Chrome/Chromium icon directly) and it connects automatically within 5 seconds.
- For simply fetching page content, prefer the skill `browser-automation` (faster, no browser window needed); **when you must reuse a real logged-in session, you have to use this skill**

## Prerequisites
1. The daemon is running: `~/.kimi-webbridge/bin/kimi-webbridge status` should show `"running": true` (auto-starts at boot; normally no intervention needed).
2. **A browser must be running** (the extension only keeps its connection alive while a browser process exists). Launcher `~/.local/bin/kimi-chrome`:
   - by default starts Chrome's **default profile** (with the real logged-in session — that is where the bridge's value lies);
   - `KIMI_BROWSER=chromium kimi-chrome` switches to Chromium; `KIMI_PROFILE=/path kimi-chrome` selects a separate profile (no login state).
3. Check the connection:
```bash
curl -s http://127.0.0.1:10086/status | python3 -m json.tool
# You must see "extension_connected": true, otherwise later commands will fail
```

## How to call it
```bash
WB=http://127.0.0.1:10086/command
call() { printf '%s' "$2" > /tmp/wb.json; curl -s -X POST $WB -H 'Content-Type: application/json' --data-binary @/tmp/wb.json; }
```
> JSON containing Chinese always goes through a temp file + `--data-binary`; do not inline it with echo/heredoc.

### Common actions
```bash
# Open a page (new tab)
call navigate '{"action":"navigate","args":{"url":"https://target.example.com/login","newTab":true,"group_title":"recon"},"session":"recon1"}'

# Read the page's plain text (most common)
call evaluate '{"action":"evaluate","args":{"code":"(() => document.body.innerText.slice(0,6000))()"},"session":"recon1"}'

# Get the accessibility tree (with @e element references, handy for later click/fill)
call snapshot '{"action":"snapshot","args":{},"session":"recon1"}'

# Execute arbitrary JS: harvest the front-end endpoint inventory (a recon / endpoint-discovery workhorse)
call evaluate '{"action":"evaluate","args":{"code":"(() => {const s=new Set();for(const e of performance.getEntriesByType(\"resource\"))s.add(e.name);const m=document.documentElement.innerHTML.match(/[\\\"\\x27]\\/(api|v[0-9])\\/[a-zA-Z0-9_\\-\\/{}]+/g)||[];m.forEach(x=>s.add(x));return [...s].slice(0,200).join(\"\\n\")})()"},"session":"recon1"}'

# Click / fill
call click '{"action":"click","args":{"ref":"@e12"},"session":"recon1"}'
call fill  '{"action":"fill","args":{"ref":"@e15","value":"admin"},"session":"recon1"}'

# Screenshot (returns a file path, not base64)
call screenshot '{"action":"screenshot","args":{"path":"$DSH_HOME/redteam/engagements/<靶标>/runs/shot.png"},"session":"recon1"}'

# Capture network requests (to find endpoints)
call network '{"action":"network","args":{},"session":"recon1"}'

# List/close tabs
call list_tabs '{"action":"list_tabs","args":{},"session":"recon1"}'
call close_session '{"action":"close_session","args":{},"session":"recon1"}'
```
Raw CDP passthrough (advanced): `{"action":"cdp","args":{"method":"Network.getAllCookies"}}`.

> **Placeholder convention**: `<靶标>` = `<target name>`. It is left in Chinese on purpose as a literal path placeholder — substitute the real engagement name.

## How it fits the red-team flow
- **Endpoint discovery**: open the site → `evaluate` to harvest resource timing + endpoint paths inside the page's JS → hand the endpoint inventory to the vulnerability-detection role for IDOR/unauthorized-access testing.
- **Logged-in pages**: for admin panels the user is already logged into in the browser, `navigate` + `evaluate` reads the content directly, with no re-login.
- **JS-rendered sites**: more faithful than curl — you get the SPA-rendered DOM.
- Discovered URLs/titles go back through `redteam_asset_add` as usual (`tool="kimi-webbridge"`).

## Limitations (must know)
- **No headless**: a graphical session is required (locally `DISPLAY=:10.0` is available).
- Chrome/Edge only; cross-origin iframes unsupported; `click`/`fill` are synthetic events, so CAPTCHAs/banking controls are ineffective.
- The extension and the daemon versions are tightly coupled: if `update_available` in `status` is non-empty, upgrade the daemon via the systemd stop → `upgrade` → start flow above; the extension auto-updates to the latest version via policy.
- Linux is not in the official support matrix (works, but not guaranteed).

## Fallback without the extension
See skill `browser-automation` (a zero-dependency headless chromium approach).
