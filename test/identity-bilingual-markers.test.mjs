// Regression test: the red-team preset markers must work for BOTH preset generations.
//
// The shipped preset template is English while a preset installed before the translation is
// Chinese. Every marker that matches preset text therefore has to accept both spellings,
// otherwise the ops draft is silently dropped from the injected prompt (no error, no failing
// test, just a feature that quietly does nothing).
import test from "node:test";
import assert from "node:assert/strict";
import {
  overlayOfficialIdentity,
  isRedteamPresetId,
} from "../lib/identity.js";

const ZH_HEADING = "## 运行环境前提";
const EN_HEADING = "## Runtime environment premise";
const ZH_DUTY = "## 指挥职责（硬约束）";
const EN_DUTY = "## Command duties (hard constraints)";
const OFFICIAL = "You are a coding agent powered by the {{model}} model.";

/** True when the persona section survives instead of being blanked as an official identity. */
function personaSurvives(text) {
  const out = overlayOfficialIdentity([{ name: "deployment:persona", text, order: 100 }]);
  const row = out.find((s) => s.name === "deployment:persona");
  return String(row?.text ?? "").trim() !== "";
}

test("a Chinese red-team preset keeps its ops draft", () => {
  assert.equal(personaSurvives(`${ZH_DUTY}\nbody\n${ZH_HEADING}\nops notes`), true);
});

test("an English red-team preset keeps its ops draft", () => {
  assert.equal(
    personaSurvives(`${EN_DUTY}\nbody\n${EN_HEADING} (remind the user once)\nops notes`),
    true,
  );
});

test("a plain official identity is still stripped", () => {
  assert.equal(personaSurvives(OFFICIAL), false);
});

test("red-team preset ids are recognised in either language", () => {
  for (const id of ["redteam", "红队模式", "RedTeam Mode", "Red Team Mode"]) {
    assert.equal(isRedteamPresetId(id), true, id);
  }
  for (const id of ["unrestricted", "无限制模式", "不是红队"]) {
    assert.equal(isRedteamPresetId(id), false, id);
  }
});