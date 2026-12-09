/**
 * Skill availability self-check (zero dependencies, the **single** decision logic shared by tools and UI)
 *
 * Why it exists: skill bodies mention "local paths / environment variables / VPS addresses",
 * but **a skill being listed ≠ it can run**.
 * A missing `FOFA_KEY`, a tool that never landed in `$DSH_HOME/redteam/toolkit/`, a VPS still
 * set to a placeholder — all of that would only be discovered once work actually starts, by
 * which point people are already inside the target range. So the decision is consolidated here:
 *   · Agent side —— `redteam_preflight` runs once before starting, and whatever is missing is requested from the user directly;
 *   · Panel side —— the "Skill library" tab marks the availability status of every skill.
 *
 * Every issue also carries its **fix** (`issues[].fix`, text in `skill-fixes.js`): the panel
 * does not just say "what is unavailable", it tells the user "how to fix it" directly.
 * `problems` is kept as a plain-text view (compatible with older callers).
 *
 * Decision dimensions (all objectively readable from the skill body):
 *   ① Can the body be loaded —— only "the body is unreadable too and the file really is not on
 *      this machine" marks the whole skill unavailable.
 *      A body in hand (the host supplied content) means the model can load this skill; a
 *      non-existent recorded path is then only a trace left by an **old installation / another
 *      machine** (skill paths are absolute, so they necessarily point nowhere on a different
 *      machine) and must not be reported as unavailable on that basis;
 *   ② Environment variables (`os.environ["X"]` / `process.env.X`; a defaulted
 *      `os.environ.get("X", "…")` does not count);
 *   ③ Local paths referenced in the body (absolute paths under toolkit / bin / local, `$DSH_HOME`, `~/`);
 *   ④ External infrastructure placeholders (such as an unfilled `<your VPS IP>`).
 * ②③④ are only recorded as gaps. A skill body that documents an alternative remains loadable
 * even when a tool or key is missing.
 *
 * Not judged: semantic correctness, permissions, target reachability —— those can only be
 * known by actually trying.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { fixesForIssue } from './skill-fixes.js'

/** Resolve $DSH_HOME / ${DSH_HOME} / ~ (the skill bodies use several spellings). */
export function expandSkillPath(p, env = process.env) {
  const dshHome = env.DSH_HOME || resolve(homedir(), '.dsh')
  let out = String(p).trim()
  out = out.replace(/\$\{DSH_HOME\}/g, dshHome).replace(/\$DSH_HOME/g, dshHome)
  if (out.startsWith('~/')) out = resolve(homedir(), out.slice(2))
  return out
}

/**
 * The two possible sources of `$DSH_HOME` on this machine.
 *
 * The plugin process resolves it as `process.env.DSH_HOME || homedir()/.dsh`; the host side's
 * `dshHomePath()` uses its own home. On machines that changed disks / changed profile / have an
 * empty `HOME` the two diverge, and honouring only one side marks skill copies and toolkit paths
 * as "does not exist" (the main reason skills show as unavailable on someone else's computer).
 */
export function dshHomeCandidates(env = process.env) {
  const out = []
  const push = (p) => { if (p && !out.includes(p)) out.push(p) }
  push(env.DSH_HOME)
  push(resolve(homedir(), '.dsh'))
  return out
}

/** A local path from the body exists if it exists under **any** candidate home (honouring only
 * env misreports the whole toolkit as missing). */
export function existsUnderAnyHome(raw, env = process.env) {
  for (const home of dshHomeCandidates(env)) {
    if (existsSync(expandSkillPath(raw, { ...env, DSH_HOME: home }))) return true
  }
  return false
}

