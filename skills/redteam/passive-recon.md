---
name: passive-recon
description: Passive recon: no contact with target hosts, public data sources only
whenToUse: When target asset intelligence must be gathered without exposing yourself
role: recon
enabled: true
---



## Data sources
- Certificate transparency logs (crt.sh): `curl -s "https://crt.sh/?q=%25.<domain>&output=json" | jq -r '.[].name_value' | sort -u`
- DNS records: `dig +short <domain> A/AAAA/MX/TXT/NS`
- whois: registrant, network segment, ASN
- Search engines and code-hosting platforms: leaked subdomains, keys, internal addresses
- Public port-scanning datasets (Shodan/Censys/FOFA etc., API authorization required)

## Persistence requirements
For each finding call redteam_asset_upsert, with provenance fixed to `passive` and tool recording the specific data source.


