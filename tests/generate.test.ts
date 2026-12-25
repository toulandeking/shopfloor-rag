import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { chunkDocuments } from "../src/ingest/chunk.ts";
import { loadDocuments } from "../src/ingest/load.ts";
import { buildMessages, formatEvidence } from "../src/generate/prompt.ts";
import type { RetrievedChunk } from "../src/retrieve/search.ts";

let source: RetrievedChunk;

before(async () => {
  const documents = await loadDocuments();
  const chunk = chunkDocuments(documents).find(
    (candidate) =>
      candidate.doc_key === "SOP-EQ-001@v1.2" &&
      candidate.section_ref === "4.3",
  );
  assert.ok(chunk, "missing expected SOP-EQ-001 v1.2 section 4.3");
  source = {
    chunk,
    score: 0.9,
    sourceId: "SOP-EQ-001@v1.2#4.3",
  };
});

describe("RAG prompt construction", () => {
  it("formats an evidence block with source, status and section", () => {
    const evidence = formatEvidence([source]);
    assert.ok(evidence.includes("[SOURCE: SOP-EQ-001@v1.2#4.3]"));
    assert.ok(evidence.includes("title: 吸嘴更换操作规范"));
    assert.ok(evidence.includes("status: active"));
    assert.ok(evidence.includes("equipment_model: SMT-A301"));
    assert.ok(evidence.includes("section: 4. 作业步骤 > 4.3 扭矩设定"));
    assert.ok(evidence.includes("0.45 N·m"));
  });

  it("builds a system and user message", () => {
    const messages = buildMessages("现行扭矩是多少？", [source]);
    assert.equal(messages.length, 2);
    assert.equal(messages[0].role, "system");
    assert.match(messages[0].content, /只能使用用户提供的资料块/);
    assert.equal(messages[1].role, "user");
    assert.ok(messages[1].content.includes("现行扭矩是多少？"));
    assert.ok(messages[1].content.includes("[SOURCE: SOP-EQ-001@v1.2#4.3]"));
  });
});
