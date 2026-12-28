import type { Tokenizer } from "./tokenize.ts";

export interface Bm25DocumentInput {
  id: string;
  text: string;
}

export interface Bm25Document {
  id: string;
  length: number;
  termFreq: Map<string, number>;
}

export interface Bm25Index {
  tokenizer: string;
  documents: Bm25Document[];
  documentFrequency: Map<string, number>;
  averageDocumentLength: number;
}

export interface Bm25Hit {
  id: string;
  score: number;
}

export interface Bm25SearchOptions {
  topK?: number;
  allowedIds?: ReadonlySet<string>;
  k1?: number;
  b?: number;
}

export const DEFAULT_BM25_K1 = 1.2;
export const DEFAULT_BM25_B = 0.75;

export function buildBm25Index(
  documents: readonly Bm25DocumentInput[],
  tokenizer: Tokenizer,
): Bm25Index {
  const indexed: Bm25Document[] = [];
  const documentFrequency = new Map<string, number>();
  let totalLength = 0;

  for (const document of documents) {
    const tokens = tokenizer.tokenize(document.text);
    const termFreq = new Map<string, number>();

    for (const token of tokens) {
      termFreq.set(token, (termFreq.get(token) ?? 0) + 1);
    }

    for (const term of termFreq.keys()) {
      documentFrequency.set(term, (documentFrequency.get(term) ?? 0) + 1);
    }

    indexed.push({
      id: document.id,
      length: tokens.length,
      termFreq,
    });
    totalLength += tokens.length;
  }

  return {
    tokenizer: tokenizer.name,
    documents: indexed,
    documentFrequency,
    averageDocumentLength:
      indexed.length > 0 ? totalLength / indexed.length : 0,
  };
}

export function searchBm25(
  index: Bm25Index,
  query: string,
  tokenizer: Tokenizer,
  options: Bm25SearchOptions = {},
): Bm25Hit[] {
  if (index.documents.length === 0 || index.averageDocumentLength === 0) {
    return [];
  }
  if (tokenizer.name !== index.tokenizer) {
    throw new Error(
      `BM25 tokenizer mismatch: index uses "${index.tokenizer}", got "${tokenizer.name}"`,
    );
  }

  return scoreBm25(index, tokenizer.tokenize(query), options);
}

/**
 * Internal BM25 scoring. The query must already have been tokenized with the
 * same tokenizer used to build the index.
 */
export function scoreBm25(
  index: Bm25Index,
  queryTerms: readonly string[],
  options: Bm25SearchOptions = {},
): Bm25Hit[] {
  const topK = options.topK ?? 20;
  const k1 = options.k1 ?? DEFAULT_BM25_K1;
  const b = options.b ?? DEFAULT_BM25_B;
  const uniqueTerms = [...new Set(queryTerms)];
  const documentCount = index.documents.length;
  const averageLength = index.averageDocumentLength;

  const hits: Bm25Hit[] = [];

  for (const document of index.documents) {
    if (options.allowedIds && !options.allowedIds.has(document.id)) {
      continue;
    }

    let score = 0;
    for (const term of uniqueTerms) {
      const termFreq = document.termFreq.get(term) ?? 0;
      if (termFreq === 0) continue;

      const documentFreq = index.documentFrequency.get(term) ?? 0;
      const idf = Math.log(
        1 + (documentCount - documentFreq + 0.5) / (documentFreq + 0.5),
      );
      const lengthNormalization =
        k1 * (1 - b + (b * document.length) / averageLength);
      score += idf * ((termFreq * (k1 + 1)) / (termFreq + lengthNormalization));
    }

    if (score > 0) {
      hits.push({ id: document.id, score });
    }
  }

  hits.sort(
    (left, right) =>
      right.score - left.score || left.id.localeCompare(right.id),
  );
  return hits.slice(0, topK);
}
