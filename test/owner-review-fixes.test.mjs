// Covers the three code problems in the PR #102 owner 2026-11-01 "Changes requested":
//   1. NEXT qualification was missing from the decision chain (compatibility only looked at the inner version → qualified:true)
//   2. a preferred app missing components was masked by the app.asar.unpacked bypass
//   3. the catch-all in usableAiBase degraded EACCES/EIO to "invalid directory"
//
// Cross-platform note: on macOS os.tmpdir() gives /var/... while realpath gives /private/var/...,
// so every path comparison goes through realpath first; otherwise the fixture itself fails spuriously on the Mac CI.
//
// Run: node --test test/owner-review-fixes.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";

const PLUGIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const inst = await import(pathToFileURL(PLUGIN + "/lib/instance.js").href);
const { compatibility } = await import(pathToFileURL(PLUGIN + "/lib/community.js").href);

const TMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "purge-owner-")));
/** Cross-platform path comparison: send both sides through realpath to erase /var ↔ /private/var.
 *  The expected path may legitimately not exist (exactly the case under test), so fall back to resolve when realpath fails. */
const realOr = (p) => {
  try {
    return fs.realpathSync.native(p);
  } catch {
    return path.resolve(p);
  }
};
const same = (a, b) => realOr(a) === realOr(b);
const norm = (p) => String(p).split(path.sep).join("/");

function write(file, text = "") {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  return file;
}
function buildAsar(target, entries) {
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const files = {};
  const blobs = [];
  let offset = 0;
  const insert = (rel, info) => {
    const parts = rel.split("/");
    let node = { files };
    for (let i = 0; i < parts.length - 1; i++) {
      node.files[parts[i]] ??= { files: {} };
      node = node.files[parts[i]];
    }
    node.files[parts.at(-1)] = info;
  };
  for (const [rel, text] of Object.entries(entries)) {
    const buf = Buffer.from(text, "utf8");
    insert(rel, { size: buf.length, offset });
    blobs.push(buf);
    offset += buf.length;
  }
  const json = Buffer.from(JSON.stringify({ files }), "utf8");
  const headerSize = json.length + 10;
  const pre = Buffer.alloc(16);
  pre.writeUInt32LE(4, 0);
  pre.writeUInt32LE(headerSize, 4);
  pre.writeUInt32LE(json.length + 6, 8);
  pre.writeUInt32LE(json.length, 12);
  fs.writeFileSync(
    target,
    Buffer.concat([pre, json, Buffer.alloc(8 + headerSize - 16 - json.length), ...blobs]),
  );
}

/** Install a host package: write package.json for several components under @deepseek-ai */
function seedHost(base, { version = "0.2.1-rc.2", withLib = true } = {}) {
  for (const pkg of ["dsh-agent-instructions", "dsh-agent-loop", "dsh-system-prompt"]) {
    write(path.join(base, pkg, "package.json"), JSON.stringify({ name: pkg, version }));
  }
  if (withLib) write(path.join(base, "dsh-agent-instructions", "lib", "index.js"), "// host");
  return base;
}

/** NEXT desktop layout: resources/app.asar carrying NEXT package evidence */
function makeResources(root, { identity = "next" } = {}) {
  const resources = path.join(root, "resources");
  buildAsar(path.join(resources, "app.asar"), {
    "package.json": JSON.stringify({
      name: identity === "next" ? "dsh-desktop-next" : "@deepseek-ai/dsh-desktop-host",
      version: "2.0.21-next",
      main: "lib/main.js",
    }),
    "lib/main.js": "// main",
  });
  return resources;
}

/* ---------------- 1. Qualification: kernel layer vs family layer ---------------- */

test("NEXT + rc.2: the kernel is verified again, but the whole machine is not qualified", () => {
  const resources = makeResources(path.join(TMP, "c-next"));
  const base = seedHost(path.join(resources, "app", "node_modules", "@deepseek-ai"));

  const compat = compatibility(base);
  assert.equal(compat.host_family, "next");
  assert.equal(compat.kernel.qualified, true, "rc.2 is on the kernel list, so the kernel layer must be true");
  assert.equal(compat.family_qualified, false, "the NEXT family as a whole is unverified");
  assert.equal(compat.qualified, false, "both layers must pass before qualified is reported");
  assert.equal(compat.level, "kernel-verified", "it must not report qualified, nor a blanket unverified");
  // Upstream 1.8.25 shortened the diagnostic: the kernel passed regression
  // tests, while installation and archive replacement for NEXT stay unverified.
  assert.match(compat.message, /core passed regression tests/);
  assert.match(compat.message, /for next remain unverified/);
});

