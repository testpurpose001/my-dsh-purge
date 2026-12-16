// Keep the 1.7.27 export for existing callers. Manual entry points import
// the guard directly so that an older cached gate cannot omit it.
export { manualApplyProfileError } from "./manual-apply-profile.js";

/**
 * The CLI repair gate before a package swap.
 *
 * The original implementation treated `ok===true` from `repairOfficialCliAfterUnpack()` as both
 * "fixed" and "no fix needed", so a third-party family could only continue the swap by faking `ok:true`.
 * The two meanings are separated here:
 *  - `ok === true`            really fixed
 *  - `notApplicable === true` explicitly inapplicable (we did nothing, and continuing is allowed)
 *  - anything else            failure: keep the archive and abort the package swap
 */

export function cliRepairBlocksApply({ handoff = null, sealed = false, cliRepair = null } = {}) {
  if (!handoff || !sealed) return false;
  if (!cliRepair) return true;
  if (cliRepair.ok === true) return false;
  if (cliRepair.notApplicable === true) return false;
  return true;
}

/** A normalized description for the panel/log, so "skipped" is not displayed as "success". */
export function describeCliRepair(cliRepair = null) {
  if (!cliRepair) return { state: "missing", ok: false, notApplicable: false };
  if (cliRepair.ok === true) return { ...cliRepair, state: "repaired" };
  if (cliRepair.notApplicable === true) return { ...cliRepair, state: "not_applicable" };
  return { ...cliRepair, state: "failed" };
}
