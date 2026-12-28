import { parseQuestionArgs } from "./cli-args.ts";
import { retrieveTopK } from "./search.ts";

const { question, mode, strategy, tokenizer } = parseQuestionArgs(
  process.argv.slice(2),
);

if (!question) {
  console.error(
    'Usage: npm run retrieve -- [--mode current|history] [--strategy vector|bm25|hybrid|hybrid-rerank] [--tokenizer bigram|jieba] "你的问题"',
  );
  process.exit(1);
}

const startedAt = performance.now();
const retrieval = await retrieveTopK(question, {
  mode,
  strategy,
  tokenizer,
});
const elapsed = Math.round(performance.now() - startedAt);

console.log(`query: ${question}`);
console.log(`model: ${retrieval.model}`);
console.log(`collection: ${retrieval.collection}`);
console.log(`mode: ${retrieval.mode}`);
console.log(`strategy: ${retrieval.strategy}`);
console.log(`tokenizer: ${retrieval.tokenizer}`);
console.log(`chunks: ${retrieval.chunkCount}`);
console.log(`topK: ${retrieval.topK}`);
if (retrieval.rerankModel) {
  console.log(
    `rerank_model: ${retrieval.rerankModel} rerank_ms=${Math.round(retrieval.rerankMs ?? 0)} model_load_ms=${Math.round(retrieval.rerankModelLoadMs ?? 0)}`,
  );
}
console.log(
  `candidates: vector=${retrieval.vectorCandidateCount} bm25=${retrieval.bm25CandidateCount}`,
);
console.log(`filter: ${JSON.stringify(retrieval.filter)}`);
console.log("");

for (let index = 0; index < retrieval.results.length; index += 1) {
  const { chunk, score, vectorRank, bm25Rank, preRerankRank } =
    retrieval.results[index];
  const preview = chunk.text.replace(/\s+/g, " ").slice(0, 180);
  const suffix = chunk.text.length > 180 ? "..." : "";
  const ranks = [
    vectorRank ? `vectorRank=${vectorRank}` : "",
    bm25Rank ? `bm25Rank=${bm25Rank}` : "",
    preRerankRank ? `preRerankRank=${preRerankRank}` : "",
  ]
    .filter(Boolean)
    .join(" ");
  console.log(
    `${index + 1}. score=${score.toFixed(4)} ${chunk.chunk_id} [${chunk.status}]${ranks ? ` ${ranks}` : ""}`,
  );
  console.log(`   ${chunk.section_path.join(" > ")}`);
  console.log(`   ${preview}${suffix}`);
  console.log("");
}

console.log(`elapsed: ${elapsed}ms`);
