/**
 * The DSH NEXT host family (the third-party desktop shell `dsh-desktop-next`).
 *
 * Design constraints (from review feedback):
 *  1. package evidence only: the root `package.json` must have `name` + `main`, and the exe file name is never consulted;
 *  2. fully separate from the official `@deepseek-ai/dsh-desktop-host` family: it never enters
 *     the `QUALIFIED_HOST_VERSIONS` qualification and never changes the failure semantics of the official path;
 *  3. layout differences are documented here: NEXT keeps `@deepseek-ai` under the application root's `node_modules/`
 *     and has no official-style `dsh/node_modules/` prefix.
 */
import path from "node:path";

export const NEXT_FAMILY = Object.freeze({
  id: "dsh-desktop-next",
  product: "DSH NEXT",
  // separate family: its patch anchors were never regressed per patch, so it takes no part in the official qualified verdict
  qualified: false,
});

/** Whether this package.json belongs to the NEXT family (the third-party desktop shell). */
export function isNextPackage(meta) {
  return Boolean(meta) && meta.name === NEXT_FAMILY.id;
}

/** Turn the root package.json into an identity object, keeping the same return shape as the official identity. */
export function nextIdentity(meta) {
  if (!isNextPackage(meta)) return null;
  return {
    kind: "next",
    family: NEXT_FAMILY.id,
    product: NEXT_FAMILY.product,
    package: meta.name,
    version: typeof meta.version === "string" ? meta.version : "",
  };
}

/** NEXT's @deepseek-ai can only be in these two places (the unpacked directory takes precedence over the archive bypass). */
export function nextAiBaseCandidates(resources) {
  if (!resources) return [];
  return [
    path.join(resources, "app", "node_modules", "@deepseek-ai"),
    path.join(resources, "app.asar.unpacked", "node_modules", "@deepseek-ai"),
  ];
}

/** Where the NEXT official CLI would be fixed (used to decide whether the fix really is inapplicable). */
export function nextCliShim(resources) {
  return resources ? path.join(resources, "runtime", "cli", "bin", "dsh") : "";
}

/**
 * The CLI fix verdict. NEXT has no official-style `runtime/cli/bin/dsh` shim:
 *  - no shim → explicitly notApplicable, with `ok` left false (we truly did not fix or verify it);
 *  - a shim despite that → an unknown variant, handled as a failure and left to the caller to block the package swap.
 * It never returns `ok: true` to express "skipped".
 */
export function nextCliRepairVerdict({ shimExists = false } = {}) {
  if (shimExists) {
    return {
      ok: false,
      notApplicable: false,
      status: "unsupported_family",
      reason: "next_family_cli_shim_present_but_unsupported",
    };
  }
  return {
    ok: false,
    notApplicable: true,
    status: "not_applicable",
    reason: "next_family_has_no_runtime_cli",
  };
}
