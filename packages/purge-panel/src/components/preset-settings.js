import { h, useState, useEffect, useRef } from "../shared/react.js";
import { apiJson } from "../api/client.js";
import { Btn } from "./primitives.js";

const modes = [
  [
    "all",
    "All presets",
    "Every preset may use Purge, including presets created later.",
  ],
  [
    "allowlist",
    "Allowlist",
    "Only the checked presets are affected. New, unchecked and unrecognised presets stay disabled.",
  ],
  [
    "exclude",
    "Exclude",
    "Checked presets do not use Purge's session features. New presets are enabled by default, and shared patches still affect the whole host.",
  ],
];
const path = "/dsh-purge/presets";

function ScopeRestart({ result, onClose }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return h(
    "dialog",
    {
      ref,
      className: "dshpp-scope-dialog",
      "aria-labelledby": "dshpp-scope-dialog-title",
      onCancel: onClose,
    },
    h("h3", { id: "dshpp-scope-dialog-title" }, "Saved, restart DSH"),
    h(
      "p",
      null,
      "Restored " +
        result.restored +
        " host files. The allowlist is saved, but the current process may still use the old patches.",
    ),
    h(
      "p",
      null,
      result.surface === "desktop"
        ? "Save your work, quit DSH completely, then open it again. Press ⌘Q on macOS, or quit from the system tray on Windows."
        : "Save your work, then stop and restart the current DSH service. Reloading the browser alone does not reload the host files.",
    ),
    h(
      "div",
      { className: "dshpp-scope-actions" },
      h(Btn, { kind: "primary", onClick: onClose }, "Got it, restart later"),
    ),
  );
}

