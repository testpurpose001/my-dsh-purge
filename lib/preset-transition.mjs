// A profile edit reloads the plugin. Host files must be verified before the
// editor commits. The editor has its own rollback on a rejected hot reload.
import { atomicWriteSync } from "./atomic-files.js";
import { manualApplyProfileError } from "./manual-apply-profile.js";
import path from "node:path";
import { diskFs } from "./extract-asar.js";
import { hostLayoutEvidence } from "./host-layout.js";
import { activeProfileDir } from "./runtime-drift.mjs";
import { runtimeHome } from "./runtime-home.mjs";
import { bundledWebEntry, resolveInstance, resolveProfile } from "./instance.js?profile=641";
import { shellStatus } from "./preset-files.mjs";
import { runtimeOnly, scopePatch } from "./preset-scope.mjs";
import { restorePresetDefault } from "./tuning.js?settings=664";
import { writeInjectConfig } from "./inject-config.js?scope=2";
import * as core from "./core.js";

// Survives a panel refresh or Cordis reload, never a process restart.
const pending = Symbol.for("dsh-purge.preset-pending-restart.v1");
function restartSet() {
  return (globalThis[pending] ??= new Set());
}
export function presetRestartRequired(host) {
  return !!host && !!globalThis[pending]?.has(host);
}

export async function commitPresetRestore(plan, save, write = atomicWriteSync) {
  if (plan.errors.length)
    throw Error(
      "Preflight failed; nothing was written. " +
        plan.errors.map(([file, error]) => file + " · " + error).join("\n"),
    );
  // A concurrent host upgrade can replace just the package manifests.
  // Recovery below must still be able to undo our own exact writes.
  const check = (row, expected) => {
    row.check(expected);
    row.checkOwner?.();
  };
  for (const row of plan.writes) check(row);
  const completed = [];
  try {
    for (const row of plan.writes) {
      write(row.target, row.baseline, undefined, {
        mode: row.mode,
        beforeRename: () => check(row),
      });
      completed.push(row);
    }
    for (const row of completed) check(row, row.baseline);
    const result = await save();
    if (!result?.ok) throw Error(result?.error || "DSH did not confirm the preset scope save.");
    return result;
  } catch (error) {
    const failed = [];
    for (const row of completed.reverse()) {
      try {
        write(row.target, row.current, undefined, {
          beforeRename: () => row.check(row.baseline),
        });
        row.check();
      } catch (cause) {
        failed.push(row.file + " · " + cause.message);
      }
    }
    if (failed.length)
      throw Error(
        error.message + ". The file rollback was incomplete and the backups were kept.\n" + failed.join("\n"),
        { cause: error },
      );
    throw error;
  }
}

export async function savePresetSelection(ctx, cfg, body, presets) {
  // Validate against the displayed roster before doing any work. The editor
  // compares again under its lock, including concurrent changes from another UI.
  const scope = scopePatch(cfg, body, presets);
  const save = () => writeInjectConfig(ctx, body, presets);
  if (scope.presetMode !== "allowlist") return save();
  if (body.applyScope !== true)
    throw Error("Refresh to the current preset page and confirm save and apply.");
  const target = resolveInstance();
  const web = bundledWebEntry();
  if (web) {
    const home = runtimeHome(ctx);
    const profile = resolveProfile(home);
    const active = activeProfileDir(ctx);
    if (profile.name !== "web" || (active && path.relative(profile.directory,
        resolveProfile(home, {profile:active}).directory)))
      throw Error("The configuration directory provided by the host does not match the current Web instance; nothing was saved.");

    // A sealed application has no shared edits for this Web process to undo.
    // An existing or partial extraction, pending swap or foreign target must
    // be checked from Desktop. Do not even build a restore plan here.
    const disk = diskFs();
    const selected = target.host || target.candidate;
    const physical = web.archive && path.join(web.resources, "app", path.relative(web.archive, web.host));
    const layout = hostLayoutEvidence(selected);
    if (!web.archive || web.backups || !selected || layout.state !== "archive_entry" ||
        (path.relative(selected, web.host) && path.relative(selected, physical)) ||
        layout.handoff.phase !== "not_scheduled" ||
        !disk.lstatSync(web.archive).isFile() ||
        disk.lstatSync(path.join(web.resources, "app"), {throwIfNoEntry:false}) ||
        presetRestartRequired(selected) || core.hostCleanMarkersPresent(web.host))
      throw Error("Could not confirm that the current desktop host still uses its original archive. Check shared patches and archive-swap status in the matching desktop instance first; the allowlist was not saved.");
    const result = await save();
    return {...result, transition:{restored:0, shell:[], restart_required:false, surface:"web"}};
  }
  if (!target.resolved)
    throw Error(target.reason || core.missingAiBaseMessage());
  const state = await core.gatherState({
    aiBase: target.host,
    surface: target.surface,
  });
  const guard = manualApplyProfileError(state);
  if (guard) throw Error(guard);
  if (!state.ai_base || state.ai_base !== target.host)
    throw Error("The host path changed; refresh and retry.");
  if (typeof core.planPresetRestore !== "function")
    throw Error("The host still runs the old plugin; quit DSH completely and open it again.");
  const plan = await core.planPresetRestore(state);
  let restoredDefault = false;
  const commit = (changes, restored = false) => {
    restoredDefault = restored;
    return commitPresetRestore({...plan, writes:[...plan.writes, ...changes]}, save);
  };
  const home = runtimeHome(ctx);
  if (state.dsh_home && home && path.relative(state.dsh_home, home) &&
      path.relative(diskFs().realpathSync(state.dsh_home), diskFs().realpathSync(home)))
    throw Error("The current instance does not match the host DSH_HOME; the allowlist was not saved.");
  const result = target.surface === "desktop" && !runtimeOnly(cfg)
    ? await restorePresetDefault(home, {profile:activeProfileDir(ctx), config:cfg}, commit)
    : await commit([]);
  if (plan.writes.length || restoredDefault) restartSet().add(target.host);
  return {
    ...result,
    transition: {
      restored: plan.writes.length,
      shell: shellStatus(state),
      restart_required: presetRestartRequired(target.host),
      surface: target.surface,
    },
  };
}
