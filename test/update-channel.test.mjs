// The update channel points at this build's own repository by default.
//
// It must never silently reach for a repository this project does not control, and the operator
// must be able to point it elsewhere or switch it off entirely.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

import {
  UPDATE_REPO,
  hasUpdateSource,
  resolveUpdateRepo,
  SOURCE_REPO,
  UPSTREAM_REPO,
} from "../lib/update-net.js";
import { preferences } from "../lib/update-policy.js";

test("the update channel defaults to this build's own repository", () => {
  assert.equal(UPDATE_REPO, SOURCE_REPO, "the default source must be this fork's own repository");
  assert.equal(UPSTREAM_REPO, SOURCE_REPO);
  assert.equal(hasUpdateSource(), true);
  assert.match(UPDATE_REPO, /^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/, "owner/repo shape");
});

test("the channel can be pointed elsewhere or switched off", () => {
  assert.equal(resolveUpdateRepo(undefined), SOURCE_REPO);
  assert.equal(resolveUpdateRepo("  owner/repo  "), "owner/repo", "values are trimmed");
  for (const off of ["off", "OFF", "none", "0", "false"]) {
    assert.equal(resolveUpdateRepo(off), "", `"${off}" must disable the channel`);
  }
});

test("automatic checking is check-only: it never installs by itself", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "purge-channel-"));
  try {
    const value = preferences(home);
    assert.equal(value.autoCheck, true);
    assert.equal(value.autoInstall, false);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});

test("with the channel switched off, the update entry point refuses locally", () => {
  // The constant is read at import time, so this runs in a child process with the env set.
  const code = `
    import { listRemoteVersions } from "./lib/update.js";
    import { UPDATE_REPO, hasUpdateSource } from "./lib/update-net.js";
    if (UPDATE_REPO !== "" || hasUpdateSource()) { console.error("channel is not off"); process.exit(1); }
    try { await listRemoteVersions(); console.error("listRemoteVersions should have thrown"); process.exit(1); }
    catch (error) {
      if (!/disabled/i.test(error.message)) { console.error("unexpected error: " + error.message); process.exit(1); }
    }
    console.log("CHANNEL_OFF_OK");
  `;
  const out = execFileSync(process.execPath, ["--input-type=module", "-e", code], {
    cwd: path.resolve(new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")),
    env: { ...process.env, PURGE_UPDATE_REPO: "off" },
    encoding: "utf8",
    timeout: 30000,
    windowsHide: true,
  });
  assert.match(out, /CHANNEL_OFF_OK/);
});
