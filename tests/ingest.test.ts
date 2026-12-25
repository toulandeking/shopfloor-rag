import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { before, describe, it } from "node:test";
import { chunkDocuments, DEFAULT_MAX_CHARS } from "../src/ingest/chunk.ts";
import { loadDocuments } from "../src/ingest/load.ts";

let documents: Awaited<ReturnType<typeof loadDocuments>>;
let chunks: ReturnType<typeof chunkDocuments>;

before(async () => {
  documents = await loadDocuments();
  chunks = chunkDocuments(documents);
});

describe("M0 document loading", () => {
  it("loads all 8 documents with unique doc_id@version keys", () => {
    assert.equal(documents.length, 8);
    const keys = documents.map(
      (document) =>
        `${document.metadata.doc_id}@v${document.metadata.version}`,
    );
    assert.equal(new Set(keys).size, keys.length);
  });

  it("keeps both the archived and active versions of SOP-EQ-001", () => {
    const statuses = documents
      .filter((document) => document.metadata.doc_id === "SOP-EQ-001")
      .map((document) => document.metadata.status)
      .sort();
    assert.deepEqual(statuses, ["active", "archived"]);
  });
});

describe("heading-aware chunking", () => {
  it("creates chunks with document and section metadata", () => {
    assert.ok(chunks.length > 0);
    for (const chunk of chunks) {
      assert.equal(chunk.doc_key, `${chunk.doc_id}@v${chunk.version}`);
      assert.ok(chunk.section_path.length > 0);
      assert.ok(chunk.section_ref.length > 0);
      assert.ok(chunk.text.length > 0);
      assert.equal(chunk.char_count, chunk.text.length);
    }
  });

  it("produces a chunk for every numbered gold section in the question set", () => {
    const sectionKeys = new Set(
      chunks.map((chunk) => `${chunk.doc_key}#${chunk.section_ref}`),
    );
    const questions = questionsFromFile();

    for (const question of questions) {
      for (const section of question.expected_sections) {
        const [docKey] = section.split("#");
        if (docKey.endsWith(".csv")) continue;
        assert.ok(sectionKeys.has(section), `${question.id}: ${section}`);
      }
    }
  });

  it("does not chunk the document title or the synthetic-data disclaimer", () => {
    const text = chunks.map((chunk) => chunk.text).join("\n");
    assert.ok(!text.includes("合成数据声明"));
  });

  it("keeps every chunk within the character budget", () => {
    const oversized = chunks.filter(
      (chunk) => chunk.char_count > DEFAULT_MAX_CHARS,
    );
    assert.deepEqual(oversized, []);
  });

  it("includes applicability metadata in embedding text", () => {
    const chunk = chunks.find(
      (candidate) =>
        candidate.doc_key === "SOP-EQ-001@v1.2" &&
        candidate.section_ref === "4.3",
    );
    assert.ok(chunk);
    assert.ok(chunk.embedding_text.includes("equipment_model: SMT-A301"));
    assert.ok(chunk.embedding_text.includes("title: 吸嘴更换操作规范"));
  });

  it("uses the parent section in H3 chunk paths", () => {
    const chunk = chunks.find(
      (candidate) =>
        candidate.doc_key === "SOP-EQ-001@v1.2" &&
        candidate.section_ref === "4.3",
    );

    assert.ok(chunk);
    assert.deepEqual(chunk.section_path, ["4. 作业步骤", "4.3 扭矩设定"]);
  });
});

interface Question {
  id: string;
  expected_sections: string[];
}

function questionsFromFile(): Question[] {
  const file = path.join(process.cwd(), "eval", "questions.jsonl");
  const raw = readFileSync(file, "utf8");
  return raw
    .trim()
    .split(/\r?\n/)
    .map((line) => JSON.parse(line) as Question);
}
