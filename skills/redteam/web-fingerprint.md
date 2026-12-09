---
name: web-fingerprint
description: Web service fingerprinting: framework, middleware, CMS, component versions
whenToUse: HTTP/HTTPS services have been discovered and the tech stack needs identifying
role: recon
enabled: true
---

## Method
1. Response headers: `Server`, `X-Powered-By`, `Set-Cookie` characteristics.
2. Page characteristics: favicon hash, static resource paths, error pages, robots.txt.
3. Active probing: nuclei tech-detection templates `nuclei -u <url> -tags tech`; for HTTP liveness and tech-stack summary use `~/.local/bin/pd-httpx -l urls.txt -tech-detect -title -status-code -web-server` (**the ProjectDiscovery version must be pd-httpx; `/usr/bin/httpx` is the Python library's CLI**).
4. For batch fingerprinting of large network segments use the skill `gogo-intranet` (`gogo -i <cidr> -p top2 -v --af`; active fingerprinting needs `-v`).
5. Version comparison: infer product and version from the fingerprint to prepare for vulnerability detection.

## Persistence requirements
Write into the fingerprint table: category (framework/middleware/CMS/component), vendor, product, version, evidence.
