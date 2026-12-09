import { DatabaseSync } from 'node:sqlite'
/* The single implementation of scoring/decision rules lives in score-rules.js; this file
   keeps only the DDL and the migrations. parseTargetPort, used by migrate(), is taken from
   there as well instead of keeping a local copy. */
import { parseTargetPort } from './score-rules.js'

/**
 * Fact-store schema and incremental migrations (zero dependencies).
 *
 * A module extracted from core.js: **the DDL and migrations are the single definition of
 * the "data shape"**. Once separated from "how the data is used" (RedteamStore's methods),
 * reading the schema no longer means wading through 500 lines of scoring logic, and
 * changing table structure cannot accidentally touch business code.
 *
 * Both migrations follow the same discipline: **check PRAGMA before ADD COLUMN**, so they
 * can be re-run and an old store needs no rebuild.
 * When the table structure cannot be read, always treat it as "this column is absent"
 * (return false) and let ensure attempt the ALTER; the reverse -- assuming "the column
 * already exists" -- makes the migration be skipped silently, moving the failure point
 * from "migration failed" to wherever the remote SQL runs.
 */

/* ------------------------------------------------------------------ FTS5 capability probe */

/**
 * Whether this machine's `node:sqlite` ships FTS5.
 *
 * **It must be probed**: FTS5 is a compile-time option and different Node builds differ --
 * Node 22.14's `node:sqlite` does not have it (`no such module: fts5`), 22.23 does.
 * So its presence must not be assumed: when CI and local Node versions differ, the whole
 * DDL fails to build.
 * Semantics: fall back to LIKE search only when FTS5 is absent -- behaviour on a machine
 * that has FTS5 is completely unchanged.
 *
 * `REDTEAM_NO_FTS5=1` forces the fallback path: once CI's Node switches to a version with
 * FTS5, nobody exercises the fallback branch any more, so a switch that can trigger it on
 * demand must be kept (see test/fts-fallback.test.mjs).
 */
export const HAS_FTS5 = (() => {
  if (process.env.REDTEAM_NO_FTS5 === '1') return false
  try {
    const probe = new DatabaseSync(':memory:')
    try {
      probe.exec('CREATE VIRTUAL TABLE __fts5_probe USING fts5(x)')
      return true
    } finally {
      probe.close()
    }
  } catch {
    return false
  }
})()

/* ------------------------------------------------------------------ FTS virtual table DDL */

/**
 * Two full-text search virtual tables. **Exported separately** because they depend on FTS5:
 * on a build without FTS5, creating them throws `no such module: fts5` and takes the whole
 * DDL down with it.
 * Callers decide whether to splice them into the DDL based on `HAS_FTS5` (see core.js's
 * db() / kb()).
 */
export const ASSET_FTS_DDL = `
CREATE VIRTUAL TABLE IF NOT EXISTS asset_fts USING fts5(
  asset_id UNINDEXED, ip, names, banners, titles, fingerprints
);
`

export const POC_FTS_DDL = `
CREATE VIRTUAL TABLE IF NOT EXISTS poc_fts USING fts5(
  poc_id UNINDEXED, title, cve, component, versions, tags, description, content
);
`

/* ------------------------------------------------------------------ engagement-store schema */

export const DDL = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;

CREATE TABLE IF NOT EXISTS scan_run (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  agent_session_id TEXT, tool TEXT, argv TEXT,
  started_at TEXT, finished_at TEXT, status TEXT DEFAULT 'running'
);

CREATE TABLE IF NOT EXISTS segment (
  cidr TEXT PRIMARY KEY, ip_start TEXT, ip_end TEXT,
  org TEXT, asn TEXT, country TEXT, city TEXT,
  source TEXT, first_seen TEXT, last_seen TEXT
);

CREATE TABLE IF NOT EXISTS asset (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  segment_cidr TEXT NOT NULL, ip TEXT NOT NULL, ip_int INTEGER,
  state TEXT DEFAULT 'unknown', primary_name TEXT, confidence REAL,
  first_seen TEXT, last_seen TEXT, discovered_at TEXT,
  test_status TEXT DEFAULT 'untested', test_notes TEXT, test_surface TEXT,
  test_updated_at TEXT, test_updated_by TEXT, blocked_count INTEGER DEFAULT 0,
  priority TEXT, potential TEXT, assess_reason TEXT, assessed_at TEXT, assessed_by TEXT,
  UNIQUE(segment_cidr, ip)
);

CREATE TABLE IF NOT EXISTS asset_name (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  asset_id INTEGER NOT NULL, name TEXT NOT NULL, kind TEXT,
  provenance TEXT, tool TEXT, first_seen TEXT, last_seen TEXT,
  UNIQUE(asset_id, name, kind)
);

