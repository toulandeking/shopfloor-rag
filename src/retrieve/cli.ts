import { loadDocuments } from "../ingest/load.ts";
import { chunkDocuments } from "../ingest/chunk.ts";
import { BGE_MODEL_ID, embedQuery, embedTexts } from "./bge.ts";
import { topKByCosine } from "./cosine.ts";

const query = process.argv.slice(2).join(" ").trim();

if (!query) {
  console.error('Usage: npm run retrieve -- "你的问题"');
  process.exit(1);
}

const startedAt = performance.now();
const documents = await loadDocuments();
const chunks = chunkDocuments(documents);
const vectors = await embedTexts(chunks.map((chunk) => chunk.embedding_text));
const queryVector = await embedQuery(query);
const ranked = topKByCosine(
  queryVector,
  chunks.map((chunk, index) => ({ item: chunk, vector: vectors[index] })),
  5,
);
const elapsed = Math.round(performance.now() - startedAt);

console.log(`query: ${query}`);
console.log(`model: ${BGE_MODEL_ID}`);
console.log(`chunks: ${chunks.length}`);
console.log("note: M1 baseline; status/version filtering is not implemented yet.");
console.log("");

for (let index = 0; index < ranked.length; index += 1) {
  const { item, score } = ranked[index];
  const preview = item.text.replace(/\s+/g, " ").slice(0, 180);
  const suffix = item.text.length > 180 ? "..." : "";
  console.log(
    `${index + 1}. score=${score.toFixed(4)} ${item.chunk_id} [${item.status}]`,
  );
  console.log(`   ${item.section_path.join(" > ")}`);
  console.log(`   ${preview}${suffix}`);
  console.log("");
}

console.log(`elapsed: ${elapsed}ms`);
