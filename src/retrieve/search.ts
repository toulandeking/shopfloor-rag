import type { QdrantClient, Schemas } from "@qdrant/js-client-rest";
import type { Chunk } from "../types.ts";
import { createQdrantClient, QDRANT_COLLECTION, QDRANT_URL } from "../qdrant/client.ts";
import { payloadToChunk } from "../qdrant/payload.ts";
import { BGE_MODEL_ID, embedQuery } from "./bge.ts";
import { searchBm25 } from "./bm25.ts";
import { getBm25Corpus } from "./bm25-corpus.ts";
import {
  buildQdrantFilter,
  chunkMatchesScope,
  DEFAULT_AS_OF,
  extractQueryFilters,
  type FilterOptions,
} from "./filters.ts";
import { detectQueryMode, type QueryMode } from "./query-mode.ts";
import { rerankCandidates } from "./rerank.ts";
import { reciprocalRankFusion } from "./rrf.ts";
import { bigramTokenizer, type TokenizerName } from "./tokenize.ts";

export type RetrievalStrategy =
  | "vector"
  | "bm25"
  | "hybrid"
  | "hybrid-rerank";

export interface RetrievedChunk {
  chunk: Chunk;
  score: number;
  sourceId: string;
  vectorRank?: number;
  bm25Rank?: number;
  rerankScore?: number;
  preRerankRank?: number;
  preRerankScore?: number;
}

export interface RetrievalRun {
  results: RetrievedChunk[];
  chunkCount: number;
  model: string;
  mode: QueryMode;
  collection: string;
  filter: Schemas["Filter"];
  strategy: RetrievalStrategy;
  tokenizer: string;
  candidateK: number;
  topK: number;
  vectorCandidateCount: number;
  bm25CandidateCount: number;
  rerankModel?: string;
  rerankMs?: number;
  rerankModelLoadMs?: number;
}

export interface RetrievalOptions {
  topK?: number;
  candidateK?: number;
  strategy?: RetrievalStrategy;
  mode?: QueryMode;
  tokenizer?: TokenizerName;
  asOf?: string;
  docId?: string;
  equipmentModel?: string;
  line?: string;
  plant?: string;
}

interface Candidate {
  id: string;
  chunk: Chunk;
  score: number;
  sourceId: string;
}

const DEFAULT_CANDIDATE_K = 20;
const RRF_K = 60;

function pointToCandidate(point: Schemas["ScoredPoint"]): Candidate {
  if (!point.payload || typeof point.payload !== "object") {
    throw new Error(`Qdrant point ${String(point.id)} has no payload`);
  }

  const chunk = payloadToChunk(point.payload as Record<string, unknown>);
  return {
    id: chunk.chunk_id,
    chunk,
    score: point.score,
    sourceId: `${chunk.doc_key}#${chunk.section_ref}`,
  };
}

async function queryVectorCandidates(
  client: QdrantClient,
  queryVector: number[],
  filter: Schemas["Filter"],
  limit: number,
): Promise<Candidate[]> {
  const response = await client.query(QDRANT_COLLECTION, {
    query: queryVector,
    limit,
    filter,
    with_payload: true,
    with_vector: false,
  });

  return response.points.map(pointToCandidate);
}