CREATE TABLE IF NOT EXISTS port (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  asset_id INTEGER NOT NULL, proto TEXT DEFAULT 'tcp', port INTEGER NOT NULL,
  state TEXT DEFAULT 'open', provenance TEXT, tool TEXT, banner TEXT,
  url TEXT, title TEXT,
  first_seen TEXT, last_seen TEXT,
  UNIQUE(asset_id, proto, port)
);

CREATE TABLE IF NOT EXISTS service (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  port_id INTEGER NOT NULL, name TEXT, product TEXT, version TEXT, cpe TEXT,
  provenance TEXT, tool TEXT, first_seen TEXT, last_seen TEXT
);

CREATE TABLE IF NOT EXISTS fingerprint (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  asset_id INTEGER NOT NULL, port_id INTEGER,
  category TEXT, vendor TEXT, product TEXT, version TEXT,
  evidence TEXT, confidence REAL, provenance TEXT, tool TEXT,
  first_seen TEXT, last_seen TEXT
);

CREATE TABLE IF NOT EXISTS observation (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entity_kind TEXT NOT NULL, entity_id INTEGER NOT NULL,
  attr TEXT, value TEXT, provenance TEXT, tool TEXT,
  scan_run_id INTEGER, collected_at TEXT, raw_ref TEXT
);

CREATE TABLE IF NOT EXISTS edge (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  src_kind TEXT NOT NULL, src_id TEXT NOT NULL,
  dst_kind TEXT NOT NULL, dst_id TEXT NOT NULL,
  relation TEXT NOT NULL, confidence REAL, scan_run_id INTEGER,
  first_seen TEXT, last_seen TEXT,
  UNIQUE(src_kind, src_id, dst_kind, dst_id, relation)
);

CREATE TABLE IF NOT EXISTS tag (
  entity_kind TEXT NOT NULL, entity_id INTEGER NOT NULL, tag TEXT NOT NULL,
  note TEXT, created_by TEXT, created_at TEXT,
  PRIMARY KEY (entity_kind, entity_id, tag)
);

CREATE TABLE IF NOT EXISTS vuln (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  asset_id INTEGER, port_id INTEGER, cve TEXT, title TEXT, severity TEXT,
  source TEXT, confidence REAL, status TEXT, evidence TEXT, target TEXT,
  found_by_agent TEXT, found_at TEXT, gained TEXT, agent TEXT
);

/* Score points: from the attack/defence exercise scoring rules; user-editable (points, enabled, category) */
CREATE TABLE IF NOT EXISTS score_point (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE,
  name TEXT NOT NULL,
  category TEXT,
  points INTEGER DEFAULT 0,
  max_hits INTEGER DEFAULT 1,
  description TEXT,
  enabled INTEGER DEFAULT 1,
  sort_order INTEGER DEFAULT 0,
  created_at TEXT, updated_at TEXT,
  /* Decision fields added by the "Intrusion & Breach Scoring Rules" (v0.11.0)
     rule: the rule number (RULE 1...25); **score points sharing a rule share that rule's cap**
     tier: the tier within a rule (normal privilege / admin privilege / bonus item ...);
           the panel and the report group and display by it
     cap: that rule's cumulative score cap (0 = no cap)
     dedup_scope: scoring basis -- service (same asset and port count only the highest entry)
                  / system (same system counts its highest privilege once)
                  / target (the whole target counts once) / none (accumulate per machine checkpoint)
     legacy: 1 = legacy score point (kept but disabled after migration; historical reference
             only, not counted under the new basis) */
  /* src: the original number in the "Intrusion & Breach Scoring Rules (merged edition)"
     (a merged row carries the first original number); used only to reconcile with the original table */
  src INTEGER,
  rule INTEGER,
  tier TEXT,
  cap INTEGER DEFAULT 0,
  dedup_scope TEXT DEFAULT 'service',
  legacy INTEGER DEFAULT 0,
  /* builtin: 1 = built-in score point shipped with the "Intrusion & Breach Scoring Rules"
     (points/cap/basis are locked by the rule; the user can only toggle enabled/disabled);
     0 = user-created point (freely editable, and never removed by the seeding logic).
     Deciding built-in status **must use this flag**, not a code list: a user-created score
     point misjudged as legacy residue gets deleted together with its hits the next time the
     scoring panel is read, while the write side still reports success. */
  builtin INTEGER DEFAULT 0
);

