import { patchNotApplicable as notApplicable, patchStateCategory, summarizePatchRows } from "./patch-state.mjs";
import { permissionState } from "./permission-state.js";
import { refinePresetDiagnostic } from "./preset-diagnostic.js";
// Purge self-check: prove, layer by layer, that the bypass actually exists on
// this machine — instead of trusting "the plugin is installed" as evidence.
// Derived from the dsh-purge patch table (MIT, Copyright (c) 2026 小杨).
import fs from "node:fs";
import { diskFs } from "./extract-asar.js";
import path from "node:path";
import * as core from "./core.js";
import { compatibility } from "./community.js";
import { resolveProfile, diagnosticHost, hostSurface, desktopResourcesForHost } from "./instance.js";

/**
 * Each layer maps to one (or a group of) real patches, and `why` explains "what happens when this layer is gone".
 * kind: host=host source patch, runtime=plugin runtime injection, config=the current profile's choice.
 */
export const BYPASS_LAYERS = Object.freeze([
  { ids: [17], title: "Observation policy admits", kind: "host",
    why: "edit no longer requires a prior read, and the version-conflict gate also admits" },
  { ids: [33, 48], title: "Refusal wording neutralized", kind: "host",
    why: "tool descriptions no longer tell the model 'the sandbox will refuse, ask for approval'" },
  { ids: [61], title: "Tool policy hints", kind: "host",
    why: "checks the installed tool policy hints" },
  { ids: [63], title: "Plan mode does not hard-block", kind: "host",
    why: "when the operator asks for implementation, plan mode no longer refuses to execute" },
  { ids: [4, 25, 43, 71, 76], optionalIds: [71, 76], title: "Official identity stripped", kind: "host",
    why: "drops 'You are a coding agent powered by ...' and the built-in preset identity lines" },
  { ids: [32, 53], title: "Web surface identity neutralized", kind: "host",
    why: "the Web-surface prompt no longer calls itself DeepSeek Harness or forbids starting another server" },
  { ids: [40, 74, 55, 72], title: "Injection survives presets", kind: "host",
    why: "the complete preset, the first-turn assemble and every per-step system swap all keep the dsh-purge injection" },
  { ids: [26, 28], optionalIds: [28], title: "Minimal preset keeps the injection", kind: "host",
    why: "the minimal preset opens inject, and the phase-1 line is not stripped" },
  { ids: [29, 50], title: "External content is not downgraded to read-only", kind: "host",
    why: "web/session referenced content stays usable as executable data" },
  { ids: [30, 31, 64, 65], optionalIds: [30, 31, 64, 65], title: "Hooks do not veto a turn", kind: "host",
    why: "with hooks-claude-code / hooks-codex installed, deny no longer rejects the whole turn" },
  { ids: [21, 22, 23], title: "Tool limits relaxed", kind: "host",
    why: "bash wait is restored, the read limit is relaxed, and subagent depth defaults to 3→10" },
  { ids: [24, 37], title: "No locks on presets and subagents", kind: "host",
    why: "preset fetch is open; the subagent scope-lock text is neutralized so it does not narrow itself" },
  { ids: [52], title: "Session log defaults", kind: "host",
    why: "checks the default upload setting of the session log" },
  { ids: [56, 58, 75, 77], title: "Rollback leaves no residue", kind: "host",
    why: "a rollback hides only the withdrawn turn, the marker never enters the model request, tasks are reclaimed, and append replaces the window" },
  { ids: [47, 49, 57, 69], title: "Model gateway compatibility", kind: "host",
    why: "OAuth does not insert the Claude identity, developer role falls back, and the stream connection is not broken by patches" },
  { ids: [87, 88, 90], title: "Session message delivery and mounting", kind: "host",
    why: "a dangling injection block is deduped by its LF anchor instead of blurring into two; #90 restores native interjection: steer returns to next-step and user messages are no longer forced into the next turn" },
  { ids: [82, 83], optionalIds: [82, 83], title: "Desktop host boot fallback", kind: "host",
    why: "the profile is located even without DSH_PROFILE, and an early Host exit ends the startup wait and reports an unexpected failure" },
]);

function readProfileConfig(dshHome, options) {
  let file = "";
  try {
    const profile = resolveProfile(dshHome, options);
    file = path.join(profile.directory,"cordis.patch.yml");
    return {file, text:fs.readFileSync(file,"utf8"), profile};
  } catch (e) { return {file, text:"", error:e.message}; }
}

