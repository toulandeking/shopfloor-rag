import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildQdrantFilter,
  chunkMatchesScope,
  extractQueryFilters,
  parseAsOfTimestamp,
} from "../src/retrieve/filters.ts";
import {
  parseQuestionArgs,
  parseRetrievalStrategy,
  parseTopK,
} from "../src/retrieve/cli-args.ts";
import { chunkDocuments } from "../src/ingest/chunk.ts";
import { loadDocuments } from "../src/ingest/load.ts";

const chunks = chunkDocuments(await loadDocuments());
const currentSopChunk = chunks.find(
  (chunk) =>
    chunk.doc_key === "SOP-EQ-001@v1.2" && chunk.section_ref === "4.3",
);
const archivedSopChunk = chunks.find(
  (chunk) =>
    chunk.doc_key === "SOP-EQ-001@v1.1" && chunk.section_ref === "4.3",
);

describe("Qdrant retrieval filters", () => {
  it("adds active status and as-of date to current mode", () => {
    const filter = buildQdrantFilter({
      mode: "current",
      asOf: "2026-12-25",
    });

    const serialized = JSON.stringify(filter);
    assert.ok(serialized.includes('"key":"status"'));
    assert.ok(serialized.includes('"value":"active"'));
    assert.ok(serialized.includes('"key":"effective_ts"'));
    assert.ok(serialized.includes('"lte":1798243199999'));
  });

  it("does not restrict status or date in history mode", () => {
    const filter = buildQdrantFilter({
      mode: "history",
      asOf: "2026-12-25",
    });
    assert.deepEqual(filter, { must: [] });
  });

  it("adds optional entity filters", () => {
    const filter = buildQdrantFilter({
      mode: "current",
      equipmentModel: "SMT-A301",
      line: "SMT-01",
      plant: "FICT-SZ-01",
    });
    const serialized = JSON.stringify(filter);
    assert.ok(serialized.includes('"key":"equipment_model"'));
    assert.ok(serialized.includes('"key":"line"'));
    assert.ok(serialized.includes('"key":"plant"'));
  });

  it("adds an optional document-id filter", () => {
    const filter = buildQdrantFilter({
      mode: "current",
      docId: "SOP-QA-005",
    });
    const serialized = JSON.stringify(filter);
    assert.ok(serialized.includes('"key":"doc_id"'));
    assert.ok(serialized.includes('"value":"SOP-QA-005"'));
  });

  it("parses a calendar date as the end of that UTC day", () => {
    assert.equal(
      parseAsOfTimestamp("2026-12-25"),
      Date.parse("2026-12-25T23:59:59.999Z"),
    );
  });

  it("extracts equipment and line from a question", () => {
    assert.deepEqual(
      extractQueryFilters("SMT-A301 在 SMT-01 上更换吸嘴时要注意什么？"),
      {
        equipmentModel: "SMT-A301",
        line: "SMT-01",
      },
    );
    assert.deepEqual(extractQueryFilters("SOP-EQ-001 v1.2 的扭矩"), {});
  });
});

describe("BM25 scope matching", () => {
  it("excludes archived chunks in current mode", () => {
    assert.ok(currentSopChunk);
    assert.ok(archivedSopChunk);
    assert.equal(
      chunkMatchesScope(currentSopChunk, { mode: "current" }),
      true,
    );
    assert.equal(
      chunkMatchesScope(archivedSopChunk, { mode: "current" }),
      false,
    );
  });

  it("includes archived chunks in history mode", () => {
    assert.ok(archivedSopChunk);
    assert.equal(
      chunkMatchesScope(archivedSopChunk, { mode: "history" }),
      true,
    );
  });

  it("checks optional entity filters", () => {
    assert.ok(currentSopChunk);
    assert.equal(
      chunkMatchesScope(currentSopChunk, {
        mode: "current",
        equipmentModel: "SMT-A301",
        line: "SMT-01",
      }),
      true,
    );
    assert.equal(
      chunkMatchesScope(currentSopChunk, {
        mode: "current",
        equipmentModel: "OTHER-MODEL",
      }),
      false,
    );
    assert.equal(
      chunkMatchesScope(currentSopChunk, {
        mode: "current",
        docId: "SOP-EQ-001",
      }),
      true,
    );
    assert.equal(
      chunkMatchesScope(currentSopChunk, {
        mode: "current",
        docId: "SOP-QA-005",
      }),
      false,
    );
  });
});

describe("question CLI arguments", () => {
  it("extracts an optional mode override from the question arguments", () => {
    assert.deepEqual(
      parseQuestionArgs(["SOP-EQ-001", "v1.1", "现在有效吗", "--mode", "history"]),
      { question: "SOP-EQ-001 v1.1 现在有效吗", mode: "history" },
    );
    assert.deepEqual(
      parseQuestionArgs(["--mode=current", "现行 SOP 的扭矩"]),
      { question: "现行 SOP 的扭矩", mode: "current" },
    );
  });

  it("rejects an unknown mode", () => {
    assert.throws(() => parseQuestionArgs(["--mode", "all", "问题"]), /Invalid retrieval mode/);
  });

  it("extracts an optional retrieval strategy", () => {
    assert.deepEqual(
      parseQuestionArgs(["--strategy", "bm25", "扭矩问题"]),
      { question: "扭矩问题", strategy: "bm25" },
    );
    assert.deepEqual(
      parseQuestionArgs(["--strategy=hybrid", "扭矩问题"]),
      { question: "扭矩问题", strategy: "hybrid" },
    );
  });

  it("accepts the hybrid-rerank strategy", () => {
    assert.deepEqual(
      parseQuestionArgs(["--strategy=hybrid-rerank", "扭矩问题"]),
      { question: "扭矩问题", strategy: "hybrid-rerank" },
    );
    assert.equal(parseRetrievalStrategy("hybrid-rerank"), "hybrid-rerank");
  });

  it("rejects an unknown strategy", () => {
    assert.throws(
      () => parseQuestionArgs(["--strategy", "all", "问题"]),
      /Invalid retrieval strategy/,
    );
  });

  it("parses a positive top-k value", () => {
    assert.equal(parseTopK("6"), 6);
    assert.throws(() => parseTopK("0"), /Invalid top-k/);
    assert.throws(() => parseTopK("five"), /Invalid top-k/);
  });

  it("extracts an optional tokenizer", () => {
    assert.deepEqual(
      parseQuestionArgs(["--tokenizer", "jieba", "扭矩问题"]),
      { question: "扭矩问题", tokenizer: "jieba" },
    );
    assert.deepEqual(
      parseQuestionArgs(["--tokenizer=bigram", "扭矩问题"]),
      { question: "扭矩问题", tokenizer: "bigram" },
    );
  });

  it("rejects an unknown tokenizer", () => {
    assert.throws(
      () => parseQuestionArgs(["--tokenizer", "other", "问题"]),
      /Invalid tokenizer/,
    );
  });
});
