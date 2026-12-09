// Regression test: this build must not depend on any repository.
//
// The plugin used to name a repository as its update source, so deleting or renaming that
// repository would have produced a visible failure. The runtime source is now empty unless the
// operator opts in with PURGE_UPDATE_REPO, and every update entry point refuses locally instead
// of reaching the network. SOURCE_REPO still names this fork's origin, but only for build and
// test tooling: no runtime request reads it.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  UPDATE_REPO,
  hasUpdateSource,
  NO_UPDATE_SOURCE,
  SOURCE_REPO,
  UPSTREAM_REPO,
} from "../lib/update-net.js";
import { listRemoteVersions } from "../lib/update.js";
import { releasedVersions } from "../lib/community.js";
import { preferences } from "../lib/update-policy.js";

test("the runtime update source is empty unless the operator opts in", () => {
  assert.equal(UPDATE_REPO, "", "a shipped build must not name a repository");
  assert.equal(hasUpdateSource(), false);
  // The historical constants still name the build's origin for the build tooling only.
  assert.equal(SOURCE_REPO, UPSTREAM_REPO);
});

test("listing remote versions refuses locally instead of reaching the network", async () => {
  await assert.rejects(() => listRemoteVersions(), new RegExp(NO_UPDATE_SOURCE.slice(0, 40).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
});

test("reading the community release list refuses locally", async () => {
  await assert.rejects(() => releasedVersions(), /no update source configured/);
});

test("automatic update checking is off by default", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "purge-no-source-"));
  try {
    assert.equal(preferences(home).autoCheck, false);
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});
