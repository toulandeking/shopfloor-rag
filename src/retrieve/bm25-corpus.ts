import { chunkDocuments } from "../ingest/chunk.ts";
import { loadDocuments } from "../ingest/load.ts";
import type { Chunk } from "../types.ts";
import { buildBm25Index, type Bm25Index } from "./bm25.ts";
import { bigramTokenizer, type Tokenizer } from "./tokenize.ts";

export interface Bm25Corpus {
  chunks: Chunk[];
  index: Bm25Index;
  tokenizer: Tokenizer;
}

const corpusCache = new Map<string, Promise<Bm25Corpus>>();

export function lexicalTextForChunk(chunk: Chunk): string {
  return [
    chunk.doc_key,
    chunk.title,
    chunk.section_path.join(" "),
    chunk.text,
  ].join("\n");
}

export async function getBm25Corpus(
  tokenizer: Tokenizer = bigramTokenizer,
): Promise<Bm25Corpus> {
  const cached = corpusCache.get(tokenizer.name);
  if (cached) return cached;

  const promise = (async () => {
    const documents = await loadDocuments();
    const chunks = chunkDocuments(documents);
    const index = buildBm25Index(
      chunks.map((chunk) => ({
        id: chunk.chunk_id,
        text: lexicalTextForChunk(chunk),
      })),
      tokenizer,
    );

    return { chunks, index, tokenizer };
  })();

  corpusCache.set(tokenizer.name, promise);
  return promise;
}
