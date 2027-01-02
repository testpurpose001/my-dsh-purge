import { pauseState } from "../pause-state.mjs";
/**
 * RedTeam console —— Host half
 *
 * Responsibility: provide the browser half with a package-private HTTP bridge `POST /redteam/api`:
 *   · Asset-store ops are handed to `ctx.redteam` (the process-level service published by dsh-redteam-store);
 *   · Session connectivity ops (probeSessions) really do issue TCP/HTTP probes on the host side;
 *   · Skill catalog ops (skillCatalog / skillRead) read `ctx.skills` directly and take the directory
 *     per the red-team preset's standing scope —— skills are managed by DSH's native skill system
 *     ($DSH_HOME/skills, project .dsh/skills, .agents/skills) and the console only browses them.
 *
 * Why go through webServer instead of typert/@Remote: both this package and the store package
 * deliberately keep zero external dependencies (node_modules cannot be resolved inside a profile),
 * and a named route is the smallest stable seam.
 * HTTP calls require the Host owner; Origin checks remain additional guards.
 */
import { fileURLToPath } from 'node:url'
import { resolve, join } from 'node:path'
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs'
import { homedir } from 'node:os'
import { versionIsNewer } from '../update-state.js'
import { dispatch, dispatchAsync } from './store-core.js'
import { allowOwnerRequest, primeOwnerScope, allowPluginRequest, hostTrustedHosts, trustedHostnames } from '../owner-admission.js?panel=713'
import { resolveWithinRoots } from '../checked-path.js'
/* 技能可用性判定与 redteam_preflight 共用同一份实现（环境变量 / 本机路径 / 占位符） */
import { checkSkill, officialSkillSummaries, skillLibraryOf, summarizeSkills } from './skill-availability.js'
import { maxAgentsOf, maxAgentsSourceOf, saveMaxAgents, DEFAULT_MAX_AGENTS, MAX_AGENTS_LIMIT } from './settings.js'
import {
  loadPlatformConfig, mergeConfigEnv, redteamRoot, envAdaptStatus, markEnvAdaptSkip,
  platformSummary, savePlatformConfig, assignToolkitFolder,
} from './platform-config.js'

/** DSH_HOME: an explicit environment variable wins; on Windows HOME is often empty, so fall back to homedir(). */
function dshHomeOf() {
  if (process.env.DSH_HOME) return process.env.DSH_HOME
  return join(homedir(), '.dsh')
}

/**
 * Candidate directories for this package's bundled skills.
 * When the desktop side loads through a profile/node_modules symlink, building a relative path
 * from import.meta.url alone can point at a non-existent location (paths with spaces, an
 * unresolved junction); so probe several routes and realpath them.
 * packagePaths is not imported from index.js, to avoid dragging the cordis plugin entry around.
 */
/** The two possible sources of `$DSH_HOME` (the plugin process env and the home used by the host's dshHomePath can diverge). */
function dshHomeCandidates() {
  const out = []
  const push = (p) => { if (p && !out.includes(p)) out.push(p) }
  push(process.env.DSH_HOME)
  push(join(homedir(), '.dsh'))
  return out
}

function resolvePluginSkillsDir() {
  const candidates = []
  try {
    const root = fileURLToPath(new URL('../..', import.meta.url))
    candidates.push(join(root, 'skills', 'redteam'))
  } catch { /* ignore */ }
  try {
    candidates.push(resolve(fileURLToPath(new URL('../../skills/redteam/', import.meta.url))))
  } catch { /* ignore */ }
  /* Where installBundledSkills writes: skills can still be listed when the in-package path is dead. Probe both candidate homes. */
  for (const home of dshHomeCandidates()) {
    candidates.push(join(home, 'redteam', 'skills'))
    for (const profile of ['desktop', 'web', 'headless']) {
      candidates.push(join(home, 'profiles', profile, 'node_modules', 'dsh-purge', 'skills', 'redteam'))
    }
  }
  /* Do not scan the official $DSH_HOME/skills: skills are only recognized from this package / the synced copy (consistent with the upstream plugin's in-package distribution). */
  for (const raw of candidates) {
    if (!raw) continue
    try {
      if (!existsSync(raw)) continue
      const real = realpathSync(raw)
      const md = readdirSync(real).filter((f) => f.endsWith('.md'))
      if (md.length > 0 || /skills[/\\]redteam$/i.test(real) || /[/\\]skills$/i.test(real)) return real
    } catch { /* try next */ }
  }
  return null
}

