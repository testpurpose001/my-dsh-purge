import { activeProfileDir, hostWriteError } from "./runtime-drift.mjs";
import { profileRuntimeOnly } from "./profile-scope.mjs?scope=664";
import { pauseState } from "./pause-state.mjs";
import {requireRuntime} from "./windows-runtime-check.mjs";
import { confirmWindowsAsarHandoff } from "./windows-asar-handoff.js?ack=657";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as core from "./core.js";
import { cliRepairBlocksApply } from "./apply-gate.js";
import { operationErrors } from "./restore-host.mjs";
import { hostLayoutEvidence } from "./host-layout.js";
import { supervisedCoreId } from "./web-restart-guard.mjs?supervisor=702";
import { processStartedAt, sameObservedProcess } from "./runtime-evidence.js";
import { atomicWriteSync } from "./atomic-files.js";

const PLUGIN_ROOT = path.resolve(fileURLToPath(new URL(".", import.meta.url)), "..");

export function pluginVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(PLUGIN_ROOT, "package.json"), "utf8"));
    return String(pkg.version || "");
  } catch {
    return "";
  }
}

function installedRevPath(home = core.findDshHome()) {
  return path.join(home, "dsh-purge", "installed-rev");
}

function installedRev(home) {
  try {
    return fs.readFileSync(installedRevPath(home), "utf8").trim();
  } catch {
    return "";
  }
}

function appliedStampPath(home = core.findDshHome()) {
  return path.join(home, "dsh-purge", "applied.json");
}

function settleGuardPath() {
  return path.join(core.findDshHome(), "dsh-purge", "settle-restart.guard");
}

export function readAppliedStamp(home) {
  try {
    const raw = JSON.parse(fs.readFileSync(appliedStampPath(home), "utf8"));
    return {
      version: String(raw.version || ""),
      sha: String(raw.sha || ""),
      ...(raw.at ? { at: String(raw.at) } : {}),
      ...(raw.phase ? { phase: String(raw.phase) } : {}),
      ...(Number.isInteger(raw.pid) ? { pid: raw.pid } : {}),
      ...(Number.isSafeInteger(raw.core_thread_id) && raw.core_thread_id > 0 ? { core_thread_id: raw.core_thread_id } : {}),
      ...(raw.process_started_at ? { process_started_at: String(raw.process_started_at) } : {}),
    };
  } catch {
    return null;
  }
}

function sameRev(a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  // A short prefix is only allowed for a git sha; an apply:<version> placeholder must match the whole string.
  const isSha = /^[0-9a-f]{7,40}$/i.test(a) && /^[0-9a-f]{7,40}$/i.test(b);
  if (!isSha) return false;
  return a.startsWith(b) || b.startsWith(a);
}

function isApplyPlaceholder(sha) {
  const text = String(sha || "");
  return text.startsWith("apply:") || text === "applied";
}

function applyPlaceholderVersion(sha) {
  const m = String(sha || "").trim().match(/^apply:(.+)$/);
  return m ? m[1] : "";
}

/** A manual apply may never have written installed-rev; an empty sha would make settle judge it unaligned forever and restart endlessly. */
export function resolveApplySha(explicit, current = installedRev(), version = pluginVersion()) {
  const wanted = String(explicit ?? "").trim() || current;
  if (wanted && !(version && applyPlaceholderVersion(wanted))) return wanted;
  return version ? `apply:${version}` : "applied";
}

function writeInstalledRev(sha, home) {
  const value = String(sha || "").trim();
  if (!value) return;
  atomicWriteSync(installedRevPath(home), `${value}\n`);
}

function writeAppliedStamp(sha, phase, home, version) {
  atomicWriteSync(appliedStampPath(home), `${JSON.stringify({
    version,
    sha: String(sha || "").trim(),
    at: new Date().toISOString(),
    phase: ["boot-verified", "pending-reload", "stamp-renewed"].includes(phase) ? phase : "pending-reload",
    pid: process.pid,
    process_started_at: processStartedAt(),
    core_thread_id: supervisedCoreId(),
  }, null, 2)}\n`, "utf8");
}

