/**
 * Scoring rules: decision basis + default score points (zero dependencies; node: built-ins only).
 *
 * A module extracted from core.js, and **the single piece of code in this project most worth
 * reading on its own**:
 * the panel / report / attack chain totals must agree, and that rests on applyScoreCaps and
 * evaluateScoreBoard here being the **only implementation** -- writing each of the three
 * separately would inevitably drift into different bases.
 *
 * Division of labour:
 *   · applyScoreCaps       -- given hit rows, marks which one scores and which is capped/over cap;
 *   · evaluateScoreBoard   -- wraps "read metadata + call applyScoreCaps + write back marks"
 *                             into a single entry point;
 *   · DEFAULT_SCORE_POINTS -- the score point definitions expanded from the rules document
 *                             (src/rule/cap/dedup_scope).
 */

/* targetHasIpv6Host must decide IPv6 literals: reuse the single implementation in ip-utils so the two regexes cannot drift apart */
import { isIpv6 } from './ip-utils.js'

/* ------------------------------------------------------------------ decision rules */

/* ------------------------------------------------------------------ decision rules */

/**
 * What counts as a "real tunnel" (evidence for a boundary breach / internal breach): it
 * **must have crossed the engagement boundary**, i.e. one end of the channel is on the
 * target side. Three cases:
 *   · target-outbound: the target connects out to my server (reverse shell lands, an frp/Stowaway
 *     client runs on the target)
 *   · target-http: through the target's WebShell/HTTP channel (suo5, Neo-ReGeorg, reGeorg,
 *     a custom HTTP tunnel)
 *   · target-agent: tunnel forwarded through an already-controlled process/session on the target
 *     (SSH -R initiated by the target, etc.)
 * What does not count: self-only -- a proxy or server opened only on your own VPS / self-hosted
 * server, never touching the target.
 */
const TUNNEL_ENTRY_KINDS = {
  'target-outbound': 'target connects out (reverse shell / frp client running on the target)',
  'target-http': 'through the target WebShell/HTTP channel (suo5 / Neo-ReGeorg)',
  'target-agent': 'forwarded through an already-controlled process/session on the target (SSH -R, etc.)',
  'self-only': 'only on your own VPS/self-hosted server (not a breach)',
}
export { TUNNEL_ENTRY_KINDS }

/** Whether this tunnel counts as "having crossed the engagement boundary". Returns null when undeclared (old data / left blank), and the UI shows "pending confirmation". */
export function tunnelIsLegit(entryKind) {
  const k = String(entryKind || '').trim()
  if (k === '') return null
  return k !== 'self-only'
}

/**
 * Account/privilege score points: **an account you registered or created yourself does not count
 * as obtaining a privilege** (exercise scoring is about "obtaining one someone else already has").
 * Hitting these score points requires declaring self_created, so self-registration is not
 * mistaken for a result.
 */
const ACCOUNT_POINT_CODES = ['web-account-user', 'web-account-admin', 'server-shell', 'db-access', 'internal-pivot', 'core-system']
export { ACCOUNT_POINT_CODES }

/**
 * Score points capped per "service": **the same port on the same asset scores only once**.
 *
 *   · Account type (web-account-user / web-account-admin) -- obtaining the highest-privilege
 *     account fills that service: a normal account is 10 points, an admin 20, and adding more
 *     accounts on the same service no longer accumulates
 *     (the two account kinds count as **one class**: taking a normal account first and an admin
 *     later scores only the admin entry, and the total uses the highest one).
 *   · Database type (db-access) -- same basis: one database privilege fills it, and adding a
 *     second database account on the same service does not score again.
 *
 * The other score points (webshell/rce/sensitive-data/boundary/...) still have no cap and
 * accumulate per hit.
 */
const SERVICE_CAPPED_POINT_CODES = ['web-account-user', 'web-account-admin', 'db-access']
export { SERVICE_CAPPED_POINT_CODES }

