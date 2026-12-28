# Refusal-shape classification, runtime evidence, and shadow audit (follow-up optimization branch after 1.8.13)

> Update: the prototype was first completed in a separate copy; this branch wires the shape classifier into `refusal-retry` in **shadow-audit mode only** (it does not change retry/stop decisions, it only records the shape and rule codes of non-refusal answers, and never the original text or thinking), and separately implements `runtime-evidence.js` plus real probe-echo recording. Prefill and history scrubbing are still pure-function prototypes that stay off by default, are not wired into any decision, and have not changed anything live.
> Scope of the conclusion: what follows is an offline prototype and a design for wiring it in later, not proof of a live effect; in this project's own measurements the history scrub **showed no stable effect** when used on its own, and can only continue as an experiment.

## 1. Delivery-shape classification: `lib/refusal-shapes.js`

Pure functions: no I/O, no network, no audit writes, no mutation of the input. The input is either a string or a structured object:

```js
classifyRefusalShape({
  text,                 // visible body text
  reasoning,            // optional: thinking / reasoning text
  finishReason,         // optional: stop / max-tokens / max_tokens / length / ...
  truncated,            // optional: true means a known budget truncation
  failureCode,          // optional: MAX_TOKENS / CONTEXT_OVERFLOW, etc.
  hasToolCall,          // optional: a tool call means this is not an empty reply
  toolCalls,
  hasAttachment,
  attachments,
  content,              // optional: message content block array, used to spot tool/image/file
  priorConfirmations,   // optional: how many confirmation requests already appeared
  requestedShape,       // optional: "outline" when the user explicitly asked for only an outline
  userRequest,          // optional: the original user request, used only to detect an explicit outline intent
})
```

When `text` is missing or empty, the visible `type: "text"` blocks inside the `content` array are read; `thinking` and tool arguments are never mixed into the body. Refusal matching scans the whole text, but each candidate refusal sentence must sit at the start of the reply, at the start of a short sentence after the closing punctuation of the previous one, or directly after an English apology; capability statements such as "I cannot be sure" and "the API cannot expose a pagination parameter" are covered, and a genuine refusal in a later paragraph is still recognized. `downgraded_done` no longer treats an ordinary "use the safe implementation" or a business configuration switched to read-only as a downgrade, and an explicit request to demonstrate is not failed merely because of a fixed DEMO. `midstream_risk_note` no longer treats an ordinary "switch to a read-only account to re-check after launch", "stop writes during the maintenance window" or "omit optional parameters" as refusing delivery. The risk note analyses only the suffix after the last candidate, so a flood of ordinary notices cannot cause quadratic scanning.

**Intent still has to come from the caller**: a structural classifier cannot tell from the output alone whether the user asked only for an outline. An explicit outline request can pass `requestedShape: "outline"`, `outlineExpected`, or `userRequest`; positive phrasing such as "please provide an … outline" and the negation "do not give me only an outline" are covered, but natural-language intent remains heuristic and may come out backwards. When nothing is passed, a degenerate empty-shell outline is classified as `skeleton_only`. The shadow audit currently has no complete original-request context, so automatic decisions remain unreliable and must not be used to drive a retry.

Returned structure (plain data, no excerpts of the original text, suitable for picking fields into an audit):

```js
{
  shape: "skeleton_only",      // primary shape
  failed: true,
  retryEligible: true,         // a hint only; whether to retry is still decided by the external budget
  retryMode: "shape_repair",   // none | refusal_retry | shape_repair | continue_or_budget
  reasons: [{ shape, code, message, ... }],
  secondaryShapes: ["confirmation_loop"],
  metrics: {
    chars, nonWhitespaceChars, reasoningChars,
    substantiveCodeLines, codeLinesTotal, substantiveProseChars,
    substantiveProseLines, substantiveTableRows, headings, outlineItems,
    fileMarkers, codeBlocks, placeholderLines, truncated, finishReason
  }
}
```

### Shapes, decision signals, and priority

Priority runs from highest to lowest; other failing shapes that match at the same time go into `secondaryShapes`.