/** When the current plugin version equals the version written into the patches, boot does not need to revert and re-apply. */
export function stampMatches(stamp, version, rev) {
  if (!stamp || !stamp.version || stamp.version !== version) return false;
  // An empty sha means the stamp is incomplete (an empty string was once written by mistake) and must not count as aligned (#56).
  if (!stamp.sha) return false;
  const current = String(rev || "").trim();
  if (!current) return true;
  // When a manual-apply placeholder stamp coexists with a later git rev, only the version counts, avoiding another spin and restart.
  if (isApplyPlaceholder(stamp.sha) || isApplyPlaceholder(current)) return true;
  if (!sameRev(current, stamp.sha)) return false;
  return true;
}

/**
 * The stamp matches, yet the host is still unaligned when an official update pushed it back to sealed / the cleanse markers are gone (#57).
 * Not finding the plugin root (early in a web boot, or in a pure CLI) does not mean the patches are lost, otherwise it would re-apply and restart forever (#59).
 */
export function hostStillHasAppliedPatches() {
  try {
    if (core.desktopAsarStillSealed()) return false;
  } catch {
    /* not the desktop surface */
  }
  try {
    const aiBase = core.findAiBase();
    if (!aiBase) return true;
    return core.hostCleanMarkersPresent(aiBase);
  } catch {
    return true;
  }
}

/** An empty sha may only be stamped in place when it is neither sealed nor explicitly missing markers. */
export function canHealEmptyStamp({ sealed = false, hasAiBase = false, markersPresent = false } = {}) {
  if (sealed) return false;
  if (hasAiBase && !markersPresent) return false;
  return true;
}

export function patchesMatchInstall() {
  if (!stampMatches(readAppliedStamp(), pluginVersion(), installedRev())) return false;
  return hostStillHasAppliedPatches();
}

/** Every patch status must be applied/inactive; unknown or broken status is not "checked" either. */
export function allPatchesReady(status, patches = core.ALL_PATCHES) {
  if (!status || typeof status !== "object" || !Array.isArray(patches) || patches.length === 0) return false;
  return patches.every((patch) => core.patchStatusReady(status[patch.id], patch));
}

/** Read and check every patch for real; a failed read, an unlocated host, partial/drifted/unknown never passes. */
export async function hostPatchesFullyReady() {
  try {
    const aiBase = core.findAiBase();
    if (!aiBase) return false;
    return allPatchesReady(await core.patchStatus(aiBase), core.ALL_PATCHES);
  } catch {
    return false;
  }
}

/**
 * Legacy export kept for callers asking "is anything still pending"; it must not be boot evidence on its own.
 * Only a "pending" in patchStatus means there is real work to do — hostCleanMarkersPresent only looks for any
 * cleanse marker, so it cannot notice that after a DSH self-upgrade a file such as agent-loop was replaced
 * wholesale and its markers all vanished.
 */
export async function hostPatchesStillPending() {
  try {
    const aiBase = core.findAiBase();
    if (!aiBase) return false;
    const status = await core.patchStatus(aiBase);
    return Object.values(status).some((row) => row === "pending");
  } catch {
    return false;
  }
}

/** The fast path is not enough: only every patch showing applied/inactive counts as matching the install. */
export async function patchesMatchInstallStrict() {
  if (!patchesMatchInstall()) return false;
  return hostPatchesFullyReady();
}

/**
 * The cleanse is still on the host, only the version stamp is old. Boot must not revertAll because of that,
 * otherwise after the user applies and restarts, the page goes back to "must cleanse again".
 */
export async function hostCleanEnoughToKeep() {
  let aiBase = "";
  try {
    aiBase = core.findAiBase() || "";
  } catch {
    return false;
  }
  if (!aiBase || !core.hostCleanMarkersPresent(aiBase)) return false;
  // Excluding only "pending" is not enough: an anchor mismatch shows as "unmatched" (strictFiles patches), which
  // also means "this patch was not applied" and must not be stamped as applied as if the host were cleansed.
  return hostPatchesFullyReady();
}

