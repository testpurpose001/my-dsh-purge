/** Look at the system prompt file before restarting: the marker is written, or neither old interception is left in the current text. */
export function hostPromptKeepsInject(text) {
  const body = String(text || "");
  const identityMarked = body.includes("[dsh-purge] identity stripped");
  const injectMarked = body.includes("[dsh-purge] complete prompt keeps waterfall inject")
    || body.includes("[dsh-purge] complete prompt keeps inject");
  // 0.3 builds a presentation after the waterfall. The old ternary is gone
  // even on a pristine installation, so require the actual new marker here.
  if (body.includes("presentation.sections = [completeSection];")) return false;
  if (identityMarked && injectMarked) return true;
  // An empty file, or one that is not this module, must not be treated as already cleansed.
  if (!body.includes("system-prompt/assemble")) return false;
  const identityLeft = body.includes("You are an AI agent powered by DeepSeek Harness.");
  const dropsInject = body.includes("transformed.sections : [completeSection]");
  return !identityLeft && !dropsInject;
}
