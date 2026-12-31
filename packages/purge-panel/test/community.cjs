process.env.PANEL_CLIENT = require("path").join(
  __dirname,
  "../../..",
  "client.js",
);
const fs = require("fs"),
  vm = require("vm"),
  assert = require("assert");
const React = require("react"),
  { create, act } = require("react-test-renderer");
const calls = [],
  writes = [],
  seats = [],
  definitions = [];
const headStyles = [],
  lifecycle = [];
const doc = {
  head: {
    append(node) {
      headStyles.push(node);
    },
  },
  createElement(tag) {
    assert.equal(tag, "style");
    return {
      setAttribute() {},
      textContent: "",
      remove() {
        const index = headStyles.indexOf(this);
        if (index >= 0) headStyles.splice(index, 1);
      },
    };
  },
};
let plugin,
  dict = {};
const responses = {
  "/dsh-purge/status": {
    ok: true,
    draft_namespace: "A",
    paused: false,
    surface: "desktop",
    ai_base: "/fixture",
    patches_total: 68,
    patches_applied: 66,
    patches_skipped: 2,
    patches_pending: 0,
    patch_status: {},
    patches: [],
    plugin_version: "1.1.71",
    has_backup: true,
    compatibility: {
      host_version: "0.2.1-rc.1",
      level: "qualified",
      message: "qualified fixture",
    },
  },
  "/dsh-purge/update": { versions: [], channel: "stable" },
  "/dsh-purge/override": {
    ok: true,
    content: "Existing test prompt",
    defaultContent: "Default test prompt",
  },
  "/dsh-purge/own-servers": { ok: true, content: "example.test" },
  "/dsh-purge/hooks-deny": { ok: true, hooksDenyBypass: false },
  "/dsh-purge/drill-grant": { ok: true, granted: false },
  "/dsh-purge/boost": {
    ok: true,
    enabled: true,
    refusalRetry: false,
    reasoningStop: true,
    neutralizeHostIdentity: false,
    offDefault: false,
  },
  "/dsh-purge/selfcheck": {
    ok: true,
    host: "/fixture",
    host_version: "0.2.1-rc.1",
    qualified: true,
    level: "qualified",
    patch: { applied: 74, total: 82 },
    layers: [
      {
        title: "Sandbox confine pass-through",
        kind: "host",
        ids: [15],
        ok: true,
        applied: 1,
        required: 1,
        total: 1,
      },
      {
        title: "Filesystem fence disabled",
        kind: "host",
        ids: [16],
        ok: false,
        applied: 0,
        required: 1,
        total: 1,
      },
    ],
    summary: {
      host: { ok: false, passed: 1, total: 2 },
      runtime: { ok: true, passed: 1, total: 1 },
      config: { ok: true, passed: 1, total: 1 },
      layout: { ok: true, passed: 1, total: 1 },
    },
    hints: [],
  },
};
const storage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
};
const win = {
  location: { origin: "http://test", href: "http://test" },
  localStorage: storage,
  sessionStorage: storage,
  setTimeout,
  clearTimeout,
  addEventListener() {},
  removeEventListener() {},
  __ModuleLoader__: {
    load: ({ factory }) => {
      plugin = factory((n) => (n === "react" ? React : require(n)));
    },
  },
};
const sandbox = {
  window: win,
  document: doc,
  localStorage: storage,
  console,
  AbortController,
  URL,
  setTimeout,
  clearTimeout,
  setInterval,
  clearInterval,
  fetch: async (url, init = {}) => {
    const path = new URL(url, "http://test").pathname;
    calls.push(path);
    if (init.method === "POST")
      writes.push({ path, body: JSON.parse(init.body) });
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify(responses[path] || { ok: true }),
      json: async () => responses[path] || { ok: true },
    };
  },
};
vm.runInNewContext(
  fs.readFileSync(
    process.env.PANEL_CLIENT || "../dsh-purge-ui/client.js",
    "utf8",
  ),
  sandbox,
);
const ctx = {
  locale: {
    register: (_, v) => {
      // The fork ships English labels; an English DSH host binds the en dictionary.
      dict = v.en || v.zh;
      return () => {};
    },
    bind: () => (k, args) => {
      const raw = Object.hasOwn(dict, k) ? dict[k] : k;
      if (typeof raw !== "string" || !args) return raw;
      return raw.replace(/\{(\w+)\}/g, (match, name) =>
        Object.hasOwn(args, name) ? String(args[name]) : match,
      );
    },
  },
  effect: (fn, name) => {
    const dispose = fn();
    lifecycle.push({ name, dispose });
    return dispose;
  },
  slots: {
    inject: (_, fn) => fn(),
    register: (spec, body) => {
      seats.push({ spec, body });
      return () => {};
    },
  },
  sidebarRight: { openTab() {} },
  sidebarRightTabs: {
    register: (d) => {
      definitions.push(d);
      return () => {};
    },
  },
  inject: (deps, fn) => {
    if (deps[0] === "sidebarRightTabs" || deps[0] === "sessions") fn(ctx);
  },
};
plugin.apply(ctx);
assert.equal(
  headStyles.length,
  1,
  "Legacy visibility must install before any overlay is rendered",
);
assert(
  headStyles[0].textContent.includes(".dshp-dock{display:none!important}"),
);
if (process.env.PANEL_CLIENT) {
  assert.equal(plugin.name, "dsh-purge-community");
  assert(!seats.some((seat) => seat.spec.id === "dsh-purge-rewind"));
}
const railSeat = seats.find((x) => x.spec.name === "sidebar.panellist");
assert(railSeat, "left rail entry is registered");
assert.equal(railSeat.spec.id, "dsh-purge");
const pageSeat = seats.find((x) => x.spec.name === "main");
assert(pageSeat, "full page is registered on the main slot");
assert.equal(pageSeat.spec.key, "dsh-purge");
const body = pageSeat.body;