/** An applied stamp exists but the host is sealed again / the cleanse markers are gone: the panel reports that patches are lost (#57). Not finding the root does not count as lost. */
export function patchesLostAfterHostReset(home, target, surface) {
  const stamp = readAppliedStamp(home);
  if (!stamp?.version || !stamp?.sha) return false;
  try {
    if (core.desktopAsarStillSealed({surface})) return true;
  } catch {
    /* not the desktop surface */
  }
  try {
    const aiBase = target ?? core.findAiBase();
    if (aiBase && !core.hostCleanMarkersPresent(aiBase)) return true;
  } catch {
    /* ignore */
  }
  return false;
}

/** A successful manual Apply must stamp too, otherwise after a restart settle thinks the patches are unaligned and asks for another restart. */
export function markPatchesApplied(sha, { phase = "pending-reload", home = core.findDshHome(), version = pluginVersion() } = {}) {
  const current = installedRev(home);
  // Keep a git rev written by the update channel; otherwise use the resolve result (including the apply:version placeholder).
  const finalSha = current && !isApplyPlaceholder(current) ? current : resolveApplySha(sha, current, version);
  if (current !== finalSha) writeInstalledRev(finalSha, home);
  writeAppliedStamp(finalSha, phase, home, version);
  return finalSha;
}

/**
 * #59/#60: an empty sha or a missing installed-rev makes settle reapply+restart on every boot.
 * Once the versions align, write a non-empty stamp / seed rev first to break the self-restart loop; genuinely missing patches are re-applied by the logic that follows.
 */
export function healEmptyAppliedStamp() {
  const stamp = readAppliedStamp();
  const version = pluginVersion();
  if (!stamp || stamp.version !== version) return false;
  if (stamp.sha) {
    if (!installedRev()) writeInstalledRev(stamp.sha);
    return false;
  }
  let sealed = false;
  try { sealed = core.desktopAsarStillSealed(); } catch { /* ignore */ }
  let hasAiBase = false;
  let markersPresent = false;
  try {
    const aiBase = core.findAiBase();
    hasAiBase = Boolean(aiBase);
    markersPresent = Boolean(aiBase && core.hostCleanMarkersPresent(aiBase));
  } catch {
    /* the root is not located yet */
  }
  // Sealed, or the cleanse markers are explicitly absent: do not stamp it as aligned, otherwise #57 stops self-healing.
  if (!canHealEmptyStamp({ sealed, hasAiBase, markersPresent })) return false;
  // An on-disk marker cannot prove every patch was checked, so this is not boot evidence.
  markPatchesApplied(undefined, { phase: "pending-reload" });
  return true;
}

/** Before installed-rev exists after an install, write the placeholder first (common with a tarball / manual apply). */
export function ensureInstalledRevSeed() {
  const current = installedRev();
  if (current) {
    // With an installed-rev already present, do not unilaterally raise apply:<old version> to the current plugin version:
    // applied.json is only written by markPatchesApplied, and raising rev alone would fork the two stamps permanently
    // (after upgrading without clicking Apply you get rev=new / stamp=old).
    return current;
  }
  const stamp = readAppliedStamp();
  if (stamp?.sha) {
    writeInstalledRev(stamp.sha);
    return stamp.sha;
  }
  const sha = resolveApplySha();
  writeInstalledRev(sha);
  return sha;
}

/** Cool down when settle just restarted, so "re-apply → restart → re-apply" cannot become an endless loop. */
export function shouldSkipSettleRestart(windowMs = 180000) {
  try {
    const raw = JSON.parse(fs.readFileSync(settleGuardPath(), "utf8"));
    if (String(raw.version || "") !== pluginVersion()) return false;
    const at = Date.parse(String(raw.at || "")) || 0;
    return at > 0 && Date.now() - at < windowMs;
  } catch {
    return false;
  }
}

