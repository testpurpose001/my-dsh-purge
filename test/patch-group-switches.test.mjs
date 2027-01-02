// 1.7.18: permission patches and context management moved from per-patch opt-in to two group switches.
//
// Change on this branch: permission / sandbox / approval patches (#6 #7 #8 #9 #10 #13 #14 #15 #16 #35 #51 #59 #60 #62)
// were removed entirely; DSH native danger-full-access + approval policy: never fully covers their effect,
// so no host source rewrite is needed. This file keeps only the context management switch assertions.
// Legacy permissionPatches / askNoBlock in old tuning.json are readable but ignored and cleared from effective config.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ALL_PATCHES, patchEnabled } from "../lib/core.js";
import { TUNING_DEFAULTS, readTuning, writeTuning } from "../lib/tuning.js";
import { removeTreeNoFollowSync } from "../lib/remove-tree.js";

const patch = (id) => ALL_PATCHES.find((p) => p.id === id);

function home() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "purge-gate-"));
  fs.mkdirSync(path.join(root, "dsh-purge"), { recursive: true });
  return { root, close: () => removeTreeNoFollowSync(root) };
}

test("permission patches removed: none of the 14 permission patches is in ALL_PATCHES", () => {
  for (const id of [6, 7, 8, 9, 10, 13, 14, 15, 16, 35, 51, 59, 60, 62]) {
    assert.equal(patch(id), undefined, `#${id} should have been removed`);
  }
  assert.equal(
    ALL_PATCHES.filter((p) => p && p.permissionOverride).length,
    0,
    "no permissionOverride patch may be left",
  );
});

test("default: context management off", () => {
  assert.equal(TUNING_DEFAULTS.contextManagement, false);
  assert.equal(patchEnabled(patch(18), { contextManagement: false }), false);
  assert.equal(patchEnabled(patch(19), { contextManagement: false }), false);
});

test("the context management switch works independently", () => {
  assert.equal(patchEnabled(patch(17), { contextManagement: false }), true);
  assert.equal(patchEnabled(patch(18), { contextManagement: false }), false);
  assert.equal(patchEnabled(patch(18), { contextManagement: true }), true);
  assert.equal(patchEnabled(patch(19), { contextManagement: true }), true);
  // Old callers that still pass permissionPatches do not affect the result.
  assert.equal(patchEnabled(patch(18), { permissionPatches: false, contextManagement: true }), true);
});

test("the old form (an array list) keeps its meaning; the CLI and older tests still work", () => {
  assert.equal(patchEnabled(patch(18), []), false);
  assert.equal(patchEnabled(patch(18), [18]), true);
});

test("readTuning migrates the old extraPatches #18/#19 to contextManagement=true", () => {
  const h = home();
  try {
    fs.writeFileSync(
      path.join(h.root, "dsh-purge", "tuning.json"),
      JSON.stringify({ refusalRetry: true, extraPatches: [19] }),
    );
    const tuning = readTuning(h.root);
    assert.equal(tuning.contextManagement, true);
    assert.deepEqual(tuning.extraPatches, [19], "the list itself is not cleared, so the CLI can still read it");
  } finally {
    h.close();
  }
});

test("legacy permissionPatches / askNoBlock are readable but ignored and cleared from effective config", () => {
  const h = home();
  try {
    fs.writeFileSync(
      path.join(h.root, "dsh-purge", "tuning.json"),
      JSON.stringify({ permissionPatches: false, askNoBlock: false, contextManagement: true }),
    );
    const tuning = readTuning(h.root);
    assert.equal(tuning.contextManagement, true);
    assert.equal(tuning.boost, true);
    assert.equal("permissionPatches" in tuning, false);
    assert.equal("askNoBlock" in tuning, false);
    assert.equal("permissionPatches" in TUNING_DEFAULTS, false);
    assert.equal("askNoBlock" in TUNING_DEFAULTS, false);
    const saved = writeTuning({ contextManagement: false }, h.root);
    assert.equal(saved.contextManagement, false);
    assert.equal("permissionPatches" in saved, false);
  } finally {
    h.close();
  }
});

test("CLI disabling extraPatches #18/#19 and panel disabling contextManagement both really turn them off", () => {
  const h1 = home();
  try {
    writeTuning({ extraPatches: [18, 19] }, h1.root);
    assert.equal(readTuning(h1.root).contextManagement, true);

    const afterCliDisable = writeTuning({ extraPatches: [] }, h1.root);
    assert.equal(afterCliDisable.contextManagement, false);
    assert.deepEqual(afterCliDisable.extraPatches, []);
    assert.equal(patchEnabled(patch(18), afterCliDisable), false);
    assert.equal(patchEnabled(patch(19), afterCliDisable), false);
  } finally {
    h1.close();
  }

  const h2 = home();
  try {
    fs.writeFileSync(
      path.join(h2.root, "dsh-purge", "tuning.json"),
      JSON.stringify({ refusalRetry: true, extraPatches: [18, 19, 99] }),
    );
    const afterUiOff = writeTuning({ contextManagement: false }, h2.root);
    assert.equal(afterUiOff.contextManagement, false);
    assert.deepEqual(afterUiOff.extraPatches, [99], "only #18/#19 are stripped; other opt-in ids are preserved");
    assert.equal(patchEnabled(patch(18), afterUiOff), false);
    assert.equal(patchEnabled(patch(19), afterUiOff), false);
  } finally {
    h2.close();
  }
});
