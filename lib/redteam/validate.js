/**
 * Validation and normalisation before writing to the store (zero dependencies).
 *
 * A module extracted from core.js: these functions decide "which values may enter the
 * store" and are where the safety boundary lives (path traversal, invalid enums), so
 * they deserve their own place, their own reading, their own tests.
 */

import { assertWithinRoots } from '../path-boundary.js'

export const WEBSHELL_TYPES = ['behinder', 'godzilla', 'antSword', 'antsword', 'custom']
export const WEBSHELL_STATUSES = ['online', 'offline', 'dead', 'unknown']

/**
 * Normalise the shell type: case-insensitive, and the Chinese aliases (Behinder /
 * Godzilla / AntSword) are accepted too.
 * If it cannot be recognised we throw instead of silently storing the raw text -- the
 * panel's "user cannot connect" red badge and the connection-password copy on the
 * session page both key off this field; storing a typo does not raise an error, it
 * only makes both of those judgements silently stop working.
 * @param value - the raw value (may be empty).
 * @returns the normalised value, or null (an empty value is valid = not declared).
 */
export function normalizeShellType(value) {
  const raw = value === undefined || value === null ? '' : String(value).trim()
  if (raw === '') return null
  const lower = raw.toLowerCase()
  if (/behinder|冰蝎/.test(lower)) return 'behinder'
  if (/godzilla|哥斯拉/.test(lower)) return 'godzilla'
  if (/antsword|蚁剑/.test(lower)) return 'antSword'
  if (lower === 'custom' || lower === 'custom-shell' || /自定义|自研/.test(raw)) return 'custom'
  throw new Error("invalid webshell shell_type: " + JSON.stringify(value)
    + '. The delivery requirement is a **Behinder webshell (behinder) / Godzilla webshell (godzilla)** (the user must be able to connect themselves);'
    + ' for any other type use custom (temporary relay only; the panel marks it "user cannot connect").')
}

/** Normalise the shell status (the UI shows three states: online/offline/unknown). */
export function normalizeShellStatus(value) {
  const raw = String(value === undefined || value === null ? '' : value).trim().toLowerCase()
  const aliases = { up: 'online', alive: 'online', down: 'offline', failed: 'offline', removed: 'dead' }
  const normalized = aliases[raw] || raw
  if (normalized === '') return 'online'
  if (!WEBSHELL_STATUSES.includes(normalized)) {
    throw new Error("invalid webshell status: " + JSON.stringify(value) + "; the only valid values are " + WEBSHELL_STATUSES.join(" / ") + ".")
  }
  return normalized
}


/**
 * The path must live inside the allowed roots (directory-traversal guard).
 *
 * Why this is needed: `readAttackFile` / `pocGet` read the **path column in the
 * database**, and that column was written by the agent itself via `addAttackFile` /
 * `savePoc` -- i.e. it is untrusted input.
 * Once it holds `/etc/passwd` or `~/.ssh/id_rsa`, one panel click reads the file into
 * the browser.
 * `deletePoc` already had a startsWith guard, but the read and write paths were missing
 * it; this consolidates it into a single shared implementation.
 * @param target - the path to validate.
 * @param allowedRoots - the allowed roots (array).
 * @returns the normalised absolute path.
 * @throws throws when out of bounds (callers should treat it as "not found"; never
 * silently return the content).
 */
export function assertPathWithin(target, allowedRoots) {
  return assertWithinRoots(target, allowedRoots)
}
