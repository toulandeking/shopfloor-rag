import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { chunkDocuments } from "../src/ingest/chunk.ts";
import { loadDocuments } from "../src/ingest/load.ts";
import { generateAnswer } from "../src/generate/deepseek.ts";
import {
  buildMessages,
  formatEvidence,
  formatToolTrace,
} from "../src/generate/prompt.ts";
import type { RetrievedChunk } from "../src/retrieve/search.ts";
import type { ToolCallTrace } from "../src/tools/types.ts";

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
    assert.match(
      messages[0].content,
      /不要添加资料中没有的否定性限制或额外条件/,
    );
    assert.equal(messages[1].role, "user");
    assert.ok(messages[1].content.includes("现行扭矩是多少？"));
    assert.ok(messages[1].content.includes("[SOURCE: SOP-EQ-001@v1.2#4.3]"));
  });

  it("includes read-only tool results in the prompt", () => {
    const toolCalls: ToolCallTrace[] = [
      {
        name: "lookup_defect_code",
        arguments: { code: "D-204" },
        result: { code: "D-204", requiredSop: "SOP-QA-005" },
        sources: [
          {
            sourceId: "defect_codes.csv#row:D-204",
            fields: {
              code: "D-204",
              required_sop: "SOP-QA-005",
              owner: "质量工程师",
            },
          },
        ],
        durationMs: 1,
      },
    ];

    const messages = buildMessages("D-204 对应哪份 SOP？", [source], toolCalls);
    assert.match(messages[0].content, /涉及缺陷代码、维修记录等查询时必须使用工具结果/);
    assert.ok(messages[1].content.includes("[TOOL CALL: lookup_defect_code]"));
    assert.ok(
      messages[1].content.includes("[SOURCE: defect_codes.csv#row:D-204]"),
    );
    assert.ok(messages[1].content.includes("required_sop: SOP-QA-005"));
  });

  it("formats an empty tool result without inventing records", () => {
    const trace = formatToolTrace([
      {
        name: "lookup_defect_code",
        arguments: { code: "D-999" },
        result: null,
        sources: [],
        durationMs: 1,
      },
    ]);
    assert.ok(trace.includes("result: no matching records"));
    assert.equal(trace.includes("D-204"), false);
  });

  it("returns a deterministic refusal when there is no evidence", async () => {
    const result = await generateAnswer("没有任何资料的问题", [], []);
    assert.equal(result.model, "evidence-guard");
    assert.match(result.answer, /资料不足/);
  });
});