/* Score records: a score point was achieved on a target */
/* Engagement stages: the five stages of the full-chain attack-path graph (content editable) */
CREATE TABLE IF NOT EXISTS stage (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  subtitle TEXT,
  color TEXT,
  goal TEXT,
  sections TEXT,
  tools TEXT,
  transition TEXT,
  sort_order INTEGER DEFAULT 0,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS score_hit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  point_id INTEGER NOT NULL,
  asset_id INTEGER, vuln_id INTEGER, step_id INTEGER, target TEXT,
  evidence TEXT, note TEXT,
  self_created INTEGER DEFAULT 0,
  port INTEGER,
  recorded_by TEXT, recorded_at TEXT,
  /* The actual points for this hit (NULL = use the score point's default points).
     The merged edition collapses several tiers of one item into a single entry (e.g. server host
     privilege "normal 10 / admin 50", domain control "first level 50 / second level 20"), so
     **tier differences can only live on each individual hit**; otherwise "take the highest
     privilege and count it once" cannot be expressed. */
  points INTEGER,
  /* Multiplier: G5 doubles the data scale (x2) / G6 IPv6 results x3. **Applied to the
     privilege points**: multiplied with points, then included in the cap accumulation.
     It is stored so the panel and the report can explain "why this entry is 200 points"
     instead of leaving readers to think the score was miscalculated. */
  multiplier REAL DEFAULT 1
);

/* Credentials: secret_value stores the plaintext password/key (the panel shows it directly so
   it can be reused at any time); secret_ref points at an evidence file under runs/.
   Note: this store is local-only; never commit the store file or exported content to any
   repository. */
CREATE TABLE IF NOT EXISTS credential (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  asset_id INTEGER, host TEXT, username TEXT, secret_type TEXT,
  secret_value TEXT, secret_ref TEXT,
  privilege TEXT, source TEXT, tool TEXT, note TEXT,
  found_by_agent TEXT, found_at TEXT, agent TEXT,
  UNIQUE(host, username, secret_type)
);

/* Access sessions: one controlled access record after obtaining an entry point (the starting point for lateral movement) */
CREATE TABLE IF NOT EXISTS access_session (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  asset_id INTEGER, host TEXT, username TEXT, method TEXT, privilege TEXT,
  session_ref TEXT, note TEXT, found_by_agent TEXT, obtained_at TEXT
);

/* WebShell: a controllable entry point that is already up. Agents can reuse it at any time, avoiding "getting to the end and forgetting there is still a webshell" */
CREATE TABLE IF NOT EXISTS webshell (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  asset_id INTEGER, url TEXT NOT NULL, shell_type TEXT, pass_key TEXT,
  secret_ref TEXT, privilege TEXT,
  status TEXT DEFAULT 'unknown', last_check TEXT, check_note TEXT, latency_ms INTEGER,
  note TEXT, found_by_agent TEXT, created_at TEXT, updated_at TEXT, agent TEXT,
  UNIQUE(url, pass_key)
);

/* Internal tunnels: suo5 / socks5 / ssh -R / frp, etc. Records the entry, the listen address and the reachable segments */
CREATE TABLE IF NOT EXISTS tunnel (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  asset_id INTEGER, webshell_id INTEGER, kind TEXT, listen TEXT,
  entry TEXT, reach TEXT,
  entry_kind TEXT,
  status TEXT DEFAULT 'unknown', last_check TEXT, check_note TEXT, latency_ms INTEGER,
  pid TEXT, command TEXT, note TEXT, found_by_agent TEXT, created_at TEXT, updated_at TEXT, agent TEXT
);

/* HTTP evidence: raw request/response; can be pasted straight into Burp Suite / Yakit for replay */
CREATE TABLE IF NOT EXISTS http_evidence (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  vuln_id INTEGER, asset_id INTEGER, label TEXT,
  method TEXT, url TEXT, status INTEGER,
  request TEXT, response TEXT, note TEXT,
  captured_by TEXT, captured_at TEXT
);

/* Attack files: scripts/POC/EXP that actually worked against a target (only verified-effective ones are collected) */
CREATE TABLE IF NOT EXISTS attack_file (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  target TEXT NOT NULL, target_kind TEXT, name TEXT NOT NULL, kind TEXT,
  path TEXT NOT NULL, description TEXT, evidence TEXT,
  asset_id INTEGER, vuln_id INTEGER, created_by TEXT, created_at TEXT,
  UNIQUE(target, name)
);

/* Attack-chain steps: chain nodes recorded by a human or an agent, used by the attack-chain
   page and the report.
   The tool/agent/result columns are the proof of "how this step was done": writing clearly in
   the report where the account credentials came from and how the tunnel was built depends on
   the verbatim tool and command text on the step. */
CREATE TABLE IF NOT EXISTS attack_step (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  seq INTEGER, stage TEXT, title TEXT, detail TEXT,
  asset_id INTEGER, vuln_id INTEGER, access_id INTEGER, point_id INTEGER,
  evidence_ref TEXT, tool TEXT, agent TEXT, result TEXT,
  recorded_by TEXT, recorded_at TEXT
);

/* Evidence screenshots: the "visible" piece of material for a scoring result.
   On-disk location: <engagement dir>/shots/; the store keeps only the file name and metadata --
   images do not go into SQLite.
   kind: screenshot = on-site screenshot; card = an evidence extract card generated from a record;
   the report must label the two separately. */
