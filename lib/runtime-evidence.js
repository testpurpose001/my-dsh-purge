import { supervisedCoreId } from "./web-restart-guard.mjs?supervisor=702";

// Read-only evidence for the status page. This never treats a disk stamp alone
// as proof that the running Host loaded those bytes.

export function processStartedAt(now = Date.now(), uptimeSeconds = process.uptime()) {
  return new Date(Math.round(now - Number(uptimeSeconds || 0) * 1000)).toISOString();
}

/** A boot-verified record only counts in the same process, the same version, within a two-second window. */
export function sameObservedProcess(stamp, { version = "", pid = process.pid, startedAt = processStartedAt() } = {}) {
  if (!stamp || stamp.pid !== pid || stamp.version !== version || !stamp.process_started_at) return false;
  // A supervised dsh-ohos core restarts inside the same process. Only two
  // positively identified workers can clear a same-process pending stamp.
  const currentCore = supervisedCoreId();
  const priorCore = Number.isSafeInteger(stamp.core_thread_id) && stamp.core_thread_id > 0 ? stamp.core_thread_id : undefined;
  if (currentCore && priorCore && currentCore !== priorCore) return false;
  if (stamp.phase === "boot-verified" && priorCore !== currentCore) return false;
  const recorded = Date.parse(stamp.process_started_at);
  const current = Date.parse(startedAt);
  return Number.isFinite(recorded) && Number.isFinite(current) && Math.abs(recorded - current) <= 2000;
}

/**
 * Whether a manual apply must write "pending reload", and whether this boot's verification record can be reused.
 * Keep the existing record instead of inventing either a fake warning or a fake green when nothing changed
 * and there is no boot verification evidence in this process.
 */
export function manualApplyNeedsFullQuit({ shouldRestart = false, prior = null, pid = process.pid, startedAt = processStartedAt() } = {}) {
  return Boolean(shouldRestart || (prior?.phase === "pending-reload" &&
    sameObservedProcess(prior, { version: prior.version, pid, startedAt })));
}

/** With no changes, only renew a version that can be confirmed, and preserve the existing restart evidence. */
export function manualApplyStampPhase({
  shouldRestart = false,
  prior = null,
  version = "",
  runningVersion = "",
  installedVersion = "",
  pid = process.pid,
  startedAt = processStartedAt(),
} = {}) {
  if (shouldRestart) return "pending-reload";
  // Never discard a same-process restart requirement, even across plugin versions.
  if (manualApplyNeedsFullQuit({ prior, pid, startedAt })) return null;
  // A stale loaded module or an unreadable profile cannot attest to a new stamp.
  if (!version || version !== runningVersion || version !== installedVersion) return null;
  if (prior?.phase === "boot-verified" && sameObservedProcess(prior, { version, pid, startedAt })) {
    return "boot-verified";
  }
  if (prior?.version && prior.version !== version) return "stamp-renewed";
  return null;
}

/**
 * @param {object} input
 * @param {object|null} input.stamp applied.json fields
 * @param {string} input.loadedVersion version of the plugin module in this process
 * @param {object|null} input.probe current probe.json (with optional echoed_at)
 * @param {number} [input.pid]
 * @param {string} [input.startedAt]
 */
export function buildRuntimeEvidence({ stamp = null, loadedVersion = "", probe = null, pid = process.pid, startedAt = processStartedAt() } = {}) {
  const loaded = { version: String(loadedVersion || ""), pid: Number(pid) || 0, started_at: startedAt };
  const applied = stamp ? {
    version: String(stamp.version || ""),
    sha: String(stamp.sha || ""),
    at: String(stamp.at || ""),
    phase: String(stamp.phase || "legacy"),
    pid: Number(stamp.pid) || 0,
    ...(Number.isSafeInteger(stamp.core_thread_id) && stamp.core_thread_id > 0 ? { core_thread_id: stamp.core_thread_id } : {}),
    process_started_at: String(stamp.process_started_at || ""),
  } : null;
  let hostPatches = "not_applied";
  let note = "no apply record found yet.";
  const sameProcess = Boolean(applied && sameObservedProcess(applied, { version: loaded.version, pid: loaded.pid, startedAt }));
  if (applied) {
    // Hot-reloading the plugin cannot reload the host files it just wrote.
    if (manualApplyNeedsFullQuit({ prior: applied, pid: loaded.pid, startedAt })) {
      hostPatches = "pending_reload";
      note = applied.core_thread_id && supervisedCoreId()
        ? "Patches written by the current core still await a restart. Wait until the session is idle, restart the core, then check the loaded state again."
        : "The patches written by this process still await a restart. Quit and reopen the current host, then check again.";
    } else if (!loaded.version || applied.version !== loaded.version) {
      hostPatches = "version_mismatch";
      note = `the disk apply record is ${applied.version || "unknown"} but this process loaded ${loaded.version || "unknown"}; that does not count as loaded.`;
    } else if (applied.phase === "stamp-renewed") {
      hostPatches = "stamp_renewed";
      note = "The previous apply did not need to change host files, so only the version record was renewed. The current process is not yet confirmed to have loaded the patches.";
    } else if (applied.phase === "boot-verified" && sameProcess) {
      hostPatches = "loaded_observed";
      note = "this boot confirmed the patches matched the install before rewriting the host, then recorded that evidence.";
    } else if (applied.phase === "boot-verified") {
      hostPatches = "stale_record";
      note = "this is another process's boot record; this process has not re-checked, so it must not show as loaded for this boot.";
    } else if (applied.phase === "pending-reload") {
      hostPatches = "unconfirmed_after_reload";
      note = "This is another process's disk apply record with no load check for this boot; keep reading the patch self-check and do not judge it loaded from the record alone.";
    } else {
      hostPatches = "legacy_unverified";
      note = "the old apply record has no phase or process evidence; it only proves bytes were written once. Exit and reopen fully and apply again to get a boot record that can be checked.";
    }
  }
  let probeState = "none";
  let probeNote = "no active probe; create one, then confirm the nonce comes back verbatim in a new reply.";
  if (probe?.nonce) {
    if (probe.echoed_at) {
      probeState = "echoed";
      probeNote = "this probe was observed echoed verbatim in a model reply; that proves the injection reached the model, not that the model obeys it.";
    } else {
      probeState = "waiting";
      probeNote = "the probe was created and no verbatim echo has been observed in a model reply yet.";
    }
  }
  return {
    loaded,
    applied,
    host_patches: { state: hostPatches, note },
    probe: {
      state: probeState,
      active: Boolean(probe?.nonce),
      at: probe?.at ? new Date(Number(probe.at)).toISOString() : "",
      echoed_at: probe?.echoed_at || "",
      echo_pid: Number(probe?.echo_pid) || 0,
      note: probeNote,
    },
  };
}
