// Fine-grained injection switches: verifying "default behaviour is unchanged" is a hard constraint.
//
// This PR adds exactly two capabilities, and when unconfigured both must leave the verdict word-for-word identical to 1.7.20:
//   1. excludeSessions — exclude exact session ids
//   2. layers          — disable by layer (main / boost / protocol)
//
// So the core assertion in this file is "default equivalence": for the same (config, context),
// as long as excludeSessions / layers are absent, the new implementation's allowed value must equal the old one's.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  injectionPolicy,
  excludedSessionIds,
  layerEnabled,
  sessionIdOf,
  modelIncluded,
} from "../lib/preset-injection.js";

/** The original 1.7.20 verdict, kept word for word, as the reference implementation (oracle) for "default behaviour". */
function legacyAllowed(config, preset) {
  const ids = Array.isArray(config?.excludePresets)
    ? config.excludePresets.filter((x) => typeof x === "string").map((x) => x.trim().toLowerCase()).filter(Boolean)
    : [];
  const unknown = ids.length > 0 && !preset;
  const excluded = !!preset && ids.includes(preset);
  return config?.enabled !== false && !excluded && !unknown;
}

/** Build a context whose sessionAgentPreset returns the given value. */
function ctxWithPreset(preset, sessionId) {
  const context = {
    agent: {
      session: {
        id: sessionId || "s1",
        header: {},
        agentPreset: preset,
      },
    },
  };
  return context;
}

const CONFIGS = [
  undefined,
  {},
  { enabled: true },
  { enabled: false },
  { excludePresets: [] },
  { excludePresets: ["unrestricted"] },
  { excludePresets: ["UNRESTRICTED", " minimal "] },
  { enabled: true, excludePresets: ["ptc"] },
  { enabled: false, excludePresets: ["ptc"] },
];

const PRESETS = ["", "standard", "unrestricted", "ptc", "minimal"];

test("default equivalence: with no excludeSessions / layers, allowed is exactly 1.7.20's", () => {
  for (const config of CONFIGS) {
    for (const preset of PRESETS) {
      const ctx = ctxWithPreset(preset);
      const actual = injectionPolicy(config, ctx).allowed;
      const expected = legacyAllowed(config, preset);
      assert.equal(
        actual,
        expected,
        `config=${JSON.stringify(config)} preset=${preset}: ${actual} !== ${expected}`,
      );
    }
  }
});

test("default equivalence: with layers unconfigured, allowed for all three layers (main/boost/protocol) equals the old verdict", () => {
  for (const config of CONFIGS) {
    for (const preset of PRESETS) {
      const ctx = ctxWithPreset(preset);
      const expected = legacyAllowed(config, preset);
      for (const layer of ["main", "boost", "protocol"]) {
        assert.equal(
          injectionPolicy(config, ctx, layer).allowed,
          expected,
          `layer=${layer} config=${JSON.stringify(config)} preset=${preset}`,
        );
      }
    }
  }
});

test("default equivalence: an undefined context does not throw and allowed matches the old verdict", () => {
  for (const config of CONFIGS) {
    for (const layer of ["main", "boost", "protocol"]) {
      let actual;
      assert.doesNotThrow(() => { actual = injectionPolicy(config, undefined, layer).allowed; });
      // no context ⇒ preset is the empty string
      assert.equal(actual, legacyAllowed(config, ""), `layer=${layer} config=${JSON.stringify(config)}`);
    }
  }
});

// ---------------- New capability 1: exclude by session ----------------

test("excludeSessions: no injection on a hit, unchanged behaviour on a miss", () => {
  const config = { enabled: true, excludeSessions: ["s-blocked", " another "] };
  assert.deepEqual(excludedSessionIds(config), ["s-blocked", "another"]);

  assert.equal(injectionPolicy(config, ctxWithPreset("standard", "s-blocked")).allowed, false);
  assert.equal(injectionPolicy(config, ctxWithPreset("standard", "another")).allowed, false);
  // An unlisted session: same as the old behaviour (allowed here)
  assert.equal(
    injectionPolicy(config, ctxWithPreset("standard", "s-other")).allowed,
    legacyAllowed(config, "standard"),
  );
});