CREATE TABLE IF NOT EXISTS shot (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  point_id INTEGER, hit_id INTEGER, asset_id INTEGER, vuln_id INTEGER,
  target TEXT, label TEXT, note TEXT,
  file TEXT NOT NULL,
  kind TEXT DEFAULT 'screenshot',
  mime TEXT, bytes INTEGER, width INTEGER, height INTEGER, sha256 TEXT,
  source_ref TEXT, captured_at TEXT, found_by_agent TEXT, agent TEXT, created_at TEXT,
  UNIQUE(file)
);


CREATE INDEX IF NOT EXISTS ix_asset_segment ON asset(segment_cidr);
CREATE INDEX IF NOT EXISTS ix_asset_ip_int ON asset(ip_int);
CREATE INDEX IF NOT EXISTS ix_port_asset ON port(asset_id);
CREATE INDEX IF NOT EXISTS ix_port_port ON port(port);
CREATE INDEX IF NOT EXISTS ix_service_port ON service(port_id);
CREATE INDEX IF NOT EXISTS ix_service_name ON service(name, product, version);
CREATE INDEX IF NOT EXISTS ix_fp_asset ON fingerprint(asset_id);
CREATE INDEX IF NOT EXISTS ix_fp_product ON fingerprint(product, version);
CREATE INDEX IF NOT EXISTS ix_edge_src ON edge(src_kind, src_id);
CREATE INDEX IF NOT EXISTS ix_edge_dst ON edge(dst_kind, dst_id);
CREATE INDEX IF NOT EXISTS ix_obs_entity ON observation(entity_kind, entity_id);
CREATE INDEX IF NOT EXISTS ix_vuln_asset ON vuln(asset_id);
CREATE INDEX IF NOT EXISTS ix_vuln_sev ON vuln(severity, status);
CREATE INDEX IF NOT EXISTS ix_vuln_cve ON vuln(cve);
CREATE INDEX IF NOT EXISTS ix_cred_host ON credential(host);
CREATE INDEX IF NOT EXISTS ix_access_host ON access_session(host);
CREATE INDEX IF NOT EXISTS ix_webshell_status ON webshell(status);
CREATE INDEX IF NOT EXISTS ix_tunnel_status ON tunnel(status);
CREATE INDEX IF NOT EXISTS ix_shot_point ON shot(point_id);
CREATE INDEX IF NOT EXISTS ix_shot_hit ON shot(hit_id);
CREATE INDEX IF NOT EXISTS ix_shot_asset ON shot(asset_id);
CREATE INDEX IF NOT EXISTS ix_http_vuln ON http_evidence(vuln_id);
CREATE INDEX IF NOT EXISTS ix_http_asset ON http_evidence(asset_id);
CREATE INDEX IF NOT EXISTS ix_step_seq ON attack_step(seq, id);
CREATE INDEX IF NOT EXISTS ix_attack_target ON attack_file(target);
CREATE INDEX IF NOT EXISTS ix_score_hit_point ON score_hit(point_id);
/* the report/attack chain fetch hits in time order (scoreReport's ORDER BY h.recorded_at, h.id) */
CREATE INDEX IF NOT EXISTS ix_score_hit_time ON score_hit(recorded_at, id);
/* the report's "which attack steps does this one relate to" looks up by asset_id / vuln_id / step_id */
CREATE INDEX IF NOT EXISTS ix_score_hit_vuln ON score_hit(vuln_id);
CREATE INDEX IF NOT EXISTS ix_score_hit_step ON score_hit(step_id);
/* look up attack steps by asset/vulnerability (both report traceability and #hitTrace's fallback attribution go through here) */
CREATE INDEX IF NOT EXISTS ix_step_asset ON attack_step(asset_id);
CREATE INDEX IF NOT EXISTS ix_step_vuln ON attack_step(vuln_id);
CREATE INDEX IF NOT EXISTS ix_step_recorded ON attack_step(recorded_at);
/* filter assets by /24 segment + state (clicking a segment in the asset map on the left uses this index) */
CREATE INDEX IF NOT EXISTS ix_asset_segment_state ON asset(segment_cidr, state);
/* LIKE fallback matching of http evidence by target URL (used when scoreReport finds no explicit link) */
CREATE INDEX IF NOT EXISTS ix_http_url ON http_evidence(url);
/* look up tunnels/shells by asset and state (both the session page and the attack chain need it) */
CREATE INDEX IF NOT EXISTS ix_tunnel_asset ON tunnel(asset_id);
CREATE INDEX IF NOT EXISTS ix_webshell_asset ON webshell(asset_id);
CREATE INDEX IF NOT EXISTS ix_credential_asset ON credential(asset_id);
CREATE INDEX IF NOT EXISTS ix_access_asset ON access_session(asset_id);
CREATE INDEX IF NOT EXISTS ix_score_hit_asset ON score_hit(asset_id);

