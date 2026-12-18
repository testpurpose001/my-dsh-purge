import { profileRuntimeOnly } from "./profile-scope.mjs";
import { pauseState } from "./pause-state.mjs";
import {requireRuntime} from "./windows-runtime-check.mjs";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as core from "./core.js";

const PLUGIN_ROOT = path.resolve(fileURLToPath(new URL(".", import.meta.url)), "..");

export function pluginVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(PLUGIN_ROOT, "package.json"), "utf8"));
    return String(pkg.version || "");
  } catch {
    return "";
  }
}

function installedRevPath() {
  return path.join(core.findDshHome(), "dsh-purge", "installed-rev");
}

function installedRev() {
  try {
    return fs.readFileSync(installedRevPath(), "utf8").trim();
  } catch {
    return "";
  }
}

function appliedStampPath() {
  return path.join(core.findDshHome(), "dsh-purge", "applied.json");
}

function settleGuardPath() {
  return path.join(core.findDshHome(), "dsh-purge", "settle-restart.guard");
}

export function readAppliedStamp() {
  try {
    const raw = JSON.parse(fs.readFileSync(appliedStampPath(), "utf8"));
    return {
      version: String(raw.version || ""),
      sha: String(raw.sha || ""),
      ...(raw.at ? { at: String(raw.at) } : {}),
      ...(raw.phase ? { phase: String(raw.phase) } : {}),
      ...(Number.isInteger(raw.pid) ? { pid: raw.pid } : {}),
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

function refreshStaleApplyPlaceholder(sha) {
  const ver = pluginVersion();
  const oldVer = applyPlaceholderVersion(sha);
  if (oldVer && ver && oldVer !== ver) return `apply:${ver}`;
  return String(sha || "").trim();
}

/** A manual apply may never have written installed-rev; an empty sha would make settle judge it unaligned forever and restart endlessly. */
export function resolveApplySha(explicit) {
  const wanted = String(explicit == null ? "" : explicit).trim();
  if (wanted) return refreshStaleApplyPlaceholder(wanted) || wanted;
  const rev = installedRev();
  if (rev) return refreshStaleApplyPlaceholder(rev) || rev;
  const ver = pluginVersion();
  return ver ? `apply:${ver}` : "applied";
}

function writeInstalledRev(sha) {
  const value = String(sha || "").trim();
  if (!value) return;
  const fp = installedRevPath();
  fs.mkdirSync(path.dirname(fp), { recursive: true });
  fs.writeFileSync(fp, `${value}\n`, "utf8");
}

function writeAppliedStamp(sha, phase = "pending-reload") {
  const fp = appliedStampPath();
  fs.mkdirSync(path.dirname(fp), { recursive: true });
  const startedAt = new Date(Math.round(Date.now() - process.uptime() * 1000)).toISOString();
  fs.writeFileSync(fp, `${JSON.stringify({
    version: pluginVersion(),
    sha: String(sha || "").trim(),
    at: new Date().toISOString(),
    phase: phase === "boot-verified" ? "boot-verified" : "pending-reload",
    pid: process.pid,
    process_started_at: startedAt,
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

/** An applied stamp exists but the host is sealed again / the cleanse markers are gone: the panel shows "patches lost" (#57). Not finding the root does not count as lost. */
export function patchesLostAfterHostReset() {
  const stamp = readAppliedStamp();
  if (!stamp?.version || !stamp?.sha) return false;
  try {
    if (core.desktopAsarStillSealed()) return true;
  } catch {
    /* not the desktop surface */
  }
  try {
    const aiBase = core.findAiBase();
    if (aiBase && !core.hostCleanMarkersPresent(aiBase)) return true;
  } catch {
    /* ignore */
  }
  return false;
}

/** A successful manual Apply must stamp too, otherwise after a restart settle thinks the patches are unaligned and asks for another restart. */
export function markPatchesApplied(sha, { phase = "pending-reload" } = {}) {
  const resolved = resolveApplySha(sha);
  const current = installedRev();
  // Keep a git rev written by the update channel; otherwise use the resolve result (including the apply:version placeholder).
  const finalSha = current && !isApplyPlaceholder(current) ? current : resolved;
  writeInstalledRev(finalSha);
  writeAppliedStamp(finalSha, phase);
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

/**
 * Restore the host files from the backup first, then rewrite them with this plugin's patches.
 * Each version carries its own patch list; whichever version you fall back to is the one whose patches apply.
 */
export async function reapplyInstalled(options = {}) {
  if (pauseState(options.ctx).paused) return { ok:true, skipped:"paused" };
  try {
    const profile = options.ctx?.get?.("profileContext")?.dir;
    if (profileRuntimeOnly(core.findDshHome(), {profile})) return {ok:true, skipped:"preset-allowlist"};
  } catch (error) {
    return {ok:false, error:error.message};
  }
  core.applyRuntimeEnv();
  let aiBase = null;
  let handoff = null;
  let freshExtract = null;
  try {
    const state = await core.gatherState();
    requireRuntime(state);
    aiBase = state.ai_base;
  } catch (e) {
    return { ok: false, error: String(e && e.message ? e.message : e) };
  }
  const sealed = core.sealedAsarHandoff();
  if (!aiBase || sealed) {
    try {
      const opened = await core.openSealedDesktopHost({
        upgrade: options.upgrade === true,
        forApply: true,
      });
      if (opened.aiBase) aiBase = opened.aiBase;
      if (opened.swapAsar) handoff = opened;
      if (opened.extracted) freshExtract = opened;
    } catch (e) {
      return { ok: false, error: String(e && e.message ? e.message : e) };
    }
  } else {
    core.rememberUnpackedArchive();
  }
  if (!aiBase) return { ok: false, error: core.missingAiBaseMessage() };
  // What was just unpacked is the official original. A directory already in use is still restored first and then re-applied with this version.
  const preserveClientBundles = options.preserveClientBundles !== false;
  // A DSH self-upgrade replaces host files with the new version while the adjacent old bak stays. A direct revertAll would write the current new
  // files back to the old version → mixed new/old code crashes outright. So a bak that has "no dsh-purge marker yet differs from the current bytes"
  // is first flushed onto current; revertAll then cannot destroy the new host, and applyPatches below puts the markers back.
  let revertedCount = 0;
  if (!freshExtract) {
    // Refresh and revert must share the same checked set of installation files.
    try {
      const result = await core.revertAll(aiBase, { preserveClientBundles, refreshForUpgrade: true });
      if (result.errors.length) {
        return { ok: false, error: "Host rollback failed: " + result.errors.join("\n") };
      }
      revertedCount = result.reverted.length;
    } catch (error) {
      return { ok: false, error: String(error?.message || error) };
    }
    await core.revertAllShims();
  }
  const multi = await core.applyPatchesAllHosts(core.ALL_PATCHES, { preserveClientBundles, forApply: true });
  await core.patchAllShims();
  const flash = multi.hosts[0]?.flash ?? core.silenceCmdFlash(aiBase);
  const summary = core.summarizeApplyReport(multi.report);
  const promptErrors = flash.liangshenDetails?.files.filter(row => row.error)
    .map(row => row.file + " " + row.error) || [];
  const incomplete = promptErrors.length ? "Liangshen prompt filtering did not finish " + promptErrors.join(", ") : "the cleanse did not finish";
  const clean =
    !promptErrors.length && summary.failed.length === 0 &&
    (core.allPatchHostsWritten(multi.hosts) || core.hostCleanMarkersPresent(aiBase));
  if (clean && flash.ok !== true) {
    console.warn("[dsh-purge] cmd flash patch did not apply cleanly; clean flow continues, UI shows cmdFlashOk=false");
  }
  if (!clean && freshExtract) {
    const restored = core.restoreSealedExtract(freshExtract.appDir, freshExtract.prev);
    return {
      ok: false,
      error: restored ? incomplete + "; the previous unpacked directory was put back" : incomplete,
      restored,
      version: pluginVersion(),
      reverted: 0,
      applied: summary.applied || 0,
      failed: summary.failed.length,
      renamed: false,
      needsFullQuit: false,
      cmdFlashOk: flash.ok === true,
    };
  }
  if (clean) {
    markPatchesApplied(installedRev() || undefined);
    if (freshExtract?.archive) core.writeUnpackedAsarStamp(freshExtract.archive);
    try {
      const seed = core.seedPromptInjectAtBoot(core.findDshHome());
      if (seed && seed.action === "error") {
        console.warn("[dsh-purge] seed prompt-inject failed:", seed.reason);
      }
    } catch (e) {
      console.warn("[dsh-purge] seed prompt-inject exception:", String(e && e.message ? e.message : e));
    }
  }
  let renamed = false;
  if (clean && handoff?.asar && options.scheduleSwap !== false) {
    const swapped = core.scheduleSealedDesktopRestart(handoff);
    renamed = Boolean(swapped?.renamed);
  }
  const pending = Boolean(handoff?.asar && !renamed && options.scheduleSwap !== false);
  // Only when app.asar was really moved aside is the current process still on the old package and needs one more launch.
  // When the official side already runs from resources/app, another "restart needed" must not be raised just because of ELECTRON_RUN_AS_NODE,
  // otherwise every panel open asks for yet another restart.
  return {
    ok: clean,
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