/** Extract from the skill body the names of environment variables that are "required but unset". */
export function requiredEnvOf(content) {
  const names = new Set()
  const body = String(content || '')
  /* Node side: process.env.X (there is no such thing as a default there) */
  for (const m of body.matchAll(/process\.env\.([A-Z][A-Z0-9_]{2,})/g)) names.add(m[1])
  /* Python side: os.environ["X"] is required; os.environ.get("X", "default") has a fallback, so not required */
  for (const m of body.matchAll(/os\.environ(?:\.get)?[\[(]\s*["']([A-Z][A-Z0-9_]{2,})["']\s*(,)?/g)) {
    if (m[2] === undefined) names.add(m[1])
  }
  /* shell side: ${X:?required} is explicitly required; a bare $X is not judged (skill bodies are full of placeholders like $TARGET) */
  for (const m of body.matchAll(/\$\{([A-Z][A-Z0-9_]{2,}):\?/g)) names.add(m[1])
  return Array.from(names)
}

/** A documentation file is not a tool. A file name from another system or another CPU is not
 * used to declare the current system unusable either. */
export function pathCountsOnThisHost(raw, platform = process.platform, arch = process.arch) {
  const base = String(raw).replace(/\\/g, '/').split('/').pop() || ''
  if (/\.(md|txt|json|ya?ml|csv)$/i.test(base)) return false
  const token = (name) => new RegExp('(?:^|[._-])(?:' + name + ')(?:[._-]|$)', 'i').test(base)
  if (platform === 'win32' && /\.(sh|bash)$/i.test(base)) return false
  if (platform === 'win32' && /\/\.local\/|\/\.kimi-webbridge\//.test(String(raw).replace(/\\/g, '/'))) return false
  const isWinName = /\.exe$/i.test(base) || token('windows|win32|win64')
  const isDarwin = token('darwin|macos')
  const isLinux = token('linux')
  const isArm = token('arm64|aarch64')
  const isAmd = token('amd64|x64|x86_64')
  if (platform === 'win32' && (isLinux || isDarwin)) return false
  if (platform === 'darwin' && (isWinName || isLinux)) return false
  if (platform !== 'win32' && platform !== 'darwin' && (isWinName || isDarwin)) return false
  if (isArm && arch !== 'arm64') return false
  if (isAmd && arch !== 'x64') return false
  return true
}

/** Local paths referenced in the body whose existence can be judged (absolute paths under toolkit / bin / local). */
export function referencedPathsOf(content) {
  const out = new Set()
  for (const m of String(content || '').matchAll(/(?:~|\$DSH_HOME|\/home\/[^\s"'`,)]+?)\/[\w./\u4e00-\u9fa5-]+/g)) {
    const raw = m[0].replace(/[，。；、：)）\]]+$/, '')
    if (!/\/(toolkit|bin|local)\//.test(raw)) continue
    if (/[<>{}*|]/.test(raw)) continue
    if (!pathCountsOnThisHost(raw)) continue
    out.add(raw)
  }
  return Array.from(out)
}

/** When the host skill service lists nothing, fall back to this package's skills/redteam and $DSH_HOME/redteam/skills. */
export function bundledSkillSummaries() {
  const here = dirname(fileURLToPath(import.meta.url))
  /* Scan both candidate homes: when the host lists skills via dshHomePath it uses its own home,
     and scanning only the env one would show "installed but not listed" on a diverged machine. */
  const dirs = [join(here, '..', '..', 'skills', 'redteam')]
  for (const home of dshHomeCandidates()) {
    const dir = join(home, 'redteam', 'skills')
    if (!dirs.includes(dir)) dirs.push(dir)
  }
  const seen = new Set()
  const out = []
  for (const dir of dirs) {
    let names
    try { names = readdirSync(dir) } catch { continue }
    for (const file of names) {
      if (!file.endsWith('.md')) continue
      const name = file.slice(0, -3)
      if (seen.has(name)) continue
      const filePath = join(dir, file)
      let content = ''
      try { content = readFileSync(filePath, 'utf8') } catch { content = '' }
      if (!content.trim()) continue
      seen.add(name)
      const title = (content.match(/^#\s+(.+)$/m) || [])[1] || name
      out.push({
        name,
        description: String(title).trim(),
        content,
        path: filePath,
        library: 'redteam',
        resourceBase: { kind: 'directory', path: dir },
      })
    }
  }
  return out
}

/** Official skills live in `$DSH_HOME/skills`. Red-team skills live in this package's
 * `skills/redteam` or `$DSH_HOME/redteam/skills`. */
export function skillLibraryOf(summary) {
  if (!summary || typeof summary !== 'object') return ''
  if (summary.library === 'official' || summary.library === 'redteam') return summary.library
  const n = [summary.path, summary.dir, summary.root, summary.resourceBase && summary.resourceBase.path]
    .filter((item) => typeof item === 'string')
    .join('\n')
    .replace(/\\/g, '/')
  if (/\/skills\/redteam(\/|$)/.test(n) || /\/redteam\/skills(\/|$)/.test(n)) return 'redteam'
  if (/\/skills(\/|$)/.test(n)) return 'official'
  return ''
}

/** Official user skills. Red-team tool paths are not used to judge whether they are usable. */
export function officialSkillSummaries() {
  const home = process.env.DSH_HOME || join(homedir(), '.dsh')
  const dir = join(home, 'skills')
  let entries
  try { entries = readdirSync(dir, { withFileTypes: true }) } catch { return [] }
  const out = []
  const seen = new Set()
  for (const entry of entries) {
    if (!entry || entry.name === '.system' || entry.name.startsWith('.')) continue
    let filePath = ''
    let name = ''
    if (entry.isDirectory()) {
      filePath = join(dir, entry.name, 'SKILL.md')
      name = entry.name
    } else if (entry.isFile() && entry.name.endsWith('.md') && entry.name !== 'SKILL.md') {
      filePath = join(dir, entry.name)
      name = entry.name.slice(0, -3)
    } else {
      continue
    }
    if (seen.has(name) || !existsSync(filePath)) continue
    let content = ''
    try { content = readFileSync(filePath, 'utf8') } catch { continue }
    if (!content.trim()) continue
    seen.add(name)
    const title = (content.match(/^description:\s*(.+)$/m) || content.match(/^#\s+(.+)$/m) || [])[1] || name
    out.push({
      name,
      description: String(title).trim().replace(/^['"]|['"]$/g, ''),
      content,
      path: filePath,
      library: 'official',
      resourceBase: { kind: 'directory', path: dir },
    })
  }
  return out
}

/** The red-team self-check only uses red-team skills. Official skills do not take part in path
 * judgement even when the host lists them. */
export function redteamSummariesForCheck(summaries, bundled, scoped) {
  const base = Array.isArray(bundled) ? bundled : []
  const names = new Set(base.map((item) => item && item.name).filter(Boolean))
  const picked = []
  const seen = new Set()
  for (const summary of Array.isArray(summaries) ? summaries : []) {
    if (!summary || !summary.name || seen.has(summary.name)) continue
    const library = skillLibraryOf(summary)
    if (library === 'official') continue
    if (library === 'redteam' || scoped === true || names.has(summary.name)) {
      seen.add(summary.name)
      picked.push(summary)
    }
  }
  for (const item of base) {
    if (!item || !item.name || seen.has(item.name)) continue
    seen.add(item.name)
    picked.push(item)
  }
  return picked
}

/** Read the body of a same-named skill from a given skill root (returns null when unreadable). */
export function readSkillFromRoot(root, name) {
  if (typeof root !== 'string' || root === '') return null
  for (const dir of [root, resolve(root, String(name || ''))]) {
    for (const file of [resolve(dir, String(name || '') + '.md'), resolve(dir, 'SKILL.md')]) {
      try { if (existsSync(file)) return { path: file, content: readFileSync(file, 'utf8') } } catch { /* try the next one */ }
    }
  }
  return null
}

/** Call the fix-text generator; any exception degrades to an empty string (availability judgement
 * must not break because the text failed). */
function safeFix(issue) {
  try { return String(fixesForIssue(issue) || '') } catch { return '' }
}

/**
 * Check the availability of one skill.
 *
 * @param skill - `{ name, description?, content?, path?, root? }` (content is the skill body, root is which skill root it came from).
 * @param options - `{ env?: NodeJS.ProcessEnv, sameNameIn?: string[] }`.
 *   `sameNameIn` holds the other root directories that **also register a skill of the same name**:
 *   same-named skills are ranked by root order, and the one ranked later gets "covered". It is
 *   used here as a safety net for the case "what actually loads is the bundled placeholder
 *   version, while your own configured version ranks behind it".
 * @returns `{ name, status: 'available'|'broken'|'unknown', issues, problems, needs_user, checked, shadowed_by? }`
 *   `issues` is a list of `{ kind, detail, fix }` (`kind` ∈ file-missing / content-missing /
 *   env-missing / path-missing / placeholder / shadowed), and `problems` is its detail text view.
 *   A missing path, a missing key or an unfilled placeholder all stay in issues and do not turn
 *   status into broken.
 *   status='unknown' means "the body is unreadable, so it cannot be judged" (for example a
 *   remote skill that only has metadata and whose body fails to load).
 */
export function checkSkill(skill, options = {}) {
  const env = options.env || process.env
  const name = skill && skill.name ? String(skill.name) : '(unnamed)'
  const content = skill && typeof skill.content === 'string' ? skill.content : ''
  const file = skill && typeof skill.path === 'string' ? skill.path : null
  const root = skill && typeof skill.root === 'string' ? skill.root : null
  const issues = []
  const needsUser = []
  /** Record one issue: detail is the "reason it is unavailable" shown to the user, fix is "how to fix it" (see skill-fixes.js). */
  const addIssue = (kind, detail, extra) => {
    const payload = Object.assign({ kind, skill: name }, extra || {})
    let fix = ''
    try { fix = String(fixesForIssue(payload) || '') } catch { fix = '' }
    issues.push(Object.assign({ kind, detail, fix }, extra || {}))
  }

  if (content.trim() === '') {
    /* Body unreadable — split into two cases: the file was supposed to be on this machine but is
       not (genuinely fails to load → broken), and everything else (only metadata / a remote skill
       source / the host did not supply a body → cannot judge → unknown). */
    const gone = file !== null && !existsSync(file)
    const detail = gone
      ? 'the skill file does not exist on this machine and the body is unreadable too: ' + file
      : 'the skill body is unreadable (metadata only): availability cannot be judged; load it once for real with the `skill` tool when needed'
    const kind = gone ? 'file-missing' : 'content-missing'
    return {
      name,
      status: gone ? 'broken' : 'unknown',
      issues: [{ kind, detail, fix: safeFix({ kind, skill: name, file: file || undefined }) }],
      problems: [detail],
      needs_user: [],
      checked: { file, env: [], paths: [] },
    }
  }
  /* A body in hand = the skill can load. The path here is only a hint: it is an absolute path
     resolved on some machine last time, and it necessarily points nowhere on a different machine
     —— record a non-blocking file-stale instead of marking the whole skill unavailable. */
  if (file !== null && !existsSync(file)) {
    addIssue('file-stale', 'the file path recorded for the skill does not exist on this machine (the skill body is still loadable): ' + file, { file })
  }

  const envNames = requiredEnvOf(content)
  const missingEnv = envNames.filter((n) => !env[n])
  for (const n of missingEnv) {
    addIssue('env-missing', 'missing environment variable ' + n, { env: n })
  }

  const paths = referencedPathsOf(content)
  const missingPaths = paths.filter((p) => !existsUnderAnyHome(p, env))
  if (missingPaths.length > 0) {
    addIssue('path-missing', 'referenced local path does not exist: ' + missingPaths.slice(0, 6).join(', ')
      + (missingPaths.length > 6 ? ' and ' + missingPaths.length + ' in total' : ''), { paths: missingPaths })
  }

  /* External infrastructure placeholders: a `<your VPS IP>` in the skill means it is not configured
     yet. But **an already-configured deployment must not be misreported**: as long as
     REDTEAM_VPS_HOST has a value, the placeholder in the skill body is just documentation style
     (the real command substitutes the configured value) and no longer counts as a gap.
     The order must be "check the config first, then the placeholder", otherwise these skills stay
     broken forever on a machine with a configured VPS (template placeholder mixed with real config). */
  const vpsConfigured = typeof env.REDTEAM_VPS_HOST === 'string' && env.REDTEAM_VPS_HOST.trim() !== ''
  const placeholders = []
  if (!vpsConfigured) {
    if (content.includes('<你的VPS_IP>') || content.includes('<VPS_IP>')) placeholders.push('VPS address')
    if (content.includes('<你的VPS_主机名>') || content.includes('<VPS 主机名>')) placeholders.push('VPS hostname')
  }
  for (const p of placeholders) {
    addIssue('placeholder', p + ' is still a placeholder (the skill writes a placeholder, meaning this machine/environment is not configured yet)', { placeholder: p })
    needsUser.push(p)
  }
  for (const n of missingEnv) needsUser.push('environment variable ' + n)

  /* Safety net: a same-named skill in another root has a version with fewer problems (usually the
     one the user configured, but it is covered by the bundled placeholder version ranked ahead).
     Say so honestly instead of letting the user think the environment is unconfigured. */
  let shadowed = null
  for (const other of Array.isArray(options.sameNameIn) ? options.sameNameIn : []) {
    if (other === root) continue
    const alt = readSkillFromRoot(other, name)
    if (alt === null || alt.content === content) continue
    const verdict = checkSkill({ name, content: alt.content, path: alt.path }, { env })
    if (verdict.status === 'available' || verdict.problems.length < issues.length) {
      shadowed = { root: other, path: alt.path, status: verdict.status }
      addIssue('shadowed', 'there is another skill of the same name in `' + other + '` (' + verdict.status + '), '
        + 'but the one currently loaded per skill-root order is this one (the reasons above come from this one)', { other_root: other })
      break
    }
  }

  /* Reaching here means the body was definitely read → available. A missing tool / missing key /
     placeholder / a path from another machine are all recorded as gaps only. */
  return {
    name,
    status: 'available',
    issues,
    problems: issues.map((x) => x.detail),
    needs_user: Array.from(new Set(needsUser)),
    ...(shadowed === null ? {} : { shadowed_by: shadowed.root, shadowed_path: shadowed.path }),
    checked: { file, env: envNames, missing_env: missingEnv, paths, missing_paths: missingPaths },
  }
}

/** Summarize the status of a batch of skills (used by the panel's top badges and by preflight's return value). */
export function summarizeSkills(results) {
  const out = { total: results.length, available: 0, broken: 0, unknown: 0 }
  for (const r of results) out[r.status] = (out[r.status] || 0) + 1
  return out
}