export async function retrieveTopK(
  query: string,
  options: RetrievalOptions = {},
): Promise<RetrievalRun> {
  const strategy = options.strategy ?? "hybrid-rerank";
  const topK = options.topK ?? (strategy === "hybrid-rerank" ? 6 : 5);
  if (topK <= 0) {
    throw new Error(`topK must be positive, got ${topK}`);
  }

  const candidateK = Math.max(options.candidateK ?? DEFAULT_CANDIDATE_K, topK);
  const mode = options.mode ?? detectQueryMode(query);
  const extracted = extractQueryFilters(query);
  const scope: FilterOptions = {
    mode,
    asOf: options.asOf ?? DEFAULT_AS_OF,
    docId: options.docId,
    equipmentModel: options.equipmentModel ?? extracted.equipmentModel,
    line: options.line ?? extracted.line,
    plant: options.plant,
  };
  const filter = buildQdrantFilter(scope);

  let chunkCount = 0;
  let collection = QDRANT_COLLECTION;
  let tokenizerName = "none";
  let vectorCandidates: Candidate[] = [];
  let bm25Candidates: Candidate[] = [];
  let rerankModel: string | undefined;
  let rerankMs: number | undefined;
  let rerankModelLoadMs: number | undefined;

  if (strategy !== "bm25") {
    const queryVector = await embedQuery(query);
    const client = createQdrantClient();

    try {
      vectorCandidates = await queryVectorCandidates(
        client,
        queryVector,
        filter,
        strategy === "vector" ? topK : candidateK,
      );
      const count = await client.count(QDRANT_COLLECTION, { exact: true });
      chunkCount = count.count;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(
        `Qdrant 检索失败 (${QDRANT_URL}, collection=${QDRANT_COLLECTION})。请确认 Docker Desktop 和 qdrant 容器已启动，并先运行 npm run index:build。原因：${message}`,
      );
    }
  }

  if (strategy !== "vector") {
    const tokenizer =
      (options.tokenizer ?? "jieba") === "jieba"
        ? (await import("./jieba.ts")).jiebaTokenizer
        : bigramTokenizer;
    const corpus = await getBm25Corpus(tokenizer);
    const allowedIds = new Set(
      corpus.chunks
        .filter((chunk) => chunkMatchesScope(chunk, scope))
        .map((chunk) => chunk.chunk_id),
    );
    const hits = searchBm25(
      corpus.index,
      query,
      corpus.tokenizer,
      {
        topK: strategy === "bm25" ? topK : candidateK,
        allowedIds,
      },
    );
    const chunksById = new Map(
      corpus.chunks.map((chunk) => [chunk.chunk_id, chunk]),
    );

    bm25Candidates = hits.map((hit) => {
      const chunk = chunksById.get(hit.id);
      if (!chunk) {
        throw new Error(`BM25 returned unknown chunk id: ${hit.id}`);
      }
      return {
        id: chunk.chunk_id,
        chunk,
        score: hit.score,
        sourceId: `${chunk.doc_key}#${chunk.section_ref}`,
      };
    });
    tokenizerName = corpus.tokenizer.name;

    if (strategy === "bm25") {
      chunkCount = corpus.chunks.length;
      collection = "bm25";
    }
  }

  let results: RetrievedChunk[];

  if (strategy === "vector") {
    results = vectorCandidates.slice(0, topK).map((candidate, index) => ({
      chunk: candidate.chunk,
      score: candidate.score,
      sourceId: candidate.sourceId,
      vectorRank: index + 1,
    }));
  } else if (strategy === "bm25") {
    results = bm25Candidates.slice(0, topK).map((candidate, index) => ({
      chunk: candidate.chunk,
      score: candidate.score,
      sourceId: candidate.sourceId,
      bm25Rank: index + 1,
    }));
  } else {
    const fused = reciprocalRankFusion(
      [vectorCandidates, bm25Candidates],
      RRF_K,
    );

    if (strategy === "hybrid") {
      results = fused.slice(0, topK).map((result) => ({
        chunk: result.item.chunk,
        score: result.score,
        sourceId: result.item.sourceId,
        vectorRank: result.ranks[0],
        bm25Rank: result.ranks[1],
      }));
    } else {
      const preRerank = fused.slice(0, candidateK).map((result) => ({
        chunk: result.item.chunk,
        score: result.score,
        sourceId: result.item.sourceId,
        vectorRank: result.ranks[0],
        bm25Rank: result.ranks[1],
      }));
      const reranked = await rerankCandidates(query, preRerank, topK);
      results = reranked.results;
      rerankModel = reranked.model;
      rerankMs = reranked.rerankMs;
      rerankModelLoadMs = reranked.modelLoadMs;
    }
  }

  return {
    results,
    chunkCount,
    model: strategy === "bm25" ? "bm25" : BGE_MODEL_ID,
    mode,
    collection,
    filter,
    strategy,
    tokenizer: tokenizerName,
    candidateK,
    topK,
    vectorCandidateCount: vectorCandidates.length,
    bm25CandidateCount: bm25Candidates.length,
    ...(rerankModel ? { rerankModel } : {}),
    ...(rerankMs === undefined ? {} : { rerankMs }),
    ...(rerankModelLoadMs === undefined ? {} : { rerankModelLoadMs }),
  };
}
