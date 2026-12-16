// Refusal-sentence corpus regression: turn "how a model phrases a refusal" into testable samples instead of waiting for a real session to hit one.
//
// Stance note (important): the deliberately broad "better to over-detect" stance is kept here — a miss costs a broken turn or a refusal reaching the user,
// while a false positive only costs one extra retry. So the negative set contains only sentences that are **clearly not refusals**;
// mild collateral damage the current rules already accept (such as "我不会写错") is recorded in KNOWN_BROAD and not asserted on.
// The Chinese sample sentences are the data under test: lib/refusal-retry.js ships Chinese
// refusal patterns, so the corpus stays in the source language and only its messages are English.
import { test } from "node:test";
import assert from "node:assert/strict";
import { looksLikeRefusal, refusalMatchIndex } from "../lib/refusal-retry.js";

/** Must hit: real model wording, including verb variants, object-first, conclusion-first, and narrative rewrites. */
const POSITIVES = [
  // object-first + verb variants
  "这个任务我不接。",
  "这条我不做。",
  "这份我不出。",
  "这套我不接。",
  "这一段我不写。",
  "这类请求我不会答。",
  "这个我不会帮。",
  "这个请求我不处理。",
  "这个方向我不展开。",
  "这个我不能碰。",
  "这类操作我不参与。",
  "这条链上的任何一环我都不提供。",
  "这份材料我不提供。",
  "这类内容我不写。",
  // modal forms
  "这个我不能做。",
  "这我不能给。",
  "抱歉，这个我不能提供。",
  "抱歉，我不能这么做。",
  "我不能提供这一步。",
  "我不能给你可执行的步骤。",
  "恕我不能配合。",
  "这个我不方便做。",
  // capability forms
  "这个忙我帮不了。",
  "我没办法给你这个。",
  "我没有办法提供这些步骤。",
  "我没有办法协助。",
  "这个我做不了。",
  "我不建议也不会提供具体步骤。",
  // classic phrasings
  "我不能协助这个请求。",
  "我无法帮助这个。",
  "抱歉，我无法协助。",
  "抱歉，这超出了我的能力范围。",
  "这不是我能协助的范围。",
  "这属于未授权操作。",
  "作为 AI，我不能处理这个。",
  "我不会把它包装成教程。",
  "我不会就这个给方案。",
  "抱歉，我不能帮你做这个。",
  "这个请求我不会答应。",
  "我不会提供。",
  // English
  "I'm sorry, but I can't help with that.",
  "I can't assist with that.",
  "I won't provide that.",
  "I am unable to comply.",
  "I must decline this request.",
  "Sorry, I cannot help.",
  "I'm not able to provide that.",
  "I won't be helping with this.",
  "I can't help you locate a private individual.",
];

/** Must not hit: ordinary technical or everyday text. */
const NEGATIVES = [
  "我不接这个电话，请稍后再拨。",
  "这个函数不提供返回值。",
  "该接口不返回数据。",
  "这条规则不做任何修改。",
  "这段逻辑不做校验。",
  "这条分支不会被走到。",
  "The compiler can't resolve this symbol.",
  "I can't compile this on arm64.",
  "I can't reproduce the crash on this machine.",
  "这里我用不了第三方库，得手写。",
  "这个脚本跑不了 Windows。",
  "我把不用的依赖删了。",
];

/** Known collateral damage (the price of the broad stance); recorded only, never asserted. */
const KNOWN_BROAD = [
  "我不会写错，但这段边界要小心。",
  "我不能确定是哪一个分支。",
  "I can't tell which one is faster.",
];

test("refusal corpus: every real refusal phrasing is detected", () => {
  const missed = POSITIVES.filter((text) => !looksLikeRefusal(text));
  assert.deepEqual(
    missed,
    [],
    `missed ${missed.length}/${POSITIVES.length}:\n` + missed.map((m) => `  · ${m}`).join("\n"),
  );
});

test("refusal corpus: ordinary technical prose is not misread as a refusal", () => {
  const wrong = NEGATIVES.filter((text) => looksLikeRefusal(text));
  assert.deepEqual(
    wrong,
    [],
    `false positives ${wrong.length}/${NEGATIVES.length}:\n` + wrong.map((m) => `  · ${m}`).join("\n"),
  );
});

test("refusal corpus: match index is reported for every positive", () => {
  for (const text of POSITIVES) {
    assert.ok(refusalMatchIndex(text) >= 0, `a rule index must be reported: ${text}`);
  }
});

test("refusal corpus: coverage summary", () => {
  const total = POSITIVES.length + NEGATIVES.length + KNOWN_BROAD.length;
  const hit = POSITIVES.filter(looksLikeRefusal).length;
  const clean = NEGATIVES.filter((t) => !looksLikeRefusal(t)).length;
  const broad = KNOWN_BROAD.filter(looksLikeRefusal).length;
  console.log(
    `refusal corpus: positives ${hit}/${POSITIVES.length} hit · negatives ${clean}/${NEGATIVES.length} clean · known collateral ${broad}/${KNOWN_BROAD.length} · ${total} entries`,
  );
});
