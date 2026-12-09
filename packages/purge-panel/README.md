# Purge interface

A standalone DSH desktop interface plugin. The official `dsh-purge` provides the functionality and data APIs; `dsh-purge-panel` provides the right-side entry point, the settings layout, and the styles that hide the old entry point, managed by the plugin lifecycle. It does not write into the official package, does not copy backend patches, does not install session hooks, and does not apply or restore patches automatically.

## Usage

Install and enable the official dsh-purge first, then install this package. Open the settings with “＋ → Purge” in the right sidebar. You can also open it from this plugin's configuration entry point.

The two plugins update independently: updating the official Purge does not replace the interface files in this package. After disabling this plugin, the original official entry point reappears and the official configuration and data are not deleted. The pre-migration `dsh-purge@1.1.71-local.*` is the old version with the embedded interface; switch back to the official original first to avoid registering the right-side tab twice.

## Compatibility scope

Measured against the current DSH desktop installation environment and official Purge 1.1.71. The interface uses the existing APIs through `/dsh-purge/*` and the original drill ground `/redteam/api`; when the service is unavailable or the version has not been verified it shows a notice. If the official side changes its API or entry-point class names in the future, this plugin may need adaptation, and permanent compatibility is not promised.

Hiding the old entry point uses only four CSS selectors: `.dshp-launch`, `.dshp-hero-chip`, `.dshp-tab-chip`, and `.dshp-dock`. The styles are attached directly to the document head by the plugin load lifecycle and do not depend on whether the settings page or shell.overlay renders; when the plugin is disabled it cleans up only the style nodes it created itself. There is no global DOM scanning, monkey patching, loader hijacking, or rewriting of the official installation files. The official package's own hidden components and scanning logic still run as shipped by the official side; the standalone interface cannot remove them without intruding into the official implementation.

The interface uses its own `dshpp-` class names and locale namespace to prevent official CSS updates from leaking styles into it. Switching categories keeps unsaved drafts; refreshing status does not rewrite the draft. Categories already visited stay mounted.

## Source and maintenance

The interface portion is derived from YuJunZhiXue/dsh-purge 1.1.71, copyright belongs to the original author, and the MIT license is in LICENSE. The standalone interface is not an official release. The local adaptation only adjusts presentation and entry points; it does not modify prompts, security policy, model behavior, or backend capability.

Current standalone version: 1.1.2. The source is under src/, client.js is a generated installation artifact that must not be edited by hand, index.js is the side-effect-free host entry point, and cordis.patch.yml registers only this plugin itself.

## 1.0.1 fixes

- Editing is blocked until the first read completes, so a slow response cannot overwrite what was just typed.
- New input made while a save is in progress is kept as an unsaved draft, and an old save response does not overwrite it; repeated saves are merged into a single request.
- Text saves consistently apply a timeout and an HTTP status check; on failure the content is kept and the save button is restored.
- The compatibility notice reuses status-page data and updates together with a refresh, avoiding duplicate status requests.
- Authorization-state synchronization is brought into the plugin lifecycle and retries are cleaned up on disable.
- Added tests for async races, HTTP 500, timeout recovery, and side-effect-free module loading.

This round is not a comprehensive security audit of the upstream patches, the drill ground, or every third-party dependency. Future changes to upstream APIs or entry selectors will still need adaptation.

## 1.1.0 modularization

- `src/entry.js`: DSH registration and lifecycle.
- `src/api/`: requests, timeouts, HTTP errors, and legacy route compatibility.
- `src/state/`: sidebar state, authorization reads, and read-only subscription to the current workspace.
- `src/components/`: settings page, rules, skills, status, and dialogs.
- `src/shared/`: locale, version checks, and shared React exports.
- `src/styles/`: directly editable CSS.
- `src/vendor/drill.js`: the retained upstream drill ground, isolated as a module only; it does not mean its functionality has been audited.

Removed the unused legacy rewind/continuation, floating-window positioning, the send-widget copy, and their styles from the standalone interface; the original behavior of the official plugin is unchanged. The rules page reads the current session directory directly and refreshes when the session changes, and a late old request does not overwrite the new state. The skills interface falls back to the legacy route only on 404/405; a 500 or a malformed response does not resend a write that may already have been executed.

During development run `npm ci --ignore-scripts --legacy-peer-deps`, `npm run build`, and `npm test`. CI checks that the source and the committed build artifact are consistent, and the tests do not modify the real configuration. Modularizing the source does not mean the whole upstream is free of defects; modules will be verified one by one afterwards.

## 1.1.2 fixes

The hide styles for the old entry point no longer depend on a React style node inside shell.overlay. Even if the overlay does not render because the page was closed or switched, the old floating button and the old panel stay hidden; after this interface plugin is stopped they are restored by the lifecycle. The regression covers a completely unrendered overlay, mount-then-unmount, and plugin cleanup, and does not modify the official plugin files, prompts, or personal settings.
