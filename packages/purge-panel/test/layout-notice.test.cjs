const { test } = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const vm = require("node:vm");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { buildSync } = require("esbuild");
const code = buildSync({
  stdin: {
    contents:
      'export { LayoutNotice, LiangshenNotice } from "./src/components/page.js"; export { en, setTranslate } from "./src/shared/locale.js";',
    resolveDir: path.join(__dirname, ".."),
  },
  bundle: true,
  write: false,
  format: "cjs",
  platform: "browser",
  loader: { ".css": "text" },
  external: ["react", "react-dom"],
  define: { __PANEL_VERSION__: '"test"', __COMMUNITY__: "true" },
}).outputFiles[0].text;
const sandbox = { module: { exports: {} }, require, console };
sandbox.exports = sandbox.module.exports;
vm.runInNewContext(code, sandbox);
const { LayoutNotice, LiangshenNotice, en, setTranslate } =
  sandbox.module.exports;
// Simulate an English DSH host: the bound translator reads the "en" table and
// interpolates {name} placeholders from the call arguments.
setTranslate((key, values) => {
  const raw = Object.hasOwn(en, key) ? en[key] : key;
  if (typeof raw !== "string" || !values) return raw;
  return raw.replace(/\{(\w+)\}/g, (match, name) =>
    Object.hasOwn(values, name) ? String(values[name]) : match,
  );
});
test("layout notice never equates a disk archive or absent archive with loaded code", () => {
  const render = (info) =>
    renderToStaticMarkup(React.createElement(LayoutNotice, { info }));
  const legacy = render({ asar_still_sealed: true });
  assert.match(legacy, /current process source is unknown/);
  assert.doesNotMatch(legacy, /still loads/);
  const unpacked = render({
    asar_still_sealed: false,
    asar_handoff: {
      phase: "complete",
      detail: "Archive preserved. Open DSH manually to load disk patches.",
    },
    host_layout: {
      state: "unpacked_entry",
      process: { matches_target: true },
      note: "The entry point cannot prove that later writes were reloaded.",
      disk: { archive_exists: false },
    },
  });
  // When a package swap is normal the explanation folds into details but its content remains; never claim loaded from an archive.
  assert.match(unpacked, /cannot prove/);
  assert.match(unpacked, /Started from the unpacked directory/);
  assert.doesNotMatch(unpacked, /loaded app\.asar|Open DSH manually/);
  const different = render({
    asar_still_sealed: true,
    host_layout: {
      note: "The current service entry differs from the selected target install.",
      disk: { archive_exists: true },
    },
  });
  assert.match(different, /differs from the selected target install/);
  assert.match(different, /target still contains app\.asar/);
});

test("unknown, different and unreadable layouts never claim handoff completion", () => {
  for (const state of ["unknown_runtime", "different_instance", "unreadable"]) {
    const html = renderToStaticMarkup(
      React.createElement(LayoutNotice, {
        info: {
          asar_still_sealed: false,
          host_layout: {
            state,
            process: { matches_target: state !== "different_instance" },
            disk: { archive_exists: false },
            note: state,
          },
          asar_handoff: {
            phase: "failed",
            detail: "<failure>",
            error: { win32_code: 183 },
          },
        },
      }),
    );
    assert.doesNotMatch(html, /Archive switch complete/);
    assert.match(html, /183/);
    assert.match(html, /&lt;failure&gt;/);
  }
});

test("only a confirmed Web target without desktop evidence or failures gets a neutral notice", () => {
  const web = {
    ok: true,
    surface: "web",
    desktop_exe: "",
    desktop_install: "",
    host_layout: {
      state: "unknown_runtime",
      disk: { surface: "web", archive_exists: null, unpacked_exists: null },
      process: { entry_layout: "unknown", matches_target: null },
    },
    asar_handoff: { phase: "unknown_target" },
  };
  const render = (info) =>
    renderToStaticMarkup(React.createElement(LayoutNotice, { info }));
  const html = render(web);
  assert.match(html, /does not apply to Web hosts/);
  assert.match(html, /unknown_runtime/);
  assert.doesNotMatch(html, /dshpp-warn|Archive switch complete/);
  for (const info of [
    { ...web, surface: "desktop" },
    { ...web, desktop_exe: "host.exe" },
    { ...web, asar_still_sealed: true },
    { ...web, host_layout: { ...web.host_layout, state: "unknown_target" } },
    {
      ...web,
      host_layout: {
        ...web.host_layout,
        disk: { ...web.host_layout.disk, archive_exists: true },
      },
    },
    {
      ...web,
      host_layout: { ...web.host_layout, errors: [{ code: "EACCES" }] },
    },
    { ...web, asar_handoff: { phase: "failed", detail: "access denied" } },
    { ...web, surface: undefined },
  ]) {
    assert.match(render(info), /dshpp-warn/);
    assert.doesNotMatch(render(info), /does not apply to Web hosts/);
  }
});

test("failed archive handoff distinguishes measured startup from unknown entry", () => {
  for (const state of ["archive_entry", "unknown_runtime"]) {
    const result = renderToStaticMarkup(
      React.createElement(LayoutNotice, {
        info: {
          host_layout: {
            state,
            process: { matches_target: state === "archive_entry" },
            disk: { archive_exists: true },
          },
          asar_still_sealed: true,
          asar_handoff: { phase: "failed", detail: "ETIMEDOUT" },
        },
      }),
    );
    assert.match(result, /Switch failed/);
    assert.match(result, /ETIMEDOUT/);
    assert.match(
      result,
      state === "archive_entry"
        ? /DSH started from app\.asar/
        : /Disk writes cannot confirm that changes in app\/ are loaded/,
    );
    assert.doesNotMatch(result, /Archive switch complete/);
  }
});

test("Liangshen drift remains visible alongside a successfully patched copy", () => {
  const render = (liangshen_prompt) =>
    renderToStaticMarkup(
      React.createElement(LiangshenNotice, {
        info: { liangshen_prompt },
      }),
    );
  assert.equal(render({ status: "missing", files: [] }), "");
  const html = render({
    status: "pattern_miss",
    ok: false,
    files: [
      { file: "a/minimal-prompt.mjs", status: "already" },
      {
        file: "b/minimal-prompt.mjs",
        status: "pattern_miss",
        error: "<changed>",
      },
    ],
  });
  assert.match(html, /Filter mismatch/);
  assert.match(html, /b\/minimal-prompt.mjs/);
  assert.match(html, /&lt;changed&gt;/);
  assert.match(html, /Written to disk\. Restart to use it\./);
});
