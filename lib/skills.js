import { removeTreeNoFollow } from "./remove-tree.js";
import { realDestination, within } from "./checked-path.js";
import fs, { promises as fsp } from "node:fs";
import { fileRevision } from "./file-revision.mjs";
import { gunzipSync } from "node:zlib";
import { extractSkillTar } from "./tar-import.js";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { findDshHome, atomicWriteFile } from "./core.js";
import { extractZipBuffer } from "./zip-extract.js";

export { findDshHome };

/** Matches the official @deepseek-ai/dsh-skill: kebab-case. */
const SKILL_NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_SKILL_BYTES = 256 * 1024;
const MAX_ARCHIVE_BYTES = 12 * 1024 * 1024;
const MAX_IMPORT_FILES = 200;
const MAX_DESCRIPTION = 500;
const SKIP_COPY_NAMES = new Set([".", "..", ".system", ".git", "node_modules", "__MACOSX", ".DS_Store"]);
const MAX_UNPACKED_BYTES = 50 * 1024 * 1024;

export function validSkillName(id) {
  return typeof id === "string" && SKILL_NAME_RE.test(id);
}

export function skillsDir(dshHome) {
  return path.join(dshHome, "skills");
}

export function skillBackupDir(dshHome) {
  return path.join(dshHome, "dsh-purge-backups", "skills");
}

export function skillBundleDir(dshHome, id) {
  return path.join(skillsDir(dshHome), id);
}

export function skillBundleFile(dshHome, id) {
  return path.join(skillBundleDir(dshHome, id), "SKILL.md");
}

export function skillFlatFile(dshHome, id) {
  return path.join(skillsDir(dshHome), `${id}.md`);
}

/** Report only $DSH_HOME/... to the outside; never expose a local drive letter or install directory. */
export function displayUnderHome(dshHome, absPath) {
  if (!absPath) return "";
  const home = path.resolve(dshHome);
  const abs = path.resolve(absPath);
  if (abs === home) return "$DSH_HOME";
  const rel = path.relative(home, abs);
  if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) return "$DSH_HOME";
  return `$DSH_HOME/${rel.split(/[/\\]/).join("/")}`;
}

export function toPublicSkill(dshHome, item) {
  if (!item || typeof item !== "object") return item;
  const next = { ...item };
  if (typeof next.path === "string") next.path = displayUnderHome(dshHome, next.path);
  if (typeof next.backup === "string") next.backup = displayUnderHome(dshHome, next.backup);
  return next;
}

function assertInside(root, target) {
  const a = path.resolve(root);
  const b = path.resolve(target);
  const prefix = a.endsWith(path.sep) ? a : a + path.sep;
  if (b !== a && !b.startsWith(prefix)) {
    throw new Error("skill path escaped official skills directory");
  }
}

/** When the source overlaps $DSH_HOME/skills, deleting before copying would empty itself out (#54). */
function pathsOverlap(a, b) {
  // Sub-links that point outside, and aliases pointing back into the skills directory, cannot serve as a source. Only paths that do not exist yet are allowed.
  if (within(a, b) || within(b, a)) return true;
  const left = realDestination(a);
  const right = realDestination(b);
  return within(left, right) || within(right, left);
}

function assertImportSourceOutsideSkills(dshHome, srcPath) {
  const root = skillsDir(dshHome);
  if (!pathsOverlap(srcPath, root)) return;
  throw new Error("importing from $DSH_HOME/skills itself (or a subdirectory of it) is not allowed; pick another source directory");
}

function yamlScalar(value) {
  const text = String(value ?? "").trim();
  if (!text) return '""';
  if (/^[A-Za-z0-9._+/-]+$/.test(text)) return text;
  return JSON.stringify(text);
}

