import { retrieveTopK } from "./search.ts";

const query = process.argv.slice(2).join(" ").trim();

if (!query) {
  console.error('Usage: npm run retrieve -- "你的问题"');
  process.exit(1);
}

const startedAt = performance.now();
const retrieval = await retrieveTopK(query, 5);
const elapsed = Math.round(performance.now() - startedAt);

console.log(`query: ${query}`);
console.log(`model: ${retrieval.model}`);
console.log(`chunks: ${retrieval.chunkCount}`);
console.log("note: M1 baseline; status/version filtering is not implemented yet.");
console.log("");

for (let index = 0; index < retrieval.results.length; index += 1) {
  const { chunk, score } = retrieval.results[index];
  const preview = chunk.text.replace(/\s+/g, " ").slice(0, 180);
  const suffix = chunk.text.length > 180 ? "..." : "";
  console.log(
    `${index + 1}. score=${score.toFixed(4)} ${chunk.chunk_id} [${chunk.status}]`,
  );
  console.log(`   ${chunk.section_path.join(" > ")}`);
  console.log(`   ${preview}${suffix}`);
  console.log("");
}

console.log(`elapsed: ${elapsed}ms`);
