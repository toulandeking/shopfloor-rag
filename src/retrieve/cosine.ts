export interface Candidate<T> {
  item: T;
  vector: readonly number[];
}

export interface RankedCandidate<T> {
  item: T;
  score: number;
  index: number;
}

export function cosineSimilarity(
  a: readonly number[],
  b: readonly number[],
): number {
  if (a.length !== b.length) {
    throw new Error(`Embedding dimension mismatch: ${a.length} vs ${b.length}`);
  }

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

export function topKByCosine<T>(
  query: readonly number[],
  candidates: readonly Candidate<T>[],
  k: number,
): RankedCandidate<T>[] {
  if (!Number.isInteger(k) || k <= 0) {
    throw new Error(`k must be a positive integer, got ${k}`);
  }

  return candidates
    .map((candidate, index) => ({
      item: candidate.item,
      score: cosineSimilarity(query, candidate.vector),
      index,
    }))
    .sort((left, right) => right.score - left.score || left.index - right.index)
    .slice(0, k);
}