export function splitFrontmatter(raw) {
  const text = String(raw || "").replace(/^\uFEFF/, "");
  if (!text.startsWith("---")) return null;
  const afterOpen = text.slice(3);
  if (!/^\r?\n/.test(afterOpen)) return null;
  const rest = afterOpen.replace(/^\r?\n/, "");
  const close = rest.match(/\r?\n---(?:\r?\n|$)/);
  if (!close || close.index == null) return null;
  return {
    head: rest.slice(0, close.index),
    body: rest.slice(close.index + close[0].length),
  };
}

/**
 * YAML block scalar parsing: covers `|`, `>`, `|-`, `|+`, `>-`, `>+`, `|2` and other chomp/indent indicators.
 * It only scans the frontmatter and returns a string **flattened to one line** (newline → space), because the upstream panel renders the description on a single line.
 * Anchors / aliases / tags / multi-line flow are unsupported — they should not appear in a SKILL.md.
 */
function escapeYamlKey(s) {
  // A frontmatter key must be escaped before it reaches the RegExp constructor: today's call sites are hardcoded literals,
  // but a future data-driven case would turn dots / dollar signs / parentheses into regex metacharacters, causing mismatches or ReDoS.
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function blockScalarValue(head, key) {
  const lines = String(head || "").split(/\r?\n/);
  const headerRe = new RegExp(`^(\\s*)${escapeYamlKey(key)}:\\s*([|>])([+-]?)(\\d*)\\s*(?:#.*)?$`);
  let headerIdx = -1;
  let keyIndent = 0;
  let style = "|";
  let chomp = "";
  let indentHint = 0;
  for (let i = 0; i < lines.length; i += 1) {
    const m = lines[i].match(headerRe);
    if (!m) continue;
    headerIdx = i;
    keyIndent = m[1].length;
    style = m[2];
    chomp = m[3] || "";
    indentHint = m[4] ? parseInt(m[4], 10) : 0;
    break;
  }
  if (headerIdx < 0) return "";
  const body = [];
  let blockIndent = indentHint > 0 ? keyIndent + indentHint : 0;
  for (let i = headerIdx + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.trim() === "") { body.push(""); continue; }
    const indent = line.match(/^(\s*)/)[1].length;
    if (indent <= keyIndent) break;
    if (!blockIndent) blockIndent = indent;
    if (indent < blockIndent) break;
    body.push(line.slice(blockIndent));
  }
  while (body.length && body[body.length - 1] === "") body.pop();
  let text;
  if (style === "|") {
    text = body.join("\n");
  } else {
    text = "";
    for (let i = 0; i < body.length; i += 1) {
      const cur = body[i];
      if (i === 0) { text += cur; continue; }
      if (cur === "") { text += "\n"; continue; }
      if (body[i - 1] === "") { text += cur; continue; }
      text += " " + cur;
    }
  }
  if (chomp === "+") text += "\n";
  else if (chomp !== "-" && text.length > 0) text += "\n";
  return text.replace(/\s+/g, " ").trim();
}

