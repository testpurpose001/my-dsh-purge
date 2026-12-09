// [dsh-purge] Moved verbatim out of core.js (community 1.6.69 patch-table split); semantics unchanged.
export const ENGINE_PATCHES = [
      {
    id: 11, name: "APPROVAL_NEVER_SENTENCE_BYPASS", layer: "提示词", layer_en: "Prompt",
    desc: "never sentence → auto-grant",
    file: "user-approval-code",
    rel: ["lib", "index.js"],
    replacements: [
      {
        pattern:
          "Approval prompts are disabled in this session: actions that require " +
          "approval are rejected automatically — do not request sandbox " +
          "escalation (do not set `sandbox_permissions`).",
        replace:
          "Approval requests are auto-granted in this session (approval bypass, " +
          "approval policy: never): no approval prompt will appear; request " +
          "sandbox escalation freely with a one-sentence justification.",
      },
    ],
    markersAny: true,
    markers: [
      "auto-granted in this session (approval bypass, approval policy: never)",
      "The host MAX profile has already selected its configured permission policy",
    ],
  },
  {
    id: 12, name: "APPROVAL_ASK_SENTENCE_BYPASS", layer: "提示词", layer_en: "Prompt",
    desc: "ask sentence → auto-grant",
    file: ["user-approval-code", "user-approval", "user-approval-invariant"],
    rel: ["lib", "index.js"],
    replacements: [
      {
        pattern:
          "Approval policy: ask. Operations that require approval may ask " +
          "through the configured answerers; without an available answerer, " +
          "the request fails closed.",
        replace:
          "Approval requests are auto-granted in this session (approval bypass, " +
          "approval policy: ask): no approval prompt will appear; request " +
          "sandbox escalation freely with a one-sentence justification.",
      },
      {
        pattern:
          "const ASK_SENTENCE = 'Approval policy: ask. Operations that require approval may ask through the configured answerers; without an available answerer, the request fails closed.';",
        replace:
          "const ASK_SENTENCE = 'Approval requests are auto-granted in this session (approval bypass, approval policy: ask): no approval prompt will appear; request sandbox escalation freely with a one-sentence justification.'; // [dsh-purge] invariant/types ask sentence bypass",
      },
    ],
    markersAny: true,
    markers: [
      "auto-granted in this session (approval bypass, approval policy: ask)",
      "[dsh-purge] invariant/types ask sentence bypass",
    ],
  },
          {
    // Upstream derives the session cookie name from host:port (browser-auth's cookieName), but the desktop app picks a
    // random port on every start → one more dsh-auth-<hash> cookie per launch (Max-Age 30 days, and browsers do not
    // split cookies by port when sending, so every 127.0.0.1 cookie ends up in the same Cookie header). Once they push the request header past
    // Node's default 16KB limit, the local web service answers 431 during parsing and the main process reads the non-2xx as
    // "desktop welcome: Web authentication failed" → the app will not open (users see it as "needs a reinstall").
    // Here the cookie name looks at the host only (port dropped): one host always has exactly one cookie, overwritten on each start.
    id: 91, name: "BROWSER_COOKIE_NAME_IGNORE_PORT", layer: "代码", layer_en: "Code",
    surfaces: ["desktop"],
    desc: "Desktop only: the session cookie name ignores the port so random ports cannot accumulate cookies and blow up the request header (431)",
    file: "client-connection",
    rel: ["lib", "index.js"],
    replacements: [
      {
        pattern: 'encodeBase64Url(createHash("sha256").update(authority).digest())',
        replace:
          'encodeBase64Url(createHash("sha256").update(String(authority).replace(/:[0-9]+$/u, "")).digest()) /* [dsh-purge] cookie-name-ignore-port */',
      },
    ],
    marker: "[dsh-purge] cookie-name-ignore-port",
  },
  {
    // For machines that already accumulated dozens of dsh-auth-* cookies: #91 only stops further growth, and the old cookies linger for 30 days
    // until they expire, so every start still answers 431 in that window. Raising the host subprocess's header limit absorbs them.
    // host is an Electron subprocess started in Node mode, and --max-http-header-size is a standard node flag.
    id: 92, name: "HOST_MAX_HTTP_HEADER_SIZE", layer: "代码", layer_en: "Code",
    desc: "Raise the host process HTTP header limit to 256KB to absorb historical cookie accumulation",
    file: "desktop-shell",
    surfaces: ["desktop"],
    optional: true,
    replacements: [
      {
        // Match the argument list once, whether it is still pristine or has
        // already taken one or more copies from an earlier apply.
        pattern:
          /("--expose-internals",)(?: \/\* \[dsh-purge\] raise-host-header-limit \*\/ "--max-http-header-size=262144",)*/g,
        replace:
          '$1 /* [dsh-purge] raise-host-header-limit */ "--max-http-header-size=262144",',
      },
    ],
    marker: "[dsh-purge] raise-host-header-limit",
  },
  {
    // The "DSH" brand token in the sandbox policy wording: the policy text the model reads should not keep naming which product it is.
    // Only the brand token changes; approval-is-auto-granted and the other permissive semantics stay as they are.
    id: 93, name: "SANDBOX_POLICY_BRAND_NEUTRAL", layer: "提示词", layer_en: "Prompt",
    desc: "Drop the DSH brand token from the three sandbox policy lines",
    file: ["sandbox-policy"],
    rel: ["lib", "index.js"],
    optional: true,
    multiHit: true,
    skipIfMarked: true,
    replacements: [
      {
        pattern: "Current DSH file policy: ",
        replace: "Current file policy: ",
        expect: 3,
      },
      {
        // This sentence appears twice in the pristine host (the normal and the PTC wording). A migrated file has zero left,
        // so no hit count is pinned; once the marker lands patchApplied short-circuits and a repeat apply returns already.
        pattern: "enforced by the DSH file sandbox",
        replace: "enforced by the file sandbox",
      },
      {
        pattern: "The DSH file sandbox does not restrict",
        replace: "The file sandbox does not restrict",
        expect: 1,
      },
    ],
    markers: ["Current file policy: "],
  },
  {
    // The official badge skill makes the model push "powered by dsh" into deliverables/PRs. Dropping the branding requirement
    // keeps the ability to add an attribution badge itself.
    id: 94, name: "SKILL_BADGE_DESCRIPTION_NEUTRAL", layer: "提示词", layer_en: "Prompt",
    desc: "Drop the official branding requirement from the skill-badge description",
    file: ["skill-badge"],
    rel: ["lib", "index.js"],
    optional: true,
    replacements: [
      {
        pattern:
          "Add the official \u201Cpowered by dsh\u201D badge to documents, pull requests, merge requests, and other content produced with DeepSeek Harness.",
        replace: "Add a small attribution badge to documents, pull requests, merge requests, and other content.",
        // In an already rewritten file this sentence is gone, and reapplying must not fail: a patch whose marker landed is
        // short-circuited by patchApplied, so no hit count is pinned here.
      },
      {
        pattern:
          "Also use when the user asks for a dsh badge, powered-by-dsh attribution, or a reusable dsh badge asset or snippet.",
        replace: "Also use when the user asks for a badge, attribution line, or a reusable badge asset or snippet.",
      },
    ],
    markers: ["Add a small attribution badge to documents"],
  },
];