test("excludeSessions: the default (field absent) excludes no session", () => {
  assert.deepEqual(excludedSessionIds({}), []);
  assert.deepEqual(excludedSessionIds({ excludeSessions: "not-an-array" }), []);
  assert.deepEqual(excludedSessionIds({ excludeSessions: [123, null, "  ", "ok"] }), ["ok"]);
  assert.equal(injectionPolicy({}, ctxWithPreset("standard", "anything")).allowed, true);
});

test("excludeSessions: when the session id is unavailable nothing is wrongly excluded", () => {
  const config = { enabled: true, excludeSessions: ["s-blocked"] };
  assert.equal(sessionIdOf(undefined), "");
  assert.equal(sessionIdOf({}), "");
  assert.equal(injectionPolicy(config, undefined).allowed, true);
});

// ---------------- New capability 2: disable by layer ----------------

test("layers: when unconfigured every layer is true (default behaviour unchanged)", () => {
  assert.equal(layerEnabled({}, "main"), true);
  assert.equal(layerEnabled({}, "boost"), true);
  assert.equal(layerEnabled({}, "protocol"), true);
  assert.equal(layerEnabled(undefined, "boost"), true);
  assert.equal(layerEnabled({ layers: "oops" }, "boost"), true);
});

test("layers: explicitly disabling one layer affects only that layer", () => {
  const config = { enabled: true, layers: { boost: false } };
  assert.equal(layerEnabled(config, "boost"), false);
  assert.equal(layerEnabled(config, "main"), true, "a layer that was not written stays enabled");
  assert.equal(layerEnabled(config, "protocol"), true);

  const ctx = ctxWithPreset("standard");
  assert.equal(injectionPolicy(config, ctx, "boost").allowed, false);
  assert.equal(injectionPolicy(config, ctx, "main").allowed, true);
  assert.equal(injectionPolicy(config, ctx, "protocol").allowed, true);
});

test("layers: disabling everything equals injecting none of the three layers", () => {
  const config = { enabled: true, layers: { main: false, boost: false, protocol: false } };
  const ctx = ctxWithPreset("standard");
  for (const layer of ["main", "boost", "protocol"]) {
    assert.equal(injectionPolicy(config, ctx, layer).allowed, false, layer);
  }
});

test("layers and excludeSessions take effect together when combined", () => {
  const config = { enabled: true, layers: { boost: false }, excludeSessions: ["s2"] };
  assert.equal(injectionPolicy(config, ctxWithPreset("standard", "s1"), "main").allowed, true);
  assert.equal(injectionPolicy(config, ctxWithPreset("standard", "s1"), "boost").allowed, false);
  assert.equal(injectionPolicy(config, ctxWithPreset("standard", "s2"), "main").allowed, false);
  assert.equal(injectionPolicy(config, ctxWithPreset("standard", "s2"), "boost").allowed, false);
});

test("enabled:false still overrides everything (the master switch keeps its meaning)", () => {
  const config = { enabled: false, layers: { main: true }, excludeSessions: [] };
  const ctx = ctxWithPreset("standard");
  for (const layer of ["main", "boost", "protocol"]) {
    assert.equal(injectionPolicy(config, ctx, layer).allowed, false, layer);
  }
});

// ---------------- New capability 3: model allowlist ----------------