CREATE VIEW IF NOT EXISTS v_asset_summary AS
SELECT a.id, a.ip, a.segment_cidr, a.state, a.primary_name, a.first_seen, a.last_seen,
  (SELECT COUNT(*) FROM port p WHERE p.asset_id = a.id AND p.state = 'open') AS open_ports,
  (SELECT COUNT(*) FROM observation o WHERE o.entity_kind = 'asset' AND o.entity_id = a.id AND o.provenance = 'passive') AS passive_signals,
  (SELECT COUNT(*) FROM observation o WHERE o.entity_kind = 'asset' AND o.entity_id = a.id AND o.provenance = 'active') AS active_signals
FROM asset a;

CREATE VIEW IF NOT EXISTS v_asset_service AS
SELECT p.asset_id, p.port, p.proto, p.provenance AS port_provenance,
       s.name AS service, s.product, s.version, s.provenance AS service_provenance
FROM port p LEFT JOIN service s ON s.port_id = p.id;
`

/* ------------------------------------------------------------------ knowledge-base schema */

export const KNOWLEDGE_DDL = `
CREATE TABLE IF NOT EXISTS poc (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL,                -- stable identifier (slug); agents can reference it directly
  title TEXT NOT NULL,
  kind TEXT,                         -- poc | exp | script | template | payload
  category TEXT,                     -- category: rce / deserialization / file-upload / sqli / unauthorized / auth-bypass / weak-password / ssrf / xxe / path-traversal / file-read / info-leak / privesc / tunnel / other
  cve TEXT,                          -- CVE / CNVD / vendor advisory id
  component TEXT,                    -- component/product (Weblogic, Shiro, Weaver OA ...)
  versions TEXT,                     -- affected versions
  severity TEXT,
  language TEXT,                     -- python | go | java | bash | http | nuclei | js | php
  source TEXT,                       -- web | self | manual | nuclei-template | kb
  source_url TEXT,
  description TEXT,
  usage TEXT,                        -- usage / command-line example
  content TEXT,                      -- body (script / POC / raw request)
  path TEXT,                         -- on-disk location (pocs/<code>/<file>) so an agent can cat it directly
  verified INTEGER DEFAULT 0,        -- whether it was verified by actually running it
  verified_note TEXT,                -- verification evidence (which target, what output)
  hit_count INTEGER DEFAULT 0,       -- number of times reused
  used_on TEXT,                      -- which engagement/target it was last used on
  -- source traceability: which engagement and which asset this knowledge was discovered/verified on (see created_at for when it was created)
  engagement_id TEXT,
  engagement_name TEXT,
  asset_target TEXT,
  found_by_agent TEXT,
  tags TEXT,
  created_by TEXT, created_at TEXT, updated_at TEXT,
  UNIQUE(code)
);
CREATE INDEX IF NOT EXISTS ix_poc_cve ON poc(cve);
CREATE INDEX IF NOT EXISTS ix_poc_component ON poc(component);
CREATE INDEX IF NOT EXISTS ix_poc_kind ON poc(kind, verified);
/* Note: the category / source-engagement indexes **must not be written here** -- the poc table
   in an old knowledge.db does not have those two columns yet, and CREATE INDEX would throw
   "no such column: category" during exec(DDL), before the add-column migration can even run.
   They are created in migrateKnowledge() once the columns have been added. */
