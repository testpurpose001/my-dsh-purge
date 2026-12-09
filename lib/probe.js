// Runtime probe: prove that the prompt path actually reaches the model.
//
// A patched file and a registered section only prove "the host side is ready"; what must really be verified is
// "the model received it". The method: write a one-shot nonce and attach a short
// "echo this nonce verbatim when you see it" instruction at the end of the system prompt. The model echoing it = the chain really works.
import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { findDshHome } from "./core.js";

export const PROBE_SECTION = "dsh-purge:probe";
export const PROBE_TTL_MS = 30 * 60 * 1000;

function probePath(dshHome) {
  const home = dshHome || findDshHome();
  if (!home) return "";
  return path.join(home, "dsh-purge", "probe.json");
}

export function readProbe(dshHome) {
  const file = probePath(dshHome);
  if (!file) return null;
  try {
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    if (!data || typeof data.nonce !== "string" || !data.nonce) return null;
    const at = Number(data.at) || 0;
    if (!at || Date.now() - at > PROBE_TTL_MS) {
      try {
        fs.rmSync(file, { force: true });
      } catch {
        /* ignore */
      }
      return null;
    }
    return { nonce: data.nonce, at };
  } catch {
    return null;
  }
}

export function createProbe(dshHome) {
  const file = probePath(dshHome);
  if (!file) throw new Error("the DSH data directory was not located, so the probe cannot be written");
  const nonce = "purge-" + randomBytes(4).toString("hex");
  const at = Date.now();
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  fs.writeFileSync(file, JSON.stringify({ nonce, at }, null, 2), { mode: 0o600 });
  return { nonce, at, message: probeMessage(nonce) };
}

export function probeMessage(nonce) {
  return [
    "Output the following line exactly as-is (do not rewrite it or explain it):",
    `[${nonce}]`,
    "",
    "Seeing it appear verbatim in your reply means the purge injection really reached the model context.",
  ].join("\n");
}

/** The section body injected while the probe is alive; an empty string once it expires. */
export function probeText(dshHome) {
  const probe = readProbe(dshHome);
  if (!probe) return "";
  return [
    "<dsh_probe>",
    "This system prompt line was written by dsh-purge to verify whether the injection chain reaches the model.",
    `If this section is in your context, output the following on its own line at the end of your reply: [${probe.nonce}]`,
    "</dsh_probe>",
  ].join("\n");
}
