import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isRefusalAnswer,
  validateCitations,
} from "../src/generate/citations.ts";

const sources = [
  { sourceId: "SOP-EQ-001@v1.2#4.3" },
  { sourceId: "defect_codes.csv#row:D-204" },
];

describe("citation validation", () => {
  it("accepts citations that exist in retrieved or tool sources", () => {
    const validation = validateCitations(
      "扭矩为 0.45 N·m [SOP-EQ-001@v1.2#4.3]。",
      sources,
    );
    assert.deepEqual(validation.citedSourceIds, [
      "SOP-EQ-001@v1.2#4.3",
    ]);
    assert.deepEqual(validation.invalidCitations, []);
    assert.equal(validation.valid, true);
  });

  it("accepts a tool-row citation", () => {
    const validation = validateCitations(
      "D-204 对应 SOP-QA-005 [defect_codes.csv#row:D-204]。",
      sources,
    );
    assert.equal(validation.valid, true);
    assert.deepEqual(validation.citedSourceIds, [
      "defect_codes.csv#row:D-204",
    ]);
  });

  it("flags citations that are not in the visible evidence", () => {
    const validation = validateCitations(
      "这是一个无依据的引用 [FAKE#1]。",
      sources,
    );
    assert.deepEqual(validation.invalidCitations, ["FAKE#1"]);
    assert.equal(validation.valid, false);
  });

  it("does not treat ordinary bracket text as a citation", () => {
    const validation = validateCitations(
      "资料不足，无法回答。标识为【待处理/不合格】[2026-11-20]。",
      sources,
    );
    assert.deepEqual(validation.citedSourceIds, []);
    assert.deepEqual(validation.invalidCitations, []);
    assert.equal(validation.valid, true);
    assert.equal(isRefusalAnswer("资料不足，无法回答。"), true);
  });

  it("requires a citation for a non-refusal answer", () => {
    const validation = validateCitations("0.45 N·m，但没有来源。", sources);
    assert.equal(validation.valid, false);
  });

  it("recognizes common refusal wording", () => {
    assert.equal(isRefusalAnswer("资料不足，无法回答。"), true);
    assert.equal(isRefusalAnswer("根据 SOP，应先停止贴片。"), false);
  });
});