const PLUGIN_SKILLS_DIR = resolvePluginSkillsDir()

function readOfficialSkill(name) {
  if (typeof name !== 'string' || name.length === 0) return { ok: false, error: 'name required' }
  const found = officialSkillSummaries().find((skill) => skill.name === name)
  if (!found) return { ok: false, error: 'skill not found: ' + name }
  return {
    ok: true,
    name: found.name,
    description: found.description,
    whenToUse: '',
    provider: 'dsh',
    source: 'official',
    path: found.path,
    content: found.content,
    library: 'official',
  }
}

function officialCatalogItems() {
  return officialSkillSummaries().map((skill) => ({
    name: skill.name,
    description: skill.description,
    whenToUse: '',
    provider: 'dsh',
    source: 'official',
    dir: skill.resourceBase && skill.resourceBase.path,
    path: skill.path,
    modelInvocable: true,
    userInvocable: true,
    fromPlugin: false,
    library: 'official',
    availability: 'listed',
    problems: [],
    needs_user: [],
  }))
}

function withBothLibraries(payload) {
  if (!payload || payload.ok === false || !Array.isArray(payload.items)) return payload
  const redteam = payload.items.map((item) => Object.assign({ library: 'redteam' }, item, {
    library: item.library === 'official' ? 'official' : 'redteam',
  }))
  const seen = new Set(redteam.filter((item) => item.library === 'official').map((item) => item.name))
  const official = officialCatalogItems().filter((item) => !seen.has(item.name))
  const items = redteam.concat(official)
  return Object.assign({}, payload, {
    items,
    total: items.length,
    libraries: {
      redteam: items.filter((item) => item.library !== 'official').length,
      official: items.filter((item) => item.library === 'official').length,
    },
  })
}
/** Directory comparison must be normalized: the registry reports `/a/b/skills` while a
 * URL-built path may carry a trailing slash. */
const sameDir = (a, b) => {
  if (a === null || b === null) return false
  try {
    const left = existsSync(a) ? realpathSync(a) : resolve(a)
    const right = existsSync(b) ? realpathSync(b) : resolve(b)
    return left === right
  } catch {
    try { return resolve(a) === resolve(b) } catch { return false }
  }
}

/** Cordis plugin name. */
export const name = 'dsh-purge-redteam-ui'

/**
 * Hard dependencies are limited to the asset store + HTTP.
 * skills / agentPresets are often later in the ordering or named differently on the desktop side;
 * declaring them as hard dependencies would make the whole `/redteam/api` fail to mount, and the
 * skill library / knowledge base / SQLite would all become unreadable in the UI.
 */
export const inject = ['webServer']

/** Request body cap (asset imports can be fairly large). */
const MAX_BODY_BYTES = 8 * 1024 * 1024

/* ---------------------------------------------------------- Version and update */

/** 本插件包身份（由 store 壳读取 package.json 后挂上；读不到则报"未知版本"）。 */
function pluginIdentity(ctx) {
  const store = ctx.redteam
  const info = store && store.plugin ? store.plugin : null
  return {
    name: (info && info.name) || 'dsh-purge',
    version: (info && info.version) || null,
    description: (info && info.description) || '',
    homepage: (info && info.homepage) || null,
  }
}

/**
 * profile directory: for DSH, `ctx.baseUrl` is exactly that (the base of
 * loader.internal.import(name, profileDir)).
 * ⚠️ `ctx.baseUrl` is actually a `file:///...` URL —— passing it straight to join/existsSync
 *    appends `node_modules` after the URL, `updatePreflight` then judges `devLinked` as true
 *    forever, and afterwards the panel's "Update" button stays greyed out permanently. It must be
 *    converted back to a system path with fileURLToPath.
 */
function profileDirOf(ctx) {
  try {
    const raw = ctx && typeof ctx.baseUrl === 'string' ? ctx.baseUrl : ''
    if (raw) return raw.startsWith('file://') ? fileURLToPath(raw) : raw
  } catch { /* ignore: fall back to the default path if conversion fails */ }
  return join(dshHomeOf(), 'profiles', 'web')
}

/**
 * Environment adaptation ops: the panel's EnvTab reads and writes `$DSH_HOME/redteam/config.json`.
 * @returns A JSON result, or undefined meaning this is not that op.
 */
