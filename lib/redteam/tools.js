/**
 * RedTeam agent tool set (preset plane)
 *
 * These rows only register model-visible tools with `tools` and publish no service themselves, so
 * no isolate realm is needed; they resolve the host-plane `ctx.redteam` (the process-level instance
 * published by dsh-redteam-store).
 *
 * Design conventions:
 *   · All writes go through redteam_asset_add / redteam_asset_link; agents never touch SQL directly;
 *   · Every discovery carries provenance (passive|active) and tool, so the source labels in the UI are trustworthy;
 *   · **Targets are isolated per root session**: the binding key is the session's root ancestor id,
 *     and child agents inherit the parent session's target through
 *     `session.header.parentSession` —— with several sessions in parallel there is no cross-writing,
 *     and a report is never polluted by another target's results (the global "current target"
 *     pointer before v0.9.0 was exactly the root cause of the cross-writing);
 *   · Hard concurrency constraint: `redteam_agent_slot` uses the real running count from
 *     `ctx.subagents.listChildren` to enforce "at most 3 execution agents per target" and rejects
 *     outright once exceeded, rather than relying on the prompt to behave.
 */
import { createRequire } from 'node:module'
import { existsSync, realpathSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { within } from '../path-boundary.js'
import { ROLE_TITLES, PLANNER_ROLE, ROLE_ORDER } from './store-core.js'
/* There is only one implementation of the skill availability judgement: the panel's "Skill library"
   tab and this file share it (see the header comment of that file) */
import { bundledSkillSummaries, checkSkill, summarizeSkills, expandSkillPath, redteamSummariesForCheck } from './skill-availability.js'
import {
  loadPlatformConfig,
  mergeConfigEnv,
  platformSummary,
  toolkitDirOf,
} from './platform-config.js'
import { maxAgentsOf, DEFAULT_MAX_AGENTS, MAX_AGENTS_LIMIT } from './settings.js'
import { EvidenceLedger, UnknownRegistry } from './evidence-ledger.mjs'

/**
 * link: the source package is not inside the profile's node_modules tree, so a static import of
 * `@deepseek-ai/dsh-tools` fails to resolve → the preset row's fiber is undefined (never started)
 * → the whole "red team mode" is filtered out of the dropdown.
 * So createRequire from the running dsh / profile path here.
 */
function addCandidate(list, pkg) {
  if (!pkg) return
  const norm = String(pkg).replace(/\\/g, '/')
  if (!list.includes(norm)) list.push(norm)
}

// Electron supplies the running entry. argv[2] is caller data and is never a module root.
function desktopDefineTool(entry) {
  const root = realpathSync(resolve(dirname(entry), '..', '..'))
  const pkg = join(root, 'node_modules', '@deepseek-ai', 'dsh', 'package.json')
  if (!within(root, realpathSync(entry)) || !within(root, realpathSync(pkg)) ||
      JSON.parse(readFileSync(pkg, 'utf8')).name !== '@deepseek-ai/dsh') {
    throw Error('invalid desktop host')
  }
  const hostRequire = createRequire(pkg)
  const resolved = realpathSync(hostRequire.resolve('@deepseek-ai/dsh-tools'))
  const modules = join(root, 'node_modules')
  if (!within(modules, resolved)) throw Error('framework resolved outside desktop host')
  const mod = hostRequire(resolved)
  const fn = mod?.defineTool ?? mod?.default?.defineTool
  if (typeof fn !== 'function') throw Error('desktop framework does not export defineTool')
  return fn
}

function considerBin(list, bin) {
  if (!bin) return
  let text = String(bin).replace(/\\/g, '/')
  try { text = realpathSync(bin).replace(/\\/g, '/') } catch { /* if it cannot be resolved, use the original path */ }
  const needle = '/node_modules/@deepseek-ai/dsh/'
  const at = text.lastIndexOf(needle)
  if (at >= 0) addCandidate(list, text.slice(0, at + needle.length - 1) + '/package.json')
  const nm = text.lastIndexOf('/node_modules/')
  if (nm >= 0) addCandidate(list, join(text.slice(0, nm), 'node_modules', '@deepseek-ai', 'dsh', 'package.json'))
  const dir = dirname(text)
  // A user-owned copy keeps the official layout but is no longer nested under
  // node_modules/@deepseek-ai/dsh. Resolve from its verified package/bin pair.
  const ownPackage = join(dir, '..', 'package.json')
  try {
    const pkg = JSON.parse(readFileSync(ownPackage, 'utf8'))
    const entry = typeof pkg.bin === 'string' ? pkg.bin : pkg.bin?.dsh
    if (pkg.name === '@deepseek-ai/dsh' && typeof entry === 'string'
      && realpathSync(resolve(dirname(ownPackage), entry)).replace(/\\/g, '/') === text) addCandidate(list, ownPackage)
  } catch { /* other launcher layouts below */ }
  /* The npm-global argv is often …/bin/dsh, with the real package in the adjacent lib/node_modules. */
  addCandidate(list, join(dir, '..', 'lib', 'node_modules', '@deepseek-ai', 'dsh', 'package.json'))
  addCandidate(list, join(dir, '..', 'node_modules', '@deepseek-ai', 'dsh', 'package.json'))
}

function loadDefineTool() {
  const entry = process.argv[1]
  if (entry && /[/\\]out[/\\]main[/\\]host\.js$/i.test(entry)) {
    try { return desktopDefineTool(entry) }
    catch (cause) { throw new Error('dsh-purge/redteam/tools: cannot resolve @deepseek-ai/dsh-tools from host', { cause }) }
  }
  const candidates = []
  try { considerBin(candidates, process.argv[1]) } catch { /* ignore */ }
  try { considerBin(candidates, process.env.PURGE_DSH_CLI) } catch { /* ignore */ }
  const homes = [process.env.DSH_HOME, join(homedir(), '.dsh')].filter(Boolean)
  for (const home of homes) {
    addCandidate(candidates, join(home, 'package.json'))
    for (const profile of ['web', 'desktop', 'default']) {
      addCandidate(candidates, join(home, 'profiles', profile, 'package.json'))
      addCandidate(candidates, join(home, 'profiles', profile, 'node_modules', '@deepseek-ai', 'dsh', 'package.json'))
    }
  }
  addCandidate(candidates, join(process.cwd(), 'package.json'))
  addCandidate(candidates, join('D:', 'DeepSeek Harness', 'npm-global', 'node_modules', '@deepseek-ai', 'dsh', 'package.json'))
  for (const pkg of candidates) {
    try {
      if (!pkg || !existsSync(pkg)) continue
      const mod = createRequire(pkg)('@deepseek-ai/dsh-tools')
      const fn = mod && (mod.defineTool || (mod.default && mod.default.defineTool))
      if (typeof fn === 'function') return fn
    } catch { /* try next */ }
  }
  throw new Error('dsh-purge/redteam/tools: cannot resolve @deepseek-ai/dsh-tools from host')
}

const defineTool = loadDefineTool()

/** Cordis plugin name. */
export const name = 'dsh-purge-redteam-tools'

/** Hard dependency on the tool registry; `redteam` is published by the store on the host plane and soft-acquired inside the preset realm. */
export const inject = ['tools']

/** Root session id → engagementId binding (stable within a session; the agent rebinds after a process restart). */
const bindings = new Map()
let activeToolCalls = 0

/** Concurrency gate: root session id → Map(child agent key → reservation timestamp). Auto-released when the child agent finishes. */
const reservations = new Map()

/** FIFO cap: long sessions accumulate dead session ids, so bound the growth. The oldest orders are evicted (FIFO, approximately LRU). */
const BINDINGS_CAP = 500
const RESERVATIONS_CAP = 500
function capMap(m, cap) {
  const origSet = m.set.bind(m)
  m.set = (k, v) => {
    if (!m.has(k) && m.size >= cap) {
      const first = m.keys().next().value
      if (first !== undefined) m.delete(first)
    }
    return origSet(k, v)
  }
}
capMap(bindings, BINDINGS_CAP)
capMap(reservations, RESERVATIONS_CAP)

/** Concurrency cap: read settings.json → REDTEAM_MAX_AGENTS → default 3 on every call. */
function maxAgentsNow(ctx) {
  const root = (() => { try { return ctx.redteam.root } catch { return undefined } })()
  return maxAgentsOf(root, process.env)
}

/** The session resolution result for one call. */
function sessionInfoOf(exec) {
  const agent = exec && exec.agent
  const session = agent && agent.session
  if (session === undefined || session === null) return {}
  const id = session.id === undefined ? undefined : String(session.id)
  let parentId
  try {
    const header = session.header
    parentId = header && header.parentSession !== undefined && header.parentSession !== null
      ? String(header.parentSession)
      : undefined
  } catch { parentId = undefined }
  return { id: id, parentId: parentId, session: session }
}

/** Session id (kept for older call sites). */
function sessionOf(exec) {
  return sessionInfoOf(exec).id
}

/**
 * Resolve the "root session": walk parentSession all the way up to the topmost session id.
 * Child agents dispatched by the main session therefore share one binding key, while **different
 * main sessions are naturally isolated from each other**.
 * The session ids along the way are returned too, so the binding can be cached on the child sessions.
 */
function resolveRootSession(session) {
  const chain = []
  let cur = session
  let guard = 0
  while (cur !== undefined && cur !== null && guard < 64) {
    const info = sessionInfoOf({ agent: { session: cur } })
    if (info.id === undefined) break
    chain.push(info.id)
    if (info.parentId === undefined || info.parentId === '') break
    let parent
    try {
      const store = cur.store
      parent = store && typeof store.get === 'function' ? store.get(info.parentId) : undefined
    } catch { parent = undefined }
    if (parent === undefined || parent === null) {
      /* The parent session is not in memory (reclaimed / cold start): the parent id itself is a stable root key */
      return { rootId: info.parentId, chain: chain.concat([info.parentId]) }
    }
    cur = parent
    guard += 1
  }
  return { rootId: chain.length > 0 ? chain[chain.length - 1] : undefined, chain: chain }
}

/** Binding key + session chain. */
function bindingKeyOf(exec) {
  const info = sessionInfoOf(exec)
  if (info.id === undefined) return { rootId: undefined, sessionId: undefined, chain: [] }
  const resolved = resolveRootSession(info.session)
  const rootId = resolved.rootId === undefined ? info.id : resolved.rootId
  return { rootId, sessionId: info.id, chain: resolved.chain }
}

/**
 * Resolve which target this call should act on (session-isolated version).
 *
 * Order: ① explicitly passed → ② the binding on this session / parent chain → ③ the global
 * "current target" pointer
 * (only when no other session holds it; when it is held, fail and tell the caller to bind
 * explicitly, **never write across silently**).
 *
 * Throwing instead of "just picking one" is deliberate: with several sessions in parallel, picking
 * the wrong target means writing organisation A's results into organisation B's store, and B's data
 * appearing in A's report (which is exactly why multi-session isolation exists).
 */
function resolveEngagement(store, exec, explicit) {
  if (typeof explicit === 'string' && explicit.length > 0) return explicit
  const { rootId, sessionId, chain } = bindingKeyOf(exec)
  const keys = Array.from(new Set([rootId, sessionId, ...chain].filter(Boolean)))
  for (const key of keys) {
    const bound = bindings.get(key)
    if (typeof bound === 'string' && bound.length > 0) return bound
  }
  if (typeof store.activeEngagementId === 'function') {
    const active = store.activeEngagementId()
    if (active !== undefined) {
      const holder = Array.from(bindings.entries()).find(([k, v]) => v === active && !keys.includes(k))
      if (holder !== undefined) {
        throw new Error(
          'This session has not bound a target yet, and the global "current target" ' + active + ' is already held by another session; '
          + 'to avoid several sessions writing into the same target store, bind explicitly: redteam_engagement_open (create/open)'
          + ' or redteam_session_bind (bind to an existing target).',
        )
      }
      for (const key of keys) bindings.set(key, active)
      return active
    }
  }
  const list = store.listEngagements()
  if (list.length === 1) {
    for (const key of keys) bindings.set(key, list[0].id)
    return list[0].id
  }
  throw new Error('No target bound yet: call redteam_engagement_open first and pass the target organisation name')
}

/** The current session's binding (used by redteam_session_info and for panel display). */
function bindingViewOf(exec) {
  const info = sessionInfoOf(exec)
  const { rootId, chain } = bindingKeyOf(exec)
  return {
    session_id: info.id ?? null,
    parent_session: info.parentId ?? null,
    root_session: rootId ?? null,
    session_chain: chain,
    is_subagent: info.parentId !== undefined,
    bound_engagement: rootId !== undefined ? (bindings.get(rootId) ?? null) : null,
  }
}

/** A comma/whitespace separated list → a de-duplicated array. */
function splitList(value) {
  return String(value || '').split(/[,，\s]+/).map((x) => x.trim()).filter(Boolean)
}

/** Compress one asset row into a model-readable compact structure (so the whole raw store is not pushed into context). */
function compactAsset(a) {
  return {
    id: a.id,
    ip: a.ip,
    segment: a.segment_cidr,
    state: a.state,
    name: a.primary_name,
    names: a.names.map((n) => n.name),
    ports: a.ports.filter((p) => p.state === 'open')
      .map((p) => p.port + '/' + p.proto + (p.service ? ' ' + [p.service, p.product, p.version].filter(Boolean).join(' ') : '') + ' [' + p.provenance + ']'),
    fingerprints: a.fingerprints.map((f) => [f.category, f.vendor, f.product, f.version].filter(Boolean).join(' ') + ' [' + f.provenance + ']'),
    passive: a.passive,
    active: a.active,
    /* Discovery time: the moment this asset first entered this store (the panel and reports order their timelines by it) */
    discovered_at: a.discovered_at,
    first_seen: a.first_seen,
    last_seen: a.last_seen,
    test_status: a.test_status,
    priority: a.priority,
  }
}

const text = (value) => [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) }]

/** Explanation of the legal role codes (written into the tool description so the model need not guess). */
const ROLE_HINT = 'role code: ' + ROLE_ORDER.map((r) => '`' + r + '` (' + ROLE_TITLES[r] + ')').join(', ')

function bindKeysOf(exec) {
  const { rootId, sessionId, chain } = bindingKeyOf(exec)
  return Array.from(new Set([rootId, sessionId, ...chain].filter(Boolean)))
}

