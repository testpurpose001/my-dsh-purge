// Full-page shell for the left sidebar entry. Replaces the old right-sidebar
// drawer: same components, but laid out like a DSH settings page (host font,
// host tokens, one column, explanations in "?" tips instead of paragraphs).
import { h, useState, useCallback } from "../shared/react.js";
import { PURGE_CSS, NATIVE_CSS, PAGE_CSS } from "../styles/index.js";
import { compatibilityLevelText, useT } from "../shared/locale.js";
import { PresetSettings } from "./preset-settings.js";
import { InjectSettings } from "./inject-settings.js";
import { Btn, HelpTip } from "./primitives.js";
import { patchEvidence, patchGroupCounts } from "./patch-status.js";
import { PurgifySection } from "./settings-form.js";
import { RulesSection } from "./rules.js";
import { SkillsSection } from "./skills.js";
import { CommunityMaintenance, StatusExtras } from "./maintenance.js";
import { __dshPurgeDrill } from "../vendor/drill.js";
import { readDrillAuth, setDock, requestDrill } from "../state/dock.js";

const TABS = [
  ["status", "Status", "Host compatibility, patches, hardening self-check"],
  ["presets", "Presets", "Choose the Agent presets that Purge applies to"],
  ["prompt", "Prompt", "Inject body and hardening boost section"],
  ["rules", "Rules", "Rule sets and workspace policy"],
  ["skills", "Skills", "DSH skill directory"],
  ["drill", "Drill", "Red-team drill and environment adaptation"],
  ["more", "More", "Session appearance and server settings"],
];

function PurgeGlyph({ size = 18 } = {}) {
  return h(
    "svg",
    {
      width: size,
      height: size,
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: 1.6,
      "aria-hidden": true,
    },
    h("path", { d: "M12 3l7 3v6c0 4.2-2.9 7.4-7 9-4.1-1.6-7-4.8-7-9V6l7-3z" }),
    h("path", { d: "M9.5 12.2l1.8 1.8 3.4-3.6" }),
  );
}

export function StatusStrip({ info }) {
  const t = useT();
  const evidence = patchEvidence(info);
  const counts =
    evidence.kind === "detail" ? patchGroupCounts(evidence.rows) : null;
  const compat = info?.compatibility || {};
  const level = compat.level || "";
  const ok = level === "qualified";
  return h(
    "div",
    { className: "dshpp-strip" },
    h(
      "span",
      { className: "dshpp-strip-item" },
      h("i", {
        className: "dshpp-dot " + (ok ? "is-ok" : level ? "is-warn" : ""),
      }),
      "DSH ",
      h("b", null, compat.host_version || "…"),
      compat.cli_version &&
        compat.cli_version !== "unknown" &&
        compat.cli_version !== compat.host_version
        ? h("small", null, " · CLI ", compat.cli_version)
        : null,
    ),
    h(
      "span",
      { className: "dshpp-strip-item" },
      "Compatibility ",
      h(
        "b",
        null,
        level
          ? compatibilityLevelText(t, level)
          : info?.ok === false
            ? "Read failed"
            : "Checking",
      ),
      h(
        HelpTip,
        { title: "Compatibility level" },
        compat.message ||
          "Concluded after reading the host component versions. qualified means every patch anchor for that DSH release has been regression-tested one by one.",
      ),
    ),
    h(
      "span",
      { className: "dshpp-strip-item" },
      "Patches on disk ",
      h(
        "b",
        null,
        counts
          ? `${counts.applied}/${counts.denom}`
          : t("evidence." + evidence.kind),
        counts?.na > 0 ? ` · ${counts.na} not for this host` : "",
      ),
      h(
        HelpTip,
        { title: "Host patches" },
        "Counts real writes only when per-patch detail is available. Partially applied, missing or unreadable patches do not count as written.",
      ),
    ),
    h(
      "span",
      { className: "dshpp-strip-item" },
      "Plugin ",
      h("b", null, info?.plugin_version || __PANEL_VERSION__),
    ),
  );
}

export function LiangshenNotice({ info }) {
  const result = info?.liangshen_prompt;
  if (!result?.files?.length) return null;
  const labels = {
    already: "Written; effective after a restart",
    pending: "Pending apply; the current filter may drop the Purge section",
    pattern_miss: "Filter does not match",
    error: "File check failed",
  };
  return h(
    "details",
    {
      className:
        result.status === "already" ? "dshpp-layout-details" : "dshpp-warn",
      open: result.ok === false,
    },
    h(
      "summary",
      null,
      "Liangshen prompt filter · ",
      labels[result.status] || result.status,
    ),
    result.files.map((row) =>
      h(
        "p",
        { className: "dshpp-note", key: row.file },
        [labels[row.status] || row.status, row.file, row.error]
          .filter(Boolean)
          .join(" · "),
      ),
    ),
  );
}