function yamlLineField(head, key) {
  const re = new RegExp(`^${escapeYamlKey(key)}:\\s*(.*)$`, "m");
  const match = String(head || "").match(re);
  if (!match) return "";
  let value = match[1].trim();
  if (!value) return "";
  // Block scalar: `|`, `>` plus a chomp (`-`/`+`) or indent indicator (`|2`) — call blockScalarValue to parse the body.
  if (/^[|>][+-]?\d*\s*(?:#.*)?$/.test(value)) return blockScalarValue(head, key);
  if ((value.startsWith("\"") && value.endsWith("\"")) || (value.startsWith("'") && value.endsWith("'"))) {
    try {
      return value.startsWith("\"") ? JSON.parse(value) : value.slice(1, -1);
    } catch {
      return value.slice(1, -1);
    }
  }
  const comment = value.indexOf(" #");
  if (comment >= 0) value = value.slice(0, comment).trim();
  return value;
}

function yamlBoolField(head, key) {
  const re = new RegExp(`^${key}:\\s*(.*)$`, "m");
  const match = String(head || "").match(re);
  if (!match) return { present: false };
  let value = match[1].trim();
  if ((value.startsWith("\"") && value.endsWith("\"")) || (value.startsWith("'") && value.endsWith("'"))) {
    value = value.slice(1, -1).trim();
  }
  const comment = value.indexOf(" #");
  if (comment >= 0) value = value.slice(0, comment).trim();
  const norm = value.toLowerCase();
  if (["true", "yes", "on", "1"].includes(norm)) return { present: true, value: true };
  if (["false", "no", "off", "0"].includes(norm)) return { present: true, value: false };
  return { present: true, invalid: true };
}

export function parseSkillDocument(raw) {
  const parts = splitFrontmatter(raw);
  if (!parts) return { ok: false, error: "missing YAML frontmatter (it must be enclosed in ---)" };
  const name = yamlLineField(parts.head, "name");
  const description = yamlLineField(parts.head, "description");
  if (!validSkillName(name)) return { ok: false, error: "frontmatter.name must be kebab-case, for example code-review" };
  if (!description) return { ok: false, error: "frontmatter.description is required (single line)" };
  const disableModel = yamlBoolField(parts.head, "disable-model-invocation");
  const userInvocable = yamlBoolField(parts.head, "user-invocable");
  if (disableModel.invalid) return { ok: false, error: "disable-model-invocation must be a boolean (true/false)" };
  if (userInvocable.invalid) return { ok: false, error: "user-invocable must be a boolean (true/false)" };
  return {
    ok: true,
    name,
    description,
    whenToUse: yamlLineField(parts.head, "whenToUse"),
    modelInvocable: disableModel.value !== true,
    userInvocable: userInvocable.value !== false,
    body: parts.body,
    head: parts.head,
  };
}

export function renderSkillDocument(id, description, body = "") {
  if (!validSkillName(id)) throw new Error("invalid skill name");
  const desc = String(description || "").trim() || id;
  const text = String(body || "").replace(/^\uFEFF/, "");
  const parts = splitFrontmatter(text);
  const inner = parts ? parts.body : text;
  return `---\nname: ${id}\ndescription: ${yamlScalar(desc.slice(0, MAX_DESCRIPTION))}\n---\n\n${inner.replace(/^\r?\n/, "")}`;
}

function upsertYamlLine(head, key, value) {
  const line = `${key}: ${yamlScalar(value)}`;
  const re = new RegExp(`^${key}:\\s*.*$`, "m");
  if (re.test(head)) return head.replace(re, line);
  return `${line}\n${String(head || "").replace(/^\r?\n/, "")}`;
}

/** Keep the official whenToUse / invocation / metadata and change only name and description. */
export function mergeSkillDocument(id, description, raw = "") {
  const parsed = parseSkillDocument(raw);
  const desc = String(description || "").trim() || (parsed.ok ? parsed.description : "") || id;
  if (!parsed.ok) return renderSkillDocument(id, desc, raw);
  const head = upsertYamlLine(upsertYamlLine(parsed.head, "name", id), "description", desc.slice(0, MAX_DESCRIPTION));
  return `---\n${head.replace(/^\r?\n/, "").replace(/\r?\n$/, "")}\n---\n\n${parsed.body.replace(/^\r?\n/, "")}`;
}

export function formatSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  return `${kb >= 100 ? Math.round(kb) : kb.toFixed(1)} KB`;
}

async function skillFromFile(fallback, fp, kind) {
  const content = await fsp.readFile(fp, "utf8");
  const parsed = parseSkillDocument(content);
  const name = parsed.ok ? parsed.name : yamlLineField(splitFrontmatter(content)?.head, "name");
  const id = validSkillName(name) ? name : fallback;
  return {
    id,
    kind,
    path: fp,
    content,
    description: parsed.ok ? parsed.description : "",
    whenToUse: parsed.ok ? parsed.whenToUse : "",
    modelInvocable: parsed.ok ? parsed.modelInvocable : false,
    userInvocable: parsed.ok ? parsed.userInvocable : false,
    valid: parsed.ok,
    error: parsed.ok ? null : parsed.error,
    size: Buffer.byteLength(content, "utf8"),
  };
}

// A directory name is only a fallback. Listing, opening and modifying a skill
// must agree on its declared name, even when a different skill occupies <id>/.
async function scanSkills(dshHome, requested) {
  const dir = skillsDir(dshHome);
  const found = new Map();
  let entries;
  try {
    entries = await fsp.readdir(dir, { withFileTypes: true });
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return [];
  }
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (entry.name === ".system") continue;
    const bundle = entry.isDirectory();
    if (!bundle && (!entry.isFile() || !entry.name.endsWith(".md") || entry.name === "SKILL.md")) continue;
    const fp = bundle ? path.join(dir, entry.name, "SKILL.md") : path.join(dir, entry.name);
    if (bundle && !fs.lstatSync(fp, { throwIfNoEntry: false })?.isFile()) continue;
    const item = await skillFromFile(bundle ? entry.name : entry.name.slice(0, -3), fp, bundle ? "bundle" : "flat");
    if (!validSkillName(item.id) || (requested && item.id !== requested)) continue;
    const prior = found.get(item.id);
    if (prior) {
      const error = `Multiple files declare the same skill ${item.id}; resolve the duplicate names first: ${displayUnderHome(dshHome, prior.path)}, ${displayUnderHome(dshHome, fp)}`;
      if (requested) throw new Error(error);
      Object.assign(prior, { valid: false, error });
    } else found.set(item.id, item);
  }
  return [...found.values()];
}

