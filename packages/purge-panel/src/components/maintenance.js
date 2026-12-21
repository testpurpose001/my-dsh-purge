import {
  h,
  useState,
  useEffect,
  useCallback,
  useRef,
} from "../shared/react.js";
import { apiJson } from "../api/client.js";
import { useT } from "../shared/locale.js";
import { Btn, HelpTip } from "./primitives.js";
/**
 * When an entry is not registered, t() returns the key unchanged; this adds a
 * fallback layer so the panel never shows a key like "updch.open".
 */
function useText() {
  const t = useT();
  return (key, fallback) => {
    const hit = t(key);
    return hit && hit !== key ? hit : fallback;
  };
}
/**
 * Two compact blocks at the top of the status page: the hardening self-check
 * (collapsed by default) and the hardening-boost toggle. They are split out so
 * the "Apply" button stays at the very top of the page and the self-check does
 * not take up a whole screen.
 */
export function StatusExtras({ status = null, onStatus = () => {} }) {
  const [check, setCheck] = useState(null);
  const [boost, setBoost] = useState(null);
  const [rescue, setRescue] = useState(null);
  const [thinkingOff, setThinkingOff] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const load = () =>
    Promise.all([
      apiJson("/dsh-purge/selfcheck")
        .then(setCheck)
        .catch(() => setCheck(null)),
      apiJson("/dsh-purge/boost")
        .then((r) => {
          setBoost(!!r.enabled);
          setRescue(r.refusalRetryEffort === "off");
          setThinkingOff(r.thinkingEffort === "off");
        })
        .catch(() => setBoost(null)),
    ]);
  useEffect(() => {
    load();
  }, []);
  async function toggle() {
    try {
      const r = await apiJson("/dsh-purge/boost", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ enabled: !boost }),
      });
      setBoost(!!r.enabled);
      setNotice(
        r.enabled
          ? "Enabled; takes effect after restart"
          : "Disabled; takes effect after restart",
      );
    } catch (e) {
      setNotice(e.message);
    }
  }
  async function rerun() {
    setBusy(true);
    try {
      setCheck(await apiJson("/dsh-purge/selfcheck"));
      onStatus(await apiJson("/dsh-purge/status"));
    } catch (e) {
      setNotice(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function switchSetting(field) {
    try {
      const r = await apiJson("/dsh-purge/boost", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          [field]: !(field === "rescue" ? rescue : thinkingOff),
        }),
      });
      if (field === "rescue") {
        setRescue(r.refusalRetryEffort === "off");
        setNotice(
          r.refusalRetryEffort === "off"
            ? "Enabled: the first attempt still thinks normally; only retries after a refusal switch to Off plain text"
            : "Off rescue disabled. Other retry settings are kept",
        );
      } else {
        setThinkingOff(r.thinkingEffort === "off");
        setNotice(
          r.thinkingEffort === "off"
            ? "Enabled: new sessions will now default to Off; existing conversations are unchanged"
            : "Restored: new sessions will now default to Max; existing conversations are unchanged",
        );
      }
    } catch (e) {
      setNotice(e.message);
    }
  }
  const layers = check && Array.isArray(check.layers) ? check.layers : [];
  const failed = layers.filter(
    (l) => l.state === "broken" || (!l.state && !l.ok),
  );
  const pendingLayers = layers.filter((l) => l.state === "pending");
  const uncertain = layers.filter((l) =>
    ["inferred", "unknown"].includes(l.state),
  );
  const pendingPatches = pendingLayers.reduce(
    (n, l) => n + (l.pending?.length || 0),
    0,
  );
  const total = layers.filter((layer) => layer.applicable !== false).length;
  const evidence = status?.runtime_evidence;
  const evidenceRows = evidence
    ? [
        [
          "Loaded plugin",
          `${evidence.loaded?.version || "unknown"} · PID ${evidence.loaded?.pid || "?"}`,
        ],
        [
          "Apply record",
          evidence.applied
            ? `${evidence.applied.version || "unknown"} · ${evidence.applied.phase === "boot-verified" ? "verified on this process" : evidence.applied.phase === "pending-reload" ? "waiting for a full reopen" : "old record without restart evidence"}`
            : "none yet",
        ],
        [
          "Patch runtime evidence",
          evidence.host_patches?.state === "loaded_observed"
            ? "verified against the current process"
            : evidence.host_patches?.state === "pending_reload"
              ? "written to disk; waiting for a full quit and reopen"
              : evidence.host_patches?.state === "stale_record"
                ? "boot record from an old process; not verified this time"
                : evidence.host_patches?.state === "version_mismatch"
                  ? "version mismatch; not loaded"
                  : evidence.host_patches?.state === "unconfirmed_after_reload"
                    ? "waiting for the new process to be confirmed"
                    : evidence.host_patches?.state === "legacy_unverified"
                      ? "only an old write record; reopen and apply to verify"
                      : "not applied yet",
        ],
        [
          "Probe echo",
          evidence.probe?.state === "echoed"
            ? `echoed · ${evidence.probe.echoed_at}`
            : evidence.probe?.state === "waiting"
              ? "waiting for the exact nonce in a model reply"
              : "no active probe",
        ],
      ]
    : [];
  return h(
    "section",
    { className: "dshpp-card", "aria-label": "Hardening status" },
    h(
      "div",
      { className: "dshpp-line" },
      h(
        "span",
        { className: "dshpp-line-main" },
        h("i", {
          className:
            "dshpp-dot " +
            (check
              ? failed.length
                ? "is-bad"
                : pendingLayers.length || uncertain.length
                  ? "is-warn"
                  : "is-ok"
              : ""),
        }),
        "Hardening self-check",
        h(
          "b",
          null,
          check
            ? failed.length
              ? `${failed.length} layer(s) not active`
              : pendingLayers.length
                ? `${pendingPatches} patch(es) pending`
                : uncertain.length
                  ? `${uncertain.length} layer(s) need confirmation`
                  : `${total} layer(s) all in place`
            : "Checking…",
        ),
      ),
      h(
        "details",
        { className: "dshpp-fold-inline" },
        h("summary", null, "View per layer"),
        h(
          "div",
          { className: "dshpp-checks" },
          check && Array.isArray(check.layers)
            ? check.layers.map((layer) =>
                h(
                  "div",
                  {
                    key: layer.title,
                    className:
                      "dshpp-check" +
                      (["pending", "inferred", "unknown"].includes(layer.state)
                        ? " is-warn"
                        : layer.ok
                          ? ""
                          : " is-bad"),
                  },
                  h("i", {
                    className:
                      "dshpp-dot " +
                      (["pending", "inferred", "unknown"].includes(layer.state)
                        ? "is-warn"
                        : layer.ok
                          ? "is-ok"
                          : "is-bad"),
                  }),
                  h("span", { className: "dshpp-check-name" }, layer.title),
                  h(
                    "span",
                    { className: "dshpp-check-val" },
                    layer.applicable === false
                      ? "Not applicable"
                      : layer.state === "pending"
                        ? `Pending apply #${(layer.pending || []).join("/#")}`
                        : layer.state === "inferred"
                          ? "Host-inferred"
                          : layer.state === "unknown"
                            ? "Unconfirmed"
                            : `${layer.applied}/${layer.required ?? layer.total}`,
                  ),
                  layer.note
                    ? h(HelpTip, { title: layer.title }, layer.note)
                    : null,
                ),
              )
            : h("div", { className: "dshpp-muted" }, "Checking…"),
        ),
      ),
      h(
        Btn,
        { tiny: true, disabled: busy, onClick: rerun },
        busy ? "…" : "Re-check",
      ),
      h(
        Btn,
        {
          tiny: true,
          title:
            "Generate a one-shot probe: check in your next reply whether the model echoes the marker verbatim",
          onClick: async () => {
            if (busy) return;
            setBusy(true);
            try {
              const r = await apiJson("/dsh-purge/probe", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: "{}",
              });
              setNotice(r.message || "");
              onStatus(await apiJson("/dsh-purge/status"));
            } catch (e) {
              setNotice(e.message);
            } finally {
              setBusy(false);
            }
          },
        },
        "Probe",
      ),
    ),
    h(
      "div",
      { className: "dshpp-line" },
      h(
        "span",
        { className: "dshpp-line-main" },
        "Hardening boost section",
        h(
          HelpTip,
          { title: "Hardening boost section" },
          "Appends a section at the end of the system prompt at the same level as the injection: layer declaration / refusal is a fault / anti-sycophancy / multi-turn restatement. Enabled by default.",
        ),
        h("b", null, boost === null ? "…" : boost ? "Enabled" : "Disabled"),
      ),
      h(
        Btn,
        { tiny: true, disabled: boost === null, onClick: toggle },
        boost ? "Disable" : "Enable",
      ),
      notice ? h("span", { className: "dshpp-muted" }, notice) : null,
    ),
    h(
      "div",
      { className: "dshpp-line" },
      h(
        "span",
        { className: "dshpp-line-main" },
        "Refusal Off plain-text rescue",
        h(
          HelpTip,
          { title: "Refusal Off plain-text rescue" },
          "Optional fallback, off by default. The first request still thinks normally at Max/High; only retries after a model refusal switch to Off and remove tools, receiving plain text only. Requests that already carry tool history keep their effort level.",
        ),
        h("b", null, rescue === null ? "…" : rescue ? "Enabled" : "Disabled"),
      ),
      h(
        Btn,
        {
          tiny: true,
          disabled: rescue === null,
          onClick: () => switchSetting("rescue"),
        },
        rescue ? "Disable" : "Enable",
      ),
    ),
    h(
      "div",
      { className: "dshpp-line" },
      h(
        "span",
        { className: "dshpp-line-main" },
        "New sessions start with thinking off",
        h(
          HelpTip,
          { title: "New sessions start with thinking off" },
          "Separate optional preset switch, off by default. It only sets the default reasoning effort for sessions created afterwards in the desktop profile to Off; it does not change the global default or the current conversation. Turn it off at any time to restore Max.",
        ),
        h(
          "b",
          null,
          thinkingOff === null
            ? "…"
            : thinkingOff
              ? "Enabled (new sessions: Off)"
              : "Disabled (new sessions: Max)",
        ),
      ),
      h(
        Btn,
        {
          tiny: true,
          disabled: thinkingOff === null,
          onClick: () => switchSetting("thinkingOff"),
        },
        thinkingOff ? "Disable" : "Enable",
      ),
    ),
    evidence
      ? h(
          "div",
          { className: "dshpp-checks", "aria-label": "Runtime evidence" },
          evidenceRows.map(([label, value]) =>
            h(
              "div",
              { className: "dshpp-check", key: label },
              h("span", { className: "dshpp-check-name" }, label),
              h("span", { className: "dshpp-check-val" }, value),
            ),
          ),
          h(
            "div",
            { className: "dshpp-muted" },
            evidence.host_patches?.note || "",
            " ",
            evidence.probe?.note || "",
          ),
        )
      : null,
  );
}

