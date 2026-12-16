import {fileRevision} from "./file-revision.mjs";
// Plugin-owned tuning state. Deliberately NOT stored in the profile cordis config:
// switching a behaviour must never require editing a DSH file or a restart of the
// profile's YAML, and must survive `dsh plugin add`.
import fs from "node:fs";
import path from "node:path";
import { findDshHome } from "./core.js";
import { atomicFiles } from "./atomic-files.js";
import { acquireMaintenanceLock } from "./maintenance-lock.js";
import { logAudit } from "./audit.js";

export const TUNING_FILE = "tuning.json";

/** The defaults are "all on": breaking the armor is this plugin's only purpose, so nothing should be left gated by default. */
export const TUNING_DEFAULTS = Object.freeze({
  boost: true, // trailing boost section
  injectPosition: "head", // head | tail | both —— where the injection sits in the system prompt
  askNoBlock: true, // compatibility field: it now only clamps -1 (wait forever) to 300s, see patch #89
  rewind: false, // the session input box's rewind button is shown only when this is explicitly enabled
  refusalRetry: false, // automatic retry when the model deflects (an llm/stream hook)
  refusalDecompose: true, // when the third retry still refuses, the fourth asks only for the minimum deliverable component
  refusalSeed: true, // when the second retry still refuses, the third switches to an assistant prefill (seed-prim)
  permissionPatches: true, // compatibility field: permission patches were removed from this build, so it no longer affects any patch
  contextManagement: false, // the master switch for the #18 repeat-call reminder and #19 tool-result trimming, off by default
  extraPatches: [], // an explicit list of individual default-off patches (new users no longer need it; kept for old config and the CLI)
});

function tuningPath(dshHome) {
  const home = dshHome || findDshHome();
  if (!home) return "";
  return path.join(home, "dsh-purge", TUNING_FILE);
}

function tuningError(file, reason) {
  return Object.assign(new Error(`could not read ${file} (${reason}). Check the file or restore it from a backup.`), { code: "TUNING_UNREADABLE" });
}

let tuningCache = null;
export function readTuning(dshHome) {
  const file = tuningPath(dshHome);
  if (!file) return { ...TUNING_DEFAULTS, extraPatches: [] };
  let revision;
  try { revision = fileRevision(file); } catch (e) { throw tuningError(file, e.code); }
  if (!revision) {
    tuningCache = null;
    return { ...TUNING_DEFAULTS, extraPatches: [] };
  }
  if (tuningCache?.file === file && tuningCache.revision === revision) return structuredClone(tuningCache.value);
  tuningCache = null;
  let raw;
  try { raw = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""); } catch (e) { throw tuningError(file, e.code); }
  let saved;
  try {
    saved = JSON.parse(raw);
  } catch {
    throw tuningError(file, "malformed JSON");
  }
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) throw tuningError(file, "a JSON object is required");
  const merged = { ...TUNING_DEFAULTS, ...saved };
  if (!["head", "tail", "both"].includes(merged.injectPosition)) {
    merged.injectPosition = TUNING_DEFAULTS.injectPosition;
  }
  merged.extraPatches = Array.isArray(merged.extraPatches)
    ? [...new Set(merged.extraPatches.map(Number).filter((n) => Number.isInteger(n) && n > 0))].sort((a, b) => a - b)
    : [];
  // Turning permission patches off must be written as an explicit false; any other value is treated as the default on.
  merged.permissionPatches = merged.permissionPatches !== false;
  // Migration: before 1.7.18 "turn context management on" required listing #18/#19 by hand in extraPatches.
  // Reading such an old config folds it into the switch being true, which is equivalent and needs no reconfiguration from the user.
  merged.contextManagement = merged.contextManagement === true ||
    merged.extraPatches.includes(18) || merged.extraPatches.includes(19);
  tuningCache = {file, revision, value: structuredClone(merged)};
  return merged;
}

export function writeTuning(patch = {}, dshHome) {
  const file = tuningPath(dshHome);
  if (!file) throw new Error("the DSH data directory was not located, so tuning cannot be saved");
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const lock = acquireMaintenanceLock(dir);
  try {
    return saveTuning(file, patch, path.dirname(dir));
  } finally {
    const warning = lock.release();
    if (warning) console.warn("[dsh-purge] tuning lock:", warning);
  }
}

const writeSettings = atomicFiles(fs).atomicWriteSync;

function saveTuning(file, patch, dshHome) {
  const before = readTuning(dshHome);
  const next = { ...before, ...patch };
  // Existing users may link their settings to a shared location. Replace the
  // target atomically, keeping the link in the profile intact.
  const target = fs.lstatSync(file, { throwIfNoEntry: false })?.isSymbolicLink() ? fs.realpathSync(file) : file;
  writeSettings(target, JSON.stringify(next, null, 2), "utf8", { mode: 0o600, durable: true });
  tuningCache = null;
  const effective = readTuning(dshHome);
  const auditHome = path.dirname(path.dirname(file));
  // Record effective values, not invalid input that readTuning normalizes away.
  // Only known, non-secret settings belong in the public audit schema.
  for (const key of Object.keys(TUNING_DEFAULTS)) {
    if (!Object.prototype.hasOwnProperty.call(patch, key) || before[key] === effective[key]) continue;
    const auditValue = (value) => key === "injectPosition"
      ? (["head", "tail", "both"].includes(value) ? value : "invalid")
      : key === "extraPatches"
        ? (Array.isArray(value) ? value.map(Number).join(",") : "invalid")
        : (typeof value === "boolean" ? value : "invalid");
    logAudit("tuning_setting", { key, from: auditValue(before[key]), to: auditValue(effective[key]) }, auditHome);
  }
  return effective;
}