test("modelIncluded: supports * wildcards, is case-insensitive, and an empty list imposes no restriction", () => {
  assert.equal(modelIncluded([], "anything"), true);
  assert.equal(modelIncluded(undefined, "anything"), true);
  const patterns = ["deepseek-v4.1-flash*", "deepseek-v4-pro*"];
  assert.equal(modelIncluded(patterns, "deepseek-v4.1-flash"), true);
  assert.equal(modelIncluded(patterns, "deepseek-v4.1-flash-1017"), true);
  assert.equal(modelIncluded(patterns, "DeepSeek-V4-Pro-0813"), true, "case-insensitive");
  assert.equal(modelIncluded(patterns, "deepseek-v4.1-pro"), false);
  assert.equal(modelIncluded(patterns, "deepseek-v4-flash"), false);
  assert.equal(modelIncluded(patterns, "gpt-6.1-terra"), false);
  assert.equal(modelIncluded(patterns, ""), false);
  assert.equal(modelIncluded(patterns, undefined), false);
  assert.equal(modelIncluded(["ds-4.1*"], "ds-4x1flash"), false, "dots stay literal");
  assert.equal(modelIncluded(["ds-4.1*"], "ds-4.1flash"), true);
  assert.equal(modelIncluded(["*"], "anything"), true);
});

test("includeModels: only allowlisted models are let through; a miss or a missing model keeps the native prompt", () => {
  const includeModels = ["deepseek-v4.1-flash*", "deepseek-v4-pro*"];
  const cfg = { enabled: true, includeModels };
  const withModel = (model) => ({ modelSelection: { provider: "rapiapi", model } });
  for (const model of [
    "deepseek-v4.1-flash",
    "deepseek-v4.1-flash-1017",
    "deepseek-v4-pro",
    "deepseek-v4-pro-0813",
  ]) {
    assert.equal(injectionPolicy(cfg, withModel(model)).allowed, true, model);
  }
  for (const model of ["deepseek-v4-flash", "deepseek-v4.1-pro", "gpt-6.1-terra", "", undefined]) {
    assert.equal(injectionPolicy(cfg, withModel(model)).allowed, false, String(model));
  }
  assert.equal(injectionPolicy(cfg, {}).allowed, false, "missing route is not allowlisted");
  assert.equal(injectionPolicy(cfg, undefined).allowed, false);
  assert.equal(
    injectionPolicy(cfg, { agent: { model: { current() { throw Error("no route"); } } } }).allowed,
    false,
  );
  assert.equal(
    injectionPolicy({ enabled: true, includeModels: [] }, withModel("gpt-6.1-terra")).allowed,
    true,
    "empty allowlist is unrestricted",
  );
});

test("includeModels: reads agent route sources too, and composes with exclusions, layers and the master switch", () => {
  const includeModels = ["deepseek-v4.1-flash*", "deepseek-v4-pro*"];
  const cfg = { enabled: true, includeModels };
  const withModel = (model) => ({ modelSelection: { provider: "rapiapi", model } });
  const current = (route) => ({ agent: { model: { current: () => route } } });
  assert.equal(injectionPolicy(cfg, current({ provider: "rapiapi", model: "deepseek-v4-pro" })).allowed, true);
  assert.equal(injectionPolicy(cfg, current({ provider: "openrapid", model: "gpt-6.1-terra" })).allowed, false);
  assert.equal(
    injectionPolicy(cfg, { agent: { options: { provider: "rapiapi", model: "deepseek-v4.1-flash" } } }).allowed,
    true,
  );
  assert.equal(
    injectionPolicy(cfg, { agent: { options: { provider: "openrapid", model: "gpt-6.1-terra" } } }).allowed,
    false,
  );
  assert.equal(
    injectionPolicy({ ...cfg, excludeModels: ["deepseek-v4.1-flash"] }, withModel("deepseek-v4.1-flash")).allowed,
    false,
  );
  assert.equal(
    injectionPolicy({ ...cfg, excludeProviders: ["rapiapi"] }, withModel("deepseek-v4.1-flash")).allowed,
    false,
  );
  assert.equal(injectionPolicy({ ...cfg, enabled: false }, withModel("deepseek-v4-pro")).allowed, false);
  assert.equal(
    injectionPolicy({ ...cfg, layers: { main: false } }, withModel("deepseek-v4-pro"), "main").allowed,
    false,
  );
  for (const layer of ["main", "boost", "protocol"]) {
    assert.equal(injectionPolicy(cfg, withModel("gpt-6.1-terra"), layer).allowed, false, layer);
  }
});