test("official bundled-host + rc.2: still qualified (the regression does not affect it)", () => {
  const resources = makeResources(path.join(TMP, "c-official"), { identity: "official" });
  const base = seedHost(path.join(resources, "app", "node_modules", "@deepseek-ai"));

  const compat = compatibility(base);
  assert.equal(compat.family_qualified, true);
  assert.equal(compat.kernel.qualified, true);
  assert.equal(compat.qualified, true);
  assert.equal(compat.level, "qualified");
});

test("official bundled-host + 0.2.2-rc.2: qualified once it is in the verified list", () => {
  const resources = makeResources(path.join(TMP, "c-official-022rc2"), { identity: "official" });
  const base = seedHost(path.join(resources, "app", "node_modules", "@deepseek-ai"), { version: "0.2.2-rc.2" });
  const compat = compatibility(base);
  assert.equal(compat.kernel.qualified, true, "0.2.2-rc.2 must be on the verified list");
  assert.equal(compat.family_qualified, true);
  assert.equal(compat.qualified, true);
  assert.equal(compat.level, "qualified");
});

test("non-desktop path (npm global install): the family layer does not block, judged by the kernel", () => {
  const base = seedHost(path.join(TMP, "c-npm", "node_modules", "@deepseek-ai"));
  const compat = compatibility(base);
  assert.equal(compat.host_family, "unknown");
  assert.equal(compat.kernel.qualified, true);
  assert.equal(compat.qualified, true);
});

test("NEXT + a version not in the list: neither layer qualifies", () => {
  const resources = makeResources(path.join(TMP, "c-next-old"));
  const base = seedHost(path.join(resources, "app", "node_modules", "@deepseek-ai"), { version: "0.2.0" });
  const compat = compatibility(base);
  assert.equal(compat.kernel.qualified, false);
  assert.equal(compat.qualified, false);
  assert.equal(compat.level, "unverified");
});

/* ---------------- 2. A preferred app's missing-component diagnosis is not masked by the bypass ---------------- */

test("app exists but the whole @deepseek-ai is missing: returns the app's expected path and does not take the unpacked copy", () => {
  const resources = makeResources(path.join(TMP, "s-scope-missing"));
  // The preferred app directory exists but has no @deepseek-ai
  fs.mkdirSync(path.join(resources, "app"), { recursive: true });
  // The bypass holds a usable copy (the owner's reproduction scenario)
  seedHost(path.join(resources, "app.asar.unpacked", "node_modules", "@deepseek-ai"));

  const host = inst.diagnosticHost({
    env: {},
    reader: fs,
    diskReader: fs,
    resourcesPath: resources,
    electron: "44.7.0",
    argv: [],
  });
  assert.equal(
    same(host, path.join(resources, "app", "node_modules", "@deepseek-ai")),
    true,
    "it must stop on the expected path of the preferred app",
  );
  assert.ok(!norm(host).includes("app.asar.unpacked"), "it must not fall back to the side directory");
});

test("the app's @deepseek-ai exists but lib is missing: stick with this one and do not switch to unpacked", () => {
  const resources = makeResources(path.join(TMP, "s-partial"));
  seedHost(path.join(resources, "app", "node_modules", "@deepseek-ai"), { withLib: false });
  seedHost(path.join(resources, "app.asar.unpacked", "node_modules", "@deepseek-ai"));

  const host = inst.diagnosticHost({
    env: {},
    reader: fs,
    diskReader: fs,
    resourcesPath: resources,
    electron: "44.7.0",
    argv: [],
  });
  assert.equal(same(host, path.join(resources, "app", "node_modules", "@deepseek-ai")), true);
  assert.ok(!norm(host).includes("app.asar.unpacked"));

  const compat = compatibility(host);
  assert.equal(compat.layout_found, false, "a missing lib must be reported as a missing layout");
  assert.equal(compat.level, "no-host");
});

