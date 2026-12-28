import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { chunkDocuments } from "../src/ingest/chunk.ts";
import { loadDocuments } from "../src/ingest/load.ts";
import { buildRerankPassage } from "../src/retrieve/rerank.ts";

const chunks = chunkDocuments(await loadDocuments());
const chunk = chunks.find(
  (candidate) =>
    candidate.doc_key === "SOP-EQ-001@v1.2" && candidate.section_ref === "4.3",
);

describe("rerank input", () => {
  it("includes title, section path and chunk text", () => {
    assert.ok(chunk);
    const passage = buildRerankPassage(chunk);
    assert.ok(passage.includes(chunk.title));
    assert.ok(passage.includes(chunk.section_path.join(" > ")));
    assert.ok(passage.includes(chunk.text));
  });
});
