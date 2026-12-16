// 1.7.18: permission patches and context management moved from per-patch opt-in to two group switches.
//
// Change on this branch: the permission / sandbox / approval patches (#6 #7 #8 #9 #10 #13 #14 #15 #16 #35 #51 #59 #60 #62)
// were removed entirely — their effect is fully achieved by DSH's native danger-full-access + approval policy: never,
// with no need to rewrite host source. So this file keeps only the **context management** switch assertions;
// the `permissionPatches` field still exists in tuning as a compatibility field but no longer affects any patch.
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

test("the context management switch works independently of permissionPatches", () => {
  const permOff = { permissionPatches: false, contextManagement: false };
  assert.equal(patchEnabled(patch(17), permOff), true, "a non-permission patch is not affected by the permission switch");
  assert.equal(patchEnabled(patch(18), permOff), false);

  const permOnCtxOff = { permissionPatches: true, contextManagement: false };
  assert.equal(patchEnabled(patch(18), permOnCtxOff), false);

  const both = { permissionPatches: true, contextManagement: true };
  assert.equal(patchEnabled(patch(18), both), true);
  assert.equal(patchEnabled(patch(19), both), true);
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

test("permissionPatches is readable and writable as a compatibility field but no longer affects patch verdicts", () => {
  const h = home();
  try {
    writeTuning({ permissionPatches: false, contextManagement: true }, h.root);
    const tuning = readTuning(h.root);
    assert.equal(tuning.permissionPatches, false);
    assert.equal(tuning.contextManagement, true);
    assert.equal(tuning.boost, true);

    writeTuning({ permissionPatches: true }, h.root);
    const back = readTuning(h.root);
    assert.equal(back.permissionPatches, true);
    assert.equal(back.contextManagement, true, "a field that was not submitted keeps its original value");
  } finally {
    h.close();
  }
});