/** Live concurrency usage: the number of direct child sessions that are "really running" per the subagents registry. */
async function liveRunningChildren(ctx, rootSessionId) {
  const subagents = ctx.get('subagents')
  if (subagents === undefined || subagents === null || typeof subagents.listChildren !== 'function') {
    return { available: false, running: 0, error: 'the subagents registry is unavailable (the real concurrency count cannot be verified, so only reservations are counted)' }
  }
  try {
    const entries = await subagents.listChildren(rootSessionId)
    const rows = Array.isArray(entries) ? entries : []
    const running = rows.filter((e) => e && e.kind === 'child' && e.activity === 'running')
    return {
      available: true,
      running: running.length,
      running_labels: running.map((e) => e.label || e.id).slice(0, 20),
      total_children: rows.filter((e) => e && e.kind === 'child').length,
    }
  } catch (error) {
    return { available: false, running: 0, error: 'failed to list child sessions: ' + (error && error.message ? error.message : String(error)) }
  }
}

/** Reservations (the part not yet covered by the subagents registry, for example one just acquired and not yet started). */
function reservationList(rootId) {
  const map = reservations.get(rootId)
  if (map === undefined) return []
  return Array.from(map, ([key, at]) => ({ key, at }))
}

function addReservation(rootId, key) {
  if (!reservations.has(rootId)) reservations.set(rootId, new Map())
  reservations.get(rootId).set(key, Date.now())
}

function dropReservation(rootId, key) {
  const map = reservations.get(rootId)
  if (map === undefined) return false
  if (key === undefined) {
    /* Without a key, release only the earliest one (consistent with the tool description) —— clearing the whole table would release other in-flight reservations too and oversell the slots */
    let oldestKey = null
    let oldestAt = Infinity
    for (const [k, at] of map) {
      if (at < oldestAt) { oldestAt = at; oldestKey = k }
    }
    return oldestKey !== null ? map.delete(oldestKey) : false
  }
  return map.delete(key)
}

/**
 * The agent role that produced this record: an explicit value wins, otherwise it is booked to the main session by default.
 * This value is written into the store's `agent` column, and it is what the report uses to say "who did this step".
 */
function agentOf(args) {
  const raw = typeof args.agent === 'string' ? args.agent.trim() : ''
  return raw !== '' ? raw : PLANNER_ROLE
}

/** The agent parameter shared by the write tools (the role-code whitelist hint goes into the description). */
const AGENT_PARAM = {
  type: 'string',
  description: '[recommended] the role that produced this record —— ' + ROLE_HINT
    + '. The report uses it to label "who did this step"; if omitted it is booked to the main session.',
}

/**
 * Normalize exceptions thrown by the store layer into a structured failure return.
 *
 * Why this is needed: the same class of error (object not found / invalid argument) previously came
 * in two shapes —— some tools `return { ok:false, error }`, others threw directly. Given the
 * former the model can retry with different arguments; given the latter it usually abandons the
 * call outright, which makes behaviour unpredictable. Unify on the former, and **do not swallow the
 * original information**.
 * @param tool - The return value of defineTool.
 * @returns The same tool definition wrapped in a try/catch.
 */
function withStructuredErrors(tool) {
  const inner = tool.execute
  if (typeof inner !== 'function') return tool
  return Object.assign({}, tool, {
    async execute(args, exec) {
      activeToolCalls++
      try {
        return await inner(args, exec)
      } catch (error) {
        const message = error && error.message ? error.message : String(error)
        /* Argument errors (invalid value / missing required) are reported separately from "object not found", so the model can decide whether to retry or give up */
        const kind = /非法|invalid|required|不能为空|not found|不存在/i.test(message) ? 'bad_input' : 'failed'
        return JSON.stringify({
          ok: false,
          error: message,
          error_kind: kind,
          hint: kind === 'bad_input'
            ? 'This is a problem with an argument or an object identifier: check the parameter names and values (the matching *_list / *_query tool can show the real ids first), then retry after fixing it.'
            : 'The tool failed; the original error text is in the error field. Do not skip it silently — first tell the user or the commander where it is blocked.',
        }, null, 2)
      } finally { activeToolCalls-- }
    },
  })
}

