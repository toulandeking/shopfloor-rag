export function retrievalHitAtK(
  expectedSections: readonly string[],
  results: ReadonlyArray<{ sourceId: string }>,
): boolean | null {
  const relevantSections = expectedSections.filter((section) => {
    const [docKey] = section.split("#");
    return !docKey.endsWith(".csv");
  });

  if (relevantSections.length === 0) return null;
  return relevantSections.some((section) =>
    results.some((result) => result.sourceId === section),
  );
}

export function extractCitedSourceIds(
  answer: string,
  results: ReadonlyArray<{ sourceId: string }>,
): string[] {
  const known = new Set(results.map((result) => result.sourceId));
  const cited = new Set<string>();

  for (const match of answer.matchAll(/\[([^\[\]]+)\]/g)) {
    const id = match[1].trim();
    if (known.has(id)) cited.add(id);
  }

  return [...cited];
}
