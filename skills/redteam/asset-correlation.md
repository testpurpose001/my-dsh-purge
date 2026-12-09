---
name: asset-correlation
description: Asset correlation: graphing domain↔IP↔C-segment↔certificate↔service
whenToUse: Wrapping up the recon phase, when an asset relationship view is needed
role: recon
enabled: true
---

## Correlation rules
- Domain resolution → `resolves` edge (domain → asset)
- C-segment ownership → `contains` edge (segment → asset)
- Open port → `exposes` edge (asset → port)
- Certificate SAN sharing → `shares_cert` edge

## Persistence requirements
Write into the edge table via redteam_asset_link; repeated relations are idempotent.