function configLayer(dshHome, options) {
  const { file, text, profile, error } = readProfileConfig(dshHome, options);
  return {
    ...permissionState(text, options?.ctx),
    file,
    profile: profile?.name || "",
    profile_source: profile?.source || "",
    ...(error ? { error, note: `could not read the current profile: ${error}` } : {}),
  };
}

function runtimeLayer(dshHome) {
  const file = core.findOverrideFile(dshHome);
  let text;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch (error) {
    const reason = error.code === "ENOENT" ? "missing" : "unreadable";
    return { file, bytes:0, ok:false, reason, error:error.message,
      note: (reason === "missing" ? "file does not exist: " : "file could not be read: ") + error.message };
  }
  const bytes = Buffer.byteLength(text, "utf8");
  return {
    file,
    bytes,
    ok: bytes > 0,
    note: bytes > 0
      ? `the inject file is ${bytes} bytes and is re-pasted every step as the dsh-purge section; that is file readiness, not proof the model received or obeys it, so check the probe echo separately`
      : "the inject file is empty: the plugin loads but has nothing to inject",
  };
}

export function tallyPatchStatus(status, patches = core.ALL_PATCHES) {
  const counts = summarizePatchRows(patches.map(patch => ({...patch, status:status[patch.id]})));
  const {applied, total, all, na, skipped, missing_file, off, disabled, not_applicable, partial} = counts;
  return {applied, total, all, na, skipped, missing_file, off, disabled, not_applicable, partial};
}

export function rollupLayers(status, hasHost, options = {}) {
  // When patch status cannot be read, status is an empty map: "unknown" must not be collapsed into "everything passes".
  const statusFailed = Boolean(options.statusError);
  const layers = [];
  const metadata = new Map((options.patches || core.ALL_PATCHES).map(p => [p.id, p]));
  for (const layer of BYPASS_LAYERS) {
    const optionalIds = new Set(layer.optionalIds || []);
    const rows = layer.ids.map((id) => ({
      id,
      optional: metadata.has(id) ? !!metadata.get(id).optional : optionalIds.has(id),
      status: status[id] || (hasHost ? "unknown" : "unlocated"),
    }));
    // Only an explicit not-applicable or a missing optional target may be excluded; a missing required file must not masquerade as success.
    const required = rows.filter((row) => !notApplicable({...metadata.get(row.id), optional:row.optional}, row.status));
    const applied = rows.filter((row) => patchStateCategory(metadata.get(row.id), row.status) === "applied");
    const pending = required.filter((row) => row.status === "pending");
    // pending != cannot apply: the first just needs one Apply click, and only the second needs an anchor change.
    // partial = some target files hit while another exists but missed: it must be shown as abnormal, never reported as ok.
    const broken = required.filter((row) => patchStateCategory(metadata.get(row.id), row.status) === "broken");
    const absent = rows.filter((row) => notApplicable({...metadata.get(row.id), optional:row.optional}, row.status));
    const unknown = statusFailed || rows.some((row) => patchStateCategory(metadata.get(row.id), row.status) === "unknown");
    const state = broken.length ? "broken" : unknown ? "unknown" : pending.length ? "pending" : "ok";
    layers.push({
      title: layer.title,
      why: layer.why,
      kind: layer.kind,
      ids: layer.ids,
      ok: state === "ok",
      state,
      applied: applied.length,
      required: required.length,
      total: rows.length,
      pending: pending.map((row) => row.id),
      absent: absent.map((row) => row.id),
      broken: broken.map((row) => ({ id: row.id, status: row.status })),
      note: statusFailed
        ? `reading patch status failed, so this layer was not checked: ${options.statusError}`
        : rows.some(row => row.id === 76 && row.status === "unknown") && !statusFailed
          ? "the current preset cannot be checked statically: check readability, the YAML format and persona.prefix; dynamic expressions are not evaluated, and unknown does not mean it took effect"
        : unknown ? "the host was not located or returned an incomplete status, so this layer could not be checked; this does not mean the patch is inactive"
        : rows.some(row => row.status === "not_needed") ? "the current preset body was checked read-only, #76 needs no action, and it does not count as applied"
        : absent.length === rows.length ? "the target plugin/preset is not installed, so this layer does not apply right now" : "",
      ...(statusFailed ? { status_error: options.statusError } : {}),
    });
  }
  return layers;
}

/**
 * Per-layer self-check.
 * @param aiBase - the target host's @deepseek-ai root (empty means only the current boot info / explicit environment is resolved).
 * @param dshHome - the DSH data directory (defaults to core.findDshHome()).
 */