export function markSettleRestart() {
  const fp = settleGuardPath();
  fs.mkdirSync(path.dirname(fp), { recursive: true });
  fs.writeFileSync(fp, `${JSON.stringify({
    version: pluginVersion(),
    at: new Date().toISOString(),
  }, null, 2)}\n`, "utf8");
}

// On Windows, disk state alone cannot identify which Desktop actually loaded.
// A same-process hot reload is not a new startup, on any host.
export function verifyBoot({strict, desktop}) {
  const stamp = readAppliedStamp();
  if ((stamp?.phase === "pending-reload" || stamp?.phase === "stamp-renewed") &&
      sameObservedProcess(stamp, {version:stamp.version})) return false;
  if (process.platform === "openharmony" && !strict) return false;
  if (desktop && process.platform === "win32") {
    if (!strict) return false;
    const layout = hostLayoutEvidence(core.findAiBase());
    if (layout.state !== "unpacked_entry" || layout.process.matches_target !== true ||
        layout.disk.archive_exists !== false || !layout.disk.unpacked_exists) return false;
  }
  markPatchesApplied(undefined, { phase:"boot-verified" });
  return true;
}

// One target, one extraction and one completion decision for every Desktop
// entry point. Only the caller that created a replacement owns its recovery.
export async function applySelectedHost(state, {
  ctx, upgrade = false, preserveClientBundles = false, preservePersonalPresets = false,
  beforeApply, scheduleSwap = ["win32","darwin"].includes(process.platform),
} = {}) {
  const drift = hostWriteError(ctx, state.dsh_home);
  if (drift) throw drift;
  const located = await core.resolveOfficialAiBase(state.ai_base, { forApply:true, upgrade, exe:state.desktop_exe });
  const {aiBase, handoff, extracted} = located;
  if (!aiBase) throw Error(core.missingAiBaseMessage());
  const restore = () => extracted && handoff.prev ? core.restoreSealedExtract(handoff.appDir, handoff.prev) : false;
  let committed = false;
  try {
    const changed = hostWriteError(ctx, state.dsh_home);
    if (changed) throw changed;
    const cliRepair = handoff?.cliRepair ?? (located.exe ? core.repairOfficialCliAfterUnpack(located.exe) : null);
    if (cliRepairBlocksApply({handoff, sealed:Boolean(handoff), cliRepair}) ||
        (process.platform === "win32" && cliRepair?.symlink?.ok === false)) {
      const reason = cliRepair?.error || cliRepair?.symlink?.error || cliRepair?.reason || "CLI runtime";
      throw Object.assign(Error("Desktop CLI runtime repair failed; original archive retained. " + reason), {cliRepair});
    }
    const scrubbed = state.surface === "desktop" ? core.sanitizeDesktopCommandRuntimes(aiBase) : [];
    if (beforeApply) await beforeApply({aiBase, extracted});
    const multi = await core.applyPatchesAllHosts(core.ALL_PATCHES, {
      resolvedAiBase:aiBase, preserveClientBundles, preservePersonalPresets, forApply:true,
    });
    const shim = await core.patchAllShims();
    const summary = core.summarizeApplyReport(multi.report);
    const flash = multi.hosts[0]?.flash;
    const hostWritten = core.allPatchHostsWritten(multi.hosts);
    const hookDenyRestoreFailed = multi.hookDenyRestoreFailed.length > 0;
    const errors = operationErrors({shim, scrubbed});
    if (!hostWritten) errors.push("host files were not confirmed fully written");
    if (hookDenyRestoreFailed) errors.push("the host hook restore did not finish");
    if (!flash?.ok) errors.push("the desktop command entry was not written completely");
    for (const row of flash?.liangshenDetails?.files || []) if (row.error) errors.push(row.file + " " + row.error);
    const complete = !errors.length && !summary.failed.length;
    const result = {multi, shim, flash, summary, complete, hostWritten, hookDenyRestoreFailed,
      errors, scrubbed, cliRepair, handoff, extracted};
    if (!complete) {
      if (handoff && scheduleSwap) errors.push("Required steps did not complete; the package swap was not scheduled.");
      committed = true; // a failed restore must never be attempted a second time
      return {...result, restored:restore()};
    }
    let swap = handoff && scheduleSwap ? core.scheduleSealedDesktopRestart(handoff) : null;
    // A live helper may already be moving the archive. Never roll the tree
    // back underneath it, even if recording the receipt fails.
    committed = true;
    if (swap && process.platform === "win32") {
      try { swap = await confirmWindowsAsarHandoff(handoff, swap); }
      catch (error) {
        errors.push("Host files were written, but the package swap did not complete. " + error.message);
        return {...result, complete:false};
      }
    }
    if (handoff?.archive) core.writeUnpackedAsarStamp(handoff.archive);
    return {...result, swap};
  } catch (error) {
    if (!committed) {
      try { restore(); }
      catch (failure) { throw Error(error.message + "; restoring the previous unpacked directory failed: " + failure.message, {cause:error}); }
    }
    throw error;
  }
}