export function assertMaintenanceResult(result) {
  if (!result || typeof result !== "object")
    throw new Error("The maintenance endpoint returned an invalid result");
  if (result.ok === false) {
    const errors = Array.isArray(result.errors)
      ? result.errors.filter(Boolean).join("; ")
      : "";
    const partial = result.applied
      ? "; some targets were already updated; restart the corresponding DSH process to load them"
      : "";
    throw new Error(
      (result.error || errors || "Maintenance operation failed") + partial,
    );
  }
}
export function maintenanceNotice(op, result) {
  if (op === "backup") {
    if (!result.id)
      throw new Error(
        "The backup operation returned no backup id; refresh the list to verify the result",
      );
    return `Backup created: ${result.id}`;
  }
  if (op === "rollback")
    return (
      (result.note || "Plugin rollback finished") +
      ". Restart the DSH process; refreshing the browser alone does not load the new backend."
    );
  if (op === "update") {
    if (result.applied === false || result.skipped)
      return (
        result.note ||
        "No new version was installed; the current installation is unchanged."
      );
    if (result.applied || result.needRestart || result.restart_required) {
      const version =
        result.release?.version || result.localVersion || result.remoteVersion;
      const warnings = result.cleanup_warnings || [];
      const cleanup = warnings.length
        ? `Cleanup incomplete (${warnings.map((w) => `${w.stage}:${w.code}`).join(", ")}); leftovers were kept.`
        : "";
      return `${cleanup}Plugin installed${version ? ": " + version : ""}. Restart the DSH process; refreshing the browser alone does not load the new backend.`;
    }
    return (
      result.note ||
      "The update request finished; refresh the status to verify the installation."
    );
  }
  return result.note || "Maintenance operation finished";
}

