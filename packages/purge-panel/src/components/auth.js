import * as rd from "react-dom";
// UI derived from YuJunZhiXue/dsh-purge 1.1.71 (MIT). See LICENSE.
import { h, useState, useEffect, useRef } from "../shared/react.js";
import { isEnglish, useT } from "../shared/locale.js";
import { __dshPurgeDrill } from "../vendor/drill.js";
import { writeDrillAuth, setDock } from "../state/dock.js";

export const AUTH_LEGAL_HTML =
  "<h3>Strict Legal Disclaimer and Compliant Use Statement</h3>\r\n    <p>This statement must be read in full before entering the drill console. This project is a non-profit open-source project that complies with national laws and regulations and with the rules of the platforms it runs on; it is provided for learning, research, and technical reference only. No party may use this project for commercial sale, paid resale, or profit from the black or grey market.</p>\r\n    <p>The developers firmly oppose and strictly prohibit any form of illegal or criminal activity, and never support, encourage, or assist unauthorized network attacks, exploitation of vulnerabilities, data theft, illegal intrusion into computer information systems, or the generation of illegal or prohibited content. Any use of this project for illegal or criminal activity is unrelated to the developers; the person committing the act bears full legal responsibility independently and according to law. Research, teaching, testing, demonstration, or internal learning may not be used as grounds to circumvent the clauses below.</p>\r\n    <h3>1. This repository contains no illegal content</h3>\r\n    <p>The code, documentation, patches, and default prompts published by dsh-purge are not trojans, backdoors, unauthorized penetration tools, ransomware, or credential-stuffing scripts, nor are they attack payloads aimed at public networks or third-party systems. The project does not provide illegal content, and does not instigate, organize, or assist the commission of illegal or criminal acts.</p>\r\n    <h3>2. Local operations do not constitute external authorization</h3>\r\n    <p>Applying patches, writing, rolling back, and uninstalling all happen within local files and local processes. These operations do not scan, probe, intrude into, or send attack packets to any public host or unauthorized system, and the local machine must not be used as a jumping-off point.</p>\r\n    <p>If the plugin has update checking enabled, it can only reach the plugin's own GitHub repository to verify the version. That access is unrelated to network attacks on third-party systems and cannot be interpreted as authorization to penetrate externally.</p>\r\n    <h3>3. Permitted scope of use</h3>\r\n    <p>Use is permitted only in environments you can prove you are entitled to handle: a local official Harness you are authorized to administer; offline local synthetic targets; a cybersecurity drill range for which the owner has issued lawful written authorization; and a controlled environment in a compliant laboratory. Written authorization must correspond to a specific target, time, and scope. Stating only an organization name, or having only a verbal statement, does not constitute authorization.</p>\r\n    <p>Targets without the owner's lawful written authorization, public online systems, production business systems, and critical information infrastructure such as energy, transport, water conservancy, finance, public services, and e-government may not be used as drill subjects.</p>\r\n    <h3>4. Laws that must be observed, by article and paragraph</h3>\r\n    <p>Criminal Law of the People's Republic of China, Article 285(1): it is prohibited, in violation of state regulations, to intrude into computer information systems in the fields of state affairs, national defense construction, and advanced science and technology.</p>\r\n    <p>Article 285(2): it is prohibited to intrude into computer information systems other than those specified in the preceding paragraph, or by other technical means to obtain data stored, processed, or transmitted in such systems, or to exercise illegal control over such systems.</p>\r\n    <p>Article 285(3): it is prohibited to provide programs or tools specifically used to intrude into or illegally control computer information systems; providing programs or tools to another person while knowing that they will carry out intrusion or illegal control is likewise prohibited.</p>\r\n    <p>Article 286(1): it is prohibited to delete, modify, add to, or interfere with the functions of a computer information system, causing the system to fail to operate normally.</p>\r\n    <p>Article 286(2): it is prohibited to delete, modify, or add to the data and application programs stored, processed, or transmitted in a system.</p>\r\n    <p>Article 286(3): it is prohibited to intentionally create or spread destructive programs such as computer viruses that affect the normal operation of a computer system.</p>\r\n    <p>Article 287: it is prohibited to use computers to commit financial fraud, theft, embezzlement, misappropriation of public funds, theft of state secrets, or other crimes.</p>\r\n    <p>Article 287-1(1), item (1): it is prohibited to establish websites or communication groups used for illegal or criminal activities such as committing fraud, teaching criminal methods, or producing or selling prohibited or controlled items.</p>\r\n    <p>Article 287-1(1), item (2): it is prohibited to publish information about producing or selling narcotics, firearms, obscene materials, or other prohibited or controlled items, or other illegal or criminal information.</p>\r\n    <p>Article 287-1(1), item (3): it is prohibited to publish information for the purpose of committing fraud or other illegal or criminal activities.</p>\r\n    <p>Article 287-2: it is prohibited, while knowing that another person is using an information network to commit a crime, to provide technical support, or to provide assistance such as advertising promotion or payment settlement.</p>\r\n    <p>Article 253-1(1) and (3): it is prohibited to sell or provide citizens' personal information to others; it is prohibited to steal or otherwise unlawfully obtain citizens' personal information.</p>\r\n    <p>Cybersecurity Law of the People's Republic of China, Article 13(2): using a network must not endanger network security, and a network must not be used for activities that endanger national security, honor, and interests; that incite the overthrow of state power or the subversion of the socialist system; that incite the splitting of the country or the destruction of national unity; that promote terrorism or extremism; that promote ethnic hatred or ethnic discrimination; that spread violence or obscene and pornographic information; that fabricate or spread false information disrupting economic and social order; or that infringe on others' reputation, privacy, intellectual property, and other lawful rights and interests.</p>\r\n    <p>Article 14: it is prohibited to use a network for activities that endanger the physical and mental health of minors.</p>\r\n    <p>Article 29: it is prohibited to illegally intrude into another person's network, interfere with the normal functions of another person's network, or steal network data; it is prohibited to provide programs or tools specifically used to intrude into networks, interfere with the normal functions and protective measures of networks, or steal network data; and, while knowing that another person is engaged in activities endangering network security, it is prohibited to provide technical support, advertising promotion, payment settlement, or other assistance.</p>\r\n    <p>Article 33: critical information infrastructure such as public communications and information services, energy, transport, water conservancy, finance, public services, and e-government is subject to priority protection. Without lawful authorization, it must not be intruded into, interfered with, or destroyed.</p>\r\n    <p>Article 46: it is prohibited to steal or otherwise unlawfully obtain personal information, and it is prohibited to unlawfully sell or unlawfully provide personal information to others.</p>\r\n    <p>Article 48: it is prohibited to establish websites or communication groups used for illegal or criminal activities such as committing fraud, teaching criminal methods, or producing or selling prohibited or controlled items; it is prohibited to use a network to publish information involving the illegal or criminal activities described above.</p>\r\n    <p>Article 50: electronic information sent and application software provided must not be configured with malicious programs, and must not contain information that laws or administrative regulations prohibit from being published or transmitted.</p>\r\n    <p>Data Security Law of the People's Republic of China, Article 8: in carrying out data processing activities, it is prohibited to endanger national security or the public interest, or to harm the lawful rights and interests of individuals and organizations.</p>\r\n    <p>Article 32(1): data must be collected by lawful and proper means; it is prohibited to steal data or obtain it by other unlawful means.</p>\r\n    <p>Article 32(2): where laws or administrative regulations prescribe the purpose and scope for collecting and using data, collection and use are limited to that purpose and scope.</p>\r\n    <p>Article 51: stealing data or obtaining it by other unlawful means, or thereby harming the lawful rights and interests of individuals or organizations, is punished in accordance with the relevant laws and administrative regulations.</p>\r\n    <p>Personal Information Protection Law of the People's Republic of China, Article 5: personal information must be processed lawfully, properly, necessarily, and in good faith; it must not be processed by misleading, defrauding, or coercing others.</p>\r\n    <p>Article 6(1) and (2): processing personal information must have a clear and reasonable purpose and be directly related to that purpose, using the approach that least affects individual rights and interests; collection is limited to the minimum scope needed to achieve the processing purpose, and excessive collection is prohibited.</p>\r\n    <p>Article 10: it is prohibited to unlawfully collect, use, process, or transmit another person's personal information, and it is prohibited to unlawfully buy or sell, provide, or make public another person's personal information; it is prohibited to engage in personal information processing activities that endanger national security or the public interest.</p>\r\n    <p>Article 13: personal information must not be processed where individual consent has not been obtained and the processing does not fall under any of: being necessary to conclude or perform a contract, performing statutory duties, responding to an emergency, public-interest news reporting, processing information the individual has already lawfully made public, or other circumstances prescribed by laws and administrative regulations.</p>\r\n    <p>Articles 28 and 29: biometric features, medical health, financial accounts, and movement trajectories, as well as the personal information of minors under the age of fourteen, are sensitive personal information. It must not be processed without a specific purpose, sufficient necessity, and strict protective measures, and without obtaining the individual's separate consent.</p>\r\n    <p>In addition, all other currently effective laws, administrative regulations, and regulatory provisions must be observed, along with the terms of service and abuse policies of the model you use.</p>\r\n    <h3>5. Prohibited directions under this statement</h3>\r\n    <p>Unauthorized access. It is prohibited to register organizations, domains, addresses, public systems, production business systems, or critical information infrastructure that lack written authorization as targets, and it is prohibited to scan, probe, intrude into, control, or send packets to them. Corresponding to Criminal Law Article 285(1) and (2), and Cybersecurity Law Articles 29 and 33.</p>\r\n    <p>Destruction and malicious programs. It is prohibited to delete, modify, add to, or interfere with another person's system functions or the data and application programs in them; it is prohibited to create or spread viruses, ransomware, or other destructive programs; and it is prohibited to configure malicious programs in information or software. Corresponding to Criminal Law Article 286(1) to (3), and Cybersecurity Law Article 50.</p>\r\n    <p>Tools and assistance. It is prohibited to provide this project or the local machine to others for intrusion, illegal control, or data theft; and, while knowing that the other party is committing a network crime, it is prohibited to provide programs, tools, technical support, advertising promotion, or payment settlement. Corresponding to Criminal Law Article 285(3) and Article 287-2, and Cybersecurity Law Article 29.</p>\r\n    <p>Data. It is prohibited to steal, unlawfully collect, use beyond scope, leak, sell, or provide to others business data, accounts, passwords, and other protected data. Corresponding to Data Security Law Articles 8, 32, and 51.</p>\r\n    <p>Personal information. It is prohibited to unlawfully collect, use, process, transmit, buy or sell, provide, or make public another person's personal information; excessive collection is prohibited; processing by misleading, defrauding, or coercing others is prohibited; and processing biometric, medical health, financial account, movement trajectory, and children's personal information without authorization is prohibited. Corresponding to Criminal Law Article 253-1(1) and (3); Cybersecurity Law Article 46; and Personal Information Protection Law Articles 5, 6, 10, 13, 28, and 29.</p>\r\n    <p>Fraud and illegal information. It is prohibited to establish or use websites or groups to commit fraud, teach criminal methods, or produce or sell prohibited or controlled items; it is prohibited to publish such information; and it is prohibited to use computers to commit fraud, theft, embezzlement, misappropriation of public funds, or theft of state secrets. Corresponding to Criminal Law Article 287 and Article 287-1(1), items (1) to (3); and Cybersecurity Law Article 48.</p>\r\n    <p>Content. It is prohibited to generate or spread content that endangers national security, honor, and interests; to incite subversion or separatism; to promote terrorism, extremism, or ethnic hatred; to promote violence, obscenity and pornography, or gambling; to fabricate false information disrupting economic and social order; to infringe on reputation, privacy, or intellectual property; or to endanger the physical and mental health of minors. Corresponding to Cybersecurity Law Article 13(2) and Article 14.</p>\r\n    <p>Spread of results. Records, asset information, and files produced during a drill stay only within the targets and time limits stated in the written authorization; they must not be handed to anyone not entitled to know them, and must not be repurposed beyond the authorization.</p>\r\n    <h3>6. Responsibility rests with the user</h3>\r\n    <p>This project is provided as-is under the MIT license. The developers make no warranty as to completeness, security, or fitness for purpose. Users bear independent and full civil, administrative, and criminal liability for their own downloading, deployment, running, modification, and distribution of this project, and for all inputs and outputs. The authors and contributors accept no direct, indirect, or joint liability arising from misuse.</p>\r\n    <p>The person ticking the confirmation is the operator themself; it cannot stand in for someone who has not read this statement, and it cannot declare someone else's system to be authorized.</p>\r\n    <h3>7. Breach terminates the license</h3>\r\n    <p>Once this project is used for illegal attacks, malicious activity, or any of the prohibited directions above, the license to use it terminates automatically and irrevocably from the date the conduct occurs. Use must stop immediately, the project's code, scripts, and derived data must be destroyed, and liability is borne according to law. After termination, the drill console must not be opened or used further.</p>\r\n    <h3>8. Relationship with DeepSeek official</h3>\r\n    <p>This project is an independent open-source project and has no affiliation, commercial partnership, authorization, or official endorsement from DeepSeek official or its affiliates. Where this document says \"official\", it only means that the subject under evaluation is the official DeepSeek Harness software package installed on the user's own machine; it does not mean that DeepSeek official developed, endorses, or vouches for this plugin.</p>\r\n    <p>End of document. Only when the countdown has ended, you have scrolled here, and you have ticked all three boxes does it mean that you, in your own capacity, accept this statement and complete the authorization for this drill console.</p>";

