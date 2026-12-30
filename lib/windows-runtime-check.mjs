// Read-only check shared by status, manual apply, CLI and upgrade reapply.
import path from "node:path";
import {createHash} from "node:crypto";
import {diskFs} from "./extract-asar.js";
import {assertNoLinkedDescendants} from "./path-boundary.js";
import {desktopResourcesForHost} from "./instance.js";
import {desktopIdentity, desktopVersionConflict, sealedHostEvidence} from "./desktop-identity.js";
import {windowsDesktopPaths, physicalResources} from "./windows-runtime-paths.mjs";
import {windowsRuntimes} from "./windows-runtime-releases.mjs";

const fs = diskFs();
const stat = file => fs.lstatSync(file, {throwIfNoEntry:false});
export const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
export const repairLock = resources => path.join(resources, ".purge-runtime-repair.lock");

export function runtimeVersion(resources) {
  const sealed = sealedHostEvidence(resources);
  if (sealed) {
    if (sealed.cliError) throw Error("could not verify the CLI component in the archive, " + sealed.cliError);
    const conflict = desktopVersionConflict(sealed.desktopVersion, sealed.version, sealed.promptVersion, sealed.cliVersion);
    if (conflict) throw Error(conflict + "; runtime repair stopped");
    if (sealed.version && sealed.version === sealed.promptVersion) return sealed.version;
    throw Error("The host version inside the archive does not agree; the runtime repair stopped");
  }
  const base = path.join(resources,"app/dsh/node_modules/@deepseek-ai");
  const read = name => {
    const file = assertNoLinkedDescendants(resources,path.join(base,name,"package.json"),fs);
    if (name !== "dsh-desktop-host" && !stat(path.dirname(file))) return "";
    const pkg = JSON.parse(fs.readFileSync(file,"utf8"));
    if (pkg.name !== "@deepseek-ai/" + name || typeof pkg.version !== "string" || !pkg.version.trim())
      throw Error("could not verify the desktop component version " + file);
    return pkg.version;
  };
  const version = read("dsh-desktop-host");
  const conflict = desktopVersionConflict(version, read("dsh-agent-loop"), read("dsh-system-prompt"), read("dsh"));
  if (conflict) throw Error(conflict + "; runtime repair stopped");
  return version;
}

// Avoid walking the whole Python environment on every status refresh.
const required = [
  "runtime.json", "dependencies/pnpm/bin/pnpm.mjs", "dependencies/pnpm/dist/pnpm.mjs",
  "dependencies/node/bin/node.exe", "dependencies/python/python.exe", "dependencies/python/python312.dll",
];
export function inspectRuntime(resources, version, home, arch = process.arch) {
  const runtime = path.join(resources, "runtime");
  const primary = path.join(runtime, "primary-runtime");
  const release = arch === "x64" && windowsRuntimes.get(version);
  const problem = (code, file, error, repairable = true) => ({
    code, version, path:file, repairable:!!release && repairable,
    error: error + " (" + file + "). " + (release && repairable
      ? "Repair the runtime on the Purge status page, then apply again."
      : "The original files were kept. Check the directory and the official installer of the same version; do not delete recursively."),
  });
  try {
    assertNoLinkedDescendants(resources, runtime, fs);
    const entry = stat(primary);
    if (entry?.isSymbolicLink()) {
      const target = fs.readlinkSync(primary);
      const expected = home && path.join(home,"dsh-runtimes","dsh-primary-runtime");
      const known = expected && path.isAbsolute(target) && !path.relative(expected,target);
      return {...problem("linked_primary",primary,"the desktop runtime is a directory junction, so an upgrade may affect an external cache",known === true), target};
    }
    if (!entry?.isDirectory()) return problem("missing_primary",primary,"the runtime directory is missing", !entry);
    // Other releases may use different component layouts. Keep their existing
    // pnpm check and do not authorize restoring a neighboring version.
    for (const rel of release ? required : ["dependencies/pnpm/bin/pnpm.mjs"]) {
      const file = assertNoLinkedDescendants(resources,path.join(primary,rel),fs);
      const info = stat(file);
      if (!info?.isFile() || !info.size) return problem("missing_component",file,"a runtime file is missing or incomplete");
      fs.accessSync(file, fs.constants.R_OK);
    }
    if (release) {
      const file = path.join(primary,"runtime.json");
      if (sha256(fs.readFileSync(file)) !== release.metadata)
        return problem("wrong_runtime",file,"the runtime manifest does not match the Windows x64 desktop " + version);
      for (const rel of ["cli/bin/dsh.cmd","bin/node.cmd"]) {
        const file = assertNoLinkedDescendants(resources,path.join(runtime,rel),fs);
        const info = stat(file);
        if (!info?.isFile() || !info.size) return problem("missing_cli",file,"the desktop command entry is missing");
        fs.accessSync(file,fs.constants.R_OK);
      }
    }
    return null;
  } catch (error) {
    return problem("runtime_unreadable",error.path || runtime,"cannot safely read the runtime; " + error.message,false);
  }
}

export function runtimeIssue(state) {
  if (process.platform !== "win32") return null;
  const base = desktopResourcesForHost(state.ai_base);
  const exe = state.desktop_exe;
  let resources = base || (state.surface === "desktop" && exe && path.join(path.dirname(exe),"resources"));
  if (!resources) return null;
  try {
    if (desktopIdentity(resources)?.kind !== "bundled-host") return null;
    resources = exe ? windowsDesktopPaths(resources,exe).resources : physicalResources(resources);
    if (stat(repairLock(resources))) throw Error("a runtime repair is still running; check " + repairLock(resources));
    const version = runtimeVersion(resources);
    if (!windowsRuntimes.has(version) || process.arch !== "x64") {
      // Do not assume the flat layout on unknown or architecture-specific builds.
      if (!stat(path.join(resources,"runtime/primary-runtime"))?.isSymbolicLink()) return null;
    }
    return inspectRuntime(resources,version,state.dsh_home);
  } catch (error) {
    return {code:"runtime_unverified",repairable:false,path:resources,error:"cannot verify the desktop runtime; " + error.message};
  }
}

export function requireRuntime(state) {
  const issue = runtimeIssue(state);
  if (issue) throw Object.assign(Error(issue.error),{runtimeIssue:issue});
}
