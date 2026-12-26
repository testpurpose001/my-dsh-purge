import { pauseState } from "./pause-state.mjs";
// Registers the bundled `unrestricted` agent preset.
//
// The DSH 0.1.7+ mode dropdown only accepts `agentPresets.register()`: dropping a folder into
// `~/.dsh/.agent-presets/` does not make it appear in the dropdown (the red-team preset hit this trap early on too).
// So, like lib/redteam/index.js, this soft-registers once the registry is ready
// and releases it on uninstall.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { readPresetDefinition } from "./redteam/preset-composition.js";
import { UNRESTRICTED_PRESET, bundledPresetDir, userPresetDir, installPreset } from "./presets.js";
import { findDshHome } from "./core.js";
import { profileOwnsPreset, adaptListAgents, ensureToolExecutor, adaptWorkflowRows, withLegacyChildIds, migratePresetDefinition, backupPresetMigration, registerPresetDefinitions } from "./preset-compat.js";

export const name = "dsh-purge-presets";
export const inject = [];

const RETRY_LIMIT = 40;

function presetDir() {
  // If the user edited it, use the copy on disk; otherwise use the packaged template.
  try {
    const user = userPresetDir();
    if (existsSync(join(user, "agent.cordis.yml")) || existsSync(join(user, "preset.yml"))) return user;
  } catch {
    /* fall back to the packaged copy when there is no DSH_HOME */
  }
  return bundledPresetDir(UNRESTRICTED_PRESET);
}

export function apply(ctx) {
  if (pauseState(ctx).paused) return;
  let release;
  let stopped = false;
  let tries = 0;

  const registry = () => {
    try {
      const fromProxy = ctx.agentPresets;
      if (fromProxy && typeof fromProxy.register === "function") return fromProxy;
    } catch {
      /* reading the property before inject throws */
    }
    try {
      const fromGet = ctx.get?.("agentPresets");
      if (fromGet && typeof fromGet.register === "function") return fromGet;
    } catch {
      /* the service is not up yet */
    }
    return null;
  };

  const declare = async () => {
    if (stopped) return;
    const reg = registry();
    if (!reg) {
      if (tries++ < RETRY_LIMIT) setTimeout(declare, 500);
      return;
    }
    try {
      if (profileOwnsPreset(ctx, UNRESTRICTED_PRESET)) {
        ctx.logger?.info?.("dsh-purge-presets: the current profile already declares %s, so the host registers it", UNRESTRICTED_PRESET);
        return;
      }
      try { installPreset({ force: false }); }
      catch (error) { ctx.logger?.warn?.("dsh-purge-presets: %s", error.message); }
      const dir = presetDir();
      const profile = ctx.get?.("profileContext");
      const anchor = profile?.installAnchor;
      const definition = ensureToolExecutor(adaptListAgents(readPresetDefinition(UNRESTRICTED_PRESET, dir), anchor), anchor);
      const current = adaptWorkflowRows(definition, profile, msg => ctx.logger?.warn?.(msg));
      const migrated = migratePresetDefinition(current, { stableChildIds: true });
      const backup = backupPresetMigration({ home: findDshHome(), dir, id: definition.id, policies: migrated.policies });
      release = await registerPresetDefinitions(reg, withLegacyChildIds(migrated, findDshHome()));
      if (stopped) { await release(); release = undefined; return; }
      ctx.logger?.info?.("dsh-purge-presets: registered preset %s", definition.id);
      if (backup) ctx.logger?.info?.("dsh-purge-presets: the subagent policy was migrated; the original configuration is unchanged, backup %s", backup);
    } catch (error) {
      const message = error && error.message ? error.message : String(error);
      ctx.logger?.warn?.("dsh-purge-presets: registration failed %s", message);
      // A duplicate registration / an invalid definition is terminal; retrying only spams the log.
      if (/already|duplicate|invalid/i.test(message)) return;
      if (tries++ < RETRY_LIMIT) setTimeout(declare, 1000);
    }
  };

  declare();

  ctx.effect(() => async () => {
    stopped = true;
    try {
      await release?.();
    } catch {
      /* ignore */
    }
  }, "dsh-purge-presets.registration");
}
