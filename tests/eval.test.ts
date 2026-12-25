import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  extractCitedSourceIds,
  retrievalHitAtK,
} from "../src/eval/metrics.ts";

describe("retrieval hit@k", () => {
  const results = [
    { sourceId: "SOP-EQ-001@v1.2#4.3" },
    { sourceId: "CN-2026-014@v1.0#2" },
  ];

  it("returns true when any expected section is retrieved", () => {
    assert.equal(
      retrievalHitAtK(["SOP-EQ-001@v1.2#4.3"], results),
      true,
    );
    assert.equal(
      retrievalHitAtK(["CN-2026-014@v1.0#2"], results),
      true,
    );
  });

  it("returns false when no expected section is retrieved", () => {
    assert.equal(
      retrievalHitAtK(["SOP-EQ-010@v1.0#3"], results),
      false,
    );
  });

  it("ignores CSV-only expectations and returns null", () => {
    assert.equal(
      retrievalHitAtK(["repair_records.csv#filter:equipment_id=SMT-A301"], results),
      null,
    );
  });
});

describe("citation extraction", () => {
  it("keeps only citations that match retrieved source IDs", () => {
    const answer =
      "扭矩为 0.45 N·m [SOP-EQ-001@v1.2#4.3]，另见 [NOT-A-SOURCE#1]。";
    const cited = extractCitedSourceIds(answer, [
      { sourceId: "SOP-EQ-001@v1.2#4.3" },
      { sourceId: "CN-2026-014@v1.0#2" },
    ]);
    assert.deepEqual(cited, ["SOP-EQ-001@v1.2#4.3"]);
  });
});
