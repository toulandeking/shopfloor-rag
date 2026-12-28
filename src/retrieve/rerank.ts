import "dotenv/config";
import path from "node:path";
import {
  AutoModelForSequenceClassification,
  AutoTokenizer,
  env,
} from "@huggingface/transformers";
import type { RetrievedChunk } from "./search.ts";

env.cacheDir = path.join(process.cwd(), "models");

if (process.env.HF_ENDPOINT) {
  env.remoteHost = process.env.HF_ENDPOINT.replace(/\/+$/, "") + "/";
}

export const RERANKER_MODEL =
  process.env.BGE_RERANKER_MODEL ?? "Xenova/bge-reranker-base";

type Tokenizer = Awaited<ReturnType<typeof AutoTokenizer.from_pretrained>>;
type Reranker = Awaited<
  ReturnType<typeof AutoModelForSequenceClassification.from_pretrained>
>;

interface RerankerResources {
  tokenizer: Tokenizer;
  reranker: Reranker;
}

let resourcesPromise: Promise<RerankerResources> | null = null;

async function getRerankerResources(): Promise<RerankerResources> {
  if (!resourcesPromise) {
    resourcesPromise = (async () => {
      const tokenizer = await AutoTokenizer.from_pretrained(RERANKER_MODEL);
      const reranker = await AutoModelForSequenceClassification.from_pretrained(
        RERANKER_MODEL,
        { dtype: "q8" },
      );
      return { tokenizer, reranker };
    })();
  }
  return resourcesPromise;
}

export function buildRerankPassage(chunk: RetrievedChunk["chunk"]): string {
  return [
    chunk.title,
    chunk.section_path.join(" > "),
    chunk.text,
  ].join("\n");
}

export interface RerankOutput {
  results: RetrievedChunk[];
  model: string;
  rerankMs: number;
  modelLoadMs: number;
}

export async function rerankCandidates(
  query: string,
  candidates: RetrievedChunk[],
  topK = 6,
): Promise<RerankOutput> {
  if (topK <= 0) {
    throw new Error(`topK must be positive, got ${topK}`);
  }

  if (candidates.length === 0) {
    return {
      results: [],
      model: RERANKER_MODEL,
      rerankMs: 0,
      modelLoadMs: 0,
    };
  }

  const loadStartedAt = performance.now();
  const { tokenizer, reranker } = await getRerankerResources();
  const modelLoadMs = performance.now() - loadStartedAt;

  const scoreStartedAt = performance.now();
  const scored: RetrievedChunk[] = [];

  for (let index = 0; index < candidates.length; index += 1) {
    const candidate = candidates[index];
    const passage = buildRerankPassage(candidate.chunk);
    const inputs = tokenizer(query, {
      text_pair: passage,
      padding: true,
      truncation: true,
      max_length: 512,
    });
    const output = await reranker(inputs);
    const logit = Number(output.logits.data[0]);

    scored.push({
      ...candidate,
      preRerankRank: index + 1,
      preRerankScore: candidate.score,
      score: logit,
      rerankScore: logit,
    });
  }

  const rerankMs = performance.now() - scoreStartedAt;
  scored.sort(
    (left, right) =>
      right.score - left.score ||
      (left.preRerankRank ?? Number.MAX_SAFE_INTEGER) -
        (right.preRerankRank ?? Number.MAX_SAFE_INTEGER) ||
      left.chunk.chunk_id.localeCompare(right.chunk.chunk_id),
  );

  return {
    results: scored.slice(0, topK),
    model: RERANKER_MODEL,
    rerankMs,
    modelLoadMs,
  };
}