responses["/dsh-purge/community"] = {
  version: "1.2.0",
  compatibility: {
    host_version: "0.2.1-rc.1",
    message: "Runtime tested; binary patches disabled",
  },
  backups: [
    {
      id: "backup-fixture",
      created_at: "2026-10-17T00:00:00Z",
      reason: "manual",
      plugins: [{ version: "1.1.71" }],
    },
  ],
};
win.confirm = () => true;
(async () => {
  let tree;
  const mount = () =>
    act(async () => {
      tree = create(React.createElement(body, { t: ctx.locale.bind() }));
      await new Promise((r) => setTimeout(r, 15));
    });
  const settings = responses["/dsh-purge/boost"];
  for (const state of [
    { ok: true, enabled: true, refusalRetry: false },
    { ...settings, offDefault: true, nativeOff: true },
    { ...settings, offStartUnavailable: "仅限桌面" },
  ]) {
    responses["/dsh-purge/boost"] = state;
    await mount();
    const control = (label) =>
      tree.root.findByProps({ role: "switch", "aria-label": label });
    assert.equal(control("New sessions start Off").props.disabled, true);
    assert.equal(
      control("Refusal retry").props.disabled,
      state.offDefault === undefined,
    );
    await act(async () => {
      control("New sessions start Off").props.onClick();
      if (state.offDefault === undefined)
        control("Refusal retry").props.onClick();
    });
    assert.equal(
      writes.length,
      0,
      "never send a new setting to an old backend or edit an unmanaged default",
    );
    await act(async () => tree.unmount());
  }
  responses["/dsh-purge/boost"] = settings;
  responses["/dsh-purge/status"].runtime_only = true;
  await mount();
  assert.deepEqual(
    tree.root
      .findByProps({ className: "dshpp-tolerance" })
      .findAllByProps({ role: "switch" })
      .map((x) => x.props["aria-label"]),
    ["Refusal retry", "Automatic local fallback"],
    "allowlist mode keeps only session controls",
  );
  await act(async () => tree.unmount());
  delete responses["/dsh-purge/status"].runtime_only;
  await mount();
  const root = tree.root,
    button = (text) =>
      root.findAllByType("button").find((x) => x.children.join("") === text);
  assert(
    root.findAllByType("h1").some((x) => x.children.join("") === "Purge"),
    "page title renders",
  );
  assert(root.findAllByProps({ "aria-label": "Community maintenance" }).length);
  assert(
    JSON.stringify(tree.toJSON()).includes("0.2.1-rc.1"),
    "the status strip reports the host version from the backend",
  );
  assert(
    root
      .findAllByType("button")
      .some((x) => String(x.props.className || "").includes("dshpp-scan")),
    "original status page renders in the community build",
  );
  // The harness simulates an English DSH host, so this section heading is the literal
  // produced by the "en" table; the shipped page shell uses the same table for its tabs.
  assert(
    JSON.stringify(tree.toJSON()).includes("Hook interception"),
    "original hooks deny section renders in the community build",
  );
  const selfcheckTree = JSON.stringify(tree.toJSON());
  assert(
    selfcheckTree.includes("Purge self-check"),
    "self-check block renders",
  );
  assert(
    selfcheckTree.includes("Prompt reinforcement"),
    "boost toggle renders next to the self-check",
  );
  assert(
    selfcheckTree.includes("Sandbox confine pass-through") &&
      selfcheckTree.includes("Filesystem fence disabled"),
    "self-check renders every layer reported by /dsh-purge/selfcheck",
  );
  assert(
    selfcheckTree.includes("Layers not active · 1"),
    "self-check surfaces the failing layer",
  );
  assert.equal(writes.length, 0, "opening never writes configuration");
  for (const label of ["Apply", "Restore", "Uninstall"])
    assert.equal(
      button(label).props.disabled,
      false,
      "community build keeps " + label + " usable",
    );
  await act(async () => {
    button("Back up now").props.onClick();
    await new Promise((r) => setTimeout(r, 15));
  });
  assert.deepEqual(
    writes.map((x) => x.body.op),
    ["backup"],
  );
  await act(async () => {
    root
      .findByProps({ "aria-label": "Choose a backup to restore" })
      .props.onChange({ target: { value: "backup-fixture" } });
  });
  await act(async () => {
    button("Roll back plugin").props.onClick();
    await new Promise((r) => setTimeout(r, 15));
  });
  assert.equal(writes[1].body.id, "backup-fixture");
  assert.equal(writes[1].body.op, "rollback");
  assert(
    !writes.some((x) => /apply|restart|revert/.test(x.path)),
    "maintenance never applies host patches or restarts DSH",
  );
  const tolerance = root.findByProps({ className: "dshpp-tolerance" });
  const toleranceSwitch = (label) =>
    root.findAllByProps({ role: "switch", "aria-label": label })[0];
  assert.deepEqual(
    tolerance
      .findAllByProps({ role: "switch" })
      .map((x) => x.props["aria-label"]),
    [
      "Refusal retry",
      "Early stop on reasoning",
      "Neutralize host identity",
      "New sessions start Off",
      "Context management",
      "Automatic local fallback",
    ],
    "session tolerance cards are grouped in the intended order",
  );
  assert.equal(
    root.findAllByProps({
      role: "switch",
      "aria-label": "Refusal retry",
    }).length,
    1,
    "the retry and Off controls are separate switches",
  );
  const allNodes = root.findAll(() => true);
  const toleranceAt = allNodes.indexOf(tolerance);
  const detailsAt = allNodes.indexOf(
    allNodes.find((node) =>
      String(node.props?.className || "")
        .split(" ")
        .includes("dshpp-patch-details"),
    ),
  );
  assert(
    toleranceAt >= 0 && detailsAt > toleranceAt,
    "session tolerance cards render before patch statistics and diagnostics",
  );
  const renderedTolerance = JSON.stringify(tree.toJSON());
  assert(
    renderedTolerance.includes("Legacy: plain text fallback after refusal"),
    "the legacy retry-only rescue stays available in detailed diagnostics",
  );
  for (const effect of [
    "New sessions",
    "Apply + restart required",
    "Takes effect immediately",
    "Takes effect next turn",
  ])
    assert(renderedTolerance.includes(effect), effect);
  const detail = async (slot, owner) => {
    const status = responses["/dsh-purge/status"];
    responses["/dsh-purge/status"] = { ...status, draft_namespace: owner };
    const page = seats.find((seat) => seat.spec.name === slot).body;
    let view;
    await act(async () => {
      view = create(
        React.createElement(page, { view: "page", t: ctx.locale.bind() }),
      );
      await new Promise((resolve) => setTimeout(resolve, 15));
    });
    responses["/dsh-purge/status"] = status;
    return view;
  };
  const same = await detail("plugins.bundle.config", "A");
  const other = await detail("plugins.row.config", "B");
  const detailToggle = (view, label) =>
    view.root.findByProps({ role: "switch", "aria-label": label });
  const boost = responses["/dsh-purge/boost"],
    waitFor = (ms = 15) => new Promise((r) => setTimeout(r, ms)),
    toggleTolerance = async (label) => {
      await act(async () => {
        toleranceSwitch(label).props.onClick();
        await waitFor();
      });
    };
  for (const label of ["Refusal retry", "New sessions start Off"]) {
    assert.equal(toleranceSwitch(label).props["aria-checked"], "false");
    assert.equal(toleranceSwitch(label).props.disabled, false);
  }
  responses["/dsh-purge/boost"] = {
    ok: true,
    refusalRetry: true,
    refusalRetryEffort: "",
  };
  await toggleTolerance("Refusal retry");
  assert.deepEqual(writes.at(-1), {
    path: "/dsh-purge/boost",
    body: { refusalRetry: true },
  });
  assert.equal(toleranceSwitch("Refusal retry").props["aria-checked"], "true");
  assert.equal(toleranceSwitch("Early stop on reasoning").props["aria-checked"], "true");
  assert.equal(toleranceSwitch("Neutralize host identity").props["aria-checked"], "false");
  responses["/dsh-purge/boost"] = { ok: true, reasoningStop: false };
  await toggleTolerance("Early stop on reasoning");
  assert.deepEqual(writes.at(-1), {
    path: "/dsh-purge/boost",
    body: { reasoningStop: false },
  });
  assert.equal(toleranceSwitch("Early stop on reasoning").props["aria-checked"], "false");
  responses["/dsh-purge/boost"] = { ok: true, neutralizeHostIdentity: true };
  await toggleTolerance("Neutralize host identity");
  assert.deepEqual(writes.at(-1), {
    path: "/dsh-purge/boost",
    body: { neutralizeHostIdentity: true },
  });
  assert.equal(toleranceSwitch("Neutralize host identity").props["aria-checked"], "true");
  responses["/dsh-purge/boost"] = {
    ok: true,
    offDefault: true,
    thinkingEffort: "off",
    refusalRetry: true,
  };
  await toggleTolerance("New sessions start Off");
  assert.deepEqual(writes.at(-1), {
    path: "/dsh-purge/boost",
    body: { offDefault: true },
  });
  assert.equal(toleranceSwitch("New sessions start Off").props["aria-checked"], "true");
  for (const label of ["New sessions start Off", "Refusal retry"]) {
    assert.equal(detailToggle(same, label).props["aria-checked"], "true");
    assert.equal(detailToggle(other, label).props["aria-checked"], "false");
  }
  assert(
    JSON.stringify(tree.toJSON()).includes("Enabled: new sessions start at Off"),
  );
  responses["/dsh-purge/boost"] = { ok: true, contextManagement: true };
  await toggleTolerance("Context management");
  assert.deepEqual(writes.at(-1), {
    path: "/dsh-purge/boost",
    body: { contextManagement: true },
  });
  assert.equal(toleranceSwitch("New sessions start Off").props["aria-checked"], "true");
  assert.equal(toleranceSwitch("Refusal retry").props["aria-checked"], "true");
  responses["/dsh-purge/boost"] = {
    ok: true,
    offDefault: false,
    thinkingEffort: "low",
  };
  await toggleTolerance("New sessions start Off");
  assert.deepEqual(writes.at(-1), {
    path: "/dsh-purge/boost",
    body: { offDefault: false },
  });
  assert.equal(
    toleranceSwitch("New sessions start Off").props["aria-checked"],
    "false",
  );
  assert(JSON.stringify(tree.toJSON()).includes("Disabled. New sessions use low."));
  responses["/dsh-purge/boost"] = { ok: true, refusalRetry: false };
  await act(async () => {
    detailToggle(same, "Refusal retry").props.onClick();
    await waitFor();
  });
  assert.equal(toleranceSwitch("Refusal retry").props["aria-checked"], "false");
  await act(async () => {
    same.unmount();
    other.unmount();
  });
  assert.equal(toleranceSwitch("Context management").props["aria-checked"], "true");
  responses["/dsh-purge/boost"] = {
    ...boost,
    contextManagement: false,
  };
  await toggleTolerance("Context management");
  assert.deepEqual(writes.at(-1), {
    path: "/dsh-purge/boost",
    body: { contextManagement: false },
  });
  assert.equal(toleranceSwitch("Context management").props["aria-checked"], "false");
  responses["/dsh-purge/boost"] = boost;
  // Simulate rejection of the first read after a host reload. Unknown
  // settings must not become a checked, disabled switch or a silent write.
  const cfg = "/dsh-purge/inject-config";
  const originalFetch = sandbox.fetch;
  let reads = 0;
  sandbox.fetch = async (url, init = {}) => {
    if (
      new URL(url, "http://test").pathname === cfg &&
      init.method !== "POST"
    ) {
      reads++;
      if (reads === 1)
        return {
          ok: false,
          status: 503,
          text: async () =>
            JSON.stringify({ error: "owner service unavailable" }),
        };
    }
    return originalFetch(url, init);
  };
  const click = async (label) =>
    act(async () => {
      button(label).props.onClick();
      await new Promise((r) => setTimeout(r, 15));
    });
  const injection = () =>
    root
      .findAllByType("label")
      .find((x) => x.children.includes("Enable injection"))
      ?.findByType("input");
  const before = writes.length;
  // Tab labels come from the English locale table bound by the harness.
  await click("Prompts");
  assert.equal(injection(), undefined);
  assert.match(JSON.stringify(tree.toJSON()), /owner service unavailable/);
  responses[cfg] = { ok: true, config: {} };
  await click("Reload injection settings");
  assert.equal(injection(), undefined, "missing boolean is not a default");
  responses[cfg] = { ok: true, config: { enabled: false } };
  await click("Reload injection settings");
  assert.equal(writes.length, before);
  assert.equal(injection().props.checked, false);
  assert.equal(injection().props.disabled, false);
  for (const enabled of [true, false]) {
    responses[cfg] = { ok: true, config: { enabled } };
    await act(async () => {
      await injection().props.onChange({ target: { checked: enabled } });
    });
    assert.equal(injection().props.checked, enabled);
    assert.equal(injection().props.disabled, false);
    assert.deepEqual(writes.at(-1), { path: cfg, body: { enabled } });
  }
  assert.equal(writes.length, before + 2);
  // The model allowlist field is upstream 1.8.26; the harness binds the English
  // table, so the label is the English wording of "inject.includeModels".
  const allowlistLabel = "Model allowlist (* wildcard, empty = no limit)";
  const allowlistBox = () =>
    root
      .findAllByType("label")
      .find((x) => x.children.includes(allowlistLabel))
      ?.findByType("textarea");
  assert(allowlistBox(), "allowlist field is rendered");
  assert.equal(allowlistBox().props.defaultValue, "");
  responses[cfg] = {
    ok: true,
    config: {
      enabled: true,
      includeModels: ["deepseek-v4.1-flash*", "deepseek-v4-pro*"],
    },
  };
  await act(async () => {
    allowlistBox().props.onBlur({
      target: { value: "deepseek-v4.1-flash*, deepseek-v4-pro*" },
    });
    await new Promise((r) => setTimeout(r, 15));
  });
  assert.deepEqual(writes.at(-1), {
    path: cfg,
    body: {
      includeModels: ["deepseek-v4.1-flash*", "deepseek-v4-pro*"],
    },
  });
  assert.equal(
    allowlistBox().props.defaultValue,
    "deepseek-v4.1-flash*, deepseek-v4-pro*",
    "saved allowlist is shown again after the round trip",
  );
  await click("Status");
  assert.doesNotMatch(
    JSON.stringify(tree.toJSON()),
    /Could not read status|Read failed/,
  );
  const visible = () => JSON.stringify(tree.toJSON());
  const restore = "/dsh-purge/revert";
  const status = responses["/dsh-purge/status"];
  responses[restore] = { ok: true, errors: 2 };
  await click("Restore");
  assert.match(visible(), /Restore incomplete.*2/);
  assert.doesNotMatch(visible(), /Host files restored/);
  responses[restore] = {
    ok: true,
    errors: 0,
    shim: { runtime: { cmd: "error:EACCES" } },
  };
  await click("Restore");
  assert.match(visible(), /runtime.*cmd.*EACCES/);
  responses[restore] = { ok: true, complete: true, errors: 0 };
  await click("Restore");
  assert.match(visible(), /The plugin remains enabled/);
  const beforePause = writes.length;
  win.confirm = () => false;
  await click("Fully disable");
  assert.equal(writes.length, beforePause);
  win.confirm = () => true;
  const pause = "/dsh-purge/pause";
  responses[pause] = {
    ok: false,
    complete: false,
    error: "index.js · bad backup",
  };
  Object.assign(status, { paused: true, pause_phase: "restoring" });
  await click("Fully disable");
  assert.match(visible(), /index.js · bad backup/);
  assert.match(visible(), /The last operation did not finish/);
  assert.doesNotMatch(visible(), /Purge is disabled/);
  responses[pause] = { ok: true, complete: true, paused: true };
  Object.assign(status, {
    pause_phase: "paused",
    pause_restart_required: true,
  });
  await click("Retry disabling");
  assert.match(visible(), /Host files restored\. Quit and reopen DSH/);
  assert.equal(button("Prompts"), undefined);
  assert.equal(button("Restore"), undefined);
  assert.equal(button("Apply").props.disabled, false);
  assert.deepEqual(writes.at(-1), { path: pause, body: {} });
  assert.doesNotMatch(visible(), /Purge is disabled/);
  status.pause_restart_required = false;
  await act(async () => {
    root.findByProps({ className: "dshpp-scan" }).props.onClick();
    await new Promise((r) => setTimeout(r, 15));
  });
  assert.match(visible(), /Purge is disabled/);
  const apply = "/dsh-purge/apply";
  responses[apply] = {
    ok: true,
    complete: false,
    resume_errors: ["runtime/dsh.cmd · EACCES"],
  };
  status.pause_phase = "applying";
  await click("Apply");
  assert.match(visible(), /runtime\/dsh.cmd · EACCES/);
  assert.equal(button("Apply").props.disabled, false);
  responses[apply] = { ok: true, complete: true, resumed: true };
  Object.assign(status, { paused: false, resume_restart_required: true });
  await click("Apply");
  assert.deepEqual(writes.at(-1), { path: apply, body: { resume: true } });
  assert.match(visible(), /Saved settings applied/);
  assert.equal(button("Apply").props.disabled, true);
  assert.deepEqual(
    writes.slice(beforePause).map((x) => x.path),
    [pause, pause, apply, apply],
  );
  await act(async () => tree.unmount());
  for (const life of lifecycle.reverse())
    if (typeof life.dispose === "function") life.dispose();
  console.log(
    "PASS: Community bundled UI, single native entry, backup and rollback contracts",
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
