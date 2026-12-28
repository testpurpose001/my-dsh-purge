// The loaded module can remain in pnpm's *old* store after a profile upgrade.
// Always inspect the active profile link, including legacy package aliases.
import fs from "node:fs";
import path from "node:path";
import { runtimeHome } from "./runtime-home.mjs";
import { installedVersion, localVersion, pluginRoot, runningVersion } from "./update.js";
import { bundledWebEntry } from "./instance.js?profile=641";

export function activeProfileDir(ctx) {
  try { return ctx?.get?.("profileContext")?.dir; }
  catch { return undefined; } // Older hosts can throw for an unknown service.
}

// All apply paths, including an automatic reapply and restart preparation,
// must reject writes to the enclosing desktop from its bundled Web CLI.
export function hostWriteError(ctx, targetHome) {
  const running = runningVersion();
  try {
    if (bundledWebEntry()) return Error("The current profile is web, so writing to the desktop installation was blocked. Use the matching desktop instance.");
    const home = runtimeHome(ctx);
    if (targetHome && path.relative(home, targetHome) &&
        path.relative(fs.realpathSync(home), fs.realpathSync(targetHome)))
      throw Error("The current instance does not match the host DSH_HOME. Check the launch entry point.");
    const profile = activeProfileDir(ctx);
    // A standalone source checkout may have no managed install at all.
    // Never substitute its version for a missing or damaged registered package.
    const source = !pluginRoot().split(path.sep).includes("node_modules");
    let installed;
    if (source && !profile && !process.env.DSH_PROFILE && !process.env.PURGE_PROFILE_DIR &&
        !fs.statSync(path.join(home, "profiles"), {throwIfNoEntry:false})) {
      installed = localVersion();
    } else {
      try { installed = installedVersion(home, profile); }
      catch (error) {
        if (!source || !error.unregistered) throw error;
        installed = localVersion();
      }
    }
    if (!running || !installed) throw Error("Apply incomplete: plugin version information is missing.");
    if (running === installed) return null;
    return Object.assign(Error(`Apply incomplete: this process is running Purge ${running}, but the current instance has ${installed} installed. Quit DSH completely, reopen it, and then apply.`), { restart_required:true });
  } catch (error) {
    return Error("Apply incomplete: could not verify the plugin version for the current instance. " + error.message, {cause:error});
  }
}
