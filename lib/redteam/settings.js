/**
 * Plugin-level settings (zero dependencies): currently just one item —
 * **maximum concurrently running execution agents**.
 *
 * Why not an environment variable: `REDTEAM_MAX_AGENTS` can only be set before startup
 * and changing it means restarting dsh web; whereas "how many execution agents to
 * dispatch at once" is the most frequently adjusted item in use and should be editable
 * directly from the panel.
 * So we persist a JSON file in the fact-store root: `$DSH_HOME/redteam/settings.json`.
 *
 * Precedence: settings.json → environment variable `REDTEAM_MAX_AGENTS` → default 3.
 * The tool side (the redteam_agent_slot gate) and the panel side (the "Agents" page)
 * read the same file, so the two cannot drift apart.
 */
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { atomicWriteFileSync } from './atomic-write.js'
import { join } from 'node:path'

/** Default concurrency cap (user-facing meaning: 3 execution agents by default for the whole project). */
export const DEFAULT_MAX_AGENTS = 3

/** Hard cap: more would not be faster — the concurrency/rate limit of a single API key
 * would hit first and only perturb the test. */
export const MAX_AGENTS_LIMIT = 10

/** Settings file path (same root as the fact store, so it is backed up/migrated with it). */
export function settingsPathOf(root) {
  return join(String(root || '.'), 'settings.json')
}

/** Read all settings (unreadable/corrupt is treated as an empty object; never throws). */
export function readSettings(root) {
  try {
    if (!existsSync(settingsPathOf(root))) return {}
    const parsed = JSON.parse(readFileSync(settingsPathOf(root), 'utf8'))
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch { return {} }
}

/** Merge-write several settings and return the full settings after the write. */
export function writeSettings(root, patch) {
  const next = Object.assign({}, readSettings(root), patch)
  mkdirSync(String(root || '.'), { recursive: true })
  atomicWriteFileSync(settingsPathOf(root), JSON.stringify(next, null, 2) + '\n')
  return next
}

/** Coerce any input into an integer in [1, MAX_AGENTS_LIMIT]. */
export function clampMaxAgents(value) {
  const n = Math.floor(Number(value))
  if (!Number.isFinite(n)) return DEFAULT_MAX_AGENTS
  return Math.min(Math.max(n, 1), MAX_AGENTS_LIMIT)
}

/**
 * The concurrency cap currently in effect.
 * @param root - Fact-store root directory (`ctx.redteam.root`).
 * @param env - Environment variable table (handy for injecting in tests).
 * @returns The effective integer cap.
 */
export function maxAgentsOf(root, env = process.env) {
  const fromFile = Number(readSettings(root).maxAgents)
  if (Number.isFinite(fromFile) && fromFile > 0) return clampMaxAgents(fromFile)
  const fromEnv = Number(env && env.REDTEAM_MAX_AGENTS)
  if (Number.isFinite(fromEnv) && fromEnv > 0) return clampMaxAgents(fromEnv)
  return DEFAULT_MAX_AGENTS
}

/** Save the concurrency cap and return the value actually in effect. */
export function saveMaxAgents(root, value) {
  const applied = clampMaxAgents(value)
  writeSettings(root, { maxAgents: applied })
  return applied
}

/** Where the current setting came from (the panel must report this honestly, so the user
 * does not get the false impression that "I changed it and it did not take effect"). */
export function maxAgentsSourceOf(root, env = process.env) {
  const fromFile = Number(readSettings(root).maxAgents)
  if (Number.isFinite(fromFile) && fromFile > 0) return 'settings'
  const fromEnv = Number(env && env.REDTEAM_MAX_AGENTS)
  if (Number.isFinite(fromEnv) && fromEnv > 0) return 'env'
  return 'default'
}
