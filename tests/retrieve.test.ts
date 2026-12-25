import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cosineSimilarity, topKByCosine } from "../src/retrieve/cosine.ts";

describe("cosine similarity", () => {
  it("returns 1 for identical vectors", () => {
    assert.ok(Math.abs(cosineSimilarity([1, 2, 3], [1, 2, 3]) - 1) < 1e-12);
  });

  it("returns 0 for orthogonal vectors", () => {
    assert.ok(Math.abs(cosineSimilarity([1, 0], [0, 1])) < 1e-12);
  });

  it("rejects vectors with different dimensions", () => {
    assert.throws(() => cosineSimilarity([1, 2], [1, 2, 3]), /dimension mismatch/);
  });
});

describe("top-k cosine search", () => {
  it("ranks candidates by score and respects k", () => {
    const candidates = [
      { item: "low", vector: [1, 0] },
      { item: "high", vector: [1, 1] },
      { item: "medium", vector: [1, 0.1] },
    ];

    const results = topKByCosine([1, 1], candidates, 2);

    assert.equal(results.length, 2);
    assert.deepEqual(
      results.map((result) => result.item),
      ["high", "medium"],
    );
  });

  it("returns fewer than k results when there are not enough candidates", () => {
    const results = topKByCosine([1, 0], [{ item: "only", vector: [1, 0] }], 5);
    assert.equal(results.length, 1);
  });
});
