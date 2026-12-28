import "dotenv/config";
import { parseQuestionArgs } from "../retrieve/cli-args.ts";
import { retrieveTopK } from "../retrieve/search.ts";
import { assertDeepSeekConfigured, generateAnswer } from "./deepseek.ts";

async function main(): Promise<void> {
  const { question, mode, strategy, tokenizer } = parseQuestionArgs(
    process.argv.slice(2),
  );

  if (!question) {
    console.error(
      'Usage: npm run ask -- [--mode current|history] [--strategy vector|bm25|hybrid|hybrid-rerank] [--tokenizer bigram|jieba] "你的问题"',
    );
    process.exitCode = 1;
    return;
  }

  assertDeepSeekConfigured();

  const startedAt = performance.now();
  const retrieval = await retrieveTopK(question, {
    mode,
    strategy,
    tokenizer,
  });
  const retrievalElapsed = Math.round(performance.now() - startedAt);

  console.log(`question: ${question}`);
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
  console.log(`filter: ${JSON.stringify(retrieval.filter)}`);
  console.log("");

  const generationStartedAt = performance.now();
  const result = await generateAnswer(question, retrieval.results);
  const generationElapsed = Math.round(performance.now() - generationStartedAt);

  console.log("answer:");
  console.log(result.answer);
  console.log("");

  console.log("sources:");
  for (let index = 0; index < retrieval.results.length; index += 1) {
    const { chunk, score, sourceId, preRerankRank } =
      retrieval.results[index];
    console.log(
      `${index + 1}. [${sourceId}] score=${score.toFixed(4)}${preRerankRank ? ` preRerankRank=${preRerankRank}` : ""} status=${chunk.status} section=${chunk.section_path.join(" > ")}`,
    );
  }

  console.log("");
  console.log(`retrieval: ${retrievalElapsed}ms`);
  console.log(`generation: ${generationElapsed}ms`);
  console.log(`generation_model: ${result.model}`);
  if (result.usage) {
    console.log(
      `tokens: prompt=${result.usage.promptTokens ?? "?"} completion=${result.usage.completionTokens ?? "?"} total=${result.usage.totalTokens ?? "?"}`,
    );
  }
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
