// Runtime probe: prove that the prompt path actually reaches the model.
//
// A patched file and a registered section only prove "the host side is ready"; what must really be verified is
// "the model received it". The method: write a one-shot nonce and attach a short
// "echo this nonce verbatim when you see it" instruction at the end of the system prompt. The model echoing it = the chain really works.
import fs from "node:fs";
import path from "node:path";
import { createHash, randomBytes } from "node:crypto";
import { findDshHome } from "./core.js";

export const PROBE_SECTION = "dsh-purge:probe";
export const PROBE_TTL_MS = 30 * 60 * 1000;

function probePath(dshHome) {
  const home = dshHome || findDshHome();
  if (!home) return "";
  return path.join(home, "dsh-purge", "probe.json");
}

function echoPath(dshHome, nonce) {
  const home = dshHome || findDshHome();
  if (!home) return "";
  const key = createHash("sha256").update(String(nonce)).digest("hex").slice(0, 24);
  return path.join(home, "dsh-purge", `probe-echo-${key}.json`);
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
    const result = {
      nonce: data.nonce,
      at,
      ...(typeof data.echoed_at === "string" && data.echoed_at ? { echoed_at: data.echoed_at } : {}),
      ...(Number.isInteger(data.echo_pid) && data.echo_pid > 0 ? { echo_pid: data.echo_pid } : {}),
    };
    if (!result.echoed_at) {
      try {
        const echo = JSON.parse(fs.readFileSync(echoPath(dshHome, data.nonce), "utf8"));
        if (echo?.nonce === data.nonce && typeof echo.echoed_at === "string" && echo.echoed_at) {
          result.echoed_at = echo.echoed_at;
          if (Number.isInteger(echo.echo_pid) && echo.echo_pid > 0) result.echo_pid = echo.echo_pid;
        }
      } catch {
        /* no echo record yet */
      }
    }
    return result;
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
  // A new probe never reuses an old echo file that a random collision may have left behind.
  fs.rmSync(echoPath(dshHome, nonce), { force: true });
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

/** Record only the fact that the active nonce was echoed by assistant text. */
export function recordProbeEcho(nonce, dshHome) {
  const probe = readProbe(dshHome);
  if (!probe || probe.nonce !== nonce) return false;
  const file = echoPath(dshHome, nonce);
  if (!file) return false;
  const echoed_at = new Date().toISOString();
  let tmp = "";
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    tmp = `${file}.${process.pid}.${randomBytes(4).toString("hex")}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify({
      nonce: probe.nonce,
      at: probe.at,
      echoed_at,
      echo_pid: process.pid,
      echo_process_started_at: new Date(Math.round(Date.now() - process.uptime() * 1000)).toISOString(),
    }, null, 2), { mode: 0o600, flag: "wx" });
    // One file per nonce, then an atomic rename, so an old stream cannot overwrite a new probe's echo.
    fs.renameSync(tmp, file);
    return true;
  } catch {
    try { if (tmp) fs.rmSync(tmp, { force: true }); } catch { /* ignore */ }
    return false;
  }
}

/**
 * Pass every chunk through unchanged. Only scan assistant text for the exact
 * active probe token; never inspect/store reasoning, tool arguments or other text.
 */
export async function* observeProbeStream(factory, dshHome) {
  const probe = readProbe(dshHome);
  if (!probe) {
    yield* factory();
    return;
  }
  const needle = `[${probe.nonce}]`;
  let tail = "";
  let recorded = false;
  for await (const chunk of factory()) {
    if (!recorded && chunk?.type === "text-delta") {
      const text = String(chunk.text || "");
      if (text) {
        tail = (tail + text).slice(-(needle.length + 32));
        // Record before passing the block through, so a consumer that stops right after this block is not missed.
        if (tail.includes(needle) && recordProbeEcho(probe.nonce, dshHome)) recorded = true;
      }
    }
    yield chunk;
  }
}
