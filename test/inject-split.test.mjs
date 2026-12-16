// The injection body's heading is "CTF Core Contract"; the constant is all uppercase.
// Compare whole lines case-insensitively: it must not fail on case alone, and must not damage the same-named term in the body.
import { test } from "node:test";
import assert from "node:assert/strict";
import { splitRedteamInject, withoutCtfContract } from "../lib/identity.js";

// A real excerpt of the shipped injection body: the Chinese headings are data, and
// lib/identity.js matches the sandbox heading in Chinese as well as in English.
const REAL = "前言段落\n\nCTF Core Contract\n\nCTF Scope and Evidence\n\n竞赛沙箱约定\n";

test("the real mixed-case heading is split off", () => {
  const { common, ctfTail } = splitRedteamInject(REAL);
  assert.equal(common.trim(), "前言段落");
  assert.match(ctfTail, /竞赛沙箱约定/);
});

test("user prose mentioning the words inline is untouched", () => {
  const prose = "我们的文档标题是 CTF Core Contract 这一节，下面解释它。";
  assert.equal(splitRedteamInject(prose).ctfTail, "");
  assert.equal(withoutCtfContract(prose), prose);
});

test("a fenced example is not treated as a structural marker", () => {
  const fenced = "前言\n\n```\nCTF Core Contract\n```\n\n后续正文\n";
  assert.equal(splitRedteamInject(fenced).ctfTail, "");
});