export function PresetSettings({ active, onStatus }) {
  const [saved, setSaved] = useState(null);
  const [draft, setDraft] = useState(null);
  const [restart, setRestart] = useState(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const [query, setQuery] = useState("");
  const ticket = useRef(0);
  const mode = draft?.presetMode;
  const allow = mode === "allowlist";
  const key = allow ? "includePresets" : "excludePresets";
  const selected = draft?.[key] || [];
  const showList = allow || mode === "exclude";
  const dirty =
    !!saved &&
    (mode !== saved.config.presetMode ||
      (showList &&
        JSON.stringify(selected) !== JSON.stringify(saved.config[key])));
  const pending = useRef(false);
  pending.current = dirty || busy;

  async function sync(submit = false) {
    const id = ++ticket.current;
    setBusy(true);
    setNotice(null);
    try {
      const response = await apiJson(
        path,
        submit
          ? {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({
                base: saved.base,
                presetMode: mode,
                ...(allow ? { applyScope: true } : {}),
                ...(showList ? { [key]: selected } : {}),
              }),
            }
          : undefined,
      );
      if (id !== ticket.current) return;
      if (
        !response?.ok ||
        !Array.isArray(response.presets) ||
        !response.config ||
        typeof response.base !== "string"
      )
        throw Error(response?.error || "The preset list returned an error");
      if (
        submit &&
        (response.config.presetMode !== mode ||
          (showList &&
            JSON.stringify(response.config[key]) !== JSON.stringify(selected)))
      )
        throw Error(
          "The returned scope does not match your selection; refresh and check again.",
        );
      const transition = response.transition;
      if (
        submit &&
        allow &&
        (!transition ||
          !Number.isInteger(transition.restored) ||
          transition.restored < 0)
      )
        throw Error(
          "The host did not confirm the file state; restart DSH and check again.",
        );
      setSaved(response);
      setDraft(response.config);
      setQuery("");
      if (submit) {
        if (transition?.restored > 0) setRestart(transition);
        setNotice({
          text: response.restart_required
            ? "Saved; waiting for a DSH restart"
            : "Scope saved; no restart needed",
        });
        window.dispatchEvent(new Event("purge-preset-saved"));
      }
    } catch (e) {
      if (id === ticket.current)
        setNotice({
          error: true,
          text: (submit ? "Save failed · " : "Read failed · ") + e.message,
        });
    } finally {
      if (id === ticket.current) setBusy(false);
    }
  }
  useEffect(() => {
    function reload() {
      if (active && !pending.current) sync();
    }
    reload();
    window.addEventListener("purge-preset-saved", reload);
    return () => window.removeEventListener("purge-preset-saved", reload);
  }, [active]);

  function refresh() {
    if (
      !dirty ||
      window.confirm(
        "Refreshing discards the unsaved choices on this page. Continue?",
      )
    )
      sync();
  }
  function change(values) {
    setDraft({ ...draft, ...values });
    setNotice(null);
  }
  const roster = saved?.presets || [];
  const idOf = (row) => (allow ? row.id : row.id.toLowerCase());
  const available = new Set(roster.map(idOf));
  const missing = (showList ? selected : [])
    .filter((id) => !available.has(id))
    .map((id) => ({ id, name: id, broken: "No longer in the DSH list" }));
  const matches = [...roster, ...missing].filter((row) =>
    [row.name, row.id].some((v) =>
      v.toLowerCase().includes(query.trim().toLowerCase()),
    ),
  );
  const chosen = modes.find(([value]) => value === mode);
  return h(
    "section",
    { className: "dshpp-panel dshpp-presets", "aria-label": "Agent presets" },
    h(
      "div",
      { className: "dshpp-scope-head" },
      h("h3", { className: "dshpp-status-title" }, "Scope"),
      h(
        "div",
        { className: "dshpp-scope-actions" },
        dirty && h("span", { className: "dshpp-scope-muted" }, "Unsaved"),
        h(Btn, { disabled: busy, onClick: refresh }, "Refresh presets"),
        h(
          Btn,
          {
            kind: "primary",
            disabled: busy || (!dirty && !allow),
            onClick: () => sync(true),
          },
          busy && saved ? "Working…" : allow ? "Save and apply" : "Save scope",
        ),
      ),
    ),
    restart &&
      active &&
      h(ScopeRestart, { result: restart, onClose: () => setRestart(null) }),
    notice &&
      h(
        "div",
        {
          role: notice.error ? "alert" : "status",
          className: notice.error ? "dshpp-warn" : "dshpp-scope-ok",
        },
        notice.text,
      ),
    !saved &&
      busy &&
      h("p", { role: "status" }, "Reading DSH's Agent presets…"),
    saved &&
      h(
        "div",
        { className: "dshpp-scope-body", "aria-busy": busy },
        h(
          "div",
          {
            role: "group",
            "aria-label": "Preset mode",
            className: "dshpp-scope-modes",
          },
          modes.map(([value, label]) =>
            h(
              "button",
              {
                key: value,
                type: "button",
                disabled: busy,
                "aria-pressed": mode === value,
                onClick: () => {
                  change({ presetMode: value });
                  setQuery("");
                },
              },
              label,
            ),
          ),
        ),
        h(
          "p",
          { className: "dshpp-scope-muted" },
          chosen?.[2] ||
            "The configuration is invalid, so no preset is enabled. Choose a valid mode and save.",
        ),
        saved.config.enabled === false &&
          h(
            "p",
            { className: "dshpp-warn" },
            "“Enable injection” is off on the Prompt tab. Saving the scope does not turn the master switch on.",
          ),
        allow &&
          h(
            "div",
            { className: "dshpp-scope-info" },
            h("strong", null, "Enable session features per preset"),
            h(
              "p",
              null,
              "Saving keeps the existing desktop shell fixes and restores the other shared changes it can verify. Approvals, the sandbox and shared tools follow the DSH settings. A preset that uses its own complete prompt still uses that prompt.",
            ),
            h(
              "p",
              null,
              "Unchecked sessions follow the DSH settings for log upload. History is kept; after changing the scope, starting a new session is recommended.",
            ),
            saved.restart_required &&
              h(
                "p",
                { role: "status" },
                "The changes on disk take effect only after you quit DSH completely and reopen it.",
              ),
            !dirty &&
              h(Btn, { tiny: true, onClick: onStatus }, "View host status"),
          ),
        h(
          "div",
          { className: "dshpp-scope-toolbar" },
          h("strong", null, "Agent presets"),
          h(
            "span",
            { className: "dshpp-scope-muted" },
            showList
              ? (allow ? "Selected " : "Excluded ") +
                  roster.filter(
                    (row) => selected.includes(idOf(row)) && !row.broken,
                  ).length +
                  " / " +
                  roster.length
              : roster.length + " total",
          ),
          h("input", {
            type: "search",
            value: query,
            placeholder: "Search name or ID",
            "aria-label": "Search presets",
            onChange: (e) => setQuery(e.target.value),
          }),
        ),
        h(
          "div",
          { className: "dshpp-scope-list" },
          matches.map((row) => {
            const id = idOf(row);
            const checked = selected.includes(id);
            return h(
              showList ? "label" : "div",
              {
                key: row.id,
                className:
                  "dshpp-scope-row" +
                  (showList && checked ? " is-checked" : ""),
              },
              showList &&
                h("input", {
                  type: "checkbox",
                  checked,
                  disabled: busy || (!!row.broken && !checked),
                  "aria-label": row.name + " (" + row.id + ")",
                  value: row.id,
                  onChange: () =>
                    change({
                      [key]: checked
                        ? selected.filter((v) => v !== id)
                        : [...selected, id],
                    }),
                }),
              h(
                "div",
                null,
                // row.name is host data: preset names may legitimately be Chinese
                // (for example "… · 子任务" or "…（历史兼容 · id）"), so it is shown verbatim.
                h("strong", null, row.name),
                row.name !== row.id && h("code", null, row.id),
                allow &&
                  row.completeObserved &&
                  h(
                    "div",
                    { className: "dshpp-scope-muted" },
                    "A complete prompt was observed in this run; DSH submitted only the preset's own text.",
                  ),
              ),
              row.isDefault &&
                h("span", { className: "dshpp-chip" }, "Default"),
              // row.broken is the host's own load-failure reason and is shown as supplied.
              row.broken &&
                h("span", { className: "dshpp-scope-muted" }, row.broken),
            );
          }),
          !matches.length &&
            h(
              "p",
              { className: "dshpp-empty" },
              query
                ? "No preset matches"
                : "DSH has not returned any preset yet.",
            ),
        ),
        showList &&
          !selected.length &&
          h(
            "p",
            { className: "dshpp-scope-muted" },
            allow
              ? "No preset is selected, so no session enables Purge."
              : "No preset is excluded right now.",
          ),
      ),
  );
}