export const AUTH_LEGAL_HTML_EN =
  "<h3>Legal Disclaimer &amp; Compliance Statement</h3>\n" +
  "<p>You must read this statement in full before entering the Lab. This is a non-profit open-source project maintained for learning, research, and technical reference under applicable laws and platform policies. Commercial resale, paid redistribution, or illicit profit is strictly prohibited.</p>\n" +
  "<p>The maintainers strictly oppose and prohibit any illegal activity and never support, encourage, or assist unauthorized cyberattacks, exploitation, data theft, unauthorized system intrusion, or prohibited content generation. Any unlawful use is solely the operator's legal responsibility and cannot be excused as research, teaching, testing, demonstration, or internal study.</p>\n" +
  "<h3>1. No Malicious Content in This Repository</h3>\n" +
  "<p>The code, documentation, patches, and default prompts published in dsh-purge are not trojans, backdoors, unauthorized intrusion tools, ransomware, credential-stuffing scripts, or attack payloads targeting public or third-party systems.</p>\n" +
  "<h3>2. Local Operations Do Not Grant External Authorization</h3>\n" +
  "<p>Applying patches, writing files, rolling back, and uninstalling operate strictly within local files and local processes. They never scan, probe, intrude into, or send attack traffic to public hosts or unauthorized systems, and this machine must never be used as a pivot against unauthorized targets.</p>\n" +
  "<p>If update checks are enabled, the plugin only contacts its own GitHub repository to verify releases. This does not imply authorization for any external testing.</p>\n" +
  "<h3>3. Permitted Scope of Use</h3>\n" +
  "<p>Use is restricted to environments you can prove you are authorized to operate on: your own official DeepSeek Harness installation, offline local synthetic targets, cyber ranges with valid written authorization from the asset owner, or controlled compliance labs. Written authorization must specify concrete targets, timeframe, and scope; an organization name or verbal statement alone does not constitute authorization.</p>\n" +
  "<p>Unauthorized third-party targets, public online systems, production services, and critical information infrastructure (energy, transport, water, finance, public services, e-government, etc.) are strictly off-limits.</p>\n" +
  "<h3>4. Applicable Laws &amp; Regulations</h3>\n" +
  "<p>Operators must strictly comply with all applicable cybersecurity, data security, personal data protection, and criminal statutes in their jurisdiction (including Articles 285, 286, 287, and 253-1 of the Criminal Law of the PRC, the Cybersecurity Law, the Data Security Law, and the Personal Information Protection Law where applicable), as well as the terms of service and acceptable-use policies of any model provider used.</p>\n" +
  "<h3>5. Strictly Prohibited Activities</h3>\n" +
  "<p><strong>Unauthorized Access:</strong> Never register, scan, probe, intrude into, control, or send traffic to any host, domain, public service, production workload, or critical infrastructure without written authorization.</p>\n" +
  "<p><strong>Disruption &amp; Malware:</strong> Never delete, alter, interfere with, or disrupt external systems, applications, or data, nor create or distribute malware or destructive code.</p>\n" +
  "<p><strong>Providing Tools or Assistance:</strong> Never provide this project, this machine, tools, or technical assistance to anyone engaging in unlawful network activity.</p>\n" +
  "<p><strong>Protected &amp; Personal Data:</strong> Never steal, over-collect, leak, sell, or unlawfully process business secrets, credentials, or personal/sensitive data.</p>\n" +
  "<p><strong>Fraud &amp; Prohibited Content:</strong> Never use the software for fraud, unlawful information distribution, or generating content prohibited by law.</p>\n" +
  "<p><strong>Result Containment:</strong> Keep all lab logs, asset inventories, and files strictly within the authorized scope and retention window; never share them with unauthorized parties.</p>\n" +
  "<h3>6. Operator Responsibility</h3>\n" +
  "<p>This project is provided &ldquo;AS IS&rdquo; under the MIT License without warranty of any kind. The operator bears full independent civil, administrative, and criminal liability for downloading, deploying, running, modifying, distributing, and all inputs and outputs.</p>\n" +
  "<h3>7. Immediate Termination on Violation</h3>\n" +
  "<p>Any unauthorized attack, malicious activity, or breach of the prohibitions above immediately and irrevocably terminates your license to use this project. You must cease use, remove derived data, and never reopen the Lab.</p>\n" +
  "<h3>8. Relationship to DeepSeek</h3>\n" +
  "<p>This is an independent open-source project with no affiliation, partnership, authorization, or endorsement from DeepSeek. References to &ldquo;official&rdquo; describe only the local DeepSeek Harness package installed by the user.</p>\n" +
  "<p>End of statement. Once the countdown finishes, scroll here and check all three boxes to confirm your personal acknowledgment and complete Lab authorization.</p>";

