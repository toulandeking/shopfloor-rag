import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { bigramTokenizer } from "../src/retrieve/tokenize.ts";

describe("bigram tokenizer", () => {
  it("keeps technical tokens intact", () => {
    const tokens = bigramTokenizer.tokenize(
      "SMT-A301 更换吸嘴，SOP-EQ-001@v1.2，E-102 和 0.45 N·m",
    );
    for (const expected of [
      "smt-a301",
      "sop-eq-001",
      "v1.2",
      "e-102",
      "0.45",
    ]) {
      assert.ok(tokens.includes(expected), `missing token ${expected}`);
    }
  });

  it("uses Chinese character bigrams", () => {
    assert.deepEqual(bigramTokenizer.tokenize("质量工程师"), [
      "质量",
      "量工",
      "工程",
      "程师",
    ]);
  });

  it("keeps a single CJK character as a token", () => {
    assert.deepEqual(bigramTokenizer.tokenize("谁"), ["谁"]);
  });

  it("returns no tokens for empty text", () => {
    assert.deepEqual(bigramTokenizer.tokenize("   "), []);
  });
});
