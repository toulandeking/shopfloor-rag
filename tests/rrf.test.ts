import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { reciprocalRankFusion } from "../src/retrieve/rrf.ts";

describe("reciprocal rank fusion", () => {
  it("rewards documents found by both retrievers", () => {
    const fused = reciprocalRankFusion(
      [
        [{ id: "a" }, { id: "b" }],
        [{ id: "b" }, { id: "c" }],
      ],
      60,
    );

    assert.deepEqual(
      fused.map((result) => result.item.id),
      ["b", "a", "c"],
    );
    assert.deepEqual(fused[0]?.ranks, [2, 1]);
    assert.equal(fused[0]?.score, 1 / 62 + 1 / 61);
  });

  it("keeps a document that appears in only one ranking", () => {
    const fused = reciprocalRankFusion([[{ id: "only" }]], 60);
    assert.equal(fused.length, 1);
    assert.deepEqual(fused[0]?.ranks, [1]);
    assert.equal(fused[0]?.score, 1 / 61);
  });
});