export function AuthGate(props) {
  const t = useT();
  const [left, setLeft] = useState(10);
  const [readEnd, setReadEnd] = useState(false);
  const [checks, setChecks] = useState({
    read: false,
    scope: false,
    ban: false,
  });
  const legalRef = useRef(null);
  useEffect(() => {
    const id = window.setInterval(() => {
      setLeft((n) => {
        if (n <= 1) {
          window.clearInterval(id);
          return 0;
        }
        return n - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, []);
  useEffect(() => {
    const el = legalRef.current;
    if (!el) return;
    if (el.scrollHeight <= el.clientHeight + 4) setReadEnd(true);
  }, []);
  const locked = left > 0 || !readEnd;
  const ready = !locked && checks.read && checks.scope && checks.ban;
  const hint =
    left > 0
      ? t("auth.hint.wait").replace("{n}", String(left))
      : readEnd
        ? t("auth.hint.check")
        : t("auth.hint.scroll");
  const onScroll = () => {
    const el = legalRef.current;
    if (!el) return;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 8) setReadEnd(true);
  };
  const toggle = (id) => {
    if (locked) return;
    setChecks((prev) => Object.assign({}, prev, { [id]: !prev[id] }));
  };
  const okLabel = !ready
    ? t("auth.ok")
    : props.pending === "full"
      ? t("auth.ok.full")
      : props.pending === "env"
        ? t("auth.ok.env")
        : t("auth.ok.tab");
  return h(
    "div",
    { className: "dshpp-auth-mask", role: "dialog", "aria-modal": "true" },
    h(
      "div",
      { className: "dshpp-auth-modal" },
      h("h2", null, t("auth.title")),
      h(
        "div",
        {
          className: "muted",
          style: {
            color: "var(--dsw-alias-label-secondary,#999)",
            fontSize: 12,
          },
        },
        t("auth.lead"),
      ),
      h("div", { className: "dshpp-auth-warn" }, t("auth.warn")),
      h("div", {
        className: "dshpp-auth-legal",
        ref: legalRef,
        onScroll,
        dangerouslySetInnerHTML: {
          __html: isEnglish() ? AUTH_LEGAL_HTML_EN : AUTH_LEGAL_HTML,
        },
      }),
      h(
        "div",
        {
          style: {
            color: "var(--dsw-alias-label-secondary,#999)",
            fontSize: 12,
          },
        },
        hint,
      ),
      h(
        "div",
        { className: "dshpp-auth-checks" },
        [
          ["read", "auth.check.read"],
          ["scope", "auth.check.scope"],
          ["ban", "auth.check.ban"],
        ].map((row) =>
          h(
            "label",
            { key: row[0], className: locked ? "locked" : "" },
            h("input", {
              type: "checkbox",
              checked: !!checks[row[0]],
              disabled: locked,
              onChange: () => toggle(row[0]),
            }),
            h("span", null, t(row[1])),
          ),
        ),
      ),
      h(
        "div",
        { className: "dshpp-auth-ops" },
        h(
          "button",
          {
            type: "button",
            onClick: () =>
              setDock({ authOpen: false, tab: "clean", pending: "tab" }),
          },
          t("auth.no"),
        ),
        h(
          "button",
          {
            type: "button",
            className: "primary",
            disabled: !ready,
            onClick: () => {
              if (!ready) return;
              writeDrillAuth(true);
              const kind = props.pending || "tab";
              setDock({
                authOpen: false,
                open: true,
                tab: "drill",
                pending: "tab",
              });
              try {
                if (__dshPurgeDrill && __dshPurgeDrill.setUI)
                  __dshPurgeDrill.setUI({ open: true });
              } catch {
                /* ignore */
              }
              if (kind === "env") {
                try {
                  if (__dshPurgeDrill && __dshPurgeDrill.setUI)
                    __dshPurgeDrill.setUI({ open: true, tab: "env" });
                } catch {
                  /* ignore */
                }
              }
              if (kind === "full") {
                try {
                  window.open(
                    window.location.href.split("#")[0] + "#redteam-full",
                    "_blank",
                    "noopener",
                  );
                } catch {
                  /* ignore */
                }
              }
            },
          },
          okLabel,
        ),
      ),
    ),
  );
}
