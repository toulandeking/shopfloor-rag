import type { Schemas } from "@qdrant/js-client-rest";
import type { Chunk } from "../types.ts";
import { createQdrantClient, QDRANT_COLLECTION, QDRANT_URL } from "../qdrant/client.ts";
import { payloadToChunk } from "../qdrant/payload.ts";
import { BGE_MODEL_ID, embedQuery } from "./bge.ts";
import {
  buildQdrantFilter,
  DEFAULT_AS_OF,
  extractQueryFilters,
} from "./filters.ts";
import { detectQueryMode, type QueryMode } from "./query-mode.ts";

export interface RetrievedChunk {
  chunk: Chunk;
  score: number;
  sourceId: string;
}

export interface RetrievalRun {
  results: RetrievedChunk[];
  chunkCount: number;
  model: string;
  mode: QueryMode;
  collection: string;
  filter: Schemas["Filter"];
}

export interface RetrievalOptions {
  topK?: number;
  mode?: QueryMode;
  asOf?: string;
  equipmentModel?: string;
  line?: string;
  plant?: string;
}

export async function retrieveTopK(
  query: string,
  options: RetrievalOptions = {},
): Promise<RetrievalRun> {
  const topK = options.topK ?? 5;
  if (topK <= 0) {
    throw new Error(`topK must be positive, got ${topK}`);
  }

  const mode = options.mode ?? detectQueryMode(query);
  const extracted = extractQueryFilters(query);
  const filter = buildQdrantFilter({
    mode,
    asOf: options.asOf ?? DEFAULT_AS_OF,
    equipmentModel: options.equipmentModel ?? extracted.equipmentModel,
    line: options.line ?? extracted.line,
    plant: options.plant,
  });

  const queryVector = await embedQuery(query);
  const client = createQdrantClient();

  let response: Schemas["QueryResponse"];
  let count: Schemas["CountResult"];

  try {
    response = await client.query(QDRANT_COLLECTION, {
      query: queryVector,
      limit: topK,
      filter,
      with_payload: true,
      with_vector: false,
    });
    count = await client.count(QDRANT_COLLECTION, { exact: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Qdrant 检索失败 (${QDRANT_URL}, collection=${QDRANT_COLLECTION})。请确认 Docker Desktop 和 qdrant 容器已启动，并先运行 npm run index:build。原因：${message}`,
    );
  }

  const results = response.points.map((point) => {
    if (!point.payload || typeof point.payload !== "object") {
      throw new Error(`Qdrant point ${String(point.id)} has no payload`);
    }

    const chunk = payloadToChunk(point.payload as Record<string, unknown>);
    return {
      chunk,
      score: point.score,
      sourceId: `${chunk.doc_key}#${chunk.section_ref}`,
    };
  });

  return {
    results,
    chunkCount: count.count,
    model: BGE_MODEL_ID,
    mode,
    collection: QDRANT_COLLECTION,
    filter,
  };
}
