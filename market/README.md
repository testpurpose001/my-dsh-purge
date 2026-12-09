# DSH custom market index

Enter this market directory address under DSH's “Add index source”: **https://testpurpose001.github.io/my-dsh-purge/index.json**

> This repository publishes no index by default. The address above works only after GitHub Pages is
> enabled for this repository and the **Publish plugin market** workflow
> (`.github/workflows/market.yml`) has been run manually for the first time. Until then, install from
> the [release assets](https://github.com/testpurpose001/my-dsh-purge/releases/latest) instead —
> see [docs/README.en.md](../docs/README.en.md).

After enabling DSH's “Plugins → Experimental plugins → More → Custom plugin market”, paste that address under “Discover → Add index source”. “Install source” is a separate field used to download npm dependencies and normally keeps the existing setting. Older hosts without this feature can still install through GitHub Releases.

The index follows official format 1 and lists official releases of Purge (since 1.6.5), DSH-Spicy, and Breeze Voice; source installs are pinned to a full Git commit and never point at a moving branch. It is generated and deployed to GitHub Pages after the release workflow succeeds; no manual index editing is needed.

Each entry declares its own verified host version range and claims no other host as verified. A market listing does not mean a DeepSeek official endorsement, and it does not apply host patches automatically.

Community catalog listing and self-hosted sources are two different things: self-hosted sources are added by the user; a community catalog entry must be submitted and wait for maintainer review.

Official specification: https://deepseek-harness.github.io/deepseek-harness/en/guide/plugin-market

After releasing a new Breeze Voice version, record the prebuilt Git snapshot commit, publication time, and host compatibility range of the release package in `market/breeze-voice.json`, then deploy the index after verification.