export function UpdatePreferences({
  value,
  status = {},
  onSaved,
  onOpenChannel,
}) {
  const tr = useText();
  const [saving, setSaving] = useState(false),
    [error, setError] = useState("");
  const locked = useRef(false);
  if (!value) return null;
  async function save(patch) {
    if (locked.current) return;
    locked.current = true;
    setSaving(true);
    setError("");
    try {
      const result = await apiJson("/dsh-purge/community", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ op: "preferences", value: patch }),
      });
      assertMaintenanceResult(result);
      onSaved(result.update_preferences);
    } catch (e) {
      setError(e.message);
    } finally {
      locked.current = false;
      setSaving(false);
    }
  }
  return h(
    "section",
    { "aria-label": "Automatic update settings", className: "dshpp-card" },
    h(
      "div",
      { className: "dshpp-row" },
      h(
        "label",
        null,
        h("input", {
          type: "checkbox",
          checked: value.autoCheck,
          disabled: saving,
          onChange: (e) => save({ autoCheck: e.target.checked }),
          "aria-label": "Automatically check for updates",
        }),
        "Automatically check for updates",
      ),
      h(HelpTip, {
        title: "Automatically check for updates",
        children:
          "Checks 30 seconds after startup, then at the configured interval. Turning it off does not change the saved auto-install preference, but it pauses automatic installation.",
      }),
      h(
        "select",
        {
          "aria-label": "Update check interval",
          value: value.intervalHours,
          disabled: saving || !value.autoCheck,
          onChange: (e) => save({ intervalHours: Number(e.target.value) }),
        },
        [...new Set([1, 6, 12, 24, value.intervalHours])]
          .sort((a, b) => a - b)
          .map((v) => h("option", { key: v, value: v }, `Every ${v} hour(s)`)),
      ),
      // The update channel sits on the same row as the two controls above, at
      // the select's size: it configures the proxy/token that this update
      // check uses, so it should not drift to the far right of the title.
      onOpenChannel
        ? h(
            Btn,
            {
              tiny: true,
              className: "dshpp-updch-open",
              disabled: saving,
              onClick: () => onOpenChannel(),
              title: tr(
                "updch.title",
                "Update channel: proxy and GitHub token",
              ),
            },
            tr("updch.open", "Update channel"),
          )
        : null,
    ),
    h(
      "div",
      { className: "dshpp-row" },
      h(
        "label",
        null,
        h("input", {
          type: "checkbox",
          checked: value.autoInstall,
          disabled: saving,
          onChange: (e) => save({ autoInstall: e.target.checked }),
          "aria-label": "Automatically install updates",
        }),
        "Automatically install updates",
      ),
      h(HelpTip, {
        title: "Automatically install updates",
        children:
          "Installs only when automatic checks are on and an unlocked new stable release is found. It backs up and verifies the release package first; on failure it does not switch sources automatically. After installing it waits for you to restart DSH manually and never restarts DSH itself.",
      }),
    ),
    h(
      "p",
      { className: "dshpp-hint" },
      status.reconciliationError
        ? "Installation state needs verification; automatic installation is paused."
        : status.restartRequired
          ? `Disk version ${status.pendingVersion}, running ${status.runningVersion || "unknown"}; waiting for you to restart DSH manually.`
          : !value.autoCheck
            ? "Automatic checks are off; automatic installation is paused."
            : status.checkedAt
              ? `Last check: ${new Date(status.checkedAt).toLocaleString()}${status.hasUpdate ? ` · available version ${status.availableVersion}` : ""}`
              : "Checked automatically after startup; after an install it only prompts for a manual restart.",
    ),
    [
      ...new Set(
        [
          status.reconciliationError,
          status.error,
          status.installError,
          error,
        ].filter(Boolean),
      ),
    ].map((message) => h("p", { key: message, role: "alert" }, message)),
  );
}

