// Standalone update helpers and the CLI have no live Loader context.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { bundledWebEntry, resolveProfile } from "./instance.js";
import { assertNoLinkedDescendants } from "./path-boundary.js";
import { createRequire } from "node:module";
import { flattenTargetPaths } from "./core/shared.mjs";
import { applicationTargets } from "./preset-files.mjs";
import { runtimeOnly } from "./preset-scope.mjs";
import { assertBackupPublished } from "./atomic-writers.js?backup=638";

// The standalone installer also imports tuning before dependencies exist.
const require = createRequire(import.meta.url);

export function profileRuntimeOnly(home, options = {}) {
  if (!home) return false;
  const root = path.join(home, "profiles");
  if (
    !fs.statSync(root, { throwIfNoEntry: false }) &&
    !options.profile &&
    !(options.env || process.env).PURGE_PROFILE_DIR &&
    !(options.env || process.env).DSH_PROFILE
  )
    return false;
  const { directory } = resolveProfile(home, options);
  const file = path.join(directory, "cordis.patch.yml");
  let text;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
  const doc = require("yaml").parseDocument(text);
  if (doc.errors.length)
    throw Error("Unable to read the preset scope " + file + " · " + doc.errors[0].message);
  return documentRuntimeOnly(doc);
}

function documentRuntimeOnly(doc) {
  const {isSeq, isMap, isAlias} = require("yaml");
  const visit = (node) => {
    if (isSeq(node)) return node.items.some(visit);
    if (!isMap(node)) return false;
    if (
      node.get("id") === "dsh-purge" ||
      ["dsh-purge-community", "dsh-purge"].includes(node.get("name"))
    ) {
      const cfg = node.get("config", true);
      // A linked/merged configuration cannot be assumed to select all presets.
      if (isAlias(cfg) || (isMap(cfg) && cfg.has("<<"))) return true;
      if (isMap(cfg)) {
        if (cfg.has("presetMode"))
          return runtimeOnly({ presetMode: cfg.get("presetMode") });
        if (cfg.has("includePresets")) return true;
      }
    }
    return visit(node.get("insert", true));
  };
  return visit(doc.contents);
}

// Only replace the selected scalar. Re-serializing a Cordis document can
// change unrelated plugin configuration, line endings, comments or tags.
export const efforts = ["off", "low", "medium", "high", "max"];
export function desktopEffort(home, {profile, config} = {}) {
  if (!home) throw Error("the DSH data directory was not found");
  if (runtimeOnly(config)) throw Error("Whitelist mode cannot change the shared new-session default reasoning effort used by all desktop presets.");
  if (bundledWebEntry() || (process.env.DSH_SURFACE && process.env.DSH_SURFACE !== "desktop"))
    throw Error("The new-session default reasoning effort can only be set by the matching local DSH desktop instance.");
  const selected = resolveProfile(home, {profile});
  const root = fs.realpathSync(home);
  const dir = path.join(root, "profiles", "desktop");
  if (selected.name !== "desktop" || path.relative(dir, selected.directory))
    throw Error("The current instance does not use this machine's desktop configuration; no other instance was read or written.");
  const file = assertNoLinkedDescendants(root, path.join(dir, "cordis.patch.yml"));
  const text = fs.readFileSync(file, "utf8");
  const {isMap, isScalar, isSeq, parseDocument} = require("yaml");
  const doc = parseDocument(text, {prettyErrors:false});
  if (doc.errors.length || !isSeq(doc.contents)) throw Error("The desktop cordis.patch.yml is malformed; the original file was preserved.");
  if (documentRuntimeOnly(doc)) throw Error("Whitelist mode cannot change the shared new-session default reasoning effort used by all desktop presets.");
  const defaults = doc.contents.items.filter(item => isMap(item) && item.get("id") === "agent-default-model");
  if (defaults.length !== 1) throw Error("The desktop configuration does not contain exactly one agent-default-model; verify the default model in DSH first.");
  const model = defaults[0].get("config", true);
  const field = isMap(model) && model.get("reasoningEffort", true);
  if (defaults[0].anchor || model?.anchor || !isScalar(field) || !efforts.includes(field.value) ||
      !field.range || field.anchor || field.tag ||
      !["PLAIN", "QUOTE_SINGLE", "QUOTE_DOUBLE"].includes(field.type))
    throw Error("The desktop default model's reasoningEffort is missing or cannot be edited safely; select a reasoning effort in DSH first.");
  const [start, end] = field.range;
  const key = createHash("sha256").update(JSON.stringify([file, model.get("provider"), model.get("model")])).digest("hex");
  const quote = /^['"]/.test(text[start]) ? text[start] : "";
  return {root, file, text, start, end, key, quote, value:field.value};
}

// Already-native fixes can also count as "applied". Only flag a shared write
// on a session target. Existing desktop shell and profile launchers are shared.
export function sharedPatchEvidence(state, core) {
  if (!state.ai_base)
    return { shared_patch_error: "the host could not be located; shared patches cannot be verified." };
  if (core.hostCleanMarkersPresent(state.ai_base))
    return { shared_patch_detected: true };
  try {
    for (const file of flattenTargetPaths(
      applicationTargets(state.files, state.dsh_home, state.ai_base),
    )) {
      if (core.isUserProfilePatchFile(file)) continue;
      const backup = file + ".dshpurge.bak";
      const stat = fs.lstatSync(backup, { throwIfNoEntry: false });
      if (!stat) {
        if (/\[dsh-purge\]|__dshPurge/.test(fs.readFileSync(file, "utf8")))
          return {
            shared_patch_error: "the host contains Purge markers but is missing its backup · " + file,
          };
        continue;
      }
      assertBackupPublished(backup, fs);
      if (!stat.isFile() || !stat.size) throw Error("invalid backup file " + backup);
      if (
        stat.size !== fs.statSync(file).size ||
        !fs.readFileSync(file).equals(fs.readFileSync(backup))
      )
        return { shared_patch_detected: true };
    }
    return { shared_patch_detected: false };
  } catch (error) {
    return { shared_patch_error: "unable to verify shared patches · " + error.message };
  }
}
