import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildBm25Index, searchBm25 } from "../src/retrieve/bm25.ts";
import { bigramTokenizer, type Tokenizer } from "../src/retrieve/tokenize.ts";

const documents = [
  { id: "a", text: "吸嘴更换 扭矩 0.45" },
  { id: "b", text: "视觉对位失败 E-204 校准" },
  { id: "c", text: "缺陷代码 D-204 质量异常" },
];
const index = buildBm25Index(documents, bigramTokenizer);

describe("BM25", () => {
  it("ranks the document containing the queried technical token", () => {
    const hits = searchBm25(index, "E-204 校准", bigramTokenizer, { topK: 2 });
    assert.equal(hits[0]?.id, "b");
  });

  it("ranks the document containing the Chinese term", () => {
    const hits = searchBm25(index, "扭矩", bigramTokenizer, { topK: 2 });
    assert.equal(hits[0]?.id, "a");
  });

  it("respects allowedIds before ranking", () => {
    const hits = searchBm25(index, "扭矩", bigramTokenizer, {
      topK: 2,
      allowedIds: new Set(["b", "c"]),
    });
    assert.deepEqual(hits, []);
  });

  it("rejects a tokenizer that does not match the index", () => {
    const otherTokenizer: Tokenizer = {
      name: "not-bigram",
      tokenize: (text) => [text],
    };
    assert.throws(
      () => searchBm25(index, "扭矩", otherTokenizer),
      /tokenizer mismatch/,
    );
  });
});