function handlePlatformOp(store, request) {
  const op = request && request.op
  if (op !== 'platformConfigGet' && op !== 'platformConfigSave' && op !== 'platformAssignToolkit'
    && op !== 'platformEnvAdaptStatus' && op !== 'platformEnvAdaptSkip') {
    return undefined
  }
  const root = (store && store.root) || redteamRoot()
  // EnvAdaptSendGate polls for readiness / "configure later"; without this branch the front end can never get ready.
  if (op === 'platformEnvAdaptStatus') return Object.assign({ ok: true }, envAdaptStatus(root))
  if (op === 'platformEnvAdaptSkip') {
    return Object.assign({ ok: true }, markEnvAdaptSkip(root, request.skip === undefined ? true : !!request.skip))
  }
  if (op === 'platformConfigGet') return platformSummary(root)
  if (op === 'platformConfigSave') {
    savePlatformConfig(request.config || {}, root)
    return platformSummary(root)
  }
  return assignToolkitFolder(request.dir, root)
}

/** Read the profile's package.json (dependency declarations + dsh.profile.bundles). */
function readProfilePackage(dir) {
  try {
    return JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
  } catch { return null }
}

/** Package manager: use pnpm when the profile has pnpm-lock / pnpm-workspace, otherwise npm. */
function packageManagerOf(dir) {
  if (existsSync(join(dir, 'pnpm-lock.yaml')) || existsSync(join(dir, 'pnpm-workspace.yaml'))) return 'pnpm'
  return 'npm'
}

/**
 * Update preflight: whether a released version is installed (whether this package name resolves
 * inside the profile) and whether any agents are running (an update restarts dsh web, which would
 * interrupt them).
 */
async function updatePreflight(ctx) {
  const dir = profileDirOf(ctx)
  const pkg = pluginIdentity(ctx)
  const profilePkg = readProfilePackage(dir)
  const deps = (profilePkg && profilePkg.dependencies) || {}
  const declared = typeof deps[pkg.name] === 'string' ? deps[pkg.name] : null
  const installedDir = join(dir, 'node_modules', pkg.name)
  const blockers = []
  const notes = []

  /* ① Development mode (source symlink): the profile has no such package name → the package manager cannot update it */
  const devLinked = declared === null && !existsSync(join(installedDir, 'package.json'))
  if (devLinked) {
    blockers.push('This is a **development-mode install** (the profile dependencies do not list ' + pkg.name + '; it is a source symlink / manual mount), so a package-manager update does not apply.')
    notes.push('In development mode, upgrade inside this repository: `git pull && npm run build:client`, then restart DeepSeek Harness.')
  }

  /* ② Agents are running: a restart would interrupt them */
  let running = []
  try {
    const subagents = ctx.get('subagents')
    const sessions = ctx.get('sessions')
    if (subagents !== undefined && subagents !== null && sessions !== undefined && sessions !== null && typeof sessions.list === 'function') {
      const roots = sessions.list().filter((s) => {
        const header = s && s.header
        return header && (header.parentSession === undefined || header.parentSession === null)
      })
      for (const root of roots) {
        try {
          const kids = await subagents.listChildren(root.id)
          for (const k of Array.isArray(kids) ? kids : []) {
            if (k && k.kind === 'child' && k.activity === 'running') running.push({ session: String(root.id), label: k.label || String(k.id) })
          }
        } catch { /* one unreadable session does not affect the others */ }
      }
    }
  } catch { /* do not block when the registry is unavailable (it only means one layer of protection is missing) */ }
  if (running.length > 0) {
    blockers.push(running.length + ' agents are running (' + running.map((r) => r.label).join(', ') + '): updating restarts the current host and will interrupt them. Wait for them to finish.')
  }
  return { dir, declared, packageManager: packageManagerOf(dir), devLinked, running, blockers, notes }
}

async function checkLatest() {
  try {
    const { publishedRelease } = await import('../community.js')
    const { version } = await publishedRelease()
    return { ok: true, latest: version }
  } catch {
    return { ok: false, error: 'Could not verify the latest official release; retry from the Purge Maintenance page.' }
  }
}

/** 读取完整请求体；超过上限即中断。 */
function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    let settled = false
    const done = (fn, arg) => { if (!settled) { settled = true; fn(arg) } }
    req.on('data', (chunk) => {
      if (settled) return
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        // destroy with an Error → the socket RSTs immediately, the client stops sending, and both ends are cleaned up.
        const err = new Error('request body too large')
        done(reject, err)
        try { req.destroy(err) } catch { /* ignore */ }
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => done(resolve, Buffer.concat(chunks).toString('utf8')))
    req.on('error', (err) => done(reject, err))
  })
}

