// The armour-breaking plugin has no "reject every public target" gate: that was an upstream 1.1.7x range restriction.
// Two things are pinned here: net-scope no longer exports the installer, and index no longer installs it.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import * as netScope from "../lib/net-scope.js";

test("net-scope no longer ships a request gate", () => {
  assert.equal(netScope.installRegionGate, undefined);
  assert.equal(netScope.isAttackTask, undefined);
  assert.equal(netScope.taskTargetHit, undefined);
});

test("the plugin entry never installs a region gate", () => {
  const src = fs.readFileSync(path.join(import.meta.dirname, "../lib/index.js"), "utf8");
  assert.doesNotMatch(src, /installRegionGate/);
  // The needle is the Chinese ban sentence from the upstream range gate: it is the exact
  // text that must never come back, so it stays in the source language.
  assert.doesNotMatch(src, /严令禁止/);
});

test("allow-list helpers stay exported for the settings card", () => {
  for (const name of ["readAllowText", "writeAllowText", "normalizeAllowText", "ownServerNote"]) {
    assert.equal(typeof netScope[name], "function", `${name} must stay exported`);
  }
});