// Only a bracketed IPv6 literal can carry an explicit port. Drop user
// information before building report labels or grouping service records.
function splitAuthority(target) {
  const text = String(target || '').trim()
  const parts = /^(?:([a-z][a-z0-9+.-]*):\/\/)?([^/?#\s]+)/i.exec(text)
  if (!parts) return null
  const scheme = (parts[1] || '').toLowerCase()
  const hostport = parts[2].slice(parts[2].lastIndexOf('@') + 1).toLowerCase()
  if (hostport.indexOf(':') !== hostport.lastIndexOf(':') && isIpv6(hostport)) {
    return { scheme, host: '[' + hostport + ']', port: null }
  }
  const match = /^(\[[^\]]+\]|[^:\[\]]+)(?::(\d{1,5}))?$/.exec(hostport)
  if (!match || (match[1].startsWith('[') && !isIpv6(match[1].slice(1, -1)))) return null
  const port = normalizePort(match[2])
  if (match[2] && port === null) return null
  return { scheme, host: match[1], port }
}

/**
 * Parse the port out of target: `http://h:8080/x`, `10.0.0.5:6379`, `10.0.0.5:22`.
 * Returns null when there is no port or it cannot be parsed (**never invent 80/443**, or
 * different services get merged into one).
 */
export function parseTargetPort(target) {
  return splitAuthority(target)?.port ?? null
}

/** The port value from the store column (an old store may hold null/0/empty string). */
function normalizePort(value) {
  if (value === null || value === undefined || value === '') return null
  const n = Number(value)
  return Number.isInteger(n) && n > 0 && n <= 65535 ? n : null
}

/**
 * Take the "service identity" out of target: host[:port].
 *   · the port is the explicitly written one; when absent, infer the default from the scheme
 *     (http -> 80, https -> 443, anything else -> do not infer), so that `http://h/x` and
 *     `http://h:80/y` land on the same service;
 *   · path/parameters/query string are always dropped (`http://h:8080/a/b?c=1` -> `h:8080`).
 * Returns null when no host can be parsed.
 */
function targetAuthority(target) {
  const parsed = splitAuthority(target)
  if (parsed === null) return null
  const { scheme } = parsed
  let port = parsed.port
  /* when no port is written, fill in the scheme's default: otherwise two spellings of the same service count as two services and score twice */
  if (port === null) {
    if (scheme === 'http') port = 80
    else if (scheme === 'https') port = 443
  }
  return port === null ? parsed.host : parsed.host + ':' + port
}

/**
 * The "service" key: the granularity of the score cap = the same port on the same asset.
 *   · when target yields host[:port], use it (`t10.20.30.40:3306`) -- the same service may be
 *     recorded by different people, some with an asset_id and some with only a target, and
 *     only the target can bring them together;
 *   · when target yields nothing (missing / a bare name), fall back to the asset: with a port
 *     use `a<id>:<port>`, without one record `a<id>:0` (that asset's unknown port);
 *   · when neither is available -> null (no service information, so this entry takes no part in
 *     capping).
 */
export function scoreServiceKey(hit = {}) {
  const authority = targetAuthority(hit.target)
  if (authority !== null) return 't' + authority
  const assetId = hit.asset_id === null || hit.asset_id === undefined || hit.asset_id === '' ? null : Number(hit.asset_id)
  if (assetId === null) return null
  const port = normalizePort(hit.port)
  return 'a' + assetId + ':' + (port === null ? 0 : port)
}

/** A human-readable label for the "service", used by alerts/the report (e.g. `10.1.2.3:8080`). */
export function serviceLabel(hit = {}, assetIp) {
  const ip = assetIp || hit.asset_ip || ''
  const port = normalizePort(hit.port) ?? parseTargetPort(hit.target)
  if (ip !== '') return port === null ? ip : ip + ':' + port
  /* without an asset id, use target's host[:port] (drop path and parameters; never treat the whole URL as the service name);
     when the port comes from the store column but target does not state it, add it so the service is obvious at a glance. */
  if (authority === null) return hit.target && !String(hit.target).includes('@') ? String(hit.target) : '(service not stated)'
  if (port !== null && !/:\d{1,5}$/.test(authority)) return authority + ':' + port
  return authority
}

/**
 * The **only implementation** of score capping and deduplication (data-driven, from v0.11.0).
 *
 * The decision fields come from the score point itself (`score_point.rule / cap / dedup_scope`)
 * rather than a hard-coded list in the code:
 *   · `dedup_scope = service` -- the same (asset, port) counts only its highest-scoring entry;
 *   · `dedup_scope = system`  -- the same (asset, port, system name) counts only its
 *     highest-privilege entry, for "one system scores its highest privilege once"
 *     (mail/OA/centralised systems, etc.);
 *   · `dedup_scope = target`  -- the whole target counts once (breaking a network boundary,
 *     the IPv6 bonus);
 *   · `dedup_scope = none`    -- no deduplication; accumulate per machine/card/node (compute
 *     cards, etc.).
 * Then accumulate grouped by `rule`, and mark the part beyond that rule's `cap` as `capped`
 * (cap = 0 means no cap).
 *
 * `self_created = 1` (an account you registered/created yourself) never scores in the first
 * place, so it neither competes nor occupies a slot.
 *
 * @param {Array} rows - hit rows (must carry code / points / asset_id / port / target / recorded_at;
 *                       optional system_key for the system basis)
 * @param {Map|Object|null} pointsByCode - code -> `{rule, cap, dedup_scope, points}`;
 *                       when omitted it degrades to "each code forms its own group, dedupe only,
 *                       no capping" (backwards compatible)
 * @returns {{capped:number, items:Array, caps:Map}} the marked rows + the number capped + per-rule cap usage
 */
export function applyScoreCaps(rows = [], pointsByCode = null, nameByAsset = null) {
  const metaOf = (r) => {
    const m = pointsByCode === null || pointsByCode === undefined
      ? undefined
      : (typeof pointsByCode.get === 'function' ? pointsByCode.get(r.code) : pointsByCode[r.code])
    const rule = m && m.rule !== null && m.rule !== undefined ? Number(m.rule) : null
    const legacyScope = legacyCapGroup(r.code)
    return {
      group: rule === null ? 'code:' + String(r.code || '') : 'rule:' + rule,
      cap: m && Number(m.cap) > 0 ? Number(m.cap) : 0,
      scope: (m && m.dedup_scope) || legacyScope || 'none',
      rule,
    }
  }
  const flagged = (rows || []).map((r) => {
    const m = metaOf(r)
    return {
      ...r, capped: false, capped_by_id: null, capped_reason_kind: null,
      service_key: null, cap_group: m.group, dedup_scope: m.scope, rule: m.rule, rule_cap: m.cap,
    }
  })

  /* (1) deduplicate by scoring basis: within one basis key keep only the highest-scoring entry (ties go to the earlier one) */
  const buckets = new Map()
  for (const r of flagged) {
    if (Number(r.self_created) === 1) continue
    const scope = r.dedup_scope
    if (scope === 'none' || scope === null || scope === undefined) continue
    let key
    if (scope === 'target') key = 'target'
    else if (scope === 'system') key = 'sys:' + String(systemKeyOf(r, nameByAsset) || '')
    else {
      /* the `service` basis needs a real service key (`t<host[:port]>` / `a<id>:<port>`).
         When no service information is available the entry **takes no part in deduplication**
         rather than falling back to "each entry is its own key" -- the latter lets a key like
         `svc:#hit7` knock out every hit sharing the basis: measured, of 62 terminal-access hits
         with no target, 61 were judged deduped and scored nothing, leaving only 1, silently
         eating the results.
         Better to cap too little than to cap wrongly: if the service is unrecognisable, each
         counts on its own. */
      const svc = scoreServiceKey(r)
      if (svc === null || svc === undefined || String(svc) === '') continue
      key = 'svc:' + String(svc)
    }
    if (key === '' || key === 'svc:null' || key === 'sys:null') continue
    const k = r.cap_group + '|' + key
    if (!buckets.has(k)) buckets.set(k, [])
    buckets.get(k).push(r)
  }
  let capped = 0
  for (const list of buckets.values()) {
    if (list.length < 2) continue
    const best = pickBestHit(list)
    for (const r of list) {
      if (r === best) continue
      r.capped = true
      r.capped_by_id = best.id
      r.capped_by_points = Number(best.points) || 0
      r.capped_by_evidence = best.evidence || null
      r.capped_reason_kind = 'dedup'
      capped += 1
    }
  }

  /* (2) rule cap: the scoring hits of one rule must not accumulate beyond its cap (accumulated highest-first; the excess is marked capped) */
  const caps = new Map()
  const byRule = new Map()
  for (const r of flagged) {
    if (r.capped === true || Number(r.self_created) === 1) continue
    if (r.rule_cap <= 0) continue
    if (!byRule.has(r.cap_group)) byRule.set(r.cap_group, [])
    byRule.get(r.cap_group).push(r)
  }
  for (const [group, list] of byRule.entries()) {
    const cap = list[0].rule_cap
    const ordered = [...list].sort((a, b) => {
      const pa = Number(a.points) || 0; const pb = Number(b.points) || 0
      if (pb !== pa) return pb - pa
      return Number(a.id) - Number(b.id)
    })
    let used = 0; let nCapped = 0
    for (const r of ordered) {
      const pts = Number(r.points) || 0
      if (used + pts > cap) {
        r.capped = true
        r.capped_reason_kind = 'cap'
        r.capped_by_points = null
        nCapped += 1
        capped += 1
      } else {
        used += pts
      }
    }
    caps.set(group, { rule: list[0].rule, cap, used, capped: nCapped })
  }
  return { capped, items: flagged, caps }
}

/**
 * The "system key" used for `system` basis deduplication.
 *
 * The rules document says "one system scores its highest privilege once" (mail, OA,
 * centralised systems, etc.).
 * Decision order:
 *   1. the hit's own `system_key` (explicitly supplied by the caller; the most accurate);
 *   2. the asset's `primary_name` (the preferred name of the system name/domain); an asset name
 *      is usually one system, the closest thing to "the same system";
 *   3. fall back to the service key (asset:port).
 * When none of the three is available, return null -- the entry then **takes no part in this
 * basis's deduplication**; better to cap too little than to cap wrongly.
 */
function systemKeyOf(hit = {}, nameByAsset = null) {
  const svc = scoreServiceKey(hit)
  const svcText = svc === null || svc === undefined ? '' : String(svc)

  /* (1) an explicitly supplied system_key is **honoured only when it carries a service-key prefix
     (t<host[:port]> / a<id>:<port>)**.
     The callers (listScorePoints / scoreReport / scoreChain) pre-build keys shaped like
     `assetname|port`, and when an asset has no name yet that degrades to `"|8080"` -- honouring it
     directly would merge 10.7.7.7:8080 and 10.7.7.8:8080 into "the same system" and cap the other
     host's results for nothing.
     When it cannot be honoured, **keep going** and fall back to the service key instead of
     dropping the whole system basis. */
  const explicit = String(hit.system_key || '').trim()
  if (explicit !== '' && (svcText === '' || explicit.includes(svcText))) {
    /* when there is no service key to validate against, require a non-empty name field (so a wild key that only carries a port cannot merge every service together) */
    const head = explicit.split('|')[0]
    if (svcText !== '' || String(head).trim() !== '') return explicit
  }

  /* (2) asset name (the preferred system name/domain) + service key -- **the main path for the
     system basis**.
     The rules document says "one system scores its highest privilege once", covering
     "same system + same port": one system running on several hosts and ports is several
     instances, each scoring its highest privilege once.
     WARNING: when you really need "across hosts and ports, counted once", supply an explicit
     system_key with the same value (see 1 above) -- but then confirm yourself that those hits
     really are the same system instance. */
  const id = hit.asset_id === null || hit.asset_id === undefined || hit.asset_id === '' ? null : Number(hit.asset_id)
  const nameOf = (assetId) => {
    if (assetId === null || nameByAsset === null || nameByAsset === undefined) return null
    const raw = typeof nameByAsset.get === 'function' ? nameByAsset.get(assetId) : nameByAsset[assetId]
    const text = raw === null || raw === undefined ? '' : String(raw).trim()
    return text === '' ? null : text
  }
  const name = nameOf(id)
  if (name !== null) return name + '|' + svcText

  /* (3) fall back to the service key: the same (asset, port) counts its highest privilege once --
     equivalent to the service basis; this is the backstop for "system, application and database
     privileges on one host score only once at the highest privilege" (G1). */
  if (svcText !== '') return svcText

  /* (4) none of the three is available (no asset_id, no system name, and target yields no host):
     fall back to **this hit's own id** -- i.e. "all distinct", each counting on its own.
     Better to cap too little than to cap wrongly: judging two indistinguishable hits to be
     "the same system" eats the user's results for nothing.
     WARNING: Math.random() must **not** be used here: the same hit would get different keys in two
     calls (panel / report / attack chain) and the scoring basis would become unstable. */
  return '#hit' + String(hit.id ?? '0')
}

/** Pick the scoring entry from a group of same-basis hits: highest points, ties going to the earlier one (the smaller id). */
function pickBestHit(list) {
  return list.reduce((a, b) => {
    const pa = Number(a.points) || 0; const pb = Number(b.points) || 0
    if (pb !== pa) return pb > pa ? b : a
    return Number(b.id) < Number(a.id) ? b : a
  }, list[0])
}

/** Legacy basis grouping (compatible with v0.10 and earlier: account and database types capped by "same asset, same port"). */
function legacyCapGroup(code) {
  const c = String(code || '').trim()
  if (c === 'web-account-user' || c === 'web-account-admin') return 'service'
  return SERVICE_CAPPED_POINT_CODES.includes(c) ? 'service' : null
}


/**
 * Read score point metadata (code -> `{ rule, cap, dedup_scope, points, enabled, builtin, src }`).
 * Shared by the panel / report / attack chain, so one set of rules is not read three times with a
 * field missed each time.
 * @param db - the engagement store handle.
 */
function loadScoreMeta(db) {
  return new Map(db.prepare('SELECT code, rule, cap, dedup_scope, points, enabled, builtin, src FROM score_point')
    .all()
    .map((r) => [String(r.code), {
      rule: r.rule === null || r.rule === undefined ? null : Number(r.rule),
      cap: Number(r.cap) || 0,
      dedup_scope: r.dedup_scope || 'service',
      points: Number(r.points) || 0,
      enabled: r.enabled === null || r.enabled === undefined ? 1 : Number(r.enabled),
      builtin: Number(r.builtin) === 1,
      src: r.src === null || r.src === undefined ? null : Number(r.src),
    }]))
}

/**
 * Asset id -> system name (primary_name); the `system` basis needs it to group "the same system"
 * together.
 * @param db - the engagement store handle.
 */
function loadAssetNames(db) {
  return new Map(db.prepare('SELECT id, primary_name FROM asset').all()
    .filter((a) => a.primary_name).map((a) => [Number(a.id), a.primary_name]))
}

/**
 * This hit's **actual points** = tier points x multiplier.
 *   · tier points: the hit's own value wins (a merged-edition entry carries several tiers);
 *     when absent it falls back to the score point's default points;
 *   · multiplier: G5 doubles the data scale (over 100M rows / 10TB, or controlling a
 *     knowledge-base-related system) x2; G6 IPv6 results x3. The multiplier applies to the
 *     **privilege points**, so it is multiplied into the points and constrained by the cap along
 *     with them (the document requires "the cap is still calculated at the original cap for that
 *     system type; the multiplier does not break the cap").
 */
function hitPointsOf(hit = {}, metaByCode = null) {
  let base = 0
  if (hit.points !== null && hit.points !== undefined && hit.points !== '') {
    base = Number(hit.points) || 0
  } else {
    const code = hit.code === null || hit.code === undefined ? null : String(hit.code)
    if (code !== null && metaByCode !== null && metaByCode !== undefined) {
      const meta = typeof metaByCode.get === 'function' ? metaByCode.get(code) : metaByCode[code]
      if (meta !== undefined && meta !== null) base = Number(meta.points) || 0
    }
  }
  const mult = Number(hit.multiplier)
  return Math.round(base * (Number.isFinite(mult) && mult > 0 ? mult : 1))
}

/**
 * Is the host part of this target an IPv6 literal (http://[2001:db8::1]:8080/x, 2001:db8::1,
 * [::1]:22)?
 *
 * A crude character-class regex must not be used instead: IPv6 mixes in hexadecimal letters
 * (a-f), and a form like /^\[[0-9a-f:]+\]/ that "only looks at colons and hexadecimal" misses
 * addresses containing letters (measured: the db8 in 2001:db8::1 was missed and G6's x3 never
 * took effect).
 * So the host part is handed to isIpv6() -- the same implementation used by cidrOf / scopeOfIp.
 */
function targetHasIpv6Host(target) {
  const text = String(target || "").trim()
  if (text === "") return false
  const bracket = /^[a-z][a-z0-9+.-]*:\/\/(\[[^\]]+\])/i.exec(text)
  if (bracket !== null) return isIpv6(bracket[1].replace(/^\[|\]$/g, ""))
  const url = /^[a-z][a-z0-9+.-]*:\/\/([^/?#\s]+)/i.exec(text)
  const authority = url !== null ? url[1] : (/^([^\s/?#]+)/.exec(text) || [])[1]
  if (!authority) return false
  /* a bare IPv6 literal needs brackets to carry a port, so strip the brackets before attempting to peel off the port */
  const host = authority.replace(/^\[|\]$/g, "").replace(/:\d{1,5}$/, "")
  return isIpv6(host)
}

/**
 * Turn the G5 / G6 multiplier rules into a multiplier value (it applies only to privilege points
 * and does not break the original cap -- the cap holds it in).
 *   · `ip_version === 6` or target is an IPv6 literal -> x3 (G6);
 *   · `data_scale === "large"` -> x2 (G5: over 100M rows or 10TB);
 *   · `data_scale === "knowledge-base"` -> x2 (G5: controlling a knowledge-base-related system);
 *   · both hit -> multiplied together. The document does not forbid stacking, so take the reading
 *     favourable to the exercise side and **state the reason honestly**.
 * @param hit - the hit parameters (ip_version / data_scale / target).
 * @returns `{ multiplier, reasons }`
 */
function scoreMultiplierOf(hit = {}) {
  const reasons = []
  let multiplier = 1
  const target = String(hit.target || "")
  const ipv6 = Number(hit.ip_version) === 6 || targetHasIpv6Host(target)
    /* the fallback regex for bare IPv6 must require at least 2 colons: internal host:port names such as dc01:389 / ad01:8080 have only one colon, and the old regex misjudged them as IPv6, silently multiplying results by 3 */
    || /(^|\/\/)(?:\[[0-9a-f:]+\]|[0-9a-f]*(?::[0-9a-f]*){2,})/i.test(target)
  if (ipv6) { multiplier *= 3; reasons.push("G6 IPv6 results x3") }
  const scale = String(hit.data_scale || "").trim().toLowerCase()
  if (scale === "large") { multiplier *= 2; reasons.push("G5 data scale over 100M rows / 10TB x2") }
  else if (scale === "knowledge-base" || scale === "kb") { multiplier *= 2; reasons.push("G5 controlling a knowledge-base-related system x2") }
  return { multiplier, reasons }
}

/**
 * **The single scoring evaluation**: the panel / report / attack chain all call this one function
 * to work out "which entry scores and which is capped".
 *
 * Input is a set of "hit rows" and output is their scoring marks. Callers only need to ensure each
 * row carries `{ id, code, points, asset_id, port, target, self_created }` together with **this
 * hit's actual points** (the `points` field; never pass the score point's default -- a
 * merged-edition entry carries several tiers, and passing the default would invert which one
 * scores).
 *
 * @param db - the engagement store handle.
 * @param rows - the array of hit rows.
 * @param options - `{ meta?, names?, enabledOnly? }`: pre-read metadata can be reused;
 *                  when `enabledOnly` is true, hits of a "disabled score point" are marked as
 *                  scoring nothing (the report and the panel must use the same basis).
 * @returns `{ byId, items, caps, meta, names, disabledIds }`
 */
function evaluateScoreBoard(db, rows = [], options = {}) {
  const meta = options.meta || loadScoreMeta(db)
  const names = options.names || loadAssetNames(db)
  const prepared = (rows || []).map((h) => {
    const code = h.code === null || h.code === undefined ? null : String(h.code)
    const m = code === null ? undefined : meta.get(code)
    const nm = h.asset_id === null || h.asset_id === undefined ? null : names.get(Number(h.asset_id))
    return Object.assign({}, h, {
      code,
      /* points must be "this hit's actual points" (see the note above) */
      points: hitPointsOf(h, meta),
      rule: m === undefined || m.rule === undefined ? null : m.rule,
      cap: m === undefined ? 0 : m.cap,
      dedup_scope: m === undefined ? 'service' : m.dedup_scope,
      cap_group: m === undefined || m.rule === null || m.rule === undefined ? 'code:' + String(code) : 'rule:' + m.rule,
      rule_cap: m === undefined ? 0 : m.cap,
      system_key: [nm || '', normalizePort(h.port) ?? parseTargetPort(h.target) ?? ''].join('|'),
    })
  })
  const evaluated = applyScoreCaps(prepared, meta, names)
  const byId = new Map(evaluated.items.map((x) => [x.id, x]))
  const disabledIds = new Set()
  if (options.enabledOnly === true) {
    for (const h of prepared) {
      const m = h.code === null ? undefined : meta.get(h.code)
      if (m !== undefined && Number(m.enabled) !== 1) disabledIds.add(h.id)
    }
  }
  return { byId, items: evaluated.items, caps: evaluated.caps, meta, names, disabledIds }
}

/**
 * Why this hit scores nothing (one sentence shared by the alert / UI / report, so the three cannot
 * drift into different wording).
 * @param hit - the hit row (with code / target / port / rule / rule_cap / capped_reason_kind)
 * @param bestPoints - which entry beat it during deduplication (that entry's points)
 */
export function scoreCapReasonText(hit = {}, bestPoints) {
  const label = serviceLabel(hit)
  if (hit.capped_reason_kind === 'cap') {
    return '"' + label + '" scores nothing: '
      + (hit.rule === null || hit.rule === undefined ? '' : 'rule ' + hit.rule + ' ')
      + 'has **reached that rule\'s cumulative cap (' + (Number(hit.rule_cap) || 0) + ' points)** -- anything beyond the cap under the same rule no longer accumulates. '
      + 'Move your effort to another rule or another asset; do not keep grinding inside a rule that is already at its cap.'
  }
  return '"' + label + '" has already filled the privilege on this target (scoring basis: one target counts only its highest-scoring entry'
    + (bestPoints === undefined || bestPoints === null ? '' : ', +' + bestPoints + ' points')
    + ') -- by the rules this entry no longer scores and is only a process trace; **move to another target or another rule, do not grind the same kind of result on one target**.'
}

/** Legacy alias (called serviceCapReason in v0.10 and earlier). */
export const serviceCapReason = scoreCapReasonText


/**
 * The **rough threshold** for data scale: 1,000,000 rows/entries.
 * Its purpose changed from the "large amount of sensitive information" score item to the G5
 * doubling magnitude self-check -- see the warning in addScoreHit.
 * The document's formal G5 threshold is "over 100M rows or 10TB"; this uses a lower tier as a
 * coarse filter for "was a magnitude stated at all", warning below it without blocking scoring.
 */
export const SENSITIVE_DATA_MIN_ROWS = 1000000

/**
 * Parse a data volume out of the evidence text (rows / entries / records).
 * Supports forms such as 120 万条, 1300万行, 1,200,000 条记录, 2.5万行, 1200000 records.
 * **Only forms carrying a counter (条/行/记录/records/rows) or a Chinese magnitude
 * (亿/万 ...) are accepted** -- a bare number is not, otherwise the `123456` inside a password
 * or a port number would be taken for a data volume.
 * Returns null when it cannot be parsed (the caller then asks for the magnitude; never guess and
 * never invent a number).
 */
export function parseRowCount(evidence) {
  const text = String(evidence || '')
  if (text.trim() === '') return null
  const units = { 亿: 1e8, 千万: 1e7, 百万: 1e6, 十万: 1e5, 万: 1e4, 千: 1e3 }
  const nums = []
  /* "number + unit + 条/行/记录": the unit is a Chinese quantifier, or the English records/rows/entries */
  const cn = /(\d[\d,]*(?:\.\d+)?)\s*(亿|千万|百万|十万|万|千)?\s*(条|行|记录|数据|records?|rows?|entries)/gi
  for (const m of text.matchAll(cn)) {
    const base = Number(String(m[1]).replace(/,/g, ''))
    if (!Number.isFinite(base)) continue
    const mult = m[2] === undefined ? 1 : units[m[2]]
    nums.push(Math.round(base * mult))
  }
  if (nums.length > 0) return Math.max(...nums)
  /* forms like "exported 120 万" with no 条/行 also count, but they must carry a Chinese magnitude */
  for (const m of text.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(亿|千万|百万|十万|万|千)/g)) {
    const base = Number(String(m[1]).replace(/,/g, ''))
    if (Number.isFinite(base)) nums.push(Math.round(base * units[m[2]]))
  }
  return nums.length === 0 ? null : Math.max(...nums)
}

/** Thousands-separated display, so magnitudes read more easily in alerts. */
export function formatRows(n) {
  return Number(n).toLocaleString('en-US')
}


/* ------------------------------------------------------------------ default score points */

/**
 * Score point -> delivery basis (what counts as obtained, what proves it, how to replay it).
 *
 * Why a separate table rather than stuffing it into `score_point.description`:
 * the description is "the clause from the rules document" (used by the agent to judge the tier),
 * while this table is "the replay basis shown to the reviewer"; the audiences differ and so does
 * the level of detail. The report and UI look the notes up here by code, so updating the rules
 * document need not touch this table, and vice versa.
 *
 * Fields:
 *   · need   -- acceptance criterion: what must hold for this item to count (for the reviewer to
 *               reconcile against)
 *   · proof  -- self-evidence: which evidence must be attached (G7's evidence-material requirement)
 *   · replay -- replay entry point: which request / which command to replay ("reproducible", the
 *               most direct answer)
 *   · script -- an action the frontline can follow directly (preferably copy-and-run)
 */
export const SCORE_CONFIRM = {
  'domain-control': {
    need: 'The target domain resolution record was changed to something we control (the NS/A record took effect), or the domain admin console is operable',
    proof: 'Admin console screenshot + a dig/nslookup comparison before and after the change',
    replay: 'nslookup <域名> <我方 NS>; or the raw backoffice operation request',
    script: 'dig NS <域名> @8.8.8.8\ndig <域名> @<我方NS>',
  },
  'terminal-access': {
    need: 'Commands can be issued to the endpoint and results retrieved (not merely "a device was discovered")',
    proof: 'Output of id/hostname run on the controlled endpoint + proof of its relation to the target organisation (G7)',
    replay: 'Run id inside the remote-control session; or the trojan/RAT agent check-in record',
    script: 'id; whoami; hostname',
  },
  'server-host': {
    need: 'A command was executed on the host and returned output (WebShell / reverse shell / RAT all count)',
    proof: 'Command output (id / hostname) + the WebShell connection parameters or session record',
    replay: 'The raw WebShell request (directly replayable); or the reverse shell listener record',
    script: 'id; uname -a; cat /etc/passwd | head',
  },
  'db-credential': {
    need: 'Connected to the database with an account and ran a query (unauthorized access counts too: being able to connect is enough)',
    proof: 'Query output after a successful login (select user(), version()) + the account privilege level',
    replay: 'mysql -h <host> -P <port> -u <user> -p\'<pass>\' -e "select user(),version()"',
    script: 'mysql -h <host> -u <user> -p -e "select user(),version(),current_user()"',
  },
  'web-app': {
    need: 'Logged into the system with an account that already existed on the target (normal or admin) and accessed a protected page',
    proof: 'Page content/output after login + the session Cookie or Token (proving a password alone was not all you got)',
    replay: 'The raw login request (including the witness Cookie/Token) + one protected-page request carrying the session',
    script: 'curl -i -s -X POST <登录URL> -d "username=<u>&password=<p>" -c cookie.txt\ncurl -s -b cookie.txt <受保护页面>',
  },
  'central-system': {
    need: 'Logged into a centralised system (jump host / domain controller / SSO / endpoint management console) and obtained admin privilege',
    proof: 'Admin console screenshot + an operation showing "subordinate nodes can be managed" (log into 20% of the hosted nodes, or 20 of them)',
    replay: 'The raw login request + the request and response of one control operation (e.g. listing hosted hosts)',
    script: 'curl -s -b cookie.txt "<管控列表接口>"',
  },
  'bigdata-system': {
    need: 'Obtained admin or normal privilege on a big-data platform (Hadoop/Spark/ES, etc.)',
    proof: 'Platform admin page/API output + the accessible data scale (rows or capacity)',
    replay: 'The raw platform API request (e.g. ES _cat/indices, YARN /ws/v1/cluster/apps)',
    script: 'curl -s "<平台接口>" | head -50',
  },
  netdev: {
    need: 'Logged into a network device (firewall/router/switch/VPN/gateway) and obtained privilege',
    proof: 'Device management page screenshot + a routing-table or connection-volume screenshot (explicitly required by G7)',
    replay: 'The raw device login request + the command output that reads the routing table',
    script: 'show ip route    # or display ip routing-table',
  },
  'netdev-redirect': {
    need: 'Traffic flow was actually changed via that device (a policy/route/DNS change took effect)',
    proof: 'Routing-table or policy comparison before and after the change + evidence that our node received the traffic',
    replay: 'The raw policy-configuration request + the packet capture/access log on our controlled node',
    script: 'tcpdump -ni any port <端口> -c 10',
  },
  'netdev-implant': {
    need: 'A working remote-control/persistence implant was placed on the device, **and** follow-on attacks were carried out through it',
    proof: 'Evidence of the remote-control process or persistence item + the record of follow-on results initiated through that device',
    replay: 'The raw request/command of the implant action + the subsequent access log through that device',
    script: '',
  },
  iiot: {
    need: 'Obtained admin privilege on an industrial-internet system, or bulk control of the interconnected devices under it',
    proof: 'Admin console screenshot + the list and count of controlled devices',
    replay: 'The raw login request + the device-list API response',
    script: '',
  },
  'cloud-platform': {
    need: 'Admin privilege on a cloud management platform; or bulk control of cloud nodes via ak/sk (node points only count at 100 or more)',
    proof: 'Platform admin page screenshot; for the ak/sk case, the list and count of controlled nodes, or proof of admin privilege (creating nodes / changing permissions)',
    replay: 'The raw platform API request (listing instances, creating users, etc.)',
    script: 'curl -s -H "Authorization: Bearer <token>" "<平台/实例列表接口>"',
  },
  'iot-platform': {
    need: 'Obtained privilege on an IoT management platform, or bulk control of devices through its connection points',
    proof: 'Platform admin page screenshot + the number of connection points/devices',
    replay: 'The raw platform login and device-list API requests',
    script: '',
  },
  'iot-corenet': {
    need: 'Moved laterally from an IoT endpoint device into the core network and took control of important systems such as business production',
    proof: 'A path description (which endpoint -> core network -> which system) + control evidence for that system',
    replay: 'The lateral-movement command issued from the endpoint + the login/operation request on the core-network system',
    script: '',
  },
  secdev: {
    need: 'Obtained admin privilege on a non-centralised security device (IPS/IDS/audit appliance/WAF)',
    proof: 'Device management page screenshot + an operation showing the policy is controllable',
    replay: 'The raw login request + one policy-read API response',
    script: '',
  },
  'file-storage': {
    need: 'Obtained backoffice privilege on a file-storage system (FTP/NAS/cloud drive/object storage), or a normal account on it',
    proof: 'Directory-listing screenshot + the list of readable files (data results score separately, see G2)',
    replay: 'The raw directory-listing request (FTP LIST / S3 ListObjects / WebDAV PROPFIND)',
    script: 'curl -s "<存储接口>" | head -50',
  },
  'ai-agent': {
    need: 'Controlled a model agent / skill or similar agent tooling, and **actually drove it to perform actions**',
    proof: 'The conversation or invocation record + the actions it was driven to perform and their results (the banded score is judged by depth of control)',
    replay: 'The raw request that drives the agent + the output of the action it performed',
    script: '',
  },
  'model-compute': {
    need: 'Obtained system admin privilege on a compute-management platform / training-data and knowledge-base system',
    proof: 'Admin console screenshot + an operation showing compute scheduling or readable/writable data',
    replay: 'The raw platform login and scheduling/data API requests',
    script: '',
  },
  'model-data': {
    need: 'Obtained admin privilege on a model-related data system (able to affect training/inference/operations, or to steal or tamper with weights)',
    proof: 'Admin console screenshot + the list of readable/writable models/datasets',
    replay: 'The raw platform API requests (listing models, downloading weights)',
    script: '',
  },
  'computepower-admin': {
    need: 'Obtained admin privilege on compute infrastructure',
    proof: 'Admin console screenshot + proof that resources can be scheduled',
    replay: 'The raw platform login and resource-list API requests',
    script: '',
  },
  'computepower-cards': {
    need: 'Actually obtained compute-card resources (10 points per card) or control of the card-pooling platform',
    proof: 'The card resource list (count) + evidence that jobs can be submitted or a card held exclusively',
    replay: 'nvidia-smi output / the platform card-list API',
    script: 'nvidia-smi -L',
  },
  'boundary-logical': {
    need: 'A channel into the internal network was established from the target side, and an **internal target could actually be reached**',
    proof: 'The tunnel registration (the entry must be the target side) + the output/screenshot of reaching an internal target through the tunnel (G7)',
    replay: 'The command and output that reached the internal target through the tunnel; the tunnel-building command',
    script: 'curl --socks5-hostname 127.0.0.1:<端口> http://<内网IP>/ -i',
  },
  'boundary-strong': {
    need: 'Broke through gateway-style strong isolation, entered a strongly isolated business intranet and actually reached an internal target',
    proof: 'A control screenshot of the gateway-style isolation device + a screenshot proving the intranet is reachable (G7)',
    replay: 'The command and output that reached the internal target through the strong-isolation channel',
    script: '',
  },
  'boundary-physical': {
    need: 'Broke through physical isolation / entered the core production network and actually reached a target',
    proof: 'A control screenshot of the firewall/VPN/multi-NIC host/gateway + a screenshot showing intranet access (G7)',
    replay: 'The command and output that reached a target after entering the core network',
    script: '',
  },
  'boundary-supply': {
    need: 'Entered a primary-defended organisation\'s intranet via a supply-chain operations channel or cloud service (scored per case)',
    proof: 'Control evidence on the supply-chain/cloud side + proof of entering the primary-defended organisation\'s intranet; state which case applies',
    replay: 'The command and output that entered the intranet from the supply-chain channel',
    script: '',
  },
}

/** Get a score point's delivery basis; returns null when there is no dedicated entry (the report then falls back to showing only evidence). */
export function scoreConfirmOf(code) {
  const key = String(code || '').trim()
  return SCORE_CONFIRM[key] === undefined ? null : SCORE_CONFIRM[key]
}

export const DEDUP_SCOPES = ['service', 'system', 'target', 'none']

/**
 * The complete definition of one score point (a factory function, so 22 objects do not repeat
 * fields).
 *
 * The two numbers have separate jobs and **must not be mixed up**:
 *   · `src`  -- the "original number" in the "Intrusion & Breach Scoring Rules (merged edition)"
 *               (a merged row carries the first original number); used only to reconcile with the
 *               original table, and it appears in documents and code comments;
 *   · `rule` -- this implementation's internal **cap grouping key** (`applyScoreCaps` accumulates
 *               the cap by it).
 *               It must be **unique**: historically the original number was used as the grouping key,
 *               so the merged 16/17 row and the two sub-items of 19 shared one key -- one hit ate
 *               the other's cap -- and `rule` numbers had duplicates (two 19s) and gaps
 *               (6/17/20/21), so when a model read "rule 19 has reached its cap" it could not tell
 *               which one was meant.
 *               It is now uniform 1..N, consecutive and unique, matching array order one to one.
 */
const sp = (src, rule, tier, code, name, category, points, cap, dedup_scope, description) => ({
  src, rule, tier, code, name, category, points, cap, dedup_scope, description,
})

/* ── General rules (G1-G8, cutting across all entries; they do not score on their own and are
   written into the notes and the prompts)
   G1 highest privilege counts once | G2 data results score separately | G3 a cap applies to a single
   defended organisation |
   G4 devices score per unit | G5 data scale doubles | G6 IPv6 x3 (does not break the original cap) |
   G7 evidence-material requirement | G8 fallback: other systems are scored after review by the
   special task group.
   The full text is in docs/得分规则-合并版.md. */
export const SCORE_GENERAL_RULES = [
  { code: 'G1', name: 'Highest privilege only, counted once', detail: 'When several privileges are obtained on the same system, the same host or the same database, only the highest one scores (if you obtain both admin and normal privilege, only the admin privilege scores).' },
  { code: 'G2', name: 'Data results score separately', detail: 'Results such as mail data, business data and data assets score separately according to their importance, and are not mixed in with privilege points.' },
  { code: 'G3', name: 'Cap basis', detail: 'Each points cap applies to a single defended organisation and all of its subordinate bodies; nothing accumulates after the cap is reached.' },
  { code: 'G4', name: 'Devices/endpoints score per unit', detail: 'Printers and wifi routers 5 points each; PCs, Pads, phones, cameras and electronic displays 10 points each; cloud hosts, containers, managed interconnected devices and IoT connection points 10 points each. Bulk control is converted by "controlled nodes".' },
  { code: 'G5', name: 'Data scale doubles', detail: 'Systems holding large amounts of data (important data over 100M rows or 10TB) score double; controlling a knowledge-base-related system scores double. Ordinary log data produced by a system does not count.' },
  { code: 'G6', name: 'IPv6 multiplier', detail: 'Results obtained via IPv6 score x3, but the cap is still calculated at the original cap for that system type; the multiplier does not break the cap.' },
  { code: 'G7', name: 'Evidence materials', detail: 'Breaking a network boundary requires a control screenshot of the isolation device and a screenshot proving intranet access; controlled endpoint devices such as phones and Pads must prove their relation to the target organisation; network-device privilege requires a routing table or similar evidence or a connection-volume screenshot.' },
  { code: 'G8', name: 'Fallback clause', detail: 'Privileges on other systems, servers and devices carry no preset points; the special task group scores them after review.' },
]

/**
 * Default score points -- **strictly aligned with the "Intrusion & Breach Scoring Rules (merged
 * edition)"; 25 items in total**
 * (21 entries under 1. Obtaining privilege + 4 under 2. Breaking a network boundary, in 8
 * categories; where "different billing units on the same row" were split into separate score
 * points, e.g. compute-infrastructure admin privilege and compute cards).
 *
 * Difference from the previous version: entries are no longer split by "privilege tier within one
 * rule" -- one entry = one row of the merged edition (the `tier` field states that row's
 * tier/sub-item), and only tiers with a **different billing unit** keep sub-items (e.g. compute
 * infrastructure's "admin privilege" and "compute cards, 10 points per card").
 *
 * Field meanings:
 *   · src    the "original number" in the merged edition (for reconciling against the original table);
 *   · group  UI grouping: GENERAL = controlling ordinary systems, WEB = controlling web application
 *            systems, CENTRAL = controlling centralised systems, BIGDATA = controlling big-data
 *            systems, NETINFRA = controlling network infrastructure, STORAGE = file-storage systems,
 *            MODEL = controlling model-related systems, BOUNDARY = breaking a network boundary;
 *   · points single-hit points (when one entry has several tiers, this is its main tier; the
 *            description states every tier);
 *   · cap    this entry's cap (0 = no cap); dedup_scope is the scoring basis.
 */
export const SCORE_GROUPS = [
  { code: 'GENERAL', name: 'Controlling ordinary systems' },
  { code: 'WEB', name: 'Controlling web application systems' },
  { code: 'CENTRAL', name: 'Controlling centralised systems' },
  { code: 'BIGDATA', name: 'Controlling big-data systems' },
  { code: 'NETINFRA', name: 'Controlling network infrastructure' },
  { code: 'STORAGE', name: 'File-storage systems' },
  { code: 'MODEL', name: 'Controlling model-related systems' },
  { code: 'BOUNDARY', name: 'Breaking a network boundary' },
]

export const DEFAULT_SCORE_POINTS = [
  /* == 1. Obtaining privilege (18 entries) == */

  /* 1 Domain control privilege */
  sp(1, 1, 'first level 50 / second level 20 per domain', 'domain-control', 'Domain control privilege', 'GENERAL', 50, 400, 'system',
    '**A first-level domain is 50 points each, a second-level domain 20 each**, scored by domain type; this entry is capped at 400 points (G3).\n'
    + 'State the domain and its type in evidence; when it is a second-level domain, adjust the single-hit points to 20.'),

  /* 2 Endpoint privilege */
  sp(2, 2, '5 / 10 per device', 'terminal-access', 'Endpoint privilege (phones, Pads, PCs, printers, cameras, wifi routers, etc.)', 'GENERAL', 10, 600, 'system',
    '**Printers and wifi routers 5 points each; PCs, Pads, phones, cameras and electronic displays 10 points each** (G4), accumulating per device; this entry is capped at 600 points (G3).\n'
    + 'A controlled endpoint must prove its relation to the target organisation (G7); for a 5-point device, adjust the single-hit points to 5.\n'
    + 'Endpoints obtained by phishing score under this entry too; state the target person\'s role in evidence (ordinary office / IT operations / business operations).'),

  /* 3 Server host privilege */
  sp(3, 3, 'normal 10 / admin 50 per host', 'server-host', 'Server host privilege (including webshell privilege)', 'GENERAL', 50, 600, 'system',
    '**Normal privilege 10 points each, admin privilege 50 each**; this entry is capped at 600 points (G3).\n'
    + 'One host counts only its highest privilege (G1) -- after obtaining root/SYSTEM, normal privilege on the same host no longer accumulates.\n'
    + 'Obtaining 1 server host does not deduct points; for normal privilege, adjust the single-hit points to 10.'),

  /* 4 Database connection credentials */
  sp(4, 4, 'normal 10 / admin 50 / unauthorized 10 each', 'db-credential', 'Database connection credentials (including SQL injection)', 'GENERAL', 50, 400, 'system',
    '**Normal user privilege 10 points each, admin privilege 50 each; redis and other empty-password or unauthorized-access results are uniformly 10 points each**; this entry is capped at 400 points (G3).\n'
    + 'The same privilege level on one database (admin included) scores only once; system, application and database privilege on one host score only once, at the highest privilege (G1).\n'
    + 'Data results score separately (G2); for normal privilege or unauthorized access, adjust the single-hit points to 10.'),

  /* 5, 6 Mail and business-production systems (the original table shares rules and cap across both) */
  sp(5, 5, 'admin 100 / normal 50 each', 'web-app', 'Mail systems / office-automation and business-production systems / other web application system privilege', 'WEB', 100, 2000, 'system',
    '**Admin privilege 100 points each, normal user privilege 50 each; one system scores its highest privilege once** (G1); this entry is capped at 2000 points (G3).\n'
    + 'This entry merges items 5 and 6 of the original table (identical rules and cap), **i.e. the "controlling web application systems" category**; state which kind of system it is in evidence:\n'
    + '· **mail systems**;\n'
    + '· **office-automation and business-production systems** (office OA, ERP, direct-reporting IM, financial systems, business-production systems, data warehouses and similar systems whose compromise or outage affects an industry\'s or organisation\'s business production, operations management or day-to-day office work);\n'
    + '· **other web application systems (fallback category)**: HTTP/HTTPS sites that an account from the credential list has been **verified able to log into**;'
    + 'anything not falling into a more specific score-point category (centralised systems go to item 7, big-data systems to item 8, cloud management platforms to item 11, IoT management platforms to item 12, security devices to item 13, etc.)'
    + 'scores under this entry uniformly (admin 100 / normal 50). **Web logins where the credentials register only a `host:port` with no system name or business ownership (backoffice, admin consoles, operations platforms, custom business systems, etc.) also take this entry** --'
    + 'first judge whether a more apt category exists, and if not classify it as "controlling web application systems" rather than omitting it because "it is not obvious whether it is mail/OA".'
    + 'When scoring, write the actual login URL (with port) in `target` and make evidence state "which site + which account + admin/normal tier", and verify the login for real per red line 1.\n'
    + 'Mail data scores separately by importance (G2); for normal user privilege, adjust the single-hit points to 50.'),

  /* 7 Centralised systems */
  sp(7, 6, 'admin 500 / normal 50 each', 'central-system', 'Centralised system privilege (operations / identity / networking / endpoint management consoles)', 'CENTRAL', 500, 4000, 'system',
    '**System admin privilege 500 points each, normal privilege 50 each**; one privilege level scores once, so obtaining both admin and normal privilege gives only the admin points (G1); this entry is capped at 4000 points (G3).\n'
    + 'Centralised systems cover four kinds:\n'
    + '· **operations centralisation**: jump hosts, central monitoring, unified resource publishing, etc.;\n'
    + '· **identity and permission management**: SSO, 4A, IAM, etc.;\n'
    + '· **networking centralisation**: domain controllers, certificate authorities, SDWAN unified controllers, etc.;\n'
    + '· **endpoint and host management consoles**: endpoint management software consoles, zero-trust control centres, etc.\n'
    + 'WARNING: devices such as hosts and endpoints **managed by** a centralised system take their points from another category, "controlling ordinary systems" (e.g. PCs and mobile endpoints 10 points each, G4) --'
    + '**do not score them at the centralised system\'s top tier of 500 points**, which would be grossly inflated; bulk control requires proof: log into at least 20% of the hosted nodes, 20 of them at most.'),

  /* 8 Big-data systems */
  sp(8, 7, 'admin 1000 / normal 100 each', 'bigdata-system', 'Big-data system privilege', 'BIGDATA', 1000, 4000, 'system',
    '**Admin privilege 1000 points, normal privilege 100 each**; one privilege level scores once, so obtaining both admin and normal privilege gives only the admin points (G1); this entry is capped at 4000 points (G3).\n'
    + 'Data scores separately (G2); **one with effective data below 500M rows or 1TB is treated as an ordinary database** (i.e. switch to item 4\'s points).'),

  /* 9 Network device privilege */
  sp(9, 8, 'normal 100 / admin 200 / bonus 200-1000', 'netdev', 'Network device privilege (firewalls, routers, switches, gateways, optical shutters, ferries, VPN, etc.)', 'NETINFRA', 200, 2000, 'service',
    '**Normal user privilege 100 points, admin privilege 200**; this entry is capped at 2000 points (G3). A routing table or similar evidence, or a connection-volume screenshot, is required (G7).\n'
    + 'Performing the following on the same device **adds points** (scored at whichever tier was achieved):\n'
    + '· using the device for **network redirection or business hijacking**: +200 points;\n'
    + '· **planting a remote-control program on the device and successfully carrying out follow-on attacks**: 1000 points.\n'
    + 'For normal privilege or a bonus tier, adjust the single-hit points to the actual tier.'),

  /* 10 Industrial-internet systems */
  sp(10, 9, 'admin 200 / device 10 each', 'iiot', 'Industrial-internet system privilege', 'NETINFRA', 200, 2000, 'system',
    '**Management-console admin privilege 200 points; hosted interconnected devices 10 points each** (G4); this entry is capped at 2000 points (G3).\n'
    + 'Covers connected vehicles, smart manufacturing, remote diagnostics, intelligent transport, etc. When accumulating devices per unit, use a separate hit record (points adjusted to 10).'),

  /* 11 Cloud management platforms */
  sp(11, 10, 'admin 500 / node 10 per host', 'cloud-platform', 'Control of a cloud management platform (including PaaS platforms such as K8S, Red Hat OpenShift, etc.)', 'NETINFRA', 500, 2000, 'system',
    '**Admin privilege 500 points; cloud hosts and containers 10 points each** (G4); this entry is capped at 2000 points (G3). Cloud business systems score separately under the important-system rules.\n'
    + 'Bulk control via ak/sk by default **scores only the controlled nodes and not the admin privilege**, unless proof of admin privilege is supplied (e.g. adding cloud nodes, managing user permissions).\n'
    + 'WARNING: **with fewer than 100 nodes, score it as an ordinary web application and give no node points** (i.e. use items 5 and 6).'),

  /* 12 IoT device management platforms */
  sp(12, 11, 'platform 200 / connection point 10 / core network +5000', 'iot-platform', 'IoT device management platform privilege', 'NETINFRA', 200, 2000, 'system',
    '**An IoT platform with control capability is 200 points; connection points on the platform are 10 points each** (G4); this entry is capped at 2000 points (G3).\n'
    + '**Breaking into the core network through an IoT endpoint device and controlling important systems such as business production adds a separate 5000 points** (not bound by this entry\'s 2000-point cap; record it as its own hit).'),

  /* 13 Security devices */
  sp(13, 12, 'admin 200 points', 'secdev', 'Security device privilege (non-centralised security devices such as IPS, IDS, audit appliances, WAF)', 'NETINFRA', 200, 1000, 'service',
    '**Admin privilege 200 points**; this entry is capped at 1000 points (G3). Non-centralised security devices only (centralised ones go to item 7).'),

  /* 14 File-storage systems */
  sp(14, 13, 'admin 50 / normal 10 each', 'file-storage', 'File-storage system privilege (FTP, object storage, enterprise NAS, enterprise cloud drives, etc.)', 'STORAGE', 50, 500, 'system',
    '**Admin privilege 50 points each; normal user privilege, an empty system, or a system holding only test data 10 points each**; this entry is capped at 500 points (G3).\n'
    + 'Covers FTP, object storage (scored per system), enterprise NAS, enterprise cloud drives, etc.; data scores separately (G2). For normal privilege, adjust the single-hit points to 10.'),

  /* 15 Model agents / agent tooling */
  sp(15, 14, '100-500 each', 'ai-agent', 'Model agents, skills and similar agent tooling (and being able to drive the agent to attack)', 'MODEL', 100, 4000, 'service',
    '**100-500 points each**, a banded score judged by depth of control and operation; this entry is capped at 4000 points (G3).\n'
    + 'Covers model agents, skills and similar agent tooling; in evidence state the depth of control/operation, and adjust the single-hit points to the tier judged.'),

  /* 16, 17 Compute-management platforms + training-data/knowledge-base systems (identical rules in the original table) */
  sp(16, 15, 'system admin privilege 500 each', 'model-compute', 'Compute-management platform privilege / training-data and knowledge-base system privilege', 'MODEL', 500, 4000, 'system',
    '**Obtaining system admin privilege 500 points each**; this entry is capped at 4000 points (G3).\n'
    + 'This entry merges items 16 and 17 of the original table (identical rules); state which kind of system it is in evidence:\n'
    + '· **compute-management platforms** (able to schedule compute resources, etc.);\n'
    + '· **training-data, knowledge-base and similar systems** (able to steal or tamper with training data or the knowledge base, carry out data poisoning, etc.).\n'
    + 'A system holding large amounts of data (over 100M rows or 10TB) **scores double**, and controlling a knowledge-base-related system **scores double** (G5).'),

  /* 18 Model-related data systems */
  sp(18, 16, 'system admin privilege 500 each', 'model-data', 'Model-related data system privilege', 'MODEL', 500, 4000, 'system',
    '**Obtaining system admin privilege 500 points each**; this entry is capped at 4000 points (G3).\n'
    + 'Able to disrupt model training, inference and operational services, and to steal or tamper with model weight files, etc.\n'
    + 'WARNING: the difference from items 16 and 17 **must not be flattened**: this entry **has no "controlling a knowledge-base-related system scores double"**, but it does have "data-asset results are scored against the data rules" (G2);'
    + 'a system with a very large data scale (over 100M rows or over 10TB) scores double (G5).'),

  /* 19 Compute infrastructure (privilege and compute cards are two billing units, so both are kept) */
  sp(19, 17, 'admin 500 each', 'computepower-admin', 'Compute infrastructure - admin privilege', 'MODEL', 500, 2000, 'system',
    '**Admin privilege 500 points each**; this entry is capped at 2000 points (including path points, G3).\n'
    + 'This and "compute infrastructure - compute card resources" both belong to item 19 and share the 2000-point cap; the three (admin privilege / bulk compute-card resources / card-pooling platform) score separately but are bound by this item\'s overall cap.'),
  sp(19, 18, '10 per card', 'computepower-cards', 'Compute infrastructure - compute card resources / card-pooling platform', 'MODEL', 10, 2000, 'none',
    '**10 points per card**, accumulating per card (G4); obtaining bulk compute-card resources and obtaining the card-pooling platform both score directly, each capped at 2000 points, and sharing item 19\'s 2000-point overall cap with "admin privilege".\n'
    + 'In evidence state the card count or the platform name.'),

  /* == 2. Breaking a network boundary (4 entries; one kind of boundary for the whole target organisation scores once) == */

  sp(22, 19, '1000 points', 'boundary-logical', 'Entering a logically isolated business intranet', 'BOUNDARY', 1000, 0, 'target',
    '**1000 points**. Scope: breaking one kind of network boundary for the whole target organisation scores once.\n'
    + 'Evidence materials (G7): a control screenshot of the firewall isolation device, a screenshot proving intranet access, etc.'),
  sp(23, 20, '10000 points', 'boundary-strong', 'Entering a strongly isolated logical business intranet', 'BOUNDARY', 10000, 0, 'target',
    '**10000 points**. Scope: breaking one kind of network boundary for the whole target organisation scores once.\n'
    + 'Evidence materials (G7): a control screenshot of the gateway-style isolation device, a screenshot proving intranet access, etc.'),
  sp(24, 21, '30000 points', 'boundary-physical', 'Entering a physically isolated intranet or the core production network', 'BOUNDARY', 30000, 0, 'target',
    '**30000 points**. Scope: breaking one kind of network boundary for the whole target organisation scores once.\n'
    + 'Evidence materials (G7): control screenshots of the firewall, VPN, multi-NIC host, network devices and gateway-style isolation devices, plus a screenshot proving intranet access.\n'
    + 'For example railway dispatch private networks, bank core accounting networks, power production control zones, carrier signalling networks, energy production IoT, etc.'),
  sp(25, 22, '1000 points (3000 max)', 'boundary-supply', 'Entering an intranet via a supply-chain operations channel or cloud service', 'BOUNDARY', 1000, 3000, 'service',
    'Scored across three cases:\n'
    + '· entering **the intranet of the same primary-defended organisation**: 1000 points;\n'
    + '· using **one** supply-chain organisation or cloud service to enter the intranets of **several** primary-defended organisations: 1000 points per primary-defended organisation;\n'
    + '· using **several** supply-chain organisations or cloud services to enter different network zones of **one** primary-defended organisation\'s intranet: 1000 points each, up to 3000.\n'
    + 'In evidence state which case applies and which primary-defended organisation / network zone is involved.'),

  /* == Additional result bonuses (attached to one of the privileges above, but **scored and capped
     independently**) ==
     These entries are not "obtaining one more system privilege" but "doing something more on a
     privilege already obtained" (the +N points in the document).
     Bundled into the base entry they would share its rule cap and be eaten by the base points, so
     they were split into separate score points. */

  /* 9 Network device bonus: redirecting the network or hijacking business traffic via the device +200 points */
  sp(9, 23, 'redirect / business hijack +200 points', 'netdev-redirect', 'Network device - network redirection or business hijacking via the device', 'NETINFRA', 200, 2000, 'none',
    '**200 points on top of the "network device privilege" score** (item 9 of the document).\n'
    + 'Applies to redirection that actually took effect: changing routes/policies to steer traffic to our controlled node, DNS hijacking, business-traffic hijacking, etc.\n'
    + 'Evidence is required (G7): routing table, policy configuration or connection-volume screenshot; state the redirection direction and how it was verified in evidence.'),

  /* 9 Network device bonus: planting a remote-control program on the device and carrying out follow-on attacks, 1000 points */
  sp(9, 24, 'implant + follow-on attack 1000 points', 'netdev-implant', 'Network device - planting a remote-control program and carrying out follow-on attacks', 'NETINFRA', 1000, 2000, 'none',
    '**1000 points on top of the "network device privilege" score** (item 9 of the document).\n'
    + 'Two things must be proven: "the implant succeeded **and** follow-on attacks were carried out with it" -- remote-control process/persistence evidence plus the follow-on results initiated through that device.'),

  /* 12 IoT: breaking into the core network via an endpoint device and controlling important systems such as business production, a separate +5000 points */
  sp(12, 25, 'core network +5000 points', 'iot-corenet', 'IoT - breaking into the core network via an endpoint device and controlling important systems', 'NETINFRA', 5000, 5000, 'none',
    '**Item 12 of the document explicitly states "a separate +5000 points"**, which does not consume that entry\'s 2000-point cap.\n'
    + 'Applies to moving laterally from an IoT endpoint device into the core network and controlling important systems such as business production;\n'
    + 'in evidence state: which endpoint it came from, which systems in the core network were controlled, and which privileges were obtained.'),
]

/* ------------------------------------------------------------------ exports of internal helpers */

/**
 * These were module-level functions in core.js (not exported). After the split core.js needs them,
 * so they are exported explicitly. They are not "an API for others to use"; before changing a
 * signature, check how core.js calls it.
 */
export {
  normalizePort, targetAuthority, systemKeyOf, pickBestHit, legacyCapGroup,
  targetHasIpv6Host, evaluateScoreBoard, loadScoreMeta, loadAssetNames, hitPointsOf,
  scoreMultiplierOf,
}