test("a complete app returns the physical app as usual", () => {
  const resources = makeResources(path.join(TMP, "s-full"));
  const base = seedHost(path.join(resources, "app", "node_modules", "@deepseek-ai"));
  const host = inst.diagnosticHost({
    env: {},
    reader: fs,
    diskReader: fs,
    resourcesPath: resources,
    electron: "44.7.0",
    argv: [],
  });
  assert.equal(same(host, base), true);
});

/* ---------------- 3. Read errors keep their reason ---------------- */

test("probeAiBase: EACCES stays unreadable with its error code and does not degrade to missing", () => {
  const fake = {
    statSync() {
      const error = new Error("EAccess denied");
      error.code = "EACCES";
      throw error;
    },
  };
  const probe = inst.probeAiBase("/some/host", fake);
  assert.equal(probe.usable, false);
  assert.equal(probe.reason, "unreadable");
  assert.equal(probe.code, "EACCES");
  assert.match(probe.error, /denied/);
});

test("probeAiBase: only ENOENT is missing", () => {
  const fake = {
    statSync() {
      const error = new Error("no such file");
      error.code = "ENOENT";
      throw error;
    },
  };
  const probe = inst.probeAiBase("/some/host", fake);
  assert.equal(probe.reason, "missing");
  assert.equal(probe.code, "ENOENT");
});

test("resolveInstance: an unreadable DSH_BASE reports a specific error rather than the generic not-a-valid-plugin-root text", () => {
  const base = seedHost(path.join(TMP, "r-eacces"));
  const real = fs;
  const reader = {
    ...real,
    statSync(target, ...rest) {
      if (String(target).includes("dsh-agent-instructions")) {
        const error = new Error("EIO while reading");
        error.code = "EIO";
        throw error;
      }
      return real.statSync(target, ...rest);
    },
  };
  const resolved = inst.resolveInstance({ env: { DSH_BASE: base }, reader, argv: [] });
  assert.equal(resolved.resolved, false);
  assert.equal(resolved.probe.reason, "unreadable");
  assert.equal(resolved.probe.code, "EIO");
  assert.match(resolved.reason, /could not be read/);
  assert.match(resolved.reason, /EIO/);
});

/* ---------------- 4. Write-failure injection (cross-platform, no chmod dependency) ---------------- */

test("the write-failure case does not depend on chmod: swap the target for a directory and the status must not be applied", async () => {
  const core = await import(pathToFileURL(PLUGIN + "/lib/core.js").href);
  const home = path.join(TMP, "w-home");
  write(path.join(home, "profiles", "desktop", "package.json"), JSON.stringify({ name: "dsh-profile-desktop" }));
  const savedHome = process.env.DSH_HOME;
  const savedBase = process.env.DSH_BASE;
  process.env.DSH_HOME = home;
  try {
    const aiBase = seedHost(path.join(TMP, "w-host", "node_modules", "@deepseek-ai"));
    const patch = core.ALL_PATCHES.find((p) => p.id === 1);
    const target = path.join(aiBase, "dsh-agent-instructions", "lib", "index.js");
    const original = patch.replacements[0].pattern + ";";
    write(target, original);
    // Injected failure: a file target cannot be written to as a directory; swapping in a same-named directory creates a write failure cross-platform
    fs.rmSync(target);
    fs.mkdirSync(target);
    process.env.DSH_BASE = aiBase;

    let status = null;
    try {
      const run = await core.applyPatchesAllHosts([patch], {});
      status = run.report[0].status;
    } catch (error) {
      status = "throw:" + (error.code || error.message);
    }
    assert.notEqual(status, "applied", "a failed write must not be reported as applied");
    assert.equal(fs.statSync(target).isDirectory(), true, "on failure the target keeps its original shape");
  } finally {
    if (savedHome === undefined) delete process.env.DSH_HOME; else process.env.DSH_HOME = savedHome;
    if (savedBase === undefined) delete process.env.DSH_BASE; else process.env.DSH_BASE = savedBase;
  }
});
