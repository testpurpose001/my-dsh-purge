import { pauseState } from "../pause-state.mjs";
/**
 * RedTeam asset store —— Cordis Host plugin shell
 *
 * Responsibility: publish {@link RedteamStore} as the process-level service
 * `ctx.redteam`, so that
 *   · the client UI (through the dsh-redteam-ui HTTP bridge)
 *   · the tool rows of each role agent (preset plane, injecting ctx.redteam)
 * read the same SQLite fact store.
 *
 * Plane ownership: host. Asset data must be shared across sessions by later
 * vulnerability-assessment/exploitation/internal agents, so the service instance must be
 * unique per process and cannot live in a preset.
 *
 * Zero external dependencies: only node: built-ins, so node_modules resolution inside the
 * profile cannot fail.
 */
import { join } from 'node:path'
import { homedir } from 'node:os'
import { readFileSync } from 'node:fs'
import { RedteamStore } from './store-core.js'

/** Cordis plugin name. */
export const name = 'redteam-store'

/** No hard dependencies: the data layer activates without any other service. */
export const inject = []

/**
 * Resolve the data root: explicit config > REDTEAM_HOME > $DSH_HOME/redteam.
 * The composition layer usually passes an absolute path via `!!js dshHomePath('redteam')`.
 */
function resolveRoot(config) {
  if (config && typeof config.root === 'string' && config.root.length > 0) return config.root
  if (process.env.REDTEAM_HOME) return process.env.REDTEAM_HOME
  const home = process.env.DSH_HOME || join(homedir(), '.dsh')
  return join(home, 'redteam')
}

/**
 * This plugin's own package name and version (used by the UI "version + auto-update").
 *
 * Why try two locations: for the marketplace package `dsh-redteam-mode` the package.json
 * sits next to this file (in the generated lib/); when this package is mounted on its own
 * it is one level further up. If it cannot be read, return null and the UI shows
 * "version unknown", which affects no functionality.
 */
function readSelfPackage() {
  for (const rel of ['../package.json', '../../package.json']) {
    try {
      const pkg = JSON.parse(readFileSync(new URL(rel, import.meta.url), 'utf8'))
      if (pkg && typeof pkg.name === 'string' && typeof pkg.version === 'string') {
        return {
          name: pkg.name,
          version: pkg.version,
          description: typeof pkg.description === 'string' ? pkg.description : '',
          homepage: typeof pkg.homepage === 'string' ? pkg.homepage : null,
        }
      }
    } catch { /* try the next candidate */ }
  }
  return null
}

/**
 * @param ctx - Plugin context.
 * @param config - `{ root?: string }`.
 */
export function apply(ctx, config = {}) {
  if (pauseState(ctx).paused) return;
  const root = resolveRoot(config)
  const store = new RedteamStore(root)
  /* Package identity is hung on the store: the UI bridge layer (redteam-ui) reads both
     its version display and its update logic from here, so the version number never has
     to be hardcoded into generated output. */
  const self = readSelfPackage()
  if (self !== null) {
    try { store.plugin = Object.freeze(self) } catch { /* ignore */ }
  }

  // The service closes when the fiber unloads: every SQLite handle is released in one place.
  ctx.effect(() => () => store.close())

  ctx.provide('redteam', store)
}

export { RedteamStore }