/** Disk archive and process entry are reported separately; a disk write never implies the runtime loaded it. */
export function LayoutNotice({ info }) {
  if (
    !info ||
    (!info.asar_still_sealed && !info.host_layout && !info.asar_handoff)
  )
    return null;
  if (info.host_layout?.family === "tauri") {
    return h(
      "p",
      { className: "dshpp-note", role: "status" },
      info.host_layout.note,
    );
  }
  const sealed = info.asar_still_sealed === true;
  const note =
    info.host_layout?.note ||
    "app.asar is still present on the target disk; the load source of the current process is not yet confirmed.";
  const handoff = info.asar_handoff
    ? ` Archive swap: ${{ not_scheduled: "no swap scheduled yet: after you press Apply the unpacked result is verified first, and the swap is only scheduled once that passes", archive_reappeared: "the archive reappeared; an older swap record does not mean it is currently complete", backup_missing: "the original archive backup is missing, check the diagnostics", unknown_target: "target instance not determined", unreadable: "the swap record is unreadable, check the diagnostics", starting: "the swap was requested; the helper is not confirmed ready yet (keep DSH open)", ready: "the helper is ready and verifying the archive (do not quit yet)", waiting_for_quit: "waiting for a full quit (macOS ⌘Q / Windows system tray); do not use the in-app restart and open DSH manually once the swap finishes", waiting_for_unlock: "waiting for the archive to unlock (do not reopen DSH)", moving: "preserving the original archive (do not reopen DSH)", complete: "swap complete, open DSH manually", already_unsealed: "archive already moved away, open DSH manually", failed: "failed, check the reason below and the host diagnostics", expired: "timed out waiting; check the host diagnostics, confirm the current desktop instance and press Apply to schedule the swap again", helper_stopped: "the helper stopped or its startup was not confirmed; check the startup log, then confirm the current desktop instance and press Apply to schedule the swap again" }[info.asar_handoff.phase] || info.asar_handoff.phase}.`
    : "";
  const phase = info.asar_handoff?.phase;
  const failure = info.asar_handoff?.error;
  const detail = info.asar_handoff?.detail
    ? ` Detail: ${info.asar_handoff.detail}${failure?.win32_code != null ? ` (Windows error ${failure.win32_code})` : ""}`
    : "";
  const layout = info.host_layout;
  if (
    info.ok !== false &&
    info.surface === "web" &&
    layout?.disk?.surface === "web" &&
    layout.state === "unknown_runtime" &&
    layout.process?.entry_layout === "unknown" &&
    layout.process.matches_target === null &&
    layout.disk.archive_exists === null &&
    layout.disk.unpacked_exists === null &&
    !info.desktop_exe &&
    !info.desktop_install &&
    !sealed &&
    !layout.errors?.length &&
    info.asar_handoff?.phase === "unknown_target" &&
    !info.asar_handoff.error &&
    !info.asar_handoff.detail
  ) {
    return h(
      "details",
      { className: "dshpp-layout-details" },
      h("summary", null, "Archive swap: not applicable (web host)"),
      h(
        "p",
        { className: "dshpp-note" },
        "A web service needs no desktop archive swap. Raw diagnostic: ",
        layout.state,
        " / ",
        info.asar_handoff.phase,
      ),
    );
  }
  const confirmed =
    info.host_layout?.state === "unpacked_entry" &&
    info.host_layout?.process?.matches_target === true &&
    info.host_layout?.disk?.archive_exists === false;
  const diskNote =
    info.host_layout?.disk?.archive_exists === true
      ? " app.asar is still present on the target disk."
      : "";
  const failed = [
    "failed",
    "expired",
    "helper_stopped",
    "unreadable",
    "backup_missing",
  ].includes(phase);
  const warning =
    failed && (sealed || layout?.disk?.archive_exists)
      ? layout?.state === "archive_entry" &&
        layout.process?.matches_target === true
        ? " Swap did not complete. The running service starts from app.asar, so disk-write counts for app/ do not mean this run loaded them."
        : " Swap did not complete. Cannot confirm the app/ changes were loaded; do not judge by disk-write counts."
      : "";
  if (
    sealed ||
    failed ||
    !confirmed ||
    (layout?.disk?.runtime_link !== undefined &&
      layout.disk.runtime_link !== false)
  ) {
    return h(
      "p",
      { className: "dshpp-warn", role: "status" },
      handoff,
      note,
      diskNote,
      warning,
      detail,
    );
  }
  // When the swap is normal, only one confirmation line remains and the explanation is
  // folded into details: it says "entry does not mean reloaded", which is a permanent
  // explanation and should not take a line of attention every time.
  return h(
    "details",
    { className: "dshpp-layout-details" },
    h(
      "summary",
      null,
      "✓ Started from the unpacked directory (archive swap complete)",
    ),
    h("p", { className: "dshpp-note" }, note, diskNote, handoff, detail),
  );
}

/** When the UI and the backend are not the same build, say so loudly — otherwise the user assumes the setting did not apply. */
export function VersionNotice({ info }) {
  if (info && info.ok === false) {
    return h(
      "p",
      { className: "dshpp-warn", role: "status" },
      `Status read failed: ${info.error || "endpoint unavailable"}. Host and patch state are unknown; press Refresh to retry. If it keeps failing, provide the OS, the DSH/plugin versions and this error.`,
    );
  }
  const backend = info?.plugin_version;
  if (!backend || backend === __PANEL_VERSION__) return null;
  return h(
    "p",
    { className: "dshpp-warn", role: "status" },
    `Plugin version ${backend}; UI ${__PANEL_VERSION__}. While the two differ, settings may not take effect; update both to the same version and restart DSH.`,
  );
}