export async function readSkill(dshHome, id) {
  if (!validSkillName(id)) throw new Error(`invalid skill name: ${id}`);
  return (await scanSkills(dshHome, id))[0] || null;
}

export async function listSkills(dshHome) {
  return scanSkills(dshHome);
}

async function copyDir(src, dest) {
  await fsp.mkdir(dest, { recursive: true });
  for (const entry of await fsp.readdir(src, { withFileTypes: true })) {
    if (SKIP_COPY_NAMES.has(entry.name) || entry.name.startsWith("._")) continue;
    if (entry.isSymbolicLink()) continue;
    const from = path.join(src, entry.name);
    const to = path.join(dest, entry.name);
    assertInside(dest, to);
    if (entry.isDirectory()) await copyDir(from, to);
    else if (entry.isFile()) await fsp.copyFile(from, to);
  }
}

async function backupExisting(dshHome, id, existing) {
  if (!existing) return null;
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const uniq = `${process.pid}-${crypto.randomBytes(4).toString("hex")}`;
  const dest = path.join(skillBackupDir(dshHome), `${id}_${stamp}_${uniq}`);
  assertInside(path.join(dshHome, "dsh-purge-backups"), dest);
  await fsp.mkdir(dest, { recursive: true });
  if (existing.kind === "bundle") await copyDir(path.dirname(existing.path), path.join(dest, id));
  else await fsp.copyFile(existing.path, path.join(dest, `${id}.md`));
  return dest;
}

// Fail closed on symlinks, non-matching entry types, or targets escaping skillsDir.
function assertSafeSkillEntry(root, target, expectDir) {
  assertInside(root, target);
  const stat = fs.lstatSync(target, { throwIfNoEntry: false });
  if (stat?.isSymbolicLink()) throw new Error("refusing to modify symlinked skill path");
  if (stat && (expectDir ? !stat.isDirectory() : !stat.isFile())) {
    throw new Error(expectDir ? "skill directory path is not a directory" : "skill file path is not a regular file");
  }
  if (!within(realDestination(root), realDestination(target))) {
    throw new Error("skill path escaped official skills directory");
  }
  return stat;
}

