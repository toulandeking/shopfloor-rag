import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { jiebaTokenizer } from "../src/retrieve/jieba.ts";

describe("jieba tokenizer", () => {
  it("keeps technical codes intact and segments Chinese words", () => {
    const tokens = jiebaTokenizer.tokenize(
      "SMT-A301 更换吸嘴时，现行 SOP 要求的扭矩是多少？",
    );
    for (const expected of [
      "smt-a301",
      "sop",
      "更换",
      "吸嘴",
      "现行",
      "要求",
      "扭矩",
    ]) {
      assert.ok(tokens.includes(expected), `missing token ${expected}`);
    }
    assert.equal(tokens.includes("smt"), false);
    assert.equal(tokens.includes("a301"), false);
  });

  it("preserves version and numeric tokens", () => {
    const tokens = jiebaTokenizer.tokenize(
      "SOP-EQ-001@v1.2，E-102，D-204，0.45 N·m",
    );
    for (const expected of [
      "sop-eq-001",
      "v1.2",
      "e-102",
      "d-204",
      "0.45",
    ]) {
      assert.ok(tokens.includes(expected), `missing token ${expected}`);
    }
  });

  it("uses domain words from the custom dictionary", () => {
    const tokens = jiebaTokenizer.tokenize(
      "贴片头 扭矩扳手 视觉对位失败 连续吸附测试 质量工程师",
    );
    for (const expected of [
      "贴片头",
      "扭矩扳手",
      "视觉对位失败",
      "连续吸附测试",
      "质量工程师",
    ]) {
      assert.ok(tokens.includes(expected), `missing token ${expected}`);
    }
  });
});