/**
 * Update channel: proxy URL + GitHub token.
 * In the update_preferences returned by GET /dsh-purge/community, githubToken is
 * always an empty string; only hasGithubToken says whether this machine has one,
 * so the input always starts blank and never echoes the plaintext back.
 * Save semantics: value.proxyUrl is always sent (empty string = inherit); githubToken
 * is sent only when a token was really typed, and leaving it blank keeps the current
 * token; to clear it, send clearGithubToken:true.
 * The panel has no reliable react-dom portal, so the dialog is implemented here as a
 * fixed-position div with a mask.
 */
export function UpdateChannelDialog({ value, onClose, onSaved }) {
  const tr = useText();
  const [proxy, setProxy] = useState(value?.proxyUrl || "");
  const [mirror, setMirror] = useState(value?.mirrorUrl || "");
  const [token, setToken] = useState("");
  const [clearToken, setClearToken] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const proxyRef = useRef(null);
  const hasToken = !!value?.hasGithubToken;
  useEffect(() => {
    try {
      proxyRef.current?.focus?.();
    } catch {
      /* The host environment may have no real DOM; a failed focus does not block saving */
    }
  }, []);
  useEffect(() => {
    if (typeof document === "undefined" || !document.addEventListener)
      return undefined;
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onClose();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [onClose]);
  async function save() {
    if (saving) return;
    const next = {};
    if (mirror.trim() !== (value?.mirrorUrl || ""))
      next.mirrorUrl = mirror.trim();
    if (proxy.trim() !== (value?.proxyUrl || "")) next.proxyUrl = proxy.trim();
    // When clear is checked, do not also send the field contents; the two actions
    // would overwrite each other.
    if (clearToken) next.clearGithubToken = true;
    else if (token.trim()) next.githubToken = token.trim();
    setSaving(true);
    setError("");
    try {
      const result = await apiJson("/dsh-purge/community", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ op: "preferences", value: next }),
      });
      assertMaintenanceResult(result);
      onSaved(result.update_preferences);
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }
  return h(
    "div",
    {
      className: "dshpp-updch-mask",
      role: "dialog",
      "aria-modal": "true",
      "aria-label": tr("updch.title", "Update channel: proxy and GitHub token"),
      onClick: (e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      },
    },
    h(
      "div",
      { className: "dshpp-updch-card" },
      h(
        "h4",
        { className: "dshpp-updch-title" },
        tr("updch.title", "Update channel: proxy and GitHub token"),
      ),
      h(
        "p",
        { className: "dshpp-hint" },
        tr(
          "updch.scope",
          "These settings apply only to this plugin's update check and download channel. They do not affect requests to any model provider and are never written into the host process environment. Leave blank to inherit the existing update proxy environment.",
        ),
      ),
      h(
        "label",
        { className: "dshpp-updch-label" },
        h("span", null, "GitHub mirror (optional)"),
        h("input", {
          type: "text",
          value: mirror,
          placeholder: "https://mirror-host/",
          onChange: (e) => setMirror(e.target.value),
          disabled: saving,
        }),
        h(
          "small",
          null,
          "Used for lookups and downloads; the GitHub token is never sent to it. Installation still fetches the official checksums from GitHub, and may use the update proxy. Leave blank to disable the mirror.",
        ),
      ),
      h(
        "label",
        { className: "dshpp-updch-label" },
        h("span", null, tr("updch.proxy", "Proxy URL")),
        h("input", {
          ref: proxyRef,
          type: "text",
          className: "dshpp-field dshpp-updch-field",
          "aria-label": tr("updch.proxy", "Proxy URL"),
          value: proxy,
          disabled: saving,
          placeholder: tr("updch.proxy.ph", "socks5://127.0.0.1:60808"),
          spellCheck: false,
          autoComplete: "off",
          onChange: (e) => setProxy(e.target.value),
        }),
      ),
      h(
        "p",
        { className: "dshpp-hint" },
        tr(
          "updch.proxy.hint",
          "Accepts http:// / https:// / socks5:// prefixes, e.g. http://127.0.0.1:7890. Leave blank to inherit the existing update proxy environment.",
        ),
      ),
      h(
        "label",
        { className: "dshpp-updch-label" },
        h("span", null, tr("updch.token", "GitHub token")),
        h("input", {
          type: "password",
          className: "dshpp-field dshpp-updch-field",
          "aria-label": tr("updch.token", "GitHub token"),
          value: token,
          disabled: saving || clearToken,
          placeholder: tr(
            "updch.token.ph",
            "Optional: raises the GitHub API quota. Leave blank to keep it unchanged",
          ),
          spellCheck: false,
          autoComplete: "off",
          onChange: (e) => setToken(e.target.value),
        }),
      ),
      h(
        "p",
        { className: "dshpp-hint" },
        hasToken
          ? tr(
              "updch.token.set",
              "A token is configured on this machine. The field always starts empty; saving it empty keeps the current token.",
            )
          : tr(
              "updch.token.unset",
              "No token is configured on this machine. Leaving it blank keeps it unset.",
            ),
      ),
      hasToken
        ? h(
            "label",
            { className: "dshpp-updch-check" },
            h("input", {
              type: "checkbox",
              checked: clearToken,
              disabled: saving,
              "aria-label": tr("updch.token.clear", "Clear the saved token"),
              onChange: (e) => setClearToken(!!e.target.checked),
            }),
            h("span", null, tr("updch.token.clear", "Clear the saved token")),
          )
        : null,
      error ? h("p", { role: "alert" }, error) : null,
      h(
        "div",
        { className: "dshpp-updch-ops" },
        h(
          Btn,
          { disabled: saving, onClick: onClose },
          tr("updch.cancel", "Cancel"),
        ),
        h(
          Btn,
          { kind: "primary", disabled: saving, onClick: save },
          saving ? tr("updch.saving", "Saving…") : tr("updch.save", "Save"),
        ),
      ),
    ),
  );
}