`

/* ------------------------------------------------------------------ knowledge-base categories */



/**
 * Knowledge-base categories (aligned with the score-point / attack-surface basis): an agent must
 * pick one when filling in a record, and the panel groups by it so the user can read class by
 * class instead of seeing hundreds of entries flattened out.
 */
const POC_CATEGORIES = [
  { code: 'rce', name: 'Remote command execution', hint: 'Framework/middleware/component RCE, expression injection, template injection' },
  { code: 'deserialization', name: 'Deserialization', hint: 'Java/PHP/.NET deserialization chains, fastjson/jackson, etc.' },
  { code: 'file-upload', name: 'File upload getshell', hint: 'Upload bypass, parser flaws, re-rendering, race conditions' },
  { code: 'sqli', name: 'SQL injection', hint: 'Injection point verification, database dumping, file writes, privilege escalation' },
  { code: 'unauthorized', name: 'Unauthorized access', hint: 'Unauthenticated endpoints/services (Redis, Docker, Actuator, Swagger calls)' },
  { code: 'auth-bypass', name: 'Auth bypass / IDOR', hint: 'Login bypass, JWT flaws, unauthorized read/write, logic flaws' },
  { code: 'weak-password', name: 'Weak credentials / brute force', hint: 'Weak admin-panel credentials, weak database credentials, default credentials' },
  { code: 'ssrf', name: 'SSRF', hint: 'Server-side request forgery, cloud metadata, internal-recon pivot' },
  { code: 'xxe', name: 'XXE', hint: 'XML external entity reads and SSRF' },
  { code: 'path-traversal', name: 'Path traversal / arbitrary file read', hint: 'Path traversal, arbitrary file read, source/config reads' },
  { code: 'info-leak', name: 'Information disclosure', hint: 'Config/credential/source/backup disclosure (the kinds that can be upgraded to a score)' },
  { code: 'privesc', name: 'Privilege escalation / lateral movement', hint: 'Local privilege escalation, credential reuse, Pass-the-Hash, lateral-movement tooling' },
  { code: 'tunnel', name: 'Tunnel / proxy', hint: 'suo5, frp, chisel, Neo-ReGeorg, internal proxies' },
  { code: 'other', name: 'Other', hint: 'Fits none of the categories above (state the purpose clearly)' },
]
export { POC_CATEGORIES }

/** category code -> display name (unknown values are returned verbatim, so users can define their own). */
export function pocCategoryName(code) {
  const hit = POC_CATEGORIES.find((c) => c.code === String(code || ''))
  return hit ? hit.name : (code ? String(code) : 'uncategorised')
}

/**
 * Category guessing for old entries (labels entries with an empty category during migration).
 * The basis is keywords in code/title/component -- a hit assigns that category, and only when
 * nothing matches at all does it fall back to `other`.
 * Order is priority: the more specific comes first (e.g. "arbitrary file upload" must beat the
 * generic "upload").
 * Newly written entries are decided by `redteam_poc_add`'s `category` argument and do not come
 * through here.
 */
export function guessPocCategory(text) {
  const t = String(text || '').toLowerCase()
  const has = (...words) => words.some((w) => t.includes(w))
  if (has('反序列化', 'deserial', 'shiro', 'fastjson', 'weblogic', 'log4j', 'jackson')) return 'deserialization'
  if (has('文件上传', 'file-upload', 'fileupload', 'upload', 'getshell', 'webshell', '写马')) return 'file-upload'
  if (has('sql 注入', 'sqli', 'sql注入', '注入拖库', 'union select')) return 'sqli'
  if (has('弱口令', '爆破', 'brute', '默认口令', '默认凭据', 'hydra')) return 'weak-password'
  if (has('隧道', 'socks', 'suo5', 'frp', 'chisel', 'regeorg', '代理')) return 'tunnel'
  if (has('未授权', 'unauth', '免认证', '免鉴权', '未鉴权', '无鉴权')) return 'unauthorized'
  if (has('越权', '认证绕过', '鉴权绕过', 'jwt', '逻辑漏洞', '验证码绕过', 'auth-bypass')) return 'auth-bypass'
  if (has('rce', '命令执行', '代码执行', '表达式注入', '模板注入', 'ssti', '命令注入', '远程执行')) return 'rce'
  if (has('ssrf', '服务端请求伪造')) return 'ssrf'
  if (has('xxe', '外部实体')) return 'xxe'
  if (has('任意文件读', '文件读取', '目录穿越', '路径穿越', 'path traversal', 'lfi', '任意文件下载')) return 'path-traversal'
  if (has('提权', '横向', 'pass-the-hash', 'mimikatz', 'impacket', '凭据复用')) return 'privesc'
  if (has('信息泄露', '配置泄露', '敏感信息', '源码泄露', '泄露', 'leak')) return 'info-leak'
  return 'other'
}

/* ------------------------------------------------------------------ engagement-store migration */

/**
 * Lightweight migration: add columns to an existing store. PRAGMA first, then ADD COLUMN, so it
 * is safe to re-run.
 * It only runs when a column is newly added, so an old engagement store needs no rebuild.
 */
export function migrate(db) {
  const has = (table, column) => {
    try {
      return db.prepare(`PRAGMA table_info(${table})`).all().some((row) => row.name === column)
    } catch {
      /* An unreadable table structure must return false (= "this column is absent") so that
         ensure attempts the ALTER. Returning true makes the migration be skipped silently, the
         code then writes SQL against the new column, and the failure shows up as a remote SQL
         error rather than a migration failure. */
      return false
    }
  }
  const ensure = (table, column, ddl) => {
    if (has(table, column)) return false
    try { db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${ddl}`) } catch { /* ignore under concurrent migration */ }
    return true
  }
  ensure('vuln', 'target', 'TEXT')
  ensure('vuln', 'found_by_agent', 'TEXT')
  ensure('vuln', 'found_at', 'TEXT')
  ensure('port', 'url', 'TEXT')
  ensure('port', 'title', 'TEXT')
  ensure('asset', 'test_status', "TEXT DEFAULT 'untested'")
  ensure('asset', 'test_notes', 'TEXT')
  ensure('asset', 'test_surface', 'TEXT')
  ensure('asset', 'test_updated_at', 'TEXT')
  ensure('asset', 'test_updated_by', 'TEXT')
  ensure('asset', 'blocked_count', 'INTEGER DEFAULT 0')
  ensure('asset', 'priority', 'TEXT')
  ensure('asset', 'potential', 'TEXT')
  ensure('asset', 'assess_reason', 'TEXT')
  ensure('asset', 'assessed_at', 'TEXT')
  ensure('asset', 'assessed_by', 'TEXT')
  /* Discovery time: when this asset **first entered this store** (not refreshed by repeated
     collection, so "when was this one discovered" stays answerable).
     It is not the same thing as first_seen (the first-appearance time given by the data source or
     the tool); both are kept. */
  ensure('asset', 'discovered_at', 'TEXT')
  /* The agent role that produced this record (recon/assess/vuln-scan/exploit/internal); the
     report must state clearly "who found it and how it was obtained" */
  ensure('vuln', 'agent', 'TEXT')
  ensure('credential', 'agent', 'TEXT')
  ensure('webshell', 'agent', 'TEXT')
  ensure('tunnel', 'agent', 'TEXT')
  /* Attack steps: which tool/command was used and who recorded it. "How the tunnel was built and how the shell was planted" in the report is stated through these three columns */
  ensure('attack_step', 'tool', 'TEXT')
  ensure('attack_step', 'agent', 'TEXT')
  ensure('attack_step', 'result', 'TEXT')
  /* Internal/external dimension: internal (internal/private address) | external (internet-reachable). A manual value takes precedence over automatic derivation */
  ensure('asset', 'scope', 'TEXT')
  /* What this vulnerability yielded: account privilege / server privilege / internal tunnel / score point, etc. */
  ensure('vuln', 'gained', 'TEXT')
  /* Plaintext credentials: the panel must show the password directly rather than storing only a reference (the store is local; never export/commit it) */
  ensure('credential', 'secret_value', 'TEXT')
  /* Score points rebuilt around the "Intrusion & Breach Scoring Rules" (v0.11.0):
     rule/tier/cap/dedup_scope carry "rule number + tier + that rule's cap + scoring basis".
     Once the columns are added to an old store, seedScorePoints() performs a one-off migration
     (old default points become legacy and are disabled, and score points for the 25 new rules are
     added), while user-created score points and all historical hits are always preserved. */
  ensure('score_point', 'rule', 'INTEGER')
  ensure('score_point', 'tier', 'TEXT')
  ensure('score_point', 'cap', 'INTEGER DEFAULT 0')
  ensure('score_point', 'dedup_scope', "TEXT DEFAULT 'service'")
  ensure('score_point', 'legacy', 'INTEGER DEFAULT 0')
  /* builtin: distinguishes built-in points from user-created ones (see the schema comment).
     An old store gets the column created as 0 first, then seedScorePoints backfills it from
     DEFAULT_SCORE_POINTS' code list. */
  ensure('score_point', 'builtin', 'INTEGER DEFAULT 0')
  ensure('score_point', 'src', 'INTEGER')
  /* G5 / G6 multiplier (column added to old stores; default 1 = no scaling) */
  ensure('score_hit', 'multiplier', 'REAL DEFAULT 1')
  /* Each hit carries its own points (required after the merged edition folded tiers into one entry; see the score_hit table comment) */
  ensure('score_hit', 'points', 'INTEGER')
  /* Score categories have no count cap (the max_hits column is kept only for compatibility with old store structure; scoring no longer uses it) */
  /* Score <-> vulnerability/step links: used for fetching raw requests in the report and for drawing flow-graph edges */
  ensure('score_hit', 'vuln_id', 'INTEGER')
  ensure('score_hit', 'step_id', 'INTEGER')
  ensure('attack_step', 'point_id', 'INTEGER')
  /* The attack chain was rebuilt from scratch: the old five-stage rows are voided wholesale and the attck column is removed */
  try {
    /* Note: 'target' has the same name in both the old and the new version, so it must be
       distinguished by name; otherwise the second open deletes the new-version stage */
    db.prepare("DELETE FROM stage WHERE code IN ('external','foothold','tunnel','privilege')").run()
    db.prepare("DELETE FROM stage WHERE code = 'target' AND name = '靶标系统权限'").run()
    db.prepare("DELETE FROM stage WHERE code NOT IN ('recon','internet','boundary','internal','target')").run()
  } catch { /* the table does not exist yet; ignore */ }
  if (has('stage', 'attck')) {
    try { db.exec('ALTER TABLE stage DROP COLUMN attck') } catch { /* keep it if the old SQLite does not support this */ }
  }
  /* Stage on attack steps: the old value is the previous version's stage code; cleared so it can
     be remapped through the legacy stage.
     Note: 'target' is still a valid stage in the new version (5 target privilege) and must not be
     cleared along with them -- otherwise every open of an engagement would push steps and scores
     that "explicitly specify 5" back to automatic derivation. */
  try {
    db.prepare("UPDATE attack_step SET stage_code = NULL WHERE stage_code IN ('external','foothold','tunnel','privilege')").run()
    db.prepare("UPDATE score_hit SET stage_code = NULL WHERE stage_code IN ('external','foothold','tunnel','privilege')").run()
  } catch { /* ignore */ }
  /* Stage attribution is now derived automatically per score entry; stage_code on score points is deprecated */
  if (has('score_point', 'stage_code')) {
    try { db.exec('ALTER TABLE score_point DROP COLUMN stage_code') } catch { /* ignore */ }
  }
  /* The blue-team perspective was removed from engagement stages: drop this column from old stores (ignore failure; it does not affect use) */
  if (has('stage', 'blue_team')) {
    try { db.exec('ALTER TABLE stage DROP COLUMN blue_team') } catch { /* keep it if the old SQLite does not support this */ }
  }
  /* Stage attribution: a score hit may override it explicitly (automatic derivation is the default); attack steps record the stage they belong to */
  ensure('score_hit', 'stage_code', 'TEXT')
  /* Self-created account flag: an account you registered/created yourself does not count as a scoring privilege, it is only a process record (old data defaults to 0) */
  ensure('score_hit', 'self_created', 'INTEGER DEFAULT 0')
  /* Which "service" a score lands on: account-type scores are capped by (asset, port), and the same
     service counts its highest privilege once.
     The port is resolved at write time (the port passed by the tool -> the port in target -> the
     asset's only registered port); old data is backfilled once from target when the engagement is
     opened. */
  ensure('score_hit', 'port', 'INTEGER')
  try {
    const p = db.prepare("SELECT COUNT(*) AS n FROM score_hit WHERE port IS NULL AND target IS NOT NULL AND target <> ''").get().n
    if (p > 0) {
      const upd = db.prepare('UPDATE score_hit SET port = ? WHERE id = ?')
      for (const row of db.prepare("SELECT id, target FROM score_hit WHERE port IS NULL AND target IS NOT NULL AND target <> ''").all()) {
        const port = parseTargetPort(row.target)
        if (port !== null) upd.run(port, row.id)
      }
    }
  } catch { /* the table does not exist yet; ignore */ }
  /* Tunnel entry ownership: decides whether this channel really crossed the engagement boundary (self-only does not count as a breach) */
  ensure('tunnel', 'entry_kind', 'TEXT')
  if (ensure('attack_step', 'stage_code', 'TEXT')) {
    try {
      const stmt = db.prepare('UPDATE attack_step SET stage_code = ? WHERE stage = ?')
      for (const [legacy, code] of Object.entries(LEGACY_STAGE_MAP)) stmt.run(code, legacy)
    } catch { /* ignore */ }
  }
  /* Backfill for old stores: automatically distinguish internal/external by IP ownership */
  try {
    db.exec(`UPDATE asset SET scope = (${SCOPE_SQL}) WHERE scope IS NULL OR scope = ''`)
  } catch { /* ignore: the table is empty on first creation */ }
  /* Backfill discovery time for old stores: use first_seen where discovered_at is missing (better than blank) */
  try {
    db.exec("UPDATE asset SET discovered_at = COALESCE(first_seen, last_seen) WHERE discovered_at IS NULL OR discovered_at = ''")
  } catch { /* ignore */ }
}