export function PurgePage() {
  const t = useT();
  const [tab, setTab] = useState("status");
  const [visited, setVisited] = useState({ status: true });
  const [info, setInfo] = useState(null);
  const limited = info?.paused || info?.resume_restart_required;
  const select = (id) => {
    setTab(id);
    setVisited((v) => Object.assign({}, v, { [id]: true }));
  };
  const mergeInfo = useCallback((s) => {
    if (!s) return;
    setInfo(s);
    if (s.paused || s.resume_restart_required) {
      setTab("status");
      setVisited({ status: true });
    }
  }, []);
  const active = TABS.find((row) => row[0] === tab) || TABS[0];
  return h(
    "div",
    { className: "dshpp-page" },
    h("style", null, PURGE_CSS + NATIVE_CSS + PAGE_CSS),
    h(
      "header",
      { className: "dshpp-page-head" },
      h("span", { className: "dshpp-page-glyph" }, h(PurgeGlyph, { size: 20 })),
      h(
        "div",
        { className: "dshpp-page-title" },
        h("h1", null, "Purge"),
        h(
          "p",
          null,
          active[2],
          __COMMUNITY__
            ? h(
                "span",
                { className: "dshpp-page-ver" },
                "Community " + __PANEL_VERSION__,
              )
            : null,
        ),
      ),
    ),
    h(VersionNotice, { info }),
    h(LayoutNotice, { info }),
    !limited && tab === "status" && h(LiangshenNotice, { info }),
    h(
      "nav",
      { className: "dshpp-page-tabs", role: "tablist" },
      (limited ? TABS.slice(0, 1) : TABS).map(([id, label]) =>
        h(
          "button",
          {
            key: id,
            type: "button",
            role: "tab",
            "aria-selected": tab === id ? "true" : "false",
            className: tab === id ? "is-on" : "",
            onClick: () => select(id),
          },
          label,
        ),
      ),
    ),
    h(
      "div",
      { className: "dshpp-page-body" },
      h(
        "div",
        { hidden: tab !== "status", className: "dshpp-sec" },
        !limited && !info?.runtime_only && h(StatusStrip, { info }),
        h(PurgifySection, {
          page: "status",
          community: __COMMUNITY__,
          active: tab === "status",
          onStatus: mergeInfo,
        }),
        info?.ok &&
          !limited &&
          !info?.runtime_only &&
          h(StatusExtras, { status: info, onStatus: mergeInfo }),
        info?.ok &&
          !limited &&
          h(CommunityMaintenance, { localVersion: info?.plugin_version || "" }),
      ),
      !limited &&
        visited.presets &&
        h(
          "div",
          { hidden: tab !== "presets", className: "dshpp-sec" },
          h(PresetSettings, {
            active: tab === "presets",
            onStatus: () => select("status"),
          }),
        ),
      h(
        "div",
        { hidden: tab !== "prompt", className: "dshpp-sec" },
        visited.prompt ? h(PurgifySection, { page: "prompt" }) : null,
        visited.prompt ? h(InjectSettings) : null,
      ),
      h(
        "div",
        { hidden: tab !== "rules", className: "dshpp-sec" },
        visited.rules ? h(RulesSection) : null,
      ),
      h(
        "div",
        { hidden: tab !== "skills", className: "dshpp-sec" },
        visited.skills ? h(SkillsSection) : null,
      ),
      h(
        "div",
        { hidden: tab !== "more", className: "dshpp-sec" },
        visited.more ? h(PurgifySection, { page: "more" }) : null,
      ),
      tab === "drill"
        ? h(
            "div",
            { className: "dshpp-sec dshpp-page-drill" },
            __dshPurgeDrill && __dshPurgeDrill.CSS
              ? h("style", { "data-dsh-purge-drill": "1" }, __dshPurgeDrill.CSS)
              : null,
            readDrillAuth()
              ? h(__dshPurgeDrill.Panel, { embedded: true })
              : h(
                  "div",
                  { className: "dshpp-card" },
                  h(
                    "p",
                    { className: "dshpp-muted" },
                    "The drill bench needs a one-time authorization first.",
                  ),
                  h(
                    Btn,
                    {
                      kind: "primary",
                      onClick: () => {
                        setDock({ tab: "drill", authOpen: true });
                        requestDrill("auth");
                      },
                    },
                    "Authorize",
                  ),
                ),
          )
        : null,
    ),
    h(
      "footer",
      { className: "dshpp-page-foot" },
      __COMMUNITY__
        ? "Independently maintained from YuJunZhiXue/dsh-purge 1.1.71 · MIT · original author credited"
        : "UI independently maintained · based on YuJunZhiXue/dsh-purge 1.1.71 (MIT)",
    ),
  );
}

export { PurgeGlyph };
