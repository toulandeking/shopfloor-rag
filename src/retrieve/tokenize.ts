export interface Tokenizer {
  readonly name: string;
  tokenize(text: string): string[];
}

export type TokenizerName = "bigram" | "jieba";

const TECHNICAL_TOKEN_RE = /[a-z0-9]+(?:[._-][a-z0-9]+)*/gi;
const CJK_RUN_RE = /[\u3400-\u4dbf\u4e00-\u9fff]+/g;

export function normalizeSearchText(text: string): string {
  return text.normalize("NFKC").toLowerCase();
}

export function extractTechnicalTokens(normalized: string): string[] {
  return [...normalized.matchAll(TECHNICAL_TOKEN_RE)].map((match) => match[0]);
}

export function removeTechnicalTokens(normalized: string): string {
  return normalized.replace(TECHNICAL_TOKEN_RE, " ");
}

function tokenizeBigram(text: string): string[] {
  const normalized = normalizeSearchText(text);
  const tokens = extractTechnicalTokens(normalized);
  const withoutTechnical = removeTechnicalTokens(normalized);

  for (const match of withoutTechnical.matchAll(CJK_RUN_RE)) {
    const run = match[0];
    if (run.length === 1) {
      tokens.push(run);
      continue;
    }
    for (let index = 0; index < run.length - 1; index += 1) {
      tokens.push(run.slice(index, index + 2));
    }
  }

  return tokens;
}

/**
 * Zero-dependency baseline tokenizer for BM25.
 * Technical codes stay intact; Chinese text is indexed as character bigrams.
 * A jieba tokenizer can implement the same interface later.
 */
export const bigramTokenizer: Tokenizer = {
  name: "bigram",
  tokenize: tokenizeBigram,
};