/* ------------------------------------------------------------------ knowledge-base migration */

/**
 * Lightweight knowledge-base migration: add columns to an existing knowledge.db (category /
 * source traceability).
 * Like the engagement-store migration it checks PRAGMA before ADD COLUMN, so it is safe to re-run
 * and an old store needs no rebuild.
 */
export function migrateKnowledge(db) {
  const has = (column) => {
    try {
      return db.prepare('PRAGMA table_info(poc)').all().some((row) => row.name === column)
    } catch { return true }
  }
  const ensure = (column, ddl) => {
    if (has(column)) return
    try { db.exec(`ALTER TABLE poc ADD COLUMN ${column} ${ddl}`) } catch { /* ignore under concurrent migration */ }
  }
  ensure('category', 'TEXT')
  ensure('engagement_id', 'TEXT')
  ensure('engagement_name', 'TEXT')
  ensure('asset_target', 'TEXT')
  ensure('found_by_agent', 'TEXT')
  try { db.exec('CREATE INDEX IF NOT EXISTS ix_poc_category ON poc(category)') } catch { /* ignore */ }
  try { db.exec('CREATE INDEX IF NOT EXISTS ix_poc_engagement ON poc(engagement_id)') } catch { /* ignore */ }
  /* Old entries have no category: guess one from keywords in code/title/component (the guessing logic exists in exactly one place; see guessPocCategory) */
  try {
    const rows = db.prepare("SELECT id, code, title, component FROM poc WHERE COALESCE(category, '') = ''").all()
    const upd = db.prepare('UPDATE poc SET category = ? WHERE id = ?')
    for (const row of rows) {
      upd.run(guessPocCategory([row.code, row.title, row.component].filter(Boolean).join(' ')), row.id)
    }
  } catch { /* ignore */ }
}