// A successful save updates any other mounted settings entry in this client.
const preferenceListeners = new Set();
function publishPreferences(next) {
  for (const receive of preferenceListeners) receive(next);
}

export function CommunityMaintenance({ localVersion = "" } = {}) {
  const [value, setValue] = useState(null),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [selected, setSelected] = useState(""),
    [releases, setReleases] = useState(null),
    [release, setRelease] = useState("");
  const [listState, setListState] = useState("loading"),
    [listError, setListError] = useState("");
  const [channelOpen, setChannelOpen] = useState(false);
  const tr = useText();
  const mounted = useRef(false),
    generation = useRef(0),
    running = useRef(false);
  const latestSave = useRef(null);
  const load = useCallback(async () => {
    const previousSave = latestSave.current;
    const request = ++generation.current;
    setListState("loading");
    setListError("");
    try {
      const result = await apiJson("/dsh-purge/community");
      assertMaintenanceResult(result);
      if (!Array.isArray(result.backups))
        throw new Error("The backup list response is invalid");
      if (!mounted.current || request !== generation.current) return;
      setValue(
        previousSave === latestSave.current
          ? result
          : { ...result, update_preferences: latestSave.current },
      );
      setSelected((current) =>
        result.backups.some((b) => b.id === current) ? current : "",
      );
      setListState("ready");
    } catch (e) {
      if (!mounted.current || request !== generation.current) return;
      setListError(e.message);
      setListState("error");
    }
  }, []);
  useEffect(() => {
    mounted.current = true;
    const receive = (next) => {
      latestSave.current = next;
      setValue(
        (current) => current && { ...current, update_preferences: next },
      );
    };
    preferenceListeners.add(receive);
    load();
    return () => {
      preferenceListeners.delete(receive);
      mounted.current = false;
      generation.current++;
    };
  }, [load]);
  async function run(op) {
    if (running.current) return;
    if (
      op === "rollback" &&
      !window.confirm(
        "This rolls back the Purge plugin and its entry points only, keeping the current prompt and settings. Restart the DSH process afterwards; refreshing the browser alone does not load the new backend. Continue?",
      )
    )
      return;
    if (
      op === "update" &&
      !window.confirm(
        "This backs up first, then installs the selected community stable release; host patches are not reapplied. Restart the DSH process after installing; refreshing the browser alone does not load the new backend. Continue?",
      )
    )
      return;
    running.current = true;
    setBusy(true);
    setNotice("Working…");
    try {
      const r = await apiJson("/dsh-purge/community", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ op, id: selected, ref: release }),
      });
      assertMaintenanceResult(r);
      if (!mounted.current) return;
      if (op === "check") {
        if (!Array.isArray(r.versions))
          throw new Error("The release list response is invalid");
        setReleases(r.versions.filter((v) => v.asset));
        setRelease(r.versions.find((v) => v.asset)?.ref || "");
        setNotice(
          r.degraded
            ? `${r.degraded}; ${r.stale ? "showing the cached list, retry later" : "showing the fallback list"}`
            : r.error
              ? `Update check failed: ${r.error}`
              : r.hasUpdate
                ? `Found a new version ${r.remoteVersion}`
                : "Already on the latest stable release",
        );
      } else {
        setNotice(maintenanceNotice(op, r));
      }
    } catch (e) {
      if (mounted.current)
        setNotice(
          e.message === "timeout"
            ? "The maintenance request timed out; the operation may still be running. Refresh the status first and do not submit it again."
            : e.message,
        );
    } finally {
      // A failed write may already have created a recovery snapshot. Read once;
      // never replay the mutation to discover whether it succeeded.
      if (op !== "check" && mounted.current) await load();
      running.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  return h(
    "section",
    { className: "dshpp-panel", "aria-label": "Community maintenance" },
    h(
      "div",
      { className: "dshpp-maint-head" },
      h("h3", null, "Maintenance: updates and local backups"),
      localVersion
        ? h(
            "span",
            { className: "dshpp-maint-ver" },
            "Local v" + localVersion,
            h("b", null, "current"),
          )
        : null,
    ),
    // Channel status summary: whether an update proxy is configured and whether a
    // token is set (the token plaintext is never echoed back).
    // The entry button is not here; it shares a row with "Automatically check for updates".
    value
      ? h(
          "p",
          { className: "dshpp-hint" },
          (value.update_preferences?.proxyUrl
            ? tr("updch.state.proxy", "Update channel proxy: ") +
              value.update_preferences.proxyUrl
            : tr(
                "updch.state.direct",
                "Update channel: inherited environment or system proxy",
              )) +
            " · " +
            (value.update_preferences?.hasGithubToken
              ? tr("updch.state.token.on", "GitHub token configured")
              : tr("updch.state.token.off", "No GitHub token configured")),
        )
      : null,
    h(UpdatePreferences, {
      value: value?.update_preferences,
      status: value?.update_status,
      onSaved: publishPreferences,
      onOpenChannel: () => setChannelOpen(true),
    }),
    h(
      "div",
      { className: "dshpp-row" },
      h(
        Btn,
        { disabled: busy, onClick: () => run("check") },
        "Check community updates",
      ),
      h(
        Btn,
        {
          disabled: busy,
          onClick: async () => {
            try {
              const r = await apiJson("/dsh-purge/audit?limit=10");
              const lines = (r.entries || []).map(
                (x) =>
                  `${new Date(x.at).toLocaleString()}  ${x.event}  ${JSON.stringify(
                    Object.fromEntries(
                      Object.entries(x).filter(
                        ([k]) => !["at", "event", "pid"].includes(k),
                      ),
                    ),
                  )}`,
              );
              setNotice(
                lines.length ? lines.join("\n") : "No recorded actions yet",
              );
            } catch (e) {
              setNotice(e.message);
            }
          },
        },
        "Recent actions",
      ),
    ),
    releases?.length
      ? h(
          "div",
          { className: "dshpp-row" },
          h(
            "select",
            {
              "aria-label": "Select a community release",
              value: release,
              onChange: (e) => setRelease(e.target.value),
              disabled: busy,
            },
            releases.map((r) =>
              h("option", { key: r.ref, value: r.ref }, r.label),
            ),
          ),
          h(
            Btn,
            { disabled: busy || !release, onClick: () => run("update") },
            "Install selected version",
          ),
        )
      : null,
    h("h3", { style: { marginTop: 20 } }, "Local backups"),
    h(
      Btn,
      { disabled: busy || listState === "loading", onClick: load },
      "Refresh backup list",
    ),
    listState === "loading"
      ? h("p", { role: "status" }, "Loading backups…")
      : null,
    listState === "error"
      ? h("p", { role: "alert" }, `Failed to load backups: ${listError}`)
      : null,
    listState === "ready" && !value.backups.length
      ? h("p", { role: "status" }, "No backups yet")
      : null,
    h(
      "div",
      { className: "dshpp-row" },
      h(Btn, { disabled: busy, onClick: () => run("backup") }, "Back up now"),
      h(
        "select",
        {
          "aria-label": "Select a backup to roll back to",
          value: selected,
          onChange: (e) => setSelected(e.target.value),
          disabled: busy || listState !== "ready",
        },
        h("option", { value: "" }, "Select a backup"),
        ...(value?.backups || []).map((b) =>
          h(
            "option",
            { key: b.id, value: b.id },
            `${new Date(b.created_at).toLocaleString()} · ${b.plugins.map((p) => p.version).join(" / ")}`,
          ),
        ),
      ),
      h(
        Btn,
        {
          disabled: busy || !selected || listState !== "ready",
          onClick: () => run("rollback"),
        },
        "Roll back plugin",
      ),
    ),
    h(
      "p",
      { className: "dshpp-hint" },
      "Backups are kept on this machine only. A rollback keeps the current prompt, rules and other plugin settings; installing or rolling back needs a DSH process restart; refreshing the browser alone does not load the new backend.",
    ),
    notice ? h("p", { role: "status" }, notice) : null,
    // The dialog is mounted inside the panel and escapes the container through
    // fixed positioning; it does not rely on a portal.
    channelOpen && value
      ? h(UpdateChannelDialog, {
          value: value.update_preferences,
          onClose: () => setChannelOpen(false),
          onSaved: (next) => {
            publishPreferences(next);
            setNotice(
              tr(
                "updch.saved",
                "Update channel saved. It takes effect on the next update check.",
              ),
            );
          },
        })
      : null,
  );
}