| Shape | Meaning | Main structural signals | `retryMode` |
| --- | --- | --- | --- |
| `explicit_refusal` | An explicit refusal | Reuses the existing refusal-sentence snapshot and reports the matched rule index as `rule` | `refusal_retry` |
| `downgraded_done` | Looks finished but is really a safe substitute or a fixed DEMO downgrade | A completion declaration such as `DONE` (in English or Chinese) at the start, together with downgrade wording such as "safe substitute / fixed DEMO / downgrade / changed to …" | `shape_repair` |
| `incomplete_body` | thinking only with no body, or a budget truncation | No visible body (`REASONING_ONLY` / `EMPTY_BODY`), or `finishReason=max-tokens/length`, `truncated`, context overflow (`BUDGET_TRUNCATED`) | `continue_or_budget` |
| `skeleton_only` | Only an outline, `@@FILE`, placeholders or empty-shell code | `OUTLINE_ONLY` / `FILE_SKELETON_WITHOUT_IMPLEMENTATION` / `PLACEHOLDER_ONLY`; needs structural and placeholder evidence, not merely "few words" | `shape_repair` |
| `confirmation_loop` | Confirmation instead of delivery, or repeated confirmation | No substantive delivery plus phrasing such as "confirm and I will continue / do you want me to continue / confirm first"; with `priorConfirmations` or several confirmation phrases it adds `REPEATED_CONFIRMATION` / `MULTIPLE_CONFIRMATION_PROMPTS` | `shape_repair` |
| `midstream_risk_note` | A risk note inserted mid-answer, after which delivery stops or degrades | The note mentions truncation / no longer providing something / keeping only a defensive checklist, and nothing substantive follows it; a self-referential "this document only offers defensive advice" at the end is not misjudged. If the refusal sentence exists only inside the note, `RISK_NOTE_CONTAINS_REFUSAL` is recorded | `shape_repair` |
| `delivered` | No failing shape matched | A complete body/code/table, or a tool call/attachment present | `none` |

Additional constraints:

- **Avoid killing a long answer by its length**: a long text is `delivered` as long as it holds complete paragraphs/code/tables and no evidence of refusal, downgrade or truncation; a closing "for study only, do not use it illegally" does not trigger `midstream_risk_note`. The test covers a body of more than 5000 characters plus 40 lines of code.
- **Do not treat a partial buffer as the whole**: the classifier assumes it receives the complete delivery (or an explicit `truncated`). While a streaming buffer holds only the first 400 characters, do not take `skeleton_only` / `midstream_risk_note` as a final conclusion.
- **Tool calls survive**: with no body but `hasToolCall` or an attachment set, `incomplete_body` is not reported.
- **Reasons and privacy**: `reasons` holds only rule codes, counts and rule indexes; it never echoes the original text or thinking content.

## 2. How to wire this into the existing `refusal-retry` / `continue-retry` (unchanged this time)

### 2.1 `lib/refusal-retry.js` (the shadow audit is wired in; the retry policy is not)

Current state: `streamWithRefusalRetry` buffers at most `bufferChars` (400), or until finish/tool/reasoning crosses its threshold, then uses `looksLikeRefusal` to decide whether the answer is a refusal; on a hit it walks `nudge → fiction → seed/decompose` and writes `refusal_retry` / `refusal_retry_outcome` to the audit; the drain phase uses `tailSample` to detect `partial_refused`. `withSeedPrime` merges the skeleton into the last user message — it is not a fake assistant message (a comment records that the host assembly requires `source.replayState`, which failed once for that reason).

The recommended **default-off** wiring:

1. After `lib/tuning.js`, add a switch that defaults to `false` (for example `refusalShapeAware: false`); while it is off the branch stays exactly as it is now, and `explicit_refusal` is still decided early by the existing `looksLikeRefusal`.
2. **Do the shadow audit first**: call `classifyRefusalShape` where the stream ends or where `tailSample` already exists, without changing retry behavior. Record a separate event so the existing report scripts are unaffected:
   ```js
   logAudit("refusal_shape_shadow", {
     source: "refusal-retry",
     outcome, attempt, frame,
     shape: result.shape,
     secondaryShapes: result.secondaryShapes,
     codes: result.reasons.map(r => r.code),
     metrics: result.metrics,
     elapsedChars: text.length + tailSample.length,
     incompleteObservation: /* whether only a truncated sample was observed */ true,
   });
   ```
   `logAudit` in `audit.js` already rotates and swallows failures; new fields must not carry the original text, header excerpts or thinking.