/** The unified JSON response. */
function sendJson(res, status, value) {
  const body = JSON.stringify(value)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
  })
  res.end(body)
}

/** Skill availability cache: `{ at, scope, byName: Map }`; reused within 30 seconds. */
let skillAvailabilityCache = null
const SKILL_AVAILABILITY_TTL_MS = 30000

/**
 * Get a Cordis service safely: without inject, ctx.get / property access both throw, and that must
 * not bubble up as a 400.
 */
function softService(ctx, name) {
  if (!ctx) return undefined
  try {
    if (typeof ctx.get === 'function') return ctx.get(name)
  } catch { /* not injected */ }
  try {
    return ctx[name]
  } catch { /* proxy throw */ }
  return undefined
}

/**
 * Availability of each skill (read the body → shared judgement module).
 * @param skillsSvc - The already-acquired skills service (may be null).
 * @param list - The return of `skills.list()` (SkillSummary[]).
 * @param scope - The current scope.
 * @param force - When true, skip the fast cache.
 */
async function skillAvailabilityOf(skillsSvc, list, scope, force) {
  const now = Date.now()
  // The scope signature is part of the cache key: switching presets changes the scope, and an old cache entry could correspond to the wrong availability snapshot.
  const scopeSig = scope == null ? '' : String(scope)
  if (!force && skillAvailabilityCache !== null
    && now - skillAvailabilityCache.at < SKILL_AVAILABILITY_TTL_MS
    && skillAvailabilityCache.size === list.length
    && skillAvailabilityCache.scope === scopeSig) {
    return { at: skillAvailabilityCache.at, cached: true, byName: skillAvailabilityCache.byName }
  }
  const rootsWith = new Map()
  for (const x of list) {
    const dir = x.resourceBase && x.resourceBase.kind === 'directory' ? x.resourceBase.path : null
    if (dir === null) continue
    if (!rootsWith.has(x.name)) rootsWith.set(x.name, [])
    if (!rootsWith.get(x.name).includes(dir)) rootsWith.get(x.name).push(dir)
  }
  const byName = new Map()
  for (const summary of list) {
    let def
    try {
      def = skillsSvc && typeof skillsSvc.get === 'function'
        ? await skillsSvc.get(summary.name, { scope })
        : undefined
    } catch { def = undefined }
    const path = def && typeof def.path === 'string'
      ? def.path
      : (summary.resourceBase && summary.resourceBase.kind === 'directory' ? summary.resourceBase.path : null)
    const root = summary.resourceBase && summary.resourceBase.kind === 'directory' ? summary.resourceBase.path : null
    const verdict = checkSkill({ name: summary.name, content: def && def.content, path, root },
      { env: mergeConfigEnv(process.env, loadPlatformConfig(redteamRoot())), sameNameIn: rootsWith.get(summary.name) || [] })
    byName.set(summary.name, verdict)
  }
  skillAvailabilityCache = { at: now, scope: scope == null ? '' : String(scope), size: list.length, byName }
  return { at: now, cached: false, byName }
}

/**
 * Skill catalog: the desktop side reads this package's `skills/redteam/*.md` by default;
 * the native registry is only used when both skills and agentPresets are available.
 */
