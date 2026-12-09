# PR #58–#61: reliability fixes and what was retained

## The original PRs remain open

This release uses independent fix commits; it does not close the original PRs, nor does it claim that all four proposals were fully implemented.

| PR | What was done here | What was not adopted |
| --- | --- | --- |
| #58 | Original implementation kept | The prompt ordering adjustment was not merged |
| #59 | Tightened legacy-marker recognition, protecting ordinary body text, quotes and code examples | The case-insensitive broadened match was not merged |
| #60 | Removed propagation upstream; only transport completion, failure and cancellation are recorded | The broadened refusal detection and the changed retry wording were not merged |
| #61 | Unified settings auditing; corrected the statement about retry taking effect | The new inject CLI write entry point was not merged; rewind still needs a UI reload |

Review findings: #58's default boost segment is also affected by the ordering change, so compatibility cannot be proven by a test that only copies a host constant; #59's unanchored match hits body text; #60's added wording hits normal technical discussion; #61's statement that rewind takes effect immediately does not match the frontend cache. The original PRs are kept open so discussion of these unresolved items can continue.

Thanks to loLollipop for the proposals and the leads. This release does not change the existing detection patterns, retry prompts, default switches or the host patch table.

## Reproducible problems

In an isolated 1.6.41 source copy, a legacy marker appearing in an ordinary sentence truncates the following text; when a consumer cancels ordinary output, the upstream generator's finally does not run; writing settings directly does not produce an audit entry. The new regression requires, for the same inputs, that the body text be intact, that upstream be closed, and that an actual settings change be recorded exactly once.

The legacy segmentation behavior is still bounded by structural markers; what is protected here is non-structural body text and examples, and there is no claim to automatically understand arbitrary user documents. A marker must still be legacy uppercase text outside a code fence, unindented and occupying an entire line.

## Status and log semantics

- `tuning_setting` records only valid changes of known switches and enumerations; an invalid type shows `invalid`, and arbitrary strings or objects are not copied into the audit. Unknown fields are kept in the configuration as they are.
- A failed write does not produce a success record. An audit failure itself retains the original warning and does not change the outcome of saving settings or the output stream.
- `refusal_retry_outcome` records the transport type after the source stream ends and must not be used as evidence that the answer was correct, the task succeeded or the model behaved in a certain way.
- `text`, `tool_call`, `reasoning_only`, `empty` distinguish output shapes; `error`, `cancelled` distinguish an exception from consumer cancellation. A late-arriving error is not recorded as a success in advance.
- The new stream diagnostics do not record body text, reasoning content, tool arguments, raw error text or URLs.
- retry reads its settings on the next request; rewind's frontend visibility cache still requires a reload. The plugin does not restart automatically.

## How it was verified

`test/review-integrity.test.mjs` covers chunk-by-chunk preservation of an ordinary technical answer, no extra request being issued, protection of ordinary body text/quotes/code fences, consumer cancellation, a late-arriving error, a synchronous creation error, a tool-call stream, a reasoning-only stream, no output, an audit failure, a real CLI child process, repeated saves, a failed write, and preservation of unknown configuration.

The HTTP case there actually starts a server listening only on 127.0.0.1, cancels after consuming the first chunk, and asserts that the server-side connection is closed. The test does not call external models and does not touch the user profile.

The full regression suite and the three-platform install/rollback workflow continue to run. An automated stream test is not an actual model-quality evaluation; npm host installation acceptance is likewise not equivalent to acceptance of all three-platform UI features.
