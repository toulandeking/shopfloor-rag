import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { chunkDocuments } from "../src/ingest/chunk.ts";
import { loadDocuments } from "../src/ingest/load.ts";
import {
  chunkToPayload,
  payloadToChunk,
  pointIdForChunk,
} from "../src/qdrant/payload.ts";

const chunks = chunkDocuments(await loadDocuments());

describe("Qdrant point IDs", () => {
  it("is deterministic and stays in a safe 48-bit integer range", () => {
    const chunkId = "SOP-EQ-001@v1.2#4.3#c0";
    const first = pointIdForChunk(chunkId);
    assert.equal(pointIdForChunk(chunkId), first);
    assert.equal(Number.isSafeInteger(first), true);
    assert.ok(first >= 0 && first <= 0xffffffffffff);
  });

  it("does not collide within the current corpus", () => {
    const ids = chunks.map((chunk) => pointIdForChunk(chunk.chunk_id));
    assert.equal(new Set(ids).size, ids.length);
  });
});

describe("Qdrant payload", () => {
  it("keeps metadata at the top level and adds effective_ts", () => {
    const chunk = chunks.find(
      (candidate) =>
        candidate.doc_key === "SOP-EQ-001@v1.2" &&
        candidate.section_ref === "4.3",
    );
    assert.ok(chunk);

    const payload = chunkToPayload(chunk);
    assert.equal(payload.chunk_id, chunk.chunk_id);
    assert.equal(payload.status, "active");
    assert.equal(payload.equipment_model, "SMT-A301");
    assert.equal(payload.line, "SMT-01");
    assert.equal(payload.effective_ts, Date.parse(chunk.effective_date));
  });

  it("round-trips a chunk through payload", () => {
    const chunk = chunks[0];
    assert.ok(chunk);
    const restored = payloadToChunk(chunkToPayload(chunk));
    assert.equal(restored.chunk_id, chunk.chunk_id);
    assert.equal(restored.status, chunk.status);
    assert.equal(restored.section_ref, chunk.section_ref);
  });
});