export function apply(ctx) {
  let store
  try {
    store = ctx.redteam
  } catch {
    store = undefined
  }
  if (!store) {
    try { store = ctx.get('redteam') } catch { store = undefined }
  }
  if (!store) {
    ctx.logger?.warn?.('redteam-tools: host ctx.redteam unavailable — tools will report store_missing')
    store = {
      openEngagement: () => { throw new Error('redteam store unavailable') },
      listEngagements: () => [],
      stats: () => ({}),
    }
  }

  // Refuse a directory move during a tool call or while a session still owns it.
  store.engagementInUse = id => activeToolCalls > 0 || [...bindings.values()].includes(id)

  /* ── Slots are released automatically when a child agent ends (no reliance on the model remembering to call release) ──────────── */
  /* Wrapped in ctx.effect → unbound on plugin dispose, otherwise the handler lingers and hot reload doubles it. */
  ctx.effect(() => {
    let disposer = null
    try {
      disposer = ctx.on('subagent/end', (info, parent) => {
        const parentSession = parent && parent.session
        const { rootId } = bindingKeyOf({ agent: { session: parentSession } })
        const childId = info && info.id !== undefined ? String(info.id) : undefined
        if (rootId === undefined) return
        if (childId !== undefined && dropReservation(rootId, childId)) return
        /* The registry key may differ from the runId: fall back to clearing the earliest reservation by time */
        const map = reservations.get(rootId)
        if (map === undefined || map.size === 0) return
        let oldestKey
        let oldestAt = Number.POSITIVE_INFINITY
        for (const [key, at] of map) { if (at < oldestAt) { oldestAt = at; oldestKey = key } }
        if (oldestKey !== undefined) map.delete(oldestKey)
      })
    } catch { /* when the event is unavailable only auto-release is affected; manual release still works */ }
    return () => { try { if (typeof disposer === 'function') disposer() } catch { /* ignore */ } }
  })

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_engagement_open',
    description: 'Open or create a penetration-test target (by organisation name) and bind **the current session** to it (child agents inherit it automatically). Every later asset tool acts on it by default. If the target already exists its asset store is reused. What is written is this session\'s binding; the target another session is using is left untouched.',
    parameters: {
      target: { type: 'string', required: true, description: 'target organisation name, for example "Example Technologies Ltd"' },
      scope: {
        type: 'array',
        description: 'list of authorized CIDR ranges (optional: do not ask if the user did not provide it; proceed autonomously against the publicly visible asset surface)',
        items: { type: 'string' },
      },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      /* bindCurrent: false —— do not touch the global "current target" pointer: with sessions in parallel that pointer is the root cause of cross-writing */
      const engagement = store.openEngagement(args.target, args.scope, { bindCurrent: false })
      const keys = bindKeysOf(exec)
      for (const key of keys) bindings.set(key, engagement.id)
      const view = bindingViewOf(exec)
      return JSON.stringify({
        ok: true,
        engagement,
        stats: store.stats(engagement.id),
        session: view,
        note: 'Bound to this session (session isolation: other sessions\' bindings are unaffected); child agents inherit this target. '
          + (view.is_subagent ? ' Note: this session is a child agent, so it normally does not need to open one again — just inherit the parent session\'s target.' : ''),
      }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_session_bind',
    description: 'Bind an **already existing** target to the current session (use it when several sessions run in parallel: each session binds its own target, with no cross-writing). Accepts a target id or an organisation name; when omitted it lists the bindable targets.',
    parameters: {
      engagement: { type: 'string', description: 'target id or organisation name; when omitted it only lists candidates' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const list = store.listEngagements()
      const wanted = typeof args.engagement === 'string' ? args.engagement.trim() : ''
      if (wanted === '') {
        return JSON.stringify({
          ok: false,
          candidates: list.map((e) => ({ id: e.id, name: e.name, created_at: e.created_at, stats: e.stats })),
          note: 'Pass engagement (target id or organisation name) to complete the binding.',
        }, null, 2)
      }
      const hit = list.find((e) => e.id === wanted)
        || list.find((e) => String(e.name) === wanted)
        || list.find((e) => String(e.name).includes(wanted))
      if (hit === undefined) {
        return JSON.stringify({ ok: false, error: 'target does not exist: ' + wanted, candidates: list.map((e) => e.id) }, null, 2)
      }
      const keys = bindKeysOf(exec)
      for (const key of keys) bindings.set(key, hit.id)
      return JSON.stringify({
        ok: true, engagement: { id: hit.id, name: hit.name },
        session: bindingViewOf(exec),
        note: 'This session is now bound to "' + hit.name + '"; later tools and reports act on it only.',
      }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_session_info',
    description: 'Show **which target the current session is bound to** (session id, parent session, root session, binding chain). When several sessions start at once, run it first to confirm you are not cross-wired onto someone else\'s target.',
    parameters: {},
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(_args, exec) {
      const view = bindingViewOf(exec)
      const changed = view.bound_engagement !== null ? store.stats(view.bound_engagement) : null
      return JSON.stringify({
        ok: true, session: view, stats: changed,
        bindings_now: Array.from(bindings, ([k, v]) => ({ session: k, engagement: v })),
        note: 'Bindings are in-process state: after a dsh restart each session must bind once more (redteam_engagement_open / redteam_session_bind).',
      }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_preflight',
    description: '[must be run once before starting work] Platform skill and resource self-check: check each red-team skill\'s required environment variables (such as FOFA_KEY for FOFA mapping), local tools and binaries (suo5 / fscan / gogo / frp / Behinder / Godzilla / nmap / nuclei…), and external infrastructure (the VPS used for reverse shells) one by one. Returns an available/broken list plus, for each broken skill, "what is missing and how to add it". **When a key or the VPS is missing, ask the user for it directly, or switch to an alternative — do not pretend it can run.**',
    parameters: {
      include: { type: 'string', description: 'check only these skills (comma separated); when omitted all red-team skills are checked' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args) {
      let skills
      try { skills = typeof ctx.get === 'function' ? ctx.get('skills') : null } catch { skills = null }
      const plat = platformSummary()
      const cfg = loadPlatformConfig()
      /* The real sources of environment variables: process environment + $DSH_HOME/.env + platform config.json env */
      const envFile = expandSkillPath('$DSH_HOME/.env')
      const effectiveEnv = mergeConfigEnv({ ...process.env }, cfg)
      let envFileKeys = []
      try {
        if (existsSync(envFile)) {
          const { readFileSync } = await import('node:fs')
          for (const line of readFileSync(envFile, 'utf8').split('\n')) {
            /* Accept the shell idiom `export KEY=value`; strip an unquoted trailing comment (`KEY=v # note`) */
            const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line)
            if (m === null) continue
            const key = m[1]
            let raw = m[2].trim()
            if (!/^["']/.test(raw)) raw = raw.replace(/\s+#.*$/, '')
            const value = raw.replace(/^["']|["']$/g, '').trim()
            if (value === '') continue
            envFileKeys.push(key)
            if (effectiveEnv[key] === undefined || effectiveEnv[key] === '') effectiveEnv[key] = value
          }
        }
      } catch { /* an unreadable .env does not affect the main flow */ }

      const toolkit = toolkitDirOf(cfg)
      let toolkitEntries = []
      try {
        if (existsSync(toolkit)) {
          const { readdirSync } = await import('node:fs')
          toolkitEntries = readdirSync(toolkit).slice(0, 60)
        }
      } catch { /* ignore */ }

      const redteamDir = expandSkillPath('$DSH_HOME/redteam')
      const markerFile = redteamDir + '/.setup-complete'
      const setupScript = redteamDir + '/setup.sh'
      const hasMarker = existsSync(markerFile)
      const hasSetupScript = existsSync(setupScript)
      const toolkitHint = 'This plugin does not download or install tools on the user\'s behalf. On Windows, or when there is no setup.sh, fill in the paths, FOFA_KEY and VPS on the drill bench\'s "Env adapt" page; where this machine already has `$DSH_HOME/redteam/setup.sh`, let the user run `--check` themselves — an agent must not run `--yes` to download binaries.'
      let fofaKey = effectiveEnv.FOFA_KEY || ''
      const vpsKey = effectiveEnv.REDTEAM_VPS_KEY || (toolkit + (plat.runtime.windows ? '\\vps\\id_rsa' : '/vps/id_rsa'))
      const vpsHost = effectiveEnv.REDTEAM_VPS_HOST || ''
      const hasVps = existsSync(vpsKey)
      const missing = []
      if (fofaKey === '') missing.push('FOFA_KEY (asset mapping: fill it in on the "Env adapt" page, or write it into $DSH_HOME/.env)')
      if (!hasVps) {
        missing.push(plat.runtime.windows
          ? 'VPS private key (fill the REDTEAM_VPS_KEY path and REDTEAM_VPS_HOST on the "Env adapt" page; Windows does not rely on setup.sh)'
          : 'VPS login method —— put the private key at ' + vpsKey + ' and set REDTEAM_VPS_HOST (see the redteam-setup skill, or the drill bench\'s "Env adapt")')
      }
      const fofaShown = fofaKey.length > 8 ? fofaKey.slice(0, 4) + '…' + fofaKey.slice(-4) : '(configured)'
      const runtimeHint = plat.runtime.windows
        ? 'Currently **adapting for Windows**: configure tool paths / search directories and FOFA/VPS on the drill bench\'s "Env adapt" page; do not assume Kali or `bash setup.sh` exist. Using a dedicated exercise machine is still recommended — do not leave private keys and scanners on your everyday office machine.'
        : 'This mode should run inside a **Kali VM dedicated to exercises**, not on your everyday office computer / host machine'
          + ' (VPS private keys and WebShell templates land on this machine, and scanning traffic also leaves through your usual egress IP; the VM can be discarded whole once the exercise is done).'

      let checked = []
      let allBroken = []
      let allAvailable = []
      let broken = []
      let available = []
      let only = splitList(args.include)
      let unknownIncludes = []

      const bundledSkills = bundledSkillSummaries()
      const skillsMissing = skills === undefined || skills === null || typeof skills.list !== 'function'
      if (skillsMissing && bundledSkills.length === 0) {
        /* The desktop side often has no skills inject: still return platform tool probes, so the whole preflight is not wasted */
        const toolMissing = (plat.tools.items || []).filter((t) => !t.path).map((t) => t.id)
        if (toolMissing.length) {
          missing.push('unresolved tools (fill in paths or add search directories on "Env adapt"): ' + toolMissing.slice(0, 12).join(', '))
        }
        const onboarding = {
          complete: hasMarker && missing.length === 0,
          runtime_hint: runtimeHint,
          first_run: !hasMarker,
          marker: { path: markerFile, exists: hasMarker },
          setup_script: { path: setupScript, exists: hasSetupScript },
          toolkit_hint: toolkitHint,
          configured: {
            fofa_key: fofaKey === '' ? 'missing' : 'configured(' + fofaShown + ')',
            vps_key: hasVps ? 'configured(' + vpsKey + ')' : 'missing',
            vps_host: vpsHost,
            env_file: { path: envFile, exists: existsSync(envFile), keys: envFileKeys },
            platform_config: { path: cfg.path, exists: !!cfg.exists },
          },
          missing,
        }
        return JSON.stringify({
          ok: missing.length === 0 && toolMissing.length === 0,
          onboarding,
          platform: plat,
          toolkit: { dir: toolkit, exists: existsSync(toolkit), entries: toolkitEntries, hint: toolkitHint },
          skills_root_hint: 'The host skills service is unavailable: the skill-body check was skipped and only platform tool probes are returned. Configure paths on "Env adapt".',
          next: plat.runtime.windows
            ? 'Open the drill bench\'s "Env adapt": ① fill binDirs (your tool folder) or each tools path ② fill FOFA_KEY / VPS ③ save, then run preflight again. Do not download tools for the user.'
            : (hasSetupScript
              ? 'The user can run bash "$DSH_HOME/redteam/setup.sh" --check themselves, or fill paths in by hand on "Env adapt". Do not let an agent download tools.'
              : 'There is no setup.sh on this machine, which is normal. Fill paths in by hand on the drill bench\'s "Env adapt", or configure item by item following the redteam-setup skill.'),
        }, null, 2)
      }

      let summaries = []
      let fromBundle = skillsMissing
      let scoped = false
      if (fromBundle) {
        summaries = bundledSkills
      } else {
        try {
          let scope = null
          try {
            const presets = typeof ctx.get === 'function' ? ctx.get('agentPresets') : null
            if (presets && typeof presets.standingKeyFor === 'function') {
              scope = await presets.standingKeyFor('redteam')
            }
          } catch { scope = null }
          scoped = scope != null
          const listed = scoped ? await skills.list({ scope }) : await skills.list()
          summaries = redteamSummariesForCheck(listed, bundledSkills, scoped)
          fromBundle = summaries.every((item) => item && item.library === 'redteam' && item.content)
        } catch (error) {
          if (bundledSkills.length === 0) {
            return JSON.stringify({ ok: false, error: 'failed to read the skill catalog: ' + (error && error.message ? error.message : String(error)), platform: plat }, null, 2)
          }
          summaries = bundledSkills
          fromBundle = true
        }
      }
      summaries = redteamSummariesForCheck(summaries, bundledSkills, scoped)
      const wanted = summaries.filter((s) => only.length === 0 || only.includes(s.name))
      /* With include, only the named skills are checked: otherwise ok gets dragged to false by unrelated broken ones and the model thinks the target skill is broken */
      const toCheck = only.length > 0 ? wanted : summaries
      unknownIncludes = only.filter((n) => !summaries.some((s) => s.name === n))
      const rootsWith = new Map()
      for (const x of summaries) {
        const dir = x.resourceBase && x.resourceBase.kind === 'directory' ? x.resourceBase.path : null
        if (dir === null) continue
        if (!rootsWith.has(x.name)) rootsWith.set(x.name, [])
        if (!rootsWith.get(x.name).includes(dir)) rootsWith.get(x.name).push(dir)
      }
      for (const summary of toCheck) {
        let def
        if (!fromBundle && skills && typeof skills.get === 'function') {
          try { def = await skills.get(summary.name) } catch { def = undefined }
        }
        const path = def && typeof def.path === 'string'
          ? def.path
          : (typeof summary.path === 'string'
            ? summary.path
            : (summary.resourceBase && summary.resourceBase.kind === 'directory' ? summary.resourceBase.path : null))
        const root = summary.resourceBase && summary.resourceBase.kind === 'directory' ? summary.resourceBase.path : null
        const content = def && typeof def.content === 'string' && def.content.trim() !== ''
          ? def.content
          : summary.content
        const verdict = checkSkill({ name: summary.name, content, path, root },
          { env: effectiveEnv, sameNameIn: rootsWith.get(summary.name) || [] })
        checked.push(Object.assign({}, verdict, {
          title: summary.description,
          path,
          when_to_use: summary.whenToUse || '',
          /* Must stay in lockstep with the labels produced by skill-availability.js */
          needs_user: verdict.needs_user.map((n) => (n.startsWith('environment variable')
            ? n + (plat.runtime.windows ? ' (can be filled in on the "Env adapt" page)' : ' (export it once you have it and restart dsh web)')
            : n === 'VPS address' || n === 'VPS hostname'
              ? n + ' for reverse shells / payload delivery (it is still a placeholder in the skill)'
              : n)),
        }))
      }
      allBroken = checked.filter((s) => s.status === 'broken')
      allAvailable = checked.filter((s) => s.status === 'available')
      const shown = (x) => only.length === 0 || only.includes(x.name)
      broken = allBroken.filter(shown)
      available = allAvailable.filter(shown)
      const toolMissing = (plat.tools.items || []).filter((t) => !t.path)
      if (toolMissing.length) {
        missing.push('unresolved local tools (fill paths on "Env adapt"): ' + toolMissing.slice(0, 10).map((t) => t.id).join(', '))
      }
      const needsUser = Array.from(new Set(broken.flatMap((s) => s.needs_user)))
      const onboarding = {
        complete: hasMarker && missing.length === 0 && allBroken.length === 0,
        runtime_hint: runtimeHint,
        first_run: !hasMarker,
        marker: { path: markerFile, exists: hasMarker },
        setup_script: { path: setupScript, exists: hasSetupScript },
        toolkit_hint: toolkitHint,
        configured: {
          fofa_key: fofaKey === '' ? 'missing' : 'configured(' + fofaShown + ')',
          vps_key: hasVps ? 'configured(' + vpsKey + ')' : 'missing',
          vps_host: vpsHost,
          env_file: { path: envFile, exists: existsSync(envFile), keys: envFileKeys },
          platform_config: { path: cfg.path, exists: !!cfg.exists },
        },
        missing,
      }
      let next
      if (plat.runtime.windows && (!hasMarker || missing.length > 0 || allBroken.length > 0)) {
        next = 'Windows: open the drill bench\'s "Env adapt" to configure toolkit/binDirs/tools paths and FOFA/VPS, save, then run redteam_preflight again; when a skill body lacks a path, prefer the already-resolved absolute tool path.'
      } else if (!hasMarker && !hasSetupScript) {
        next = 'First use, and this machine has no setup script ' + setupScript + ' (which is normal, not a fault). '
          + toolkitHint + ' List onboarding.missing to the user in one go; if it cannot be filled, state the degradation: without FOFA use crt.sh / passive DNS, without a VPS only produce results that need no foothold.'
      } else if (!hasMarker) {
        next = '**First use**: have the user run `bash ' + setupScript + ' --check` themselves, or open the drill bench\'s "Env adapt". Do not let an agent run --yes to download tools.'
      } else if (missing.length > 0) {
        next = 'There are gaps: list onboarding.missing to the user in one go. On Windows or without setup.sh go through "Env adapt"; even with the script, only let the user run it — do not download tools for them.'
      } else if (allBroken.length > 0) {
        next = 'List the needs_user entries from broken to the user in one go; state the degradation plan if they cannot be filled.'
      } else {
        next = 'Everything is available; work can start.'
      }

      const summary = summarizeSkills(checked)
      return JSON.stringify({
        /* include mode: ok reflects only the checked skills that were named; mapping key/VPS and other missing entries are unrelated and are downgraded to reference so they do not drag ok down */
        ok: allBroken.length === 0 && (only.length > 0 || missing.length === 0),
        include: only.length > 0 ? { requested: only, unknown: unknownIncludes, note: 'ok covers only the named skills; onboarding.missing is global reference material and does not affect this ok' } : undefined,
        all_checked: { registry_total: summaries.length, checked: checked.length, broken: allBroken.length, available: allAvailable.length },
        onboarding,
        platform: plat,
        summary,
        checked: checked.length,
        available: available.map((s) => s.name),
        broken: broken.map((s) => ({ name: s.name, problems: s.problems, needs_user: s.needs_user,
          fixes: (s.issues || []).map((i) => i && i.fix).filter(Boolean),
          fix_note: 'The fix steps are carried out by the user (or through the "Env adapt" page); do not download/install tools yourself.' })),
        unknown: checked.filter((s) => s.status === 'unknown').map((s) => s.name),
        toolkit: { dir: toolkit, exists: existsSync(toolkit), entries: toolkitEntries, hint: toolkitHint },
        skills_root_hint: 'Only red-team skills are checked here. Official skills live in $DSH_HOME/skills and are not judged unavailable by red-team tool paths.',
        next,
        needs_user_flat: needsUser,
        wanted_count: wanted.length,
      }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_agent_slot',
    description: '[use before and after assigning work in the main session] Concurrency gate for execution agents: **at most 3 running at once** per target (configurable via REDTEAM_MAX_AGENTS). action=status shows how many slots remain and who is running; action=acquire takes a slot (a full gate rejects outright, **do not retry or force one in**); action=release frees one (the server side releases automatically when a child agent ends).',
    parameters: {
      action: { type: 'string', required: true, enum: ['status', 'acquire', 'release'], description: 'status to view / acquire to take / release to free' },
      label: { type: 'string', description: 'task label on acquire, for example "recon: main domain and class C range"' },
      key: { type: 'string', description: 'on release, the key to free (when omitted the earliest reservation is freed)' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const { rootId, sessionId } = bindingKeyOf(exec)
      const owner = rootId ?? sessionId
      if (owner === undefined) {
        return JSON.stringify({ ok: false, error: 'cannot obtain a session id: concurrency cannot be counted (confirm the tool call carries an agent context).' }, null, 2)
      }
      const live = await liveRunningChildren(ctx, owner)
      const reserved = reservationList(owner)
      /* Child sessions marked running in the registry already include those in flight; reservations are the part "just taken and not yet in the registry",
         so take the larger of the two — that avoids double counting without undercounting */
      const used = Math.max(live.running, reserved.length)
      const cap = maxAgentsNow(ctx)
      const free = Math.max(cap - used, 0)
      const base = {
        ok: true, max: cap, used, free,
        running_from_registry: live.running,
        running_labels: live.running_labels ?? [],
        reservations: reserved,
        registry_available: live.available,
        registry_note: live.available ? undefined : live.error,
      }
      if (args.action === 'status') {
        return JSON.stringify(Object.assign(base, {
          hint: free === 0
            ? 'The gate is full: wait for the existing agents to report before assigning more (assigning one at a time and advancing in order is the steadiest rhythm).'
            : free + ' slots remain. Assign one at a time by default; parallelize only work that is genuinely independent.',
        }), null, 2)
      }
      if (args.action === 'acquire') {
        if (free <= 0) {
          return JSON.stringify(Object.assign(base, {
            ok: false,
            error: 'Concurrency is full (at most ' + cap + '): no new agent can be assigned right now. Wait for the agents currently running to report, or release the ones that already finished.',
          }), null, 2)
        }
        const key = (typeof args.label === 'string' && args.label.trim() !== '' ? args.label.trim() : 'slot') + '#' + Date.now()
        addReservation(owner, key)
        return JSON.stringify(Object.assign(base, { slot: key, used: used + 1, free: Math.max(cap - used - 1, 0) }, {
          hint: 'Slot taken (' + key + '). **Remember after assigning**: the slot is auto-released when the child agent ends; if your assignment failed (for example the tool errored), free it manually with redteam_agent_slot action=release key=' + key + '.',
        }), null, 2)
      }
      const dropped = dropReservation(owner, typeof args.key === 'string' && args.key.trim() !== '' ? args.key.trim() : undefined)
      return JSON.stringify(Object.assign(base, { ok: true, released: dropped, used: Math.max(used - (dropped ? 1 : 0), 0) }), null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_asset_add',
    description: 'Write an asset and its ports/services/fingerprints into the asset store (idempotent upsert). Every discovery must state provenance: passive for passively collected, active for active probing, and fill in tool (data source or tool name).',
    parameters: {
      engagement: { type: 'string', description: 'target id; when omitted the target bound to the current session is used' },
      ip: { type: 'string', required: true, description: 'asset IP (IPv4)' },
      state: { type: 'string', description: 'live | dead | unknown, default unknown' },
      primary_name: { type: 'string', description: 'primary domain / hostname' },
      provenance: { type: 'string', required: true, enum: ['passive', 'active'], description: 'source of this discovery: passive or active' },
      tool: { type: 'string', description: 'data source or tool name, for example crt.sh / nmap / nuclei / curl' },
      discovered_at: { type: 'string', description: '[optional] discovery time of this asset (ISO, such as 2026-09-17T09:30:00Z). If omitted it is recorded as "the moment it first entered the store"; passing a data source\'s historical first-appearance time is more accurate. **Re-collection never overwrites it**.' },
      first_seen: { type: 'string', description: '[optional] first-appearance time reported by the data source / tool (recorded separately from the discovery time)' },
      names: {
        type: 'array',
        description: 'domains / certificate names associated with this asset',
        items: {
          type: 'object',
          additionalProperties: false,
          properties: {
            name: { type: 'string', required: true },
            kind: { type: 'string', description: 'domain | hostname | cert_cn, default domain' },
            provenance: { type: 'string', enum: ['passive', 'active'] },
          },
        },
      },
      ports: {
        type: 'array',
        description: 'open ports and their services/fingerprints',
        items: {
          type: 'object',
          additionalProperties: false,
          properties: {
            port: { type: 'number', required: true },
            proto: { type: 'string', description: 'tcp (default) | udp' },
            service: { type: 'string', description: 'service name, for example http / mysql' },
            product: { type: 'string', description: 'product name, for example nginx' },
            version: { type: 'string', description: 'version, for example 1.24.0' },
            banner: { type: 'string', description: 'raw banner fragment' },
            url: { type: 'string', description: 'full URL of a directly reachable web service, for example https://oa.example.com:8443/portal' },
            title: { type: 'string', description: 'web page title (from HTTP probing), for example "Seeyon OA login"' },
            provenance: { type: 'string', enum: ['passive', 'active'] },
            tool: { type: 'string' },
            fingerprints: {
              type: 'array',
              items: {
                type: 'object',
                additionalProperties: false,
                properties: {
                  category: { type: 'string', description: 'web server | middleware | framework | CMS | database | VPN gateway …' },
                  vendor: { type: 'string' },
                  product: { type: 'string' },
                  version: { type: 'string' },
                  evidence: { type: 'string', description: 'basis for the judgement, for example response header / path / banner' },
                  confidence: { type: 'number', description: '0–1' },
                },
              },
            },
          },
        },
      },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      const asset = {
        ip: args.ip, state: args.state, primary_name: args.primary_name,
        provenance: args.provenance, tool: args.tool,
        names: args.names, ports: args.ports,
        /* Discovery time: if not passed, the server records "the moment it first entered the store";
           pass the historical time a data source can give (such as FOFA's first_seen) for a more accurate report timeline */
        discovered_at: args.discovered_at,
        first_seen: args.first_seen,
      }
      const result = store.importBundle(id, { scan: { tool: args.tool, argv: ['redteam_asset_add'] }, assets: [asset] })
      const written = store.listAssets(id, { ip: args.ip, limit: 1 }).items[0]
      return JSON.stringify({
        ok: true, engagement: id, counts: result.counts,
        asset: written ? compactAsset(written) : null,
        discovered_at: written ? written.discovered_at : null,
        hint: 'The discovery time of this asset has been recorded as ' + (written && written.discovered_at ? written.discovered_at : '(unknown)')
          + '; re-collection only refreshes last_seen and does not change the discovery time.',
      }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_asset_link',
    description: 'Write a relationship edge into the asset store (shared by the graph and later lateral analysis). relation is for example resolves / exposes / contains / trusts / shares_cert.',
    parameters: {
      engagement: { type: 'string' },
      src_kind: { type: 'string', required: true, description: 'segment | asset | domain | port …' },
      src_id: { type: 'string', required: true },
      dst_kind: { type: 'string', required: true },
      dst_id: { type: 'string', required: true },
      relation: { type: 'string', required: true },
      confidence: { type: 'number' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      const result = store.importBundle(id, {
        edges: [{
          src_kind: args.src_kind, src_id: args.src_id,
          dst_kind: args.dst_kind, dst_id: args.dst_id,
          relation: args.relation, confidence: args.confidence,
        }],
      })
      return JSON.stringify({ ok: true, edges: result.counts.edges }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_asset_query',
    description: 'Search the asset store. Supports filtering by class C range, port, service, fingerprint, provenance, internal/external dimension (scope), ordering (sort) and keyword (full text, covering IP/domain/banner/service/fingerprint). Returns compact results including each asset\'s open ports and fingerprints plus its internal/external classification.',
    parameters: {
      engagement: { type: 'string' },
      cidr: { type: 'string', description: 'class C range, for example 203.0.113.0/24' },
      port: { type: 'number', description: 'open port' },
      service: { type: 'string', description: 'service/product name keyword, for example nginx' },
      fingerprint: { type: 'string', description: 'fingerprint keyword, for example Tomcat / Spring' },
      provenance: { type: 'string', enum: ['passive', 'active'], description: 'only show passive or active sources' },
      q: { type: 'string', description: 'full-text search terms (space separated, multiple terms are AND)' },
      state: { type: 'string', enum: ['live', 'dead', 'unknown'] },
      scope: { type: 'string', enum: ['internal', 'external'], description: 'internal/external dimension: internal = intranet/private address, external = reachable from the internet' },
      sort: { type: 'string', enum: ['priority', 'todo', 'ports', 'ip'], description: 'ordering: priority = easiest-to-hit first (default), todo = pending test first, ports = most ports first, ip = by IP' },
      limit: { type: 'number', description: 'maximum rows returned, default 50, maximum 200' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      const limit = Math.min(Number(args.limit) || 50, 200)
      const result = store.listAssets(id, {
        cidr: args.cidr, port: args.port, service: args.service,
        fingerprint: args.fingerprint, provenance: args.provenance,
        q: args.q, state: args.state, scope: args.scope, sort: args.sort, limit,
      })
      return JSON.stringify({
        ok: true, engagement: id, total: result.total, returned: result.items.length,
        items: result.items.map(compactAsset),
      }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_asset_get',
    description: 'Get the full detail of a single asset: every port and service, fingerprints, the collection-provenance timeline, and relationship edges. Use it to analyse one target in depth.',
    parameters: {
      engagement: { type: 'string' },
      id: { type: 'number', required: true, description: 'asset id (from a redteam_asset_query result)' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      const asset = store.getAsset(id, args.id)
      if (asset === undefined) return JSON.stringify({ ok: false, error: 'asset not found' })
      return JSON.stringify({ ok: true, asset }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_asset_stats',
    description: 'Asset-mapping overview: number of class C ranges, assets (live), open ports, services, fingerprints, passive/active provenance counts, and the breakdown per class C range.',
    parameters: { engagement: { type: 'string' } },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      return JSON.stringify({ ok: true, engagement: id, stats: store.stats(id), segments: store.listSegments(id) }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_asset_graph',
    description: 'Export the asset graph (class C range → asset → open ports, including domain resolution edges) for topology inference and lateral-movement path planning. When the node count exceeds the cap, narrow the range by class C range.',
    parameters: {
      engagement: { type: 'string' },
      cidr: { type: 'string', description: 'only take the subgraph of one class C range' },
      maxNodes: { type: 'number', description: 'node cap, default 300' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      const maxNodes = Math.min(Number(args.maxNodes) || 300, 1000)
      const graph = store.graph(id, { cidr: args.cidr })
      if (graph.nodes.length > maxNodes) {
        return JSON.stringify({
          ok: false,
          error: 'too many graph nodes (' + graph.nodes.length + ' > ' + maxNodes + '); specify cidr to narrow the range',
          segments: store.listSegments(id).map((s) => ({ cidr: s.cidr, assets: s.assets })),
        }, null, 2)
      }
      return JSON.stringify({ ok: true, engagement: id, nodes: graph.nodes, edges: graph.edges }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_role_prompt',
    description: 'Fetch the currently effective system prompt of a red-team role, for viewing only. When assigning work do not copy the full text into the task; write redteamRole: <code> on the first line of the subagent prompt and the role script enters the child session\'s system prompt.',
    parameters: {
      engagement: { type: 'string' },
      role: { type: 'string', required: true, /* The role whitelist is **derived from ROLE_ORDER**: hardcoding 4 values once missed assess,
          while the preset explicitly requires the main session to use this tool to fetch the asset-assessment role's prompt ——
          so the enum rejected it outright and the asset-assessment child agent could never get its role constraint.
          Deriving it means a newly added role can no longer be missed. */
      enum: ROLE_ORDER },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      const found = store.listPrompts(id).find((p) => p.role === args.role)
      if (found === undefined) return JSON.stringify({ ok: false, error: 'unknown role' })
      return JSON.stringify({
        ok: true, role: found.role, title: found.title,
        updated_at: found.updated_at, prompt: found.content,
      }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_roles',
    description: 'List the red-team roles and their responsibility titles (recon / vulnerability detection / exploitation / intranet penetration).',
    parameters: {},
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute() {
      return JSON.stringify({
        ok: true,
        roles: Object.entries(ROLE_TITLES).map(([role, title]) => ({ role, title })),
      }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_asset_test',
    description: 'Record the testing status of an asset: what was tested this time (`test`, append-only), what attack surface remains (`surface`, overwrite), the current test status, and whether it was blocked by a WAF. **Call it once before starting to test each asset (status=testing), and once more when finished/abandoned** —— the asset-mapping page shows "untested / testing / tested / blocked / abandoned / no attack surface" based on it. Exclusion conclusions, login-failure reasons and re-test reasons all go in `test`.',
    parameters: {
      engagement: { type: 'string' },
      asset_id: { type: 'number', description: 'asset id (choose one of asset_id / ip; asset_id wins)' },
      ip: { type: 'string', description: 'asset IP' },
      status: { type: 'string', enum: ['untested', 'testing', 'tested', 'blocked', 'abandoned', 'no_surface'], description: 'test status: untested/testing/tested/blocked/abandoned/no attack surface' },
      test: { type: 'string', description: 'what was tested this time (**appended** to the test record, for example "nmap full ports + nuclei cve templates + API IDOR"). Exclusion conclusions, login-failure reasons and re-test reasons all go here.' },
      notes: { type: 'string', description: 'compatibility alias for test (the spelling used by older prompts); same effect as test, appended to the test record as well.' },
      surface: { type: 'string', description: 'what attack surface remains testable (overwrite, for example "SMB 445 untested; web /api IDOR not done")' },
      blocked: { type: 'boolean', description: 'whether this attempt was blocked by a WAF/protection (true increments the block count by 1)' },
      updated_by: { type: 'string', description: 'recording role, for example recon / vuln-scan' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      const result = store.updateAssetTest(id, { ...args, engagement: undefined })
      return JSON.stringify({ ok: true, engagement: id, ...result }, null, 2)
    },
  })))

  /* ================================================================= Vulnerability detection */

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_vuln_add',
    description: 'Record a vulnerability finding (vulnerability-detection role). With a cve it is upserted idempotently by (asset_id, cve, target). severity: critical|high|medium|low|info; status: candidate|confirmed|false-positive|exploited|fixed. Evidence is mandatory (request/response fragments, reproduction commands, evidence file path).',
    parameters: {
      engagement: { type: 'string' },
      agent: AGENT_PARAM,
      asset_id: { type: 'number', description: 'asset id (from redteam_asset_query)' },
      cve: { type: 'string', description: 'CVE / CNVD identifier (may be omitted when there is none)' },
      title: { type: 'string', required: true, description: 'vulnerability title' },
      severity: { type: 'string', required: true, enum: ['critical', 'high', 'medium', 'low', 'info'] },
      status: { type: 'string', enum: ['candidate', 'confirmed', 'false-positive', 'exploited', 'fixed'] },
      target: { type: 'string', description: 'affected target, such as https://host:443/path or ip:port' },
      source: { type: 'string', description: 'how it was found: nuclei / sqlmap / curl / manual …' },
      confidence: { type: 'number', description: '0–1' },
      evidence: { type: 'string', description: 'evidence: request/response summary, commands, evidence file path' },
      found_by_agent: { type: 'string', description: 'finding role, default vuln-scan' },
      gained: { type: 'string', description: '[important] what privileges/results this vulnerability yielded; write short scoring-labelled tags, separating several with commas, for example "server access, intranet tunnel" / "admin backend account" / "database access"' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      const result = store.addVuln(id, { ...args, engagement: undefined, agent: agentOf(args), found_by_agent: args.found_by_agent || args.agent || 'vuln-scan' })
      return JSON.stringify({ ok: true, engagement: id, ...result, stats: store.vulnStats(id) }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_vuln_query',
    description: 'Search the vulnerability store: filter by severity, status, CVE, asset, class C range or keyword. Use it to pick targets to exploit or to check false positives.',
    parameters: {
      engagement: { type: 'string' },
      severity: { type: 'string', enum: ['critical', 'high', 'medium', 'low', 'info'] },
      status: { type: 'string', enum: ['candidate', 'confirmed', 'false-positive', 'exploited', 'fixed'] },
      cve: { type: 'string' },
      asset_id: { type: 'number' },
      cidr: { type: 'string' },
      q: { type: 'string', description: 'title/CVE/target/evidence keyword' },
      limit: { type: 'number', description: 'default 50, maximum 200' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      const result = store.listVulns(id, { ...args, engagement: undefined, limit: Math.min(Number(args.limit) || 50, 200) })
      return JSON.stringify({ ok: true, engagement: id, total: result.total, items: result.items, stats: store.vulnStats(id) }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_vuln_update',
    description: 'Update a vulnerability\'s status/severity/evidence (for example confirmed after verification, exploited after successful exploitation, false-positive for a false report).',
    parameters: {
      engagement: { type: 'string' },
      id: { type: 'number', required: true, description: 'vulnerability id' },
      status: { type: 'string', enum: ['candidate', 'confirmed', 'false-positive', 'exploited', 'fixed'] },
      severity: { type: 'string', enum: ['critical', 'high', 'medium', 'low', 'info'] },
      evidence: { type: 'string' },
      confidence: { type: 'number' },
      gained: { type: 'string', description: 'what privileges/results this vulnerability yielded (short scoring-labelled tags, separate several with commas)' },
      title: { type: 'string' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      const result = store.updateVuln(id, args.id, { status: args.status, severity: args.severity, evidence: args.evidence, confidence: args.confidence, gained: args.gained, title: args.title })
      return JSON.stringify({ ok: result.updated, engagement: id, ...result, stats: store.vulnStats(id) }, null, 2)
    },
  })))

  /* ================================================================= Exploitation / intranet penetration */

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_credential_add',
    description: 'Record a credential (exploitation / intranet-penetration role). **The password/key plaintext must be written into secret_value** —— the panel shows the plaintext directly so it can be reused at any time; also point secret_ref at the evidence file under runs/. Note: this store is local-only; never commit the store file or an export of it to any repository.',
    parameters: {
      engagement: { type: 'string' },
      agent: AGENT_PARAM,
      host: { type: 'string', required: true, description: 'owning host (IP or domain)' },
      username: { type: 'string' },
      secret_type: { type: 'string', description: 'password | hash | key | token | connection-string, default password' },
      secret_value: { type: 'string', description: '[required] credential plaintext: password / hash / private key / token / connection string' },
      secret_ref: { type: 'string', description: 'evidence reference path, for example runs/cred-vnc-10.0.0.5.txt' },
      privilege: { type: 'string', description: 'privilege level of this credential, such as admin / user / db-read' },
      asset_id: { type: 'number' },
      source: { type: 'string', description: 'source: exploit / dump / config-leak …' },
      tool: { type: 'string' },
      note: { type: 'string' },
      found_by_agent: { type: 'string' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      const result = store.addCredential(id, { ...args, engagement: undefined, agent: agentOf(args) })
      return JSON.stringify({ ok: true, engagement: id, ...result }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_shot_add',
    description: 'Register an evidence screenshot: copy the image into the target directory and associate it with a scoring point/hit (expanding the scoring point in the panel shows the image, and it is embedded in the report too). For scoring points that apply to many hosts (such as terminal access), at most 3 representative images are shown per point, so there is no need to screenshot every machine.',
    parameters: {
      engagement: { type: 'string' },
      agent: AGENT_PARAM,
      path: { type: 'string', description: 'path of the image on this machine (inside the current target directory only, relative or absolute; it may be staged in incoming/); choose one of path / data_base64' },
      data_base64: { type: 'string', description: 'image content (base64, may carry a data: prefix); use this when the screenshot tool did not write a file' },
      label: { type: 'string', description: 'image caption, for example "domain controller WEB-SHDC1 atexec output nt authority\\system"' },
      kind: { type: 'string', description: 'screenshot (on-scene capture, default) | card (an evidence excerpt card generated from records; flagged as such in the report)' },
      point_code: { type: 'string', description: 'the associated scoring point code, such as terminal-access / central-system' },
      hit_id: { type: 'number', description: 'associate with one specific scoring hit (score_hit id); given this, the image hangs on that single row only' },
      asset_id: { type: 'number' },
      target: { type: 'string', description: 'the target this image corresponds to (IP / URL)' },
      note: { type: 'string', description: 'extra note: what this image proves' },
      source_ref: { type: 'string', description: 'original source: the path the screenshot was saved to, or an evidence file under runs/' },
      captured_at: { type: 'string', description: 'capture time (ISO); the current time is used when absent' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      const result = store.addShot(id, { ...args, engagement: undefined, agent: agentOf(args) })
      return JSON.stringify({ ok: true, engagement: id, ...result }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_shot_list',
    description: 'List the registered evidence screenshots (including their scoring point, target, kind and saved file).',
    parameters: {
      engagement: { type: 'string' },
      point_code: { type: 'string' },
      hit_id: { type: 'number' },
      asset_id: { type: 'number' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      return JSON.stringify({ ok: true, engagement: id, ...store.listShots(id, {
        point_code: args.point_code, hit_id: args.hit_id, asset_id: args.asset_id,
      }) }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_shot_delete',
    description: 'Delete an evidence screenshot (along with the file on disk).',
    parameters: {
      engagement: { type: 'string' },
      id: { type: 'number', required: true, description: 'shot id (the id returned by redteam_shot_list)' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const eng = resolveEngagement(store, exec, args.engagement)
      return JSON.stringify({ ok: true, engagement: eng, ...store.deleteShot(eng, args.id) }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_credential_list',
    description: 'List the collected credentials (including the plaintext secret_value) for credential reuse and lateral movement.',
    parameters: {
      engagement: { type: 'string' },
      host: { type: 'string' },
      username: { type: 'string' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      return JSON.stringify({ ok: true, engagement: id, items: store.listCredentials(id, { host: args.host, username: args.username }) }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_access_add',
    description: 'Record a successfully obtained access session (the starting point for lateral movement). method is for example vnc/rdp/ssh/web-shell/webshell/db; privilege is for example admin/user/system.',
    parameters: {
      engagement: { type: 'string' },
      host: { type: 'string', required: true },
      username: { type: 'string' },
      method: { type: 'string', required: true, description: 'how access was obtained' },
      privilege: { type: 'string' },
      asset_id: { type: 'number' },
      session_ref: { type: 'string', description: 'session/evidence reference, for example runs/session-vnc-10.0.0.5.md' },
      note: { type: 'string' },
      found_by_agent: { type: 'string' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      const result = store.addAccess(id, { ...args, engagement: undefined })
      return JSON.stringify({ ok: true, engagement: id, ...result }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_access_list',
    description: 'List the access sessions already obtained.',
    parameters: {
      engagement: { type: 'string' },
      host: { type: 'string' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      return JSON.stringify({ ok: true, engagement: id, items: store.listAccess(id, { host: args.host }) }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_role_prompt_reset',
    description: 'Restore a role\'s system prompt to the built-in default (the newer template). Use it when an old target should pick up the latest role prompts; omitting role resets all four roles.',
    parameters: {
      engagement: { type: 'string' },
      role: { type: 'string', /* The role whitelist is **derived from ROLE_ORDER**: hardcoding 4 values once missed assess,
          while the preset explicitly requires the main session to use this tool to fetch the asset-assessment role's prompt ——
          so the enum rejected it outright and the asset-assessment child agent could never get its role constraint.
          Deriving it means a newly added role can no longer be missed. */
      enum: ROLE_ORDER },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      const result = store.resetPrompts(id, args.role)
      return JSON.stringify({ ok: true, engagement: id, ...result }, null, 2)
    },
  })))

  /* ---------- WebShell and intranet tunnels: reusable at any point during the operation, so "further in, forget the entry you already have" cannot happen ---------- */

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_sessions',
    description: '[look here before and after every decision] One-screen overview of every reusable entry currently available: live WebShells, usable intranet tunnels (with listen address and reachable segments), credentials and access sessions, plus online/offline counts. Before hitting the intranet look here first — do not reinvent the wheel and do not forget the tunnels you already have.',
    parameters: { engagement: { type: 'string' } },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      const summary = store.sessionSummary(id)
      return JSON.stringify({
        ok: true, engagement: id, totals: summary.totals,
        webshells: summary.webshells.map((w) => ({
          id: w.id, url: w.url, type: w.shell_type, pass_key: w.pass_key, privilege: w.privilege,
          status: w.status, asset_ip: w.asset_ip, last_check: w.last_check, note: w.note,
        })),
        tunnels: summary.tunnels.map((t) => ({
          id: t.id, kind: t.kind, listen: t.listen, entry: t.entry, reach: t.reach,
          entry_kind: t.entry_kind, legit: t.legit,
          status: t.status, asset_ip: t.asset_ip, command: t.command, last_check: t.last_check, note: t.note,
        })),
        hint: 'When a tunnel has status=active it can be handed straight to a scanner: -socks5 <listen> or --proxy socks5://<listen>; when a webshell has status=online connect with the corresponding client.'
          + ' Note that legit=false (entry_kind=self-only, i.e. only on your own VPS/self-hosted server) **does not count as crossing the target boundary and does not count as a breach**; legit=null means entry_kind was never declared — use redteam_tunnel_update to supply the target-side end.',
      }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_webshell_add',
    description: 'Register a live WebShell. **You must upload an encrypted Behinder (behinder) or Godzilla (godzilla) shell** —— the user connects to it directly with the corresponding client in the console, and a one-liner shell, a home-grown shell or a MemShell cannot be connected to by the user, so it does not count as a deliverable entry. shell_type may only be godzilla | behinder; if another form genuinely must be used, fill other and state why in note. Re-registering the same url+pass_key merges and refreshes it. Once registered, every role agent can reuse it — do not re-establish the same foothold.',
    parameters: {
      engagement: { type: 'string' },
      agent: AGENT_PARAM,
      url: { type: 'string', required: true, description: 'full WebShell URL' },
      shell_type: { type: 'string', description: 'godzilla | behinder; use antsword/other only for another form and explain why' },
      pass_key: { type: 'string', description: 'connection password / key (pass for a Behinder shell, key for a Godzilla shell)' },
      privilege: { type: 'string', description: 'current privilege, for example www-data / root / iis' },
      secret_ref: { type: 'string', description: 'credential/evidence reference, for example runs/ws-10.0.0.5.txt (do not write the plaintext password into the store)' },
      asset_id: { type: 'number' },
      note: { type: 'string' },
      found_by_agent: { type: 'string' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      const result = store.addWebshell(id, { ...args, engagement: undefined, status: 'online', agent: agentOf(args) })
      return JSON.stringify({ ok: true, engagement: id, ...result }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_webshell_list',
    description: 'List the registered WebShells (including online status and last check time).',
    parameters: {
      engagement: { type: 'string' },
      status: { type: 'string', description: 'online | offline | unknown' },
      asset_id: { type: 'number' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      return JSON.stringify({ ok: true, engagement: id, items: store.listWebshells(id, args) }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_webshell_update',
    description: 'Update a WebShell\'s status (deleted / dropped / privilege change) or add a note.',
    parameters: {
      engagement: { type: 'string' },
      id: { type: 'number', required: true, description: 'WebShell record id' },
      status: { type: 'string', description: 'online | offline | dead | unknown' },
      privilege: { type: 'string' },
      note: { type: 'string' },
      check_note: { type: 'string' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const eng = resolveEngagement(store, exec, args.engagement)
      const result = store.updateWebshell(eng, args.id, args)
      return JSON.stringify({ ok: true, engagement: eng, ...result }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_tunnel_add',
    description: 'Register an intranet tunnel. **Before working into the intranet you must use the suo5-tunnel skill to establish socks5 over the WebShell/HTTP (kind=suo5)**; without a tunnel, do not hand-roll intranet probing scripts. listen holds the locally usable address (such as 127.0.0.1:1080), reach holds the segments it can reach. Once registered a scanner can use -socks5 <listen> directly.\n\n**Red line: your own VPS / a server you configured yourself is not a tunnel.** A socks5, frp server or proxy opened only on your own server, having never touched the target, **does not count as crossing the target boundary and does not count as a boundary or intranet breach** (fill entry_kind=self-only for those; it is labelled "not a breach"). **The target-side end must be stated clearly**:\n· target-outbound —— the target actively connects out to us (**your own server receiving the target\'s reverse shell**, an frp/Stowaway client running on the target);\n· target-http —— through the target\'s WebShell/HTTP channel (suo5, Neo-ReGeorg, reGeorg);\n· target-agent —— forwarded through a process/session already controlled on the target (SSH -R initiated by the target, etc.).',
    parameters: {
      engagement: { type: 'string' },
      agent: AGENT_PARAM,
      kind: { type: 'string', required: true, description: 'suo5 (preferred, over WebShell/HTTP) | socks5 | ssh-r | frp | chisel | other' },
      listen: { type: 'string', required: true, description: 'local listen address host:port' },
      entry: { type: 'string', description: 'entry point: WebShell URL / jump host / command' },
      reach: { type: 'string', description: 'reachable segments, for example 10.0.0.0/8' },
      entry_kind: { type: 'string', description: '[important] what the target-side end of the channel is: target-outbound (the target\'s reverse shell to us, or an frp client running on the target) | target-http (through the target WebShell\'s suo5/Neo-ReGeorg) | target-agent (forwarded through a process already controlled on the target) | self-only (only on your own VPS/self-hosted server, **not a breach**)' },
      webshell_id: { type: 'number', description: 'which WebShell established it' },
      asset_id: { type: 'number' },
      command: { type: 'string', description: 'the establishing command, so it can be recreated' },
      pid: { type: 'string' },
      note: { type: 'string' },
      found_by_agent: { type: 'string' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      const result = store.addTunnel(id, { ...args, engagement: undefined, status: 'active', agent: agentOf(args) })
      return JSON.stringify({ ok: true, engagement: id, ...result }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_tunnel_list',
    description: 'List the registered intranet tunnels (including status, listen address, reachable segments, entry_kind and the legit verdict). **legit=false means the channel was opened only on your own VPS/self-hosted server, which does not count as crossing the target boundary and does not count as a breach**; legit=null means entry_kind was never declared.',
    parameters: {
      engagement: { type: 'string' },
      status: { type: 'string', description: 'active | down | unknown' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      return JSON.stringify({ ok: true, engagement: id, items: store.listTunnels(id, args) }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_tunnel_update',
    description: 'Update a tunnel\'s status (closed / dead / changed listen address) or supply the entry_kind verdict. Once a tunnel is done with, always mark it down and say so, to prevent later misuse. **For an old record that never declared its entry ownership (legit=null, shown as "to be confirmed" in the UI), supply the target-side end with entry_kind** —— only then does it count as breach evidence.',
    parameters: {
      engagement: { type: 'string' },
      id: { type: 'number', required: true },
      status: { type: 'string', description: 'active | down | closed | unknown' },
      listen: { type: 'string' },
      reach: { type: 'string' },
      entry: { type: 'string', description: 'entry point: WebShell URL / jump host / command' },
      entry_kind: { type: 'string', description: 'declare the target-side end: target-outbound | target-http | target-agent | self-only (only on your own server, not a breach)' },
      note: { type: 'string' },
      check_note: { type: 'string' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const eng = resolveEngagement(store, exec, args.engagement)
      const result = store.updateTunnel(eng, args.id, args)
      return JSON.stringify({ ok: true, engagement: eng, ...result }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_session_check',
    description: 'Probe the connectivity of every WebShell and tunnel (the host side really issues HTTP / TCP connections) and write the online/offline status back to the database. Run it once before starting work and once after a long task.',
    parameters: {
      engagement: { type: 'string' },
      timeoutMs: { type: 'number', description: 'per-probe timeout, default 6000ms' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      const result = await store.probeSessions(id, { timeoutMs: args.timeoutMs })
      const online = result.webshells.filter((w) => w.status === 'online').length
      const active = result.tunnels.filter((t) => t.status === 'active').length
      return JSON.stringify({
        ok: true, engagement: id, checked_at: result.checkedAt,
        summary: `WebShell online ${online}/${result.webshells.length}, tunnels usable ${active}/${result.tunnels.length}`,
        webshells: result.webshells, tunnels: result.tunnels,
      }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_attack_path',
    description: 'Export the attack graph: asset topology + vulnerability nodes + controlled assets (meta.owned). Use it for lateral-movement path planning and reporting results. When there are too many nodes, narrow the range with cidr.',
    parameters: {
      engagement: { type: 'string' },
      cidr: { type: 'string' },
      maxNodes: { type: 'number', description: 'default 400' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      const maxNodes = Math.min(Number(args.maxNodes) || 400, 1500)
      const graph = store.attackGraph(id, { cidr: args.cidr })
      if (graph.nodes.length > maxNodes) {
        return JSON.stringify({
          ok: false,
          error: 'too many graph nodes (' + graph.nodes.length + ' > ' + maxNodes + '); specify cidr to narrow the range',
          summary: graph.summary,
        }, null, 2)
      }
      return JSON.stringify({
        ok: true, engagement: id, summary: graph.summary,
        owned: graph.nodes.filter((n) => n.meta && n.meta.owned).map((n) => n.label),
        nodes: graph.nodes, edges: graph.edges,
      }, null, 2)
    },
  })))

  /* ================================================================= Domains / web assets */

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_web_list',
    description: 'List web assets (including directly reachable URLs and page titles). Before doing web penetration look here first and prefer starting from interfaces.',
    parameters: {
      engagement: { type: 'string' },
      cidr: { type: 'string' },
      limit: { type: 'number' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      const result = store.listWeb(id, { cidr: args.cidr, limit: args.limit })
      return JSON.stringify({
        ok: true, engagement: id, total: result.total,
        items: result.items.map((w) => ({
          url: w.url || ('http' + (w.port === 443 || w.port === 8443 || w.port === 9443 ? 's' : '') + '://' + w.ip + (w.port === 80 || w.port === 443 ? '' : ':' + w.port)),
          title: w.title, ip: w.ip, segment: w.segment_cidr, port: w.port,
          service: [w.service, w.product, w.version].filter(Boolean).join(' '),
          provenance: w.provenance, asset_id: w.asset_id,
        })),
      }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_domain_index',
    description: 'Aggregate assets by domain: which IPs/assets each domain is associated with. Use it to map the relationship between main domains, subdomains and class C ranges.',
    parameters: { engagement: { type: 'string' } },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      return JSON.stringify({ ok: true, engagement: id, items: store.domainIndex(id) }, null, 2)
    },
  })))

  /* ================================================================= Scoring targets */

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_score_list',
    description: 'View the scoring-target panel: every scoring point (name/category/points/achieved or not/hit evidence) and total progress. **Look here before planning each next step** and decide what to hit first by points.',
    parameters: { engagement: { type: 'string' } },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      const result = store.listScorePoints(id, {})
      /* Return grouped by the merged edition's 8 categories, so the agent sees at a glance "which categories are untouched and how much of each cap is used" */
      const groups = (result.ruleGroups || []).map((g) => ({
        category: g.name,
        items: g.tiers.length,
        points: g.points,
        cap_sum: g.capSum,
      }))
      return JSON.stringify({
        ok: true, engagement: id, summary: result.summary,
        groups,
        items: result.items.map((p) => ({
          id: p.id, code: p.code, name: p.name, category: p.category, points: p.points,
          /* The merged edition's tier description (when one row has several tiers, pass points to pick this tier's value) */
          tier: p.tier, cap: p.cap, cap_used: p.cap_used, dedup_scope: p.dedup_scope,
          scope_label: p.scope_label,
          enabled: p.enabled, achieved: p.hits.length > 0, hits: p.hits.length,
          counted: p.counted, earned: p.earned,
          /* The number of hits on this row that score nothing because of the scoring rule / an already-reached cap (treat it as a stop signal and stop farming the same row) */
          capped: p.capped,
          /* The two fields have distinct jobs: service_summary is the whole-row explanation of "why this row has hits that do not score";
             capped_reason is left for the concrete reason of an **individual hit** (in hits[]); do not pass the summary off as it. */
          capped_summary: p.service_summary,
          evidence: p.hits.map((h) => (h.target ? h.target + '：' : '') + h.evidence).slice(0, 3),
        })),
      }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_score_hit',
    description: 'Record one score. The scoring rules have been restructured to **25 items** per the "Breach and Intrusion Scoring Rules (merged edition)" (21 for obtaining privileges + 4 for breaching the network boundary, across 8 categories), '
      + 'plus 8 general rules G1–G8 that cut across every item. **Read the real code and that row\'s cap/rule with `redteam_score_list` before scoring**; do not write from memory.\n\n'
      + '**Evidence records only the result**: the target asset + what was obtained (account/password/privilege/data volume); do not write the process or path —— the process is the job of the attack-scoring chain steps. '
      + 'When it can point at "which vulnerability it was obtained with", include vuln_id and the report attaches that vulnerability\'s original request automatically.\n\n'
      + '**For multi-tier rows, pass `points` to pick this tier\'s value**: the merged edition folds several tiers of the same item into one row (for example "server host privilege" 10 normal / 50 administrator, '
      + '"domain control privilege" 50 level-1 / 20 level-2, "network device privilege" 100 normal / 200 administrator). When scoring, set `points` to the value of the tier actually hit; '
      + 'when omitted the row\'s primary-tier default is used. **The same system only scores once, at its highest privilege** (G1) —— if the normal tier was scored first and the privilege was later escalated to administrator, '
      + 'record another hit at the administrator tier (points set to the higher value) and the system will automatically displace the normal-tier row.\n\n'
      + '**Red line one: account-type scores must be verified by a real login first.** After obtaining an account/password you must use a browser (browser-automation / kimi-webbridge) or an equivalent session '
      + 'to verify a successful login and interactive page access before recording the account-privilege score —— **credentials alone do not count as obtaining an account**; anything you cannot log into goes into redteam_asset_test\'s `test` parameter.\n\n'
      + '**Red line two: an account you registered yourself does not count as a scored privilege.** Self-service registration, a user/role/backend account you created yourself, or privileges you granted yourself all do not count —— '
      + 'exercise scoring targets **accounts and privileges obtained from others that already existed**. Record those with self_created=true (keeping the process), which scores nothing, counts nothing and enters no report.\n\n'
      + '**Red line three: mind that row\'s scoring rule (G1/G3).** Every scoring point carries its own rule: '
      + '`the same system counts only once, at its highest privilege` / `the same service counts only its highest hit` / `the whole target counts only once` (network boundary breach) / `accumulates per host·card·unit` (terminals, cloud nodes, compute cards). '
      + 'Each row also has its own **cap** (for example 600 points for server hosts, 2000 for web applications, 4000 for central-control systems); once the cap is reached the same row stops accumulating (G3) —— '
      + 'the return uses warning to tell you "cap already reached / displaced", so treat it as a **stop signal**, switch to another row or another asset, and stop farming the same row.\n\n'
      + '**Data results score separately (G2)**: mail data, business data, data assets and the like are recorded separately by importance and are not mixed into privilege scores; '
      + 'evidence must state the **actual data volume** (for example "exported 1,320,000 user records").',
    parameters: {
      engagement: { type: 'string' },
      code: { type: 'string', description: 'scoring point code (or pick one of point_id / point_name); verify the real code with redteam_score_list first' },
      point_id: { type: 'number' },
      point_name: { type: 'string' },
      points: { type: 'number', description: '[required for multi-tier rows] which tier this hit scores at (for example server host privilege: 10 for normal, 50 for administrator; domain control: 50 level-1, 20 level-2). When omitted the row\'s primary-tier default is used.' },
      target: { type: 'string', description: 'target asset: URL / ip:port / hostname (**include the port**; service/system rules are judged by it)' },
      asset_id: { type: 'number', description: 'the id of the target asset in the store' },
      port: { type: 'number', description: '[recommended] which port this score falls on (rules are judged by "asset + port"; may be omitted when target already carries the port)' },
      vuln_id: { type: 'number', description: '[recommended] which vulnerability produced this score (the report attaches the original request from it)' },
      step_id: { type: 'number', description: 'the corresponding attack-chain step id (optional)' },
      evidence: { type: 'string', required: true, description: '[required] the result: what was obtained, for example "backend administrator tomcat/Tomcat@2024 (browser login verified)" / "database account root/xxx" / "exported 1.32 million user records". For multi-tier rows state the tier (such as "administrator privilege").' },
      self_created: { type: 'boolean', description: '[important] was this account/privilege **registered or created by yourself**? If so set true —— it is only a process record, scores nothing and enters no report. Do not set it for accounts/privileges obtained from others that already existed (default false).' },
      note: { type: 'string' },
      recorded_by: { type: 'string' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      const result = store.addScoreHit(id, { ...args, engagement: undefined })
      return JSON.stringify({ ok: true, engagement: id, ...result }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_score_point_save',
    description: 'Add or modify a scoring point (value/name/category/description/enabled). The user edits these in the UI too; an agent only uses it when necessary (for example upon discovering a score item the rules contain but that is not recorded). With an id it modifies, without an id it adds.',
    parameters: {
      engagement: { type: 'string' },
      id: { type: 'number', description: 'the existing scoring point id (pass it when modifying)' },
      name: { type: 'string', required: true },
      code: { type: 'string', description: 'short code (recommended when adding, so scores are easy to record)' },
      category: { type: 'string', description: 'category, such as account privilege / server privilege / database / network breach / data / core target' },
      points: { type: 'number', description: 'point value' },
      description: { type: 'string', description: 'description of the scoring condition' },
      enabled: { type: 'boolean' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      const result = store.saveScorePoint(id, { ...args, engagement: undefined })
      return JSON.stringify({ ok: true, engagement: id, ...result }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_asset_assess',
    description: 'Assess an asset\'s "ease of attack": which results it is expected to yield (account privilege / RCE / server privilege / database privilege / sensitive data / boundary breach), how high the priority is, and the reasoning. Call it once per asset when recon is wrapping up, so the commander can rank by cost-effectiveness.',
    parameters: {
      engagement: { type: 'string' },
      asset_id: { type: 'number' },
      ip: { type: 'string' },
      priority: { type: 'string', enum: ['high', 'medium', 'low'], description: 'high = likely to yield results / medium = average / low = hard to hit or low value' },
      potential: { type: 'string', description: 'expected results, such as "account privilege + RCE" / "database privilege" / "large amount of sensitive information"' },
      reason: { type: 'string', description: 'reasoning: fingerprint version matching an Nday, unauthenticated interfaces, weak passwords, exposed database, WAF strength, etc.' },
      assessed_by: { type: 'string' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      const result = store.assessAsset(id, { ...args, engagement: undefined })
      return JSON.stringify({ ok: true, engagement: id, ...result }, null, 2)
    },
  })))

  /* ================================================================= Evidence / attack chain / reports */

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_http_evidence_add',
    description: 'Save one piece of HTTP evidence: the raw request and response. The report renders it as a raw message that can be pasted into Burp Suite / Yakit, so request must be a complete, replayable raw request (request line, Host and other headers, and the body where needed).',
    parameters: {
      engagement: { type: 'string' },
      vuln_id: { type: 'number', description: 'the associated vulnerability id (recommended)' },
      asset_id: { type: 'number' },
      label: { type: 'string', description: 'what this evidence is for, for example "IDOR reading the user list"' },
      method: { type: 'string', description: 'GET/POST/…' },
      url: { type: 'string' },
      status: { type: 'number', description: 'response status code' },
      request: { type: 'string', required: true, description: 'the full raw request (pasteable into Burp)' },
      response: { type: 'string', description: 'full response or the key fragment' },
      note: { type: 'string' },
      captured_by: { type: 'string', description: 'capturing role' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      const result = store.addHttpEvidence(id, { ...args, engagement: undefined })
      return JSON.stringify({ ok: true, engagement: id, ...result }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_chain_add',
    description: 'Record one attack-chain step. **In the report, "how this step came about" rests entirely on this record**: how the account and password were obtained, how the Behinder shell was uploaded, how the tunnel was built —— all must be written down clearly here with `tool` (the actual command verbatim) + `detail` (why it was done, where the lead came from) + `result` (the actual output/result). The attack-chain page and the report display rows ordered by seq.',
    parameters: {
      engagement: { type: 'string' },
      agent: AGENT_PARAM,
      stage: { type: 'string', required: true, enum: ['recon', 'vuln', 'exploit', 'access', 'pivot', 'data', 'other'], description: 'action type (compatibility field): recon information gathering | vuln vulnerability discovery | exploit exploitation | access obtaining privilege | pivot intranet breach | data sensitive data | other. **Phase ownership uses stage_code**; this field only serves as the fallback for old data.' },
      title: { type: 'string', required: true, description: 'one sentence on what this step did, for example "uploaded a Behinder shell via the backend template upload point" or "built a socks5 tunnel with suo5"' },
      detail: { type: 'string', description: 'why it was done and where the lead came from, for example "the login page leaks version Coremail XT 5.0 → matches CVE-2023-xxxx → backend template management allows upload"' },
      tool: { type: 'string', description: '[key for report reproduction] **the actual command executed, verbatim**, for example `nuclei -t CVE-2021-xxxx.yaml -u http://x`, `suo5-linux-amd64 -t http://x/shell.jsp -l 1080`, `sqlmap -u "http://x?id=1" --dump`. Without it this step cannot be reproduced in the report.' },
      result: { type: 'string', description: '[key for report reproduction] the actual result/output summary, for example `uid=0(root) gid=0(root)`, "returned 200 with 12,000 user records", "backend administrator tomcat logged in successfully"' },
      asset_id: { type: 'number' },
      vuln_id: { type: 'number' },
      access_id: { type: 'number' },
      evidence_ref: { type: 'string', description: 'evidence file/session reference, for example runs/session-vnc.md' },
      recorded_by: { type: 'string' },
      point_code: { type: 'string', description: '[fill it if this step scored] scoring point code (such as rce / webshell / boundary); the server records one score automatically and links the step and the score to each other. **evidence must be supplied too, otherwise no score is recorded** (the step is still stored as usual).' },
      stage_code: { type: 'string', enum: ['recon', 'internet', 'boundary', 'internal', 'target'], description: 'the operation phase it belongs to (only these 5 legal values): recon (information gathering) | internet (internet-asset privilege) | boundary (boundary breach·tunnel building) | internal (intranet-asset privilege) | target (target-system privilege). Writing any other value (such as external/foothold/tunnel/privilege, common in outside tools) is ignored and falls back to stage, so the step lands in no phase.' },
      evidence: { type: 'string', description: 'used with point_code: what this score obtained (target asset + account/privilege/data volume) —— **no score is recorded without it**.' },
      self_created: { type: 'boolean', description: 'used with point_code: were the account/privileges obtained in this step **registered or built by yourself**? If so true (process only, no score)' },
      target: { type: 'string', description: 'used with point_code: the target asset' },
      seq: { type: 'number', description: 'when omitted it is appended to the end of the chain' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      const result = store.addChainStep(id, { ...args, engagement: undefined, agent: agentOf(args), recorded_by: args.recorded_by || args.agent })
      /* After the step is stored, remind about two things: whether the tool/result the report needs was written, and whether this step's score was recorded */
      const hints = []
      if (!args.tool) hints.push('This step did not write `tool` (the actual command): "how it was done" will be blank in the report, so consider adding a step that carries the command.')
      if (!args.result) hints.push('This step did not write `result` (the actual output/result): the report will lack evidence of whether it worked when reproducing.')
      if (result && result.score_hint) hints.push(result.score_hint)
      return JSON.stringify({ ok: true, engagement: id, ...result, hints: hints.length > 0 ? hints : undefined }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_chain',
    description: 'Read the complete attack chain (in step order), for reporting and for checking whether the chain closes (entry point → privilege → intranet breach).',
    parameters: { engagement: { type: 'string' } },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      return JSON.stringify({ ok: true, engagement: id, items: store.listChain(id) }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_attack_file_add',
    description: 'Save an attack file that **actually worked** (script/POC/EXP/wordlist) into the target folder for reuse and delivery. Directory layout: attack-files/<IP|URL host|class C>/<filename>. evidence is required and must state the verified effect (for example "output uid=0", "unauthenticated request returned 200 with data") —— **do not put in scripts that did not work or were only attempted**.',
    parameters: {
      engagement: { type: 'string' },
      target: { type: 'string', required: true, description: 'target: IP, URL or class C range (several ports of the same IP go into that IP\'s folder)' },
      name: { type: 'string', required: true, description: 'file name, for example cve-2021-22893.sh / vnc_brute.py' },
      kind: { type: 'string', enum: ['poc', 'exp', 'script', 'wordlist', 'other'], description: 'kind: poc verification / exp exploitation / script / wordlist' },
      description: { type: 'string', description: 'what this file does (one sentence)' },
      evidence: { type: 'string', required: true, description: 'effectiveness evidence: the output/response/impact actually achieved, or the corresponding vulnerability/evidence id' },
      content: { type: 'string', description: 'file content (choose one of content / path)' },
      path: { type: 'string', description: 'path of an existing file (inside the current target directory only, relative or absolute; it may be staged in incoming/); it is copied into the target folder (choose one of path / content)' },
      asset_id: { type: 'number' },
      vuln_id: { type: 'number' },
      created_by: { type: 'string' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      const result = store.addAttackFile(id, { ...args, engagement: undefined })
      return JSON.stringify({ ok: true, engagement: id, ...result }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_attack_file_list',
    description: 'List the saved attack files (grouped by target folder). Before starting on a target look here first so the wheel is not reinvented.',
    parameters: {
      engagement: { type: 'string' },
      target: { type: 'string', description: 'only show one target' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      if (args.target) return JSON.stringify({ ok: true, engagement: id, items: store.listAttackFiles(id, { target: args.target }) }, null, 2)
      return JSON.stringify({ ok: true, engagement: id, folders: store.attackFileTree(id) }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_report_targets',
    description: '[deprecated, use redteam_score_report] View the results report per target (one per IP / URL / class C range): scoring vulnerabilities (with raw requests pasteable into Burp/Yakit), privileges obtained, credentials, attack files, attack chain. Use it to report per target or to check what a target still lacks.',
    parameters: {
      engagement: { type: 'string' },
      target: { type: 'string', description: 'only show the report for one target' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      const result = store.reportTargets(id, {})
      const picked = args.target ? result.targets.filter((t) => t.key === args.target || t.label === args.target) : result.targets
      return JSON.stringify({
        ok: true, engagement: id, generated_at: result.generated_at, totals: result.totals,
        targets: picked.map((t) => ({ key: t.key, label: t.label, segment: t.segment, stats: t.stats })),
      }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_attack_chain',
    description: 'Attack chain: the five phases strung together by attack-surface position —— ① information gathering (internet side) → ② internet-asset privilege → ③ boundary breach (tunnel building) → ④ intranet-asset privilege → ⑤ target privilege. Returns each phase\'s goal, **how many points were actually earned and the cumulative score**, the assets involved, and the real tunnels of the boundary-breach phase. When starting, use it to be clear about "which phase this is and which phase to hit next"; when reporting, conclude phase by phase.',
    parameters: { engagement: { type: 'string' } },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      const chain = store.scoreChain(id)
      return JSON.stringify({
        ok: true, engagement: id,
        totals: { points: chain.summary.points, totalPoints: chain.summary.totalPoints, hits: chain.summary.hits,
          /* Hits that scored nothing because of the per-service cap (the same asset and port counts once): account-type / database privileges */
          serviceCappedHits: chain.summary.serviceCappedHits || 0 },
        stages: (chain.stages || []).map((st) => ({
          code: st.code, name: st.name, goal: st.goal,
          points: st.points, cumulative: st.cumulative, counted: st.counted, hits: st.hits,
          steps: st.steps, tools: st.tools,
          methods: (st.sections || []).map((x) => x.label + '：' + (x.items || []).join('、')),
          scored: st.items.map((x) => ({ point: x.point_name, points: x.points, counted: x.counted, target: x.target,
            service: x.service || null, capped: x.capped === true, capped_reason: x.capped_reason || null })),
          assets: (st.assets || []).map((a) => a.ip + (a.scope === 'internal' ? ' (intranet)' : ' (internet)') + ' contributed ' + a.points + ' points'),
          tunnels: (st.tunnels || []).map((t) => t.kind + ' ' + t.listen + ' [' + t.status + '] reach ' + (t.reach || '—')),
        })),
        hint: 'The scoring phase is derived automatically (core-system→target, boundary→boundary breach, everything else by the asset\'s internal/external ownership); when writing attack-chain steps, only steps carrying stage_code (accepting only recon/internet/boundary/internal/target) are counted into the right phase — any other value is ignored. Account and database privileges are capped per "same asset and port": a service is fully scored once its highest privilege is obtained, and a repeated hit on the same service is marked capped=true and scores nothing.',
      }, null, 2)
    },
  })))


  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_score_report',
    description: 'Attack-scoring chain reproduction report: it only includes results that "scored" (vulnerabilities that did not score do not enter the report), and every item carries, as far as possible, the raw request that can be pasted straight into Yakit Repeater to reproduce. Use this when a deliverable report is needed, not redteam_report.',
    parameters: {
      engagement: { type: 'string' },
      limit: { type: 'number', description: 'maximum number of items, default 500' },
      markdown: { type: 'boolean', description: 'true = return the full markdown text (default true); false = return only a summary of the entries' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      const r = store.scoreReport(id, { limit: args.limit })
      if (args.markdown === false) {
        return JSON.stringify({ ok: true, engagement: id, summary: r.summary,
          items: r.items.map((x) => ({ seq: x.seq, point: x.point_name, points: x.points, counted: x.counted,
            target: x.target, gained: x.gained, requests: x.requests.length, missing_evidence: x.missing_evidence })) }, null, 2)
      }
      return JSON.stringify({ ok: true, engagement: id, summary: r.summary, markdown: r.markdown }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_report',
    description: '[deprecated, use redteam_score_report] Generate the results report (Markdown): it only includes **verified/exploited vulnerabilities of medium severity or above** (each with a raw request pasteable into Burp/Yakit), the attack chain, privileges and credentials obtained, and remediation advice. The asset inventory from information gathering, pending/false-positive findings, and low/info-severity noise never appear in the report. To get a finding into the report: first set it to confirmed (verification passed) or exploited (exploitation succeeded) with redteam_vuln_update, then add the raw request with redteam_http_evidence_add.',
    parameters: { engagement: { type: 'string' } },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      const result = store.report(id)
      return JSON.stringify({ ok: true, engagement: id, generated_at: result.generated_at, stats: result.stats, markdown: result.markdown }, null, 2)
    },
  })))

  /* ── Evidence ledger and pending unknowns (red-team semantics of the REA Evidence idea) ───────
     claimed is always "a subagent said it"; observed is "you verified it". Check the unverified count before reporting. */

  function ledgerOf(engagementId) {
    if (typeof store.db !== 'function') throw new Error('red team asset store unavailable')
    return new EvidenceLedger(store.db(engagementId))
  }
  function unknownsOf(engagementId) {
    if (typeof store.db !== 'function') throw new Error('red team asset store unavailable')
    return new UnknownRegistry(store.db(engagementId))
  }

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_evidence_record',
    description: 'Record one piece of operational evidence. Core discipline: confidence must be filled in truthfully —— claimed (a child agent reported it verbally; do not take it at face value) / observed (you verified it yourself) / derived (reasoned from observed) / inferred (a guess; must be labelled). ev_id is generated from a content hash, so changing a single character changes it, and after it is stored it supports tamper-checking. Related skill: evidence-discipline.',
    parameters: {
      engagement: { type: 'string' },
      operation: { type: 'string', required: true, description: 'operation name, such as "nmap_scan", "webshell_established", "sql_injection_confirmed"' },
      parameters: { type: 'object', additionalProperties: true, description: 'call arguments (a JSON object; it takes part in the hash)' },
      result: { type: 'object', additionalProperties: true, required: true, description: 'normalized result (a JSON object; it takes part in the hash)' },
      confidence: { type: 'string', description: 'claimed | observed | derived | inferred; recorded as inferred when unspecified' },
      authority: { type: 'string', description: 'tool-output | database-record | screenshot | request-replay | subagent-report | operator-input, default tool-output' },
      limitations: { type: 'array', items: { type: 'string' }, description: 'limitations, such as ["scanned only the top 1000 ports"]' },
      supporting_ev_ids: { type: 'array', items: { type: 'string' }, description: 'other ev_ids that support this piece of evidence' },
      source_agent: { type: 'string', description: 'reporting source (required for claimed or subagent-report)' },
      raw_ref: { type: 'string', description: 'reference to the original evidence, for later cross-checking' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      const result = ledgerOf(id).record({
        operation: args.operation,
        parameters: args.parameters ?? {},
        result: args.result,
        confidence: args.confidence,
        authority: args.authority,
        limitations: args.limitations ?? [],
        supporting_ev_ids: args.supporting_ev_ids ?? [],
        source_agent: args.source_agent,
        raw_ref: args.raw_ref,
        recorded_by: agentOf(args),
        engagement_id: id,
      })
      return JSON.stringify({ ok: result.ok, engagement: id, ...result }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_evidence_verify',
    description: 'Check the hash of the supplied content against the ledger record. matched only means the content is identical; claimed or inferred still needs independent verification.',
    parameters: {
      engagement: { type: 'string' },
      operation: { type: 'string', required: true },
      parameters: { type: 'object', additionalProperties: true },
      result: { type: 'object', additionalProperties: true, required: true },
      confidence: { type: 'string' },
      authority: { type: 'string' },
      limitations: { type: 'array', items: { type: 'string' } },
      supporting_ev_ids: { type: 'array', items: { type: 'string' } },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      const result = ledgerOf(id).verify({
        operation: args.operation,
        parameters: args.parameters ?? {},
        result: args.result,
        confidence: args.confidence ?? 'inferred',
        authority: args.authority ?? 'tool-output',
        limitations: args.limitations ?? [],
        supporting_ev_ids: args.supporting_ev_ids ?? [],
      })
      return JSON.stringify({ ok: true, engagement: id, ...result }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_evidence_upgrade',
    description: 'Upgrade claimed / inferred to observed. verified_result (the output/data you verified yourself) is mandatory.',
    parameters: {
      engagement: { type: 'string' },
      claimed_ev_id: { type: 'string', required: true, description: 'the evidence ID to upgrade' },
      verified_result: { required: true, type: 'object', additionalProperties: true, description: 'the actual result after verifying yourself' },
      verified_by: { type: 'string', description: 'who verified it, default coordinator' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      const result = ledgerOf(id).upgrade({
        claimed_ev_id: args.claimed_ev_id,
        verified_result: args.verified_result,
        verified_by: args.verified_by ?? agentOf(args),
      })
      return JSON.stringify({ ok: result.ok, engagement: id, ...result }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_evidence_list',
    description: 'List evidence ledger entries, filterable by operation / confidence. Before reporting, confirm there is no un-upgraded claimed entry.',
    parameters: {
      engagement: { type: 'string' },
      operation: { type: 'string' },
      confidence: { type: 'string', description: 'claimed | observed | derived | inferred' },
      limit: { type: 'number' },
      offset: { type: 'number' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      const items = ledgerOf(id).list({
        operation: args.operation,
        confidence: args.confidence,
        engagement_id: id,
        limit: args.limit ?? 50,
        offset: args.offset ?? 0,
      })
      return JSON.stringify({ ok: true, engagement: id, items }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_unverified_count',
    description: 'How many claimed/inferred entries on the current target are still not closed out and verified. When the return is >0 the report must mention the unverified count.',
    parameters: { engagement: { type: 'string' } },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      const count = ledgerOf(id).countUnresolvedClaims(id)
      return JSON.stringify({
        ok: true, engagement: id, unverified_count: count,
        hint: count > 0 ? `${count} claimed/inferred entries are still not closed out and verified; do not say "obtained" when reporting` : 'no entries awaiting verification in the ledger',
      }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_unknown_record',
    description: 'Record an operational question that is not yet resolved. Identical question+domain is de-duplicated.',
    parameters: {
      engagement: { type: 'string' },
      question: { type: 'string', required: true },
      severity: { type: 'string', description: 'low | medium | high | critical, default medium' },
      domain: { type: 'string', description: 'such as internal-recon / boundary-break / lateral-movement' },
      recommended_probe: { type: 'string', description: 'suggested means of verification' },
      supporting_ev_ids: { type: 'array', items: { type: 'string' } },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      const result = unknownsOf(id).record({
        question: args.question,
        severity: args.severity ?? 'medium',
        domain: args.domain ?? 'general',
        recommended_probe: args.recommended_probe,
        supporting_ev_ids: args.supporting_ev_ids ?? [],
        engagement_id: id,
        recorded_by: agentOf(args),
      })
      return JSON.stringify({ ok: result.ok, engagement: id, ...result }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_unknown_resolve',
    description: 'Mark an unresolved question as resolved / contradicted / withdrawn.',
    parameters: {
      engagement: { type: 'string' },
      unk_id: { type: 'string', required: true },
      disposition: { type: 'string', required: true, description: 'resolved | contradicted | withdrawn' },
      resolution: { type: 'string', description: 'resolution note' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      const result = unknownsOf(id).resolve(args.unk_id, args.disposition, args.resolution, agentOf(args))
      return JSON.stringify({ ok: result.ok, engagement: id, ...result }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_unknown_list',
    description: 'List the unresolved operational questions; look at the open ones before assigning work.',
    parameters: {
      engagement: { type: 'string' },
      status: { type: 'string', description: 'open | investigating | blocked | contradicted | resolved | withdrawn' },
      severity: { type: 'string' },
      limit: { type: 'number' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      const items = unknownsOf(id).list({
        status: args.status ?? 'open',
        severity: args.severity,
        engagement_id: id,
        limit: args.limit ?? 50,
      })
      return JSON.stringify({ ok: true, engagement: id, items }, null, 2)
    },
  })))

  /* ── Knowledge base (POC/EXP): globally shared, reusable across targets ───────────────────
     Why a separate group of tools: generic POC/EXP is a one-off investment with long-term reuse. Before
     hitting an Nday/1day, check here first — it saves the whole "search the internet + hand-roll + debug"
     round; any generic POC/EXP that proved effective must be written back, and later targets and agents
     can use it directly. */

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_poc_search',
    description: '[first step before hitting an Nday/1day] Check the two "ready-made" layers first: ① the **knowledge base** (generic POC/EXP accumulated on this machine, shared across targets, ordered "verified → reuse count") ② the **local nuclei template library** (tens of thousands of templates; CVE/component names hit directly). On a hit, use it: fetch the full text of a knowledge-base entry with redteam_poc_get, and run a template directly with `nuclei -t <relative path>`. **Do not go back to the internet or hand-roll it again.** When neither layer has it, then search the internet or hand-roll it yourself, and once it proves effective write it back to the knowledge base with redteam_poc_add.',
    parameters: {
      q: { type: 'string', description: 'keywords: component+version, vulnerability name, a path fragment, or a characteristic string from the body all work' },
      cve: { type: 'string', description: 'CVE / CNVD identifier, for example CVE-2023-21839' },
      component: { type: 'string', description: 'component/product name, for example Weblogic, Shiro, Weaver OA, Nacos' },
      kind: { type: 'string', description: 'poc | exp | script | template | payload' },
      category: { type: 'string', description: 'filter by **category** (multiple values allowed, comma separated): rce | deserialization | file-upload | sqli | unauthorized | auth-bypass | weak-password | ssrf | xxe | path-traversal | info-leak | privesc | tunnel | other' },
      engagement: { type: 'string', description: 'filter by **source target** (target id or a name keyword): only look at experience "verified on a particular organisation"' },
      asset_target: { type: 'string', description: 'filter by **discovering asset** (IP / domain / URL fragment)' },
      language: { type: 'string', description: 'python | go | java | bash | http | nuclei | js | php' },
      source: { type: 'string', description: 'web (internet) | self (hand-rolled) | manual | nuclei-template' },
      verified: { type: 'boolean', description: 'true = only show ones verified in practice (prefer these)' },
      templateLimit: { type: 'number', description: 'maximum local nuclei templates to return, default 20' },
      limit: { type: 'number', description: 'knowledge-base entry cap, default 200' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args) {
      const items = store.searchPocs(args)
      const stats = store.pocStats()
      const q = args.q || args.cve || args.component || ''
      /* templateStats() / nucleiTemplatesDir() both scan the template directory: **compute them once per call**.
         Previously templateStats() was evaluated three times in a row in this short section (a 13k-template directory walked each time). */
      const tplStats = store.templateStats()
      const tpl = (q || args.category)
        ? store.searchTemplates(q, Math.min(Number(args.templateLimit) || 20, 100), 0, args.category || '')
        : { dir: tplStats.dir || store.nucleiTemplatesDir() || null, total: tplStats.total, items: [], byCategory: tplStats.byCategory }
      const hit = items.length > 0 || (tpl.items || []).length > 0
      return JSON.stringify({
        ok: true,
        knowledge_base: {
          total: stats.total, verified: stats.verified, reused: stats.reused,
          /* Category overview: let the agent know "how much of each weapon class has been accumulated" and what is thin */
          by_category: (stats.byCategory || []).filter((c) => c.n > 0).map((c) => c.name + ' ' + c.n + ' (verified ' + c.verified + ')'),
          by_engagement: (stats.byEngagement || []).slice(0, 10).map((e) => e.engagement + ' ' + e.n),
        },
        local_templates: {
          dir: tplStats.dir, total: tplStats.total, cve_templates: tplStats.cve,
          matched: Number.isInteger(tpl.matched) ? tpl.matched : (tpl.items || []).length,
          by_category: (tplStats.byCategory || []).filter((c) => c.n > 0).map((c) => c.name + ' ' + c.n),
        },
        count: items.length,
        hint: hit
          ? 'Hit something ready-made: fetch the full text of a knowledge-base entry with redteam_poc_get; run a nuclei template directly with `nuclei -t <template relative path>`. Record a reuse with redteam_poc_use afterwards.'
          : 'Neither the knowledge base nor the local template library has it: search the internet (web_search / GitHub / ExploitDB / vendor advisories) or hand-roll it, and once it proves effective always write it back to the knowledge base with redteam_poc_add (with category + engagement + asset_target + verified_note).',
        templates: (tpl.items || []).map((t) => ({ path: t.path, name: t.name, severity: t.severity, tags: t.tags })),
        items: items.map((x) => ({
          id: x.id, code: x.code, title: x.title, kind: x.kind, category: x.category, cve: x.cve, component: x.component,
          versions: x.versions, language: x.language, source: x.source, source_url: x.source_url,
          verified: x.verified === 1, verified_note: x.verified_note, hit_count: x.hit_count,
          /* Source provenance: which piece of experience, which target, which asset, and when it was created */
          engagement: x.engagement_name || x.engagement_id || null, asset_target: x.asset_target || null,
          found_by_agent: x.found_by_agent || null, created_at: x.created_at,
          tags: x.tags, usage: x.usage, path: x.path, has_content: x.has_content === 1,
        })),
      }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_poc_get',
    description: 'Fetch the **complete content** of one knowledge-base POC/EXP (body + usage + verification record + saved path); it can be used as is or turned into a target-specific script. When no id is passed you can use code (the code field from a redteam_poc_search result).',
    parameters: {
      id: { type: 'number', description: 'knowledge-base entry id' },
      code: { type: 'string', description: 'the entry\'s stable identifier (the code in search results)' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args) {
      const row = store.getPoc(args.id !== undefined ? args.id : args.code)
      if (row === undefined) return JSON.stringify({ ok: false, error: 'no such entry in the knowledge base (search first with redteam_poc_search)' }, null, 2)
      return JSON.stringify({ ok: true, ...row }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_poc_add',
    description: 'Write a **generic, reusable** POC/EXP into the knowledge base (shared across targets). Anything obtained from the internet, hand-rolled, or already brought to work and verified goes here —— include only what genuinely works, and state the source and verification evidence clearly. The criterion: what **still works against a different target** goes into the knowledge base; a script only useful for this one target goes through redteam_attack_file_add (the attack-files page). The same code merges and refreshes, which can be used to update a version.\n\n**The three backfill essentials (without them the panel has no category and cannot trace the source)**: ① `category`; ② `engagement` + `asset_target` —— on which target and which asset this knowledge was discovered and verified; ③ `verified` + `verified_note` verification evidence.',
    parameters: {
      title: { type: 'string', required: true, description: 'title: component + vulnerability name/id, for example "Weblogic T3 deserialization CVE-2023-21839"' },
      kind: { type: 'string', description: 'poc (verification) | exp (exploitation) | script | template | payload' },
      category: { type: 'string', description: '[category, recommended] rce remote command execution | deserialization | file-upload file upload getshell | sqli SQL injection | unauthorized unauthenticated access | auth-bypass authentication bypass/IDOR | weak-password | ssrf | xxe | path-traversal directory traversal/arbitrary file read | info-leak information disclosure | privesc privilege escalation/lateral movement | tunnel tunnel/proxy | other' },
      cve: { type: 'string', description: 'CVE / CNVD identifier' },
      component: { type: 'string', description: 'component/product name (for searching by component)' },
      versions: { type: 'string', description: 'affected version range' },
      severity: { type: 'string', description: 'critical | high | medium | low' },
      language: { type: 'string', description: 'python | go | java | bash | http | nuclei | js | php' },
      source: { type: 'string', description: 'web (scraped from the internet) | self (hand-rolled) | manual | nuclei-template' },
      source_url: { type: 'string', description: 'source link (required for internet sources, for later cross-checking)' },
      description: { type: 'string', description: 'what this POC does, the key principle, and its preconditions' },
      usage: { type: 'string', description: 'usage: a full command-line example plus the parameters that must be substituted' },
      content: { type: 'string', description: 'body: the script/POC source, the raw request, an nuclei template, or the invocation steps' },
      path: { type: 'string', description: 'you can also pass an existing local file path (relative to pocs/ or absolute) and the knowledge base reads its body' },
      filename: { type: 'string', description: 'file name to save the body as; by default it follows the language (poc.py / poc.sh / poc.yaml…)' },
      verified: { type: 'boolean', description: 'whether it has been verified in practice (**only set true if verified against a real target**)' },
      verified_note: { type: 'string', description: 'verification evidence: which target, what output/result, and whether authentication was needed' },
      engagement: { type: 'string', description: '[source target] on which target this knowledge was discovered/verified (target id or organisation name)' },
      asset_target: { type: 'string', description: '[discovering asset] exactly which asset/target it was verified on, for example 10.1.2.3:8080 or http://oa.demo.com' },
      found_by_agent: { type: 'string', description: 'the role code that found it (recon / assess / vuln-scan / exploit / internal)' },
      tags: { type: 'string', description: 'comma separated tags, for example "java,deserialization,rce"' },
      created_by: { type: 'string', description: 'which role/agent accumulated it' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args) {
      /* In this tool the engagement parameter means "source target", not "which target to act on",
         so it must not go through resolveEngagement; it only resolves the name, recording both the id and the display name so the panel can group it. */
      const payload = Object.assign({}, args)
      if (typeof args.engagement === 'string' && args.engagement.trim() !== '') {
        const wanted = args.engagement.trim()
        const hit = store.listEngagements().find((e) => e.id === wanted || String(e.name) === wanted || String(e.name).includes(wanted))
        payload.engagement_id = hit ? hit.id : wanted
        payload.engagement_name = hit ? hit.name : wanted
      }
      const r = store.savePoc(payload)
      const stats = store.pocStats()
      return JSON.stringify({
        ok: true, created: r.created, code: r.poc.code, path: r.path,
        category: r.poc.category, engagement: r.poc.engagement_name || r.poc.engagement_id || null,
        asset_target: r.poc.asset_target || null, created_at: r.poc.created_at,
        verified: r.poc.verified === 1,
        hint: 'Added to the knowledge base (category: ' + (r.poc.category || 'other') + ', created: ' + r.poc.created_at + '), '
          + 'agents on any later target can hit it directly with redteam_poc_search; the knowledge base holds ' + stats.total + ' entries.',
      }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_poc_list',
    description: 'List the POC/EXP in the knowledge base (filterable by kind/source/component/verified; no filter means all). Use it to take stock of "which ready-made weapons we already hold" and avoid collecting them twice.',
    parameters: {
      kind: { type: 'string' }, source: { type: 'string' }, component: { type: 'string' },
      verified: { type: 'boolean' }, limit: { type: 'number' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args) {
      const items = store.searchPocs(args)
      const stats = store.pocStats()
      return JSON.stringify({ ok: true, stats: { total: stats.total, verified: stats.verified, by_kind: stats.byKind, by_source: stats.bySource },
        count: items.length,
        items: items.map((x) => ({ id: x.id, code: x.code, title: x.title, kind: x.kind, cve: x.cve, component: x.component,
          language: x.language, source: x.source, verified: x.verified === 1, hit_count: x.hit_count, tags: x.tags })) }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_poc_update',
    description: 'Update a knowledge-base entry: add the verification conclusion (verified + verified_note), correct the affected versions, add usage or body text, change tags. **After verifying successfully against a real target, always come back and set verified true with clear evidence** —— later agents will prefer the verified ones.',
    parameters: {
      id: { type: 'number', description: 'knowledge-base entry id' },
      code: { type: 'string', description: 'or specify the entry by code' },
      patch: {
        type: 'object', additionalProperties: true,
        description: '{ verified, verified_note, versions, usage, description, content, tags, severity, component, cve, source, source_url, language }',
      },
      verified: { type: 'boolean', description: 'shorthand: pass verified directly' },
      verified_note: { type: 'string', description: 'shorthand: pass the verification evidence directly' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args) {
      const patch = Object.assign({}, args.patch || {})
      if (args.verified !== undefined) patch.verified = args.verified
      if (args.verified_note !== undefined) patch.verified_note = args.verified_note
      const row = store.updatePoc(args.id !== undefined ? args.id : args.code, patch)
      return JSON.stringify({ ok: true, id: row.id, code: row.code, verified: row.verified === 1, verified_note: row.verified_note, updated_at: row.updated_at }, null, 2)
    },
  })))

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_poc_use',
    description: 'Record one reuse of a knowledge-base POC/EXP (which target/goal it was used on). Entries with high reuse counts rank first, so later agents prefer weapons with real field use.',
    parameters: {
      id: { type: 'number' },
      code: { type: 'string' },
      used_on: { type: 'string', description: 'where it was used: target name / target IP / URL' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args) {
      const r = store.markPocUsed(args.id !== undefined ? args.id : args.code, args.used_on)
      return JSON.stringify(r, null, 2)
    },
  })))

  /* ================================================================= Asset discovery timeline */

  ctx.tools.register(withStructuredErrors(defineTool({
    name: 'redteam_asset_timeline',
    description: 'Asset "discovery time" view: aggregate by day "how many assets were collected on which day" (separating intranet/internet) and list the most recently discovered assets. Use it to answer "when was this asset discovered", to check whether information gathering has gaps, and for the close-out check of this round\'s collection.',
    parameters: {
      engagement: { type: 'string' },
      limit: { type: 'number', description: 'number of recent assets, default 50' },
    },
    output: { schema: { type: 'string' }, render: (_args, value) => text(value) },
    async execute(args, exec) {
      const id = resolveEngagement(store, exec, args.engagement)
      const data = store.discoveryTimeline(id, { limit: args.limit })
      return JSON.stringify({
        ok: true, engagement: id,
        span: data.span,
        days: data.days,
        recent: data.recent.map((a) => ({
          id: a.id, ip: a.ip, scope: a.scope, state: a.state, name: a.primary_name,
          discovered_at: a.discovered_at, last_seen: a.last_seen, open_ports: a.open_ports, priority: a.priority,
        })),
        hint: 'The discovery time is the moment this asset **first entered this store**; re-collection only refreshes last_seen. '
          + 'The report appendix and the asset-mapping page both order by it.',
      }, null, 2)
    },
  })))
}
