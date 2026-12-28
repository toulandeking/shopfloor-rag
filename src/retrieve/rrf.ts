export interface RrfCandidate {
  id: string;
}

export interface RrfResult<T extends RrfCandidate> {
  item: T;
  score: number;
  ranks: Array<number | undefined>;
}

/** Reciprocal Rank Fusion using 1-based ranks. */
export function reciprocalRankFusion<T extends RrfCandidate>(
  rankings: ReadonlyArray<ReadonlyArray<T>>,
  k = 60,
): Array<RrfResult<T>> {
  const merged = new Map<
    string,
    { item: T; score: number; ranks: Array<number | undefined> }
  >();

  rankings.forEach((ranking, rankingIndex) => {
    ranking.forEach((item, itemIndex) => {
      const rank = itemIndex + 1;
      const existing = merged.get(item.id);
      const entry =
        existing ??
        ({
          item,
          score: 0,
          ranks: Array.from({ length: rankings.length }),
        } as { item: T; score: number; ranks: Array<number | undefined> });

      entry.score += 1 / (k + rank);
      entry.ranks[rankingIndex] = rank;
      merged.set(item.id, entry);
    });
  });

  return [...merged.values()].sort(
    (left, right) =>
      right.score - left.score || left.item.id.localeCompare(right.item.id),
  );
}