function checkSource(root, existing) {
  if (!existing) return;
  if (existing.kind === "bundle") assertSafeSkillEntry(root, path.dirname(existing.path), true);
  assertSafeSkillEntry(root, existing.path, false);
  if (fs.readFileSync(existing.path, "utf8") !== existing.content) throw new Error("the skill was modified; refresh and retry");
}

async function skillTarget(dshHome, id) {
  const root = skillsDir(dshHome);
  const dir = skillBundleDir(dshHome, id);
  const dest = skillBundleFile(dshHome, id);
  const flat = skillFlatFile(dshHome, id);
  const existing = await readSkill(dshHome, id);
  const occupied = assertSafeSkillEntry(root, dir, true);
  assertSafeSkillEntry(root, dest, false);
  assertSafeSkillEntry(root, flat, false);
  checkSource(root, existing);
  const inPlace = existing?.kind === "bundle" && realDestination(existing.path) === realDestination(dest);
  if (occupied && !inPlace) throw new Error("target skill directory already exists");
  return { root, dir, dest, existing, inPlace };
}

export async function saveSkill(dshHome, id, content, description, { createOnly = false } = {}) {
  const { root, dir, dest, existing, inPlace } = await skillTarget(dshHome, id);
  if (existing && createOnly) throw new Error(`skill already exists: ${id}`);
  if (content === undefined) content = existing?.content ?? "";
  if (typeof content !== "string") throw new Error("skill content must be text");
  const parsed = parseSkillDocument(content);
  const desc = String(description || "").trim() || (parsed.ok ? parsed.description : "");
  const document = mergeSkillDocument(id, desc, String(content || ""));
  if (Buffer.byteLength(document, "utf8") > MAX_SKILL_BYTES) {
    throw new Error("skill too large (max 256KB)");
  }
  const check = parseSkillDocument(document);
  if (!check.ok) throw new Error(check.error);
  const backup = await backupExisting(dshHome, id, existing);
  // Move the original entry intact, never rebuild it from a filtered backup.
  // A failed write can then move it straight back, including modes and links.
  const alias = existing?.kind === "bundle" && !inPlace;
  const from = alias ? path.dirname(existing.path) : existing?.path;
  const to = alias ? dir : dest;
  let created = false, moved = false, revision;
  const guard = () => {
    assertSafeSkillEntry(root, dir, true);
    assertSafeSkillEntry(root, dest, false);
    if (fileRevision(dest) !== revision) throw new Error("the skill was modified by another operation; refresh and retry");
  };
  try {
    await fsp.mkdir(root, { recursive: true });
    checkSource(root, existing);
    if (!inPlace) {
      if (assertSafeSkillEntry(root, dir, true)) throw new Error("target skill directory already exists");
      if (!alias) {
        fs.mkdirSync(dir);
        created = true;
      }
      if (existing) {
        fs.renameSync(from, to);
        moved = true;
      }
    }
    revision = fileRevision(dest);
    if (existing) checkSource(root, { ...existing, path: dest, kind: "bundle" });
    else if (revision !== null) throw new Error("target skill file already exists");
    await atomicWriteFile(dest, document, "utf8", { beforeRename: guard });
  } catch (err) {
    try {
      if (moved) {
        guard();
        if (assertSafeSkillEntry(root, from, alias)) throw new Error("the original location is already occupied");
        fs.renameSync(to, from);
      }
      if (created) fs.rmdirSync(dir); // Never recursively delete newly arrived files.
    } catch (restoreErr) {
      throw new Error(`${err.message}. Restore failed: ${restoreErr.message}. Backup: ${displayUnderHome(dshHome, backup) || "none"}`, { cause: err });
    }
    throw err;
  }
  return {
    id,
    path: dest,
    description: check.description,
    backup,
    size: Buffer.byteLength(document, "utf8"),
    content: document,
  };
}

