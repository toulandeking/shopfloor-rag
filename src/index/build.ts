import "dotenv/config";
import { chunkDocuments } from "../ingest/chunk.ts";
import { loadDocuments } from "../ingest/load.ts";
import { BGE_MODEL_ID, embedTexts } from "../retrieve/bge.ts";
import { createQdrantClient, QDRANT_COLLECTION, QDRANT_URL } from "../qdrant/client.ts";
import { chunkToPayload, pointIdForChunk } from "../qdrant/payload.ts";

const PAYLOAD_INDEXES = [
  { field_name: "status", field_schema: "keyword" },
  { field_name: "doc_id", field_schema: "keyword" },
  { field_name: "version", field_schema: "keyword" },
  { field_name: "equipment_model", field_schema: "keyword" },
  { field_name: "line", field_schema: "keyword" },
  { field_name: "effective_ts", field_schema: "integer" },
] as const;

const startedAt = performance.now();
const documents = await loadDocuments();
const chunks = chunkDocuments(documents);
const vectors = await embedTexts(chunks.map((chunk) => chunk.embedding_text));

if (vectors.length !== chunks.length) {
  throw new Error(
    `Embedding count mismatch: ${vectors.length} vectors for ${chunks.length} chunks`,
  );
}

const dimension = vectors[0]?.length ?? 0;
if (dimension === 0) {
  throw new Error("BGE returned empty embeddings");
}

for (const vector of vectors) {
  if (vector.length !== dimension) {
    throw new Error(
      `Embedding dimension mismatch: expected ${dimension}, got ${vector.length}`,
    );
  }
}

const client = createQdrantClient();

try {
  await client.getCollections();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  throw new Error(
    `无法连接 Qdrant (${QDRANT_URL})。请确认 Docker Desktop 和 qdrant 容器已启动。原因：${message}`,
  );
}

await client.recreateCollection(QDRANT_COLLECTION, {
  vectors: {
    size: dimension,
    distance: "Cosine",
  },
});

const pointIds = chunks.map((chunk) => pointIdForChunk(chunk.chunk_id));
if (new Set(pointIds).size !== pointIds.length) {
  throw new Error("Deterministic point ID collision detected");
}

await client.upsert(QDRANT_COLLECTION, {
  wait: true,
  points: chunks.map((chunk, index) => ({
    id: pointIds[index],
    vector: vectors[index],
    payload: chunkToPayload(chunk),
  })),
});

for (const index of PAYLOAD_INDEXES) {
  await client.createPayloadIndex(QDRANT_COLLECTION, {
    ...index,
    wait: true,
  });
}

const count = await client.count(QDRANT_COLLECTION, { exact: true });

console.log(`qdrant: ${QDRANT_URL}`);
console.log(`collection: ${QDRANT_COLLECTION}`);
console.log(`documents: ${documents.length}`);
console.log(`chunks: ${chunks.length}`);
console.log(`embedding_model: ${BGE_MODEL_ID}`);
console.log(`dimension: ${dimension}`);
console.log(`points: ${count.count}`);
console.log(`payload_indexes: ${PAYLOAD_INDEXES.map((index) => index.field_name).join(", ")}`);
console.log(`elapsed: ${Math.round(performance.now() - startedAt)}ms`);

if (count.count !== chunks.length) {
  throw new Error(
    `Qdrant point count mismatch: expected ${chunks.length}, got ${count.count}`,
  );
}
