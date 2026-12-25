import { chunkDocuments } from "../ingest/chunk.ts";
import { loadDocuments } from "../ingest/load.ts";
import type { Chunk } from "../types.ts";
import { BGE_MODEL_ID, embedQuery, embedTexts } from "./bge.ts";
import { topKByCosine } from "./cosine.ts";

export interface RetrievedChunk {
  chunk: Chunk;
  score: number;
  sourceId: string;
}

export interface RetrievalRun {
  results: RetrievedChunk[];
  chunkCount: number;
  model: string;
}

export async function retrieveTopK(
  query: string,
  topK = 5,
): Promise<RetrievalRun> {
  const documents = await loadDocuments();
  const chunks = chunkDocuments(documents);
  const vectors = await embedTexts(chunks.map((chunk) => chunk.embedding_text));
  const queryVector = await embedQuery(query);
  const ranked = topKByCosine(
    queryVector,
    chunks.map((chunk, index) => ({ item: chunk, vector: vectors[index] })),
    topK,
  );

  return {
    results: ranked.map(({ item, score }) => ({
      chunk: item,
      score,
      sourceId: `${item.doc_key}#${item.section_ref}`,
    })),
    chunkCount: chunks.length,
    model: BGE_MODEL_ID,
  };
}