async function handleSkillOp(ctx, request) {
  if (request.op !== 'skillCatalog' && request.op !== 'skillRead') return undefined
  if (request.op === 'skillRead') {
    const name = request.name
    if (typeof name !== 'string' || !name.trim()) return { ok: false, error: 'name required' }
    if (name === '.' || name.includes('..') || /[\x00-\x1f\x7f/\\:]/.test(name)) {
      return { ok: false, error: 'invalid skill name' }
    }
  }

  /* On the desktop side "without inject" must never bubble: always softService + file fallback. */
  const skillsSvc = softService(ctx, 'skills')
  const presetsSvc = softService(ctx, 'agentPresets')

  let scope = null
  let registryReady = false
  if (skillsSvc && typeof skillsSvc.list === 'function' && presetsSvc) {
    const standing = presetsSvc.standingKeyFor
    if (typeof standing === 'function') {
      try {
        scope = await standing.call(presetsSvc, 'redteam')
        registryReady = scope != null
      } catch {
        registryReady = false
      }
    }
  }

  if (!registryReady) {
    return withBothLibraries(handleSkillOpFromPluginDir(request))
  }

  if (request.op === 'skillCatalog') {
    let list = []
    try {
      list = await skillsSvc.list({ scope })
    } catch {
      list = []
    }
    if (!Array.isArray(list) || list.length === 0) {
      return withBothLibraries(handleSkillOpFromPluginDir(request))
    }
    const redteamList = list.filter((s) => skillLibraryOf(s) !== 'official')
    const availability = await skillAvailabilityOf(skillsSvc, redteamList, scope, request.refresh === true)
    const pluginDir = resolvePluginSkillsDir()
    const bySource = new Map()
    const byDir = new Map()
    const items = list.map((s) => {
      const dir = s.resourceBase && s.resourceBase.kind === 'directory' ? s.resourceBase.path : null
      const name = dir === null ? '(non-filesystem source)' : dir
      byDir.set(name, (byDir.get(name) || 0) + 1)
      bySource.set(s.source, (bySource.get(s.source) || 0) + 1)
      const library = skillLibraryOf(s) === 'official' ? 'official' : 'redteam'
      const avail = availability.byName.get(s.name)
      return {
        name: s.name,
        description: s.description,
        whenToUse: s.whenToUse || '',
        provider: s.provider,
        source: s.source,
        dir: dir,
        modelInvocable: s.invocation ? s.invocation.modelInvocable !== false : true,
        userInvocable: s.invocation ? s.invocation.userInvocable !== false : true,
        fromPlugin: sameDir(dir, pluginDir),
        library,
        availability: library === 'official' ? 'listed' : (avail ? avail.status : 'unknown'),
        problems: library === 'official' ? [] : (avail ? avail.problems : ['not checked']),
        needs_user: library === 'official' ? [] : (avail ? avail.needs_user : []),
      }
    })
    const availSummary = summarizeSkills(Array.from(availability.byName.values()))
    return withBothLibraries({
      ok: true,
      total: items.length,
      fromPlugin: items.filter((x) => x.fromPlugin).length,
      availability: {
        summary: availSummary,
        checked_at: availability.at,
        cached: availability.cached,
        broken: Array.from(availability.byName.values()).filter((x) => x.status === 'broken')
          .map((x) => ({ name: x.name, problems: x.problems, needs_user: x.needs_user })),
        note: 'Availability = the skill file exists and its body can be loaded. A missing tool, a missing key or a VPS placeholder is recorded as a gap and does not mark the whole skill unavailable.',
      },
      bySource: Array.from(bySource, ([k, n]) => ({ key: k, n })).sort((a, b) => b.n - a.n),
      byDir: Array.from(byDir, ([k, n]) => ({ key: k, n })).sort((a, b) => b.n - a.n),
      note: 'Red-team skills and official skills are kept separate. Only red-team skills get tool-path checking; official skills live in $DSH_HOME/skills and are invoked per task by the host.',
      items,
    })
  }
  if (request.library === 'official') return readOfficialSkill(request.name)
  if (typeof request.name !== 'string' || request.name.length === 0) {
    return { ok: false, error: 'name required' }
  }
  try {
    const skill = await skillsSvc.get(request.name, { scope })
    if (skill !== undefined) {
      return {
        ok: true,
        name: skill.name,
        description: skill.description,
        whenToUse: skill.whenToUse || '',
        provider: skill.provider,
        source: skill.source,
        path: skill.path || null,
        content: skill.content || '',
      }
    }
  } catch { /* fall through */ }
  return handleSkillOpFromPluginDir(request)
}

/** Build a skill catalog from this package's skills/redteam directory and run a real availability
 * check on it (without relying on host skills injection). */