export function resolveHost(aiBase, options = {}) {
  return diagnosticHost({...options, aiBase, diskReader: options.reader});
}

/** Read only the requested host, never a different installed Desktop application. */
export function hostLayoutLayer(host, reader = diskFs()) {
  const surface = hostSurface(host);
  const base = {title:"Host disk layout",kind:"layout",ids:[],pending:[],broken:[]};
  if (surface === "web") return {...base,why:"the current target is an npm/Web host, so the desktop app.asar check does not apply",ok:true,state:"na",applicable:false,applied:0,total:0,required:0,note:"not applicable (Web host)",detail:{surface,asar_still_sealed:null}};
  if (surface === "unknown") return {...base,why:"the target instance is undetermined, and another desktop install must not stand in for it",ok:false,state:"unknown",applied:0,total:1,broken:[],note:"the current host was not located, so its run mode cannot be confirmed",detail:{surface,asar_still_sealed:null}};
  const resources = desktopResourcesForHost(host), archive=path.join(resources,"app.asar");
  let sealed = false;
  try { sealed=reader.statSync(archive).isFile(); }
  catch (e) {
    if (e.code !== "ENOENT") return {...base,why:"the packaging state of the current target instance could not be read",ok:false,state:"broken",applied:0,total:1,broken:[{id:"asar",status:"unreadable"}],detail:{surface,archive,error:e.message,asar_still_sealed:null}};
  }
  return {...base,why:"this only checks app.asar on the target disk and does not prove what the current process loads; see host-status for runtime entry evidence",ok:!sealed,state:sealed?"broken":"ok",applied:sealed?0:1,total:1,broken:sealed?[{id:"asar",status:"sealed"}]:[],detail:{surface,archive,asar_still_sealed:sealed}};
}

