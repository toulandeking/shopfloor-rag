export interface CitationValidation {
  citedSourceIds: string[];
  invalidCitations: string[];
  valid: boolean;
}

export function isRefusalAnswer(answer: string): boolean {
  return /资料不足|无法回答|无法确定|无法判断|不能确定/.test(answer);
}

export function validateCitations(
  answer: string,
  sources: ReadonlyArray<{ sourceId: string }>,
): CitationValidation {
  const known = new Set(sources.map((source) => source.sourceId));
  const cited = new Set<string>();
  const invalid = new Set<string>();

  for (const match of answer.matchAll(/\[([^\[\]\n]+)\]/g)) {
    const citation = match[1].trim();
    if (!citation.includes("#")) continue;
    if (known.has(citation)) {
      cited.add(citation);
    } else {
      invalid.add(citation);
    }
  }

  const citedSourceIds = [...cited];
  const invalidCitations = [...invalid];
  const refusal = isRefusalAnswer(answer);

  return {
    citedSourceIds,
    invalidCitations,
    valid: invalidCitations.length === 0 && (refusal || citedSourceIds.length > 0),
  };
}