export async function deleteSkill(dshHome, id) {
  if (!validSkillName(id)) throw new Error(`invalid skill name: ${id}`);
  const existing = await readSkill(dshHome, id);
  if (!existing) throw new Error(`skill not found: ${id}`);
  const root = skillsDir(dshHome);
  checkSource(root, existing);
  const backup = await backupExisting(dshHome, id, existing);
  checkSource(root, existing);
  await removeTreeNoFollow(existing.kind === "bundle" ? path.dirname(existing.path) : existing.path);
  return { id, backup, path: existing.path };
}

function kebabFromLabel(name) {
  const base = String(name || "")
    .replace(/\.(zip|tgz|tar\.gz|tar|skill)$/i, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return validSkillName(base) ? base : "";
}

function isUnsafeArchiveEntry(name) {
  const rel = String(name || "").replace(/\\/g, "/").replace(/^\.?\//, "").replace(/\/+$/, "");
  if (!rel) return false;
  if (rel.startsWith("/") || /^[A-Za-z]:/.test(rel)) return true;
  return rel.split("/").some((part) => part === ".." || part === "");
}

function extractArchive(bytes, filename, destination) {
  const limits = { maxBytes: MAX_UNPACKED_BYTES, maxEntries: MAX_IMPORT_FILES };
  if (/\.zip$/i.test(filename) || bytes.subarray(0, 2).toString("ascii") === "PK") {
    extractZipBuffer(bytes, destination, { ...limits, verifyCrc: true });
    return;
  }
  const tar = bytes[0] === 0x1f && bytes[1] === 0x8b
    ? gunzipSync(bytes, { maxOutputLength: MAX_UNPACKED_BYTES })
    : bytes;
  extractSkillTar(tar, destination, limits);
}

async function walkFiles(root, onFile, depth = 0) {
  if (depth > 6) return;
  let entries = [];
  try {
    entries = await fsp.readdir(root, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (entry.name === "." || entry.name === ".." || entry.name === ".system" || entry.name === "__MACOSX" || entry.name === ".DS_Store") continue;
    if (entry.name.startsWith("._")) continue;
    const full = path.join(root, entry.name);
    assertInside(root, full);
    if (entry.isDirectory()) await walkFiles(full, onFile, depth + 1);
    else if (entry.isFile()) await onFile(full);
  }
}

export async function findSkillRoots(root) {
  const dirs = [];
  const flats = [];
  async function visit(dir, depth) {
    if (depth > 4) return;
    let entries = [];
    try {
      entries = await fsp.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    if (entries.some((entry) => entry.isFile() && entry.name === "SKILL.md")) {
      dirs.push(dir);
      return;
    }
    for (const entry of entries) {
      if (entry.name === "." || entry.name === "..") continue;
      if (entry.isFile() && entry.name.endsWith(".md") && entry.name !== "SKILL.md") {
        const raw = await fsp.readFile(path.join(dir, entry.name), "utf8");
        if (parseSkillDocument(raw).ok) flats.push(path.join(dir, entry.name));
      }
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (entry.name === "." || entry.name === ".." || entry.name === ".system" || entry.name === "__MACOSX") continue;
      const next = path.join(dir, entry.name);
      assertInside(root, next);
      await visit(next, depth + 1);
    }
  }
  await visit(root, 0);
  return { dirs, flats };
}

async function installBundleDir(dshHome, srcDir, fallbackId) {
  assertImportSourceOutsideSkills(dshHome, srcDir);
  const mdPath = path.join(srcDir, "SKILL.md");
  const raw = await fsp.readFile(mdPath, "utf8");
  const parsed = parseSkillDocument(raw);
  const id = parsed.ok ? parsed.name : kebabFromLabel(fallbackId || path.basename(srcDir));
  if (!validSkillName(id)) throw new Error("the archive/folder has no valid skill name");
  const dest = skillBundleDir(dshHome, id);
  assertInside(skillsDir(dshHome), dest);
  if (pathsOverlap(srcDir, dest)) {
    throw new Error("importing from the target skill directory itself is not allowed; pick another source directory");
  }
  // Explicit bundle imports replace a whole skill. Prepare the replacement
  // before touching the original, and keep the latter intact until publication.
  const { root, existing, inPlace } = await skillTarget(dshHome, id);
  const original = existing?.kind === "bundle" ? path.dirname(existing.path) : existing?.path;
  await fsp.mkdir(root, { recursive: true });
  const stage = await fsp.mkdtemp(path.join(root, ".purge-import-"));
  const incoming = path.join(stage, "incoming");
  const previous = path.join(stage, "previous");
  let retain = false;
  try {
    await copyDir(srcDir, incoming);
    const stagedMd = path.join(incoming, "SKILL.md");
    if (!fs.lstatSync(stagedMd, { throwIfNoEntry: false })?.isFile()) throw new Error("SKILL.md is missing after the import");
    if (!parsed.ok && !String(raw).replace(/^\uFEFF/, "").startsWith("---")) {
      await fsp.writeFile(stagedMd, renderSkillDocument(id, id, raw), "utf8");
    }
    const backup = await backupExisting(dshHome, id, existing);
    checkSource(root, existing);
    if (!inPlace && assertSafeSkillEntry(root, dest, true)) throw new Error("target skill directory already exists");
    if (original) fs.renameSync(original, previous);
    try {
      fs.renameSync(incoming, dest);
    } catch (error) {
      if (original) {
        try {
          if (fs.lstatSync(original, { throwIfNoEntry: false })) throw new Error("the original location is already occupied");
          fs.renameSync(previous, original);
        } catch (restoreErr) {
          retain = true;
          throw new Error(`${error.message}. Restore failed: ${restoreErr.message}. Original: ${displayUnderHome(dshHome, previous)}`, { cause: error });
        }
      }
      throw error;
    }
    return { id, path: path.join(dest, "SKILL.md"), backup, description: parsed.ok ? parsed.description : id };
  } finally {
    if (!retain) await removeTreeNoFollow(stage);
  }
}

async function installFlatFile(dshHome, srcFile, fallbackId) {
  assertImportSourceOutsideSkills(dshHome, srcFile);
  const raw = await fsp.readFile(srcFile, "utf8");
  const parsed = parseSkillDocument(raw);
  const id = parsed.ok ? parsed.name : kebabFromLabel(fallbackId || path.basename(srcFile, ".md"));
  if (!parsed.ok) throw new Error(parsed.error);
  if (pathsOverlap(srcFile, skillFlatFile(dshHome, id)) || pathsOverlap(srcFile, skillBundleDir(dshHome, id))) {
    throw new Error("cannot import a skill from its own copy; pick another source file");
  }
  return saveSkill(dshHome, id, raw, parsed.description);
}

async function installFoundSkills(dshHome, root, fallbackId) {
  assertImportSourceOutsideSkills(dshHome, root);
  const found = await findSkillRoots(root);
  const imported = [];
  for (const dir of found.dirs) {
    imported.push(await installBundleDir(dshHome, dir, fallbackId || path.basename(dir)));
  }
  if (!imported.length) {
    for (const file of found.flats) {
      imported.push(await installFlatFile(dshHome, file, fallbackId));
    }
  }
  if (!imported.length) throw new Error("no SKILL.md or valid skill file was found");
  return imported;
}

export async function importArchive(dshHome, buffer, filename = "skill.zip") {
  const bytes = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  if (!bytes.length) throw new Error("the archive is empty");
  if (bytes.length > MAX_ARCHIVE_BYTES) throw new Error("the archive is too large (12MB maximum)");
  const temp = await fsp.mkdtemp(path.join(os.tmpdir(), "dshp-skill-"));
  const unpacked = path.join(temp, "unpacked");
  try {
    await fsp.mkdir(unpacked, { recursive: true });
    extractArchive(bytes, filename, unpacked);
    let total = 0;
    await walkFiles(unpacked, async (fp) => {
      // A non-ENOENT fs error must be rethrown, otherwise disk corruption / EACCES / EMFILE are swallowed,
      // the size total is undercounted, and the import looks successful while the result is broken. ENOENT may mean the entry was deleted externally after enumeration, so it is skipped safely.
      let st;
      try { st = await fsp.stat(fp); }
      catch (err) {
        if (err && err.code === "ENOENT") return;
        throw err;
      }
      total += st.size;
      if (total > MAX_UNPACKED_BYTES) {
        throw new Error(`the archive expands to more than ${Math.floor(MAX_UNPACKED_BYTES / 1024 / 1024)}MB`);
      }
    });
    const imported = await installFoundSkills(dshHome, unpacked, kebabFromLabel(filename));
    return { imported: imported.map((item) => toPublicSkill(dshHome, item)) };
  } finally {
    await removeTreeNoFollow(temp).catch(() => {});
  }
}

export async function importFileTree(dshHome, files, fallbackId = "") {
  if (!Array.isArray(files) || !files.length) throw new Error("the folder is empty");
  if (files.length > MAX_IMPORT_FILES) throw new Error("too many files in the folder");
  const temp = await fsp.mkdtemp(path.join(os.tmpdir(), "dshp-skill-"));
  try {
    let total = 0;
    for (const file of files) {
      const rel = String(file?.path || file?.name || "").replace(/\\/g, "/").replace(/^\/+/, "");
      if (!rel || rel.includes("..") || path.isAbsolute(rel) || isUnsafeArchiveEntry(rel)) {
        throw new Error("invalid folder path");
      }
      const dest = path.join(temp, rel);
      assertInside(temp, dest);
      await fsp.mkdir(path.dirname(dest), { recursive: true });
      const text = typeof file.content === "string" ? file.content : "";
      const raw = file.encoding === "base64" ? Buffer.from(text, "base64") : Buffer.from(text, "utf8");
      total += raw.length;
      if (raw.length > MAX_ARCHIVE_BYTES || total > MAX_ARCHIVE_BYTES) throw new Error("file too large");
      await fsp.writeFile(dest, raw);
    }
    const imported = await installFoundSkills(dshHome, temp, fallbackId);
    return { imported: imported.map((item) => toPublicSkill(dshHome, item)) };
  } finally {
    await removeTreeNoFollow(temp).catch(() => {});
  }
}

export async function importFromPath(dshHome, sourcePath) {
  const src = path.resolve(String(sourcePath || ""));
  const stat = await fsp.stat(src);
  if (stat.isDirectory()) {
    const imported = await installFoundSkills(dshHome, src, kebabFromLabel(path.basename(src)));
    return { imported: imported.map((item) => toPublicSkill(dshHome, item)) };
  }
  if (stat.isFile()) {
    const name = path.basename(src);
    if (/\.(zip|tgz|tar\.gz|tar|skill)$/i.test(name)) {
      return importArchive(dshHome, await fsp.readFile(src), name);
    }
    return { imported: [toPublicSkill(dshHome, await installFlatFile(dshHome, src, kebabFromLabel(name)))] };
  }
  throw new Error("only an archive or a folder can be imported");
}

export async function skillsStatus(dshHome) {
  const listed = await listSkills(dshHome);
  // Count dedicated files only. Never import their content into personal skills.
  let dedicated;
  try {
    const files = await fsp.readdir(path.join(dshHome, "redteam", "skills"), {withFileTypes:true});
    dedicated = {dedicated_skill_count:files.filter(f => f.isFile() && f.name.endsWith(".md")).length};
  } catch (error) {
    dedicated = error.code === "ENOENT" ? {dedicated_skill_count:0} : {dedicated_skills_error:error.message};
  }
  return {
    ...dedicated,
    skills_dir: "$DSH_HOME/skills",
    skills: listed.map((item) => ({
      id: item.id,
      description: item.description,
      kind: item.kind,
      valid: item.valid,
      error: item.error,
      size: item.size,
      path: displayUnderHome(dshHome, item.path),
    })),
  };
}
