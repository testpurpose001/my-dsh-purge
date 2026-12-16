// DSH exposes the live agent registry on the current host. A long-running tool
// can leave session files untouched for minutes. Never infer idleness from disk.
export function webRestartDeferral(ctx) {
  const unavailable = {
    ok: false, restarting: false, deferred: true, reason: "turn-status-unavailable",
    error: "Cannot confirm that the current DSH Web session is idle, so the restart was cancelled. Restart manually once the task is done.",
  };
  try {
    const registry = typeof ctx?.get === "function" ? ctx.get("agents") : ctx?.agents;
    const agents = registry?.list?.();
    if (!Array.isArray(agents)) {
      // Unsupported async implementations must not leave unhandled rejections.
      if (typeof agents?.then === "function") Promise.resolve(agents).catch(() => {});
      return unavailable;
    }
    for (const agent of agents) {
      const status = agent?.status;
      if (status === "running") {
        return {
          ok: false, restarting: false, deferred: true, reason: "turn-in-flight",
          error: "A DSH Web session is still running a task, so the restart was cancelled. Click restart again after the task finishes.",
        };
      }
      if (status !== "idle") return unavailable;
    }
    return null;
  } catch {
    return unavailable;
  }
}