/**
 * Restore the host files from the backup first, then rewrite them with this plugin's patches.
 * Each version carries its own patch list; whichever version you fall back to is the one whose patches apply.
 */
export async function reapplyInstalled(options = {}) {
  if (pauseState(options.ctx).paused) return { ok:true, skipped:"paused" };
  try {
    const profile = activeProfileDir(options.ctx);
    const home = core.findDshHome();
    if (profileRuntimeOnly(home, {profile})) return {ok:true, skipped:"preset-allowlist"};
    const drift = hostWriteError(options.ctx, home);
    if (drift) throw drift;
  } catch (error) {
    return {ok:false, error:error.message};
  }
  core.applyRuntimeEnv();
  const preserveClientBundles = options.preserveClientBundles !== false;
  let revertedCount = 0;
  let result;
  try {
    const state = await core.gatherState();
    requireRuntime(state);
    result = await applySelectedHost(state, {
      ctx:options.ctx, upgrade:options.upgrade === true, preserveClientBundles,
      scheduleSwap:options.scheduleSwap !== false,
      async beforeApply({aiBase, extracted}) {
        if (extracted) return;
        const reverted = await core.revertAll(aiBase, { preserveClientBundles, refreshForUpgrade:true });
        if (reverted.errors.length) throw Error("Host rollback failed: " + reverted.errors.join("\n"));
        revertedCount = reverted.reverted.length;
        await core.revertAllShims();
      },
    });
  } catch (e) {
    return {ok:false, error:String(e?.message || e)};
  }
  const {complete:clean, summary, flash, errors, restored, swap} = result;
  const incomplete = ["the cleanse did not finish", ...errors, restored && "the previous unpacked directory was put back"].filter(Boolean).join("; ");
  if (clean) {
    markPatchesApplied(installedRev() || undefined);
    try {
      const seed = core.seedPromptInjectAtBoot(core.findDshHome());
      if (seed && seed.action === "error") {
        console.warn("[dsh-purge] seed prompt-inject failed:", seed.reason);
      }
    } catch (e) {
      console.warn("[dsh-purge] seed prompt-inject exception:", String(e && e.message ? e.message : e));
    }
  }
  const renamed = Boolean(swap?.renamed);
  const pending = Boolean(swap && !renamed && swap.handoff?.phase !== "already_unsealed");
  // Only when app.asar was really moved aside is the current process still on the old package and needs one more launch.
  // When the official side already runs from resources/app, another "restart needed" must not be raised just because of ELECTRON_RUN_AS_NODE,
  // otherwise every panel open asks for yet another restart.
  return {
    ok: clean, restored,
    error: clean ? "" : incomplete,
    version: pluginVersion(),
    reverted: revertedCount,
    applied: summary.applied || 0,
    failed: summary.failed.length,
    renamed,
    needsFullQuit: renamed || pending,
    cmdFlashOk: flash.ok === true,
  };
}