function handleSkillOpFromPluginDir(request) {
  const dir = resolvePluginSkillsDir() || PLUGIN_SKILLS_DIR
  if (!dir || !existsSync(dir)) {
    return { ok: false, error: 'this package\'s skills/redteam directory does not exist, and the host skills service is unavailable' }
  }
  const files = readdirSync(dir).filter((f) => f.endsWith('.md'))
  const parseMeta = (text) => {
    const out = { description: '', whenToUse: '' }
    const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)
    if (!m) {
      const first = String(text || '').split(/\r?\n/).find((l) => l.trim()) || ''
      out.description = first.replace(/^#\s*/, '').trim()
      return out
    }
    for (const line of m[1].split(/\r?\n/)) {
      const kv = /^(\w+)\s*:\s*(.*)$/.exec(line)
      if (!kv) continue
      if (kv[1] === 'description') out.description = kv[2].trim().replace(/^['"]|['"]$/g, '')
      if (kv[1] === 'when_to_use' || kv[1] === 'whenToUse') out.whenToUse = kv[2].trim().replace(/^['"]|['"]$/g, '')
    }
    return out
  }
  /* Environment variables: process + the platform config.json (empty fields do not override) */
  const cfg = loadPlatformConfig(redteamRoot())
  const checkEnv = mergeConfigEnv(process.env, cfg)

  if (request.op === 'skillCatalog') {
    const byName = new Map()
    const items = files.map((file) => {
      const name = file.replace(/\.md$/i, '')
      const path = join(dir, file)
      let description = ''
      let whenToUse = ''
      let content = ''
      try {
        content = readFileSync(resolveWithinRoots(path, [dir]), 'utf8')
        const meta = parseMeta(content)
        description = meta.description
        whenToUse = meta.whenToUse
      } catch { /* ignore */ }
      const verdict = checkSkill(
        { name, content, path, root: dir },
        { env: checkEnv },
      )
      byName.set(name, verdict)
      return {
        name,
        description,
        whenToUse,
        provider: 'dsh-purge',
        source: 'plugin',
        dir,
        modelInvocable: true,
        userInvocable: true,
        fromPlugin: true,
        library: 'redteam',
        availability: verdict.status,
        problems: verdict.problems,
        needs_user: verdict.needs_user,
      }
    }).sort((a, b) => a.name.localeCompare(b.name))
    const availSummary = summarizeSkills(Array.from(byName.values()))
    return withBothLibraries({
      ok: true,
      total: items.length,
      fromPlugin: items.length,
      availability: {
        summary: availSummary,
        checked_at: Date.now(),
        cached: false,
        broken: Array.from(byName.values()).filter((x) => x.status === 'broken')
          .map((x) => ({ name: x.name, problems: x.problems, needs_user: x.needs_user })),
        note: 'Self-checked against this package\'s skill files (including the environment-adaptation config.json). Tool paths, keys and VPS placeholders are only recorded as gaps and do not mark the whole skill unavailable.',
      },
      bySource: [{ key: 'plugin', n: items.length }],
      byDir: [{ key: dir, n: items.length }],
      note: 'This package\'s skills/redteam has ' + items.length + ' skills; availability was checked against the bodies and this machine\'s configuration.',
      items,
    })
  }
  if (request.library === 'official') return readOfficialSkill(request.name)
  if (typeof request.name !== 'string' || request.name.length === 0) {
    return { ok: false, error: 'name required' }
  }
  const rawName = request.name
  const fileName = rawName.endsWith('.md') ? rawName : (rawName + '.md')
  let file
  try {
    file = resolveWithinRoots(join(dir, fileName), [dir])
  } catch {
    return { ok: false, error: 'invalid skill name' }
  }
  if (!existsSync(file)) return { ok: false, error: 'skill not found: ' + rawName }
  let content = ''
  try { content = readFileSync(file, 'utf8') } catch (error) {
    return { ok: false, error: error && error.message ? error.message : String(error) }
  }
  const meta = parseMeta(content)
  return {
    ok: true,
    name: request.name.replace(/\.md$/i, ''),
    description: meta.description,
    whenToUse: meta.whenToUse,
    provider: 'dsh-purge',
    source: 'plugin',
    path: file,
    content,
  }
}

/**
 * Agent concurrency status (for the "Agents" tab): read the sub-sessions that are "really running"
 * straight from the subagents registry.
 * Same convention as the tool layer's `redteam_agent_slot`, except this is read-only and takes no slot.
 * @param ctx - Plugin context.
 * @param request - `{ op: 'agentsStatus' }`.
 * @returns A JSON result, or undefined meaning this is not that op.
 */
async function handleAgentsOp(ctx, request) {
  if (request.op !== 'agentsStatus' && request.op !== 'setAgentsMax') return undefined
  const root = (() => { try { return ctx.redteam.root } catch { return undefined } })()
  if (request.op === 'setAgentsMax') {
    const next = saveMaxAgents(root, request.max)
    return {
      ok: true, max: next, source: 'settings', limit: MAX_AGENTS_LIMIT,
      note: 'Saved as ' + next + ' concurrent execution agents, **effective immediately** (task assignment is released against the new value; no need to restart dsh web).',
    }
  }
  const max = maxAgentsOf(root, process.env)
  const subagents = ctx.get('subagents')
  const sessions = ctx.get('sessions')
  if (subagents === undefined || subagents === null || sessions === undefined || sessions === null || typeof sessions.list !== 'function') {
    return { ok: false, error: 'the subagents / sessions registry is unavailable: concurrency usage cannot be read.', max }
  }
  const children = []
  try {
    const roots = sessions.list().filter((s) => {
      const header = s && s.header
      return header && (header.parentSession === undefined || header.parentSession === null)
    })
    for (const root of roots) {
      try {
        const kids = await subagents.listChildren(root.id)
        for (const k of Array.isArray(kids) ? kids : []) {
          if (k && k.kind === 'child') children.push({ parent: String(root.id), label: k.label || String(k.id), activity: k.activity, mode: k.mode })
        }
      } catch { /* skip a session that cannot be read */ }
    }
  } catch (error) {
    return { ok: false, error: 'failed to list child sessions: ' + (error && error.message ? error.message : String(error)), max }
  }
  const running = children.filter((c) => c.activity === 'running')
  return {
    ok: true, max, used: running.length, free: Math.max(max - running.length, 0),
    running: running.slice(0, 20), total_children: children.length,
    source: maxAgentsSourceOf(root, process.env),
    limit: MAX_AGENTS_LIMIT,
    default_max: DEFAULT_MAX_AGENTS,
    note: 'At most ' + max + ' execution agents at once per session (target); task assignment is sequential by default.',
  }
}

/**
 * 旧面板保留版本查询。安装统一走维护页的发行校验，不在此处启动包管理器或重启。
 * @param ctx - 插件上下文。
 * @param request - `{ op: 'version' | 'updateCheck' | 'updateApply', target? }`。
 * @returns JSON 结果，或 undefined 表示不是更新类 op。
 */
async function handleUpdateOp(ctx, request) {
  if (!['version', 'updateCheck', 'updateApply'].includes(request.op)) return undefined
  const pkg = pluginIdentity(ctx)
  if (request.op === 'updateApply') {
    return { ok: false, current: pkg.version, error: 'Use the verified GitHub release updater on the Purge Maintenance page (/dsh-purge/community).' }
  }
  const pre = await updatePreflight(ctx)
  if (request.op === 'version') {
    const check = pre.devLinked ? null : await checkLatest()
    return {
      ok: true,
      plugin: pkg,
      install: {
        mode: pre.devLinked ? 'dev' : 'package',
        dir: pre.dir,
        declared: pre.declared,
        packageManager: pre.packageManager,
      },
      latest: check && check.ok ? check.latest : null,
      updateAvailable: check && check.ok && pkg.version ? versionIsNewer(check.latest, pkg.version) : false,
      /* 本地版本比 registry 还新：本机跑的是尚未发布的开发版本。
         不区分这一种，"检查更新"会一直显示"已是最新"，把"这个版本根本没发出去"藏起来。 */
      localAhead: check && check.ok && pkg.version ? versionIsNewer(pkg.version, check.latest) : false,
      check_error: check && check.ok === false ? check.error : undefined,
      blockers: pre.blockers,
      notes: pre.notes,
      running_agents: pre.running,
    }
  }
  if (request.op === 'updateCheck') {
    const check = await checkLatest()
    if (check.ok !== true) return { ok: false, error: check.error, current: pkg.version, install: { mode: pre.devLinked ? 'dev' : 'package' } }
    const localAhead = pkg.version ? versionIsNewer(pkg.version, check.latest) : false
    return {
      ok: true, current: pkg.version, latest: check.latest,
      updateAvailable: pkg.version ? versionIsNewer(check.latest, pkg.version) : true,
      localAhead,
      install: { mode: pre.devLinked ? 'dev' : 'package', dir: pre.dir, packageManager: pre.packageManager },
      blockers: pre.blockers,
      notes: pre.notes.concat(localAhead
        ? ['The local version (' + pkg.version + ') is newer than the latest release on GitHub (' + check.latest + '): '
           + 'this machine is running an unreleased development build.']
        : []),
      running_agents: pre.running,
    }
  }
}

/**
 * @param ctx - Plugin context (redteam / webServer / skills / agentPresets are already guaranteed available).
 */
export function apply(ctx) {
  if (pauseState(ctx).paused) return;
  // The store deliberately does not start in a paused profile.
  ctx.inject(['redteam'], mountUI)
}

function mountUI(ctx) {
  // This route has a separate plugin context. Bind owner authentication at
  // mount so the first request cannot race asynchronous service injection.
  primeOwnerScope(ctx)
  const store = ctx.redteam

  /* Hard safety net after a red-team session sends: reject the first step when the environment is
     not ready, so no work starts blindly */
  try {
    if (!ctx.__dshpEnvAdaptPreStep) {
      ctx.__dshpEnvAdaptPreStep = true
      const root = store && store.root ? store.root : redteamRoot()
      const hook = async (payload, next) => {
        try {
          const agent = payload && payload.agent
          const header = agent && agent.session && agent.session.header
          const preset = header && header.agentPreset
          if (preset === 'redteam') {
            const turn = Number(payload && payload.turn) || 0
            const step = Number(payload && payload.step) || 0
            if (turn <= 1 && step <= 1) {
              const status = envAdaptStatus(root)
              if (!status.ready) {
                return {
                  kind: 'reject',
                  reason: status.message
                    || 'Environment not adapted: open dsh-purge → Environment adaptation to configure tools, or confirm configuring later before sending.',
                  messages: [],
                }
              }
            }
          }
        } catch { /* a gate failure must not block */ }
        return next()
      }
      // Wrapping in ctx.effect → the hook is unbound automatically on plugin dispose, avoiding an
      // event handler that lingers and fires into unloaded code.
      // The installed flag prevents duplicate registration (cordis allows the same handler to be
      // registered repeatedly, which would fire it several times).
      ctx.effect(() => {
        let installed = false
        let disposer = null
        const install = () => {
          if (installed) return
          try {
            disposer = ctx.on('agent/pre-step', hook, { global: true, prepend: true })
            installed = true
          } catch { /* ignore */ }
        }
        install()
        queueMicrotask(install)
        const timer = setTimeout(install, 800)
        return () => {
          clearTimeout(timer)
          try { if (typeof disposer === 'function') disposer() } catch { /* ignore */ }
          delete ctx.__dshpEnvAdaptPreStep
        }
      })
    }
  } catch { /* ignore */ }

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: '/redteam/api',
    handler: async (req, res) => {
      if (!allowOwnerRequest(ctx, req, res)) return
      if (req.method !== 'POST') {
        sendJson(res, 405, { ok: false, error: 'POST only' })
        return
      }
      const trusted = trustedHostnames(ctx.webServer.host, hostTrustedHosts(ctx))
      if (!allowPluginRequest(req, res, trusted, { desktopForwarding: true })) return
      if (!/^application\/json(?:;|$)/i.test(String(req.headers['content-type'] || '').trim())) {
        sendJson(res, 415, { ok: false, error: 'Content-Type must be application/json' })
        return
      }
      try {
        const raw = await readBody(req)
        const request = raw.trim() ? JSON.parse(raw) : {}
        // Only accept explicit owner-panel actions, even on loopback.
        if (request.op === 'ordinaryInstall' || request.op === 'manageEngagements') {
          if (req.headers['x-purge-action'] !== request.op) {
            sendJson(res, 403, { ok: false, error: request.op === 'ordinaryInstall' ? 'Installing is only allowed from the current host environment page.' : 'Managing targets is only allowed from the current host.' })
            return
          }
        }
        if (request.op === 'manageEngagements') {
          sendJson(res, 200, store.manageEngagements(request))
          return
        }
        if (request.op === 'ordinaryCheck' || request.op === 'ordinaryInstall') {
          const { environmentRequest } = await import('../environment.mjs')
          sendJson(res, 200, environmentRequest(store?.root || redteamRoot(), request, run))
          return
        }
        const platformResult = handlePlatformOp(store, request)
        if (platformResult !== undefined) {
          sendJson(res, 200, platformResult)
          return
        }
        const agentsResult = await handleAgentsOp(ctx, request)
        if (agentsResult !== undefined) {
          sendJson(res, 200, agentsResult)
          return
        }
        const updateResult = await handleUpdateOp(ctx, request)
        if (updateResult !== undefined) {
          sendJson(res, 200, updateResult)
          return
        }
        let skillResult
        try {
          skillResult = await handleSkillOp(ctx, request)
        } catch (skillErr) {
          /* Never 400 when inject is missing on the desktop side: fall back to files directly */
          if (request && (request.op === 'skillCatalog' || request.op === 'skillRead')) {
            skillResult = handleSkillOpFromPluginDir(request)
            if (!skillResult || skillResult.ok === false) {
              skillResult = {
                ok: false,
                error: 'failed to read the skill: ' + (skillErr && skillErr.message ? skillErr.message : String(skillErr)),
              }
            }
          } else {
            throw skillErr
          }
        }
        sendJson(res, 200, skillResult === undefined ? await dispatchAsync(store, request) : skillResult)
      } catch (error) {
        sendJson(res, 400, { ok: false, error: error && error.message ? error.message : String(error) })
      }
    },
  }))
}
