// Read-only evidence for the status page. This never treats a disk stamp alone
// as proof that the running Host loaded those bytes.

export function processStartedAt(now = Date.now(), uptimeSeconds = process.uptime()) {
  return new Date(Math.round(now - Number(uptimeSeconds || 0) * 1000)).toISOString();
}

/** A boot-verified record only counts in the same process, the same version, within a two-second window. */
export function sameObservedProcess(stamp, { version = "", pid = process.pid, startedAt = processStartedAt() } = {}) {
  if (!stamp || stamp.pid !== pid || stamp.version !== version || !stamp.process_started_at) return false;
  const recorded = Date.parse(stamp.process_started_at);
  const current = Date.parse(startedAt);
  return Number.isFinite(recorded) && Number.isFinite(current) && Math.abs(recorded - current) <= 2000;
}

/**
 * Whether a manual apply must write "pending reload", and whether this boot's verification record can be reused.
 * No real change and no boot verification evidence in this process returns null: keep the existing record and
 * invent neither a fake warning nor a fake green.
 */
export function manualApplyStampPhase({
  shouldRestart = false,
  prior = null,
  version = "",
  pid = process.pid,
  startedAt = processStartedAt(),
} = {}) {
  if (shouldRestart) return "pending-reload";
  if (prior?.phase === "boot-verified" && sameObservedProcess(prior, { version, pid, startedAt })) {
    return "boot-verified";
  }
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
    process_started_at: String(stamp.process_started_at || ""),
  } : null;
  let hostPatches = "not_applied";
  let note = "no apply record found yet.";
  const sameProcess = Boolean(applied && sameObservedProcess(applied, { version: loaded.version, pid: loaded.pid, startedAt }));
  if (applied) {
    if (!loaded.version || applied.version !== loaded.version) {
      hostPatches = "version_mismatch";
      note = `the disk apply record is ${applied.version || "unknown"} but this process loaded ${loaded.version || "unknown"}; that does not count as loaded.`;
    } else if (applied.phase === "boot-verified" && sameProcess) {
      hostPatches = "loaded_observed";
      note = "this boot confirmed the patches matched the install before rewriting the host, then recorded that evidence.";
    } else if (applied.phase === "boot-verified") {
      hostPatches = "stale_record";
      note = "this is another process's boot record; this process has not re-checked, so it must not show as loaded for this boot.";
    } else if (applied.phase === "pending-reload") {
      if (sameProcess) {
        hostPatches = "pending_reload";
        note = "the patches are on disk and the process that wrote them may still run the old host code; exit completely and reopen, then check again.";
      } else {
        hostPatches = "unconfirmed_after_reload";
        note = "this is another process's disk apply record with no load check for this boot; keep reading the patch self-check and do not judge it loaded from the record alone.";
      }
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
