import { parseQuestionArgs } from "./cli-args.ts";
import { retrieveTopK } from "./search.ts";

const { question, mode } = parseQuestionArgs(process.argv.slice(2));

if (!question) {
  console.error('Usage: npm run retrieve -- [--mode current|history] "你的问题"');
  process.exit(1);
}

const startedAt = performance.now();
const retrieval = await retrieveTopK(question, { topK: 5, mode });
const elapsed = Math.round(performance.now() - startedAt);

console.log(`query: ${question}`);
console.log(`model: ${retrieval.model}`);
console.log(`collection: ${retrieval.collection}`);
console.log(`mode: ${retrieval.mode}`);
console.log(`chunks: ${retrieval.chunkCount}`);
console.log(`filter: ${JSON.stringify(retrieval.filter)}`);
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
