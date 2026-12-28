export interface Tokenizer {
  readonly name: string;
  tokenize(text: string): string[];
}

const TECHNICAL_TOKEN_RE = /[a-z0-9]+(?:[._-][a-z0-9]+)*/gi;
const CJK_RUN_RE = /[\u3400-\u4dbf\u4e00-\u9fff]+/g;

function tokenizeBigram(text: string): string[] {
  const normalized = text.normalize("NFKC").toLowerCase();
  const tokens: string[] = [];

  for (const match of normalized.matchAll(TECHNICAL_TOKEN_RE)) {
    tokens.push(match[0]);
  }

  for (const match of normalized.matchAll(CJK_RUN_RE)) {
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