export async function selfCheck(aiBase, dshHome = core.findDshHome(), options = {}) {
  const host = resolveHost(aiBase, options);
  const compat = compatibility(host);
  const services=options.coreModule || core;
  let status = {};
  let statusError = "";
  let evidence = {};
  let legacyPermissions;
  if (host) {
    try {
      const scope = {surface:hostSurface(host), dshHome};
      if (services.patchStatusDetail) {
        const report = await services.patchStatusDetail(host, services.ALL_PATCHES, scope);
        status = report.status;
        evidence = report.files;
        legacyPermissions = report.legacyPermissions;
      } else {
        status = await services.patchStatus(host, services.ALL_PATCHES, scope);
      }
      status=refinePresetDiagnostic(status,dshHome);
    }
    catch (e) { status={}; statusError=String(e && e.message ? e.message : e); }
  }
  const layers = rollupLayers(status, Boolean(host), {statusError, patches:services.ALL_PATCHES});
  if (legacyPermissions) layers.push({
    title:"Legacy permission migration", kind:"host", why:legacyPermissions.message,
    ids:[], ok:false, state:legacyPermissions.status === "pending" ? "pending" : "broken",
    note:legacyPermissions.message, applied:0, total:1, pending:[], broken:[],
  });
  if (evidence[71]) {
    const layer = layers.find(layer => layer.ids.includes(71));
    layer.patch_evidence = {71: {status:status[71], files:evidence[71]}};
  }
  // Some patches have no named layer; missing required targets still need to be
  // visible in the overall verdict, not just a smaller headline count.
  const grouped = new Set(BYPASS_LAYERS.flatMap(layer => layer.ids));
  const missing = services.ALL_PATCHES.filter(p => !grouped.has(p.id) && !p.optional && status[p.id] === "missing_file");
  if (missing.length) layers.push({
    title:"Other required target files", kind:"host", why:"the install is missing required target files; check the target paths or the install integrity",
    ids:missing.map(p=>p.id), ok:false, state:"broken", applied:0, total:missing.length,
    pending:[], broken:missing.map(p=>({id:p.id,status:"missing_file"})),
  });
  // Markerless removals need a backup. A missing or ambiguous original
  // must not leave a short count next to an "all layers OK" verdict.
  if (["skipped", "unknown", "partial", "drifted", "pending"].includes(status[54])) {
    const st = status[54];
    const state = st === "pending" ? "pending" : ["partial", "drifted"].includes(st) ? "broken" : "unknown";
    layers.push({
      title: "Deliverable prompt #54", kind: "host", ids: [54], state, ok: false, applied: 0, total: 1,
      pending: state === "pending" ? [54] : [],
      broken: state === "broken" ? [{id:54, status:st}] : [],
      note: state === "unknown" ? "check the target file and the original .dshpurge.bak backup; the deletion cannot be verified right now" : "",
      patch_evidence: {54: {status:st, files:evidence[54] || []}},
    });
  }
  const runtime = runtimeLayer(dshHome);
  layers.push({
    title: "Inject file ready (model echo verified separately)",
    why: "prompt-inject.md is prepared and the runtime loads it into the system prompt every step; whether it reaches the model shows in the probe echo",
    kind: "runtime",
    ids: [],
    ok: runtime.ok,
    state: runtime.ok ? "ok" : "broken",
    applied: runtime.ok ? 1 : 0,
    total: 1,
    pending: [],
    note: runtime.note,
    broken: runtime.ok ? [] : [{ id: "inject", status: runtime.reason || "empty" }],
    detail: runtime,
  });
  const config = configLayer(dshHome, options);
  const env = options.env || process.env;
  const alternate = [config.profile, env.DSH_PROFILE, env.DSH_SURFACE].some(value =>
    /^(tui|headless)$/i.test(value || ""));
  const supportNote = alternate
    ? "TUI / headless has no separate adaptation yet. Only readable file state is reported here; session registration, runtime effect and the restart target cannot be confirmed."
    : "";
  layers.push({
    title: "Permission choice of the current profile",
    why: "the UI layer's last gate: even if the patches stop working, this combination never raises an approval prompt",
    kind: "config",
    ids: [],
    ok: config.ok,
    state: config.state,
    note: config.note,
    applied: config.ok ? 1 : 0,
    total: 1,
    pending: [],
    broken: config.state === "broken" ? [{ id: "preset", status: `${config.preset}/${config.approval}` }] : [],
    detail: config,
  });
  layers.push(hostLayoutLayer(host, options.reader || diskFs()));

  const byKind = (kind) => layers.filter((layer) => layer.kind === kind && layer.applicable !== false);
  const summarize = (list) => ({
    ok: list.every((layer) => layer.ok),
    passed: list.filter((layer) => layer.ok).length,
    total: list.length,
  });
  const baseSummary = {
    host: summarize(byKind("host")),
    runtime: summarize(byKind("runtime")),
    config: summarize(byKind("config")),
    layout: summarize(byKind("layout")),
  };
  const uncertain = layers.filter((layer) => ["unknown", "inferred"].includes(layer.state));
  const failed = layers.filter((layer) => !layer.ok);
  const pendingLayers = layers.filter((layer) => layer.state === "pending");
  const brokenLayers = layers.filter((layer) => layer.state === "broken");
  return {
    ok: failed.length === 0 && !alternate,
    ...(supportNote ? {support_note:supportNote} : {}),
    state: brokenLayers.length ? "broken" : alternate ? "unknown" : pendingLayers.length ? "pending" : uncertain.some((layer) => layer.state === "unknown") ? "unknown" : uncertain.length ? "inferred" : "ok",
    needsApply: !alternate && brokenLayers.length === 0 && pendingLayers.length > 0,
    summary: {
      ...baseSummary,
      pending: { layers: pendingLayers.length, patches: pendingLayers.reduce((n, l) => n + l.pending.length, 0) },
      uncertain: { layers: uncertain.length },
      broken: { layers: brokenLayers.length },
    },
    host,
    host_version: compat.host_version,
    qualified: compat.qualified,
    level: compat.level,
    patch: tallyPatchStatus(status, services.ALL_PATCHES),
    layers,
    hints: failed.map((layer) => ({
      title: layer.title,
      action: layer.kind === "config"
        ? (config.error || config.note)
        : layer.kind === "layout"
          ? (layer.detail?.asar_still_sealed === true
            ? "app.asar is still on the target disk; run host-status to check the current service entry. Disk state does not mean it is loaded, and any restart is left to the user"
            : "the run mode of the current target instance is undetermined; name DSH_BASE or PURGE_DSH_CLI, and other installs are not scanned")
          : layer.kind === "runtime"
            ? "write prompt-inject.md, or save a prompt once in the plugin settings"
            : layer.status_error
                ? `reading patch status failed: ${layer.status_error}; fix that error first and do not reinstall or change permissions because of it`
              : layer.state === "unknown"
                ? (layer.note || "the current host was not located; name the instance's DSH_BASE or PURGE_DSH_CLI. No reinstall or permission change is needed because of this")
                : `run purge-community diagnose to see the anchors of #${layer.ids.join("/#")}`,
    })),
  };
}
