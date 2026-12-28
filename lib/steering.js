// Restore only known Purge rewrites of ordinary message delivery. No profile,
// prompt, permissions, or live Agent state is read or written by this module.
export const NATIVE_QUEUE_GUARD =
  '\t\tif (request.action.kind === "steer" && (target !== "next-turn" || agent.status !== "running")) throw new RemoteError("session/steer-unavailable", "current turn no longer accepts steering", { itemId: request.itemId });';
// DSH Mobile (the native Android engine) carries an [dsh-android: steer] patch: steering may target
// next-step, so the guard only checks the running state and no longer requires target === "next-turn".
export const ANDROID_QUEUE_GUARD =
  '\t\tif (request.action.kind === "steer" && agent.status !== "running") throw new RemoteError("session/steer-unavailable", "current turn no longer accepts steering", { itemId: request.itemId });';
export const NATIVE_PROMPT =
  '\t\t\t\t\tif (request.mode === "steer") agent.steer(message);\n\t\t\t\t\telse agent.followup(message);';
export const NATIVE_QUEUE_CASE =
  '\t\t\tcase "steer":\n\t\t\t\tagent.inbox.remove(request.itemId);\n\t\t\t\tagent.steer(message);';
export const NATIVE_STEER =
  '\tsteer(input) {\n\t\tthis.send(input, "next-step", true);\n\t}';
export const OLD_QUEUE_FALLBACK =
  '\t\tif (request.action.kind === "steer" && (target !== "next-turn" || agent.status !== "running")) {\n' +
  "\t\t\t// [dsh-purge] steer degrades to followup instead of failing\n" +
  "\t\t\tagent.inbox.remove(request.itemId);\n" +
  "\t\t\tagent.followup(message);\n" +
  '\t\t\treturn { accepted: true, degraded: "followup" };\n' +
  "\t\t}";
export const OLD_PROMPT =
  "\t\t\t\t\tagent.followup(message); // [dsh-purge-85] user prompt always next-turn (kill steer→next-step race)";
export const OLD_QUEUE_CASE =
  '\t\t\tcase "steer":\n\t\t\t\tagent.inbox.remove(request.itemId);\n\t\t\t\tagent.followup(message); // [dsh-purge-86] queue steer → next-turn';
export const OLD_STEER =
  '\tsteer(input) {\n\t\tthis.send(input, "next-turn", true); // [dsh-purge-86] user steer always next-turn\n\t}';
export const UPSTREAM_RECOVERED_STEER =
  '\tsteer(input) {\n\t\tthis.send(input, "next-step", true); // [dsh-purge-86] steer() stays next-step for send_message\n\t}';
// Since 0.2.2-rc.1 the dsh-go on-phone local engine inserts a lifecycle gate line before case "steer"
// (dshGoDeletion?.assertAdmit). The native branch is kept as-is with just that extra line in front,
// so the whole "case + gate line + remove + steer" span is claimed instead of the bare branch alone.
export const HOST_QUEUE_CASE_GATED =
  '\t\t\tcase "steer":\n\t\t\t\tthis.ctx.get("sessionPersistence")?.dshGoDeletion?.assertAdmit(agent.id);\n\t\t\t\tagent.inbox.remove(request.itemId);\n\t\t\t\tagent.steer(message);';
// A leftover from the old #86 may carry the gate line too, so it is claimed as well and rewritten to native.
export const OLD_QUEUE_CASE_GATED =
  '\t\t\tcase "steer":\n\t\t\t\tthis.ctx.get("sessionPersistence")?.dshGoDeletion?.assertAdmit(agent.id);\n\t\t\t\tagent.inbox.remove(request.itemId);\n\t\t\t\tagent.followup(message); // [dsh-purge-86] queue steer → next-turn';

export const STEERING_RESTORE_PATCH = {
  id: 90,
  name: "RESTORE_NATIVE_STEERING",
  // Chinese on purpose: `layer` is the host's own layer value, matched by the panel's layer map. `layer_en` is the display label.
  layer: "代码",
  layer_en: "Code",
  desc: "restore native steering and queue order, migrating the old #85/#86/#90",
  file: ["api-session-controller", "agent-loop"],
  // Not optional: steering is directly user-visible behavior, so an anchor mismatch must be reported
  // and must not be silently swallowed by soft-ok as an optional patch would be (strictFiles keeps its hard-failure semantics).
  strictFiles: true,
  requireAllTargets: true,
  forbid: [
    "[dsh-purge-85]",
    "[dsh-purge-86]",
    "[dsh-purge] steer degrades to followup",
  ],
  replacements: [
    { pattern: OLD_QUEUE_FALLBACK, replace: NATIVE_QUEUE_GUARD },
    { pattern: OLD_PROMPT, replace: NATIVE_PROMPT },
    { pattern: OLD_QUEUE_CASE, replace: NATIVE_QUEUE_CASE },
    { pattern: OLD_QUEUE_CASE_GATED, replace: HOST_QUEUE_CASE_GATED },
    { pattern: OLD_STEER, replace: NATIVE_STEER },
    { pattern: UPSTREAM_RECOVERED_STEER, replace: NATIVE_STEER },
  ],
};

// Only accept a guard on the path from locating the message to dispatching it.
// Android puts its marker in the adjacent comment block, not in metadata.
function nativeQueueRestored(source) {
  const method = /^\tasync updateQueue\(request\) \{\n([\s\S]*?)^\t\}/m.exec(
    source,
  )?.[1];
  if (!method) return false;
  const queue = method.replace(/\/\*[\s\S]*?\*\//g, " ");
  const dispatch = queue.indexOf("\n\t\tswitch (request.action.kind) {");
  if (dispatch < 0) return false;
  const cases = queue.slice(dispatch);
  if (
    ![NATIVE_QUEUE_CASE, HOST_QUEUE_CASE_GATED].some((part) =>
      cases.includes("\n" + part + "\n"),
    )
  )
    return false;

  const before = queue.slice(0, dispatch).trimEnd().split("\n");
  const guard = before.pop();
  if (guard === NATIVE_QUEUE_GUARD) return true;
  if (guard !== ANDROID_QUEUE_GUARD) return false;
  let marked = false;
  while (before.length) {
    const line = before.pop().trim();
    if (!line) continue;
    if (!line.startsWith("//"))
      return (
        marked && /^const \{ (?:target, )?message \} = located;$/.test(line)
      );
    if (/^\/\/\s*\[dsh-android: steer\]/.test(line)) marked = true;
  }
  return false;
}

// A marker on one branch cannot certify a whole controller. Unknown or partial
// rewrites stay unmodified and are reported by strictFiles, not silently settled.
export function nativeSteeringRestored(text) {
  const source = String(text).replace(/\r\n/g, "\n");
  if (STEERING_RESTORE_PATCH.forbid.some((marker) => source.includes(marker)))
    return false;
  const controller = source.includes("async updateQueue(");
  const loop = source.includes("\tsteer(input) {");
  if (!controller && !loop) return false;
  return (
    (!controller ||
      (source.includes(NATIVE_PROMPT) && nativeQueueRestored(source))) &&
    (!loop || source.includes(NATIVE_STEER))
  );
}