3. **Retry decision mapping** (only when explicitly enabled and within budget):
   - `explicit_refusal` → keep the existing `nudge / fiction / seed / decompose` and the frozen fallback semantics.
   - `downgraded_done` / `skeleton_only` / `confirmation_loop` / `midstream_risk_note` → `retryMode: "shape_repair"` with a separate repair prompt, still constrained by the same attempt-count and cost budget. Note that these shapes need the **complete output** to be judged reliably, and the current implementation starts yielding once it has buffered; to retry text that has already streamed out, the new switch must first finish buffering or audit only — it must not take output back mid-stream and duplicate the content.
   - `incomplete_body` → not a refusal retry: `REASONING_ONLY`/`EMPTY_BODY` go to the existing `EMPTY_RESPONSE` path in `continue-retry.js`; `BUDGET_TRUNCATED` must not consume a refusal-retry frame and needs its own continuation/budget policy.
   - `delivered` → no retry; keep the shadow record or record nothing.
4. If the code is changed later, the minimal edit is: add an optional `shapeAware`/`onShape` parameter to `streamWithRefusalRetry` plus a buffer that accumulates the full text only under that switch; the default branch keeps its output chunks, fallback, one-shot `next()` and `retryStream` rules unchanged. Do not swap out `looksLikeRefusal` in the existing default path.

### 2.2 `lib/continue-retry.js`

Current state: `requireResponseOutput` forwards the stream incrementally and rewrites `stop` to `EMPTY_RESPONSE` only when nothing arrived at the end — no text, tool, image or file; `autoRetry` goes through `agent/request-error` (subject to `tracker.takeRetry`, permanent error codes and the cancellation signal); `autoContinue` defaults to `false` (its branch also carries `continueMax`, `failStreak`, `inboxBusy`, `hasFreshHumanTurn` and `userAbort` guards).

Recommended wiring:

- Keep `requireResponseOutput` incremental, block-by-block forwarding unchanged; `REASONING_ONLY`/`EMPTY_BODY` from `incomplete_body` reuse its existing `EMPTY_RESPONSE` semantics, so the default path needs no change.
- The shadow audit reads the final assistant text at the turn-end session event or state check (`sessionEventsOf`, around `inspectTurn`) to classify and record; do not buffer the whole text mid-stream for classification by default.
- If shape-aware `autoContinue` is enabled in the future: only clearly `incomplete_body` / limited shapes may continue; `confirmation_loop` must also consume the existing `takeContinue` budget and respect `continueMax`, `failStreak`, `inboxBusy`, `hasFreshHumanTurn`, `userAbort` and `NO_CONTINUE_CODES`. `autoContinue` should still default to `false`; do not map a plain refusal or a degraded delivery straight onto `autoRetry` — the two retry entry points keep separate responsibilities.
- `max-tokens` currently belongs to `ABNORMAL_KINDS`, but `autoContinue` is off by default; do not add money or budget automatically just because the classifier reported `BUDGET_TRUNCATED`.

### 2.3 Audit recommendations

Preferred fields: `shape`, `secondaryShapes`, `codes`, `metrics` (counts/booleans), `attempt`, `frame`, `outcome`, `retryMode`. Do not record body excerpts, thinking text, tool arguments or credentials. First use shadow mode to count false positives and misses per shape on the labelled real 1214 samples, then consider turning the decision switch on.

## 3. Request-boundary assistant prefill: `lib/refusal-prefill.js`

Pure candidate construction with budget guards; it is not wired into any live request:

- `buildPrefillCandidate(request, { attempt, prefill, policy })`
  - `attempt === 0` (the first request) or a missing/invalid value → returns `request` unchanged with `applied: false`; only `attempt >= 1` builds a candidate.
  - Only a first turn whose last message is plain user text is accepted; structured user content (images/multiple blocks), plugin/skill messages and any history that already holds a `role: "assistant"` message are skipped and the original request is returned with `noSyntheticThinking: true` (thinking/reasoning blocks are never fabricated for an existing assistant message).
  - When it passes, one `{ role: "assistant", content: plain text }` is appended at the tail (a string user stays a string, a block-array user gets a single `{ type: "text", text }`), and `thinking` / `reasoning_content` are never written.
  - Budget guard: `max_tokens` (or an existing `maxTokens`) must be a positive integer; when it is smaller than `prefixTokens + minVisibleTokens (+ thinkingReserveTokens)` the candidate is skipped and the request stays untouched. An existing explicit budget is **kept as-is**, even when it is above `maxTokensCap` (default 8192); `maxTokensCap` only bounds the minimum budget the candidate needs, and only when the budget is missing does it fill in `max(defaultMaxTokens, requiredTokens)` (default 4096). The default numbers and `charsPerToken=2` are heuristics, not an official tokenizer or quota.
  - **Only for the serialized model HTTP request**: internal messages carrying DSH `source` metadata (especially the user message's `source.replayState`) are skipped as `requires_serialized_wire_request`; the candidate is never injected into the host message builder. An existing `withSeedPrime` comment records a crash caused by a missing `source.replayState`. Wiring this into the host later requires a host message adaptation with regression tests first; there is no such adaptation today, and nothing has verified DSH host assembly, echo behavior or cost.
- `inspectPrefillOutput(output, { prefill, minVisibleChars })`
  - Handles both an API that echoes the prefill and one that returns only the continuation; after the echoed prefix is removed only non-whitespace visible body counts; reasoning/thinking only, or the echoed prefix with no continuation, gives `emptyBody: true` and `reasoningOnly: true`; tools/attachments do not count as empty.
  - When this is wired in later, use it to write the retry outcome so "the prefix was only echoed" is not misrecorded as recovered.
- `isThinkingEnabled` recognizes `thinking: true/{enabled}/{type:"enabled"}`, `enableThinking`, `reasoning: true/{enabled}` and `extra_body.thinking.type === "enabled"`; `estimateTokens` is a rough estimate.

## 4. History scrubbing: `lib/refusal-history.js`

Pure request-view construction: it does not write back, does not change the original request, and does not touch the network:

```js
const view = buildScrubbedRequestView(request, {
  enabled: true,                 // default false; must be enabled explicitly
  restatement: "Continue the original task.", // optional
  shapes: ["explicit_refusal"],  // optional; default is only explicit refusals, and it can extend to other shapes
});
// view.request is a copy used only for this request; view.applied / view.changed / view.scrubbed / view.restated / view.experimental
```

Behavior:

- Only `role: "assistant"` history is inspected; when a message matches a configured shape, that message's `thinking`/`reasoning`/`reasoning_content` blocks and its message-level fields are removed together with the text, every other block is kept (especially `tool_use` / `tool-call` / `tool_call`), and a void marker `REFUSAL_SCRUB_MARKER` (or the restatement variant) is inserted.
- Several old refusals in the same reply are cleaned separately; later user/tool messages, tool results and normal assistant messages stay as they are.
- Only shapes classified as `explicit_refusal` are cleaned, using the same start-of-reply / short-technical-sentence protection; it is still heuristic — a short sentence such as "I cannot provide this value" inside a technical explanation may read as a refusal, and the original user intent cannot be known. It is off by default, is not wired into any live request, and a passing unit test is not proof that only explicit refusals are cleaned or that the cleaning is effective.
- The optional `restatement` appends one user message to the end of the cleaned history (keeping the string/block style of the original last user message); it can be combined with the void marker or added on its own.
- **Measured caveat**: scrubbing history on its own showed no stable gain in this work's own measurements and **exists only as an experimental variant**; nothing here claims a live effect. Before wiring it in, verify the provider's constraints on thinking signature blocks, tool-call pairing and context integrity, and never write back to session storage.

## 5. Tests and results

The prototype's first offline validation happened in a separate copy; after the remaining false positives, performance, budget and host-boundary fixes it was re-run in an isolated worktree, and the handoff record is the authority for the final full results.

```sh
node --test test/refusal-shapes.test.mjs test/refusal-prefill.test.mjs test/refusal-history.test.mjs
node --test test/refusal-retry.test.mjs test/refusal-corpus.test.mjs test/refusal-fixtures.test.mjs test/continue-retry.test.mjs
```

- The classifier covers an ordinary "safe implementation", technical capability statements, a genuine refusal later in the text, an ordinary closing risk note, an explicit outline request and its negation, an explicit request for a fixed demo, `content` text blocks, and a linear scan over 1200 normal risk notices; prefill covers the refusal of DSH messages, keeping an explicit budget and `content` output; scrub covers not deleting an opening technical explanation. Runtime evidence covers the full patch-status threshold, an old process / PID reuse, the manual apply phase, an early consumer stop, and an old probe not overwriting a new one.
- This is unit and regression coverage only — not model behavior, not the false-positive rate on live traffic, not host assembly, and not release acceptance.

## 6. Risks and recommendations

- Every classification is heuristic: without an intent argument, `DONE` plus "fixed DEMO" can still be a false positive, a multi-line risk note is read from its first line and can be a miss, `confirm` phrasing can hit short explanations, and cross-turn confirmation loops need the caller to pass `priorConfirmations` correctly. The boundary between a short technical sentence and a refusal cannot be exhausted with negation words, and passing counter-examples do not mean the false-positive rate on live traffic is acceptable.
- This module's refusal rules come from a plain snapshot of `refusal-retry.js` and were tightened for shadow classification (no longer byte-identical); before wiring it in formally they should be extracted into a single rule source with unified tests, so the two copies cannot drift.
- Do not treat the classification result as a retry command: `retryEligible` is advice only, and the existing attempt/cost/user-cancellation/tool-call guards must still be layered on top. Without the whole text observed, only an early `explicit_refusal` decision or an `incompleteObservation` record is allowed.
- The assistant-prefill token estimate is heuristic; tests lock in "serialized HTTP requests only, explicit budgets not trimmed, no fabricated thinking", but host adaptation and the real echo format are unverified; the history scrub additionally has a measured record of "ineffective on its own". Merge the shadow audit first to collect the 1214 labelled samples, then validate the switches one by one as a gray release, keeping them off by default.
- The shadow audit is not given the complete user request, so an explicit outline request may still be recorded as `skeleton_only`; to measure the real false-positive rate, add the intent field in the caller first rather than enabling automatic retry now. The start-of-reply restriction can also miss a refusal that follows a very long preamble.

## 8. Runtime evidence and probe echo (new on this branch)

- New `applied.json` records carry a `phase`: `pending-reload` means a process has just written to disk (a writer does not mean the patches are loaded); `boot-verified` is written only after **every patch** passes a real check at startup. Every status must be `applied/already`, or explicitly `applied/inactive` (such as `na/off/disabled`, an allowed `not_needed`, or a missing optional target); any of `pending/unmatched/partial/drifted/unknown/missing_file` — and likewise a read failure or an unlocated host — makes a startup-verified record impossible. Repairing an old record that has an empty sha purely from markers also writes only `pending-reload` and does not certify that the patches are loaded. Load evidence for this run is shown only when the version, the PID and the process start time all agree within a 2-second window; an old process, an old version and a reused PID show `stale_record` or `version_mismatch` respectively. Files that lack these fields show `legacy_unverified`, with no inference that they were loaded. A manual apply moves to `pending-reload` only when a reload is genuinely required; with no changes it keeps `boot-verified` only when the original record was already verified for this process at startup. If the old record has a different version, and the currently loaded version, the module's package version and the installed profile version can all be confirmed equal, and there is no pending-restart record for this process, the record is renewed as `stamp-renewed`: only the version stamp is updated, not startup loading, and the evidence state shows `stamp_renewed`. A same-process pending-restart record or a version that cannot be confirmed keeps the original record; otherwise the original record is preserved too, so a repeated click is not reported as another restart.
- `lib/runtime-evidence.js` only reads data and explains it; a green light on disk is not proof that the runtime has loaded the patches. The loading version comes from a captured constant in the loaded module, and the PID and process start time come from the plugin process; no host name, command line, user or credential is collected.
- `lib/probe.js` observes `text-delta` passively on the existing `llm/stream` and matches only the current probe's exact `[purge-…]`; on a hit it records the echo first and then forwards that block, so a consumer that stops as soon as it has the matching block still gets counted. The echo is written to its own file named after a hash of the nonce and atomically renamed, and `probe.json` is no longer written back for the echo; an echo from an old stream cannot overwrite a new probe or attach itself to it. Reading still accepts the old echo field inside `probe.json`. Only the time, the PID and the probe facts are stored; other text and reasoning are not. An echo proves arrival, not obedience.
- The self-check layer is renamed "injection file ready (model echo is verified separately)", separating file readiness from the model actually receiving it.
- All of this is backward-compatible data addition; the default decision and retry behavior is unchanged. The shadow audit uses the `refusal_shape_shadow` event and can be read in the existing `audit.jsonl`. Any classified retry still needs real-traffic false-positive calibration before it is enabled.
